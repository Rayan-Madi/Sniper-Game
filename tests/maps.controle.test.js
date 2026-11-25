import { describe, it, expect, vi } from 'vitest'
import * as THREE from 'three'

// Contrôle des postes et des cartes du lot 3 (spec du lot 3, §2 « 3b », Tests 3b ; plan du sous-lot 3b, tâche 3b.2 ;
// contraintes globales « Postes » et « Lignes droites »). src/maps/controle.js (three seulement, ni DOM ni scène du jeu) :
// chaque contrôle rend une liste de défauts en texte, vide si tout va bien.
// - oeilDegage : l'œil du poste n'est dans aucun solide, et aucun solide n'est à moins de near + 0,1 m ;
// - lignesDeTir : aucun maillage solide entre l'œil et un point (une vitre, marquée vitre(), ne coupe pas la ligne) ;
// - apparitionsLibres, cheminsLibres : aucune apparition, aucun trajet en ligne droite (routines, fuite vers un point)
//   dans un obstacle des PNJ élargi de 0,35 m ;
// - ecartALAnnonce : l'écart relatif de la distance de l'œil au point de référence à celle qu'annonce Anton ;
// - eclairement : ce que les lampes (PointLight) donnent à un point, en unités de three r185, comparable à l'intensité
//   de la lumière ambiante de la carte (risque 3 du §5 : la nuit lisible sans marqueur) ;
// - fusionnesPres : aucun solide fusionné à moins de 3 m de l'œil (sa boîte ne dirait plus où est le solide).
// oeilDegage, lignesDeTir et fusionnesPres prennent des maillages et des groupes : un groupe compte par ses maillages
// solides, un par un, comme pour solidMeshes() et solidHit.
// Aucune carte n'y passe encore : chacune entre avec sa réécriture (tests/maps.postes.test.js : 3b.7, 3b.9, 3b.11).
//
// Témoins du plan (fonctions neuves : vus rouges sur une première version fautive du module, puis rejoués ici par des
// copies fautives exécutées telles quelles, tests/campaign/moduleModifie.js) : la marge de l'œil prise à near seul ; la
// ligne de tir lancée contre tous les maillages reçus (la vitre devant le point haut la coupe) ; un rayon de 0 pour les
// apparitions, puis pour les chemins ; une décroissance en 1/d ; le contrôle des solides fusionnés qui ignore fusionne.
// Témoins ajoutés : le chemin pris comme une droite infinie (un segment qui finit avant l'obstacle le coupe) ; le
// segment sans la comparaison des plaques (une diagonale qui frôle le coin élargi le coupe) ; la ligne de tir prolongée
// au-delà du point (un mur derrière la cible la coupe) ; la distance à l'annonce prise à l'horizontale (M2 se juge en
// oblique) ; la lampe prise à sa position locale (lampadaire dans son groupe) ; les parents d'un maillage ignorés (la
// boîte d'un solide posé dans un groupe, le muret d'un groupe).
// Témoins de la relecture : un groupe de la liste pris tel quel (ignoré par les lignes de tir et par les solides
// fusionnés, pris pour une seule boîte par l'œil) ; un maillage non solide d'un groupe compté ; les bornes d'un obstacle
// écrites brutes (0.30000000000000004) ; le bord de l'obstacle élargi pris dedans (inégalités larges, alors que le PNJ,
// blocked() de src/npc.js, n'y est pas bloqué). Une copie fautive n'est rouge que sur l'échec d'une assertion : une
// copie qui plante, ou dont le texte remplacé manque, fait échouer son test par son erreur.

// src/maps/prims.js (solide, vitre) importe la scène du jeu : une vraie THREE.Scene ici, sans rendu.
vi.mock('../src/scene.js', async () => {
  const THREE = await import('three')
  return { scene: new THREE.Scene(), setLighting: () => {}, camera: new THREE.PerspectiveCamera(), sun: new THREE.DirectionalLight() }
})

import { solide, vitre } from '../src/maps/prims.js'
import * as controle from '../src/maps/controle.js'
import { moduleModifie } from './campaign/moduleModifie.js'

