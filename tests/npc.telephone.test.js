import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import * as THREE from 'three'
import M6_MISSION from '../src/campaign/missions/m6.js'
import { resoudreAncres } from '../src/campaign/missions/index.js'
import { optionsDeCible } from '../src/campaign/apparitions.js'
import { createFakeRenderer, trackDisposals } from './gfx/fakeRenderer.js'

// Le téléphone à l'oreille droite porté par un PNJ (plan du sous-lot 3b, tâche 3b.5 ; spec du lot 3, §2 « 3b » ;
// décision 16). Options du NPC :
// - telephone: true : le téléphone dans la main droite (sous l'os RightHand), à l'oreille dès le départ, écran allumé ;
//   le bras droit posé après mixer.update (src/gfx/phonePose.js), debout comme assis ; npc.telephone, le groupe ;
// - telephone: 'poche' : le même téléphone, créé caché sous la main droite (compilé avec la mission), que la routine
//   d'appel de 3b.6 sortira ;
// - assise : la hauteur du personnage assis, sa pose assise (clip Talk) et, en fuite, son lever ; onPhone, qui faisait
//   la pose assise et le téléphone à la fois, est retiré : le constructeur lève une erreur qui le nomme.
// Pendant la pose, la main du téléphone n'est pas une zone touchée (hitZones) : la balle qui la traverse touche la tête.
// Le commanditaire de M6, tel que mountLevel le monte (optionsDeCible sur sa vraie mission et sa vraie carte), reste
// assis à sa place, au téléphone ; en fuite, il se lève devant l'assise et lâche le téléphone.
//
// Faux modèle Mixamo au squelette complet (tests/shot/fakeMixamo.js), au préfixe de chaque vrai modèle, son maillage
// nommé comme le polo de celui-ci (Ch01_Shirt pour gangster_man_02 : la teinte du commanditaire s'y pose), et un clip de
// course.
//
// Témoins : sur le src/npc.js d'avant la tâche (_addPhoneProp : le téléphone sous la main gauche, aucune pose ; option
// telephone inconnue ; onPhone accepté sans rien dire), vus rouges ; rejoués ici : les options du commanditaire sans
// lockState (il quitte sa place en marchant), sans standUp (il se lève dans le canapé), et ses zones prises avec la main
// droite (le tir dans la main compte « membre »).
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
        // Comme les clips Mixamo, chaque clip mène le bras droit à chaque image (ici le long du corps, qui se balance de
        // 3°) : la pose du téléphone se pose par-dessus, et ce que le clip réécrit se voit dès qu'elle cesse. Un bras
        // immobile ne suffirait pas : three ne réécrit un os que si la valeur du clip a changé depuis l'image d'avant
        // (PropertyMixer.apply). Death : la pose assise de Talk, le bras droit compris (le commanditaire tué sur le
        // canapé).
        const balance = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.06, 0, 0)).toArray()
        for (const clip of g.animations) for (const k of ['RightArm', 'RightForeArm', 'RightHand']) {
          const d = clip.duration
          clip.tracks.push(new THREE.QuaternionKeyframeTrack(`${g.bones[k].name}.quaternion`, [0, d / 2, d], [0, 0, 0, 1, ...balance, 0, 0, 0, 1]))
        }
        const talk = g.animations.find(c => c.name === 'Talk')
        g.animations.push(new THREE.AnimationClip('Death', 1, talk.tracks.map(t => t.clone())))
        return g
      }
    },
  }
})

let NPC, STATES, scene, maps, M6, TEL, hz
async function load({ models = true } = {}) {
  vi.resetModules()
  ;({ scene } = await import('../src/scene.js'))
  const characters = await import('../src/characters.js')
  ;({ NPC, STATES } = await import('../src/npc.js'))
  maps = await import('../src/maps/index.js')
  TEL = await import('../src/gfx/phonePose.js')
  hz = await import('../src/shot/hitzones.js')
  if (models) await characters.preloadCharacters()
  scene.clear()
}
beforeEach(async () => {
  vi.spyOn(console, 'log').mockImplementation(() => {})
  await load()
})
afterEach(() => vi.restoreAllMocks())

