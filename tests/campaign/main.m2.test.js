import { describe, it, expect, vi, beforeEach } from 'vitest'
import * as THREE from 'three'
import { MAIN_SRC, analyse, callsIn, executer } from '../gfx/mainSource.js'
import { MISSIONS } from '../../src/campaign/missions/index.js'
import { harnais } from './reglesHarnais.js'
import * as PANIQUE from '../../src/campaign/panique.js'
import { fuiteParSorties } from '../../src/campaign/escape.js'
import { moduleModifie } from './moduleModifie.js'
import { missFeed } from '../../src/shot/score.js'
import { planShotSounds } from '../../src/shot/soundPlan.js'
import { isHit } from '../../src/campaign/rank.js'
import { STRESS } from '../../src/shot/tuning.js'

// Le câblage de M2 dans main.js (plan du sous-lot 3b, tâche 3b.10) :
// - la branche du tir manqué de resolveBullet passe par reactionsAuTirManque (src/campaign/panique.js) au lieu de
//   fleeNearby(shotPos, 20) et reactNearby(shotPos, 28) ; checkGuardAlert ne change pas ;
// - killTarget fait fuir autour de la cible abattue sans les cibles que la mission écarte
//   (fleeNearby(shotPos, 18, { exclure: ciblesExclues(currentMission) })) : en M2, le survivant ne fuit plus dès le coup,
//   à l'opposé de son frère, il attend sa réaction (alarm.js : la stupeur, puis la ruelle) ;
// - avancerRegles accroupit une cible à la réaction 'accroupi' de l'alarme (la seconde chance), sa course vers l'issue
//   en suite de sa réaction (NPC.react(pos, { dureeS, puis })) ;
// - surUneMort dit à l'alarme qu'une cible est tombée (cibleAbattue) : un coup qui a tué une cible n'accroupit personne,
//   même une cible qui n'a pas vu la chute (exécuté tel quel, reglesHarnais.js) ;
// - la visée qui mène un PNJ (__aimAt, vitessePnj) le mène vers son point de fuite, à sa vitesse de fuite.
// - le fil d'un tir manqué (relecture de 3b.10) : dans une mission qui écarte ses cibles, il ne parle de fuite que si une
//   cible fuit (reactionsAuTirManque rend les seules cibles en fuite à moins de 20 m du point) ; en M2, les frères
//   accroupis par leur seconde chance ne fuient pas, le civil qui détale n'est pas une cible : « Tir manqué ».
// L'échec à la ruelle, au prénom de la cible (« Luc a filé par la ruelle. »), est joué de bout en bout dans
// tests/m2.ruelle.test.js.
//
// Témoin : le main.js de 3b.9 (efae9f0), vu rouge (lecture du source ; l'accroupissement et la cible abattue n'y existent
// pas) ; par mutation, surUneMort sans cibleAbattue (rejouée plus bas) ; le fil de 3b.10 avant sa relecture (le nombre de
// fuyards, civils et gardes compris), rejoué par une copie de panique.js (plus bas).

vi.mock('../../src/scene.js', async () => {
  const THREE = await import('three')
  return { scene: new THREE.Scene(), setLighting: () => {} }
})
let NPC, STATES
beforeEach(async () => {
  vi.useFakeTimers()
  ;({ NPC, STATES } = await import('../../src/npc.js'))
  return () => vi.useRealTimers()
})

const a = analyse(MAIN_SRC)
const corps = nom => MAIN_SRC.slice(a.fns.get(nom).start, a.fns.get(nom).end)
const appels = nom => callsIn(a, nom).map(c => MAIN_SRC.slice(c.start, c.end))

