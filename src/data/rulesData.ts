export interface RuleItem {
  id: string;
  title: string;
  shortDesc: string;
  details: string;
  allowedExample: string;
  forbiddenExample: string;
  exceptions?: string;
  sanction: string;
}

export interface RuleCategory {
  id: string;
  index: string;
  title: string;
  subtitle: string;
  rules: RuleItem[];
}

export const RULE_CATEGORIES: RuleCategory[] = [
  {
    id: 'bases-rp',
    index: '01',
    title: 'Bases du RP',
    subtitle: 'Lexique fondamental et principes d’immersion indispensables sur Nocturna Roleplay.',
    rules: [
      {
        id: 'metagaming',
        title: 'Metagaming (Méta-jeu)',
        shortDesc: 'Interdiction d’utiliser des informations obtenues hors jeu (HRP) en jeu (RP).',
        details:
          'Votre personnage ne connaît que ce qu’il a vu, entendu ou appris directement en jeu. Toute information provenant de Discord, d’un stream Twitch, d’un vocal externe ou d’un autre personnage que vous incarnez est strictement inutilisable en scène.',
        allowedExample:
          'Retrouver un complice en le contactant via le téléphone en jeu ou en enquêtant sur les lieux fréquentés par son groupe.',
        forbiddenExample:
          'Regarder le live d’un autre joueur pour localiser un laboratoire secret ou rejoindre une fusillade après avoir lu un message sur Discord.',
        exceptions:
          'Aucune exception. Même une information entendue involontairement hors jeu doit être totalement ignorée par votre personnage.',
        sanction: 'Sanction prévue : Warn lourd à Ban temporaire 3 à 7 jours (Ban définitif en cas de récidive ou stream-sniping).',
      },
      {
        id: 'powergaming',
        title: 'Powergaming',
        shortDesc: 'Imposer des actions irréalistes ou physiquement impossibles dans la réalité.',
        details:
          'Le Powergaming consiste à tirer parti des mécaniques du jeu pour accomplir des actes qu’un être humain normal ne pourrait pas réaliser, ou à refuser de subir les contraintes logiques d’une situation.',
        allowedExample:
          'Abandonner une berline après un choc frontal violent et appeler une dépanneuse ou les secours sur place.',
        forbiddenExample:
          'Escalader une montagne escarpée en supersportive, rouler avec quatre pneus crevés à 180 km/h ou porter trois personnes inconscientes simultanément.',
        exceptions:
          'Certains véhicules tout-terrain préparés sont tolérés sur pistes de terre à vitesse adaptée.',
        sanction: 'Sanction prévue : Avertissement verbal à Warn (Ban temporaire 24h à 72h si la scène a été volontairement faussée).',
      },
      {
        id: 'fearrp-nofear',
        title: 'FearRP & NoFear',
        shortDesc: 'Réagir de manière crédible face au danger, aux armes et à la mort.',
        details:
          'Votre personnage tient à sa vie. Lorsqu’il est mis en joue à courte portée, encerclé ou gravement blessé, il doit adopter un comportement cohérent de peur, d’obéissance ou de prudence plutôt que de provoquer ses assaillants.',
        allowedExample:
          'Lever les mains lorsqu’un braqueur vous braque à bout portant, coopérer verbalement et tenter de négocier votre survie.',
        forbiddenExample:
          'Sortir une arme alors que deux personnes vous tiennent déjà en joue, insulter des ravisseurs armés ou courir sous les balles sans chercher à se couvrir.',
        exceptions:
          'Un agent des forces de l’ordre ou un membre armé en couverture déjà en position de tir peut riposter si l’assaillant détourne son arme.',
        sanction: 'Sanction prévue : Warn immédiat à Ban temporaire 24h à 7 jours selon la gravité de la scène.',
      },
      {
        id: 'painrp',
        title: 'PainRP (Gestion de la douleur)',
        shortDesc: 'Jouer les blessures, chocs et séquelles physiques avec réalisme.',
        details:
          'Après un accident de voiture, une chute importante, un coup de taser ou une blessure par balle, votre personnage doit manifester la douleur vocalement et dans ses déplacements, et consulter un médecin (EMS) si nécessaire.',
        allowedExample:
          'Rester sonné plusieurs secondes après un tonneau, boiter après une balle dans la jambe et suivre les soins prescrits par l’EMS.',
        forbiddenExample:
          'Se relever immédiatement après avoir été percuté à pleine vitesse et sprinter sur 500 mètres pour s’enfuir.',
        exceptions:
          'Un très léger accrochage à basse vitesse (< 25 km/h) ne nécessite qu’une réaction brève.',
        sanction: 'Sanction prévue : Avertissement verbal à Warn.',
      },
      {
        id: 'freekill-rdm',
        title: 'FreeKill (RDM) & CarKill (VDM)',
        shortDesc: 'Interdiction de tuer ou renverser un joueur sans raison RP valable et construite.',
        details:
          'Toute agression mortelle doit être l’aboutissement d’une interaction claire, proportionnée et compréhensible par la victime. Utiliser un véhicule comme arme pour écraser volontairement des joueurs sans contexte strict est également proscrit.',
        allowedExample:
          'Ouvrir le feu après sommations claires lors d’un affrontement armé engagé ou d’une riposte légitime.',
        forbiddenExample:
          'Abattre un inconnu pour un simple regard, foncer délibérément sur un attroupement place centrale ou tuer un otage coopératif sans négociation.',
        exceptions:
          'Un accident involontaire dû à un défaut de freinage doit immédiatement être joué en scène (arrêt + appel EMS).',
        sanction: 'Sanction prévue : Ban temporaire 3 à 7 jours minimum, jusqu’au Ban définitif immédiat en cas de FreeKill de masse.',
      },
      {
        id: 'forcerp-nlr',
        title: 'ForceRP & NLR (New Life Rule)',
        shortDesc: 'Ne pas forcer un scénario sur autrui et respecter l’amnésie après coma.',
        details:
          'Le ForceRP consiste à imposer une issue unique sans laisser à l’autre joueur la possibilité d’interagir. Par ailleurs, selon la règle du NLR, si votre personnage sombre dans le coma et est réanimé à l’hôpital sans intervention EMS sur scène, il oublie les circonstances exactes de son agression.',
        allowedExample:
          'Utiliser les commandes d’action (/me) pour décrire votre geste tout en laissant un temps de réponse à votre interlocuteur.',
        forbiddenExample:
          'Forcer quelqu’un à vider intégralement son compte bancaire, ou revenir sur les lieux de votre mort 5 minutes plus tard pour vous venger.',
        exceptions:
          'Si un médecin EMS vous prend en charge sur scène et vous maintient conscient, vous conservez vos souvenirs (hors traumatisme sévère joué RP).',
        sanction: 'Sanction prévue : Warn à Ban temporaire 48h.',
      },
    ],
  },
  {
    id: 'reglement-general',
    index: '02',
    title: 'Règlement Général',
    subtitle: 'Règles de conduite communautaire, technique et respect du cadre HRP.',
    rules: [
      {
        id: 'comportement-hrp',
        title: 'Respect, Comportement & Propos interdits',
        shortDesc: 'Tolérance zéro envers la toxicité, le harcèlement et les propos discriminatoires.',
        details:
          'Nocturna Roleplay est un espace de jeu convivial. Les insultes gratuites hors RP, le harcèlement ciblé, les propos racistes, homophobes, sexistes ou antisémites — même sous couvert d’un personnage — sont strictement bannis en jeu comme sur Discord.',
        allowedExample:
          'Une rivalité verbale crédible entre deux factions sans attaques personnelles envers le joueur derrière l’écran.',
        forbiddenExample:
          'Insulter un joueur en message privé Discord après une scène perdue, ou tenir des propos haineux en vocal.',
        sanction: 'Sanction prévue : Ban temporaire 7 jours à Ban définitif immédiat sans préavis.',
      },
      {
        id: 'micro-audio',
        title: 'Qualité du microphone & Communication vocale',
        shortDesc: 'Un microphone fonctionnel, audible et configuré sans bruits parasites est obligatoire.',
        details:
          'Le jeu de rôle repose sur l’échange vocal. Tous les joueurs doivent utiliser un micro clair (Push-to-Talk fortement recommandé) et bannir les modificateurs de voix abusifs, musiques saturées ou bruits de fond permanents.',
        allowedExample:
          'Utiliser un égaliseur léger et réaliste pour simuler un appel téléphonique ou une radio de service.',
        forbiddenExample:
          'Diffuser des mèmes sonores à plein volume dans un lieu public ou parler avec un écho rendant les scènes impossibles.',
        exceptions:
          'Un joueur temporairement muet pour raison technique peut jouer en /me le temps d’une courte résolution.',
        sanction: 'Sanction prévue : Avertissement verbal et mise en sourdine jusqu’à résolution technique.',
      },
      {
        id: 'deco-scene',
        title: 'Déconnexion en scène (Combat Log)',
        shortDesc: 'Interdiction de quitter le serveur volontairement pour fuir une interaction ou une arrestation.',
        details:
          'Toute scène entamée doit être menée jusqu’à son terme. Se déconnecter pendant un braquage, une course-poursuite, un contrôle de police ou un coma constitue une infraction majeure.',
        allowedExample:
          'En cas de crash réseau réel, prévenir immédiatement dans le salon d’assistance Discord et se reconnecter pour reprendre la scène avec les participants.',
        forbiddenExample:
          'Fermer le jeu (Alt+F4) au moment d’être menotté ou juste avant d’être fouillé pour conserver son inventaire.',
        exceptions:
          'Crash matériel avéré avec retour rapide sous 5 à 10 minutes et reprise fidèle de la situation.',
        sanction: 'Sanction prévue : Ban temporaire 3 à 14 jours et saisie / suppression du matériel conservé.',
      },
      {
        id: 'bugs-triche',
        title: 'Exploitation de bugs, Duplication & Triche',
        shortDesc: 'Tout logiciel tiers, macro avantageuse ou exploitation de faille entraîne une exclusion.',
        details:
          'Les logiciels de triche (aimbot, wallhack, mod menus), macros de farm automatisé et exploitations de failles économiques (duplication d’argent ou d’objets) détruisent l’équité du serveur. Tout bug découvert doit être signalé au staff.',
        allowedExample:
          'Ouvrir un ticket Discord avec preuve vidéo lorsqu’une anomalie de duplication ou de collision apparaît.',
        forbiddenExample:
          'Traverser des murs via une emote, dupliquer des objets dans un coffre ou utiliser un crosshair externe / pack graphique supprimant la nuit et les buissons.',
        sanction: 'Sanction prévue : Ban définitif irrévocable (avec réinitialisation complète du compte).',
      },
      {
        id: 'coherence-discord',
        title: 'Séparation RP / HRP & Cohérence du personnage',
        shortDesc: 'Ne jamais régler de litiges en scène et garder un profil RP crédible.',
        details:
          'Il est interdit de briser l’immersion en parlant de règles, de tickets ou de touches clavier en vocal en jeu (« parler HRP »). En cas de litige, terminez la scène au mieux puis ouvrez un ticket avec un enregistrement vidéo.',
        allowedExample:
          'Utiliser discrètement des expressions RP adaptées (« j’ai un mal de tête » pour signaler un bug mineur d’affichage) ou contacter le staff après la scène.',
        forbiddenExample:
          'Crier « Je vais appeler un admin, tu fais du ForceRP ! » en plein milieu d’une prise d’otage.',
        sanction: 'Sanction prévue : Avertissement verbal à Warn.',
      },
    ],
  },
  {
    id: 'reglement-legal',
    index: '03',
    title: 'Règlement Légal',
    subtitle: 'Fonctionnement des services publics, de la justice et des entreprises civiles.',
    rules: [
      {
        id: 'lspd-procedures',
        title: 'Forces de l’ordre (LSPD) & Proportionnalité',
        shortDesc: 'Respect des procédures légales, droits Miranda et usage gradué de la force.',
        details:
          'Les agents doivent incarner des policiers professionnels. La lecture des droits, l’identification des suspects, la proportionnalité de la riposte et le respect du code pénal de Nocturna Roleplay sont obligatoires lors de chaque interpellation.',
        allowedExample:
          'Privilégier le dialogue, l’usage du taser ou le barrage routier avant d’ouvrir le feu sur un suspect non armé.',
        forbiddenExample:
          'Tirer à vue sur un véhicule en fuite qui n’a montré aucune arme ni mis de vies en danger immédiat, ou placer un suspect en cellule sans procès-verbal.',
        exceptions:
          'En situation de menace mortelle avérée (arme pointée sur un agent ou un otage), le tir létal immédiat est autorisé.',
        sanction: 'Sanction prévue : Sanction hiérarchique interne à Warn / Licenciement RP (Ban temporaire si abus grave de pouvoirs).',
      },
      {
        id: 'ems-secours',
        title: 'Services Médicaux (EMS) & Neutralité absolue',
        shortDesc: 'Priorité aux soins vitaux et stricte impartialité envers toutes les factions.',
        details:
          'Les médecins ont pour mission exclusive de sauver des vies. Ils ne peuvent pas prendre part aux fusillades, dissimuler des armes illégales dans leurs ambulances ni refuser de soigner un citoyen pour des motifs personnels.',
        allowedExample:
          'Sécuriser le périmètre avec la LSPD, stabiliser les blessés sur place puis procéder aux examens complets à l’hôpital.',
        forbiddenExample:
          'Réanimer des joueurs en plein échange de tirs actif sans attendre la fin du danger, ou utiliser un véhicule EMS pour transporter de la drogue.',
        exceptions:
          'Un médecin pris sous la menace peut obtempérer sous FearRP pour sa propre survie avant de signaler l’incident.',
        sanction: 'Sanction prévue : Warn à Radiation définitive du corps médical (Ban temporaire si complicité illégale en service).',
      },
      {
        id: 'corruption-services',
        title: 'Intégrité & Dossier de corruption',
        shortDesc: 'La corruption des agents publics est strictement encadrée et soumise à validation.',
        details:
          'Aucun membre de la LSPD, des EMS ou du Gouvernement ne peut vendre d’armes de service, effacer de casiers judiciaires ou divulguer des enquêtes sensibles sans un dossier narratif validé au préalable par l’Administration.',
        allowedExample:
          'Déposer un dossier écrit détaillant les motivations RP de votre personnage auprès de la direction avant toute action ambiguë.',
        forbiddenExample:
          'Vider l’armurerie du commissariat au profit d’un gang ou revendre des kits médicaux de service au marché noir.',
        sanction: 'Sanction prévue : Ban temporaire 7 jours à Ban définitif et suppression complète des biens concernés.',
      },
      {
        id: 'entreprises-civiles',
        title: 'Entreprises, Commerces & Concurrence loyale',
        shortDesc: 'Gestion réaliste des sociétés, fiches de paie et partenariats commerciaux.',
        details:
          'Les patrons d’entreprise (garages, restaurants, médias, sécurité privée) doivent maintenir une activité régulière, respecter la grille salariale et facturer leurs prestations via les outils officiels du serveur.',
        allowedExample:
          'Organiser des campagnes promotionnelles en ville, recruter des apprentis et négocier des contrats d’entretien avec l’État.',
        forbiddenExample:
          'Utiliser une entreprise uniquement pour blanchir de l’argent ou détourner l’intégralité de la trésorerie avant de fermer boutique.',
        sanction: 'Sanction prévue : Retrait de la gérance de l’entreprise à Warn / Ban temporaire en cas de fraude massive.',
      },
    ],
  },
  {
    id: 'reglement-illegal',
    index: '04',
    title: 'Règlement Illégal',
    subtitle: 'Organisation criminelle, braquages, prises d’otages et zones sensibles.',
    rules: [
      {
        id: 'effectifs-factions',
        title: 'Effectifs des groupes & Création de faction',
        shortDesc: 'Limites de membres en scène et obligation d’identité visuelle cohérente.',
        details:
          'Les groupes criminels reconnus (gangs, cartels, mafias) doivent respecter le plafond d’effectif défini par leur palier. Sur une même scène offensive (braquage ou règlement de comptes), il est interdit de dépasser 6 membres engagés simultanément (sauf convoi autorisé).',
        allowedExample:
          'Monter une opération structurée à 5 membres avec guetteurs, chauffeur et négociateur clairement identifiés.',
        forbiddenExample:
          'Appeler 15 personnes issues de trois groupes différents pour saturer une supérette ou tendre une embuscade à une patrouille isolée.',
        exceptions:
          'Les guerres de territoire officielles validées par le pôle illégal disposent d’un plafond spécifique communiqué aux chefs.',
        sanction: 'Sanction prévue : Annulation de scène et Warn collectif aux responsables du groupe.',
      },
      {
        id: 'braquages-equilibre',
        title: 'Braquages (Supérettes, Banques & Bijouteries)',
        shortDesc: 'Respect des effectifs LSPD requis, du temps de négociation et de la cohérence du loot.',
        details:
          'Chaque type de braquage exige un nombre minimal de policiers en service ainsi qu’une véritable phase de négociation. Le « braquage éclair » visant uniquement à récupérer le coffre et fuir en 30 secondes sans interaction est interdit.',
        allowedExample:
          'Prendre position dans une banque, ouvrir un dialogue radio ou face à face avec le négociateur LSPD et exiger un passage libre en échange de la sécurité des otages.',
        forbiddenExample:
          'Lancer deux braquages majeurs simultanément pour diviser la police, ou abattre les agents dès leur arrivée sans sommation.',
        sanction: 'Sanction prévue : Warn à Ban temporaire 48h et confiscation totale du butin.',
      },
      {
        id: 'prises-otages',
        title: 'Prises d’otages & Rançons',
        shortDesc: 'Interdiction des faux otages (complices) et respect des plafonds de rançon.',
        details:
          'L’otage doit être un citoyen neutre ou un rival capturé dans un cadre RP crédible — jamais un ami ou membre de votre groupe jouant la comédie. La vie d’un otage coopératif doit être préservée tant que les exigences raisonnables sont discutées.',
        allowedExample:
          'Capturer un employé sur le lieu du braquage, l’installer à l’abri des tirs et demander un accès libre ou une rançon modérée par tête.',
        forbiddenExample:
          'Demander un membre de votre gang de faire semblant d’être otage, kidnapper un policier sans motif majeur ou exécuter l’otage après avoir obtenu la fuite.',
        exceptions:
          'Si les forces d’intervention lancent un assaut létal malgré des négociations en cours, la protection de l’otage relève de leur responsabilité.',
        sanction: 'Sanction prévue : Warn lourd à Ban temporaire 7 jours (pour faux otage ou exécution gratuite).',
      },
      {
        id: 'alliances-guerres',
        title: 'Alliances, Guerres de territoire & Loyauté',
        shortDesc: 'Les alliances armées permanentes sont interdites sans validation du pôle illégal.',
        details:
          'Deux organisations peuvent conclure des accords commerciaux ponctuels (achat d’armes, partage de zone), mais ne peuvent pas fusionner leurs effectifs lors d’attaques contre un troisième groupe ou contre la LSPD.',
        allowedExample:
          'Acheter une cargaison à un cartel voisin dans un lieu neutre et repartir chacun de son côté.',
        forbiddenExample:
          'Former une coalition de trois gangs pour nettoyer la carte ou enchaîner les attaques de QG sans déclaration préalable.',
        sanction: 'Sanction prévue : Warn de faction à dissolution du groupe et Ban temporaire 3 à 7 jours.',
      },
      {
        id: 'zones-risques',
        title: 'Zones à risques & Points illégaux',
        shortDesc: 'Les zones de récolte et de traitement sont des zones de tension, pas des zones de FreeKill.',
        details:
          'Croiser un concurrent sur un point de récolte ou de blanchiment autorise le racket, l’intimidation ou le contrôle de zone, mais l’interaction verbale reste obligatoire avant tout coup de feu.',
        allowedExample:
          'Braquer un récolteur isolé, lui imposer de vider son sac ou de quitter le secteur sous menace armée.',
        forbiddenExample:
          'Sniper à 300 mètres toute personne s’approchant d’un champ illégal sans aucune prise de contact.',
        sanction: 'Sanction prévue : Warn à Ban temporaire 3 jours pour RDM en zone sensible.',
      },
    ],
  },
  {
    id: 'zones-safe-vehicules',
    index: '05',
    title: 'Zones Safe & Règles Véhicules',
    subtitle: 'Périmètres protégés, conduite réaliste, manœuvres PIT et respect des véhicules.',
    rules: [
      {
        id: 'zones-safe',
        title: 'Zones Safe (Hôpitaux, Commissariats, Mairie)',
        shortDesc: 'Aucune agression, vol de véhicule ou enlèvement n’est toléré dans les zones protégées.',
        details:
          'Les abords immédiats des hôpitaux (Pillbox), commissariats centraux, tribunaux, concessions automobiles et zones d’apparition des nouveaux arrivants sont des Zones Safe. Il est formellement interdit d’y déclencher une fusillade, d’y braquer un joueur ou d’y voler un véhicule.',
        allowedExample:
          'Déposer un collègue blessé devant l’entrée des urgences, garer proprement son véhicule et échanger calmement avec le personnel.',
        forbiddenExample:
          'Attendre la sortie d’un joueur devant l’hôpital pour le kidnapper, ou se réfugier volontairement au commissariat pour échapper à une scène illégale déjà engagée (« Safe Abuse »).',
        exceptions:
          'Si une course-poursuite débute à l’extérieur et que le fuyard entre en Zone Safe, la scène continue brièvement jusqu’à neutralisation ou fuite.',
        sanction: 'Sanction prévue : Warn immédiat à Ban temporaire 3 à 7 jours (également applicable en cas de Safe Abuse).',
      },
      {
        id: 'conduite-realiste',
        title: 'Conduite réaliste & Cohérence tout-terrain',
        shortDesc: 'Adapter sa conduite au type de véhicule et au revêtement de la route.',
        details:
          'Les sauts de tremplins irréalistes, les passages sur rails en berline basse et l’escalade de falaises en moto de route sont interdits. Chaque véhicule doit circuler sur un terrain adapté à sa garde au sol et à ses suspensions.',
        allowedExample:
          'Emprunter les sentiers de terre en SUV, pick-up 4x4 ou moto cross à allure maîtrisée.',
        forbiddenExample:
          'Utiliser les rochers en bordure d’autoroute comme rampe pour s’envoler au-dessus d’un barrage policier.',
        sanction: 'Sanction prévue : Avertissement verbal à Warn.',
      },
      {
        id: 'regles-pit',
        title: 'Manœuvres PIT & Courses-poursuites',
        shortDesc: 'Encadrement strict des contacts volontaires en poursuite (vitesse et gabarit).',
        details:
          'La manœuvre PIT (pousser l’aile arrière pour faire partir un véhicule en tête-à-queue) est réservée à la LSPD après autorisation de poursuite prolongée, à une vitesse maximale de 110 km/h et sur une zone dégagée (hors ponts, falaises et tunnels étroits). Un véhicule léger ne peut jamais percuter un camion lourd ou un fourgon blindé.',
        allowedExample:
          'Effectuer un léger contact sur le quart arrière droit à 90 km/h sur une avenue large après 5 minutes de refus d’obtempérer.',
        forbiddenExample:
          'Percuter frontalement un fuyard à 220 km/h (« Ramming »), pousser une moto en pleine vitesse ou envoyer un véhicule dans l’océan.',
        exceptions:
          'Un barrage fixe complet avec gyrophares et cônes reste autorisé si l’axe laisse une visibilité suffisante pour freiner.',
        sanction: 'Sanction prévue : Warn à Ban temporaire 48h (pour Ramming ou PIT dangereux non conforme).',
      },
      {
        id: 'vols-depannage',
        title: 'Vol de véhicules & Véhicules de service',
        shortDesc: 'Interdiction de voler sans scène les véhicules EMS, LSPD et dépannage.',
        details:
          'Les véhicules des services publics (ambulances, patrouilles LSPD, dépanneuses en intervention) sont protégés contre le vol gratuit. Même pour un véhicule civil, le vol doit avoir une utilité RP claire et ne jamais viser à détruire ou jeter le bien à l’eau par pure malice.',
        allowedExample:
          'Crocheter un véhicule garé dans un quartier industriel pour fuir discrètement après un braquage.',
        forbiddenExample:
          'Voler une ambulance stationnée devant l’hôpital pour faire des tours de ville ou noyer la voiture d’un joueur sans raison.',
        exceptions:
          'Fuite ultime de survie avec un véhicule de patrouille laissé ouvert uniquement si aucun autre moyen n’existe et sur très courte distance.',
        sanction: 'Sanction prévue : Warn à Ban temporaire 24h à 72h.',
      },
    ],
  },
];
