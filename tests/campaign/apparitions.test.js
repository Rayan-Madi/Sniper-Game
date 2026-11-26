import { describe, it, expect, vi, afterEach } from 'vitest'

// Apparitions des PNJ d'une mission (plan du sous-lot 3b, tâche 3b.4 ; contrat livré à 3c et à 3d). Les options de chaque
// PNJ que mountLevel crée (src/main.js) sortent d'un module pur, src/campaign/apparitions.js : optionsDeCible,
// optionsDeGarde, optionsDeCivil, nombreDeGardes. Une entrée sans champ neuf (les six missions d'aujourd'hui) apparaît
// comme avant la tâche, au même hasard : x puis z tirés dans la zone de la mission, et rien d'autre (le sexe d'un civil
// ensuite) ; les captures de M1 à M6 restent identiques à l'octet. Une entrée à zone nommée (cible, garde par son entrée
// de casting.gardes.entrees, civils) apparaît dans sa zone, hors des obstacles de la carte élargis de 0,35 m (le rayon
// d'un PNJ, celui de blocked() de src/npc.js), et y marche (bounds). Une cible posée à une place ne tire rien : sa
// position, son assise, son pas debout et son cap viennent de la place ; si elle cite aussi une zone, elle y marche, et
// une zone ou une place que les lieux n'ont pas est une erreur qui la nomme. NPC gagne deux options sans tirage, cap et
// assise.
//
// Témoins (module neuf : vus rouges sur ses copies fautives, chacune rejouée ici, exécutée telle quelle,
// tests/campaign/moduleModifie.js). Du plan : x et z échangés (la suite des tirages relue) ; la zone nommée sans le
// nouveau tirage (le point dans l'obstacle) ; standUp omis (le pas debout du commanditaire, qui sortait du canapé, est
// perdu) ; nombreDeGardes de la révision précédente du plan, g => Array.isArray(g) ? g.length : g (l'objet d'A6 rendu :
// i < { nombre: 2 } est faux, aucun garde monté, sans erreur). Ajoutés : les obstacles non élargis (rayon 0) ; la zone de
// l'entrée d'un garde ignorée ; la zone des civils ignorée ; après la relecture, la zone d'une cible à place ignorée
// (bounds: lieux.zone) et sa zone absente sans erreur (bounds: lieux.zones?.[c.zone] ?? lieux.zone) ; après la seconde
// relecture, la place absente tirée en silence dans une zone (c.place ? lieux.places[c.place] : null, la ligne d'avant,
// vue rouge aussi sur le module d'avant : « expected [Function] to throw an error »). NPC, cap et assise : vus rouges sur
// le src/npc.js d'avant la tâche, qui ignore ces options (rotation 0, hauteur groundY).
//
// Tâche 3b.6 : la routine d'une cible ou d'une entrée de garde (src/campaign/routines.js), créée par mountLevel avant le
// PNJ, passe en cinquième paramètre d'optionsDeCible et d'optionsDeGarde : un suiveur apparaît à son point de départ
// (point0, à sa place auprès de son meneur), sans tirage, tourné comme lui (cap0) ; une cible à l'appel est tirée dans sa
// zone, tournée vers son point d'appel, son téléphone dans la poche (telephone: 'poche', sorti par l'appel). La routine
// 'telephone' du commanditaire de M6 s'écrit désormais { type: 'telephone' }. Témoins rejoués : le point de départ de la
// routine ignoré (le suiveur tiré dans la zone : deux tirages), pour une cible et pour un garde ; le cap de la routine
// ignoré ; la poche de l'appel oubliée.

// src/npc.js importe la scène du jeu : une vraie THREE.Scene ici, sans rendu.
vi.mock('../../src/scene.js', async () => {
  const THREE = await import('three')
  return { scene: new THREE.Scene(), setLighting: () => {} }
})

import * as APPARITIONS from '../../src/campaign/apparitions.js'
import { castingDesCivils } from '../../src/campaign/missions/index.js'
import { creerRoutine } from '../../src/campaign/routines.js'
import { NPC } from '../../src/npc.js'
import { moduleModifie } from './moduleModifie.js'

