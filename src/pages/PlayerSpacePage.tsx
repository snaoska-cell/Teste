import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  FileText,
  KeyRound,
  MailCheck,
  MessageSquare,
  RefreshCw,
  Settings,
  Ticket,
  X,
  XCircle,
} from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import { PlayerTicketsPanel } from '../components/PlayerTicketsPanel';
import { PART_A_CRITERIA, PART_B_CRITERIA, SCORING_CRITERIA } from '../lib/scoring';
import type { ApplicationRecord, ApplicationStatus, PageRoute, UserProfile } from '../types';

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
type AccountTab = 'applications' | 'tickets' | 'settings';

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

  // Appeal modal states
  const [appealTargetApp, setAppealTargetApp] = useState<ApplicationRecord | null>(null);
  const [appealMessageInput, setAppealMessageInput] = useState('');
  const [appealSubmitting, setAppealSubmitting] = useState(false);
  const [appealError, setAppealError] = useState<string | null>(null);
  const [appealSuccess, setAppealSuccess] = useState<string | null>(null);

  // Settings states
  const [settingsPseudo, setSettingsPseudo] = useState(user?.pseudo || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [settingsNewPassword, setSettingsNewPassword] = useState('');
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [settingsSuccess, setSettingsSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      setSettingsPseudo(user.pseudo);
    }
  }, [user]);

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
    }
  }, [user, token, pendingTicketAuth, onClearPendingTicketAuth]);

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
      if (pendingOfferId) {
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

  // --- Authenticated Account View ---
  if (user && token) {
    return (
      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12 sm:py-16 space-y-10 overflow-x-hidden max-w-full">
        {/* Account Header */}
        <div className="min-w-0 flex flex-col sm:flex-row sm:items-end justify-between gap-6 pb-8 border-b border-[#1f1f26]">
          <div className="min-w-0 space-y-2">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#d97706]">
              Espace Joueur
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white break-words">
              Mon compte — {user.pseudo}
            </h1>
            <p className="text-sm text-[#a1a1aa] break-all">{user.email}</p>
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[#1f1f26] bg-[#0c0c0f] p-1 self-start sm:self-auto">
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

        {/* Tab 3: Paramètres */}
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
                  value={settingsPseudo}
                  onChange={(e) => setSettingsPseudo(e.target.value)}
                  className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3.5 py-2.5 text-sm text-white focus:border-amber-600 focus:outline-none"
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
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Requis pour changer le mot de passe"
                    className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3.5 py-2.5 text-sm text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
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
                    value={settingsNewPassword}
                    onChange={(e) => setSettingsNewPassword(e.target.value)}
                    placeholder="Minimum 6 caractères"
                    className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3.5 py-2.5 text-sm text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  disabled={settingsSaving}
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
