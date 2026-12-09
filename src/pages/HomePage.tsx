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
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-white/8">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 pt-12 pb-16 lg:pt-16 lg:pb-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
              <p className="text-xs font-medium tracking-wider text-[#2dd4bf]">
                Serveur Roleplay Francophone · Saison 03
              </p>
              <h1
                className="font-display font-bold tracking-tight text-[#f4f4f7] leading-[1.08]"
                style={{ fontSize: 'clamp(2.25rem, 4vw, 3.75rem)', textWrap: 'balance' }}
              >
                L’univers Aetheria RP, bâti pour l’immersion durable.
              </h1>
              <p className="text-base sm:text-lg leading-relaxed text-[#a8a8b8] max-w-xl">
                Évoluez dans une métropole vivante dotée d’une économie maîtrisée, de factions
                structurées et d’une équipe d’encadrement attentive. Rejoignez les rangs du staff ou
                gérez votre parcours depuis votre Espace Joueur.
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-2">
                <button
                  type="button"
                  onClick={() => onNavigate('/offres')}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#2dd4bf] px-5 py-3 text-sm font-semibold text-[#081111] hover:bg-[#5eead4] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Découvrir les offres
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/espace-joueur')}
                  className="inline-flex items-center gap-2 rounded-lg border border-white/14 bg-[#16161e] px-5 py-3 text-sm font-semibold text-[#f4f4f7] hover:border-[#2dd4bf]/60 hover:text-[#2dd4bf] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {user ? 'Accéder à mon compte' : 'Espace Joueur'}
                </button>
              </div>
            </div>

            <div className="lg:col-span-6 flex">
              <div className="relative w-full overflow-hidden rounded-2xl border border-white/10 bg-[#16161e] min-h-[280px] lg:min-h-[400px]">
                <ResilientImage
                  src="/src/assets/images/hero_aetheria_city_1796778232057.jpg"
                  alt="Panorama nocturne de la métropole Aetheria RP"
                  className="h-full w-full object-cover"
                  fallbackLabel="Panorama Aetheria RP"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0f0f14] via-[#0f0f14]/25 to-transparent" />
                <div className="absolute bottom-5 left-5 right-5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#d6d6e3]">
                  <span className="font-medium text-[#f4f4f7]">Baie Centrale d’Aetheria</span>
                  <span className="text-[#9898a8]">Recrutement staff ouvert</span>
                </div>
              </div>
            </div>
          </div>

          {/* 4-column structured facts strip below hero split */}
          <div className="mt-14 grid grid-cols-2 lg:grid-cols-4 gap-px overflow-hidden rounded-xl border border-white/8 bg-white/8">
            <div className="bg-[#13131a] px-5 py-4">
              <div className="font-mono text-xl font-semibold text-[#2dd4bf] tabular-nums">128 Slots</div>
              <div className="mt-1 text-xs text-[#9898a8]">Infrastructure dédiée haute fréquence</div>
            </div>
            <div className="bg-[#13131a] px-5 py-4">
              <div className="font-mono text-xl font-semibold text-[#f4f4f7] tabular-nums">5 Pôles</div>
              <div className="mt-1 text-xs text-[#9898a8]">Modération, Dev, Rédaction, Support, Event</div>
            </div>
            <div className="bg-[#13131a] px-5 py-4">
              <div className="font-mono text-xl font-semibold text-[#f4f4f7] tabular-nums">24 / 7</div>
              <div className="mt-1 text-xs text-[#9898a8]">Suivi en temps réel de vos candidatures</div>
            </div>
            <div className="bg-[#13131a] px-5 py-4">
              <div className="font-mono text-xl font-semibold text-[#f4f4f7] tabular-nums">Strict RP</div>
              <div className="mt-1 text-xs text-[#9898a8]">Cohérence narrative et économie réaliste</div>
            </div>
          </div>
        </div>
      </section>

      {/* Core Pillars Section */}
      <section className="mx-auto max-w-6xl px-4 sm:px-6 space-y-12">
        <div className="max-w-2xl space-y-3">
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#f4f4f7]">
            Un serveur pensé pour le jeu de rôle exigeant
          </h2>
          <p className="text-sm sm:text-base text-[#9898a8] leading-relaxed">
            Chaque système sur Aetheria RP repose sur l’équilibre entre liberté narrative, outils
            sur mesure et accompagnement constant de la communauté.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-7 overflow-hidden rounded-2xl border border-white/8 bg-[#16161e] flex flex-col">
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
                <span className="text-xs font-medium text-[#2dd4bf]">01. Économie & Vie Civile</span>
                <h3 className="font-display text-xl font-semibold text-[#f4f4f7]">
                  Quartiers dynamiques et entreprises gérées par les joueurs
                </h3>
                <p className="text-sm text-[#9898a8] leading-relaxed">
                  De la reprise de commerces locaux aux opérations logistiques complexes, chaque
                  citoyen influence directement le tissu économique et politique de la ville.
                </p>
              </div>
              <div className="pt-4 flex items-center gap-6 text-xs text-[#a8a8b8]">
                <span className="inline-flex items-center gap-1.5">
                  <Compass className="w-3.5 h-3.5 text-[#2dd4bf]" />
                  Zones détaillées
                </span>
                <span>·</span>
                <span className="inline-flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-[#2dd4bf]" />
                  Factions légales & illégales
                </span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 overflow-hidden rounded-2xl border border-white/8 bg-[#16161e] flex flex-col">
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
                <span className="text-xs font-medium text-[#2dd4bf]">02. Encadrement & Technique</span>
                <h3 className="font-display text-xl font-semibold text-[#f4f4f7]">
                  Une équipe staff réactive et transparente
                </h3>
                <p className="text-sm text-[#9898a8] leading-relaxed">
                  Nos développeurs, modérateurs et rédacteurs collaborent au quotidien pour maintenir
                  un environnement sain, sans abus et techniquement fluide.
                </p>
              </div>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => onNavigate('/offres')}
                  className="inline-flex items-center gap-2 text-sm font-semibold text-[#2dd4bf] hover:text-[#5eead4] transition-colors cursor-pointer"
                >
                  Consulter les postes ouverts
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Conversion / Contact & Player Portal Callout */}
      <section className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="rounded-2xl border border-white/10 bg-[#16161e] p-8 sm:p-12 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8">
          <div className="space-y-3 max-w-2xl">
            <span className="text-xs font-medium text-[#2dd4bf]">03. Rejoindre l’aventure</span>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#f4f4f7]">
              Prêt à contribuer au développement d’Aetheria RP ?
            </h2>
            <p className="text-sm sm:text-base text-[#9898a8] leading-relaxed">
              Créez votre Espace Joueur vérifié pour postuler à nos offres de recrutement, suivre
              l’avancement de vos dossiers ou contacter directement notre administration.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('/espace-joueur')}
              className="inline-flex items-center gap-2 rounded-lg bg-[#2dd4bf] px-5 py-3 text-sm font-semibold text-[#081111] hover:bg-[#5eead4] transition-colors whitespace-nowrap cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              {user ? 'Mon Espace Joueur' : 'Créer un compte'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/contact')}
              className="inline-flex items-center gap-2 rounded-lg border border-white/14 bg-[#0f0f14] px-5 py-3 text-sm font-semibold text-[#f4f4f7] hover:border-[#2dd4bf]/50 hover:text-[#2dd4bf] transition-colors whitespace-nowrap cursor-pointer"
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
