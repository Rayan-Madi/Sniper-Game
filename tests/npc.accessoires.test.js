import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import * as THREE from 'three'

// Les accessoires tenus sur un os (plan du sous-lot 3b, tâche 3b.10 ; contrat livré à 3c et à 3d) : la sacoche
// d'encaissement de Luc (M2 ; décision 10 de la spec du lot 3, première lecture : la fiche nomme « SACOCHE », le jeu la
// montre). Option accessoire du NPC, un nom d'ACCESSOIRES (src/npc.js : { os, decalage, repli, fabrique }) ;
// _addAccessoire(nom) pose l'objet sur l'os dont boneKey vaut le sien, l'échelle du monde compensée (une armature exportée
// de FBX met les os à 0,01), le décalage en mètres dans le repère de l'os ; sans modèle, sur le groupe du personnage de
// secours, à la hauteur de son repli. Ni ombre, ni tirage ; géométrie et matière propres au PNJ, libérées par dispose().
// 3c.8 y ajoute casque, registre et planchette ; 3d.11 un objet déjà construit (la casquette de Haas).
//
// Faux modèle Mixamo à armature (tests/gfx/fakeGltf.js, fakeCharacter({ armature: true }) : os et maillages sous un nœud
// à l'échelle 0,01, l'os Hips à 1 m, tourné comme le monde, le personnage regardant +Z, sa gauche en +X).
// Témoins (mutations de src/npc.js, journal de la tâche) : l'échelle de l'os non compensée (une sacoche de 2,2 mm) ; la
// sacoche posée sur le groupe du PNJ (elle ne suit plus l'os). Les autres (optionsDeCible qui ne transmet pas
// l'accessoire, la fiche qui nomme une sacoche sans accessoire, la fiche d'A7) : tests/campaign/apparitions.test.js,
// tests/campaign/fiche.test.js et tests/m2.ruelle.test.js.
vi.mock('../src/scene.js', async () => {
  const THREE = await import('three')
  return { scene: new THREE.Scene(), setLighting: () => {} }
})
vi.mock('three/examples/jsm/loaders/GLTFLoader.js', async () => {
  const { fakeCharacter } = await import('./gfx/fakeGltf.js')
  return { GLTFLoader: class { async loadAsync() { return fakeCharacter({ armature: true }) } } }
})

let scene, NPC, ACCESSOIRES, characters, boneKey, ACCESSOIRES_CONNUS
async function charger({ modeles = true } = {}) {
  vi.resetModules()
  ;({ scene } = await import('../src/scene.js'))
  characters = await import('../src/characters.js')
  ;({ NPC, ACCESSOIRES } = await import('../src/npc.js'))
  ;({ boneKey } = await import('../src/shot/hitzones.js'))
  ;({ ACCESSOIRES_CONNUS } = await import('../src/campaign/missions/index.js'))
  if (modeles) await characters.preloadCharacters()
  scene.clear()
}
beforeEach(() => { vi.spyOn(console, 'log').mockImplementation(() => {}) })
afterEach(() => { vi.restoreAllMocks() })

const BOUNDS = { minX: -10, maxX: 10, minZ: -10, maxZ: 10 }
// Luc au casting de sa mission (son modèle imposé, sans teinte), en (0 ; 0), regardant +Z
const luc = (extra = {}) => new NPC({ isTarget: true, color: 0xcc4422, x: 0, z: 0, bounds: BOUNDS, hideMarker: true,
  casting: { model: 'gangster_man_02', strict: true, teinte: 0xffffff }, ...extra })
const objets = npc => { const out = []; npc.mesh.traverse(o => out.push(o)); return out }
const sacocheDe = npc => objets(npc).filter(o => o.name === 'accessoire:sacoche')
const W = o => { o.updateWorldMatrix(true, true); return o }
function osDe(npc, nom) {
  let os = null
  npc.character.model.traverse(o => { if (!os && o.isBone && boneKey(o.name) === nom) os = o })
  return os
}