describe('lecture du source', () => {
  it('le tir manqué : reactionsAuTirManque(npcs, shotPos, currentMission), puis l\'alerte des gardes ; plus de fleeNearby(shotPos, 20) ni de reactNearby(shotPos, 28)', () => {
    const r = appels('resolveBullet')
    expect(r).toContain('reactionsAuTirManque(npcs, shotPos, currentMission)')
    expect(r).toContain('checkGuardAlert(shotPos, stats)')
    expect(r.filter(x => /^(fleeNearby|reactNearby)\(shotPos/.test(x))).toEqual([])
    expect(corps('resolveBullet')).toMatch(/fuyards = reactionsAuTirManque\(npcs, shotPos, currentMission\)/)
  })

  it('killTarget : fleeNearby(shotPos, 18, { exclure: ciblesExclues(currentMission) }), reactNearby(shotPos, 30) gardé', () => {
    const k = appels('killTarget')
    expect(k).toContain('fleeNearby(shotPos, 18, { exclure: ciblesExclues(currentMission) })')
    expect(k).toContain('reactNearby(shotPos, 30)')
  })

  it('fleeNearby et reactNearby : des appels courts à fuirAutour et reagirAutour, la règle de la mission par défaut', () => {
    expect(appels('fleeNearby')).toEqual(expect.arrayContaining([expect.stringMatching(/^fuirAutour\(npcs, pos, radius/)]))
    expect(appels('reactNearby')).toEqual(expect.arrayContaining([expect.stringMatching(/^reagirAutour\(npcs, pos, radius/)]))
    expect(corps('fleeNearby')).toMatch(/exclure = ciblesExclues\(currentMission\)/)
    expect(corps('reactNearby')).toMatch(/exclure = ciblesExclues\(currentMission\)/)
  })

  it('avancerRegles : la réaction \'accroupi\' accroupit la cible, la course vers l\'issue en suite', () => {
    expect(corps('avancerRegles')).toMatch(/quoi === 'accroupi'/)
    expect(appels('avancerRegles')).toEqual(expect.arrayContaining([expect.stringMatching(/^r\.pnj\.react\(.*\{ dureeS: r\.dureeS, puis: .*fuirVersLaSortie/)]))
  })

  it('surUneMort : une cible tombée est dite à l\'alarme (cibleAbattue)', () => {
    expect(appels('surUneMort')).toContain('alarme.cibleAbattue(missionClock)')
  })

  it('imports : le module de la panique', () => {
    for (const n of ['fuirAutour', 'reagirAutour', 'reactionsAuTirManque', 'ciblesExclues']) {
      expect(a.imports.get(n)?.from, n).toBe('./campaign/panique.js')
    }
  })
})

// La vitesse que __aimAt prête à un PNJ (vitessePnj, dans le bloc du développement de main.js), lue dans le source et
// exécutée : en fuite vers un point, vers ce point à sa vitesse de fuite ; en fuite sans point, le long de fleeDir à
// speed × 8, comme avant.
describe('vitessePnj (la visée qui mène un PNJ) : la fuite vers un point', () => {
  const texte = MAIN_SRC.match(/const vitessePnj = (npc =>[\s\S]*?)\n {2}const role =/)
  const vitessePnj = texte && new Function('THREE', 'STATES', `return ${texte[1]}`)(THREE, { FLEE: 'flee', WALK: 'walk' })
  const enFuite = o => ({ state: 'flee', speed: 0.6, fleeDir: new THREE.Vector3(1, 0, 0), cibleFuite: null, vitesseFuite: null,
    mesh: { position: new THREE.Vector3(0, 0, 0) }, ...o })

  it('vers le point de fuite, à vitesseFuite, ou speed × 8 sans elle', () => {
    expect(texte, 'vitessePnj introuvable dans main.js').toBeTruthy()
    const v = vitessePnj(enFuite({ cibleFuite: [3, 4], vitesseFuite: 2.5 }))
    expect(v.toArray().map(x => +x.toFixed(9))).toEqual([1.5, 0, 2])
    const w = vitessePnj(enFuite({ cibleFuite: [0, -10] }))
    expect(w.toArray().map(x => +x.toFixed(9) + 0)).toEqual([0, 0, -4.8])
  })

  it('en fuite sans point : le long de fleeDir, à speed × 8, comme avant', () => {
    expect(vitessePnj(enFuite({})).toArray()).toEqual([4.8, 0, 0])
  })
})

// Un coup qui tue une cible avant que son départ s'entende n'accroupit personne (alarm.js, cibleAbattue) : deux cibles
// d'une copie de M2, à 22 m l'une de l'autre (au-delà des 15 m où une chute se voit) ; le coup tiré à 0 s, la première
// abattue à 0,06 s (killTarget tel quel), la seconde entend le départ à son d / 343 : la réaction d'A8, la stupeur puis la
// fuite 0,4 s plus tard, et non l'accroupissement de 2,5 s.
describe('un coup qui a tué une cible : la cible qui ne l\'a pas vue tomber réagit au son sans s\'accroupir', () => {
  const M2 = MISSIONS[1]
  const LIEUX = { sorties: { ruelle: { x: 9.48, z: -23.07 } }, abris: {} }
  function camera() {
    const c = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 200)
    c.position.set(0, 19.35, 22.15)
    c.lookAt(0, 0, -19.5)
    c.updateMatrixWorld()
    return c
  }
  function jouer(source = MAIN_SRC) {
    const opts = { isTarget: true, color: 0xcc4422, allure: M2.allure, bounds: { minX: -30, maxX: 30, minZ: -40, maxZ: 10 } }
    const a1 = new NPC({ ...opts, x: -12, z: -19.5 }), b = new NPC({ ...opts, x: 10, z: -19.5 })
    a1.cibleId = 0; b.cibleId = 1
    for (const n of [a1, b]) { n.lockState = STATES.IDLE; n.state = STATES.IDLE }
    const h = harnais({ mission: M2, lieux: LIEUX, cibles: [a1, b], camera: camera(), source })
    h.s.poser({ statShots: 1 })
    h.s.fns.coupEntendu({ silenced: false })
    const son = b.mesh.position.distanceTo(camera().position) / 343
    const etats = []
    for (let k = 1; k <= 120 && h.s.etat().gamePhase === 'playing'; k++) {
      if (k === 4) h.s.fns.killTarget(a1)
      h.image()
      etats.push([h.s.etat().missionClock, b.state])
    }
    return { etats, son }
  }

  it('la seconde cible : figée au son, en fuite 0,4 s plus tard', () => {
    const { etats, son } = jouer()
    const premier = e => etats.find(([, s]) => s === e)?.[0]
    expect(premier(STATES.REACT)).toBeGreaterThanOrEqual(son - 1e-9)
    expect(premier(STATES.FLEE), 'en fuite à son + 0,4 s, pas accroupie 2,5 s').toBeLessThan(son + 0.4 + 2 / 60)
  })

  it('témoin : surUneMort sans cibleAbattue, la seconde cible s\'accroupit 2,5 s', () => {
    const ligne = 'alarme.cibleAbattue(missionClock)'
    expect(MAIN_SRC.split(ligne), `« ${ligne} » absent de main.js, ou plusieurs fois : témoin impossible`).toHaveLength(2)
    const { etats, son } = jouer(MAIN_SRC.replace(ligne, 'void 0'))
    const fuite = etats.find(([, s]) => s === STATES.FLEE)?.[0]
    expect(fuite === undefined || fuite > son + 2.4).toBe(true)
  })
})

// Le fil d'un tir manqué en M2 (relecture de 3b.10) : resolveBullet exécuté tel quel, avec roleDe, fleeNearby,
// reactNearby, checkGuardAlert et les vrais modules de la panique ; la balle arrêtée par le décor (pierre) à 3 m des
// frères, qui marchent, et à 6 m d'un civil, sans silencieux. Le civil fuit ; les frères, que la mission écarte, attendent
// leur réaction (accroupis à leur instant : la seconde chance, décision 13, tests/m2.ruelle.test.js) : le fil dit
// « Tir manqué », jamais « cibles en fuite » pendant qu'ils sont accroupis. Une cible déjà en fuite près du point (le
// survivant qui court vers la ruelle) : « Tir manqué : cibles en fuite ». M1, sans issue : la règle d'avant (tous les
// fuyards comptent, les frères compris).
describe('le fil d\'un tir manqué en M2 : il ne parle de fuite que si une cible fuit', () => {
  const [M1, M2] = MISSIONS
  const POINT = new THREE.Vector3(-2, 0, -16.5)
  const OEIL = new THREE.Vector3(0, 19.35, 22.15)
  // Une doublure posée à (dx ; dz) du point d'impact : elle compte ce qui lui arrive
  function pnj(dx, dz, role, state) {
    return {
      alive: true, state, isTarget: role === 'cible', isCivilian: role === 'civil', isGuard: role === 'garde',
      mesh: { position: POINT.clone().add(new THREE.Vector3(dx, 0, dz)) }, fuites: 0, reactions: 0,
      flee() { this.fuites++; this.state = 'flee' }, react() { this.reactions++ },
    }
  }
  // Le tir manqué : Luc à 3 m du point, Marc à sa place de suiveur (3,2 m), le civil à 6 m. panique : le module de la
  // panique (le vrai, ou une copie modifiée).
  function tirManque(mission, { lucEnFuite = false, panique = PANIQUE } = {}) {
    const luc = pnj(0, -3, 'cible', lucEnFuite ? 'flee' : 'walk'), marc = pnj(-1.2, -3, 'cible', 'walk')
    const civil = pnj(6, 0, 'civil', 'walk')
    const fil = []
    const { fuirAutour, reagirAutour, reactionsAuTirManque, ciblesExclues } = panique
    const s = executer(['resolveBullet', 'roleDe', 'fleeNearby', 'reactNearby', 'checkGuardAlert'], {
      balle: { sillage: {}, tTir: 5, traj: { origine: OEIL } }, stress: 0, lastImpact: null, statHits: 0,
      dernierTirMortel: null, alertActive: false, npcs: [luc, marc, civil], guards: [], currentMission: mission,
      fuirAutour, reagirAutour, reactionsAuTirManque, ciblesExclues,
      STRESS, planShotSounds, missFeed, isHit, getStats: () => ({ silenced: false }),
      retargetTrail: () => {}, playShotSounds: () => {}, spawnSpray: () => {}, spawnBulletHole: () => {}, jeepOf: () => null,
      addKillFeed: texte => fil.push(texte), triggerAlert: () => {}, updateHUD: () => {},
    }, MAIN_SRC)
    s.fns.resolveBullet({ t: 5.06, impact: { kind: 'decor', point: POINT.clone(), normal: new THREE.Vector3(0, 1, 0),
      surface: 'pierre', objet: null } })
    return { fil, luc, marc, civil }
  }
  // Le fil, et ce qui est arrivé à chacun (fuites du civil ; fuites et réactions de chaque frère)
  const cas = r => ({ fil: r.fil, civil: r.civil.fuites,
    luc: r.luc.fuites + r.luc.reactions, marc: r.marc.fuites + r.marc.reactions })

  it('les frères qui marchent à 3 m, un civil à 6 m : le civil fuit, les frères attendent leur réaction, « Tir manqué »', () => {
    expect(cas(tirManque(M2))).toEqual({ fil: ['Tir manqué'], civil: 1, luc: 0, marc: 0 })
  })

  it('Luc déjà en fuite à 3 m du point (vers la ruelle) : « Tir manqué : cibles en fuite »', () => {
    expect(tirManque(M2, { lucEnFuite: true }).fil).toEqual(['Tir manqué : cibles en fuite'])
  })

  it('M1 (sans issue), la même scène : tous les fuyards comptent, comme avant', () => {
    expect(cas(tirManque(M1))).toEqual({ fil: ['Tir manqué : cibles en fuite'], civil: 1, luc: 1, marc: 1 })
  })

  it('témoin : le nombre de fuyards d\'avant la relecture (civils et gardes compris), « cibles en fuite » en M2', () => {
    const copie = moduleModifie('src/campaign/panique.js', ['if (!ecarteSesCibles(m)) return fuyards', 'return fuyards'],
      { fuiteParSorties })
    expect(tirManque(M2, { panique: copie }).fil).toEqual(['Tir manqué : cibles en fuite'])
  })
})
