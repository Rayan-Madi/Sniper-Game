// @vitest-environment node
import { describe, it, expect, beforeAll, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import * as THREE from 'three'
import { chargeurGltf } from '../../src/gfx/gltf.js'
import { MODELS } from '../../src/characters.js'

// Niveaux de détail des modèles livrés (spec du lot 5 §3.4 et §7 ; plan, tâche N1). Le pipeline (scripts/modeles.mjs,
// étape b) ajoute à chaque maillage dessiné deux maillages détachés, « <maillage>#n1 » et « <maillage>#n2 », qu'aucun
// nœud ne porte : mêmes accesseurs d'attributs, même matériau, même mode que la primitive du LOD0, un index neuf
// (simplificateur de meshoptimizer, 50 % puis 15 % des triangles, sans LockBorder). Ce qui ne se simplifie pas reprend
// l'index du LOD0 : une primitive de moins de 1 000 triangles (plancher), ou que le simplificateur ne réduit pas
// (mafia_boss, soupe de triangles à arêtes vives). Les cils (ChNN_Eyelashes) sont vides au LOD2 (index de 0 élément :
// three ne les dessine pas) et traités comme les autres au LOD1 (écart de N1, plan : leur retrait s'écarte de 5 à 11 mm
// de la peau, plus que la simplification du LOD1). Erreur relative de chaque niveau (celle qu'estime le simplificateur,
// ou le retrait des cils, rapportée à la hauteur du modèle en pose de liaison ; la plus grande de ses primitives) dans
// asset.extras.niveaux et dans le manifeste, avec le détail par primitive ; à côté, l'écart mesuré (plus grande
// distance d'un sommet du LOD0 à la surface du niveau), que le simplificateur sous-estime, dans
// asset.extras.ecartsNiveaux et le manifeste.
// Vérifié ici sur les fichiers livrés (public/models/, en-tête JSON et manifeste) et relus par le chargeur du jeu
// (chargeurGltf : GLTFLoader et décodeur meshopt), comme N2 les lira (parser.getDependency('mesh', i)) ; les écarts
// mesurés sont refaits ici, sur les positions de pose de liaison que three calcule, et comparés à ceux du manifeste.
// tests/modeles/sortie.test.js vérifie que ces fichiers sont, à l'octet près, ceux du pipeline.
//
// Témoins rouges (rapport de la tâche N1) : sorties de G3 (aucun niveau) ; pipeline sans plancher (la chemise de 992
// triangles de mafia_woman_02 simplifiée : 46 mm d'erreur au LOD2, 0,026306 × 1,7517 m mesurés par le témoin de N1,
// 55 mm selon le L1) ; niveaux construits avec leurs propres sommets ; écarts annoncés égaux aux erreurs du
// simplificateur.

const RACINE = resolve(__dirname, '../..')
const SORTIES = join(RACINE, 'public', 'models')
const SOURCES = join(RACINE, 'modeles', 'sources')
const NOMS = Object.values(MODELS).flatMap(c => (c.variants || [c]).map(v => v.url.split('/').pop()))
const BOSS = 'mafia_boss.glb'
const PLANCHER = 1000
const CILS = /_Eyelashes$/
const LONG = 300000

const enTete = chemin => { const b = readFileSync(chemin); return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8')) }
const manifeste = () => JSON.parse(readFileSync(join(SORTIES, 'modeles.json'), 'utf8'))
const tri = (json, p) => json.accessors[p.indices].count / 3

// Maillages d'un fichier : ceux que portent les nœuds (dessinés), et leurs niveaux, rangés par maillage dessiné
function lireNiveaux(json) {
  const portes = new Set(json.nodes.filter(n => n.mesh !== undefined).map(n => n.mesh))
  const dessines = [...portes].sort((a, b) => a - b).map(i => ({ i, ...json.meshes[i] }))
  const parNom = new Map(json.meshes.map((m, i) => [m.name, { i, ...m }]))
  return dessines.map(m => ({ lod0: m, n1: parNom.get(m.name + '#n1'), n2: parNom.get(m.name + '#n2') }))
}

const json = {}
beforeAll(() => { for (const nom of NOMS) json[nom] = enTete(join(SORTIES, nom)) })

describe('niveaux dans les fichiers livrés (en-tête JSON, manifeste)', () => {
  it('chaque maillage dessiné a ses deux niveaux « #n1 » et « #n2 », qu\'aucun nœud ne porte, rangés après les maillages dessinés', () => {
    for (const nom of NOMS) {
      const j = json[nom], niveaux = lireNiveaux(j)
      expect(niveaux.length, nom).toBeGreaterThan(0)
      expect(new Set(niveaux.map(n => n.lod0.name)).size, nom).toBe(niveaux.length)
      for (const { lod0, n1, n2 } of niveaux) {
        expect(n1, `${nom} ${lod0.name}#n1`).toBeDefined()
        expect(n2, `${nom} ${lod0.name}#n2`).toBeDefined()
        expect([n1.primitives.length, n2.primitives.length], `${nom} ${lod0.name}`).toEqual([lod0.primitives.length, lod0.primitives.length])
      }
      // rien d'autre : les maillages dessinés d'abord (leurs indices ne bougent pas), puis leurs niveaux
      expect(j.meshes.length, nom).toBe(3 * niveaux.length)
      expect(Math.max(...niveaux.map(n => n.lod0.i)), nom).toBe(niveaux.length - 1)
      expect(j.nodes.filter(n => n.mesh !== undefined).every(n => !/#n\d$/.test(j.meshes[n.mesh].name)), nom).toBe(true)
    }
  })

  it('aucun sommet neuf : chaque primitive d\'un niveau reprend les accesseurs d\'attributs, le matériau et le mode du LOD0, seul l\'index change', () => {
    for (const nom of NOMS) {
      const j = json[nom], niveaux = lireNiveaux(j)
      const attributsLod0 = new Set(niveaux.flatMap(n => n.lod0.primitives.flatMap(p => Object.values(p.attributes))))
      for (const { lod0, n1, n2 } of niveaux) {
        for (const niveau of [n1, n2]) {
          niveau.primitives.forEach((p, k) => {
            const q = lod0.primitives[k], ou = `${nom} ${niveau.name} primitive ${k}`
            expect(p.attributes, ou).toEqual(q.attributes)
            expect([p.material, p.mode ?? 4], ou).toEqual([q.material, q.mode ?? 4])
            expect(p.targets, ou).toBeUndefined()
            expect(j.accessors[p.indices].type, ou).toBe('SCALAR')
          })
        }
      }
      // toute donnée de sommet du fichier est celle du LOD0 : les niveaux n'en ajoutent aucune
      const attributs = new Set(j.meshes.flatMap(m => m.primitives.flatMap(p => Object.values(p.attributes))))
      expect([...attributs].sort((a, b) => a - b), nom).toEqual([...attributsLod0].sort((a, b) => a - b))
    }
  })

  it('triangles par niveau : LOD1 ≤ 55 %, LOD2 ≤ 20 % du LOD0 (hors mafia_boss), ceux du manifeste, LOD0 égal à la source', () => {
    const m = manifeste()
    for (const nom of NOMS) {
      const niveaux = lireNiveaux(json[nom])
      const t = ['lod0', 'n1', 'n2'].map(k => niveaux.reduce((s, n) => s + n[k].primitives.reduce((u, p) => u + tri(json[nom], p), 0), 0))
      expect(m.fichiers[nom].triangles, nom).toEqual(t)
      const source = enTete(join(SOURCES, nom))
      expect(t[0], nom).toBe(source.meshes.reduce((s, x) => s + x.primitives.reduce((u, p) => u + tri(source, p), 0), 0))
      if (nom === BOSS) continue
      expect(t[1] / t[0], nom).toBeLessThanOrEqual(0.55)
      expect(t[2] / t[0], nom).toBeLessThanOrEqual(0.20)
      expect(t[2], nom).toBeLessThan(t[1])
    }
  })

  it('plancher : une primitive de moins de 1 000 triangles n\'est pas simplifiée, ses niveaux reprennent l\'index du LOD0 (hors cils au LOD2)', () => {
    const vues = []
    for (const nom of NOMS) {
      for (const { lod0, n1, n2 } of lireNiveaux(json[nom])) {
        lod0.primitives.forEach((p, k) => {
          if (tri(json[nom], p) >= PLANCHER) return
          vues.push(`${nom} ${lod0.name}`)
          expect(n1.primitives[k].indices, `${nom} ${lod0.name}#n1`).toBe(p.indices)
          if (!CILS.test(lod0.name)) expect(n2.primitives[k].indices, `${nom} ${lod0.name}#n2`).toBe(p.indices)
        })
      }
    }
    // la chemise de 992 triangles de mafia_woman_02 en fait partie (simplifiée : 46 mm d'erreur au LOD2, témoin de N1 ;
    // 55 mm selon le L1, spec §3.4)
    expect(vues).toContain('mafia_woman_02.glb Ch07_Shirt')
    expect(vues).toContain('mafia_boss.glb vanguard_visor')
  })

  it('une primitive simplifiée a un index neuf à chaque niveau, plus court au LOD2 qu\'au LOD1', () => {
    for (const nom of NOMS) {
      if (nom === BOSS) continue
      for (const { lod0, n1, n2 } of lireNiveaux(json[nom])) {
        lod0.primitives.forEach((p, k) => {
          if (tri(json[nom], p) < PLANCHER) return
          const ou = `${nom} ${lod0.name} primitive ${k}`
          const i1 = n1.primitives[k].indices, i2 = n2.primitives[k].indices
          expect(new Set([p.indices, i1, i2]).size, ou).toBe(3)
          expect(tri(json[nom], n1.primitives[k]), ou).toBeLessThanOrEqual(Math.ceil(tri(json[nom], p) * 0.5))
          if (!CILS.test(lod0.name)) expect(tri(json[nom], n2.primitives[k]), ou).toBeLessThan(tri(json[nom], n1.primitives[k]))
        })
      }
    }
  })

  it('cils : vides au LOD2 (index de 0 élément) dans les 5 modèles qui en ont ; au LOD1, la règle de tous', () => {
    const avecCils = []
    for (const nom of NOMS) {
      for (const { lod0, n1, n2 } of lireNiveaux(json[nom])) {
        if (!CILS.test(lod0.name)) continue
        avecCils.push(nom)
        lod0.primitives.forEach((p, k) => {
          expect(json[nom].accessors[n2.primitives[k].indices].count, `${nom} ${lod0.name}#n2`).toBe(0)
          const t1 = tri(json[nom], n1.primitives[k]), t0 = tri(json[nom], p)
          expect(t1, `${nom} ${lod0.name}#n1`).toBeGreaterThan(0)
          if (t0 < PLANCHER) expect(n1.primitives[k].indices, `${nom} ${lod0.name}#n1`).toBe(p.indices)
          else expect(t1, `${nom} ${lod0.name}#n1`).toBeLessThanOrEqual(Math.ceil(t0 * 0.5))
        })
      }
    }
    expect(avecCils).toEqual(NOMS.filter(n => n !== BOSS && n !== 'mafia_henchman.glb'))
  })

  it('mafia_boss n\'est pas réductible : ses niveaux reprennent l\'index de son LOD0, erreurs nulles', () => {
    for (const { lod0, n1, n2 } of lireNiveaux(json[BOSS])) {
      lod0.primitives.forEach((p, k) => {
        expect([n1.primitives[k].indices, n2.primitives[k].indices], `${BOSS} ${lod0.name}`).toEqual([p.indices, p.indices])
      })
    }
    expect(json[BOSS].asset.extras.niveaux).toEqual([0, 0, 0])
  })

  it('erreurs relatives : asset.extras.niveaux = [0, e1, e2], celles du manifeste ; chacune la plus grande de ses primitives ; LOD1 ≤ 0,0015 ; LOD2 ≤ 0,005 par primitive simplifiée', () => {
    const m = manifeste()
    for (const nom of NOMS) {
      const { niveaux } = m.fichiers[nom]
      const e = json[nom].asset.extras.niveaux
      expect(e, nom).toEqual(niveaux.erreurs)
      expect(e, nom).toHaveLength(3)
      expect(e[0], nom).toBe(0)
      expect(e[2], nom).toBeGreaterThanOrEqual(e[1])
      expect(e[1], nom).toBeLessThanOrEqual(0.0015)
      // détail par primitive, dans l'ordre des maillages dessinés
      const attendues = lireNiveaux(json[nom]).flatMap(({ lod0 }) => lod0.primitives.map((_, k) => `${lod0.name} ${k}`))
      expect(niveaux.primitives.map(p => `${p.maillage} ${p.primitive}`), nom).toEqual(attendues)
      for (const k of [1, 2]) expect(e[k], `${nom} niveau ${k}`).toBe(Math.max(...niveaux.primitives.map(p => p.erreurs[k])))
      for (const p of niveaux.primitives) {
        const ou = `${nom} ${p.maillage} ${p.primitive}`
        expect(p.erreurs[0], ou).toBe(0)
        expect(p.regles, ou).toHaveLength(2)
        if (p.regles[1] === 'simplifiée') expect(p.erreurs[2], ou).toBeLessThanOrEqual(0.005)
        if (p.regles[1] === 'plancher' || p.regles[1] === 'non réductible') expect([p.erreurs[1], p.erreurs[2]], ou).toEqual([0, 0])
        if (p.regles[1] === 'vide') expect(p.erreurs[2], ou).toBeGreaterThan(0)
      }
      expect(niveaux.hauteur, nom).toBeGreaterThan(1.5)
      expect(niveaux.hauteur, nom).toBeLessThan(2.1)
    }
  })
})

// ── Relus par le chargeur du jeu (GLTFLoader sous Node : les textures échouent sans bruit ; il lit URL sur `self`) ──
const tamponDe = b => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)
const objets = o => (o.isMesh ? [o] : o.children.filter(c => c.isMesh))

// Positions de pose de liaison d'une géométrie, comme le nuanceur de three (skinning_vertex), sur le squelette au repos
function positionsLiaison(m) {
  m.updateMatrixWorld(true)
  m.skeleton.update()
  const parOs = m.skeleton.bones.map((_, i) => new THREE.Matrix4().fromArray(m.skeleton.boneMatrices, i * 16)
    .premultiply(m.bindMatrixInverse).premultiply(m.matrixWorld).multiply(m.bindMatrix))
  const p = m.geometry.attributes.position, j = m.geometry.attributes.skinIndex, w = m.geometry.attributes.skinWeight
  const s = new Float64Array(p.count * 3), v = new THREE.Vector3(), t = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) {
    v.set(p.getX(i), p.getY(i), p.getZ(i))
    let x = 0, y = 0, z = 0
    for (const [ji, wi] of [[j.getX(i), w.getX(i)], [j.getY(i), w.getY(i)], [j.getZ(i), w.getZ(i)], [j.getW(i), w.getW(i)]]) {
      if (!wi) continue
      t.copy(v).applyMatrix4(parOs[ji])
      x += wi * t.x; y += wi * t.y; z += wi * t.z
    }
    s[i * 3] = x; s[i * 3 + 1] = y; s[i * 3 + 2] = z
  }
  return s
}

// Distance d'un point à un triangle (point le plus proche, Ericson, « Real-Time Collision Detection », 5.1.5)
function distanceTriangle(px, py, pz, P, a, b, c) {
  const ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2]
  const abx = P[b * 3] - ax, aby = P[b * 3 + 1] - ay, abz = P[b * 3 + 2] - az
  const acx = P[c * 3] - ax, acy = P[c * 3 + 1] - ay, acz = P[c * 3 + 2] - az
  const apx = px - ax, apy = py - ay, apz = pz - az
  const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz
  if (d1 <= 0 && d2 <= 0) return Math.hypot(apx, apy, apz)
  const bpx = px - P[b * 3], bpy = py - P[b * 3 + 1], bpz = pz - P[b * 3 + 2]
  const d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz
  if (d3 >= 0 && d4 <= d3) return Math.hypot(bpx, bpy, bpz)
  const vc = d1 * d4 - d3 * d2
  if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); return Math.hypot(apx - v * abx, apy - v * aby, apz - v * abz) }
  const cpx = px - P[c * 3], cpy = py - P[c * 3 + 1], cpz = pz - P[c * 3 + 2]
  const d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz
  if (d6 >= 0 && d5 <= d6) return Math.hypot(cpx, cpy, cpz)
  const vb = d5 * d2 - d1 * d6
  if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); return Math.hypot(apx - w * acx, apy - w * acy, apz - w * acz) }
  const va = d3 * d6 - d5 * d4
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const w = (d4 - d3) / ((d4 - d3) + (d5 - d6))
    return Math.hypot(bpx - w * (P[c * 3] - P[b * 3]), bpy - w * (P[c * 3 + 1] - P[b * 3 + 1]), bpz - w * (P[c * 3 + 2] - P[b * 3 + 2]))
  }
  const den = 1 / (va + vb + vc), v = vb * den, w = vc * den
  return Math.hypot(apx - abx * v - acx * w, apy - aby * v - acy * w, apz - abz * v - acz * w)
}