afterEach(() => vi.restoreAllMocks())

// Un hasard scripté : les valeurs données, dans l'ordre ; n, le nombre de tirages faits.
function hasard(valeurs) {
  const f = () => {
    if (f.n >= valeurs.length) throw new Error(`hasard scripté épuisé après ${valeurs.length} tirages`)
    return valeurs[f.n++]
  }
  f.n = 0
  return f
}

// La carte inventée : la zone de la mission, trois zones nommées (une par rôle), un obstacle au milieu de chacune, et la
// place d'un canapé.
const ZONE = { minX: -10, maxX: 10, minZ: -20, maxZ: 0 }
const ZONES = {
  etal: { minX: 0, maxX: 10, minZ: 0, maxZ: 10 },
  gardeOuest: { minX: -20, maxX: -10, minZ: -10, maxZ: 0 },
  foule: { minX: 20, maxX: 30, minZ: 0, maxZ: 10 },
}
const OBSTACLES = [
  { minX: 4, maxX: 6, minZ: 4, maxZ: 6 },          // au milieu de l'étal, en (5 ; 5)
  { minX: -16, maxX: -14, minZ: -6, maxZ: -4 },    // au milieu de la zone du garde, en (-15 ; -5)
  { minX: 24, maxX: 26, minZ: 4, maxZ: 6 },        // au milieu de la foule, en (25 ; 5)
  { minX: -1, maxX: 1, minZ: -11, maxZ: -9 },      // au milieu de la zone de la mission, en (0 ; -10)
]
const CANAPE = { x: -8, z: -21.7, assise: 0.2, debout: [0, 0.5], cap: 1.5 }
const LIEUX = { oeil: [0, 9, 5], regard: null, zone: ZONE, zones: ZONES, places: { canape: CANAPE }, sorties: {}, abris: {}, cadenas: null, route: null }
const ALLURE = { cibles: 0.6, gardes: 0.4, imprevisibles: false }
const COULEURS = [0x7a6aaa, 0xaa7a3a, 0x3a7aaa]
const commun = (random, plus = {}) => ({ random, obstacles: OBSTACLES, groundY: 0.2, allure: ALLURE, sideFlee: false, marqueurs: true,
  civilColors: COULEURS, ...plus })

// ─── Cas joués sur le module (le vrai, ou une copie fautive) ─────────
// (1) Entrée sans zone : x puis z tirés dans la zone de la mission, deux tirages et rien d'autre ; les options d'avant la
// tâche, à l'identique (src/main.js, mountLevel), plus cap et assise à leurs valeurs par défaut.
function casCibleSansZone(A) {
  const random = hasard([0.25, 0.75, 0.1, 0.9])
  const o = A.optionsDeCible({ modele: 'gangster_man_01', femme: false }, 0, LIEUX, commun(random))
  expect(random.n, 'tirages').toBe(2)
  expect(o).toEqual({
    isTarget: true, color: 0xcc4422, x: -5, z: -5, groundY: 0.2, allure: ALLURE, bounds: ZONE, fleeSideways: false,
    hideMarker: false, lockState: null, telephone: false, standUp: null, assise: null, cap: 0,
    casting: { model: 'gangster_man_01', strict: true, teinte: 0xffffff, teinteMaillage: undefined },
    shadowRole: 'cible', female: false, accessoire: null,
  })
}

// Même sans zone, une entrée garde le jeu d'aujourd'hui : un point tiré dans un obstacle y reste (aucun tirage de plus,
// pour que les captures des six missions restent identiques) ; le contrôle des apparitions des cartes réécrites le relève.
function casSansZoneDansUnObstacle(A) {
  const random = hasard([0.5, 0.5, 0.1, 0.1])
  const o = A.optionsDeCible({ modele: 'gangster_man_01', femme: false }, 0, LIEUX, commun(random))
  expect(random.n, 'tirages').toBe(2)
  expect([o.x, o.z]).toEqual([0, -10])
}

