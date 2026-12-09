export type ScoringCriterionKey =
  | 'availability'
  | 'why_aetheria'
  | 'motivation'
  | 'conflict_situation'
  | 'impartiality_situation'
  | 'urgency_situation';

export interface ScoringCriterionConfig {
  key: ScoringCriterionKey;
  label: string;
  maxPoints: number;
}

export const SCORING_CRITERIA: ScoringCriterionConfig[] = [
  { key: 'availability', label: 'Disponibilités & Investissement', maxPoints: 15 },
  { key: 'why_aetheria', label: 'Pourquoi Aetheria RP ?', maxPoints: 15 },
  { key: 'motivation', label: 'Motivation générale', maxPoints: 20 },
  { key: 'conflict_situation', label: 'Mise en situation 1 (Conflit joueurs)', maxPoints: 15 },
  { key: 'impartiality_situation', label: 'Mise en situation 2 (Impartialité)', maxPoints: 15 },
  { key: 'urgency_situation', label: "Mise en situation 3 (Gestion de l'urgence)", maxPoints: 20 },
];

export type ApplicationScores = Record<ScoringCriterionKey, number>;

export const SCORE_PASS_THRESHOLD = 70;

export function createEmptyScores(): ApplicationScores {
  return {
    availability: 0,
    why_aetheria: 0,
    motivation: 0,
    conflict_situation: 0,
    impartiality_situation: 0,
    urgency_situation: 0,
  };
}

export function parseScoresJson(rawJson: string | null | undefined): ApplicationScores {
  const base = createEmptyScores();
  if (!rawJson || typeof rawJson !== 'string') {
    return base;
  }
  try {
    const parsed = JSON.parse(rawJson) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return base;
    for (const item of SCORING_CRITERIA) {
      const val = Number(parsed[item.key]);
      if (Number.isInteger(val) && val >= 0 && val <= item.maxPoints) {
        base[item.key] = val;
      }
    }
    return base;
  } catch {
    return base;
  }
}

export function computeTotalScore(scores: ApplicationScores): number {
  const sum = SCORING_CRITERIA.reduce((acc, item) => {
    const val = scores[item.key] ?? 0;
    const clamped = Number.isInteger(val) ? Math.max(0, Math.min(item.maxPoints, val)) : 0;
    return acc + clamped;
  }, 0);
  return Math.max(0, Math.min(100, sum));
}
