import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowLeft,
  Ban,
  CheckCircle2,
  ChevronDown,
  Clock,
  FileText,
  KeyRound,
  MailCheck,
  MessageSquare,
  RefreshCw,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Ticket,
  X,
  XCircle,
} from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import { PlayerTicketsPanel } from '../components/PlayerTicketsPanel';
import { PART_A_CRITERIA, PART_B_CRITERIA, SCORING_CRITERIA } from '../lib/scoring';
import type {
  AccountStandingStatus,
  ApplicationRecord,
  ApplicationStatus,
  PageRoute,
  UserProfile,
  UserWarningRecord,
} from '../types';
import { StyledRoleText } from '../components/StyledRoleText';

interface PlayerSpacePageProps {
  user: UserProfile | null;
  token: string | null;
  pendingOfferId: string | null;
  pendingTicketAuth: boolean;
  onClearPendingTicketAuth: () => void;
  onAuthSuccess: (token: string, user: UserProfile) => void;
  onUserUpdated: (user: UserProfile) => void;
  onNavigate: (route: PageRoute) => void;
}

type AuthMode = 'login' | 'register' | 'verify' | 'forgot' | 'reset';
type AccountTab = 'applications' | 'tickets' | 'status' | 'settings';

const STANDING_STEPS = ['Tout va bien', 'Limité', 'Très à risque', 'Suspendu'] as const;

function getStandingInfo(status?: AccountStandingStatus) {
  switch (status) {
    case 'suspended':
      return {
        label: 'Suspendu',
        badgeClass: 'border-rose-500/40 bg-rose-500/15 text-rose-300',
        cardClass: 'border-rose-500/35 bg-rose-500/5',
        accentText: 'text-rose-400',
        activeSegments: 4,
        segmentColor: 'bg-rose-500',
      };
    case 'very_at_risk':
      return {
        label: 'Très à risque',
        badgeClass: 'border-orange-500/40 bg-orange-500/15 text-orange-300',
        cardClass: 'border-orange-500/35 bg-orange-500/5',
        accentText: 'text-orange-400',
        activeSegments: 3,
        segmentColor: 'bg-orange-500',
      };
    case 'limited':
      return {
        label: 'Limité',
        badgeClass: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
        cardClass: 'border-amber-500/35 bg-amber-500/5',
        accentText: 'text-amber-400',
        activeSegments: 2,
        segmentColor: 'bg-amber-500',
      };
    default:
      return {
        label: 'Tout va bien',
        badgeClass: 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300',
        cardClass: 'border-emerald-500/25 bg-emerald-500/5',
        accentText: 'text-emerald-400',
        activeSegments: 1,
        segmentColor: 'bg-emerald-500',
      };
  }
}

function StatusIndicator({ status }: { status: ApplicationStatus }) {
  if (status === 'Acceptée') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
        <CheckCircle2 className="w-3.5 h-3.5" />
        Acceptée
      </span>
    );
  }
  if (status === 'Refusée') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-400">
        <XCircle className="w-3.5 h-3.5" />
        Refusée
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#d97706]">
      <Clock className="w-3.5 h-3.5" />
      En attente
    </span>
  );
}