// Une boîte de w × h × d centrée en (x ; y ; z), solide de sa matière comme les primitives des cartes, fusionnée au besoin.
const boite = (w, h, d, [x, y, z], { surface = 'pierre', fusionne = false } = {}) => {
  const m = solide(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial()), surface)
  m.position.set(x, y, z)
  if (fusionne) m.userData.fusionne = true
  return m
}
const dansUnGroupe = (objet, [x, y, z]) => {
  const g = new THREE.Group()
  g.position.set(x, y, z)
  g.add(objet)
  return objet
}
// Un groupe placé en (x ; y ; z) qui porte les objets (une voiture, la racine d'une carte), passé tel quel au contrôle.
const groupe = ([x, y, z], ...objets) => {
  const g = new THREE.Group()
  g.position.set(x, y, z)
  g.add(...objets)
  return g
}
const lampe = (candelas, portee, [x, y, z]) => {
  const l = new THREE.PointLight(0xffffff, candelas, portee)
  l.position.set(x, y, z)
  return l
}

const OEIL = [0, 2, 0]

// ─── L'œil du poste ──────────────────────────────────────────────────
function casOeil(c) {
  expect(c.oeilDegage(OEIL, [boite(1, 1, 1, OEIL)], 0.1)).toEqual(['œil dans un solide (pierre BoxGeometry)'])
  // Le dessus de la boîte à 1,85 m, 0,15 m sous l'œil : moins de near + 0,1 = 0,2 m.
  const sous = c.oeilDegage(OEIL, [boite(1, 1, 1, [0, 1.35, 0])], 0.1)
  expect(sous).toHaveLength(1)
  expect(sous[0]).toMatch(/^solide à 0\.15 m de l'œil \(pierre BoxGeometry\)/)
  // À 0,25 m : dégagé.
  expect(c.oeilDegage(OEIL, [boite(1, 1, 1, [0, 1.25, 0])], 0.1)).toEqual([])
}
function casNear(c) {
  // Le plan proche de la mission compte : le dessus d'une boîte 0,55 m sous l'œil gêne un near de 0,5 (M3), pas de 0,1.
  const b = boite(1, 1, 1, [0, 0.95, 0])
  expect(c.oeilDegage(OEIL, [b], 0.5)).toHaveLength(1)
  expect(c.oeilDegage(OEIL, [b], 0.1)).toEqual([])
  // Sur le côté de l'œil comme dessous : une face à 0,15 m.
  expect(c.oeilDegage(OEIL, [boite(1, 1, 1, [0.65, 2, 0])], 0.1)).toHaveLength(1)
}
function casParents(c) {
  // Un solide posé dans un groupe (les pièces d'une voiture) : sa boîte dans le monde, le groupe compris.
  expect(c.oeilDegage(OEIL, [dansUnGroupe(boite(1, 1, 1, [0, 0, 0]), OEIL)], 0.1)).toEqual(['œil dans un solide (pierre BoxGeometry)'])
}

function casGroupeOeil(c) {
  // Le groupe passé tel quel : ses maillages solides un par un, à leur place ; sa vitre, sur l'œil, ne compte pas.
  expect(c.oeilDegage(OEIL, [groupe(OEIL, boite(1, 1, 1, [0, 0, 0]))], 0.1)).toEqual(['œil dans un solide (pierre BoxGeometry)'])
  const verre = vitre(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 0.02), new THREE.MeshLambertMaterial()))
  expect(c.oeilDegage(OEIL, [groupe(OEIL, verre, boite(1, 1, 1, [0, 0, -5]))], 0.1)).toEqual([])
}

describe('oeilDegage : l\'œil dans aucun solide, aucun solide à moins de near + 0,1 m', () => {
  it('œil dans une boîte ; boîte à 0,15 m sous l\'œil (moins de 0,2 m) ; à 0,25 m, dégagé', () => casOeil(controle))
  it('la marge suit le near de la mission, dans toutes les directions', () => casNear(controle))
  it('un solide dans un groupe est pris à sa place dans le monde', () => casParents(controle))
  it('un groupe de la liste : ses maillages solides, ni sa boîte entière ni sa vitre', () => casGroupeOeil(controle))
  it('aucun solide : dégagé', () => expect(controle.oeilDegage(OEIL, [], 0.1)).toEqual([]))
})

