import { describe, it, expect, vi, afterEach } from 'vitest'
import * as THREE from 'three'
import { resolve, dirname } from 'node:path'
import { existsSync } from 'node:fs'

// Primitives de décor du lot 3 (plan du sous-lot 3b, tâche 3b.3 ; contrat livré à 3c et à 3d ; contraintes globales,
// « Démarrage » et « Postes »). Les cartes de nuit de M1, M2 et M6 (3b.7, 3b.9, 3b.11) les emploient :
// - fusionnerGeometries (src/maps/geometries.js) : la fusion maison des géométries du décor, position, normal et uv mis
//   bout à bout, index décalés ; jamais BufferGeometryUtils, interdit au démarrage (G2 du lot 5), où sont les cartes ;
// - fenetres, immeuble : les fenêtres d'une façade comme building() (colonnes, rangées, 45 % allumées, linteaux),
//   fusionnées en trois maillages (allumées, éteintes, linteaux solides), marqués userData.fusionne ;
// - lampe : une PointLight réglée en candelas (décroissance 2), et son ampoule, jamais solide ;
// - panneau : un texte sur un plan (enseigne, plaque), dessiné dans un canevas, jamais solide ;
// - blocs : des boîtes d'une même matière fusionnées en un maillage solide, obstacles des PNJ au besoin ;
// - plane placé (x et z en fin de liste, appels d'avant inchangés).
// building() et src/maps/menu.js ne changent pas (le menu garde ses octets).
//
// Témoins (fonctions neuves : vus rouges sur une première version fautive des modules, puis chacun rejoué ici par une
// copie fautive exécutée telle quelle, tests/campaign/moduleModifie.js, comme tests/maps.controle.test.js). Du plan :
// les index non décalés (la seconde boîte pointe les sommets de la première, à l'origine : le rayon passe) ; l'import
// de mergeGeometries de la première version du plan ; la fusion sans la garde de la liste vide (TypeError en lisant
// geos[0].attributes : fusion, fenêtres, blocs) ; un immeuble qui délègue à building ; l'option obstacles ignorée (la
// règle de box() ne retient que les blocs de 1,1 m et plus). Le plane d'avant la tâche (x et z ignorés). Ajoutés : la
// vérification des attributs retirée ; les fenêtres à 2 cm de la façade (celles de building) ; faces, puis premier
// étage ignorés ; la lampe en décroissance 1 ; le panneau rendu solide ; sa texture sans espace sRGB ; son texte à
// taille fixe (les 64 px du plan pour 512 px de large : le texte de l'enseigne de la boucherie déborde du canevas) ; les blocs sans la règle de box() par
// défaut ; un maillage fusionné posé hors de la carte (jamais libéré par clear()) ; le tirage des fenêtres mêlé à la
// création des géométries (three tire au hasard l'identifiant de chaque objet qu'il crée : le motif dépendrait alors
// du nombre d'objets créés). De la relecture de 3b.3 (remarques mineures) : la façade trop basse pour son premier étage
// acceptée sans erreur ; les rangées de building, deux au moins, au pas minuscule (fenêtres qui se chevauchent) ; les
// linteaux collés au mur quel que soit le décalage des fenêtres (derrière le plan de leur fenêtre).

// src/maps/prims.js importe la scène du jeu : une vraie THREE.Scene ici, sans rendu.
vi.mock('../src/scene.js', async () => {
  const THREE = await import('three')
  return { scene: new THREE.Scene(), setLighting: () => {}, camera: new THREE.PerspectiveCamera(), sun: new THREE.DirectionalLight() }
})

import { scene } from '../src/scene.js'
import * as prims from '../src/maps/prims.js'
import * as geometries from '../src/maps/geometries.js'
import { eclairement } from '../src/maps/controle.js'
import { disposeObject } from '../src/gfx/dispose.js'
import { withSeed } from '../src/gfx/memtest.js'
import { createFakeRenderer, trackDisposals } from './gfx/fakeRenderer.js'
import { moduleModifie } from './campaign/moduleModifie.js'
import { readSource } from './gfx/mainSource.js'

const RACINE = resolve(__dirname, '..')

afterEach(() => { prims.clear(); vi.restoreAllMocks() })

// Les objets que f ajoute à la scène (la carte affichée), dans l'ordre.
function nouveaux(f) {
  const avant = new Set(scene.children)
  f()
  return scene.children.filter(o => !avant.has(o))
}
// Centres des quads d'une géométrie de fenêtres fusionnée (quatre sommets par fenêtre, PlaneGeometry à un segment).
function quads(geo) {
  const p = geo.attributes.position, out = []
  for (let i = 0; i < p.count; i += 4) {
    let x = 0, y = 0, z = 0
    for (let k = i; k < i + 4; k++) { x += p.getX(k); y += p.getY(k); z += p.getZ(k) }
    out.push([x / 4, y / 4, z / 4])
  }
  return out
}
const cle = ([x, y, z]) => `${x.toFixed(3)}|${y.toFixed(3)}|${Math.sign(z)}`
const couleur = o => o.material.color.getHex()
const FENETRE_ALLUMEE = 0xffdd88, FENETRE_ETEINTE = 0x24313e

