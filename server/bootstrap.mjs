import { DEFAULT_RULE_CATEGORIES } from './defaultRulesSeed.mjs';
import {
  ensureDbSchema,
  queryOne,
  queryAll,
  execSql,
  withTransaction,
  isDbConnectionError,
  getMysqlConfigSummary,
} from './db.mjs';
import { logMysqlError } from './mysqlErrorLogger.mjs';
import {
  hashPassword,
  DEFAULT_STAFF_ROLES,
  buildAllPermissions,
  QUESTION_KEYS,
  QUESTION_COLUMNS_SQL,
  parseDbDateMs,
} from './helpers.mjs';

const DEFAULT_RUBEN_TOMMY_GIF = 'https://media.giphy.com/media/24pBw18bgHMPu/giphy.gif';

const DEFAULT_TICKET_MACROS = [
  {
    title: 'Bienvenue — Prise en charge',
    category: 'Accueil',
    content: `Bonjour {pseudo}, bienvenue sur le support Nocturna !\n\nJe suis {staff}, membre du staff, et je vais vous aider aujourd'hui. Pouvez-vous m'expliquer votre problème ou votre demande en détail ?`,
    sort_order: 1,
  },
  {
    title: 'Vérification en cours',
    category: 'Suivi',
    content: `Merci pour ces informations {pseudo}.\n\nJe suis en train de vérifier les éléments et nos journaux de modération de mon côté, je reviens vers vous dès que possible.`,
    sort_order: 2,
  },
  {
    title: 'Demande de captures / preuves',
    category: 'Signalement',
    content: `Bonjour {pseudo},\n\nPour que je puisse traiter votre demande efficacement, pouvez-vous m'envoyer des captures d'écran ou des précisions sur le message, le salon et l'heure concernée ?`,
    sort_order: 3,
  },
  {
    title: 'Problème réglé',
    category: 'Résolution',
    content: `C'est tout bon {pseudo} ! J'ai effectué le nécessaire de mon côté.\n\nPouvez-vous vérifier sur l'application et me confirmer que tout est en ordre pour vous ?`,
    sort_order: 4,
  },
  {
    title: 'Contestation — Précisions',
    category: 'Sanction',
    content: `Bonjour {pseudo},\n\nAfin que je puisse étudier votre demande de révision, merci de me préciser la date de la sanction, la raison affichée ainsi que votre version des faits.`,
    sort_order: 5,
  },
  {
    title: 'Clôture du ticket',
    category: 'Clôture',
    content: `Tout étant résolu, je vais maintenant fermer ce ticket {pseudo}.\n\nMerci d'avoir contacté le support et bonne navigation sur Nocturna ! N'hésitez pas à ouvrir un nouveau ticket si besoin.`,
    sort_order: 6,
  },
];

