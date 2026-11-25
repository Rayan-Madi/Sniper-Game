import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest'
import * as THREE from 'three'

// L'accroche unique des routines dans le PNJ (plan du sous-lot 3b, tâche 3b.6 ; contrat livré à 3c et à 3d). Option
// routine du NPC (l'objet de creerRoutine, src/campaign/routines.js) : en tête de NPC.update, hors réaction, alerte et
// fuite, elle pose la place, le cap, l'état, le clip et le téléphone du PNJ, sans changement d'état au hasard ni marche
// libre ; npc.routine, routineType, vitesseRoutine, suspendreRoutine() ; npc.evenements et prendreEvenements() (les
// événements de la routine, 'decroche') ; decrocher() et raccrocher() (le téléphone sorti ou rangé, la pose du bras menée
// en APPEL.poseS ; raccrocher lève un PNJ assis et rend lockState nul). La fuite suspend la routine ; après une réaction,
// elle reprend.
//
// Faux modèle Mixamo au squelette complet (tests/shot/fakeMixamo.js), comme tests/npc.telephone.test.js : le téléphone
// s'y mesure à l'oreille droite.
//
// Témoins, rejoués ici : le suiveur sans le choix de la place la plus proche (la place derrière seulement : au demi-tour
// du meneur, il passe au travers de lui) ; un PNJ sans routine (la marche au hasard d'avant) s'éloigne de son meneur ; le
// téléphone toujours à l'oreille (l'ancien onPhone : un PNJ créé telephone: true, sans routine). Les autres témoins
// (accroche sans décrocher ni raccrocher, raccrocher sans lever ni lockState, fuite sans suspendre la routine, changement
// d'état au hasard après une réaction, accroche sans l'exclusion de l'alerte) ont été vus rouges sur des mutations de
// src/npc.js, remises ensuite (rapport de la tâche).
vi.mock('../src/scene.js', async () => {
  const THREE = await import('three')
  return { scene: new THREE.Scene(), setLighting: () => {} }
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
        // Chaque clip mène le bras droit à chaque image (un balancement de 3°), comme les clips Mixamo : la pose du
        // téléphone se pose par-dessus (tests/npc.telephone.test.js)
        const balance = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.06, 0, 0)).toArray()
        for (const clip of g.animations) for (const k of ['RightArm', 'RightForeArm', 'RightHand']) {
          const d = clip.duration
          clip.tracks.push(new THREE.QuaternionKeyframeTrack(`${g.bones[k].name}.quaternion`, [0, d / 2, d], [0, 0, 0, 1, ...balance, 0, 0, 0, 1]))
        }
        return g
      }
    },
  }
})

const { scene } = await import('../src/scene.js')
const characters = await import('../src/characters.js')
const { NPC, STATES } = await import('../src/npc.js')
const ROUTINES = await import('../src/campaign/routines.js')
const { APPEL, SUIVEUR } = await import('../src/shot/tuning.js')
const hz = await import('../src/shot/hitzones.js')
const { withSeed } = await import('../src/gfx/memtest.js')
const { moduleModifie } = await import('./campaign/moduleModifie.js')

beforeAll(async () => {
  vi.spyOn(console, 'log').mockImplementation(() => {})
  await characters.preloadCharacters()
})
afterEach(() => { scene.clear() })

const DT = 1 / 60
const BOUNDS = { minX: -40, maxX: 40, minZ: -40, maxZ: 40 }
// PNJ posé en (x ; z), taille d'ajustement sans variation (Math.random à 0,5 pendant sa création).
function pnj(extra = {}) {
  const r = vi.spyOn(Math, 'random').mockReturnValue(0.5)
  try {
    return new NPC({ isTarget: true, color: 0xcc4422, x: 0, z: 0, bounds: BOUNDS, hideMarker: true, allure: { cibles: 0.4, gardes: 0.4 }, ...extra })
  } finally { r.mockRestore() }
}
const run = (npc, seconds) => { for (let s = 0; s < seconds - 1e-9; s += DT) npc.update(DT) }
function os(npc, bare) {
  let found = null
  npc.character.model.traverse(o => { if (o.isBone && hz.boneKey(o.name) === bare) found = o })
  return found
}
const W = o => { o.updateWorldMatrix(true, false); return o.getWorldPosition(new THREE.Vector3()) }
const oreilleDroite = npc => {
  const tete = os(npc, 'Head')
  return W(tete).add(new THREE.Vector3(-0.075, 0.05, 0).applyQuaternion(tete.getWorldQuaternion(new THREE.Quaternion())))
}
const rouge = f => {
  try { f() } catch (e) { if (e?.name === 'AssertionError') return true; throw e }
  return false
}

