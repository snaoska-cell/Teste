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
    roleColorClass: 'text-[#d97706]',
    specialty: 'Direction générale & Vision RP',
  },
  {
    id: 'member-2',
    pseudo: 'SorenMercer',
    role: 'Administrateur',
    roleColorClass: 'text-[#c87d2f]',
    specialty: 'Gestion communautaire & Factions',
  },
  {
    id: 'member-3',
    pseudo: 'NyxCore',
    role: 'Développeur',
    roleColorClass: 'text-[#d4923a]',
    specialty: 'Architecture serveur & Scripts NUI',
  },
  {
    id: 'member-4',
    pseudo: 'AureliaK',
    role: 'Modérateur',
    roleColorClass: 'text-[#b45309]',
    specialty: 'Arbitrage RP & Suivi des tickets',
  },
  {
    id: 'member-5',
    pseudo: 'VesperaLore',
    role: 'Rédacteur RP',
    roleColorClass: 'text-[#c87d2f]',
    specialty: 'Direction narrative & Événements',
  },
  {
    id: 'member-6',
    pseudo: 'DravenPulse',
    role: 'Helper',
    roleColorClass: 'text-[#d97706]',
    specialty: 'Accueil whitelist & Assistance',
  },
];

const ANONYMOUS_AVATAR_URL = '/src/assets/images/staff_anonymous_avatar_1796819900693.jpg';

export function TeamPage({ onNavigate }: TeamPageProps) {
  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12 sm:py-16 space-y-12">
      {/* Page Header */}
      <div className="max-w-2xl space-y-3">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#d97706]">
          Staff Aetheria RP
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
          L’équipe derrière le serveur
        </h1>
        <p className="text-sm sm:text-base text-[#a1a1aa] leading-relaxed">
          Découvrez les responsables et bénévoles qui assurent au quotidien le développement,
          l’équilibre du jeu de rôle et l’accompagnement de la communauté Aetheria RP.
        </p>
      </div>

      {/* Responsive Grid of Square Staff Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {STAFF_MEMBERS.map((member) => (
          <article
            key={member.id}
            className="group aspect-square rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-6 sm:p-8 flex flex-col items-center justify-center text-center transition-colors duration-200 hover:border-amber-700/50"
          >
            {/* 1. Matte circular anonymous avatar with muted bronze-amber ring */}
            <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-full p-0.5 bg-gradient-to-b from-amber-600/75 via-amber-800/45 to-[#1f1f26] transition-transform duration-200 group-hover:scale-[1.03]">
              <div className="w-full h-full rounded-full overflow-hidden bg-[#050507]">
                <ResilientImage
                  src={ANONYMOUS_AVATAR_URL}
                  alt={`Avatar anonyme de ${member.pseudo}`}
                  className="w-full h-full object-cover"
                  fallbackLabel={member.pseudo}
                />
              </div>
            </div>

            {/* 2. Member Name / Pseudo in pure white */}
            <h2 className="mt-6 font-display text-xl font-bold tracking-tight text-white">
              {member.pseudo}
            </h2>

            {/* 3. Role / Function with muted copper-amber tone */}
            <p className={`mt-1.5 text-sm font-semibold ${member.roleColorClass}`}>
              {member.role}
            </p>

            {/* Subtle secondary specialty line */}
            <p className="mt-2 text-xs text-[#a1a1aa] max-w-[22ch] leading-relaxed">
              {member.specialty}
            </p>
          </article>
        ))}
      </div>

      {/* Subtle Recruitment Callout */}
      <div className="rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
        <div className="space-y-1">
          <h2 className="font-display text-lg font-semibold text-white">
            Envie d’intégrer le staff d’Aetheria RP ?
          </h2>
          <p className="text-sm text-[#a1a1aa]">
            Consultez nos postes ouverts et soumettez votre candidature depuis votre Espace Joueur.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('/nous-rejoindre')}
          className="inline-flex items-center gap-2 rounded-xl bg-amber-600 hover:bg-amber-700 px-5 py-2.5 text-xs font-semibold text-[#050507] transition-colors duration-200 whitespace-nowrap shrink-0 cursor-pointer"
        >
          Nous rejoindre
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