const BOUNDS = { minX: -10, maxX: 10, minZ: -10, maxZ: 10 }
// PNJ posé en (2 ; 0 ; -3), regard vers +Z, taille d'ajustement sans variation (Math.random à 0,5 pendant sa création).
function pnj(extra = {}) {
  const r = vi.spyOn(Math, 'random').mockReturnValue(0.5)
  const n = new NPC({ isTarget: true, color: 0xcc4422, x: 2, z: -3, bounds: BOUNDS, hideMarker: true, lockState: 'phone', ...extra })
  r.mockRestore()
  return n
}
const run = (npc, seconds, dt = 1 / 60) => { for (let s = 0; s < seconds - 1e-9; s += dt) npc.update(dt) }
const weight = (npc, clip) => { const a = npc.character.actions[clip]; return a.isRunning() ? a.getEffectiveWeight() : 0 }
function os(npc, bare) {
  let found = null
  npc.character.model.traverse(o => { if (o.isBone && hz.boneKey(o.name) === bare) found = o })
  return found
}
const W = o => { o.updateWorldMatrix(true, false); return o.getWorldPosition(new THREE.Vector3()) }
// L'oreille droite : 7,5 cm à droite et 5 cm au-dessus de l'os Head, dans le repère de la tête.
const oreilleDroite = npc => {
  const tete = os(npc, 'Head')
  return W(tete).add(new THREE.Vector3(-0.075, 0.05, 0).applyQuaternion(tete.getWorldQuaternion(new THREE.Quaternion())))
}
const crane = npc => W(os(npc, 'Head')).lerp(W(os(npc, 'HeadTop_End')), 0.5)
// Le téléphone à l'oreille : sous l'os RightHand, visible, son centre à 12 cm au plus de l'oreille droite et du côté
// droit de la tête (dans son repère : sa droite est -X ; la tête tournée, le téléphone la suit).
function casALOreille(npc) {
  expect(npc.telephone, 'un téléphone').toBeTruthy()
  expect(hz.boneKey(npc.telephone.parent?.name), 'sous la main droite').toBe('RightHand')
  expect(npc.telephone.visible, 'visible').toBe(true)
  const centre = W(npc.telephone), tete = os(npc, 'Head')
  expect(centre.distanceTo(oreilleDroite(npc)), 'à l\'oreille droite').toBeLessThanOrEqual(0.12)
  expect(tete.worldToLocal(centre.clone()).x * tete.getWorldScale(new THREE.Vector3()).x, 'côté droit de la tête').toBeLessThan(-0.05)
}
// Rayon de 40 m vers l'oreille, venu de la droite du personnage (-X, il regarde +Z), 25° au-dessus de l'horizontale.
function rayonDeDroite(p) {
  const a = THREE.MathUtils.degToRad(25)
  const vers = new THREE.Vector3(-Math.cos(a), Math.sin(a), 0)
  return new THREE.Ray(p.clone().addScaledVector(vers, 40), vers.clone().negate())
}
const rouge = f => {
  try { f() } catch (e) { if (e?.name === 'AssertionError') return true; throw e }
  return false
}

