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
        // Accroupi (la réaction, STATES.REACT : tâche 3b.10, la seconde chance des frères de M2)
        g.animations.push(new THREE.AnimationClip('Crouch', 1, [
          new THREE.QuaternionKeyframeTrack(`${g.bones.Spine.name}.quaternion`, [0, 1], [0, 0, 0, 1, 0, 0, 0, 1])]))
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

// ─── La fuite vers un point et la réaction à suite (tâche 3b.10) ───────
// La fuite vers un point (la ruelle de M2, la porte de M6) : fuirVers([x, z], vitesseMS) passe par tout ce que fait une
// fuite (_commencerFuite : lever devant l'assise, téléphone lâché, routine suspendue), lève le verrou d'état (lockState),
// court à vitesseMS (vitesseFuite ; sans elle, speed × 8 comme la fuite d'avant), en ligne droite, le cap repris vers le
// point à chaque image, sans le quart de tour de la fuite d'avant (règle « Lignes droites » : chaque carte garantit ses
// chemins libres, cheminsLibres), et s'arrête au point.
// La réaction à suite (la seconde chance des frères de M2, décision 13) : react(pos, { dureeS, puis }) le fige dureeS s,
// accroupi (STATES.REACT, clip Crouch), puis appelle puis une fois au lieu du retour au calme ; une réaction à suite
// remplace la réaction en cours, une réaction sans suite ne remplace pas une réaction à suite (il se tourne seulement).
// Témoins : le src/npc.js de 3b.9 (fuirVers sans vitesse ni levée du verrou, avec le quart de tour d'avant ; react à
// durée fixe de 3 s, sans suite), vu rouge ; les mutations de src/npc.js du rapport de la tâche (fuirVers sans
// _commencerFuite ; react qui remplace toujours la réaction en cours).
const { getObstacles, clearMap } = await import('../src/maps/index.js')