const DEFAULT_RECRUITMENT_OFFERS = [
  {
    id: 'helper',
    title: 'Helper',
    department: 'Accueil & Support Communautaire',
    commitment: '',
    slots: '4 postes ouverts',
    summary:
      "Accompagnez les nouveaux membres dès leur arrivée sur Nocturna, répondez à leurs questions sur les salons horreur et assurez un support communautaire réactif.",
    requirements: [
      'Excellente connaissance du règlement de Nocturna et de l’esprit horreur',
      'Sens de l’écoute, pédagogie et patience auprès des nouveaux arrivants',
      'Maîtrise claire du français écrit et communication bienveillante',
      'Disponibilité régulière en soirée et le week-end sur les salons',
    ],
  },
  {
    id: 'developpeur',
    title: 'Développeur',
    department: 'Pôle Technique & Expérience App',
    commitment: '',
    slots: '2 postes ouverts',
    summary:
      "Concevez et optimisez les fonctionnalités sociales de Nocturna, l'expérience mobile et les formats interactifs à choix multiples.",
    requirements: [
      'Maîtrise solide de TypeScript / React / Node.js',
      'Connaissance des bases de données SQL et des flux temps réel',
      'Capacité à travailler avec Git et à documenter ses modules',
      'Sens du détail et intérêt pour l’esthétique sombre et immersive',
    ],
  },
  {
    id: 'redacteur-rp',
    title: 'Rédacteur Horreur',
    department: 'Direction Narrative & Scénarios',
    commitment: '',
    slots: '2 postes ouverts',
    summary:
      "Écrivez les scénarios d’horreur à choix multiples dans #horreur-survie, dossiers interdits, énigmes et légendes urbaines exclusives pour la communauté.",
    requirements: [
      'Qualité rédactionnelle irréprochable et créativité horrifique',
      'Maîtrise de la tension narrative (paranormal, psychologique, liminal)',
      'Capacité à concevoir des embranchements à choix multiples captivants',
      'Exemples de récits courts ou scénarios d’épouvante appréciés',
    ],
  },
  {
    id: 'support',
    title: 'Support',
    department: 'Accueil & Assistance',
    commitment: '',
    slots: '4 postes ouverts',
    summary:
      'Guidez les membres dans leur prise en main de l’application, traitez les signalements de contenus et répondez rapidement aux tickets.',
    requirements: [
      'Sens de l’écoute, patience et courtoisie en toute circonstance',
      'Bonne connaissance du règlement de Nocturna et des règles de sécurité',
      'Présence active pour le suivi des tickets et questions fréquentes',
      'Esprit d’équipe pour remonter efficacement les anomalies ou cas sensibles',
    ],
  },
  {
    id: 'animateur',
    title: 'Animateur Horreur',
    department: 'Événements & Soirées Frissons',
    commitment: '',
    slots: '2 postes ouverts',
    summary:
      'Orchestrez des soirées thématiques, marathons de récits, enquêtes collectives et grands tournois de scénarios à choix multiples.',
    requirements: [
      'Expérience en animation communautaire et création de concepts interactifs',
      'Culture horreur (cinéma, jeux vidéo, ARG, creepypastas)',
      'Force de proposition pour dynamiser les salons #horreur-*',
      'Disponibilité lors des soirées communautaires (20h - 00h)',
    ],
  },
];

function buildSampleAnswers(prefix) {
  return {
    q1_motivation: `${prefix} Je souhaite rejoindre le staff de Nocturna pour accompagner les membres au quotidien, accueillir les nouveaux fans d’horreur et maintenir une ambiance sereine.`,
    q2_why_you: `${prefix} Je suis très calme, impartial, présent régulièrement en soirée et capable de rédiger des réponses claires et structurées.`,
    q3_qualities: `${prefix} Écoute active, sang-froid dans les échanges tendus et rigueur dans l'application de la charte communautaire.`,
    q4_flaws: `${prefix} Je prends parfois un peu trop de temps pour vérifier chaque preuve avant de trancher, mais j'apprends à gagner en efficacité tout en restant juste.`,
    q5_server_interest: `${prefix} L'ambiance sombre style Discord, les salons dédiés à l'horreur, les scénarios à choix multiples et la qualité des récits sur Nocturna me plaisent beaucoup.`,
    q6_team_contribution: `${prefix} Une présence fiable aux heures de pointe, de la pédagogie envers les nouveaux membres et un vrai esprit d'entraide entre collègues.`,
    q7_composure: `${prefix} Je prends du recul, je laisse la personne s'exprimer sans l'interrompre et je m'appuie uniquement sur des faits vérifiables.`,
    q8_teamwork: `${prefix} C'est communiquer avec transparence, demander l'avis d'un collègue en cas de doute et rester solidaires devant la communauté.`,
    q9_helper_role: `${prefix} Le Helper oriente, explique la charte des salons, résout les premiers tickets simples et remonte les dossiers complexes aux modérateurs ou administrateurs.`,
    q10_ambition: `${prefix} M'investir durablement sur Nocturna, progresser étape par étape selon la confiance de l'équipe et contribuer à l'animation des salons horreur.`,
    q11_insults: `${prefix} J'interviens immédiatement pour stopper l'escalade, j'invite les deux membres au calme, je vérifie l'historique et j'applique un rappel ou une sanction adaptée.`,
    q12_sanction_error: `${prefix} Je reconnais immédiatement mon erreur avec humilité, je retire la sanction, je présente mes excuses au membre et j'en informe un responsable staff.`,
    q13_staff_abuse: `${prefix} Je conserve des captures/logs précis sans créer de conflit public, puis je transmets immédiatement les éléments en privé à un administrateur.`,
    q14_deathmatch: `${prefix} Je supprime immédiatement les contenus choquants ou illégaux, je ferme temporairement le salon concerné si nécessaire et j'applique la sanction prévue.`,
    q15_combat_log: `${prefix} Je vérifie l'origine des votes suspects et l'activité des comptes impliqués, j'écoute la version des membres concernés puis j'annule les votes frauduleux si avéré.`,
    q16_friend_impartiality: `${prefix} Aucun favoritisme : j'applique exactement la même règle que pour n'importe quel autre membre, ou je passe le ticket à un collègue pour garantir une neutralité totale.`,
    q17_aggressive_player: `${prefix} Je reste posé et courtois, je lui demande calmement de baisser d'un ton pour qu'on avance ; s'il continue à insulter, je clôture l'échange et sanctionne selon la charte.`,
    q18_ticket_surge: `${prefix} Je trie d'abord les urgences (contenu interdit, harcèlement ou salon à verrouiller), j'envoie un court message d'attente aux autres et je traite chaque dossier méthodiquement.`,
    q19_new_player: `${prefix} Je privilégie la pédagogie : j'explique calmement le thème du salon ou l'avertissement spoiler sans sanctionner durement et je l'oriente vers la charte.`,
    q20_colleague_disagreement: `${prefix} Je ne contredis jamais un collègue devant un membre pour préserver la crédibilité du staff ; j'en discute ensuite calmement avec lui en privé.`,
  };
}

