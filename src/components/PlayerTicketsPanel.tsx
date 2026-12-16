import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Lock,
  MessageSquare,
  Plus,
  RefreshCw,
  Send,
  Shield,
  Star,
  Ticket,
  X,
} from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import type { TicketRecord, TicketStatus } from '../types';

export const TICKET_CATEGORIES = [
  'Question générale',
  'Support technique / Bug',
  'Signalement membre',
  'Contestation de sanction',
  'Partenariat & Créations',
  'Autre demande',
];

function formatDateTime(dateStr: string) {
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

export function TicketStatusBadge({ status }: { status: TicketStatus }) {
  if (status === 'Répondu') {
    return (
      <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-300 whitespace-nowrap">
        <CheckCircle2 className="w-3 h-3" />
        Répondu
      </span>
    );
  }
  if (status === 'En cours') {
    return (
      <span className="inline-flex items-center gap-1 rounded-lg border border-sky-500/35 bg-sky-500/15 px-2 py-0.5 text-[11px] font-semibold text-sky-300 whitespace-nowrap">
        <Clock className="w-3 h-3" />
        En cours
      </span>
    );
  }
  if (status === 'Fermé') {
    return (
      <span className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[11px] font-semibold text-zinc-400 whitespace-nowrap">
        <Lock className="w-3 h-3" />
        Fermé
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-lg border border-amber-700/40 bg-amber-600/15 px-2 py-0.5 text-[11px] font-semibold text-[#d97706] whitespace-nowrap">
      <Clock className="w-3 h-3" />
      Ouvert
    </span>
  );
}

interface PlayerTicketsPanelProps {
  token: string;
  initialOpenForm?: boolean;
  initialCategory?: string;
  openFormSignal?: number;
}

export function PlayerTicketsPanel({
  token,
  initialOpenForm = false,
  initialCategory,
  openFormSignal,
}: PlayerTicketsPanelProps) {
  const [tickets, setTickets] = useState<TicketRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [selectedTicket, setSelectedTicket] = useState<TicketRecord | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Create form states
  const [showCreateForm, setShowCreateForm] = useState(initialOpenForm);
  const [category, setCategory] = useState(
    initialCategory && TICKET_CATEGORIES.includes(initialCategory)
      ? initialCategory
      : TICKET_CATEGORIES[0]
  );
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (openFormSignal && openFormSignal > 0) {
      setSelectedTicket(null);
      setShowCreateForm(true);
      if (initialCategory && TICKET_CATEGORIES.includes(initialCategory)) {
        setCategory(initialCategory);
      }
    }
  }, [openFormSignal, initialCategory]);

  // Reply & rating states
  const [replyInput, setReplyInput] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [closingTicket, setClosingTicket] = useState(false);
  const [ratingValue, setRatingValue] = useState<number | null>(null);
  const [hoverRating, setHoverRating] = useState<number | null>(null);
  const [ratingComment, setRatingComment] = useState('');
  const [submittingRating, setSubmittingRating] = useState(false);
  const [dismissingRating, setDismissingRating] = useState(false);

  const loadTickets = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ tickets: TicketRecord[] }>('/api/tickets', { token });
      setTickets(res.tickets);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Erreur de chargement de vos tickets.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  const loadTicketDetail = useCallback(
    async (ticketId: number) => {
      setLoadingDetail(true);
      setError(null);
      try {
        const res = await apiFetch<{ ticket: TicketRecord }>(`/api/tickets/${ticketId}`, { token });
        setSelectedTicket(res.ticket);
        setRatingValue(null);
        setRatingComment('');
        setTickets((prev) =>
          prev.map((t) => (t.id === ticketId ? { ...t, ...res.ticket } : t))
        );
      } catch (err) {
        setError(err instanceof ApiError ? err.message : 'Impossible de charger ce ticket.');
      } finally {
        setLoadingDetail(false);
      }
    },
    [token]
  );

  useEffect(() => {
    loadTickets();
  }, [loadTickets]);

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setCreating(true);
    try {
      const res = await apiFetch<{ message: string; ticket: TicketRecord }>('/api/tickets', {
        method: 'POST',
        token,
        body: {
          category,
          subject: subject.trim(),
          message: message.trim(),
        },
      });
      setTickets((prev) => [res.ticket, ...prev]);
      setSelectedTicket(res.ticket);
      setShowCreateForm(false);
      setSubject('');
      setMessage('');
      setSuccess(res.message);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Impossible de créer le ticket.');
    } finally {
      setCreating(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket) return;
    const trimmed = replyInput.trim();
    if (trimmed.length < 2) return;

    setError(null);
    setSuccess(null);
    setSendingReply(true);
    try {
      const res = await apiFetch<{ message: string; ticket: TicketRecord }>(
        `/api/tickets/${selectedTicket.id}/messages`,
        {
          method: 'POST',
          token,
          body: { message: trimmed },
        }
      );
      setSelectedTicket(res.ticket);
      setTickets((prev) =>
        prev.map((t) => (t.id === res.ticket.id ? res.ticket : t))
      );
      setReplyInput('');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur lors de l'envoi du message.");
    } finally {
      setSendingReply(false);
    }
  };

  const handleCloseTicket = async () => {
    if (!selectedTicket) return;
    setError(null);
    setSuccess(null);
    setClosingTicket(true);
    try {
      const res = await apiFetch<{ message: string; ticket: TicketRecord }>(
        `/api/tickets/${selectedTicket.id}/close`,
        {
          method: 'POST',
          token,
          body: {},
        }
      );
      setSelectedTicket(res.ticket);
      setTickets((prev) =>
        prev.map((t) => (t.id === res.ticket.id ? res.ticket : t))
      );
      setSuccess(res.message);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Impossible de clôturer le ticket.');
    } finally {
      setClosingTicket(false);
    }
  };

  const handleSubmitRating = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket || ratingValue === null) return;
    setError(null);
    setSuccess(null);
    setSubmittingRating(true);
    try {
      const res = await apiFetch<{ message: string; ticket: TicketRecord }>(
        `/api/tickets/${selectedTicket.id}/rate`,
        {
          method: 'POST',
          token,
          body: {
            rating: ratingValue,
            comment: ratingComment.trim(),
          },
        }
      );
      setSelectedTicket(res.ticket);
      setTickets((prev) =>
        prev.map((t) => (t.id === res.ticket.id ? res.ticket : t))
      );
      setRatingValue(null);
      setRatingComment('');
      setSuccess(res.message);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Impossible d’enregistrer votre note.');
    } finally {
      setSubmittingRating(false);
    }
  };

  const handleDismissRating = async () => {
    if (!selectedTicket) return;
    setError(null);
    setSuccess(null);
    setDismissingRating(true);
    try {
      const res = await apiFetch<{ message: string; ticket: TicketRecord }>(
        `/api/tickets/${selectedTicket.id}/dismiss-rating`,
        {
          method: 'POST',
          token,
          body: {},
        }
      );
      setSelectedTicket(res.ticket);
      setTickets((prev) =>
        prev.map((t) => (t.id === res.ticket.id ? res.ticket : t))
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Action impossible.');
    } finally {
      setDismissingRating(false);
    }
  };

  return (
    <div className="min-w-0 space-y-6">
      {/* Header Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-semibold text-white">
            Support par tickets ({tickets.length})
          </h2>
          <p className="text-xs text-[#a1a1aa] mt-0.5">
            Ouvrez un ticket et échangez directement avec l’administration Nocturna.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              loadTickets();
              if (selectedTicket) loadTicketDetail(selectedTicket.id);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-[#121216] px-3.5 py-2 text-xs font-medium text-[#e4e4e7] hover:border-zinc-700 hover:text-white transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Actualiser
          </button>
          <button
            type="button"
            onClick={() => {
              setShowCreateForm((prev) => !prev);
              setError(null);
              setSuccess(null);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 px-4 py-2 text-xs font-semibold text-[#050507] transition-colors cursor-pointer"
          >
            {showCreateForm ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
            {showCreateForm ? 'Fermer le formulaire' : 'Nouveau ticket'}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          {error}
        </div>
      )}
      {success && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
          {success}
        </div>
      )}

      {/* Create Ticket Form */}
      {showCreateForm && (
        <form
          onSubmit={handleCreateTicket}
          className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-center justify-between pb-3 border-b border-[#1f1f26]">
            <h3 className="font-display text-base font-semibold text-white">
              Ouvrir un nouveau ticket
            </h3>
            <span className="text-[11px] text-[#a1a1aa]">Suivi direct dans votre Espace Membre</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="ticket-category" className="block text-xs font-medium text-neutral-300">
                Catégorie
              </label>
              <select
                id="ticket-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3.5 py-2.5 text-sm text-white focus:border-amber-600 focus:outline-none"
              >
                {TICKET_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="ticket-subject" className="block text-xs font-medium text-neutral-300">
                Sujet *
              </label>
              <input
                id="ticket-subject"
                type="text"
                required
                minLength={3}
                maxLength={150}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Résumé clair de votre demande"
                className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3.5 py-2.5 text-sm text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="ticket-message" className="block text-xs font-medium text-neutral-300">
              Description détaillée *
            </label>
            <textarea
              id="ticket-message"
              rows={4}
              required
              minLength={10}
              maxLength={5000}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Expliquez la situation, indiquez les pseudos concernés, l'heure approximative ou les preuves utiles..."
              className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3.5 py-2.5 text-sm text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-1">
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="rounded-xl border border-zinc-800 bg-[#121216] px-4 py-2 text-xs font-semibold text-[#e4e4e7] hover:border-zinc-700 hover:text-white cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={creating}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-600 hover:bg-amber-700 px-5 py-2 text-xs font-semibold text-[#050507] disabled:opacity-50 transition-colors cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              {creating ? 'Création...' : 'Créer le ticket'}
            </button>
          </div>
        </form>
      )}

      {/* Tickets List & Conversation View */}
      {loading && tickets.length === 0 ? (
        <div className="space-y-3">
          {[1, 2].map((n) => (
            <div
              key={n}
              className="h-20 rounded-xl border border-[#1f1f26] bg-[#0c0c0f] animate-pulse"
            />
          ))}
        </div>
      ) : tickets.length === 0 ? (
        <div className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-10 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-amber-700/35 bg-amber-600/10 text-[#d97706]">
            <Ticket className="w-5 h-5" />
          </div>
          <div className="space-y-1.5 max-w-md mx-auto">
            <p className="text-base font-medium text-white">Vous n’avez aucun ticket ouvert.</p>
            <p className="text-sm text-[#a1a1aa]">
              Besoin d’aide, d’un signalement ou d’un renseignement ? Créez un ticket pour contacter le staff.
            </p>
          </div>
          {!showCreateForm && (
            <button
              type="button"
              onClick={() => setShowCreateForm(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-600 hover:bg-amber-700 px-5 py-2.5 text-xs font-semibold text-[#050507] transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Ouvrir un ticket
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Tickets list */}
          <div className="lg:col-span-5 min-w-0 overflow-hidden rounded-xl border border-[#1f1f26] bg-[#0c0c0f] divide-y divide-[#1f1f26]">
            {tickets.map((ticket) => {
              const isSelected = selectedTicket?.id === ticket.id;
              return (
                <button
                  key={ticket.id}
                  type="button"
                  onClick={() => loadTicketDetail(ticket.id)}
                  className={`w-full text-left p-4 space-y-2 transition-colors cursor-pointer ${
                    isSelected ? 'bg-amber-600/10' : 'hover:bg-white/[0.02]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[#d97706] truncate">
                      <span className="font-mono tabular-nums mr-1.5">#{ticket.id}</span>
                      {ticket.category}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <TicketStatusBadge status={ticket.status} />
                    </div>
                  </div>
                  <p className="text-sm font-semibold text-white truncate">{ticket.subject}</p>
                  <div className="flex items-center justify-between text-[11px] text-[#a1a1aa]">
                    <span className="inline-flex items-center gap-1">
                      <MessageSquare className="w-3 h-3" />
                      {ticket.messages_count ?? 1} message{(ticket.messages_count ?? 1) > 1 ? 's' : ''}
                    </span>
                    <span className="tabular-nums">{formatDateTime(ticket.updated_at)}</span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right: Ticket Thread */}
          <div className="lg:col-span-7 min-w-0">
            {loadingDetail && !selectedTicket ? (
              <div className="h-64 rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] animate-pulse" />
            ) : selectedTicket ? (
              <div className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-5 sm:p-6 space-y-5">
                {/* Thread Header */}
                <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#1f1f26]">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#d97706]">
                      <span className="font-mono font-semibold tabular-nums">
                        Ticket #{selectedTicket.id}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{selectedTicket.category}</span>
                    </div>
                    <h3 className="font-display text-lg sm:text-xl font-bold text-white break-words">
                      {selectedTicket.subject}
                    </h3>
                    <p className="text-[11px] text-[#a1a1aa]">
                      Ouvert le {formatDateTime(selectedTicket.created_at)}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <TicketStatusBadge status={selectedTicket.status} />
                    {selectedTicket.status !== 'Fermé' && (
                      <button
                        type="button"
                        onClick={handleCloseTicket}
                        disabled={closingTicket}
                        className="rounded-xl border border-zinc-800 bg-[#121216] px-3 py-1.5 text-[11px] font-medium text-[#e4e4e7] hover:border-zinc-700 hover:text-white disabled:opacity-50 cursor-pointer"
                      >
                        {closingTicket ? 'Clôture...' : 'Clôturer'}
                      </button>
                    )}
                  </div>
                </div>

                {/* Conversation Thread */}
                <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
                  {(selectedTicket.messages ?? []).map((msg) => {
                    const isSystem =
                      msg.sender_role === 'admin' &&
                      msg.sender_name.startsWith('Système automatique');
                    const isAdmin = msg.sender_role === 'admin' && !isSystem;
                    if (isSystem) {
                      return (
                        <div
                          key={msg.id}
                          className="rounded-xl border border-zinc-800/80 bg-[#07070a] px-4 py-2.5 space-y-1"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                            <span className="inline-flex items-center gap-1.5 font-semibold text-amber-400/90">
                              <Clock className="w-3 h-3" />
                              Système Nocturna
                            </span>
                            <span className="text-neutral-500 tabular-nums">
                              {formatDateTime(msg.created_at)}
                            </span>
                          </div>
                          <p className="text-xs text-[#a1a1aa] whitespace-pre-line leading-relaxed break-words">
                            {msg.message}
                          </p>
                        </div>
                      );
                    }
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
                            {formatDateTime(msg.created_at)}
                          </span>
                        </div>
                        <p className="text-sm text-neutral-200 whitespace-pre-line leading-relaxed break-words">
                          {msg.message}
                        </p>
                      </div>
                    );
                  })}
                </div>

                {/* Staff Rating Block (0 to 5) */}
                {(() => {
                  const hasStaffReply = (selectedTicket.messages ?? []).some(
                    (m) =>
                      m.sender_role === 'admin' && !m.sender_name.startsWith('Système automatique')
                  );
                  const isRatingExpired = Boolean(
                    selectedTicket.rating_expires_at &&
                      Date.parse(
                        selectedTicket.rating_expires_at.replace(' ', 'T') +
                          (selectedTicket.rating_expires_at.includes('T') ? '' : 'Z')
                      ) <= Date.now()
                  );
                  const canShowRating =
                    selectedTicket.rating !== null && selectedTicket.rating !== undefined
                      ? true
                      : selectedTicket.status === 'Fermé' &&
                        !selectedTicket.rating_dismissed &&
                        !isRatingExpired &&
                        (Boolean(selectedTicket.handled_by_admin_id) ||
                          Boolean(selectedTicket.handled_by_admin_name) ||
                          hasStaffReply);
                  if (!canShowRating) return null;

                  const ratingLabels: Record<number, string> = {
                    0: '0/5 — Très insatisfait',
                    1: '1/5 — Insuffisant',
                    2: '2/5 — Moyen',
                    3: '3/5 — Correct',
                    4: '4/5 — Très bien',
                    5: '5/5 — Excellent',
                  };
                  const activePreview = hoverRating ?? ratingValue;

                  return (
                    <div className="rounded-xl border border-amber-700/40 bg-[#050507] p-4 space-y-3">
                      {selectedTicket.rating !== null && selectedTicket.rating !== undefined ? (
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
                              <Star className="w-3.5 h-3.5 text-[#d97706] fill-[#d97706]" />
                              Évaluation enregistrée —{' '}
                              {selectedTicket.rated_staff_name ||
                                selectedTicket.handled_by_admin_name ||
                                'Staff'}
                            </span>
                            <span className="rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-xs font-semibold text-emerald-300">
                              {selectedTicket.rating} / 5
                            </span>
                          </div>
                          {selectedTicket.rating_comment && (
                            <p className="text-xs text-[#e4e4e7] whitespace-pre-line">
                              « {selectedTicket.rating_comment} »
                            </p>
                          )}
                        </div>
                      ) : (
                        <form onSubmit={handleSubmitRating} className="space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
                              <Star className="w-3.5 h-3.5 text-[#d97706] fill-[#d97706]" />
                              Évaluation du support (
                              {selectedTicket.handled_by_admin_name || 'Staff Nocturna'})
                            </span>
                          </div>

                          <p className="text-xs text-[#a1a1aa] leading-relaxed">
                            Ce ticket est clôturé. Vous disposez de 8 heures pour évaluer votre
                            prise en charge de 0 à 5 étoiles (facultatif).
                          </p>

                          <div className="flex flex-wrap items-center gap-3">
                            <div
                              className="inline-flex items-center gap-1 rounded-xl border border-[#1f1f26] bg-[#0c0c0f] px-2 py-1.5"
                              onMouseLeave={() => setHoverRating(null)}
                            >
                              {[1, 2, 3, 4, 5].map((star) => {
                                const filled =
                                  activePreview !== null && activePreview >= star;
                                return (
                                  <button
                                    key={star}
                                    type="button"
                                    onMouseEnter={() => setHoverRating(star)}
                                    onClick={() => setRatingValue(star)}
                                    aria-label={`Attribuer ${star} sur 5`}
                                    className="p-1 transition-transform hover:scale-110 cursor-pointer"
                                  >
                                    <Star
                                      className={`w-5 h-5 transition-colors ${
                                        filled
                                          ? 'fill-[#d97706] text-[#d97706]'
                                          : 'text-neutral-600 hover:text-neutral-400'
                                      }`}
                                    />
                                  </button>
                                );
                              })}
                            </div>

                            <button
                              type="button"
                              onClick={() => setRatingValue(0)}
                              className={`rounded-lg border px-2.5 py-1.5 font-mono text-[11px] font-semibold transition-colors cursor-pointer ${
                                ratingValue === 0
                                  ? 'border-rose-500/60 bg-rose-500/15 text-rose-200'
                                  : 'border-zinc-800 bg-[#0c0c0f] text-[#a1a1aa] hover:text-white'
                              }`}
                            >
                              0/5
                            </button>

                            {activePreview !== null && (
                              <span className="text-xs font-semibold text-amber-300 tabular-nums">
                                {ratingLabels[activePreview]}
                              </span>
                            )}
                          </div>

                          <textarea
                            rows={2}
                            maxLength={500}
                            value={ratingComment}
                            onChange={(e) => setRatingComment(e.target.value)}
                            placeholder="Commentaire optionnel sur l’aide reçue..."
                            className="w-full rounded-xl border border-[#1f1f26] bg-[#0c0c0f] px-3 py-2 text-xs text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                          />

                          <div className="flex flex-wrap items-center justify-end gap-2">
                            <button
                              type="button"
                              disabled={dismissingRating || submittingRating}
                              onClick={handleDismissRating}
                              className="rounded-xl border border-zinc-800 bg-[#121216] px-3 py-2 text-xs font-medium text-[#a1a1aa] hover:border-zinc-700 hover:text-white disabled:opacity-50 transition-colors cursor-pointer"
                            >
                              {dismissingRating ? '...' : 'Ne pas noter'}
                            </button>
                            <button
                              type="submit"
                              disabled={submittingRating || dismissingRating || ratingValue === null}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 px-4 py-2 text-xs font-semibold text-[#050507] disabled:opacity-50 transition-colors cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              {submittingRating ? 'Envoi...' : 'Envoyer la note'}
                            </button>
                          </div>
                        </form>
                      )}
                    </div>
                  );
                })()}

                {/* Reply Box or Closed Banner */}
                {selectedTicket.status === 'Fermé' ? (
                  <div className="rounded-xl border border-[#1f1f26] bg-[#050507] px-4 py-3 text-xs text-[#a1a1aa] flex items-center gap-2">
                    <Lock className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
                    <span>
                      Ce ticket est clôturé. Si vous avez besoin d’aide supplémentaire, ouvrez un
                      nouveau ticket.
                    </span>
                  </div>
                ) : (
                  <form
                    onSubmit={handleSendReply}
                    className="pt-4 border-t border-[#1f1f26] space-y-3"
                  >
                    <label
                      htmlFor="player-ticket-reply"
                      className="block text-xs font-semibold text-white"
                    >
                      Ajouter une réponse
                    </label>
                    <textarea
                      id="player-ticket-reply"
                      rows={3}
                      required
                      minLength={2}
                      maxLength={5000}
                      value={replyInput}
                      onChange={(e) => setReplyInput(e.target.value)}
                      placeholder="Écrivez votre message au staff..."
                      className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3.5 py-2.5 text-sm text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                    />
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={sendingReply || replyInput.trim().length < 2}
                        className="inline-flex items-center gap-2 rounded-xl bg-amber-600 hover:bg-amber-700 px-4 py-2 text-xs font-semibold text-[#050507] disabled:opacity-50 transition-colors cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        {sendingReply ? 'Envoi...' : 'Envoyer la réponse'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            ) : (
              <div className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-8 text-center text-sm text-[#a1a1aa]">
                Sélectionnez un ticket dans la liste pour consulter la discussion et répondre au staff.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