describe('fuirVers([x, z], vitesseMS) : vers le point, à sa vitesse, en ligne droite', () => {
  afterEach(() => clearMap())

  it('debout, à 2,5 m/s vers (10 ; 0) : x = 5 ± 0,05 en 2 s, le cap vers le point à chaque image ; arrivé, il s\'y arrête', () => {
    const npc = pnj()
    npc.fuirVers([10, 0], 2.5)
    const caps = []
    for (let k = 1; k <= 120; k++) {
      const p = npc.mesh.position.clone()
      npc.update(DT)
      const ecart = Math.abs(npc.mesh.rotation.y - Math.atan2(10 - p.x, 0 - p.z))
      if (ecart > 1e-9) caps.push(`${(k * DT).toFixed(2)} s : cap ${npc.mesh.rotation.y.toFixed(3)}`)
    }
    expect(caps.slice(0, 3), 'cap vers le point').toEqual([])
    expect(Math.abs(npc.mesh.position.x - 5), `x = ${npc.mesh.position.x.toFixed(3)} à 2 s`).toBeLessThanOrEqual(0.05)
    expect(npc.vitesseFuite).toBe(2.5)
    run(npc, 4)
    expect([npc.mesh.position.x, npc.mesh.position.z, npc.state]).toEqual([10, 0, STATES.FLEE])
  })

  it('sans vitesse : speed × 8, la vitesse de la fuite d\'avant (3,2 m/s à l\'allure de 0,4)', () => {
    const npc = pnj()
    npc.fuirVers([10, 0])
    run(npc, 1)
    expect(Math.abs(npc.mesh.position.x - 3.2)).toBeLessThanOrEqual(0.05)
  })

  // Un obstacle juste derrière le point (son bord élargi de 0,35 m à 5 cm du point) : la course ne le touche pas, mais le
  // quart de tour de la fuite d'avant, qui regarde quatre pas devant, le voit et dévie.
  it('sans détour : un obstacle juste derrière le point ne la fait pas dévier, elle y arrive droit', () => {
    getObstacles().push({ minX: 10.4, maxX: 11, minZ: -1, maxZ: 1 })
    const npc = pnj()
    npc.fuirVers([10, 0])
    const devie = []
    for (let k = 1; k <= 4 * 60; k++) {
      const p = npc.mesh.position.clone()
      npc.update(DT)
      if (npc.mesh.position.z !== 0 || (p.x < 10 && Math.abs(npc.mesh.rotation.y - Math.PI / 2) > 1e-9)) {
        devie.push(`${(k * DT).toFixed(2)} s : (${npc.mesh.position.x.toFixed(2)} ; ${npc.mesh.position.z.toFixed(2)}), cap ${npc.mesh.rotation.y.toFixed(2)}`)
      }
    }
    expect(devie.slice(0, 3)).toEqual([])
    expect([npc.mesh.position.x, npc.mesh.position.z]).toEqual([10, 0])
  })

  // Le commanditaire de M6 assis au téléphone, en (0 ; 0), regardant +Z, debout 1,2 m devant son assise
  it('assis au téléphone : il se lève devant l\'assise au fil du fondu, lâche le téléphone, perd son verrou, puis court à 2,5 m/s', () => {
    const npc = pnj({ assise: 0.2, telephone: true, standUp: [0, 1.2], lockState: STATES.PHONE, cap: 0, groundY: 0 })
    run(npc, 1)
    expect([npc.mesh.position.y, npc.poidsTelephone]).toEqual([0.2, 1])
    const depart = npc.mesh.position.clone()
    npc.fuirVers([-6, 3], 2.5)
    expect(npc.lockState, 'le verrou du téléphone levé').toBe(null)
    // 16 images (le fondu de 0,25 s, et une de plus) : les pas de course relevés, vers le point depuis la position d'avant
    // chaque image
    const course = new THREE.Vector3()
    for (let k = 0; k < 16; k++) {
      const p = npc.mesh.position
      course.add(new THREE.Vector3(-6 - p.x, 0, 3 - p.z).normalize().multiplyScalar(2.5 * DT))
      npc.update(DT)
    }
    const leve = npc.mesh.position.clone().sub(depart).sub(course)
    expect(npc.mesh.position.y, 'sur le sol').toBe(0)
    expect(npc.character.actions.Talk.getEffectiveWeight(), 'la pose assise quittée').toBe(0)
    expect(Math.hypot(leve.x, leve.z - 1.2), 'levé devant l\'assise, standUp à 2 cm près').toBeLessThanOrEqual(0.02)
    expect([npc.telephone.visible, npc.poidsTelephone], 'le téléphone lâché').toEqual([false, 0])
    const p0 = npc.mesh.position.clone()
    run(npc, 1)
    expect(Math.abs(npc.mesh.position.distanceTo(p0) - 2.5), 'il court à 2,5 m/s').toBeLessThanOrEqual(0.05)
    expect(npc.state).toBe(STATES.FLEE)
  })

  it('un suiveur qui reçoit fuirVers : sa routine suspendue, son type gardé', () => {
    const meneur = pnj()
    poseDuMeneur(meneur, 0)
    const suiveur = suiveurDe(meneur)
    for (let k = 1; k <= 60; k++) { poseDuMeneur(meneur, k * DT); suiveur.update(DT) }
    suiveur.fuirVers([9, -23], 4.8)
    expect([suiveur.routine, suiveur.routineType, suiveur.state]).toEqual([null, 'suiveur', STATES.FLEE])
  })
})