// ─── Les lignes de tir ───────────────────────────────────────────────
// L'œil à 10 m de haut ; un muret de 4 m de large, 1 m de haut (y de 0 à 1) et 0,6 m d'épaisseur, en z = -10 : la ligne
// vers le point bas (0 ; 0,3 ; -11) descend à 1 m de haut en z = -10,21, sur son dessus ; celle vers le point haut
// (0 ; 1,5 ; -20) le survole à 5,7 m. La vitre (2 × 2 × 0,02 m, marquée vitre() : plus solide, matière verre) est en
// (0 ; 2 ; -18), sur la ligne du point haut (à 2,35 m de haut en z = -18).
const OEIL_HAUT = [0, 10, 0]
const HAUT = [0, 1.5, -20], BAS = [0, 0.3, -11]
const muret = () => boite(4, 1, 0.6, [0, 0.5, -10])
const carreau = () => {
  const m = vitre(new THREE.Mesh(new THREE.BoxGeometry(2, 2, 0.02), new THREE.MeshLambertMaterial()))
  m.position.set(0, 2, -18)
  return m
}

function casLignes(c) {
  const defauts = c.lignesDeTir(OEIL_HAUT, [HAUT, BAS], [muret(), carreau()])
  expect(defauts).toHaveLength(1)
  expect(defauts[0]).toMatch(/^ligne de tir vers \(0\.00 ; 0\.30 ; -11\.00\) coupée à \d+\.\d\d m \(pierre BoxGeometry\)$/)
}
function casDerriere(c) {
  // Un mur derrière le point haut (z de -21 à -21,2, 4 m de haut) : la ligne s'arrête au point.
  expect(c.lignesDeTir(OEIL_HAUT, [HAUT], [boite(4, 4, 0.2, [0, 2, -21.1])])).toEqual([])
}
function casMuretDansUnGroupe(c) {
  // Le muret posé dans un groupe placé en z = -10 : coupé à sa place dans le monde.
  expect(c.lignesDeTir(OEIL_HAUT, [BAS], [dansUnGroupe(boite(4, 1, 0.6, [0, 0.5, 0]), [0, 0, -10])])).toHaveLength(1)
}
function casGroupeLignes(c) {
  // Le groupe passé tel quel (z = -10), qui porte le muret et la vitre (en z = -18 dans le monde) : le muret coupe la
  // ligne du point bas, la vitre ne coupe pas celle du point haut.
  const vitreDuGroupe = carreau()
  vitreDuGroupe.position.z += 10
  const defauts = c.lignesDeTir(OEIL_HAUT, [HAUT, BAS], [groupe([0, 0, -10], boite(4, 1, 0.6, [0, 0.5, 0]), vitreDuGroupe)])
  expect(defauts).toHaveLength(1)
  expect(defauts[0]).toMatch(/^ligne de tir vers \(0\.00 ; 0\.30 ; -11\.00\) coupée à \d+\.\d\d m \(pierre BoxGeometry\)$/)
}

describe('lignesDeTir : aucun solide entre l\'œil et un point', () => {
  it('la vitre est bien sur la ligne du point haut (sans quoi son témoin ne prouverait rien)', () => {
    const o = new THREE.Vector3(...OEIL_HAUT), p = new THREE.Vector3(...HAUT), v = carreau()
    v.updateMatrixWorld()
    expect(new THREE.Raycaster(o, p.clone().sub(o).normalize(), 0, o.distanceTo(p)).intersectObject(v)).toHaveLength(1)
    expect(v.userData.solid).toBeFalsy()
  })
  it('un seul défaut, pour le point bas derrière le muret, qui nomme le point et la matière ; la vitre ne coupe pas', () => casLignes(controle))
  it('un solide derrière le point ne compte pas', () => casDerriere(controle))
  it('un solide dans un groupe est pris à sa place dans le monde', () => casMuretDansUnGroupe(controle))
  it('un groupe de la liste : ses maillages solides comptent, sa vitre non', () => casGroupeLignes(controle))
  it('rien entre l\'œil et les points : aucun défaut', () => {
    expect(controle.lignesDeTir(OEIL_HAUT, [HAUT, BAS], [boite(4, 1, 0.6, [10, 0.5, -10])])).toEqual([])
  })
})

