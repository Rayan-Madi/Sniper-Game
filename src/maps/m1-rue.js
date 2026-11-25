// M1, le marché : le toit d'en face, la rue en travers, le marché de nuit (spec du lot 3, §3, ligne M1 ; plan du
// sous-lot 3b, tâche 3b.7 ; rapport de la mission M1, §3). 22 h 47 : Viktor tire du toit d'un immeuble de 13 m, au
// muret côté rue ; la rue passe en travers sous lui ; de l'autre côté, le marché qui ferme, deux rangées de quatre étals
// (la rangée avant bâchée, la rangée arrière encore sous son auvent rayé), et l'allée entre les deux, où Markov marche
// et téléphone (3b.8) au point d'appel, sous une lampe. La camionnette de la « livraison » attend sur la place, contre
// le trottoir.
// L'œil (10 ; 14,2 ; 26,1) est à 31,1 m du point d'appel (2 ; 1,2 ; −1), pour les 31 m qu'annonce Anton ; le muret est à
// 0,47 m devant lui, au bas de l'image au départ. La lumière de la nuit : la recette de M2 (ambiante bleutée, lune
// froide), plus cinq lampes réglées en candelas (la lampe du point d'appel et quatre lampadaires) ; la lune elle-même se
// règle dans le profil de la mission (missions/m1.js), jamais ici. Chaque contrôle du poste (œil dégagé, lignes de tir
// vers l'allée, apparitions hors des étals, distance, éclairement) est dans tests/maps.postes.test.js.
// Le menu garde la rue d'avant le lot 3 (vue de 8 m au-dessus de la route, de jour), figée dans src/maps/menu.js : cette
// carte ne sert qu'à M1 (tests/maps.menu.test.js).
import * as THREE from 'three'
import { scene, setLighting } from '../scene.js'
import { clear, add, box, plane, cylinder, tree, car, solide, traversable, immeuble, fenetres, lampe, blocs, addObstacle } from './prims.js'
import { fusionnerGeometries } from './geometries.js'

// Les étals : deux rangées de quatre (centres en x), la rangée avant côté rue, l'allée de 1,5 m entre les deux.
const X_ETALS = [-0.8, 2.0, 4.8, 7.6]
const Z_AVANT = 0.5, Z_ARRIERE = -2.5
// Les mâts qui tiennent le câble du point d'appel, aux deux bouts de l'allée, hors du chemin de Markov et de son garde
// (3b.8 : le garde à 1,8 m de lui le long de l'allée, de x = −3,4 à 10,2).
const X_MATS = [-4.2, 11]

// Des pièces fusionnées en un maillage de la carte, qui ne sont pas solides (peinture, ampoules, câble) : la balle les
// traverse. Rend le maillage.
function fusionNonSolide(geos, nom, materiau) {
  const geo = fusionnerGeometries(geos, nom)
  for (const g of geos) g.dispose()
  const m = new THREE.Mesh(geo, materiau)
  m.userData.fusionne = true
  return add(m)
}

