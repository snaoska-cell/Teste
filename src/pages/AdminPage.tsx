import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Inbox,
  LogOut,
  Mail,
  RefreshCw,
  Search,
  Send,
  Shield,
  Trash2,
  Users,
  XCircle,
} from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import type {
  AdminProfile,
  ApplicationRecord,
  ApplicationStatus,
  ContactMessage,
} from '../types';

interface AdminPageProps {
  admin: AdminProfile | null;
  adminToken: string | null;
  onAdminLogin: (token: string, admin: AdminProfile) => void;
  onAdminLogout: () => void;
}

type AdminTab = 'applications' | 'contacts';

function formatDate(dateStr: string) {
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

function ApplicationStatusLabel({ status }: { status: ApplicationStatus }) {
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

export function AdminPage({
  admin,
  adminToken,
  onAdminLogin,
  onAdminLogout,
}: AdminPageProps) {
  // Login state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  // Dashboard state
  const [activeTab, setActiveTab] = useState<AdminTab>('applications');
  const [applications, setApplications] = useState<ApplicationRecord[]>([]);
  const [contacts, setContacts] = useState<ContactMessage[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // Filters & Selection
  const [appStatusFilter, setAppStatusFilter] = useState<'Toutes' | ApplicationStatus>('Toutes');
  const [appSearch, setAppSearch] = useState('');
  const [selectedApp, setSelectedApp] = useState<ApplicationRecord | null>(null);
  const [confirmDeleteAppId, setConfirmDeleteAppId] = useState<number | null>(null);

  const [contactFilter, setContactFilter] = useState<'Tous' | 'Nouveau' | 'Répondu'>('Tous');
  const [selectedContact, setSelectedContact] = useState<ContactMessage | null>(null);
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [confirmDeleteContactId, setConfirmDeleteContactId] = useState<number | null>(null);

  const loadAllData = useCallback(async () => {
    if (!adminToken) return;
    setLoadingData(true);
    setActionError(null);
    try {
      const [appsRes, contactsRes] = await Promise.all([
        apiFetch<{ applications: ApplicationRecord[] }>('/api/admin/applications', {
          token: adminToken,
        }),
        apiFetch<{ contacts: ContactMessage[] }>('/api/admin/contacts', {
          token: adminToken,
        }),
      ]);
      setApplications(appsRes.applications);
      setContacts(contactsRes.contacts);
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : 'Erreur de chargement des données admin.'
      );
    } finally {
      setLoadingData(false);
    }
  }, [adminToken]);

  useEffect(() => {
    if (admin && adminToken) {
      loadAllData();
    }
  }, [admin, adminToken, loadAllData]);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setLoginLoading(true);
    try {
      const res = await apiFetch<{ token: string; admin: AdminProfile }>('/api/admin/login', {
        method: 'POST',
        body: { email: email.trim(), password },
      });
      onAdminLogin(res.token, res.admin);
      setPassword('');
    } catch (err) {
      setLoginError(err instanceof ApiError ? err.message : 'Connexion administrateur refusée.');
    } finally {
      setLoginLoading(false);
    }
  };

  const handleUpdateAppStatus = async (appId: number, status: ApplicationStatus) => {
    if (!adminToken) return;
    setActionError(null);
    setActionSuccess(null);
    try {
      const res = await apiFetch<{ application: ApplicationRecord; message: string }>(
        `/api/admin/applications/${appId}`,
        {
          method: 'PATCH',
          token: adminToken,
          body: { status },
        }
      );
      setApplications((prev) => prev.map((a) => (a.id === appId ? res.application : a)));
      if (selectedApp?.id === appId) {
        setSelectedApp(res.application);
      }
      setActionSuccess(`Candidature #${appId} passée à « ${status} ».`);
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Erreur de mise à jour.');
    }
  };

  const handleDeleteApp = async (appId: number) => {
    if (!adminToken) return;
    setActionError(null);
    setActionSuccess(null);
    try {
      await apiFetch<{ message: string }>(`/api/admin/applications/${appId}`, {
        method: 'DELETE',
        token: adminToken,
      });
      setApplications((prev) => prev.filter((a) => a.id !== appId));
      if (selectedApp?.id === appId) setSelectedApp(null);
      setConfirmDeleteAppId(null);
      setActionSuccess(`Candidature #${appId} supprimée.`);
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Erreur lors de la suppression.');
    }
  };

  const handleSendContactReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken || !selectedContact) return;
    setActionError(null);
    setActionSuccess(null);
    setSendingReply(true);
    try {
      const res = await apiFetch<{ contact: ContactMessage; message: string }>(
        `/api/admin/contacts/${selectedContact.id}/reply`,
        {
          method: 'POST',
          token: adminToken,
          body: { replyMessage: replyText.trim() },
        }
      );
      setContacts((prev) => prev.map((c) => (c.id === selectedContact.id ? res.contact : c)));
      setSelectedContact(res.contact);
      setReplyText('');
      setActionSuccess(res.message);
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "Erreur d'envoi de la réponse.");
    } finally {
      setSendingReply(false);
    }
  };

  const handleDeleteContact = async (contactId: number) => {
    if (!adminToken) return;
    setActionError(null);
    setActionSuccess(null);
    try {
      await apiFetch<{ message: string }>(`/api/admin/contacts/${contactId}`, {
        method: 'DELETE',
        token: adminToken,
      });
      setContacts((prev) => prev.filter((c) => c.id !== contactId));
      if (selectedContact?.id === contactId) setSelectedContact(null);
      setConfirmDeleteContactId(null);
      setActionSuccess(`Message #${contactId} supprimé.`);
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Erreur lors de la suppression.');
    }
  };

  const filteredApplications = useMemo(() => {
    const q = appSearch.trim().toLowerCase();
    return applications.filter((a) => {
      if (appStatusFilter !== 'Toutes' && a.status !== appStatusFilter) return false;
      if (!q) return true;
      return (
        a.pseudo.toLowerCase().includes(q) ||
        a.email.toLowerCase().includes(q) ||
        a.position.toLowerCase().includes(q) ||
        a.discord.toLowerCase().includes(q)
      );
    });
  }, [applications, appStatusFilter, appSearch]);

  const filteredContacts = useMemo(() => {
    return contacts.filter((c) => {
      if (contactFilter === 'Tous') return true;
      return c.status === contactFilter;
    });
  }, [contacts, contactFilter]);

  const pendingAppsCount = applications.filter((a) => a.status === 'En attente').length;
  const unreadContactsCount = contacts.filter((c) => c.status === 'Nouveau').length;

  // --- Admin Login Screen ---
  if (!admin || !adminToken) {
    return (
      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-16">
        <div className="mx-auto max-w-md space-y-6">
          <div className="text-center space-y-2">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-[#2dd4bf]/30 bg-[#2dd4bf]/10 text-[#2dd4bf]">
              <Shield className="w-5 h-5" />
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#f4f4f7]">
              Administration Aetheria RP
            </h1>
            <p className="text-sm text-[#9898a8]">
              Accès réservé à l’équipe d’administration pour la gestion des candidatures et des
              messages.
            </p>
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#16161e] p-6 sm:p-8 space-y-5">
            {loginError && (
              <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
                {loginError}
              </div>
            )}

            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="admin-email" className="block text-xs font-medium text-[#c4c4d4]">
                  E-mail administrateur
                </label>
                <input
                  id="admin-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@aetheria-rp.fr"
                  className="w-full rounded-lg border border-white/12 bg-[#0f0f14] px-3.5 py-2.5 text-sm text-[#f4f4f7] placeholder:text-[#5c5c70] focus:border-[#2dd4bf] focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="admin-pw" className="block text-xs font-medium text-[#c4c4d4]">
                  Mot de passe
                </label>
                <input
                  id="admin-pw"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mot de passe administrateur"
                  className="w-full rounded-lg border border-white/12 bg-[#0f0f14] px-3.5 py-2.5 text-sm text-[#f4f4f7] placeholder:text-[#5c5c70] focus:border-[#2dd4bf] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={loginLoading}
                className="w-full rounded-lg bg-[#2dd4bf] py-2.5 text-sm font-semibold text-[#081111] hover:bg-[#5eead4] disabled:opacity-50 transition-colors cursor-pointer"
              >
                {loginLoading ? 'Vérification...' : 'Accéder au tableau de bord'}
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  // --- Authenticated Admin Dashboard ---
  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-10 sm:py-12 space-y-8">
      {/* Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-white/8">
        <div className="space-y-1">
          <p className="text-xs font-medium text-[#2dd4bf]">Tableau de bord Administration</p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#f4f4f7]">
            Gestion Aetheria RP
          </h1>
          <p className="text-xs text-[#9898a8]">Connecté : {admin.email}</p>
        </div>

        <div className="flex items-center gap-3 self-start sm:self-auto">
          <button
            type="button"
            onClick={loadAllData}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-[#16161e] px-3.5 py-2 text-xs font-medium text-[#d4d4e0] hover:border-[#2dd4bf]/50 hover:text-[#2dd4bf] transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
            Actualiser
          </button>
          <button
            type="button"
            onClick={onAdminLogout}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-[#16161e] px-3.5 py-2 text-xs font-semibold text-[#f4f4f7] hover:border-rose-500/40 hover:text-rose-300 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Quitter Admin
          </button>
        </div>
      </div>

      {/* Metrics Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-px overflow-hidden rounded-xl border border-white/8 bg-white/8">
        <div className="bg-[#16161e] px-5 py-4">
          <div className="text-xs text-[#9898a8]">Candidatures reçues</div>
          <div className="mt-1 font-mono text-2xl font-bold text-[#f4f4f7] tabular-nums">
            {applications.length}
          </div>
        </div>
        <div className="bg-[#16161e] px-5 py-4">
          <div className="text-xs text-[#9898a8]">Candidatures en attente</div>
          <div className="mt-1 font-mono text-2xl font-bold text-amber-400 tabular-nums">
            {pendingAppsCount}
          </div>
        </div>
        <div className="bg-[#16161e] px-5 py-4">
          <div className="text-xs text-[#9898a8]">Messages non répondus</div>
          <div className="mt-1 font-mono text-2xl font-bold text-[#2dd4bf] tabular-nums">
            {unreadContactsCount}
          </div>
        </div>
      </div>

      {/* Feedback banners */}
      {actionError && (
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          {actionError}
        </div>
      )}
      {actionSuccess && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
          {actionSuccess}
        </div>
      )}

      {/* Section Tabs */}
      <div className="flex items-center gap-2 border-b border-white/8 pb-4">
        <button
          type="button"
          onClick={() => setActiveTab('applications')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
            activeTab === 'applications'
              ? 'bg-[#2dd4bf] text-[#081111]'
              : 'border border-white/10 bg-[#16161e] text-[#b4b4c4] hover:text-[#f4f4f7]'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          Candidatures ({applications.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('contacts')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
            activeTab === 'contacts'
              ? 'bg-[#2dd4bf] text-[#081111]'
              : 'border border-white/10 bg-[#16161e] text-[#b4b4c4] hover:text-[#f4f4f7]'
          }`}
        >
          <Inbox className="w-3.5 h-3.5" />
          Messages de contact ({contacts.length})
        </button>
      </div>

      {/* TAB 1: APPLICATIONS */}
      {activeTab === 'applications' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Table / List */}
          <div className="lg:col-span-7 space-y-4">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#16161e] p-1">
                {(['Toutes', 'En attente', 'Acceptée', 'Refusée'] as const).map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setAppStatusFilter(status)}
                    className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      appStatusFilter === status
                        ? 'bg-[#2dd4bf] text-[#081111]'
                        : 'text-[#9898a8] hover:text-[#f4f4f7]'
                    }`}
                  >
                    {status}
                  </button>
                ))}
              </div>

              <div className="relative flex-1 sm:max-w-[220px]">
                <Search className="w-3.5 h-3.5 text-[#6c6c80] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={appSearch}
                  onChange={(e) => setAppSearch(e.target.value)}
                  placeholder="Rechercher..."
                  className="w-full rounded-lg border border-white/10 bg-[#16161e] pl-8 pr-3 py-2 text-xs text-[#f4f4f7] placeholder:text-[#6c6c80] focus:border-[#2dd4bf] focus:outline-none"
                />
              </div>
            </div>

            {filteredApplications.length === 0 ? (
              <div className="rounded-xl border border-white/8 bg-[#16161e] p-8 text-center text-sm text-[#9898a8]">
                Aucune candidature ne correspond aux filtres sélectionnés.
              </div>
            ) : (
              <div className="overflow-hidden rounded-xl border border-white/8 bg-[#16161e] divide-y divide-white/8">
                {filteredApplications.map((app) => {
                  const isSelected = selectedApp?.id === app.id;
                  return (
                    <div
                      key={app.id}
                      onClick={() => setSelectedApp(app)}
                      className={`p-4 flex items-center justify-between gap-4 cursor-pointer transition-colors ${
                        isSelected ? 'bg-[#2dd4bf]/8' : 'hover:bg-white/[0.02]'
                      }`}
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 text-xs text-[#9898a8]">
                          <span className="font-mono tabular-nums">#{app.id}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-[#2dd4bf] truncate">{app.position}</span>
                        </div>
                        <div className="text-sm font-semibold text-[#f4f4f7] truncate">
                          {app.pseudo}
                        </div>
                        <div className="text-xs text-[#848498] truncate">{app.email}</div>
                      </div>

                      <div className="text-right shrink-0 space-y-1">
                        <ApplicationStatusLabel status={app.status} />
                        <div className="text-[11px] text-[#7a7a8e] tabular-nums">
                          {formatDate(app.created_at)}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: Application Inspector */}
          <div className="lg:col-span-5">
            {selectedApp ? (
              <div className="rounded-xl border border-white/10 bg-[#16161e] p-6 space-y-5">
                <div className="flex items-start justify-between gap-4 pb-4 border-b border-white/8">
                  <div>
                    <p className="text-xs font-medium text-[#2dd4bf]">
                      Candidature #{selectedApp.id} · {selectedApp.position}
                    </p>
                    <h2 className="font-display text-xl font-bold text-[#f4f4f7] mt-1">
                      {selectedApp.pseudo}
                    </h2>
                    <p className="text-xs text-[#9898a8]">{selectedApp.email}</p>
                  </div>
                  <ApplicationStatusLabel status={selectedApp.status} />
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded-lg border border-white/8 bg-[#0f0f14] p-3">
                    <span className="text-[#848498] block">Discord</span>
                    <span className="font-medium text-[#f4f4f7] mt-0.5 block">
                      {selectedApp.discord}
                    </span>
                  </div>
                  <div className="rounded-lg border border-white/8 bg-[#0f0f14] p-3">
                    <span className="text-[#848498] block">Âge</span>
                    <span className="font-medium text-[#f4f4f7] tabular-nums mt-0.5 block">
                      {selectedApp.age ?? 'Non précisé'}
                    </span>
                  </div>
                </div>

                <div className="space-y-1 text-xs">
                  <span className="font-semibold text-[#d4d4e0]">Disponibilités</span>
                  <p className="text-[#9898a8]">{selectedApp.availability || 'Non précisées'}</p>
                </div>

                {selectedApp.experience && (
                  <div className="space-y-1 text-xs">
                    <span className="font-semibold text-[#d4d4e0]">Expérience</span>
                    <p className="text-[#9898a8] whitespace-pre-line leading-relaxed">
                      {selectedApp.experience}
                    </p>
                  </div>
                )}

                <div className="space-y-1 text-xs">
                  <span className="font-semibold text-[#d4d4e0]">Motivation</span>
                  <p className="text-[#c2c2d1] whitespace-pre-line leading-relaxed">
                    {selectedApp.motivation}
                  </p>
                </div>

                <div className="pt-4 border-t border-white/8 space-y-3">
                  <p className="text-xs font-semibold text-[#f4f4f7]">Décision</p>
                  <div className="grid grid-cols-3 gap-2">
                    {(['En attente', 'Acceptée', 'Refusée'] as ApplicationStatus[]).map(
                      (statusOption) => (
                        <button
                          key={statusOption}
                          type="button"
                          onClick={() => handleUpdateAppStatus(selectedApp.id, statusOption)}
                          className={`rounded-lg py-2 px-2 text-xs font-semibold border transition-colors cursor-pointer ${
                            selectedApp.status === statusOption
                              ? 'border-[#2dd4bf] bg-[#2dd4bf]/15 text-[#2dd4bf]'
                              : 'border-white/10 bg-[#0f0f14] text-[#b4b4c4] hover:border-white/25'
                          }`}
                        >
                          {statusOption}
                        </button>
                      )
                    )}
                  </div>

                  <div className="pt-2 flex items-center justify-end">
                    {confirmDeleteAppId === selectedApp.id ? (
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-rose-300">Confirmer ?</span>
                        <button
                          type="button"
                          onClick={() => handleDeleteApp(selectedApp.id)}
                          className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500 cursor-pointer"
                        >
                          Supprimer
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteAppId(null)}
                          className="rounded-lg border border-white/12 px-3 py-1.5 text-xs text-[#d4d4e0] cursor-pointer"
                        >
                          Annuler
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteAppId(selectedApp.id)}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-400 hover:text-rose-300 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Supprimer la candidature
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-white/8 bg-[#16161e] p-8 text-center text-sm text-[#9898a8]">
                Sélectionnez une candidature dans la liste pour consulter le dossier complet et
                modifier son statut.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: CONTACT MESSAGES */}
      {activeTab === 'contacts' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Contact List */}
          <div className="lg:col-span-6 space-y-4">
            <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#16161e] p-1 self-start w-fit">
              {(['Tous', 'Nouveau', 'Répondu'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setContactFilter(status)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    contactFilter === status
                      ? 'bg-[#2dd4bf] text-[#081111]'
                      : 'text-[#9898a8] hover:text-[#f4f4f7]'
                  }`}
                >
                  {status}
                </button>
              ))}
            </div>

            {filteredContacts.length === 0 ? (
              <div className="rounded-xl border border-white/8 bg-[#16161e] p-8 text-center text-sm text-[#9898a8]">
                Aucun message de contact pour ce filtre.
              </div>
            ) : (
              <div className="overflow-hidden rounded-xl border border-white/8 bg-[#16161e] divide-y divide-white/8">
                {filteredContacts.map((msg) => {
                  const isSelected = selectedContact?.id === msg.id;
                  return (
                    <div
                      key={msg.id}
                      onClick={() => {
                        setSelectedContact(msg);
                        setReplyText('');
                        setConfirmDeleteContactId(null);
                      }}
                      className={`p-4 cursor-pointer transition-colors space-y-1.5 ${
                        isSelected ? 'bg-[#2dd4bf]/8' : 'hover:bg-white/[0.02]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-[#2dd4bf]">{msg.category}</span>
                        {msg.status === 'Répondu' ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Répondu
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-400">
                            <Clock className="w-3.5 h-3.5" />
                            Nouveau
                          </span>
                        )}
                      </div>
                      <h3 className="text-sm font-semibold text-[#f4f4f7] truncate">
                        {msg.subject}
                      </h3>
                      <div className="flex items-center justify-between text-xs text-[#848498]">
                        <span className="truncate">
                          {msg.name} · {msg.email}
                        </span>
                        <span className="tabular-nums shrink-0 ml-2">
                          {formatDate(msg.created_at)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: Message Reader & SMTP Email Reply */}
          <div className="lg:col-span-6">
            {selectedContact ? (
              <div className="rounded-xl border border-white/10 bg-[#16161e] p-6 space-y-5">
                <div className="flex items-start justify-between gap-4 pb-4 border-b border-white/8">
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-[#2dd4bf]">
                      {selectedContact.category} · Message #{selectedContact.id}
                    </p>
                    <h2 className="font-display text-xl font-bold text-[#f4f4f7]">
                      {selectedContact.subject}
                    </h2>
                    <p className="text-xs text-[#9898a8]">
                      De <span className="text-[#f4f4f7]">{selectedContact.name}</span> (
                      {selectedContact.email})
                    </p>
                  </div>
                  {selectedContact.status === 'Répondu' ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400 shrink-0">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Répondu
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-400 shrink-0">
                      <Clock className="w-3.5 h-3.5" />
                      Nouveau
                    </span>
                  )}
                </div>

                <div className="rounded-lg border border-white/8 bg-[#0f0f14] p-4 text-sm text-[#d4d4e0] whitespace-pre-line leading-relaxed">
                  {selectedContact.message}
                </div>

                {selectedContact.admin_reply && (
                  <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/5 p-4 space-y-1.5">
                    <div className="flex items-center justify-between text-xs text-emerald-400 font-semibold">
                      <span>Réponse envoyée par e-mail</span>
                      {selectedContact.replied_at && (
                        <span className="tabular-nums font-normal">
                          {formatDate(selectedContact.replied_at)}
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-[#d4d4e0] whitespace-pre-line">
                      {selectedContact.admin_reply}
                    </p>
                  </div>
                )}

                <form
                  onSubmit={handleSendContactReply}
                  className="pt-4 border-t border-white/8 space-y-3"
                >
                  <label
                    htmlFor="admin-reply-input"
                    className="flex items-center gap-2 text-xs font-semibold text-[#f4f4f7]"
                  >
                    <Mail className="w-3.5 h-3.5 text-[#2dd4bf]" />
                    {selectedContact.status === 'Répondu'
                      ? 'Envoyer une nouvelle réponse par e-mail'
                      : 'Répondre directement par e-mail (SMTP Gmail)'}
                  </label>
                  <textarea
                    id="admin-reply-input"
                    rows={4}
                    required
                    minLength={5}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder={`Rédigez votre réponse à ${selectedContact.name}...`}
                    className="w-full rounded-lg border border-white/12 bg-[#0f0f14] px-3.5 py-2.5 text-sm text-[#f4f4f7] placeholder:text-[#5c5c70] focus:border-[#2dd4bf] focus:outline-none"
                  />

                  <div className="flex items-center justify-between gap-3">
                    {confirmDeleteContactId === selectedContact.id ? (
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-rose-300">Supprimer ?</span>
                        <button
                          type="button"
                          onClick={() => handleDeleteContact(selectedContact.id)}
                          className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                        >
                          Oui
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteContactId(null)}
                          className="rounded-lg border border-white/12 px-2.5 py-1.5 text-xs text-[#d4d4e0] cursor-pointer"
                        >
                          Non
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteContactId(selectedContact.id)}
                        className="inline-flex items-center gap-1 text-xs text-rose-400 hover:text-rose-300 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Supprimer
                      </button>
                    )}

                    <button
                      type="submit"
                      disabled={sendingReply}
                      className="inline-flex items-center gap-2 rounded-lg bg-[#2dd4bf] px-4 py-2 text-xs font-semibold text-[#081111] hover:bg-[#5eead4] disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      {sendingReply ? 'Envoi SMTP...' : 'Envoyer la réponse'}
                    </button>
                  </div>
                </form>
              </div>
            ) : (
              <div className="rounded-xl border border-white/8 bg-[#16161e] p-8 text-center text-sm text-[#9898a8]">
                Sélectionnez un message pour le lire et répondre directement par e-mail depuis
                l’interface.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