// ─── Apparitions et chemins hors des obstacles ───────────────────────
// Un obstacle des PNJ de x et z de 0 à 2 (un rectangle comme ceux de box() et d'addObstacle), élargi de 0,35 m : de
// -0,35 à 2,35.
const OBSTACLE = [{ minX: 0, maxX: 2, minZ: 0, maxZ: 2 }]

function casApparitions(c) {
  expect(c.apparitionsLibres([{ nom: 'a', x: 2.2, z: 1 }, { nom: 'b', x: 2.4, z: 1 }], OBSTACLE))
    .toEqual(['apparition « a » en (2.20 ; 1.00) dans un obstacle'])
}
// Sur le bord élargi (x = 2,35 ou -0,35, valeurs exactes en flottants : 2 + 0,35 === 2,35) : libre, comme pour
// blocked() du PNJ (src/npc.js), aux inégalités strictes.
function casBordApparition(c) {
  expect(c.apparitionsLibres([{ nom: 'e', x: 2.35, z: 1 }, { nom: 'o', x: -0.35, z: 1 }], OBSTACLE)).toEqual([])
}
function casBordChemin(c) {
  // Le long du bord élargi, en z = 2,35 puis en x = 2,35 : libre.
  expect(c.cheminsLibres([{ nom: 'b1', de: [-1, 2.35], vers: [3, 2.35] }, { nom: 'b2', de: [2.35, -1], vers: [2.35, 3] }], OBSTACLE)).toEqual([])
  // Jusqu'au bord élargi (x = -0,35), sans y entrer : libre.
  expect(c.cheminsLibres([{ nom: 'b3', de: [-3, 1], vers: [-0.35, 1] }], OBSTACLE)).toEqual([])
}
function casChemins(c) {
  expect(c.cheminsLibres([{ nom: 's1', de: [-1, 1], vers: [3, 1] }], OBSTACLE))
    .toEqual(['chemin « s1 » coupé par l\'obstacle (0.00 ; 0.00) à (2.00 ; 2.00)'])
  expect(c.cheminsLibres([{ nom: 's2', de: [-1, 2.4], vers: [3, 2.4] }], OBSTACLE)).toEqual([])
  expect(c.cheminsLibres([{ nom: 's3', de: [-1, 2.3], vers: [3, 2.3] }], OBSTACLE)).toHaveLength(1)
}
function casBornes(c) {
  // Une borne calculée (0,1 + 0,2 = 0,30000000000000004) s'écrit 0.30.
  expect(c.cheminsLibres([{ nom: 's6', de: [-1, 1], vers: [3, 1] }], [{ minX: 0.1 + 0.2, maxX: 2, minZ: 0, maxZ: 2 }]))
    .toEqual(['chemin « s6 » coupé par l\'obstacle (0.30 ; 0.00) à (2.00 ; 2.00)'])
}
function casBoutDuChemin(c) {
  // Un segment qui finit à 0,1 m du bord élargi (x = -0,35), dans un sens puis dans l'autre : libre.
  expect(c.cheminsLibres([{ nom: 's4', de: [-3, 1], vers: [-0.45, 1] }], OBSTACLE)).toEqual([])
  expect(c.cheminsLibres([{ nom: 's5', de: [-0.45, 1], vers: [-3, 1] }], OBSTACLE)).toEqual([])
}
function casDiagonales(c) {
  // z = x + 3 frôle le coin élargi (-0,35 ; 2,35) à 0,21 m sans y entrer ; z = x + 2,5 le coupe.
  expect(c.cheminsLibres([{ nom: 'd1', de: [-1.5, 1.5], vers: [1.5, 4.5] }], OBSTACLE)).toEqual([])
  expect(c.cheminsLibres([{ nom: 'd2', de: [-1.5, 1], vers: [1.5, 4] }], OBSTACLE)).toHaveLength(1)
}

