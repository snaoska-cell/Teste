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
    question: "Qu'est-ce qui te motive à rejoindre l'équipe de Nocturna Roleplay en tant que Helper ?",
    placeholder: 'Explique ce qui te donne envie de t’investir au sein de l’équipe...',
    maxPoints: 5,
  },
  {
    key: 'q2_why_you',
    number: 2,
    part: 'A',
    shortTitle: 'Pourquoi toi',
    label: '2. Pourquoi toi',
    question: "Pourquoi devrait-on te choisir toi plutôt qu'un autre candidat ?",
    placeholder: 'Mets en avant ce qui te distingue et ta valeur ajoutée...',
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
    shortTitle: 'Intérêt pour le serveur',
    label: '5. Intérêt pour le serveur',
    question: "Pourquoi avoir choisi Nocturna Roleplay et qu'apprécies-tu le plus sur le serveur ?",
    placeholder: 'Explique ce que tu apprécies dans la communauté, l’univers ou le gameplay...',
    maxPoints: 5,
  },
  {
    key: 'q6_team_contribution',
    number: 6,
    part: 'A',
    shortTitle: "Apport à l'équipe",
    label: "6. Apport à l'équipe",
    question: "Que penses-tu pouvoir apporter de positif à la communauté et à l'équipe actuelle ?",
    placeholder: 'Décris ton apport concret (disponibilité, écoute, aide, organisation...)...',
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
    shortTitle: "Rôle d'un Helper",
    label: "9. Rôle d'un Helper",
    question: "Selon toi, quel est le rôle exact d'un Helper et quelles sont ses limites ?",
    placeholder: 'Précise les missions d’accueil, d’aide, de médiation et ce qui ne relève pas de ton grade...',
    maxPoints: 5,
  },
  {
    key: 'q10_ambition',
    number: 10,
    part: 'A',
    shortTitle: 'Ambition / Évolution',
    label: '10. Ambition / Évolution',
    question: 'Comment te vois-tu évoluer au sein de Nocturna Roleplay sur le long terme ?',
    placeholder: 'Partage tes objectifs et ton envie de t’inscrire dans la durée...',
    maxPoints: 5,
  },

  // Partie B — 10 Mises en situation concrètes (0 à 5 points chacune = 50 points)
  {
    key: 'q11_insults',
    number: 11,
    part: 'B',
    shortTitle: 'Insultes entre joueurs',
    label: '11. Insultes entre joueurs',
    question: 'Tu vois un joueur en insulter un autre en jeu ou sur le chat : quelle est ta réaction étape par étape ?',
    placeholder: 'Détaille les étapes : intervention, calme, vérifications, sanction ou remontée...',
    maxPoints: 5,
  },
  {
    key: 'q12_sanction_error',
    number: 12,
    part: 'B',
    shortTitle: 'Erreur de sanction',
    label: '12. Erreur de sanction',
    question: 'Tu te rends compte que tu as sanctionné ou averti un joueur par erreur : comment réagis-tu ?',
    placeholder: 'Explique ta démarche envers le joueur et envers le reste du staff...',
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
    shortTitle: 'Deathmatch / FreeKill',
    label: '14. Deathmatch / FreeKill',
    question: 'Un joueur fait du Deathmatch (DM / FreeKill) en zone fréquentée et tue plusieurs joueurs : comment interviens-tu ?',
    placeholder: 'Décris ta réactivité, la protection des victimes et la gestion du fautif...',
    maxPoints: 5,
  },
  {
    key: 'q15_combat_log',
    number: 15,
    part: 'B',
    shortTitle: 'Déconnexion en scène',
    label: '15. Déconnexion en scène',
    question: 'Un joueur quitte volontairement le jeu en pleine action pour éviter une arrestation ou un braquage : comment gères-tu le ticket ?',
    placeholder: 'Explique comment tu vérifies les faits, écoutes les parties et appliques le règlement...',
    maxPoints: 5,
  },
  {
    key: 'q16_friend_impartiality',
    number: 16,
    part: 'B',
    shortTitle: 'Impartialité avec un ami',
    label: '16. Impartialité avec un ami',
    question: 'Un ami proche à toi enfreint le règlement devant toi et te demande de fermer les yeux : quelle est ta réaction ?',
    placeholder: 'Explique comment tu assures une neutralité totale...',
    maxPoints: 5,
  },
  {
    key: 'q17_aggressive_player',
    number: 17,
    part: 'B',
    shortTitle: 'Joueur agressif en ticket',
    label: '17. Joueur agressif en ticket',
    question: "Un joueur ouvre un ticket, t'agresse verbalement et refuse de t'écouter : comment gères-tu la situation ?",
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
    placeholder: 'Décris ta priorisation, ton efficacité et ta communication avec les joueurs...',
    maxPoints: 5,
  },
  {
    key: 'q19_new_player',
    number: 19,
    part: 'B',
    shortTitle: 'Nouveau joueur perdu',
    label: '19. Nouveau joueur perdu',
    question: 'Un tout nouveau joueur qui découvre le serveur commet une petite erreur involontaire : comment réagis-tu ?',
    placeholder: 'Montre comment tu privilégies la pédagogie et l’accompagnement...',
    maxPoints: 5,
  },
  {
    key: 'q20_colleague_disagreement',
    number: 20,
    part: 'B',
    shortTitle: 'Désaccord avec un collègue',
    label: '20. Désaccord avec un collègue',
    question: "Tu n'es pas d'accord avec la sanction qu'un autre Helper souhaite appliquer devant un joueur : comment gères-tu la situation ?",
    placeholder: 'Explique comment tu préserves la crédibilité du staff devant le joueur et règles le point en privé...',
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
