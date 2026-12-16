import { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { ResilientImage } from '../components/ResilientImage';
import { StyledRoleText } from '../components/StyledRoleText';
import { apiFetch } from '../lib/api';
import rubenFounderImg from '../assets/images/ruben_shelby_smoking_1796994044573.jpg';
import anonymousAvatarImg from '../assets/images/staff_anonymous_avatar_1796819900693.jpg';
import type { PageRoute, TeamMemberItem } from '../types';

interface TeamPageProps {
  onNavigate: (route: PageRoute) => void;
}

function getRoleTextColor(_color: string): string {
  return 'text-white';
}

function isSafeHttpUrl(url: string): boolean {
  return /^https?:\/\//i.test(url.trim());
}

const FALLBACK_MEMBERS: TeamMemberItem[] = [
  {
    id: 1,
    name: 'Ruben',
    role_id: 'fondateur',
    role_name: 'Fondateur',
    role_color: 'amber',
    role_name_html:
      '<span style="color: #ff5600; background: transparent url(/assets/sparkles.gif); text-shadow: 0 0 8px currentColor;">{name}</span>',
    is_founder: true,
    specialty: 'Direction générale & Univers Horreur',
    avatar_url: 'https://media.giphy.com/media/24pBw18bgHMPu/giphy.gif',
    sort_order: 1,
  },
  {
    id: 2,
    name: 'SorenMercer',
    role_id: 'administrateur',
    role_name: 'Administrateur',
    role_color: 'rose',
    role_name_html:
      '<span style="color: #ff00ec; background: transparent url(/assets/sparkles.gif); text-shadow: 0 0 8px currentColor;">{name}</span>',
    is_founder: false,
    specialty: 'Modération & Communauté Horreur',
    avatar_url: '',
    sort_order: 2,
  },
];

export function TeamPage({ onNavigate }: TeamPageProps) {
  const [members, setMembers] = useState<TeamMemberItem[]>(FALLBACK_MEMBERS);

  useEffect(() => {
    let active = true;
    apiFetch<{ members: TeamMemberItem[] }>('/api/team')
      .then((res) => {
        if (active && Array.isArray(res.members)) {
          setMembers(res.members);
        }
      })
      .catch(() => {
        // Keep fallback members if temporarily unreachable
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12 sm:py-16 space-y-12">
      {/* Page Header */}
      <div className="mx-auto max-w-2xl text-center space-y-3">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-amber-400">
          Staff Nocturna
        </p>
        <h1
          className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white"
          style={{ textWrap: 'balance' }}
        >
          L’équipe derrière le serveur
        </h1>
        <p className="text-sm sm:text-base text-zinc-400 leading-relaxed">
          Découvrez les responsables et bénévoles qui assurent au quotidien l’animation des salons
          horreur, la modération et l’accompagnement de la communauté Nocturna.
        </p>
      </div>

      {/* Vertical Stack of Square Staff Cards (no separate group sections, stacked vertically) */}
      {members.length === 0 ? (
        <div className="mx-auto max-w-md rounded-2xl border border-[#1f1f26] bg-[#0c0c0f] p-8 text-center text-sm text-[#a1a1aa]">
          Aucun membre configuré dans l’équipe pour le moment.
        </div>
      ) : (
        <div className="mx-auto w-full max-w-[260px] sm:max-w-[280px] flex flex-col gap-5">
          {members.map((member) => {
            const customUrl = isSafeHttpUrl(member.avatar_url) ? member.avatar_url.trim() : '';
            const defaultAvatar =
              member.is_founder || member.name.trim().toLowerCase() === 'ruben'
                ? rubenFounderImg
                : anonymousAvatarImg;
            const avatarSrc = customUrl || defaultAvatar;

            return (
              <article
                key={member.id}
                className="group aspect-square surface-panel surface-panel-hover rounded-2xl p-5 flex flex-col items-center justify-center text-center"
              >
                <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full border border-[#262834] bg-[#07070a] overflow-hidden shrink-0 transition-transform duration-200 group-hover:scale-[1.04]">
                  <ResilientImage
                    src={avatarSrc}
                    alt={`Portrait de ${member.name}`}
                    className="w-full h-full object-cover object-top"
                    fallbackLabel={member.name}
                  />
                </div>

                <h2 className="mt-3.5 font-display text-base sm:text-lg font-bold tracking-tight text-white max-w-full break-words px-1">
                  <StyledRoleText text={member.name} html={member.role_name_html} />
                </h2>

                <p className={`mt-0.5 text-xs font-semibold px-1 ${getRoleTextColor(member.role_color)}`}>
                  <StyledRoleText text={member.role_name} html={member.role_name_html} />
                </p>

                {member.specialty && (
                  <p className="mt-1.5 text-xs text-[#a1a1aa] max-w-[22ch] leading-snug line-clamp-2">
                    {member.specialty}
                  </p>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Subtle Recruitment Callout */}
      <div className="surface-panel rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
        <div className="space-y-1">
          <h2 className="font-display text-lg font-semibold text-white">
            Envie d’intégrer le staff de Nocturna ?
          </h2>
          <p className="text-sm text-[#a1a1aa]">
            Consultez nos postes ouverts et soumettez votre candidature depuis votre Espace Membre.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('/nous-rejoindre')}
          className="btn-primary-amber inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
        >
          Nous rejoindre
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