function formatDate(dateStr: string) {
  const parsed = new Date(dateStr.replace(' ', 'T') + (dateStr.includes('T') ? '' : 'Z'));
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatDateTime(dateStr?: string | null) {
  if (!dateStr) return '';
  const parsed = new Date(dateStr.replace(' ', 'T') + (dateStr.includes('T') ? '' : 'Z'));
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function PlayerSpacePage({
  user,
  token,
  pendingOfferId,
  pendingTicketAuth,
  onClearPendingTicketAuth,
  onAuthSuccess,
  onUserUpdated,
  onNavigate,
}: PlayerSpacePageProps) {
  // Auth states
  const [authMode, setAuthMode] = useState<AuthMode>('login');
  const [pseudo, setPseudo] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [resendLoading, setResendLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  // Account dashboard states
  const [activeTab, setActiveTab] = useState<AccountTab>('applications');
  const [applications, setApplications] = useState<ApplicationRecord[]>([]);
  const [appsLoading, setAppsLoading] = useState(false);
  const [appsError, setAppsError] = useState<string | null>(null);
  const [expandedAppId, setExpandedAppId] = useState<number | null>(null);

  // Standing / Status refresh states
  const [statusRefreshing, setStatusRefreshing] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [expandedWarningId, setExpandedWarningId] = useState<number | null>(null);

  // Appeal modal states (applications)
  const [appealTargetApp, setAppealTargetApp] = useState<ApplicationRecord | null>(null);
  const [appealMessageInput, setAppealMessageInput] = useState('');
  const [appealSubmitting, setAppealSubmitting] = useState(false);
  const [appealError, setAppealError] = useState<string | null>(null);
  const [appealSuccess, setAppealSuccess] = useState<string | null>(null);

  // Sanction appeal modal states (warnings & suspension)
  const [sanctionAppealTarget, setSanctionAppealTarget] = useState<
    { type: 'suspension' } | { type: 'warning'; warning: UserWarningRecord } | null
  >(null);
  const [sanctionAppealInput, setSanctionAppealInput] = useState('');
  const [sanctionAppealSubmitting, setSanctionAppealSubmitting] = useState(false);
  const [sanctionAppealError, setSanctionAppealError] = useState<string | null>(null);
  const [sanctionAppealSuccess, setSanctionAppealSuccess] = useState<string | null>(null);

  // Settings states
  const [settingsPseudo, setSettingsPseudo] = useState(user?.pseudo || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [settingsNewPassword, setSettingsNewPassword] = useState('');
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [settingsSuccess, setSettingsSuccess] = useState<string | null>(null);

  const onUserUpdatedRef = useRef(onUserUpdated);
  onUserUpdatedRef.current = onUserUpdated;
  const focusedSuspendedRef = useRef(false);

  useEffect(() => {
    if (user) {
      setSettingsPseudo(user.pseudo);
    } else {
      focusedSuspendedRef.current = false;
    }
  }, [user]);

  const refreshProfile = useCallback(async () => {
    if (!token) return;
    setStatusRefreshing(true);
    setStatusError(null);
    try {
      const res = await apiFetch<{ user: UserProfile }>('/api/me', { token });
      onUserUpdatedRef.current(res.user);
    } catch (err) {
      setStatusError(
        err instanceof ApiError ? err.message : 'Impossible d’actualiser le statut du compte.'
      );
    } finally {
      setStatusRefreshing(false);
    }
  }, [token]);

  const loadApplications = useCallback(async () => {
    if (!token) return;
    setAppsLoading(true);
    setAppsError(null);
    try {
      const res = await apiFetch<{ applications: ApplicationRecord[] }>('/api/my-applications', {
        token,
      });
      setApplications(res.applications);
    } catch (err) {
      setAppsError(
        err instanceof ApiError ? err.message : 'Erreur lors du chargement de vos candidatures.'
      );
    } finally {
      setAppsLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (user && token && pendingTicketAuth) {
      setActiveTab('tickets');
      onClearPendingTicketAuth();
      return;
    }
    if (user && token && user.is_suspended && !focusedSuspendedRef.current) {
      focusedSuspendedRef.current = true;
      setActiveTab('status');
    }
  }, [user, token, pendingTicketAuth, onClearPendingTicketAuth]);

  useEffect(() => {
    if (token) {
      void refreshProfile();
    }
  }, [token, refreshProfile]);

  useEffect(() => {
    if (user && token && activeTab === 'applications') {
      loadApplications();
    }
  }, [user, token, activeTab, loadApplications]);

  const switchMode = (nextMode: AuthMode) => {
    setAuthMode(nextMode);
    setAuthError(null);
    setAuthNotice(null);
  };

  // Auth handlers
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthNotice(null);
    setAuthLoading(true);
    try {
      const res = await apiFetch<{ token: string; user: UserProfile }>('/api/auth/login', {
        method: 'POST',
        body: { email: email.trim(), password },
      });
      onAuthSuccess(res.token, res.user);
      if (res.user.is_suspended) {
        focusedSuspendedRef.current = true;
        setActiveTab('status');
      } else if (pendingOfferId) {
        onNavigate('/nous-rejoindre');
      } else if (pendingTicketAuth) {
        onClearPendingTicketAuth();
        setActiveTab('tickets');
      }
    } catch (err) {
      if (
        err instanceof ApiError &&
        (err.data?.unverified === true || err.data?.needsVerification === true || err.status === 403)
      ) {
        const targetEmail = typeof err.data?.email === 'string' ? err.data.email : email.trim();
        setEmail(targetEmail);
        setCode('');
        setAuthMode('verify');
        setAuthNotice(
          err.message ||
            "Votre compte n'est pas encore vérifié. Un nouveau code à 6 chiffres vient d'être envoyé par e-mail."
        );
      } else {
        setAuthError(err instanceof ApiError ? err.message : 'Échec de connexion.');
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthNotice(null);
    setAuthLoading(true);
    try {
      const res = await apiFetch<{ message: string; email: string }>('/api/auth/register', {
        method: 'POST',
        body: { pseudo: pseudo.trim(), email: email.trim(), password },
      });
      setEmail(res.email);
      setCode('');
      setAuthMode('verify');
      setAuthNotice(res.message);
    } catch (err) {
      setAuthError(err instanceof ApiError ? err.message : "Erreur lors de l'inscription.");
    } finally {
      setAuthLoading(false);
    }
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthNotice(null);
    setAuthLoading(true);
    try {
      const res = await apiFetch<{ token: string; user: UserProfile }>('/api/auth/verify', {
        method: 'POST',
        body: { email: email.trim(), code: code.trim() },
      });
      onAuthSuccess(res.token, res.user);
      if (pendingOfferId) {
        onNavigate('/nous-rejoindre');
      } else if (pendingTicketAuth) {
        onClearPendingTicketAuth();
        setActiveTab('tickets');
      }
    } catch (err) {
      setAuthError(err instanceof ApiError ? err.message : 'Code invalide.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleResendCode = async () => {
    setAuthError(null);
    setAuthNotice(null);
    setResendLoading(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/resend-code', {
        method: 'POST',
        body: { email: email.trim() },
      });
      setAuthNotice(res.message);
    } catch (err) {
      setAuthError(err instanceof ApiError ? err.message : 'Impossible de renvoyer le code.');
    } finally {
      setResendLoading(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthNotice(null);
    setAuthLoading(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: { email: email.trim() },
      });
      setCode('');
      setNewPassword('');
      setAuthMode('reset');
      setAuthNotice(res.message);
    } catch (err) {
      setAuthError(err instanceof ApiError ? err.message : 'Erreur lors de la demande.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthNotice(null);
    setAuthLoading(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/reset-password', {
        method: 'POST',
        body: { email: email.trim(), code: code.trim(), newPassword },
      });
      setPassword('');
      setAuthMode('login');
      setAuthNotice(res.message);
    } catch (err) {
      setAuthError(err instanceof ApiError ? err.message : 'Impossible de réinitialiser.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleUpdateSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setSettingsError(null);
    setSettingsSuccess(null);
    setSettingsSaving(true);
    try {
      const res = await apiFetch<{ message: string; user: UserProfile }>('/api/me', {
        method: 'PATCH',
        token,
        body: {
          pseudo: settingsPseudo.trim(),
          currentPassword: settingsNewPassword ? currentPassword : '',
          newPassword: settingsNewPassword,
        },
      });
      onUserUpdated(res.user);
      setCurrentPassword('');
      setSettingsNewPassword('');
      setSettingsSuccess(res.message);
    } catch (err) {
      setSettingsError(
        err instanceof ApiError ? err.message : 'Erreur lors de la mise à jour.'
      );
    } finally {
      setSettingsSaving(false);
    }
  };

  const handleSubmitAppeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !appealTargetApp) return;
    const trimmed = appealMessageInput.trim();
    if (trimmed.length < 10) {
      setAppealError('Votre message de contestation doit contenir au moins 10 caractères.');
      return;
    }

    setAppealError(null);
    setAppealSuccess(null);
    setAppealSubmitting(true);
    try {
      const res = await apiFetch<{ message: string; application: ApplicationRecord }>(
        `/api/applications/${appealTargetApp.id}/appeal`,
        {
          method: 'POST',
          token,
          body: { appeal_message: trimmed },
        }
      );
      setApplications((prev) =>
        prev.map((item) => (item.id === appealTargetApp.id ? res.application : item))
      );
      setAppealSuccess(res.message);
      setAppealTargetApp(null);
      setAppealMessageInput('');
    } catch (err) {
      setAppealError(
        err instanceof ApiError ? err.message : "Erreur lors de l'envoi de votre contestation."
      );
    } finally {
      setAppealSubmitting(false);
    }
  };

  const handleSubmitSanctionAppeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !sanctionAppealTarget) return;
    const trimmed = sanctionAppealInput.trim();
    if (trimmed.length < 10) {
      setSanctionAppealError('Votre message de contestation doit contenir au moins 10 caractères.');
      return;
    }

    setSanctionAppealError(null);
    setSanctionAppealSuccess(null);
    setSanctionAppealSubmitting(true);
    try {
      const endpoint =
        sanctionAppealTarget.type === 'suspension'
          ? '/api/me/suspension/appeal'
          : `/api/me/warnings/${sanctionAppealTarget.warning.id}/appeal`;
      const res = await apiFetch<{ message: string; user: UserProfile }>(endpoint, {
        method: 'POST',
        token,
        body: { appeal_message: trimmed },
      });
      onUserUpdatedRef.current(res.user);
      setSanctionAppealSuccess(res.message);
      setSanctionAppealTarget(null);
      setSanctionAppealInput('');
    } catch (err) {
      setSanctionAppealError(
        err instanceof ApiError ? err.message : "Erreur lors de l'envoi de votre contestation."
      );
    } finally {
      setSanctionAppealSubmitting(false);
    }
  };

  // --- Authenticated Account View ---
  if (user && token) {
    const standingStatus: AccountStandingStatus =
      user.standing_status || (user.is_suspended ? 'suspended' : 'good');
    const standingInfo = getStandingInfo(standingStatus);
    const activeWarningsCount = user.active_warnings_count ?? 0;
    const warnThreshold = user.warn_threshold ?? 3;
    const warningsList = user.warnings || [];

    return (
      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12 sm:py-16 space-y-10 overflow-x-hidden max-w-full">
        {/* Account Header */}
        <div className="min-w-0 flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-8 border-b border-[#1f1f26]">
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#d97706]">
                Espace Joueur
              </p>
              <span className="inline-flex items-center rounded-md border border-zinc-700/80 bg-zinc-900/80 px-2 py-0.5 text-[11px] font-semibold text-white">
                <StyledRoleText
                  text={user.role_name || 'Membre'}
                  html={user.role_name_html}
                />
              </span>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('status');
                  void refreshProfile();
                }}
                className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-semibold cursor-pointer transition-opacity hover:opacity-90 ${standingInfo.badgeClass}`}
              >
                {standingStatus === 'suspended' ? (
                  <Ban className="w-3 h-3" />
                ) : standingStatus === 'very_at_risk' ? (
                  <ShieldAlert className="w-3 h-3" />
                ) : standingStatus === 'limited' ? (
                  <AlertTriangle className="w-3 h-3" />
                ) : (
                  <ShieldCheck className="w-3 h-3" />
                )}
                {user.standing_label || standingInfo.label}
                {activeWarningsCount > 0 && !user.is_suspended && (
                  <span className="font-mono text-[10px] opacity-90">
                    ({activeWarningsCount}/{warnThreshold})
                  </span>
                )}
              </button>
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white break-words">
              Mon compte — <StyledRoleText text={user.pseudo} html={user.role_name_html} />
            </h1>
            <p className="text-sm text-[#a1a1aa] break-all">{user.email}</p>
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[#1f1f26] bg-[#0c0c0f] p-1 self-start lg:self-auto">
            <button
              type="button"
              onClick={() => setActiveTab('applications')}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'applications'
                  ? 'bg-amber-600 text-[#050507]'
                  : 'text-[#a1a1aa] hover:text-white'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              Mes candidatures
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('tickets')}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'tickets'
                  ? 'bg-amber-600 text-[#050507]'
                  : 'text-[#a1a1aa] hover:text-white'
              }`}
            >
              <Ticket className="w-3.5 h-3.5" />
              Mes tickets
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('status');
                void refreshProfile();
              }}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'status'
                  ? 'bg-amber-600 text-[#050507]'
                  : user.is_suspended
                  ? 'text-rose-300 hover:text-rose-200'
                  : activeWarningsCount > 0
                  ? 'text-amber-300 hover:text-amber-200'
                  : 'text-[#a1a1aa] hover:text-white'
              }`}
            >
              {user.is_suspended ? (
                <Ban className="w-3.5 h-3.5" />
              ) : activeWarningsCount > 0 ? (
                <AlertTriangle className="w-3.5 h-3.5" />
              ) : (
                <ShieldCheck className="w-3.5 h-3.5" />
              )}
              Statut du compte
              {(activeWarningsCount > 0 || user.is_suspended) && (
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                    activeTab === 'status'
                      ? 'bg-[#050507]/20 text-[#050507]'
                      : user.is_suspended
                      ? 'bg-rose-500/20 text-rose-200'
                      : 'bg-amber-500/20 text-amber-200'
                  }`}
                >
                  {user.is_suspended ? '!' : `${activeWarningsCount}/${warnThreshold}`}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'settings'
                  ? 'bg-amber-600 text-[#050507]'
                  : 'text-[#a1a1aa] hover:text-white'
              }`}
            >
              <Settings className="w-3.5 h-3.5" />
              Paramètres
            </button>
          </div>
        </div>

        {user.is_suspended && activeTab !== 'status' && (
          <div className="rounded-2xl border border-rose-500/40 bg-rose-950/35 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <Ban className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-rose-200">
                  Votre compte est actuellement suspendu
                </p>
                <p className="text-xs text-rose-100/85">
                  Motif : {user.suspension_reason || 'Sanction administrative'}
                  {user.suspended_until
                    ? ` · Expire le ${formatDateTime(user.suspended_until)}`
                    : ' · Durée permanente'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setActiveTab('status');
                void refreshProfile();
              }}
              className="rounded-xl border border-rose-500/40 bg-rose-500/15 hover:bg-rose-500/25 px-4 py-2 text-xs font-semibold text-rose-200 transition-colors cursor-pointer shrink-0"
            >
              Voir le statut du compte
            </button>
          </div>
        )}

        {/* Tab 1: Mes candidatures */}
        {activeTab === 'applications' && (
          <div className="min-w-0 space-y-6">
            <div className="flex items-center justify-between gap-4">
              <h2 className="font-display text-xl font-semibold text-white">
                Suivi de vos candidatures ({applications.length})
              </h2>
              <button
                type="button"
                onClick={loadApplications}
                className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-[#121216] px-3.5 py-2 text-xs font-medium text-[#e4e4e7] hover:border-zinc-700 hover:text-white transition-colors cursor-pointer shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${appsLoading ? 'animate-spin' : ''}`} />
                Actualiser
              </button>
            </div>

            {appealSuccess && (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
                {appealSuccess}
              </div>
            )}

            {appsError && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
                {appsError}
              </div>
            )}

            {appsLoading && applications.length === 0 ? (
              <div className="space-y-3">
                {[1, 2].map((n) => (
                  <div
                    key={n}
                    className="h-24 rounded-xl border border-[#1f1f26] bg-[#0c0c0f] animate-pulse"
                  />
                ))}
              </div>
            ) : applications.length === 0 ? (
              <div className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-10 text-center space-y-4">
                <p className="text-base font-medium text-white">
                  Vous n’avez pas encore déposé de candidature.
                </p>
                <p className="text-sm text-[#a1a1aa] max-w-md mx-auto">
                  Consultez nos postes ouverts et rejoignez l’équipe de Nocturna Roleplay.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('/nous-rejoindre')}
                  className="inline-flex items-center gap-2 rounded-xl bg-amber-600 hover:bg-amber-700 px-5 py-2.5 text-xs font-semibold text-[#050507] transition-colors duration-200 cursor-pointer"
                >
                  Nous rejoindre
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {applications.map((app) => {
                  const isExpanded = expandedAppId === app.id;
                  return (
                    <div
                      key={app.id}
                      className="rounded-xl border border-[#1f1f26] bg-[#0c0c0f] overflow-hidden"
                    >
                      <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-[#a1a1aa]">
                            <span className="font-mono tabular-nums text-[#d97706]">#{app.id}</span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">
                              Envoyée le {formatDate(app.created_at)}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>Discord : {app.discord}</span>
                          </div>
                          <h3 className="font-display text-lg font-semibold text-white">
                            {app.position}
                          </h3>
                        </div>

                        <div className="flex flex-wrap items-center gap-3 shrink-0">
                          {(app.status === 'Acceptée' || app.status === 'Refusée') &&
                            app.total_score !== null &&
                            app.total_score !== undefined && (
                              <span
                                className={`rounded-lg border px-2.5 py-1 font-mono text-xs font-semibold tabular-nums ${
                                  app.status === 'Acceptée'
                                    ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
                                    : 'border-red-500/40 bg-red-950/50 text-red-200'
                                }`}
                              >
                                Score : {app.total_score}/100
                              </span>
                            )}
                          <StatusIndicator status={app.status} />
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedAppId(isExpanded ? null : app.id)
                            }
                            className="rounded-xl border border-zinc-800 bg-[#121216] px-3.5 py-1.5 text-xs font-medium text-[#e4e4e7] hover:border-zinc-700 hover:text-white transition-colors cursor-pointer"
                          >
                            {isExpanded ? 'Masquer' : 'Détails'}
                          </button>
                        </div>
                      </div>

                      {app.status === 'Refusée' && app.refusal_reason && (
                        <div className="mx-5 mb-4 rounded-xl border border-red-500/40 bg-red-950/40 px-4 py-3 space-y-1">
                          <p className="flex items-center gap-1.5 text-xs font-semibold text-red-300">
                            <XCircle className="w-3.5 h-3.5 shrink-0" />
                            Motif du refus communiqué par l’équipe
                          </p>
                          <p className="text-xs sm:text-sm text-red-100 whitespace-pre-line leading-relaxed">
                            {app.refusal_reason}
                          </p>
                        </div>
                      )}

                      {isExpanded && (() => {
                        const has20Questions = SCORING_CRITERIA.some((c) => Boolean(app[c.key]));
                        return (
                          <div className="border-t border-[#1f1f26] bg-[#08080b] px-5 py-4 space-y-4 text-sm">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-[#a1a1aa]">
                              <div>
                                <span className="font-semibold text-white">Microphone : </span>
                                {app.has_microphone || 'Non précisé'}
                              </div>
                              <div>
                                <span className="font-semibold text-white">Déjà été staff : </span>
                                {app.was_staff_before || 'Non précisé'}
                              </div>
                              <div>
                                <span className="font-semibold text-white">Disponibilités : </span>
                                {app.availability || 'Non précisées'}
                              </div>
                              <div>
                                <span className="font-semibold text-white">Âge : </span>
                                <span className="tabular-nums">{app.age ?? 'Non précisé'}</span>
                              </div>
                            </div>
                            {app.experience && (
                              <div>
                                <p className="text-xs font-semibold text-white mb-1">
                                  Expérience staff (informatif)
                                </p>
                                <p className="text-xs sm:text-sm text-[#a1a1aa] whitespace-pre-line">
                                  {app.experience}
                                </p>
                              </div>
                            )}

                            {has20Questions ? (
                              <div className="space-y-4 pt-2 border-t border-[#1f1f26]/70">
                                <div className="space-y-3">
                                  <p className="text-xs font-semibold uppercase tracking-wider text-[#d97706]">
                                    Partie A — Motivation & Personnalité
                                  </p>
                                  {PART_A_CRITERIA.map((criterion) => (
                                    <div key={criterion.key}>
                                      <p className="text-xs font-semibold text-white mb-1">
                                        {criterion.number}. {criterion.shortTitle}
                                      </p>
                                      <p className="text-xs sm:text-sm text-[#a1a1aa] whitespace-pre-line">
                                        {app[criterion.key] || 'Non renseignée'}
                                      </p>
                                    </div>
                                  ))}
                                </div>

                                <div className="space-y-3 pt-2 border-t border-[#1f1f26]/70">
                                  <p className="text-xs font-semibold uppercase tracking-wider text-[#d97706]">
                                    Partie B — Mises en situation concrètes
                                  </p>
                                  {PART_B_CRITERIA.map((criterion) => (
                                    <div key={criterion.key}>
                                      <p className="text-xs font-semibold text-white mb-1">
                                        {criterion.number}. {criterion.shortTitle}
                                      </p>
                                      <p className="text-xs sm:text-sm text-[#a1a1aa] whitespace-pre-line">
                                        {app[criterion.key] || 'Non renseignée'}
                                      </p>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            ) : (
                              <>
                                {app.why_aetheria && (
                                  <div>
                                    <p className="text-xs font-semibold text-white mb-1">
                                      Pourquoi Nocturna Roleplay ?
                                    </p>
                                    <p className="text-xs sm:text-sm text-[#a1a1aa] whitespace-pre-line">
                                      {app.why_aetheria}
                                    </p>
                                  </div>
                                )}
                                <div>
                                  <p className="text-xs font-semibold text-white mb-1">
                                    Motivation générale
                                  </p>
                                  <p className="text-xs sm:text-sm text-neutral-300 whitespace-pre-line">
                                    {app.motivation}
                                  </p>
                                </div>
                                {app.conflict_situation && (
                                  <div>
                                    <p className="text-xs font-semibold text-white mb-1">
                                      Mise en situation 1 (Conflit joueurs)
                                    </p>
                                    <p className="text-xs sm:text-sm text-[#a1a1aa] whitespace-pre-line">
                                      {app.conflict_situation}
                                    </p>
                                  </div>
                                )}
                                {app.impartiality_situation && (
                                  <div>
                                    <p className="text-xs font-semibold text-white mb-1">
                                      Mise en situation 2 (Impartialité)
                                    </p>
                                    <p className="text-xs sm:text-sm text-[#a1a1aa] whitespace-pre-line">
                                      {app.impartiality_situation}
                                    </p>
                                  </div>
                                )}
                                {app.urgency_situation && (
                                  <div>
                                    <p className="text-xs font-semibold text-white mb-1">
                                      Mise en situation 3 (Gestion de l’urgence)
                                    </p>
                                    <p className="text-xs sm:text-sm text-[#a1a1aa] whitespace-pre-line">
                                      {app.urgency_situation}
                                    </p>
                                  </div>
                                )}
                              </>
                            )}
                          </div>
                        );
                      })()}

                      {app.status === 'Refusée' &&
                        (!app.appeal_status || app.appeal_status === 'none') && (
                          <div className="border-t border-[#1f1f26]/70 px-5 py-2.5 flex items-center justify-end bg-[#0a0a0d]">
                            <button
                              type="button"
                              onClick={() => {
                                setAppealTargetApp(app);
                                setAppealMessageInput('');
                                setAppealError(null);
                              }}
                              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#a1a1aa] hover:text-[#d97706] transition-colors cursor-pointer"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                              Contester la décision du staff
                            </button>
                          </div>
                        )}

                      {app.appeal_status === 'pending' && (
                        <div className="border-t border-[#1f1f26]/70 px-5 py-2.5 flex flex-wrap items-center justify-between gap-2 bg-[#0a0a0d]">
                          <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-700/40 bg-amber-600/10 px-2.5 py-1 text-xs font-medium text-[#d97706]">
                            <Clock className="w-3.5 h-3.5" />
                            Contestation en cours
                          </span>
                        </div>
                      )}

                      {app.appeal_status === 'accepted' && (
                        <div className="border-t border-[#1f1f26]/70 px-5 py-3.5 space-y-2 bg-[#0b1a14]">
                          <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-300">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Contestation acceptée — Dossier réévalué
                          </span>
                          {app.appeal_reply && (
                            <p className="text-xs sm:text-sm text-emerald-100/90 whitespace-pre-line leading-relaxed">
                              {app.appeal_reply}
                            </p>
                          )}
                        </div>
                      )}

                      {app.appeal_status === 'rejected' && (
                        <div className="border-t border-[#1f1f26]/70 px-5 py-3.5 space-y-2 bg-[#1a0d10]">
                          <span className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/15 px-2.5 py-1 text-xs font-semibold text-rose-300">
                            <XCircle className="w-3.5 h-3.5" />
                            Contestation refusée — Décision définitive
                          </span>
                          {app.appeal_reply && (
                            <p className="text-xs sm:text-sm text-rose-100/90 whitespace-pre-line leading-relaxed">
                              {app.appeal_reply}
                            </p>
                          )}
                        </div>
                      )}

                      {app.appeal_status === 'replied' && app.appeal_reply && (
                        <div className="border-t border-[#1f1f26]/70 px-5 py-3 space-y-2 bg-[#0a0a0d]">
                          <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-300">
                            <MessageSquare className="w-3.5 h-3.5" />
                            Réponse du staff à votre contestation
                          </span>
                          <p className="text-xs sm:text-sm text-[#e4e4e7] whitespace-pre-line leading-relaxed">
                            {app.appeal_reply}
                          </p>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Mes tickets */}
        {activeTab === 'tickets' && <PlayerTicketsPanel token={token} />}

        {/* Tab 3: Statut du compte (style Discord) */}
        {activeTab === 'status' && (
          <div className="min-w-0 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-xl font-semibold text-white">
                  Statut du compte
                </h2>
                <p className="text-xs text-[#a1a1aa] mt-0.5">
                  Consultez l’état de votre dossier Nocturna Roleplay, vos avertissements et toute
                  mesure administrative en cours.
                </p>
              </div>
              <button
                type="button"
                onClick={refreshProfile}
                disabled={statusRefreshing}
                className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-[#121216] px-3.5 py-2 text-xs font-medium text-[#e4e4e7] hover:border-zinc-700 hover:text-white transition-colors cursor-pointer shrink-0 disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${statusRefreshing ? 'animate-spin' : ''}`} />
                Actualiser le statut
              </button>
            </div>

            {statusError && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
                {statusError}
              </div>
            )}

            {sanctionAppealSuccess && (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
                {sanctionAppealSuccess}
              </div>
            )}

            {/* Discord-style standing meter card — matching AdminPlayersTab */}
            <div className={`rounded-2xl border p-5 space-y-4 ${standingInfo.cardClass}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    {standingStatus === 'suspended' ? (
                      <Ban className={`w-5 h-5 ${standingInfo.accentText}`} />
                    ) : standingStatus === 'very_at_risk' ? (
                      <ShieldAlert className={`w-5 h-5 ${standingInfo.accentText}`} />
                    ) : standingStatus === 'limited' ? (
                      <AlertTriangle className={`w-5 h-5 ${standingInfo.accentText}`} />
                    ) : (
                      <ShieldCheck className={`w-5 h-5 ${standingInfo.accentText}`} />
                    )}
                    <h3 className="font-display text-base font-bold text-white">
                      Statut du compte :{' '}
                      <span className={standingInfo.accentText}>
                        {user.standing_label || standingInfo.label}
                      </span>
                    </h3>
                  </div>
                  <p className="text-xs text-[#a1a1aa]">
                    {user.is_suspended
                      ? 'Ce compte est actuellement restreint (candidatures, tickets et paramètres bloqués).'
                      : `Avertissements actifs : ${activeWarningsCount} / ${warnThreshold} — chaque avertissement est retiré après 7 jours ; à ${warnThreshold} actifs, suspension automatique de 14 jours.`}
                  </p>
                </div>

                <span
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold ${standingInfo.badgeClass}`}
                >
                  {activeWarningsCount}/{warnThreshold} avert.
                </span>
              </div>

              {/* 4-segment progress meter */}
              <div className="grid grid-cols-4 gap-2">
                {STANDING_STEPS.map((stepLabel, idx) => {
                  const filled = idx < standingInfo.activeSegments;
                  return (
                    <div key={stepLabel} className="space-y-1">
                      <div
                        className={`h-2 rounded-full transition-colors ${
                          filled ? standingInfo.segmentColor : 'bg-[#1f1f26]'
                        }`}
                      />
                      <p
                        className={`text-[10px] text-center ${
                          idx === standingInfo.activeSegments - 1
                            ? 'font-semibold text-white'
                            : 'text-[#71717a]'
                        }`}
                      >
                        {stepLabel}
                      </p>
                    </div>
                  );
                })}
              </div>

              {user.is_suspended && (
                <div className="rounded-xl border border-rose-500/35 bg-[#050507]/85 overflow-hidden">
                  <div className="p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-rose-300 inline-flex items-center gap-1.5">
                        <AlertOctagon className="w-4 h-4" />
                        Compte suspendu
                      </span>
                      <span className="text-[#a1a1aa]">
                        {user.suspended_until
                          ? `Expire le ${formatDateTime(user.suspended_until)}`
                          : 'Durée : Permanente'}
                      </span>
                    </div>
                    <p className="text-xs text-white leading-relaxed">
                      <span className="text-[#a1a1aa]">Motif :</span>{' '}
                      {user.suspension_reason || 'Sanction prononcée par l’administration.'}
                    </p>
                    <p className="text-[11px] text-[#71717a]">
                      Sanction appliquée par {user.suspended_by_name || 'Administration'}
                      {user.suspended_at ? ` le ${formatDateTime(user.suspended_at)}` : ''}
                    </p>
                  </div>

                  {(!user.suspension_appeal_status ||
                    user.suspension_appeal_status === 'none') && (
                    <div className="border-t border-[#1f1f26]/70 px-5 py-2.5 flex items-center justify-end bg-[#0a0a0d]">
                      <button
                        type="button"
                        onClick={() => {
                          setSanctionAppealTarget({ type: 'suspension' });
                          setSanctionAppealInput('');
                          setSanctionAppealError(null);
                        }}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#a1a1aa] hover:text-[#d97706] transition-colors cursor-pointer"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        Contester la décision du staff
                      </button>
                    </div>
                  )}

                  {user.suspension_appeal_status === 'pending' && (
                    <div className="border-t border-[#1f1f26]/70 px-5 py-2.5 flex flex-wrap items-center justify-between gap-2 bg-[#0a0a0d]">
                      <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-700/40 bg-amber-600/10 px-2.5 py-1 text-xs font-medium text-[#d97706]">
                        <Clock className="w-3.5 h-3.5" />
                        Contestation en cours
                      </span>
                    </div>
                  )}

                  {user.suspension_appeal_status === 'rejected' && (
                    <div className="border-t border-[#1f1f26]/70 px-5 py-3.5 space-y-2 bg-[#1a0d10]">
                      <span className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/15 px-2.5 py-1 text-xs font-semibold text-rose-300">
                        <XCircle className="w-3.5 h-3.5" />
                        Contestation refusée — Décision définitive
                      </span>
                      {user.suspension_appeal_reply && (
                        <p className="text-xs sm:text-sm text-rose-100/90 whitespace-pre-line leading-relaxed">
                          {user.suspension_appeal_reply}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}

              {!user.is_suspended && user.suspension_appeal_status === 'accepted' && (
                <div className="rounded-xl border border-[#1f1f26]/70 px-5 py-3.5 space-y-2 bg-[#0b1a14]">
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-300">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Contestation acceptée — Suspension levée
                  </span>
                  {user.suspension_appeal_reply && (
                    <p className="text-xs sm:text-sm text-emerald-100/90 whitespace-pre-line leading-relaxed">
                      {user.suspension_appeal_reply}
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Warnings History — compact click-to-expand */}
            <div className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-sm font-semibold text-white">
                  Historique des avertissements ({warningsList.length})
                </h3>
                <span className="text-[11px] text-[#a1a1aa]">
                  Cliquez sur une ligne pour voir les détails ou contester
                </span>
              </div>

              {warningsList.length === 0 ? (
                <p className="text-xs text-[#71717a] py-2">
                  Aucun avertissement enregistré — votre compte est en règle.
                </p>
              ) : (
                <div className="overflow-hidden rounded-xl border border-[#1f1f26] bg-[#050507] divide-y divide-[#1f1f26]">
                  {warningsList.map((w) => {
                    const isExpanded = expandedWarningId === w.id;
                    const isExpired =
                      !w.is_active &&
                      Boolean(w.expires_at) &&
                      Date.parse(String(w.expires_at)) <= Date.now();
                    return (
                      <div key={w.id}>
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedWarningId((prev) => (prev === w.id ? null : w.id))
                          }
                          className="w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-2 hover:bg-white/[0.02] cursor-pointer"
                        >
                          <div className="flex flex-wrap items-center gap-2 text-xs min-w-0">
                            <span
                              className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${
                                w.severity === 'Grave'
                                  ? 'border-rose-500/35 bg-rose-500/10 text-rose-300'
                                  : w.severity === 'Modéré'
                                  ? 'border-amber-500/35 bg-amber-500/10 text-amber-300'
                                  : 'border-sky-500/35 bg-sky-500/10 text-sky-300'
                              }`}
                            >
                              {w.severity}
                            </span>
                            <span
                              className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${
                                w.is_active
                                  ? 'border-orange-500/35 bg-orange-500/10 text-orange-300'
                                  : 'border-zinc-700 bg-zinc-900 text-zinc-400'
                              }`}
                            >
                              {w.is_active ? 'Actif (7j)' : isExpired ? 'Expiré' : 'Résolu'}
                            </span>
                            {w.appeal_status === 'pending' && (
                              <span className="rounded-md border border-amber-700/45 bg-amber-600/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#d97706]">
                                Contestation
                              </span>
                            )}
                            <span className="text-[#e4e4e7] truncate max-w-[300px]">
                              {w.reason}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0 text-[11px] text-[#71717a]">
                            <span className="tabular-nums">{formatDateTime(w.created_at)}</span>
                            <ChevronDown
                              className={`w-3.5 h-3.5 transition-transform ${
                                isExpanded ? 'rotate-180 text-[#d97706]' : ''
                              }`}
                            />
                          </div>
                        </button>

                        {isExpanded && (
                          <div className="border-t border-[#1f1f26] bg-[#0a0a0e]">
                            <div className="px-3.5 py-3 space-y-2 text-xs">
                              <p className="text-white leading-relaxed whitespace-pre-line">
                                {w.reason}
                              </p>
                              <p className="text-[11px] text-[#71717a]">
                                Émis par <span className="text-zinc-300">{w.admin_name || 'Staff'}</span>{' '}
                                · {formatDateTime(w.created_at)}
                                {w.is_active && w.expires_at
                                  ? ` · Retiré automatiquement le ${formatDateTime(w.expires_at)}`
                                  : ''}
                              </p>
                            </div>

                            {w.is_active &&
                              (!w.appeal_status || w.appeal_status === 'none') && (
                                <div className="border-t border-[#1f1f26]/70 px-5 py-2.5 flex items-center justify-end bg-[#0a0a0d]">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSanctionAppealTarget({ type: 'warning', warning: w });
                                      setSanctionAppealInput('');
                                      setSanctionAppealError(null);
                                    }}
                                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#a1a1aa] hover:text-[#d97706] transition-colors cursor-pointer"
                                  >
                                    <MessageSquare className="w-3.5 h-3.5" />
                                    Contester la décision du staff
                                  </button>
                                </div>
                              )}

                            {w.appeal_status === 'pending' && (
                              <div className="border-t border-[#1f1f26]/70 px-5 py-2.5 flex flex-wrap items-center justify-between gap-2 bg-[#0a0a0d]">
                                <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-700/40 bg-amber-600/10 px-2.5 py-1 text-xs font-medium text-[#d97706]">
                                  <Clock className="w-3.5 h-3.5" />
                                  Contestation en cours
                                </span>
                              </div>
                            )}

                            {w.appeal_status === 'accepted' && (
                              <div className="border-t border-[#1f1f26]/70 px-5 py-3.5 space-y-2 bg-[#0b1a14]">
                                <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-300">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Contestation acceptée — Avertissement résolu
                                </span>
                                {w.appeal_reply && (
                                  <p className="text-xs sm:text-sm text-emerald-100/90 whitespace-pre-line leading-relaxed">
                                    {w.appeal_reply}
                                  </p>
                                )}
                              </div>
                            )}

                            {w.appeal_status === 'rejected' && (
                              <div className="border-t border-[#1f1f26]/70 px-5 py-3.5 space-y-2 bg-[#1a0d10]">
                                <span className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/15 px-2.5 py-1 text-xs font-semibold text-rose-300">
                                  <XCircle className="w-3.5 h-3.5" />
                                  Contestation refusée — Décision définitive
                                </span>
                                {w.appeal_reply && (
                                  <p className="text-xs sm:text-sm text-rose-100/90 whitespace-pre-line leading-relaxed">
                                    {w.appeal_reply}
                                  </p>
                                )}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Tab 4: Paramètres */}
        {activeTab === 'settings' && (
          <div className="min-w-0 max-w-xl rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-6 sm:p-8 space-y-6">
            <div>
              <h2 className="font-display text-xl font-semibold text-white">
                Paramètres du compte
              </h2>
              <p className="mt-1 text-sm text-[#a1a1aa]">
                Modifiez votre pseudo affiché ou mettez à jour votre mot de passe.
              </p>
            </div>

            {user.is_suspended && (
              <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
                La modification de votre profil est désactivée pendant la suspension de votre
                compte.
              </div>
            )}

            {settingsError && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
                {settingsError}
              </div>
            )}
            {settingsSuccess && (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
                {settingsSuccess}
              </div>
            )}

            <form onSubmit={handleUpdateSettings} className="space-y-5">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#a1a1aa]">
                  Adresse e-mail (non modifiable)
                </label>
                <input
                  type="email"
                  value={user.email}
                  readOnly
                  className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3.5 py-2.5 text-sm text-neutral-500 cursor-not-allowed"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="settings-pseudo" className="block text-xs font-medium text-neutral-300">
                  Pseudo
                </label>
                <input
                  id="settings-pseudo"
                  type="text"
                  required
                  minLength={2}
                  maxLength={32}
                  disabled={Boolean(user.is_suspended)}
                  value={settingsPseudo}
                  onChange={(e) => setSettingsPseudo(e.target.value)}
                  className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3.5 py-2.5 text-sm text-white focus:border-amber-600 focus:outline-none disabled:opacity-50"
                />
              </div>

              <div className="pt-4 border-t border-[#1f1f26] space-y-4">
                <p className="text-xs font-semibold text-white">
                  Changer de mot de passe (optionnel)
                </p>
                <div className="space-y-1.5">
                  <label
                    htmlFor="settings-current-pw"
                    className="block text-xs font-medium text-neutral-300"
                  >
                    Mot de passe actuel
                  </label>
                  <input
                    id="settings-current-pw"
                    type="password"
                    disabled={Boolean(user.is_suspended)}
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Requis pour changer le mot de passe"
                    className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3.5 py-2.5 text-sm text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none disabled:opacity-50"
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="settings-new-pw"
                    className="block text-xs font-medium text-neutral-300"
                  >
                    Nouveau mot de passe
                  </label>
                  <input
                    id="settings-new-pw"
                    type="password"
                    minLength={6}
                    disabled={Boolean(user.is_suspended)}
                    value={settingsNewPassword}
                    onChange={(e) => setSettingsNewPassword(e.target.value)}
                    placeholder="Minimum 6 caractères"
                    className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3.5 py-2.5 text-sm text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none disabled:opacity-50"
                  />
                </div>
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  disabled={settingsSaving || Boolean(user.is_suspended)}
                  className="rounded-xl bg-amber-600 hover:bg-amber-700 px-5 py-2.5 text-sm font-semibold text-[#050507] disabled:opacity-50 transition-colors duration-200 cursor-pointer"
                >
                  {settingsSaving ? 'Enregistrement...' : 'Enregistrer les modifications'}
                </button>
              </div>
            </form>
          </div>
        )}
        {/* Appeal Modal */}
        {appealTargetApp && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="appeal-modal-title"
          >
            <div className="w-full max-w-lg rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-6 space-y-5">
              <div className="flex items-start justify-between gap-4 pb-3 border-b border-[#1f1f26]">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#d97706]">
                    Contestation de décision
                  </p>
                  <h3
                    id="appeal-modal-title"
                    className="font-display text-lg font-bold text-white mt-1"
                  >
                    Dossier #{appealTargetApp.id} — {appealTargetApp.position}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setAppealTargetApp(null);
                    setAppealError(null);
                  }}
                  aria-label="Fermer la fenêtre"
                  className="rounded-lg border border-zinc-800 bg-[#121216] p-1.5 text-[#a1a1aa] hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSubmitAppeal} className="space-y-4">
                <p className="text-xs text-[#a1a1aa] leading-relaxed">
                  Expliquez calmement et précisément pourquoi vous souhaitez que l’équipe réexamine
                  votre candidature. Votre message sera transmis au staff et la réponse sera
                  affichée directement ici dans votre Espace Joueur.
                </p>

                <div className="space-y-1.5">
                  <label
                    htmlFor="appeal-message-textarea"
                    className="block text-xs font-semibold text-white"
                  >
                    Votre message de contestation <span className="text-rose-400">*</span>
                  </label>
                  <textarea
                    id="appeal-message-textarea"
                    rows={5}
                    required
                    minLength={10}
                    maxLength={2000}
                    value={appealMessageInput}
                    onChange={(e) => setAppealMessageInput(e.target.value)}
                    placeholder="Précisez les éléments que vous souhaitez apporter ou clarifier..."
                    className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3.5 py-2.5 text-sm text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                  />
                </div>

                {appealError && (
                  <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
                    {appealError}
                  </div>
                )}

                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setAppealTargetApp(null);
                      setAppealError(null);
                    }}
                    className="rounded-xl border border-zinc-800 bg-[#121216] px-4 py-2 text-xs font-semibold text-[#e4e4e7] hover:border-zinc-700 hover:text-white cursor-pointer"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    disabled={appealSubmitting}
                    className="rounded-xl bg-amber-600 hover:bg-amber-700 px-4 py-2 text-xs font-semibold text-[#050507] disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    {appealSubmitting ? 'Envoi...' : 'Envoyer la contestation'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
        {/* Sanction Appeal Modal (warning or suspension) — matching application appeal modal */}
        {sanctionAppealTarget && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="sanction-appeal-modal-title"
          >
            <div className="w-full max-w-lg rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-6 space-y-5">
              <div className="flex items-start justify-between gap-4 pb-3 border-b border-[#1f1f26]">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#d97706]">
                    Contestation de décision
                  </p>
                  <h3
                    id="sanction-appeal-modal-title"
                    className="font-display text-lg font-bold text-white mt-1"
                  >
                    {sanctionAppealTarget.type === 'suspension'
                      ? 'Suspension du compte'
                      : `Avertissement #${sanctionAppealTarget.warning.id} — ${sanctionAppealTarget.warning.severity}`}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSanctionAppealTarget(null);
                    setSanctionAppealError(null);
                  }}
                  aria-label="Fermer la fenêtre"
                  className="rounded-lg border border-zinc-800 bg-[#121216] p-1.5 text-[#a1a1aa] hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSubmitSanctionAppeal} className="space-y-4">
                <p className="text-xs text-[#a1a1aa] leading-relaxed">
                  Expliquez calmement et précisément pourquoi vous souhaitez que l’équipe réexamine
                  cette décision. Votre message sera transmis au staff et la réponse sera
                  affichée directement ici dans votre Espace Joueur.
                </p>

                <div className="space-y-1.5">
                  <label
                    htmlFor="sanction-appeal-textarea"
                    className="block text-xs font-semibold text-white"
                  >
                    Votre message de contestation <span className="text-rose-400">*</span>
                  </label>
                  <textarea
                    id="sanction-appeal-textarea"
                    rows={5}
                    required
                    minLength={10}
                    maxLength={2000}
                    value={sanctionAppealInput}
                    onChange={(e) => setSanctionAppealInput(e.target.value)}
                    placeholder="Précisez les éléments que vous souhaitez apporter ou clarifier..."
                    className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3.5 py-2.5 text-sm text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                  />
                </div>

                {sanctionAppealError && (
                  <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
                    {sanctionAppealError}
                  </div>
                )}

                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSanctionAppealTarget(null);
                      setSanctionAppealError(null);
                    }}
                    className="rounded-xl border border-zinc-800 bg-[#121216] px-4 py-2 text-xs font-semibold text-[#e4e4e7] hover:border-zinc-700 hover:text-white cursor-pointer"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    disabled={sanctionAppealSubmitting}
                    className="rounded-xl bg-amber-600 hover:bg-amber-700 px-4 py-2 text-xs font-semibold text-[#050507] disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    {sanctionAppealSubmitting ? 'Envoi...' : 'Envoyer la contestation'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  // --- Unauthenticated View (Login / Register / 6-digit Verify / Forgot / Reset) ---
  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12 sm:py-16 overflow-x-hidden max-w-full">
      <div className="min-w-0 mx-auto max-w-md space-y-6">
        <div className="text-center space-y-2">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#d97706]">
            Espace Joueur
          </p>
          <h1 className="font-display text-3xl font-bold tracking-tight text-white">
            {authMode === 'login' && 'Connexion à votre compte'}
            {authMode === 'register' && 'Créer un compte joueur'}
            {authMode === 'verify' && 'Vérification par e-mail'}
            {authMode === 'forgot' && 'Mot de passe oublié'}
            {authMode === 'reset' && 'Nouveau mot de passe'}
          </h1>
          <p className="text-sm text-[#a1a1aa]">
            {authMode === 'login' &&
              'Accédez à vos candidatures et gérez vos paramètres Nocturna Roleplay.'}
            {authMode === 'register' &&
              'Un code de validation à 6 chiffres (valable 20 min) vous sera envoyé par e-mail.'}
            {authMode === 'verify' &&
              `Saisissez le code à 6 chiffres envoyé à ${email || 'votre adresse e-mail'}.`}
            {authMode === 'forgot' &&
              'Recevez un code à 6 chiffres valable 20 min pour réinitialiser votre accès.'}
            {authMode === 'reset' &&
              'Entrez le code reçu par e-mail et définissez votre nouveau mot de passe.'}
          </p>
        </div>

        {(authMode === 'login' || authMode === 'register') && (
          <div className="grid grid-cols-2 gap-1 rounded-xl border border-[#1f1f26] bg-[#0c0c0f] p-1">
            <button
              type="button"
              onClick={() => switchMode('login')}
              className={`rounded-lg py-2 text-xs font-semibold transition-colors cursor-pointer ${
                authMode === 'login'
                  ? 'bg-amber-600 text-[#050507]'
                  : 'text-[#a1a1aa] hover:text-white'
              }`}
            >
              Connexion
            </button>
            <button
              type="button"
              onClick={() => switchMode('register')}
              className={`rounded-lg py-2 text-xs font-semibold transition-colors cursor-pointer ${
                authMode === 'register'
                  ? 'bg-amber-600 text-[#050507]'
                  : 'text-[#a1a1aa] hover:text-white'
              }`}
            >
              Inscription
            </button>
          </div>
        )}

        <div className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-6 sm:p-8 space-y-5">
          {authError && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
              {authError}
            </div>
          )}
          {authNotice && (
            <div className="rounded-xl border border-amber-700/35 bg-amber-600/10 px-4 py-3 text-sm text-amber-200/90">
              {authNotice}
            </div>
          )}

          {/* Mode: Login */}
          {authMode === 'login' && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="login-email" className="block text-xs font-medium text-neutral-300">
                  Adresse e-mail
                </label>
                <input
                  id="login-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="vous@exemple.com"
                  className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3.5 py-2.5 text-sm text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="login-password" className="block text-xs font-medium text-neutral-300">
                    Mot de passe
                  </label>
                  <button
                    type="button"
                    onClick={() => switchMode('forgot')}
                    className="text-xs font-medium text-[#d97706] hover:text-[#b45309] cursor-pointer"
                  >
                    Mot de passe oublié ?
                  </button>
                </div>
                <input
                  id="login-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Votre mot de passe"
                  className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3.5 py-2.5 text-sm text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={authLoading}
                className="w-full rounded-xl bg-amber-600 hover:bg-amber-700 py-2.5 text-sm font-semibold text-[#050507] disabled:opacity-50 transition-colors duration-200 cursor-pointer"
              >
                {authLoading ? 'Connexion...' : 'Se connecter'}
              </button>
            </form>
          )}

          {/* Mode: Register */}
          {authMode === 'register' && (
            <form onSubmit={handleRegister} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="reg-pseudo" className="block text-xs font-medium text-neutral-300">
                  Pseudo RP / Joueur
                </label>
                <input
                  id="reg-pseudo"
                  type="text"
                  required
                  minLength={2}
                  maxLength={32}
                  value={pseudo}
                  onChange={(e) => setPseudo(e.target.value)}
                  placeholder="Ex: Kaelen Vance"
                  className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3.5 py-2.5 text-sm text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="reg-email" className="block text-xs font-medium text-neutral-300">
                  Adresse e-mail
                </label>
                <input
                  id="reg-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="vous@exemple.com"
                  className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3.5 py-2.5 text-sm text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="reg-password" className="block text-xs font-medium text-neutral-300">
                  Mot de passe (minimum 6 caractères)
                </label>
                <input
                  id="reg-password"
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Choisissez un mot de passe sécurisé"
                  className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3.5 py-2.5 text-sm text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={authLoading}
                className="w-full rounded-xl bg-amber-600 hover:bg-amber-700 py-2.5 text-sm font-semibold text-[#050507] disabled:opacity-50 transition-colors duration-200 cursor-pointer"
              >
                {authLoading ? 'Envoi du code...' : 'Créer mon compte'}
              </button>
            </form>
          )}

          {/* Mode: 6-digit Verification */}
          {authMode === 'verify' && (
            <form onSubmit={handleVerifyCode} className="space-y-5">
              <div className="flex items-center gap-3 text-xs text-[#a1a1aa]">
                <MailCheck className="w-4 h-4 text-[#d97706] shrink-0" />
                <span>Code à 6 chiffres valable 20 minutes</span>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="verify-email" className="block text-xs font-medium text-neutral-300">
                  Adresse e-mail du compte
                </label>
                <input
                  id="verify-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="vous@exemple.com"
                  className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3.5 py-2.5 text-sm text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="verify-code" className="block text-xs font-medium text-neutral-300">
                  Code de vérification
                </label>
                <input
                  id="verify-code"
                  type="text"
                  inputMode="numeric"
                  pattern="\d{6}"
                  maxLength={6}
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-4 py-3 text-center font-mono text-2xl font-bold tracking-[0.35em] text-[#d97706] tabular-nums placeholder:text-neutral-700 focus:border-amber-600 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={authLoading || code.length !== 6 || !email.trim()}
                className="w-full rounded-xl bg-amber-600 hover:bg-amber-700 py-2.5 text-sm font-semibold text-[#050507] disabled:opacity-50 transition-colors duration-200 cursor-pointer"
              >
                {authLoading ? 'Vérification...' : 'Valider le compte'}
              </button>

              <div className="flex items-center justify-between pt-2 border-t border-[#1f1f26] text-xs">
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="inline-flex items-center gap-1 text-[#a1a1aa] hover:text-white cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Retour
                </button>
                <button
                  type="button"
                  onClick={handleResendCode}
                  disabled={resendLoading || !email.trim()}
                  className="font-semibold text-[#d97706] hover:text-[#b45309] disabled:opacity-50 cursor-pointer"
                >
                  {resendLoading ? 'Envoi...' : 'Renvoyer un nouveau code'}
                </button>
              </div>
            </form>
          )}

          {/* Mode: Forgot Password */}
          {authMode === 'forgot' && (
            <form onSubmit={handleForgotPassword} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="forgot-email" className="block text-xs font-medium text-neutral-300">
                  Adresse e-mail du compte
                </label>
                <input
                  id="forgot-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="vous@exemple.com"
                  className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3.5 py-2.5 text-sm text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={authLoading}
                className="w-full rounded-xl bg-amber-600 hover:bg-amber-700 py-2.5 text-sm font-semibold text-[#050507] disabled:opacity-50 transition-colors duration-200 cursor-pointer"
              >
                {authLoading ? 'Envoi en cours...' : 'Envoyer le code de récupération'}
              </button>

              <button
                type="button"
                onClick={() => switchMode('login')}
                className="inline-flex items-center gap-1 text-xs text-[#a1a1aa] hover:text-white cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Retour à la connexion
              </button>
            </form>
          )}

          {/* Mode: Reset Password */}
          {authMode === 'reset' && (
            <form onSubmit={handleResetPassword} className="space-y-4">
              <div className="flex items-center gap-2 text-xs text-[#a1a1aa]">
                <KeyRound className="w-4 h-4 text-[#d97706] shrink-0" />
                <span>Code à 6 chiffres valable 20 minutes</span>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="reset-code" className="block text-xs font-medium text-neutral-300">
                  Code à 6 chiffres
                </label>
                <input
                  id="reset-code"
                  type="text"
                  inputMode="numeric"
                  pattern="\d{6}"
                  maxLength={6}
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-4 py-2.5 text-center font-mono text-xl font-bold tracking-[0.3em] text-[#d97706] tabular-nums focus:border-amber-600 focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="reset-pw" className="block text-xs font-medium text-neutral-300">
                  Nouveau mot de passe
                </label>
                <input
                  id="reset-pw"
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimum 6 caractères"
                  className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3.5 py-2.5 text-sm text-white focus:border-amber-600 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={authLoading || code.length !== 6}
                className="w-full rounded-xl bg-amber-600 hover:bg-amber-700 py-2.5 text-sm font-semibold text-[#050507] disabled:opacity-50 transition-colors duration-200 cursor-pointer"
              >
                {authLoading ? 'Mise à jour...' : 'Réinitialiser le mot de passe'}
              </button>

              <button
                type="button"
                onClick={() => switchMode('login')}
                className="inline-flex items-center gap-1 text-xs text-[#a1a1aa] hover:text-white cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Annuler
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