describe('apparitionsLibres : aucune apparition dans un obstacle élargi de 0,35 m', () => {
  it('à 0,15 m du bord : dans l\'obstacle élargi ; à 0,4 m : libre', () => casApparitions(controle))
  it('le rayon se règle', () => {
    expect(controle.apparitionsLibres([{ nom: 'b', x: 2.4, z: 1 }], OBSTACLE, 0.5)).toHaveLength(1)
  })
  it('sur le bord de l\'obstacle élargi : libre, comme pour le PNJ', () => casBordApparition(controle))
  it('aucun obstacle : libre', () => expect(controle.apparitionsLibres([{ nom: 'a', x: 1, z: 1 }], [])).toEqual([]))
})

describe('cheminsLibres : la ligne droite d\'un PNJ hors des obstacles élargis de 0,35 m', () => {
  it('le segment qui traverse, celui qui passe au-dessus de l\'obstacle élargi, celui qui l\'effleure dedans', () => casChemins(controle))
  it('un segment qui finit, ou part, à 0,1 m du bord élargi : libre', () => casBoutDuChemin(controle))
  it('une diagonale qui frôle le coin élargi : libre ; une qui le coupe : un défaut', () => casDiagonales(controle))
  it('le long du bord élargi, ou jusqu\'à lui : libre', () => casBordChemin(controle))
  it('un défaut par segment, même coupé par deux obstacles ; chaque segment compté', () => {
    const deux = [...OBSTACLE, { minX: 5, maxX: 6, minZ: 0, maxZ: 2 }]
    expect(controle.cheminsLibres([{ nom: 'long', de: [-1, 1], vers: [8, 1] }, { nom: 'court', de: [4, 1], vers: [7, 1] }], deux)).toEqual([
      'chemin « long » coupé par l\'obstacle (0.00 ; 0.00) à (2.00 ; 2.00)',
      'chemin « court » coupé par l\'obstacle (5.00 ; 0.00) à (6.00 ; 2.00)',
    ])
  })
  it('les bornes de l\'obstacle lisibles, au centimètre, comme les autres défauts', () => casBornes(controle))
})

// ─── Distance à l'annonce ────────────────────────────────────────────
function casEcart(c) {
  // M1 : l'œil sur le toit d'en face, le point d'appel à hauteur de torse : 31,103 m pour 31 annoncés.
  expect(c.ecartALAnnonce([10, 14.2, 26.1], [2, 1.2, -1], 31)).toBeCloseTo(0.00333, 4)
}

describe('ecartALAnnonce : (distance - annonce) / annonce, en oblique', () => {
  it('M1 : 31,103 m pour 31, soit +0,33 %', () => casEcart(controle))
  it('trop près : un écart négatif', () => expect(controle.ecartALAnnonce([0, 0, 0], [0, 0, -27], 30)).toBeCloseTo(-0.1, 6))
})

// ─── Éclairement des lampes ──────────────────────────────────────────
// Unités de three r185 : intensité en candelas, décroissance en 1 / d² bornée comme getDistanceAttenuation
// (1 / max(d², 0,01)), fenêtre de portée (1 - (d / portée)⁴)².
function casEclairement(c) {
  // 8 / 2,2² × (1 - (2,2 / 12)⁴)² = 1,649
  expect(c.eclairement([lampe(8, 12, [0, 2.2, 0])], [0, 0, 0])).toBeCloseTo(1.649, 3)
}
function casLampeDansUnGroupe(c) {
  // Un lampadaire : la lampe à 2,2 m dans son groupe, posé en (0 ; 0 ; 5).
  expect(c.eclairement([dansUnGroupe(lampe(8, 12, [0, 2.2, 0]), [0, 0, 5])], [0, 0, 5])).toBeCloseTo(1.649, 3)
}