// (2) Entrée à zone nommée : un point dans l'obstacle, puis un point libre : le second, dans la zone, qui borne aussi la
// marche de la cible.
function casCibleZoneNommee(A) {
  const random = hasard([0.5, 0.5, 0.1, 0.1, 0.9, 0.9])
  const o = A.optionsDeCible({ modele: 'gangster_man_02', femme: false, zone: 'etal', prenom: 'Luc' }, 0, LIEUX, commun(random))
  expect([o.x, o.z], 'le premier point, (5 ; 5), est dans l\'obstacle').toEqual([1, 1])
  expect(random.n, 'tirages').toBe(4)
  expect(o.bounds).toBe(ZONES.etal)
  expect(A.libre(o.x, o.z, OBSTACLES)).toBe(true)
}

// L'obstacle est élargi du rayon d'un PNJ (0,35 m), bords exclus comme blocked() de src/npc.js : (6,2 ; 5), à 20 cm du
// bord de l'obstacle de l'étal, est retiré ; (6,35 ; 5) est libre.
function casMarge(A) {
  expect(A.RAYON_PNJ).toBe(0.35)
  expect(A.libre(6.2, 5, OBSTACLES)).toBe(false)
  expect(A.libre(6.35, 5, OBSTACLES)).toBe(true)
  expect(A.libre(5, 3.66, OBSTACLES)).toBe(false)
  const random = hasard([0.62, 0.5, 0.1, 0.1])
  const p = A.pointLibreDansZone(ZONES.etal, OBSTACLES, random)
  expect([p.x, p.z]).toEqual([1, 1])
}

// Au bout des essais, le dernier point tiré, même dans un obstacle : le contrôle des apparitions des cartes le relève.
function casEssais(A) {
  const random = hasard(Array(200).fill(0.5))
  const p = A.pointLibreDansZone(ZONES.etal, OBSTACLES, random)
  expect([p.x, p.z]).toEqual([5, 5])
  expect(random.n).toBe(60)
  const peu = hasard(Array(200).fill(0.5))
  A.pointLibreDansZone(ZONES.etal, OBSTACLES, peu, 3)
  expect(peu.n).toBe(6)
}

// (3) Une cible posée à sa place, au téléphone (la routine 'telephone' d'aujourd'hui, M6) : aucun tirage ; la position,
// l'assise, le pas debout et le cap de la place ; verrouillée au téléphone comme mountLevel d'avant la tâche, le
// téléphone à l'oreille (telephone: true depuis la tâche 3b.5, qui retire onPhone : l'assise fait la pose assise).
function casPlace(A) {
  const random = hasard([])
  const o = A.optionsDeCible({ modele: 'gangster_man_02', femme: false, place: 'canape', routine: { type: 'telephone' },
    teinteMaillage: { Ch01_Shirt: 0x3a3f4a } }, 0, LIEUX, commun(random, { marqueurs: false, sideFlee: true }))
  expect(random.n, 'tirages').toBe(0)
  expect(o).toEqual({
    isTarget: true, color: 0xcc4422, x: -8, z: -21.7, groundY: 0.2, allure: ALLURE, bounds: ZONE, fleeSideways: true,
    hideMarker: true, lockState: 'phone', telephone: true, standUp: [0, 0.5], assise: 0.2, cap: 1.5,
    casting: { model: 'gangster_man_02', strict: true, teinte: 0xffffff, teinteMaillage: { Ch01_Shirt: 0x3a3f4a } },
    shadowRole: 'civil', female: false, accessoire: null,
  })
}