// ─── Le suiveur derrière un meneur qui fait demi-tour ───────────────
// Le meneur, posé par le test à chaque image : le long de X à 0,4 m/s (état walk), demi-tour toutes les 8 s, arrêté 3 s
// (état idle) de 16 à 19 s, pendant 60 s. Le suiveur, 1,8 m derrière lui (décalage [0, -1.8]) ou devant quand il a fait
// demi-tour (la place la plus proche).
function poseDuMeneur(meneur, t) {
  let x = 0, sens = 1, etat = STATES.WALK
  // intégration exacte du script : segments de 8 s, sauf l'arrêt
  const segments = []
  for (let t0 = 0, k = 0; t0 < 70; k++) {
    if (t0 === 16) { segments.push({ t0, t1: 19, v: 0 }); t0 = 19; continue }
    segments.push({ t0, t1: t0 + 8, v: k % 2 === 0 ? 0.4 : -0.4 }); t0 += 8
  }
  for (const s of segments) {
    if (t <= s.t0) break
    const d = Math.min(t, s.t1) - s.t0
    x += s.v * d
    if (s.v !== 0) sens = Math.sign(s.v)
    etat = t <= s.t1 ? (s.v === 0 ? STATES.IDLE : STATES.WALK) : etat
  }
  meneur.mesh.position.x = x
  meneur.mesh.position.z = 0
  meneur.mesh.rotation.y = sens > 0 ? Math.PI / 2 : -Math.PI / 2
  meneur.state = etat
}
// 60 s de suite, une image à la fois : le meneur posé, puis le suiveur mis à jour (l'ordre de la boucle du jeu, la cible
// avant ses suiveurs). → les distances, et ce qui a été relevé vers la fin de l'arrêt (18,9 s).
function suite(meneur, suiveur, secondes = 60) {
  const distances = []
  let finArret = null
  for (let k = 1; k * DT <= secondes + 1e-9; k++) {
    poseDuMeneur(meneur, k * DT)
    suiveur.update(DT)
    const d = Math.hypot(suiveur.mesh.position.x - meneur.mesh.position.x, suiveur.mesh.position.z - meneur.mesh.position.z)
    distances.push({ t: k * DT, d })
    if (Math.abs(k * DT - 18.9) < DT / 2) {
      const place = ROUTINES.placeLaPlusProche(meneur, [0, -1.8], suiveur.mesh.position)
      finArret = { ecart: Math.hypot(place.x - suiveur.mesh.position.x, place.z - suiveur.mesh.position.z),
        cap: suiveur.mesh.rotation.y, capMeneur: meneur.mesh.rotation.y, etat: suiveur.state }
    }
  }
  return { distances, finArret }
}
function suiveurDe(meneur, R = ROUTINES) {
  const routine = R.suiveur({ meneur, decalage: [0, -1.8], reglages: SUIVEUR, vitesseMS: 0.3 })
  return pnj({ x: routine.point0[0], z: routine.point0[1], cap: routine.cap0(), routine })
}
// La distance des deux reste entre 1,0 et 2,6 m à chaque image ; à la fin de l'arrêt du meneur, le suiveur est à 0,1 m au
// plus de sa place, tourné comme lui, à l'arrêt.
function casSuiveur(meneur, suiveur) {
  const { distances, finArret } = suite(meneur, suiveur)
  const hors = distances.filter(({ d }) => d < 1.0 || d > 2.6)
  expect(hors.slice(0, 3).map(({ t, d }) => `${t.toFixed(2)} s : ${d.toFixed(2)} m`), 'distance au meneur hors de 1,0 à 2,6 m').toEqual([])
  expect(finArret.ecart, 'le meneur arrêté : à sa place').toBeLessThanOrEqual(0.1)
  expect(finArret.cap, 'tourné comme lui').toBeCloseTo(finArret.capMeneur, 6)
  expect(finArret.etat).toBe(STATES.IDLE)
}

