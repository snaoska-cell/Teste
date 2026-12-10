import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Briefcase,
  CheckCircle2,
  Clock,
  Lock,
  LogOut,
  MessageSquare,
  Plus,
  RefreshCw,
  Save,
  Search,
  Send,
  Shield,
  Ticket,
  Trash2,
  Unlock,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import { TicketStatusBadge } from '../components/PlayerTicketsPanel';
import {
  computePartScore,
  computeTotalScore,
  createEmptyScores,
  PART_A_CRITERIA,
  PART_B_CRITERIA,
  parseScoresJson,
  SCORE_PASS_THRESHOLD,
  SCORING_CRITERIA,
  type ApplicationScores,
  type ScoringCriterionKey,
} from '../lib/scoring';
import type {
  AdminProfile,
  ApplicationRecord,
  ApplicationStatus,
  Offer,
  TicketRecord,
  TicketStatus,
} from '../types';

interface AdminPageProps {
  admin: AdminProfile | null;
  adminToken: string | null;
  onAdminLogin: (token: string, admin: AdminProfile) => void;
  onAdminLogout: () => void;
}

type AdminTab = 'applications' | 'offers' | 'tickets';

const DEFAULT_REFUSAL_OPTION = 'Points insuffisants (score inférieur à 70/100)';

const REFUSAL_OPTIONS = [
  DEFAULT_REFUSAL_OPTION,
  'Disponibilités insuffisantes pour les besoins du serveur',
  'Mises en situation à approfondir',
  'Autre motif (préciser ci-dessous)',
];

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
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#d97706]">
      <Clock className="w-3.5 h-3.5" />
      En attente
    </span>
  );
}