// Une cible à place qui cite aussi une zone (précision de la tâche 3b.4, contrat livré à 3b.6 à 3b.12, à 3c et à 3d) :
// posée à sa place, sans tirage, et bornée à sa zone. Le canapé est hors de l'étal : la position vient de la place, pas
// d'un tirage dans la zone.
function casPlaceEtZone(A) {
  const random = hasard([])
  const o = A.optionsDeCible({ modele: 'gangster_man_02', femme: false, place: 'canape', zone: 'etal' }, 0, LIEUX, commun(random))
  expect(random.n, 'tirages').toBe(0)
  expect([o.x, o.z, o.assise, o.standUp, o.cap], 'la place').toEqual([-8, -21.7, 0.2, [0, 0.5], 1.5])
  expect(o.bounds, 'bornée à sa zone').toBe(ZONES.etal)
}

// Sa zone absente des lieux : une erreur qui la nomme, comme pour une cible sans place.
function casPlaceZoneAbsente(A) {
  expect(() => A.optionsDeCible({ modele: 'gangster_man_02', femme: false, place: 'canape', zone: 'quai' }, 0, LIEUX,
    commun(hasard([])))).toThrow(/quai/)
}

// Une place que les lieux n'ont pas : une erreur qui la nomme, comme une zone absente (resoudreAncres l'a déjà refusée au
// montage), et non un tirage en silence dans la zone de la mission ou dans celle que la cible cite. Le hasard a de quoi
// tirer : sans l'erreur, la cible apparaîtrait.
function casPlaceAbsente(A) {
  expect(() => A.optionsDeCible({ modele: 'gangster_man_02', femme: false, place: 'tabouret' }, 0, LIEUX,
    commun(hasard([0.25, 0.75])))).toThrow(/tabouret/)
  expect(() => A.optionsDeCible({ modele: 'gangster_man_02', femme: false, place: 'tabouret', zone: 'etal' }, 0, LIEUX,
    commun(hasard([0.25, 0.75])))).toThrow(/tabouret/)
}

// (4) Les gardes : sans entrées, l'apparition d'aujourd'hui ; le modèle de la mission pour tous (A6) ; une entrée à
// zone, dans sa zone hors des obstacles ; une entrée sans zone, comme aujourd'hui.
function casGardeSansEntree(A) {
  const random = hasard([0.25, 0.75, 0.3])
  expect(A.optionsDeGarde({ nombre: 2 }, 0, LIEUX, commun(random))).toEqual({
    isGuard: true, color: 0x334433, x: -5, z: -5, groundY: 0.2, allure: ALLURE, bounds: ZONE, fleeSideways: false, cap: 0, casting: null,
  })
  expect(random.n, 'tirages').toBe(2)
  const r2 = hasard([0.25, 0.75])
  expect(A.optionsDeGarde({ nombre: 1, modele: 'mafia_boss' }, 0, LIEUX, commun(r2)).casting)
    .toEqual({ model: 'mafia_boss', strict: true, teinte: 0xffffff })
  const r3 = hasard([0.25, 0.75])
  expect(A.optionsDeGarde({ nombre: 1, modele: 'mafia_boss', teinte: 0x887766 }, 0, LIEUX, commun(r3)).casting)
    .toEqual({ model: 'mafia_boss', strict: true, teinte: 0x887766 })
}
function casGardeEntrees(A) {
  const gardes = { nombre: 2, entrees: [{}, { zone: 'gardeOuest' }] }
  const r0 = hasard([0.5, 0.5, 0.1, 0.1])
  const g0 = A.optionsDeGarde(gardes, 0, LIEUX, commun(r0))
  expect([g0.x, g0.z, g0.bounds, r0.n], 'entrée 0, sans zone : comme aujourd\'hui').toEqual([0, -10, ZONE, 2])
  const r1 = hasard([0.5, 0.5, 0.1, 0.1])
  const g1 = A.optionsDeGarde(gardes, 1, LIEUX, commun(r1))
  expect(g1.bounds, 'entrée 1 : bornée à sa zone').toBe(ZONES.gardeOuest)
  expect([g1.x, g1.z], 'entrée 1 : le second point, le premier (-15 ; -5) étant dans l\'obstacle').toEqual([-19, -9])
  expect(r1.n).toBe(4)
}
function casNombreDeGardes(A) {
  expect(A.nombreDeGardes({ nombre: 2 })).toBe(2)
  expect(A.nombreDeGardes({ nombre: 2, entrees: [{}, {}] })).toBe(2)
  expect(A.nombreDeGardes({ nombre: 0 })).toBe(0)
  expect(A.nombreDeGardes({ nombre: 4, modele: 'mafia_boss' })).toBe(4)
}

