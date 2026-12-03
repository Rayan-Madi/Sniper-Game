import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest'
import * as THREE from 'three'

// Les cartes (src/maps/) et npc.js posent leurs objets dans la scène du jeu : une vraie THREE.Scene ici, sans rendu ni
// lumières.
vi.mock('../src/scene.js', async () => {
  const THREE = await import('three')
  return { scene: new THREE.Scene(), setLighting: () => {} }
})

import { scene } from '../src/scene.js'
import { MAP_BUILDERS, solidMeshes } from '../src/maps/index.js'
import { NPC } from '../src/npc.js'

const NAMES = ['M1 marché', 'M2 place', 'M3 port', 'M4 base', 'M5 convoi', 'M6 fête']

// Le sol est une grande surface horizontale tournée vers le haut : plus de 8 m de côté dans les deux sens (pas une
// flaque, un passage piéton, une ligne de marquage ni une fontaine). Un sol de zone d'apparition est sous 3 m :
// au-dessus, c'est un toit ou un plafond (celui de la salle de fête, en M6, est à 8 m).
const LARGE = 8
const PLAFOND = 3

// Hauteur du sol sous (x, z) : rayon vertical lancé depuis y = 50, intersection retenue la plus haute.
function groundAt(x, z) {
  scene.updateMatrixWorld(true)
  const ray = new THREE.Raycaster(new THREE.Vector3(x, 50, z), new THREE.Vector3(0, -1, 0))
  let best = null
  for (const hit of ray.intersectObjects(scene.children, true)) {
    if (!hit.object.isMesh || !hit.face || hit.point.y > PLAFOND) continue
    const n = hit.face.normal.clone().applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(hit.object.matrixWorld))
    if (n.y < 0.999) continue
    const size = new THREE.Box3().setFromObject(hit.object).getSize(new THREE.Vector3())
    if (size.x <= LARGE || size.z <= LARGE) continue
    if (best === null || hit.point.y > best) best = hit.point.y
  }
  return best
}

// Centre de la zone d'apparition et quatre points intérieurs fixes (au quart et aux trois quarts).
function samplePoints(b) {
  const at = (fx, fz) => [b.minX + fx * (b.maxX - b.minX), b.minZ + fz * (b.maxZ - b.minZ)]
  return [at(0.5, 0.5), at(0.25, 0.25), at(0.75, 0.25), at(0.25, 0.75), at(0.75, 0.75)]
}

describe('sol des cartes : chaque carte déclare la hauteur de son sol (groundY)', () => {
  MAP_BUILDERS.forEach((build, i) => {
    it(`${NAMES[i]} : groundY est un nombre`, () => {
      expect(typeof build().groundY).toBe('number')
    })
  })
})

describe('sol des cartes : groundY est bien la hauteur du sol sous la zone d\'apparition', () => {
  MAP_BUILDERS.forEach((build, i) => {
    it(`${NAMES[i]} : le sol mesuré vaut groundY à 2 cm près`, () => {
      const info = build()
      const groundY = info.groundY ?? 0   // absent : les PNJ sont posés à 0
      for (const [x, z] of samplePoints(info.ancres.zone)) {
        const y = groundAt(x, z)
        expect(y, `sol introuvable en (${x}, ${z})`).not.toBe(null)
        expect(Math.abs(y - groundY), `sol mesuré ${y} en (${x}, ${z}), groundY ${groundY}`).toBeLessThanOrEqual(0.02)
      }
    })
  })

  it('valeurs attendues : 0,345 m sur la dalle du port, 0,2 m sur le tarmac et sur la route du convoi, 0 ailleurs', () => {
    expect(MAP_BUILDERS.map(b => b().groundY)).toEqual([0, 0, 0.345, 0.2, 0.2, 0])
  })
})

describe('PNJ posés sur le sol de la carte', () => {
  beforeAll(() => { vi.useFakeTimers() })   // die() retire le corps au bout de 8 s
  afterAll(() => { vi.useRealTimers() })

  it('position initiale : les pieds sur groundY', () => {
    const npc = new NPC({ x: 2, z: -3, groundY: 0.345 })
    expect(npc.mesh.position.y).toBeCloseTo(0.345, 9)
    expect(npc.mesh.position.x).toBe(2)
    expect(npc.mesh.position.z).toBe(-3)
    scene.remove(npc.mesh)
  })

  it('sans groundY (PvP, menu) : les pieds à 0', () => {
    const npc = new NPC({ x: 0, z: 0 })
    expect(npc.mesh.position.y).toBe(0)
    scene.remove(npc.mesh)
  })

  it('chute du modèle procédural : couché 0,2 m au-dessus du sol de la carte, pas sous la dalle', () => {
    const npc = new NPC({ x: 0, z: 0, groundY: 0.345 })
    npc.die()
    expect(npc.mesh.position.y).toBeCloseTo(0.345 + 0.2, 9)
    scene.remove(npc.mesh)
  })
})

