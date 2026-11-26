import { describe, it, expect, vi, beforeEach } from 'vitest'
import * as THREE from 'three'
import { MAIN_SRC, analyse, callsIn } from '../gfx/mainSource.js'
import { MISSIONS } from '../../src/campaign/missions/index.js'
import { harnais } from './reglesHarnais.js'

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
// L'échec à la ruelle, au prénom de la cible (« Luc a filé par la ruelle. »), est joué de bout en bout dans
// tests/m2.ruelle.test.js.
//
// Témoin : le main.js de 3b.9 (efae9f0), vu rouge (lecture du source ; l'accroupissement et la cible abattue n'y existent
// pas) ; par mutation, surUneMort sans cibleAbattue (rejouée plus bas).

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
