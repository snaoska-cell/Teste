import { ArrowRight, ShieldCheck, Users, Compass, Mail } from 'lucide-react';
import type { PageRoute, UserProfile } from '../types';
import { ResilientImage } from '../components/ResilientImage';

interface HomePageProps {
  onNavigate: (route: PageRoute) => void;
  user: UserProfile | null;
}

export function HomePage({ onNavigate, user }: HomePageProps) {
  return (
    <div className="space-y-24 pb-24">
      {/* Immersive Hero Section with Centered Legend & Matte Copper-Amber Stats */}
      <section className="relative overflow-hidden border-b border-[#1f1f26] bg-[#050507]">
        <div className="pointer-events-none absolute inset-0">
          <ResilientImage
            src="/src/assets/images/hero_aetheria_city_1796778232057.jpg"
            alt="Panorama nocturne de la métropole Aetheria RP"
            className="h-full w-full object-cover opacity-22"
            fallbackLabel="Panorama Aetheria RP"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#050507]/88 via-[#050507]/80 to-[#050507]" />
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(180,83,9,0.08),transparent_60%)]" />
        </div>

        <div className="relative mx-auto max-w-6xl px-4 sm:px-6 pt-16 pb-16 lg:pt-24 lg:pb-20 space-y-14">
          <div className="mx-auto max-w-3xl text-center space-y-5">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#d97706]">
              Serveur Roleplay Francophone · Saison 03
            </p>
            <h1
              className="font-display font-bold tracking-tight text-white leading-[1.08] mx-auto"
              style={{ fontSize: 'clamp(2.25rem, 4.4vw, 3.75rem)', textWrap: 'balance' }}
            >
              L’univers Aetheria RP, bâti pour l’immersion durable.
            </h1>
            <p className="text-base sm:text-lg leading-relaxed text-[#a1a1aa] max-w-2xl mx-auto">
              Évoluez dans une métropole vivante dotée d’une économie maîtrisée, de factions
              structurées et d’une équipe d’encadrement attentive. Découvrez le règlement, nos
              postes ouverts et votre Espace Joueur.
            </p>
          </div>

          {/* Key Statistics Bar at Bottom of Hero */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f]/95 px-6 py-5 text-center backdrop-blur-sm">
              <div className="font-display text-3xl sm:text-4xl font-bold text-[#d97706] tabular-nums">
                1200+
              </div>
              <div className="mt-1.5 text-xs sm:text-sm text-[#a1a1aa]">
                Joueurs actifs & inscrits
              </div>
            </div>
            <div className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f]/95 px-6 py-5 text-center backdrop-blur-sm">
              <div className="font-display text-3xl sm:text-4xl font-bold text-[#d97706] tabular-nums">
                40
              </div>
              <div className="mt-1.5 text-xs sm:text-sm text-[#a1a1aa]">
                Factions & entreprises
              </div>
            </div>
            <div className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f]/95 px-6 py-5 text-center backdrop-blur-sm">
              <div className="font-display text-3xl sm:text-4xl font-bold text-[#d97706] tabular-nums">
                24/7
              </div>
              <div className="mt-1.5 text-xs sm:text-sm text-[#a1a1aa]">
                Modération & support
              </div>
            </div>
            <div className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f]/95 px-6 py-5 text-center backdrop-blur-sm">
              <div className="font-display text-3xl sm:text-4xl font-bold text-[#d97706] tabular-nums">
                128
              </div>
              <div className="mt-1.5 text-xs sm:text-sm text-[#a1a1aa]">
                Slots serveur haute fréquence
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Core Pillars Section */}
      <section className="mx-auto max-w-6xl px-4 sm:px-6 space-y-12">
        <div className="max-w-2xl space-y-3">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#d97706]">
            Architecture du Monde
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
            Un serveur pensé pour le jeu de rôle exigeant
          </h2>
          <p className="text-sm sm:text-base text-[#a1a1aa] leading-relaxed">
            Chaque système sur Aetheria RP repose sur l’équilibre entre liberté narrative, outils
            sur mesure et accompagnement constant de la communauté.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-7 overflow-hidden rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] flex flex-col">
            <div className="aspect-[16/10] w-full overflow-hidden">
              <ResilientImage
                src="/src/assets/images/world_district_night_1796778232464.jpg"
                alt="Quartier urbain de nuit sur Aetheria RP"
                className="h-full w-full object-cover"
                fallbackLabel="Quartier Nord"
              />
            </div>
            <div className="p-6 sm:p-8 space-y-3 flex-1 flex flex-col justify-between">
              <div className="space-y-3">
                <span className="text-xs font-semibold text-[#d97706]">01. Économie & Vie Civile</span>
                <h3 className="font-display text-xl font-semibold text-white">
                  Quartiers dynamiques et entreprises gérées par les joueurs
                </h3>
                <p className="text-sm text-[#a1a1aa] leading-relaxed">
                  De la reprise de commerces locaux aux opérations logistiques complexes, chaque
                  citoyen influence directement le tissu économique et politique de la ville.
                </p>
              </div>
              <div className="pt-4 flex items-center gap-6 text-xs text-[#a1a1aa]">
                <span className="inline-flex items-center gap-1.5">
                  <Compass className="w-3.5 h-3.5 text-[#b45309]" />
                  Zones détaillées
                </span>
                <span>·</span>
                <span className="inline-flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-[#b45309]" />
                  Factions légales & illégales
                </span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 overflow-hidden rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] flex flex-col">
            <div className="aspect-[4/3] w-full overflow-hidden">
              <ResilientImage
                src="/src/assets/images/world_command_center_1796778232542.jpg"
                alt="Centre de coordination technique et modération d'Aetheria RP"
                className="h-full w-full object-cover"
                fallbackLabel="Centre Opérationnel"
              />
            </div>
            <div className="p-6 sm:p-8 space-y-4 flex-1 flex flex-col justify-between">
              <div className="space-y-3">
                <span className="text-xs font-semibold text-[#d97706]">
                  02. Encadrement & Technique
                </span>
                <h3 className="font-display text-xl font-semibold text-white">
                  Une équipe staff réactive et transparente
                </h3>
                <p className="text-sm text-[#a1a1aa] leading-relaxed">
                  Nos développeurs, helpers et rédacteurs collaborent au quotidien pour maintenir un
                  environnement sain, sans abus et techniquement fluide.
                </p>
              </div>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => onNavigate('/nous-rejoindre')}
                  className="inline-flex items-center gap-2 rounded-xl bg-amber-600 hover:bg-amber-700 px-4 py-2.5 text-xs font-semibold text-[#050507] transition-colors duration-200 cursor-pointer"
                >
                  Nous rejoindre
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Conversion / Contact & Player Portal Callout */}
      <section className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-8 sm:p-12 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8">
          <div className="space-y-3 max-w-2xl">
            <span className="text-xs font-semibold text-[#d97706]">03. Rejoindre l’aventure</span>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
              Prêt à contribuer au développement d’Aetheria RP ?
            </h2>
            <p className="text-sm sm:text-base text-[#a1a1aa] leading-relaxed">
              Créez votre Espace Joueur vérifié pour nous rejoindre, suivre l’avancement de vos
              candidatures ou contacter directement notre administration.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('/espace-joueur')}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-600 hover:bg-amber-700 px-5 py-3 text-sm font-semibold text-[#050507] transition-colors duration-200 whitespace-nowrap cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              {user ? 'Mon Espace Joueur' : 'Créer un compte'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/contact')}
              className="inline-flex items-center gap-2 rounded-xl border border-zinc-800 bg-[#121216] px-5 py-3 text-sm font-semibold text-[#e4e4e7] hover:border-zinc-700 hover:text-white transition-colors whitespace-nowrap cursor-pointer"
            >
              <Mail className="w-4 h-4" />
              Nous contacter
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
