// M2, les frères (spec du lot 3, §3 ; plan du lot 3a, tâche A2 ; plan du sous-lot 3b, tâches 3b.9 et 3b.10) : la place,
// de nuit (23 h), vue du toit d'en face. Viktor tire du muret d'un immeuble de 18 m ; le poste regarde le milieu de
// l'encaissement, devant la boucherie Sanctechair, à 45,4 m en oblique pour les 42 qu'annonce Anton (41,7 à
// l'horizontale). Luc et Marc encaissent devant la boucherie, sous la lumière chaude de sa vitrine ; leurs deux gardes se
// tiennent de part et d'autre, côté poste ; les civils traversent la place. La paire (« Ils ne se quittent jamais »), la
// fuite du survivant par la ruelle et l'enchaînement arrivent en 3b.10 : d'ici là, chacun des frères marche de son côté
// dans l'encaissement, et le cône de 80° décide de la fuite, comme avant.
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
    // signe au briefing, teint sur ce seul maillage ; tous deux dans l'encaissement, devant la boucherie (chacun de son
    // côté jusqu'à la paire de 3b.10)
    cibles: [
      { modele: 'gangster_man_02', femme: false, prenom: 'Luc', zone: 'encaissement' },
      { modele: 'gangster_man_02', teinteMaillage: { Ch01_Shirt: 0xd9c19a }, femme: false, prenom: 'Marc', zone: 'encaissement' },
    ],
    // Les deux gardes, de part et d'autre de l'encaissement, côté poste (rapport M2 : « postes fixes vers (−7 ; −14) et
    // (5 ; −14) »), chacun dans sa petite zone
    gardes: { nombre: 2, entrees: [{ zone: 'gardeOuest' }, { zone: 'gardeEst' }] },
    // Sur la place, jusqu'à 2,5 m de l'encaissement ; aucun sosie des frères
    civils: { nombre: [3, 5], zone: 'place', exclure: ['gangster_man_02'] },
  },
  allure: { cibles: 0.6, gardes: 0.4, imprevisibles: false },
  marqueurs: false,   // aucun marqueur après le tutoriel (M1) : la fiche du HUD et les signes du briefing (tâche A7)
  // Les dossiers 02-A et 02-B du briefing (NOM, RÔLE, SIGNE), sans ordre de tir : « Enchaîne ». La sacoche de Luc
  // (décision 10 de la spec du lot 3, « dans la fiche HUD seulement ») est laissée au plan de 3b, qui l'écrit ici à sa
  // tâche 3b.10 ; la lecture de la décision reste à trancher avec Rayan, un objet porté par Luc que la fiche nomme ou
  // un signe de la seule fiche (spec, précisions de la tâche A7 ; plan du lot 3a, tâche A9).
  fiche: {
    ordre: false,
    entrees: [
      { cibleId: 0, nom: 'LUC SANCTECHAIR', role: 'L\'AÎNÉ', signe: 'POLO BLANC', portrait: 'freres-a' },
      { cibleId: 1, nom: 'MARC SANCTECHAIR', role: 'LE CADET', signe: 'POLO BEIGE', portrait: 'freres-b' },
    ],
  },

  fuite: 'opposee',
  sorties: [],
  abris: [],
  reaction: null,
  perteDeVueS: null,
  fenetres: [],
  radio: [],
  fin: { calmeS: 0 },
}