describe('NPC({ telephone: true }) : le téléphone à l\'oreille droite', () => {
  it('debout : sous l\'os RightHand, à l\'oreille droite après une demi-seconde, écran allumé', () => {
    const npc = pnj({ telephone: true })
    run(npc, 0.5)
    casALOreille(npc)
    expect(npc.telephone.userData.halo.visible, 'halo allumé').toBe(true)
    expect(weight(npc, 'Idle'), 'debout au téléphone : Idle, pas le Wave de l\'état phone').toBe(1)
  })

  it('assis (assise: 0.2) : même chose, sur la pose assise (Talk)', () => {
    const npc = pnj({ telephone: true, assise: 0.2 })
    run(npc, 0.5)
    casALOreille(npc)
    expect(weight(npc, 'Talk')).toBe(1)
    expect(npc.mesh.position.y).toBe(0.2)
  })

  it('le bras suit l\'oreille à chaque image : tête tournée, le téléphone y reste', () => {
    const npc = pnj({ telephone: true })
    run(npc, 0.5)
    os(npc, 'Neck').rotation.y = 0.6   // le clip ne touche pas le cou du faux modèle : la tête tournée reste tournée
    run(npc, 1 / 60)
    casALOreille(npc)
  })

  it('allumerEcran(npc.telephone, false) éteint l\'écran et sa lueur', () => {
    const npc = pnj({ telephone: true })
    TEL.allumerEcran(npc.telephone, false)
    expect(npc.telephone.userData.halo.visible).toBe(false)
  })

  it('telephone: \'poche\' : le même téléphone, créé caché sous la main droite, sans pose', () => {
    const npc = pnj({ telephone: 'poche', lockState: null })
    run(npc, 0.5)
    expect(npc.telephone.visible).toBe(false)
    expect(hz.boneKey(npc.telephone.parent?.name)).toBe('RightHand')
    expect(W(os(npc, 'RightHand')).distanceTo(oreilleDroite(npc)), 'le bras le long du corps').toBeGreaterThan(0.4)
  })

  it('sans option : aucun téléphone', () => {
    expect(pnj().telephone).toBe(null)
  })

  it('l\'option onPhone est retirée : une erreur qui la nomme, quelle que soit sa valeur', () => {
    expect(() => pnj({ onPhone: true })).toThrow(/onPhone/)
    expect(() => pnj({ onPhone: false })).toThrow(/onPhone/)
  })
})

describe('la main du téléphone n\'est pas une zone touchée pendant la pose (décision 16)', () => {
  it('un tir venu de la droite vers l\'oreille traverse la main et touche la tête ; le téléphone lâché, la main compte', () => {
    const npc = pnj({ telephone: true })
    run(npc, 0.5)
    const rayon = rayonDeDroite(oreilleDroite(npc))
    expect(hz.rayVsZones(rayon, npc.hitZones())?.part).toBe('tete')
    expect(hz.rayVsZones(rayon, hz.zonesFromSkeleton(npc.character.model))?.part, 'témoin : la main posée est sur le rayon').toBe('membre')
    // En fuite, la pose descend au fil du fondu vers la course : la main reste hors des zones tant que son poids dépasse
    // la moitié, puis elle compte de nouveau (zones prises avec la main droite)
    const toutes = () => hz.zonesFromSkeleton(npc.character.model).length
    npc.flee(new THREE.Vector3(10, 1, 10))
    expect(npc.hitZones().length, 'au départ de la fuite, la main encore à l\'oreille : hors des zones').toBe(toutes() - 1)
    for (let i = 0; i < 60 && npc.poidsTelephone > 0.5; i++) npc.update(1 / 60)
    expect(npc.poidsTelephone).toBeLessThanOrEqual(0.5)
    expect(npc.hitZones().length, 'la pose sous la moitié : la main compte').toBe(toutes())
  })
})

