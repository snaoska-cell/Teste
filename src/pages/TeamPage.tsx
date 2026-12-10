import { ArrowRight } from 'lucide-react';
import { ResilientImage } from '../components/ResilientImage';
import anonymousAvatarImg from '../assets/images/staff_anonymous_avatar_1796819900693.jpg';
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

export function TeamPage({ onNavigate }: TeamPageProps) {
  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12 sm:py-16 space-y-12">
      {/* Page Header */}
      <div className="max-w-2xl space-y-3">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#d97706]">
          Staff Nocturna Roleplay
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
          L’équipe derrière le serveur
        </h1>
        <p className="text-sm sm:text-base text-[#a1a1aa] leading-relaxed">
          Découvrez les responsables et bénévoles qui assurent au quotidien le développement,
          l’équilibre du jeu de rôle et l’accompagnement de la communauté Nocturna Roleplay.
        </p>
      </div>

      {/* Responsive Grid of Compact Square Staff Cards (No orange ring, proportional to avatar) */}
      <div className="mx-auto max-w-4xl grid grid-cols-2 md:grid-cols-3 gap-4 sm:gap-5">
        {STAFF_MEMBERS.map((member) => (
          <article
            key={member.id}
            className="group aspect-square surface-panel surface-panel-hover rounded-2xl p-4 sm:p-5 flex flex-col items-center justify-center text-center"
          >
            {/* 1. Circular anonymous avatar without orange ring */}
            <div className="w-16 h-16 sm:w-24 sm:h-24 rounded-full border border-[#1f1f26] bg-[#050507] overflow-hidden shrink-0 transition-transform duration-200 group-hover:scale-[1.03]">
              <ResilientImage
                src={anonymousAvatarImg}
                alt={`Avatar anonyme de ${member.pseudo}`}
                className="w-full h-full rounded-full object-cover"
                fallbackLabel={member.pseudo}
              />
            </div>

            {/* 2. Member Name / Pseudo */}
            <h2 className="mt-3 sm:mt-4 font-display text-sm sm:text-lg font-bold tracking-tight text-white truncate max-w-full">
              {member.pseudo}
            </h2>

            {/* 3. Role / Function */}
            <p className={`mt-0.5 text-[11px] sm:text-xs font-semibold ${member.roleColorClass}`}>
              {member.role}
            </p>

            {/* Subtle secondary specialty line */}
            <p className="mt-1 sm:mt-1.5 text-[11px] sm:text-xs text-[#a1a1aa] max-w-[22ch] leading-snug line-clamp-2">
              {member.specialty}
            </p>
          </article>
        ))}
      </div>

      {/* Subtle Recruitment Callout */}
      <div className="surface-panel rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
        <div className="space-y-1">
          <h2 className="font-display text-lg font-semibold text-white">
            Envie d’intégrer le staff de Nocturna Roleplay ?
          </h2>
          <p className="text-sm text-[#a1a1aa]">
            Consultez nos postes ouverts et soumettez votre candidature depuis votre Espace Joueur.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('/nous-rejoindre')}
          className="inline-flex items-center gap-2 rounded-xl bg-amber-600 hover:bg-amber-500 px-5 py-2.5 text-xs font-semibold text-[#050507] shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] transition-colors duration-200 whitespace-nowrap shrink-0 cursor-pointer"
        >
          Nous rejoindre
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