describe('eclairement : ce que les lampes donnent à un point', () => {
  it('une PointLight de 8 cd et 12 m de portée à 2,2 m : 1,649', () => casEclairement(controle))
  it('sans portée (distance 0) : 8 / 2,2² = 1,653', () => {
    expect(controle.eclairement([lampe(8, 0, [0, 2.2, 0])], [0, 0, 0])).toBeCloseTo(1.653, 3)
  })
  it('deux lampes s\'additionnent', () => {
    // la seconde à 5 m, sans portée : 4 / 25 = 0,16
    expect(controle.eclairement([lampe(8, 12, [0, 2.2, 0]), lampe(4, 0, [3, 4, 0])], [0, 0, 0])).toBeCloseTo(1.809, 3)
  })
  it('une lumière qui n\'est pas une PointLight est ignorée', () => {
    const autres = [new THREE.DirectionalLight(0xffffff, 3), new THREE.AmbientLight(0xffffff, 0.85), new THREE.HemisphereLight(0xffffff, 0x000000, 1)]
    expect(controle.eclairement([lampe(8, 12, [0, 2.2, 0]), ...autres], [0, 0, 0])).toBeCloseTo(1.649, 3)
    expect(controle.eclairement(autres, [0, 0, 0])).toBe(0)
  })
  it('hors de portée : 0', () => expect(controle.eclairement([lampe(8, 12, [0, 13, 0])], [0, 0, 0])).toBe(0))
  it('sur la lampe : borné comme three, 8 / 0,01', () => expect(controle.eclairement([lampe(8, 0, [0, 0, 0])], [0, 0, 0])).toBeCloseTo(800, 6))
  it('une lampe dans un groupe est prise à sa place dans le monde', () => casLampeDansUnGroupe(controle))
})

// ─── Aucun solide fusionné près de l'œil ─────────────────────────────
function casFusionnes(c) {
  // Boîte de 1 m dont la face la plus proche est à 1 m de l'œil, fusionnée : un défaut ; la même non fusionnée, ou
  // fusionnée à 3,5 m : aucun.
  const pres = c.fusionnesPres(OEIL, [boite(1, 1, 1, [0, 2, -1.5], { fusionne: true })])
  expect(pres).toEqual(['solide fusionné à 1.00 m de l\'œil (pierre BoxGeometry)'])
  expect(c.fusionnesPres(OEIL, [boite(1, 1, 1, [0, 2, -1.5])])).toEqual([])
  expect(c.fusionnesPres(OEIL, [boite(1, 1, 1, [0, 2, -4], { fusionne: true })])).toEqual([])
}

function casGroupeFusionnes(c) {
  // Le groupe passé tel quel, qui porte la boîte fusionnée à 1 m de l'œil : un défaut, qui nomme la boîte.
  expect(c.fusionnesPres(OEIL, [groupe([0, 0, 0], boite(1, 1, 1, [0, 2, -1.5], { fusionne: true }))]))
    .toEqual(['solide fusionné à 1.00 m de l\'œil (pierre BoxGeometry)'])
}

describe('fusionnesPres : aucun solide fusionné à moins de 3 m de l\'œil', () => {
  it('fusionné à 1 m : un défaut ; non fusionné à 1 m, ou fusionné à 3,5 m : aucun', () => casFusionnes(controle))
  it('un groupe de la liste : ses maillages solides fusionnés comptent', () => casGroupeFusionnes(controle))
  it('la distance se règle', () => {
    expect(controle.fusionnesPres(OEIL, [boite(1, 1, 1, [0, 2, -4], { fusionne: true })], 4)).toHaveLength(1)
  })
})

