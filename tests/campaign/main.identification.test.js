import { describe, it, expect, vi, beforeAll, afterAll, afterEach } from 'vitest'
import * as THREE from 'three'
import { MAIN_SRC, executer } from '../gfx/mainSource.js'

// Identification sans marqueur (spec du lot 3, §2 e et tests 3a : « Aucun marqueur de M2 à M6 », « Ombre « civil » pour
// les cibles de M2 à M6 en Moyen » ; plan du lot 3a, tâche A7 ; décision de Rayan du 7 octobre 2026, REPRISE.md :
// marqueurs gardés en M1, le tutoriel, retirés à partir de M2). mountLevel de main.js est exécuté tel quel (executer,
// tests/gfx/mainSource.js), avec le vrai NPC, le vrai casting, les vraies missions et les ancres des vraies cartes :
// - M1 garde le marqueur rouge au-dessus de Markov, et son ombre de cible ;
// - de M2 à M6, aucune cible n'a de marqueur ; en Moyen (et en Auto, qui rend comme Moyen), seules les cibles et les
//   gardes projettent une ombre (npcCastsShadow, src/gfx/quality.js) : une cible qui en projetterait une se
//   distinguerait des civils, d'où l'ombre des civils pour elles (quality.js ; rapport M2 du lot 3).
//
// Témoin : sur les missions d'avant la tâche (commit fcb5151), les cibles de M2 à M5 ont leur marqueur et l'ombre des
// cibles (vus rouges). Plus bas, le câblage de mountLevel retiré du main.js d'aujourd'hui fait aussi rougir.
// Depuis la tâche 3b.4 du lot 3, mountLevel crée ses PNJ par les options de src/campaign/apparitions.js, qui entrent
// dans la portée avec getObstacles (les vrais modules, les assertions inchangées) ; le marqueur et le rôle d'ombre des
// cibles y sont passés (commun.marqueurs, la mission étant m.marqueurs dans mountLevel) : leurs témoins retirent la
// pièce d'une copie d'apparitions.js exécutée telle quelle (tests/campaign/moduleModifie.js), à la place du vrai module.
// Témoin de l'adaptation : la portée d'avant la tâche sur le main.js de la tâche, vue rouge (ReferenceError).
// Depuis la tâche 3b.6, creerRoutine (src/campaign/routines.js) entre aussi dans la portée, le vrai module : mountLevel
// crée la routine de chaque cible qui en a une avant elle (le téléphone du commanditaire de M6). Témoin : la portée de
// 3b.5 sur le main.js de 3b.6, vue rouge sur M6 (ReferenceError: creerRoutine is not defined).
// Depuis la tâche 3b.12, M6 est une fête à rôles fixes : invitesDeLaFete et optionsDInvite (src/campaign/party.js), les
// vrais modules, entrent dans la portée avec placeCibleDev (nulle) et feteMontee ; en M6, 23 invités à l'ombre des
// civils, aucun garde. Témoin : le main.js et la mission de 3b.11 (24 civils, 2 gardes), vus rouges.

vi.mock('../../src/scene.js', async () => {
  const THREE = await import('three')
  return { scene: new THREE.Scene(), setLighting: () => {} }
})
vi.mock('three/examples/jsm/loaders/GLTFLoader.js', async () => {
  const { fakeModel } = await import('../gfx/fakeGltf.js')
  return { GLTFLoader: class { async loadAsync(url) { return fakeModel(url) } } }
})

const { scene } = await import('../../src/scene.js')
const characters = await import('../../src/characters.js')
const { NPC, STATES, setNpcShadows, npcShadowMode } = await import('../../src/npc.js')
const { MAP_BUILDERS, clearMap, getObstacles } = await import('../../src/maps/index.js')
const { withSeed } = await import('../../src/gfx/memtest.js')
const { presetFor } = await import('../../src/gfx/quality.js')
const { MISSIONS, missionFor, resoudreAncres, nombreDeCivils, castingDesCivils } = await import('../../src/campaign/missions/index.js')
const APPARITIONS = await import('../../src/campaign/apparitions.js')
const { creerRoutine } = await import('../../src/campaign/routines.js')
const { invitesDeLaFete, optionsDInvite } = await import('../../src/campaign/party.js')
const { moduleModifie } = await import('./moduleModifie.js')

const CARTES = MAP_BUILDERS.map((build, i) => withSeed(1000 + i, build))
clearMap()

const MODE_D_AVANT = npcShadowMode()
beforeAll(async () => {
  vi.spyOn(console, 'log').mockImplementation(() => {})
  await characters.preloadCharacters()
})
afterAll(() => vi.restoreAllMocks())
afterEach(() => setNpcShadows(MODE_D_AVANT))

// mountLevel exécuté tel quel, dans une portée faite de doublures pour ce qui ne touche pas aux PNJ ; apparitions : le
// module des options des PNJ (le vrai, ou une copie fautive pour un témoin).
function monteur(source = MAIN_SRC, apparitions = APPARITIONS) {
  const { optionsDeCible, optionsDeGarde, optionsDeCivil, nombreDeGardes } = apparitions
  return executer(['mountLevel'], {
    removeMoralLock: () => {}, applyQuality: () => {},
    currentMission: null, missionFor,
    MAP_BUILDERS: CARTES.map(info => () => info), currentMapInfo: null,
    applyCameraProfile: () => {}, camera: new THREE.PerspectiveCamera(), scene, sun: null,
    mountEcho: () => {}, currentAnchors: null, resoudreAncres,
    moralLockMesh: null, moralLockBox: null, moralLockLight: null,
    buildMoralLock: () => ({ mesh: null, box: null, light: null }),
    yaw: 0, pitch: 0, aimAngles: () => ({ yaw: 0, pitch: 0 }),
    setZoom: () => {}, setZero: () => {}, recoil: { reset() {} }, recoilOffset: null,
    mapGround: () => 0, NPC, STATES, npcs: [], targets: [], guards: [], civilians: [], nombreDeCivils, castingDesCivils,
    convoyCar: null, convoyTarget: null, makeJeep: () => new THREE.Group(),
    optionsDeCible, optionsDeGarde, optionsDeCivil, nombreDeGardes, getObstacles, creerRoutine,
    invitesDeLaFete, optionsDInvite, placeCibleDev: null, feteMontee: null,
  }, source)
}

