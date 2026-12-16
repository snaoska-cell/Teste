export const DEFAULT_RULE_CATEGORIES = [
  {
    id: 'esprit-horreur',
    title: 'Esprit & Immersion Horreur',
    subtitle: 'Principes de partage, de respect des récits et de participation aux scénarios sur Nocturna.',
    rules: [
      {
        id: 'spoilers-avertissements',
        title: 'Spoilers & Avertissements de contenu',
        shortDesc: 'Prévenez les membres avant de révéler la fin d’un film, jeu ou récit d’horreur.',
        details:
          'Lorsque vous publiez une analyse, critique ou théorie sur une œuvre récente (film, série, jeu vidéo, ARG, livre), indiquez clairement le titre concerné dès la première ligne afin de préserver la découverte des autres fans.',
        sanction:
          'Sanction prévue : Rappel à l’ordre ou suppression du passage concerné (Warn en cas de récidive volontaire).',
      },
      {
        id: 'scenarios-choix',
        title: 'Participation aux scénarios à choix multiples',
        shortDesc: 'Jouez le jeu collectivement dans #horreur-survie sans tricher ni spammer.',
        details:
          'Les scénarios à choix multiples permettent à toute la communauté de décider de la suite d’une histoire d’épouvante. L’utilisation de doubles comptes pour fausser un vote ou la publication de choix hors-sujet sont interdits.',
        sanction:
          'Sanction prévue : Annulation des votes frauduleux et Warn (Suspension en cas de multi-compte).',
      },
      {
        id: 'creations-credits',
        title: 'Créations originales, Creepypastas & Crédits',
        shortDesc: 'Citez systématiquement les auteurs lorsque vous partagez une œuvre qui n’est pas la vôtre.',
        details:
          'Que vous partagiez une nouvelle d’horreur, un court-métrage, une illustration ou une piste audio, précisez toujours s’il s’agit d’une création personnelle ou mentionnez le créateur d’origine.',
        sanction:
          'Sanction prévue : Retrait de la publication sans crédit, puis Warn si usurpation d’auteur.',
      },
      {
        id: 'flood-spam',
        title: 'Qualité des échanges & Zéro Spam',
        shortDesc: 'Évitez le flood, les chaînes répétitives et la publicité non autorisée.',
        details:
          'Les messages à répétition, liens publicitaires vers d’autres plateformes sans accord staff et publications vides destinées à saturer le fil d’actualité nuisent à la lecture des salons.',
        sanction: 'Sanction prévue : Suppression des messages à Warn / Suspension temporaire.',
      },
    ],
  },
  {
    id: 'securite-communaute',
    title: 'Sécurité & Respect Communautaire',
    subtitle: 'Protection des membres, bienséance et limites strictes sur Nocturna.',
    rules: [
      {
        id: 'respect-bienveillance',
        title: 'Respect, Comportement & Propos interdits',
        shortDesc: 'Tolérance zéro envers la toxicité, le harcèlement et les propos discriminatoires.',
        details:
          'Nocturna est une communauté dédiée aux passionnés d’horreur. L’effroi reste dans nos histoires : les insultes gratuites, le harcèlement ciblé, les menaces réelles et tout propos raciste, homophobe ou sexiste sont strictement bannis.',
        sanction:
          'Sanction prévue : Suspension temporaire 7 jours à bannissement définitif immédiat.',
      },
      {
        id: 'urbex-securite',
        title: 'Urbex responsable & Sécurité réelle',
        shortDesc: 'Aucune incitation à l’intrusion dangereuse ni diffusion d’adresses privées.',
        details:
          'Dans #horreur-observations ou #medias-horreur, il est interdit de publier des coordonnées précises de lieux privés dangereux, de propriétés habitées ou d’encourager des défis mettant des personnes en danger réel.',
        sanction:
          'Sanction prévue : Suppression immédiate du message et Warn grave à Suspension.',
      },
      {
        id: 'contenus-choquants',
        title: 'Limites sur la violence réelle & Contenus interdits',
        shortDesc: 'Fiction horrifique autorisée, mais aucun gore réel, contenu illégal ou NSFW explicite.',
        details:
          'Nocturna célèbre l’horreur fictive (paranormal, psychologique, slasher, liminal, found footage). Toute image ou vidéo de violence réelle, d’automutilation, de cruauté animale ou contenu sexuellement explicite est strictement proscrite.',
        sanction:
          'Sanction prévue : Suppression immédiate et bannissement définitif sans préavis.',
      },
      {
        id: 'vie-privee',
        title: 'Protection de la vie privée (Doxxing interdit)',
        shortDesc: 'Ne divulguez jamais d’informations personnelles sur un membre ou un tiers.',
        details:
          'Publier le nom réel, l’adresse, le numéro de téléphone ou des captures privées d’un autre utilisateur sans son consentement est une infraction critique.',
        sanction: 'Sanction prévue : Bannissement définitif immédiat.',
      },
    ],
  },
  {
    id: 'salons-et-canaux',
    title: 'Usage des Salons & Fermeture',
    subtitle: 'Organisation des salons dédiés horreur, communauté et modération d’accès.',
    rules: [
      {
        id: 'bon-salon',
        title: 'Respect du thème de chaque salon',
        shortDesc: 'Publiez dans le salon horreur ou communautaire adapté à votre sujet.',
        details:
          'Utilisez #horreur-survie pour les scénarios à choix multiples, #horreur-histoires pour vos récits et creepypastas, #horreur-observations pour vos anomalies/lieux insolites, #horreur-theories pour vos enquêtes et #general pour discuter librement.',
        sanction: 'Sanction prévue : Rappel à l’ordre ou déplacement/suppression du fil.',
      },
      {
        id: 'salons-fermes',
        title: 'Fermeture et réouverture d’un salon',
        shortDesc: 'Certains rôles autorisés peuvent fermer temporairement un salon pour maintenance ou modération.',
        details:
          'Lorsqu’un membre du staff doté de la permission ferme un salon, les publications, réponses et votes y sont suspendus jusqu’à sa réouverture. Merci de respecter les consignes affichées sans contourner le verrouillage dans un autre salon.',
        sanction: 'Sanction prévue : Warn en cas de contournement délibéré d’un salon fermé.',
      },
      {
        id: 'liens-externes',
        title: 'Liens externes & Sécurité des fichiers',
        shortDesc: 'Partagez uniquement des liens fiables (pas de liens suspects ou malveillants).',
        details:
          'Tout lien raccourci opaque, exécutable ou site frauduleux visant à tromper les membres entraîne un retrait immédiat.',
        sanction: 'Sanction prévue : Warn lourd à Bannissement définitif selon le risque.',
      },
    ],
  },
  {
    id: 'moderation-tickets',
    title: 'Modération, Candidatures & Tickets',
    subtitle: 'Fonctionnement du support, recrutement staff et contestation des sanctions.',
    rules: [
      {
        id: 'tickets-support',
        title: 'Utilisation loyale des tickets support',
        shortDesc: 'Ouvrez un ticket clair avec preuves si vous signalez un abus ou un bug.',
        details:
          'Les tickets sont traités par notre équipe bénévole. Décrivez votre demande calmement, évitez d’ouvrir plusieurs tickets pour le même sujet et respectez les délais de réponse.',
        sanction: 'Sanction prévue : Fermeture du ticket ou Warn en cas d’abus manifeste.',
      },
      {
        id: 'candidatures-equipe',
        title: 'Sincérité des candidatures staff',
        shortDesc: 'Rédigez vos réponses vous-même avec honnêteté.',
        details:
          'Les candidatures copiées ou générées sans réflexion personnelle sont refusées. Respectez le délai de carence entre deux candidatures pour un même poste.',
        sanction: 'Sanction prévue : Refus immédiat du dossier.',
      },
      {
        id: 'contestation-sanctions',
        title: 'Contestation & Impartialité du staff',
        shortDesc: 'Toute sanction peut être contestée de manière argumentée dans votre compte.',
        details:
          'Si vous estimez qu’un avertissement ou une suspension est injustifié, utilisez l’outil de contestation dédié dans « Statut du compte ». Tout abus d’autorité d’un membre du staff doit être signalé à la Direction.',
        sanction: 'Sanction prévue : Révision impartiale par un administrateur ou la Direction.',
      },
    ],
  },
];
