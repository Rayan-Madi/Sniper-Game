// M2, les frères (spec du lot 3, §3 ; plan du lot 3a, tâche A2 ; plan du sous-lot 3b, tâches 3b.9 et 3b.10) : la place,
// de nuit (23 h), vue du toit d'en face. Viktor tire du muret d'un immeuble de 18 m ; le poste regarde le milieu de
// l'encaissement, devant la boucherie Sanctechair, à 45,4 m en oblique pour les 42 qu'annonce Anton (41,7 à
// l'horizontale). Luc et Marc encaissent devant la boucherie, sous la lumière chaude de sa vitrine ; leurs deux gardes se
// tiennent de part et d'autre, côté poste ; les civils traversent la place. « Ils ne se quittent jamais » : Marc suit Luc
// à 1,2 m (tâche 3b.10). « Tu en touches un, l'autre court » : le survivant se fige 0,4 s à la chute de son frère, puis
// court vers la ruelle, et la mission échoue s'il l'atteint (2,8 s depuis le milieu de l'encaissement). « Enchaîne » :
// ENCHAÎNÉ sous 2 s. Un tir manqué laisse une seconde chance : les frères s'accroupissent 2,5 s, puis courent.
// Champs et ancres : voir index.js ; la carte est src/maps/m2-place.js.
export default {
  numero: 2,
  nom: 'Niveau 2 : La place',
  points: 2,

  poste: { oeil: 'oeil', regard: 'regard' },   // au muret du toit d'en face ; la vue part vers l'encaissement
  zone: 'zone',
  zoom: { depart: 4, min: 3, max: 6 },
  zero: 42,   // réglage de la lunette (m) : la distance qu'annonce Anton au briefing
  // La nuit : plans de la caméra d'avant (les 200 m suffisent), une brume de nuit de 55 à 140 m, de la couleur du ciel
  // de la carte, qui laisse l'encaissement net (10 % de brume à 45 m avec celle de 40 à 100 m d'avant) et cache le bord
  // du sol ; la lune, haute derrière le tireur, à sa gauche, visée vers l'encaissement : l'immeuble du poste jette son
  // ombre sur le bas de la place, la boucherie et les frères restent sous la lune
  profil: {
    near: 0.1, far: 200,
    brume: { type: 'lin', couleur: 0x0a0a18, debut: 55, fin: 140 },
    soleil: { pos: [-10, 45, 60], cible: [-2, 0, -19.5] },
    cadreOmbre: 60,
  },

  casting: {
    // Les frères Sanctechair, le modèle de leurs portraits : Luc au polo blanc de sa texture, Marc au polo beige de son
    // signe au briefing, teint sur ce seul maillage. Luc marche dans l'encaissement, devant la boucherie, sa sacoche
    // d'encaissement à la ceinture (décision 10 de la spec du lot 3, première lecture : la fiche la nomme, le jeu la
    // montre ; src/npc.js, ACCESSOIRES). Marc ne le quitte pas : à 1,2 m à sa droite, ou à sa gauche quand Luc a fait
    // demi-tour (le suiveur prend la plus proche des places symétriques : il ne le traverse jamais), sans zone à lui
    cibles: [
      { modele: 'gangster_man_02', femme: false, prenom: 'Luc', zone: 'encaissement', accessoire: 'sacoche' },
      { modele: 'gangster_man_02', teinteMaillage: { Ch01_Shirt: 0xd9c19a }, femme: false, prenom: 'Marc',
        routine: { type: 'suiveur', meneur: 0, decalage: [1.2, 0] } },
    ],
    // Les deux gardes, de part et d'autre de l'encaissement, côté poste (rapport M2 : « postes fixes vers (−7 ; −14) et
    // (5 ; −14) »), chacun dans sa petite zone
    gardes: { nombre: 2, entrees: [{ zone: 'gardeOuest' }, { zone: 'gardeEst' }] },
    // Sur la place, jusqu'à 2,5 m de l'encaissement ; aucun sosie des frères
    civils: { nombre: [3, 5], zone: 'place', exclure: ['gangster_man_02'] },
  },
  allure: { cibles: 0.6, gardes: 0.4, imprevisibles: false },   // la fuite des cibles à 0,6 × 8 = 4,8 m/s
  marqueurs: false,   // aucun marqueur après le tutoriel (M1) : la fiche du HUD et les signes du briefing (tâche A7)
  // Les dossiers 02-A et 02-B du briefing (NOM, RÔLE, SIGNE), sans ordre de tir : « Enchaîne ». La sacoche de Luc :
  // décision 10 de la spec du lot 3 (« sacoche de Luc dans la fiche HUD seulement »), lue de la première façon, la
  // recommandation appliquée le 24 novembre 2026 en attendant la réponse de Rayan (spec, §4, décision 10 ; écart 16 du
  // §2 « 3b ») : Luc porte une sacoche visible et la fiche la nomme, pour qu'elle ne promette qu'un signe que le jeu
  // montre (le briefing dit « POLO BLANC »). La ligne commune, ce que le briefing dit des deux (« Ce soir, ils
  // encaissent sur la place, devant la boucherie », « Ils ne se quittent jamais »).
  fiche: {
    ordre: false,
    entrees: [
      { cibleId: 0, nom: 'LUC SANCTECHAIR', role: 'L\'AÎNÉ', signe: 'POLO BLANC · SACOCHE', portrait: 'freres-a' },
      { cibleId: 1, nom: 'MARC SANCTECHAIR', role: 'LE CADET', signe: 'POLO BEIGE', portrait: 'freres-b' },
    ],
    commun: 'DEVANT LA BOUCHERIE · TOUJOURS ENSEMBLE',
  },

  fuite: 'opposee',   // celle des civils et des gardes autour d'un impact (les frères ne fuient que vers la ruelle)
  // La ruelle, entre la boucherie et l'immeuble de droite (« FUITE PROBABLE » au briefing) : un frère qui l'atteint en
  // fuyant fait échouer la mission ; le cône ne compte plus (src/campaign/escape.js)
  sorties: ['ruelle'],
  abris: [],
  fuiteMessages: { ruelle: '{prenom} a filé par la ruelle.' },
  // Le survivant voit tomber son frère (à 1,2 m ; un garde aussi, jusqu'à 15 m) ou entend le départ (45 m : 0,13 s),
  // se fige 0,4 s (« survivant stupéfait 0,4 s », spec §3), puis court vers la ruelle (src/campaign/alarm.js)
  reaction: { stupeurS: 0.4, rayonChuteM: 15 },
  // Un tir manqué : accroupis sur place 2,5 s, puis la ruelle (décision 13 de la spec du lot 3 : une seconde chance)
  apresTirManque: { accroupiS: 2.5 },
  perteDeVueS: null,
  fenetres: [],
  radio: [],
  fin: { calmeS: 0 },
  // « Enchaîne, Viktor » : les deux frères à moins de 2 s l'un de l'autre, au temps de la mission (« TIR 1 → TIR 2 < 2 s »
  // au briefing) ; 100 points, et ENCHAÎNÉ au rapport (src/campaign/mentions.js)
  enchainement: { fenetreS: 2, points: 100, fil: '⚡ ENCHAÎNÉ (+100 pts)', mention: 'ENCHAÎNÉ' },
}
