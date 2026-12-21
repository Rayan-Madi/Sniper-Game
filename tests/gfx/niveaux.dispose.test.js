import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import * as THREE from 'three'

// Niveaux de détail et ressources (spec du lot 5 §3.4 et §7 ; plan, tâche N2). Chaque modèle chargé prépare ses niveaux
// (src/gfx/niveaux.js, preparerNiveaux) avant d'entrer dans son pool ; chaque personnage cloné s'inscrit au registre
// du crochet (spawnCharacter), sans rôle : cible, garde, civil, commanditaire, foule et avatar du PvP au même niveau à
// même taille projetée. Les géométries de niveau sont celles du modèle, partagées : gardées pour la session comme ses
// géométries du LOD0, comptées dans modelResources() (critère « partie complète » du memtest), jamais libérées avec un
// PNJ (qui peut mourir à son LOD2), jamais rangées dans le userData d'une instance (recopié à chaque clonage).
//
// Faux modèles : ceux des tests de libération (fakeGltf.js : deux maillages animés, Body et Shirt), avec ce que GLTFLoader
// rend des niveaux d'un vrai modèle livré (parser.json, parser.associations, accesseurs d'index) : Body a trois niveaux
// distincts, Shirt reprend son index au LOD1 (plancher) et le vide au LOD2 (comme les cils).
//
// Témoins rouges (rapport de la tâche N2) : characters.js d'avant N2 ; niveaux non marqués partagés ; niveaux rangés dans
// userData ; niveaux absents de modelResources ; inscription réservée à un rôle.
vi.mock('../../src/scene.js', async () => {
  const THREE = await import('three')
  return { scene: new THREE.Scene(), setLighting: () => {} }
})

// Faux modèle à niveaux, comme GLTFLoader le rend (gltf.scene, gltf.animations, gltf.parser)
const ERREURS = [0, 0.002, 0.008]
function avecNiveaux(gltf) {
  const maillages = []
  gltf.scene.traverse(o => { if (o.isSkinnedMesh) maillages.push(o) })
  const body = maillages.find(m => m.name === 'Body'), shirt = maillages.find(m => m.name === 'Shirt')
  const partie = (g, part) => new THREE.BufferAttribute(g.index.array.slice(0, Math.floor(g.index.count / 3 * part) * 3), 1)
  const accesseurs = [body.geometry.index, shirt.geometry.index, partie(body.geometry, 0.5), partie(body.geometry, 0.15), partie(shirt.geometry, 0)]
  gltf.parser = {
    json: {
      asset: { version: '2.0', extras: { niveaux: [0, 0.001, 0.004], ecartsNiveaux: ERREURS } },
      meshes: [
        { name: 'Body', primitives: [{ indices: 0 }] }, { name: 'Shirt', primitives: [{ indices: 1 }] },
        { name: 'Body#n1', primitives: [{ indices: 2 }] }, { name: 'Body#n2', primitives: [{ indices: 3 }] },
        { name: 'Shirt#n1', primitives: [{ indices: 1 }] }, { name: 'Shirt#n2', primitives: [{ indices: 4 }] },
      ],
    },
    associations: new Map([[body, { meshes: 0, primitives: 0, nodes: 3 }], [shirt, { meshes: 1, primitives: 0, nodes: 4 }]]),
    getDependency: async (type, i) => { if (type !== 'accessor') throw new Error(type); return accesseurs[i] },
  }
  return gltf
}

// gltf.loaded : les modèles seuls (le fichier des clips communs n'est pas un modèle)
const gltf = vi.hoisted(() => ({ loaded: [] }))
vi.mock('three/examples/jsm/loaders/GLTFLoader.js', async () => {
  const { fakeCharacter } = await import('./fakeGltf.js')
  return {
    GLTFLoader: class {
      async loadAsync(url) {
        if (url.includes('/animations/')) return fakeCharacter()
        const g = avecNiveaux(fakeCharacter())
        gltf.loaded.push({ url, ...g })
        return g
      }
    },
  }
})

import { createFakeRenderer } from './fakeRenderer.js'

