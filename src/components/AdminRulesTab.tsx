import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  ChevronDown,
  Clock,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import { RuleCategoryRecord, RuleItemRecord, RulesLastModified, RulesPayload } from '../types';
import { StyledRoleText } from './StyledRoleText';

function formatModifiedDate(raw?: string): string {
  if (!raw) return '';
  const iso = raw.includes('T') ? raw : `${raw.replace(' ', 'T')}Z`;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

interface RuleDraft {
  section_id: string;
  title: string;
  shortDesc: string;
  details: string;
  sanction: string;
}

interface AdminRulesTabProps {
  token: string;
}

export function AdminRulesTab({ token }: AdminRulesTabProps) {
  const [categories, setCategories] = useState<RuleCategoryRecord[]>([]);
  const [lastModified, setLastModified] = useState<RulesLastModified | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [selectedSectionId, setSelectedSectionId] = useState<string | null>(null);
  const [showNewSectionForm, setShowNewSectionForm] = useState(false);
  const [newSectionTitle, setNewSectionTitle] = useState('');
  const [newSectionSubtitle, setNewSectionSubtitle] = useState('');
  const [creatingSection, setCreatingSection] = useState(false);

  const [sectionDraftTitle, setSectionDraftTitle] = useState('');
  const [sectionDraftSubtitle, setSectionDraftSubtitle] = useState('');
  const [savingSection, setSavingSection] = useState(false);
  const [confirmDeleteSectionId, setConfirmDeleteSectionId] = useState<string | null>(null);

  const [showNewRuleForm, setShowNewRuleForm] = useState(false);
  const [newRuleTitle, setNewRuleTitle] = useState('');
  const [newRuleShortDesc, setNewRuleShortDesc] = useState('');
  const [newRuleDetails, setNewRuleDetails] = useState('');
  const [newRuleSanction, setNewRuleSanction] = useState('');
  const [creatingRule, setCreatingRule] = useState(false);

  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [ruleDraft, setRuleDraft] = useState<RuleDraft | null>(null);
  const [savingRuleId, setSavingRuleId] = useState<string | null>(null);
  const [confirmDeleteRuleId, setConfirmDeleteRuleId] = useState<string | null>(null);
  const [movingKey, setMovingKey] = useState<string | null>(null);

  const applyPayload = useCallback((data: RulesPayload, preferredSectionId?: string) => {
    setCategories(data.categories || []);
    setLastModified(data.last_modified || null);
    setSelectedSectionId((prev) => {
      if (preferredSectionId && data.categories.some((c) => c.id === preferredSectionId)) {
        return preferredSectionId;
      }
      if (prev && data.categories.some((c) => c.id === prev)) {
        return prev;
      }
      return data.categories[0]?.id ?? null;
    });
  }, []);

  const loadRules = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<RulesPayload>('/api/admin/rules', { token });
      applyPayload(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Impossible de charger le règlement.');
    } finally {
      setLoading(false);
    }
  }, [token, applyPayload]);

  useEffect(() => {
    loadRules();
  }, [loadRules]);

  const selectedSection = categories.find((c) => c.id === selectedSectionId) || null;

  useEffect(() => {
    if (selectedSection) {
      setSectionDraftTitle(selectedSection.title);
      setSectionDraftSubtitle(selectedSection.subtitle);
    } else {
      setSectionDraftTitle('');
      setSectionDraftSubtitle('');
    }
    setConfirmDeleteSectionId(null);
  }, [selectedSection?.id, selectedSection?.title, selectedSection?.subtitle]);

  const totalRulesCount = categories.reduce((sum, cat) => sum + cat.rules.length, 0);

  const handleCreateSection = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setCreatingSection(true);
    try {
      const res = await apiFetch<RulesPayload & { message: string; created_id?: string }>(
        '/api/admin/rules/sections',
        {
          method: 'POST',
          token,
          body: {
            title: newSectionTitle.trim(),
            subtitle: newSectionSubtitle.trim(),
          },
        }
      );
      applyPayload(res, res.created_id);
      setNewSectionTitle('');
      setNewSectionSubtitle('');
      setShowNewSectionForm(false);
      setEditingRuleId(null);
      setRuleDraft(null);
      setSuccess(res.message);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Erreur lors de la création de la section.');
    } finally {
      setCreatingSection(false);
    }
  };

  const handleSaveSection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSection) return;
    setError(null);
    setSuccess(null);
    setSavingSection(true);
    try {
      const res = await apiFetch<RulesPayload & { message: string }>(
        `/api/admin/rules/sections/${encodeURIComponent(selectedSection.id)}`,
        {
          method: 'PATCH',
          token,
          body: {
            title: sectionDraftTitle.trim(),
            subtitle: sectionDraftSubtitle.trim(),
          },
        }
      );
      applyPayload(res, selectedSection.id);
      setSuccess(res.message);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Erreur lors de la mise à jour.');
    } finally {
      setSavingSection(false);
    }
  };

  const handleMoveSection = async (sectionId: string, direction: 'up' | 'down') => {
    setError(null);
    setSuccess(null);
    setMovingKey(`sec-${sectionId}`);
    try {
      const res = await apiFetch<RulesPayload & { message: string }>(
        `/api/admin/rules/sections/${encodeURIComponent(sectionId)}`,
        {
          method: 'PATCH',
          token,
          body: { move: direction },
        }
      );
      applyPayload(res, selectedSectionId || sectionId);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Impossible de déplacer la section.');
    } finally {
      setMovingKey(null);
    }
  };

  const handleDeleteSection = async (sectionId: string) => {
    setError(null);
    setSuccess(null);
    setSavingSection(true);
    try {
      const res = await apiFetch<RulesPayload & { message: string }>(
        `/api/admin/rules/sections/${encodeURIComponent(sectionId)}`,
        {
          method: 'DELETE',
          token,
        }
      );
      setConfirmDeleteSectionId(null);
      setEditingRuleId(null);
      setRuleDraft(null);
      setShowNewRuleForm(false);
      applyPayload(res);
      setSuccess(res.message);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Erreur lors de la suppression.');
    } finally {
      setSavingSection(false);
    }
  };

  const handleCreateRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSection) return;
    setError(null);
    setSuccess(null);
    setCreatingRule(true);
    try {
      const res = await apiFetch<RulesPayload & { message: string }>(
        '/api/admin/rules/items',
        {
          method: 'POST',
          token,
          body: {
            section_id: selectedSection.id,
            title: newRuleTitle.trim(),
            shortDesc: newRuleShortDesc.trim(),
            details: newRuleDetails.trim(),
            sanction: newRuleSanction.trim(),
          },
        }
      );
      applyPayload(res, selectedSection.id);
      setNewRuleTitle('');
      setNewRuleShortDesc('');
      setNewRuleDetails('');
      setNewRuleSanction('');
      setShowNewRuleForm(false);
      setSuccess(res.message);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Erreur lors de l’ajout de la règle.');
    } finally {
      setCreatingRule(false);
    }
  };

  const openEditRule = (rule: RuleItemRecord) => {
    if (editingRuleId === rule.id) {
      setEditingRuleId(null);
      setRuleDraft(null);
      setConfirmDeleteRuleId(null);
      return;
    }
    setEditingRuleId(rule.id);
    setRuleDraft({
      section_id: rule.section_id,
      title: rule.title,
      shortDesc: rule.shortDesc,
      details: rule.details,
      sanction: rule.sanction,
    });
    setConfirmDeleteRuleId(null);
  };

  const handleSaveRule = async (e: React.FormEvent, ruleId: string) => {
    e.preventDefault();
    if (!ruleDraft) return;
    setError(null);
    setSuccess(null);
    setSavingRuleId(ruleId);
    try {
      const res = await apiFetch<RulesPayload & { message: string }>(
        `/api/admin/rules/items/${encodeURIComponent(ruleId)}`,
        {
          method: 'PATCH',
          token,
          body: {
            section_id: ruleDraft.section_id,
            title: ruleDraft.title.trim(),
            shortDesc: ruleDraft.shortDesc.trim(),
            details: ruleDraft.details.trim(),
            sanction: ruleDraft.sanction.trim(),
          },
        }
      );
      applyPayload(res, ruleDraft.section_id);
      setEditingRuleId(null);
      setRuleDraft(null);
      setSuccess(res.message);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Erreur lors de la sauvegarde.');
    } finally {
      setSavingRuleId(null);
    }
  };

  const handleMoveRule = async (ruleId: string, direction: 'up' | 'down') => {
    setError(null);
    setSuccess(null);
    setMovingKey(`rule-${ruleId}`);
    try {
      const res = await apiFetch<RulesPayload & { message: string }>(
        `/api/admin/rules/items/${encodeURIComponent(ruleId)}`,
        {
          method: 'PATCH',
          token,
          body: { move: direction },
        }
      );
      applyPayload(res, selectedSectionId || undefined);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Impossible de déplacer la règle.');
    } finally {
      setMovingKey(null);
    }
  };

  const handleDeleteRule = async (ruleId: string) => {
    setError(null);
    setSuccess(null);
    setSavingRuleId(ruleId);
    try {
      const res = await apiFetch<RulesPayload & { message: string }>(
        `/api/admin/rules/items/${encodeURIComponent(ruleId)}`,
        {
          method: 'DELETE',
          token,
        }
      );
      setConfirmDeleteRuleId(null);
      if (editingRuleId === ruleId) {
        setEditingRuleId(null);
        setRuleDraft(null);
      }
      applyPayload(res, selectedSectionId || undefined);
      setSuccess(res.message);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Erreur lors de la suppression.');
    } finally {
      setSavingRuleId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[#d97706]" />
            <h2 className="font-display text-base font-bold text-white">
              Gestion du règlement officiel
            </h2>
          </div>
          <p className="text-xs text-[#a1a1aa]">
            {categories.length} {categories.length > 1 ? 'sections' : 'section'} · {totalRulesCount}{' '}
            {totalRulesCount > 1 ? 'règles publiées' : 'règle publiée'} sur la page Règlement.
          </p>
          {lastModified?.updated_by_name && (
            <p className="inline-flex flex-wrap items-center gap-1.5 text-[11px] text-[#a1a1aa] pt-0.5">
              <Clock className="w-3 h-3 text-neutral-500 shrink-0" />
              <span>Dernière modification par</span>
              <span className="font-semibold text-white">
                <StyledRoleText
                  text={lastModified.updated_by_name}
                  html={lastModified.updated_by_role_html}
                />
              </span>
              {lastModified.updated_at && (
                <span className="text-neutral-500 tabular-nums">
                  · le {formatModifiedDate(lastModified.updated_at)}
                </span>
              )}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            setShowNewSectionForm((v) => !v);
            setError(null);
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 px-4 py-2 text-xs font-semibold text-[#050507] transition-colors self-start sm:self-auto cursor-pointer shrink-0"
        >
          {showNewSectionForm ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
          {showNewSectionForm ? 'Fermer' : 'Nouvelle section'}
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200 flex items-center justify-between gap-2">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="text-rose-300 hover:text-white cursor-pointer"
            aria-label="Fermer l’erreur"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {success && (
        <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200 flex items-center justify-between gap-2">
          <span>{success}</span>
          <button
            type="button"
            onClick={() => setSuccess(null)}
            className="text-emerald-300 hover:text-white cursor-pointer"
            aria-label="Fermer la confirmation"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* New Section Form */}
      {showNewSectionForm && (
        <form
          onSubmit={handleCreateSection}
          className="rounded-2xl border border-amber-700/45 bg-[#0c0c0f] p-5 space-y-4"
        >
          <h3 className="font-display text-sm font-bold text-white">Créer une nouvelle section</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-[#a1a1aa]">
                Titre de la section *
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={80}
                value={newSectionTitle}
                onChange={(e) => setNewSectionTitle(e.target.value)}
                placeholder="Ex : Règlement Streamers"
                className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3 py-2 text-xs text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-[#a1a1aa]">
                Sous-titre / description
              </label>
              <input
                type="text"
                maxLength={260}
                value={newSectionSubtitle}
                onChange={(e) => setNewSectionSubtitle(e.target.value)}
                placeholder="Ex : Règles applicables aux créateurs de contenu en live."
                className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3 py-2 text-xs text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowNewSectionForm(false)}
              className="rounded-xl border border-[#1f1f26] bg-[#050507] px-3.5 py-2 text-xs text-[#a1a1aa] hover:text-white cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={creatingSection}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 px-4 py-2 text-xs font-semibold text-[#050507] disabled:opacity-50 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              {creatingSection ? 'Création...' : 'Créer la section'}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-10 text-center text-xs text-[#a1a1aa]">
          Chargement du règlement...
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left: Sections List */}
          <div className="lg:col-span-4 rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-3 space-y-2">
            <p className="px-2 pt-1 text-[11px] font-semibold uppercase tracking-wider text-[#a1a1aa]">
              Sections ({categories.length})
            </p>
            {categories.length === 0 ? (
              <p className="px-2 py-6 text-center text-xs text-neutral-500">
                Aucune section. Cliquez sur « Nouvelle section » pour commencer.
              </p>
            ) : (
              categories.map((cat, idx) => {
                const isSelected = selectedSection?.id === cat.id;
                const isMoving = movingKey === `sec-${cat.id}`;
                return (
                  <div
                    key={cat.id}
                    className={`rounded-xl border transition-colors flex items-center gap-1.5 pr-2 ${
                      isSelected
                        ? 'border-amber-600/70 bg-amber-600/10'
                        : 'border-[#1f1f26] bg-[#050507] hover:border-zinc-700'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSectionId(cat.id);
                        setShowNewRuleForm(false);
                        setEditingRuleId(null);
                        setRuleDraft(null);
                      }}
                      className="flex-1 min-w-0 text-left px-3 py-2.5 cursor-pointer"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono text-[11px] font-semibold text-[#d97706] tabular-nums shrink-0">
                          {cat.index}.
                        </span>
                        <span className="text-xs font-semibold text-white truncate">
                          {cat.title}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#a1a1aa] mt-0.5 tabular-nums">
                        {cat.rules.length} {cat.rules.length > 1 ? 'règles' : 'règle'}
                      </p>
                    </button>
                    <div className="flex flex-col gap-0.5 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0 || isMoving}
                        onClick={() => handleMoveSection(cat.id, 'up')}
                        className="rounded p-1 text-neutral-500 hover:text-white disabled:opacity-25 cursor-pointer"
                        aria-label={`Monter ${cat.title}`}
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === categories.length - 1 || isMoving}
                        onClick={() => handleMoveSection(cat.id, 'down')}
                        className="rounded p-1 text-neutral-500 hover:text-white disabled:opacity-25 cursor-pointer"
                        aria-label={`Descendre ${cat.title}`}
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Right: Selected Section Details & Rules */}
          <div className="lg:col-span-8 space-y-4">
            {!selectedSection ? (
              <div className="rounded-2xl border border-dashed border-[#1f1f26] bg-[#0c0c0f] p-10 text-center space-y-2">
                <BookOpen className="w-6 h-6 text-neutral-600 mx-auto" />
                <p className="text-sm font-semibold text-white">Aucune section sélectionnée</p>
                <p className="text-xs text-[#a1a1aa]">
                  Choisissez une section à gauche ou créez-en une nouvelle pour gérer ses règles.
                </p>
              </div>
            ) : (
              <>
                {/* Section Metadata Editor */}
                <form
                  onSubmit={handleSaveSection}
                  className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[#1f1f26]">
                    <div>
                      <h3 className="font-display text-sm font-bold text-white">
                        <span className="font-mono text-[#d97706] mr-1.5">
                          {selectedSection.index}.
                        </span>
                        Paramètres de la section
                      </h3>
                    </div>

                    {confirmDeleteSectionId === selectedSection.id ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={savingSection}
                          onClick={() => handleDeleteSection(selectedSection.id)}
                          className="rounded-lg bg-rose-700 hover:bg-rose-600 px-2.5 py-1.5 text-[11px] font-semibold text-white cursor-pointer"
                        >
                          Confirmer ({selectedSection.rules.length} règle
                          {selectedSection.rules.length > 1 ? 's' : ''})
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteSectionId(null)}
                          className="rounded-lg border border-zinc-800 bg-[#050507] px-2.5 py-1.5 text-[11px] text-[#e4e4e7] cursor-pointer"
                        >
                          Annuler
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteSectionId(selectedSection.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-medium text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        Supprimer la section
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="block text-[11px] font-medium text-[#a1a1aa]">
                        Titre *
                      </label>
                      <input
                        type="text"
                        required
                        minLength={2}
                        maxLength={80}
                        value={sectionDraftTitle}
                        onChange={(e) => setSectionDraftTitle(e.target.value)}
                        className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3 py-2 text-xs text-white focus:border-amber-600 focus:outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-[11px] font-medium text-[#a1a1aa]">
                        Sous-titre / description
                      </label>
                      <input
                        type="text"
                        maxLength={260}
                        value={sectionDraftSubtitle}
                        onChange={(e) => setSectionDraftSubtitle(e.target.value)}
                        className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3 py-2 text-xs text-white focus:border-amber-600 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={savingSection}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 px-3.5 py-2 text-xs font-semibold text-[#050507] disabled:opacity-50 cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      {savingSection ? 'Enregistrement...' : 'Enregistrer la section'}
                    </button>
                  </div>
                </form>

                {/* Rules Inside Section */}
                <div className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h4 className="font-display text-sm font-bold text-white">
                      Règles de cette section ({selectedSection.rules.length})
                    </h4>
                    <button
                      type="button"
                      onClick={() => {
                        setShowNewRuleForm((v) => !v);
                        setError(null);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-amber-700/50 bg-amber-600/15 hover:bg-amber-600/25 px-3 py-1.5 text-xs font-semibold text-amber-200 transition-colors cursor-pointer"
                    >
                      {showNewRuleForm ? (
                        <X className="w-3.5 h-3.5" />
                      ) : (
                        <Plus className="w-3.5 h-3.5" />
                      )}
                      {showNewRuleForm ? 'Fermer' : 'Ajouter une règle'}
                    </button>
                  </div>

                  {/* Add Rule Form */}
                  {showNewRuleForm && (
                    <form
                      onSubmit={handleCreateRule}
                      className="rounded-xl border border-amber-700/40 bg-[#050507] p-4 space-y-3"
                    >
                      <p className="text-xs font-semibold text-white">
                        Nouvelle règle dans « {selectedSection.title} »
                      </p>
                      <div className="space-y-1">
                        <label className="block text-[11px] font-medium text-[#a1a1aa]">
                          Titre de la règle *
                        </label>
                        <input
                          type="text"
                          required
                          minLength={2}
                          maxLength={140}
                          value={newRuleTitle}
                          onChange={(e) => setNewRuleTitle(e.target.value)}
                          placeholder="Ex : Stream-Sniping"
                          className="w-full rounded-xl border border-[#1f1f26] bg-[#0c0c0f] px-3 py-2 text-xs text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="block text-[11px] font-medium text-[#a1a1aa]">
                          Résumé court (affiché avant ouverture)
                        </label>
                        <input
                          type="text"
                          maxLength={300}
                          value={newRuleShortDesc}
                          onChange={(e) => setNewRuleShortDesc(e.target.value)}
                          placeholder="Une phrase résumant la règle."
                          className="w-full rounded-xl border border-[#1f1f26] bg-[#0c0c0f] px-3 py-2 text-xs text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="block text-[11px] font-medium text-[#a1a1aa]">
                          Détails complets *
                        </label>
                        <textarea
                          rows={4}
                          required
                          minLength={2}
                          maxLength={4000}
                          value={newRuleDetails}
                          onChange={(e) => setNewRuleDetails(e.target.value)}
                          placeholder="Explication complète de la règle..."
                          className="w-full rounded-xl border border-[#1f1f26] bg-[#0c0c0f] px-3 py-2 text-xs text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="block text-[11px] font-medium text-[#a1a1aa]">
                          Sanction prévue (encadré rouge)
                        </label>
                        <input
                          type="text"
                          maxLength={500}
                          value={newRuleSanction}
                          onChange={(e) => setNewRuleSanction(e.target.value)}
                          placeholder="Ex : Sanction prévue : Warn à Ban temporaire 3 jours."
                          className="w-full rounded-xl border border-[#1f1f26] bg-[#0c0c0f] px-3 py-2 text-xs text-white placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
                        />
                      </div>
                      <div className="flex justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setShowNewRuleForm(false)}
                          className="rounded-xl border border-[#1f1f26] bg-[#0c0c0f] px-3 py-1.5 text-xs text-[#a1a1aa] hover:text-white cursor-pointer"
                        >
                          Annuler
                        </button>
                        <button
                          type="submit"
                          disabled={creatingRule}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 px-3.5 py-1.5 text-xs font-semibold text-[#050507] disabled:opacity-50 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          {creatingRule ? 'Ajout...' : 'Ajouter la règle'}
                        </button>
                      </div>
                    </form>
                  )}

                  {selectedSection.rules.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[#1f1f26] bg-[#050507] p-8 text-center text-xs text-neutral-500">
                      Aucune règle dans cette section. Cliquez sur « Ajouter une règle ».
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {selectedSection.rules.map((rule, idx) => {
                        const isEditing = editingRuleId === rule.id && ruleDraft !== null;
                        const isBusy = savingRuleId === rule.id;
                        const isMoving = movingKey === `rule-${rule.id}`;
                        return (
                          <div
                            key={rule.id}
                            className={`rounded-xl border bg-[#050507] transition-colors ${
                              isEditing ? 'border-amber-700/55' : 'border-[#1f1f26]'
                            }`}
                          >
                            <div className="flex items-center gap-2 px-3.5 py-3">
                              <button
                                type="button"
                                onClick={() => openEditRule(rule)}
                                className="flex-1 min-w-0 text-left cursor-pointer"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <span className="font-mono text-[11px] font-medium text-[#d97706] tabular-nums shrink-0">
                                    {selectedSection.index}.{idx + 1}
                                  </span>
                                  <span className="text-xs font-semibold text-white truncate">
                                    {rule.title}
                                  </span>
                                </div>
                                {rule.shortDesc && (
                                  <p className="text-[11px] text-[#a1a1aa] truncate mt-0.5">
                                    {rule.shortDesc}
                                  </p>
                                )}
                              </button>

                              <div className="flex items-center gap-0.5 shrink-0">
                                <button
                                  type="button"
                                  disabled={idx === 0 || isMoving}
                                  onClick={() => handleMoveRule(rule.id, 'up')}
                                  className="rounded p-1 text-neutral-500 hover:text-white disabled:opacity-25 cursor-pointer"
                                  aria-label={`Monter ${rule.title}`}
                                >
                                  <ArrowUp className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === selectedSection.rules.length - 1 || isMoving}
                                  onClick={() => handleMoveRule(rule.id, 'down')}
                                  className="rounded p-1 text-neutral-500 hover:text-white disabled:opacity-25 cursor-pointer"
                                  aria-label={`Descendre ${rule.title}`}
                                >
                                  <ArrowDown className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEditRule(rule)}
                                  className="rounded p-1 text-[#a1a1aa] hover:text-white cursor-pointer"
                                  aria-label={`Modifier ${rule.title}`}
                                >
                                  <ChevronDown
                                    className={`w-4 h-4 transition-transform ${
                                      isEditing ? 'rotate-180 text-[#d97706]' : ''
                                    }`}
                                  />
                                </button>
                              </div>
                            </div>

                            {isEditing && ruleDraft && (
                              <form
                                onSubmit={(e) => handleSaveRule(e, rule.id)}
                                className="border-t border-[#1f1f26] px-4 py-4 space-y-3 bg-[#09090d] rounded-b-xl"
                              >
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                  <div className="sm:col-span-2 space-y-1">
                                    <label className="block text-[11px] font-medium text-[#a1a1aa]">
                                      Titre *
                                    </label>
                                    <input
                                      type="text"
                                      required
                                      minLength={2}
                                      maxLength={140}
                                      value={ruleDraft.title}
                                      onChange={(e) =>
                                        setRuleDraft({ ...ruleDraft, title: e.target.value })
                                      }
                                      className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3 py-2 text-xs text-white focus:border-amber-600 focus:outline-none"
                                    />
                                  </div>
                                  <div className="space-y-1">
                                    <label className="block text-[11px] font-medium text-[#a1a1aa]">
                                      Section
                                    </label>
                                    <select
                                      value={ruleDraft.section_id}
                                      onChange={(e) =>
                                        setRuleDraft({ ...ruleDraft, section_id: e.target.value })
                                      }
                                      className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3 py-2 text-xs text-white focus:border-amber-600 focus:outline-none"
                                    >
                                      {categories.map((c) => (
                                        <option key={c.id} value={c.id}>
                                          {c.index}. {c.title}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                </div>

                                <div className="space-y-1">
                                  <label className="block text-[11px] font-medium text-[#a1a1aa]">
                                    Résumé court
                                  </label>
                                  <input
                                    type="text"
                                    maxLength={300}
                                    value={ruleDraft.shortDesc}
                                    onChange={(e) =>
                                      setRuleDraft({ ...ruleDraft, shortDesc: e.target.value })
                                    }
                                    className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3 py-2 text-xs text-white focus:border-amber-600 focus:outline-none"
                                  />
                                </div>

                                <div className="space-y-1">
                                  <label className="block text-[11px] font-medium text-[#a1a1aa]">
                                    Détails complets *
                                  </label>
                                  <textarea
                                    rows={4}
                                    required
                                    minLength={2}
                                    maxLength={4000}
                                    value={ruleDraft.details}
                                    onChange={(e) =>
                                      setRuleDraft({ ...ruleDraft, details: e.target.value })
                                    }
                                    className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3 py-2 text-xs text-white focus:border-amber-600 focus:outline-none"
                                  />
                                </div>

                                <div className="space-y-1">
                                  <label className="block text-[11px] font-medium text-[#a1a1aa]">
                                    Sanction prévue
                                  </label>
                                  <input
                                    type="text"
                                    maxLength={500}
                                    value={ruleDraft.sanction}
                                    onChange={(e) =>
                                      setRuleDraft({ ...ruleDraft, sanction: e.target.value })
                                    }
                                    className="w-full rounded-xl border border-[#1f1f26] bg-[#050507] px-3 py-2 text-xs text-white focus:border-amber-600 focus:outline-none"
                                  />
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#1f1f26]">
                                  {confirmDeleteRuleId === rule.id ? (
                                    <div className="flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => handleDeleteRule(rule.id)}
                                        className="rounded-lg bg-rose-700 hover:bg-rose-600 px-2.5 py-1.5 text-[11px] font-semibold text-white cursor-pointer"
                                      >
                                        Confirmer la suppression
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteRuleId(null)}
                                        className="rounded-lg border border-zinc-800 bg-[#050507] px-2.5 py-1.5 text-[11px] text-[#e4e4e7] cursor-pointer"
                                      >
                                        Annuler
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteRuleId(rule.id)}
                                      className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-medium text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                      Supprimer
                                    </button>
                                  )}

                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingRuleId(null);
                                        setRuleDraft(null);
                                      }}
                                      className="rounded-xl border border-[#1f1f26] bg-[#050507] px-3 py-1.5 text-xs text-[#a1a1aa] hover:text-white cursor-pointer"
                                    >
                                      Fermer
                                    </button>
                                    <button
                                      type="submit"
                                      disabled={isBusy}
                                      className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 px-3.5 py-1.5 text-xs font-semibold text-[#050507] disabled:opacity-50 cursor-pointer"
                                    >
                                      <Save className="w-3.5 h-3.5" />
                                      {isBusy ? 'Sauvegarde...' : 'Enregistrer'}
                                    </button>
                                  </div>
                                </div>
                              </form>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
