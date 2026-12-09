import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  FileText,
  KeyRound,
  MailCheck,
  RefreshCw,
  Settings,
  XCircle,
} from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import type { ApplicationRecord, ApplicationStatus, PageRoute, UserProfile } from '../types';

interface PlayerSpacePageProps {
  user: UserProfile | null;
  token: string | null;
  pendingOfferId: string | null;
  onAuthSuccess: (token: string, user: UserProfile) => void;
  onUserUpdated: (user: UserProfile) => void;
  onNavigate: (route: PageRoute) => void;
}

type AuthMode = 'login' | 'register' | 'verify' | 'forgot' | 'reset';
type AccountTab = 'applications' | 'settings';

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
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-400">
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
        onNavigate('/offres');
      }
    } catch (err) {
      if (err instanceof ApiError && err.data?.needsVerification) {
        const targetEmail = typeof err.data.email === 'string' ? err.data.email : email.trim();
        setEmail(targetEmail);
        setAuthMode('verify');
        setAuthNotice(err.message);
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
        onNavigate('/offres');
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

  // --- Authenticated Account View ---
  if (user && token) {
    return (
      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12 sm:py-16 space-y-10">
        {/* Account Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 pb-8 border-b border-white/8">
          <div className="space-y-2">
            <p className="text-xs font-medium tracking-wider text-[#2dd4bf]">Espace Joueur</p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#f4f4f7]">
              Mon compte — {user.pseudo}
            </h1>
            <p className="text-sm text-[#9898a8]">{user.email}</p>
          </div>

          <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#16161e] p-1 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setActiveTab('applications')}
              className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'applications'
                  ? 'bg-[#2dd4bf] text-[#081111]'
                  : 'text-[#a6a6b8] hover:text-[#f4f4f7]'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              Mes candidatures
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'settings'
                  ? 'bg-[#2dd4bf] text-[#081111]'
                  : 'text-[#a6a6b8] hover:text-[#f4f4f7]'
              }`}
            >
              <Settings className="w-3.5 h-3.5" />
              Paramètres
            </button>
          </div>
        </div>

        {/* Tab 1: Mes candidatures */}
        {activeTab === 'applications' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between gap-4">
              <h2 className="font-display text-xl font-semibold text-[#f4f4f7]">
                Suivi de vos candidatures ({applications.length})
              </h2>
              <button
                type="button"
                onClick={loadApplications}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-[#16161e] px-3 py-1.5 text-xs font-medium text-[#d0d0de] hover:border-[#2dd4bf]/50 hover:text-[#2dd4bf] transition-colors cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${appsLoading ? 'animate-spin' : ''}`} />
                Actualiser
              </button>
            </div>

            {appsError && (
              <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
                {appsError}
              </div>
            )}

            {appsLoading && applications.length === 0 ? (
              <div className="space-y-3">
                {[1, 2].map((n) => (
                  <div
                    key={n}
                    className="h-24 rounded-xl border border-white/8 bg-[#16161e] animate-pulse"
                  />
                ))}
              </div>
            ) : applications.length === 0 ? (
              <div className="rounded-2xl border border-white/8 bg-[#16161e] p-10 text-center space-y-4">
                <p className="text-base font-medium text-[#f4f4f7]">
                  Vous n’avez pas encore déposé de candidature.
                </p>
                <p className="text-sm text-[#9898a8] max-w-md mx-auto">
                  Consultez nos postes ouverts et rejoignez l’équipe d’Aetheria RP.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('/offres')}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#2dd4bf] px-4 py-2.5 text-xs font-semibold text-[#081111] hover:bg-[#5eead4] transition-colors cursor-pointer"
                >
                  Voir les offres de recrutement
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {applications.map((app) => {
                  const isExpanded = expandedAppId === app.id;
                  return (
                    <div
                      key={app.id}
                      className="rounded-xl border border-white/8 bg-[#16161e] overflow-hidden"
                    >
                      <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-[#9898a8]">
                            <span className="font-mono tabular-nums">#{app.id}</span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">
                              Envoyée le {formatDate(app.created_at)}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>Discord : {app.discord}</span>
                          </div>
                          <h3 className="font-display text-lg font-semibold text-[#f4f4f7]">
                            {app.position}
                          </h3>
                        </div>

                        <div className="flex items-center gap-4 shrink-0">
                          <StatusIndicator status={app.status} />
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedAppId(isExpanded ? null : app.id)
                            }
                            className="rounded-lg border border-white/10 px-3 py-1.5 text-xs font-medium text-[#d4d4e0] hover:border-[#2dd4bf]/50 hover:text-[#2dd4bf] transition-colors cursor-pointer"
                          >
                            {isExpanded ? 'Masquer' : 'Détails'}
                          </button>
                        </div>
                      </div>

                      {isExpanded && (
                        <div className="border-t border-white/8 bg-[#121218] px-5 py-4 space-y-3 text-sm">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-[#9898a8]">
                            <div>
                              <span className="font-semibold text-[#d4d4e0]">Disponibilités : </span>
                              {app.availability || 'Non précisées'}
                            </div>
                            <div>
                              <span className="font-semibold text-[#d4d4e0]">Âge : </span>
                              <span className="tabular-nums">{app.age ?? 'Non précisé'}</span>
                            </div>
                          </div>
                          {app.experience && (
                            <div>
                              <p className="text-xs font-semibold text-[#d4d4e0] mb-1">
                                Expérience
                              </p>
                              <p className="text-xs sm:text-sm text-[#9898a8] whitespace-pre-line">
                                {app.experience}
                              </p>
                            </div>
                          )}
                          <div>
                            <p className="text-xs font-semibold text-[#d4d4e0] mb-1">Motivation</p>
                            <p className="text-xs sm:text-sm text-[#b4b4c4] whitespace-pre-line">
                              {app.motivation}
                            </p>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Paramètres */}
        {activeTab === 'settings' && (
          <div className="max-w-xl rounded-2xl border border-white/10 bg-[#16161e] p-6 sm:p-8 space-y-6">
            <div>
              <h2 className="font-display text-xl font-semibold text-[#f4f4f7]">
                Paramètres du compte
              </h2>
              <p className="mt-1 text-sm text-[#9898a8]">
                Modifiez votre pseudo affiché ou mettez à jour votre mot de passe.
              </p>
            </div>

            {settingsError && (
              <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
                {settingsError}
              </div>
            )}
            {settingsSuccess && (
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
                {settingsSuccess}
              </div>
            )}

            <form onSubmit={handleUpdateSettings} className="space-y-5">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#9898a8]">
                  Adresse e-mail (non modifiable)
                </label>
                <input
                  type="email"
                  value={user.email}
                  readOnly
                  className="w-full rounded-lg border border-white/10 bg-[#0f0f14] px-3.5 py-2.5 text-sm text-[#7f7f94] cursor-not-allowed"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="settings-pseudo" className="block text-xs font-medium text-[#c4c4d4]">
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
                  className="w-full rounded-lg border border-white/12 bg-[#0f0f14] px-3.5 py-2.5 text-sm text-[#f4f4f7] focus:border-[#2dd4bf] focus:outline-none"
                />
              </div>

              <div className="pt-4 border-t border-white/8 space-y-4">
                <p className="text-xs font-semibold text-[#f4f4f7]">
                  Changer de mot de passe (optionnel)
                </p>
                <div className="space-y-1.5">
                  <label
                    htmlFor="settings-current-pw"
                    className="block text-xs font-medium text-[#c4c4d4]"
                  >
                    Mot de passe actuel
                  </label>
                  <input
                    id="settings-current-pw"
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Requis pour changer le mot de passe"
                    className="w-full rounded-lg border border-white/12 bg-[#0f0f14] px-3.5 py-2.5 text-sm text-[#f4f4f7] placeholder:text-[#5c5c70] focus:border-[#2dd4bf] focus:outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="settings-new-pw"
                    className="block text-xs font-medium text-[#c4c4d4]"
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
                    className="w-full rounded-lg border border-white/12 bg-[#0f0f14] px-3.5 py-2.5 text-sm text-[#f4f4f7] placeholder:text-[#5c5c70] focus:border-[#2dd4bf] focus:outline-none"
                  />
                </div>
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  disabled={settingsSaving}
                  className="rounded-lg bg-[#2dd4bf] px-5 py-2.5 text-sm font-semibold text-[#081111] hover:bg-[#5eead4] disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {settingsSaving ? 'Enregistrement...' : 'Enregistrer les modifications'}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  // --- Unauthenticated View (Login / Register / 6-digit Verify / Forgot / Reset) ---
  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12 sm:py-16">
      <div className="mx-auto max-w-md space-y-6">
        <div className="text-center space-y-2">
          <p className="text-xs font-medium tracking-wider text-[#2dd4bf]">Espace Joueur</p>
          <h1 className="font-display text-3xl font-bold tracking-tight text-[#f4f4f7]">
            {authMode === 'login' && 'Connexion à votre compte'}
            {authMode === 'register' && 'Créer un compte joueur'}
            {authMode === 'verify' && 'Vérification par e-mail'}
            {authMode === 'forgot' && 'Mot de passe oublié'}
            {authMode === 'reset' && 'Nouveau mot de passe'}
          </h1>
          <p className="text-sm text-[#9898a8]">
            {authMode === 'login' &&
              'Accédez à vos candidatures et gérez vos paramètres Aetheria RP.'}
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
          <div className="grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-[#16161e] p-1">
            <button
              type="button"
              onClick={() => switchMode('login')}
              className={`rounded-lg py-2 text-xs font-semibold transition-colors cursor-pointer ${
                authMode === 'login'
                  ? 'bg-[#2dd4bf] text-[#081111]'
                  : 'text-[#a6a6b8] hover:text-[#f4f4f7]'
              }`}
            >
              Connexion
            </button>
            <button
              type="button"
              onClick={() => switchMode('register')}
              className={`rounded-lg py-2 text-xs font-semibold transition-colors cursor-pointer ${
                authMode === 'register'
                  ? 'bg-[#2dd4bf] text-[#081111]'
                  : 'text-[#a6a6b8] hover:text-[#f4f4f7]'
              }`}
            >
              Inscription
            </button>
          </div>
        )}

        <div className="rounded-2xl border border-white/10 bg-[#16161e] p-6 sm:p-8 space-y-5">
          {authError && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
              {authError}
            </div>
          )}
          {authNotice && (
            <div className="rounded-lg border border-[#2dd4bf]/30 bg-[#2dd4bf]/10 px-4 py-3 text-sm text-[#ccfbf1]">
              {authNotice}
            </div>
          )}

          {/* Mode: Login */}
          {authMode === 'login' && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="login-email" className="block text-xs font-medium text-[#c4c4d4]">
                  Adresse e-mail
                </label>
                <input
                  id="login-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="vous@exemple.com"
                  className="w-full rounded-lg border border-white/12 bg-[#0f0f14] px-3.5 py-2.5 text-sm text-[#f4f4f7] placeholder:text-[#5c5c70] focus:border-[#2dd4bf] focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="login-password" className="block text-xs font-medium text-[#c4c4d4]">
                    Mot de passe
                  </label>
                  <button
                    type="button"
                    onClick={() => switchMode('forgot')}
                    className="text-xs font-medium text-[#2dd4bf] hover:text-[#5eead4] cursor-pointer"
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
                  className="w-full rounded-lg border border-white/12 bg-[#0f0f14] px-3.5 py-2.5 text-sm text-[#f4f4f7] placeholder:text-[#5c5c70] focus:border-[#2dd4bf] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={authLoading}
                className="w-full rounded-lg bg-[#2dd4bf] py-2.5 text-sm font-semibold text-[#081111] hover:bg-[#5eead4] disabled:opacity-50 transition-colors cursor-pointer"
              >
                {authLoading ? 'Connexion...' : 'Se connecter'}
              </button>
            </form>
          )}

          {/* Mode: Register */}
          {authMode === 'register' && (
            <form onSubmit={handleRegister} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="reg-pseudo" className="block text-xs font-medium text-[#c4c4d4]">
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
                  className="w-full rounded-lg border border-white/12 bg-[#0f0f14] px-3.5 py-2.5 text-sm text-[#f4f4f7] placeholder:text-[#5c5c70] focus:border-[#2dd4bf] focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="reg-email" className="block text-xs font-medium text-[#c4c4d4]">
                  Adresse e-mail
                </label>
                <input
                  id="reg-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="vous@exemple.com"
                  className="w-full rounded-lg border border-white/12 bg-[#0f0f14] px-3.5 py-2.5 text-sm text-[#f4f4f7] placeholder:text-[#5c5c70] focus:border-[#2dd4bf] focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="reg-password" className="block text-xs font-medium text-[#c4c4d4]">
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
                  className="w-full rounded-lg border border-white/12 bg-[#0f0f14] px-3.5 py-2.5 text-sm text-[#f4f4f7] placeholder:text-[#5c5c70] focus:border-[#2dd4bf] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={authLoading}
                className="w-full rounded-lg bg-[#2dd4bf] py-2.5 text-sm font-semibold text-[#081111] hover:bg-[#5eead4] disabled:opacity-50 transition-colors cursor-pointer"
              >
                {authLoading ? 'Envoi du code...' : 'Créer mon compte'}
              </button>
            </form>
          )}

          {/* Mode: 6-digit Verification */}
          {authMode === 'verify' && (
            <form onSubmit={handleVerifyCode} className="space-y-5">
              <div className="flex items-center gap-3 text-xs text-[#9898a8]">
                <MailCheck className="w-4 h-4 text-[#2dd4bf] shrink-0" />
                <span>Code à 6 chiffres valable 20 minutes</span>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="verify-code" className="block text-xs font-medium text-[#c4c4d4]">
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
                  className="w-full rounded-lg border border-white/15 bg-[#0f0f14] px-4 py-3 text-center font-mono text-2xl font-bold tracking-[0.35em] text-[#2dd4bf] tabular-nums placeholder:text-[#3b3b4d] focus:border-[#2dd4bf] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={authLoading || code.length !== 6}
                className="w-full rounded-lg bg-[#2dd4bf] py-2.5 text-sm font-semibold text-[#081111] hover:bg-[#5eead4] disabled:opacity-50 transition-colors cursor-pointer"
              >
                {authLoading ? 'Vérification...' : 'Valider le compte'}
              </button>

              <div className="flex items-center justify-between pt-2 border-t border-white/8 text-xs">
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="inline-flex items-center gap-1 text-[#9898a8] hover:text-[#f4f4f7] cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Retour
                </button>
                <button
                  type="button"
                  onClick={handleResendCode}
                  disabled={resendLoading}
                  className="font-semibold text-[#2dd4bf] hover:text-[#5eead4] disabled:opacity-50 cursor-pointer"
                >
                  {resendLoading ? 'Envoi...' : 'Renvoyer le code'}
                </button>
              </div>
            </form>
          )}

          {/* Mode: Forgot Password */}
          {authMode === 'forgot' && (
            <form onSubmit={handleForgotPassword} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="forgot-email" className="block text-xs font-medium text-[#c4c4d4]">
                  Adresse e-mail du compte
                </label>
                <input
                  id="forgot-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="vous@exemple.com"
                  className="w-full rounded-lg border border-white/12 bg-[#0f0f14] px-3.5 py-2.5 text-sm text-[#f4f4f7] placeholder:text-[#5c5c70] focus:border-[#2dd4bf] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={authLoading}
                className="w-full rounded-lg bg-[#2dd4bf] py-2.5 text-sm font-semibold text-[#081111] hover:bg-[#5eead4] disabled:opacity-50 transition-colors cursor-pointer"
              >
                {authLoading ? 'Envoi en cours...' : 'Envoyer le code de récupération'}
              </button>

              <button
                type="button"
                onClick={() => switchMode('login')}
                className="inline-flex items-center gap-1 text-xs text-[#9898a8] hover:text-[#f4f4f7] cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Retour à la connexion
              </button>
            </form>
          )}

          {/* Mode: Reset Password */}
          {authMode === 'reset' && (
            <form onSubmit={handleResetPassword} className="space-y-4">
              <div className="flex items-center gap-2 text-xs text-[#9898a8]">
                <KeyRound className="w-4 h-4 text-[#2dd4bf] shrink-0" />
                <span>Code à 6 chiffres valable 20 minutes</span>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="reset-code" className="block text-xs font-medium text-[#c4c4d4]">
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
                  className="w-full rounded-lg border border-white/15 bg-[#0f0f14] px-4 py-2.5 text-center font-mono text-xl font-bold tracking-[0.3em] text-[#2dd4bf] tabular-nums focus:border-[#2dd4bf] focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="reset-pw" className="block text-xs font-medium text-[#c4c4d4]">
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
                  className="w-full rounded-lg border border-white/12 bg-[#0f0f14] px-3.5 py-2.5 text-sm text-[#f4f4f7] focus:border-[#2dd4bf] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={authLoading || code.length !== 6}
                className="w-full rounded-lg bg-[#2dd4bf] py-2.5 text-sm font-semibold text-[#081111] hover:bg-[#5eead4] disabled:opacity-50 transition-colors cursor-pointer"
              >
                {authLoading ? 'Mise à jour...' : 'Réinitialiser le mot de passe'}
              </button>

              <button
                type="button"
                onClick={() => switchMode('login')}
                className="inline-flex items-center gap-1 text-xs text-[#9898a8] hover:text-[#f4f4f7] cursor-pointer"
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
