// Réglages du tir (spec du lot 2, §3.8) : toutes les constantes de ressenti et d'équilibrage, en un seul endroit.
// Module pur (ni DOM ni three). Chaque valeur dit en une ligne ce qu'elle change en jeu ; le lot 3 les reréglera à la
// main sur la longue distance (430 m).

// ─── Lunette ───────────────────────────────────────────────────────
export const LUNETTE = {
  ouvertureMs: 180,     // durée de l'ouverture : la vignette se resserre et le champ glisse de 60° vers 60 / zoom
  fermetureMs: 120,     // durée de la fermeture
  reticuleA: 2 / 3,     // part de l'ouverture à partir de laquelle le réticule apparaît (le dernier tiers)
  zoomMs: 120,          // temps pour que le zoom effectif atteigne 95 % du zoom choisi à la molette
  // Zoom choisi à la molette, entre les bornes de la mission (champ zoom de src/campaign/missions/ ; src/aim.js)
  pasMolette: 0.5,      // un cran de molette change le zoom d'autant (×4 → ×4,5), sur la grille de ce pas
  zoomParNiveau: 0.15,  // amélioration Lunette (décision 2 du lot 3) : le zoom maximum de la mission × (1 + 0,15 × niveau),
                        // ×1,45 au niveau 3 : ×8,7 pour un maximum de base de ×6, ×29 pour les ×20 que 3c donnera à M4
}

// ─── Recul ─────────────────────────────────────────────────────────
export const RECUL = {
  angleDeg: 2.5,        // le regard monte d'autant à chaque tir
  deriveDeg: 0.6,       // dérive latérale tirée au hasard, de part et d'autre (±)
  retourS: 0.45,        // temps du retour à moins de 5 % du recul (ressort amorti, sans rebond visible)
}

// ─── Culasse ───────────────────────────────────────────────────────
export const CULASSE = {
  dureeS: [1.2, 1.125, 1.05, 0.975, 0.9],   // temps sans pouvoir tirer après un coup, par niveau de Vélocité (0 à 4)
  // Sons de la course de 1,2 s ; une course plus courte (Vélocité) les rapproche d'autant, au même rythme.
  ouvertureS: 0.35,     // instant du son d'ouverture de la culasse après le coup
  fermetureS: 0.9,      // instant du son de fermeture
}

// ─── Balle (src/shot/ballistics.js, src/shot/balle.js ; spec du lot 3, §2 c) ─
// Trajectoire sans traînée : partie de l'œil, la balle recroise la ligne de visée à la distance de réglage de la
// lunette (celle qu'annonce Anton, champ zero de la mission), puis passe dessous en tombant.
export const BALLE = {
  vitesse: 800,         // vitesse à la bouche (m/s), sans Vélocité : 0,04 s de vol à 31 m, 0,19 s à 155 m, 0,54 s à 430 m
  vitesseParNiveau: 37.5,   // ajoutée par niveau de Vélocité (getStats().v0) : 950 m/s au niveau 4, 0,45 s à 430 m
  gravite: 9.81,        // chute (m/s²) : sans réglage, 7,7 cm à 100 m et 1,41 m à 430 m ; la lunette réglée la rattrape
  volMaxS: 0.6,         // une balle qui n'a rien rencontré au bout de ce temps (480 m, au-delà des 448 m de M4) est perdue :
                        // rien à entendre, personne ne réagit, le sillage s'arrête là où elle est
  segmentMaxS: 0.05,    // plus long bout de trajectoire cherché d'un coup (le pas plafonné de la boucle) : la corde s'écarte
                        // de la courbe de 3 mm au plus
}

// ─── Télémètre de la lunette (src/shot/telemetre.js) ───────────────
export const TELEMETRE = {
  periodeS: 0.1,        // la distance au point visé est relevée 10 fois par seconde (un rayon contre le décor et les PNJ)
  porteeM: 2000,        // au-delà, ou dans le ciel, il affiche « --- m »
}