// Modules neufs à chaque test (cache des modèles, registre et ensembles des niveaux, ressources déjà libérées)
let scene, NPC, characters, niveaux, isShared, MAP_BUILDERS, withSeed
async function load() {
  vi.resetModules()
  gltf.loaded = []
  ;({ scene } = await import('../../src/scene.js'))
  characters = await import('../../src/characters.js')
  niveaux = await import('../../src/gfx/niveaux.js')
  ;({ NPC } = await import('../../src/npc.js'))
  ;({ isShared } = await import('../../src/gfx/dispose.js'))
  ;({ MAP_BUILDERS } = await import('../../src/maps/index.js'))
  ;({ withSeed } = await import('../../src/gfx/memtest.js'))
  await characters.preloadCharacters()
  scene.clear()
}
beforeEach(async () => {
  vi.spyOn(console, 'log').mockImplementation(() => {})
  await load()
})
afterEach(() => { vi.restoreAllMocks() })

const fauxRenderer = { getDrawingBufferSize: v => v.set(1280, 720) }
const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 2000)
// Une image : matrices à jour, le crochet (ce que fait WebGLRenderer.render avant de projeter), puis le rendu
const image = (r) => {
  scene.updateMatrixWorld()
  camera.updateMatrixWorld()
  scene.onBeforeRender(fauxRenderer, scene, camera, null)
  if (r) r.render(scene)
}
// Géométries de niveau (hors LOD0) de tous les modèles chargés
const geometriesDeNiveauSeules = () => {
  const lod0 = new Set()
  for (const g of gltf.loaded) g.scene.traverse(o => { if (o.isMesh) lod0.add(o.geometry) })
  return niveaux.geometriesDeNiveau(gltf.loaded.map(g => g.scene)).filter(g => !lod0.has(g))
}
// Niveau du maillage Body d'une instance (le seul aux trois niveaux distincts) ; -1 sans niveaux
const niveauDe = racine => {
  let n = -1
  racine.traverse(o => { if (o.isMesh && o.name === 'Body') { const d = niveaux.niveauxDe(o.geometry); n = d ? d.niveaux.indexOf(o.geometry) : -1 } })
  return n
}
// Un hasard fixé pendant fn (taille sans variation à 0,5, modèle et teinte du milieu du pool)
const fixe = (k, fn) => { const s = vi.spyOn(Math, 'random').mockReturnValue(k); try { return fn() } finally { s.mockRestore() } }

describe('modèles chargés : leurs niveaux préparés avant d\'entrer dans leur pool', () => {
  it('chaque maillage de chaque modèle chargé a ses trois niveaux, marqués partagés', () => {
    expect(gltf.loaded).toHaveLength(7)
    for (const { url, scene: s } of gltf.loaded) {
      s.traverse(o => {
        if (!o.isMesh) return
        const d = niveaux.niveauxDe(o.geometry)
        expect(d, `${url} ${o.name}`).not.toBe(null)
        expect(d.niveaux[0], `${url} ${o.name}`).toBe(o.geometry)
        expect(d.erreurs, url).toEqual(ERREURS)
        for (const g of d.niveaux) expect(isShared(g), `${url} ${o.name}`).toBe(true)
      })
    }
    expect(geometriesDeNiveauSeules()).toHaveLength(7 * 3)   // Body#n1, Body#n2, Shirt#n2 ; Shirt#n1 est le LOD0
  })

  it('modelResources() compte les géométries des niveaux et les octets de leurs index', () => {
    const lod0 = gltf.loaded.flatMap(g => { const out = []; g.scene.traverse(o => { if (o.isMesh) out.push(o.geometry) }); return out })
    const res = characters.modelResources()
    expect(res.geometries).toBe(lod0.length + geometriesDeNiveauSeules().length)
    const tableaux = new Set()
    for (const g of [...lod0, ...geometriesDeNiveauSeules()]) {
      for (const a of [...Object.values(g.attributes), g.index]) tableaux.add(a.isInterleavedBufferAttribute ? a.data.array : a.array)
    }
    expect(res.octets).toBe([...tableaux].reduce((s, t) => s + t.byteLength, 0))
  })

  // Le memtest compte à part les géométries de modèle que le renderer a dessinées (critère « partie complète ») : notées
  // à leur premier dessin par onAfterRender, que three appelle après chaque objet dessiné (le faux renderer ne le fait
  // pas : la passe est rejouée ici sur les maillages visibles).
  it('modelResources().dessinees : les géométries de modèle déjà dessinées, ni les autres ni celles des maillages cachés', () => {
    niveaux.poserCrochetNiveaux(scene, fauxRenderer, { preReglage: 'moyen' })
    camera.position.set(0, 0.9, 0); camera.lookAt(0, 0.9, -10)
    expect(characters.modelResources().dessinees).toBe(0)
    const B = { minX: -1, maxX: 1, minZ: -1, maxZ: 1 }
    const pnj = [-600, -2].map(z => fixe(0.5, () => new NPC({ isCivilian: true, color: 0x777777, x: 0, z, bounds: B })))
    image()
    expect(pnj.map(n => niveauDe(n.character.model))).toEqual([2, 0])
    const vues = new Set()
    scene.traverseVisible(o => {
      if (!o.isMesh) return
      if (niveaux.niveauxDe(o.geometry)) vues.add(o.geometry)
      o.onAfterRender(null, scene, camera, o.geometry, o.material, null)
    })
    expect(vues.size).toBe(3)   // Body au LOD2 et au LOD0, Shirt au LOD0 (au LOD2, vide : caché)
    expect(characters.modelResources().dessinees).toBe(3)
    image()   // rien de neuf : déjà notées
    expect(characters.modelResources().dessinees).toBe(3)
  })
})

