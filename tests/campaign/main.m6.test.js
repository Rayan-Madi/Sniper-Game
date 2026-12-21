import { describe, it, expect, vi, beforeEach } from 'vitest'
import * as THREE from 'three'
import { MAIN_SRC, executer } from '../gfx/mainSource.js'
import { missionFor } from '../../src/campaign/missions/index.js'
import * as PANIQUE from '../../src/campaign/panique.js'
import { fuiteParSorties } from '../../src/campaign/escape.js'
import { moduleModifie } from './moduleModifie.js'
import { missFeed } from '../../src/shot/score.js'
import { planShotSounds } from '../../src/shot/soundPlan.js'
import { isHit } from '../../src/campaign/rank.js'
import { STRESS } from '../../src/shot/tuning.js'

// Le fil d'un tir manqué en M6 (plan du sous-lot 3b, tâche 3b.13 ; seconde relecture de 3b.10, point 2) : resolveBullet
// exécuté tel quel, comme le describe « le fil d'un tir manqué en M2 » de tests/campaign/main.m2.test.js (même portée,
// vrais modules de la panique). Depuis que M6 a une sortie (la porte), la mission écarte sa cible de la fuite et de la
// réaction immédiates (ciblesExclues) : la cible attend sa réaction (alarm.js : le son, la stupeur de 0,5 s, puis la
// porte ; joué de bout en bout dans tests/m6.fete.test.js) ; le fil dit ce qui est vrai à l'impact (recommandation, go
// du 31 octobre 2026) : « Tir manqué » quand seuls des invités fuient, « Tir manqué : cibles en fuite » quand la cible
// fuit déjà vers la porte à moins de 20 m du point.
//
// Témoins, rejoués plus bas : la mission de 3b.12 (sans sortie : la cible fuit à l'impact, « cibles en fuite ») ; la
// copie de panique.js qui rend tous les fuyards (celle de main.m2.test.js : « cibles en fuite » dès qu'un invité fuit).

vi.mock('../../src/scene.js', async () => {
  const THREE = await import('three')
  return { scene: new THREE.Scene(), setLighting: () => {} }
})
beforeEach(() => {
  vi.useFakeTimers()
  return () => vi.useRealTimers()
})

// La balle arrêtée par le parquet (bois) à 2 m du commanditaire, au bar (bar1 : 11,7 ; −22,5), un invité à 4 m du point,
// sans silencieux ; le tireur au poste de M6.
describe('le fil d\'un tir manqué en M6 : il ne parle de fuite que si la cible fuit', () => {
  const M6 = missionFor(6)
  // La mission de la tâche 3b.12 : aucune sortie, ni réaction ni message
  const M6_3B12 = { ...M6, sorties: [], reaction: null, fuiteMessages: undefined }
  const POINT = new THREE.Vector3(9.7, 0, -22.5)
  const OEIL = new THREE.Vector3(0, 17.6, 14.2)
  // Une doublure posée à (dx ; dz) du point d'impact : elle compte ce qui lui arrive
  function pnj(dx, dz, role, state) {
    return {
      alive: true, state, isTarget: role === 'cible', isCivilian: role === 'civil', isGuard: role === 'garde',
      mesh: { position: POINT.clone().add(new THREE.Vector3(dx, 0, dz)) }, fuites: 0, reactions: 0,
      flee() { this.fuites++; this.state = 'flee' }, react() { this.reactions++ },
    }
  }
  // Le tir manqué : la cible à 2 m du point (au téléphone, ou déjà en fuite vers la porte), l'invité à 4 m. panique : le
  // module de la panique (le vrai, ou une copie modifiée).
  function tirManque(mission, { cibleEnFuite = false, panique = PANIQUE } = {}) {
    const cible = pnj(2, 0, 'cible', cibleEnFuite ? 'flee' : 'phone'), invite = pnj(-4, 0, 'civil', 'idle')
    const fil = []
    const { fuirAutour, reagirAutour, reactionsAuTirManque, ciblesExclues } = panique
    const s = executer(['resolveBullet', 'roleDe', 'fleeNearby', 'reactNearby', 'checkGuardAlert'], {
      balle: { sillage: {}, tTir: 5, traj: { origine: OEIL } }, stress: 0, lastImpact: null, statHits: 0,
      dernierTirMortel: null, alertActive: false, npcs: [cible, invite], guards: [], currentMission: mission,
      fuirAutour, reagirAutour, reactionsAuTirManque, ciblesExclues,
      STRESS, planShotSounds, missFeed, isHit, getStats: () => ({ silenced: false }),
      retargetTrail: () => {}, playShotSounds: () => {}, spawnSpray: () => {}, spawnBulletHole: () => {}, jeepOf: () => null,
      addKillFeed: texte => fil.push(texte), triggerAlert: () => {}, updateHUD: () => {},
    }, MAIN_SRC)
    s.fns.resolveBullet({ t: 5.06, impact: { kind: 'decor', point: POINT.clone(), normal: new THREE.Vector3(0, 1, 0),
      surface: 'bois', objet: null } })
    return { fil, cible, invite }
  }
  // Le fil, et ce qui est arrivé à chacun (fuites de l'invité ; fuites et réactions de la cible)
  const cas = r => ({ fil: r.fil, invite: r.invite.fuites, cible: r.cible.fuites + r.cible.reactions })

  it('la cible à 2 m qui ne fuit pas, un invité à 4 m : l\'invité fuit, la cible attend sa réaction, « Tir manqué »', () => {
    expect(cas(tirManque(M6))).toEqual({ fil: ['Tir manqué'], invite: 1, cible: 0 })
  })

  it('la cible déjà en fuite vers la porte, à 2 m du point : « Tir manqué : cibles en fuite »', () => {
    expect(tirManque(M6, { cibleEnFuite: true }).fil).toEqual(['Tir manqué : cibles en fuite'])
  })

  it('témoin : la mission de 3b.12 (sans sortie) : la cible fuit à l\'impact, « cibles en fuite »', () => {
    expect(cas(tirManque(M6_3B12))).toEqual({ fil: ['Tir manqué : cibles en fuite'], invite: 1, cible: 1 })
  })

  it('témoin : la copie de panique.js qui rend tous les fuyards : « cibles en fuite » dès qu\'un invité fuit', () => {
    const copie = moduleModifie('src/campaign/panique.js', ['if (!ecarteSesCibles(m)) return fuyards', 'return fuyards'],
      { fuiteParSorties })
    expect(tirManque(M6, { panique: copie }).fil).toEqual(['Tir manqué : cibles en fuite'])
  })
})

