import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest'
import * as THREE from 'three'

// L'option immobile du NPC (plan du sous-lot 3b, tâche 3b.12 : les invités de la fête de M6 qui ne dansent pas, au bar,
// au DJ, à la baie et sur les canapés). Un PNJ immobile change d'état comme les autres, mais parmi les états calmes,
// sans marche : IDLE, SCRATCH, TALK ; il part en IDLE (sans le tirage de plus d'un départ en marche) et reste à sa place.
// Assis (option assise), il garde la pose assise (clip Talk) quel que soit son état. Il fuit comme les autres (la fuite
// n'est pas un état tiré) ; sa fuite finie, rien ne le relance.
// L'option phase (même tâche, vue sur les captures : dix danseurs partis à la même image dansent à l'unisson, trois
// invités côte à côte sur un canapé parlent du même geste) : la fraction de sa durée où commence le clip qui ne change
// pas de la soirée, la danse verrouillée (lockState), la pose assise (Talk) ou l'Idle d'un invité immobile debout ; les
// autres clips (la course, la réaction) partent de leur début. Sans elle (0), rien ne change ; aucun tirage.
//
// Debout, il joue Idle dans ses trois états calmes (relecture de 3b.12), jamais le Wave de TALK ni le Look de SCRATCH
// des autres PNJ : le Wave lève la main au-dessus de l'épaule, près de la tête, et dans la salle de M6, seul le
// téléphone du commanditaire doit mettre une main à une tête ; le Look fait reculer ses hanches de 77 à 79 cm et les
// ramène d'un bond à chaque boucle (mesuré sur les vrais modèles : tests/m6.invites.glb.test.js).
//
// Faux modèle au squelette Mixamo complet (tests/shot/fakeMixamo.js), un clip de course, un clip de danse de 2 s, Look et
// Wave.
// Témoins : le src/npc.js de 3b.11 (options inconnues, ignorées : le PNJ part en marche et quitte sa place ; tous les
// clips partent de leur début) ; celui de 3b.12 (l'invité debout joue Wave en TALK, Look en SCRATCH, et son Idle part
// de son début), vus rouges.
vi.mock('../src/scene.js', async () => {
  const THREE = await import('three')
  return { scene: new THREE.Scene(), setLighting: () => {} }
})
vi.mock('three/examples/jsm/loaders/GLTFLoader.js', async () => {
  const THREE = await import('three')
  const { fakeMixamo } = await import('./shot/fakeMixamo.js')
  return {
    GLTFLoader: class {
      async loadAsync() {
        const g = fakeMixamo()
        g.animations.push(new THREE.AnimationClip('Run', 0.6, [
          new THREE.QuaternionKeyframeTrack(`${g.bones.Spine.name}.quaternion`, [0, 0.6], [0, 0, 0, 1, 0, 0, 0, 1])]))
        g.animations.push(new THREE.AnimationClip('Dance', 2, [
          new THREE.QuaternionKeyframeTrack(`${g.bones.Spine.name}.quaternion`, [0, 2], [0, 0, 0, 1, 0, 0, 0, 1])]))
        for (const nom of ['Look', 'Wave']) {
          g.animations.push(new THREE.AnimationClip(nom, 1, [
            new THREE.QuaternionKeyframeTrack(`${g.bones.Spine.name}.quaternion`, [0, 1], [0, 0, 0, 1, 0, 0, 0, 1])]))
        }
        return g
      }
    },
  }
})

const characters = await import('../src/characters.js')
const { NPC, STATES } = await import('../src/npc.js')
const { withSeed } = await import('../src/gfx/memtest.js')
let journal
beforeAll(async () => {
  journal = vi.spyOn(console, 'log').mockImplementation(() => {})
  await characters.preloadCharacters()
})
afterAll(() => journal.mockRestore())

const DT = 1 / 60
const BOUNDS = { minX: -10, maxX: 10, minZ: -10, maxZ: 10 }
const weight = (npc, clip) => { const a = npc.character.actions[clip]; return a.isRunning() ? a.getEffectiveWeight() : 0 }

// 120 s d'images d'un invité (graine g) : les états vus, le plus grand écart à sa place, le poids du clip assis au pire.
function soiree(g, extra = {}) {
  return withSeed(g, () => {
    const npc = new NPC({ isCivilian: true, color: 0x7a6aaa, x: 2, z: -3, bounds: BOUNDS, immobile: true, ...extra })
    const depart = npc.state
    const etats = new Set(), x0 = npc.mesh.position.x, z0 = npc.mesh.position.z
    let ecart = 0, talkMin = 1
    for (let k = 0; k < 120 * 60; k++) {
      npc.update(DT)
      etats.add(npc.state)
      ecart = Math.max(ecart, Math.hypot(npc.mesh.position.x - x0, npc.mesh.position.z - z0))
      if (k > 30) talkMin = Math.min(talkMin, weight(npc, 'Talk'))
    }
    npc.dispose()
    return { depart, etats, ecart, talkMin }
  })
}

