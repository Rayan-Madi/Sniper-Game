// M6, la fête (spec du lot 3, §3 ; plan du lot 3a, tâche A2 ; plan du sous-lot 3b, tâche 3b.11) : la villa Moreau, de
// nuit, vue de l'atelier sous verrière d'en face, à 38 m. Le sous-lot 3b la refait d'après son briefing : le poste et la
// villa (3b.11), les rôles fixes de la foule (3b.12), la fuite vers la porte d'entrée (3b.13), la fenêtre liée à l'appel
// (3b.14). Champs et ancres : voir index.js ; la carte est src/maps/m6-fete.js.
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
    // tout le monde danse, il reste assis au téléphone, sur le canapé du fond (la fête à rôles fixes de 3b.12 tirera sa
    // place parmi celles des invités qui ne dansent pas).
    cibles: [{ modele: 'gangster_man_02', teinteMaillage: { Ch01_Shirt: 0x3a3f4a }, place: 'canape', routine: { type: 'telephone' }, femme: false }],
    // Les deux gardes et les 24 invités dans la salle, hors des meubles (zone nommée de la carte) ; la fête de 3b.12
    // retire les gardes (décision 12 de la spec : le briefing n'en a aucun)
    gardes: { nombre: 2, entrees: [{ zone: 'salle' }, { zone: 'salle' }] },
    civils: { nombre: 24, danse: true, zone: 'salle' },   // foule très dense : un tir sur un innocent, et la mission échoue
  },
  allure: { cibles: 0.7, gardes: 0.5, imprevisibles: true },
  marqueurs: false,
  // Ce que sait Anton (briefing : DANSE : NON, TÉLÉPHONE : OUI, VISAGE : ????) : ni nom ni photo. « Assis », que disait
  // la fiche d'avant la tâche A7, n'est pas au briefing (rapport M6 du lot 3).
  fiche: {
    ordre: false,
    entrees: [{ cibleId: 0, nom: '???', role: 'COMMANDITAIRE', signe: 'NE DANSE PAS · AU TÉLÉPHONE', portrait: null }],
  },

  // Dans le salon, on court vers le côté le plus proche ; la porte d'entrée (ancre porte de la carte) devient la sortie
  // de la mission en 3b.13
  fuite: 'laterale',
  sorties: [],
  abris: [],
  reaction: null,
  perteDeVueS: null,
  fenetres: [],
  radio: [],
  fin: { calmeS: 0 },
}
