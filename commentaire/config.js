// =============================================================
//  commentaire/config.js — Réglages du kit de commentaire
//  Indépendant de l'outil RMV (racine) et du tournoi (tournoi/).
//  ⚠ Ne JAMAIS mettre la clé de régie ici : le dépôt est public.
//  ⚠ Ne JAMAIS mettre de vraies fiches d'équipe ici : elles vivent
//    dans Firebase, dans une partie lisible seulement avec la clé.
// =============================================================
window.COMMENTAIRE_CONFIG = {

  twitch: "silex62",

  // Prédictions Twitch lancées depuis le contrôle (onglet « Prono »).
  // clientId : celui de ton application sur dev.twitch.tv (il est public, ce n'est pas un secret).
  // Adresse de redirection à enregistrer là-bas :
  //   https://6lexx.github.io/volley-overlay/commentaire/twitch.html
  predictions: {
    clientId: "bosc0h2egmamssg4oibnrllr6zhoez",
    dureeMin: 20,                      // durée des votes proposée (l'échauffement), 30 min maximum
    titre: ""                          // vide = « Qui gagne : RMV ou TAC ? »
  },

  // Même projet Firebase que l'overlay RMV et le tournoi
  firebase: {
    apiKey:      "AIzaSyDIcfrcXxCxHwl9GA0v6jr7avvJTEn5gqM",
    authDomain:  "volley-overlay-59f09.firebaseapp.com",
    databaseURL: "https://volley-overlay-59f09-default-rtdb.europe-west1.firebasedatabase.app",
    projectId:   "volley-overlay-59f09",
    appId:       "1:490432783373:web:a358da2d36195d42846144"
  },

  // Formats proposés à la création d'un match
  formats: {
    "3sets":  { nom: "3 sets gagnants · 25 pts · tie-break en 15", setsGagnants: 3, points: 25, tieBreak: 15, ecart: 2 },
    "2sets":  { nom: "2 sets gagnants · 25 pts · tie-break en 15", setsGagnants: 2, points: 25, tieBreak: 15, ecart: 2 },
    "unique25": { nom: "Set unique en 25",                         setsGagnants: 1, points: 25, tieBreak: 25, ecart: 2 },
    "unique21": { nom: "Set unique en 21",                         setsGagnants: 1, points: 21, tieBreak: 21, ecart: 2 }
  },

  // Bandeau commentateur (bouton « Commentateur » du contrôle, entre les sets)
  commentateur: {
    titre:     "Au micro",
    prenom:    "Matthys",
    instagram: "@matthys62245",
    reseaux: [                         // défilent à droite du prénom
      { type: "twitch",  texte: "silex62", legende: "En direct sur Twitch" },
      { type: "youtube", texte: "@6silex", legende: "Replays sur YouTube" },
      { type: "instagram", texte: "@silex62_twitch", legende: "Les prochains matchs" },
      { type: "tipeee",  texte: "tipeee.com/silex62", legende: "Soutenir les directs" }
    ],
    rotationSec: 8
  },

  // Bandeau invité : co-commentateur ou interview. Nom, précision et réseaux se remplissent
  // dans le contrôle (onglet « Invité »), pas ici. roles = texte de l'onglet orange.
  invite: {
    roles: { cocom: "Au micro", interview: "Interview", invite: "Invité" },
    rotationSec: 8
  },

  // Panneau « Club à l'honneur » : titre pour le club suivi, et pour l'autre club
  // (bouton « Réseaux 2e club » du contrôle)
  honneur: {
    titre:      "Club à l'honneur",
    titreAutre: "Suivez aussi"
  },

  // Panneau discret en haut à droite pendant le match : sort d'un trait,
  // fait défiler les réseaux un par un, rentre, puis pause
  diffusion: {
    rotationSec: 10,                   // durée de chaque réseau dans le panneau
    pauseSec:    120,                  // temps sans panneau entre deux passages
    elements: [                        // avant = petit texte gris, texte = en blanc
      { type: "twitch",    avant: "Diffusé par", texte: "silex62" },
      { type: "youtube",   avant: "Replays",     texte: "@6silex" },
      { type: "instagram", avant: "Insta",       texte: "@silex62_twitch" },
      { type: "tipeee",    avant: "Soutenir",    texte: "tipeee.com/silex62" }
    ]
  },

  affichage: {
    recapSetSec:     20,   // volet de fin de set, lancé tout seul
    coteSec:         12,   // rappel « changement de côté » au tie-break
    tempsMortSec:    30,   // durée d'un temps mort
    serieMin:         5,   // bandeau « série » à partir de N points d'affilée
    serieSec:         8,   // durée du bandeau série après chaque point
    aceSec:           6,   // durée du bandeau « ACE » après un ace
    generalParDefaut: true, // hors set (avant le match, entre les sets, à la fin) : bandeau Général au lieu de la plaque
    generalApresSec: 20    // entre deux sets : la plaque reste N s après le dernier point, puis le Général
  }
};