// ─── Le coup de feu à l'écran ──────────────────────────────────────
export const LUEUR = {
  tenueS: 0.04,         // temps où la lueur chaude des bords de la lunette reste pleine après le coup
  fonduS: 0.1,          // temps où elle s'éteint ensuite (opacités : SHOT_FLASH de src/comfort.js, effets atténués)
}
export const SILLAGE = {
  longueur: 0.35,       // part du trajet entre la queue et la tête du sillage : plus haut, traînée plus longue
  fonduS: 0.25,         // effacement du sillage une fois la balle arrivée
  opacite: 0.85,        // opacité du sillage en vol
  canon: [0.15, -0.4, 0],   // départ du sillage dans le repère de la caméra (m) : sous la lunette, un peu à droite,
                            // pour qu'il monte dans l'image au lieu de se cacher derrière le trait vertical du réticule
}

// ─── Tremblement de la lunette ─────────────────────────────────────
// Écart quadratique moyen visé, en milliradians, de la visée autour du centre (racine de la moyenne de x² + y², en
// régime établi), apnée relâchée et Stabilité 0 ; même valeur à tous les zooms et à toutes les cadences d'image.
// Entre ces trois points, la loi est la parabole qui y passe. 1 mrad vaut 3 cm à 30 m et 43 cm à 430 m.
export const TREMBLEMENT = {
  calme: 0.35,          // stress 0 : 1 cm à 30 m, 15 cm à 430 m
  stressMi: 1.6,        // stress 0,5 : 5 cm à 30 m, 69 cm à 430 m
  stressPlein: 4.5,     // stress 1 : 14 cm à 30 m, 1,9 m à 430 m
  // Forme du mouvement, reprise du réglage d'avant le lot 2 : seules les proportions comptent, l'amplitude est
  // ramenée aux cibles ci-dessus (trembleParams, src/aim.js).
  aCoups: [14, 220],    // à-coups aléatoires, 14 + 220 × stress² : la part saccadée, qui domine sous le stress
  derive: [8, 30],      // dérive lente en huit (la respiration), 8 + 30 × stress : plus visible au calme
  respiration: [1.2, 1.5],   // fréquence de la respiration (rad/s), 1,2 + 1,5 × stress : le souffle s'accélère
  amortissement: 0.91,  // vitesse du réticule gardée à chaque soixantième de seconde : plus bas, mouvement plus heurté
  rappel: 0.97,         // écart au centre gardé à chaque soixantième de seconde : plus bas, retour plus rapide
}

// ─── Apnée (touche Maj) ────────────────────────────────────────────
export const APNEE = {
  dureeS: 4,            // souffle retenu au plus pendant ce temps
  rechargeS: 6,         // temps pour que la jauge se remplisse de nouveau
  stabilite: 0.15,      // tremblement multiplié par ce facteur pendant l'apnée
  stressParS: 0.10,     // stress ajouté par seconde d'apnée (le manque d'air)
}

// ─── Stress (0 à 1) ────────────────────────────────────────────────
export const STRESS = {
  monteeParS: 0.07,     // lunette ouverte : moitié en 7 s, plein en 14 s (divisé par le Sang-froid)
  descenteParS: 0.5,    // lunette fermée : on se calme en 2 s au plus
  parTir: 0.12,         // chaque coup de feu
  ouvertureLunette: 0.04,   // le clic droit qui ouvre la lunette
  fermetureLunette: 0.06,   // retiré quand on relâche la lunette
  tirManque: 0.15,      // tir manqué sans silencieux : les cibles fuient
  cibleAbattue: 0.1,    // retiré à chaque cible abattue
  gardeTouche: 0.45,    // garde touché sans silencieux : l'alerte part
}

// ─── Score par zone touchée ────────────────────────────────────────
export const SCORE_ZONE = {
  tete: 2,              // tir à la tête : points doublés
  torse: 1,             // torse : points de base
  membre: 0.6,          // bras ou jambe : la cible tombe, mais le tir rapporte moins
}