// (5) Les civils : sans zone, x, z puis le sexe, comme aujourd'hui ; à zone nommée (casting.civils.zone), dans leur zone,
// hors des obstacles, le sexe tiré après la position.
function casCivilsSansZone(A) {
  const m = { casting: { civils: { nombre: 3, exclure: ['mafia_woman_02'] } } }
  const random = hasard([0.25, 0.75, 0.3, 0.9])
  expect(A.optionsDeCivil(m, 4, LIEUX, commun(random))).toEqual({
    isTarget: false, isGuard: false, isCivilian: true, color: COULEURS[1], x: -5, z: -5, groundY: 0.2, allure: ALLURE,
    bounds: ZONE, fleeSideways: false, partyMode: false, casting: { exclure: ['mafia_woman_02'], strict: true }, female: true,
  })
  expect(random.n, 'tirages').toBe(3)
}
function casCivils(A) {
  const m = { casting: { civils: { nombre: 24, danse: true, zone: 'foule' } } }
  const random = hasard([0.5, 0.5, 0.1, 0.1, 0.7])
  const o = A.optionsDeCivil(m, 0, LIEUX, commun(random))
  expect(o.bounds).toBe(ZONES.foule)
  expect([o.x, o.z], 'le premier point, (25 ; 5), est dans l\'obstacle').toEqual([21, 1])
  expect([o.partyMode, o.casting, o.female, o.color]).toEqual([true, null, false, COULEURS[0]])
  expect(random.n).toBe(5)
}

// (6) Les routines (tâche 3b.6). Le meneur, la cible 0, posée en (2 ; -5), tel que la routine le lit.
const MENEUR = { mesh: { position: { x: 2, z: -5 }, rotation: { y: 0 } }, alive: true, state: 'walk', speed: 0.6 }
const ALLEE = { minX: -1.6, maxX: 8.4, minZ: -1.1, maxZ: -0.9 }
const LIEUX_APPEL = { ...LIEUX, zones: { ...ZONES, allee: ALLEE }, points: { appel: [2, 0, -1] } }
// Un suiveur, la cible 1, 1,2 m à droite de la cible 0 : à sa place, sans tirage, avec le cap de son meneur ; tourné vers
// +X, sa place est en z + 1,2.
function casCibleSuiveur(A) {
  const def = { type: 'suiveur', meneur: 0, decalage: [1.2, 0] }
  const c = { modele: 'gangster_man_02', femme: false, routine: def }
  for (const [cap, attendu] of [[0, [0.8, -5]], [Math.PI / 2, [2, -3.8]]]) {
    const meneur = { ...MENEUR, mesh: { ...MENEUR.mesh, rotation: { y: cap } } }
    const routine = creerRoutine(def, LIEUX, { meneur, vitesseMS: 0.6 })
    const random = hasard([0.25, 0.75, 0.1, 0.9])
    const o = A.optionsDeCible(c, 1, LIEUX, commun(random), routine)
    expect(random.n, 'tirages').toBe(0)
    expect([+o.x.toFixed(9) + 0, +o.z.toFixed(9) + 0], `à sa place, cap ${cap}`).toEqual(attendu)
    expect(o.cap, 'le cap de son meneur').toBe(cap)
    expect([o.bounds, o.telephone, o.lockState]).toEqual([ZONE, false, null])
  }
}
// Une cible à l'appel, tirée en (-1 ; -1) dans l'allée, son point d'appel en (2 ; -1), à l'est : tournée vers lui (π/2), le
// téléphone dans la poche ; à l'est du point, tournée vers l'ouest (-π/2).
function casCibleAppel(A) {
  const def = { type: 'appel', point: 'appel' }
  const c = { modele: 'gangster_man_01', femme: false, zone: 'allee', routine: def }
  const tiree = hasard([])
  const routine = creerRoutine(def, LIEUX_APPEL, { random: tiree, zone: ALLEE, vitesseMS: 0.4 })
  const random = hasard([0.06, 0.5])
  const o = A.optionsDeCible(c, 0, LIEUX_APPEL, commun(random), routine)
  expect(random.n, 'deux tirages : x puis z dans sa zone').toBe(2)
  expect([+o.x.toFixed(9) + 0, +o.z.toFixed(9) + 0, o.bounds]).toEqual([-1, -1, ALLEE])
  expect([o.cap, o.telephone, o.lockState], 'tournée vers le point, le téléphone dans la poche').toEqual([Math.PI / 2, 'poche', null])
  const est = A.optionsDeCible(c, 0, LIEUX_APPEL, commun(hasard([0.8, 0.5])), routine)
  expect([+est.x.toFixed(9), est.cap]).toEqual([6.4, -Math.PI / 2])
  expect(tiree.n, 'la routine ne tire rien à l\'apparition').toBe(0)
}
// Le garde 0, suiveur de la cible 0 à 1,8 m derrière elle : à sa place, sans tirage, tourné comme elle.
function casGardeSuiveur(A) {
  const def = { type: 'suiveur', meneur: 0, decalage: [0, -1.8] }
  const gardes = { nombre: 1, entrees: [{ routine: def }] }
  const routine = creerRoutine(def, LIEUX, { meneur: MENEUR, vitesseMS: 0.4 })
  const random = hasard([0.25, 0.75, 0.1, 0.9])
  const o = A.optionsDeGarde(gardes, 0, LIEUX, commun(random), routine)
  expect(random.n, 'tirages').toBe(0)
  expect([+o.x.toFixed(9) + 0, +o.z.toFixed(9) + 0, o.cap, o.bounds]).toEqual([2, -6.8, 0, ZONE])
}

