import { ArrowRight } from 'lucide-react';
import { ResilientImage } from '../components/ResilientImage';
import type { PageRoute } from '../types';

interface TeamPageProps {
  onNavigate: (route: PageRoute) => void;
}

interface StaffMember {
  id: string;
  pseudo: string;
  role: string;
  roleColorClass: string;
  specialty: string;
}

const STAFF_MEMBERS: StaffMember[] = [
  {
    id: 'member-1',
    pseudo: 'KaelenVance',
    role: 'Fondateur',
    roleColorClass: 'text-[#2dd4bf]',
    specialty: 'Direction générale & Vision RP',
  },
  {
    id: 'member-2',
    pseudo: 'SorenMercer',
    role: 'Administrateur',
    roleColorClass: 'text-sky-400',
    specialty: 'Gestion communautaire & Factions',
  },
  {
    id: 'member-3',
    pseudo: 'NyxCore',
    role: 'Développeur',
    roleColorClass: 'text-emerald-400',
    specialty: 'Architecture serveur & Scripts NUI',
  },
  {
    id: 'member-4',
    pseudo: 'AureliaK',
    role: 'Modérateur',
    roleColorClass: 'text-amber-400',
    specialty: 'Arbitrage RP & Suivi des tickets',
  },
  {
    id: 'member-5',
    pseudo: 'VesperaLore',
    role: 'Rédacteur RP',
    roleColorClass: 'text-violet-400',
    specialty: 'Direction narrative & Événements',
  },
  {
    id: 'member-6',
    pseudo: 'DravenPulse',
    role: 'Support',
    roleColorClass: 'text-teal-300',
    specialty: 'Accueil whitelist & Assistance',
  },
];

const ANONYMOUS_AVATAR_URL = '/src/assets/images/staff_anonymous_avatar_1796819900693.jpg';

export function TeamPage({ onNavigate }: TeamPageProps) {
  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12 sm:py-16 space-y-12">
      {/* Page Header */}
      <div className="max-w-2xl space-y-3">
        <p className="text-xs font-medium tracking-wider text-[#2dd4bf]">
          Staff Aetheria RP
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#f4f4f7]">
          L’équipe derrière le serveur
        </h1>
        <p className="text-sm sm:text-base text-[#9898a8] leading-relaxed">
          Découvrez les responsables et bénévoles qui assurent au quotidien le développement,
          l’équilibre du jeu de rôle et l’accompagnement de la communauté Aetheria RP.
        </p>
      </div>

      {/* Responsive Grid of Square Staff Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {STAFF_MEMBERS.map((member) => (
          <article
            key={member.id}
            className="group aspect-square rounded-2xl border border-white/10 bg-[#16161e] p-6 sm:p-8 flex flex-col items-center justify-center text-center transition-colors duration-200 hover:border-[#2dd4bf]/45"
          >
            {/* 1. Luminous circular anonymous avatar */}
            <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-full p-0.5 bg-gradient-to-b from-[#2dd4bf] via-[#2dd4bf]/50 to-[#2dd4bf]/15 shadow-[0_0_28px_rgba(45,212,191,0.22)] transition-transform duration-200 group-hover:scale-[1.03]">
              <div className="w-full h-full rounded-full overflow-hidden bg-[#0f0f14]">
                <ResilientImage
                  src={ANONYMOUS_AVATAR_URL}
                  alt={`Avatar anonyme de ${member.pseudo}`}
                  className="w-full h-full object-cover"
                  fallbackLabel={member.pseudo}
                />
              </div>
            </div>

            {/* 2. Member Name / Pseudo in bold white */}
            <h2 className="mt-6 font-display text-xl font-bold tracking-tight text-[#ffffff]">
              {member.pseudo}
            </h2>

            {/* 3. Role / Function with colored text */}
            <p className={`mt-1.5 text-sm font-semibold ${member.roleColorClass}`}>
              {member.role}
            </p>

            {/* Subtle secondary specialty line */}
            <p className="mt-2 text-xs text-[#8e8ea3] max-w-[22ch] leading-relaxed">
              {member.specialty}
            </p>
          </article>
        ))}
      </div>

      {/* Subtle Recruitment Callout */}
      <div className="rounded-2xl border border-white/8 bg-[#16161e] p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
        <div className="space-y-1">
          <h2 className="font-display text-lg font-semibold text-[#f4f4f7]">
            Envie d’intégrer le staff d’Aetheria RP ?
          </h2>
          <p className="text-sm text-[#9898a8]">
            Consultez nos postes ouverts et soumettez votre candidature depuis votre Espace Joueur.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('/offres')}
          className="inline-flex items-center gap-2 rounded-lg bg-[#2dd4bf] px-4 py-2.5 text-xs font-semibold text-[#081111] hover:bg-[#5eead4] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Voir les offres
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