// ─── Zones touchées (rayons en mètres) ─────────────────────────────
// Calées sur les os des modèles (src/shot/hitzones.js), mesurées sur les sept GLB du jeu, sommet par sommet, debout
// et assis (tests/shot/glb-bones.test.js) : chaque rayon suit la distance typique de la peau (vêtements compris) à
// l'os. Plus grand, la zone déborde de la silhouette ; plus petit, la balle traverse un bord visible sans toucher.
export const ZONES = {
  tete: 0.10,           // sphère entre les os Head et HeadTop_End : 20 cm, pour une tête de 17 cm de large et 23 de haut
  machoire: 0.07,       // sphère du bas du visage (bouche, menton), comptée tête : plus grande, elle mord sur la gorge
  torse: 0.15,          // capsule des hanches au haut du dos : un rayon qui passe à 25 cm de l'axe la manque
  cou: 0.06,            // capsule de la base du cou jusque sous la tête, comptée torse
  bras: 0.06,           // bras, avant-bras et mains
  jambe: 0.08,          // cuisses et tibias
  pied: 0.05,           // pieds, de la cheville à la plante
  prefiltre: 0.3,       // marge ajoutée de chaque côté de la boîte grossière d'un PNJ avant le test des zones
}

// ─── Ce que la balle traverse (src/shot/occlusion.js) ──────────────
export const OCCLUSION = {
  departM: 0.5,         // le décor à moins de 50 cm de l'œil n'arrête pas la balle : l'appui du poste (rebord, muret)
  loinM: 1000,          // un rayon qui ne rencontre rien : son point au loin (resolveImpact) ; la balle, elle, est perdue
                        // au bout de son vol (BALLE.volMaxS), là où elle est
}

// ─── Son ───────────────────────────────────────────────────────────
export const SON = {
  vitesse: 343,         // vitesse du son (m/s) : le son de l'impact arrive distance / 343 s après la balle
  echoDb: -18,          // niveau de l'envoi vers l'écho de la carte : plus haut, l'écho se fait plus présent
  echoImpactM: 10,      // un impact plus loin que cela part aussi vers l'écho ; plus près, on n'entend que le coup sec
  // Niveau de chaque son d'impact (src/audio.js), en dB par rapport à sa recette (0 : tel quel ; +6 : amplitude
  // doublée, -6 : moitié) : plus haut, ce que la balle touche s'entend mieux. Recettes : chair, métal et pierre culminent
  // à 0,45, bois à 0,38, sol à 0,3, sous la détonation du tir (1,2).
  impactDb: { chair: 0, metal: 0, pierre: 0, bois: 0, sol: 0 },
}

// ─── Fuite des cibles (src/campaign/escape.js ; spec du lot 3, §2 f) ──
// Une mission qui déclare des sorties ou des abris (src/campaign/missions/) échoue quand une cible en fuite en atteint
// un ; sans eux, le cône d'avant le lot 3 décide. La stupeur et la portée de la chute vue sont des données de chaque
// mission (champ reaction), pas des réglages communs.
export const FUITE = {
  rayonArriveeM: 0.5,   // une cible en fuite à moins de cette distance d'une sortie ou d'un abri l'a atteint : échec
  coneDeg: 80,          // sans sortie ni abri : une cible en fuite hors de ce cône autour du regard de la caméra…
  coneDistanceM: 12,    // …et à plus de cette distance d'elle a fui (le délai pour se retourner) : échec
}
// Le passage d'un PNJ qui court droit vers un point (NPC.fuirVers : la cible vers une issue, sans contourner personne ;
// relectures de la tâche 3b.13 du lot 3). Le couloir de sa course : les fuyards n'y entrent pas (NPC._cederLePassage),
// les PNJ calmes en sortent d'un pas de côté, puis reviennent à leur place (NPC._laisserPasser, src/npc.js). Mesuré
// (tests/npc.passage.test.js : un invité immobile à 0,1 m de la ligne, 0,5 m au moins exigés entre les deux corps), le
// coureur de 1 à 5,6 m/s, l'invité au plus près à 0,65 m (5,6 m/s) à 0,70 m (1 m/s). Chaque valeur changée seule casse :
// devantM à 1,5 m, 0,46 m à 4,8 m/s (les frères de M2 ; à 2 m, 0,52 m à 5,6 m/s, de justesse) ; derriereM à 0, 0,46 m à
// 1 m/s (l'invité revient dans le dos du coureur ; 0,50 m à 1,3 m/s, le départ en marchant de 3b.14) ; demiLargeurM à
// 0,45 m, 0,45 m ; pasS à 1 s, 0,36 m à 4,8 m/s (0,56 m à 2,5 m/s, la fuite de M6). Chacun de ces quatre témoins y est
// rejoué. pasMaxMS, voisinM et retenueM sont tenus par leurs propres mesures (la vitesse du pas, l'écart entre deux
// invités, le côté du pas : tests/npc.passage.test.js et tests/m6.fete.test.js).
export const PASSAGE = {
  demiLargeurM: 0.7,    // le couloir, de part et d'autre de la ligne du coureur (m) : deux corps se frôlent à 0,45 m
  devantM: 3.5,         // il s'étend jusqu'à cette distance devant le coureur (m : 1,4 s de course à 2,5 m/s, la
                        //   fuite de M6 : le pas de côté, plafonné à pasMaxMS, commence assez tôt ; 2,5 m avant la
                        //   quatrième relecture de 3b.13)
  derriereM: 0.5,       // et depuis cette distance derrière lui (m) : à sa hauteur, on s'écarte encore
  pasS: 0.3,            // le pas de côté d'un PNJ calme, son temps d'amorti (s) : 0,7 m faits à 97 % en 0,8 s
  pasMaxMS: 1.5,        // et sa vitesse au plus (m/s) : 1,2 m (un danseur dont l'empreinte, de l'ancre aux hanches,
                        //   passe la ligne) en 1 s environ ; à 3 m/s (sans elle), les pieds du danseur patinaient
  voisinM: 0.45,        // le pas de côté ne mène pas son empreinte (de l'ancre aux hanches) plus près d'un autre PNJ
                        //   (m : épaule contre épaule), ni plus près que la danse seule ne les met, lui à sa place
  retenueM: 0.2,        // ce qu'un autre PNJ peut retenir du pas de côté, l'empreinte encore dans le couloir (m : le
                        //   couloir, 0,7 m, moins l'écart voulu au coureur, 0,5 m) ; au-delà, il passe de l'autre côté
}

