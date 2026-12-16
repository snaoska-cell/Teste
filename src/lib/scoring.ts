export type ScoringCriterionKey =
  | 'q1_motivation'
  | 'q2_why_you'
  | 'q3_qualities'
  | 'q4_flaws'
  | 'q5_server_interest'
  | 'q6_team_contribution'
  | 'q7_composure'
  | 'q8_teamwork'
  | 'q9_helper_role'
  | 'q10_ambition'
  | 'q11_insults'
  | 'q12_sanction_error'
  | 'q13_staff_abuse'
  | 'q14_deathmatch'
  | 'q15_combat_log'
  | 'q16_friend_impartiality'
  | 'q17_aggressive_player'
  | 'q18_ticket_surge'
  | 'q19_new_player'
  | 'q20_colleague_disagreement';

export interface ScoringCriterionConfig {
  key: ScoringCriterionKey;
  number: number;
  part: 'A' | 'B';
  shortTitle: string;
  label: string;
  question: string;
  placeholder: string;
  maxPoints: number;
}

export const SCORING_CRITERIA: ScoringCriterionConfig[] = [
  // Partie A — 10 Questions de Motivation & Personnalité (0 à 5 points chacune = 50 points)
  {
    key: 'q1_motivation',
    number: 1,
    part: 'A',
    shortTitle: 'Motivation globale',
    label: '1. Motivation globale',
    question: "Qu'est-ce qui te motive à rejoindre l'équipe de Nocturna ?",
    placeholder: 'Explique ce qui te donne envie de t’investir au sein de la communauté horreur...',
    maxPoints: 5,
  },
  {
    key: 'q2_why_you',
    number: 2,
    part: 'A',
    shortTitle: 'Pourquoi toi',
    label: '2. Pourquoi toi',
    question: "Pourquoi devrait-on te choisir toi plutôt qu'un autre candidat ?",
    placeholder: 'Mets en avant ce qui te distingue et ta valeur ajoutée pour les salons...',
    maxPoints: 5,
  },
  {
    key: 'q3_qualities',
    number: 3,
    part: 'A',
    shortTitle: 'Qualités',
    label: '3. Qualités',
    question: 'Quelles sont tes 3 principales qualités qui feront de toi un bon membre du staff ?',
    placeholder: 'Cite 3 qualités concrètes et illustre brièvement pourquoi elles sont utiles...',
    maxPoints: 5,
  },
  {
    key: 'q4_flaws',
    number: 4,
    part: 'A',
    shortTitle: 'Défauts',
    label: '4. Défauts',
    question: 'Quels sont tes défauts et comment travailles-tu pour les améliorer ?',
    placeholder: 'Sois honnête sur tes points faibles et indique comment tu les gères...',
    maxPoints: 5,
  },
  {
    key: 'q5_server_interest',
    number: 5,
    part: 'A',
    shortTitle: 'Intérêt pour Nocturna',
    label: '5. Intérêt pour Nocturna',
    question: "Pourquoi avoir choisi Nocturna et qu'apprécies-tu le plus dans cet espace horreur ?",
    placeholder: 'Explique ce que tu apprécies dans les salons, les scénarios à choix et la communauté...',
    maxPoints: 5,
  },
  {
    key: 'q6_team_contribution',
    number: 6,
    part: 'A',
    shortTitle: "Apport à l'équipe",
    label: "6. Apport à l'équipe",
    question: "Que penses-tu pouvoir apporter de positif à la communauté et à l'équipe actuelle ?",
    placeholder: 'Décris ton apport concret (disponibilité, animation horreur, modération, accueil...)...',
    maxPoints: 5,
  },
  {
    key: 'q7_composure',
    number: 7,
    part: 'A',
    shortTitle: 'Gestion du sang-froid',
    label: '7. Gestion du sang-froid',
    question: 'Comment réagis-tu face à la pression ou à la critique lorsque tu dois prendre une décision ?',
    placeholder: 'Explique comment tu gardes ton calme et ton objectivité...',
    maxPoints: 5,
  },
  {
    key: 'q8_teamwork',
    number: 8,
    part: 'A',
    shortTitle: "Travail d'équipe",
    label: "8. Travail d'équipe",
    question: "Que signifie pour toi le travail d'équipe au sein d'un staff ?",
    placeholder: 'Parle de communication, entraide, cohésion et respect des décisions...',
    maxPoints: 5,
  },
  {
    key: 'q9_helper_role',
    number: 9,
    part: 'A',
    shortTitle: 'Rôle dans le staff',
    label: '9. Rôle dans le staff',
    question: "Selon toi, quel est le rôle exact d'un Helper / Animateur sur Nocturna et quelles sont ses limites ?",
    placeholder: 'Précise les missions d’accueil, d’animation horreur, de médiation et ce qui ne relève pas de ton grade...',
    maxPoints: 5,
  },
  {
    key: 'q10_ambition',
    number: 10,
    part: 'A',
    shortTitle: 'Ambition / Évolution',
    label: '10. Ambition / Évolution',
    question: 'Comment te vois-tu évoluer au sein de Nocturna sur le long terme ?',
    placeholder: 'Partage tes objectifs et ton envie de t’inscrire dans la durée...',
    maxPoints: 5,
  },

  // Partie B — 10 Mises en situation concrètes (0 à 5 points chacune = 50 points)
  {
    key: 'q11_insults',
    number: 11,
    part: 'B',
    shortTitle: 'Insultes dans un salon',
    label: '11. Insultes dans un salon',
    question: 'Tu vois un membre en insulter un autre dans un salon ou en commentaire : quelle est ta réaction étape par étape ?',
    placeholder: 'Détaille les étapes : intervention, apaisement, vérifications, sanction ou fermeture temporaire du salon...',
    maxPoints: 5,
  },
  {
    key: 'q12_sanction_error',
    number: 12,
    part: 'B',
    shortTitle: 'Erreur de sanction',
    label: '12. Erreur de sanction',
    question: 'Tu te rends compte que tu as sanctionné ou averti un membre par erreur : comment réagis-tu ?',
    placeholder: 'Explique ta démarche envers le membre et envers le reste du staff...',
    maxPoints: 5,
  },
  {
    key: 'q13_staff_abuse',
    number: 13,
    part: 'B',
    shortTitle: "Abus de pouvoir d'un staff",
    label: "13. Abus de pouvoir d'un staff",
    question: "Si tu vois un autre membre du staff faire de l'abus de pouvoir ou favoriser un ami, que fais-tu ?",
    placeholder: 'Indique comment tu réagis (preuves, discrétion, hiérarchie)...',
    maxPoints: 5,
  },
  {
    key: 'q14_deathmatch',
    number: 14,
    part: 'B',
    shortTitle: 'Contenu choquant / Spam',
    label: '14. Contenu choquant / Spam',
    question: 'Un membre publie soudainement du gore réel, du spam massif ou des spoilers critiques dans plusieurs salons : comment interviens-tu ?',
    placeholder: 'Décris ta réactivité, le verrouillage du salon si tu en as la permission et la protection de la communauté...',
    maxPoints: 5,
  },
  {
    key: 'q15_combat_log',
    number: 15,
    part: 'B',
    shortTitle: 'Triche aux votes / Multi-compte',
    label: '15. Triche aux votes / Multi-compte',
    question: 'Tu soupçonnes un membre d’utiliser plusieurs comptes pour manipuler les votes d’un scénario à choix multiples : comment gères-tu le cas ?',
    placeholder: 'Explique comment tu vérifies les faits, documentes et appliques la charte...',
    maxPoints: 5,
  },
  {
    key: 'q16_friend_impartiality',
    number: 16,
    part: 'B',
    shortTitle: 'Impartialité avec un ami',
    label: '16. Impartialité avec un ami',
    question: 'Un ami proche à toi enfreint la charte devant toi et te demande de fermer les yeux : quelle est ta réaction ?',
    placeholder: 'Explique comment tu assures une neutralité totale...',
    maxPoints: 5,
  },
  {
    key: 'q17_aggressive_player',
    number: 17,
    part: 'B',
    shortTitle: 'Membre agressif en ticket',
    label: '17. Membre agressif en ticket',
    question: "Un membre ouvre un ticket, t'agresse verbalement et refuse de t'écouter : comment gères-tu la situation ?",
    placeholder: 'Décris ton sang-froid, les rappels au calme et les mesures si cela persiste...',
    maxPoints: 5,
  },
  {
    key: 'q18_ticket_surge',
    number: 18,
    part: 'B',
    shortTitle: 'Affluence de tickets',
    label: '18. Affluence de tickets',
    question: 'Plusieurs tickets urgents arrivent en même temps et tu es seul connecté en staff : comment t’organises-tu ?',
    placeholder: 'Décris ta priorisation, ton efficacité et ta communication avec les membres...',
    maxPoints: 5,
  },
  {
    key: 'q19_new_player',
    number: 19,
    part: 'B',
    shortTitle: 'Nouveau membre perdu',
    label: '19. Nouveau membre perdu',
    question: 'Un tout nouveau membre qui découvre Nocturna publie dans le mauvais salon ou oublie un avertissement spoiler : comment réagis-tu ?',
    placeholder: 'Montre comment tu privilégies la pédagogie et l’accompagnement...',
    maxPoints: 5,
  },
  {
    key: 'q20_colleague_disagreement',
    number: 20,
    part: 'B',
    shortTitle: 'Désaccord avec un collègue',
    label: '20. Désaccord avec un collègue',
    question: "Tu n'es pas d'accord avec la décision ou la fermeture de salon appliquée par un collègue devant la communauté : comment gères-tu la situation ?",
    placeholder: 'Explique comment tu préserves la crédibilité du staff devant les membres et règles le point en privé...',
    maxPoints: 5,
  },
];