// Le motif que fenetres tire pour n fenêtres, d'un trait à son entrée, comme building : allumée à 45 %, puis, si elle
// l'est, un linteau une fois sur deux.
const motif = (graine, n) => withSeed(graine, () => Array.from({ length: n }, () => {
  const allumee = Math.random() < 0.45
  return { allumee, linteau: allumee && Math.random() < 0.5 }
}))
// La première graine de 1 à 64 dont le motif vérifie pred (cherchée ici, notée dans le test qui s'en sert).
const grainePour = (pred, n) => { for (let s = 1; s <= 64; s++) if (pred(motif(s, n))) return s; return null }
// Une façade de quatre fenêtres (deux colonnes, deux rangées, comme building pour 4 × 8 m), face +Z. 8 m et non les
// 6 m du plan : à 6 m, building force une seconde rangée à 1,3 m de la première (fenêtres de 1,4 m qui se chevauchent),
// fenetres n'en pose qu'une (relecture de 3b.3, ci-dessous).
const PETITE = [4, 8, 4, 0, 0, { faces: [1] }]
// Le pas le plus serré entre deux rangées : la fenêtre de 1,4 m et une bande de 20 cm où tient le linteau de 8 cm.
const PAS_MIN = 1.6
// Positions des fenêtres d'une façade, dans l'ordre du tirage (faces, rangées, colonnes), d'après building : ses
// rangées (deux au moins), tant que leur pas tient PAS_MIN.
function positions(w, h, d, x, z, { faces = [1, -1], premierEtage = 2.6 } = {}) {
  const place = h - (premierEtage + 0.8), cols = Math.max(2, Math.floor(w / 2.4))
  const rows = Math.min(Math.max(2, Math.floor((h - (premierEtage - 0.1)) / 2.6)), Math.floor(place / PAS_MIN + 1e-9))
  const pas = place / rows, out = []
  for (const side of faces) for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    out.push([x - w / 2 + (c + 0.5) * (w / cols), premierEtage + r * pas, z + side * d / 2])
  }
  return out
}

// ─── Fusion maison ───────────────────────────────────────────────────
function casFusion(g) {
  const pieces = [
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.BoxGeometry(1, 1, 1).translate(3, 0, 0),
    new THREE.CylinderGeometry(0.5, 0.5, 1, 8).translate(-3, 0, 0),
  ]
  const f = g.fusionnerGeometries(pieces, 'essai')
  expect(f.index.count / 3).toBe(56)   // 12 + 12 + 32
  expect(f.attributes.position.count).toBe(24 + 24 + pieces[2].attributes.position.count)
  expect(Object.keys(f.attributes).sort()).toEqual(['normal', 'position', 'uv'])
  const m = new THREE.Mesh(f, new THREE.MeshBasicMaterial())
  const hit = new THREE.Raycaster(new THREE.Vector3(3, 0, 5), new THREE.Vector3(0, 0, -1)).intersectObject(m)[0]
  expect(hit, 'le rayon de (3 ; 0 ; 5) vers −Z touche la seconde boîte').toBeDefined()
  expect(hit.point.z).toBeCloseTo(0.5, 6)
  // Le cylindre aussi, à sa place.
  const cyl = new THREE.Raycaster(new THREE.Vector3(-3, 0, 5), new THREE.Vector3(0, 0, -1)).intersectObject(m)[0]
  expect(cyl?.point.z).toBeCloseTo(0.5, 2)
}
function casPieceNonIndexee(g) {
  const libre = new THREE.BoxGeometry(1, 1, 1).toNonIndexed().translate(0, 0, -4)
  const f = g.fusionnerGeometries([new THREE.BoxGeometry(1, 1, 1), libre], 'essai')
  expect(f.index.count / 3).toBe(24)
  const hit = new THREE.Raycaster(new THREE.Vector3(0, 5, -4), new THREE.Vector3(0, -1, 0)).intersectObject(new THREE.Mesh(f))[0]
  expect(hit?.point.y).toBeCloseTo(0.5, 6)
}
function casAttributs(g) {
  const teinte = new THREE.BoxGeometry(1, 1, 1)
  teinte.setAttribute('color', new THREE.BufferAttribute(new Float32Array(teinte.attributes.position.count * 3), 3))
  expect(() => g.fusionnerGeometries([new THREE.BoxGeometry(1, 1, 1), teinte], 'enseigne')).toThrow(/fusion enseigne/)
  const sansUv = new THREE.BoxGeometry(1, 1, 1)
  sansUv.deleteAttribute('uv')
  expect(() => g.fusionnerGeometries([sansUv], 'auvent')).toThrow(/fusion auvent/)
}

describe('fusionnerGeometries : la fusion maison des géométries du décor', () => {
  it('deux boîtes et un cylindre : 56 triangles, chaque pièce à sa place (index décalés)', () => casFusion(geometries))
  it('une pièce non indexée est indexée au passage', () => casPieceNonIndexee(geometries))
  it('une pièce qui n\'a pas exactement position, normal et uv : une erreur qui nomme la fusion', () => casAttributs(geometries))
})