// ─── Pluie du port (M3) ────────────────────────────────────────────
// La pluie de l'enquête (src/prologue/ambience.js), démarrée et coupée avec la nappe de la mission (src/audio.js).
export const PLUIE = {
  niveau: 0.04,         // niveau de la pluie du port : au-dessus de celle de l'enquête (0,03, RAIN_GAIN, jugée trop forte à 0,06 par Rayan), on est dehors ; plus haut, elle couvre le reste du son
  monteeS: 2,           // montée de la pluie au départ de la mission (elle s'éteint avec la nappe, en 1,2 s)
}

// ─── Écho de chaque carte (src/shot/acoustics.js) ──────────────────
// Réponse impulsionnelle générée au montage de la carte : quelques réflexions franches, puis un bruit qui décroît de
// façon exponentielle. dureeS : longueur de la réponse (la queue doit s'y éteindre) ; tr60S : temps pour perdre 60 dB
// (plus long, l'écho traîne) ; predelaiS : silence avant la première réflexion (plus long, les murs ou les collines
// paraissent plus loin) ; reflexions : nombre de réflexions franches, réparties sur etendueS, à niveau du bruit de
// fond près (plus serrées, plus l'espace est étroit) ; diffus : niveau de la traîne (bas : espace ouvert, peu de
// surfaces) ; clarte : 0 sourd (aigus coupés) à 1 brillant ; resonance : sonorité métallique, un écho très court qui
// se répète (gain gardé à chaque retour, periodeS entre deux retours), null sans.
export const ACOUSTIQUES = {
  // M1 : rue étroite entre deux façades, réflexions serrées
  rue: { dureeS: 1.3, tr60S: 1.0, predelaiS: 0.004, reflexions: 10, etendueS: 0.06, diffus: 1, clarte: 0.65, resonance: null },
  // M2 : place entourée d'immeubles, réflexions plus espacées
  place: { dureeS: 1.9, tr60S: 1.5, predelaiS: 0.015, reflexions: 6, etendueS: 0.16, diffus: 1, clarte: 0.6, resonance: null },
  // M3 : port, entre conteneurs et hangars, long et métallique
  port: { dureeS: 3.0, tr60S: 2.4, predelaiS: 0.02, reflexions: 6, etendueS: 0.2, diffus: 1, clarte: 0.8, resonance: { gain: 0.55, periodeS: 0.0031 } },
  // M4 : base militaire, champ ouvert : court
  base: { dureeS: 0.9, tr60S: 0.7, predelaiS: 0.03, reflexions: 3, etendueS: 0.12, diffus: 0.6, clarte: 0.7, resonance: null },
  // M5 : désert et collines, très ouvert : peu de traîne, des retours lointains qui roulent longtemps
  colline: { dureeS: 2.6, tr60S: 2.0, predelaiS: 0.12, reflexions: 3, etendueS: 0.8, diffus: 0.25, clarte: 0.45, resonance: null },
  // M6 : le tireur est dans un appartement, à sa fenêtre : court et sourd
  interieur: { dureeS: 0.5, tr60S: 0.35, predelaiS: 0.003, reflexions: 8, etendueS: 0.025, diffus: 1, clarte: 0.15, resonance: null },
}

