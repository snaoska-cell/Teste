import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  Clock,
  Crown,
  FolderKanban,
  History,
  RefreshCw,
  Search,
  ShieldAlert,
  Star,
  StickyNote,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import { StyledRoleText } from './StyledRoleText';
import type {
  StaffDossierDetailPayload,
  StaffDossierRecord,
  StaffRole,
  StaffSanctionType,
} from '../types';

interface AdminStaffDossiersTabProps {
  token: string;
  currentAdminId: number;
  canSanction: boolean;
}

type DossierSubTab = 'info' | 'performance' | 'ratings' | 'sanctions' | 'notes';
type StaffSortMode = 'role' | 'rating' | 'tickets' | 'activity_7d' | 'speed';

function formatResponseDuration(minutes?: number | null) {
  if (minutes === null || minutes === undefined || Number.isNaN(minutes)) return '—';
  if (minutes < 1) return '< 1 min';
  if (minutes < 60) return `${Math.round(minutes)} min`;
  const hours = Math.floor(minutes / 60);
  const mins = Math.round(minutes % 60);
  return mins > 0 ? `${hours}h ${mins}min` : `${hours}h`;
}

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

export function AdminStaffDossiersTab({
  token,
  currentAdminId,
  canSanction,
}: AdminStaffDossiersTabProps) {
  const [staffList, setStaffList] = useState<StaffDossierRecord[]>([]);
  const [roles, setRoles] = useState<StaffRole[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'rated' | 'sanctioned'>('all');
  const [sortBy, setSortBy] = useState<StaffSortMode>('role');

  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [detailTab, setDetailTab] = useState<DossierSubTab>('info');
  const [detail, setDetail] = useState<StaffDossierDetailPayload | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const detailRef = useRef<HTMLDivElement | null>(null);

  // Sanction form state
  const [sanctionType, setSanctionType] = useState<StaffSanctionType>('Avertissement');
  const [sanctionSeverity, setSanctionSeverity] = useState<'Mineur' | 'Modéré' | 'Grave'>('Modéré');
  const [sanctionDuration, setSanctionDuration] = useState<
    '24h' | '3d' | '7d' | '14d' | '30d' | 'permanent'
  >('7d');
  const [demoteRoleId, setDemoteRoleId] = useState('helper');
  const [sanctionReason, setSanctionReason] = useState('');
  const [submittingSanction, setSubmittingSanction] = useState(false);
  const [updatingSanctionId, setUpdatingSanctionId] = useState<number | null>(null);

  // Notes state
  const [noteInput, setNoteInput] = useState('');
  const [addingNote, setAddingNote] = useState(false);
  const [deletingNoteId, setDeletingNoteId] = useState<number | null>(null);

  const loadDossiers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ staff: StaffDossierRecord[]; roles: StaffRole[] }>(
        '/api/admin/staff-dossiers',
        { token }
      );
      setStaffList(res.staff || []);
      setRoles(res.roles || []);
      setSelectedId((prev) =>
        prev && res.staff.some((s) => s.id === prev) ? prev : null
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Impossible de charger les dossiers staff.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadDossiers();
  }, [loadDossiers]);

  const selectedStaff = useMemo(
    () => staffList.find((s) => s.id === selectedId) || null,
    [staffList, selectedId]
  );

  useEffect(() => {
    if (!selectedStaff) {
      setDetail(null);
      return;
    }
    const candidateRole =
      roles.find((r) => !r.is_founder && r.id !== selectedStaff.role_id) ||
      roles.find((r) => !r.is_founder);
    if (candidateRole) {
      setDemoteRoleId(candidateRole.id);
    }
    setSanctionReason('');
    setNoteInput('');
    let cancelled = false;
    setLoadingDetail(true);
    apiFetch<StaffDossierDetailPayload>(`/api/admin/staff-dossiers/${selectedStaff.id}`, { token })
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
  }, [selectedStaff, roles, token]);

  const teamSummary = useMemo(() => {
    const totalTickets = staffList.reduce((acc, s) => acc + s.tickets_handled_count, 0);
    const totalClosed = staffList.reduce((acc, s) => acc + s.tickets_closed_count, 0);
    const totalRatings = staffList.reduce((acc, s) => acc + s.ratings_count, 0);
    const weightedRatingSum = staffList.reduce(
      (acc, s) => acc + (s.average_rating !== null ? s.average_rating * s.ratings_count : 0),
      0
    );
    const avgTeamRating =
      totalRatings > 0 ? Math.round((weightedRatingSum / totalRatings) * 10) / 10 : null;
    const responseSamples = staffList.filter((s) => s.avg_response_minutes !== null);
    const avgTeamResponse =
      responseSamples.length > 0
        ? Math.round(
            responseSamples.reduce((acc, s) => acc + (s.avg_response_minutes ?? 0), 0) /
              responseSamples.length
          )
        : null;
    const tickets7d = staffList.reduce((acc, s) => acc + s.tickets_7d_count, 0);
    const actions7d = staffList.reduce((acc, s) => acc + s.actions_7d_count, 0);
    return {
      totalTickets,
      totalClosed,
      totalRatings,
      avgTeamRating,
      avgTeamResponse,
      tickets7d,
      actions7d,
    };
  }, [staffList]);

  const filteredStaff = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = staffList.filter((s) => {
      if (roleFilter !== 'all' && s.role_id !== roleFilter) return false;
      if (statusFilter === 'rated' && s.ratings_count === 0) return false;
      if (statusFilter === 'sanctioned' && s.active_sanctions_count === 0 && !s.is_staff_suspended) {
        return false;
      }
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        s.role_name.toLowerCase().includes(q) ||
        String(s.id).includes(q)
      );
    });
    if (sortBy === 'role') return filtered;
    return [...filtered].sort((a, b) => {
      if (sortBy === 'rating') {
        const ra = a.average_rating ?? -1;
        const rb = b.average_rating ?? -1;
        if (rb !== ra) return rb - ra;
        return b.ratings_count - a.ratings_count;
      }
      if (sortBy === 'tickets') {
        if (b.tickets_handled_count !== a.tickets_handled_count) {
          return b.tickets_handled_count - a.tickets_handled_count;
        }
        return b.tickets_closed_count - a.tickets_closed_count;
      }
      if (sortBy === 'activity_7d') {
        const actA = a.tickets_7d_count + a.actions_7d_count;
        const actB = b.tickets_7d_count + b.actions_7d_count;
        if (actB !== actA) return actB - actA;
        return b.actions_count - a.actions_count;
      }
      if (sortBy === 'speed') {
        const sa = a.avg_response_minutes ?? Number.MAX_SAFE_INTEGER;
        const sb = b.avg_response_minutes ?? Number.MAX_SAFE_INTEGER;
        if (sa !== sb) return sa - sb;
        return b.tickets_handled_count - a.tickets_handled_count;
      }
      return 0;
    });
  }, [staffList, search, roleFilter, statusFilter, sortBy]);

  const applyMutationPayload = (res: {
    staff: StaffDossierRecord[];
    roles: StaffRole[];
    message: string;
    detail?: StaffDossierDetailPayload | null;
  }) => {
    setStaffList(res.staff || []);
    setRoles(res.roles || []);
    if (res.detail) setDetail(res.detail);
    setSuccess(res.message);
  };

  const handleSelectStaff = (staffId: number) => {
    setError(null);
    setSuccess(null);
    if (selectedId === staffId) {
      setSelectedId(null);
      return;
    }
    setSelectedId(staffId);
    setDetailTab('info');
    setTimeout(() => {
      detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 60);
  };

  const handleAddSanction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStaff) return;
    setError(null);
    setSuccess(null);
    setSubmittingSanction(true);
    try {
      const res = await apiFetch<{
        staff: StaffDossierRecord[];
        roles: StaffRole[];
        message: string;
        detail?: StaffDossierDetailPayload | null;
      }>(`/api/admin/staff-dossiers/${selectedStaff.id}/sanctions`, {
        method: 'POST',
        token,
        body: {
          type: sanctionType,
          severity: sanctionSeverity,
          duration: sanctionDuration,
          demote_to_role_id: sanctionType === 'Rétrogradation' ? demoteRoleId : '',
          reason: sanctionReason.trim(),
        },
      });
      applyMutationPayload(res);
      setSanctionReason('');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Erreur lors de la sanction staff.');
    } finally {
      setSubmittingSanction(false);
    }
  };

  const handleToggleSanction = async (sanctionId: number, currentActive: boolean) => {
    if (!selectedStaff) return;
    setError(null);
    setSuccess(null);
    setUpdatingSanctionId(sanctionId);
    try {
      const res = await apiFetch<{
        staff: StaffDossierRecord[];
        roles: StaffRole[];
        message: string;
        detail?: StaffDossierDetailPayload | null;
      }>(`/api/admin/staff-dossiers/${selectedStaff.id}/sanctions/${sanctionId}`, {
        method: 'PATCH',
        token,
        body: { is_active: !currentActive },
      });
      applyMutationPayload(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Erreur lors de la mise à jour.');
    } finally {
      setUpdatingSanctionId(null);
    }
  };

  const handleDeleteSanction = async (sanctionId: number) => {
    if (!selectedStaff) return;
    setError(null);
    setSuccess(null);
    setUpdatingSanctionId(sanctionId);
    try {
      const res = await apiFetch<{
        staff: StaffDossierRecord[];
        roles: StaffRole[];
        message: string;
        detail?: StaffDossierDetailPayload | null;
      }>(`/api/admin/staff-dossiers/${selectedStaff.id}/sanctions/${sanctionId}`, {
        method: 'DELETE',
        token,
      });
      applyMutationPayload(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Impossible de supprimer cette sanction.');
    } finally {
      setUpdatingSanctionId(null);
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStaff) return;
    setError(null);
    setSuccess(null);
    setAddingNote(true);
    try {
      const res = await apiFetch<{
        staff: StaffDossierRecord[];
        roles: StaffRole[];
        message: string;
        detail?: StaffDossierDetailPayload | null;
      }>(`/api/admin/staff-dossiers/${selectedStaff.id}/notes`, {
        method: 'POST',
        token,
        body: { content: noteInput.trim() },
      });
      applyMutationPayload(res);
      setNoteInput('');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Impossible d'ajouter la note.");
    } finally {
      setAddingNote(false);
    }
  };

  const handleDeleteNote = async (noteId: number) => {
    if (!selectedStaff) return;
    setError(null);
    setSuccess(null);
    setDeletingNoteId(noteId);
    try {
      const res = await apiFetch<{
        staff: StaffDossierRecord[];
        roles: StaffRole[];
        message: string;
        detail?: StaffDossierDetailPayload | null;
      }>(`/api/admin/staff-dossiers/${selectedStaff.id}/notes/${noteId}`, {
        method: 'DELETE',
        token,
      });
      applyMutationPayload(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Impossible de supprimer la note.');
    } finally {
      setDeletingNoteId(null);
    }
  };

  const activeStaff = detail?.staff ?? selectedStaff;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <FolderKanban className="w-4 h-4 text-[#d97706]" />
            Dossiers du Staff ({staffList.length})
          </div>
          <p className="text-xs text-[#a1a1aa]">
            Consultez les informations, les notes tickets (0 à 5), l’activité et le suivi disciplinaire
            de chaque membre du staff.
          </p>
        </div>

        <button
          type="button"
          onClick={loadDossiers}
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

      {/* Team Performance Summary */}
      {staffList.length > 0 && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl border border-[#1f1f26] bg-[#0c0c0f] p-4 space-y-1">
            <p className="text-[11px] text-[#a1a1aa]">Tickets traités (équipe)</p>
            <p className="font-mono text-lg font-bold text-white tabular-nums">
              {teamSummary.totalTickets}
            </p>
            <p className="text-[10px] text-[#71717a]">
              Dont {teamSummary.totalClosed} clôturé{teamSummary.totalClosed > 1 ? 's' : ''}
            </p>
          </div>
          <div className="rounded-xl border border-[#1f1f26] bg-[#0c0c0f] p-4 space-y-1">
            <p className="text-[11px] text-[#a1a1aa]">Note moyenne équipe</p>
            <p className="font-mono text-lg font-bold text-[#d97706] tabular-nums">
              {teamSummary.avgTeamRating !== null ? `${teamSummary.avgTeamRating} / 5` : '—'}
            </p>
            <p className="text-[10px] text-[#71717a]">{teamSummary.totalRatings} avis joueurs</p>
          </div>
          <div className="rounded-xl border border-[#1f1f26] bg-[#0c0c0f] p-4 space-y-1">
            <p className="text-[11px] text-[#a1a1aa]">Temps de 1ère réponse</p>
            <p className="font-mono text-lg font-bold text-white tabular-nums">
              {formatResponseDuration(teamSummary.avgTeamResponse)}
            </p>
            <p className="text-[10px] text-[#71717a]">Moyenne sur tickets répondus</p>
          </div>
          <div className="rounded-xl border border-[#1f1f26] bg-[#0c0c0f] p-4 space-y-1">
            <p className="text-[11px] text-[#a1a1aa]">Activité (7 derniers jours)</p>
            <p className="font-mono text-lg font-bold text-emerald-400 tabular-nums">
              {teamSummary.tickets7d + teamSummary.actions7d}
            </p>
            <p className="text-[10px] text-[#71717a]">
              {teamSummary.tickets7d} tickets · {teamSummary.actions7d} actions
            </p>
          </div>
        </div>
      )}

      {/* Search, Sort & Filters */}
      <div className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-3.5 flex flex-col lg:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Rechercher un membre staff par nom, e-mail ou rôle..."
            className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] pl-9 pr-3 py-2 text-xs text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
          />
        </div>

        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="rounded-xl border border-[#1f1f26] bg-[#050507] px-3 py-2 text-xs text-white focus:border-amber-600 focus:outline-none cursor-pointer"
        >
          <option value="all">Tous les rôles</option>
          {roles
            .filter((r) => r.id !== 'membre')
            .map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
        </select>

        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as StaffSortMode)}
          className="rounded-xl border border-[#1f1f26] bg-[#050507] px-3 py-2 text-xs text-white focus:border-amber-600 focus:outline-none cursor-pointer"
        >
          <option value="role">Tri : Par grade</option>
          <option value="rating">Tri : Meilleure note (0–5)</option>
          <option value="tickets">Tri : Tickets traités</option>
          <option value="activity_7d">Tri : Activité (7 jours)</option>
          <option value="speed">Tri : Réponse la plus rapide</option>
        </select>

        <div className="flex items-center gap-1 rounded-xl border border-[#1f1f26] bg-[#050507] p-1 w-fit">
          {(
            [
              { id: 'all', label: 'Tous' },
              { id: 'rated', label: 'Notés' },
              { id: 'sanctioned', label: 'Sanctionnés' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                statusFilter === f.id
                  ? 'bg-amber-600 text-[#050507]'
                  : 'text-[#a1a1aa] hover:text-white'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Compact Staff List */}
      {loading && staffList.length === 0 ? (
        <div className="space-y-2">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-12 rounded-xl border border-[#1f1f26] bg-[#0c0c0f] animate-pulse"
            />
          ))}
        </div>
      ) : filteredStaff.length === 0 ? (
        <div className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-8 text-center text-xs text-[#a1a1aa]">
          Aucun membre staff trouvé pour ces filtres.
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] divide-y divide-[#1f1f26]">
          {filteredStaff.map((member, index) => {
            const isSelected = selectedId === member.id;
            return (
              <button
                key={member.id}
                type="button"
                onClick={() => handleSelectStaff(member.id)}
                className={`w-full text-left px-4 py-3 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                  isSelected ? 'bg-amber-600/10' : 'hover:bg-white/[0.02]'
                }`}
              >
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <span
                    className={`font-mono text-[11px] ${
                      sortBy !== 'role' && index < 3
                        ? 'font-bold text-[#d97706]'
                        : 'text-neutral-500'
                    }`}
                  >
                    {sortBy !== 'role' ? `Top #${index + 1}` : `#${member.id}`}
                  </span>
                  <span className="text-sm font-semibold text-white truncate">
                    <StyledRoleText text={member.name} html={member.role_name_html} />
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-md border border-zinc-700/80 bg-zinc-900/80 px-2 py-0.5 text-[10px] font-semibold text-white">
                    {member.is_founder && <Crown className="w-3 h-3 text-[#d97706]" />}
                    <StyledRoleText text={member.role_name} html={member.role_name_html} />
                  </span>
                  <span className="text-[11px] text-[#71717a] hidden md:inline tabular-nums">
                    {member.tickets_handled_count} tickets ·{' '}
                    {member.tickets_7d_count + member.actions_7d_count} act. (7j)
                    {member.avg_response_minutes !== null
                      ? ` · ~${formatResponseDuration(member.avg_response_minutes)}`
                      : ''}
                  </span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {member.average_rating !== null ? (
                    <span className="inline-flex items-center gap-1 rounded-md border border-amber-700/40 bg-amber-600/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#d97706]">
                      <Star className="w-3 h-3 fill-[#d97706]" />
                      {member.average_rating}/5 ({member.ratings_count})
                    </span>
                  ) : (
                    <span className="text-[11px] text-[#71717a] hidden sm:inline">
                      Aucune note
                    </span>
                  )}

                  {member.is_staff_suspended ? (
                    <span className="inline-flex items-center gap-1 rounded-md border border-rose-500/40 bg-rose-500/15 px-2 py-0.5 text-[10px] font-semibold text-rose-300">
                      <Ban className="w-3 h-3" />
                      Suspendu
                    </span>
                  ) : member.active_sanctions_count > 0 ? (
                    <span className="inline-flex items-center gap-1 rounded-md border border-orange-500/40 bg-orange-500/15 px-2 py-0.5 text-[10px] font-semibold text-orange-300">
                      <AlertTriangle className="w-3 h-3" />
                      {member.active_sanctions_count} sanct.
                    </span>
                  ) : null}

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

      {/* Bottom Selected Staff Dossier */}
      {activeStaff && (
        <div
          ref={detailRef}
          className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-5 sm:p-6 space-y-5"
        >
          {/* Dossier Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#1f1f26]">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-display text-lg font-bold text-white truncate">
                  Dossier Staff —{' '}
                  <StyledRoleText text={activeStaff.name} html={activeStaff.role_name_html} />
                </h3>
                <span className="inline-flex items-center gap-1 rounded-md border border-zinc-700/80 bg-zinc-900/80 px-2 py-0.5 text-[11px] font-semibold text-white">
                  {activeStaff.is_founder && <Crown className="w-3 h-3 text-[#d97706]" />}
                  <StyledRoleText text={activeStaff.role_name} html={activeStaff.role_name_html} />
                </span>
                {activeStaff.is_staff_suspended && (
                  <span className="inline-flex items-center gap-1 rounded-md border border-rose-500/40 bg-rose-500/15 px-2 py-0.5 text-[11px] font-semibold text-rose-300">
                    <Ban className="w-3 h-3" />
                    Accès suspendu
                  </span>
                )}
              </div>
              <p className="text-xs text-[#a1a1aa]">
                Staff #{activeStaff.id} · {activeStaff.email} · Membre depuis le{' '}
                {formatDate(activeStaff.created_at)}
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

          {/* 4 Summary Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl border border-[#1f1f26] bg-[#050507] p-3.5 space-y-1">
              <p className="text-[11px] text-[#a1a1aa]">Note tickets (0–5)</p>
              <p className="font-mono text-lg font-bold text-[#d97706] tabular-nums">
                {activeStaff.average_rating !== null ? `${activeStaff.average_rating} / 5` : '—'}
              </p>
              <p className="text-[10px] text-[#71717a]">{activeStaff.ratings_count} avis reçus</p>
            </div>
            <div className="rounded-xl border border-[#1f1f26] bg-[#050507] p-3.5 space-y-1">
              <p className="text-[11px] text-[#a1a1aa]">Tickets gérés</p>
              <p className="font-mono text-lg font-bold text-white tabular-nums">
                {activeStaff.tickets_handled_count}
              </p>
              <p className="text-[10px] text-[#71717a]">
                {activeStaff.tickets_closed_count} clôturé{activeStaff.tickets_closed_count > 1 ? 's' : ''} · {activeStaff.tickets_7d_count} (7j)
              </p>
            </div>
            <div className="rounded-xl border border-[#1f1f26] bg-[#050507] p-3.5 space-y-1">
              <p className="text-[11px] text-[#a1a1aa]">Réactivité &amp; actions</p>
              <p className="font-mono text-lg font-bold text-white tabular-nums">
                {formatResponseDuration(activeStaff.avg_response_minutes)}
              </p>
              <p className="text-[10px] text-[#71717a]">
                {activeStaff.actions_count} actions ({activeStaff.actions_7d_count} sur 7j)
              </p>
            </div>
            <div className="rounded-xl border border-[#1f1f26] bg-[#050507] p-3.5 space-y-1">
              <p className="text-[11px] text-[#a1a1aa]">Sanctions actives</p>
              <p
                className={`font-mono text-lg font-bold tabular-nums ${
                  activeStaff.active_sanctions_count > 0 ? 'text-rose-400' : 'text-emerald-400'
                }`}
              >
                {activeStaff.active_sanctions_count}
              </p>
              <p className="text-[10px] text-[#71717a]">
                {activeStaff.total_sanctions_count} au total
              </p>
            </div>
          </div>

          {/* Sub-tabs */}
          <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#1f1f26] bg-[#050507] p-1 w-fit">
            <button
              type="button"
              onClick={() => setDetailTab('info')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                detailTab === 'info'
                  ? 'bg-amber-600 text-[#050507]'
                  : 'text-[#a1a1aa] hover:text-white'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              Informations &amp; activité
            </button>
            <button
              type="button"
              onClick={() => setDetailTab('performance')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                detailTab === 'performance'
                  ? 'bg-amber-600 text-[#050507]'
                  : 'text-[#a1a1aa] hover:text-white'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              Performance
            </button>
            <button
              type="button"
              onClick={() => setDetailTab('ratings')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                detailTab === 'ratings'
                  ? 'bg-amber-600 text-[#050507]'
                  : 'text-[#a1a1aa] hover:text-white'
              }`}
            >
              <Star className="w-3.5 h-3.5" />
              Notes tickets ({activeStaff.ratings_count})
            </button>
            <button
              type="button"
              onClick={() => setDetailTab('sanctions')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                detailTab === 'sanctions'
                  ? 'bg-amber-600 text-[#050507]'
                  : activeStaff.active_sanctions_count > 0
                    ? 'text-rose-300 hover:text-rose-200'
                    : 'text-[#a1a1aa] hover:text-white'
              }`}
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              Sanctions staff ({activeStaff.active_sanctions_count})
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
              Notes internes ({activeStaff.notes_count})
            </button>
          </div>

          {/* Sub-tab 1: Informations & Activité */}
          {detailTab === 'info' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-[#1f1f26] bg-[#050507] p-4 text-xs">
                <div>
                  <span className="text-[#a1a1aa]">Spécialité :</span>{' '}
                  <span className="text-white font-medium">
                    {activeStaff.specialty || 'Non précisée'}
                  </span>
                </div>
                <div>
                  <span className="text-[#a1a1aa]">Affichage page Équipe :</span>{' '}
                  <span className="text-white font-medium">
                    {activeStaff.show_on_team ? 'Visible publiquement' : 'Masqué'}
                  </span>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-white">
                  Dernières actions enregistrées ({detail?.recent_logs?.length ?? 0})
                </p>
                {loadingDetail ? (
                  <p className="text-xs text-[#71717a]">Chargement du dossier...</p>
                ) : !detail?.recent_logs?.length ? (
                  <p className="text-xs text-[#71717a]">Aucune action enregistrée pour le moment.</p>
                ) : (
                  <div className="overflow-hidden rounded-xl border border-[#1f1f26] bg-[#050507] divide-y divide-[#1f1f26] max-h-72 overflow-y-auto">
                    {detail.recent_logs.map((log) => (
                      <div
                        key={log.id}
                        className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <p className="text-white font-medium">{log.action}</p>
                          {log.details && <p className="text-[11px] text-[#a1a1aa]">{log.details}</p>}
                        </div>
                        <span className="text-[11px] text-[#71717a] tabular-nums shrink-0">
                          {formatDate(log.created_at)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Sub-tab 2: Staff Performance Analytics */}
          {detailTab === 'performance' && (() => {
            const closureRate =
              activeStaff.tickets_handled_count > 0
                ? Math.round((activeStaff.tickets_closed_count / activeStaff.tickets_handled_count) * 100)
                : 0;
            const satisfactionRate =
              activeStaff.ratings_count > 0
                ? Math.round((activeStaff.positive_ratings_count / activeStaff.ratings_count) * 100)
                : null;
            const ratingsList = detail?.ratings ?? [];
            const starCounts = [5, 4, 3, 2, 1, 0].map((star) => {
              const count = ratingsList.filter((r) => r.rating === star).length;
              const pct =
                ratingsList.length > 0 ? Math.round((count / ratingsList.length) * 100) : 0;
              return { star, count, pct };
            });

            let statusBadge = {
              label: 'Activité en démarrage',
              tone: 'border-zinc-700 bg-zinc-900 text-zinc-300',
              summary: 'Pas encore assez d’avis ou de tickets clôturés pour évaluer la tendance.',
            };
            if (activeStaff.is_staff_suspended || activeStaff.active_sanctions_count > 0) {
              statusBadge = {
                label: 'Sous surveillance disciplinaire',
                tone: 'border-rose-500/40 bg-rose-500/15 text-rose-300',
                summary: `${activeStaff.active_sanctions_count} sanction(s) active(s) sur ce dossier. Vérifiez l’onglet Sanctions staff.`,
              };
            } else if (
              activeStaff.average_rating !== null &&
              activeStaff.average_rating >= 4.2 &&
              activeStaff.tickets_handled_count >= 1
            ) {
              statusBadge = {
                label: 'Performance excellente',
                tone: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
                summary: `Très apprécié des joueurs (${activeStaff.average_rating}/5) avec un taux de clôture de ${closureRate}% et aucune sanction active.`,
              };
            } else if (
              activeStaff.average_rating !== null &&
              activeStaff.average_rating < 3
            ) {
              statusBadge = {
                label: 'Qualité support à améliorer',
                tone: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
                summary: `La note moyenne (${activeStaff.average_rating}/5) est en dessous du seuil recommandé (3/5). Un suivi est conseillé.`,
              };
            } else if (activeStaff.tickets_handled_count > 0 || activeStaff.actions_count > 0) {
              statusBadge = {
                label: 'Performance régulière',
                tone: 'border-amber-700/40 bg-amber-600/15 text-[#d97706]',
                summary: `${activeStaff.tickets_7d_count} ticket(s) et ${activeStaff.actions_7d_count} action(s) sur les 7 derniers jours.`,
              };
            }

            return (
              <div className="space-y-4">
                <div className="rounded-xl border border-[#1f1f26] bg-[#050507] p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <TrendingUp className="w-4 h-4 text-[#d97706]" />
                      <span className="text-xs font-semibold text-white">
                        Bilan de performance — {activeStaff.name}
                      </span>
                    </div>
                    <p className="text-xs text-[#a1a1aa]">{statusBadge.summary}</p>
                  </div>
                  <span
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${statusBadge.tone}`}
                  >
                    {statusBadge.label}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="rounded-xl border border-[#1f1f26] bg-[#050507] p-3.5 space-y-1.5">
                    <p className="text-[11px] text-[#a1a1aa]">Taux de clôture tickets</p>
                    <p className="font-mono text-base font-bold text-white tabular-nums">
                      {closureRate}%
                    </p>
                    <div className="h-1.5 rounded-full bg-[#121216] overflow-hidden">
                      <div
                        className="h-full bg-amber-600 rounded-full transition-all"
                        style={{ width: `${closureRate}%` }}
                      />
                    </div>
                    <p className="text-[10px] text-[#71717a]">
                      {activeStaff.tickets_closed_count} clôturé(s) sur {activeStaff.tickets_handled_count}
                    </p>
                  </div>

                  <div className="rounded-xl border border-[#1f1f26] bg-[#050507] p-3.5 space-y-1.5">
                    <p className="text-[11px] text-[#a1a1aa]">Satisfaction (4–5 ★)</p>
                    <p className="font-mono text-base font-bold text-emerald-400 tabular-nums">
                      {satisfactionRate !== null ? `${satisfactionRate}%` : '—'}
                    </p>
                    <div className="h-1.5 rounded-full bg-[#121216] overflow-hidden">
                      <div
                        className="h-full bg-emerald-500 rounded-full transition-all"
                        style={{ width: `${satisfactionRate ?? 0}%` }}
                      />
                    </div>
                    <p className="text-[10px] text-[#71717a]">
                      {activeStaff.positive_ratings_count} avis positif(s) / {activeStaff.ratings_count}
                    </p>
                  </div>

                  <div className="rounded-xl border border-[#1f1f26] bg-[#050507] p-3.5 space-y-1">
                    <p className="text-[11px] text-[#a1a1aa] flex items-center gap-1">
                      <Clock className="w-3 h-3 text-[#d97706]" />
                      Vitesse de 1ère réponse
                    </p>
                    <p className="font-mono text-base font-bold text-white tabular-nums">
                      {formatResponseDuration(activeStaff.avg_response_minutes)}
                    </p>
                    <p className="text-[10px] text-[#71717a]">
                      Moy. équipe : {formatResponseDuration(teamSummary.avgTeamResponse)}
                    </p>
                  </div>

                  <div className="rounded-xl border border-[#1f1f26] bg-[#050507] p-3.5 space-y-1">
                    <p className="text-[11px] text-[#a1a1aa]">Volume support &amp; 7 jours</p>
                    <p className="font-mono text-base font-bold text-white tabular-nums">
                      {activeStaff.messages_sent_count} rép.
                    </p>
                    <p className="text-[10px] text-[#71717a]">
                      7j : {activeStaff.tickets_7d_count} tickets · {activeStaff.actions_7d_count} actions
                    </p>
                  </div>
                </div>

                <div className="rounded-xl border border-[#1f1f26] bg-[#050507] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-white">
                      Répartition des notes reçues (0 à 5 étoiles)
                    </p>
                    <span className="text-[11px] text-[#a1a1aa] tabular-nums">
                      {activeStaff.ratings_count} avis au total
                    </span>
                  </div>
                  {loadingDetail ? (
                    <p className="text-xs text-[#71717a]">Chargement des statistiques...</p>
                  ) : ratingsList.length === 0 ? (
                    <p className="text-xs text-[#71717a]">
                      Aucune évaluation reçue pour le moment.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {starCounts.map((row) => (
                        <div key={row.star} className="flex items-center gap-3 text-xs">
                          <span className="w-10 font-mono text-[#e4e4e7] tabular-nums shrink-0">
                            {row.star} ★
                          </span>
                          <div className="flex-1 h-2 rounded-full bg-[#121216] overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all ${
                                row.star >= 4
                                  ? 'bg-emerald-500'
                                  : row.star >= 2
                                    ? 'bg-amber-600'
                                    : 'bg-rose-500'
                              }`}
                              style={{ width: `${row.pct}%` }}
                            />
                          </div>
                          <span className="w-16 text-right font-mono text-[11px] text-[#a1a1aa] tabular-nums shrink-0">
                            {row.count} ({row.pct}%)
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          {/* Sub-tab 3: Ticket Ratings (0-5) */}
          {detailTab === 'ratings' && (
            <div className="space-y-3">
              {loadingDetail ? (
                <p className="text-xs text-[#71717a]">Chargement des notes...</p>
              ) : !detail?.ratings?.length ? (
                <p className="text-xs text-[#71717a]">
                  Ce membre du staff n’a pas encore reçu d’évaluation sur ses tickets.
                </p>
              ) : (
                <div className="overflow-hidden rounded-xl border border-[#1f1f26] bg-[#050507] divide-y divide-[#1f1f26]">
                  {detail.ratings.map((r) => (
                    <div key={r.id} className="p-3.5 space-y-1.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-semibold text-[#d97706]">
                            Ticket #{r.ticket_id}
                          </span>
                          <span className="text-white font-semibold">
                            {r.ticket_subject || r.ticket_category || 'Support'}
                          </span>
                          <span className="text-[#a1a1aa]">par {r.player_pseudo}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="inline-flex items-center gap-1 rounded-md border border-amber-700/45 bg-amber-600/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#d97706]">
                            <Star className="w-3 h-3 fill-[#d97706]" />
                            {r.rating}/5
                          </span>
                          <span className="text-[11px] text-[#71717a] tabular-nums">
                            {formatDate(r.created_at)}
                          </span>
                        </div>
                      </div>
                      {r.comment && (
                        <p className="text-xs text-[#e4e4e7] whitespace-pre-line leading-relaxed">
                          « {r.comment} »
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Sub-tab 3: Staff Sanctions */}
          {detailTab === 'sanctions' && (
            <div className="space-y-4">
              {canSanction && activeStaff.id === currentAdminId && (
                <div className="rounded-xl border border-amber-700/35 bg-amber-600/10 px-4 py-3 text-xs text-amber-200">
                  Vous consultez votre propre dossier : il n’est pas possible de vous sanctionner
                  vous-même. Sélectionnez un autre membre du staff (ou créez un compte dans{' '}
                  <strong>Groupes &amp; Staff</strong>) pour appliquer une sanction.
                </div>
              )}
              {canSanction && activeStaff.id !== currentAdminId && (
                <form
                  onSubmit={handleAddSanction}
                  className="rounded-xl border border-[#1f1f26] bg-[#050507] p-4 space-y-3"
                >
                  <p className="text-xs font-semibold text-white">
                    Appliquer une sanction staff à {activeStaff.name}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="space-y-1">
                      <label className="block text-[11px] font-medium text-[#a1a1aa]">
                        Type de sanction
                      </label>
                      <select
                        value={sanctionType}
                        onChange={(e) => setSanctionType(e.target.value as StaffSanctionType)}
                        className="w-full rounded-xl border border-[#1f1f26] bg-[#0c0c0f] px-3 py-2 text-xs text-white focus:border-amber-600 focus:outline-none cursor-pointer"
                      >
                        <option value="Avertissement">Avertissement staff</option>
                        <option value="Blâme">Blâme officiel</option>
                        <option value="Rétrogradation">Rétrogradation de rôle</option>
                        <option value="Suspension">Suspension d’accès staff</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="block text-[11px] font-medium text-[#a1a1aa]">
                        Gravité
                      </label>
                      <select
                        value={sanctionSeverity}
                        onChange={(e) =>
                          setSanctionSeverity(e.target.value as 'Mineur' | 'Modéré' | 'Grave')
                        }
                        className="w-full rounded-xl border border-[#1f1f26] bg-[#0c0c0f] px-3 py-2 text-xs text-white focus:border-amber-600 focus:outline-none cursor-pointer"
                      >
                        <option value="Mineur">Mineur</option>
                        <option value="Modéré">Modéré</option>
                        <option value="Grave">Grave</option>
                      </select>
                    </div>

                    {sanctionType === 'Suspension' ? (
                      <div className="space-y-1">
                        <label className="block text-[11px] font-medium text-[#a1a1aa]">
                          Durée suspension
                        </label>
                        <select
                          value={sanctionDuration}
                          onChange={(e) =>
                            setSanctionDuration(
                              e.target.value as '24h' | '3d' | '7d' | '14d' | '30d' | 'permanent'
                            )
                          }
                          className="w-full rounded-xl border border-[#1f1f26] bg-[#0c0c0f] px-3 py-2 text-xs text-white focus:border-amber-600 focus:outline-none cursor-pointer"
                        >
                          <option value="24h">24 heures</option>
                          <option value="3d">3 jours</option>
                          <option value="7d">7 jours</option>
                          <option value="14d">14 jours</option>
                          <option value="30d">30 jours</option>
                          <option value="permanent">Permanente</option>
                        </select>
                      </div>
                    ) : sanctionType === 'Rétrogradation' ? (
                      <div className="space-y-1">
                        <label className="block text-[11px] font-medium text-[#a1a1aa]">
                          Nouveau rôle attribué
                        </label>
                        <select
                          value={demoteRoleId}
                          onChange={(e) => setDemoteRoleId(e.target.value)}
                          className="w-full rounded-xl border border-[#1f1f26] bg-[#0c0c0f] px-3 py-2 text-xs text-white focus:border-amber-600 focus:outline-none cursor-pointer"
                        >
                          {roles
                            .filter((r) => !r.is_founder)
                            .map((r) => (
                              <option key={r.id} value={r.id}>
                                {r.name}
                              </option>
                            ))}
                        </select>
                      </div>
                    ) : (
                      <div className="hidden sm:block" />
                    )}
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[11px] font-medium text-[#a1a1aa]">
                      Motif détaillé *
                    </label>
                    <input
                      type="text"
                      required
                      minLength={3}
                      maxLength={1000}
                      value={sanctionReason}
                      onChange={(e) => setSanctionReason(e.target.value)}
                      placeholder="Ex : Abus de permissions, inactivité prolongée, manque de respect en ticket..."
                      className="w-full rounded-xl border border-[#1f1f26] bg-[#0c0c0f] px-3 py-2 text-xs text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                    />
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={submittingSanction || sanctionReason.trim().length < 3}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/15 hover:bg-rose-500/25 px-4 py-2 text-xs font-semibold text-rose-200 disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      <ShieldAlert className="w-3.5 h-3.5" />
                      {submittingSanction ? 'Application...' : 'Appliquer la sanction'}
                    </button>
                  </div>
                </form>
              )}

              <div className="space-y-2">
                <p className="text-xs font-semibold text-white">
                  Historique des sanctions ({detail?.sanctions?.length ?? 0})
                </p>
                {loadingDetail ? (
                  <p className="text-xs text-[#71717a]">Chargement des sanctions...</p>
                ) : !detail?.sanctions?.length ? (
                  <p className="text-xs text-[#71717a]">
                    Aucune sanction enregistrée sur ce dossier staff.
                  </p>
                ) : (
                  <div className="overflow-hidden rounded-xl border border-[#1f1f26] bg-[#050507] divide-y divide-[#1f1f26]">
                    {detail.sanctions.map((s) => (
                      <div key={s.id} className="p-3.5 space-y-2 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${
                                s.type === 'Suspension' || s.type === 'Rétrogradation'
                                  ? 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                                  : 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                              }`}
                            >
                              {s.type}
                              {s.duration_label ? ` (${s.duration_label})` : ''}
                            </span>
                            <span className="rounded-md border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[10px] font-semibold text-zinc-300">
                              {s.severity}
                            </span>
                            <span
                              className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${
                                s.is_active
                                  ? 'border-orange-500/35 bg-orange-500/10 text-orange-300'
                                  : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                              }`}
                            >
                              {s.is_active ? 'Active' : 'Levée / Résolue'}
                            </span>
                          </div>
                          <span className="text-[11px] text-[#71717a] tabular-nums">
                            {formatDate(s.created_at)}
                          </span>
                        </div>

                        <p className="text-white leading-relaxed whitespace-pre-line">{s.reason}</p>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <span className="text-[11px] text-[#71717a]">
                            Par {s.issued_by_name}
                            {s.expires_at ? ` · Expire le ${formatDate(s.expires_at)}` : ''}
                            {!s.is_active && s.resolved_by_name
                              ? ` · Levée par ${s.resolved_by_name}`
                              : ''}
                          </span>
                          {canSanction && (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={updatingSanctionId === s.id}
                                onClick={() => handleToggleSanction(s.id, s.is_active)}
                                className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-[#121216] px-2.5 py-1 text-[11px] text-[#e4e4e7] hover:border-zinc-700 cursor-pointer"
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                {s.is_active ? 'Lever / résoudre' : 'Réactiver'}
                              </button>
                              <button
                                type="button"
                                disabled={updatingSanctionId === s.id}
                                onClick={() => handleDeleteSanction(s.id)}
                                className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-1 text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                                title="Supprimer la sanction"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Sub-tab 4: Internal Leadership Notes */}
          {detailTab === 'notes' && (
            <div className="space-y-4">
              {canSanction && (
                <form onSubmit={handleAddNote} className="space-y-2.5">
                  <textarea
                    rows={3}
                    required
                    minLength={3}
                    maxLength={2000}
                    value={noteInput}
                    onChange={(e) => setNoteInput(e.target.value)}
                    placeholder="Observation confidentielle sur le suivi de ce membre staff..."
                    className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3 py-2 text-xs text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                  />
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={addingNote || noteInput.trim().length < 3}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 px-4 py-2 text-xs font-semibold text-[#050507] disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      <StickyNote className="w-3.5 h-3.5" />
                      {addingNote ? 'Ajout...' : 'Ajouter la note'}
                    </button>
                  </div>
                </form>
              )}

              {loadingDetail ? (
                <p className="text-xs text-[#71717a]">Chargement des notes...</p>
              ) : !detail?.notes?.length ? (
                <p className="text-xs text-[#71717a]">Aucune note interne enregistrée.</p>
              ) : (
                <div className="overflow-hidden rounded-xl border border-[#1f1f26] bg-[#050507] divide-y divide-[#1f1f26]">
                  {detail.notes.map((n) => (
                    <div key={n.id} className="p-3.5 flex items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#a1a1aa]">
                          <span className="font-semibold text-[#d97706]">{n.author_name}</span>
                          <span>·</span>
                          <span>{formatDate(n.created_at)}</span>
                        </div>
                        <p className="text-xs text-white whitespace-pre-line leading-relaxed">
                          {n.content}
                        </p>
                      </div>
                      {canSanction && (
                        <button
                          type="button"
                          disabled={deletingNoteId === n.id}
                          onClick={() => handleDeleteNote(n.id)}
                          className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-1.5 text-rose-300 hover:bg-rose-500/20 shrink-0 cursor-pointer"
                          title="Supprimer cette note"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
