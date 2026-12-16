import { ArrowRight, BookOpen, Compass, ShieldCheck, Ticket, Users } from 'lucide-react';
import type { PageRoute, UserProfile } from '../types';
import { ResilientImage } from '../components/ResilientImage';
import heroCityImg from '../assets/images/hero_aetheria_city_1796778232057.jpg';
import worldDistrictImg from '../assets/images/world_district_night_1796778232464.jpg';
import worldCommandImg from '../assets/images/world_command_center_1796778232542.jpg';

interface HomePageProps {
  onNavigate: (route: PageRoute) => void;
  user: UserProfile | null;
}

export function HomePage({ onNavigate, user }: HomePageProps) {
  return (
    <div className="space-y-24 pb-24">
      {/* Strong Dark Hero Section without Text/Button Gradients */}
      <section className="relative overflow-hidden border-b border-[#1f212b] bg-[#07070a]">
        <div className="pointer-events-none absolute inset-0">
          <ResilientImage
            src={heroCityImg}
            alt="Ambiance nocturne du réseau Nocturna Horreur"
            className="h-full w-full object-cover object-center opacity-50 scale-[1.01]"
            fallbackLabel="Nocturna Horreur"
          />
          <div className="absolute inset-0 bg-[#07070a]/60" />
        </div>

        <div className="relative mx-auto max-w-6xl px-4 sm:px-6 pt-20 pb-16 lg:pt-28 lg:pb-20 space-y-14">
          <div className="mx-auto max-w-3xl text-center space-y-6">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-amber-500">
              Réseau Social Fan d’Horreur · Serveur Unique
            </p>
            <h1
              className="font-display font-bold tracking-tight text-white leading-[1.06] mx-auto drop-shadow-[0_4px_24px_rgba(0,0,0,0.8)]"
              style={{ fontSize: 'clamp(2.35rem, 4.7vw, 4rem)', textWrap: 'balance' }}
            >
              L’univers Nocturna, bâti pour{' '}
              <span className="text-amber-500">les passionnés d’horreur.</span>
            </h1>
            <p className="text-base sm:text-lg leading-relaxed text-zinc-200/90 max-w-2xl mx-auto">
              Rejoignez un espace sombre style Discord dédié à l’épouvante : salons thématiques,
              scénarios à choix multiples, récits nocturnes et équipe d’encadrement attentive.
              Découvrez la charte, nos postes ouverts et votre Espace Membre.
            </p>

            {/* Primary Focal Hero CTAs */}
            <div className="flex flex-wrap items-center justify-center gap-3.5 pt-2">
              <button
                type="button"
                onClick={() => onNavigate('/espace-joueur')}
                className="btn-primary-amber inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-semibold whitespace-nowrap cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" />
                {user ? 'Mon Espace Membre' : 'Créer un compte'}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/reglement')}
                className="btn-obsidian inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-semibold whitespace-nowrap cursor-pointer"
              >
                <BookOpen className="w-4 h-4 text-amber-500" />
                Explorer la charte
              </button>
            </div>
          </div>

          {/* Unified Architectural 4-Column Metric Strip */}
          <div className="surface-panel rounded-2xl grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#1f212b] overflow-hidden">
            <div className="px-6 py-6 text-center transition-colors hover:bg-white/[0.02]">
              <div className="font-display text-3xl sm:text-4xl font-bold text-amber-500 tabular-nums">
                4
              </div>
              <div className="mt-1.5 text-xs sm:text-sm text-zinc-400">
                Salons dédiés horreur
              </div>
            </div>
            <div className="px-6 py-6 text-center transition-colors hover:bg-white/[0.02]">
              <div className="font-display text-3xl sm:text-4xl font-bold text-amber-500 tabular-nums">
                1
              </div>
              <div className="mt-1.5 text-xs sm:text-sm text-zinc-400">
                Serveur officiel unifié
              </div>
            </div>
            <div className="px-6 py-6 text-center transition-colors hover:bg-white/[0.02]">
              <div className="font-display text-3xl sm:text-4xl font-bold text-amber-500 tabular-nums">
                24/7
              </div>
              <div className="mt-1.5 text-xs sm:text-sm text-zinc-400">
                Modération &amp; support
              </div>
            </div>
            <div className="px-6 py-6 text-center transition-colors hover:bg-white/[0.02]">
              <div className="font-display text-3xl sm:text-4xl font-bold text-amber-500 tabular-nums">
                Live
              </div>
              <div className="mt-1.5 text-xs sm:text-sm text-zinc-400">
                Choix multiples &amp; votes
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Core Pillars Section (Asymmetric 7/5 Showcase) */}
      <section className="mx-auto max-w-6xl px-4 sm:px-6 space-y-10">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="max-w-2xl space-y-3">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-amber-500">
              Architecture Communautaire
            </p>
            <h2
              className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-white"
              style={{ textWrap: 'balance' }}
            >
              Une app sociale sombre pensée pour les fans d’horreur
            </h2>
            <p className="text-sm sm:text-base text-zinc-400 leading-relaxed">
              Chaque salon sur Nocturna repose sur l’immersion horrifique, les décisions collectives
              à choix multiples et un encadrement attentif de la communauté.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/qui-sommes-nous')}
            className="inline-flex items-center gap-2 text-xs font-semibold text-amber-500 hover:text-amber-400 transition-colors self-start md:self-auto whitespace-nowrap cursor-pointer"
          >
            Découvrir notre histoire
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-7 surface-panel surface-panel-hover overflow-hidden rounded-2xl flex flex-col group">
            <div className="relative aspect-[16/10] w-full overflow-hidden border-b border-[#1f212b]">
              <ResilientImage
                src={worldDistrictImg}
                alt="Ambiance urbaine sombre sur Nocturna Horreur"
                className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                fallbackLabel="Salons Horreur"
              />
            </div>
            <div className="p-6 sm:p-8 space-y-4 flex-1 flex flex-col justify-between">
              <div className="space-y-3">
                <span className="text-xs font-semibold text-amber-500">
                  01. Salons Horreur &amp; Choix Multiples
                </span>
                <h3 className="font-display text-xl sm:text-2xl font-semibold text-white">
                  Survie interactive, récits d’épouvante et théories paranormales
                </h3>
                <p className="text-sm text-zinc-400 leading-relaxed">
                  Votez sur la suite des scénarios d’horreur en direct, partagez vos creepypastas,
                  anomalies nocturnes et recommandations cinéma ou jeux vidéo dans des salons dédiés.
                </p>
              </div>
              <div className="pt-4 border-t border-[#1f212b] flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-zinc-400">
                <span className="inline-flex items-center gap-1.5">
                  <Compass className="w-3.5 h-3.5 text-amber-500" />
                  Scénarios à choix
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-amber-500" />
                  Récits &amp; enquêtes
                </span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 surface-panel surface-panel-hover overflow-hidden rounded-2xl flex flex-col group">
            <div className="relative aspect-[4/3] w-full overflow-hidden border-b border-[#1f212b]">
              <ResilientImage
                src={worldCommandImg}
                alt="Centre de coordination technique et modération de Nocturna"
                className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                fallbackLabel="Modération Nocturna"
              />
            </div>
            <div className="p-6 sm:p-8 space-y-4 flex-1 flex flex-col justify-between">
              <div className="space-y-3">
                <span className="text-xs font-semibold text-amber-500">
                  02. Encadrement &amp; Modération
                </span>
                <h3 className="font-display text-xl sm:text-2xl font-semibold text-white">
                  Une équipe staff réactive et transparente
                </h3>
                <p className="text-sm text-zinc-400 leading-relaxed">
                  Nos animateurs, helpers et modérateurs collaborent au quotidien pour animer les
                  salons horreur, gérer les fermetures ciblées et maintenir un espace sain.
                </p>
              </div>
              <div className="pt-2 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate('/nous-rejoindre')}
                  className="btn-primary-amber inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold cursor-pointer"
                >
                  Nous rejoindre
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/equipe')}
                  className="btn-obsidian inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold cursor-pointer"
                >
                  Voir l’équipe
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Architectural Standards Strip */}
      <section className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="surface-panel rounded-2xl grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-[#1f212b] overflow-hidden">
          <div className="p-7 sm:p-8 space-y-3">
            <span className="font-mono text-xs font-semibold text-amber-500 tabular-nums">01</span>
            <h3 className="font-display text-lg font-semibold text-white">
              Charte lisible &amp; équitable
            </h3>
            <p className="text-sm text-zinc-400 leading-relaxed">
              Des règles claires sur les spoilers, l’horreur fictive et les salons, applicables à tous
              sans favoritisme.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('/reglement')}
              className="inline-flex items-center gap-1.5 pt-1 text-xs font-semibold text-amber-500 hover:text-amber-400 transition-colors cursor-pointer"
            >
              Consulter la charte
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="p-7 sm:p-8 space-y-3">
            <span className="font-mono text-xs font-semibold text-amber-500 tabular-nums">02</span>
            <h3 className="font-display text-lg font-semibold text-white">
              Recrutement structuré
            </h3>
            <p className="text-sm text-zinc-400 leading-relaxed">
              Postulez aux postes staff ouverts et suivez l’évaluation complète de votre dossier en
              temps réel.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('/nous-rejoindre')}
              className="inline-flex items-center gap-1.5 pt-1 text-xs font-semibold text-amber-500 hover:text-amber-400 transition-colors cursor-pointer"
            >
              Voir les postes ouverts
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="p-7 sm:p-8 space-y-3">
            <span className="font-mono text-xs font-semibold text-amber-500 tabular-nums">03</span>
            <h3 className="font-display text-lg font-semibold text-white">
              Espace Membre centralisé
            </h3>
            <p className="text-sm text-zinc-400 leading-relaxed">
              Gérez votre profil, sécurité 2FA, badges et échanges support directement depuis votre
              compte vérifié.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('/espace-joueur')}
              className="inline-flex items-center gap-1.5 pt-1 text-xs font-semibold text-amber-500 hover:text-amber-400 transition-colors cursor-pointer"
            >
              {user ? 'Ouvrir mon compte' : 'Accéder à l’Espace Membre'}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* Conversion / Contact & Member Portal Callout */}
      <section className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="surface-panel rounded-2xl p-8 sm:p-12 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8">
          <div className="space-y-3 max-w-2xl">
            <span className="text-xs font-semibold uppercase tracking-[0.16em] text-amber-500">
              Rejoindre la communauté
            </span>
            <h2
              className="font-display text-2xl sm:text-3xl font-bold text-white"
              style={{ textWrap: 'balance' }}
            >
              Prêt à rejoindre le réseau d’horreur Nocturna ?
            </h2>
            <p className="text-sm sm:text-base text-zinc-300/90 leading-relaxed">
              Créez votre compte vérifié pour publier dans les salons horreur, voter aux scénarios
              ou ouvrir un ticket directement auprès de notre équipe.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('/espace-joueur')}
              className="btn-primary-amber inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold whitespace-nowrap cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              {user ? 'Mon Espace Membre' : 'Créer un compte'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/contact')}
              className="btn-obsidian inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold whitespace-nowrap cursor-pointer"
            >
              <Ticket className="w-4 h-4 text-amber-500" />
              Nous contacter
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