// ─── Témoins rejoués ─────────────────────────────────────────────────
// Chaque copie fautive de src/maps/controle.js, exécutée telle quelle, fait rougir le cas qu'elle vise ; la copie neutre
// (le texte remplacé par lui-même) passe chaque cas, et prouve que chaque texte remplacé est dans le module une fois.
describe('témoins rejoués : copies fautives de src/maps/controle.js', () => {
  const copie = remplacement => moduleModifie('src/maps/controle.js', remplacement, { THREE })
  const TEMOINS = [
    ['la marge de l\'œil prise à near seul', ['marge = near + 0.1', 'marge = near'], casOeil],
    ['la marge de l\'œil prise à near seul (near de la mission, côté)', ['marge = near + 0.1', 'marge = near'], casNear],
    ['la ligne de tir lancée contre tous les maillages reçus', ['const solides = solidesDe(maillages)', 'const solides = maillages'], casLignes],
    ['un rayon de 0 pour les apparitions', ['apparitionsLibres(points, obstacles, rayon = 0.35)', 'apparitionsLibres(points, obstacles, rayon = 0)'], casApparitions],
    ['un rayon de 0 pour les chemins', ['cheminsLibres(segments, obstacles, rayon = 0.35)', 'cheminsLibres(segments, obstacles, rayon = 0)'], casChemins],
    ['une décroissance en 1/d', ['d ** (l.decay ?? 2)', 'd ** 1'], casEclairement],
    ['le contrôle des solides fusionnés qui ignore fusionne', ['if (!m.userData.fusionne) continue', ''], casFusionnes],
    ['le chemin pris comme une droite infinie', ['let t0 = 0, t1 = 1', 'let t0 = -Infinity, t1 = Infinity'], casBoutDuChemin],
    ['le segment sans la comparaison des plaques', ['if (t0 >= t1) return false', ''], casDiagonales],
    ['la ligne de tir prolongée au-delà du point', ['0, d - 0.02)', '0, Infinity)'], casDerriere],
    ['la distance à l\'annonce prise à l\'horizontale', ['oeil[1] - reference[1], ', ''], casEcart],
    ['la lampe prise à sa position locale', ['l.getWorldPosition(pos)', 'pos.copy(l.position)'], casLampeDansUnGroupe],
    ['les parents d\'un solide ignorés (boîte)', ['{ m.updateWorldMatrix(true, false); return', '{ m.updateWorldMatrix(false, false); return'], casParents],
    ['les parents d\'un solide ignorés (ligne de tir)', ['for (const m of solides) m.updateWorldMatrix(true, false)', 'for (const m of solides) m.updateWorldMatrix(false, false)'], casMuretDansUnGroupe],
    ['les groupes de la liste pris tels quels (œil)', ['o.traverse(m => {', '[o].forEach(m => {'], casGroupeOeil],
    ['les groupes de la liste pris tels quels (ligne de tir)', ['o.traverse(m => {', '[o].forEach(m => {'], casGroupeLignes],
    ['les groupes de la liste pris tels quels (solides fusionnés)', ['o.traverse(m => {', '[o].forEach(m => {'], casGroupeFusionnes],
    ['un maillage non solide d\'un groupe compté', ['if (m.isMesh && m.userData.solid) out.add(m)', 'if (m.isMesh) out.add(m)'], casGroupeOeil],
    ['un maillage non solide d\'un groupe compté (ligne de tir)', ['if (m.isMesh && m.userData.solid) out.add(m)', 'if (m.isMesh) out.add(m)'], casGroupeLignes],
    ['les bornes de l\'obstacle écrites brutes', ['(${o.minX.toFixed(2)} ;', '(${o.minX} ;'], casBornes],
    ['l\'apparition sur le bord élargi prise dedans', ['p.x > o.minX - rayon && p.x < o.maxX + rayon', 'p.x >= o.minX - rayon && p.x <= o.maxX + rayon'], casBordApparition],
    ['le chemin le long du bord élargi pris dedans', ['if (p <= lo || p >= hi) return false', 'if (p < lo || p > hi) return false'], casBordChemin],
    ['le chemin jusqu\'au bord élargi pris dedans', ['if (t0 >= t1) return false', 'if (t0 > t1) return false'], casBordChemin],
  ]
  // Vrai quand une assertion du cas échoue sur la copie fautive. Une copie qui plante (TypeError, ReferenceError) n'est
  // pas un rouge : son erreur remonte telle quelle, et le test le dit.
  const rouge = f => {
    try { f() } catch (e) { if (e?.name === 'AssertionError') return true; throw e }
    return false
  }
  it.each(TEMOINS)('%s : rouge', (_, remplacement, cas) => {
    const fautive = copie(remplacement)
    expect(rouge(() => cas(fautive))).toBe(true)
  })
  it('témoin des témoins : la copie neutre passe chaque cas', () => {
    for (const [, [avant], cas] of TEMOINS) cas(copie([avant, avant]))
  })
  it('témoin des témoins : une copie qui plante ne compte pas comme rouge, son erreur remonte', () => {
    const plante = copie(['d ** (l.decay ?? 2)', 'd.ailleurs()'])
    expect(() => rouge(() => casEclairement(plante))).toThrow(TypeError)
  })
})