// allure.fuite (tâche 3b.13 du lot 3) : la vitesse de fuite des PNJ de la mission, en m/s (M6 : 2,5 m/s dans la foule,
// au lieu de speed × 8 = 5,6 m/s à l'allure de 0,7). vitesseFuite la vaut dès la construction (null sans elle) ; elle
// vaut pour la fuite vers un point (fuirVers sans vitesse : la sortie d'A8) comme pour la fuite qui s'éloigne du tir
// (flee : les invités de la fête, fuite latérale), comme la visée qui mène un fuyard (vitessePnj, main.js) le lit déjà.
// Témoin : allure.fuite ignorée (5,6 m/s, le constructeur d'avant).
describe('allure.fuite : la vitesse de fuite de la mission', () => {
  afterEach(() => clearMap())
  const enUneSeconde = (allure, fuir) => {
    const npc = pnj({ allure })
    const p0 = npc.mesh.position.clone()
    fuir(npc)
    run(npc, 1)
    return { v: +npc.mesh.position.distanceTo(p0).toFixed(3), vitesseFuite: npc.vitesseFuite }
  }
  const versLaPorte = npc => npc.fuirVers([20, 0])
  const loinDuTir = npc => npc.flee(new THREE.Vector3(-5, 0, 0))

  it.each([['vers un point (fuirVers)', versLaPorte], ['loin du tir (flee)', loinDuTir]])(
    '%s : 2,5 m/s avec fuite: 2.5 ; 5,6 m/s (0,7 × 8) sans elle', (_, fuir) => {
      const avec = enUneSeconde({ cibles: 0.7, gardes: 0.5, fuite: 2.5 }, fuir)
      const sans = enUneSeconde({ cibles: 0.7, gardes: 0.5 }, fuir)
      expect(Math.abs(avec.v - 2.5), `avec allure.fuite : ${avec.v} m en 1 s`).toBeLessThanOrEqual(0.05)
      expect(avec.vitesseFuite).toBe(2.5)
      expect(Math.abs(sans.v - 5.6), `sans allure.fuite : ${sans.v} m en 1 s`).toBeLessThanOrEqual(0.05)
      expect(sans.vitesseFuite).toBe(null)
    })

  it('vitesseFuite vaut allure.fuite dès la construction ; fuirVers(point, v) la remplace par v', () => {
    const npc = pnj({ allure: { cibles: 0.7, gardes: 0.5, fuite: 2.5 } })
    expect(npc.vitesseFuite).toBe(2.5)
    npc.fuirVers([20, 0], 4.8)
    expect(npc.vitesseFuite).toBe(4.8)
  })
})