describe('le suiveur (routine suiveur) : 60 s derrière un meneur qui fait demi-tour', () => {
  it('jamais à moins de 1,0 m ni à plus de 2,6 m de lui ; à l\'arrêt du meneur, à sa place et tourné comme lui', () => {
    const meneur = pnj()
    poseDuMeneur(meneur, 0)
    const suiveur = suiveurDe(meneur)
    expect(suiveur.routine.type).toBe('suiveur')
    expect([suiveur.mesh.position.x, suiveur.mesh.position.z].map(v => +v.toFixed(9) + 0), 'à sa place dès le départ').toEqual([-1.8, 0])
    casSuiveur(meneur, suiveur)
  })

  it('en marche, il marche (état walk, clip Walk), au pas de la routine (vitesseRoutine) ; aucun événement', () => {
    const meneur = pnj()
    poseDuMeneur(meneur, 0)
    const suiveur = suiveurDe(meneur)
    for (let k = 1; k <= 120; k++) { poseDuMeneur(meneur, k * DT); suiveur.update(DT) }
    expect(suiveur.state).toBe(STATES.WALK)
    expect(suiveur.vitesseRoutine).toBeCloseTo(0.4, 2)
    expect(suiveur.character.actions.Walk.getEffectiveWeight()).toBe(1)
    expect(suiveur.prendreEvenements()).toEqual([])
  })

  it('témoin : sans le choix de la place la plus proche (la place derrière seulement), il traverse son meneur au demi-tour', () => {
    const derriere = moduleModifie('src/campaign/routines.js', ['const place = placeLaPlusProche(meneur, decalage, pos)',
      'const place = pointDuSuiveur({ x: meneur.mesh.position.x, z: meneur.mesh.position.z, cap: meneur.mesh.rotation.y }, decalage)'],
    { APPEL, SUIVEUR })
    const meneur = pnj()
    poseDuMeneur(meneur, 0)
    expect(rouge(() => casSuiveur(meneur, suiveurDe(meneur, derriere)))).toBe(true)
  })

  it('témoin : un PNJ sans routine (la marche au hasard d\'avant) s\'éloigne à plus de 3 m', () => {
    withSeed(1006, () => {
      const meneur = pnj()
      poseDuMeneur(meneur, 0)
      const seul = new NPC({ isTarget: true, color: 0xcc4422, x: -1.8, z: 0, bounds: BOUNDS, hideMarker: true, allure: { cibles: 0.4 } })
      const { distances } = suite(meneur, seul)
      expect(Math.max(...distances.map(({ d }) => d))).toBeGreaterThan(3)
    })
  })
})

// ─── L'appel : le téléphone sorti pendant l'appel seulement ─────────
// Le PNJ à routine d'appel (creerAppel, hasard scripté à 0,5 : les instants de tests/campaign/routines.test.js), créé
// telephone: 'poche' comme mountLevel le monte, mené 45 s : deux appels, de 6,875 à 26,875 s et dès 42,25 s.
const ALLEE = { minX: -1.6, maxX: 8.4, minZ: -1.1, maxZ: -0.9 }
const appel = () => ROUTINES.creerAppel({ random: () => 0.5, reglages: APPEL, zone: ALLEE, point: [2, -1], vitesseMS: 0.4 })
// → une entrée par image : { t, phase, visible, aLOreille (m), evenements }
function suivreAppel(npc, secondes = 45, phase = () => npc.routine?.phase) {
  const out = []
  for (let k = 1; k * DT <= secondes + 1e-9; k++) {
    npc.update(DT)
    out.push({ t: k * DT, phase: phase(k * DT), visible: !!npc.telephone?.visible,
      aLOreille: npc.telephone ? W(npc.telephone).distanceTo(oreilleDroite(npc)) : Infinity, evenements: npc.prendreEvenements() })
  }
  return out
}
// Pendant l'appel (passé le temps de la pose, APPEL.poseS), le téléphone visible à 12 cm au plus de l'oreille droite ;
// hors de l'appel (passé le temps de la pose qui redescend), rangé : invisible.
function casAppel(images) {
  const debuts = images.filter((i, k) => i.phase === 'appel' && images[k - 1]?.phase !== 'appel').map(i => i.t)
  const fins = images.filter((i, k) => i.phase !== 'appel' && images[k - 1]?.phase === 'appel').map(i => i.t)
  expect(debuts.length, 'deux appels en 45 s').toBe(2)
  const marge = APPEL.poseS + 2 * DT
  const pres = (t, ts) => ts.some(t0 => t >= t0 && t < t0 + marge)
  const enAppel = images.filter(i => i.phase === 'appel' && !pres(i.t, debuts))
  const horsAppel = images.filter(i => i.phase !== 'appel' && !pres(i.t, fins))
  expect(enAppel.filter(i => !i.visible || i.aLOreille > 0.12).slice(0, 3).map(i => `${i.t.toFixed(2)} s : ${i.visible ? `${i.aLOreille.toFixed(2)} m` : 'caché'}`),
    'pendant l\'appel : à l\'oreille').toEqual([])
  expect(horsAppel.filter(i => i.visible).slice(0, 3).map(i => `${i.t.toFixed(2)} s`), 'hors de l\'appel : rangé').toEqual([])
}

