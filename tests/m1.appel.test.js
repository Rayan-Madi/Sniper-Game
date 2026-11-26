import { describe, it, expect, vi, afterAll } from 'vitest'
import * as THREE from 'three'

// M1 : Markov au téléphone, son garde du corps (spec du lot 3, §2 « 3b », Tests 3b : « M1 : Markov tient le téléphone
// pendant l'appel, et le garde reste à 3 m ou moins de lui » ; §3 ligne M1 ; écart 15 de la spec, §2 « 3b » : le garde à
// 1,8 m de Markov dans l'allée, derrière ou devant lui, jamais dans un comptoir ; plan du sous-lot 3b, tâche 3b.8).
// La vraie carte de M1, la vraie mission (missionFor(1)), les PNJ montés par mountLevel de main.js exécuté tel quel
// (executer, tests/gfx/mainSource.js : creerRoutine, optionsDeCible, optionsDeGarde, optionsDeCivil, sur les obstacles
// de la carte), puis 120 s d'images de 1/60 s dans l'ordre de la boucle (chaque PNJ mis à jour), sous une graine :
// - à chaque image, le garde est à 1,0 m au moins et 3 m au plus de Markov, et hors des obstacles de la carte ;
// - pendant chaque appel (au moins un en 120 s ; passé le temps de la pose, APPEL.poseS), le téléphone de Markov est
//   visible, à 12 cm au plus de son oreille droite ; hors des appels (passé la pose qui redescend), rangé : invisible ;
// - Markov signale 'decroche' à l'image où chaque appel commence, et à elle seule (prendreEvenements).
//
// Faux modèles au squelette Mixamo complet (tests/shot/fakeMixamo.js), comme tests/npc.routines.test.js : le téléphone
// s'y mesure à l'oreille droite.
//
// Témoin : la mission de 3b.7 (Markov et son garde au hasard dans le marché, sans téléphone), rejouée ici : rouge sur
// les deux points (le garde s'éloigne à plus de 3 m ; aucun appel, aucun téléphone).
vi.mock('../src/scene.js', async () => {
  const THREE = await import('three')
  return { scene: new THREE.Scene(), setLighting: () => {}, camera: new THREE.PerspectiveCamera(), sun: new THREE.DirectionalLight() }
})
vi.mock('three/examples/jsm/loaders/GLTFLoader.js', async () => {
  const THREE = await import('three')
  const { fakeMixamo } = await import('./shot/fakeMixamo.js')
  const { PREFIXES_MAILLAGES } = await import('./gfx/fakeGltf.js')
  const prefixes = { gangster_man_01: 'mixamorig7', gangster_man_02: 'mixamorig12', mafia_boss: 'mixamorig',
    mafia_henchman: 'mixamorig', mafia_woman_01: 'mixamorig4', mafia_woman_02: 'mixamorig8', mafia_woman_03: 'mixamorig2' }
  return {
    GLTFLoader: class {
      async loadAsync(url) {
        const key = Object.keys(prefixes).find(k => url.includes(k))
        const g = fakeMixamo({ prefix: prefixes[key] })
        g.scene.traverse(o => { if (o.isSkinnedMesh) o.name = `${PREFIXES_MAILLAGES[key]}_Shirt` })
        g.animations.push(new THREE.AnimationClip('Run', 0.6, [
          new THREE.QuaternionKeyframeTrack(`${g.bones.Spine.name}.quaternion`, [0, 0.6], [0, 0, 0, 1, 0, 0, 0, 1])]))
        return g
      }
    },
  }
})

const { scene } = await import('../src/scene.js')
const characters = await import('../src/characters.js')
const { NPC, STATES } = await import('../src/npc.js')
const { MAP_BUILDERS, getObstacles, clearMap } = await import('../src/maps/index.js')
const { withSeed } = await import('../src/gfx/memtest.js')
const { missionFor, resoudreAncres, nombreDeCivils, castingDesCivils } = await import('../src/campaign/missions/index.js')
const { optionsDeCible, optionsDeGarde, optionsDeCivil, nombreDeGardes, libre, RAYON_PNJ } = await import('../src/campaign/apparitions.js')
const { creerRoutine } = await import('../src/campaign/routines.js')
const { APPEL } = await import('../src/shot/tuning.js')
const hz = await import('../src/shot/hitzones.js')
const { MAIN_SRC, executer } = await import('./gfx/mainSource.js')