describe('aucune exception de rôle : même niveau à même taille projetée', () => {
  it('cible, garde, civil, commanditaire, civil de la foule du PvP et avatar du contre-tueur, à 300 m : tous au LOD2 ; à 3 m : tous au LOD0', () => {
    niveaux.poserCrochetNiveaux(scene, fauxRenderer, { preReglage: 'moyen' })
    const B = { minX: -1, maxX: 1, minZ: -1, maxZ: 1 }
    const pnj = fixe(0.5, () => [
      new NPC({ isTarget: true, color: 0xcc4422, x: 0, z: 0, bounds: B }),
      new NPC({ isGuard: true, color: 0x334433, x: 0, z: 0, bounds: B }),
      new NPC({ isCivilian: true, color: 0x7a6aaa, x: 0, z: 0, bounds: B }),
      // le commanditaire de M6 : son modèle imposé, le polo teint sur son seul maillage, l'ombre des civils
      new NPC({ isTarget: true, color: 0xcc4422, x: 0, z: 0, bounds: B, hideMarker: true, lockState: 'phone', telephone: true, assise: 0.2,
        shadowRole: 'civil', casting: { model: 'gangster_man_02', strict: true, teinte: 0xffffff, teinteMaillage: { Shirt: 0x3a3f4a } } }),
      new NPC({ isCivilian: true, color: 0x888899, x: 0, z: 0, bounds: B, partyMode: true }),   // la foule du PvP
    ])
    const avatar = fixe(0.5, () => characters.spawnCharacter('civilian'))   // makeCivilianAvatar (src/pvp/index.js)
    const groupe = new THREE.Group()
    groupe.add(avatar.model)
    scene.add(groupe)
    const racines = [...pnj.map(n => n.character.model), avatar.model]
    for (const [z, attendu] of [[-300, 2], [-3, 0]]) {
      for (const n of pnj) n.mesh.position.set(0, 0, z)
      groupe.position.set(0, 0, z)
      image()
      expect(racines.map(niveauDe), `à ${-z} m`).toEqual(racines.map(() => attendu))
    }
  })
})

