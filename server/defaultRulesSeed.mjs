export const DEFAULT_RULE_CATEGORIES = [
  {
    id: 'bases-rp',
    title: 'Bases du RP',
    subtitle: 'Lexique fondamental et principes d’immersion indispensables sur Nocturna Roleplay.',
    rules: [
      {
        id: 'metagaming',
        title: 'Metagaming (Méta-jeu)',
        shortDesc: 'Interdiction d’utiliser des informations obtenues hors jeu (HRP) en jeu (RP).',
        details:
          'Votre personnage ne connaît que ce qu’il a vu, entendu ou appris directement en jeu. Toute information provenant de Discord, d’un stream Twitch, d’un vocal externe ou d’un autre personnage que vous incarnez est strictement inutilisable en scène.',
        sanction:
          'Sanction prévue : Warn lourd à Ban temporaire 3 à 7 jours (Ban définitif en cas de récidive ou stream-sniping).',
      },
      {
        id: 'powergaming',
        title: 'Powergaming',
        shortDesc: 'Imposer des actions irréalistes ou physiquement impossibles dans la réalité.',
        details:
          'Le Powergaming consiste à tirer parti des mécaniques du jeu pour accomplir des actes qu’un être humain normal ne pourrait pas réaliser, ou à refuser de subir les contraintes logiques d’une situation.',
        sanction:
          'Sanction prévue : Avertissement verbal à Warn (Ban temporaire 24h à 72h si la scène a été volontairement faussée).',
      },
      {
        id: 'fearrp-nofear',
        title: 'FearRP & NoFear',
        shortDesc: 'Réagir de manière crédible face au danger, aux armes et à la mort.',
        details:
          'Votre personnage tient à sa vie. Lorsqu’il est mis en joue à courte portée, encerclé ou gravement blessé, il doit adopter un comportement cohérent de peur, d’obéissance ou de prudence plutôt que de provoquer ses assaillants.',
        sanction:
          'Sanction prévue : Warn immédiat à Ban temporaire 24h à 7 jours selon la gravité de la scène.',
      },
      {
        id: 'painrp',
        title: 'PainRP (Gestion de la douleur)',
        shortDesc: 'Jouer les blessures, chocs et séquelles physiques avec réalisme.',
        details:
          'Après un accident de voiture, une chute importante, un coup de taser ou une blessure par balle, votre personnage doit manifester la douleur vocalement et dans ses déplacements, et consulter un médecin (EMS) si nécessaire.',
        sanction: 'Sanction prévue : Avertissement verbal à Warn.',
      },
      {
        id: 'freekill-rdm',
        title: 'FreeKill (RDM) & CarKill (VDM)',
        shortDesc: 'Interdiction de tuer ou renverser un joueur sans raison RP valable et construite.',
        details:
          'Toute agression mortelle doit être l’aboutissement d’une interaction claire, proportionnée et compréhensible par la victime. Utiliser un véhicule comme arme pour écraser volontairement des joueurs sans contexte strict est également proscrit.',
        sanction:
          'Sanction prévue : Ban temporaire 3 à 7 jours minimum, jusqu’au Ban définitif immédiat en cas de FreeKill de masse.',
      },
      {
        id: 'forcerp-nlr',
        title: 'ForceRP & NLR (New Life Rule)',
        shortDesc: 'Ne pas forcer un scénario sur autrui et respecter l’amnésie après coma.',
        details:
          'Le ForceRP consiste à imposer une issue unique sans laisser à l’autre joueur la possibilité d’interagir. Par ailleurs, selon la règle du NLR, si votre personnage sombre dans le coma et est réanimé à l’hôpital sans intervention EMS sur scène, il oublie les circonstances exactes de son agression.',
        sanction: 'Sanction prévue : Warn à Ban temporaire 48h.',
      },
    ],
  },
  {
    id: 'reglement-general',
    title: 'Règlement Général',
    subtitle: 'Règles de conduite communautaire, technique et respect du cadre HRP.',
    rules: [
      {
        id: 'comportement-hrp',
        title: 'Respect, Comportement & Propos interdits',
        shortDesc: 'Tolérance zéro envers la toxicité, le harcèlement et les propos discriminatoires.',
        details:
          'Nocturna Roleplay est un espace de jeu convivial. Les insultes gratuites hors RP, le harcèlement ciblé, les propos racistes, homophobes, sexistes ou antisémites — même sous couvert d’un personnage — sont strictement bannis en jeu comme sur Discord.',
        sanction:
          'Sanction prévue : Ban temporaire 7 jours à Ban définitif immédiat sans préavis.',
      },
      {
        id: 'micro-audio',
        title: 'Qualité du microphone & Communication vocale',
        shortDesc:
          'Un microphone fonctionnel, audible et configuré sans bruits parasites est obligatoire.',
        details:
          'Le jeu de rôle repose sur l’échange vocal. Tous les joueurs doivent utiliser un micro clair (Push-to-Talk fortement recommandé) et bannir les modificateurs de voix abusifs, musiques saturées ou bruits de fond permanents.',
        sanction:
          'Sanction prévue : Avertissement verbal et mise en sourdine jusqu’à résolution technique.',
      },
      {
        id: 'deco-scene',
        title: 'Déconnexion en scène (Combat Log)',
        shortDesc:
          'Interdiction de quitter le serveur volontairement pour fuir une interaction ou une arrestation.',
        details:
          'Toute scène entamée doit être menée jusqu’à son terme. Se déconnecter pendant un braquage, une course-poursuite, un contrôle de police ou un coma constitue une infraction majeure.',
        sanction:
          'Sanction prévue : Ban temporaire 3 à 14 jours et saisie / suppression du matériel conservé.',
      },
      {
        id: 'bugs-triche',
        title: 'Exploitation de bugs, Duplication & Triche',
        shortDesc:
          'Tout logiciel tiers, macro avantageuse ou exploitation de faille entraîne une exclusion.',
        details:
          'Les logiciels de triche (aimbot, wallhack, mod menus), macros de farm automatisé et exploitations de failles économiques (duplication d’argent ou d’objets) détruisent l’équité du serveur. Tout bug découvert doit être signalé au staff.',
        sanction:
          'Sanction prévue : Ban définitif irrévocable (avec réinitialisation complète du compte).',
      },
      {
        id: 'coherence-discord',
        title: 'Séparation RP / HRP & Cohérence du personnage',
        shortDesc: 'Ne jamais régler de litiges en scène et garder un profil RP crédible.',
        details:
          'Il est interdit de briser l’immersion en parlant de règles, de tickets ou de touches clavier en vocal en jeu (« parler HRP »). En cas de litige, terminez la scène au mieux puis ouvrez un ticket avec un enregistrement vidéo.',
        sanction: 'Sanction prévue : Avertissement verbal à Warn.',
      },
    ],
  },
  {
    id: 'reglement-legal',
    title: 'Règlement Légal',
    subtitle: 'Fonctionnement des services publics, de la justice et des entreprises civiles.',
    rules: [
      {
        id: 'lspd-procedures',
        title: 'Forces de l’ordre (LSPD) & Proportionnalité',
        shortDesc: 'Respect des procédures légales, droits Miranda et usage gradué de la force.',
        details:
          'Les agents doivent incarner des policiers professionnels. La lecture des droits, l’identification des suspects, la proportionnalité de la riposte et le respect du code pénal de Nocturna Roleplay sont obligatoires lors de chaque interpellation.',
        sanction:
          'Sanction prévue : Sanction hiérarchique interne à Warn / Licenciement RP (Ban temporaire si abus grave de pouvoirs).',
      },
      {
        id: 'ems-secours',
        title: 'Services Médicaux (EMS) & Neutralité absolue',
        shortDesc: 'Priorité aux soins vitaux et stricte impartialité envers toutes les factions.',
        details:
          'Les médecins ont pour mission exclusive de sauver des vies. Ils ne peuvent pas prendre part aux fusillades, dissimuler des armes illégales dans leurs ambulances ni refuser de soigner un citoyen pour des motifs personnels.',
        sanction:
          'Sanction prévue : Warn à Radiation définitive du corps médical (Ban temporaire si complicité illégale en service).',
      },
      {
        id: 'corruption-services',
        title: 'Intégrité & Dossier de corruption',
        shortDesc: 'La corruption des agents publics est strictement encadrée et soumise à validation.',
        details:
          'Aucun membre de la LSPD, des EMS ou du Gouvernement ne peut vendre d’armes de service, effacer de casiers judiciaires ou divulguer des enquêtes sensibles sans un dossier narratif validé au préalable par l’Administration.',
        sanction:
          'Sanction prévue : Ban temporaire 7 jours à Ban définitif et suppression complète des biens concernés.',
      },
      {
        id: 'entreprises-civiles',
        title: 'Entreprises, Commerces & Concurrence loyale',
        shortDesc: 'Gestion réaliste des sociétés, fiches de paie et partenariats commerciaux.',
        details:
          'Les patrons d’entreprise (garages, restaurants, médias, sécurité privée) doivent maintenir une activité régulière, respecter la grille salariale et facturer leurs prestations via les outils officiels du serveur.',
        sanction:
          'Sanction prévue : Retrait de la gérance de l’entreprise à Warn / Ban temporaire en cas de fraude massive.',
      },
    ],
  },
  {
    id: 'reglement-illegal',
    title: 'Règlement Illégal',
    subtitle: 'Organisation criminelle, braquages, prises d’otages et zones sensibles.',
    rules: [
      {
        id: 'effectifs-factions',
        title: 'Effectifs des groupes & Création de faction',
        shortDesc: 'Limites de membres en scène et obligation d’identité visuelle cohérente.',
        details:
          'Les groupes criminels reconnus (gangs, cartels, mafias) doivent respecter le plafond d’effectif défini par leur palier. Sur une même scène offensive (braquage ou règlement de comptes), il est interdit de dépasser 6 membres engagés simultanément (sauf convoi autorisé).',
        sanction: 'Sanction prévue : Annulation de scène et Warn collectif aux responsables du groupe.',
      },
      {
        id: 'braquages-equilibre',
        title: 'Braquages (Supérettes, Banques & Bijouteries)',
        shortDesc:
          'Respect des effectifs LSPD requis, du temps de négociation et de la cohérence du loot.',
        details:
          'Chaque type de braquage exige un nombre minimal de policiers en service ainsi qu’une véritable phase de négociation. Le « braquage éclair » visant uniquement à récupérer le coffre et fuir en 30 secondes sans interaction est interdit.',
        sanction: 'Sanction prévue : Warn à Ban temporaire 48h et confiscation totale du butin.',
      },
      {
        id: 'prises-otages',
        title: 'Prises d’otages & Rançons',
        shortDesc: 'Interdiction des faux otages (complices) et respect des plafonds de rançon.',
        details:
          'L’otage doit être un citoyen neutre ou un rival capturé dans un cadre RP crédible — jamais un ami ou membre de votre groupe jouant la comédie. La vie d’un otage coopératif doit être préservée tant que les exigences raisonnables sont discutées.',
        sanction:
          'Sanction prévue : Warn lourd à Ban temporaire 7 jours (pour faux otage ou exécution gratuite).',
      },
      {
        id: 'alliances-guerres',
        title: 'Alliances, Guerres de territoire & Loyauté',
        shortDesc: 'Les alliances armées permanentes sont interdites sans validation du pôle illégal.',
        details:
          'Deux organisations peuvent conclure des accords commerciaux ponctuels (achat d’armes, partage de zone), mais ne peuvent pas fusionner leurs effectifs lors d’attaques contre un troisième groupe ou contre la LSPD.',
        sanction:
          'Sanction prévue : Warn de faction à dissolution du groupe et Ban temporaire 3 à 7 jours.',
      },
      {
        id: 'zones-risques',
        title: 'Zones à risques & Points illégaux',
        shortDesc:
          'Les zones de récolte et de traitement sont des zones de tension, pas des zones de FreeKill.',
        details:
          'Croiser un concurrent sur un point de récolte ou de blanchiment autorise le racket, l’intimidation ou le contrôle de zone, mais l’interaction verbale reste obligatoire avant tout coup de feu.',
        sanction: 'Sanction prévue : Warn à Ban temporaire 3 jours pour RDM en zone sensible.',
      },
    ],
  },
  {
    id: 'zones-safe-vehicules',
    title: 'Zones Safe & Règles Véhicules',
    subtitle: 'Périmètres protégés, conduite réaliste, manœuvres PIT et respect des véhicules.',
    rules: [
      {
        id: 'zones-safe',
        title: 'Zones Safe (Hôpitaux, Commissariats, Mairie)',
        shortDesc:
          'Aucune agression, vol de véhicule ou enlèvement n’est toléré dans les zones protégées.',
        details:
          'Les abords immédiats des hôpitaux (Pillbox), commissariats centraux, tribunaux, concessions automobiles et zones d’apparition des nouveaux arrivants sont des Zones Safe. Il est formellement interdit d’y déclencher une fusillade, d’y braquer un joueur ou d’y voler un véhicule.',
        sanction:
          'Sanction prévue : Warn immédiat à Ban temporaire 3 à 7 jours (également applicable en cas de Safe Abuse).',
      },
      {
        id: 'conduite-realiste',
        title: 'Conduite réaliste & Cohérence tout-terrain',
        shortDesc: 'Adapter sa conduite au type de véhicule et au revêtement de la route.',
        details:
          'Les sauts de tremplins irréalistes, les passages sur rails en berline basse et l’escalade de falaises en moto de route sont interdits. Chaque véhicule doit circuler sur un terrain adapté à sa garde au sol et à ses suspensions.',
        sanction: 'Sanction prévue : Avertissement verbal à Warn.',
      },
      {
        id: 'regles-pit',
        title: 'Manœuvres PIT & Courses-poursuites',
        shortDesc: 'Encadrement strict des contacts volontaires en poursuite (vitesse et gabarit).',
        details:
          'La manœuvre PIT (pousser l’aile arrière pour faire partir un véhicule en tête-à-queue) est réservée à la LSPD après autorisation de poursuite prolongée, à une vitesse maximale de 110 km/h et sur une zone dégagée (hors ponts, falaises et tunnels étroits). Un véhicule léger ne peut jamais percuter un camion lourd ou un fourgon blindé.',
        sanction:
          'Sanction prévue : Warn à Ban temporaire 48h (pour Ramming ou PIT dangereux non conforme).',
      },
      {
        id: 'vols-depannage',
        title: 'Vol de véhicules & Véhicules de service',
        shortDesc: 'Interdiction de voler sans scène les véhicules EMS, LSPD et dépannage.',
        details:
          'Les véhicules des services publics (ambulances, patrouilles LSPD, dépanneuses en intervention) sont protégés contre le vol gratuit. Même pour un véhicule civil, le vol doit avoir une utilité RP claire et ne jamais viser à détruire ou jeter le bien à l’eau par pure malice.',
        sanction: 'Sanction prévue : Warn à Ban temporaire 24h à 72h.',
      },
    ],
  },
];
