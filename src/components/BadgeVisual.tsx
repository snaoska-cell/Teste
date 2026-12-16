import {
  Award,
  CheckCircle2,
  Clock,
  Crown,
  Flame,
  Heart,
  Shield,
  Sparkles,
  Star,
  Ticket,
} from 'lucide-react';
import type { BadgeAttributionMode, BadgeColorKey, BadgeIconKey } from '../types';

export const BADGE_ICON_OPTIONS: { key: BadgeIconKey; label: string }[] = [
  { key: 'award', label: 'Médaille' },
  { key: 'sparkles', label: 'Éclat' },
  { key: 'crown', label: 'Couronne' },
  { key: 'shield', label: 'Bouclier' },
  { key: 'star', label: 'Étoile' },
  { key: 'flame', label: 'Flamme' },
  { key: 'check', label: 'Validé' },
  { key: 'clock', label: 'Temps' },
  { key: 'ticket', label: 'Support' },
  { key: 'heart', label: 'Cœur' },
];

export const BADGE_COLOR_META: Record<
  BadgeColorKey,
  {
    label: string;
    chipClass: string;
    iconBoxClass: string;
    cardBorderClass: string;
    swatchClass: string;
  }
> = {
  amber: {
    label: 'Ambre',
    chipClass: 'border-amber-500/35 bg-amber-500/10 text-amber-300',
    iconBoxClass: 'border-amber-500/35 bg-amber-500/15 text-amber-400',
    cardBorderClass: 'border-amber-500/30',
    swatchClass: 'bg-amber-500',
  },
  emerald: {
    label: 'Émeraude',
    chipClass: 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300',
    iconBoxClass: 'border-emerald-500/35 bg-emerald-500/15 text-emerald-400',
    cardBorderClass: 'border-emerald-500/30',
    swatchClass: 'bg-emerald-500',
  },
  sky: {
    label: 'Azur',
    chipClass: 'border-sky-500/35 bg-sky-500/10 text-sky-300',
    iconBoxClass: 'border-sky-500/35 bg-sky-500/15 text-sky-400',
    cardBorderClass: 'border-sky-500/30',
    swatchClass: 'bg-sky-500',
  },
  rose: {
    label: 'Rubis',
    chipClass: 'border-rose-500/35 bg-rose-500/10 text-rose-300',
    iconBoxClass: 'border-rose-500/35 bg-rose-500/15 text-rose-400',
    cardBorderClass: 'border-rose-500/30',
    swatchClass: 'bg-rose-500',
  },
  violet: {
    label: 'Améthyste',
    chipClass: 'border-violet-500/35 bg-violet-500/10 text-violet-300',
    iconBoxClass: 'border-violet-500/35 bg-violet-500/15 text-violet-400',
    cardBorderClass: 'border-violet-500/30',
    swatchClass: 'bg-violet-500',
  },
};

export const BADGE_MODE_META: Record<
  BadgeAttributionMode,
  { label: string; shortLabel: string; className: string }
> = {
  manual: {
    label: 'Attribution manuelle (Staff)',
    shortLabel: 'Manuel',
    className: 'border-violet-500/35 bg-violet-500/10 text-violet-300',
  },
  claimable: {
    label: 'Réclamable par le joueur',
    shortLabel: 'Réclamable',
    className: 'border-amber-500/35 bg-amber-500/10 text-amber-300',
  },
  automatic: {
    label: 'Automatique (règle)',
    shortLabel: 'Automatique',
    className: 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300',
  },
};

export function formatBadgeAwardSource(source?: 'manual' | 'claim' | 'auto' | null): string {
  if (source === 'claim') return 'Réclamé par le joueur';
  if (source === 'auto') return 'Attribution automatique';
  return 'Attribué par le staff';
}

export function BadgeIcon({
  icon,
  className = 'w-4 h-4',
}: {
  icon: BadgeIconKey;
  className?: string;
}) {
  switch (icon) {
    case 'crown':
      return <Crown className={className} />;
    case 'flame':
      return <Flame className={className} />;
    case 'shield':
      return <Shield className={className} />;
    case 'star':
      return <Star className={className} />;
    case 'sparkles':
      return <Sparkles className={className} />;
    case 'heart':
      return <Heart className={className} />;
    case 'ticket':
      return <Ticket className={className} />;
    case 'clock':
      return <Clock className={className} />;
    case 'check':
      return <CheckCircle2 className={className} />;
    default:
      return <Award className={className} />;
  }
}

export function BadgeChip({
  name,
  icon,
  color,
  title,
}: {
  name: string;
  icon: BadgeIconKey;
  color: BadgeColorKey;
  title?: string;
}) {
  const palette = BADGE_COLOR_META[color] || BADGE_COLOR_META.amber;
  return (
    <span
      title={title || name}
      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap ${palette.chipClass}`}
    >
      <BadgeIcon icon={icon} className="w-3.5 h-3.5 shrink-0" />
      <span>{name}</span>
    </span>
  );
}