// Les véhicules garés de M1 (plan du sous-lot 3b, tâche 3b.7, relecture) : chaque roue pose sur ce qui est sous elle (la
// place pavée, la terre, le trottoir), à 1 cm près, et aucun solide du décor hors de son véhicule n'y entre (le trottoir
// de 15 cm, un fût, un tronc). Un véhicule : un groupe de la carte, en métal (la camionnette, les deux voitures) ; ses
// roues : ses cylindres les plus bas (les pneus ; les jantes sont plus haut). Les sols, des plans, ne comptent que pour
// le contact. La poursuite de la kill-cam (K14) et les plans des cinématiques (C17) voient les véhicules de près.
// Témoin : la carte de la tâche 3b.7, la camionnette et la voiture rouge à cheval sur le trottoir côté marché, leurs
// roues côté rue posées à 0 dans sa bordure (vue rouge).
// M6 (tâche 3b.11) : la voiture garée côté villa, sur la chaussée (un plan 4 cm sous le pas des trottoirs), à 10 cm de
// la bordure du trottoir. Témoin : la voiture laissée à 0, où car() la pose, ses roues 4 cm au-dessus de la chaussée
// (vue rouge).
const boite = o => new THREE.Box3().setFromObject(o)
const dans = (o, vehicule) => { for (let p = o; p; p = p.parent) if (p === vehicule) return true; return false }

// Les véhicules de la carte n (ses groupes en métal) et leurs défauts de pose, en clair.
function vehiculesGares(n) {
  MAP_BUILDERS[n - 1]()
  scene.updateMatrixWorld(true)
  const solides = solidMeshes()
  const enMetal = solides.filter(s => s.userData.surface === 'metal' && s.parent?.isGroup && s.parent.parent === scene)
  const vehicules = [...new Set(enMetal.map(s => s.parent))]
  const defauts = []
  vehicules.forEach((vehicule, k) => {
    const cylindres = []
    vehicule.traverse(o => { if (o.isMesh && o.geometry.type === 'CylinderGeometry') cylindres.push(o) })
    const bas = Math.min(...cylindres.map(c => boite(c).min.y))
    const roues = cylindres.filter(c => boite(c).min.y < bas + 0.02)
    expect(roues, `véhicule ${k} : quatre roues`).toHaveLength(4)
    for (const r of roues) {
      const b = boite(r), c = b.getCenter(new THREE.Vector3())
      const nom = `véhicule ${k}, roue en (${c.x.toFixed(2)} ; ${c.z.toFixed(2)})`
      // Ce qui est sous la roue : le premier solide hors du véhicule, sur un rayon vertical parti 1 m au-dessus de son bas
      const rayon = new THREE.Raycaster(new THREE.Vector3(c.x, b.min.y + 1, c.z), new THREE.Vector3(0, -1, 0))
      const sous = rayon.intersectObjects(solides, false).find(h => !dans(h.object, vehicule))
      if (!sous) defauts.push(`${nom} : rien dessous`)
      else if (Math.abs(b.min.y - sous.point.y) > 0.01) {
        const dessous = `${sous.object.userData.surface} dessous à ${sous.point.y.toFixed(3)} m`
        defauts.push(`${nom} : son bas à ${b.min.y.toFixed(3)} m, ${dessous}`)
      }
      // Aucun solide hors du véhicule n'entre dans la roue (sa boîte réduite d'1 cm)
      const reduite = b.clone().expandByScalar(-0.01)
      for (const s of solides) {
        if (dans(s, vehicule) || s.geometry.type === 'PlaneGeometry') continue
        const bs = boite(s)
        if (bs.intersectsBox(reduite)) {
          const coin = v => v.toArray().map(c => c.toFixed(2)).join(' ; ')
          defauts.push(`${nom} : entre dans un solide (${s.userData.surface}) de (${coin(bs.min)}) à (${coin(bs.max)})`)
        }
      }
    }
  })
  return { vehicules, defauts }
}

describe('M1 : les véhicules garés posent sur le sol, sans entrer dans le trottoir', () => {
  it('chaque roue touche ce qui est sous elle à 1 cm près, et aucun solide hors de son véhicule n\'y entre', () => {
    const { vehicules, defauts } = vehiculesGares(1)
    expect(vehicules, 'la camionnette et les deux voitures').toHaveLength(3)
    expect(defauts).toEqual([])
  })
})

describe('M6 : la voiture garée côté villa pose sur la chaussée, sans entrer dans le trottoir', () => {
  it('chaque roue touche la chaussée à 1 cm près, et aucun solide hors de la voiture n\'y entre', () => {
    const { vehicules, defauts } = vehiculesGares(6)
    expect(vehicules, 'la voiture').toHaveLength(1)
    expect(defauts).toEqual([])
  })
})
