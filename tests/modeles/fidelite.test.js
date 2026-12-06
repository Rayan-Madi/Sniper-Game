// @vitest-environment node
import { describe, it, expect, beforeAll, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import * as THREE from 'three'
import { chargeurGltf } from '../../src/gfx/gltf.js'
import { prefixeDe, composerClips } from '../../src/gfx/clips.js'
import { MODELS } from '../../src/characters.js'

// Fidélité des modèles livrés contre leurs sources (spec du lot 5 §3.3, étape B, et §7 ; plan, tâche G3) : chaque
// modèle de public/models/ et sa source de modeles/sources/, lus comme le jeu les lit (chargeurGltf : GLTFLoader et
// décodeur meshopt de three), le premier composé avec animations/clips_mixamo.glb (composerClips) :
// - même structure : mêmes maillages dessinés (noms, dans l'ordre), même nombre de triangles, même matériau et mêmes os
//   (noms, dans l'ordre) pour chacun ; mêmes noms de clips, dans l'ordre ;
// - sommets : `reorder` change leur ordre, chaque sommet livré est donc apparié au sommet de la source le plus proche
//   (position en pose de liaison, dans le monde, puis coordonnées de texture et normale, qui départagent les sommets
//   d'une couture). Positions à 0,2 mm, normales à 2° (octaédriques sur 8 bits) et coordonnées de texture à 2,5e-4 (12
//   bits : un seizième de texel d'une texture de 512) ; les triangles livrés, relus par cet appariement, sont ceux de la
//   source (sens gardé, rotation permise : le codec des triangles en fait tourner) ; aucun sommet de la source n'est
//   perdu. Les sommets de la source qui ne diffèrent que par une normale à moins de 4° (même position, mêmes
//   coordonnées, mêmes os et poids : les faces à plat de Ch07_Shirt, par exemple) comptent pour un : les normales sur 8
//   bits ne les départagent plus, et l'appariement peut prendre l'un pour l'autre (relevé à G3 : la correspondance
//   exacte, portée par un attribut d'identifiant à travers l'étape B, garde tous les triangles des 7 modèles) ;
// - poses : les mêmes sommets, animés (Talk à 0,3 s, Death à 0,6 s), à 2,5 mm (positions, poids sur 8 bits, rotations
//   des clips sur 16 bits, hanches en exponentiel sur 12 bits, tout compris). Ce sont les poids sur 8 bits de la spec
//   (§3.3, étape B) qui coûtent : relevé à G3, jusqu'à 2,33 mm (gangster_man_01, Ch33_Body, Talk), et 0,11 mm au plus
//   avec les poids de la source. Le critère de la spec, hanches et pieds à 1 mm, est dans tests/modeles/sortie.test.js.
// Les positions en pose de liaison passent par le squelette (matrices inverses de liaison) : la quantification les
// range dans une boîte [-1, 1] et reporte son échelle et son décalage dans ces matrices (quantize de gltf-transform).
//
// Témoins rouges (rapport de la tâche G3) : sorties écrites avec des positions sur 10 bits au lieu de 14 (environ 1,9 mm
// d'erreur) ; sorties aux triangles retournés ; vert sur les sorties de l'étape A (sans perte), avant et après.

const RACINE = resolve(__dirname, '../..')
const SORTIES = join(RACINE, 'public', 'models')
const SOURCES = join(RACINE, 'modeles', 'sources')
const NOMS = Object.values(MODELS).flatMap(c => (c.variants || [c]).map(v => v.url.split('/').pop()))
const LONG = 300000

const TOL = { positionM: 0.0002, normaleDeg: 2, uv: 2.5e-4, poseM: 0.0025 }
const POSES = [['Talk', 0.3], ['Death', 0.6]]

const tamponDe = octets => octets.buffer.slice(octets.byteOffset, octets.byteOffset + octets.byteLength)
async function lire(chargeur, chemin) { return chargeur.parseAsync(tamponDe(readFileSync(chemin)), '') }

// Maillages dessinés d'une scène, dans l'ordre du parcours
function maillages(scene) {
  const liste = []
  scene.traverse(o => { if (o.isSkinnedMesh) liste.push(o) })
  return liste
}
const triangles = m => (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3

// Positions dans le monde des sommets d'un maillage animé, telles que le nuanceur de three les calcule (skinning_vertex) :
// matrixWorld × bindMatrixInverse × Σ poids × (matrice de l'os × bindMatrix × sommet). Lues avec getX… (dénormalisées).
function positionsMonde(m) {
  m.updateMatrixWorld(true)
  m.skeleton.update()
  const parOs = m.skeleton.bones.map((_, i) => new THREE.Matrix4().fromArray(m.skeleton.boneMatrices, i * 16)
    .premultiply(m.bindMatrixInverse).premultiply(m.matrixWorld).multiply(m.bindMatrix))
  const p = m.geometry.attributes.position, j = m.geometry.attributes.skinIndex, w = m.geometry.attributes.skinWeight
  const sortie = new Float64Array(p.count * 3), v = new THREE.Vector3(), t = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) {
    v.set(p.getX(i), p.getY(i), p.getZ(i))
    let x = 0, y = 0, z = 0
    for (const [ji, wi] of [[j.getX(i), w.getX(i)], [j.getY(i), w.getY(i)], [j.getZ(i), w.getZ(i)], [j.getW(i), w.getW(i)]]) {
      if (!wi) continue
      t.copy(v).applyMatrix4(parOs[ji])
      x += wi * t.x; y += wi * t.y; z += wi * t.z
    }
    sortie[i * 3] = x; sortie[i * 3 + 1] = y; sortie[i * 3 + 2] = z
  }
  return sortie
}

function normales(m) {
  const n = m.geometry.attributes.normal, s = new Float64Array(n.count * 3), v = new THREE.Vector3()
  for (let i = 0; i < n.count; i++) {
    v.set(n.getX(i), n.getY(i), n.getZ(i)).normalize()
    s[i * 3] = v.x; s[i * 3 + 1] = v.y; s[i * 3 + 2] = v.z
  }
  return s
}
function uvs(m) {
  const u = m.geometry.attributes.uv, s = new Float64Array(u.count * 2)
  for (let i = 0; i < u.count; i++) { s[i * 2] = u.getX(i); s[i * 2 + 1] = u.getY(i) }
  return s
}
const angleDeg = (a, i, b, k) => Math.acos(Math.min(1, Math.max(-1, a[i * 3] * b[k * 3] + a[i * 3 + 1] * b[k * 3 + 1] + a[i * 3 + 2] * b[k * 3 + 2]))) * 180 / Math.PI
const distance = (a, i, b, k) => Math.hypot(a[i * 3] - b[k * 3], a[i * 3 + 1] - b[k * 3 + 1], a[i * 3 + 2] - b[k * 3 + 2])
const ecartUv = (a, i, b, k) => Math.max(Math.abs(a[i * 2] - b[k * 2]), Math.abs(a[i * 2 + 1] - b[k * 2 + 1]))

// Grille des sommets de la source, mailles de 1 mm ; clé numérique (±5 m de chaque côté)
const MAILLE = 0.001, K = 10001, DEMI = 5000
const cle = (ix, iy, iz) => ((ix + DEMI) * K + (iy + DEMI)) * K + (iz + DEMI)
function grille(pos) {
  const g = new Map()
  for (let i = 0; i < pos.length / 3; i++) {
    const c = cle(Math.floor(pos[i * 3] / MAILLE), Math.floor(pos[i * 3 + 1] / MAILLE), Math.floor(pos[i * 3 + 2] / MAILLE))
    if (!g.has(c)) g.set(c, [])
    g.get(c).push(i)
  }
  return g
}

// Appariement de chaque sommet livré à un sommet de la source : parmi ceux des mailles voisines (rayon de 1, puis de 3
// mailles), le meilleur score position / 0,2 mm + coordonnées de texture / 2,5e-4 + angle des normales / 2°. Rend, par
// sommet livré, l'indice apparié (ou -1 au-delà de 3 mm) et l'écart de position.
function apparier(src, liv) {
  const g = grille(src.pos), n = liv.pos.length / 3
  const indice = new Int32Array(n).fill(-1), ecart = new Float64Array(n).fill(Infinity)
  for (let i = 0; i < n; i++) {
    const ix = Math.floor(liv.pos[i * 3] / MAILLE), iy = Math.floor(liv.pos[i * 3 + 1] / MAILLE), iz = Math.floor(liv.pos[i * 3 + 2] / MAILLE)
    for (const r of [1, 3]) {
      let meilleur = Infinity
      for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (let c = -r; c <= r; c++) {
        for (const k of g.get(cle(ix + a, iy + b, iz + c)) || []) {
          const d = distance(liv.pos, i, src.pos, k)
          const score = d / TOL.positionM + ecartUv(liv.uv, i, src.uv, k) / TOL.uv + angleDeg(liv.nor, i, src.nor, k) / TOL.normaleDeg
          if (score < meilleur) { meilleur = score; indice[i] = k; ecart[i] = d }
        }
      }
      if (indice[i] >= 0) break
    }
  }
  return { indice, ecart }
}

// Identifiant d'un sommet de la source : le plus petit des sommets que la quantification ne départage plus du sien, à
// deux fois chaque tolérance près (position, coordonnées, normale) et à 2/255 près pour le poids de chaque os (voir
// l'en-tête). src : ses positions en pose de liaison, normales et coordonnées (comme pour l'appariement).
function identifiants(m, src) {
  const a = m.geometry.attributes, n = a.position.count, g = grille(src.pos), id = new Int32Array(n)
  const influences = i => {
    const r = new Map()
    for (const [j, w] of [[a.skinIndex.getX(i), a.skinWeight.getX(i)], [a.skinIndex.getY(i), a.skinWeight.getY(i)],
      [a.skinIndex.getZ(i), a.skinWeight.getZ(i)], [a.skinIndex.getW(i), a.skinWeight.getW(i)]]) if (w > 0) r.set(j, (r.get(j) || 0) + w)
    return r
  }
  const memesOs = (i, k) => {
    const x = influences(i), y = influences(k)
    return [...new Set([...x.keys(), ...y.keys()])].every(j => Math.abs((x.get(j) || 0) - (y.get(j) || 0)) <= 2 / 255)
  }
  for (let i = 0; i < n; i++) {
    id[i] = i
    const ix = Math.floor(src.pos[i * 3] / MAILLE), iy = Math.floor(src.pos[i * 3 + 1] / MAILLE), iz = Math.floor(src.pos[i * 3 + 2] / MAILLE)
    for (let p = -1; p <= 1; p++) for (let q = -1; q <= 1; q++) for (let r = -1; r <= 1; r++) {
      for (const k of g.get(cle(ix + p, iy + q, iz + r)) || []) {
        if (k >= id[i] || id[k] !== k) continue
        if (distance(src.pos, i, src.pos, k) <= 2 * TOL.positionM && ecartUv(src.uv, i, src.uv, k) <= 2 * TOL.uv &&
          angleDeg(src.nor, i, src.nor, k) <= 2 * TOL.normaleDeg && memesOs(i, k)) id[i] = k
      }
    }
  }
  return id
}
// Triangles d'un maillage, chacun écrit par la plus petite de ses trois rotations (sens gardé ; la plus petite au sens
// lexicographique, pas seulement celle qui commence par le plus petit sommet : un triangle dont deux sommets ont le même
// identifiant en a deux), comptés
function lesTriangles(m, nomme) {
  const ix = m.geometry.index, compte = new Map()
  const avant = (x, y) => x[0] - y[0] || x[1] - y[1] || x[2] - y[2]
  for (let t = 0; t < ix.count / 3; t++) {
    const s = [nomme(ix.getX(t * 3)), nomme(ix.getX(t * 3 + 1)), nomme(ix.getX(t * 3 + 2))]
    const k = [0, 1, 2].map(r => [s[r], s[(r + 1) % 3], s[(r + 2) % 3]]).sort(avant)[0].join(',')
    compte.set(k, (compte.get(k) || 0) + 1)
  }
  return compte
}

function poser(scene, clips, [nomClip, t]) {
  const melangeur = new THREE.AnimationMixer(scene)
  melangeur.clipAction(clips.find(c => c.name === nomClip)).play()
  melangeur.setTime(t)
  scene.updateMatrixWorld(true)
  return () => { melangeur.stopAllAction(); melangeur.uncacheRoot(scene); scene.updateMatrixWorld(true) }
}

const lus = {}
beforeAll(async () => {
  vi.stubGlobal('self', globalThis)
  const muets = [vi.spyOn(console, 'error').mockImplementation(() => {}), vi.spyOn(console, 'warn').mockImplementation(() => {})]
  try {
    const chargeur = await chargeurGltf()
    const communs = (await lire(chargeur, join(SORTIES, 'animations', 'clips_mixamo.glb'))).animations
    for (const nom of NOMS) {
      const source = await lire(chargeur, join(SOURCES, nom))
      const livre = await lire(chargeur, join(SORTIES, nom))
      lus[nom] = { source, livre, clips: composerClips(livre.animations, communs, prefixeDe(livre.scene)) }
    }
  } finally {
    muets.forEach(s => s.mockRestore())
    vi.unstubAllGlobals()
  }
}, LONG)

describe('structure', () => {
  it('les 7 modèles de MODELS', () => {
    expect(Object.keys(lus)).toEqual(NOMS)
  })

  it('mêmes maillages dessinés, même nombre de triangles, même matériau et mêmes os pour chacun ; mêmes clips', () => {
    const decrire = scene => maillages(scene).map(m => ({
      nom: m.name, triangles: triangles(m), materiau: m.material.name, os: m.skeleton.bones.map(b => b.name),
    }))
    for (const nom of NOMS) {
      const { source, livre, clips } = lus[nom]
      // un maillage dessiné par primitive de la source (en-tête JSON du GLB) : la comparaison ne passe pas à vide
      const octets = readFileSync(join(SOURCES, nom))
      const json = JSON.parse(octets.subarray(20, 20 + octets.readUInt32LE(12)).toString('utf8'))
      expect(maillages(source.scene).length, nom).toBe(json.meshes.reduce((s, m) => s + m.primitives.length, 0))
      expect(decrire(livre.scene), nom).toEqual(decrire(source.scene))
      expect(clips.map(c => c.name), nom).toEqual(source.animations.map(c => c.name))
    }
  })
})

describe('sommets contre les sources', () => {
  const releves = {}   // nom → par maillage : { appariement, src, liv }
  beforeAll(() => {
    for (const nom of NOMS) {
      const { source, livre } = lus[nom]
      source.scene.updateMatrixWorld(true); livre.scene.updateMatrixWorld(true)
      const ms = maillages(source.scene), ml = maillages(livre.scene)
      releves[nom] = ms.map((s, i) => {
        const l = ml[i]
        const src = { pos: positionsMonde(s), nor: normales(s), uv: uvs(s) }
        const liv = { pos: positionsMonde(l), nor: normales(l), uv: uvs(l) }
        return { nom: s.name, s, l, src, liv, ...apparier(src, liv) }
      })
    }
  }, LONG)

  it('chaque sommet livré est apparié (la comparaison ne passe pas à vide)', () => {
    let sommets = 0
    for (const nom of NOMS) {
      expect(releves[nom].length, nom).toBe(maillages(lus[nom].livre.scene).length)
      for (const { l, indice } of releves[nom]) { expect(indice.length).toBe(l.geometry.attributes.position.count); sommets += indice.length }
    }
    expect(sommets).toBeGreaterThan(200000)   // 213 743 sommets dans les 7 sources
  })

  it('positions en pose de liaison à 0,2 mm, normales à 2°, coordonnées de texture à 2,5e-4', () => {
    const ecarts = []
    for (const nom of NOMS) {
      for (const { nom: m, src, liv, indice, ecart } of releves[nom]) {
        let pos = 0, nor = 0, uv = 0, horsPos = 0, horsNor = 0, horsUv = 0
        for (let i = 0; i < indice.length; i++) {
          const k = indice[i]
          if (k < 0) { pos = Infinity; horsPos++; continue }
          const a = angleDeg(liv.nor, i, src.nor, k), u = ecartUv(liv.uv, i, src.uv, k)
          pos = Math.max(pos, ecart[i]); nor = Math.max(nor, a); uv = Math.max(uv, u)
          if (ecart[i] > TOL.positionM) horsPos++
          if (a > TOL.normaleDeg) horsNor++
          if (u > TOL.uv) horsUv++
        }
        if (horsPos) ecarts.push(`${nom} ${m} : positions jusqu'à ${Number.isFinite(pos) ? (pos * 1000).toFixed(2) + ' mm' : 'plus de 3 mm'} (${horsPos} sommets au-delà de 0,2 mm)`)
        if (horsNor) ecarts.push(`${nom} ${m} : normales jusqu'à ${nor.toFixed(2)}° (${horsNor} sommets au-delà de 2°)`)
        if (horsUv) ecarts.push(`${nom} ${m} : coordonnées de texture jusqu'à ${uv.toExponential(2)} (${horsUv} sommets)`)
      }
    }
    expect(ecarts).toEqual([])
  })

  it('les triangles livrés sont ceux de la source, sens gardé ; aucun sommet utilisé de la source n\'est perdu', () => {
    const ecarts = []
    for (const nom of NOMS) {
      for (const { nom: m, s, l, src, indice } of releves[nom]) {
        const id = identifiants(s, src)
        const attendus = lesTriangles(s, k => id[k])
        const lus = lesTriangles(l, k => (indice[k] < 0 ? -1 - k : id[indice[k]]))
        let manquants = 0
        for (const [k, n] of attendus) manquants += Math.max(0, n - (lus.get(k) || 0))
        let enTrop = 0
        for (const [k, n] of lus) enTrop += Math.max(0, n - (attendus.get(k) || 0))
        if (manquants || enTrop) ecarts.push(`${nom} ${m} : ${manquants} triangles de la source absents, ${enTrop} en trop`)
      }
    }
    expect(ecarts).toEqual([])
  })

  it('poses (Talk à 0,3 s, Death à 0,6 s) : chaque sommet livré à 2,5 mm de son sommet de la source (poids sur 8 bits)', () => {
    const ecarts = []
    for (const nom of NOMS) {
      const { source, livre, clips } = lus[nom]
      for (const pose of POSES) {
        const finS = poser(source.scene, source.animations, pose), finL = poser(livre.scene, clips, pose)
        for (const { nom: m, s, l, indice } of releves[nom]) {
          const ps = positionsMonde(s), pl = positionsMonde(l)
          let max = 0, hors = 0
          for (let i = 0; i < indice.length; i++) {
            const d = indice[i] < 0 ? Infinity : distance(pl, i, ps, indice[i])
            if (d > max) max = d
            if (d > TOL.poseM) hors++
          }
          if (hors) ecarts.push(`${nom} ${m} ${pose[0]} : jusqu'à ${(max * 1000).toFixed(2)} mm (${hors} sommets au-delà de 2,5 mm)`)
        }
        finS(); finL()
      }
    }
    expect(ecarts).toEqual([])
  })
})