describe('apparitions.js : une entrée sans champ neuf apparaît comme avant la tâche', () => {
  it('(1) une cible sans zone : x puis z tirés dans la zone de la mission, rien d\'autre ; les options d\'avant', () => casCibleSansZone(APPARITIONS))
  it('une entrée sans zone garde le point tiré, même dans un obstacle (aucun tirage de plus)', () => casSansZoneDansUnObstacle(APPARITIONS))
  it('(4) un garde sans entrée : l\'apparition d\'aujourd\'hui ; le modèle de la mission et sa teinte pour tous (A6)', () => casGardeSansEntree(APPARITIONS))
  it('(5) un civil sans zone : x, z, puis son sexe ; sa couleur, la fête, les exclusions de sa mission', () => casCivilsSansZone(APPARITIONS))
  it('nombreDeGardes : gardes.nombre (casting.gardes entier, avec ou sans entrées)', () => casNombreDeGardes(APPARITIONS))
})

describe('apparitions.js : une zone nommée, hors des obstacles', () => {
  it('(2) une cible à zone nommée apparaît dans sa zone, hors des obstacles, et y marche', () => casCibleZoneNommee(APPARITIONS))
  it('l\'obstacle élargi de 0,35 m, bords exclus (blocked() de src/npc.js)', () => casMarge(APPARITIONS))
  it('au bout des essais (30 par défaut), le dernier point tiré', () => casEssais(APPARITIONS))
  it('(4) une entrée de garde à zone : bornée à sa zone, hors des obstacles ; l\'entrée sans zone, comme aujourd\'hui', () => casGardeEntrees(APPARITIONS))
  it('(5) les civils à zone nommée : dans leur zone, hors des obstacles', () => casCivils(APPARITIONS))
})