describe('la sacoche de Luc, sur l\'os Hips', () => {
  beforeEach(() => charger())

  it('un seul objet de plus, nommé accessoire:sacoche, fils de l\'os Hips', () => {
    const sans = objets(luc()).length
    const npc = luc({ accessoire: 'sacoche' })
    expect(objets(npc).length - sans).toBe(1)
    const [s] = sacocheDe(npc)
    expect(boneKey(s.parent.name)).toBe('Hips')
    expect(s.parent.isBone).toBe(true)
  })

  it('0,22 m de large dans le monde (±10 %), devant l\'os (0,10 à 0,22 m), à sa gauche (0,05 à 0,20 m), un peu plus bas (0 à 0,12 m)', () => {
    const npc = luc({ accessoire: 'sacoche' })
    const [s] = sacocheDe(npc)
    W(npc.mesh)
    const boite = new THREE.Box3().setFromObject(s)
    const taille = boite.getSize(new THREE.Vector3()), centre = boite.getCenter(new THREE.Vector3())
    const hanches = osDe(npc, 'Hips').getWorldPosition(new THREE.Vector3())
    expect(Math.abs(taille.x - 0.22) / 0.22, `largeur ${taille.x.toFixed(4)} m`).toBeLessThanOrEqual(0.1)
    const d = centre.clone().sub(hanches)
    expect(d.z, 'devant').toBeGreaterThanOrEqual(0.10)
    expect(d.z).toBeLessThanOrEqual(0.22)
    expect(d.x, 'à sa gauche').toBeGreaterThanOrEqual(0.05)
    expect(d.x).toBeLessThanOrEqual(0.20)
    expect(-d.y, 'plus bas').toBeGreaterThanOrEqual(0)
    expect(-d.y).toBeLessThanOrEqual(0.12)
  })

  it('l\'os déplacé de 10 cm : la sacoche le suit, à 1 mm près', () => {
    const npc = luc({ accessoire: 'sacoche' })
    const [s] = sacocheDe(npc)
    W(npc.mesh)
    const avant = s.getWorldPosition(new THREE.Vector3())
    const os = osDe(npc, 'Hips')
    os.position.x += 0.1 / os.parent.getWorldScale(new THREE.Vector3()).x   // 10 cm dans le monde
    W(npc.mesh)
    const apres = s.getWorldPosition(new THREE.Vector3())
    expect(Math.abs(apres.x - avant.x - 0.1), 'elle suit l\'os').toBeLessThanOrEqual(0.001)
    expect(Math.hypot(apres.y - avant.y, apres.z - avant.z)).toBeLessThanOrEqual(0.001)
  })

  // Aucun tirage du jeu : de plus qu'un PNJ sans accessoire, les seuls identifiants que three tire pour chaque objet qu'il
  // crée (quatre tirages par objet, MathUtils.generateUUID : comme le téléphone de 3b.5) : le maillage, sa géométrie et sa
  // matière, 12 tirages ; jamais un de plus.
  it('sans ombre ; aucun tirage du jeu, seulement les identifiants des trois objets three de la sacoche', () => {
    const npc = luc({ accessoire: 'sacoche' })
    const [s] = sacocheDe(npc)
    s.traverse(o => expect(o.castShadow).toBe(false))
    const crees = new Set()
    s.traverse(o => { crees.add(o); if (o.geometry) crees.add(o.geometry); if (o.material) crees.add(o.material) })
    expect(crees.size).toBe(3)
    const compte = extra => {
      const r = vi.spyOn(Math, 'random')
      try { luc(extra); return r.mock.calls.length } finally { r.mockRestore() }
    }
    expect(compte({ accessoire: 'sacoche' }) - compte({})).toBe(4 * crees.size)
  })

  it('dispose() libère sa géométrie et sa matière, sans fuite', async () => {
    const { trackDisposals } = await import('./gfx/fakeRenderer.js')
    const npc = luc({ accessoire: 'sacoche' })
    const [s] = sacocheDe(npc)
    const suivi = trackDisposals(s)
    expect(suivi.owned()).toBe(2)
    npc.dispose()
    expect(suivi.leaks()).toEqual([])
    expect(suivi.freedTwice()).toEqual([])
  })

  it('un accessoire inconnu : une erreur qui le nomme', () => {
    expect(() => luc({ accessoire: 'chapeau' })).toThrow(/chapeau/)
  })

  it('les noms d\'ACCESSOIRES sont ceux que les missions peuvent citer (ACCESSOIRES_CONNUS, index.js)', () => {
    expect(Object.keys(ACCESSOIRES).sort()).toEqual([...ACCESSOIRES_CONNUS].sort())
    expect(ACCESSOIRES_CONNUS).toContain('sacoche')
  })
})

describe('sans modèle : sur le personnage de secours', () => {
  beforeEach(() => charger({ modeles: false }))

  it('sur le groupe du PNJ, son centre à 0,92 m du sol (les hanches du repli, 0,95 m, moins les 0,03 m de son décalage), à 0,12 m de côté et 0,155 m devant', () => {
    const npc = luc({ accessoire: 'sacoche' })
    expect(npc.character).toBeFalsy()
    const [s] = sacocheDe(npc)
    expect(s.parent).toBe(npc.mesh)
    W(npc.mesh)
    const c = new THREE.Box3().setFromObject(s).getCenter(new THREE.Vector3())
    expect(Math.abs(c.y - 0.92)).toBeLessThanOrEqual(0.01)
    expect(c.x).toBeCloseTo(0.12, 6)
    expect(c.z).toBeCloseTo(0.155, 6)
  })
})