describe('niveaux et libération : 10 montages de M6 au faux renderer', () => {
  // Montage de M6 comme mountLevel (npc.dispose.test.js) : 27 PNJ, hasard à graine ; la caméra à l'œil de la mission
  // (0, 9, 5), regard vers la piste : les PNJ de la salle (20 à 30 m) passent à leurs niveaux grossiers
  function mountM6() {
    return withSeed(1006, () => {
      const info = MAP_BUILDERS[5]()
      const b = info.ancres.zone
      const at = () => ({ x: b.minX + Math.random() * (b.maxX - b.minX), z: b.minZ + Math.random() * (b.maxZ - b.minZ) })
      const npcs = [new NPC({ isTarget: true, color: 0xcc4422, x: 0, z: 0, bounds: b, hideMarker: true, lockState: 'phone',
        telephone: true, assise: 0.2, shadowRole: 'civil',
        casting: { model: 'gangster_man_02', strict: true, teinte: 0xffffff, teinteMaillage: { Shirt: 0x3a3f4a } } })]
      for (let i = 0; i < 2; i++) npcs.push(new NPC({ isGuard: true, color: 0x334433, ...at(), bounds: b }))
      for (let i = 0; i < 24; i++) npcs.push(new NPC({ isCivilian: true, color: 0x7a6aaa, ...at(), bounds: b, partyMode: true }))
      return npcs
    })
  }

  it('Δ géométries = 0 du 1er au 10e ; aucune géométrie de niveau libérée ; aucune dans le userData d\'une instance', () => {
    niveaux.poserCrochetNiveaux(scene, fauxRenderer, { preReglage: 'bas' })
    camera.position.set(0, 9, 5); camera.lookAt(0, 3, -20)
    const liberees = []
    const surveillees = geometriesDeNiveauSeules()
    for (const g of surveillees) g.addEventListener('dispose', () => liberees.push(g))
    const r = createFakeRenderer()
    const counts = []
    let auxNiveaux = 0
    for (let k = 0; k < 10; k++) {
      const npcs = mountM6()
      image(r)
      counts.push(r.info())
      for (const npc of npcs) {
        if (niveauDe(npc.character.model) > 0) auxNiveaux++
        npc.character.model.traverse(o => {
          const texte = JSON.stringify(o.userData)
          for (const g of surveillees) expect(texte.includes(g.uuid), o.name).toBe(false)
        })
      }
      for (const npc of npcs) npc.dispose()
      r.render(scene)
    }
    expect(auxNiveaux).toBeGreaterThan(10 * 20)   // la plupart des PNJ, à chaque montage, à un niveau grossier
    for (const c of counts) expect(c).toEqual(counts[0])
    expect(liberees).toEqual([])
  })

  it('chaque modèle dessiné à chaque niveau puis les PNJ libérés : le renderer garde exactement modelResources()', () => {
    niveaux.poserCrochetNiveaux(scene, fauxRenderer, { preReglage: 'moyen' })
    camera.position.set(0, 0.9, 0); camera.lookAt(0, 0.9, -10)
    const r = createFakeRenderer()
    const npcs = []
    const B = { minX: -1, maxX: 1, minZ: -1, maxZ: 1 }
    // Chaque modèle (par le tirage de son pool, comme npc.dispose.test.js), à 2, 10 et 600 m : LOD0, LOD1, LOD2
    for (const [make, picks] of [[{ isCivilian: true }, [0, 0.5, 0.9]], [{ isTarget: true }, [0, 0.5, 0.9]], [{ isGuard: true }, [0]]]) {
      for (const k of picks) {
        for (const z of [-2, -10, -600]) npcs.push(fixe(k, () => new NPC({ ...make, color: 0x777777, x: 0, z, bounds: B })))
      }
    }
    expect(new Set(npcs.map(n => n.character.cfg.url)).size).toBe(7)
    image(r)
    expect(new Set(npcs.map(n => niveauDe(n.character.model)))).toEqual(new Set([0, 1, 2]))
    for (const npc of npcs) npc.dispose()
    r.render(scene)
    // Toutes, sauf les niveaux vides (Shirt au LOD2) : leur maillage est caché, jamais dessiné
    const vides = geometriesDeNiveauSeules().filter(g => g.index.count === 0)
    expect(vides).toHaveLength(7)
    const { geometries } = characters.modelResources()
    expect(r.info().geometries).toBe(geometries - vides.length)
  })
})
