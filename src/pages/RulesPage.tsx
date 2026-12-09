import { useMemo, useState } from 'react';
import { AlertTriangle, ChevronDown, Search, X } from 'lucide-react';
import { RULE_CATEGORIES } from '../data/rulesData';

export function RulesPage() {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategoryId, setActiveCategoryId] = useState<string>(RULE_CATEGORIES[0].id);
  const [openRuleIds, setOpenRuleIds] = useState<Record<string, boolean>>({});

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const displayedCategories = useMemo(() => {
    if (!normalizedQuery) {
      return RULE_CATEGORIES.filter((cat) => cat.id === activeCategoryId);
    }

    return RULE_CATEGORIES.map((category) => {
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
    }).filter((cat) => cat.rules.length > 0);
  }, [normalizedQuery, activeCategoryId]);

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
              La Bible RP · Aetheria RP
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
              Règlement officiel du serveur
            </h1>
            <p className="text-sm sm:text-base text-[#a1a1aa] leading-relaxed">
              Prenez connaissance de l’ensemble des règles de jeu de rôle, procédures et sanctions
              applicables sur Aetheria RP. Sélectionnez une catégorie ou cliquez sur une règle pour
              afficher ses détails.
            </p>
          </div>

          <div className="flex items-center gap-2 self-start lg:self-end shrink-0">
            <button
              type="button"
              onClick={expandAllVisible}
              className="rounded-xl border border-zinc-800 bg-[#121216] px-4 py-2 text-xs font-medium text-[#e4e4e7] hover:border-zinc-700 hover:text-white transition-colors whitespace-nowrap cursor-pointer"
            >
              Tout déplier
            </button>
            <button
              type="button"
              onClick={collapseAllVisible}
              className="rounded-xl border border-zinc-800 bg-[#121216] px-4 py-2 text-xs font-medium text-[#e4e4e7] hover:border-zinc-700 hover:text-white transition-colors whitespace-nowrap cursor-pointer"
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
              className="w-full rounded-xl border border-[#1f1f26] bg-[#0c0c0f] pl-10 pr-10 py-3 text-sm text-white placeholder:text-neutral-500 focus:border-amber-600 focus:outline-none"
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

        {/* Horizontal Exclusive Tabs Bar (Single Line + Horizontal Scroll) */}
        <nav
          aria-label="Catégories du règlement"
          role="tablist"
          className="flex flex-nowrap items-center gap-2.5 overflow-x-auto pb-2"
        >
          {RULE_CATEGORIES.map((cat) => {
            const isActive = !normalizedQuery && activeCategoryId === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => handleSelectCategory(cat.id)}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold border transition-colors duration-200 whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'border-amber-700 bg-amber-600 text-[#050507]'
                    : 'border-[#1f1f26] bg-[#0c0c0f] text-[#a1a1aa] hover:border-zinc-700 hover:text-white'
                }`}
              >
                <span className="font-mono tabular-nums opacity-80">{cat.index}.</span>
                <span>{cat.title}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Exclusive Active Section (or Cross-Section Search Results) */}
      <div className="space-y-12">
        {displayedCategories.length === 0 ? (
          <div className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-12 text-center space-y-4">
            <p className="text-base font-semibold text-white">
              Aucune règle ne correspond à « {searchQuery} ».
            </p>
            <p className="text-sm text-[#a1a1aa]">
              Essayez avec un autre mot-clé comme « Metagaming », « LSPD », « Otage » ou « PIT ».
            </p>
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="rounded-xl bg-amber-600 hover:bg-amber-700 px-4 py-2 text-xs font-semibold text-[#050507] transition-colors cursor-pointer"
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
                <p className="text-sm text-[#a1a1aa]">{category.subtitle}</p>
              </div>

              <div className="space-y-3">
                {category.rules.map((rule, idx) => {
                  const isOpen = Boolean(openRuleIds[rule.id]);
                  return (
                    <div
                      key={rule.id}
                      className={`rounded-xl border transition-colors ${
                        isOpen
                          ? 'border-amber-700/45 bg-[#0c0c0f]'
                          : 'border-[#1f1f26] bg-[#0c0c0f] hover:border-zinc-700'
                      }`}
                    >
                      {/* Accordion Trigger Button */}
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
                          <p className="text-xs sm:text-sm text-[#a1a1aa] leading-snug">
                            {rule.shortDesc}
                          </p>
                        </div>

                        <ChevronDown
                          className={`w-5 h-5 text-[#a1a1aa] shrink-0 transition-transform duration-200 ${
                            isOpen ? 'rotate-180 text-[#d97706]' : ''
                          }`}
                        />
                      </button>

                      {/* Smooth Expandable Details — Clean 2-Block Structure */}
                      <div
                        id={`rule-panel-${rule.id}`}
                        className={`grid transition-all duration-200 ease-out ${
                          isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                        }`}
                      >
                        <div className="overflow-hidden">
                          <div className="border-t border-[#1f1f26] px-5 py-5 space-y-4 bg-[#08080b] rounded-b-xl">
                            {/* 1. Explication de la règle */}
                            <p className="text-sm text-neutral-300 leading-relaxed">
                              {rule.details}
                            </p>

                            {/* 2. Encart rouge indiquant la Sanction prévue */}
                            <div
                              role="note"
                              className="rounded-xl border border-red-900/60 bg-red-950/35 px-4 py-3.5 text-red-300 flex items-start gap-3"
                            >
                              <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                              <div className="text-xs sm:text-sm font-medium leading-relaxed">
                                {rule.sanction}
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))
        )}
      </div>
    </div>
  );
}