describe('l\'appel (routine appel) : le téléphone sorti pendant l\'appel seulement', () => {
  it('à l\'oreille droite pendant chaque appel, rangé ailleurs ; \'decroche\' une fois par appel, puis plus rien', () => {
    const npc = pnj({ x: -1, z: -1, telephone: 'poche', routine: appel() })
    expect([npc.routine.type, npc.routineType]).toEqual(['appel', 'appel'])
    const images = suivreAppel(npc)
    casAppel(images)
    const vus = images.flatMap(i => i.evenements.map(e => [e, i.t]))
    const debuts = images.filter((i, k) => i.phase === 'appel' && images[k - 1]?.phase !== 'appel').map(i => i.t)
    expect(vus).toEqual(debuts.map(t => ['decroche', t]))
    expect(npc.prendreEvenements(), 'pris : il n\'en reste aucun').toEqual([])
  })

  it('l\'écran allumé pendant l\'appel, éteint une fois raccroché ; en marche, Walk', () => {
    const npc = pnj({ x: -1, z: -1, telephone: 'poche', routine: appel() })
    run(npc, 10)
    expect([npc.routine.phase, npc.telephone.userData.halo.visible]).toEqual(['appel', true])
    run(npc, 20)
    expect([npc.routine.phase, npc.telephone.visible, npc.telephone.userData.halo.visible]).toEqual(['marche', false, false])
  })

  it('témoin : le téléphone toujours à l\'oreille (l\'ancien onPhone, un PNJ créé telephone: true sans routine)', () => {
    const horloge = appel()   // les phases de l'appel, menées à part, pour savoir quand il téléphone
    const pos = { x: -1, z: -1 }
    const toujours = pnj({ x: -1, z: -1, telephone: true, lockState: 'phone' })
    const images = suivreAppel(toujours, 45, () => { const r = horloge.pas(DT, pos); pos.x = r.x; return horloge.phase })
    expect(rouge(() => casAppel(images))).toBe(true)
  })
})

// ─── Décrocher, raccrocher ──────────────────────────────────────────
describe('decrocher() et raccrocher()', () => {
  it('decrocher() : le téléphone sorti, l\'écran allumé, la pose menée à 1 en APPEL.poseS (ni d\'un coup, ni après)', () => {
    const npc = pnj({ telephone: 'poche' })
    run(npc, 0.5)
    npc.decrocher()
    expect([npc.telephone.visible, npc.telephone.userData.halo.visible]).toEqual([true, true])
    run(npc, APPEL.poseS / 2)
    expect(npc.poidsTelephone).toBeGreaterThan(0.2)
    expect(npc.poidsTelephone).toBeLessThan(0.8)
    run(npc, APPEL.poseS / 2 + DT)
    expect(npc.poidsTelephone).toBe(1)
    expect(W(npc.telephone).distanceTo(oreilleDroite(npc))).toBeLessThanOrEqual(0.12)
  })

  it('decrocher() sur un PNJ sans téléphone : il en prend un (sous la main droite) et le porte à l\'oreille', () => {
    const npc = pnj()
    npc.decrocher()
    run(npc, APPEL.poseS + 0.1)
    expect(hz.boneKey(npc.telephone.parent?.name)).toBe('RightHand')
    expect(W(npc.telephone).distanceTo(oreilleDroite(npc))).toBeLessThanOrEqual(0.12)
  })

  it('raccrocher() : l\'écran éteint, la pose redescend en APPEL.poseS, puis le téléphone rangé', () => {
    const npc = pnj({ telephone: true, lockState: 'phone' })
    run(npc, 0.5)
    npc.raccrocher()
    expect([npc.telephone.visible, npc.telephone.userData.halo.visible], 'encore en main, éteint').toEqual([true, false])
    run(npc, APPEL.poseS + 2 * DT)
    expect([npc.telephone.visible, npc.poidsTelephone]).toEqual([false, 0])
  })

  // Le commanditaire de M6 (3b.14) : assis au téléphone, verrouillé dans l'état phone ; il raccroche, se lève devant son
  // assise et peut marcher ensuite.
  it('raccrocher() d\'un PNJ assis à lockState \'phone\' : il se lève devant l\'assise, lockState nul, il peut marcher', () => {
    const npc = pnj({ telephone: true, assise: 0.2, standUp: [0, 1.2], lockState: 'phone', cap: 0, groundY: 0 })
    run(npc, 1)
    expect(npc.mesh.position.toArray()).toEqual([0, 0.2, 0])
    npc.raccrocher()
    expect(npc.lockState).toBe(null)
    run(npc, 0.4)
    expect(npc.mesh.position.y, 'debout, sur le sol').toBe(0)
    expect(npc.mesh.position.z, 'levé devant son assise').toBeCloseTo(1.2, 2)
    expect(npc.assis).toBe(false)
    expect(npc.state, 'plus au téléphone').not.toBe(STATES.PHONE)
    // il peut marcher : son prochain changement d'état, au hasard, le met en marche (tirage sous 0,40)
    const r = vi.spyOn(Math, 'random').mockReturnValue(0.1)
    try { run(npc, 8) } finally { r.mockRestore() }
    expect(npc.state).toBe(STATES.WALK)
    expect(Math.hypot(npc.mesh.position.x, npc.mesh.position.z - 1.2), 'il a marché').toBeGreaterThan(0.5)
  })
})

