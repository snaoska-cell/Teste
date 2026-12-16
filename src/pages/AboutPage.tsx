import { ArrowRight, BookOpen, Flame, HeartHandshake, Shield, Users } from 'lucide-react';
import type { PageRoute } from '../types';

interface AboutPageProps {
  onNavigate: (route: PageRoute) => void;
}

export function AboutPage({ onNavigate }: AboutPageProps) {
  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12 sm:py-16 space-y-12">
      {/* Clean Typographic Header */}
      <div className="max-w-2xl space-y-3 pb-8 border-b border-white/[0.08]">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-amber-400">
          Qui sommes-nous · Nocturna
        </p>
        <h1
          className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white"
          style={{ textWrap: 'balance' }}
        >
          Un repaire sombre né d’une passion pour l’horreur
        </h1>
        <p className="text-sm sm:text-base text-zinc-400 leading-relaxed">
          Derrière Nocturna se cache un projet indépendant né d’une véritable passion pour
          l’horreur, les récits nocturnes et l’envie de bâtir une communauté immersive et humaine.
        </p>
      </div>

      {/* Main 2-Column Editorial Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Founder Story */}
        <article className="lg:col-span-7 surface-panel rounded-2xl p-7 sm:p-10 space-y-5">
          <div className="space-y-1.5 pb-4 border-b border-[#1f1f26]">
            <span className="text-xs font-semibold uppercase tracking-[0.16em] text-[#d97706]">
              Histoire du projet
            </span>
            <h2 className="font-display text-2xl font-bold text-white">
              Une passion devenue réalité
            </h2>
          </div>

          <div className="space-y-4 text-sm sm:text-[15px] text-neutral-300 leading-relaxed">
            <p>
              Je suis un jeune créateur passionné d’horreur, de mystères nocturnes et d’histoires
              interactives. J’ai toujours rêvé de réunir dans un même endroit sombre et épuré tous
              ceux qui aiment frissonner devant un bon récit, débattre de théories paranormales et
              décider ensemble de la suite d’un scénario.
            </p>
            <p>
              Avec Nocturna, j’ai voulu créer un réseau social style Discord à taille humaine,
              centré sur un seul serveur officiel pour éviter de disperser la communauté. L’objectif
              est simple : privilégier la qualité des histoires, les choix collectifs et le respect
              mutuel.
            </p>
            <p>
              Chaque salon de ce projet — des scénarios de survie à choix multiples jusqu’à la
              modération et au suivi des membres — est conçu avec soin pour vivre l’horreur en
              communauté, sans pollution visuelle.
            </p>
          </div>

          <div className="pt-4 border-t border-[#1f1f26] flex flex-wrap items-center justify-between gap-2 text-xs text-[#a1a1aa]">
            <span className="font-semibold text-white">Ruben — Fondateur de Nocturna</span>
            <span>Projet indépendant francophone</span>
          </div>
        </article>

        {/* Right: Values + Direct Navigation inside one clean panel */}
        <aside className="lg:col-span-5 surface-panel rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="space-y-5">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#d97706]">
              Nos engagements
            </p>

            <div className="space-y-5 divide-y divide-[#1f1f26]">
              <div className="flex items-start gap-3.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-700/35 bg-amber-600/10 text-[#d97706] mt-0.5">
                  <Flame className="w-4 h-4" />
                </span>
                <div className="space-y-1">
                  <h3 className="font-display text-sm font-bold text-white">
                    La passion de l’horreur
                  </h3>
                  <p className="text-xs text-[#a1a1aa] leading-relaxed">
                    Un réseau guidé par l’amour du storytelling horrifique, des scénarios à choix
                    multiples et des échanges nocturnes.
                  </p>
                </div>
              </div>

              <div className="pt-5 flex items-start gap-3.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-700/35 bg-amber-600/10 text-[#d97706] mt-0.5">
                  <Shield className="w-4 h-4" />
                </span>
                <div className="space-y-1">
                  <h3 className="font-display text-sm font-bold text-white">
                    Équité &amp; transparence
                  </h3>
                  <p className="text-xs text-[#a1a1aa] leading-relaxed">
                    Les mêmes règles s’appliquent à tous, membres comme équipe staff, sans
                    favoritisme ni abus.
                  </p>
                </div>
              </div>

              <div className="pt-5 flex items-start gap-3.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-700/35 bg-amber-600/10 text-[#d97706] mt-0.5">
                  <HeartHandshake className="w-4 h-4" />
                </span>
                <div className="space-y-1">
                  <h3 className="font-display text-sm font-bold text-white">
                    À l’écoute des membres
                  </h3>
                  <p className="text-xs text-[#a1a1aa] leading-relaxed">
                    La communauté grandit grâce à vos retours, vos créations d’horreur, vos votes
                    et votre implication dans les salons.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="pt-6 border-t border-white/[0.08] flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('/equipe')}
              className="btn-obsidian inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap cursor-pointer"
            >
              <Users className="w-3.5 h-3.5 text-amber-400" />
              Équipe
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/reglement')}
              className="btn-obsidian inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5 text-amber-400" />
              Règlement
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/nous-rejoindre')}
              className="btn-primary-amber inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap cursor-pointer"
            >
              Nous rejoindre
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