// ─── Marques d'impact ──────────────────────────────────────────────
export const MARQUES = {
  max: 24,              // marques laissées dans le décor au plus ; la plus ancienne part au-delà
}

// ─── Routines des PNJ (src/campaign/routines.js ; plan du sous-lot 3b, tâche 3b.6) ──
// L'appel au téléphone (Markov en M1) : il marche dans son allée, puis va au point d'appel et y téléphone, en boucle.
export const APPEL = {
  premierApresS: 6,     // la première marche dure ce temps (s) avant qu'il parte vers le point d'appel
  dureeS: [15, 25],     // durée d'un appel (s), tirée entre ces bornes à son début
  entreS: [10, 15],     // durée de la marche entre deux appels (s), tirée entre ces bornes à son début
  arriveeM: 0.25,       // il décroche à cette distance du point d'appel (m), le long de l'allée
  poseS: 0.3,           // le bras porte le téléphone à l'oreille, ou le redescend, en ce temps (s de jeu)
}
// ─── Enchaînement (src/campaign/mentions.js ; plan du sous-lot 3b, tâche 3b.8) ──
// La règle par défaut, celle d'avant le lot 3 : deux cibles abattues à moins de fenetreS l'une de l'autre, au temps de la
// mission (la pause et le ralenti n'y comptent pas), rapportent des points. Une mission peut avoir la sienne
// (enchainement, src/campaign/missions/index.js : ENCHAÎNÉ en M2).
export const ENCHAINEMENT = {
  fenetreS: 4,          // écart au plus (s, exclu) entre deux cibles abattues
  points: 100,          // ce que rapporte la seconde, en plus de son score (le fil dit « ⚡ DOUBLE ÉLIMINATION »)
}

// Le suiveur (le frère de M2, le garde du corps de M1, Mira en M3) : sa place auprès de son meneur, qu'il rejoint.
export const SUIVEUR = {
  arretM: 0.05,         // le meneur arrêté, il s'arrête à moins de cette distance de sa place (m)
  gain: 1.5,            // à son pas s'ajoute ce gain (1/s) fois son retard sur sa place (m) : il la rattrape
  rattrapage: 1.5,      // sans dépasser ce multiple du pas du meneur (ni le sien propre, s'il est plus grand)
  ecartMinM: 0.9,       // jamais plus près de son meneur (m) : il s'écarte quand le meneur vient sur lui (tâche 3b.10)
}

// ─── La fête de M6 (src/campaign/party.js ; plan du sous-lot 3b, tâches 3b.14 et 3b.15) ──
export const FETE = {
  departVitesse: 1.3,   // marche du commanditaire vers la porte, son appel de 90 s fini (m/s) : de 4,1 s (canapés) à 21,1 s (bar)
  // La musique qu'on entend de la verrière (src/audio.js, startMissionAmbience({ fete })), coupée par la panique
  musique: {
    niveau: 0.05,       // gain de la fête au maître : sous la nappe de tension (0,16), on la devine plus qu'on ne l'écoute
    tempoBpm: 118,      // le tempo de la basse, quatre temps par mesure
    passeBasHz: 220,    // la baie et la rue n'en laissent passer que le grave : étouffée, de l'autre côté de la rue
    coupureS: 0.6,      // la panique : la musique tombe en ce temps (quelqu'un coupe le son, s)
  },
}