// ─── Fuite et réaction ──────────────────────────────────────────────
describe('la fuite suspend la routine ; après une réaction, elle reprend', () => {
  it('flee() : routine nulle (son type gardé), téléphone lâché, la course part', () => {
    const npc = pnj({ x: -1, z: -1, telephone: 'poche', routine: appel() })
    run(npc, 10)
    expect(npc.routine.phase).toBe('appel')
    npc.flee(new THREE.Vector3(5, 1, 5))
    expect([npc.routine, npc.routineType, npc.state]).toEqual([null, 'appel', STATES.FLEE])
    expect(npc.telephone.userData.halo.visible, 'l\'appel coupé').toBe(false)
    const avant = npc.mesh.position.clone()
    run(npc, 1)
    expect(npc.telephone.visible, 'lâché au bout du fondu').toBe(false)
    expect(npc.mesh.position.distanceTo(avant), 'il court').toBeGreaterThan(2)
    expect(npc.character.actions.Run.getEffectiveWeight()).toBe(1)
  })

  it('react() : figé 3 s (il ne suit plus), puis la routine reprend', () => {
    const meneur = pnj()
    poseDuMeneur(meneur, 0)
    const suiveur = suiveurDe(meneur)
    const routine = suiveur.routine
    for (let k = 1; k <= 60; k++) { poseDuMeneur(meneur, k * DT); suiveur.update(DT) }
    suiveur.react(new THREE.Vector3(0, 1, 10))
    const fige = suiveur.mesh.position.clone()
    for (let k = 61; k <= 60 + 170; k++) { poseDuMeneur(meneur, k * DT); suiveur.update(DT) }
    expect([suiveur.state, suiveur.mesh.position.distanceTo(fige)], 'figé pendant la réaction').toEqual([STATES.REACT, 0])
    // la réaction finie (4 s), il rattrape sa place (1,2 m de retard, 0,6 m/s au plus contre 0,4) avant la fin de l'aller
    // ou, le meneur ayant fait demi-tour à 8 s, à sa place devant lui
    for (let k = 231; k <= 720; k++) { poseDuMeneur(meneur, k * DT); suiveur.update(DT) }
    expect(suiveur.routine, 'la même routine').toBe(routine)
    expect(suiveur.state).toBe(STATES.WALK)
    const place = ROUTINES.placeLaPlusProche(meneur, [0, -1.8], suiveur.mesh.position)
    expect(Math.hypot(place.x - suiveur.mesh.position.x, place.z - suiveur.mesh.position.z), 'il a rattrapé sa place').toBeLessThanOrEqual(0.1)
  })

  // Le garde du corps suiveur de M1 (3b.8) reçoit alertReact(camera.position) (main.js, l'alerte des gardes) : figé,
  // tourné vers la caméra, il ne suit plus son meneur pendant l'alerte, puis la même routine le reprend, sans tirage.
  it('alertReact() : figé 4 s, tourné vers la caméra, en alerte (il ne suit plus), puis la même routine reprend sans tirage', () => {
    const meneur = pnj()
    poseDuMeneur(meneur, 0)
    const suiveur = suiveurDe(meneur)
    const routine = suiveur.routine
    for (let k = 1; k <= 60; k++) { poseDuMeneur(meneur, k * DT); suiveur.update(DT) }
    const camera = new THREE.Vector3(6, 4, 12)
    const r = vi.spyOn(Math, 'random')
    try {
      suiveur.alertReact(camera)
      const fige = suiveur.mesh.position.clone()
      const capCamera = Math.atan2(camera.x - fige.x, camera.z - fige.z)
      // 3,95 s d'alerte (l'alerte dure 4 s) : à chaque image, en alerte, à sa place, tourné vers la caméra
      const ecarts = []
      for (let k = 61; k <= 60 + 237; k++) {
        poseDuMeneur(meneur, k * DT); suiveur.update(DT)
        const bouge = suiveur.mesh.position.distanceTo(fige), cap = suiveur.mesh.rotation.y
        if (suiveur.state !== STATES.ALERT || bouge > 0 || Math.abs(cap - capCamera) > 1e-9) {
          ecarts.push(`${((k - 60) * DT).toFixed(2)} s : ${suiveur.state}, ${bouge.toFixed(2)} m, cap ${cap.toFixed(2)} (caméra ${capCamera.toFixed(2)})`)
        }
      }
      expect(ecarts.slice(0, 3), 'pendant l\'alerte : figé, tourné vers la caméra').toEqual([])
      // l'alerte finie, il rattrape sa place (1,6 m de retard, 0,6 m/s au plus contre 0,4) ou, le meneur ayant fait
      // demi-tour à 8 s, sa place devant lui ; à 12 s, il y marche
      for (let k = 298; k <= 720; k++) { poseDuMeneur(meneur, k * DT); suiveur.update(DT) }
      expect(suiveur.routine, 'la même routine').toBe(routine)
      expect(suiveur.state).toBe(STATES.WALK)
      const place = ROUTINES.placeLaPlusProche(meneur, [0, -1.8], suiveur.mesh.position)
      expect(Math.hypot(place.x - suiveur.mesh.position.x, place.z - suiveur.mesh.position.z), 'il a rattrapé sa place').toBeLessThanOrEqual(0.1)
      expect(r.mock.calls.length, 'aucun tirage, de l\'alerte à la reprise').toBe(0)
    } finally { r.mockRestore() }
  })

  it('suspendreRoutine() : le PNJ reprend le comportement d\'avant (marche au hasard dans sa zone), son type gardé', () => {
    const npc = pnj({ x: -1, z: -1, telephone: 'poche', routine: appel() })
    run(npc, 1)
    npc.suspendreRoutine()
    expect([npc.routine, npc.routineType]).toEqual([null, 'appel'])
    const r = vi.spyOn(Math, 'random').mockReturnValue(0.1)
    try { run(npc, 10) } finally { r.mockRestore() }
    expect(npc.state).toBe(STATES.WALK)
    expect(Math.abs(npc.mesh.position.z + 1), 'il a quitté l\'allée (une marche au hasard, plus le long de X)').toBeGreaterThan(0.5)
  })
})

// ─── Aucun tirage ────────────────────────────────────────────────────
// Après sa construction, un PNJ mené par une routine ne tire aucun Math.random : ni changement d'état au hasard pendant
// la routine, ni au bout d'une réaction (la routine reprend sans tirage). Seule l'appel tire, par son propre hasard (celui
// que mountLevel lui donne).
describe('après la construction, une routine ne tire aucun Math.random', () => {
  it('un suiveur et un PNJ à l\'appel, 60 s, réaction comprise : aucun tirage', () => {
    const meneur = pnj()
    poseDuMeneur(meneur, 0)
    const suiveur = suiveurDe(meneur)
    const tel = pnj({ x: -1, z: -1, telephone: 'poche', routine: appel() })
    const r = vi.spyOn(Math, 'random')
    try {
      for (let k = 1; k <= 3600; k++) {
        poseDuMeneur(meneur, k * DT)
        if (k === 600) { suiveur.react(new THREE.Vector3(0, 1, 10)); tel.react(new THREE.Vector3(0, 1, 10)) }
        suiveur.update(DT); tel.update(DT)
      }
      expect(r.mock.calls.length).toBe(0)
    } finally { r.mockRestore() }
  })
})