describe('react(pos, { dureeS, puis }) : la réaction à suite', () => {
  const P = new THREE.Vector3(0, 0, 5), Q = new THREE.Vector3(5, 0, 0)
  // Les images jusqu'à secondes, avant(t) au début de chacune ; → les instants des appels de puis, et à 1 s l'état et le
  // poids du clip Crouch
  function mener(npc, secondes, puis, avant = () => {}) {
    const appels = []
    let a1s = null
    for (let k = 1; k * DT <= secondes + 1e-9; k++) {
      avant(k * DT)
      npc.update(DT)
      while (puis.mock.calls.length > appels.length) appels.push(k * DT)
      if (Math.abs(k * DT - 1) < DT / 2) a1s = [npc.state, npc.character.actions.Crouch.getEffectiveWeight()]
    }
    return { appels, a1s }
  }

  it('accroupi (REACT, clip Crouch) 2,5 s, tourné vers pos ; puis appelée une fois, à 2,5 s, au lieu du retour au calme', () => {
    const npc = pnj({ lockState: STATES.IDLE })
    const puis = vi.fn()
    npc.react(P, { dureeS: 2.5, puis })
    expect(npc.mesh.rotation.y).toBeCloseTo(0, 9)
    const { appels, a1s } = mener(npc, 5, puis)
    expect(a1s, 'à 1 s : accroupi').toEqual([STATES.REACT, 1])
    expect(appels.length, 'appelée une fois').toBe(1)
    expect(appels[0]).toBeGreaterThan(2.5)
    expect(appels[0]).toBeLessThanOrEqual(2.5 + DT + 1e-9)
    expect(puis).toHaveBeenCalledWith(npc)
  })

  it('une réaction à suite remplace la réaction en cours : le minuteur repart', () => {
    const npc = pnj({ lockState: STATES.IDLE })
    const puis = vi.fn()
    npc.react(Q)
    const { appels } = mener(npc, 5, puis, t => { if (Math.abs(t - 1) < DT / 2) npc.react(P, { dureeS: 2.5, puis }) })
    expect(appels.length).toBe(1)
    expect(appels[0]).toBeGreaterThan(3.5 - DT)
    expect(appels[0]).toBeLessThanOrEqual(3.5 + DT + 1e-9)
  })

  it('une réaction sans suite ne remplace pas une réaction à suite : il se tourne seulement, la suite garde son instant', () => {
    const npc = pnj({ lockState: STATES.IDLE })
    const puis = vi.fn()
    npc.react(P, { dureeS: 2.5, puis })
    let cap = null
    const { appels } = mener(npc, 5, puis, t => {
      if (Math.abs(t - 1) < DT / 2) { npc.react(Q); cap = npc.mesh.rotation.y }
    })
    expect(cap, 'tourné vers le second point').toBeCloseTo(Math.PI / 2, 9)
    expect(appels.length).toBe(1)
    expect(appels[0]).toBeGreaterThan(2.5)
    expect(appels[0]).toBeLessThanOrEqual(2.5 + DT + 1e-9)
  })

  it('une fuite pendant la réaction : la suite n\'est jamais appelée', () => {
    const npc = pnj({ lockState: STATES.IDLE })
    const puis = vi.fn()
    npc.react(P, { dureeS: 2.5, puis })
    const { appels } = mener(npc, 5, puis, t => { if (Math.abs(t - 1) < DT / 2) npc.fuirVers([10, 0], 2.5) })
    expect(appels).toEqual([])
    expect(npc.state).toBe(STATES.FLEE)
  })

  it('sans option : 3 s figé, puis le retour au calme, comme avant', () => {
    const npc = pnj({ lockState: STATES.IDLE })
    npc.react(P)
    run(npc, 2.9)
    expect(npc.state).toBe(STATES.REACT)
    run(npc, 0.2)
    expect(npc.state).toBe(STATES.IDLE)
  })
})

// ─── Le départ vers la porte (tâche 3b.14) ──────────────────────────
// npc.partirVers([x, z], vitesseMS) : la routine allerVers (src/campaign/routines.js, type 'depart', routineType
// 'depart'), le verrou d'état levé (lockState null) : il marche droit vers le point et s'y arrête. Le commanditaire de M6
// assis au téléphone : son appel fini, il raccroche (raccrocherEtPartir de src/campaign/party.js), se lève devant son
// assise au fil du fondu (CLIP_FADE, 0,25 s : l'accroche de routine fait d'abord avancer le lever, _rise, puis la routine
// part de sa position : le départ commence au lever), puis marche. Le raccroché peut aussi venir de l'accroche elle-même
// (relecture de 3b.6 : la routine rend telephone: false, l'accroche raccroche) : il se lève de même, debout sur le sol,
// devant son assise, assis faux. Témoins : un partirVers qui laisse lockState ; l'accroche de 3b.6, qui rend la main avant
// le lever (il reste à la hauteur de l'assise) ; rejoués plus bas sur des copies de src/npc.js.
const { npcModifie } = await import('./npcCopie.js')
const FONDU = 0.25

// Les pas de la marche vers point, depuis la position d'avant chaque image, pendant n images (la marche s'ajoute au lever)
function mesurerLaMarche(npc, point, v, n) {
  const marche = new THREE.Vector3()
  for (let k = 0; k < n; k++) {
    const p = npc.mesh.position
    marche.add(new THREE.Vector3(point[0] - p.x, 0, point[1] - p.z).normalize().multiplyScalar(v * DT))
    npc.update(DT)
  }
  return marche
}