describe('apparitions.js : une cible posée à sa place', () => {
  it('(3) aucun tirage ; position, assise, pas debout et cap de la place ; au téléphone comme mountLevel d\'avant', () => casPlace(APPARITIONS))
  it('une cible à place qui cite aussi une zone : sa place, sans tirage, et bornée à sa zone', () => casPlaceEtZone(APPARITIONS))
  it('une cible à place dont la zone manque aux lieux : erreur qui la nomme', () => casPlaceZoneAbsente(APPARITIONS))
  it('une place que les lieux n\'ont pas : erreur qui la nomme, sans tirage dans une zone', () => casPlaceAbsente(APPARITIONS))

  it('une zone nommée que les lieux n\'ont pas : erreur qui la nomme', () => {
    expect(() => APPARITIONS.optionsDeCible({ modele: 'gangster_man_01', femme: false, zone: 'quai' }, 0, LIEUX, commun(hasard([0.5, 0.5]))))
      .toThrow(/quai/)
  })
})

// Tâche 3b.10 : l'accessoire d'une cible (la sacoche de Luc, src/npc.js, ACCESSOIRES) passe à ses options, sans tirage ;
// null sans lui.
function casAccessoire(A) {
  const random = hasard([0.25, 0.75])
  const o = A.optionsDeCible({ modele: 'gangster_man_02', femme: false, accessoire: 'sacoche' }, 0, LIEUX, commun(random))
  expect(random.n, 'tirages').toBe(2)
  expect(o.accessoire).toBe('sacoche')
  expect(A.optionsDeCible({ modele: 'gangster_man_02', femme: false }, 1, LIEUX, commun(hasard([0.5, 0.5]))).accessoire).toBe(null)
}

describe('apparitions.js : l\'accessoire d\'une cible (tâche 3b.10)', () => {
  it('optionsDeCible transmet accessoire (la sacoche de Luc), sans tirage ; null sans lui', () => casAccessoire(APPARITIONS))
})

describe('apparitions.js : les routines (tâche 3b.6)', () => {
  it('une cible suiveuse apparaît à sa place auprès de son meneur, sans tirage, tournée comme lui', () => casCibleSuiveur(APPARITIONS))
  it('une cible à l\'appel : tirée dans sa zone, tournée vers son point d\'appel, le téléphone dans la poche', () => casCibleAppel(APPARITIONS))
  it('un garde suiveur (son entrée) apparaît à sa place derrière la cible, sans tirage', () => casGardeSuiveur(APPARITIONS))
})

// (7) NPC : cap et assise posés à la construction, sans tirage de plus.
describe('NPC : les options cap et assise, sans tirage', () => {
  it('NPC({ cap: 1.2, assise: 0.2 }) : rotation 1,2 et hauteur 0,2 ; autant de tirages qu\'un NPC({})', () => {
    const base = { isTarget: true, color: 0xcc4422, x: 2, z: -3, groundY: 0.5, bounds: ZONE }
    const r = vi.spyOn(Math, 'random')
    const simple = new NPC(base)
    const n0 = r.mock.calls.length
    const pose = new NPC({ ...base, cap: 1.2, assise: 0.2 })
    const n1 = r.mock.calls.length - n0
    expect({ cap: pose.mesh.rotation.y, position: pose.mesh.position.toArray() }).toEqual({ cap: 1.2, position: [2, 0.2, -3] })
    expect(pose.groundY, 'le sol de la carte reste le sien').toBe(0.5)
    expect(simple.mesh.rotation.y).toBe(0)
    expect(simple.mesh.position.toArray()).toEqual([2, 0.5, -3])
    expect(n1).toBe(n0)
    simple.dispose(); pose.dispose()
  })
})