export const PART_A_CRITERIA = SCORING_CRITERIA.filter((c) => c.part === 'A');
export const PART_B_CRITERIA = SCORING_CRITERIA.filter((c) => c.part === 'B');

export type ApplicationScores = Record<ScoringCriterionKey, number>;

export const SCORE_PASS_THRESHOLD = 70;

export function createEmptyScores(): ApplicationScores {
  return {
    q1_motivation: 0,
    q2_why_you: 0,
    q3_qualities: 0,
    q4_flaws: 0,
    q5_server_interest: 0,
    q6_team_contribution: 0,
    q7_composure: 0,
    q8_teamwork: 0,
    q9_helper_role: 0,
    q10_ambition: 0,
    q11_insults: 0,
    q12_sanction_error: 0,
    q13_staff_abuse: 0,
    q14_deathmatch: 0,
    q15_combat_log: 0,
    q16_friend_impartiality: 0,
    q17_aggressive_player: 0,
    q18_ticket_surge: 0,
    q19_new_player: 0,
    q20_colleague_disagreement: 0,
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

export function computePartScore(scores: ApplicationScores, part: 'A' | 'B'): number {
  return SCORING_CRITERIA.filter((c) => c.part === part).reduce((acc, item) => {
    const val = scores[item.key] ?? 0;
    const clamped = Number.isInteger(val) ? Math.max(0, Math.min(item.maxPoints, val)) : 0;
    return acc + clamped;
  }, 0);
}