function casPartirApresRaccrocher({ NPC: N, STATES: S }) {
  const r = vi.spyOn(Math, 'random').mockReturnValue(0.5)
  let npc
  try {
    npc = new N({ isTarget: true, color: 0xcc4422, x: 0, z: 0, bounds: BOUNDS, hideMarker: true, allure: { cibles: 0.4, gardes: 0.4 },
      telephone: true, assise: 0.2, standUp: [0, 1.2], lockState: S.PHONE, cap: 0, groundY: 0 })
  } finally { r.mockRestore() }
  run(npc, 1)
  const depart = npc.mesh.position.clone()
  npc.raccrocher()
  npc.partirVers([100, 0], 1.3)
  expect([npc.lockState, npc.routineType], 'le verrou levé, la routine de départ').toEqual([null, 'depart'])
  const marche = mesurerLaMarche(npc, [100, 0], 1.3, Math.round(FONDU / DT) + 1)
  const leve = npc.mesh.position.clone().sub(depart).sub(marche)
  expect(npc.mesh.position.y, 'debout, sur le sol').toBe(0)
  expect(Math.hypot(leve.x, leve.z - 1.2), `levé devant son assise : (${leve.x.toFixed(3)} ; ${leve.z.toFixed(3)})`).toBeLessThanOrEqual(0.02)
  const p0 = npc.mesh.position.clone()
  run(npc, 1)
  expect(npc.state, 'il marche').toBe(S.WALK)
  expect(Math.abs(npc.mesh.position.distanceTo(p0) - 1.3), 'à 1,3 m/s').toBeLessThanOrEqual(0.02)
  expect(npc.lockState).toBe(null)
}

// Le raccroché venu de l'accroche : partirVers sans raccrocher() d'abord ; la routine rend telephone: false
function casRaccrocheParLAccroche({ NPC: N, STATES: S }) {
  const r = vi.spyOn(Math, 'random').mockReturnValue(0.5)
  let npc
  try {
    npc = new N({ isTarget: true, color: 0xcc4422, x: 0, z: 0, bounds: BOUNDS, hideMarker: true, allure: { cibles: 0.4, gardes: 0.4 },
      telephone: true, assise: 0.2, standUp: [0, 1.2], lockState: S.PHONE, cap: 0, groundY: 0 })
  } finally { r.mockRestore() }
  run(npc, 1)
  const depart = npc.mesh.position.clone()
  npc.partirVers([100, 0], 1.3)
  const marche = mesurerLaMarche(npc, [100, 0], 1.3, Math.round(FONDU / DT) + 2)
  const leve = npc.mesh.position.clone().sub(depart).sub(marche)
  expect([npc.auTelephone, npc.lockState], 'l\'accroche a raccroché').toEqual([false, null])
  expect(npc.mesh.position.y, 'debout, sur le sol (groundY)').toBe(0)
  expect(Math.hypot(leve.x, leve.z - 1.2), `levé devant son assise : (${leve.x.toFixed(3)} ; ${leve.z.toFixed(3)})`).toBeLessThanOrEqual(0.02)
  expect(npc.assis).toBe(false)
}

describe('partirVers([x, z], vitesseMS) : le départ en marchant, le lever d\'abord (tâche 3b.14)', () => {
  it('le commanditaire assis à lockState \'phone\', après raccrocher() : levé devant son assise au bout du fondu, puis il marche à 1,3 m/s ; lockState nul', () => {
    casPartirApresRaccrocher({ NPC, STATES })
  })
  it('le raccroché venu de l\'accroche (la routine rend telephone: false) : debout sur le sol, devant son assise, assis faux', () => {
    casRaccrocheParLAccroche({ NPC, STATES })
  })
  it('auTelephone : vrai au téléphone, faux une fois raccroché', () => {
    const npc = pnj({ telephone: true, lockState: STATES.PHONE })
    expect(npc.auTelephone).toBe(true)
    npc.raccrocher()
    expect(npc.auTelephone).toBe(false)
  })
})