describe('NPC immobile : les états calmes, jamais la marche', () => {
  it('debout : part en IDLE, ne passe que par IDLE, SCRATCH et TALK (les trois), reste à sa place', () => {
    for (const g of [1, 2, 3]) {
      const { depart, etats, ecart } = soiree(g)
      expect(depart, `graine ${g} : départ`).toBe(STATES.IDLE)
      expect([...etats].sort(), `graine ${g} : états`).toEqual([STATES.IDLE, STATES.SCRATCH, STATES.TALK].sort())
      expect(ecart, `graine ${g} : écart à sa place`).toBe(0)
    }
  })

  it('assis : la pose assise (Talk) à chaque image, quel que soit son état', () => {
    const { etats, ecart, talkMin } = soiree(4, { assise: 0.2, standUp: [0, 1.2] })
    expect(etats.size, 'il change d\'état').toBeGreaterThan(1)
    expect(etats.has(STATES.WALK)).toBe(false)
    expect(ecart).toBe(0)
    expect(talkMin, 'Talk à pleine force').toBe(1)
  })

  it('debout : le clip Idle dans ses trois états calmes, jamais le Wave ni le Look', () => {
    const vus = { idle: new Set(), scratch: new Set(), talk: new Set() }
    for (const g of [1, 2, 3]) {
      withSeed(g, () => {
        const npc = new NPC({ isCivilian: true, color: 0x7a6aaa, x: 2, z: -3, bounds: BOUNDS, immobile: true })
        let etat = npc.state, depuis = 0
        for (let k = 0; k < 120 * 60; k++) {
          npc.update(DT)
          if (npc.state !== etat) { etat = npc.state; depuis = 0 } else depuis += DT
          // passé le fondu d'un clip à l'autre, le clip qui joue à pleine force
          if (depuis > 0.3) for (const [nom, a] of Object.entries(npc.character.actions)) if (a.isRunning() && a.getEffectiveWeight() === 1) vus[etat]?.add(nom)
        }
        npc.dispose()
      })
    }
    expect([...vus.talk], 'en TALK').toEqual(['Idle'])
    expect([...vus.idle], 'en IDLE').toEqual(['Idle'])
    expect([...vus.scratch], 'en SCRATCH').toEqual(['Idle'])
  })

  it('il fuit comme les autres : levé, il court', () => {
    withSeed(5, () => {
      const npc = new NPC({ isCivilian: true, color: 0x7a6aaa, x: 2, z: -3, bounds: BOUNDS, immobile: true, assise: 0.2, standUp: [0, 1.2] })
      for (let k = 0; k < 60; k++) npc.update(DT)
      npc.flee(new THREE.Vector3(10, 0, -3))
      for (let k = 0; k < 60; k++) npc.update(DT)
      expect(npc.state).toBe(STATES.FLEE)
      expect(npc.mesh.position.x, 'il court à l\'opposé du coup').toBeLessThan(1)
      expect(npc.mesh.position.y, 'debout').toBe(0)
      npc.dispose()
    })
  })

  it('sans l\'option : le comportement d\'avant (un départ en marche ; il quitte sa place)', () => {
    withSeed(1, () => {
      const npc = new NPC({ isCivilian: true, color: 0x7a6aaa, x: 2, z: -3, bounds: BOUNDS })
      expect(npc.state).toBe(STATES.WALK)
      for (let k = 0; k < 120; k++) npc.update(DT)
      expect(Math.hypot(npc.mesh.position.x - 2, npc.mesh.position.z + 3)).toBeGreaterThan(0.1)
      npc.dispose()
    })
  })
})

// Le temps du clip nommé, ramené à sa durée (l'action boucle).
const tempsDe = (npc, clip) => { const a = npc.character.actions[clip]; return a.time % a.getClip().duration }
// Écart de temps entre deux PNJ sur un clip bouclé, ramené dans [0 ; durée).
const ecartDe = (a, b, clip) => { const d = a.character.actions[clip].getClip().duration; return ((tempsDe(b, clip) - tempsDe(a, clip)) % d + d) % d }

describe('NPC phase : la danse et la pose assise décalées d\'un PNJ à l\'autre', () => {
  // Deux PNJ nés à la même image, l'un sans phase, l'autre avec ; 1 s d'images. → l'écart de leurs clips.
  function paire(extra, phase, clip) {
    return withSeed(9, () => {
      const a = new NPC({ isCivilian: true, color: 0x7a6aaa, x: 0, z: 0, bounds: BOUNDS, ...extra })
      const b = new NPC({ isCivilian: true, color: 0x7a6aaa, x: 1, z: 0, bounds: BOUNDS, ...extra, phase })
      for (let k = 0; k < 60; k++) { a.update(DT); b.update(DT) }
      const ecart = ecartDe(a, b, clip)
      a.dispose(); b.dispose()
      return ecart
    })
  }

  it('un danseur (lockState dance) à la phase 0,25 : sa danse a 0,5 s d\'avance sur celle d\'un danseur sans phase', () => {
    expect(paire({ lockState: 'dance' }, 0.25, 'Dance')).toBeCloseTo(0.5, 6)
  })

  it('un invité assis à la phase 0,5 : sa pose assise (Talk) a une demi-durée d\'avance', () => {
    const extra = { immobile: true, assise: 0.2, standUp: [0, 1.2] }
    const d = withSeed(9, () => { const n = new NPC({ isCivilian: true, color: 0, x: 0, z: 0, bounds: BOUNDS, ...extra }); const v = n.character.actions.Talk.getClip().duration; n.dispose(); return v })
    expect(paire(extra, 0.5, 'Talk')).toBeCloseTo(0.5 * d, 6)
  })

  it('sans phase (0) : les deux danses à la même image, comme avant', () => {
    expect(paire({ lockState: 'dance' }, 0, 'Dance')).toBeCloseTo(0, 9)
  })

  it('un invité debout immobile à la phase 0,5 : son Idle, le clip de toute sa soirée, a une demi-durée d\'avance', () => {
    const d = withSeed(9, () => { const n = new NPC({ isCivilian: true, color: 0, x: 0, z: 0, bounds: BOUNDS }); const v = n.character.actions.Idle.getClip().duration; n.dispose(); return v })
    expect(paire({ immobile: true }, 0.5, 'Idle')).toBeCloseTo(0.5 * d, 6)
  })
})
