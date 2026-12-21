// M6, la fête (spec du lot 3, §3 ; plan du lot 3a, tâche A2 ; plan du sous-lot 3b, tâche 3b.11) : la villa Moreau, de
// nuit, vue de l'atelier sous verrière d'en face, à 38 m. Le sous-lot 3b la refait d'après son briefing : le poste et la
// villa (3b.11), les rôles fixes de la foule (3b.12), la fuite vers la porte d'entrée (3b.13), la fenêtre liée à l'appel
// (3b.14 : au bout de 90 s, il raccroche et part vers la porte). Champs et ancres : voir index.js ; la carte est src/maps/m6-fete.js.
export default {
  numero: 6,
  nom: 'Niveau 6 : La Fête',
  points: 5,

  // L'ouverture de l'atelier sous verrière, sur le toit de l'immeuble d'en face, qui regarde le milieu de la piste
  poste: { oeil: 'oeil', regard: 'regard' },
  zone: 'zone',
  // La lunette part à ×3, le zoom de départ de la spec (§3, M6). Sa lentille (d'un rayon de 0,38 fois la hauteur de
  // l'écran, src/scope.js ; le reste est noir) couvre une dizaine de mètres à 38 m : la piste et ses bords. Toute la
  // salle, celle de la réplique d'Anton (« Vue sur toute la salle. », maquette cinematiques/briefing-m6.html), se voit
  // sans la lunette.
  zoom: { depart: 3, min: 3, max: 6 },
  zero: 38,   // réglage de la lunette (m) : la distance qu'annonce Anton au briefing
  // 23 h, nuit : la brume d'avant, de la couleur du ciel de la carte ; la lune derrière le tireur, haute (34,5°), visée
  // vers le milieu de la piste : elle entre par la baie au-dessus de l'immeuble du tireur, dont l'ombre s'arrête dans la
  // rue (z = −10,5), et la salle reste éclairée (spec §2, précisions de A3 : jamais réglée par la carte)
  profil: {
    near: 0.1, far: 200,
    brume: { type: 'lin', couleur: 0x0a0a14, debut: 60, fin: 130 },
    soleil: { pos: [5, 55, 60], cible: [0, 0, -20] },
    cadreOmbre: 60,
  },

  casting: {
    // Le commanditaire, à identifier : aucune photo, un homme au modèle de la foule (gangster_man_02, décision 6 de la
    // spec du lot 3), au polo sombre, et à l'ombre des civils (sans marqueur). Son comportement le trahit : pendant que
    // la piste danse, il ne danse pas et il a le téléphone à l'oreille, le seul de la salle. Sa place est tirée à chaque
    // montage parmi les 14 places des invités qui ne dansent pas (la fête à rôles fixes, src/campaign/party.js ; tâche
    // 3b.12) : assis sur un canapé, au bar, au DJ ou côté baie.
    cibles: [{ modele: 'gangster_man_02', teinteMaillage: { Ch01_Shirt: 0x3a3f4a }, routine: { type: 'telephone' }, femme: false }],
    // Aucun garde : le briefing n'en a aucun (décision 12 de la spec, question 1 du plan du sous-lot 3b)
    gardes: { nombre: 0 },
    // Les 23 invités de la fête (le compte des civils, que lisent le contrat de la mission et l'ensemble des modèles) :
    // foule très dense, un tir sur un innocent, et la mission échoue
    civils: { nombre: 23 },
    // La fête à rôles fixes : les 24 places de la carte (ancres places de src/maps/m6-fete.js : 10 danseurs, 4 au bar, 2
    // au DJ, 2 à la baie, 6 assis), les modèles des 23 invités (la foule de la spec : décision 6), et deux leurres au
    // modèle et au polo du commanditaire, le premier à côté de lui, le second dans l'autre posture (écart 11 de la
    // spec, §2 « 3b » : seul son comportement le désigne, jamais sa silhouette)
    fete: {
      places: [
        'danse1', 'danse2', 'danse3', 'danse4', 'danse5', 'danse6', 'danse7', 'danse8', 'danse9', 'danse10',
        'bar1', 'bar2', 'bar3', 'bar4', 'dj1', 'dj2', 'baie1', 'baie2',
        'assis1', 'assis2', 'assis3', 'assis4', 'assis5', 'assis6',
      ],
      modeles: { gangster_man_02: 8, mafia_woman_02: 8, mafia_woman_03: 7 },
      leurres: 2,
    },
  },
  // fuite : 2,5 m/s dans la foule (tâche 3b.13, question 4 du plan ; décision 15 de la spec), pour le commanditaire
  // comme pour ses invités, au lieu de speed × 8 = 5,6 m/s : de 2,6 à 3,5 s d'un canapé à la porte, stupeur comprise,
  // 11,5 s du bar. À juger en jouant
  allure: { cibles: 0.7, gardes: 0.5, imprevisibles: true, fuite: 2.5 },
  marqueurs: false,
  // La fête qu'on entend de la verrière (spec du lot 3, §3, M6 : « fête audible et étouffée » ; tâche 3b.15) : la basse
  // de la musique d'en face, étouffée par la baie et la rue (src/audio.js ; réglages FETE.musique, src/shot/tuning.js),
  // coupée dès que la foule panique ou que la cible tombe
  musique: 'fete',
  // Ce que sait Anton (briefing : DANSE : NON, TÉLÉPHONE : OUI, VISAGE : ????) : ni nom ni photo. « Assis », que disait
  // la fiche d'avant la tâche A7, n'est pas au briefing (rapport M6 du lot 3) ; depuis la fête à rôles fixes (tâche
  // 3b.12), il peut être debout. « À » et « L'OREILLE » liés par une espace insécable (\u00a0) : la colonne de la
  // fiche coupe la ligne après « TÉLÉPHONE », jamais après « À ».
  fiche: {
    ordre: false,
    entrees: [{ cibleId: 0, nom: '???', role: 'COMMANDITAIRE', signe: 'NE DANSE PAS · TÉLÉPHONE À\u00a0L\'OREILLE · VISAGE INCONNU', portrait: null }],
  },

  // Autour d'un impact, les invités courent vers le côté le plus proche (fuite latérale) ; le commanditaire, lui, n'en
  // fuit pas sur-le-champ (ciblesExclues, src/campaign/panique.js) : au son du départ (d / 343 s), il se fige 0,5 s,
  // puis il fuit en ligne droite vers la porte d'entrée (ancre porte de la carte : la sortie de la mission depuis la
  // tâche 3b.13), à travers la foule, et l'atteindre fait échouer la mission
  fuite: 'laterale',
  sorties: ['porte'],
  abris: [],
  fuiteMessages: { porte: 'Le commanditaire a quitté la fête.' },
  reaction: { stupeurS: 0.5, rayonChuteM: 15 },
  perteDeVueS: null,
  // L'appel de 90 s (décision 8 de la spec du lot 3 : « l'écran s'éteint et il se lève » ; tâche 3b.14) : ouvert au départ
  // de la mission, son échéance est l'événement raccroche. Le commanditaire raccroche alors, se lève s'il est assis et
  // marche vers la porte (raccrocherEtPartir, src/campaign/party.js, à FETE.departVitesse) ; l'atteindre fait échouer la
  // mission, comme la fuite. Aucun minuteur à l'écran ; Anton le dit au raccroché (décision 14, question 3 du plan)
  fenetres: [{ nom: 'appel', depart: 'depart', dureeS: 90, echeance: { evenement: 'raccroche' } }],
  radio: [{ evenement: 'raccroche', texte: 'Il raccroche. Il s\'en va.', fois: 1 }],
  fin: { calmeS: 0 },
}