describe('témoins du départ rejoués (copies de src/npc.js, tests/npcCopie.js)', () => {
  const LEVER = '      if (this._rising) this._rise(dt)\n      const r = this.routine.pas(dt, this.mesh.position)'
  const VERROU = "    this.lockState = null\n    this.routine = allerVers({ point: [x, z], vitesseMS })"
  it('la copie neutre passe les deux cas', () => {
    const neutre = npcModifie([LEVER, LEVER])
    casPartirApresRaccrocher(neutre); casRaccrocheParLAccroche(neutre)
  })
  it('un partirVers qui laisse lockState : rouge', () => {
    const copie = npcModifie([VERROU, '    this.routine = allerVers({ point: [x, z], vitesseMS })'])
    const pose = { telephone: false, lockState: STATES.DANCE }
    expect(rouge(() => {
      const r = vi.spyOn(Math, 'random').mockReturnValue(0.5)
      let npc
      try { npc = new copie.NPC({ isCivilian: true, color: 0x888888, x: 0, z: 0, bounds: BOUNDS, allure: { cibles: 0.4, gardes: 0.4 }, ...pose }) } finally { r.mockRestore() }
      npc.partirVers([10, 0], 1.3)
      expect(npc.lockState, 'le verrou levé').toBe(null)
    })).toBe(true)
  })
  it('l\'accroche de 3b.6, qui rend la main avant le lever : il reste à la hauteur de l\'assise ; rouge', () => {
    const copie = npcModifie([LEVER, '      const r = this.routine.pas(dt, this.mesh.position)'])
    expect(rouge(() => casRaccrocheParLAccroche(copie))).toBe(true)
  })
})

// ─── 'fuite' parmi les événements (tâche 3b.15) ─────────────────────
// À la seule image où le PNJ entre en fuite, 'fuite' est poussé dans ses événements (_commencerFuite, la part commune de
// flee() et de fuirVers) : la boucle de main.js le prend (prendreEvenements) et coupe la musique de la fête (M6), quelle
// que soit la cause de la fuite (le cône, la réaction d'A8, un tir manqué). Témoin : le src/npc.js de 3b.14, qui ne
// pousse rien à la fuite (vu rouge).
describe('\'fuite\' parmi les événements, une fois par entrée en fuite (tâche 3b.15)', () => {
  const tir = new THREE.Vector3(5, 1, 5)
  it('flee() appelé à chaque image pendant 1 s : \'fuite\' une seule fois', () => {
    const npc = pnj({ isTarget: false, isCivilian: true })
    const vus = []
    for (let k = 0; k < 60; k++) { npc.flee(tir); npc.update(DT); vus.push(...npc.prendreEvenements()) }
    expect(vus).toEqual(['fuite'])
  })
  it('fuirVers(point) d\'un PNJ calme : \'fuite\' une fois ; rien de plus s\'il fuyait déjà (fuirVers ou flee)', () => {
    const npc = pnj()
    npc.fuirVers([10, 0], 2.5)
    expect(npc.prendreEvenements()).toEqual(['fuite'])
    run(npc, 0.5)
    npc.fuirVers([10, 0], 2.5)
    npc.flee(tir)
    run(npc, 0.5)
    expect(npc.prendreEvenements()).toEqual([])
  })
  it('un PNJ en fuite loin d\'un tir puis mené vers une issue : la seule entrée en fuite compte', () => {
    const npc = pnj()
    npc.flee(tir)
    npc.fuirVers([10, 0], 2.5)
    expect(npc.prendreEvenements()).toEqual(['fuite'])
  })
  it('un PNJ qui ne fuit pas (routine d\'appel, réaction, alerte) : aucun \'fuite\' en 20 s', () => {
    const npc = pnj({ x: -1, z: -1, telephone: 'poche', routine: appel() })
    const vus = []
    for (let k = 0; k < 20 * 60; k++) {
      if (k === 300) npc.react(tir)
      if (k === 600) npc.alertReact(tir)
      npc.update(DT); vus.push(...npc.prendreEvenements())
    }
    expect(vus.filter(e => e === 'fuite')).toEqual([])
  })
})