// ─── Le bras quitte l'oreille sans saut (relecture de 3b.5) ─────────
// Le saut relevé : à la mort, update sortait avant la pose et le clip de mort réécrivait le bras à l'image suivante, la
// main passant de l'oreille aux genoux en une image (dans la lunette, au début de la kill-cam), le halo resté allumé
// flottant autour du téléphone ; en fuite, de même vers la course. La pose descend désormais, accélérée puis freinée.
// La distance de la main à l'oreille, image par image : { pas, chemin }, le plus grand écart d'une image à la suivante et
// celui du début à la fin.
const pasMax = (npc, images, dt, mesure) => {
  const debut = mesure()
  let avant = debut, pas = 0
  for (let i = 0; i < images; i++) { npc.update(dt); const m = mesure(); pas = Math.max(pas, Math.abs(m - avant)); avant = m }
  return { pas, chemin: Math.abs(avant - debut) }
}
// Sans saut : le pas le plus vif reste sous deux fois et demie le pas moyen d'une descente à vitesse constante sur sa
// durée (dureeS) : 1,5 pour la courbe accélérée puis freinée, jusqu'à 1,3 pour l'arc que la main décrit autour de l'épaule
// (2,0 mesuré). Le saut d'avant faisait tout le chemin en une image : 15 à 21 fois le pas moyen.
const sansSaut = ({ pas, chemin }, dureeS) => {
  expect(chemin, 'le bras a quitté l\'oreille').toBeGreaterThan(0.3)
  expect(pas, `aucun saut (chemin de ${chemin.toFixed(2)} m)`).toBeLessThanOrEqual(2.5 * chemin * (1 / 60) / dureeS)
}
describe('à la mort, le bras quitte l\'oreille sans saut', () => {
  const tue = () => {
    const npc = pnj({ telephone: true, assise: 0.2 })
    run(npc, 0.5)
    casALOreille(npc)
    return npc
  }
  it('une image après die() : la main à 3 cm au plus de sa place de la dernière image vivante ; écran et lueur éteints', () => {
    const npc = tue(), main = os(npc, 'RightHand'), avant = W(main)
    npc.die()
    npc.update(1 / 60)
    expect(W(main).distanceTo(avant), 'la main ne saute pas').toBeLessThanOrEqual(0.03)
    expect(npc.telephone.userData.halo.visible, 'la lueur éteinte : plus de joue à éclairer').toBe(false)
  })
  it('kill-cam (temps × 0,18) : 8 images après le tir, la main encore à l\'oreille', () => {
    const npc = tue()
    npc.die()
    run(npc, 8 * 0.18 / 60, 0.18 / 60)
    casALOreille(npc)
  })
  it('puis le bras descend vers le clip de mort en 0,35 s, sans saut ; au bout, poids 0, la main loin de l\'oreille, le téléphone éteint dans la main', () => {
    const npc = tue(), main = os(npc, 'RightHand')
    npc.die()
    sansSaut(pasMax(npc, 45, 1 / 60, () => W(main).distanceTo(oreilleDroite(npc))), 0.35)
    expect(npc.poidsTelephone, 'la pose levée').toBe(0)
    expect(W(main).distanceTo(oreilleDroite(npc)), 'le bras du clip de mort').toBeGreaterThan(0.4)
    expect([npc.telephone.visible, hz.boneKey(npc.telephone.parent?.name)], 'gardé dans la main').toEqual([true, 'RightHand'])
    expect(npc.telephone.userData.halo.visible).toBe(false)
  })
})

describe('en fuite, le bras quitte l\'oreille au fil du fondu vers la course', () => {
  it('écran éteint dès le départ ; la main quitte l\'oreille sans saut ; le téléphone visible tant que la pose dure, caché au bout du fondu (0,25 s)', () => {
    const npc = pnj({ telephone: true, assise: 0.2 })
    run(npc, 0.5)
    const main = os(npc, 'RightHand')
    npc.flee(new THREE.Vector3(10, 1, 10))
    expect(npc.telephone.userData.halo.visible, 'l\'appel coupé : lueur éteinte').toBe(false)
    const vu = []
    sansSaut(pasMax(npc, 24, 1 / 60, () => {
      vu.push([npc.telephone.visible, npc.poidsTelephone])
      return W(main).distanceTo(oreilleDroite(npc))
    }), 0.25)
    expect(vu[1][0], 'encore en main à la première image').toBe(true)
    expect(vu.every(([visible, poids]) => visible === poids > 0), 'caché quand la pose finit, pas avant').toBe(true)
    expect(vu.at(-1)).toEqual([false, 0])
  })
})