// Plus grande distance d'un sommet utilisé par `index0` (positions P) à la surface des triangles de `surfaces`
// ([{ P, index }]) : grille de mailles de 1 cm, recherche par couronnes jusqu'à ce que la distance trouvée soit sous le
// rayon parcouru
function eloignementMesure(P, index0, surfaces) {
  const M = 0.01, K = 4096, cle = (x, y, z) => ((x + K) * 2 * K + (y + K)) * 2 * K + (z + K), grille = new Map()
  surfaces.forEach(({ P: Q, index }, n) => {
    for (let t = 0; t < index.length; t += 3) {
      let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]
      for (let s = 0; s < 3; s++) for (let a = 0; a < 3; a++) { const v = Q[index[t + s] * 3 + a]; lo[a] = Math.min(lo[a], v); hi[a] = Math.max(hi[a], v) }
      lo = lo.map(v => Math.floor(v / M)); hi = hi.map(v => Math.floor(v / M))
      for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) {
        const c = cle(x, y, z)
        if (!grille.has(c)) grille.set(c, [])
        grille.get(c).push([n, t])
      }
    }
  })
  let max = 0
  for (const i of new Set(index0)) {
    const px = P[i * 3], py = P[i * 3 + 1], pz = P[i * 3 + 2]
    const ix = Math.floor(px / M), iy = Math.floor(py / M), iz = Math.floor(pz / M)
    let meilleur = Infinity
    for (let r = 0; r < 64; r++) {
      for (let x = ix - r; x <= ix + r; x++) for (let y = iy - r; y <= iy + r; y++) for (let z = iz - r; z <= iz + r; z++) {
        if (Math.max(Math.abs(x - ix), Math.abs(y - iy), Math.abs(z - iz)) !== r) continue
        for (const [n, t] of grille.get(cle(x, y, z)) || []) {
          const { P: Q, index } = surfaces[n]
          meilleur = Math.min(meilleur, distanceTriangle(px, py, pz, Q, index[t], index[t + 1], index[t + 2]))
        }
      }
      if (meilleur < r * M) break
    }
    max = Math.max(max, meilleur)
  }
  return max
}

