import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowLeft,
  Award,
  Ban,
  BookOpen,
  Briefcase,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  Database,
  Download,
  ExternalLink,
  FileText,
  HelpCircle,
  KeyRound,
  LifeBuoy,
  Lock,
  LogOut,
  MailCheck,
  MessageSquare,
  MonitorSmartphone,
  PauseCircle,
  RefreshCw,
  Send,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Ticket,
  Trash2,
  Unlock,
  User,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import {
  BADGE_COLOR_META,
  BADGE_MODE_META,
  BadgeChip,
  BadgeIcon,
  formatBadgeAwardSource,
} from '../components/BadgeVisual';
import { PlayerTicketsPanel, TICKET_CATEGORIES } from '../components/PlayerTicketsPanel';
import { PART_A_CRITERIA, PART_B_CRITERIA, SCORING_CRITERIA } from '../lib/scoring';
import type {
  AccountStandingStatus,
  ApplicationRecord,
  ApplicationStatus,
  PageRoute,
  PlayerBadgeStatusItem,
  TicketRecord,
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
  onAccountDeleted: () => void;
  onLogout?: () => void;
  onNavigate: (route: PageRoute) => void;
}

type AuthMode = 'login' | 'register' | 'verify' | '2fa' | 'forgot' | 'reset' | 'recovery_key';
type AccountTab =
  | 'profile'
  | 'applications'
  | 'tickets'
  | 'badges'
  | 'status'
  | 'security'
  | 'devices'
  | 'assistance'
  | 'faq'
  | 'account';