// La visée scriptée d'un point de la carte (scripts/verif-mission.mjs, scénario m6-porte : le tir au parquet à 2 m du
// commanditaire) : __aimAt([x, y, z]) pointe la lunette sur ce point (aimAngles depuis l'œil) et le rend ; avance et zone
// n'y comptent pas. Le corps de __aimAt (bloc du développement de main.js), lu dans le source et exécuté. Témoin : le
// __aimAt d'avant la tâche, qui ne vise qu'un PNJ ou le cadenas (un point : faux).
describe('__aimAt d\'un point [x, y, z] : la lunette pointée sur le décor', () => {
  const texte = MAIN_SRC.match(/window\.__aimAt = (\(what[\s\S]*?\n {2}\})\n/)
  const avec = () => {
    const visees = []
    const camera = { position: new THREE.Vector3(0, 17.6, 14.2) }
    const { f, angles } = new Function('npcs', 'role', 'moralLockBox', 'camera', 'getStats', 'convoyCar', 'vitessePnj', 'aimAngles', 'THREE',
      `let yaw = 0, pitch = 0; const f = ${texte[1]}; return { f, angles: () => ({ yaw, pitch }) }`)(
      [], () => 'civil', null, camera, () => ({ v0: 800 }), null, () => new THREE.Vector3(),
      (de, vers) => { visees.push([de, vers]); return { yaw: 0.25, pitch: -0.5 } }, THREE)
    return { f, angles, visees }
  }

  it('rend le point, la lunette pointée de l\'œil vers lui, avance et zone ignorées', () => {
    expect(texte, '__aimAt introuvable dans main.js').toBeTruthy()
    const { f, angles, visees } = avec()
    expect(f([9.7, 0, -22.5], 0, 'balle', 'tete')).toEqual([9.7, 0, -22.5])
    expect(visees).toEqual([[[0, 17.6, 14.2], [9.7, 0, -22.5]]])
    expect(angles()).toEqual({ yaw: 0.25, pitch: -0.5 })
  })
})

// Le corps de chaque PNJ (scripts/verif-mission.mjs, scénario m6-perdue ; seconde relecture de 3b.13) : __mission().corps
// donne, dans l'ordre de npcs, ses hanches au sol ([x, z] de NPC.corps, au millimètre), que le clip de danse porte jusqu'à
// un mètre de l'ancre (pnj) : l'écart entre deux invités se mesure sur elles. Lu dans le source du bloc de développement ;
// témoin : le main.js d'avant (aucun champ corps).
describe('__mission().corps : les hanches de chaque PNJ', () => {
  it('le champ corps lit NPC.corps() de chaque PNJ, au millimètre', () => {
    const mission = /window\.__mission = [\s\S]*?\n {2}\/\//.exec(MAIN_SRC)?.[0] ?? ''
    expect(mission, '__mission introuvable dans main.js').not.toBe('')
    expect(mission).toMatch(/\bcorps: npcs\.map\(n => n\.corps\(\)\.map\(v => \+v\.toFixed\(3\)\)\)/)
  })
})