// Les modèles chargés avant les montages, que la collecte du fichier fait (describe)
const journal = vi.spyOn(console, 'log').mockImplementation(() => {})
await characters.preloadCharacters()
afterAll(() => journal.mockRestore())

const DT = 1 / 60
const SECONDES = 120

// mountLevel exécuté tel quel : la vraie carte (MAP_BUILDERS), les vrais modules des apparitions et des routines ; le
// reste (écho, profil de caméra, lunette, cadenas, jeeps) en doublures. mission : celle que missionFor rend.
function monteur(mission) {
  return executer(['mountLevel'], {
    removeMoralLock: () => {}, applyQuality: () => {},
    currentMission: null, missionFor: () => mission,
    MAP_BUILDERS, currentMapInfo: null,
    applyCameraProfile: () => {}, camera: new THREE.PerspectiveCamera(), scene, sun: null,
    mountEcho: () => {}, currentAnchors: null, resoudreAncres,
    moralLockMesh: null, moralLockBox: null, moralLockLight: null,
    buildMoralLock: () => ({ mesh: null, box: null, light: null }),
    yaw: 0, pitch: 0, aimAngles: () => ({ yaw: 0, pitch: 0 }),
    setZoom: () => {}, setZero: () => {}, recoil: { reset() {} }, recoilOffset: null,
    mapGround: () => 0, NPC, STATES, npcs: [], targets: [], guards: [], civilians: [], nombreDeCivils, castingDesCivils,
    convoyCar: null, convoyTarget: null, makeJeep: () => new THREE.Group(),
    optionsDeCible, optionsDeGarde, optionsDeCivil, nombreDeGardes, getObstacles, creerRoutine,
  }, MAIN_SRC)
}

const W = o => { o.updateWorldMatrix(true, false); return o.getWorldPosition(new THREE.Vector3()) }
function os(npc, bare) {
  let found = null
  npc.character.model.traverse(o => { if (o.isBone && hz.boneKey(o.name) === bare) found = o })
  return found
}
// L'oreille droite : 7,5 cm à droite du pivot de la tête (-X du repère de la tête, la droite d'un Mixamo), 5 cm au-dessus
// (tests/npc.routines.test.js).
const oreilleDroite = tete => W(tete).add(new THREE.Vector3(-0.075, 0.05, 0).applyQuaternion(tete.getWorldQuaternion(new THREE.Quaternion())))

// La mission montée sous la graine, puis SECONDES s d'images. → une entrée par image : { t, phase (de la routine de
// Markov), visible, aLOreille (m), evenements (pris à Markov), garde (distance à Markov, m), libre (le garde hors des
// obstacles) }.
function jouer(mission, graine = 1001) {
  return withSeed(graine, () => {
    const s = monteur(mission)
    s.fns.mountLevel(1)
    const { targets: [markov], guards: [garde], npcs } = s.etat()
    const obstacles = getObstacles()
    const tete = os(markov, 'Head')
    const out = []
    try {
      for (let k = 1; k * DT <= SECONDES + 1e-9; k++) {
        for (const npc of npcs) npc.update(DT)
        const pm = markov.mesh.position, pg = garde.mesh.position
        out.push({
          t: k * DT, phase: markov.routine?.phase, visible: !!markov.telephone?.visible,
          aLOreille: markov.telephone ? W(markov.telephone).distanceTo(oreilleDroite(tete)) : Infinity,
          evenements: markov.prendreEvenements(),
          garde: Math.hypot(pg.x - pm.x, pg.z - pm.z), libre: libre(pg.x, pg.z, obstacles, RAYON_PNJ), pos: [pg.x, pg.z],
        })
      }
    } finally {
      for (const npc of npcs) npc.dispose()
      scene.clear()
      clearMap()
    }
    return out
  })
}