function QuestionScoreSelect({
  criterionKey,
  value,
  onChange,
}: {
  criterionKey: ScoringCriterionKey;
  value: number;
  onChange: (key: ScoringCriterionKey, nextValue: number) => void;
}) {
  const criterion = SCORING_CRITERIA.find((c) => c.key === criterionKey);
  const maxPoints = criterion?.maxPoints ?? 5;

  return (
    <div className="inline-flex items-center gap-2 shrink-0">
      <label className="sr-only" htmlFor={`score-${criterionKey}`}>
        Note pour {criterion?.label ?? criterionKey}
      </label>
      <select
        id={`score-${criterionKey}`}
        value={value}
        onChange={(e) => onChange(criterionKey, Number(e.target.value))}
        className="rounded-lg border border-zinc-800 bg-[#121216] px-2.5 py-1 text-xs font-semibold text-[#d97706] tabular-nums focus:border-amber-600 focus:outline-none cursor-pointer"
      >
        {Array.from({ length: maxPoints + 1 }, (_, score) => (
          <option key={score} value={score}>
            {score} / {maxPoints}
          </option>
        ))}
      </select>
    </div>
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
  const [tickets, setTickets] = useState<TicketRecord[]>([]);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [offerDrafts, setOfferDrafts] = useState<
    Record<string, { title: string; department: string; commitment: string; slots: string }>
  >({});
  const [savingOfferId, setSavingOfferId] = useState<string | null>(null);
  const [togglingAllOffers, setTogglingAllOffers] = useState(false);
  const [confirmDeleteOfferId, setConfirmDeleteOfferId] = useState<string | null>(null);
  const [newOfferTitle, setNewOfferTitle] = useState('');
  const [newOfferDepartment, setNewOfferDepartment] = useState('');
  const [newOfferCommitment, setNewOfferCommitment] = useState('');
  const [newOfferSlots, setNewOfferSlots] = useState('2 postes ouverts');
  const [creatingOffer, setCreatingOffer] = useState(false);

  const [loadingData, setLoadingData] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // Filters & Selection
  const [appStatusFilter, setAppStatusFilter] = useState<'Toutes' | ApplicationStatus>('Toutes');
  const [appSearch, setAppSearch] = useState('');
  const [selectedApp, setSelectedApp] = useState<ApplicationRecord | null>(null);
  const [confirmDeleteAppId, setConfirmDeleteAppId] = useState<number | null>(null);

  // Per-application scoring state (strictly isolated by selectedApp.id)
  const [draftScores, setDraftScores] = useState<ApplicationScores>(() => createEmptyScores());
  const [scoresDirty, setScoresDirty] = useState(false);
  const [savingScores, setSavingScores] = useState(false);

  // Refusal reason dialog state
  const [refusalTargetApp, setRefusalTargetApp] = useState<ApplicationRecord | null>(null);
  const [refusalOption, setRefusalOption] = useState(DEFAULT_REFUSAL_OPTION);
  const [refusalDetailsInput, setRefusalDetailsInput] = useState('');
  const [refusalFormError, setRefusalFormError] = useState<string | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  // Appeal action state
  const [appealReplyInput, setAppealReplyInput] = useState('');
  const [processingAppeal, setProcessingAppeal] = useState(false);

  const [ticketFilter, setTicketFilter] = useState<'Tous' | TicketStatus>('Tous');
  const [ticketSearch, setTicketSearch] = useState('');
  const [selectedTicket, setSelectedTicket] = useState<TicketRecord | null>(null);
  const [loadingTicketDetail, setLoadingTicketDetail] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [updatingTicketStatus, setUpdatingTicketStatus] = useState(false);
  const [confirmDeleteTicketId, setConfirmDeleteTicketId] = useState<number | null>(null);

  useEffect(() => {
    if (!selectedApp) {
      setDraftScores(createEmptyScores());
      setScoresDirty(false);
      return;
    }
    setDraftScores(parseScoresJson(selectedApp.scores_json));
    setScoresDirty(false);
    setAppealReplyInput('');
  }, [selectedApp?.id, selectedApp?.scores_json]);

  const liveTotalScore = useMemo(() => computeTotalScore(draftScores), [draftScores]);
  const livePartAScore = useMemo(() => computePartScore(draftScores, 'A'), [draftScores]);
  const livePartBScore = useMemo(() => computePartScore(draftScores, 'B'), [draftScores]);
  const meetsThreshold = liveTotalScore >= SCORE_PASS_THRESHOLD;

  const handleScoreChange = (key: ScoringCriterionKey, nextValue: number) => {
    setDraftScores((prev) => ({
      ...prev,
      [key]: nextValue,
    }));
    setScoresDirty(true);
  };

  const syncOfferDrafts = useCallback((nextOffers: Offer[]) => {
    setOfferDrafts(
      Object.fromEntries(
        nextOffers.map((o) => [
          o.id,
          {
            title: o.title,
            department: o.department,
            commitment: o.commitment,
            slots: o.slots,
          },
        ])
      )
    );
  }, []);

  const loadAllData = useCallback(async () => {
    if (!adminToken) return;
    setLoadingData(true);
    setActionError(null);
    try {
      const [appsRes, ticketsRes, offersRes] = await Promise.all([
        apiFetch<{ applications: ApplicationRecord[] }>('/api/applications', {
          token: adminToken,
        }),
        apiFetch<{ tickets: TicketRecord[] }>('/api/admin/tickets', {
          token: adminToken,
        }),
        apiFetch<{ offers: Offer[] }>('/api/admin/offers', {
          token: adminToken,
        }),
      ]);
      setApplications(appsRes.applications);
      setTickets(ticketsRes.tickets);
      setOffers(offersRes.offers);
      syncOfferDrafts(offersRes.offers);
      setSelectedApp((prev) =>
        prev ? appsRes.applications.find((a) => a.id === prev.id) ?? null : null
      );
      setSelectedTicket((prev) => {
        if (!prev) return null;
        const matched = ticketsRes.tickets.find((t) => t.id === prev.id);
        return matched ? { ...prev, ...matched } : null;
      });
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : 'Erreur de chargement des données admin.'
      );
    } finally {
      setLoadingData(false);
    }
  }, [adminToken, syncOfferDrafts]);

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

  const handleSaveScores = async () => {
    if (!adminToken || !selectedApp) return;
    setActionError(null);
    setActionSuccess(null);
    setSavingScores(true);
    try {
      const res = await apiFetch<{ application: ApplicationRecord; message: string }>(
        `/api/applications/${selectedApp.id}`,
        {
          method: 'PATCH',
          token: adminToken,
          body: { scores: draftScores },
        }
      );
      setApplications((prev) =>
        prev.map((a) => (a.id === selectedApp.id ? res.application : a))
      );
      setSelectedApp(res.application);
      setScoresDirty(false);
      setActionSuccess(res.message);
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : "Erreur lors de la sauvegarde de l'évaluation."
      );
    } finally {
      setSavingScores(false);
    }
  };

  const handleUpdateAppStatus = async (
    appId: number,
    status: ApplicationStatus,
    refusalReason?: string
  ) => {
    if (!adminToken) return false;
    setActionError(null);
    setActionSuccess(null);
    setUpdatingStatus(true);
    try {
      const payload: {
        status: ApplicationStatus;
        refusal_reason?: string;
        scores?: ApplicationScores;
      } = { status };

      if (status === 'Refusée' && refusalReason !== undefined) {
        payload.refusal_reason = refusalReason;
      }
      if (
        selectedApp?.id === appId &&
        (scoresDirty ||
          ((status === 'Acceptée' || status === 'Refusée') &&
            (selectedApp.total_score === null || selectedApp.total_score === undefined)))
      ) {
        payload.scores = draftScores;
      }

      const res = await apiFetch<{ application: ApplicationRecord; message: string }>(
        `/api/applications/${appId}`,
        {
          method: 'PATCH',
          token: adminToken,
          body: payload,
        }
      );
      setApplications((prev) => prev.map((a) => (a.id === appId ? res.application : a)));
      if (selectedApp?.id === appId) {
        setSelectedApp(res.application);
        setScoresDirty(false);
      }
      setActionSuccess(res.message);
      return true;
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Erreur de mise à jour.';
      setActionError(msg);
      if (status === 'Refusée') {
        setRefusalFormError(msg);
      }
      return false;
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleStatusButtonClick = (app: ApplicationRecord, statusOption: ApplicationStatus) => {
    if (statusOption === 'Acceptée' && !meetsThreshold) return;
    if (statusOption === 'Refusée' && meetsThreshold) return;

    if (statusOption === 'Refusée') {
      setRefusalTargetApp(app);
      setRefusalOption(DEFAULT_REFUSAL_OPTION);
      setRefusalDetailsInput('');
      setRefusalFormError(null);
      return;
    }
    void handleUpdateAppStatus(app.id, statusOption);
  };

  const handleConfirmRefusal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refusalTargetApp) return;
    const detailsTrimmed = refusalDetailsInput.trim();
    const isCustomOnly = refusalOption.startsWith('Autre motif');

    if (isCustomOnly && detailsTrimmed.length < 3) {
      setRefusalFormError('Veuillez préciser le motif du refus dans le champ complémentaire.');
      return;
    }

    const fullReason = isCustomOnly
      ? detailsTrimmed
      : detailsTrimmed
        ? `${refusalOption} — ${detailsTrimmed}`
        : refusalOption;

    setRefusalFormError(null);
    const ok = await handleUpdateAppStatus(refusalTargetApp.id, 'Refusée', fullReason);
    if (ok) {
      setRefusalTargetApp(null);
      setRefusalOption(DEFAULT_REFUSAL_OPTION);
      setRefusalDetailsInput('');
    }
  };

  const handleProcessAppeal = async (decision: 'accept' | 'reject') => {
    if (!adminToken || !selectedApp) return;
    const trimmed = appealReplyInput.trim();
    if (trimmed.length < 3) {
      setActionError('Le message de réponse au joueur est obligatoire (au moins 3 caractères).');
      return;
    }

    setActionError(null);
    setActionSuccess(null);
    setProcessingAppeal(true);
    const endpoint = decision === 'accept' ? 'accept-appeal' : 'reject-appeal';
    try {
      const res = await apiFetch<{ application: ApplicationRecord; message: string }>(
        `/api/applications/${selectedApp.id}/${endpoint}`,
        {
          method: 'POST',
          token: adminToken,
          body: { appeal_reply: trimmed },
        }
      );
      setApplications((prev) =>
        prev.map((a) => (a.id === selectedApp.id ? res.application : a))
      );
      setSelectedApp(res.application);
      setAppealReplyInput('');
      setActionSuccess(res.message);
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : 'Erreur lors du traitement de la contestation.'
      );
    } finally {
      setProcessingAppeal(false);
    }
  };

  const handleDeleteApp = async (appId: number) => {
    if (!adminToken) return;
    setActionError(null);
    setActionSuccess(null);
    try {
      await apiFetch<{ message: string }>(`/api/applications/${appId}`, {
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

  const handleSelectTicket = async (ticket: TicketRecord) => {
    if (!adminToken) return;
    setSelectedTicket(ticket);
    setReplyText('');
    setConfirmDeleteTicketId(null);
    setLoadingTicketDetail(true);
    try {
      const res = await apiFetch<{ ticket: TicketRecord }>(`/api/admin/tickets/${ticket.id}`, {
        token: adminToken,
      });
      setSelectedTicket(res.ticket);
      setTickets((prev) => prev.map((t) => (t.id === res.ticket.id ? res.ticket : t)));
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Impossible de charger le ticket.');
    } finally {
      setLoadingTicketDetail(false);
    }
  };

  const handleSendTicketReply = async (closeAfter = false) => {
    if (!adminToken || !selectedTicket) return;
    const trimmed = replyText.trim();
    if (trimmed.length < 2) {
      setActionError('Veuillez saisir une réponse (au moins 2 caractères).');
      return;
    }
    setActionError(null);
    setActionSuccess(null);
    setSendingReply(true);
    try {
      const res = await apiFetch<{ ticket: TicketRecord; message: string }>(
        `/api/admin/tickets/${selectedTicket.id}/reply`,
        {
          method: 'POST',
          token: adminToken,
          body: { message: trimmed, closeAfter },
        }
      );
      setTickets((prev) => prev.map((t) => (t.id === selectedTicket.id ? res.ticket : t)));
      setSelectedTicket(res.ticket);
      setReplyText('');
      setActionSuccess(res.message);
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "Erreur d'envoi de la réponse.");
    } finally {
      setSendingReply(false);
    }
  };

  const handleChangeTicketStatus = async (ticketId: number, status: TicketStatus) => {
    if (!adminToken) return;
    setActionError(null);
    setActionSuccess(null);
    setUpdatingTicketStatus(true);
    try {
      const res = await apiFetch<{ ticket: TicketRecord; message: string }>(
        `/api/admin/tickets/${ticketId}/status`,
        {
          method: 'PATCH',
          token: adminToken,
          body: { status },
        }
      );
      setTickets((prev) => prev.map((t) => (t.id === ticketId ? res.ticket : t)));
      if (selectedTicket?.id === ticketId) setSelectedTicket(res.ticket);
      setActionSuccess(res.message);
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : 'Erreur lors du changement de statut.'
      );
    } finally {
      setUpdatingTicketStatus(false);
    }
  };

  const handleDeleteTicket = async (ticketId: number) => {
    if (!adminToken) return;
    setActionError(null);
    setActionSuccess(null);
    try {
      await apiFetch<{ message: string }>(`/api/admin/tickets/${ticketId}`, {
        method: 'DELETE',
        token: adminToken,
      });
      setTickets((prev) => prev.filter((t) => t.id !== ticketId));
      if (selectedTicket?.id === ticketId) setSelectedTicket(null);
      setConfirmDeleteTicketId(null);
      setActionSuccess(`Ticket #${ticketId} supprimé.`);
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Erreur lors de la suppression.');
    }
  };

  const handleToggleOfferOpen = async (offer: Offer) => {
    if (!adminToken) return;
    setActionError(null);
    setActionSuccess(null);
    setSavingOfferId(offer.id);
    try {
      const res = await apiFetch<{ message: string; offers: Offer[] }>(
        `/api/admin/offers/${offer.id}`,
        {
          method: 'PATCH',
          token: adminToken,
          body: { is_open: !offer.is_open },
        }
      );
      setOffers(res.offers);
      syncOfferDrafts(res.offers);
      setActionSuccess(res.message);
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Erreur lors du changement de statut.');
    } finally {
      setSavingOfferId(null);
    }
  };

  const handleToggleAllOffers = async (isOpen: boolean) => {
    if (!adminToken) return;
    setActionError(null);
    setActionSuccess(null);
    setTogglingAllOffers(true);
    try {
      const res = await apiFetch<{ message: string; offers: Offer[] }>(
        '/api/admin/offers/toggle-all',
        {
          method: 'POST',
          token: adminToken,
          body: { is_open: isOpen },
        }
      );
      setOffers(res.offers);
      syncOfferDrafts(res.offers);
      setActionSuccess(res.message);
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : 'Erreur lors de la mise à jour globale.'
      );
    } finally {
      setTogglingAllOffers(false);
    }
  };

  const handleOfferDraftChange = (
    offerId: string,
    field: 'title' | 'department' | 'commitment' | 'slots',
    value: string
  ) => {
    setOfferDrafts((prev) => ({
      ...prev,
      [offerId]: {
        ...(prev[offerId] || { title: '', department: '', commitment: '', slots: '' }),
        [field]: value,
      },
    }));
  };

  const handleSaveOffer = async (offerId: string) => {
    if (!adminToken) return;
    const draft = offerDrafts[offerId];
    if (!draft) return;
    setActionError(null);
    setActionSuccess(null);
    setSavingOfferId(offerId);
    try {
      const res = await apiFetch<{ message: string; offers: Offer[] }>(
        `/api/admin/offers/${offerId}`,
        {
          method: 'PATCH',
          token: adminToken,
          body: {
            title: draft.title.trim(),
            department: draft.department.trim(),
            commitment: draft.commitment.trim(),
            slots: draft.slots.trim(),
          },
        }
      );
      setOffers(res.offers);
      syncOfferDrafts(res.offers);
      setActionSuccess(res.message);
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Erreur lors de la mise à jour du poste.');
    } finally {
      setSavingOfferId(null);
    }
  };

  const handleDeleteOffer = async (offerId: string) => {
    if (!adminToken) return;
    setActionError(null);
    setActionSuccess(null);
    setSavingOfferId(offerId);
    try {
      const res = await apiFetch<{ message: string; offers: Offer[] }>(
        `/api/admin/offers/${offerId}`,
        {
          method: 'DELETE',
          token: adminToken,
        }
      );
      setOffers(res.offers);
      syncOfferDrafts(res.offers);
      setConfirmDeleteOfferId(null);
      setActionSuccess(res.message);
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Erreur lors de la suppression.');
    } finally {
      setSavingOfferId(null);
    }
  };

  const handleCreateOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    setActionError(null);
    setActionSuccess(null);
    setCreatingOffer(true);
    try {
      const res = await apiFetch<{ message: string; offers: Offer[] }>('/api/admin/offers', {
        method: 'POST',
        token: adminToken,
        body: {
          title: newOfferTitle.trim(),
          department: newOfferDepartment.trim(),
          commitment: newOfferCommitment.trim(),
          slots: newOfferSlots.trim(),
          is_open: true,
        },
      });
      setOffers(res.offers);
      syncOfferDrafts(res.offers);
      setNewOfferTitle('');
      setNewOfferDepartment('');
      setNewOfferCommitment('');
      setNewOfferSlots('2 postes ouverts');
      setActionSuccess(res.message);
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Erreur lors de la création du poste.');
    } finally {
      setCreatingOffer(false);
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

  const filteredTickets = useMemo(() => {
    const q = ticketSearch.trim().toLowerCase();
    return tickets.filter((t) => {
      if (ticketFilter !== 'Tous' && t.status !== ticketFilter) return false;
      if (!q) return true;
      return (
        t.pseudo.toLowerCase().includes(q) ||
        t.email.toLowerCase().includes(q) ||
        t.subject.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        String(t.id).includes(q)
      );
    });
  }, [tickets, ticketFilter, ticketSearch]);

  const pendingAppsCount = applications.filter((a) => a.status === 'En attente').length;
  const openTicketsCount = tickets.filter(
    (t) => t.status === 'Ouvert' || t.status === 'En cours'
  ).length;
  const openOffersCount = offers.filter((o) => o.is_open).length;

  // --- Admin Login Screen ---
  if (!admin || !adminToken) {
    return (
      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-16">
        <div className="mx-auto max-w-md space-y-6">
          <div className="text-center space-y-2">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-amber-700/35 bg-amber-600/10 text-[#d97706]">
              <Shield className="w-5 h-5" />
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
              Administration Nocturna Roleplay
            </h1>
            <p className="text-sm text-[#a1a1aa]">
              Accès réservé à l’équipe d’administration pour la gestion des candidatures et des
              messages.
            </p>
          </div>

          <div className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-6 sm:p-8 space-y-5">
            {loginError && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
                {loginError}
              </div>
            )}

            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="admin-email" className="block text-xs font-medium text-neutral-300">
                  E-mail administrateur
                </label>
                <input
                  id="admin-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@nocturna-rp.fr"
                  className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3.5 py-2.5 text-sm text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="admin-pw" className="block text-xs font-medium text-neutral-300">
                  Mot de passe
                </label>
                <input
                  id="admin-pw"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mot de passe administrateur"
                  className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3.5 py-2.5 text-sm text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={loginLoading}
                className="w-full rounded-xl bg-amber-600 hover:bg-amber-700 py-2.5 text-sm font-semibold text-[#050507] disabled:opacity-50 transition-colors duration-200 cursor-pointer"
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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#1f1f26]">
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#d97706]">
            Tableau de bord Administration
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
            Gestion Nocturna Roleplay
          </h1>
          <p className="text-xs text-[#a1a1aa]">Connecté : {admin.email}</p>
        </div>

        <div className="flex items-center gap-3 self-start sm:self-auto">
          <button
            type="button"
            onClick={loadAllData}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-[#121216] px-3.5 py-2 text-xs font-medium text-[#e4e4e7] hover:border-zinc-700 hover:text-white transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
            Actualiser
          </button>
          <button
            type="button"
            onClick={onAdminLogout}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-[#121216] px-3.5 py-2 text-xs font-semibold text-[#e4e4e7] hover:border-rose-500/45 hover:text-rose-300 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Quitter Admin
          </button>
        </div>
      </div>

      {/* Metrics Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] px-5 py-4">
          <div className="text-xs text-[#a1a1aa]">Candidatures reçues</div>
          <div className="mt-1 font-mono text-2xl font-bold text-[#d97706] tabular-nums">
            {applications.length}
          </div>
        </div>
        <div className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] px-5 py-4">
          <div className="text-xs text-[#a1a1aa]">Candidatures en attente</div>
          <div className="mt-1 font-mono text-2xl font-bold text-[#d97706] tabular-nums">
            {pendingAppsCount}
          </div>
        </div>
        <div className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] px-5 py-4">
          <div className="text-xs text-[#a1a1aa]">Tickets en attente</div>
          <div className="mt-1 font-mono text-2xl font-bold text-[#d97706] tabular-nums">
            {openTicketsCount}
          </div>
        </div>
      </div>

      {/* Feedback banners */}
      {actionError && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          {actionError}
        </div>
      )}
      {actionSuccess && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
          {actionSuccess}
        </div>
      )}

      {/* Section Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1f1f26] pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('applications')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'applications'
                ? 'bg-amber-600 text-[#050507]'
                : 'border border-zinc-800 bg-[#121216] text-[#a1a1aa] hover:text-white'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            Candidatures ({applications.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('offers')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'offers'
                ? 'bg-amber-600 text-[#050507]'
                : 'border border-zinc-800 bg-[#121216] text-[#a1a1aa] hover:text-white'
            }`}
          >
            <Briefcase className="w-3.5 h-3.5" />
            Gérer candidatures &amp; postes ({openOffersCount}/{offers.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('tickets')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'tickets'
                ? 'bg-amber-600 text-[#050507]'
                : 'border border-zinc-800 bg-[#121216] text-[#a1a1aa] hover:text-white'
            }`}
          >
            <Ticket className="w-3.5 h-3.5" />
            Tickets Support ({tickets.length})
          </button>
        </div>

        {offers.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {openOffersCount > 0 ? (
              <button
                type="button"
                disabled={togglingAllOffers}
                onClick={() => handleToggleAllOffers(false)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/20 disabled:opacity-50 transition-colors cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                Fermer toutes les candidatures
              </button>
            ) : (
              <button
                type="button"
                disabled={togglingAllOffers}
                onClick={() => handleToggleAllOffers(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-50 transition-colors cursor-pointer"
              >
                <Unlock className="w-3.5 h-3.5" />
                Ouvrir toutes les candidatures
              </button>
            )}
          </div>
        )}
      </div>

      {/* TAB 1: APPLICATIONS */}
      {activeTab === 'applications' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Table / List */}
          <div className="lg:col-span-6 space-y-4">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <div className="flex items-center gap-1 rounded-xl border border-[#1f1f26] bg-[#0c0c0f] p-1">
                {(['Toutes', 'En attente', 'Acceptée', 'Refusée'] as const).map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setAppStatusFilter(status)}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      appStatusFilter === status
                        ? 'bg-amber-600 text-[#050507]'
                        : 'text-[#a1a1aa] hover:text-white'
                    }`}
                  >
                    {status}
                  </button>
                ))}
              </div>

              <div className="relative flex-1 sm:max-w-[200px]">
                <Search className="w-3.5 h-3.5 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={appSearch}
                  onChange={(e) => setAppSearch(e.target.value)}
                  placeholder="Rechercher..."
                  className="w-full rounded-xl border border-[#1f1f26] bg-[#0c0c0f] pl-8 pr-3 py-2 text-xs text-white placeholder:text-neutral-500 focus:border-amber-600 focus:outline-none"
                />
              </div>
            </div>

            {filteredApplications.length === 0 ? (
              <div className="rounded-xl border border-[#1f1f26] bg-[#0c0c0f] p-8 text-center text-sm text-[#a1a1aa]">
                Aucune candidature ne correspond aux filtres sélectionnés.
              </div>
            ) : (
              <div className="overflow-hidden rounded-xl border border-[#1f1f26] bg-[#0c0c0f] divide-y divide-[#1f1f26]">
                {filteredApplications.map((app) => {
                  const isSelected = selectedApp?.id === app.id;
                  const hasSavedScore =
                    app.total_score !== null && app.total_score !== undefined;
                  return (
                    <div
                      key={app.id}
                      onClick={() => setSelectedApp(app)}
                      className={`p-4 flex items-center justify-between gap-4 cursor-pointer transition-colors ${
                        isSelected ? 'bg-amber-600/10' : 'hover:bg-white/[0.02]'
                      }`}
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 text-xs text-[#a1a1aa]">
                          <span className="font-mono tabular-nums">#{app.id}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-[#d97706] truncate">{app.position}</span>
                        </div>
                        <div className="text-sm font-semibold text-white truncate">
                          {app.pseudo}
                        </div>
                        <div className="text-xs text-[#a1a1aa] truncate">{app.email}</div>
                      </div>

                      <div className="text-right shrink-0 space-y-1">
                        <div className="flex items-center justify-end gap-2">
                          {app.appeal_status === 'pending' && (
                            <span className="rounded-md border border-amber-700/45 bg-amber-600/15 px-1.5 py-0.5 text-[11px] font-semibold text-[#d97706]">
                              Contestation
                            </span>
                          )}
                          {hasSavedScore && (
                            <span
                              className={`rounded-md border px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                                (app.total_score ?? 0) >= SCORE_PASS_THRESHOLD
                                  ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-400'
                                  : 'border-rose-500/35 bg-rose-500/10 text-rose-300'
                              }`}
                            >
                              {app.total_score}/100
                            </span>
                          )}
                          <ApplicationStatusLabel status={app.status} />
                        </div>
                        <div className="text-[11px] text-neutral-500 tabular-nums">
                          {formatDate(app.created_at)}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: Application Inspector + Independent Scoring */}
          <div className="lg:col-span-6">
            {selectedApp ? (
              <div className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-6 space-y-5">
                <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#1f1f26]">
                  <div>
                    <p className="text-xs font-medium text-[#d97706]">
                      Candidature #{selectedApp.id} · {selectedApp.position}
                    </p>
                    <h2 className="font-display text-xl font-bold text-white mt-1">
                      {selectedApp.pseudo}
                    </h2>
                    <p className="text-xs text-[#a1a1aa]">{selectedApp.email}</p>
                  </div>
                  <ApplicationStatusLabel status={selectedApp.status} />
                </div>

                {/* Section 1: Informations de profil (Non notées — 0 point) */}
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-white">
                      Informations de profil
                    </span>
                    <span className="rounded-md border border-zinc-800 bg-[#121216] px-2 py-0.5 text-[11px] font-medium text-[#a1a1aa]">
                      Informatif · Non noté (0 pt)
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                    <div className="rounded-xl border border-[#1f1f26] bg-[#050507] p-3">
                      <span className="text-[#a1a1aa] block">Poste visé</span>
                      <span className="font-semibold text-[#d97706] mt-0.5 block truncate">
                        {selectedApp.position}
                      </span>
                    </div>
                    <div className="rounded-xl border border-[#1f1f26] bg-[#050507] p-3">
                      <span className="text-[#a1a1aa] block">Identifiant Discord</span>
                      <span className="font-medium text-white mt-0.5 block truncate">
                        {selectedApp.discord}
                      </span>
                    </div>
                    <div className="rounded-xl border border-[#1f1f26] bg-[#050507] p-3">
                      <span className="text-[#a1a1aa] block">Âge</span>
                      <span className="font-medium text-white tabular-nums mt-0.5 block">
                        {selectedApp.age ?? 'Non précisé'}
                      </span>
                    </div>
                    <div className="rounded-xl border border-[#1f1f26] bg-[#050507] p-3">
                      <span className="text-[#a1a1aa] block">Microphone</span>
                      <span
                        className={`mt-1 inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold border ${
                          selectedApp.has_microphone === 'Oui'
                            ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-400'
                            : 'border-rose-500/35 bg-rose-500/15 text-rose-400'
                        }`}
                      >
                        {selectedApp.has_microphone || 'Non'}
                      </span>
                    </div>
                    <div className="rounded-xl border border-[#1f1f26] bg-[#050507] p-3 col-span-2">
                      <span className="text-[#a1a1aa] block">Déjà été staff</span>
                      <span className="font-medium text-white mt-1 block">
                        {selectedApp.was_staff_before || 'Non'}
                      </span>
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#1f1f26] bg-[#050507] p-3.5 space-y-1 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-white">Disponibilités</span>
                      <span className="text-[11px] text-neutral-500">Informatif (0 pt)</span>
                    </div>
                    <p className="text-[#a1a1aa] whitespace-pre-line leading-relaxed">
                      {selectedApp.availability || 'Non précisées'}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#1f1f26] bg-[#050507] p-3.5 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-white">Expérience Staff</span>
                      <span className="text-[11px] text-neutral-500">Informatif (0 pt)</span>
                    </div>
                    <p className="text-[#a1a1aa] whitespace-pre-line leading-relaxed">
                      {selectedApp.experience || 'Aucune expérience'}
                    </p>
                  </div>
                </div>

                {/* Live Admin Scoring Summary Card */}
                <div className="rounded-xl border border-[#1f1f26] bg-[#050507] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-[#a1a1aa]">
                        Barème équilibré (20 questions × 5 pts = 100 pts)
                      </p>
                      <div className="mt-1 flex flex-wrap items-baseline gap-2">
                        <span className="font-mono text-2xl font-bold text-white tabular-nums">
                          {liveTotalScore}
                        </span>
                        <span className="font-mono text-sm text-[#a1a1aa] tabular-nums">/ 100</span>
                        <span className="text-[11px] text-[#a1a1aa] tabular-nums">
                          (Partie A : {livePartAScore}/50 · Partie B : {livePartBScore}/50)
                        </span>
                        {selectedApp.total_score !== null &&
                          selectedApp.total_score !== undefined &&
                          !scoresDirty && (
                            <span className="text-[11px] text-neutral-500">
                              (Enregistré)
                            </span>
                          )}
                      </div>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                        meetsThreshold
                          ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-400'
                          : 'border-rose-500/35 bg-rose-500/10 text-rose-300'
                      }`}
                    >
                      {meetsThreshold ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Seuil atteint (≥ 70/100)
                        </>
                      ) : (
                        <>
                          <AlertCircle className="w-3.5 h-3.5" />
                          Sous le seuil (&lt; 70/100)
                        </>
                      )}
                    </span>
                  </div>

                  {/* Progress bar */}
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#1f1f26]">
                    <div
                      className={`h-full transition-all duration-200 ${
                        meetsThreshold ? 'bg-emerald-500' : 'bg-[#d97706]'
                      }`}
                      style={{ width: `${liveTotalScore}%` }}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <p className="text-[11px] text-[#a1a1aa]">
                      Seuil 70/100 requis pour accepter. Le score final est affiché au joueur après décision.
                    </p>
                    <button
                      type="button"
                      onClick={handleSaveScores}
                      disabled={savingScores}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 px-3.5 py-1.5 text-xs font-semibold text-[#050507] disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      {savingScores ? 'Sauvegarde...' : 'Sauvegarder les notes'}
                    </button>
                  </div>
                </div>

                {/* Section 2: 20 Questions notées (/100) */}
                {(() => {
                  const has20Questions = SCORING_CRITERIA.some((c) =>
                    Boolean(selectedApp[c.key])
                  );
                  return (
                    <div className="space-y-5">
                      {!has20Questions && (
                        <div className="rounded-xl border border-amber-700/35 bg-amber-600/10 p-3 text-xs text-amber-200">
                          Candidature issue de l’ancien format : ses réponses d’origine sont affichées
                          ci-dessous, avec la grille de notation actuelle à 20 critères (/100).
                          <div className="mt-2 space-y-1.5 text-[11px] text-[#a1a1aa]">
                            {selectedApp.why_aetheria && (
                              <p>
                                <strong className="text-white">Pourquoi Nocturna :</strong>{' '}
                                {selectedApp.why_aetheria}
                              </p>
                            )}
                            {selectedApp.motivation && (
                              <p>
                                <strong className="text-white">Motivation :</strong>{' '}
                                {selectedApp.motivation}
                              </p>
                            )}
                            {selectedApp.conflict_situation && (
                              <p>
                                <strong className="text-white">Situation 1 :</strong>{' '}
                                {selectedApp.conflict_situation}
                              </p>
                            )}
                            {selectedApp.impartiality_situation && (
                              <p>
                                <strong className="text-white">Situation 2 :</strong>{' '}
                                {selectedApp.impartiality_situation}
                              </p>
                            )}
                            {selectedApp.urgency_situation && (
                              <p>
                                <strong className="text-white">Situation 3 :</strong>{' '}
                                {selectedApp.urgency_situation}
                              </p>
                            )}
                          </div>
                        </div>
                      )}

                      {/* Partie A */}
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-white">
                            Partie A — 10 Questions de Motivation & Personnalité
                          </p>
                          <span className="font-mono text-xs font-semibold text-[#d97706] tabular-nums">
                            {livePartAScore} / 50
                          </span>
                        </div>

                        {PART_A_CRITERIA.map((criterion) => (
                          <div
                            key={criterion.key}
                            className="rounded-xl border border-[#1f1f26] bg-[#050507] p-3.5 space-y-1.5 text-xs"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="space-y-0.5">
                                <span className="font-semibold text-white block">
                                  {criterion.number}. {criterion.shortTitle}
                                </span>
                                <span className="text-[11px] text-neutral-500 block">
                                  {criterion.question}
                                </span>
                              </div>
                              <QuestionScoreSelect
                                criterionKey={criterion.key}
                                value={draftScores[criterion.key]}
                                onChange={handleScoreChange}
                              />
                            </div>
                            <p className="text-[#a1a1aa] whitespace-pre-line leading-relaxed pt-1">
                              {selectedApp[criterion.key] || 'Non renseignée'}
                            </p>
                          </div>
                        ))}
                      </div>

                      {/* Partie B */}
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-white">
                            Partie B — 10 Mises en situation concrètes
                          </p>
                          <span className="font-mono text-xs font-semibold text-[#d97706] tabular-nums">
                            {livePartBScore} / 50
                          </span>
                        </div>

                        {PART_B_CRITERIA.map((criterion) => (
                          <div
                            key={criterion.key}
                            className="rounded-xl border border-[#1f1f26] bg-[#050507] p-3.5 space-y-1.5 text-xs"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="space-y-0.5">
                                <span className="font-semibold text-white block">
                                  {criterion.number}. {criterion.shortTitle}
                                </span>
                                <span className="text-[11px] text-neutral-500 block">
                                  {criterion.question}
                                </span>
                              </div>
                              <QuestionScoreSelect
                                criterionKey={criterion.key}
                                value={draftScores[criterion.key]}
                                onChange={handleScoreChange}
                              />
                            </div>
                            <p className="text-[#a1a1aa] whitespace-pre-line leading-relaxed pt-1">
                              {selectedApp[criterion.key] || 'Non renseignée'}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                {/* Decision & Strict Threshold Lock */}
                <div className="pt-4 border-t border-[#1f1f26] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-white">Décision finale</p>
                    <span
                      className={`text-[11px] font-medium ${
                        meetsThreshold ? 'text-emerald-400' : 'text-rose-300'
                      }`}
                    >
                      {meetsThreshold
                        ? 'Score ≥ 70/100 : refus bloqué, acceptation active'
                        : 'Score < 70/100 : acceptation bloquée, refus actif'}
                    </span>
                  </div>

                  {selectedApp.status === 'Refusée' && selectedApp.refusal_reason && (
                    <div className="rounded-xl border border-red-900/60 bg-red-950/35 px-3.5 py-2.5 text-xs space-y-1">
                      <span className="font-semibold text-red-300 block">
                        Motif du refus communiqué au joueur :
                      </span>
                      <p className="text-red-100/90 whitespace-pre-line leading-relaxed">
                        {selectedApp.refusal_reason}
                      </p>
                    </div>
                  )}

                  <div className="grid grid-cols-3 gap-2">
                    {(['En attente', 'Acceptée', 'Refusée'] as ApplicationStatus[]).map(
                      (statusOption) => {
                        const isLockedByScore =
                          (statusOption === 'Acceptée' && !meetsThreshold) ||
                          (statusOption === 'Refusée' && meetsThreshold);
                        const isDisabled = updatingStatus || isLockedByScore;
                        const lockHint =
                          statusOption === 'Acceptée' && !meetsThreshold
                            ? 'Bloqué : score inférieur à 70/100'
                            : statusOption === 'Refusée' && meetsThreshold
                              ? 'Bloqué : score supérieur ou égal à 70/100'
                              : undefined;

                        return (
                          <button
                            key={statusOption}
                            type="button"
                            disabled={isDisabled}
                            title={lockHint}
                            onClick={() => handleStatusButtonClick(selectedApp, statusOption)}
                            className={`rounded-xl py-2 px-2 text-xs font-semibold border transition-colors ${
                              isLockedByScore
                                ? 'border-[#1f1f26] bg-[#08080b] text-neutral-600 opacity-45 cursor-not-allowed'
                                : selectedApp.status === statusOption
                                  ? statusOption === 'Refusée'
                                    ? 'border-rose-500/45 bg-rose-500/15 text-rose-300 cursor-pointer'
                                    : statusOption === 'Acceptée'
                                      ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-300 cursor-pointer'
                                      : 'border-amber-700 bg-amber-600/15 text-[#d97706] cursor-pointer'
                                  : 'border-zinc-800 bg-[#121216] text-[#a1a1aa] hover:border-zinc-700 hover:text-white cursor-pointer'
                            }`}
                          >
                            {statusOption}
                          </button>
                        );
                      }
                    )}
                  </div>

                  {/* Contestation du joueur */}
                  {selectedApp.appeal_status && selectedApp.appeal_status !== 'none' && (
                    <div className="rounded-xl border border-amber-700/40 bg-[#050507] p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
                          <MessageSquare className="w-3.5 h-3.5 text-[#d97706]" />
                          Contestation du joueur
                        </span>
                        <span
                          className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                            selectedApp.appeal_status === 'replied'
                              ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                              : 'border-amber-700/45 bg-amber-600/15 text-[#d97706]'
                          }`}
                        >
                          {selectedApp.appeal_status === 'replied'
                            ? 'Contestation traitée'
                            : 'Contestation en cours'}
                        </span>
                      </div>

                      {selectedApp.appeal_message && (
                        <div className="rounded-xl border border-[#1f1f26] bg-[#0c0c0f] p-3 text-xs text-neutral-200 whitespace-pre-line leading-relaxed">
                          {selectedApp.appeal_message}
                        </div>
                      )}

                      {selectedApp.appeal_status !== 'pending' && selectedApp.appeal_reply && (
                        <div
                          className={`rounded-xl border p-3 space-y-1 text-xs ${
                            selectedApp.appeal_status === 'accepted'
                              ? 'border-emerald-500/30 bg-emerald-500/5 text-emerald-200'
                              : 'border-rose-500/30 bg-rose-500/5 text-rose-200'
                          }`}
                        >
                          <span className="font-semibold block">
                            {selectedApp.appeal_status === 'accepted'
                              ? 'Contestation acceptée — Réponse enregistrée :'
                              : 'Contestation refusée — Réponse enregistrée :'}
                          </span>
                          <p className="text-neutral-200 whitespace-pre-line leading-relaxed">
                            {selectedApp.appeal_reply}
                          </p>
                        </div>
                      )}

                      {selectedApp.appeal_status === 'pending' && (
                        <div className="space-y-3 pt-1">
                          <div className="space-y-1.5">
                            <label
                              htmlFor="admin-appeal-reply"
                              className="block text-xs font-semibold text-white"
                            >
                              Message de réponse au joueur <span className="text-rose-400">*</span>
                            </label>
                            <textarea
                              id="admin-appeal-reply"
                              rows={3}
                              required
                              minLength={3}
                              maxLength={2000}
                              value={appealReplyInput}
                              onChange={(e) => setAppealReplyInput(e.target.value)}
                              placeholder="Expliquez la décision du staff concernant cette contestation..."
                              className="w-full rounded-xl border border-[#1f1f26] bg-[#0c0c0f] px-3.5 py-2.5 text-sm text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                            />
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                            <span className="text-[11px] text-[#a1a1aa]">
                              Choisissez l’issue de la contestation :
                            </span>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={processingAppeal || appealReplyInput.trim().length < 3}
                                onClick={() => handleProcessAppeal('accept')}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-50 transition-colors cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                {processingAppeal ? 'Traitement...' : 'Accepter la contestation'}
                              </button>
                              <button
                                type="button"
                                disabled={processingAppeal || appealReplyInput.trim().length < 3}
                                onClick={() => handleProcessAppeal('reject')}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-700 hover:bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-50 transition-colors cursor-pointer"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                {processingAppeal ? 'Traitement...' : 'Refuser la contestation'}
                              </button>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="pt-2 flex items-center justify-end">
                    {confirmDeleteAppId === selectedApp.id ? (
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-rose-300">Confirmer ?</span>
                        <button
                          type="button"
                          onClick={() => handleDeleteApp(selectedApp.id)}
                          className="rounded-xl bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-600 cursor-pointer"
                        >
                          Supprimer
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteAppId(null)}
                          className="rounded-xl border border-zinc-800 bg-[#121216] px-3 py-1.5 text-xs text-[#e4e4e7] cursor-pointer"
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
              <div className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-8 text-center text-sm text-[#a1a1aa]">
                Sélectionnez une candidature dans la liste pour consulter le dossier complet, noter
                les 20 questions sur 100 et valider la décision.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Refusal Reason Modal */}
      {refusalTargetApp && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="refusal-modal-title"
        >
          <div className="w-full max-w-lg rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-6 space-y-5">
            <div className="flex items-start justify-between gap-4 pb-3 border-b border-[#1f1f26]">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-rose-400">
                  Refus de candidature ({liveTotalScore}/100)
                </p>
                <h3
                  id="refusal-modal-title"
                  className="font-display text-lg font-bold text-white mt-1"
                >
                  Dossier #{refusalTargetApp.id} — {refusalTargetApp.pseudo}
                </h3>
                <p className="text-xs text-[#a1a1aa] mt-0.5">
                  Poste : {refusalTargetApp.position}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setRefusalTargetApp(null);
                  setRefusalFormError(null);
                }}
                aria-label="Fermer la fenêtre"
                className="rounded-lg border border-zinc-800 bg-[#121216] p-1.5 text-[#a1a1aa] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmRefusal} className="space-y-4">
              <p className="text-xs text-[#a1a1aa]">
                Ce motif complet sera enregistré pour cette candidature et affiché avec le score
                final dans l’Espace Joueur de{' '}
                <span className="text-white">{refusalTargetApp.pseudo}</span>.
              </p>

              <div className="space-y-2">
                <span className="block text-xs font-semibold text-white">
                  Motif principal <span className="text-rose-400">*</span>
                </span>
                <div className="space-y-1.5">
                  {REFUSAL_OPTIONS.map((option) => (
                    <label
                      key={option}
                      className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 text-xs cursor-pointer transition-colors ${
                        refusalOption === option
                          ? 'border-amber-700/70 bg-amber-600/10 text-white font-medium'
                          : 'border-[#1f1f26] bg-[#050507] text-[#a1a1aa] hover:text-white'
                      }`}
                    >
                      <input
                        type="radio"
                        name="refusal-option"
                        value={option}
                        checked={refusalOption === option}
                        onChange={() => setRefusalOption(option)}
                        className="accent-amber-600"
                      />
                      <span>{option}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="refusal-details-textarea"
                  className="block text-xs font-semibold text-white"
                >
                  Détails complémentaires{' '}
                  <span className="font-normal text-[#a1a1aa]">
                    (pourquoi les points n’ont pas suffi)
                  </span>
                </label>
                <textarea
                  id="refusal-details-textarea"
                  rows={3}
                  maxLength={850}
                  value={refusalDetailsInput}
                  onChange={(e) => setRefusalDetailsInput(e.target.value)}
                  placeholder="Ex : Les réponses aux mises en situation 14 et 17 manquent de précision sur la procédure d'intervention..."
                  className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3.5 py-2.5 text-sm text-white placeholder:text-neutral-600 focus:border-rose-500 focus:outline-none"
                />
              </div>

              {refusalFormError && (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
                  {refusalFormError}
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setRefusalTargetApp(null);
                    setRefusalFormError(null);
                  }}
                  className="rounded-xl border border-zinc-800 bg-[#121216] px-4 py-2 text-xs font-semibold text-[#e4e4e7] hover:border-zinc-700 hover:text-white cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={updatingStatus}
                  className="rounded-xl bg-rose-700 hover:bg-rose-600 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {updatingStatus ? 'Enregistrement...' : 'Confirmer le refus'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* TAB 2: OFFERS / RECRUITMENT MANAGEMENT */}
      {activeTab === 'offers' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="font-display text-lg font-bold text-white">
                Contrôle des candidatures et des postes
              </h2>
              <p className="text-xs text-[#a1a1aa]">
                {openOffersCount} poste{openOffersCount > 1 ? 's' : ''} ouvert
                {openOffersCount > 1 ? 's' : ''} sur {offers.length}. Fermez une candidature ou
                modifiez les horaires minimums requis en temps réel.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={togglingAllOffers || openOffersCount === offers.length}
                onClick={() => handleToggleAllOffers(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-45 transition-colors cursor-pointer"
              >
                <Unlock className="w-3.5 h-3.5" />
                Tout ouvrir
              </button>
              <button
                type="button"
                disabled={togglingAllOffers || openOffersCount === 0}
                onClick={() => handleToggleAllOffers(false)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/20 disabled:opacity-45 transition-colors cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                Tout fermer
              </button>
            </div>
          </div>

          {/* List of Existing Recruitment Positions */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {offers.map((offer) => {
              const draft = offerDrafts[offer.id] || {
                title: offer.title,
                department: offer.department,
                commitment: offer.commitment,
                slots: offer.slots,
              };
              const isBusy = savingOfferId === offer.id;

              return (
                <div
                  key={offer.id}
                  className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#1f1f26]">
                    <div className="space-y-1 min-w-0">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                          offer.is_open
                            ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-400'
                            : 'border-rose-500/35 bg-rose-500/10 text-rose-400'
                        }`}
                      >
                        {offer.is_open ? 'Recrutement ouvert' : 'Recrutement fermé'}
                      </span>
                      <h3 className="font-display text-lg font-bold text-white truncate">
                        {offer.title}
                      </h3>
                    </div>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleToggleOfferOpen(offer)}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                        offer.is_open
                          ? 'border border-rose-500/35 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20'
                          : 'border border-emerald-500/35 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                      }`}
                    >
                      {offer.is_open ? (
                        <>
                          <Lock className="w-3.5 h-3.5" />
                          Fermer candidature
                        </>
                      ) : (
                        <>
                          <Unlock className="w-3.5 h-3.5" />
                          Ouvrir candidature
                        </>
                      )}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="space-y-1">
                      <label className="block text-[11px] font-medium text-[#a1a1aa]">
                        Nom du poste
                      </label>
                      <input
                        type="text"
                        value={draft.title}
                        onChange={(e) => handleOfferDraftChange(offer.id, 'title', e.target.value)}
                        className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3 py-2 text-xs text-white focus:border-amber-600 focus:outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-[11px] font-medium text-[#a1a1aa]">
                        Pôle / Département
                      </label>
                      <input
                        type="text"
                        value={draft.department}
                        onChange={(e) =>
                          handleOfferDraftChange(offer.id, 'department', e.target.value)
                        }
                        className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3 py-2 text-xs text-white focus:border-amber-600 focus:outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-[11px] font-medium text-[#a1a1aa]">
                        Disponibilités (optionnel)
                      </label>
                      <input
                        type="text"
                        value={draft.commitment}
                        onChange={(e) =>
                          handleOfferDraftChange(offer.id, 'commitment', e.target.value)
                        }
                        placeholder="Optionnel (ex : Flexible)"
                        className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3 py-2 text-xs text-white focus:border-amber-600 focus:outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-[11px] font-medium text-[#a1a1aa]">
                        Places disponibles
                      </label>
                      <input
                        type="text"
                        value={draft.slots}
                        onChange={(e) => handleOfferDraftChange(offer.id, 'slots', e.target.value)}
                        placeholder="2 postes ouverts"
                        className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3 py-2 text-xs text-white focus:border-amber-600 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="pt-2 flex items-center justify-between gap-3">
                    {confirmDeleteOfferId === offer.id ? (
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-rose-300">Supprimer ce poste ?</span>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDeleteOffer(offer.id)}
                          className="rounded-lg bg-rose-700 px-2.5 py-1 text-xs font-semibold text-white cursor-pointer"
                        >
                          Oui
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteOfferId(null)}
                          className="rounded-lg border border-zinc-800 bg-[#121216] px-2.5 py-1 text-xs text-[#e4e4e7] cursor-pointer"
                        >
                          Non
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteOfferId(offer.id)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-rose-400 hover:text-rose-300 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Supprimer
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleSaveOffer(offer.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 px-3.5 py-2 text-xs font-semibold text-[#050507] disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      {isBusy ? 'Enregistrement...' : 'Enregistrer'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Create New Position Card */}
          <form
            onSubmit={handleCreateOffer}
            className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-5 sm:p-6 space-y-4"
          >
            <div className="flex items-center gap-2 pb-3 border-b border-[#1f1f26]">
              <Plus className="w-4 h-4 text-[#d97706]" />
              <h3 className="font-display text-base font-bold text-white">
                Ajouter un nouveau poste de recrutement
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="space-y-1">
                <label className="block text-[11px] font-medium text-[#a1a1aa]">
                  Nom du poste *
                </label>
                <input
                  type="text"
                  required
                  value={newOfferTitle}
                  onChange={(e) => setNewOfferTitle(e.target.value)}
                  placeholder="Ex : Modérateur"
                  className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3 py-2 text-xs text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-[11px] font-medium text-[#a1a1aa]">
                  Pôle / Département *
                </label>
                <input
                  type="text"
                  required
                  value={newOfferDepartment}
                  onChange={(e) => setNewOfferDepartment(e.target.value)}
                  placeholder="Ex : Modération"
                  className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3 py-2 text-xs text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-[11px] font-medium text-[#a1a1aa]">
                  Disponibilités (optionnel)
                </label>
                <input
                  type="text"
                  value={newOfferCommitment}
                  onChange={(e) => setNewOfferCommitment(e.target.value)}
                  placeholder="Optionnel (ex : Flexible)"
                  className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3 py-2 text-xs text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-[11px] font-medium text-[#a1a1aa]">
                  Places disponibles *
                </label>
                <input
                  type="text"
                  required
                  value={newOfferSlots}
                  onChange={(e) => setNewOfferSlots(e.target.value)}
                  placeholder="2 postes ouverts"
                  className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3 py-2 text-xs text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={creatingOffer}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 px-4 py-2 text-xs font-semibold text-[#050507] disabled:opacity-50 transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {creatingOffer ? 'Ajout en cours...' : 'Ajouter le poste'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TAB 3: SUPPORT TICKETS */}
      {activeTab === 'tickets' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Ticket List */}
          <div className="lg:col-span-5 space-y-4">
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[#1f1f26] bg-[#0c0c0f] p-1 w-fit">
                {(['Tous', 'Ouvert', 'En cours', 'Répondu', 'Fermé'] as const).map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setTicketFilter(status)}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      ticketFilter === status
                        ? 'bg-amber-600 text-[#050507]'
                        : 'text-[#a1a1aa] hover:text-white'
                    }`}
                  >
                    {status}
                  </button>
                ))}
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={ticketSearch}
                  onChange={(e) => setTicketSearch(e.target.value)}
                  placeholder="Rechercher par #ID, pseudo, sujet..."
                  className="w-full rounded-xl border border-[#1f1f26] bg-[#0c0c0f] pl-8 pr-3 py-2 text-xs text-white placeholder:text-neutral-500 focus:border-amber-600 focus:outline-none"
                />
              </div>
            </div>

            {filteredTickets.length === 0 ? (
              <div className="rounded-xl border border-[#1f1f26] bg-[#0c0c0f] p-8 text-center text-sm text-[#a1a1aa]">
                Aucun ticket pour ce filtre.
              </div>
            ) : (
              <div className="overflow-hidden rounded-xl border border-[#1f1f26] bg-[#0c0c0f] divide-y divide-[#1f1f26]">
                {filteredTickets.map((ticket) => {
                  const isSelected = selectedTicket?.id === ticket.id;
                  return (
                    <div
                      key={ticket.id}
                      onClick={() => handleSelectTicket(ticket)}
                      className={`p-4 cursor-pointer transition-colors space-y-1.5 ${
                        isSelected ? 'bg-amber-600/10' : 'hover:bg-white/[0.02]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-[#d97706] truncate">
                          <span className="font-mono tabular-nums mr-1.5">#{ticket.id}</span>
                          {ticket.category}
                        </span>
                        <TicketStatusBadge status={ticket.status} />
                      </div>
                      <h3 className="text-sm font-semibold text-white truncate">
                        {ticket.subject}
                      </h3>
                      <div className="flex items-center justify-between text-xs text-[#a1a1aa]">
                        <span className="truncate">
                          {ticket.pseudo} · {ticket.messages_count ?? 1} msg
                        </span>
                        <span className="tabular-nums shrink-0 ml-2">
                          {formatDate(ticket.updated_at)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: Ticket Thread & Admin Reply */}
          <div className="lg:col-span-7">
            {loadingTicketDetail && !selectedTicket ? (
              <div className="h-72 rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] animate-pulse" />
            ) : selectedTicket ? (
              <div className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#1f1f26]">
                  <div className="space-y-1 min-w-0">
                    <p className="text-xs font-medium text-[#d97706]">
                      Ticket #{selectedTicket.id} · {selectedTicket.category}
                    </p>
                    <h2 className="font-display text-xl font-bold text-white break-words">
                      {selectedTicket.subject}
                    </h2>
                    <p className="text-xs text-[#a1a1aa]">
                      Joueur : <span className="text-white">{selectedTicket.pseudo}</span> (
                      {selectedTicket.email})
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <TicketStatusBadge status={selectedTicket.status} />
                  </div>
                </div>

                {/* Quick Status Switcher */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#1f1f26] bg-[#050507] px-3.5 py-2.5">
                  <span className="text-xs font-medium text-[#a1a1aa]">Statut du ticket :</span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(['Ouvert', 'En cours', 'Répondu', 'Fermé'] as TicketStatus[]).map(
                      (statusOpt) => (
                        <button
                          key={statusOpt}
                          type="button"
                          disabled={updatingTicketStatus}
                          onClick={() => handleChangeTicketStatus(selectedTicket.id, statusOpt)}
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold border transition-colors cursor-pointer disabled:opacity-50 ${
                            selectedTicket.status === statusOpt
                              ? 'border-amber-700 bg-amber-600/15 text-[#d97706]'
                              : 'border-zinc-800 bg-[#121216] text-[#a1a1aa] hover:text-white'
                          }`}
                        >
                          {statusOpt}
                        </button>
                      )
                    )}
                  </div>
                </div>

                {/* Conversation Thread */}
                <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
                  {(selectedTicket.messages ?? []).map((msg) => {
                    const isAdmin = msg.sender_role === 'admin';
                    return (
                      <div
                        key={msg.id}
                        className={`rounded-xl border p-4 space-y-1.5 ${
                          isAdmin
                            ? 'border-amber-700/40 bg-amber-600/5'
                            : 'border-[#1f1f26] bg-[#050507]'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span
                            className={`inline-flex items-center gap-1.5 font-semibold ${
                              isAdmin ? 'text-[#d97706]' : 'text-white'
                            }`}
                          >
                            {isAdmin && <Shield className="w-3.5 h-3.5" />}
                            {msg.sender_name}
                            {isAdmin && (
                              <span className="rounded bg-amber-600/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#d97706]">
                                Staff
                              </span>
                            )}
                          </span>
                          <span className="text-[11px] text-neutral-500 tabular-nums">
                            {formatDate(msg.created_at)}
                          </span>
                        </div>
                        <p className="text-sm text-neutral-200 whitespace-pre-line leading-relaxed break-words">
                          {msg.message}
                        </p>
                      </div>
                    );
                  })}
                </div>

                {/* Admin Reply Form */}
                <div className="pt-4 border-t border-[#1f1f26] space-y-3">
                  <label
                    htmlFor="admin-ticket-reply-input"
                    className="flex items-center gap-2 text-xs font-semibold text-white"
                  >
                    <MessageSquare className="w-3.5 h-3.5 text-[#d97706]" />
                    Répondre dans le ticket (visible dans l’Espace Joueur)
                  </label>
                  <textarea
                    id="admin-ticket-reply-input"
                    rows={4}
                    maxLength={5000}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder={`Rédigez votre réponse pour ${selectedTicket.pseudo}...`}
                    className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3.5 py-2.5 text-sm text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    {confirmDeleteTicketId === selectedTicket.id ? (
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-rose-300">Supprimer ?</span>
                        <button
                          type="button"
                          onClick={() => handleDeleteTicket(selectedTicket.id)}
                          className="rounded-xl bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                        >
                          Oui
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteTicketId(null)}
                          className="rounded-xl border border-zinc-800 bg-[#121216] px-2.5 py-1.5 text-xs text-[#e4e4e7] cursor-pointer"
                        >
                          Non
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteTicketId(selectedTicket.id)}
                        className="inline-flex items-center gap-1 text-xs text-rose-400 hover:text-rose-300 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Supprimer
                      </button>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={sendingReply || replyText.trim().length < 2}
                        onClick={() => handleSendTicketReply(true)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-[#121216] px-3.5 py-2 text-xs font-semibold text-[#e4e4e7] hover:border-zinc-700 hover:text-white disabled:opacity-50 transition-colors cursor-pointer"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        Répondre &amp; clôturer
                      </button>
                      <button
                        type="button"
                        disabled={sendingReply || replyText.trim().length < 2}
                        onClick={() => handleSendTicketReply(false)}
                        className="inline-flex items-center gap-2 rounded-xl bg-amber-600 hover:bg-amber-700 px-4 py-2 text-xs font-semibold text-[#050507] disabled:opacity-50 transition-colors duration-200 cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        {sendingReply ? 'Envoi...' : 'Envoyer la réponse'}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-8 text-center text-sm text-[#a1a1aa]">
                Sélectionnez un ticket dans la liste pour lire la discussion, répondre au joueur ou
                changer son statut.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