let dbReady = false;
let dbInitPromise = null;
let lastDbError = null;
let lastFailedAttemptMs = 0;
const RETRY_COOLDOWN_MS = 15000;

export function getDbStatus() {
  const cfg = getMysqlConfigSummary();
  return {
    ready: dbReady,
    host: cfg.host,
    port: cfg.port,
    user: cfg.user,
    database: cfg.database,
    lastError: lastDbError,
  };
}

async function seedMysqlData() {
  // Singleton rows
  await execSql('INSERT IGNORE INTO discord_webhook_settings (id, enabled) VALUES (1, 0)');
  await execSql(
    "INSERT IGNORE INTO smtp_config (id, smtp_email, smtp_pass) VALUES (1, 'pereiraruben134@gmail.com', 'qwvtsfkcryqpveig')"
  );

  // Staff roles (ordered hierarchy + HTML styles)
  const existingRolesRow = await queryOne('SELECT COUNT(*) AS count FROM staff_roles');
  if (Number(existingRolesRow?.count || 0) === 0) {
    await withTransaction(async (conn) => {
      for (const r of DEFAULT_STAFF_ROLES) {
        await execSql(
          `INSERT IGNORE INTO staff_roles (id, name, color, name_html, permissions_json, is_founder, is_system, sort_order)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            r.id,
            r.name,
            r.color,
            typeof r.name_html === 'string' ? r.name_html : '',
            JSON.stringify(r.permissions),
            r.is_founder,
            r.is_system,
            r.sort_order,
          ],
          conn
        );
      }
    });
  } else {
    for (const r of DEFAULT_STAFF_ROLES) {
      await execSql(
        `INSERT IGNORE INTO staff_roles (id, name, color, name_html, permissions_json, is_founder, is_system, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          r.id,
          r.name,
          r.color,
          typeof r.name_html === 'string' ? r.name_html : '',
          JSON.stringify(r.permissions),
          r.is_founder,
          r.is_system,
          r.sort_order,
        ]
      );
    }
  }

  // Normalize blank role_id on users
  await execSql("UPDATE users SET role_id = 'membre' WHERE role_id IS NULL OR TRIM(role_id) = ''");

  // Seed starter badges
  const badgeSeedApplied = await queryOne(
    'SELECT id FROM app_migrations WHERE id = ?',
    ['seed_badges_v1']
  );
  if (!badgeSeedApplied) {
    const existingBadgeRow = await queryOne('SELECT COUNT(*) AS count FROM badges');
    if (Number(existingBadgeRow?.count || 0) === 0) {
      const earliestRow = await queryOne('SELECT MIN(created_at) AS earliest FROM users');
      const startMs = parseDbDateMs(earliestRow?.earliest) ?? Date.now();
      const startIso = new Date(startMs).toISOString().slice(0, 10);
      const endIso = new Date(startMs + 14 * 86400000).toISOString().slice(0, 10);
      await execSql(
        `INSERT IGNORE INTO badges (
          slug, name, description, icon, color, attribution_mode, rule_type,
          rule_value, rule_ref_date, rule_end_date, is_active, sort_order, created_by_name
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, 'Direction')`,
        [
          'pionnier-premieres-semaines',
          'Pionnier des Premières Semaines',
          'Récompense les membres ayant rejoint Nocturna durant les deux premières semaines.',
          'sparkles',
          'amber',
          'claimable',
          'event_claim_window',
          0,
          startIso,
          endIso,
          1,
        ]
      );
      await execSql(
        `INSERT IGNORE INTO badges (
          slug, name, description, icon, color, attribution_mode, rule_type,
          rule_value, rule_ref_date, rule_end_date, is_active, sort_order, created_by_name
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, 'Direction')`,
        [
          'distinction-staff',
          'Distinction du Staff',
          'Badge honorifique attribué manuellement par un membre de l’équipe administrative.',
          'crown',
          'violet',
          'manual',
          'manual',
          0,
          '',
          '',
          2,
        ]
      );
    }
    await execSql('INSERT IGNORE INTO app_migrations (id) VALUES (?)', ['seed_badges_v1']);
  }

  // Seed default administrator (Fondateur)
  const existingDefaultAdmin = await queryOne(
    'SELECT id, name, role_id, specialty FROM admins WHERE email = ?',
    ['admin@nocturna-rp.fr']
  );
  if (!existingDefaultAdmin) {
    await execSql(
      'INSERT INTO admins (email, password_hash, name, role_id, specialty, show_on_team) VALUES (?, ?, ?, ?, ?, 1)',
      [
        'admin@nocturna-rp.fr',
        hashPassword('admin123'),
        'Ruben',
        'fondateur',
        'Direction générale & Univers Horreur',
      ]
    );
  }

  // Seed social channels & initial posts
  const channels = [
    [
      'general',
      'Échanges',
      'general',
      'Place centrale de Nocturna : discussions, découvertes horrifiques et échanges libres.',
      'feed',
      0,
      1,
    ],
    [
      'medias-rp',
      'Échanges',
      'medias-horreur',
      'Partagez vos images inquiétantes, montages, ambiances sonores et créations d’horreur.',
      'feed',
      1,
      2,
    ],
    [
      'horreur-survie',
      'Horreur',
      'horreur-survie',
      'Scénarios d’horreur à choix multiples : votez pour la suite et survivez ensemble.',
      'horror_choice',
      1,
      3,
    ],
    [
      'horreur-histoires',
      'Horreur',
      'horreur-histoires',
      'Récits courts, creepypastas, dossiers interdits et légendes urbaines nocturnes.',
      'horror_story',
      1,
      4,
    ],
    [
      'horreur-observations',
      'Horreur',
      'horreur-observations',
      'Signalements d’anomalies, phénomènes paranormaux et lieux hantés repérés en ville.',
      'horror_sighting',
      1,
      5,
    ],
    [
      'horreur-theories',
      'Horreur',
      'horreur-theories',
      'Enquêtes collectives, indices cachés et théories sur les mystères de Nocturna.',
      'horror_theory',
      1,
      6,
    ],
  ];

  for (const ch of channels) {
    await execSql(
      `INSERT IGNORE INTO social_channels (id, category, name, description, channel_type, is_horror, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      ch
    );
  }

  // Ensure every (channel, role) pair has a permission record (default view=1, send=1)
  const allChannelRows = await queryAll('SELECT id FROM social_channels');
  const allRoleRows = await queryAll('SELECT id FROM staff_roles');
  for (const ch of allChannelRows) {
    for (const r of allRoleRows) {
      await execSql(
        `INSERT IGNORE INTO social_channel_role_permissions (channel_id, role_id, can_view, can_send)
         VALUES (?, ?, 1, 1)`,
        [ch.id, r.id]
      );
    }
  }

  const horrorSocialMigration = await queryOne(
    'SELECT id FROM app_migrations WHERE id = ?',
    ['seed_horror_social_v1']
  );
  if (!horrorSocialMigration) {
    const existingPostsRow = await queryOne('SELECT COUNT(*) AS count FROM social_posts');
    if (Number(existingPostsRow?.count || 0) === 0) {
      const rubenRow = await queryOne('SELECT id, name, role_id FROM admins ORDER BY id ASC LIMIT 1');
      const authorId = rubenRow?.id || 1;
      const authorName = rubenRow?.name || 'Ruben';
      const authorRoleId = rubenRow?.role_id || 'fondateur';

      await execSql(
        `INSERT INTO social_posts
         (channel_id, author_type, author_id, author_name, author_role_id, title, content, horror_genre, horror_intensity, is_pinned)
         VALUES (?, 'admin', ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          'general',
          authorId,
          authorName,
          authorRoleId,
          'Bienvenue sur le réseau social Nocturna',
          'Un seul serveur, tous nos échanges au même endroit : discutez dans #general, explorez les salons dédiés horreur à choix multiples, consultez le règlement et suivez vos candidatures staff.',
          '',
          '',
          1,
        ]
      );

      const p1 = await execSql(
        `INSERT INTO social_posts
         (channel_id, author_type, author_id, author_name, author_role_id, title, content, horror_genre, horror_intensity, is_pinned)
         VALUES (?, 'admin', ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          'horreur-survie',
          authorId,
          authorName,
          authorRoleId,
          'Protocole Minuit — La porte du sous-sol',
          'Il est 03h14 dans l’aile abandonnée de l’hôpital Nord. Votre lampe torche vacille quand trois coups lents résonnent derrière la porte métallique du sous-sol. La poignée commence à tourner toute seule. Quel choix faites-vous ?',
          'Survie / Slasher',
          'Extrême',
          1,
        ]
      );
      const p1Opts = [
        'Ouvrir la porte lentement en gardant le faisceau braqué dessus',
        'Bloquer la poignée avec un brancard et fuir vers les escaliers',
        'Éteindre la lampe et rester immobile dans l’angle mort',
        'Répondre à voix basse pour tester qui se trouve derrière',
      ];
      for (let i = 0; i < p1Opts.length; i += 1) {
        await execSql(
          'INSERT INTO social_poll_options (post_id, label, sort_order) VALUES (?, ?, ?)',
          [p1.insertId, p1Opts[i], i + 1]
        );
      }

      const p2 = await execSql(
        `INSERT INTO social_posts
         (channel_id, author_type, author_id, author_name, author_role_id, title, content, horror_genre, horror_intensity, is_pinned)
         VALUES (?, 'admin', ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          'horreur-survie',
          authorId,
          authorName,
          authorRoleId,
          'Signal 04:17 — Fréquence d’urgence',
          'Une transmission cryptée tourne en boucle sur le canal radio de nuit avec vos propres coordonnées GPS… alors que la station relais est coupée depuis 2019. Quelle action choisissez-vous ?',
          'Paranormal',
          'Angoissant',
          0,
        ]
      );
      const p2Opts = [
        'Suivre le signal jusqu’à la tour relais en solo',
        'Alerter deux autres membres de garde avant d’avancer',
        'Couper la radio et quitter le secteur immédiatement',
      ];
      for (let i = 0; i < p2Opts.length; i += 1) {
        await execSql(
          'INSERT INTO social_poll_options (post_id, label, sort_order) VALUES (?, ?, ?)',
          [p2.insertId, p2Opts[i], i + 1]
        );
      }

      await execSql(
        `INSERT INTO social_posts
         (channel_id, author_type, author_id, author_name, author_role_id, title, content, horror_genre, horror_intensity, is_pinned)
         VALUES (?, 'admin', ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          'horreur-histoires',
          authorId,
          authorName,
          authorRoleId,
          'Archive #09 — Le couloir qui ne figure sur aucun plan',
          'Les ouvriers chargés de condamner l’ancienne ligne de métro affirment tous la même chose : entre la station Verrière et le dépôt Sud, une porte de service apparaît uniquement après minuit. Ceux qui ont pris une photo y voient une silhouette debout au fond… toujours plus proche à chaque cliché.',
          'Urbex / Liminal',
          'Angoissant',
          0,
        ]
      );

      await execSql(
        `INSERT INTO social_posts
         (channel_id, author_type, author_id, author_name, author_role_id, title, content, horror_genre, horror_intensity, is_pinned)
         VALUES (?, 'admin', ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          'horreur-observations',
          authorId,
          authorName,
          authorRoleId,
          'Anomalie acoustique relevée près du tunnel Est',
          'Plusieurs membres ont entendu des chuchotements synchronisés sortant des bouches d’aération alors que le vent était nul. Les lampadaires clignotent en séquence de trois toutes les quarante secondes.',
          'Found Footage',
          'Tension',
          0,
        ]
      );

      const p6 = await execSql(
        `INSERT INTO social_posts
         (channel_id, author_type, author_id, author_name, author_role_id, title, content, horror_genre, horror_intensity, is_pinned)
         VALUES (?, 'admin', ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          'horreur-theories',
          authorId,
          authorName,
          authorRoleId,
          'Dossier 03h14 — Quelle origine privilégiez-vous ?',
          'Trois incidents récents partagent exactement la même heure d’arrêt sur les montres mécaniques et les enregistreurs vocaux. Selon vous, quelle piste explique le phénomène ?',
          'Psychologique',
          'Tension',
          0,
        ]
      );
      const p6Opts = [
        'Expérience acoustique souterraine toujours active',
        'Entité liée aux anciennes galeries condamnées',
        'Hallucination collective provoquée par une fuite chimique',
      ];
      for (let i = 0; i < p6Opts.length; i += 1) {
        await execSql(
          'INSERT INTO social_poll_options (post_id, label, sort_order) VALUES (?, ?, ?)',
          [p6.insertId, p6Opts[i], i + 1]
        );
      }

      await execSql(
        `INSERT INTO social_posts
         (channel_id, author_type, author_id, author_name, author_role_id, title, content, horror_genre, horror_intensity, is_pinned)
         VALUES (?, 'admin', ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          'medias-rp',
          authorId,
          authorName,
          authorRoleId,
          'Galerie nocturne — Vos archives et ambiances horreur',
          'Partagez ici vos ambiances inquiétantes, créations graphiques, courts récits visuels et découvertes horrifiques.',
          'Urbex / Liminal',
          'Tension',
          0,
        ]
      );
    }
    await execSql('INSERT IGNORE INTO app_migrations (id) VALUES (?)', ['seed_horror_social_v1']);
  }

  // Seed default rules
  const existingRulesRow = await queryOne('SELECT COUNT(*) AS count FROM rule_sections');
  if (Number(existingRulesRow?.count || 0) === 0) {
    const founderAdmin = await queryOne(
      `SELECT a.id, a.name
       FROM admins a
       LEFT JOIN staff_roles r ON r.id = a.role_id
       ORDER BY COALESCE(r.is_founder, 0) DESC, a.id ASC
       LIMIT 1`
    );
    const seedAuthorId = founderAdmin?.id ?? null;
    const seedAuthorName = founderAdmin?.name || 'Ruben';

    await withTransaction(async (conn) => {
      for (let catIdx = 0; catIdx < DEFAULT_RULE_CATEGORIES.length; catIdx += 1) {
        const cat = DEFAULT_RULE_CATEGORIES[catIdx];
        await execSql(
          `INSERT INTO rule_sections (id, title, subtitle, sort_order, updated_at, updated_by_id, updated_by_name)
           VALUES (?, ?, ?, ?, UTC_TIMESTAMP(), ?, ?)`,
          [cat.id, cat.title, cat.subtitle || '', catIdx + 1, seedAuthorId, seedAuthorName],
          conn
        );
        for (let ruleIdx = 0; ruleIdx < cat.rules.length; ruleIdx += 1) {
          const rule = cat.rules[ruleIdx];
          await execSql(
            `INSERT INTO rule_items (id, section_id, title, short_desc, details, sanction, sort_order, updated_at, updated_by_id, updated_by_name)
             VALUES (?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP(), ?, ?)`,
            [
              rule.id,
              cat.id,
              rule.title,
              rule.shortDesc || '',
              rule.details || '',
              rule.sanction || '',
              ruleIdx + 1,
              seedAuthorId,
              seedAuthorName,
            ],
            conn
          );
        }
      }
      await execSql(
        `INSERT INTO rules_meta (id, updated_at, updated_by_id, updated_by_name)
         VALUES (1, UTC_TIMESTAMP(), ?, ?)
         ON DUPLICATE KEY UPDATE
           updated_at = VALUES(updated_at),
           updated_by_id = VALUES(updated_by_id),
           updated_by_name = VALUES(updated_by_name)`,
        [seedAuthorId, seedAuthorName],
        conn
      );
    });
  }

  // Seed default team members
  const existingTeamRow = await queryOne('SELECT COUNT(*) AS count FROM team_members');
  if (Number(existingTeamRow?.count || 0) === 0) {
    await execSql(
      `INSERT INTO team_members (name, role_id, specialty, avatar_url, sort_order)
       VALUES (?, ?, ?, ?, ?)`,
      ['Ruben', 'fondateur', 'Direction générale & Univers Horreur', DEFAULT_RUBEN_TOMMY_GIF, 1]
    );
    await execSql(
      `INSERT INTO team_members (name, role_id, specialty, avatar_url, sort_order)
       VALUES (?, ?, ?, ?, ?)`,
      ['SorenMercer', 'administrateur', 'Modération & Communauté Horreur', '', 2]
    );
  }

  // Seed default ticket macros
  const existingMacroRow = await queryOne('SELECT COUNT(*) AS count FROM ticket_macros');
  if (Number(existingMacroRow?.count || 0) === 0) {
    for (const macro of DEFAULT_TICKET_MACROS) {
      await execSql(
        `INSERT INTO ticket_macros (title, category, content, created_by_name, sort_order)
         VALUES (?, ?, ?, 'Direction', ?)`,
        [macro.title, macro.category, macro.content, macro.sort_order]
      );
    }
  }

  // Seed recruitment offers
  const existingOffersRow = await queryOne('SELECT COUNT(*) AS count FROM recruitment_offers');
  if (Number(existingOffersRow?.count || 0) === 0) {
    for (let idx = 0; idx < DEFAULT_RECRUITMENT_OFFERS.length; idx += 1) {
      const offer = DEFAULT_RECRUITMENT_OFFERS[idx];
      await execSql(
        `INSERT IGNORE INTO recruitment_offers (id, title, department, commitment, slots, summary, requirements_json, is_open, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`,
        [
          offer.id,
          offer.title,
          offer.department,
          offer.commitment,
          offer.slots,
          offer.summary,
          JSON.stringify(offer.requirements),
          idx,
        ]
      );
    }
  }

  // Seed fixed verified member account
  const fixedUserEmail = (process.env.FIXED_USER_EMAIL || 'joueur@nocturna-rp.fr').trim().toLowerCase();
  const fixedUserPseudo = (process.env.FIXED_USER_PSEUDO || 'Membre Nocturna').trim();
  const fixedUserPassword = process.env.FIXED_USER_PASSWORD || 'joueur123';

  const existingFixedUser = await queryOne(
    'SELECT id, is_verified FROM users WHERE email = ?',
    [fixedUserEmail]
  );
  let fixedUserId;
  if (!existingFixedUser) {
    const insertedUser = await execSql(
      'INSERT INTO users (pseudo, email, password_hash, is_verified) VALUES (?, ?, ?, 1)',
      [fixedUserPseudo, fixedUserEmail, hashPassword(fixedUserPassword)]
    );
    fixedUserId = insertedUser.insertId;
  } else {
    fixedUserId = existingFixedUser.id;
    if (!existingFixedUser.is_verified) {
      await execSql('UPDATE users SET is_verified = 1 WHERE id = ?', [fixedUserId]);
    }
  }

  const existingFixedUserApps = await queryOne(
    'SELECT COUNT(*) AS count FROM applications WHERE user_id = ?',
    [fixedUserId]
  );
  if (Number(existingFixedUserApps?.count || 0) === 0) {
    const samplePlaceholders = QUESTION_KEYS.map(() => '?').join(', ');
    const pendingAnswers = buildSampleAnswers('[Helper]');
    await execSql(
      `INSERT INTO applications (
         user_id, pseudo, email, position, age, discord, has_microphone, was_staff_before,
         availability, experience, why_aetheria, motivation, ${QUESTION_COLUMNS_SQL},
         status, refusal_reason, scores_json, total_score, appeal_message, appeal_status, appeal_reply
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ${samplePlaceholders}, ?, ?, ?, ?, ?, ?, ?)`,
      [
        fixedUserId,
        fixedUserPseudo,
        fixedUserEmail,
        'Helper',
        21,
        'nocturna_test#0001',
        'Oui',
        'Oui',
        'Lundi au vendredi 18h-23h, week-end après-midi et soirée.',
        'Ancien Helper pendant 8 mois sur un serveur communautaire sérieux (gestion de tickets et accueil nouveaux membres).',
        pendingAnswers.q5_server_interest,
        pendingAnswers.q1_motivation,
        ...QUESTION_KEYS.map((k) => pendingAnswers[k]),
        'En attente',
        null,
        null,
        null,
        null,
        'none',
        null,
      ]
    );
  }

  const existingFixedUserTickets = await queryOne(
    'SELECT COUNT(*) AS count FROM tickets WHERE user_id = ?',
    [fixedUserId]
  );
  if (Number(existingFixedUserTickets?.count || 0) === 0) {
    const t1 = await execSql(
      `INSERT INTO tickets (user_id, pseudo, email, category, subject, status)
       VALUES (?, ?, ?, ?, ?, 'Ouvert')`,
      [
        fixedUserId,
        fixedUserPseudo,
        fixedUserEmail,
        'Support technique / Bug',
        'Test — Problème de notification dans un salon horreur',
      ]
    );
    await execSql(
      `INSERT INTO ticket_messages (ticket_id, sender_role, sender_name, message)
       VALUES (?, 'player', ?, ?)`,
      [
        t1.insertId,
        fixedUserPseudo,
        'Bonjour le staff, voici un ticket de test au statut Ouvert pour tester la réponse ou le passage en cours depuis le Dashboard Admin.',
      ]
    );
    await execSql(
      `INSERT INTO ticket_messages (ticket_id, sender_role, sender_name, message)
       VALUES (?, 'admin', 'Système automatique — Nocturna', ?)`,
      [
        t1.insertId,
        `Bonjour ${fixedUserPseudo}, votre ticket #${t1.insertId} a bien été enregistré. Votre ticket sera traité sous 24 heures par un membre de notre équipe.`,
      ]
    );

    const t2 = await execSql(
      `INSERT INTO tickets (user_id, pseudo, email, category, subject, status)
       VALUES (?, ?, ?, ?, ?, 'Répondu')`,
      [
        fixedUserId,
        fixedUserPseudo,
        fixedUserEmail,
        'Question générale',
        'Test — Suggestion de scénario pour #horreur-survie',
      ]
    );
    await execSql(
      `INSERT INTO ticket_messages (ticket_id, sender_role, sender_name, message)
       VALUES (?, 'player', ?, ?)`,
      [
        t2.insertId,
        fixedUserPseudo,
        'Bonjour, où puis-je proposer un scénario à choix multiples sur le thème des hôpitaux abandonnés ?',
      ]
    );
    await execSql(
      `INSERT INTO ticket_messages (ticket_id, sender_role, sender_name, message)
       VALUES (?, 'admin', 'Système automatique — Nocturna', ?)`,
      [
        t2.insertId,
        `Bonjour ${fixedUserPseudo}, votre ticket #${t2.insertId} a bien été enregistré. Votre ticket sera traité sous 24 heures par un membre de notre équipe.`,
      ]
    );
    await execSql(
      `INSERT INTO ticket_messages (ticket_id, sender_role, sender_name, message)
       VALUES (?, 'admin', ?, ?)`,
      [
        t2.insertId,
        'Staff Nocturna',
        'Bonjour ! Vous pouvez directement partager vos idées ici ou soumettre votre proposition dans #horreur-survie.',
      ]
    );
  }
}

export async function ensureDatabaseReady({ force = false } = {}) {
  if (dbReady) return getDbStatus();
  if (dbInitPromise) return dbInitPromise;
  if (!force && lastFailedAttemptMs > 0 && Date.now() - lastFailedAttemptMs < RETRY_COOLDOWN_MS) {
    return getDbStatus();
  }

  dbInitPromise = (async () => {
    try {
      await ensureDbSchema();
      await seedMysqlData();
      dbReady = true;
      lastDbError = null;
      lastFailedAttemptMs = 0;
      return getDbStatus();
    } catch (err) {
      lastDbError = err?.message || String(err);
      lastFailedAttemptMs = Date.now();
      logMysqlError(err, {
        operation: 'bootstrap',
        ...getMysqlConfigSummary(),
      });
      if (isDbConnectionError(err)) {
        return getDbStatus();
      }
      throw err;
    } finally {
      dbInitPromise = null;
    }
  })();

  return dbInitPromise;
}