// ─── Témoins rejoués ─────────────────────────────────────────────────
// Chaque copie fautive de src/campaign/apparitions.js, exécutée telle quelle, fait rougir le cas qu'elle vise ; la copie
// neutre (le texte remplacé par lui-même) passe chaque cas.
describe('témoins rejoués', () => {
  const copie = remplacement => moduleModifie('src/campaign/apparitions.js', remplacement, { castingDesCivils })
  const temoin = (nom, remplacement, cas) => [nom, () => cas(copie(remplacement)), () => cas(copie([remplacement[0], remplacement[0]]))]
  const TEMOINS = [
    temoin('x et z échangés', ['const x = zone.minX + random() * (zone.maxX - zone.minX)\n  return { x, z: zone.minZ + random() * (zone.maxZ - zone.minZ) }',
      'const z = zone.minZ + random() * (zone.maxZ - zone.minZ)\n  return { x: zone.minX + random() * (zone.maxX - zone.minX), z }'], casCibleSansZone),
    temoin('la zone nommée sans le nouveau tirage', ['k < essais && !libre(p.x, p.z, obstacles)', 'k < essais && false'], casCibleZoneNommee),
    temoin('les obstacles non élargis (rayon 0)', ['rayon = RAYON_PNJ', 'rayon = 0'], casMarge),
    temoin('standUp omis', ['standUp: place ? place.debout : null,', ''], casPlace),
    temoin('nombreDeGardes de la révision précédente du plan', ['return gardes.nombre', 'return Array.isArray(gardes) ? gardes.length : gardes'], casNombreDeGardes),
    temoin('la zone de l\'entrée d\'un garde ignorée', ['apparition(gardes.entrees?.[i]?.zone, lieux, commun)', 'apparition(undefined, lieux, commun)'], casGardeEntrees),
    temoin('la zone des civils ignorée', ['apparition(civils.zone, lieux, commun)', 'apparition(undefined, lieux, commun)'], casCivils),
    temoin('la zone d\'une cible à place ignorée', ['bounds: zoneDe(c.zone, lieux) }', 'bounds: lieux.zone }'], casPlaceEtZone),
    temoin('la zone absente d\'une cible à place, sans erreur', ['bounds: zoneDe(c.zone, lieux) }',
      'bounds: lieux.zones?.[c.zone] ?? lieux.zone }'], casPlaceZoneAbsente),
    temoin('la place absente, un tirage en silence', ['const place = placeDe(c.place, lieux)',
      'const place = c.place ? lieux.places[c.place] : null'], casPlaceAbsente),
    // Tâche 3b.6
    temoin('le point de départ de la routine d\'une cible ignoré (tirée dans sa zone)',
      ['const pose = routine?.point0 ? { x: routine.point0[0], z: routine.point0[1] } : place', 'const pose = place'], casCibleSuiveur),
    temoin('le point de départ de la routine d\'un garde ignoré', ['const p0 = routine?.point0', 'const p0 = null'], casGardeSuiveur),
    temoin('le cap de la routine ignoré', ['cap: routine ? routine.cap0(x, z) : place?.cap ?? 0,', 'cap: place?.cap ?? 0,'], casCibleAppel),
    temoin('la poche de l\'appel oubliée', ["telephone: auTelephone ? true : routine?.type === 'appel' ? 'poche' : false,",
      'telephone: auTelephone,'], casCibleAppel),
    // Tâche 3b.10
    temoin('l\'accessoire non transmis', ['accessoire: c.accessoire ?? null,', ''], casAccessoire),
  ]
  // Vrai quand une assertion du cas échoue sur la copie fautive. Une copie qui plante (TypeError, ReferenceError) n'est
  // pas un rouge : son erreur remonte telle quelle, et le test le dit.
  const rouge = f => {
    try { f() } catch (e) { if (e?.name === 'AssertionError') return true; throw e }
    return false
  }
  it.each(TEMOINS)('%s : rouge', (_, fautive) => {
    expect(rouge(fautive)).toBe(true)
  })
  it.each(TEMOINS)('%s : la copie neutre passe le cas', (_, __, neutre) => {
    neutre()
  })
  it('témoin des témoins : une copie qui plante ne compte pas comme rouge, son erreur remonte', () => {
    const plante = copie(['return gardes.nombre', 'return gardes.entrees.length'])
    expect(() => rouge(() => casNombreDeGardes(plante))).toThrow(TypeError)
  })
})