// Le garde du corps : à chaque image, de 1,0 à 3 m de Markov, hors des obstacles de la carte.
function casGarde(images) {
  const loin = images.filter(i => i.garde < 1.0 || i.garde > 3)
  expect(loin.slice(0, 3).map(i => `${i.t.toFixed(2)} s : ${i.garde.toFixed(2)} m`), 'garde hors de 1,0 à 3 m de Markov').toEqual([])
  const dans = images.filter(i => !i.libre)
  expect(dans.slice(0, 3).map(i => `${i.t.toFixed(2)} s : (${i.pos.map(v => v.toFixed(2)).join(' ; ')})`), 'garde dans un obstacle').toEqual([])
}

// Le téléphone : au moins un appel ; pendant chacun (passé APPEL.poseS), à l'oreille ; hors des appels (passé la pose
// qui redescend), rangé ; 'decroche' à l'image où chaque appel commence, et là seulement.
function casTelephone(images) {
  const debuts = images.filter((i, k) => i.phase === 'appel' && images[k - 1]?.phase !== 'appel').map(i => i.t)
  const fins = images.filter((i, k) => i.phase !== 'appel' && images[k - 1]?.phase === 'appel').map(i => i.t)
  expect(debuts.length, `au moins un appel en ${SECONDES} s`).toBeGreaterThanOrEqual(1)
  const marge = APPEL.poseS + 2 * DT
  const pres = (t, ts) => ts.some(t0 => t >= t0 && t < t0 + marge)
  const enAppel = images.filter(i => i.phase === 'appel' && !pres(i.t, debuts))
  const horsAppel = images.filter(i => i.phase !== 'appel' && !pres(i.t, fins))
  expect(enAppel.filter(i => !i.visible || i.aLOreille > 0.12).slice(0, 3).map(i => `${i.t.toFixed(2)} s : ${i.visible ? `${i.aLOreille.toFixed(2)} m` : 'caché'}`),
    'pendant l\'appel : le téléphone à l\'oreille droite').toEqual([])
  expect(horsAppel.filter(i => i.visible).slice(0, 3).map(i => `${i.t.toFixed(2)} s`), 'hors de l\'appel : rangé').toEqual([])
  const vus = images.flatMap(i => i.evenements.map(e => [e, +i.t.toFixed(4)]))
  expect(vus, '\'decroche\' au début de chaque appel').toEqual(debuts.map(t => ['decroche', +t.toFixed(4)]))
}

const rouge = f => {
  try { f() } catch (e) { if (e?.name === 'AssertionError') return true; throw e }
  return false
}

describe('M1 : Markov au téléphone, son garde du corps ne le quitte pas (120 s de jeu)', () => {
  const images = jouer(missionFor(1))

  it('le garde reste de 1,0 à 3 m de Markov à chaque image, jamais dans un obstacle de la carte', () => {
    casGarde(images)
  })

  it('pendant chaque appel, le téléphone à l\'oreille droite ; rangé hors des appels ; \'decroche\' au début de chaque appel', () => {
    casTelephone(images)
  })

  it('deux autres graines : les mêmes règles', () => {
    for (const graine of [1002, 1003]) {
      const autres = jouer(missionFor(1), graine)
      casGarde(autres)
      casTelephone(autres)
    }
  })

  // La mission de la tâche 3b.7 (src/campaign/missions/m1.js d'avant 3b.8) : Markov et son garde marchent au hasard dans
  // le marché, sans routine ni téléphone
  it('témoin : la mission de 3b.7 (Markov et son garde au hasard dans le marché) : rouge sur les deux points', () => {
    const m = missionFor(1)
    const d37 = { ...m, casting: { ...m.casting,
      cibles: [{ modele: 'gangster_man_01', femme: false, prenom: 'Markov', zone: 'marche' }],
      gardes: { nombre: 1, entrees: [{ zone: 'marche' }] } } }
    const avant = jouer(d37)
    expect(rouge(() => casGarde(avant)), 'le garde à 3 m ou moins').toBe(true)
    expect(rouge(() => casTelephone(avant)), 'le téléphone pendant l\'appel').toBe(true)
  })
})
