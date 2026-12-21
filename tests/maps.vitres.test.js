import { describe, it, expect, vi, beforeEach } from 'vitest'
import * as THREE from 'three'

// Vitres de la carte (spec du lot 3, §2 c ; contrat du lot 4, K0 : dernierTirMortel.traversees ; plan du lot 3a, tâche
// A4). Une vitre laisse passer la balle comme le reste du verre (traversable), mais sa traversée est relevée sur la
// trajectoire : le rejeu de la kill-cam y fera ses éclats (la baie de M6, la cabine de la grue de M3, que les sous-lots
// 3b et 3c poseront). src/maps/prims.js la marque (vitre : plus solide, matière 'verre') et relève celles de la carte
// affichée (vitres), que main.js passe à la recherche du segment (impactSurSegment, src/shot/occlusion.js).
//
// Témoins (fonctions neuves : par mutation, vus rouges à la tâche A4) : une vitre restée solide (1 rouge), une liste
// des vitres qui survit à la carte d'avant (1 rouge).

vi.mock('../src/scene.js', async () => {
  const THREE = await import('three')
  return { scene: new THREE.Scene(), setLighting: () => {}, camera: new THREE.PerspectiveCamera(), sun: new THREE.DirectionalLight() }
})

const prims = await import('../src/maps/prims.js')
const maps = await import('../src/maps/index.js')
const { impactSurSegment } = await import('../src/shot/occlusion.js')
const { withSeed } = await import('../src/gfx/memtest.js')

const carreau = (z = -5) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 0.02), new THREE.MeshLambertMaterial())
  m.position.set(0, 1, z)
  return m
}
beforeEach(() => prims.clear())

describe('vitre : la balle la traverse, sa traversée est relevée', () => {
  it('ses maillages ne sont plus solides, leur matière est le verre ; la carte la relève parmi ses vitres', () => {
    const pane = prims.add(prims.vitre(prims.solide(carreau(), 'pierre')))
    expect(pane.userData.solid).toBeFalsy()
    expect(pane.userData.surface).toBe('verre')
    expect(maps.vitres()).toEqual([pane])
    expect(maps.solidMeshes()).not.toContain(pane)
  })

  it('un groupe : chacun de ses maillages', () => {
    const g = new THREE.Group()
    const a = carreau(), b = carreau(-6)
    g.add(a, b)
    prims.add(prims.vitre(g))
    expect(maps.vitres()).toEqual([a, b])
  })

  it('le verre traversable d\'avant (vitres des voitures, bouteilles) n\'est pas relevé : il ne laisse pas de trace', () => {
    prims.add(prims.traversable(carreau()))
    expect(maps.vitres()).toEqual([])
  })

  it('la carte suivante ne garde pas les vitres de la précédente (clear)', () => {
    prims.add(prims.vitre(carreau()))
    expect(maps.vitres()).toHaveLength(1)
    prims.clear()
    expect(maps.vitres()).toEqual([])
  })

  // Depuis la tâche 3b.11 du lot 3, M6 pose la baie de la villa (30 × 7,9 m, en z = −16,05) et les vitrages de
  // l'atelier du tireur (de part et d'autre de son ouverture, ses côtés, son fond, sa verrière) ; la cabine de la grue de
  // M3 viendra au sous-lot 3c. Témoins : la garde d'avant la tâche (aucune vitre nulle part) rouge sur la carte neuve de
  // M6, et celle-ci rouge sur la carte d'avant (aucune vitre).
  it('M6 pose sa baie et les vitrages de l\'atelier ; les autres cartes n\'en posent pas encore (3c pour M3)', () => {
    maps.MAP_BUILDERS.forEach((build, i) => {
      withSeed(1000 + i, build)
      if (i === 5) {
        const baie = maps.vitres().filter(v => new THREE.Box3().setFromObject(v).getSize(new THREE.Vector3()).x > 29)
        expect(baie, 'la baie de la villa').toHaveLength(1)
        const b = new THREE.Box3().setFromObject(baie[0])
        expect([b.min.x, b.max.x, b.min.z, b.max.z].map(v => +v.toFixed(2))).toEqual([-15, 15, -16.05, -16.05])
        expect(+(b.max.y - b.min.y).toFixed(2)).toBe(7.9)
        // le verre de l'atelier, d'un seul maillage, du bord du panneau relevé (z = 12,98) au fond de la verrière (z = 17)
        const atelier = maps.vitres().filter(v => new THREE.Box3().setFromObject(v).min.z > 12)
        expect(atelier, 'le verre de l\'atelier').toHaveLength(1)
        const a = new THREE.Box3().setFromObject(atelier[0])
        expect([a.min.x, a.max.x, a.min.z, a.max.z].map(v => +v.toFixed(2))).toEqual([-3, 3, 12.98, 17])
        expect(maps.vitres(), 'la baie et l\'atelier, rien d\'autre').toHaveLength(2)
      } else expect(maps.vitres(), `M${i + 1}`).toEqual([])
    })
  })

  // Le tir de M6 : de l'œil vers le milieu de la piste, la balle traverse la baie (relevée en z = −16,05), puis s'arrête
  // sur le parquet ; l'ouverture de l'atelier n'a pas de verre, rien n'est relevé avant la baie.
  it('M6 : de l\'œil vers le milieu de la piste, la traversée de la baie est relevée, puis le parquet', () => {
    const info = withSeed(1005, maps.MAP_BUILDERS[5])
    const oeil = new THREE.Vector3(...info.ancres.oeil)
    const piste = new THREE.Vector3(0, 0, -20)
    const ray = new THREE.Ray(oeil, piste.clone().sub(oeil).normalize())
    const r = impactSurSegment({ ray, longueur: oeil.distanceTo(piste) + 1, objets: maps.solidMeshes(), vitres: maps.vitres() })
    expect(r.traversees).toHaveLength(1)
    expect(r.traversees[0].point.z).toBeCloseTo(-16.05, 3)
    expect(r.traversees[0].surface).toBe('verre')
    expect(r.impact).toMatchObject({ kind: 'decor', surface: 'sol' })
    expect(r.impact.point.y).toBeCloseTo(0, 3)
    expect(r.impact.point.z).toBeCloseTo(-20, 2)
  })

  it('la recherche du segment relève la traversée d\'une vitre de la carte', () => {
    const pane = prims.add(prims.vitre(carreau(-5)))
    pane.updateMatrixWorld(true)
    const r = impactSurSegment({ ray: new THREE.Ray(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, -1)), longueur: 13, vitres: maps.vitres() })
    expect(r.impact).toBeNull()
    expect(r.traversees).toHaveLength(1)
    expect(r.traversees[0].point.z).toBeCloseTo(-4.99, 6)
  })
})
