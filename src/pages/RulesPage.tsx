import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ChevronDown, Clock, Search, X } from 'lucide-react';
import { RULE_CATEGORIES } from '../data/rulesData';
import { apiFetch } from '../lib/api';
import { RuleCategoryRecord, RulesLastModified, RulesPayload } from '../types';
import { StyledRoleText } from '../components/StyledRoleText';

const INITIAL_CATEGORIES: RuleCategoryRecord[] = RULE_CATEGORIES.map((cat, catIdx) => ({
  id: cat.id,
  index: cat.index || String(catIdx + 1).padStart(2, '0'),
  title: cat.title,
  subtitle: cat.subtitle,
  sort_order: catIdx + 1,
  rules: cat.rules.map((r, rIdx) => ({
    id: r.id,
    section_id: cat.id,
    title: r.title,
    shortDesc: r.shortDesc,
    details: r.details,
    sanction: r.sanction,
    sort_order: rIdx + 1,
  })),
}));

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

export function RulesPage() {
  const [categories, setCategories] = useState<RuleCategoryRecord[]>(INITIAL_CATEGORIES);
  const [lastModified, setLastModified] = useState<RulesLastModified | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategoryId, setActiveCategoryId] = useState<string>(INITIAL_CATEGORIES[0]?.id || '');
  const [openRuleIds, setOpenRuleIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let active = true;
    apiFetch<RulesPayload>('/api/rules')
      .then((data) => {
        if (!active || !Array.isArray(data?.categories)) return;
        setCategories(data.categories);
        setLastModified(data.last_modified || null);
        setActiveCategoryId((prev) =>
          data.categories.some((c) => c.id === prev) ? prev : data.categories[0]?.id || ''
        );
      })
      .catch(() => {
        // Keep initial seeded fallback silently if network temporarily unavailable
      });
    return () => {
      active = false;
    };
  }, []);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const displayedCategories = useMemo(() => {
    if (!normalizedQuery) {
      return categories.filter((cat) => cat.id === activeCategoryId);
    }

    return categories
      .map((category) => {
        const categoryMatches =
          category.title.toLowerCase().includes(normalizedQuery) ||
          category.subtitle.toLowerCase().includes(normalizedQuery);
        const matchingRules = category.rules.filter(
          (rule) =>
            categoryMatches ||
            rule.title.toLowerCase().includes(normalizedQuery) ||
            rule.shortDesc.toLowerCase().includes(normalizedQuery) ||
            rule.details.toLowerCase().includes(normalizedQuery) ||
            rule.sanction.toLowerCase().includes(normalizedQuery)
        );
        return { ...category, rules: matchingRules };
      })
      .filter((cat) => cat.rules.length > 0);
  }, [categories, normalizedQuery, activeCategoryId]);

  const totalVisibleRules = useMemo(
    () => displayedCategories.reduce((acc, cat) => acc + cat.rules.length, 0),
    [displayedCategories]
  );

  const handleSelectCategory = (categoryId: string) => {
    setActiveCategoryId(categoryId);
    setSearchQuery('');
    setOpenRuleIds({});
  };

  const toggleRule = (ruleId: string) => {
    setOpenRuleIds((prev) => ({
      ...prev,
      [ruleId]: !prev[ruleId],
    }));
  };

  const expandAllVisible = () => {
    const next: Record<string, boolean> = {};
    for (const cat of displayedCategories) {
      for (const rule of cat.rules) {
        next[rule.id] = true;
      }
    }
    setOpenRuleIds(next);
  };

  const collapseAllVisible = () => {
    setOpenRuleIds({});
  };

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12 sm:py-16 space-y-10">
      {/* Page Header & Search Bar */}
      <div className="space-y-6 pb-8 border-b border-[#1f1f26]">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-2xl space-y-3">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#d97706]">
              La Bible RP · Nocturna Roleplay
            </p>
            <h1
              className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white"
              style={{ textWrap: 'balance' }}
            >
              Règlement officiel du serveur
            </h1>
            <p className="text-sm sm:text-base text-[#a1a1aa] leading-relaxed">
              Prenez connaissance de l’ensemble des règles de jeu de rôle, procédures et sanctions
              applicables sur Nocturna Roleplay. Sélectionnez une catégorie ou cliquez sur une règle
              pour afficher ses détails.
            </p>
          </div>

          <div className="flex items-center gap-2 self-start lg:self-end shrink-0">
            <button
              type="button"
              onClick={expandAllVisible}
              className="rounded-xl border border-[#1f1f26] bg-[#0c0c0f] px-4 py-2 text-xs font-medium text-[#e4e4e7] hover:border-amber-700/45 hover:text-white transition-colors whitespace-nowrap cursor-pointer"
            >
              Tout déplier
            </button>
            <button
              type="button"
              onClick={collapseAllVisible}
              className="rounded-xl border border-[#1f1f26] bg-[#0c0c0f] px-4 py-2 text-xs font-medium text-[#e4e4e7] hover:border-amber-700/45 hover:text-white transition-colors whitespace-nowrap cursor-pointer"
            >
              Tout replier
            </button>
          </div>
        </div>

        {/* Search Input */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-xl">
            <Search className="w-4 h-4 text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher dans toutes les sections (ex : FearRP, Metagaming, LSPD, PIT)..."
              aria-label="Rechercher dans le règlement"
              className="w-full rounded-xl border border-[#1f1f26] bg-[#0c0c0f] pl-10 pr-10 py-3 text-sm text-white placeholder:text-neutral-500 focus:border-amber-600 focus:outline-none transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-[#a1a1aa] hover:text-white cursor-pointer"
                aria-label="Effacer la recherche"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="text-xs text-[#a1a1aa] tabular-nums">
            {normalizedQuery
              ? `${totalVisibleRules} ${totalVisibleRules > 1 ? 'résultats trouvés' : 'résultat trouvé'}`
              : `${totalVisibleRules} ${totalVisibleRules > 1 ? 'règles dans cette section' : 'règle dans cette section'}`}
          </div>
        </div>

        {/* Horizontal Exclusive Tabs Bar */}
        {categories.length > 0 && (
          <nav
            aria-label="Catégories du règlement"
            role="tablist"
            className="flex flex-nowrap items-center gap-2 overflow-x-auto pb-1"
          >
            {categories.map((cat) => {
              const isActive = !normalizedQuery && activeCategoryId === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => handleSelectCategory(cat.id)}
                  className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold border transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'border-amber-500/80 bg-amber-600 text-[#050507] shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]'
                      : 'border-[#1f1f26] bg-[#0c0c0f] text-[#a1a1aa] hover:border-amber-700/40 hover:text-white'
                  }`}
                >
                  <span className="font-mono tabular-nums opacity-80">{cat.index}.</span>
                  <span>{cat.title}</span>
                </button>
              );
            })}
          </nav>
        )}
      </div>

      {/* Active Section */}
      <div className="space-y-12">
        {categories.length === 0 ? (
          <div className="surface-panel rounded-2xl p-12 text-center space-y-2">
            <p className="text-base font-semibold text-white">
              Aucune section configurée pour le moment.
            </p>
            <p className="text-sm text-[#a1a1aa]">
              Le règlement est en cours de mise à jour par l’administration.
            </p>
          </div>
        ) : displayedCategories.length === 0 ? (
          <div className="surface-panel rounded-2xl p-12 text-center space-y-4">
            <p className="text-base font-semibold text-white">
              Aucune règle ne correspond à « {searchQuery} ».
            </p>
            <p className="text-sm text-[#a1a1aa]">
              Essayez avec un autre mot-clé comme « Metagaming », « LSPD », « Otage » ou « PIT ».
            </p>
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="rounded-xl bg-amber-600 hover:bg-amber-500 px-4 py-2 text-xs font-semibold text-[#050507] transition-colors cursor-pointer"
            >
              Réinitialiser le filtre
            </button>
          </div>
        ) : (
          displayedCategories.map((category) => (
            <section key={category.id} id={`section-${category.id}`} className="space-y-5">
              <div className="space-y-1.5 pb-3 border-b border-[#1f1f26]">
                <div className="flex items-baseline gap-2.5">
                  <span className="font-mono text-sm font-semibold text-[#d97706] tabular-nums">
                    {category.index}.
                  </span>
                  <h2 className="font-display text-2xl font-bold tracking-tight text-white">
                    {category.title}
                  </h2>
                </div>
                {category.subtitle && (
                  <p className="text-sm text-[#a1a1aa]">{category.subtitle}</p>
                )}
              </div>

              {category.rules.length === 0 ? (
                <div className="surface-panel rounded-xl p-8 text-center text-sm text-[#a1a1aa]">
                  Aucune règle dans cette section pour le moment.
                </div>
              ) : (
                <div className="space-y-3">
                  {category.rules.map((rule, idx) => {
                    const isOpen = Boolean(openRuleIds[rule.id]);
                    return (
                      <div
                        key={rule.id}
                        className={`surface-panel rounded-xl transition-colors duration-150 ${
                          isOpen ? 'border-amber-700/50' : 'hover:border-amber-700/35'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => toggleRule(rule.id)}
                          aria-expanded={isOpen}
                          aria-controls={`rule-panel-${rule.id}`}
                          className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left cursor-pointer"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex items-center gap-2.5">
                              <span className="font-mono text-xs font-medium text-[#d97706] tabular-nums shrink-0">
                                {category.index}.{idx + 1}
                              </span>
                              <h3 className="font-display text-base sm:text-lg font-semibold text-white truncate">
                                {rule.title}
                              </h3>
                            </div>
                            {rule.shortDesc && (
                              <p className="text-xs sm:text-sm text-[#a1a1aa] leading-snug">
                                {rule.shortDesc}
                              </p>
                            )}
                          </div>

                          <ChevronDown
                            className={`w-5 h-5 text-[#a1a1aa] shrink-0 transition-transform duration-200 ${
                              isOpen ? 'rotate-180 text-[#d97706]' : ''
                            }`}
                          />
                        </button>

                        <div
                          id={`rule-panel-${rule.id}`}
                          className={`grid transition-all duration-200 ease-out ${
                            isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                          }`}
                        >
                          <div className="overflow-hidden">
                            <div className="border-t border-[#1f1f26] px-5 py-5 space-y-4 bg-[#07070a] rounded-b-xl">
                              <p className="text-sm text-neutral-300 leading-relaxed whitespace-pre-line">
                                {rule.details}
                              </p>

                              {rule.sanction && (
                                <div
                                  role="note"
                                  className="rounded-xl border border-red-900/55 bg-red-950/30 px-4 py-3.5 text-red-300 flex items-start gap-3"
                                >
                                  <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                                  <div className="text-xs sm:text-sm font-medium leading-relaxed">
                                    {rule.sanction}
                                  </div>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          ))
        )}
      </div>

      {lastModified?.updated_by_name && (
        <div className="pt-6 border-t border-[#1f1f26] flex justify-end">
          <p className="inline-flex flex-wrap items-center gap-1.5 text-xs text-neutral-500">
            <Clock className="w-3.5 h-3.5 shrink-0" />
            <span>Dernière modification par</span>
            <span className="font-medium text-white">
              <StyledRoleText
                text={lastModified.updated_by_name}
                html={lastModified.updated_by_role_html}
              />
            </span>
            {lastModified.updated_at && (
              <span className="tabular-nums">
                · le {formatModifiedDate(lastModified.updated_at)}
              </span>
            )}
          </p>
        </div>
      )}
    </div>
  );
}
