// M1, le marché (spec du lot 3, §3 ; plan du lot 3a, tâche A2 ; plan du sous-lot 3b, tâche 3b.7) : le toit d'en face, de
// nuit (22 h 47), la rue en travers, le marché qui ferme. Viktor tire du muret côté rue d'un immeuble de 13 m ; le poste
// regarde le point d'appel, à 31,1 m pour les 31 qu'annonce Anton. Markov, son garde et les civils marchent dans le
// marché, hors des étals ; l'appel de Markov et son garde du corps arrivent en 3b.8.
// Champs et ancres : voir index.js ; la carte est src/maps/m1-rue.js.
export default {
  numero: 1,
  nom: 'Niveau 1 : Marché',
  points: 1,

  poste: { oeil: 'oeil', regard: 'regard' },   // au muret côté rue du toit d'en face ; la vue part vers le point d'appel
  zone: 'zone',
  zoom: { depart: 4, min: 3, max: 6 },
  zero: 31,   // réglage de la lunette (m) : la distance qu'annonce Anton au briefing (« Trente et un mètres. »)
  // La nuit : plans de la caméra d'avant (les 200 m suffisent), une brume de nuit de 40 à 110 m, de la couleur du ciel
  // de la carte, qui cache le bord du sol ; la lune, haute derrière le tireur, visée vers le point d'appel : l'immeuble du
  // poste jette son ombre sur la rue, le marché reste sous la lune
  profil: {
    near: 0.1, far: 200,
    brume: { type: 'lin', couleur: 0x0a0a18, debut: 40, fin: 110 },
    soleil: { pos: [20, 45, 60], cible: [2, 0, -1] },
    cadreOmbre: 60,
  },

  casting: {
    // Markov, au costume bleu nuit de son portrait
    cibles: [{ modele: 'gangster_man_01', femme: false, prenom: 'Markov', zone: 'marche' }],
    gardes: { nombre: 1, entrees: [{ zone: 'marche' }] },
    // Sans le tailleur bleu roi de mafia_woman_02, qui passerait pour le costume de Markov
    civils: { nombre: [3, 5], zone: 'marche', exclure: ['mafia_woman_02'] },
  },
  allure: { cibles: 0.4, gardes: 0.3, imprevisibles: false },
  marqueurs: true,   // le tutoriel : le marqueur rouge reste au-dessus de Markov, les autres missions n'en ont plus (tâche A7)
  // Le dossier du briefing (NOM, ACTIVITÉ, SIGNE) : la fiche y fait le tutoriel des signes, que les missions suivantes
  // jouent sans marqueur. « Il téléphone » s'y ajoutera avec l'appel de Markov (sous-lot 3b).
  fiche: {
    ordre: false,
    entrees: [{ cibleId: 0, nom: 'MARKOV', role: 'TRAITE HUMAINE', signe: 'COSTUME BLEU NUIT', portrait: 'gangster-man-01' }],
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