// ─── Jamais BufferGeometryUtils au démarrage ─────────────────────────
// Les cartes sont au démarrage (MAP_BUILDERS, importé par src/main.js) jusqu'à J4 du lot 5 : ni src/maps/index.js, ni
// rien de ce qu'il importe, de proche en proche (prims.js, geometries.js, chaque carte), n'importe un module de
// three/examples/jsm/utils/ (BufferGeometryUtils, interdit au démarrage par G2). Seuls les imports statiques comptent.
const IMPORT_INTERDIT = /three\/examples\/jsm\/utils\//
const specifieurs = src => [...src.matchAll(/^\s*(?:import|export)\b[^;'"]*?(?:from\s*)?['"]([^'"]+)['"]/gm)].map(m => m[1])
function importsDesCartes(lire = readSource) {
  const vus = new Map()
  const visiter = fichier => {
    if (vus.has(fichier)) return
    const src = lire(fichier)
    vus.set(fichier, specifieurs(src))
    for (const s of vus.get(fichier)) if (s.startsWith('.')) visiter(resolve(dirname(fichier), s))
  }
  visiter(resolve(RACINE, 'src/maps/index.js'))
  return vus
}
function casDemarrage(lire) {
  const vus = importsDesCartes(lire)
  expect([...vus.keys()].map(f => f.replace(/\\/g, '/'))).toEqual(expect.arrayContaining([
    expect.stringMatching(/src\/maps\/prims\.js$/), expect.stringMatching(/src\/maps\/geometries\.js$/),
  ]))
  const interdits = [...vus].flatMap(([f, specs]) => specs.filter(s => IMPORT_INTERDIT.test(s)).map(s => `${f} : ${s}`))
  expect(interdits).toEqual([])
}

describe('démarrage : les cartes n\'importent jamais BufferGeometryUtils', () => {
  it('src/maps/index.js et ce qu\'il importe, de proche en proche (prims.js, geometries.js, les cartes)', () => {
    for (const f of importsDesCartes().keys()) expect(existsSync(f), f).toBe(true)
    casDemarrage()
  })
})

// ─── Listes vides ────────────────────────────────────────────────────
// Graines notées (motif de PETITE, quatre fenêtres) : 1, aucune fenêtre n'a de linteau, au moins une allumée et une
// éteinte ; 10, aucune n'est allumée. Le test les cherche à chaque passe (grainePour), au cas où le tirage changerait.
const SANS_LINTEAU = grainePour(m => m.every(f => !f.linteau) && m.some(f => f.allumee) && m.some(f => !f.allumee), 4)
const TOUTES_ETEINTES = grainePour(m => m.every(f => !f.allumee), 4)

function casListeVide(p, g) {
  p.clear()
  let vide
  expect(() => { vide = g.fusionnerGeometries([], 'vide') }).not.toThrow()
  expect(vide).toBeNull()

  let r, objets
  expect(() => { objets = nouveaux(() => { r = withSeed(SANS_LINTEAU, () => p.fenetres(...PETITE)) }) }).not.toThrow()
  expect(r.linteaux).toBeNull()
  expect(r.allumees?.isMesh).toBe(true)
  expect(r.eteintes?.isMesh).toBe(true)
  expect(objets).toHaveLength(2)

  expect(() => { objets = nouveaux(() => { r = withSeed(TOUTES_ETEINTES, () => p.fenetres(...PETITE)) }) }).not.toThrow()
  expect(r.allumees).toBeNull()
  expect(r.linteaux).toBeNull()
  expect(r.eteintes.geometry.index.count / 6).toBe(4)
  expect(objets).toEqual([r.eteintes])

  let b
  expect(() => { objets = nouveaux(() => { b = p.blocs([], 0x6b4a2e) }) }).not.toThrow()
  expect(b).toBeNull()
  expect(objets).toEqual([])
  p.clear()
}

describe('listes vides : aucun maillage, aucune erreur', () => {
  it(`graines trouvées parmi 1 à 64 (sans linteau : ${SANS_LINTEAU}, toutes éteintes : ${TOUTES_ETEINTES})`, () => {
    expect(SANS_LINTEAU).not.toBeNull()
    expect(TOUTES_ETEINTES).not.toBeNull()
  })
  it('fusionnerGeometries([]) rend null ; une façade sans linteau ou sans fenêtre allumée ; blocs([]) rend null', () => casListeVide(prims, geometries))
})

// ─── Fenêtres fusionnées ─────────────────────────────────────────────
// fenetres tire son motif d'un trait à son entrée, avant de créer le moindre objet : sous une graine, la fenêtre i est
// allumée (et a son linteau) selon le i-ème tirage, quel que soit le nombre d'objets que three crée ensuite.
function casMotif(p) {
  p.clear()
  for (let graine = 1; graine <= 12; graine++) {
    const attendu = motif(graine, 4), pos = positions(...PETITE)
    const r = withSeed(graine, () => p.fenetres(...PETITE))
    const allumees = r.allumees ? quads(r.allumees.geometry).map(cle).sort() : []
    expect(allumees, `graine ${graine}`).toEqual(pos.filter((_, i) => attendu[i].allumee).map(([x, y, z]) => cle([x, y, z + 0.05])).sort())
    expect(r.linteaux ? r.linteaux.geometry.index.count / 36 : 0, `graine ${graine}`).toBe(attendu.filter(f => f.linteau).length)
    p.clear()
  }
}
function casFacesEtage(p) {
  p.clear()
  const r = withSeed(11, () => p.fenetres(10, 14, 10, 0, 0, { faces: [-1], premierEtage: 4.6 }))
  const toutes = [r.allumees, r.eteintes].filter(Boolean).flatMap(m => quads(m.geometry))
  expect(toutes).toHaveLength(4 * 3)   // quatre colonnes, trois rangées de 4,6 à 14 m, une face
  expect(toutes.filter(([, , z]) => z > 0)).toEqual([])
  expect(Math.min(...toutes.map(([, y]) => y))).toBeCloseTo(4.6, 6)
  expect(toutes.map(cle).sort()).toEqual(positions(10, 14, 10, 0, 0, { faces: [-1], premierEtage: 4.6 }).map(cle).sort())
  // Les linteaux suivent leurs fenêtres : face −Z seulement, aucun sous 4,6 m.
  if (r.linteaux) {
    r.linteaux.geometry.computeBoundingBox()
    expect(r.linteaux.geometry.boundingBox.max.z).toBeLessThan(0)
    expect(r.linteaux.geometry.boundingBox.min.y).toBeGreaterThan(4.6)
  }
  p.clear()
}

// Relecture de 3b.3 (remarques mineures). Une façade trop basse pour son premier étage : building forçait deux rangées,
// au pas minuscule ou négatif (premier étage à 4,6 m sur 6 m de haut : deux rangées à 0,3 m l'une de l'autre ; premier
// étage au-dessus du toit : des fenêtres qui descendent sous lui). Une erreur qui nomme la façade, avant de rien créer,
// quand il n'y a pas la place d'une rangée entière (PAS_MIN, du premier étage à 0,8 m sous le toit : building).
function casFacadeTropBasse(p) {
  p.clear()
  for (const [args, message] of [
    [[4, 6, 4, 0, 0, { premierEtage: 4.6 }], /façade de 4 × 6 m en \(0 ; 0\).*premier étage à 4\.6 m.*7 m/],
    [[4, 4, 4, 3, -26.5, { premierEtage: 4.6 }], /façade de 4 × 4 m en \(3 ; -26\.5\).*premier étage à 4\.6 m/],
    [[4, 4.99, 4, 0, 0, { faces: [1] }], /façade de 4 × 4\.99 m en \(0 ; 0\).*premier étage à 2\.6 m.*5 m/],
  ]) {
    const avant = scene.children.length
    expect(() => p.fenetres(...args), JSON.stringify(args)).toThrow(message)
    expect(scene.children.length, JSON.stringify(args)).toBe(avant)
  }
  // Juste assez haute : une rangée, au premier étage.
  const r = withSeed(3, () => p.fenetres(4, 5, 4, 0, 0, { faces: [1] }))
  const toutes = [r.allumees, r.eteintes].filter(Boolean).flatMap(m => quads(m.geometry))
  expect(toutes).toHaveLength(2)
  for (const [, y] of toutes) expect(y).toBeCloseTo(2.6, 6)
  p.clear()
}
// Les rangées d'une façade basse ne se chevauchent jamais : deux rangées sont à PAS_MIN l'une de l'autre au moins (le
// linteau d'une fenêtre, de 0,74 à 0,82 m au-dessus de son milieu, sous la fenêtre du dessus, qui commence à 0,9 m), la
// première au premier étage, la dernière sous le toit. Ce sont celles de building tant que son pas tient PAS_MIN :
// immeuble ne diffère de building que là où building fait chevaucher ses rangées.
function casRangees(p) {
  p.clear()
  for (const y0 of [2.6, 4.6, 5.1]) for (let k = 0; k <= 96; k++) {
    const h = Math.round((y0 + 2.4 + k / 10) * 100) / 100, ctx = `premier étage à ${y0} m, façade de ${h} m`
    const r = withSeed(3, () => p.fenetres(4, h, 4, 0, 0, { faces: [1], premierEtage: y0 }))
    const parRangee = new Map([r.allumees, r.eteintes].filter(Boolean).flatMap(m => quads(m.geometry)).map(([, y]) => [y.toFixed(4), y]))
    const ys = [...parRangee.values()].sort((a, b) => a - b)
    expect(ys.length, ctx).toBeGreaterThanOrEqual(1)
    expect(ys[0], ctx).toBeCloseTo(y0, 6)
    for (let i = 1; i < ys.length; i++) expect(ys[i] - ys[i - 1], ctx).toBeGreaterThanOrEqual(PAS_MIN - 1e-6)
    expect(ys.at(-1) + 0.7, ctx).toBeLessThanOrEqual(h - 0.1 + 1e-6)
    const rowsB = Math.max(2, Math.floor((h - (y0 - 0.1)) / 2.6)), pasB = (h - (y0 + 0.8)) / rowsB
    if (pasB >= PAS_MIN) {
      expect(ys, ctx).toHaveLength(rowsB)
      ys.forEach((y, i) => expect(y, ctx).toBeCloseTo(y0 + i * pasB, 6))
    }
    p.clear()
  }
}
// Les linteaux partent du mur et passent 5 cm devant le plan de leurs fenêtres, quel que soit decalage : 10 cm de
// profondeur comme building jusqu'à 5 cm de décalage, plus quand une carte avance ses fenêtres (sinon le linteau reste
// collé au mur, derrière le plan de sa fenêtre).
function casLinteauxDecalage(p) {
  p.clear()
  for (const decalage of [0.02, 0.05, 0.15, 0.3]) {
    const r = withSeed(5, () => p.fenetres(10, 14, 10, 0, 0, { decalage }))
    const zs = r.linteaux.geometry.attributes.position.array.filter((_, i) => i % 3 === 2)
    const fenetres = [r.allumees, r.eteintes].filter(Boolean).flatMap(m => quads(m.geometry))
    for (const side of [1, -1]) {
      const deCeCote = [...zs].filter(v => Math.sign(v) === side).map(Math.abs)
      expect(deCeCote.length, `décalage ${decalage}, face ${side}`).toBeGreaterThan(0)
      expect(Math.min(...deCeCote), `décalage ${decalage}, face ${side} : contre le mur`).toBeCloseTo(5, 6)
      expect(Math.max(...deCeCote), `décalage ${decalage}, face ${side} : 5 cm devant les fenêtres`).toBeCloseTo(5 + Math.max(0.1, decalage + 0.05), 6)
      for (const [, , fz] of fenetres.filter(([, , fz]) => Math.sign(fz) === side)) expect(Math.abs(fz)).toBeCloseTo(5 + decalage, 6)
    }
    p.clear()
  }
}

describe('fenetres : les fenêtres d\'une façade, fusionnées', () => {
  it('le motif est tiré d\'un trait à l\'entrée, comme building (45 % allumées, un linteau sur deux)', () => casMotif(prims))
  it('faces [-1] et premier étage à 4,6 m : rien sur la face +Z, rien sous 4,6 m', () => casFacesEtage(prims))
  it('une façade trop basse pour son premier étage : une erreur qui la nomme, rien de créé', () => casFacadeTropBasse(prims))
  it('rangées jamais chevauchées (1,6 m au moins), celles de building tant que son pas tient', () => casRangees(prims))
  it('linteaux du mur jusqu\'à 5 cm devant leurs fenêtres, quel que soit le décalage', () => casLinteauxDecalage(prims))
})

// ─── Immeuble ────────────────────────────────────────────────────────
function casImmeubleObjets(p) {
  p.clear()
  const im = nouveaux(() => withSeed(5, () => p.immeuble(10, 14, 10, 0x777777, 0, 0)))
  expect(im.length).toBeLessThanOrEqual(12)
  p.clear()
  const b = nouveaux(() => withSeed(5, () => p.building(10, 14, 10, 0x777777, 0, 0)))
  expect(b.length).toBeGreaterThan(30)
  p.clear()
}
function casImmeubleFenetres(p) {
  p.clear()
  const b = nouveaux(() => withSeed(5, () => p.building(10, 14, 10, 0x777777, 0, 0)))
  const deBuilding = b.filter(o => o.geometry.type === 'PlaneGeometry' && o.material.isMeshBasicMaterial).map(o => o.position.toArray())
  p.clear()
  const im = nouveaux(() => withSeed(5, () => p.immeuble(10, 14, 10, 0x777777, 0, 0)))
  const maillages = im.filter(o => o.userData.fusionne && o.material.isMeshBasicMaterial)
  expect(maillages.map(couleur).sort()).toEqual([FENETRE_ALLUMEE, FENETRE_ETEINTE].sort())
  const deImmeuble = maillages.flatMap(m => quads(m.geometry))
  expect(deImmeuble).toHaveLength(4 * 4 * 2)
  expect(deBuilding).toHaveLength(4 * 4 * 2)
  expect(deImmeuble.map(cle).sort()).toEqual(deBuilding.map(cle).sort())
  for (const [, , z] of deImmeuble) expect(Math.abs(z)).toBeCloseTo(10 / 2 + 0.05, 6)
  p.clear()
}
function casImmeubleMatieres(p) {
  p.clear()
  const im = nouveaux(() => withSeed(5, () => p.immeuble(10, 14, 10, 0x777777, 0, 0)))
  const corps = im.filter(o => !o.userData.fusionne && o.geometry.type === 'BoxGeometry')
  expect(corps).toHaveLength(4)   // corps, corniche, parapet, soubassement
  for (const o of corps) expect([o.userData.solid, o.userData.surface]).toEqual([true, 'pierre'])
  const portes = im.filter(o => o.geometry.type === 'PlaneGeometry' && !o.material.isMeshBasicMaterial)
  expect(portes).toHaveLength(2)
  for (const o of portes) expect([o.userData.solid, o.userData.surface]).toEqual([true, 'bois'])
  const lampes = im.filter(o => o.geometry.type === 'SphereGeometry')
  expect(lampes).toHaveLength(2)
  const fenetresEtLampes = im.filter(o => o.material.isMeshBasicMaterial)
  expect(fenetresEtLampes).toHaveLength(4)
  for (const o of fenetresEtLampes) expect(o.userData.solid).toBeUndefined()
  const linteaux = im.filter(o => o.userData.fusionne && !o.material.isMeshBasicMaterial)
  expect(linteaux).toHaveLength(1)
  expect([linteaux[0].userData.solid, linteaux[0].userData.surface]).toEqual([true, 'pierre'])
  expect(corps.length + portes.length + fenetresEtLampes.length + linteaux.length).toBe(im.length)
  p.clear()
}

describe('immeuble : building aux fenêtres fusionnées', () => {
  it('au plus 12 objets dans la carte, là où building en pose plus de 30', () => casImmeubleObjets(prims))
  it('autant de fenêtres que building, aux mêmes x et y, à 5 cm de la façade', () => casImmeubleFenetres(prims))
  it('corps en pierre, portes en bois, fenêtres et lampes jamais solides, linteaux solides et fusionnés', () => casImmeubleMatieres(prims))
})

// ─── Lampe en candelas ───────────────────────────────────────────────
function casLampe(p) {
  p.clear()
  let l
  const objets = nouveaux(() => { l = p.lampe(0, 2.2, 0, { candelas: 8, portee: 12 }) })
  expect(l.isPointLight).toBe(true)
  expect([l.intensity, l.distance, l.decay]).toEqual([8, 12, 2])
  expect(l.position.toArray()).toEqual([0, 2.2, 0])
  expect(l.color.getHex()).toBe(0xffd9a0)
  expect(l.castShadow).toBe(false)
  const ampoule = objets.find(o => o.isMesh)
  expect(objets).toHaveLength(2)
  expect(objets).toContain(l)
  expect(ampoule.material.isMeshBasicMaterial).toBe(true)
  expect(ampoule.geometry.parameters.radius).toBe(0.15)
  expect(ampoule.position.toArray()).toEqual([0, 2.2, 0])
  expect(ampoule.userData.solid).toBeUndefined()
  expect(eclairement([l], [0, 0, 0])).toBeCloseTo(1.649, 3)
  expect(() => p.lampe(0, 2, 0, { portee: 12 })).toThrow(/candelas/)
  p.clear()
}

describe('lampe : une PointLight réglée en candelas et son ampoule', () => {
  it('intensité 8 cd, portée 12 m, décroissance 2 ; ampoule non solide ; 1,649 au sol sous la lampe', () => casLampe(prims))
})

// ─── Panneau de texte ────────────────────────────────────────────────
function casPanneau(p) {
  p.clear()
  const pan = p.panneau('BOUCHERIE · SANCTECHAIR', { largeur: 7, hauteur: 0.8, x: 0, y: 3.9, z: -23.42, rotY: 0.3 })
  expect(pan.isMesh).toBe(true)
  expect(pan.geometry.parameters).toMatchObject({ width: 7, height: 0.8 })
  expect(pan.position.toArray()).toEqual([0, 3.9, -23.42])
  expect(pan.rotation.y).toBe(0.3)
  expect(pan.material.isMeshBasicMaterial).toBe(true)
  const t = pan.material.map
  expect(t?.isCanvasTexture).toBe(true)
  expect(t.colorSpace).toBe(THREE.SRGBColorSpace)
  expect(t.image.width).toBe(1024)
  expect(t.image.height).toBe(Math.round(1024 * 0.8 / 7))
  expect(pan.userData.solid).toBeUndefined()
  // Une plaque mate (VILLA MOREAU) : éclairée par la scène, jamais solide non plus.
  const plaque = p.panneau('VILLA MOREAU', { largeur: 2.4, hauteur: 0.5, x: -10, y: 8.7, z: -15.72, lumineux: false })
  expect(plaque.material.isMeshLambertMaterial).toBe(true)
  expect(plaque.material.map?.isCanvasTexture).toBe(true)
  expect(plaque.userData.solid).toBeUndefined()
  expect(p.solidMeshes()).toEqual([])
  p.clear()
}
// Le texte dessiné : le fond, puis le texte centré, à 62 % de la hauteur du canevas, réduit pour tenir dans 90 % de sa
// largeur (un contexte 2D qui mesure le texte comme Courier New : 0,6 em par caractère).
function contexteQuiMesure() {
  const appels = []
  const ctx = {
    font: '', fillStyle: '', textAlign: '', textBaseline: '',
    fillRect: (...a) => appels.push({ quoi: 'fond', a, couleur: ctx.fillStyle }),
    measureText: t => ({ width: t.length * 0.6 * parseFloat(/(\d+(?:\.\d+)?)px/.exec(ctx.font)[1]) }),
    fillText: (texte, x, y) => appels.push({ quoi: 'texte', texte, x, y, font: ctx.font, couleur: ctx.fillStyle,
      align: ctx.textAlign, ligne: ctx.textBaseline, largeur: ctx.measureText(texte).width }),
  }
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (type) { return type === '2d' ? ctx : null })
  return appels
}
function casTexte(p) {
  p.clear()
  const appels = contexteQuiMesure()
  const pan = p.panneau('BOUCHERIE · SANCTECHAIR', { largeur: 7, hauteur: 0.8, x: 0, y: 3.9, z: -23.42, fond: 0x1a0e0a, encre: '#f0e0b0' })
  const c = pan.material.map.image
  expect(appels[0]).toMatchObject({ quoi: 'fond', a: [0, 0, c.width, c.height], couleur: '#1a0e0a' })
  const texte = appels.find(a => a.quoi === 'texte')
  expect(texte).toMatchObject({ texte: 'BOUCHERIE · SANCTECHAIR', x: c.width / 2, y: c.height / 2, couleur: '#f0e0b0', align: 'center', ligne: 'middle' })
  expect(texte.font).toMatch(/^bold \d+(\.\d+)?px 'Courier New'/)
  expect(texte.largeur).toBeLessThanOrEqual(c.width * 0.9 + 1e-9)
  // Un texte court garde ses 62 % de la hauteur du canevas.
  appels.length = 0
  const entree = p.panneau('ENTRÉE', { largeur: 1.2, hauteur: 0.3, x: 0, y: 2.75, z: 0 })
  const court = appels.find(a => a.quoi === 'texte')
  expect(parseFloat(/(\d+(?:\.\d+)?)px/.exec(court.font)[1])).toBeCloseTo(entree.material.map.image.height * 0.62, 6)
  p.clear()
}
function casLiberationPanneau(p) {
  p.clear()
  const r = createFakeRenderer()
  r.render(scene)
  const avant = r.info().textures
  p.panneau('ENTRÉE', { largeur: 1.2, hauteur: 0.3, x: 0, y: 2.75, z: 0 })
  r.render(scene)
  expect(r.info().textures).toBe(avant + 1)
  p.clear()
  expect(r.info().textures).toBe(avant)
}

describe('panneau : un texte sur un plan, jamais solide', () => {
  it('un plan à texture de canevas (sRGB, 1 024 px de large), lumineux ou mat, non solide', () => casPanneau(prims))
  it('le fond, puis le texte centré, qui tient dans le canevas', () => casTexte(prims))
  it('sa texture est libérée par clear() (faux renderer : textures revenues au départ)', () => casLiberationPanneau(prims))
})

// ─── Blocs fusionnés ─────────────────────────────────────────────────
const COMPTOIR = { w: 2.4, h: 0.9, d: 1.5, y: 0.45, z: 0 }
function casBlocs(p) {
  p.clear()
  const avant = p.getObstacles().length
  let b
  const objets = nouveaux(() => { b = p.blocs([{ ...COMPTOIR, x: 0 }, { ...COMPTOIR, x: 3 }], 0x6b4a2e, { surface: 'bois', obstacles: true }) })
  expect(objets).toEqual([b])
  expect(b.geometry.index.count / 3).toBe(24)
  expect([b.userData.solid, b.userData.surface, b.userData.fusionne]).toEqual([true, 'bois', true])
  expect([b.castShadow, b.receiveShadow]).toEqual([true, true])
  expect(couleur(b)).toBe(0x6b4a2e)
  const obs = p.getObstacles().slice(avant)
  expect(obs).toHaveLength(2)
  for (const [o, cx] of [[obs[0], 0], [obs[1], 3]]) {
    expect(o.minX).toBeCloseTo(cx - 1.2, 9); expect(o.maxX).toBeCloseTo(cx + 1.2, 9)
    expect(o.minZ).toBeCloseTo(-0.75, 9); expect(o.maxZ).toBeCloseTo(0.75, 9)
  }
  b.updateWorldMatrix(true, false)
  const hit = new THREE.Raycaster(new THREE.Vector3(3, 0.5, 5), new THREE.Vector3(0, 0, -1)).intersectObject(b)[0]
  expect(hit?.point.z).toBeCloseTo(0.75, 6)
  p.clear()
}
// Sans l'option : la règle de box(), un bloc de 1,1 m de haut ou plus posé au sol devient un obstacle des PNJ.
function casBlocsParDefaut(p) {
  p.clear()
  const avant = p.getObstacles().length
  const b = p.blocs([{ w: 1, h: 3, d: 1, x: 0, y: 1.5, z: 0 }, { ...COMPTOIR, x: 3 }, { w: 1, h: 2, d: 1, x: 6, y: 9, z: 0 }], 0x555555, { ombre: false })
  expect(p.getObstacles().slice(avant)).toEqual([{ minX: -0.5, maxX: 0.5, minZ: -0.5, maxZ: 0.5 }])
  expect([b.userData.solid, b.userData.surface]).toEqual([true, 'pierre'])
  expect([b.castShadow, b.receiveShadow]).toEqual([false, false])
  p.clear()
}

describe('blocs : des boîtes d\'une matière fusionnées en un maillage solide', () => {
  it('deux comptoirs en bois : un maillage, solide, fusionné, deux obstacles (obstacles: true)', () => casBlocs(prims))
  it('par défaut, la règle de box() pour les obstacles ; ombre: false', () => casBlocsParDefaut(prims))
})

// ─── Plane placé ─────────────────────────────────────────────────────
function casPlane(p) {
  p.clear()
  const a = p.plane(8, 80, 0x444444, 0.01)
  expect(a.position.toArray()).toEqual([0, 0.01, 0])
  const b = p.plane(200, 8, 0x26262a, 0.01, 0, 13)
  expect(b.position.toArray()).toEqual([0, 0.01, 13])
  const c = p.plane(4, 24, 0x2a2a2c, 0.01, 9, -35.5)
  expect(c.position.toArray()).toEqual([9, 0.01, -35.5])
  for (const m of [a, b, c]) {
    expect(m.rotation.x).toBeCloseTo(-Math.PI / 2, 12)
    expect([m.userData.solid, m.userData.surface]).toEqual([true, 'sol'])
  }
  p.clear()
}

describe('plane : x et z en fin de liste, les appels d\'avant inchangés', () => {
  it('posé en (0 ; y ; 0) sans x ni z, en (x ; y ; z) sinon', () => casPlane(prims))
})

// ─── Libération ──────────────────────────────────────────────────────
// Tout ce que les primitives créent est dans la carte affichée : clear() le libère (faux renderer : géométries et
// textures revenues au départ ; aucune fuite, rien de libéré deux fois).
function casLiberation(p) {
  p.clear()
  const r = createFakeRenderer()
  r.render(scene)
  const avant = r.info()
  const objets = nouveaux(() => withSeed(5, () => {
    p.immeuble(10, 14, 10, 0x777777, 0, 0)
    p.fenetres(16, 13, 10, 11, 30.6, { faces: [-1] })
    p.lampe(2, 3.4, -1, { candelas: 8, portee: 12 })
    p.panneau('VILLA MOREAU', { largeur: 2.4, hauteur: 0.5, x: -10, y: 8.7, z: -15.72, lumineux: false })
    p.blocs([{ ...COMPTOIR, x: 0 }, { ...COMPTOIR, x: 3 }], 0x6b4a2e, { surface: 'bois', obstacles: true })
  }))
  r.render(scene)
  expect(r.info().geometries).toBeGreaterThan(avant.geometries + 10)
  const suivi = { traverse: f => objets.forEach(o => o.traverse(f)) }
  const t = trackDisposals(suivi)
  p.clear()
  for (const o of objets) expect(o.parent, o.type).toBeNull()
  expect(r.info()).toEqual(avant)
  expect(t.leaks()).toEqual([])
  expect(t.freedTwice()).toEqual([])
}

describe('libération : clear() rend tout ce que les primitives ont créé', () => {
  it('immeuble, fenêtres, lampe, panneau, blocs', () => casLiberation(prims))
})

// ─── Témoins rejoués ─────────────────────────────────────────────────
// Chaque copie fautive de src/maps/geometries.js ou de src/maps/prims.js, exécutée telle quelle, fait rougir le cas
// qu'elle vise ; la copie neutre passe chaque cas. Une copie de prims.js reçoit la fusion d'une copie de geometries.js
// (neutre, ou fautive pour la garde de la liste vide).
describe('témoins rejoués', () => {
  const copieGeo = remplacement => moduleModifie('src/maps/geometries.js', remplacement, { THREE })
  const copiePrims = (remplacement, geo = copieGeo(['const ATTRIBUTS', 'const ATTRIBUTS'])) =>
    moduleModifie('src/maps/prims.js', remplacement, { THREE, scene, disposeObject, fusionnerGeometries: geo.fusionnerGeometries })
  const neutre = ['export function lampe(', 'export function lampe(']
  // [nom, () => le cas joué sur la copie fautive, () => le même sur la copie neutre]
  const surGeo = (nom, remplacement, cas) => [nom, () => cas(copieGeo(remplacement)), () => cas(copieGeo([remplacement[0], remplacement[0]]))]
  const surPrims = (nom, remplacement, cas) => [nom, () => cas(copiePrims(remplacement)), () => cas(copiePrims([remplacement[0], remplacement[0]]))]
  const sansGarde = ['if (!geos.length) return null', '']
  const TEMOINS = [
    surGeo('les index non décalés', ['index[k++] = g.index.array[i] + s', 'index[k++] = g.index.array[i]'], casFusion),
    surGeo('les index non décalés (pièce non indexée)', ['else for (let i = 0; i < n; i++) index[k++] = s + i', 'else for (let i = 0; i < n; i++) index[k++] = i'], casPieceNonIndexee),
    surGeo('la vérification des attributs retirée', ['if (noms.length !== ATTRIBUTS.length || !ATTRIBUTS.every(a => g.attributes[a]))', 'if (false)'], casAttributs),
    ['la fusion sans la garde de la liste vide (fusion, fenêtres, blocs)',
      () => { const geo = copieGeo(sansGarde); casListeVide(copiePrims(neutre, geo), geo) },
      () => { const geo = copieGeo([sansGarde[0], sansGarde[0]]); casListeVide(copiePrims(neutre, geo), geo) }],
    ['l\'import de mergeGeometries de la première version du plan',
      () => casDemarrage(f => readSource(f) + (/geometries\.js$/.test(f) ? '\nimport { mergeGeometries } from \'three/examples/jsm/utils/BufferGeometryUtils.js\'\n' : '')),
      () => casDemarrage()],
    ['l\'import de mergeGeometries sur plusieurs lignes, dans prims.js',
      () => casDemarrage(f => readSource(f) + (/prims\.js$/.test(f) ? '\nimport {\n  mergeGeometries,\n} from "three/examples/jsm/utils/BufferGeometryUtils.js"\n' : '')),
      () => casDemarrage()],
    surPrims('un immeuble qui délègue à building', ['export function immeuble(w, h, d, color, x, z, options = {}) {', 'export function immeuble(w, h, d, color, x, z, options = {}) {\n  return building(w, h, d, color, x, z)'], casImmeubleObjets),
    surPrims('les fenêtres à 2 cm de la façade (celles de building)', ['decalage = 0.05', 'decalage = 0.02'], casImmeubleFenetres),
    surPrims('les faces ignorées', ['for (const side of faces) for (let r = 0', 'for (const side of [1, -1]) for (let r = 0'], casFacesEtage),
    surPrims('le premier étage ignoré', ['const y0 = premierEtage', 'const y0 = 2.6'], casFacesEtage),
    surPrims('la façade trop basse acceptée', ['if (!(place >= PAS_MIN - 1e-9)) throw', 'if (false) throw'], casFacadeTropBasse),
    surPrims('les rangées de building, deux au moins, au pas minuscule', [
      'const rows = Math.min(Math.max(2, Math.floor((h - (premierEtage - 0.1)) / 2.6)), Math.floor(place / PAS_MIN + 1e-9))',
      'const rows = Math.max(2, Math.floor((h - (premierEtage - 0.1)) / 2.6))'], casRangees),
    surPrims('les linteaux collés au mur, quel que soit le décalage', ['const prof = Math.max(0.1, decalage + 0.05)', 'const prof = 0.1'], casLinteauxDecalage),
    surPrims('le tirage mêlé à la création des géométries', ['const tirage = trace.map(f => tirer(f))', 'const tirage = trace.map(f => { new THREE.BufferGeometry(); return tirer(f) })'], casMotif),
    surPrims('la lampe en décroissance 1', ['new THREE.PointLight(couleur, candelas, portee)', 'new THREE.PointLight(couleur, candelas, portee, 1)'], casLampe),
    surPrims('le panneau rendu solide', ['return add(traversable(m))', 'return add(solide(m))'], casPanneau),
    surPrims('la texture du panneau sans espace sRGB', ['t.colorSpace = THREE.SRGBColorSpace', ''], casPanneau),
    surPrims('le texte du panneau à taille fixe (les 64 px du plan pour 512 px de large, 128 pour 1 024)', ['taille = Math.min(taille, taille * largeurMax / g.measureText(texte).width)', 'taille = 128'], casTexte),
    surPrims('les obstacles des blocs ignorés', ['if (obstacles || (b.h >= 1.1', 'if ((b.h >= 1.1'], casBlocs),
    surPrims('les blocs sans la règle de box() par défaut', ['if (obstacles || (b.h >= 1.1 && b.y - b.h / 2 < 1.5))', 'if (obstacles)'], casBlocsParDefaut),
    surPrims('le plane d\'avant la tâche (x et z ignorés)', ['m.position.set(x, y, z)\n  m.receiveShadow = true\n  return add(solide(m, \'sol\'))', 'm.position.y = y\n  m.receiveShadow = true\n  return add(solide(m, \'sol\'))'], casPlane),
    surPrims('un maillage fusionné posé hors de la carte', ['return add(m)\n}', 'scene.add(m)\n  return m\n}'], casLiberation),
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
  it.each(TEMOINS)('%s : la copie neutre passe le cas', (_, __, neutreCas) => {
    neutreCas()
  })
  it('témoin des témoins : une copie qui plante ne compte pas comme rouge, son erreur remonte', () => {
    const plante = copieGeo(['const tampons = ', 'null.x; const tampons = '])
    expect(() => rouge(() => casFusion(plante))).toThrow(TypeError)
  })
})