const PLAYER_ASSISTANCE_FAQ = [
  {
    q: 'Comment contacter rapidement le staff ou signaler un problème ?',
    a: 'Utilisez le formulaire d’assistance directement sur cette page pour envoyer votre demande à l’administration. Vous pouvez suivre les réponses en direct dans « Mes tickets », avec une prise en charge habituelle sous 24 heures.',
  },
  {
    q: 'Que se passe-t-il quand je mets mon compte en pause ?',
    a: 'Vos candidatures passées, badges, tickets et historique sont intégralement conservés. Pendant la pause, l’ouverture de nouveaux tickets, les candidatures et la modification du profil sont bloquées jusqu’à la date choisie ou votre réactivation manuelle.',
  },
  {
    q: 'Quel est le délai après une candidature refusée ?',
    a: 'Si votre candidature est refusée, vous devez patienter 10 jours avant de pouvoir postuler de nouveau au même poste. Vous pouvez toutefois contester une décision une fois depuis votre suivi de candidatures.',
  },
  {
    q: 'Comment fonctionne la sécurité à deux facteurs (2FA) par e-mail ?',
    a: 'Une fois activée dans la section « Sécurité & 2FA », chaque nouvelle connexion demandera votre mot de passe puis un code unique à 6 chiffres valable 10 minutes envoyé sur votre adresse e-mail vérifiée.',
  },
  {
    q: 'Comment réclamer un badge ou contester un avertissement ?',
    a: 'Rendez-vous dans « Mes badges » pour réclamer automatiquement les distinctions débloquées. Pour un avertissement ou une suspension, ouvrez « Statut du compte » et cliquez sur la ligne concernée pour soumettre une contestation.',
  },
] as const;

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
  onAccountDeleted,
  onLogout,
  onNavigate,
}: PlayerSpacePageProps) {
  // Auth states
  const [authMode, setAuthMode] = useState<AuthMode>('login');
  const [pseudo, setPseudo] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [twoFactorToken, setTwoFactorToken] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [resendLoading, setResendLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  // Account dashboard states
  const [activeTab, setActiveTab] = useState<AccountTab>('profile');
  const [mobileView, setMobileView] = useState<'menu' | 'detail'>('menu');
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

  // Settings & Security states
  const [expandedFaqIndex, setExpandedFaqIndex] = useState<number | null>(null);
  const [editingPseudo, setEditingPseudo] = useState(false);
  const [editingPassword, setEditingPassword] = useState(false);
  const [assistComposerOpen, setAssistComposerOpen] = useState(false);
  const [ticketQuickCategory, setTicketQuickCategory] = useState<string | undefined>(undefined);
  const [openTicketFormSignal, setOpenTicketFormSignal] = useState(0);
  const [copiedField, setCopiedField] = useState<'id' | 'email' | null>(null);

  // Embedded quick assistance ticket form states
  const [assistCategory, setAssistCategory] = useState<string>(TICKET_CATEGORIES[0]);
  const [assistSubject, setAssistSubject] = useState('');
  const [assistMessage, setAssistMessage] = useState('');
  const [assistSending, setAssistSending] = useState(false);
  const [assistError, setAssistError] = useState<string | null>(null);
  const [assistCreatedTicket, setAssistCreatedTicket] = useState<TicketRecord | null>(null);

  const [settingsPseudo, setSettingsPseudo] = useState(user?.pseudo || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [settingsNewPassword, setSettingsNewPassword] = useState('');
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [settingsSuccess, setSettingsSuccess] = useState<string | null>(null);

  // Email 2FA setup / disable states
  const [twoFactorStep, setTwoFactorStep] = useState<'idle' | 'start' | 'verify_code' | 'disable'>('idle');
  const [twoFactorPassword, setTwoFactorPassword] = useState('');
  const [twoFactorCodeInput, setTwoFactorCodeInput] = useState('');
  const [twoFactorBusy, setTwoFactorBusy] = useState(false);
  const [twoFactorError, setTwoFactorError] = useState<string | null>(null);
  const [twoFactorSuccess, setTwoFactorSuccess] = useState<string | null>(null);

  // Recovery Key (Secret Key) states
  const [recoveryKeyInput, setRecoveryKeyInput] = useState('');
  const [recoveryDrawerOpen, setRecoveryDrawerOpen] = useState(false);
  const [recoveryPassword, setRecoveryPassword] = useState('');
  const [recoveryBusy, setRecoveryBusy] = useState(false);
  const [recoveryError, setRecoveryError] = useState<string | null>(null);
  const [generatedRecoveryKey, setGeneratedRecoveryKey] = useState<string | null>(null);
  const [copiedRecoveryKey, setCopiedRecoveryKey] = useState(false);

  // Sessions & Export states
  const [revokingSessions, setRevokingSessions] = useState(false);
  const [exportingData, setExportingData] = useState(false);
  const [sessionsNotice, setSessionsNotice] = useState<string | null>(null);
  const [sessionsError, setSessionsError] = useState<string | null>(null);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  // Self-Suspend & Reactivate states
  const [selfSuspendOpen, setSelfSuspendOpen] = useState(false);
  const [selfSuspendDuration, setSelfSuspendDuration] = useState<'indefinite' | '7d' | '14d' | '30d'>('indefinite');
  const [selfSuspendReason, setSelfSuspendReason] = useState('');
  const [selfSuspendPassword, setSelfSuspendPassword] = useState('');
  const [selfSuspendBusy, setSelfSuspendBusy] = useState(false);
  const [reactivatePassword, setReactivatePassword] = useState('');
  const [reactivateBusy, setReactivateBusy] = useState(false);
  const [accountLifecycleError, setAccountLifecycleError] = useState<string | null>(null);
  const [accountLifecycleSuccess, setAccountLifecycleSuccess] = useState<string | null>(null);

  // Self-Delete states
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const handleCopyAccountField = async (field: 'id' | 'email', value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      setTimeout(() => setCopiedField((prev) => (prev === field ? null : prev)), 1800);
    } catch {
      // Clipboard blocked in non-HTTPS contexts
    }
  };

  const handleSendAssistTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setAssistError(null);
    setAssistCreatedTicket(null);
    setAssistSending(true);
    try {
      const res = await apiFetch<{ message: string; ticket: TicketRecord }>('/api/tickets', {
        method: 'POST',
        token,
        body: {
          category: assistCategory,
          subject: assistSubject.trim(),
          message: assistMessage.trim(),
        },
      });
      setAssistCreatedTicket(res.ticket);
      setAssistSubject('');
      setAssistMessage('');
      setAssistComposerOpen(false);
    } catch (err) {
      setAssistError(
        err instanceof ApiError ? err.message : "Impossible d'envoyer votre demande."
      );
    } finally {
      setAssistSending(false);
    }
  };

  const openSupportTicket = (category?: string) => {
    setTicketQuickCategory(category);
    setOpenTicketFormSignal((n) => n + 1);
    setMobileView('detail');
    setActiveTab('tickets');
  };

  // Badges states
  const [playerBadges, setPlayerBadges] = useState<PlayerBadgeStatusItem[]>([]);
  const [badgesLoading, setBadgesLoading] = useState(false);
  const [badgesError, setBadgesError] = useState<string | null>(null);
  const [badgesSuccess, setBadgesSuccess] = useState<string | null>(null);
  const [claimingBadgeId, setClaimingBadgeId] = useState<number | null>(null);

  const onUserUpdatedRef = useRef(onUserUpdated);
  onUserUpdatedRef.current = onUserUpdated;
  const focusedSuspendedRef = useRef(false);

  useEffect(() => {
    if (user) {
      setSettingsPseudo(user.pseudo);
    } else {
      focusedSuspendedRef.current = false;
      setMobileView('menu');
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

  const loadMyBadges = useCallback(async () => {
    if (!token) return;
    setBadgesLoading(true);
    setBadgesError(null);
    try {
      const res = await apiFetch<{ badges: PlayerBadgeStatusItem[]; user: UserProfile }>(
        '/api/my-badges',
        { token }
      );
      setPlayerBadges(res.badges || []);
      if (res.user) {
        onUserUpdatedRef.current(res.user);
      }
    } catch (err) {
      setBadgesError(
        err instanceof ApiError ? err.message : 'Erreur lors du chargement de vos badges.'
      );
    } finally {
      setBadgesLoading(false);
    }
  }, [token]);

  const handleClaimBadge = async (badgeId: number) => {
    if (!token) return;
    setBadgesError(null);
    setBadgesSuccess(null);
    setClaimingBadgeId(badgeId);
    try {
      const res = await apiFetch<{
        message: string;
        badges: PlayerBadgeStatusItem[];
        user: UserProfile;
      }>(`/api/my-badges/${badgeId}/claim`, {
        method: 'POST',
        token,
      });
      setPlayerBadges(res.badges || []);
      if (res.user) {
        onUserUpdatedRef.current(res.user);
      }
      setBadgesSuccess(res.message);
    } catch (err) {
      setBadgesError(
        err instanceof ApiError ? err.message : 'Impossible de réclamer ce badge pour le moment.'
      );
    } finally {
      setClaimingBadgeId(null);
    }
  };

  useEffect(() => {
    if (user && token && pendingTicketAuth) {
      setActiveTab('tickets');
      setMobileView('detail');
      onClearPendingTicketAuth();
      return;
    }
    if (user && token && user.is_suspended && !focusedSuspendedRef.current) {
      focusedSuspendedRef.current = true;
      setActiveTab('status');
      setMobileView('detail');
    }
  }, [user, token, pendingTicketAuth, onClearPendingTicketAuth]);

  useEffect(() => {
    if (token) {
      void refreshProfile();
      void loadMyBadges();
      void loadApplications();
    }
  }, [token, refreshProfile, loadMyBadges, loadApplications]);

  useEffect(() => {
    if (user && token && activeTab === 'applications') {
      loadApplications();
    }
    if (user && token && activeTab === 'badges') {
      void loadMyBadges();
    }
  }, [user, token, activeTab, loadApplications, loadMyBadges]);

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
      const res = await apiFetch<{
        token?: string;
        user?: UserProfile;
        requiresTwoFactor?: boolean;
        twoFactorToken?: string;
        email?: string;
        message?: string;
      }>('/api/auth/login', {
        method: 'POST',
        body: { email: email.trim(), password },
      });

      if (res.requiresTwoFactor && res.twoFactorToken) {
        setTwoFactorToken(res.twoFactorToken);
        if (res.email) setEmail(res.email);
        setCode('');
        setAuthMode('2fa');
        setAuthNotice(
          res.message ||
            "Un code de sécurité à 6 chiffres vient d'être envoyé à votre adresse e-mail."
        );
        return;
      }

      if (res.token && res.user) {
        onAuthSuccess(res.token, res.user);
        if (res.user.is_suspended) {
          focusedSuspendedRef.current = true;
          setActiveTab('status');
          setMobileView('detail');
        } else if (pendingOfferId) {
          onNavigate('/nous-rejoindre');
        } else if (pendingTicketAuth) {
          onClearPendingTicketAuth();
          setActiveTab('tickets');
          setMobileView('detail');
        }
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

  const handleVerifyTwoFactorLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthNotice(null);
    setAuthLoading(true);
    try {
      const res = await apiFetch<{ token: string; user: UserProfile }>('/api/auth/login-2fa', {
        method: 'POST',
        body: { twoFactorToken, code: code.trim() },
      });
      setTwoFactorToken('');
      setCode('');
      onAuthSuccess(res.token, res.user);
      if (res.user.is_suspended) {
        focusedSuspendedRef.current = true;
        setActiveTab('status');
        setMobileView('detail');
      } else if (pendingOfferId) {
        onNavigate('/nous-rejoindre');
      } else if (pendingTicketAuth) {
        onClearPendingTicketAuth();
        setActiveTab('tickets');
        setMobileView('detail');
      }
    } catch (err) {
      setAuthError(err instanceof ApiError ? err.message : 'Code 2FA invalide.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleResendTwoFactorCode = async () => {
    setAuthError(null);
    setAuthNotice(null);
    setResendLoading(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/resend-2fa-code', {
        method: 'POST',
        body: { twoFactorToken },
      });
      setAuthNotice(res.message);
    } catch (err) {
      setAuthError(err instanceof ApiError ? err.message : 'Impossible de renvoyer le code.');
    } finally {
      setResendLoading(false);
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
        setMobileView('detail');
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

  const handleResetWithRecoveryKey = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthNotice(null);
    setAuthLoading(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/recovery-key/reset', {
        method: 'POST',
        body: {
          email: email.trim(),
          recoveryKey: recoveryKeyInput.trim(),
          newPassword,
        },
      });
      setRecoveryKeyInput('');
      setNewPassword('');
      setPassword('');
      setAuthMode('login');
      setAuthNotice(res.message);
    } catch (err) {
      setAuthError(
        err instanceof ApiError ? err.message : 'Clé de sécurité invalide ou e-mail incorrect.'
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleUpdateSettings = async (e: React.FormEvent): Promise<boolean> => {
    e.preventDefault();
    if (!token) return false;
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
      return true;
    } catch (err) {
      setSettingsError(
        err instanceof ApiError ? err.message : 'Erreur lors de la mise à jour.'
      );
      return false;
    } finally {
      setSettingsSaving(false);
    }
  };

  const handleStartEnable2FA = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setTwoFactorError(null);
    setTwoFactorSuccess(null);
    setTwoFactorBusy(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/me/2fa/start-enable', {
        method: 'POST',
        token,
        body: { currentPassword: twoFactorPassword },
      });
      setTwoFactorPassword('');
      setTwoFactorCodeInput('');
      setTwoFactorStep('verify_code');
      setTwoFactorSuccess(res.message);
    } catch (err) {
      setTwoFactorError(
        err instanceof ApiError ? err.message : "Impossible d'envoyer le code de confirmation."
      );
    } finally {
      setTwoFactorBusy(false);
    }
  };

  const handleConfirmEnable2FA = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setTwoFactorError(null);
    setTwoFactorSuccess(null);
    setTwoFactorBusy(true);
    try {
      const res = await apiFetch<{ message: string; user: UserProfile }>(
        '/api/me/2fa/confirm-enable',
        {
          method: 'POST',
          token,
          body: { code: twoFactorCodeInput.trim() },
        }
      );
      onUserUpdated(res.user);
      setTwoFactorCodeInput('');
      setTwoFactorStep('idle');
      setTwoFactorSuccess(res.message);
    } catch (err) {
      setTwoFactorError(err instanceof ApiError ? err.message : 'Code de confirmation invalide.');
    } finally {
      setTwoFactorBusy(false);
    }
  };

  const handleDisable2FA = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setTwoFactorError(null);
    setTwoFactorSuccess(null);
    setTwoFactorBusy(true);
    try {
      const res = await apiFetch<{ message: string; user: UserProfile }>('/api/me/2fa/disable', {
        method: 'POST',
        token,
        body: { currentPassword: twoFactorPassword },
      });
      onUserUpdated(res.user);
      setTwoFactorPassword('');
      setTwoFactorStep('idle');
      setTwoFactorSuccess(res.message);
    } catch (err) {
      setTwoFactorError(
        err instanceof ApiError ? err.message : 'Impossible de désactiver la double authentification.'
      );
    } finally {
      setTwoFactorBusy(false);
    }
  };

  const handleRegenerateRecoveryKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setRecoveryError(null);
    setRecoveryBusy(true);
    try {
      const res = await apiFetch<{
        message: string;
        recovery_key: string;
        user: UserProfile;
      }>('/api/me/recovery-key/regenerate', {
        method: 'POST',
        token,
        body: { currentPassword: recoveryPassword },
      });
      onUserUpdated(res.user);
      setGeneratedRecoveryKey(res.recovery_key);
      setCopiedRecoveryKey(false);
      setRecoveryPassword('');
      setRecoveryDrawerOpen(false);
    } catch (err) {
      setRecoveryError(
        err instanceof ApiError ? err.message : 'Impossible de générer la clé de sécurité.'
      );
    } finally {
      setRecoveryBusy(false);
    }
  };

  const handleCopyRecoveryKey = async () => {
    if (!generatedRecoveryKey) return;
    try {
      await navigator.clipboard.writeText(generatedRecoveryKey);
      setCopiedRecoveryKey(true);
      setTimeout(() => setCopiedRecoveryKey(false), 2200);
    } catch {
      // Clipboard blocked
    }
  };

  const handleRevokeOtherSessions = async () => {
    if (!token) return;
    setSessionsError(null);
    setSessionsNotice(null);
    setRevokingSessions(true);
    try {
      const res = await apiFetch<{ message: string; user: UserProfile }>(
        '/api/me/sessions/revoke-others',
        { method: 'POST', token }
      );
      onUserUpdated(res.user);
      setSessionsNotice(res.message);
    } catch (err) {
      setSessionsError(
        err instanceof ApiError ? err.message : 'Impossible de déconnecter les autres sessions.'
      );
    } finally {
      setRevokingSessions(false);
    }
  };

  const handleExportMyData = async () => {
    if (!token) return;
    setExportError(null);
    setExportNotice(null);
    setExportingData(true);
    try {
      const response = await fetch('/api/me/export', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) {
        throw new Error('Impossible de télécharger vos données.');
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'nocturna-mon-compte.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setExportNotice('Archive de vos données téléchargée (nocturna-mon-compte.json).');
    } catch (err) {
      setExportError(err instanceof Error ? err.message : "Erreur lors de l'export.");
    } finally {
      setExportingData(false);
    }
  };

  const handleSelfSuspend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setAccountLifecycleError(null);
    setAccountLifecycleSuccess(null);
    setSelfSuspendBusy(true);
    try {
      const res = await apiFetch<{ message: string; user: UserProfile }>('/api/me/self-suspend', {
        method: 'POST',
        token,
        body: {
          currentPassword: selfSuspendPassword,
          duration: selfSuspendDuration,
          reason: selfSuspendReason.trim(),
        },
      });
      onUserUpdated(res.user);
      setSelfSuspendPassword('');
      setSelfSuspendReason('');
      setSelfSuspendOpen(false);
      setAccountLifecycleSuccess(res.message);
    } catch (err) {
      setAccountLifecycleError(
        err instanceof ApiError ? err.message : 'Impossible de suspendre le compte.'
      );
    } finally {
      setSelfSuspendBusy(false);
    }
  };

  const handleReactivateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setAccountLifecycleError(null);
    setAccountLifecycleSuccess(null);
    setReactivateBusy(true);
    try {
      const res = await apiFetch<{ message: string; user: UserProfile }>('/api/me/reactivate', {
        method: 'POST',
        token,
        body: { currentPassword: reactivatePassword },
      });
      onUserUpdated(res.user);
      setReactivatePassword('');
      setAccountLifecycleSuccess(res.message);
    } catch (err) {
      setAccountLifecycleError(
        err instanceof ApiError ? err.message : 'Impossible de réactiver votre compte.'
      );
    } finally {
      setReactivateBusy(false);
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setDeleteError(null);
    setDeleteBusy(true);
    try {
      const res = await apiFetch<{ ok: boolean; message: string }>('/api/me', {
        method: 'DELETE',
        token,
        body: {
          currentPassword: deletePassword,
          confirmation: deleteConfirmText.trim(),
        },
      });
      setDeletePassword('');
      setDeleteConfirmText('');
      setDeleteOpen(false);
      setPassword('');
      setAuthMode('login');
      setAuthError(null);
      setAuthNotice(res.message);
      onAccountDeleted();
    } catch (err) {
      setDeleteError(
        err instanceof ApiError ? err.message : 'Impossible de supprimer votre compte.'
      );
    } finally {
      setDeleteBusy(false);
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

    const claimableBadgesCount = playerBadges.filter((b) => b.can_claim).length;

    const selectAccountTab = (tab: AccountTab) => {
      setActiveTab(tab);
      setMobileView('detail');
      if (typeof window !== 'undefined' && window.innerWidth < 1024) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      if (tab === 'applications') void loadApplications();
      if (tab === 'badges') void loadMyBadges();
      if (tab === 'status') void refreshProfile();
    };

    type AccountNavItem = {
      key: string;
      id?: AccountTab;
      route?: PageRoute;
      label: string;
      icon: typeof User;
      badge?: string;
      tone?: 'amber' | 'rose' | 'neutral' | 'emerald';
    };

    const spaceNavItems: AccountNavItem[] = [
      { key: 'profile', id: 'profile', label: 'Mon compte', icon: User },
      {
        key: 'applications',
        id: 'applications',
        label: 'Mes candidatures',
        icon: FileText,
        badge: applications.length > 0 ? String(applications.length) : undefined,
        tone: 'neutral',
      },
      { key: 'tickets', id: 'tickets', label: 'Mes tickets', icon: Ticket },
      {
        key: 'badges',
        id: 'badges',
        label: 'Mes badges',
        icon: Award,
        badge: claimableBadgesCount > 0 ? String(claimableBadgesCount) : undefined,
        tone: 'amber',
      },
      {
        key: 'status',
        id: 'status',
        label: 'Statut du compte',
        icon: user.is_suspended
          ? Ban
          : activeWarningsCount > 0
          ? AlertTriangle
          : ShieldCheck,
        badge: user.is_suspended
          ? '!'
          : activeWarningsCount > 0
          ? `${activeWarningsCount}/${warnThreshold}`
          : undefined,
        tone: user.is_suspended ? 'rose' : activeWarningsCount > 0 ? 'amber' : undefined,
      },
    ];

    const settingsNavItems: AccountNavItem[] = [
      {
        key: 'security',
        id: 'security',
        label: 'Sécurité & 2FA',
        icon: Shield,
        badge: user.two_factor_enabled ? 'Actif' : undefined,
        tone: user.two_factor_enabled ? 'emerald' : 'neutral',
      },
      {
        key: 'devices',
        id: 'devices',
        label: 'Appareils connectés',
        icon: MonitorSmartphone,
        badge: String(user.active_sessions_count ?? 1),
        tone: 'neutral',
      },
      { key: 'account', id: 'account', label: 'Données & confidentialité', icon: Database },
    ];

    const communityNavItems: AccountNavItem[] = [
      { key: 'assistance', id: 'assistance', label: 'Assistance & support', icon: LifeBuoy },
      { key: 'faq', id: 'faq', label: 'Questions fréquentes', icon: HelpCircle },
      { key: 'route-rules', route: '/reglement', label: 'Règlement du serveur', icon: BookOpen },
      { key: 'route-team', route: '/equipe', label: 'Équipe du serveur', icon: Users },
      { key: 'route-join', route: '/nous-rejoindre', label: 'Recrutement & offres', icon: Briefcase },
    ];

    const allTabItems: AccountNavItem[] = [
      ...spaceNavItems,
      ...settingsNavItems,
      ...communityNavItems,
    ].filter((item) => Boolean(item.id));
    const currentNavItem = allTabItems.find((item) => item.id === activeTab) || spaceNavItems[0];
    const CurrentNavIcon = currentNavItem.icon;

    const handleNavItemPress = (item: AccountNavItem) => {
      if (item.route) {
        onNavigate(item.route);
        return;
      }
      if (item.id) {
        selectAccountTab(item.id);
      }
    };

    const renderNavButton = (item: AccountNavItem, fullWidth = true) => {
      const Icon = item.icon;
      const isActive = Boolean(item.id && activeTab === item.id);
      return (
        <button
          key={item.key}
          type="button"
          onClick={() => handleNavItemPress(item)}
          className={`flex items-center justify-between gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors cursor-pointer ${
            fullWidth ? 'w-full' : ''
          } ${
            isActive
              ? 'bg-[#1a1b21] text-white'
              : 'text-[#a1a1aa] hover:text-white hover:bg-white/[0.04]'
          }`}
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <Icon
              className={`w-4 h-4 shrink-0 ${
                isActive
                  ? 'text-[#d97706]'
                  : item.tone === 'rose'
                  ? 'text-rose-400'
                  : 'text-[#71717a]'
              }`}
            />
            <span className="truncate">{item.label}</span>
          </span>
          {item.badge ? (
            <span
              className={`rounded px-1.5 py-0.5 text-[10px] font-bold tabular-nums shrink-0 ${
                item.tone === 'rose'
                  ? 'bg-rose-500/20 text-rose-200'
                  : item.tone === 'emerald'
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : item.tone === 'amber'
                  ? 'bg-amber-500/20 text-amber-300'
                  : 'bg-[#252630] text-[#d4d4d8]'
              }`}
            >
              {item.badge}
            </span>
          ) : item.route ? (
            <ChevronRight className="w-3.5 h-3.5 text-[#52525b] shrink-0" />
          ) : null}
        </button>
      );
    };

    const renderMobileDiscordRow = (item: AccountNavItem) => {
      const Icon = item.icon;
      return (
        <button
          key={item.key}
          type="button"
          onClick={() => handleNavItemPress(item)}
          className="w-full flex items-center justify-between gap-3 px-4 py-3.5 text-left hover:bg-white/[0.04] active:bg-white/[0.06] transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-3.5 min-w-0">
            <Icon
              className={`w-5 h-5 shrink-0 ${
                item.tone === 'rose' ? 'text-rose-400' : 'text-[#e4e4e7]'
              }`}
            />
            <span className="text-[15px] font-medium text-white truncate">{item.label}</span>
          </span>
          <span className="flex items-center gap-2 shrink-0">
            {item.badge && (
              <span
                className={`rounded-md px-2 py-0.5 text-xs font-bold tabular-nums ${
                  item.tone === 'rose'
                    ? 'bg-rose-500/20 text-rose-200'
                    : item.tone === 'emerald'
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : item.tone === 'amber'
                    ? 'bg-amber-500/20 text-amber-300'
                    : 'bg-[#252630] text-[#e4e4e7]'
                }`}
              >
                {item.badge}
              </span>
            )}
            <ChevronRight className="w-4 h-4 text-[#71717a]" />
          </span>
        </button>
      );
    };

    return (
      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-8 sm:py-14 space-y-6 sm:space-y-8 overflow-x-hidden max-w-full">
        {/* Account Header (shown always on desktop; on mobile only at root menu) */}
        <div
          className={`${
            mobileView === 'detail' ? 'hidden lg:block' : 'block'
          } min-w-0 pb-6 sm:pb-7 border-b border-[#1f1f26]`}
        >
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#d97706]">
                Espace Membre
              </p>
              <span className="inline-flex items-center rounded-md border border-zinc-700/80 bg-zinc-900/80 px-2 py-0.5 text-[11px] font-semibold text-white">
                <StyledRoleText
                  text={user.role_name || 'Membre'}
                  html={user.role_name_html}
                />
              </span>
              <button
                type="button"
                onClick={() => selectAccountTab('status')}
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
            {(user.badges?.length ?? 0) > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                {user.badges?.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => selectAccountTab('badges')}
                    className="cursor-pointer transition-opacity hover:opacity-85"
                  >
                    <BadgeChip
                      name={b.name}
                      icon={b.icon}
                      color={b.color}
                      title={b.description || b.name}
                    />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Unified Discord-Style Espace Joueur Navigation + Focused Section */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Mobile Root Menu List (Exact Discord Mobile Grouped List Style) */}
          {mobileView === 'menu' && (
            <nav aria-label="Menu Espace Membre" className="lg:hidden space-y-6">
              {user.is_suspended && (
                <button
                  type="button"
                  onClick={() =>
                    selectAccountTab(user.self_suspended ? 'account' : 'status')
                  }
                  className="w-full rounded-2xl border border-rose-500/40 bg-rose-950/35 px-4 py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer"
                >
                  <span className="flex items-center gap-3 min-w-0">
                    {user.self_suspended ? (
                      <PauseCircle className="w-5 h-5 text-amber-400 shrink-0" />
                    ) : (
                      <Ban className="w-5 h-5 text-rose-400 shrink-0" />
                    )}
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-rose-200 truncate">
                        {user.self_suspended
                          ? 'Compte en pause — Réactiver'
                          : 'Compte suspendu — Voir le statut'}
                      </span>
                    </span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-rose-300 shrink-0" />
                </button>
              )}

              <div className="space-y-2">
                <p className="px-1 text-xs font-semibold text-[#949ba4]">Mon espace</p>
                <div className="rounded-2xl border border-[#1f1f26] bg-[#16171d] divide-y divide-[#23242c] overflow-hidden">
                  {spaceNavItems.map((item) => renderMobileDiscordRow(item))}
                </div>
              </div>

              <div className="space-y-2">
                <p className="px-1 text-xs font-semibold text-[#949ba4]">
                  Paramètres du compte
                </p>
                <div className="rounded-2xl border border-[#1f1f26] bg-[#16171d] divide-y divide-[#23242c] overflow-hidden">
                  {settingsNavItems.map((item) => renderMobileDiscordRow(item))}
                </div>
              </div>

              <div className="space-y-2">
                <p className="px-1 text-xs font-semibold text-[#949ba4]">
                  Support &amp; communauté
                </p>
                <div className="rounded-2xl border border-[#1f1f26] bg-[#16171d] divide-y divide-[#23242c] overflow-hidden">
                  {communityNavItems.map((item) => renderMobileDiscordRow(item))}
                </div>
              </div>

              {onLogout && (
                <div className="rounded-2xl border border-[#1f1f26] bg-[#16171d] overflow-hidden">
                  <button
                    type="button"
                    onClick={onLogout}
                    className="w-full flex items-center justify-between gap-3 px-4 py-3.5 text-left text-rose-400 hover:bg-rose-500/10 active:bg-rose-500/15 transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-3.5">
                      <LogOut className="w-5 h-5 shrink-0" />
                      <span className="text-[15px] font-medium">Se déconnecter</span>
                    </span>
                  </button>
                </div>
              )}
            </nav>
          )}

          {/* Desktop Sticky Discord Left Sidebar */}
          <aside className="hidden lg:block lg:col-span-3 lg:sticky lg:top-24">
            <nav
              aria-label="Navigation Espace Membre"
              className="border-r border-[#1f1f26] pr-5 space-y-5"
            >
              <div className="space-y-1">
                <p className="px-3 pb-1 text-[11px] font-bold uppercase tracking-[0.08em] text-[#71717a]">
                  Mon espace
                </p>
                {spaceNavItems.map((item) => renderNavButton(item))}
              </div>

              <div className="border-t border-[#1f1f26] pt-4 space-y-1">
                <p className="px-3 pb-1 text-[11px] font-bold uppercase tracking-[0.08em] text-[#71717a]">
                  Paramètres du compte
                </p>
                {settingsNavItems.map((item) => renderNavButton(item))}
              </div>

              <div className="border-t border-[#1f1f26] pt-4 space-y-1">
                <p className="px-3 pb-1 text-[11px] font-bold uppercase tracking-[0.08em] text-[#71717a]">
                  Support &amp; communauté
                </p>
                {communityNavItems.map((item) => renderNavButton(item))}
              </div>

              {onLogout && (
                <div className="border-t border-[#1f1f26] pt-4">
                  <button
                    type="button"
                    onClick={onLogout}
                    className="w-full flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 transition-colors cursor-pointer"
                  >
                    <span>Se déconnecter</span>
                    <LogOut className="w-4 h-4 shrink-0" />
                  </button>
                </div>
              )}
            </nav>
          </aside>

          {/* Right Content Column — Always visible on desktop; on mobile shown as dedicated sub-page with back header */}
          <div
            className={`${
              mobileView === 'menu' ? 'hidden lg:block' : 'block'
            } lg:col-span-9 min-w-0 space-y-6`}
          >
            {/* Mobile Sub-page Discord Back Header */}
            <div className="lg:hidden flex items-center justify-between gap-3 pb-4 border-b border-[#1f1f26]">
              <button
                type="button"
                onClick={() => {
                  setMobileView('menu');
                  if (typeof window !== 'undefined') {
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }
                }}
                className="inline-flex items-center gap-2 rounded-lg py-1 pr-2 text-sm font-semibold text-white hover:text-amber-400 transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4 text-[#a1a1aa]" />
                <span>Paramètres</span>
              </button>
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#e4e4e7] truncate">
                <CurrentNavIcon className="w-4 h-4 text-[#d97706] shrink-0" />
                <span className="truncate">{currentNavItem.label}</span>
              </span>
            </div>
            {user.is_suspended && activeTab !== 'status' && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-950/35 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  {user.self_suspended ? (
                    <PauseCircle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                  ) : (
                    <Ban className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                  )}
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-rose-200">
                      {user.self_suspended
                        ? 'Votre compte est actuellement mis en pause (auto-suspendu)'
                        : 'Votre compte est actuellement suspendu'}
                    </p>
                    <p className="text-xs text-rose-100/85">
                      Motif :{' '}
                      {user.suspension_reason ||
                        (user.self_suspended ? 'Mise en pause volontaire' : 'Sanction administrative')}
                      {user.suspended_until
                        ? ` · Expire le ${formatDateTime(user.suspended_until)}`
                        : ' · Durée indéterminée'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    selectAccountTab(user.self_suspended ? 'account' : 'status')
                  }
                  className="rounded-xl border border-rose-500/40 bg-rose-500/15 hover:bg-rose-500/25 px-4 py-2 text-xs font-semibold text-rose-200 transition-colors cursor-pointer shrink-0"
                >
                  {user.self_suspended ? 'Réactiver mon compte' : 'Voir le statut du compte'}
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
                  Consultez nos postes ouverts et rejoignez l’équipe de Nocturna.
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
                                      Pourquoi Nocturna ?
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
        {activeTab === 'tickets' && (
          <PlayerTicketsPanel
            token={token}
            initialCategory={ticketQuickCategory}
            openFormSignal={openTicketFormSignal}
          />
        )}

        {/* Tab 3: Statut du compte (style Discord) */}
        {activeTab === 'status' && (
          <div className="min-w-0 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-xl font-semibold text-white">
                  Statut du compte
                </h2>
                <p className="text-xs text-[#a1a1aa] mt-0.5">
                  Consultez l’état de votre dossier Nocturna, vos avertissements et toute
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
                        {user.self_suspended ? (
                          <PauseCircle className="w-4 h-4 text-amber-400" />
                        ) : (
                          <AlertOctagon className="w-4 h-4" />
                        )}
                        {user.self_suspended ? 'Compte en pause volontaire' : 'Compte suspendu'}
                      </span>
                      <span className="text-[#a1a1aa]">
                        {user.suspended_until
                          ? `Expire le ${formatDateTime(user.suspended_until)}`
                          : user.self_suspended
                          ? 'Jusqu’à votre réactivation'
                          : 'Durée : Permanente'}
                      </span>
                    </div>
                    <p className="text-xs text-white leading-relaxed">
                      <span className="text-[#a1a1aa]">Motif :</span>{' '}
                      {user.suspension_reason || 'Sanction prononcée par l’administration.'}
                    </p>
                    <p className="text-[11px] text-[#71717a]">
                      {user.self_suspended
                        ? `Mis en pause par vos soins${user.suspended_at ? ` le ${formatDateTime(user.suspended_at)}` : ''}`
                        : `Sanction appliquée par ${user.suspended_by_name || 'Administration'}${
                            user.suspended_at ? ` le ${formatDateTime(user.suspended_at)}` : ''
                          }`}
                    </p>
                  </div>

                  {user.self_suspended ? (
                    <form
                      onSubmit={handleReactivateAccount}
                      className="border-t border-[#1f1f26]/70 p-4 bg-[#0a0a0d] space-y-3"
                    >
                      {accountLifecycleError && (
                        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                          {accountLifecycleError}
                        </div>
                      )}
                      {accountLifecycleSuccess && (
                        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
                          {accountLifecycleSuccess}
                        </div>
                      )}
                      <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                        <input
                          type="password"
                          required
                          value={reactivatePassword}
                          onChange={(e) => setReactivatePassword(e.target.value)}
                          placeholder="Mot de passe actuel pour réactiver..."
                          className="flex-1 rounded-xl border border-[#1f1f26] bg-[#050507] px-3 py-2 text-xs text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                        />
                        <button
                          type="submit"
                          disabled={reactivateBusy || !reactivatePassword}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 transition-colors cursor-pointer shrink-0"
                        >
                          <Unlock className="w-3.5 h-3.5" />
                          {reactivateBusy ? 'Réactivation...' : 'Réactiver mon compte'}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <>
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
                    </>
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

        {/* Tab 3b: Mes badges */}
        {activeTab === 'badges' && (
          <div className="min-w-0 space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-xl font-semibold text-white">
                  Mes badges &amp; distinctions ({playerBadges.filter((b) => b.earned).length}/
                  {playerBadges.length})
                </h2>
                <p className="text-xs text-[#a1a1aa] mt-1">
                  Réclamez vos badges dès que vous remplissez leurs conditions ou consultez ceux qui
                  vous ont été décernés par le staff.
                </p>
              </div>
              <button
                type="button"
                onClick={loadMyBadges}
                className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-[#121216] px-3.5 py-2 text-xs font-medium text-[#e4e4e7] hover:border-zinc-700 hover:text-white transition-colors cursor-pointer shrink-0 self-start sm:self-auto"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${badgesLoading ? 'animate-spin' : ''}`} />
                Actualiser
              </button>
            </div>

            {badgesError && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
                {badgesError}
              </div>
            )}
            {badgesSuccess && (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
                {badgesSuccess}
              </div>
            )}

            {badgesLoading && playerBadges.length === 0 ? (
              <div className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-8 text-center text-sm text-[#a1a1aa]">
                Chargement de vos badges...
              </div>
            ) : playerBadges.length === 0 ? (
              <div className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-8 text-center text-sm text-[#a1a1aa]">
                Aucun badge n’est encore configuré sur le serveur.
              </div>
            ) : (
              <div className="space-y-8">
                {/* Earned Badges */}
                <div className="space-y-4">
                  <h3 className="text-sm font-semibold uppercase tracking-wider text-[#d97706]">
                    Badges obtenus ({playerBadges.filter((b) => b.earned).length})
                  </h3>

                  {playerBadges.filter((b) => b.earned).length === 0 ? (
                    <div className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-6 text-xs text-[#a1a1aa]">
                      Vous n’avez encore obtenu aucun badge. Consultez les badges disponibles
                      ci-dessous pour voir comment les débloquer.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {playerBadges
                        .filter((b) => b.earned)
                        .map((badge) => {
                          const palette = BADGE_COLOR_META[badge.color] || BADGE_COLOR_META.amber;
                          return (
                            <div
                              key={badge.id}
                              className={`rounded-2xl border bg-[#0c0c0f] p-5 space-y-3 ${palette.cardBorderClass}`}
                            >
                              <div className="flex items-start gap-3.5">
                                <div
                                  className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 ${palette.iconBoxClass}`}
                                >
                                  <BadgeIcon icon={badge.icon} className="w-5 h-5" />
                                </div>
                                <div className="min-w-0 flex-1 space-y-1">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <h4 className="font-display text-base font-bold text-white">
                                      {badge.name}
                                    </h4>
                                    <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                                      <CheckCircle2 className="w-3 h-3" />
                                      Obtenu
                                    </span>
                                  </div>
                                  {badge.description && (
                                    <p className="text-xs text-[#a1a1aa] leading-relaxed">
                                      {badge.description}
                                    </p>
                                  )}
                                </div>
                              </div>

                              <div className="pt-2 border-t border-[#1f1f26] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#71717a]">
                                <span>
                                  {formatBadgeAwardSource(badge.awarded_source)}
                                  {badge.awarded_source === 'manual' && badge.awarded_by_name
                                    ? ` · par ${badge.awarded_by_name}`
                                    : ''}
                                </span>
                                {badge.awarded_at && (
                                  <span className="tabular-nums">
                                    Le {formatDate(badge.awarded_at)}
                                  </span>
                                )}
                              </div>
                              {badge.award_note &&
                                badge.awarded_source === 'manual' && (
                                  <p className="text-[11px] text-[#a1a1aa] italic">
                                    Note : « {badge.award_note} »
                                  </p>
                                )}
                            </div>
                          );
                        })}
                    </div>
                  )}
                </div>

                {/* Available / Claimable Badges */}
                {playerBadges.filter((b) => !b.earned).length > 0 && (
                  <div className="space-y-4">
                    <h3 className="text-sm font-semibold uppercase tracking-wider text-[#a1a1aa]">
                      Badges à débloquer ({playerBadges.filter((b) => !b.earned).length})
                    </h3>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {playerBadges
                        .filter((b) => !b.earned)
                        .map((badge) => {
                          const palette = BADGE_COLOR_META[badge.color] || BADGE_COLOR_META.amber;
                          const modeMeta = BADGE_MODE_META[badge.attribution_mode];

                          return (
                            <div
                              key={badge.id}
                              className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-5 flex flex-col justify-between gap-4"
                            >
                              <div className="flex items-start gap-3.5">
                                <div
                                  className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 ${palette.iconBoxClass}`}
                                >
                                  <BadgeIcon icon={badge.icon} className="w-5 h-5" />
                                </div>
                                <div className="min-w-0 flex-1 space-y-1.5">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <h4 className="font-display text-base font-bold text-white">
                                      {badge.name}
                                    </h4>
                                    <span
                                      className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${modeMeta.className}`}
                                    >
                                      {modeMeta.shortLabel}
                                    </span>
                                  </div>
                                  {badge.description && (
                                    <p className="text-xs text-[#a1a1aa] leading-relaxed">
                                      {badge.description}
                                    </p>
                                  )}
                                  <p className="text-[11px] text-[#71717a]">
                                    Condition :{' '}
                                    <span className="text-[#e4e4e7]">{badge.rule_summary}</span>
                                  </p>
                                  <p
                                    className={`text-[11px] font-medium ${
                                      badge.can_claim ? 'text-emerald-300' : 'text-[#a1a1aa]'
                                    }`}
                                  >
                                    {badge.eligibility_reason}
                                  </p>
                                </div>
                              </div>

                              <div className="pt-2 border-t border-[#1f1f26] flex items-center justify-end">
                                {badge.can_claim ? (
                                  <button
                                    type="button"
                                    disabled={
                                      claimingBadgeId === badge.id || Boolean(user.is_suspended)
                                    }
                                    onClick={() => handleClaimBadge(badge.id)}
                                    className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 px-4 py-2 text-xs font-semibold text-[#050507] disabled:opacity-50 transition-colors cursor-pointer"
                                  >
                                    <Sparkles className="w-3.5 h-3.5" />
                                    {claimingBadgeId === badge.id
                                      ? 'Réclamation...'
                                      : 'Réclamer ce badge'}
                                  </button>
                                ) : (
                                  <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#71717a]">
                                    <Lock className="w-3.5 h-3.5" />
                                    {badge.attribution_mode === 'manual'
                                      ? 'Attribué par le staff'
                                      : badge.attribution_mode === 'automatic'
                                      ? 'Attribution automatique'
                                      : 'Conditions non remplies'}
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Tab: Mon compte (Discord Profile Card) */}
        {activeTab === 'profile' && (
          <div className="min-w-0 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <h2 className="font-display text-xl font-bold text-white">Mon compte</h2>
              <button
                type="button"
                onClick={() => void handleCopyAccountField('id', `#${user.id}`)}
                className="inline-flex items-center gap-1.5 text-xs font-mono text-[#a1a1aa] hover:text-white tabular-nums cursor-pointer transition-colors"
                title="Copier l'identifiant"
              >
                ID #{user.id}
                {copiedField === 'id' ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5 text-[#71717a]" />
                )}
              </button>
            </div>

                  {/* Iconic Discord Profile Card */}
                  <div className="rounded-xl border border-[#1f1f26] bg-[#111216] overflow-hidden">
                    {/* Top Subtle Banner */}
                    <div className="h-16 bg-[#181920] border-b border-[#1f1f26]" />

                    <div className="p-5 sm:p-6 space-y-5">
                      {/* Identity Header */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <h3 className="font-display text-lg font-bold text-white truncate">
                              <StyledRoleText text={user.pseudo} html={user.role_name_html} />
                            </h3>
                            <span className="text-xs font-medium text-white">
                              <StyledRoleText
                                text={user.role_name || 'Membre'}
                                html={user.role_name_html}
                              />
                            </span>
                          </div>
                          <p className="text-xs text-[#a1a1aa] tabular-nums">
                            Membre depuis {formatDate(user.created_at)}
                            <span aria-hidden="true" className="mx-1.5 text-[#52525b]">·</span>
                            {applications.length} candidature{applications.length > 1 ? 's' : ''}
                          </p>
                        </div>

                        <button
                          type="button"
                          disabled={Boolean(user.is_suspended)}
                          onClick={() => {
                            setSettingsError(null);
                            setSettingsSuccess(null);
                            setSettingsPseudo(user.pseudo);
                            setEditingPseudo((v) => !v);
                          }}
                          className="rounded-lg bg-amber-600 hover:bg-amber-700 px-4 py-2 text-xs font-semibold text-[#050507] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap self-start sm:self-auto"
                        >
                          {editingPseudo ? 'Fermer l’édition' : 'Modifier le profil'}
                        </button>
                      </div>

                      {(settingsError || settingsSuccess) && (
                        <div
                          className={`rounded-lg border px-3.5 py-2.5 text-xs ${
                            settingsError
                              ? 'border-rose-500/30 bg-rose-500/10 text-rose-200'
                              : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                          }`}
                        >
                          {settingsError || settingsSuccess}
                        </div>
                      )}

                      {/* Inner Discord Field Box */}
                      <div className="rounded-lg bg-[#09090c] border border-[#1a1b22] divide-y divide-[#1a1b22]">
                        {/* Row: Pseudo */}
                        <div className="p-4 space-y-3">
                          <div className="flex items-center justify-between gap-4">
                            <div className="min-w-0">
                              <p className="text-[11px] font-bold uppercase tracking-wider text-[#71717a]">
                                Nom affiché
                              </p>
                              <p className="text-sm font-medium text-white mt-0.5 truncate">
                                {user.pseudo}
                              </p>
                            </div>
                            <button
                              type="button"
                              disabled={Boolean(user.is_suspended)}
                              onClick={() => {
                                setSettingsError(null);
                                setSettingsSuccess(null);
                                setSettingsPseudo(user.pseudo);
                                setEditingPseudo((v) => !v);
                              }}
                              className="rounded-lg bg-[#1c1d24] hover:bg-[#252630] px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50 transition-colors cursor-pointer shrink-0"
                            >
                              {editingPseudo ? 'Annuler' : 'Modifier'}
                            </button>
                          </div>

                          {editingPseudo && (
                            <form
                              onSubmit={async (e) => {
                                const ok = await handleUpdateSettings(e);
                                if (ok) setEditingPseudo(false);
                              }}
                              className="pt-2 flex flex-col sm:flex-row gap-2"
                            >
                              <input
                                type="text"
                                required
                                minLength={2}
                                maxLength={32}
                                value={settingsPseudo}
                                onChange={(e) => setSettingsPseudo(e.target.value)}
                                placeholder="Nouveau pseudo"
                                className="flex-1 rounded-lg border border-[#262730] bg-[#050507] px-3 py-2 text-sm text-white focus:border-amber-600 focus:outline-none"
                              />
                              <button
                                type="submit"
                                disabled={settingsSaving}
                                className="rounded-lg bg-amber-600 hover:bg-amber-700 px-4 py-2 text-xs font-semibold text-[#050507] disabled:opacity-50 cursor-pointer shrink-0"
                              >
                                {settingsSaving ? 'Enregistrement...' : 'Enregistrer'}
                              </button>
                            </form>
                          )}
                        </div>

                        {/* Row: Email */}
                        <div className="p-4 flex items-center justify-between gap-4">
                          <div className="min-w-0">
                            <p className="text-[11px] font-bold uppercase tracking-wider text-[#71717a]">
                              E-mail
                            </p>
                            <p className="text-sm font-medium text-white mt-0.5 break-all">
                              {user.email}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleCopyAccountField('email', user.email)}
                            className="rounded-lg bg-[#1c1d24] hover:bg-[#252630] px-3 py-1.5 text-xs font-medium text-white transition-colors cursor-pointer shrink-0"
                          >
                            {copiedField === 'email' ? 'Copié' : 'Copier'}
                          </button>
                        </div>

                        {/* Row: Badges & Standing */}
                        <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div className="flex items-center justify-between gap-3">
                            <div>
                              <p className="text-[11px] font-bold uppercase tracking-wider text-[#71717a]">
                                Badges obtenus
                              </p>
                              <p className="text-sm font-medium text-white mt-0.5 tabular-nums">
                                {(user.badges?.length ?? 0)} badge
                                {(user.badges?.length ?? 0) > 1 ? 's' : ''}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => selectAccountTab('badges')}
                              className="text-xs font-medium text-[#d97706] hover:text-amber-400 cursor-pointer shrink-0"
                            >
                              Voir
                            </button>
                          </div>

                          <div className="flex items-center justify-between gap-3 sm:border-l sm:border-[#1a1b22] sm:pl-4">
                            <div>
                              <p className="text-[11px] font-bold uppercase tracking-wider text-[#71717a]">
                                État du dossier
                              </p>
                              <p className={`text-sm font-medium mt-0.5 ${standingInfo.accentText}`}>
                                {user.standing_label || standingInfo.label}{' '}
                                <span className="text-xs text-[#71717a] font-mono tabular-nums">
                                  ({activeWarningsCount}/{warnThreshold})
                                </span>
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => selectAccountTab('status')}
                              className="text-xs font-medium text-[#d97706] hover:text-amber-400 cursor-pointer shrink-0"
                            >
                              Détails
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
          </div>
        )}

        {/* Tab: Sécurité & 2FA */}
        {activeTab === 'security' && (
          <div className="min-w-0 space-y-4">
            <h2 className="font-display text-xl font-bold text-white">
              Mot de passe &amp; authentification
            </h2>

                  <div className="rounded-xl border border-[#1f1f26] bg-[#111216] divide-y divide-[#1f1f26]">
                    {/* Password Row */}
                    <div className="p-5 space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="space-y-0.5">
                          <h3 className="text-sm font-semibold text-white">Mot de passe</h3>
                          <p className="text-xs text-[#a1a1aa]">
                            Utilisez un mot de passe unique pour sécuriser votre compte joueur.
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={Boolean(user.is_suspended)}
                          onClick={() => {
                            setSettingsError(null);
                            setSettingsSuccess(null);
                            setCurrentPassword('');
                            setSettingsNewPassword('');
                            setEditingPassword((v) => !v);
                          }}
                          className="rounded-lg bg-amber-600 hover:bg-amber-700 px-4 py-2 text-xs font-semibold text-[#050507] disabled:opacity-50 transition-colors cursor-pointer shrink-0 self-start sm:self-auto"
                        >
                          {editingPassword ? 'Annuler' : 'Changer le mot de passe'}
                        </button>
                      </div>

                      {editingPassword && (
                        <form
                          onSubmit={async (e) => {
                            const ok = await handleUpdateSettings(e);
                            if (ok) setEditingPassword(false);
                          }}
                          className="rounded-lg border border-[#1f1f26] bg-[#09090c] p-4 space-y-3 max-w-xl"
                        >
                          {settingsError && (
                            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                              {settingsError}
                            </div>
                          )}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="space-y-1">
                              <label
                                htmlFor="settings-current-pw"
                                className="block text-[11px] font-medium text-[#a1a1aa]"
                              >
                                Mot de passe actuel *
                              </label>
                              <input
                                id="settings-current-pw"
                                type="password"
                                required
                                value={currentPassword}
                                onChange={(e) => setCurrentPassword(e.target.value)}
                                placeholder="••••••••"
                                className="w-full rounded-lg border border-[#262730] bg-[#050507] px-3 py-2 text-xs text-white focus:border-amber-600 focus:outline-none"
                              />
                            </div>
                            <div className="space-y-1">
                              <label
                                htmlFor="settings-new-pw"
                                className="block text-[11px] font-medium text-[#a1a1aa]"
                              >
                                Nouveau mot de passe *
                              </label>
                              <input
                                id="settings-new-pw"
                                type="password"
                                required
                                minLength={6}
                                value={settingsNewPassword}
                                onChange={(e) => setSettingsNewPassword(e.target.value)}
                                placeholder="Min. 6 caractères"
                                className="w-full rounded-lg border border-[#262730] bg-[#050507] px-3 py-2 text-xs text-white focus:border-amber-600 focus:outline-none"
                              />
                            </div>
                          </div>
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingPassword(false)}
                              className="rounded-lg border border-zinc-800 px-3 py-1.5 text-xs text-[#a1a1aa] hover:text-white cursor-pointer"
                            >
                              Annuler
                            </button>
                            <button
                              type="submit"
                              disabled={settingsSaving}
                              className="rounded-lg bg-amber-600 hover:bg-amber-700 px-4 py-1.5 text-xs font-semibold text-[#050507] disabled:opacity-50 cursor-pointer"
                            >
                              {settingsSaving ? 'Enregistrement...' : 'Mettre à jour'}
                            </button>
                          </div>
                        </form>
                      )}
                    </div>

                    {/* Email 2FA Row */}
                    <div className="p-5 space-y-4">
                      <div className="flex items-start justify-between gap-4">
                        <div className="space-y-1">
                          <h3 className="text-sm font-semibold text-white">
                            Double authentification (2FA par e-mail)
                          </h3>
                          <p className="text-xs text-[#a1a1aa] leading-relaxed">
                            Demande un code à 6 chiffres envoyé à{' '}
                            <span className="text-white">{user.email}</span> lors de chaque nouvelle connexion.
                          </p>
                        </div>

                        <div className="flex items-center gap-3 shrink-0 pt-0.5">
                          <span
                            className={`text-xs font-semibold ${
                              user.two_factor_enabled ? 'text-emerald-400' : 'text-[#71717a]'
                            }`}
                          >
                            {user.two_factor_enabled ? 'Activée' : 'Inactive'}
                          </span>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={Boolean(user.two_factor_enabled)}
                            disabled={Boolean(user.is_suspended)}
                            onClick={() => {
                              setTwoFactorError(null);
                              setTwoFactorSuccess(null);
                              setTwoFactorPassword('');
                              if (twoFactorStep !== 'idle') {
                                setTwoFactorStep('idle');
                              } else {
                                setTwoFactorStep(user.two_factor_enabled ? 'disable' : 'start');
                              }
                            }}
                            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors disabled:opacity-50 ${
                              user.two_factor_enabled
                                ? 'bg-emerald-600 border-emerald-500'
                                : 'bg-[#1c1d24] border-zinc-700'
                            }`}
                            aria-label="Basculer la double authentification par e-mail"
                          >
                            <span
                              className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                                user.two_factor_enabled ? 'translate-x-6' : 'translate-x-1'
                              }`}
                            />
                          </button>
                        </div>
                      </div>

                      {twoFactorError && (
                        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
                          {twoFactorError}
                        </div>
                      )}
                      {twoFactorSuccess && (
                        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200">
                          {twoFactorSuccess}
                        </div>
                      )}

                      {twoFactorStep === 'start' && (
                        <form
                          onSubmit={handleStartEnable2FA}
                          className="rounded-lg border border-[#1f1f26] bg-[#09090c] p-4 space-y-3 max-w-md"
                        >
                          <p className="text-xs text-[#e4e4e7]">
                            Confirmez votre mot de passe pour recevoir un code à 6 chiffres par e-mail.
                          </p>
                          <input
                            type="password"
                            required
                            value={twoFactorPassword}
                            onChange={(e) => setTwoFactorPassword(e.target.value)}
                            placeholder="Votre mot de passe actuel"
                            className="w-full rounded-lg border border-[#262730] bg-[#050507] px-3 py-2 text-xs text-white focus:border-amber-600 focus:outline-none"
                          />
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setTwoFactorStep('idle')}
                              className="rounded-lg border border-zinc-800 px-3 py-1.5 text-xs text-[#a1a1aa] hover:text-white cursor-pointer"
                            >
                              Annuler
                            </button>
                            <button
                              type="submit"
                              disabled={twoFactorBusy}
                              className="rounded-lg bg-amber-600 hover:bg-amber-700 px-3.5 py-1.5 text-xs font-semibold text-[#050507] disabled:opacity-50 cursor-pointer"
                            >
                              {twoFactorBusy ? 'Envoi...' : 'Envoyer le code'}
                            </button>
                          </div>
                        </form>
                      )}

                      {twoFactorStep === 'verify_code' && (
                        <form
                          onSubmit={handleConfirmEnable2FA}
                          className="rounded-lg border border-[#1f1f26] bg-[#09090c] p-4 space-y-3 max-w-md"
                        >
                          <p className="text-xs text-[#e4e4e7]">
                            Entrez le code à 6 chiffres reçu sur{' '}
                            <span className="text-white">{user.email}</span> :
                          </p>
                          <input
                            type="text"
                            inputMode="numeric"
                            pattern="\d{6}"
                            maxLength={6}
                            required
                            value={twoFactorCodeInput}
                            onChange={(e) =>
                              setTwoFactorCodeInput(e.target.value.replace(/\D/g, '').slice(0, 6))
                            }
                            placeholder="000000"
                            className="w-full rounded-lg border border-[#262730] bg-[#050507] px-4 py-2 text-center font-mono text-xl font-bold tracking-[0.3em] text-[#d97706] tabular-nums focus:border-amber-600 focus:outline-none"
                          />
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setTwoFactorStep('idle')}
                              className="rounded-lg border border-zinc-800 px-3 py-1.5 text-xs text-[#a1a1aa] hover:text-white cursor-pointer"
                            >
                              Annuler
                            </button>
                            <button
                              type="submit"
                              disabled={twoFactorBusy || twoFactorCodeInput.length !== 6}
                              className="rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
                            >
                              {twoFactorBusy ? 'Activation...' : 'Confirmer et activer'}
                            </button>
                          </div>
                        </form>
                      )}

                      {twoFactorStep === 'disable' && (
                        <form
                          onSubmit={handleDisable2FA}
                          className="rounded-lg border border-rose-500/30 bg-[#09090c] p-4 space-y-3 max-w-md"
                        >
                          <p className="text-xs text-rose-200">
                            Saisissez votre mot de passe actuel pour désactiver la protection 2FA.
                          </p>
                          <input
                            type="password"
                            required
                            value={twoFactorPassword}
                            onChange={(e) => setTwoFactorPassword(e.target.value)}
                            placeholder="Votre mot de passe actuel"
                            className="w-full rounded-lg border border-[#262730] bg-[#050507] px-3 py-2 text-xs text-white focus:border-amber-600 focus:outline-none"
                          />
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setTwoFactorStep('idle')}
                              className="rounded-lg border border-zinc-800 px-3 py-1.5 text-xs text-[#a1a1aa] hover:text-white cursor-pointer"
                            >
                              Annuler
                            </button>
                            <button
                              type="submit"
                              disabled={twoFactorBusy}
                              className="rounded-lg bg-rose-600 hover:bg-rose-700 px-3.5 py-1.5 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
                            >
                              {twoFactorBusy ? 'Désactivation...' : 'Désactiver'}
                            </button>
                          </div>
                        </form>
                      )}
                    </div>

                    {/* Secret Recovery Key Row */}
                    <div className="p-5 space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-semibold text-white">
                              Clé de sécurité secrète
                            </h3>
                            <span
                              className={`text-xs font-semibold ${
                                user.has_recovery_key ? 'text-emerald-400' : 'text-amber-400'
                              }`}
                            >
                              {user.has_recovery_key ? '· Configurée' : '· Non configurée'}
                            </span>
                          </div>
                          <p className="text-xs text-[#a1a1aa] leading-relaxed">
                            Permet de réinitialiser votre mot de passe sans e-mail si vous perdez votre accès.
                            {user.has_recovery_key && user.recovery_key_updated_at
                              ? ` Dernière génération : ${formatDateTime(user.recovery_key_updated_at)}.`
                              : ''}
                          </p>
                        </div>

                        <button
                          type="button"
                          disabled={Boolean(user.is_suspended)}
                          onClick={() => {
                            setRecoveryError(null);
                            setRecoveryPassword('');
                            setRecoveryDrawerOpen((v) => !v);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#262730] bg-[#1c1d24] hover:bg-[#252630] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 transition-colors cursor-pointer shrink-0 self-start sm:self-auto"
                        >
                          <KeyRound className="w-3.5 h-3.5 text-[#d97706]" />
                          {recoveryDrawerOpen
                            ? 'Annuler'
                            : user.has_recovery_key
                            ? 'Régénérer la clé'
                            : 'Générer une clé'}
                        </button>
                      </div>

                      {recoveryError && (
                        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
                          {recoveryError}
                        </div>
                      )}

                      {generatedRecoveryKey && (
                        <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/25 p-4 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                              <ShieldCheck className="w-4 h-4" />
                              Votre nouvelle clé de sécurité (affichage unique)
                            </span>
                            <button
                              type="button"
                              onClick={() => setGeneratedRecoveryKey(null)}
                              className="text-xs text-zinc-400 hover:text-white cursor-pointer"
                            >
                              J’ai sauvegardé ma clé
                            </button>
                          </div>
                          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                            <code className="flex-1 rounded-lg border border-emerald-500/30 bg-[#050507] px-3.5 py-2.5 font-mono text-sm font-bold tracking-wider text-emerald-200 select-all break-all">
                              {generatedRecoveryKey}
                            </code>
                            <button
                              type="button"
                              onClick={handleCopyRecoveryKey}
                              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3.5 py-2.5 text-xs font-semibold text-white cursor-pointer shrink-0"
                            >
                              {copiedRecoveryKey ? (
                                <>
                                  <Check className="w-3.5 h-3.5" />
                                  Copiée
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3.5 h-3.5" />
                                  Copier la clé
                                </>
                              )}
                            </button>
                          </div>
                          <p className="text-[11px] text-amber-200/90">
                            Enregistrez cette clé secrète en lieu sûr. Pour votre sécurité, elle ne sera plus jamais réaffichée.
                          </p>
                        </div>
                      )}

                      {recoveryDrawerOpen && (
                        <form
                          onSubmit={handleRegenerateRecoveryKey}
                          className="rounded-lg border border-[#1f1f26] bg-[#09090c] p-4 space-y-3 max-w-md"
                        >
                          <p className="text-xs text-[#e4e4e7]">
                            {user.has_recovery_key
                              ? 'Confirmez votre mot de passe actuel. L’ancienne clé sera immédiatement invalidée.'
                              : 'Confirmez votre mot de passe actuel pour générer votre clé de sécurité personnelle.'}
                          </p>
                          <input
                            type="password"
                            required
                            value={recoveryPassword}
                            onChange={(e) => setRecoveryPassword(e.target.value)}
                            placeholder="Votre mot de passe actuel"
                            className="w-full rounded-lg border border-[#262730] bg-[#050507] px-3 py-2 text-xs text-white focus:border-amber-600 focus:outline-none"
                          />
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setRecoveryDrawerOpen(false)}
                              className="rounded-lg border border-zinc-800 px-3 py-1.5 text-xs text-[#a1a1aa] hover:text-white cursor-pointer"
                            >
                              Annuler
                            </button>
                            <button
                              type="submit"
                              disabled={recoveryBusy}
                              className="rounded-lg bg-amber-600 hover:bg-amber-700 px-3.5 py-1.5 text-xs font-semibold text-[#050507] disabled:opacity-50 cursor-pointer"
                            >
                              {recoveryBusy ? 'Génération...' : 'Générer ma clé'}
                            </button>
                          </div>
                        </form>
                      )}
                    </div>

                    {/* Active Sessions Row */}
                    <div className="p-5 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="space-y-0.5">
                          <h3 className="text-sm font-semibold text-white">
                            Appareils connectés
                          </h3>
                          <p className="text-xs text-[#a1a1aa] tabular-nums">
                            {user.active_sessions_count ?? 1} session
                            {(user.active_sessions_count ?? 1) > 1 ? 's' : ''} active
                            {(user.active_sessions_count ?? 1) > 1 ? 's' : ''} sur votre compte.
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={revokingSessions}
                          onClick={handleRevokeOtherSessions}
                          className="rounded-lg bg-[#1c1d24] hover:bg-[#252630] px-4 py-2 text-xs font-medium text-white disabled:opacity-50 transition-colors cursor-pointer shrink-0 self-start sm:self-auto"
                        >
                          {revokingSessions ? 'Déconnexion...' : 'Déconnecter les autres appareils'}
                        </button>
                      </div>

                      {sessionsError && (
                        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
                          {sessionsError}
                        </div>
                      )}
                      {sessionsNotice && (
                        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200">
                          {sessionsNotice}
                        </div>
                      )}
                    </div>
                  </div>
          </div>
        )}

        {/* Tab: Appareils connectés */}
        {activeTab === 'devices' && (
          <div className="min-w-0 space-y-4">
            <h2 className="font-display text-xl font-bold text-white">Appareils connectés</h2>

            <div className="rounded-xl border border-[#1f1f26] bg-[#111216] divide-y divide-[#1f1f26]">
              <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <MonitorSmartphone className="w-4 h-4 text-[#d97706]" />
                    <h3 className="text-sm font-semibold text-white">Session actuelle</h3>
                    <span className="rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                      En ligne
                    </span>
                  </div>
                  <p className="text-xs text-[#a1a1aa] tabular-nums">
                    {user.active_sessions_count ?? 1} session
                    {(user.active_sessions_count ?? 1) > 1 ? 's' : ''} active
                    {(user.active_sessions_count ?? 1) > 1 ? 's' : ''} enregistrée
                    {(user.active_sessions_count ?? 1) > 1 ? 's' : ''} sur votre compte Nocturna.
                  </p>
                </div>

                <button
                  type="button"
                  disabled={revokingSessions}
                  onClick={handleRevokeOtherSessions}
                  className="rounded-lg bg-[#1c1d24] hover:bg-[#252630] px-4 py-2 text-xs font-medium text-white disabled:opacity-50 transition-colors cursor-pointer shrink-0 self-start sm:self-auto"
                >
                  {revokingSessions ? 'Déconnexion...' : 'Déconnecter les autres appareils'}
                </button>
              </div>

              {(sessionsError || sessionsNotice) && (
                <div className="p-5">
                  {sessionsError && (
                    <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
                      {sessionsError}
                    </div>
                  )}
                  {sessionsNotice && (
                    <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200">
                      {sessionsNotice}
                    </div>
                  )}
                </div>
              )}

              <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <h3 className="text-sm font-semibold text-white">Renforcer la sécurité</h3>
                  <p className="text-xs text-[#a1a1aa]">
                    {user.two_factor_enabled
                      ? 'La double authentification (2FA) par e-mail protège vos nouvelles connexions.'
                      : 'Activez la double authentification (2FA) par e-mail pour protéger vos connexions.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => selectAccountTab('security')}
                  className="rounded-lg border border-[#262730] bg-[#16171d] hover:border-zinc-600 px-3.5 py-2 text-xs font-medium text-white transition-colors cursor-pointer shrink-0 self-start sm:self-auto"
                >
                  Ouvrir Sécurité &amp; 2FA
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Tab: Assistance & Support */}
        {activeTab === 'assistance' && (
          <div className="min-w-0 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <h2 className="font-display text-xl font-bold text-white">
                Assistance &amp; support
              </h2>
              <button
                type="button"
                onClick={() => selectAccountTab('tickets')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#d97706] hover:text-amber-400 cursor-pointer"
              >
                <Ticket className="w-3.5 h-3.5" />
                Mes tickets
              </button>
            </div>

                  <div className="rounded-xl border border-[#1f1f26] bg-[#111216] divide-y divide-[#1f1f26]">
                    {/* Direct Ticket Trigger + Collapsible Form */}
                    <div className="p-5 space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="space-y-0.5">
                          <h3 className="text-sm font-semibold text-white">
                            Contacter l’équipe support
                          </h3>
                          <p className="text-xs text-[#a1a1aa]">
                            Envoyez un message privé au staff ou consultez vos tickets existants.
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={Boolean(user.is_suspended)}
                          onClick={() => {
                            setAssistError(null);
                            setAssistComposerOpen((v) => !v);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 px-4 py-2 text-xs font-semibold text-[#050507] disabled:opacity-50 transition-colors cursor-pointer shrink-0 self-start sm:self-auto"
                        >
                          <Send className="w-3.5 h-3.5" />
                          {assistComposerOpen ? 'Masquer le formulaire' : 'Écrire au support'}
                        </button>
                      </div>

                      {assistCreatedTicket && (
                        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <p className="text-xs text-emerald-200">
                            Demande envoyée (Ticket #{assistCreatedTicket.id}) — « {assistCreatedTicket.subject} ».
                          </p>
                          <button
                            type="button"
                            onClick={() => selectAccountTab('tickets')}
                            className="rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            Suivre la réponse
                          </button>
                        </div>
                      )}

                      {assistError && (
                        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
                          {assistError}
                        </div>
                      )}

                      {assistComposerOpen && (
                        <form
                          onSubmit={handleSendAssistTicket}
                          className="rounded-lg border border-[#1f1f26] bg-[#09090c] p-4 space-y-3"
                        >
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="space-y-1">
                              <label
                                htmlFor="assist-category"
                                className="block text-[11px] font-medium text-[#a1a1aa]"
                              >
                                Catégorie
                              </label>
                              <select
                                id="assist-category"
                                value={assistCategory}
                                onChange={(e) => setAssistCategory(e.target.value)}
                                className="w-full rounded-lg border border-[#262730] bg-[#050507] px-3 py-2 text-xs text-white focus:border-amber-600 focus:outline-none cursor-pointer"
                              >
                                {TICKET_CATEGORIES.map((cat) => (
                                  <option key={cat} value={cat}>
                                    {cat}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div className="space-y-1">
                              <label
                                htmlFor="assist-subject"
                                className="block text-[11px] font-medium text-[#a1a1aa]"
                              >
                                Objet *
                              </label>
                              <input
                                id="assist-subject"
                                type="text"
                                required
                                minLength={3}
                                maxLength={120}
                                value={assistSubject}
                                onChange={(e) => setAssistSubject(e.target.value)}
                                placeholder="Ex : Question ou problème d'accès"
                                className="w-full rounded-lg border border-[#262730] bg-[#050507] px-3 py-2 text-xs text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                              />
                            </div>
                          </div>
                          <div className="space-y-1">
                            <label
                              htmlFor="assist-message"
                              className="block text-[11px] font-medium text-[#a1a1aa]"
                            >
                              Message *
                            </label>
                            <textarea
                              id="assist-message"
                              rows={3}
                              required
                              minLength={10}
                              maxLength={2500}
                              value={assistMessage}
                              onChange={(e) => setAssistMessage(e.target.value)}
                              placeholder="Décrivez votre demande..."
                              className="w-full rounded-lg border border-[#262730] bg-[#050507] px-3 py-2 text-xs text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                            />
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => openSupportTicket(assistCategory)}
                              className="text-xs text-[#a1a1aa] hover:text-white cursor-pointer"
                            >
                              Ouvrir dans Mes tickets →
                            </button>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setAssistComposerOpen(false)}
                                className="rounded-lg border border-zinc-800 px-3 py-1.5 text-xs text-[#a1a1aa] hover:text-white cursor-pointer"
                              >
                                Annuler
                              </button>
                              <button
                                type="submit"
                                disabled={assistSending}
                                className="rounded-lg bg-amber-600 hover:bg-amber-700 px-4 py-1.5 text-xs font-semibold text-[#050507] disabled:opacity-50 cursor-pointer"
                              >
                                {assistSending ? 'Envoi...' : 'Envoyer'}
                              </button>
                            </div>
                          </div>
                        </form>
                      )}
                    </div>

                    {/* Useful Links Row */}
                    <div className="px-5 py-3 grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                      <a
                        href="https://discord.gg"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between rounded-lg px-3 py-2.5 text-[#e4e4e7] hover:bg-white/[0.04] transition-colors"
                      >
                        <span>Discord officiel</span>
                        <ExternalLink className="w-3.5 h-3.5 text-[#d97706]" />
                      </a>
                      <button
                        type="button"
                        onClick={() => onNavigate('/reglement')}
                        className="flex items-center justify-between rounded-lg px-3 py-2.5 text-[#e4e4e7] hover:bg-white/[0.04] transition-colors cursor-pointer"
                      >
                        <span className="flex items-center gap-1.5">
                          <BookOpen className="w-3.5 h-3.5 text-[#d97706]" />
                          Règlement
                        </span>
                        <ChevronRight className="w-3.5 h-3.5 text-[#71717a]" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onNavigate('/equipe')}
                        className="flex items-center justify-between rounded-lg px-3 py-2.5 text-[#e4e4e7] hover:bg-white/[0.04] transition-colors cursor-pointer"
                      >
                        <span className="flex items-center gap-1.5">
                          <Users className="w-3.5 h-3.5 text-[#d97706]" />
                          Équipe staff
                        </span>
                        <ChevronRight className="w-3.5 h-3.5 text-[#71717a]" />
                      </button>
                    </div>

                    {/* Link to dedicated FAQ */}
                    <div className="px-5 py-4 flex items-center justify-between gap-3">
                      <div className="space-y-0.5">
                        <h3 className="text-sm font-semibold text-white">Questions fréquentes</h3>
                        <p className="text-xs text-[#a1a1aa]">
                          Réponses rapides sur les candidatures, le 2FA, les badges et le statut du compte.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => selectAccountTab('faq')}
                        className="rounded-lg bg-[#1c1d24] hover:bg-[#252630] px-3.5 py-2 text-xs font-medium text-white transition-colors cursor-pointer shrink-0"
                      >
                        Voir la FAQ
                      </button>
                    </div>
                  </div>
          </div>
        )}

        {/* Tab: Questions fréquentes */}
        {activeTab === 'faq' && (
          <div className="min-w-0 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <h2 className="font-display text-xl font-bold text-white">
                Questions fréquentes
              </h2>
              <button
                type="button"
                onClick={() => selectAccountTab('assistance')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#d97706] hover:text-amber-400 cursor-pointer"
              >
                <LifeBuoy className="w-3.5 h-3.5" />
                Contacter le support
              </button>
            </div>

            <div className="rounded-xl border border-[#1f1f26] bg-[#111216] divide-y divide-[#1f1f26]">
              {PLAYER_ASSISTANCE_FAQ.map((faq, idx) => {
                const isOpen = expandedFaqIndex === idx;
                return (
                  <div key={faq.q}>
                    <button
                      type="button"
                      onClick={() => setExpandedFaqIndex(isOpen ? null : idx)}
                      className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left text-sm font-medium text-white hover:bg-white/[0.02] cursor-pointer"
                    >
                      <span className="flex items-center gap-2.5">
                        <HelpCircle className="w-4 h-4 text-[#d97706] shrink-0" />
                        {faq.q}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 shrink-0 text-[#71717a] transition-transform ${
                          isOpen ? 'rotate-180 text-[#d97706]' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <p className="px-5 pb-4 pl-11.5 text-xs text-[#a1a1aa] leading-relaxed">
                        {faq.a}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Tab: Données & gestion du compte */}
        {activeTab === 'account' && (
          <div className="min-w-0 space-y-4">
            <h2 className="font-display text-xl font-bold text-white">
              Données &amp; gestion du compte
            </h2>

                  <div className="rounded-xl border border-[#1f1f26] bg-[#111216] divide-y divide-[#1f1f26]">
                    {/* Export JSON */}
                    <div className="p-5 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="space-y-0.5">
                          <h3 className="text-sm font-semibold text-white">
                            Exporter mes données (.json)
                          </h3>
                          <p className="text-xs text-[#a1a1aa]">
                            Téléchargez une copie complète de votre profil, badges et historique.
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={exportingData}
                          onClick={handleExportMyData}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#1c1d24] hover:bg-[#252630] px-4 py-2 text-xs font-medium text-white disabled:opacity-50 transition-colors cursor-pointer shrink-0 self-start sm:self-auto"
                        >
                          <Download className="w-3.5 h-3.5 text-[#d97706]" />
                          {exportingData ? 'Préparation...' : 'Télécharger (.json)'}
                        </button>
                      </div>

                      {exportError && (
                        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
                          {exportError}
                        </div>
                      )}
                      {exportNotice && (
                        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200">
                          {exportNotice}
                        </div>
                      )}
                    </div>

                    {/* Discord-style Account Removal Block (Pause / Delete) */}
                    <div className="p-5 space-y-4">
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                        <div className="space-y-0.5">
                          <h3 className="text-sm font-semibold text-white">
                            {user.self_suspended ? 'Compte en pause' : 'Suppression & pause du compte'}
                          </h3>
                          <p className="text-xs text-[#a1a1aa]">
                            {user.self_suspended
                              ? 'Votre compte est actuellement en pause volontaire.'
                              : 'Désactivez temporairement votre compte ou supprimez-le définitivement.'}
                          </p>
                        </div>

                        {!user.self_suspended && (
                          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                            {!user.is_suspended && (
                              <button
                                type="button"
                                onClick={() => {
                                  setAccountLifecycleError(null);
                                  setAccountLifecycleSuccess(null);
                                  setDeleteOpen(false);
                                  setSelfSuspendOpen((v) => !v);
                                }}
                                className="rounded-lg border border-amber-600/50 hover:bg-amber-600/15 px-3.5 py-2 text-xs font-semibold text-amber-300 transition-colors cursor-pointer"
                              >
                                Mettre en pause
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteError(null);
                                setDeletePassword('');
                                setDeleteConfirmText('');
                                setSelfSuspendOpen(false);
                                setDeleteOpen((v) => !v);
                              }}
                              className="rounded-lg border border-rose-500/50 bg-rose-500/10 hover:bg-rose-500/20 px-3.5 py-2 text-xs font-semibold text-rose-300 transition-colors cursor-pointer"
                            >
                              Supprimer le compte
                            </button>
                          </div>
                        )}
                      </div>

                      {accountLifecycleError && (
                        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
                          {accountLifecycleError}
                        </div>
                      )}
                      {accountLifecycleSuccess && (
                        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200">
                          {accountLifecycleSuccess}
                        </div>
                      )}
                      {deleteError && (
                        <div className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
                          {deleteError}
                        </div>
                      )}

                      {user.self_suspended && (
                        <form
                          onSubmit={handleReactivateAccount}
                          className="flex flex-col sm:flex-row gap-2.5 max-w-lg"
                        >
                          <input
                            type="password"
                            required
                            value={reactivatePassword}
                            onChange={(e) => setReactivatePassword(e.target.value)}
                            placeholder="Mot de passe actuel"
                            className="flex-1 rounded-lg border border-[#262730] bg-[#050507] px-3 py-2 text-xs text-white focus:border-amber-600 focus:outline-none"
                          />
                          <button
                            type="submit"
                            disabled={reactivateBusy}
                            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 transition-colors cursor-pointer shrink-0"
                          >
                            <Unlock className="w-3.5 h-3.5" />
                            {reactivateBusy ? 'Réactivation...' : 'Réactiver mon compte'}
                          </button>
                        </form>
                      )}

                      {selfSuspendOpen && !user.is_suspended && (
                        <form
                          onSubmit={handleSelfSuspend}
                          className="rounded-lg border border-[#1f1f26] bg-[#09090c] p-4 space-y-3"
                        >
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div className="space-y-1">
                              <label className="block text-[11px] font-medium text-[#a1a1aa]">
                                Durée
                              </label>
                              <select
                                value={selfSuspendDuration}
                                onChange={(e) =>
                                  setSelfSuspendDuration(
                                    e.target.value as 'indefinite' | '7d' | '14d' | '30d'
                                  )
                                }
                                className="w-full rounded-lg border border-[#262730] bg-[#050507] px-3 py-2 text-xs text-white focus:border-amber-600 focus:outline-none cursor-pointer"
                              >
                                <option value="indefinite">Jusqu’à réactivation</option>
                                <option value="7d">7 jours</option>
                                <option value="14d">14 jours</option>
                                <option value="30d">30 jours</option>
                              </select>
                            </div>
                            <div className="space-y-1">
                              <label className="block text-[11px] font-medium text-[#a1a1aa]">
                                Motif (optionnel)
                              </label>
                              <input
                                type="text"
                                maxLength={240}
                                value={selfSuspendReason}
                                onChange={(e) => setSelfSuspendReason(e.target.value)}
                                placeholder="Ex : Pause nocturne..."
                                className="w-full rounded-lg border border-[#262730] bg-[#050507] px-3 py-2 text-xs text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="block text-[11px] font-medium text-[#a1a1aa]">
                                Mot de passe actuel *
                              </label>
                              <input
                                type="password"
                                required
                                value={selfSuspendPassword}
                                onChange={(e) => setSelfSuspendPassword(e.target.value)}
                                placeholder="Confirmez"
                                className="w-full rounded-lg border border-[#262730] bg-[#050507] px-3 py-2 text-xs text-white focus:border-amber-600 focus:outline-none"
                              />
                            </div>
                          </div>
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setSelfSuspendOpen(false)}
                              className="rounded-lg border border-zinc-800 px-3 py-1.5 text-xs text-[#a1a1aa] hover:text-white cursor-pointer"
                            >
                              Annuler
                            </button>
                            <button
                              type="submit"
                              disabled={selfSuspendBusy}
                              className="rounded-lg bg-amber-600 hover:bg-amber-700 px-3.5 py-1.5 text-xs font-semibold text-[#050507] disabled:opacity-50 cursor-pointer"
                            >
                              {selfSuspendBusy ? 'Mise en pause...' : 'Confirmer la pause'}
                            </button>
                          </div>
                        </form>
                      )}

                      {deleteOpen && (
                        <form
                          onSubmit={handleDeleteAccount}
                          className="rounded-lg border border-rose-500/35 bg-[#09090c] p-4 space-y-3"
                        >
                          <p className="text-xs text-rose-200">
                            Cette action est irréversible : toutes vos données, candidatures, badges et tickets seront définitivement supprimés.
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="space-y-1">
                              <label className="block text-[11px] font-medium text-rose-200">
                                Mot de passe actuel *
                              </label>
                              <input
                                type="password"
                                required
                                value={deletePassword}
                                onChange={(e) => setDeletePassword(e.target.value)}
                                placeholder="Votre mot de passe actuel"
                                className="w-full rounded-lg border border-[#262730] bg-[#050507] px-3 py-2 text-xs text-white focus:border-rose-500 focus:outline-none"
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="block text-[11px] font-medium text-rose-200">
                                Tapez{' '}
                                <span className="font-mono font-bold text-white">SUPPRIMER</span>{' '}
                                pour confirmer *
                              </label>
                              <input
                                type="text"
                                required
                                value={deleteConfirmText}
                                onChange={(e) => setDeleteConfirmText(e.target.value)}
                                placeholder="SUPPRIMER"
                                className="w-full rounded-lg border border-[#262730] bg-[#050507] px-3 py-2 text-xs text-white font-mono placeholder:text-neutral-600 focus:border-rose-500 focus:outline-none"
                              />
                            </div>
                          </div>
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setDeleteOpen(false)}
                              className="rounded-lg border border-zinc-800 px-3 py-1.5 text-xs text-[#a1a1aa] hover:text-white cursor-pointer"
                            >
                              Annuler
                            </button>
                            <button
                              type="submit"
                              disabled={
                                deleteBusy ||
                                !deletePassword ||
                                deleteConfirmText.trim().toUpperCase() !== 'SUPPRIMER'
                              }
                              className="rounded-lg bg-rose-600 hover:bg-rose-700 px-3.5 py-1.5 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
                            >
                              {deleteBusy ? 'Suppression...' : 'Confirmer la suppression'}
                            </button>
                          </div>
                        </form>
                      )}
                    </div>
                  </div>
          </div>
        )}
          </div>
        </div>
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
                  affichée directement ici dans votre Espace Membre.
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
                  affichée directement ici dans votre Espace Membre.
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
            Espace Membre
          </p>
          <h1 className="font-display text-3xl font-bold tracking-tight text-white">
            {authMode === 'login' && 'Connexion à votre compte'}
            {authMode === 'register' && 'Créer un compte Nocturna'}
            {authMode === 'verify' && 'Vérification par e-mail'}
            {authMode === '2fa' && 'Double authentification (2FA)'}
            {authMode === 'forgot' && 'Mot de passe oublié'}
            {authMode === 'reset' && 'Nouveau mot de passe'}
            {authMode === 'recovery_key' && 'Clé de sécurité secrète'}
          </h1>
          <p className="text-sm text-[#a1a1aa]">
            {authMode === 'login' &&
              'Accédez à vos salons, candidatures et paramètres sur Nocturna.'}
            {authMode === 'register' &&
              'Un code de validation à 6 chiffres (valable 20 min) vous sera envoyé par e-mail.'}
            {authMode === 'verify' &&
              `Saisissez le code à 6 chiffres envoyé à ${email || 'votre adresse e-mail'}.`}
            {authMode === '2fa' &&
              `Saisissez le code de sécurité à 6 chiffres envoyé à ${email || 'votre adresse e-mail'}.`}
            {authMode === 'forgot' &&
              'Recevez un code à 6 chiffres valable 20 min pour réinitialiser votre accès.'}
            {authMode === 'reset' &&
              'Entrez le code reçu par e-mail et définissez votre nouveau mot de passe.'}
            {authMode === 'recovery_key' &&
              'Utilisez votre clé secrète NOC-XXXX pour définir un nouveau mot de passe immédiatement.'}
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

              <div className="pt-2 border-t border-[#1f1f26] flex items-center justify-center">
                <button
                  type="button"
                  onClick={() => switchMode('recovery_key')}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#a1a1aa] hover:text-[#d97706] cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  Réinitialiser avec une clé de sécurité
                </button>
              </div>
            </form>
          )}

          {/* Mode: Register */}
          {authMode === 'register' && (
            <form onSubmit={handleRegister} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="reg-pseudo" className="block text-xs font-medium text-neutral-300">
                  Pseudonyme
                </label>
                <input
                  id="reg-pseudo"
                  type="text"
                  required
                  minLength={2}
                  maxLength={32}
                  value={pseudo}
                  onChange={(e) => setPseudo(e.target.value)}
                  placeholder="Ex: OmbreNocturne"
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

          {/* Mode: Email 2FA Login Verification */}
          {authMode === '2fa' && (
            <form onSubmit={handleVerifyTwoFactorLogin} className="space-y-5">
              <div className="flex items-center gap-3 text-xs text-[#a1a1aa]">
                <ShieldCheck className="w-4 h-4 text-[#d97706] shrink-0" />
                <span>Code de sécurité à 6 chiffres valable 10 minutes</span>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="twofa-code" className="block text-xs font-medium text-neutral-300">
                  Code de double authentification
                </label>
                <input
                  id="twofa-code"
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
                disabled={authLoading || code.length !== 6}
                className="w-full rounded-xl bg-amber-600 hover:bg-amber-700 py-2.5 text-sm font-semibold text-[#050507] disabled:opacity-50 transition-colors duration-200 cursor-pointer"
              >
                {authLoading ? 'Validation...' : 'Valider la connexion'}
              </button>

              <div className="flex items-center justify-between pt-2 border-t border-[#1f1f26] text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setTwoFactorToken('');
                    setCode('');
                    switchMode('login');
                  }}
                  className="inline-flex items-center gap-1 text-[#a1a1aa] hover:text-white cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Retour
                </button>
                <button
                  type="button"
                  onClick={handleResendTwoFactorCode}
                  disabled={resendLoading || !twoFactorToken}
                  className="font-semibold text-[#d97706] hover:text-[#b45309] disabled:opacity-50 cursor-pointer"
                >
                  {resendLoading ? 'Envoi...' : 'Renvoyer un code 2FA'}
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

          {/* Mode: Recovery Key Password Reset */}
          {authMode === 'recovery_key' && (
            <form onSubmit={handleResetWithRecoveryKey} className="space-y-4">
              <div className="flex items-center gap-2 text-xs text-[#a1a1aa]">
                <KeyRound className="w-4 h-4 text-[#d97706] shrink-0" />
                <span>Réinitialisation directe par clé secrète</span>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="rec-email" className="block text-xs font-medium text-neutral-300">
                  Adresse e-mail du compte
                </label>
                <input
                  id="rec-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="vous@exemple.com"
                  className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3.5 py-2.5 text-sm text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="rec-key" className="block text-xs font-medium text-neutral-300">
                  Clé de sécurité secrète
                </label>
                <input
                  id="rec-key"
                  type="text"
                  required
                  value={recoveryKeyInput}
                  onChange={(e) => setRecoveryKeyInput(e.target.value.toUpperCase())}
                  placeholder="NOC-XXXX-XXXX-XXXX-XXXX"
                  className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3.5 py-2.5 font-mono text-sm text-[#d97706] placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="rec-pw" className="block text-xs font-medium text-neutral-300">
                  Nouveau mot de passe
                </label>
                <input
                  id="rec-pw"
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimum 6 caractères"
                  className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3.5 py-2.5 text-sm text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={authLoading}
                className="w-full rounded-xl bg-amber-600 hover:bg-amber-700 py-2.5 text-sm font-semibold text-[#050507] disabled:opacity-50 transition-colors duration-200 cursor-pointer"
              >
                {authLoading ? 'Réinitialisation...' : 'Valider avec la clé de sécurité'}
              </button>

              <div className="flex items-center justify-between pt-1 text-xs">
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="inline-flex items-center gap-1 text-[#a1a1aa] hover:text-white cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Retour à la connexion
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('forgot')}
                  className="text-[#d97706] hover:text-amber-400 cursor-pointer"
                >
                  Code par e-mail
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