// Une menée sans durée (seconde relecture de 3b.5) : 3b.6 mène la pose en APPEL.poseS, qu'un réglage pourrait mettre à 0
// (ou sous 0 par erreur). Sur une image sans temps (dt = 0), 0 / 0 donnait un poids NaN ; sous 0, le poids partait à
// l'envers sans jamais finir. Une durée nulle ou négative mène la pose à son but d'un coup et finit la menée.
describe('une menée de durée nulle ou négative mène la pose à son but d\'un coup', () => {
  for (const dureeS of [0, -0.1]) {
    it(`vers 0 en ${dureeS} s, téléphone à cacher : poids 0 dès l'image sans temps, téléphone caché, la menée finie`, () => {
      const npc = pnj({ telephone: true })
      run(npc, 0.5)
      npc._menerPoseTelephone(0, dureeS, true)
      npc.update(0)
      expect(npc.poidsTelephone, 'le poids au but, jamais NaN').toBe(0)
      expect(npc.telephone.visible, 'caché au but').toBe(false)
      run(npc, 0.5)
      expect(npc.poidsTelephone, 'la menée finie : le poids reste au but').toBe(0)
    })
    it(`vers 1 en ${dureeS} s (décrocher sans durée) : poids 1 dès l'image sans temps, la main à l'oreille`, () => {
      const npc = pnj({ telephone: 'poche' })
      run(npc, 0.5)
      npc.telephone.visible = true
      npc._menerPoseTelephone(1, dureeS)
      npc.update(0)
      expect(npc.poidsTelephone, 'le poids au but, jamais NaN').toBe(1)
      casALOreille(npc)
      run(npc, 0.5)
      expect(npc.poidsTelephone, 'la menée finie : le poids reste au but').toBe(1)
    })
  }
})

describe('libération : coque, écran et halo à chaque PNJ', () => {
  // Le faux renderer garde la géométrie du modèle (partagée, jamais libérée) dès le premier dessin : Δ = 0 entre le
  // premier PNJ libéré et le dixième.
  it('dispose() libère les géométries et les matériaux du téléphone ; 10 PNJ créés puis libérés : Δ = 0', () => {
    const r = createFakeRenderer()
    const apres = []
    for (let k = 0; k < 10; k++) {
      const npc = pnj({ telephone: true })
      const pieces = []
      npc.telephone.traverse(o => { if (o.isMesh) pieces.push(o) })
      expect(pieces).toHaveLength(3)
      r.render(scene)
      const t = trackDisposals(npc.telephone)
      const libres = []
      for (const p of pieces) for (const res of [p.geometry, p.material]) res.addEventListener('dispose', () => libres.push(res))
      npc.dispose()
      expect(t.leaks()).toEqual([])
      expect(libres).toHaveLength(6)
      r.render(scene)
      apres.push(r.info())
    }
    for (const c of apres) expect(c).toEqual(apres[0])
  })
})

describe('personnage de secours (modèles absents)', () => {
  it('le téléphone contre l\'oreille droite de sa tête, possédé et libéré', async () => {
    await load({ models: false })
    const npc = pnj({ telephone: true })
    expect(npc.character).toBe(null)
    const tete = npc.mesh.userData.head
    expect(npc.telephone.parent).toBe(tete)
    npc.mesh.updateMatrixWorld(true)
    const centre = W(npc.telephone), t0 = W(tete)
    expect(centre.x - t0.x, 'côté droit').toBeLessThan(-0.15)
    expect(Math.abs(centre.y - (t0.y + 0.13)), 'à hauteur d\'oreille').toBeLessThan(0.05)
    const t = trackDisposals(npc.mesh)
    npc.dispose()
    expect(t.leaks()).toEqual([])
  })
})

