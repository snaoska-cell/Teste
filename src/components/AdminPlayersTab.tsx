import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  Award,
  Ban,
  CheckCircle2,
  ChevronDown,
  KeyRound,
  Mail,
  MessageSquare,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  StickyNote,
  Trash2,
  UserCheck,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import {
  BADGE_COLOR_META,
  BADGE_MODE_META,
  BadgeIcon,
  formatBadgeAwardSource,
} from './BadgeVisual';
import { StyledRoleText } from './StyledRoleText';
import type {
  AccountStandingStatus,
  AdminPlayerDetailPayload,
  AdminPlayerGroupOption,
  AdminPlayerRecord,
  AdminPlayersPayload,
} from '../types';

interface AdminPlayersTabProps {
  token: string;
  onSummaryChanged?: () => void;
}

type PlayerDetailSubTab = 'settings' | 'badges' | 'warnings' | 'suspension' | 'notes' | 'email';

function formatDate(dateStr?: string | null) {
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

function getStandingMeta(status: AccountStandingStatus) {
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

export function AdminPlayersTab({ token, onSummaryChanged }: AdminPlayersTabProps) {
  const [players, setPlayers] = useState<AdminPlayerRecord[]>([]);
  const [groups, setGroups] = useState<AdminPlayerGroupOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [groupFilter, setGroupFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'good' | 'warned' | 'suspended' | 'appeals' | 'unverified'
  >('all');

  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [detailTab, setDetailTab] = useState<PlayerDetailSubTab>('settings');
  const [detail, setDetail] = useState<AdminPlayerDetailPayload | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const detailPanelRef = useRef<HTMLDivElement | null>(null);

  // Account settings form
  const [draftPseudo, setDraftPseudo] = useState('');
  const [draftEmail, setDraftEmail] = useState('');
  const [draftRoleId, setDraftRoleId] = useState('membre');
  const [draftVerified, setDraftVerified] = useState(true);
  const [draftPassword, setDraftPassword] = useState('');
  const [saving, setSaving] = useState(false);

  // Delete confirmation
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Give warning form
  const [warnSeverity, setWarnSeverity] = useState<'Mineur' | 'Modéré' | 'Grave'>('Modéré');
  const [warnReason, setWarnReason] = useState('');
  const [warnNotifyEmail, setWarnNotifyEmail] = useState(true);
  const [sendingWarn, setSendingWarn] = useState(false);
  const [updatingWarnId, setUpdatingWarnId] = useState<number | null>(null);
  const [expandedWarnId, setExpandedWarnId] = useState<number | null>(null);

  // Suspend / Unsuspend form
  const [suspendReason, setSuspendReason] = useState('');
  const [suspendDuration, setSuspendDuration] = useState<
    '24h' | '3d' | '7d' | '14d' | '30d' | '90d' | '180d' | '365d' | 'permanent'
  >('14d');
  const [suspendNotifyEmail, setSuspendNotifyEmail] = useState(true);
  const [clearWarnsOnUnsuspend, setClearWarnsOnUnsuspend] = useState(true);
  const [updatingSuspension, setUpdatingSuspension] = useState(false);

  // Direct email form
  const [mailSubject, setMailSubject] = useState('');
  const [mailBody, setMailBody] = useState('');
  const [sendingMail, setSendingMail] = useState(false);

  // Sanction appeal reviews
  const [warnAppealReplies, setWarnAppealReplies] = useState<Record<number, string>>({});
  const [reviewingWarnAppealId, setReviewingWarnAppealId] = useState<number | null>(null);

  const [suspensionAppealReply, setSuspensionAppealReply] = useState('');
  const [reviewingSuspensionAppeal, setReviewingSuspensionAppeal] = useState(false);

  // Private staff notes
  const [noteInput, setNoteInput] = useState('');
  const [addingNote, setAddingNote] = useState(false);
  const [deletingNoteId, setDeletingNoteId] = useState<number | null>(null);

  // Manual badges state
  const [grantBadgeId, setGrantBadgeId] = useState<number | ''>('');
  const [grantBadgeNote, setGrantBadgeNote] = useState('');
  const [grantingBadge, setGrantingBadge] = useState(false);
  const [revokingBadgeId, setRevokingBadgeId] = useState<number | null>(null);

  const loadPlayers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<AdminPlayersPayload>('/api/admin/players', { token });
      setPlayers(data.players || []);
      setGroups(data.groups || []);
      setSelectedId((prev) =>
        prev && data.players.some((p) => p.id === prev) ? prev : null
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Impossible de charger les joueurs.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadPlayers();
  }, [loadPlayers]);

  const selectedPlayer = useMemo(
    () => players.find((p) => p.id === selectedId) || null,
    [players, selectedId]
  );

  useEffect(() => {
    if (!selectedPlayer) {
      setDetail(null);
      setConfirmDeleteId(null);
      setExpandedWarnId(null);
      return;
    }
    setDraftPseudo(selectedPlayer.pseudo);
    setDraftEmail(selectedPlayer.email);
    setDraftRoleId(selectedPlayer.role_id || 'membre');
    setDraftVerified(selectedPlayer.is_verified);
    setDraftPassword('');
    setConfirmDeleteId(null);
    setWarnReason('');
    setSuspendReason('');
    setMailSubject('');
    setMailBody('');
    setExpandedWarnId(null);
    setWarnAppealReplies({});
    setSuspensionAppealReply('');
    setNoteInput('');
    setGrantBadgeId('');
    setGrantBadgeNote('');

    let cancelled = false;
    setLoadingDetail(true);
    apiFetch<AdminPlayerDetailPayload>(`/api/admin/players/${selectedPlayer.id}`, { token })
      .then((res) => {
        if (!cancelled) setDetail(res);
      })
      .catch(() => {
        if (!cancelled) setDetail(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingDetail(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedPlayer?.id, token]);

  const handleTogglePlayer = (playerId: number) => {
    setError(null);
    setSuccess(null);
    if (selectedId === playerId) {
      setSelectedId(null);
      return;
    }
    setSelectedId(playerId);
    setDetailTab('settings');
    window.setTimeout(() => {
      detailPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 60);
  };

  const filteredPlayers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return players.filter((p) => {
      if (groupFilter !== 'all' && p.role_id !== groupFilter) return false;
      if (statusFilter === 'good' && (p.is_suspended || p.active_warnings_count > 0)) return false;
      if (statusFilter === 'warned' && p.active_warnings_count === 0) return false;
      if (statusFilter === 'suspended' && !p.is_suspended) return false;
      if (statusFilter === 'appeals' && (p.pending_appeals_count ?? 0) === 0) return false;
      if (statusFilter === 'unverified' && p.is_verified) return false;
      if (!q) return true;
      return (
        p.pseudo.toLowerCase().includes(q) ||
        p.email.toLowerCase().includes(q) ||
        p.role_name.toLowerCase().includes(q)
      );
    });
  }, [players, search, groupFilter, statusFilter]);

  const applyMutationPayload = (
    res: AdminPlayersPayload & { message: string; detail?: AdminPlayerDetailPayload | null }
  ) => {
    setPlayers(res.players || []);
    setGroups(res.groups || []);
    if (res.detail) {
      setDetail(res.detail);
    }
    setSuccess(res.message);
    onSummaryChanged?.();
  };

  const handleSavePlayer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlayer) return;
    setError(null);
    setSuccess(null);
    setSaving(true);
    try {
      const body: Record<string, unknown> = {
        pseudo: draftPseudo.trim(),
        email: draftEmail.trim(),
        role_id: draftRoleId,
        is_verified: draftVerified,
      };
      if (draftPassword) {
        body.password = draftPassword;
      }

      const res = await apiFetch<
        AdminPlayersPayload & { message: string; detail?: AdminPlayerDetailPayload | null }
      >(`/api/admin/players/${selectedPlayer.id}`, {
        method: 'PATCH',
        token,
        body,
      });

      applyMutationPayload(res);
      setDraftPassword('');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Erreur lors de la mise à jour du joueur.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeletePlayer = async (playerId: number) => {
    setError(null);
    setSuccess(null);
    setDeleting(true);
    try {
      const res = await apiFetch<AdminPlayersPayload & { message: string }>(
        `/api/admin/players/${playerId}`,
        {
          method: 'DELETE',
          token,
        }
      );
      setPlayers(res.players || []);
      setGroups(res.groups || []);
      setConfirmDeleteId(null);
      setSelectedId(null);
      setSuccess(res.message);
      onSummaryChanged?.();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Impossible de supprimer ce compte joueur.');
    } finally {
      setDeleting(false);
    }
  };

  const handleAddWarning = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlayer) return;
    setError(null);
    setSuccess(null);
    setSendingWarn(true);
    try {
      const res = await apiFetch<
        AdminPlayersPayload & {
          message: string;
          detail?: AdminPlayerDetailPayload | null;
        }
      >(`/api/admin/players/${selectedPlayer.id}/warnings`, {
        method: 'POST',
        token,
        body: {
          severity: warnSeverity,
          reason: warnReason.trim(),
          notify_email: warnNotifyEmail,
        },
      });
      applyMutationPayload(res);
      setWarnReason('');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur lors de l'envoi de l'avertissement.");
    } finally {
      setSendingWarn(false);
    }
  };

  const handleToggleWarningActive = async (warningId: number, currentActive: boolean) => {
    if (!selectedPlayer) return;
    setError(null);
    setSuccess(null);
    setUpdatingWarnId(warningId);
    try {
      const res = await apiFetch<
        AdminPlayersPayload & { message: string; detail?: AdminPlayerDetailPayload | null }
      >(`/api/admin/players/${selectedPlayer.id}/warnings/${warningId}`, {
        method: 'PATCH',
        token,
        body: { is_active: !currentActive },
      });
      applyMutationPayload(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Impossible de modifier l'avertissement.");
    } finally {
      setUpdatingWarnId(null);
    }
  };

  const handleDeleteWarning = async (warningId: number) => {
    if (!selectedPlayer) return;
    setError(null);
    setSuccess(null);
    setUpdatingWarnId(warningId);
    try {
      const res = await apiFetch<
        AdminPlayersPayload & { message: string; detail?: AdminPlayerDetailPayload | null }
      >(`/api/admin/players/${selectedPlayer.id}/warnings/${warningId}`, {
        method: 'DELETE',
        token,
      });
      applyMutationPayload(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Impossible de supprimer l'avertissement.");
    } finally {
      setUpdatingWarnId(null);
    }
  };

  const handleSuspendAction = async (action: 'suspend' | 'unsuspend') => {
    if (!selectedPlayer) return;
    setError(null);
    setSuccess(null);
    setUpdatingSuspension(true);
    try {
      const res = await apiFetch<
        AdminPlayersPayload & { message: string; detail?: AdminPlayerDetailPayload | null }
      >(`/api/admin/players/${selectedPlayer.id}/suspend`, {
        method: 'POST',
        token,
        body:
          action === 'suspend'
            ? {
                action: 'suspend',
                reason: suspendReason.trim(),
                duration: suspendDuration,
                notify_email: suspendNotifyEmail,
              }
            : {
                action: 'unsuspend',
                clear_warnings: clearWarnsOnUnsuspend,
                notify_email: suspendNotifyEmail,
              },
      });
      applyMutationPayload(res);
      if (action === 'suspend') {
        setSuspendReason('');
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Erreur lors de la mise à jour du statut.');
    } finally {
      setUpdatingSuspension(false);
    }
  };

  const handleSendDirectEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlayer) return;
    setError(null);
    setSuccess(null);
    setSendingMail(true);
    try {
      const res = await apiFetch<{ message: string }>(
        `/api/admin/players/${selectedPlayer.id}/email`,
        {
          method: 'POST',
          token,
          body: {
            subject: mailSubject.trim(),
            message: mailBody.trim(),
          },
        }
      );
      setMailSubject('');
      setMailBody('');
      setSuccess(res.message);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Impossible d'envoyer l'e-mail.");
    } finally {
      setSendingMail(false);
    }
  };

  const handleReviewWarningAppeal = async (warningId: number, decision: 'accept' | 'reject') => {
    if (!selectedPlayer) return;
    const reply = (warnAppealReplies[warningId] || '').trim();
    if (reply.length < 3) {
      setError('Veuillez saisir une réponse (minimum 3 caractères) avant de valider.');
      return;
    }
    setError(null);
    setSuccess(null);
    setReviewingWarnAppealId(warningId);
    try {
      const res = await apiFetch<
        AdminPlayersPayload & { message: string; detail?: AdminPlayerDetailPayload | null }
      >(`/api/admin/players/${selectedPlayer.id}/warnings/${warningId}/appeal-review`, {
        method: 'POST',
        token,
        body: { decision, reply, notify_email: true },
      });
      applyMutationPayload(res);
      setWarnAppealReplies((prev) => ({ ...prev, [warningId]: '' }));
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Erreur lors du traitement de la contestation.'
      );
    } finally {
      setReviewingWarnAppealId(null);
    }
  };

  const handleReviewSuspensionAppeal = async (decision: 'accept' | 'reject') => {
    if (!selectedPlayer) return;
    const reply = suspensionAppealReply.trim();
    if (reply.length < 3) {
      setError('Veuillez saisir une réponse (minimum 3 caractères) avant de valider.');
      return;
    }
    setError(null);
    setSuccess(null);
    setReviewingSuspensionAppeal(true);
    try {
      const res = await apiFetch<
        AdminPlayersPayload & { message: string; detail?: AdminPlayerDetailPayload | null }
      >(`/api/admin/players/${selectedPlayer.id}/suspension/appeal-review`, {
        method: 'POST',
        token,
        body: {
          decision,
          reply,
          clear_warnings: clearWarnsOnUnsuspend,
          notify_email: true,
        },
      });
      applyMutationPayload(res);
      setSuspensionAppealReply('');
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Erreur lors du traitement de la contestation.'
      );
    } finally {
      setReviewingSuspensionAppeal(false);
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlayer) return;
    setError(null);
    setSuccess(null);
    setAddingNote(true);
    try {
      const res = await apiFetch<
        AdminPlayersPayload & { message: string; detail?: AdminPlayerDetailPayload | null }
      >(`/api/admin/players/${selectedPlayer.id}/notes`, {
        method: 'POST',
        token,
        body: { content: noteInput.trim() },
      });
      applyMutationPayload(res);
      setNoteInput('');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Impossible d'ajouter la note interne.");
    } finally {
      setAddingNote(false);
    }
  };

  const handleDeleteNote = async (noteId: number) => {
    if (!selectedPlayer) return;
    setError(null);
    setSuccess(null);
    setDeletingNoteId(noteId);
    try {
      const res = await apiFetch<
        AdminPlayersPayload & { message: string; detail?: AdminPlayerDetailPayload | null }
      >(`/api/admin/players/${selectedPlayer.id}/notes/${noteId}`, {
        method: 'DELETE',
        token,
      });
      applyMutationPayload(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Impossible de supprimer cette note.');
    } finally {
      setDeletingNoteId(null);
    }
  };

  const handleGrantPlayerBadge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlayer || !grantBadgeId) return;
    setError(null);
    setSuccess(null);
    setGrantingBadge(true);
    try {
      const res = await apiFetch<
        AdminPlayersPayload & { message: string; detail?: AdminPlayerDetailPayload | null }
      >(`/api/admin/players/${selectedPlayer.id}/badges`, {
        method: 'POST',
        token,
        body: {
          badge_id: Number(grantBadgeId),
          note: grantBadgeNote.trim(),
        },
      });
      applyMutationPayload(res);
      setGrantBadgeId('');
      setGrantBadgeNote('');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Impossible d'attribuer ce badge.");
    } finally {
      setGrantingBadge(false);
    }
  };

  const handleRevokePlayerBadge = async (badgeId: number) => {
    if (!selectedPlayer) return;
    setError(null);
    setSuccess(null);
    setRevokingBadgeId(badgeId);
    try {
      const res = await apiFetch<
        AdminPlayersPayload & { message: string; detail?: AdminPlayerDetailPayload | null }
      >(`/api/admin/players/${selectedPlayer.id}/badges/${badgeId}`, {
        method: 'DELETE',
        token,
      });
      applyMutationPayload(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Impossible de retirer ce badge.');
    } finally {
      setRevokingBadgeId(null);
    }
  };

  const suspendedCount = players.filter((p) => p.is_suspended).length;
  const warnedCount = players.filter((p) => p.active_warnings_count > 0).length;
  const pendingAppealsTotal = players.reduce(
    (sum, p) => sum + (p.pending_appeals_count ?? 0),
    0
  );
  const activePlayer = detail?.player ?? selectedPlayer;
  const warnings = detail?.warnings ?? [];
  const staffNotes = detail?.notes ?? [];
  const playerBadges = detail?.badges ?? [];
  const earnedPlayerBadges = playerBadges.filter((b) => b.earned);
  const unownedPlayerBadges = playerBadges.filter((b) => !b.earned);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Users className="w-4 h-4 text-[#d97706]" />
            Gestion des joueurs ({players.length})
          </div>
          <p className="text-xs text-[#a1a1aa]">
            Cliquez sur un joueur pour afficher ses informations, avertissements, notes staff et
            paramètres en bas ({warnedCount} averti{warnedCount > 1 ? 's' : ''} · {suspendedCount}{' '}
            suspendu{suspendedCount > 1 ? 's' : ''}
            {pendingAppealsTotal > 0
              ? ` · ${pendingAppealsTotal} contestation${pendingAppealsTotal > 1 ? 's' : ''}`
              : ''}
            ).
          </p>
        </div>

        <button
          type="button"
          onClick={loadPlayers}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-[#121216] px-3.5 py-2 text-xs font-medium text-[#e4e4e7] hover:border-zinc-700 hover:text-white transition-colors cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Actualiser
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          {error}
        </div>
      )}
      {success && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200">
          {success}
        </div>
      )}

      {/* Search & Filters */}
      <div className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-3.5 flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Rechercher par pseudo ou e-mail..."
            className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] pl-9 pr-3 py-2 text-xs text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
          />
        </div>

        <select
          value={groupFilter}
          onChange={(e) => setGroupFilter(e.target.value)}
          className="rounded-xl border border-[#1f1f26] bg-[#050507] px-3 py-2 text-xs text-white focus:border-amber-600 focus:outline-none cursor-pointer"
        >
          <option value="all">Tous les groupes</option>
          {groups.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name} ({g.users_count ?? 0})
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(
              e.target.value as 'all' | 'good' | 'warned' | 'suspended' | 'appeals' | 'unverified'
            )
          }
          className="rounded-xl border border-[#1f1f26] bg-[#050507] px-3 py-2 text-xs text-white focus:border-amber-600 focus:outline-none cursor-pointer"
        >
          <option value="all">Tous les statuts</option>
          <option value="good">Tout va bien</option>
          <option value="warned">Avec avertissements</option>
          <option value="suspended">Suspendus</option>
          <option value="appeals">
            Contestations en attente ({pendingAppealsTotal})
          </option>
          <option value="unverified">Non vérifiés</option>
        </select>
      </div>

      {/* Compact Player List (name, group, status only — click to reveal details below) */}
      {loading ? (
        <div className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-8 text-center text-xs text-[#a1a1aa]">
          Chargement des comptes joueurs...
        </div>
      ) : filteredPlayers.length === 0 ? (
        <div className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-8 text-center text-xs text-[#a1a1aa]">
          Aucun compte joueur ne correspond à votre recherche.
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] divide-y divide-[#1f1f26] max-h-[380px] overflow-y-auto">
          {filteredPlayers.map((player) => {
            const isSelected = selectedPlayer?.id === player.id;
            const standing = getStandingMeta(player.standing_status);
            return (
              <button
                key={player.id}
                type="button"
                onClick={() => handleTogglePlayer(player.id)}
                className={`w-full text-left px-4 py-3 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                  isSelected ? 'bg-amber-600/10' : 'hover:bg-white/[0.02]'
                }`}
              >
                <div className="min-w-0 flex flex-wrap items-center gap-2.5">
                  <span className="text-sm font-semibold text-white truncate">
                    <StyledRoleText text={player.pseudo} html={player.role_name_html} />
                  </span>
                  <span className="inline-flex items-center rounded-md border border-zinc-700/80 bg-zinc-900/80 px-2 py-0.5 text-[10px] font-semibold text-white">
                    <StyledRoleText text={player.role_name} html={player.role_name_html} />
                  </span>
                  <span className="text-xs text-[#71717a] truncate hidden sm:inline">
                    {player.email}
                  </span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {(player.pending_appeals_count ?? 0) > 0 && (
                    <span className="rounded-md border border-amber-700/45 bg-amber-600/15 px-1.5 py-0.5 text-[11px] font-semibold text-[#d97706]">
                      Contestation
                    </span>
                  )}
                  <span
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold ${standing.badgeClass}`}
                  >
                    {player.is_suspended ? (
                      <Ban className="w-3 h-3" />
                    ) : player.active_warnings_count > 0 ? (
                      <AlertTriangle className="w-3 h-3" />
                    ) : (
                      <ShieldCheck className="w-3 h-3" />
                    )}
                    {standing.label}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-[#71717a] transition-transform ${
                      isSelected ? 'rotate-180 text-[#d97706]' : ''
                    }`}
                  />
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Bottom Detail Panel — Appears ONLY when a player is clicked */}
      {activePlayer && (
        <div
          ref={detailPanelRef}
          className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-5 sm:p-6 space-y-5"
        >
          {/* Selected Player Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#1f1f26]">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-display text-lg font-bold text-white truncate">
                  <StyledRoleText
                    text={activePlayer.pseudo}
                    html={activePlayer.role_name_html}
                  />
                </h3>
                <span className="inline-flex items-center rounded-md border border-zinc-700/80 bg-zinc-900/80 px-2 py-0.5 text-[11px] font-semibold text-white">
                  <StyledRoleText
                    text={activePlayer.role_name}
                    html={activePlayer.role_name_html}
                  />
                </span>
                {activePlayer.two_factor_enabled && (
                  <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                    <ShieldCheck className="w-3 h-3" />
                    2FA e-mail active
                  </span>
                )}
              </div>
              <p className="text-xs text-[#a1a1aa]">
                Compte #{activePlayer.id} · {activePlayer.email} · Inscrit le{' '}
                {formatDate(activePlayer.created_at)}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setSelectedId(null)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-[#121216] px-3 py-1.5 text-xs font-medium text-[#e4e4e7] hover:border-zinc-700 hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              Fermer
            </button>
          </div>

          {/* 1. Discord-Style Account Standing Card */}
          {(() => {
            const standing = getStandingMeta(activePlayer.standing_status);
            return (
              <div className={`rounded-2xl border p-5 space-y-4 ${standing.cardClass}`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      {activePlayer.is_suspended ? (
                        <Ban className={`w-5 h-5 ${standing.accentText}`} />
                      ) : activePlayer.active_warnings_count > 0 ? (
                        <AlertTriangle className={`w-5 h-5 ${standing.accentText}`} />
                      ) : (
                        <ShieldCheck className={`w-5 h-5 ${standing.accentText}`} />
                      )}
                      <h3 className="font-display text-base font-bold text-white">
                        Statut du compte :{' '}
                        <span className={standing.accentText}>{standing.label}</span>
                      </h3>
                    </div>
                    <p className="text-xs text-[#a1a1aa]">
                      {activePlayer.is_suspended
                        ? 'Ce compte est actuellement restreint (candidatures, tickets et paramètres bloqués).'
                        : `Avertissements actifs : ${activePlayer.active_warnings_count} / ${activePlayer.warn_threshold} — chaque avertissement est retiré après 7 jours ; à ${activePlayer.warn_threshold} actifs, suspension automatique de 14 jours.`}
                    </p>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold ${standing.badgeClass}`}
                  >
                    {activePlayer.active_warnings_count}/{activePlayer.warn_threshold} avert.
                  </span>
                </div>

                {/* Discord-style 4-segment Standing Meter */}
                <div className="grid grid-cols-4 gap-2">
                  {['Tout va bien', 'Limité', 'Très à risque', 'Suspendu'].map((stepLabel, idx) => {
                    const filled = idx < standing.activeSegments;
                    return (
                      <div key={stepLabel} className="space-y-1">
                        <div
                          className={`h-2 rounded-full transition-colors ${
                            filled ? standing.segmentColor : 'bg-[#1f1f26]'
                          }`}
                        />
                        <p
                          className={`text-[10px] text-center ${
                            idx === standing.activeSegments - 1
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

                {activePlayer.is_suspended && (
                  <div className="rounded-xl border border-rose-500/35 bg-[#050507]/85 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-rose-300 inline-flex items-center gap-1.5">
                        <AlertOctagon className="w-4 h-4" />
                        {activePlayer.self_suspended
                          ? 'Compte mis en pause (auto-suspendu par le joueur)'
                          : 'Compte suspendu'}
                      </span>
                      <span className="text-[#a1a1aa]">
                        {activePlayer.suspended_until
                          ? `Expire le ${formatDate(activePlayer.suspended_until)}`
                          : 'Durée : Permanente'}
                      </span>
                    </div>
                    <p className="text-xs text-white leading-relaxed">
                      <span className="text-[#a1a1aa]">Motif :</span>{' '}
                      {activePlayer.suspension_reason || 'Aucun motif précisé.'}
                    </p>
                    {activePlayer.suspended_by_name && (
                      <p className="text-[11px] text-[#71717a]">
                        Sanction appliquée par {activePlayer.suspended_by_name}
                        {activePlayer.suspended_at
                          ? ` le ${formatDate(activePlayer.suspended_at)}`
                          : ''}
                      </p>
                    )}
                    <div className="pt-2 border-t border-[#1f1f26] flex flex-wrap items-center justify-between gap-3">
                      <label className="inline-flex items-center gap-2 text-xs text-[#a1a1aa] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={clearWarnsOnUnsuspend}
                          onChange={(e) => setClearWarnsOnUnsuspend(e.target.checked)}
                          className="accent-amber-600 cursor-pointer"
                        />
                        Classer aussi les avertissements actifs comme résolus
                      </label>
                      <button
                        type="button"
                        disabled={updatingSuspension}
                        onClick={() => handleSuspendAction('unsuspend')}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white disabled:opacity-50 transition-colors cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        {updatingSuspension ? 'Traitement...' : 'Lever la suspension'}
                      </button>
                    </div>

                    {activePlayer.suspension_appeal_status &&
                      activePlayer.suspension_appeal_status !== 'none' && (
                        <div className="rounded-xl border border-amber-700/40 bg-[#050507] p-4 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
                              <MessageSquare className="w-3.5 h-3.5 text-[#d97706]" />
                              Contestation du joueur
                            </span>
                            <span
                              className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                                activePlayer.suspension_appeal_status !== 'pending'
                                  ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                                  : 'border-amber-700/45 bg-amber-600/15 text-[#d97706]'
                              }`}
                            >
                              {activePlayer.suspension_appeal_status !== 'pending'
                                ? 'Contestation traitée'
                                : 'Contestation en cours'}
                            </span>
                          </div>

                          {activePlayer.suspension_appeal_message && (
                            <div className="rounded-xl border border-[#1f1f26] bg-[#0c0c0f] p-3 text-xs text-neutral-200 whitespace-pre-line leading-relaxed">
                              {activePlayer.suspension_appeal_message}
                            </div>
                          )}

                          {activePlayer.suspension_appeal_status !== 'pending' &&
                            activePlayer.suspension_appeal_reply && (
                              <div
                                className={`rounded-xl border p-3 space-y-1 text-xs ${
                                  activePlayer.suspension_appeal_status === 'accepted'
                                    ? 'border-emerald-500/30 bg-emerald-500/5 text-emerald-200'
                                    : 'border-rose-500/30 bg-rose-500/5 text-rose-200'
                                }`}
                              >
                                <span className="font-semibold block">
                                  {activePlayer.suspension_appeal_status === 'accepted'
                                    ? 'Contestation acceptée — Réponse enregistrée :'
                                    : 'Contestation refusée — Réponse enregistrée :'}
                                </span>
                                <p className="text-neutral-200 whitespace-pre-line leading-relaxed">
                                  {activePlayer.suspension_appeal_reply}
                                </p>
                              </div>
                            )}

                          {activePlayer.suspension_appeal_status === 'pending' && (
                            <div className="space-y-3 pt-1">
                              <div className="space-y-1.5">
                                <label
                                  htmlFor="admin-suspension-appeal-reply"
                                  className="block text-xs font-semibold text-white"
                                >
                                  Message de réponse au joueur{' '}
                                  <span className="text-rose-400">*</span>
                                </label>
                                <textarea
                                  id="admin-suspension-appeal-reply"
                                  rows={3}
                                  required
                                  minLength={3}
                                  maxLength={1500}
                                  value={suspensionAppealReply}
                                  onChange={(e) => setSuspensionAppealReply(e.target.value)}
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
                                    disabled={
                                      reviewingSuspensionAppeal ||
                                      suspensionAppealReply.trim().length < 3
                                    }
                                    onClick={() => handleReviewSuspensionAppeal('accept')}
                                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-50 transition-colors cursor-pointer"
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    {reviewingSuspensionAppeal
                                      ? 'Traitement...'
                                      : 'Accepter la contestation'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={
                                      reviewingSuspensionAppeal ||
                                      suspensionAppealReply.trim().length < 3
                                    }
                                    onClick={() => handleReviewSuspensionAppeal('reject')}
                                    className="inline-flex items-center gap-1.5 rounded-xl bg-rose-700 hover:bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-50 transition-colors cursor-pointer"
                                  >
                                    <XCircle className="w-3.5 h-3.5" />
                                    {reviewingSuspensionAppeal
                                      ? 'Traitement...'
                                      : 'Refuser la contestation'}
                                  </button>
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                  </div>
                )}

                {!activePlayer.is_suspended &&
                  activePlayer.suspension_appeal_status === 'accepted' && (
                    <div className="rounded-xl border border-amber-700/40 bg-[#050507] p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
                          <MessageSquare className="w-3.5 h-3.5 text-[#d97706]" />
                          Contestation du joueur
                        </span>
                        <span className="rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                          Contestation traitée
                        </span>
                      </div>

                      {activePlayer.suspension_appeal_message && (
                        <div className="rounded-xl border border-[#1f1f26] bg-[#0c0c0f] p-3 text-xs text-neutral-200 whitespace-pre-line leading-relaxed">
                          {activePlayer.suspension_appeal_message}
                        </div>
                      )}

                      {activePlayer.suspension_appeal_reply && (
                        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3 space-y-1 text-xs text-emerald-200">
                          <span className="font-semibold block">
                            Contestation acceptée — Réponse enregistrée :
                          </span>
                          <p className="text-neutral-200 whitespace-pre-line leading-relaxed">
                            {activePlayer.suspension_appeal_reply}
                          </p>
                        </div>
                      )}
                    </div>
                  )}
              </div>
            );
          })()}

          {/* Compact Action Sub-tabs */}
          <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#1f1f26] bg-[#050507] p-1 w-fit">
            <button
              type="button"
              onClick={() => setDetailTab('settings')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                detailTab === 'settings'
                  ? 'bg-amber-600 text-[#050507]'
                  : 'text-[#a1a1aa] hover:text-white'
              }`}
            >
              Paramètres du compte
            </button>
            <button
              type="button"
              onClick={() => setDetailTab('badges')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                detailTab === 'badges'
                  ? 'bg-amber-600 text-[#050507]'
                  : 'text-[#a1a1aa] hover:text-white'
              }`}
            >
              <Award className="w-3.5 h-3.5" />
              Badges
              <span
                className={`rounded px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                  detailTab === 'badges'
                    ? 'bg-[#050507]/20 text-[#050507]'
                    : 'bg-zinc-800 text-[#e4e4e7]'
                }`}
              >
                {activePlayer.badges_count ?? earnedPlayerBadges.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setDetailTab('warnings')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                detailTab === 'warnings'
                  ? 'bg-amber-600 text-[#050507]'
                  : 'text-[#a1a1aa] hover:text-white'
              }`}
            >
              Avertissements
              <span
                className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                  detailTab === 'warnings'
                    ? 'bg-[#050507]/20 text-[#050507]'
                    : 'bg-zinc-800 text-[#e4e4e7]'
                }`}
              >
                {activePlayer.active_warnings_count}/{activePlayer.warn_threshold}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setDetailTab('suspension')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                detailTab === 'suspension'
                  ? 'bg-amber-600 text-[#050507]'
                  : activePlayer.is_suspended
                  ? 'text-rose-300 hover:text-rose-200'
                  : 'text-[#a1a1aa] hover:text-white'
              }`}
            >
              Suspension
            </button>
            <button
              type="button"
              onClick={() => setDetailTab('notes')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                detailTab === 'notes'
                  ? 'bg-amber-600 text-[#050507]'
                  : 'text-[#a1a1aa] hover:text-white'
              }`}
            >
              <StickyNote className="w-3.5 h-3.5" />
              Notes staff
              <span
                className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                  detailTab === 'notes'
                    ? 'bg-[#050507]/20 text-[#050507]'
                    : 'bg-zinc-800 text-[#e4e4e7]'
                }`}
              >
                {activePlayer.notes_count ?? staffNotes.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setDetailTab('email')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                detailTab === 'email'
                  ? 'bg-amber-600 text-[#050507]'
                  : 'text-[#a1a1aa] hover:text-white'
              }`}
            >
              E-mail
            </button>
          </div>

          {/* Sub-tab 1: Account Settings & Delete */}
          {detailTab === 'settings' && (
            <form onSubmit={handleSavePlayer} className="space-y-4 pt-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-medium text-[#a1a1aa]">
                    Nom / Pseudo RP
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={32}
                    value={draftPseudo}
                    onChange={(e) => setDraftPseudo(e.target.value)}
                    className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3 py-2 text-xs text-white focus:border-amber-600 focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[11px] font-medium text-[#a1a1aa]">
                    Adresse e-mail
                  </label>
                  <input
                    type="email"
                    required
                    value={draftEmail}
                    onChange={(e) => setDraftEmail(e.target.value)}
                    className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3 py-2 text-xs text-white focus:border-amber-600 focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[11px] font-medium text-[#a1a1aa]">
                    Groupe attribué
                  </label>
                  <select
                    value={draftRoleId}
                    onChange={(e) => setDraftRoleId(e.target.value)}
                    className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3 py-2 text-xs text-white focus:border-amber-600 focus:outline-none cursor-pointer"
                  >
                    {groups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[11px] font-medium text-[#a1a1aa]">
                    Vérification e-mail
                  </label>
                  <button
                    type="button"
                    onClick={() => setDraftVerified((v) => !v)}
                    className={`w-full flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                      draftVerified
                        ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                        : 'border-amber-500/35 bg-amber-500/10 text-amber-300'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      {draftVerified ? (
                        <UserCheck className="w-3.5 h-3.5" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5" />
                      )}
                      {draftVerified ? 'Compte vérifié' : 'Compte non vérifié'}
                    </span>
                    <span className="text-[10px] opacity-80">Changer</span>
                  </button>
                </div>

                <div className="sm:col-span-2 space-y-1.5">
                  <label className="flex items-center gap-1.5 text-[11px] font-medium text-[#a1a1aa]">
                    <KeyRound className="w-3.5 h-3.5 text-[#d97706]" />
                    Nouveau mot de passe (optionnel — laisser vide pour conserver)
                  </label>
                  <input
                    type="password"
                    value={draftPassword}
                    onChange={(e) => setDraftPassword(e.target.value)}
                    placeholder="Minimum 6 caractères pour changer le mot de passe"
                    className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3 py-2 text-xs text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                  />
                </div>
              </div>

              {confirmDeleteId === activePlayer.id && (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200 flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                  <span>
                    Suppression définitive : le compte joueur et toutes ses données associées seront
                    supprimés.
                  </span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#1f1f26]">
                {confirmDeleteId === activePlayer.id ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={deleting}
                      onClick={() => handleDeletePlayer(activePlayer.id)}
                      className="rounded-lg bg-rose-700 hover:bg-rose-800 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
                    >
                      {deleting ? 'Suppression...' : 'Confirmer la suppression'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="rounded-lg border border-zinc-800 bg-[#121216] px-3 py-1.5 text-xs text-[#e4e4e7] cursor-pointer"
                    >
                      Annuler
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(activePlayer.id)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs font-medium text-rose-300 hover:bg-rose-500/20 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Supprimer le compte
                  </button>
                )}

                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 px-4 py-2 text-xs font-semibold text-[#050507] disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  {saving ? 'Enregistrement...' : 'Enregistrer les paramètres'}
                </button>
              </div>
            </form>
          )}

          {/* Sub-tab 2: Admin Warnings */}
          {detailTab === 'warnings' && (
            <div className="space-y-4 pt-1">
              <form
                onSubmit={handleAddWarning}
                className="space-y-3 rounded-xl border border-[#1f1f26] bg-[#050507] p-4"
              >
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label className="block text-[11px] font-medium text-[#a1a1aa]">Gravité</label>
                    <select
                      value={warnSeverity}
                      onChange={(e) =>
                        setWarnSeverity(e.target.value as 'Mineur' | 'Modéré' | 'Grave')
                      }
                      className="w-full rounded-xl border border-[#1f1f26] bg-[#0c0c0f] px-3 py-2 text-xs text-white focus:border-amber-600 focus:outline-none cursor-pointer"
                    >
                      <option value="Mineur">Mineur</option>
                      <option value="Modéré">Modéré</option>
                      <option value="Grave">Grave</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2 space-y-1">
                    <label className="block text-[11px] font-medium text-[#a1a1aa]">
                      Motif de l’avertissement *
                    </label>
                    <input
                      type="text"
                      required
                      minLength={3}
                      maxLength={500}
                      value={warnReason}
                      onChange={(e) => setWarnReason(e.target.value)}
                      placeholder="Ex : Comportement inapproprié, non-respect du règlement RP..."
                      className="w-full rounded-xl border border-[#1f1f26] bg-[#0c0c0f] px-3 py-2 text-xs text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <label className="inline-flex items-center gap-2 text-xs text-[#a1a1aa] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={warnNotifyEmail}
                      onChange={(e) => setWarnNotifyEmail(e.target.checked)}
                      className="accent-amber-600 cursor-pointer"
                    />
                    Notifier le joueur par e-mail
                  </label>

                  <button
                    type="submit"
                    disabled={sendingWarn}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-amber-600/50 bg-amber-600/15 hover:bg-amber-600/25 px-3.5 py-2 text-xs font-semibold text-amber-300 disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    {sendingWarn ? 'Envoi...' : 'Donner un avertissement'}
                  </button>
                </div>
              </form>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-white">
                  Historique ({warnings.length})
                </p>
                {loadingDetail ? (
                  <p className="text-xs text-[#71717a]">Chargement des avertissements...</p>
                ) : warnings.length === 0 ? (
                  <p className="text-xs text-[#71717a]">
                    Aucun avertissement enregistré pour ce joueur.
                  </p>
                ) : (
                  <div className="overflow-hidden rounded-xl border border-[#1f1f26] bg-[#050507] divide-y divide-[#1f1f26]">
                    {warnings.map((w) => {
                      const isExpanded = expandedWarnId === w.id;
                      const isExpired =
                        !w.is_active &&
                        Boolean(w.expires_at) &&
                        Date.parse(String(w.expires_at)) <= Date.now();
                      return (
                        <div key={w.id}>
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedWarnId((prev) => (prev === w.id ? null : w.id))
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
                                <span className="rounded-md border border-amber-700/45 bg-amber-600/15 px-1.5 py-0.5 text-[11px] font-semibold text-[#d97706]">
                                  Contestation
                                </span>
                              )}
                              <span className="text-[#a1a1aa] truncate max-w-[260px]">
                                {w.reason}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0 text-[11px] text-[#71717a]">
                              <span>{formatDate(w.created_at)}</span>
                              <ChevronDown
                                className={`w-3.5 h-3.5 transition-transform ${
                                  isExpanded ? 'rotate-180 text-[#d97706]' : ''
                                }`}
                              />
                            </div>
                          </button>

                          {isExpanded && (
                            <div className="border-t border-[#1f1f26] bg-[#0a0a0e] px-3.5 py-3 space-y-3 text-xs">
                              <p className="text-white leading-relaxed whitespace-pre-line">
                                {w.reason}
                              </p>

                              {w.appeal_status && w.appeal_status !== 'none' && (
                                <div className="rounded-xl border border-amber-700/40 bg-[#050507] p-4 space-y-3">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
                                      <MessageSquare className="w-3.5 h-3.5 text-[#d97706]" />
                                      Contestation du joueur
                                    </span>
                                    <span
                                      className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                                        w.appeal_status !== 'pending'
                                          ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                                          : 'border-amber-700/45 bg-amber-600/15 text-[#d97706]'
                                      }`}
                                    >
                                      {w.appeal_status !== 'pending'
                                        ? 'Contestation traitée'
                                        : 'Contestation en cours'}
                                    </span>
                                  </div>

                                  {w.appeal_message && (
                                    <div className="rounded-xl border border-[#1f1f26] bg-[#0c0c0f] p-3 text-xs text-neutral-200 whitespace-pre-line leading-relaxed">
                                      {w.appeal_message}
                                    </div>
                                  )}

                                  {w.appeal_status !== 'pending' && w.appeal_reply && (
                                    <div
                                      className={`rounded-xl border p-3 space-y-1 text-xs ${
                                        w.appeal_status === 'accepted'
                                          ? 'border-emerald-500/30 bg-emerald-500/5 text-emerald-200'
                                          : 'border-rose-500/30 bg-rose-500/5 text-rose-200'
                                      }`}
                                    >
                                      <span className="font-semibold block">
                                        {w.appeal_status === 'accepted'
                                          ? 'Contestation acceptée — Réponse enregistrée :'
                                          : 'Contestation refusée — Réponse enregistrée :'}
                                      </span>
                                      <p className="text-neutral-200 whitespace-pre-line leading-relaxed">
                                        {w.appeal_reply}
                                      </p>
                                    </div>
                                  )}

                                  {w.appeal_status === 'pending' && (
                                    <div className="space-y-3 pt-1">
                                      <div className="space-y-1.5">
                                        <label
                                          htmlFor={`admin-warn-appeal-reply-${w.id}`}
                                          className="block text-xs font-semibold text-white"
                                        >
                                          Message de réponse au joueur{' '}
                                          <span className="text-rose-400">*</span>
                                        </label>
                                        <textarea
                                          id={`admin-warn-appeal-reply-${w.id}`}
                                          rows={3}
                                          required
                                          minLength={3}
                                          maxLength={1500}
                                          value={warnAppealReplies[w.id] || ''}
                                          onChange={(e) =>
                                            setWarnAppealReplies((prev) => ({
                                              ...prev,
                                              [w.id]: e.target.value,
                                            }))
                                          }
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
                                            disabled={
                                              reviewingWarnAppealId === w.id ||
                                              (warnAppealReplies[w.id] || '').trim().length < 3
                                            }
                                            onClick={() => handleReviewWarningAppeal(w.id, 'accept')}
                                            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-50 transition-colors cursor-pointer"
                                          >
                                            <CheckCircle2 className="w-3.5 h-3.5" />
                                            {reviewingWarnAppealId === w.id
                                              ? 'Traitement...'
                                              : 'Accepter la contestation'}
                                          </button>
                                          <button
                                            type="button"
                                            disabled={
                                              reviewingWarnAppealId === w.id ||
                                              (warnAppealReplies[w.id] || '').trim().length < 3
                                            }
                                            onClick={() => handleReviewWarningAppeal(w.id, 'reject')}
                                            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-700 hover:bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-50 transition-colors cursor-pointer"
                                          >
                                            <XCircle className="w-3.5 h-3.5" />
                                            {reviewingWarnAppealId === w.id
                                              ? 'Traitement...'
                                              : 'Refuser la contestation'}
                                          </button>
                                        </div>
                                      </div>
                                    </div>
                                  )}
                                </div>
                              )}

                              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                                <span className="text-[11px] text-[#71717a]">
                                  Émis par {w.admin_name} · {formatDate(w.created_at)}
                                  {w.is_active && w.expires_at
                                    ? ` · Retiré le ${formatDate(w.expires_at)}`
                                    : ''}
                                </span>
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={updatingWarnId === w.id}
                                    onClick={() => handleToggleWarningActive(w.id, w.is_active)}
                                    className="rounded-lg border border-zinc-800 bg-[#121216] px-2.5 py-1 text-[11px] text-[#e4e4e7] hover:border-zinc-700 cursor-pointer"
                                  >
                                    {w.is_active ? 'Marquer résolu' : 'Réactiver'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={updatingWarnId === w.id}
                                    onClick={() => handleDeleteWarning(w.id)}
                                    className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-1 text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                                    title="Supprimer l'avertissement"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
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

          {/* Sub-tab 3: Manual Suspension Controls */}
          {detailTab === 'suspension' && (
            <div className="space-y-4 pt-1">
              <p className="text-xs text-[#a1a1aa]">
                Bloque l’envoi de candidatures, l’ouverture de tickets et la modification du compte
                tout en affichant le statut suspendu style Discord au joueur.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="block text-[11px] font-medium text-[#a1a1aa]">Durée</label>
                  <select
                    value={suspendDuration}
                    onChange={(e) =>
                      setSuspendDuration(
                        e.target.value as
                          | '24h'
                          | '3d'
                          | '7d'
                          | '14d'
                          | '30d'
                          | '90d'
                          | '180d'
                          | '365d'
                          | 'permanent'
                      )
                    }
                    className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3 py-2 text-xs text-white focus:border-amber-600 focus:outline-none cursor-pointer"
                  >
                    <option value="24h">24 heures</option>
                    <option value="3d">3 jours</option>
                    <option value="7d">7 jours</option>
                    <option value="14d">14 jours</option>
                    <option value="30d">30 jours (1 mois)</option>
                    <option value="90d">90 jours (3 mois)</option>
                    <option value="180d">180 jours (6 mois)</option>
                    <option value="365d">365 jours (1 an)</option>
                    <option value="permanent">Permanente</option>
                  </select>
                </div>
                <div className="sm:col-span-2 space-y-1">
                  <label className="block text-[11px] font-medium text-[#a1a1aa]">
                    Motif de suspension *
                  </label>
                  <input
                    type="text"
                    value={suspendReason}
                    onChange={(e) => setSuspendReason(e.target.value)}
                    placeholder="Ex : Récidive après avertissements, comportement toxique..."
                    className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3 py-2 text-xs text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2 text-xs text-[#a1a1aa] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={suspendNotifyEmail}
                    onChange={(e) => setSuspendNotifyEmail(e.target.checked)}
                    className="accent-amber-600 cursor-pointer"
                  />
                  Notifier le joueur par e-mail
                </label>

                <button
                  type="button"
                  disabled={updatingSuspension || suspendReason.trim().length < 3}
                  onClick={() => handleSuspendAction('suspend')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/15 hover:bg-rose-500/25 px-4 py-2 text-xs font-semibold text-rose-200 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <Ban className="w-3.5 h-3.5" />
                  {updatingSuspension
                    ? 'Application...'
                    : activePlayer.is_suspended
                      ? 'Mettre à jour la suspension'
                      : 'Suspendre le compte'}
                </button>
              </div>
            </div>
          )}

          {/* Sub-tab 4: Private Staff Notes */}
          {detailTab === 'notes' && (
            <div className="space-y-4 pt-1">
              <p className="text-xs text-[#a1a1aa]">
                Notes internes visibles uniquement par les membres du staff (jamais affichées au
                joueur).
              </p>

              <form onSubmit={handleAddNote} className="space-y-2.5">
                <textarea
                  rows={3}
                  required
                  minLength={3}
                  maxLength={2000}
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder="Observation interne, contexte RP, antécédent vocal ou suivi staff..."
                  className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3 py-2 text-xs text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                />
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={addingNote || noteInput.trim().length < 3}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 px-3.5 py-2 text-xs font-semibold text-[#050507] disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {addingNote ? 'Ajout...' : 'Ajouter une note staff'}
                  </button>
                </div>
              </form>

              {loadingDetail ? (
                <p className="text-xs text-[#71717a]">Chargement des notes...</p>
              ) : staffNotes.length === 0 ? (
                <p className="text-xs text-[#71717a]">
                  Aucune note interne enregistrée pour ce joueur.
                </p>
              ) : (
                <div className="space-y-2">
                  {staffNotes.map((note) => (
                    <div
                      key={note.id}
                      className="rounded-xl border border-[#1f1f26] bg-[#050507] px-3.5 py-3 space-y-1.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-[#d97706]">
                          {note.admin_name}{' '}
                          <span className="font-normal text-[#71717a]">
                            · {formatDate(note.created_at)}
                          </span>
                        </span>
                        <button
                          type="button"
                          disabled={deletingNoteId === note.id}
                          onClick={() => handleDeleteNote(note.id)}
                          className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-1 text-rose-300 hover:bg-rose-500/20 disabled:opacity-50 cursor-pointer"
                          title="Supprimer cette note"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                      <p className="text-white whitespace-pre-line leading-relaxed">
                        {note.content}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Sub-tab 5: Direct Staff Email */}
          {detailTab === 'email' && (
            <form onSubmit={handleSendDirectEmail} className="space-y-3 pt-1">
              <p className="text-xs text-[#a1a1aa]">
                Envoie un e-mail officiel directement à{' '}
                <span className="text-white">{activePlayer.email}</span>.
              </p>

              <input
                type="text"
                required
                minLength={3}
                maxLength={140}
                value={mailSubject}
                onChange={(e) => setMailSubject(e.target.value)}
                placeholder="Objet du message (ex : Rappel important concernant votre compte)"
                className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3 py-2 text-xs text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
              />
              <textarea
                rows={3}
                required
                minLength={5}
                maxLength={3000}
                value={mailBody}
                onChange={(e) => setMailBody(e.target.value)}
                placeholder="Rédigez votre message destiné au joueur..."
                className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3 py-2 text-xs text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
              />

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={sendingMail}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-[#121216] hover:border-amber-600/50 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5 text-[#d97706]" />
                  {sendingMail ? 'Envoi...' : 'Envoyer l’e-mail'}
                </button>
              </div>
            </form>
          )}

          {/* Sub-tab 6: Player Badges Manual Assignment & Revocation */}
          {detailTab === 'badges' && (
            <div className="space-y-4 pt-1">
              <p className="text-xs text-[#a1a1aa]">
                Attribuez manuellement un badge à <span className="text-white">{activePlayer.pseudo}</span>{' '}
                ou retirez un badge existant. Les badges automatiques configurés s’appliquent aussi
                d’eux-mêmes si les conditions sont remplies.
              </p>

              <form
                onSubmit={handleGrantPlayerBadge}
                className="rounded-xl border border-[#1f1f26] bg-[#050507] p-4 space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block text-[11px] font-medium text-[#a1a1aa]">
                      Choisir un badge à attribuer *
                    </label>
                    <select
                      value={grantBadgeId}
                      onChange={(e) =>
                        setGrantBadgeId(e.target.value ? Number(e.target.value) : '')
                      }
                      disabled={unownedPlayerBadges.length === 0}
                      className="w-full rounded-xl border border-[#1f1f26] bg-[#0c0c0f] px-3 py-2 text-xs text-white focus:border-amber-600 focus:outline-none disabled:opacity-50 cursor-pointer"
                    >
                      <option value="">
                        {unownedPlayerBadges.length === 0
                          ? 'Ce joueur possède déjà tous les badges'
                          : 'Sélectionner un badge...'}
                      </option>
                      {unownedPlayerBadges.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name} ({BADGE_MODE_META[b.attribution_mode].shortLabel}
                          {!b.is_active ? ' — Désactivé' : ''})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[11px] font-medium text-[#a1a1aa]">
                      Motif / note staff (optionnel)
                    </label>
                    <input
                      type="text"
                      maxLength={240}
                      value={grantBadgeNote}
                      onChange={(e) => setGrantBadgeNote(e.target.value)}
                      placeholder="Ex : Implication remarquée lors de l'événement..."
                      className="w-full rounded-xl border border-[#1f1f26] bg-[#0c0c0f] px-3 py-2 text-xs text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={grantingBadge || !grantBadgeId}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 px-3.5 py-2 text-xs font-semibold text-[#050507] disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {grantingBadge ? 'Attribution...' : 'Attribuer ce badge manuellement'}
                  </button>
                </div>
              </form>

              {loadingDetail ? (
                <p className="text-xs text-[#71717a]">Chargement des badges...</p>
              ) : earnedPlayerBadges.length === 0 ? (
                <p className="text-xs text-[#71717a]">
                  Ce joueur ne possède encore aucun badge.
                </p>
              ) : (
                <div className="space-y-2">
                  {earnedPlayerBadges.map((badge) => {
                    const palette = BADGE_COLOR_META[badge.color] || BADGE_COLOR_META.amber;
                    return (
                      <div
                        key={badge.id}
                        className="rounded-xl border border-[#1f1f26] bg-[#050507] px-3.5 py-3 flex items-start justify-between gap-3"
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <div
                            className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${palette.iconBoxClass}`}
                          >
                            <BadgeIcon icon={badge.icon} className="w-4 h-4" />
                          </div>
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-xs font-bold text-white">{badge.name}</span>
                              {!badge.is_active && (
                                <span className="rounded border border-zinc-700 px-1.5 py-0.5 text-[10px] text-[#71717a]">
                                  Désactivé
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-[#a1a1aa]">
                              {formatBadgeAwardSource(badge.awarded_source)}
                              {badge.awarded_by_name ? ` · par ${badge.awarded_by_name}` : ''}
                            </p>
                            {badge.award_note && (
                              <p className="text-[11px] text-[#71717a] italic">
                                « {badge.award_note} »
                              </p>
                            )}
                            {badge.awarded_at && (
                              <p className="text-[10px] text-[#71717a] tabular-nums">
                                Obtenu le {formatDate(badge.awarded_at)}
                              </p>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={revokingBadgeId === badge.id}
                          onClick={() => handleRevokePlayerBadge(badge.id)}
                          className="rounded-lg border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 px-2.5 py-1 text-[11px] font-medium text-rose-300 disabled:opacity-50 shrink-0 cursor-pointer"
                        >
                          Retirer
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