export function buildMapStreet() {
  clear()
  // Nuit (la recette de M2) : ambiante bleutée, lune froide et faible ; le ciel de la couleur de la brume du profil
  setLighting({ ambientI: 0.85, sunI: 0.6, fillI: 0.4, sunColor: 0x9fb0dd, ambColor: 0x8fa0c8 })
  scene.background = new THREE.Color(0x0a0a18)
  add(new THREE.AmbientLight(0x111133, 0.8))

  // ─── Sol, rue en travers, trottoirs ───
  plane(200, 200, 0x2b2f2a)
  plane(200, 8, 0x26262a, 0.01, 0, 13)                 // la chaussée, de z = 9 à 17
  box(200, 0.15, 2, 0x3a3a3e, 0, 0.075, 8)              // trottoir côté marché
  box(200, 0.15, 3, 0x3a3a3e, 0, 0.075, 18.5)           // trottoir côté poste
  // La place du marché, pavée, plus claire que la terre autour : la lampe du point d'appel y dessine sa flaque de
  // lumière (à 8 mm au-dessus du sol : les PNJ, posés à 0, n'y enfoncent pas les pieds de façon visible)
  plane(24, 13, 0x4a463f, 0.008, 0, 0.5)                // x de −12 à 12, z de −6 à 7
  // Le marquage au milieu de la chaussée : des tirets de 2 m tous les 4 m, une peinture mate que les lampes éclairent
  // (et non une lumière : MeshBasicMaterial brillerait dans la nuit)
  const tirets = []
  for (let x = -98; x <= 98; x += 4) tirets.push(new THREE.PlaneGeometry(2, 0.14).rotateX(-Math.PI / 2).translate(x, 0.015, 13))
  const marquage = fusionNonSolide(tirets, 'marquage', new THREE.MeshLambertMaterial({ color: 0x8a8672 }))
  marquage.receiveShadow = true

  // ─── L'immeuble du poste : 13 m, le toit d'en face ───
  box(16, 13, 10, 0x6a6058, 11, 6.5, 30.6)              // x de 3 à 19, z de 25,6 à 35,6, toit à 13 m
  fenetres(16, 13, 10, 11, 30.6, { faces: [-1], couleurLinteaux: 0x372d25 })   // linteaux jusqu'à 10,6 m : 3,6 m de l'œil
  // Le muret côté rue, de 13 à 13,8 m, à 0,47 m de l'œil ; un parapet de même hauteur sur les trois autres bords du toit
  box(16.2, 0.8, 0.25, 0x5a524a, 11, 13.4, 25.725)
  box(0.25, 0.8, 9.75, 0x5a524a, 3.025, 13.4, 30.725)
  box(0.25, 0.8, 9.75, 0x5a524a, 18.975, 13.4, 30.725)
  box(16.2, 0.8, 0.25, 0x5a524a, 11, 13.4, 35.475)
  // Le toit, derrière l'œil (le lacet est libre) : la trappe, l'édicule de l'escalier, deux antennes, une bâche sur des
  // caisses
  solide(box(0.9, 0.12, 0.9, 0x3a3a3a, 12.5, 13.06, 28.5), 'metal')
  box(3, 2.4, 3, 0x5e564e, 15.5, 14.2, 33)
  solide(cylinder(0.03, 0.03, 2.5, 0x777777, 17.5, 14.25, 34.5), 'metal')
  solide(cylinder(0.03, 0.03, 2.5, 0x777777, 6, 14.25, 34), 'metal')
  solide(box(1.6, 0.5, 1.0, 0x2f4f6f, 5.5, 13.25, 33.5), 'bois')

  // ─── Les immeubles autour ───
  immeuble(12, 12, 8, 0x5a5048, -11, -13)               // au nord, derrière le marché
  immeuble(14, 16, 8, 0x4e4a52, 4, -14)
  immeuble(10, 12, 8, 0x544a44, 18, -13)
  immeuble(10, 10, 9, 0x5a5650, -4, 30.6)               // le voisin du poste
  immeuble(8, 14, 10, 0x4a4e4a, 27, 2)                  // de part et d'autre du marché
  immeuble(8, 9, 10, 0x50504a, -27, 2)
  // Au loin, dans la brume (de 40 à 110 m) : la ville, des silhouettes plus hautes, leur seule face tournée vers le
  // marché éclairée
  immeuble(16, 26, 10, 0x2c2a30, -24, -50, { faces: [1] })
  immeuble(14, 22, 10, 0x2e2c2e, 6, -56, { faces: [1] })
  immeuble(18, 30, 10, 0x2a2a32, 32, -48, { faces: [1] })

  // ─── Le marché qui ferme : deux rangées de quatre étals ───
  // Les comptoirs (2,4 × 0,9 × 1,5 m), obstacles des PNJ malgré leurs 0,9 m ; l'allée de 1,5 m entre les rangées (z de
  // −1,75 à −0,25)
  blocs([Z_AVANT, Z_ARRIERE].flatMap(z => X_ETALS.map(x => ({ w: 2.4, h: 0.9, d: 1.5, x, y: 0.45, z }))), 0x6b4a2e,
    { surface: 'bois', obstacles: true })
  // La rangée avant, bâchée (le marché ferme) : de la toile, que la balle traverse
  traversable(blocs(X_ETALS.map(x => ({ w: 2.5, h: 0.12, d: 1.6, x, y: 0.96, z: Z_AVANT })), 0x2f4a3a))
  // La rangée arrière, encore ouverte sous son auvent rayé : douze bandes rouges et blanches de x = −2,1 à 8,9, à 2,6 m,
  // et leur lambrequin pendu au bord côté allée ; de la toile aussi
  const largeur = 11 / 12
  const bandes = Array.from({ length: 12 }, (_, i) => -2.1 + (i + 0.5) * largeur).flatMap(x => [
    { w: largeur, h: 0.1, d: 1.6, x, y: 2.65, z: -2.5 },
    { w: largeur, h: 0.25, d: 0.02, x, y: 2.475, z: -1.71 },
  ])
  traversable(blocs(bandes.filter((_, i) => i % 4 < 2), 0x9a2a2a))
  traversable(blocs(bandes.filter((_, i) => i % 4 >= 2), 0xd8d0c0))
  for (const x of [-2.1, 8.9]) for (const z of [-1.75, -3.25]) solide(cylinder(0.05, 0.05, 2.6, 0x4a3420, x, 1.3, z), 'bois')
  // Sur les comptoirs de la rangée arrière, les cageots qui restent, leurs fruits et leurs légumes
  const cageots = [[-1.4, -2.3], [-0.2, -2.75], [3.9, -2.3], [5.3, -2.75], [6.9, -2.3], [8.1, -2.75]]
  blocs(cageots.map(([x, z]) => ({ w: 0.55, h: 0.22, d: 0.4, x, y: 1.01, z })), 0x8a6a3e, { surface: 'bois' })
  traversable(blocs(cageots.filter((_, i) => i % 2 === 0).map(([x, z]) => ({ w: 0.5, h: 0.06, d: 0.35, x, y: 1.15, z })), 0xc8702a))
  traversable(blocs(cageots.filter((_, i) => i % 2 === 1).map(([x, z]) => ({ w: 0.5, h: 0.06, d: 0.35, x, y: 1.15, z })), 0x5f7f2a))

  // ─── Le point d'appel (2 ; 0 ; −1) : la lampe au-dessus de l'allée, son câble et sa guirlande ───
  // Deux mâts aux bouts de l'allée (métal ; obstacles des PNJ), le câble tendu entre eux à 3,5 m (il ne coupe aucune
  // ligne de tir : la balle le traverse), la lampe de 8 cd pendue dessous, sous un abat-jour, et douze ampoules de 6 cm
  for (const x of X_MATS) {
    solide(cylinder(0.04, 0.05, 3.7, 0x3a3a3a, x, 1.85, -1), 'metal')
    addObstacle({ minX: x - 0.05, maxX: x + 0.05, minZ: -1.05, maxZ: -0.95 })
  }
  const longueur = X_MATS[1] - X_MATS[0]
  const cable = new THREE.Mesh(new THREE.BoxGeometry(longueur, 0.02, 0.02), new THREE.MeshBasicMaterial({ color: 0x15151a }))
  cable.position.set((X_MATS[0] + X_MATS[1]) / 2, 3.5, -1)
  add(cable)
  lampe(2, 3.4, -1, { candelas: 8, portee: 12, couleur: 0xffd9a0 })
  const abatJour = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.26, 0.2, 12, 1, true),
    new THREE.MeshLambertMaterial({ color: 0x2f3a32, side: THREE.DoubleSide }))
  abatJour.position.set(2, 3.46, -1)
  add(solide(abatJour, 'metal'))
  const ampoules = Array.from({ length: 12 }, (_, i) => X_MATS[0] + (i + 0.5) * longueur / 12)
    .map(x => new THREE.SphereGeometry(0.06, 8, 6).translate(x, 3.44, -1))
  fusionNonSolide(ampoules, 'guirlande', new THREE.MeshBasicMaterial({ color: 0xffc878 }))

  // ─── La camionnette de la livraison, garée sur la place, contre le trottoir côté marché ───
  // Ses roues sur les pavés, à 10 cm de la bordure (z = 7) : à cheval sur le trottoir, celles côté rue y entraient de
  // 15 cm (tests/maps.ground.test.js). Sa tôle d'un gris éteint : plus claire, elle était la surface la plus lumineuse de
  // la vue de départ après les fenêtres, et l'œil y allait avant le marché et la lampe du point d'appel.
  const van = new THREE.Group()
  const zVan = 5.9
  const tole = new THREE.MeshLambertMaterial({ color: 0x6e6a62 })
  const piece = (geo, materiau, x, y, z) => {
    const m = new THREE.Mesh(geo, materiau)
    m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true
    van.add(m)
    return m
  }
  piece(new THREE.BoxGeometry(3.4, 2.2, 2.0), tole, -7.2, 1.3, zVan)         // la caisse
  piece(new THREE.BoxGeometry(1.6, 1.6, 2.0), tole, -4.7, 1.0, zVan)         // la cabine
  const pareBrise = piece(new THREE.BoxGeometry(0.04, 0.6, 1.7), new THREE.MeshLambertMaterial({ color: 0x18222c }), -3.88, 1.35, zVan)
  const pneu = new THREE.MeshLambertMaterial({ color: 0x141414 })
  for (const x of [-8.2, -4.9]) for (const z of [zVan - 0.85, zVan + 0.85]) {
    piece(new THREE.CylinderGeometry(0.36, 0.36, 0.25, 14).rotateX(Math.PI / 2), pneu, x, 0.36, z)
  }
  add(solide(van, 'metal'))
  traversable(pareBrise)
  addObstacle({ minX: -8.9, maxX: -3.9, minZ: zVan - 1, maxZ: zVan + 1 })

  // ─── Les voitures garées, les arbres, les lampadaires ───
  // La voiture bleue sur la terre derrière le trottoir côté poste ; la rouge sur la terre au bord de la place, contre le
  // trottoir côté marché (comme la camionnette : à cheval sur lui, ses roues y entraient)
  car(-8, 21.5, 0x2a3a4a, Math.PI / 2)
  car(18.5, 5.9, 0x4a2a2a, Math.PI / 2)
  for (const [x, z] of [[-18.5, 7.8], [-11.5, 7.8], [-12, 18.6], [21, 18.6]]) tree(x, z)
  // Quatre lampadaires de 6 cd : le fût de 6,5 m porte l'ampoule (de 6,45 à 6,75 m) ; avec la lampe du point d'appel,
  // cinq PointLight dans la carte
  for (const [x, z] of [[-15, 8.2], [13, 8.2], [-3, 18.4], [17, 18.4]]) {
    solide(cylinder(0.08, 0.1, 6.5, 0x555555, x, 3.25, z), 'metal')
    lampe(x, 6.6, z, { candelas: 6, portee: 18, couleur: 0xffcf8a })
  }

  // groundY : hauteur du dessus du sol dans la zone des PNJ (leurs pieds)
  // acoustics : l'écho de la carte (src/shot/acoustics.js, que main.js monte avec elle) : réflexions serrées entre façades
  // ancres : les lieux nommés que la mission cite (src/campaign/missions/m1.js ; sortes décrites dans son index.js)
  return {
    groundY: 0,
    acoustics: 'rue',
    ancres: {
      oeil: [10, 14.2, 26.1],                              // au muret côté rue du toit d'en face
      regard: [2, 1.2, -1],                                // le point d'appel, à hauteur de poitrine
      zone: { minX: -9, maxX: 9, minZ: -5, maxZ: 4 },      // le marché
      zones: {
        marche: { minX: -9, maxX: 9, minZ: -5, maxZ: 4 },
        allee: { minX: -1.6, maxX: 8.4, minZ: -1.1, maxZ: -0.9 },   // l'allée entre les deux rangées d'étals (3b.8)
      },
      points: { appel: [2, 0, -1] },                       // sous la lampe (la routine d'appel de Markov, 3b.8)
      places: {}, sorties: {}, abris: {},
    },
  }
}