// ─── Le commanditaire de M6, tel que mountLevel le monte ────────────
// Depuis la fête à rôles fixes (tâche 3b.12 du lot 3), sa place est tirée parmi celles des invités qui ne dansent pas
// (src/campaign/party.js) : ici, assis2, le milieu du canapé du fond (la place du canapé de 3b.5), comme mountLevel la
// pose avec la route ?placeCible=assis2.
describe('le commanditaire de M6 (optionsDeCible sur sa vraie mission et sa vraie carte)', () => {
  const SHOT_FROM = new THREE.Vector3(0, 9, 5)
  const CIBLE = { ...M6_MISSION.casting.cibles[0], place: 'assis2' }
  const lieux = () => resoudreAncres(M6_MISSION, M6.ancres)
  const options = () => optionsDeCible(CIBLE, 0, lieux(), {
    random: () => { throw new Error('aucun tirage pour une cible à sa place') },
    obstacles: maps.getObstacles(), groundY: M6.groundY, allure: M6_MISSION.allure, sideFlee: M6_MISSION.fuite === 'laterale',
    marqueurs: M6_MISSION.marqueurs, civilColors: [0x7a6aaa],
  })
  const place = () => lieux().places[CIBLE.place]
  const commanditaire = (opts = options()) => {
    const r = vi.spyOn(Math, 'random').mockReturnValue(0.5)
    const n = new NPC(opts)
    r.mockRestore()
    return n
  }
  beforeEach(() => { M6 = maps.MAP_BUILDERS[5]() })

  // 30 s au téléphone : à sa place, assis, téléphone à l'oreille.
  function casALaPlace(npc) {
    run(npc, 30)
    const { x, z, assise } = place()
    expect(Math.hypot(npc.mesh.position.x - x, npc.mesh.position.z - z), 'à sa place').toBeLessThanOrEqual(0.3)
    expect(npc.mesh.position.y, 'à l\'assise').toBe(assise)
    expect(weight(npc, 'Talk'), 'assis').toBe(1)
    casALOreille(npc)
  }
  // En fuite : il se lève devant l'assise (au bout du fondu, son pas debout, à 2 cm près), lâche le téléphone, court.
  function casFuite(npc) {
    run(npc, 1)
    const { z, debout: [, dz] } = place()
    npc.flee(SHOT_FROM)
    run(npc, 0.3)
    expect(Math.abs(npc.mesh.position.z - (z + dz)), 'levé devant l\'assise, à 2 cm près').toBeLessThanOrEqual(0.02)
    expect(npc.mesh.position.y, 'sur le parquet').toBe(M6.groundY)
    expect([npc.telephone.visible, npc.poidsTelephone], 'téléphone lâché').toEqual([false, 0])
    expect(npc.state).toBe(STATES.FLEE)
    expect(weight(npc, 'Run'), 'il court').toBe(1)
  }

  it('les options de sa mission : téléphone, assise, verrouillé au téléphone, pas debout et cap de sa place', () => {
    const o = options()
    expect([o.telephone, o.assise, o.lockState, o.standUp, o.cap]).toEqual([true, place().assise, 'phone', place().debout, place().cap ?? 0])
    expect(o.onPhone).toBeUndefined()
  })
  it('30 s au téléphone : à sa place, assis, le téléphone à l\'oreille droite', () => casALaPlace(commanditaire()))
  it('en fuite : il se lève devant l\'assise, lâche le téléphone et court', () => casFuite(commanditaire()))
  // Sa marche est tirée d'une suite à graine (mulberry32), pas du hasard : au hasard, une fois sur cent environ, ses pas
  // le ramenaient à moins de 0,3 m de sa place au bout des 30 s, et le témoin n'était pas rouge (mesuré à la tâche 3b.11,
  // sur la nouvelle carte : 7 fois sur 600).
  it('témoin : sans lockState, il quitte sa place en marchant', () => {
    const { lockState, ...sans } = options()
    expect(lockState).toBe('phone')
    const npc = commanditaire(sans)
    let a = 20261203
    vi.spyOn(Math, 'random').mockImplementation(() => {
      a = (a + 0x6D2B79F5) | 0
      let t = Math.imul(a ^ (a >>> 15), 1 | a)
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    })
    expect(rouge(() => casALaPlace(npc))).toBe(true)
  })
  it('témoin : sans standUp, il se lève dans le canapé', () => {
    expect(rouge(() => casFuite(commanditaire({ ...options(), standUp: null })))).toBe(true)
  })
})
