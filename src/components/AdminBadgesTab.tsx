import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Edit3,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import {
  BADGE_COLOR_META,
  BADGE_ICON_OPTIONS,
  BADGE_MODE_META,
  BadgeIcon,
  formatBadgeAwardSource,
} from './BadgeVisual';
import { StyledRoleText } from './StyledRoleText';
import type {
  AdminBadgeHolderItem,
  AdminPlayerRecord,
  AdminPlayersPayload,
  BadgeAttributionMode,
  BadgeColorKey,
  BadgeDefinition,
  BadgeIconKey,
} from '../types';

interface AdminBadgesTabProps {
  token: string;
  canConfigure: boolean;
  onSummaryChanged?: () => void;
}

function getTodayIsoDate(offsetDays = 0) {
  const d = new Date(Date.now() + offsetDays * 86400000);
  return d.toISOString().slice(0, 10);
}

function formatDate(dateStr?: string | null) {
  if (!dateStr) return '';
  const parsed = new Date(dateStr.replace(' ', 'T') + (dateStr.includes('T') ? '' : 'Z'));
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function AdminBadgesTab({ token, canConfigure, onSummaryChanged }: AdminBadgesTabProps) {
  const [badges, setBadges] = useState<BadgeDefinition[]>([]);
  const [players, setPlayers] = useState<AdminPlayerRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Create / Edit form state
  const [editingBadgeId, setEditingBadgeId] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [icon, setIcon] = useState<BadgeIconKey>('sparkles');
  const [color, setColor] = useState<BadgeColorKey>('amber');
  const [attributionMode, setAttributionMode] = useState<BadgeAttributionMode>('claimable');
  const [ruleRefDate, setRuleRefDate] = useState<string>(() => getTodayIsoDate(0));
  const [ruleEndDate, setRuleEndDate] = useState<string>(() => getTodayIsoDate(14));
  const [isActive, setIsActive] = useState(true);
  const [autoApplyNow, setAutoApplyNow] = useState(true);
  const [saving, setSaving] = useState(false);

  // Holders & Manual award panel state
  const [selectedBadgeId, setSelectedBadgeId] = useState<number | null>(null);
  const [holders, setHolders] = useState<AdminBadgeHolderItem[]>([]);
  const [loadingHolders, setLoadingHolders] = useState(false);
  const [playerSearch, setPlayerSearch] = useState('');
  const [grantUserId, setGrantUserId] = useState<number | ''>('');
  const [grantNote, setGrantNote] = useState('');
  const [granting, setGranting] = useState(false);
  const [revokingUserId, setRevokingUserId] = useState<number | null>(null);
  const [syncingBadgeId, setSyncingBadgeId] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const loadBadgesAndPlayers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [badgesRes, playersRes] = await Promise.all([
        apiFetch<{ badges: BadgeDefinition[] }>('/api/admin/badges', { token }),
        apiFetch<AdminPlayersPayload>('/api/admin/players', { token }).catch(() => ({
          players: [],
          groups: [],
        })),
      ]);
      const list = badgesRes.badges || [];
      setBadges(list);
      setPlayers(playersRes.players || []);
      setSelectedBadgeId((prev) => {
        if (prev && list.some((b) => b.id === prev)) return prev;
        return list.length > 0 ? list[0].id : null;
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Erreur lors du chargement des badges.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  const loadHolders = useCallback(
    async (badgeId: number) => {
      setLoadingHolders(true);
      try {
        const res = await apiFetch<{ badge: BadgeDefinition; holders: AdminBadgeHolderItem[] }>(
          `/api/admin/badges/${badgeId}/holders`,
          { token }
        );
        setHolders(res.holders || []);
      } catch (err) {
        setError(
          err instanceof ApiError ? err.message : 'Impossible de charger les titulaires du badge.'
        );
      } finally {
        setLoadingHolders(false);
      }
    },
    [token]
  );

  useEffect(() => {
    loadBadgesAndPlayers();
  }, [loadBadgesAndPlayers]);

  useEffect(() => {
    if (selectedBadgeId) {
      loadHolders(selectedBadgeId);
    } else {
      setHolders([]);
    }
  }, [selectedBadgeId, loadHolders]);

  const selectedBadge = useMemo(
    () => badges.find((b) => b.id === selectedBadgeId) || null,
    [badges, selectedBadgeId]
  );

  const holderIdsSet = useMemo(() => new Set(holders.map((h) => h.user_id)), [holders]);

  const eligibleManualCandidates = useMemo(() => {
    const q = playerSearch.trim().toLowerCase();
    return players
      .filter((p) => !holderIdsSet.has(p.id))
      .filter((p) => {
        if (!q) return true;
        return p.pseudo.toLowerCase().includes(q) || p.email.toLowerCase().includes(q);
      });
  }, [players, holderIdsSet, playerSearch]);

  useEffect(() => {
    if (
      grantUserId === '' ||
      !eligibleManualCandidates.some((c) => c.id === Number(grantUserId))
    ) {
      setGrantUserId(eligibleManualCandidates.length > 0 ? eligibleManualCandidates[0].id : '');
    }
  }, [eligibleManualCandidates, grantUserId]);

  const resetForm = () => {
    setEditingBadgeId(null);
    setName('');
    setDescription('');
    setIcon('sparkles');
    setColor('amber');
    setAttributionMode('claimable');
    setRuleRefDate(getTodayIsoDate(0));
    setRuleEndDate(getTodayIsoDate(14));
    setIsActive(true);
    setAutoApplyNow(true);
  };

  const applyPreset = (
    preset: 'early_weeks' | 'event_halloween' | 'event_noel' | 'manual_staff'
  ) => {
    setEditingBadgeId(null);
    setError(null);
    setSuccess(null);
    if (preset === 'early_weeks') {
      setName('Pionnier des Premières Semaines');
      setDescription(
        'Badge exclusif des 2 premières semaines de Nocturna.'
      );
      setIcon('sparkles');
      setColor('amber');
      setAttributionMode('claimable');
      setRuleRefDate(getTodayIsoDate(0));
      setRuleEndDate(getTodayIsoDate(14));
      setIsActive(true);
    } else if (preset === 'event_halloween') {
      setName('Événement Halloween');
      setDescription(
        'Badge limité de l’événement Halloween, disponible jusqu’à la date limite fixée.'
      );
      setIcon('flame');
      setColor('amber');
      setAttributionMode('claimable');
      setRuleRefDate(getTodayIsoDate(0));
      setRuleEndDate(getTodayIsoDate(14));
      setIsActive(true);
    } else if (preset === 'event_noel') {
      setName('Événement Noël');
      setDescription(
        'Badge festif de fin d’année, disponible pendant la période de Noël.'
      );
      setIcon('star');
      setColor('emerald');
      setAttributionMode('claimable');
      setRuleRefDate(getTodayIsoDate(0));
      setRuleEndDate(getTodayIsoDate(14));
      setIsActive(true);
    } else {
      setName('Distinction Spéciale');
      setDescription('Récompense décernée manuellement par un membre du staff.');
      setIcon('crown');
      setColor('violet');
      setAttributionMode('manual');
      setRuleRefDate('');
      setRuleEndDate('');
      setIsActive(true);
    }
  };

  const startEdit = (badge: BadgeDefinition) => {
    setEditingBadgeId(badge.id);
    setName(badge.name);
    setDescription(badge.description);
    setIcon(badge.icon);
    setColor(badge.color);
    setAttributionMode(badge.attribution_mode);
    if (badge.attribution_mode === 'manual') {
      setRuleRefDate('');
      setRuleEndDate('');
    } else {
      setRuleRefDate(badge.rule_ref_date || '');
      setRuleEndDate(badge.rule_end_date || badge.rule_ref_date || getTodayIsoDate(14));
    }
    setIsActive(badge.is_active);
    setAutoApplyNow(false);
    setError(null);
    setSuccess(null);
  };

  const handleSaveBadge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canConfigure) return;
    setError(null);
    setSuccess(null);
    setSaving(true);

    const payload = {
      name: name.trim(),
      description: description.trim(),
      icon,
      color,
      attribution_mode: attributionMode,
      rule_type: attributionMode === 'manual' ? 'manual' : 'event_claim_window',
      rule_value: 0,
      rule_ref_date: attributionMode === 'manual' ? '' : ruleRefDate.trim(),
      rule_end_date: attributionMode === 'manual' ? '' : ruleEndDate.trim(),
      is_active: isActive,
      auto_apply_now: attributionMode === 'automatic' ? autoApplyNow : false,
    };

    try {
      if (editingBadgeId) {
        const res = await apiFetch<{ message: string; badges: BadgeDefinition[] }>(
          `/api/admin/badges/${editingBadgeId}`,
          {
            method: 'PATCH',
            token,
            body: payload,
          }
        );
        setBadges(res.badges || []);
        setSuccess(res.message);
        resetForm();
      } else {
        const res = await apiFetch<{ message: string; badges: BadgeDefinition[] }>(
          '/api/admin/badges',
          {
            method: 'POST',
            token,
            body: payload,
          }
        );
        const list = res.badges || [];
        setBadges(list);
        if (list.length > 0) {
          setSelectedBadgeId(list[list.length - 1].id);
        }
        setSuccess(res.message);
        resetForm();
      }
      onSummaryChanged?.();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Erreur lors de l’enregistrement du badge.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (badge: BadgeDefinition) => {
    if (!canConfigure) return;
    setError(null);
    setSuccess(null);
    try {
      const res = await apiFetch<{ message: string; badges: BadgeDefinition[] }>(
        `/api/admin/badges/${badge.id}`,
        {
          method: 'PATCH',
          token,
          body: { is_active: !badge.is_active },
        }
      );
      setBadges(res.badges || []);
      setSuccess(res.message);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Impossible de changer le statut du badge.');
    }
  };

  const handleSyncAuto = async (badgeId: number) => {
    if (!canConfigure) return;
    setError(null);
    setSuccess(null);
    setSyncingBadgeId(badgeId);
    try {
      const res = await apiFetch<{
        message: string;
        badges: BadgeDefinition[];
        holders?: AdminBadgeHolderItem[];
      }>(`/api/admin/badges/${badgeId}/sync-auto`, {
        method: 'POST',
        token,
      });
      setBadges(res.badges || []);
      if (selectedBadgeId === badgeId && res.holders) {
        setHolders(res.holders);
      }
      setSuccess(res.message);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Erreur lors de la synchronisation automatique.'
      );
    } finally {
      setSyncingBadgeId(null);
    }
  };

  const handleDeleteBadge = async (badgeId: number) => {
    if (!canConfigure) return;
    setError(null);
    setSuccess(null);
    setDeletingId(badgeId);
    try {
      const res = await apiFetch<{ message: string; badges: BadgeDefinition[] }>(
        `/api/admin/badges/${badgeId}`,
        {
          method: 'DELETE',
          token,
        }
      );
      const list = res.badges || [];
      setBadges(list);
      setConfirmDeleteId(null);
      if (editingBadgeId === badgeId) resetForm();
      if (selectedBadgeId === badgeId) {
        setSelectedBadgeId(list.length > 0 ? list[0].id : null);
      }
      setSuccess(res.message);
      onSummaryChanged?.();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Impossible de supprimer ce badge.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleGrantManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBadge || !grantUserId) return;
    setError(null);
    setSuccess(null);
    setGranting(true);
    try {
      const res = await apiFetch<{
        message: string;
        badges: BadgeDefinition[];
        holders: AdminBadgeHolderItem[];
      }>(`/api/admin/players/${grantUserId}/badges`, {
        method: 'POST',
        token,
        body: {
          badge_id: selectedBadge.id,
          note: grantNote.trim(),
        },
      });
      setBadges(res.badges || []);
      setHolders(res.holders || []);
      setGrantNote('');
      setSuccess(res.message);
      onSummaryChanged?.();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Impossible d’attribuer ce badge.');
    } finally {
      setGranting(false);
    }
  };

  const handleRevokeHolder = async (userId: number) => {
    if (!selectedBadge) return;
    setError(null);
    setSuccess(null);
    setRevokingUserId(userId);
    try {
      const res = await apiFetch<{
        message: string;
        badges: BadgeDefinition[];
        holders: AdminBadgeHolderItem[];
      }>(`/api/admin/players/${userId}/badges/${selectedBadge.id}`, {
        method: 'DELETE',
        token,
      });
      setBadges(res.badges || []);
      setHolders(res.holders || []);
      setSuccess(res.message);
      onSummaryChanged?.();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Impossible de retirer ce badge.');
    } finally {
      setRevokingUserId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-white flex items-center gap-2">
            <Award className="w-5 h-5 text-[#d97706]" />
            Gestion des Badges &amp; Règles d’obtention
          </h2>
          <p className="text-xs text-[#a1a1aa] mt-1">
            Créez vos badges par date limite (1res semaines, Halloween, Noël, événements…) ou
            attribuez-les manuellement depuis le staff.
          </p>
        </div>
        <button
          type="button"
          onClick={loadBadgesAndPlayers}
          className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-[#121216] px-3.5 py-2 text-xs font-medium text-[#e4e4e7] hover:border-zinc-700 hover:text-white transition-colors cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Actualiser
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          {error}
        </div>
      )}
      {success && (
        <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200">
          {success}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Configured Badges + Create/Edit Builder */}
        <div className="lg:col-span-7 space-y-5">
          {canConfigure && (
            <form
              onSubmit={handleSaveBadge}
              className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-5 sm:p-6 space-y-5"
            >
              <div className="flex items-center justify-between gap-3 border-b border-[#1f1f26] pb-3">
                <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
                  {editingBadgeId ? (
                    <>
                      <Edit3 className="w-4 h-4 text-[#d97706]" />
                      Modifier le badge
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4 text-[#d97706]" />
                      Créer un nouveau badge
                    </>
                  )}
                </h3>
                {editingBadgeId && (
                  <button
                    type="button"
                    onClick={resetForm}
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-[#121216] px-2.5 py-1 text-[11px] font-medium text-[#a1a1aa] hover:text-white cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                    Annuler
                  </button>
                )}
              </div>

              {!editingBadgeId && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] text-[#71717a]">Modèles rapides :</span>
                  <button
                    type="button"
                    onClick={() => applyPreset('early_weeks')}
                    className="rounded-lg border border-[#1f1f26] bg-[#050507] hover:border-amber-600/50 px-2.5 py-1 text-[11px] font-medium text-[#e4e4e7] cursor-pointer transition-colors"
                  >
                    Premières semaines (14 j)
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPreset('event_halloween')}
                    className="rounded-lg border border-[#1f1f26] bg-[#050507] hover:border-amber-600/50 px-2.5 py-1 text-[11px] font-medium text-[#e4e4e7] cursor-pointer transition-colors"
                  >
                    Halloween
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPreset('event_noel')}
                    className="rounded-lg border border-[#1f1f26] bg-[#050507] hover:border-amber-600/50 px-2.5 py-1 text-[11px] font-medium text-[#e4e4e7] cursor-pointer transition-colors"
                  >
                    Noël
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPreset('manual_staff')}
                    className="rounded-lg border border-[#1f1f26] bg-[#050507] hover:border-amber-600/50 px-2.5 py-1 text-[11px] font-medium text-[#e4e4e7] cursor-pointer transition-colors"
                  >
                    Manuel Staff
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-medium text-[#a1a1aa]">
                    Nom du badge *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={64}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ex : Halloween, Noël, 1res semaines..."
                    className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3 py-2 text-xs text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[11px] font-medium text-[#a1a1aa]">
                    Mode d’attribution *
                  </label>
                  <select
                    value={attributionMode}
                    onChange={(e) => setAttributionMode(e.target.value as BadgeAttributionMode)}
                    className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3 py-2 text-xs text-white focus:border-amber-600 focus:outline-none cursor-pointer"
                  >
                    <option value="claimable">Réclamable par le joueur (date limite)</option>
                    <option value="automatic">Automatique (jusqu’à la date limite)</option>
                    <option value="manual">Manuel uniquement (donné par le staff)</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-[11px] font-medium text-[#a1a1aa]">
                  Description affichée aux joueurs
                </label>
                <textarea
                  rows={2}
                  maxLength={320}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Expliquez comment obtenir ce badge ou ce qu’il récompense..."
                  className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3 py-2 text-xs text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-medium text-[#a1a1aa]">Icône</label>
                  <div className="grid grid-cols-5 gap-1.5">
                    {BADGE_ICON_OPTIONS.map((opt) => {
                      const active = icon === opt.key;
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => setIcon(opt.key)}
                          title={opt.label}
                          className={`flex items-center justify-center rounded-xl border py-2 transition-colors cursor-pointer ${
                            active
                              ? 'border-amber-500 bg-amber-500/15 text-amber-300'
                              : 'border-[#1f1f26] bg-[#050507] text-[#a1a1aa] hover:text-white'
                          }`}
                        >
                          <BadgeIcon icon={opt.key} className="w-4 h-4" />
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[11px] font-medium text-[#a1a1aa]">Couleur</label>
                  <div className="grid grid-cols-5 gap-1.5">
                    {(Object.keys(BADGE_COLOR_META) as BadgeColorKey[]).map((colKey) => {
                      const meta = BADGE_COLOR_META[colKey];
                      const active = color === colKey;
                      return (
                        <button
                          key={colKey}
                          type="button"
                          onClick={() => setColor(colKey)}
                          title={meta.label}
                          className={`flex flex-col items-center justify-center gap-1 rounded-xl border py-2 text-[10px] font-medium transition-colors cursor-pointer ${
                            active
                              ? 'border-amber-500 bg-[#121216] text-white'
                              : 'border-[#1f1f26] bg-[#050507] text-[#a1a1aa] hover:text-white'
                          }`}
                        >
                          <span className={`w-3 h-3 rounded-full ${meta.swatchClass}`} />
                          <span>{meta.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {attributionMode !== 'manual' && (
                <div className="rounded-xl border border-[#1f1f26] bg-[#050507] p-4 space-y-3">
                  <div>
                    <p className="text-[11px] font-semibold text-white">
                      Période / Date limite d’obtention
                    </p>
                    <p className="text-[11px] text-[#71717a] mt-0.5">
                      Permet de créer n’importe quel badge limité dans le temps (1res semaines,
                      Halloween, Noël, événements…). Les joueurs éligibles peuvent le réclamer ou le
                      recevoir jusqu’à la date limite incluse.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div className="space-y-1">
                      <label className="block text-[11px] font-medium text-[#a1a1aa]">
                        Date de début (optionnel)
                      </label>
                      <input
                        type="date"
                        value={ruleRefDate}
                        onChange={(e) => setRuleRefDate(e.target.value)}
                        className="w-full rounded-xl border border-[#1f1f26] bg-[#0c0c0f] px-3 py-2 text-xs text-white focus:border-amber-600 focus:outline-none"
                      />
                      <p className="text-[10px] text-[#71717a]">
                        Laissez vide si disponible immédiatement jusqu’à la date limite.
                      </p>
                    </div>

                    <div className="space-y-1">
                      <label className="block text-[11px] font-medium text-[#a1a1aa]">
                        Date limite incluse *
                      </label>
                      <input
                        type="date"
                        required
                        value={ruleEndDate}
                        onChange={(e) => setRuleEndDate(e.target.value)}
                        className="w-full rounded-xl border border-[#1f1f26] bg-[#0c0c0f] px-3 py-2 text-xs text-white focus:border-amber-600 focus:outline-none"
                      />
                      <p className="text-[10px] text-[#71717a]">
                        Dernier jour pour réclamer ou obtenir ce badge.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                <div className="flex flex-wrap items-center gap-4">
                  <label className="inline-flex items-center gap-2 text-xs text-[#e4e4e7] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isActive}
                      onChange={(e) => setIsActive(e.target.checked)}
                      className="accent-amber-600 cursor-pointer"
                    />
                    Badge actif
                  </label>
                  {attributionMode === 'automatic' && isActive && (
                    <label className="inline-flex items-center gap-2 text-xs text-emerald-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={autoApplyNow}
                        onChange={(e) => setAutoApplyNow(e.target.checked)}
                        className="accent-emerald-500 cursor-pointer"
                      />
                      Attribuer dès maintenant aux joueurs éligibles
                    </label>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 px-4 py-2 text-xs font-semibold text-[#050507] disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {saving
                    ? 'Enregistrement...'
                    : editingBadgeId
                    ? 'Mettre à jour le badge'
                    : 'Créer le badge'}
                </button>
              </div>
            </form>
          )}

          {/* Configured Badges List */}
          <div className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-base font-bold text-white">
                Badges configurés ({badges.length})
              </h3>
              <span className="text-[11px] text-[#71717a]">
                Cliquez sur un badge pour voir ou attribuer manuellement
              </span>
            </div>

            {loading ? (
              <p className="text-xs text-[#71717a] py-4">Chargement des badges...</p>
            ) : badges.length === 0 ? (
              <p className="text-xs text-[#71717a] py-4">Aucun badge configuré pour le moment.</p>
            ) : (
              <div className="space-y-3">
                {badges.map((badge) => {
                  const palette = BADGE_COLOR_META[badge.color] || BADGE_COLOR_META.amber;
                  const modeMeta = BADGE_MODE_META[badge.attribution_mode];
                  const isSelected = selectedBadgeId === badge.id;

                  return (
                    <div
                      key={badge.id}
                      onClick={() => setSelectedBadgeId(badge.id)}
                      className={`rounded-xl border p-4 transition-colors cursor-pointer space-y-3 ${
                        isSelected
                          ? 'border-amber-600/60 bg-[#121216]'
                          : 'border-[#1f1f26] bg-[#050507] hover:border-zinc-700'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <div
                            className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${palette.iconBoxClass}`}
                          >
                            <BadgeIcon icon={badge.icon} className="w-5 h-5" />
                          </div>
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-bold text-white">{badge.name}</span>
                              <span
                                className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${modeMeta.className}`}
                              >
                                {modeMeta.shortLabel}
                              </span>
                              {!badge.is_active && (
                                <span className="rounded-md border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[10px] font-semibold text-[#71717a]">
                                  Désactivé
                                </span>
                              )}
                            </div>
                            {badge.description && (
                              <p className="text-xs text-[#a1a1aa] leading-relaxed">
                                {badge.description}
                              </p>
                            )}
                            <p className="text-[11px] text-[#71717a]">
                              Règle : <span className="text-[#e4e4e7]">{badge.rule_summary}</span>
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-[#0c0c0f] px-2.5 py-1 text-[11px] font-semibold text-white tabular-nums">
                            <Users className="w-3 h-3 text-[#d97706]" />
                            {badge.holders_count}
                          </span>
                        </div>
                      </div>

                      {canConfigure && (
                        <div
                          className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#1f1f26]"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            {badge.rule_type !== 'manual' && badge.is_active && (
                              <button
                                type="button"
                                disabled={syncingBadgeId === badge.id}
                                onClick={() => handleSyncAuto(badge.id)}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 hover:bg-emerald-500/20 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 disabled:opacity-50 cursor-pointer"
                              >
                                <Zap className="w-3 h-3" />
                                {syncingBadgeId === badge.id
                                  ? 'Application...'
                                  : 'Appliquer auto'}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleToggleActive(badge)}
                              className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-[#121216] hover:border-zinc-700 px-2.5 py-1 text-[11px] font-medium text-[#e4e4e7] cursor-pointer"
                            >
                              {badge.is_active ? 'Désactiver' : 'Activer'}
                            </button>
                            <button
                              type="button"
                              onClick={() => startEdit(badge)}
                              className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-[#121216] hover:border-amber-600/50 px-2.5 py-1 text-[11px] font-medium text-white cursor-pointer"
                            >
                              <Edit3 className="w-3 h-3 text-[#d97706]" />
                              Modifier
                            </button>
                          </div>

                          {confirmDeleteId === badge.id ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={deletingId === badge.id}
                                onClick={() => handleDeleteBadge(badge.id)}
                                className="rounded-lg bg-rose-600 hover:bg-rose-700 px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
                              >
                                Confirmer
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="rounded-lg border border-zinc-800 px-2.5 py-1 text-[11px] text-[#a1a1aa] hover:text-white cursor-pointer"
                              >
                                Annuler
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(badge.id)}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 px-2.5 py-1 text-[11px] font-medium text-rose-300 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              Supprimer
                            </button>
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

        {/* Right: Selected Badge Manual Attribution & Holders */}
        <div className="lg:col-span-5 rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-5 sm:p-6 space-y-5 lg:sticky lg:top-24">
          {!selectedBadge ? (
            <div className="py-10 text-center space-y-2">
              <Award className="w-8 h-8 text-[#71717a] mx-auto" />
              <p className="text-sm font-medium text-white">Sélectionnez un badge</p>
              <p className="text-xs text-[#71717a]">
                Consultez ses titulaires ou attribuez-le manuellement à un joueur.
              </p>
            </div>
          ) : (
            <>
              <div className="flex items-start gap-3 border-b border-[#1f1f26] pb-4">
                <div
                  className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
                    (BADGE_COLOR_META[selectedBadge.color] || BADGE_COLOR_META.amber).iconBoxClass
                  }`}
                >
                  <BadgeIcon icon={selectedBadge.icon} className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-display text-base font-bold text-white truncate">
                    {selectedBadge.name}
                  </h3>
                  <p className="text-[11px] text-[#a1a1aa] mt-0.5">
                    {selectedBadge.rule_summary}
                  </p>
                </div>
              </div>

              {/* Manual Award Form */}
              <form
                onSubmit={handleGrantManual}
                className="rounded-xl border border-[#1f1f26] bg-[#050507] p-4 space-y-3"
              >
                <p className="text-xs font-semibold text-white flex items-center gap-1.5">
                  <UserPlus className="w-3.5 h-3.5 text-[#d97706]" />
                  Attribuer manuellement à un joueur
                </p>

                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#71717a] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={playerSearch}
                    onChange={(e) => setPlayerSearch(e.target.value)}
                    placeholder="Filtrer un joueur (pseudo ou e-mail)..."
                    className="w-full rounded-xl border border-[#1f1f26] bg-[#0c0c0f] pl-8 pr-3 py-2 text-xs text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                  />
                </div>

                <select
                  value={grantUserId}
                  onChange={(e) => setGrantUserId(e.target.value ? Number(e.target.value) : '')}
                  disabled={eligibleManualCandidates.length === 0}
                  className="w-full rounded-xl border border-[#1f1f26] bg-[#0c0c0f] px-3 py-2 text-xs text-white focus:border-amber-600 focus:outline-none disabled:opacity-50 cursor-pointer"
                >
                  {eligibleManualCandidates.length === 0 ? (
                    <option value="">Aucun joueur disponible à attribuer</option>
                  ) : (
                    eligibleManualCandidates.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.pseudo} ({p.email})
                      </option>
                    ))
                  )}
                </select>

                <input
                  type="text"
                  maxLength={240}
                  value={grantNote}
                  onChange={(e) => setGrantNote(e.target.value)}
                  placeholder="Note / raison staff (optionnel)..."
                  className="w-full rounded-xl border border-[#1f1f26] bg-[#0c0c0f] px-3 py-2 text-xs text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                />

                <button
                  type="submit"
                  disabled={granting || !grantUserId}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 px-3.5 py-2 text-xs font-semibold text-[#050507] disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {granting ? 'Attribution...' : 'Donner ce badge'}
                </button>
              </form>

              {/* Current Holders */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-white">
                    Titulaires actuels ({holders.length})
                  </p>
                </div>

                {loadingHolders ? (
                  <p className="text-xs text-[#71717a] py-2">Chargement...</p>
                ) : holders.length === 0 ? (
                  <p className="text-xs text-[#71717a] py-2">
                    Aucun joueur ne possède encore ce badge.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                    {holders.map((holder) => (
                      <div
                        key={holder.user_id}
                        className="rounded-xl border border-[#1f1f26] bg-[#050507] px-3.5 py-2.5 flex items-start justify-between gap-2.5"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-semibold text-white truncate">
                              <StyledRoleText
                                text={holder.pseudo}
                                html={holder.role_name_html}
                              />
                            </span>
                            <span className="text-[10px] text-[#71717a]">
                              ({holder.role_name})
                            </span>
                          </div>
                          <p className="text-[11px] text-[#a1a1aa]">
                            {formatBadgeAwardSource(holder.awarded_source)}
                            {holder.awarded_by_name ? ` · par ${holder.awarded_by_name}` : ''}
                          </p>
                          {holder.award_note && (
                            <p className="text-[11px] text-[#71717a] italic">
                              « {holder.award_note} »
                            </p>
                          )}
                          <p className="text-[10px] text-[#71717a] tabular-nums">
                            Obtenu le {formatDate(holder.awarded_at)}
                          </p>
                        </div>

                        <button
                          type="button"
                          disabled={revokingUserId === holder.user_id}
                          onClick={() => handleRevokeHolder(holder.user_id)}
                          title="Retirer ce badge"
                          className="rounded-lg border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 px-2 py-1 text-[11px] font-medium text-rose-300 disabled:opacity-50 shrink-0 cursor-pointer"
                        >
                          Retirer
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
