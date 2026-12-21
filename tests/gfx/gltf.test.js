// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { Document, NodeIO } from '@gltf-transform/core'
import { EXTMeshoptCompression } from '@gltf-transform/extensions'
import { MeshoptEncoder } from 'meshoptimizer'

// Chargeur des modèles à la demande (spec du lot 5 §3.5 ; plan, tâche G2) : src/gfx/gltf.js importe GLTFLoader, le
// décodeur meshopt de three et SkeletonUtils par import(), hors du JS de démarrage (scripts/budgets.mjs,
// INTERDITS_AU_DEMARRAGE), et rend un GLTFLoader équipé du décodeur, prêt : les modèles compressés par le pipeline
// (EXT_meshopt_compression, requise) se lisent. Le même chargeur sert le jeu et les tests qui lisent les vrais modèles
// (tests/shot/glb-bones.test.js, tests/modeles/sortie.test.js) : un test ne peut plus passer pendant que le jeu échoue.
//
// Témoins rouges : chargeur sans setMeshoptDecoder (erreur « setMeshoptDecoder must be called before loading
// compressed files », GLTFLoader.js:1621) ; chargeur non mémorisé (deux chargeurs) ; échec mémorisé (l'import qui
// échoue une fois échoue pour toute la session) ; imports statiques de src/characters.js:2-3 (avant la tâche G2).

const RACINE = resolve(__dirname, '../..')
const charger = async () => { vi.resetModules(); return import('../../src/gfx/gltf.js') }

// Un triangle dans un GLB compressé comme ceux du pipeline (EXT_meshopt_compression requise, aucun filtre)
async function triangleCompresse() {
  await MeshoptEncoder.ready
  const doc = new Document()
  const tampon = doc.createBuffer()
  const position = doc.createAccessor().setType('VEC3').setArray(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0])).setBuffer(tampon)
  const index = doc.createAccessor().setType('SCALAR').setArray(new Uint16Array([0, 1, 2])).setBuffer(tampon)
  const maillage = doc.createMesh('triangle').addPrimitive(doc.createPrimitive().setAttribute('POSITION', position).setIndices(index))
  doc.createScene().addChild(doc.createNode('noeud').setMesh(maillage))
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE })
  const glb = await new NodeIO().registerExtensions([EXTMeshoptCompression]).registerDependencies({ 'meshopt.encoder': MeshoptEncoder }).writeBinary(doc)
  const json = JSON.parse(Buffer.from(glb.subarray(20, 20 + Buffer.from(glb).readUInt32LE(12))).toString('utf8'))
  expect(json.extensionsRequired).toContain('EXT_meshopt_compression')
  return glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength)
}

describe('chargeurGltf', () => {
  afterEach(() => { vi.doUnmock('three/examples/jsm/loaders/GLTFLoader.js'); vi.resetModules() })

  it('rend un GLTFLoader équipé du décodeur meshopt prêt, qui lit un GLB compressé', async () => {
    const { chargeurGltf } = await charger()
    const chargeur = await chargeurGltf()
    const gltf = await chargeur.parseAsync(await triangleCompresse(), '')
    let geometrie = null
    gltf.scene.traverse(o => { if (o.isMesh) geometrie = o.geometry })
    expect(Array.from(geometrie.attributes.position.array)).toEqual([0, 0, 0, 1, 0, 0, 0, 1, 0])
    expect(Array.from(geometrie.index.array)).toEqual([0, 1, 2])
  })

  it('mémorisé : un seul chargeur pour la session', async () => {
    const { chargeurGltf } = await charger()
    const [a, b] = await Promise.all([chargeurGltf(), chargeurGltf()])
    expect(a).toBe(b)
    expect(await chargeurGltf()).toBe(a)
  })

  it('un import en échec rejette sans être mémorisé : l\'appel suivant réessaie', async () => {
    vi.doMock('three/examples/jsm/loaders/GLTFLoader.js', () => { throw new Error('morceau introuvable') })
    const { chargeurGltf } = await charger()
    await expect(chargeurGltf()).rejects.toThrow()
    vi.doUnmock('three/examples/jsm/loaders/GLTFLoader.js')
    const chargeur = await chargeurGltf()
    expect(typeof chargeur.parseAsync).toBe('function')
  })
})

describe('outilsSquelette', () => {
  it('rend clone de SkeletonUtils, mémorisé', async () => {
    const { outilsSquelette } = await charger()
    const SkeletonUtils = await import('three/examples/jsm/utils/SkeletonUtils.js')
    const outils = await outilsSquelette()
    expect(outils.clone).toBe(SkeletonUtils.clone)
    expect(await outilsSquelette()).toBe(outils)
  })
})

describe('hors du démarrage', () => {
  const source = chemin => readFileSync(resolve(RACINE, chemin), 'utf8')
  const statiques = texte => [...texte.matchAll(/^\s*import\s[^;]*?from\s+['"]([^'"]+)['"]/gm)].map(m => m[1])

  it('ni src/gfx/gltf.js ni src/characters.js n\'importent statiquement GLTFLoader, SkeletonUtils ou le décodeur meshopt', () => {
    for (const chemin of ['src/gfx/gltf.js', 'src/characters.js']) {
      expect(statiques(source(chemin)).filter(m => /GLTFLoader|SkeletonUtils|meshopt_decoder/.test(m)), chemin).toEqual([])
    }
  })

  it('src/gfx/gltf.js les importe à la demande', () => {
    const texte = source('src/gfx/gltf.js')
    for (const module of ['three/examples/jsm/loaders/GLTFLoader.js', 'three/examples/jsm/libs/meshopt_decoder.module.js', 'three/examples/jsm/utils/SkeletonUtils.js']) {
      expect(texte, module).toContain(`import('${module}')`)
    }
  })
})