// Ce que montre un PNJ : son marqueur (cône et anneau), et s'il projette une ombre (tous ses maillages qui le peuvent).
const ombre = npc => {
  const porteurs = []
  npc.mesh.traverse(o => { if (o.isSkinnedMesh) porteurs.push(o) })
  if (!porteurs.length) throw new Error('PNJ sans maillage animé : modèle non chargé')
  const n = porteurs.filter(o => o.castShadow).length
  return n === 0 ? 'aucune' : n === porteurs.length ? 'portée' : 'partielle'
}
const vu = npc => ({ marqueur: !!(npc.mesh.userData.marker || npc.mesh.userData.ring), ombre: ombre(npc) })

// Un montage de la mission numero, ombres des personnages en Moyen ; relevé de ses PNJ, puis libérés.
function monter(numero, { source, apparitions } = {}) {
  setNpcShadows(presetFor('moyen', 1).npcShadows)
  const s = monteur(source, apparitions)
  s.poser({ npcs: [], targets: [], guards: [], civilians: [] })
  s.fns.mountLevel(numero)
  const { targets, guards, civilians, npcs } = s.etat()
  const out = { cibles: targets.map(vu), gardes: guards.map(vu), civils: civilians.map(vu) }
  for (const npc of npcs) npc.dispose()
  scene.clear()
  return out
}

describe('données : le marqueur rouge seulement en M1, le tutoriel', () => {
  it('marqueurs : M1 oui ; M2, M3, M4, M5 et M6 non', () => {
    expect(Object.fromEntries(MISSIONS.map(m => [m.numero, m.marqueurs]))).toEqual({ 1: true, 2: false, 3: false, 4: false, 5: false, 6: false })
  })
})

describe('au montage, en Moyen : le marqueur et l\'ombre de chaque cible', () => {
  it('Moyen : les cibles et les gardes projettent une ombre, pas les civils (la règle que les cibles de M2 à M6 suivent)', () => {
    expect(presetFor('moyen', 1).npcShadows).toBe('cibles-gardes')
    expect(presetFor('auto', 1).npcShadows).toBe('cibles-gardes')
  })

  it('M1 : Markov a son marqueur et l\'ombre des cibles, comme son garde', () => {
    const v = monter(1)
    expect(v.cibles).toEqual([{ marqueur: true, ombre: 'portée' }])
    expect(v.gardes.every(g => g.ombre === 'portée')).toBe(true)
  })

  for (const numero of [2, 3, 4, 5, 6]) {
    it(`M${numero} : aucune cible marquée, aucune ombre de cible : celle des civils`, () => {
      const v = monter(numero)
      expect(v.cibles).toHaveLength(missionFor(numero).casting.cibles.length)
      expect(v.cibles).toEqual(v.cibles.map(() => ({ marqueur: false, ombre: 'aucune' })))
      for (const c of v.civils) expect(c, 'un civil').toEqual({ marqueur: false, ombre: 'aucune' })
      if (numero === 6) expect([v.civils.length, v.gardes.length], 'la fête : 23 invités, aucun garde').toEqual([23, 0])
    })
  }
})

// Témoins du câblage : chaque pièce retirée fait rougir. Depuis la tâche 3b.4, ces pièces sont dans
// src/campaign/apparitions.js : remplace(…) les change dans une copie de ce module, exécutée telle quelle (la chaîne
// relue telle qu'apparitions.js l'écrit, une fois exactement, sinon « témoin impossible »), à la place du vrai.
describe('témoins du câblage de mountLevel', () => {
  const remplace = (avant, apres) => moduleModifie('src/campaign/apparitions.js', [avant, apres], { castingDesCivils })

  it('les cibles sans hideMarker : le marqueur revient en M2', () => {
    const v = monter(2, { apparitions: remplace('hideMarker: !commun.marqueurs,', '') })
    expect(v.cibles.map(c => c.marqueur)).toEqual([true, true])
  })

  it('les cibles au rôle d\'ombre des cibles : leur ombre les trahit en M4', () => {
    const v = monter(4, { apparitions: remplace("shadowRole: commun.marqueurs ? 'cible' : 'civil',", "shadowRole: 'cible',") })
    expect(v.cibles.map(c => c.ombre)).toEqual(['portée', 'portée', 'portée'])
  })

  // Le câblage de main.js lui-même : les marqueurs de la mission qui n'arrivent plus aux apparitions (commun) font
  // revenir le marqueur des cibles de M2.
  it('mountLevel qui ne passe pas les marqueurs de la mission aux apparitions : le marqueur revient en M2', () => {
    const avant = 'marqueurs: m.marqueurs'
    expect(MAIN_SRC.split(avant), `« ${avant} » absent de main.js, ou plusieurs fois : témoin impossible`).toHaveLength(2)
    const v = monter(2, { source: MAIN_SRC.replace(avant, () => 'marqueurs: true') })
    expect(v.cibles.map(c => c.marqueur)).toEqual([true, true])
  })
})