describe('niveaux relus par le chargeur du jeu (chargeurGltf, parser.getDependency)', () => {
  const lus = {}   // nom → { gltf, niveaux: [{ nom, lod0: [Mesh], n1: [Mesh], n2: [Mesh] }] }
  beforeAll(async () => {
    vi.stubGlobal('self', globalThis)
    const muets = [vi.spyOn(console, 'error').mockImplementation(() => {}), vi.spyOn(console, 'warn').mockImplementation(() => {})]
    try {
      const chargeur = await chargeurGltf()
      for (const nom of NOMS) {
        const gltf = await chargeur.parseAsync(tamponDe(readFileSync(join(SORTIES, nom))), '')
        const dessines = new Map()
        gltf.scene.traverse(o => { if (o.isSkinnedMesh) dessines.set(o.geometry, o) })
        const niveaux = []
        for (const { lod0, n1, n2 } of lireNiveaux(json[nom])) {
          const [a, b, c] = await Promise.all([lod0.i, n1.i, n2.i].map(i => gltf.parser.getDependency('mesh', i)))
          niveaux.push({ nom: lod0.name, lod0: objets(a).map(m => dessines.get(m.geometry) || m), n1: objets(b), n2: objets(c) })
        }
        lus[nom] = { gltf, niveaux }
      }
    } finally {
      muets.forEach(s => s.mockRestore())
      vi.unstubAllGlobals()
    }
  }, LONG)

  it('chaque niveau : une géométrie qui partage les attributs du LOD0 (mêmes objets), son propre index dans les sommets ; la même géométrie quand l\'index est celui du LOD0', () => {
    for (const nom of NOMS) {
      for (const { nom: maillage, lod0, n1, n2 } of lus[nom].niveaux) {
        expect([n1.length, n2.length], `${nom} ${maillage}`).toEqual([lod0.length, lod0.length])
        lod0.forEach((m0, k) => {
          expect(m0.isSkinnedMesh, `${nom} ${maillage}`).toBe(true)
          for (const [n, niveau] of [[1, n1[k]], [2, n2[k]]]) {
            const g0 = m0.geometry, g = niveau.geometry, ou = `${nom} ${maillage}#n${n} primitive ${k}`
            expect(Object.keys(g.attributes).sort(), ou).toEqual(Object.keys(g0.attributes).sort())
            for (const a of Object.keys(g0.attributes)) expect(g.attributes[a], `${ou} ${a}`).toBe(g0.attributes[a])
            const p0 = json[nom].meshes.find(x => x.name === maillage).primitives[k]
            const p = json[nom].meshes.find(x => x.name === `${maillage}#n${n}`).primitives[k]
            if (p.indices === p0.indices) expect(g, ou).toBe(g0)
            else {
              expect(g, ou).not.toBe(g0)
              expect(g.index.count, ou).toBe(json[nom].accessors[p.indices].count)
              let max = -1
              for (let i = 0; i < g.index.count; i++) max = Math.max(max, g.index.getX(i))
              expect(max, ou).toBeLessThan(g0.attributes.position.count)
            }
          }
        })
      }
    }
  })

  it('la scène chargée ne dessine que le LOD0 (les niveaux ne sont pas encore choisis au rendu, tâche N2)', () => {
    for (const nom of NOMS) {
      const dessines = []
      lus[nom].gltf.scene.traverse(o => { if (o.isMesh) dessines.push(o.geometry) })
      const lod0 = lus[nom].niveaux.flatMap(n => n.lod0.map(m => m.geometry))
      expect(dessines.length, nom).toBe(lod0.length)
      expect(new Set(dessines), nom).toEqual(new Set(lod0))
    }
  })

  it('écarts mesurés en pose de liaison, refaits ici sur les modèles relus par le jeu : ceux du manifeste et d\'asset.extras.ecartsNiveaux (à 1 % et 0,02 mm près) ; retrait des cils : leur erreur', () => {
    const m = manifeste(), ecarts = []
    let mesures = 0
    for (const nom of NOMS) {
      const { hauteur, primitives, ecarts: parNiveau } = m.fichiers[nom].niveaux
      expect(json[nom].asset.extras.ecartsNiveaux, nom).toEqual(parNiveau)
      for (const k of [1, 2]) expect(parNiveau[k], `${nom} niveau ${k}`).toBe(Math.max(...primitives.map(p => p.ecarts[k])))
      const surfaces = lus[nom].niveaux.flatMap(({ nom: maillage, lod0 }) => lod0.map((m0, k) => ({ maillage, k, P: positionsLiaison(m0), index: m0.geometry.index.array })))
      for (const { nom: maillage, lod0, n1, n2 } of lus[nom].niveaux) {
        lod0.forEach((m0, k) => {
          const detail = primitives.find(p => p.maillage === maillage && p.primitive === k)
          const ici = surfaces.find(s => s.maillage === maillage && s.k === k)
          for (const [n, niveau] of [[1, n1[k]], [2, n2[k]]]) {
            const regle = detail.regles[n - 1]
            if (regle === 'plancher' || regle === 'non réductible') { expect(detail.ecarts[n], `${nom} ${maillage} ${k}`).toBe(0); continue }
            const mesure = regle === 'vide'
              ? eloignementMesure(ici.P, ici.index, surfaces.filter(s => s !== ici))
              : eloignementMesure(ici.P, ici.index, [{ P: ici.P, index: niveau.geometry.index.array }])
            if (regle === 'vide') expect(detail.erreurs[n], `${nom} ${maillage} ${k}`).toBe(detail.ecarts[n])
            const annonce = detail.ecarts[n] * hauteur
            mesures++
            if (!(Math.abs(mesure - annonce) <= 0.01 * mesure + 0.00002)) ecarts.push(`${nom} ${maillage}#n${n} ${k} : ${(mesure * 1000).toFixed(3)} mm mesurés, ${(annonce * 1000).toFixed(3)} mm annoncés`)
          }
        })
      }
    }
    expect(mesures).toBeGreaterThan(50)
    expect(ecarts).toEqual([])
  }, LONG)
})
