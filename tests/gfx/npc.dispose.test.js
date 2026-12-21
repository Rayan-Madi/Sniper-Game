import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import * as THREE from 'three'

// PNJ et modèles partagés (spec du lot 1 §4.2, tâche L3). Les modèles GLB sont chargés une fois et marqués partagés :
// leurs géométries et textures servent à toutes les instances et ne sont jamais libérées. Un PNJ possède son clone
// (SkeletonUtils : squelettes à lui, donc ses textures d'os), ses matériaux teintés (clonés, sauf la teinte blanche
// 0xffffff qui garde le matériau du modèle), ses marqueurs (cône et anneau) et le téléphone du commanditaire. Un PNJ
// procédural (modèle absent) possède tout. NPC.dispose libère ce qu'il possède et rien du modèle ; le corps d'un PNJ
// abattu est retiré au bout de 8 s de jeu, par update, et libéré.
vi.mock('../../src/scene.js', async () => {
  const THREE = await import('three')
  return { scene: new THREE.Scene(), setLighting: () => {} }
})
// gltf.loaded : les modèles seuls ; le fichier des clips communs (animations/clips_mixamo.glb, chargé avec eux depuis la
// tâche G2 du lot 5) n'est pas un modèle, ses objets ne sont ni gardés ni dessinés.
const gltf = vi.hoisted(() => ({ loaded: [] }))
vi.mock('three/examples/jsm/loaders/GLTFLoader.js', async () => {
  const { fakeCharacter } = await import('./fakeGltf.js')
  return {
    GLTFLoader: class {
      async loadAsync(url) { const g = fakeCharacter(); if (!url.includes('/animations/')) gltf.loaded.push({ url, ...g }); return g }
    },
  }
})

import { createFakeRenderer, trackDisposals } from './fakeRenderer.js'
import { invitesDeLaFete, optionsDInvite } from '../../src/campaign/party.js'
import M6 from '../../src/campaign/missions/m6.js'
import { resourcesOf, countDisposals } from './fakeGltf.js'

// Modules neufs à chaque test : le cache des modèles (characters.js) et l'ensemble des ressources déjà libérées
// (dispose.js) ne passent pas d'un test à l'autre (sinon une ressource partagée libérée à tort par un test précédent
// ne le serait plus dans le suivant, et son témoin resterait vert).
let scene, NPC, characters, isShared, MAP_BUILDERS, withSeed
async function load({ models = true } = {}) {
  vi.resetModules()
  gltf.loaded = []
  ;({ scene } = await import('../../src/scene.js'))
  characters = await import('../../src/characters.js')
  ;({ NPC } = await import('../../src/npc.js'))
  ;({ isShared } = await import('../../src/gfx/dispose.js'))
  ;({ MAP_BUILDERS } = await import('../../src/maps/index.js'))
  ;({ withSeed } = await import('../../src/gfx/memtest.js'))
  if (models) await characters.preloadCharacters()
  scene.clear()
}
beforeEach(async () => {
  vi.spyOn(console, 'log').mockImplementation(() => {})
  await load()
})
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks() })

const BOUNDS = { minX: -10, maxX: 10, minZ: -10, maxZ: 10 }
const civilian = (extra = {}) => new NPC({ isCivilian: true, color: 0x7a6aaa, x: 1, z: 2, bounds: BOUNDS, ...extra })
const KINDS = {
  'cible marquée': () => new NPC({ isTarget: true, color: 0xcc4422, x: 0, z: 0, bounds: BOUNDS }),
  'garde': () => new NPC({ isGuard: true, color: 0x334433, x: 3, z: -2, bounds: BOUNDS }),
  'civil teinté': () => civilian(),
  // Comme mountLevel en M6 (tâche A6 du lot 3) : son modèle imposé, le polo sombre teint sur son seul maillage (ici
  // Shirt, le nom de ce maillage dans le faux modèle), l'ombre des civils
  'commanditaire au téléphone': () => new NPC({ isTarget: true, color: 0xcc4422, x: 4, z: 4, bounds: BOUNDS,
    hideMarker: true, lockState: 'phone', telephone: true, assise: 0.2, shadowRole: 'civil',
    casting: { model: 'gangster_man_02', strict: true, teinte: 0xffffff, teinteMaillage: { Shirt: 0x3a3f4a } } }),
  // Marc (M2) : son polo beige sur une copie du seul matériau de ce maillage
  'cible au polo teinté': () => new NPC({ isTarget: true, color: 0xcc4422, x: -4, z: 4, bounds: BOUNDS,
    casting: { model: 'gangster_man_02', strict: true, teinte: 0xffffff, teinteMaillage: { Shirt: 0xd9c19a } } }),
}

// Ressources de tous les modèles chargés : aucune ne doit émettre 'dispose'.
const glbResources = () => gltf.loaded.flatMap(g => resourcesOf(g.scene))
const skinnedIn = root => { const out = []; root.traverse(o => { if (o.isSkinnedMesh) out.push(o) }); return out }

describe('modèles GLB : chargés une fois, partagés', () => {
  it('géométries, matériaux et textures des modèles sont marqués partagés au chargement', () => {
    expect(gltf.loaded).toHaveLength(7)
    const res = glbResources()
    expect(res.length).toBeGreaterThan(0)
    expect(res.filter(r => !isShared(r)).map(r => r.isTexture ? 'Texture' : r.type)).toEqual([])
  })

  it('teinte blanche 0xffffff : l\'instance garde les matériaux du modèle, sans copie', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0)   // première variante, première teinte (0xffffff)
    const ch = characters.spawnCharacter('civilian')
    const source = gltf.loaded.find(g => g.url.endsWith(ch.cfg.url)).scene
    const mats = skinnedIn(ch.model).map(m => m.material)
    const sourceMats = skinnedIn(source).map(m => m.material)
    expect(mats).toHaveLength(2)
    expect(mats.every((m, i) => m === sourceMats[i])).toBe(true)
  })

  it('autre teinte : matériaux copiés, à l\'instance (non partagés), textures du modèle gardées', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5)   // teinte du milieu de la liste, jamais la blanche
    const ch = characters.spawnCharacter('civilian')
    const tint = ch.cfg.tints[Math.floor(0.5 * ch.cfg.tints.length)]
    expect(tint).not.toBe(0xffffff)
    const source = gltf.loaded.find(g => g.url.endsWith(ch.cfg.url)).scene
    const [body] = skinnedIn(ch.model), [sourceBody] = skinnedIn(source)
    expect(body.material).not.toBe(sourceBody.material)
    expect(isShared(body.material)).toBe(false)
    expect(body.material.color.getHex()).toBe(tint)
    expect(body.material.map).toBe(sourceBody.material.map)
    expect(isShared(body.material.map)).toBe(true)
  })

  it('corps marqué transparent mais opaque (gangster_man_02) : rendu opaque, avec ou sans copie du matériau', () => {
    for (const r of [0, 0.5]) {
      vi.spyOn(Math, 'random').mockReturnValue(r)
      const [body] = skinnedIn(characters.spawnCharacter('civilian').model)
      expect([body.material.transparent, body.material.depthWrite]).toEqual([false, true])
    }
  })
})

// Ce que le critère « partie complète » ajoute au menu de départ (spec du lot 1 §6, reformulé le 9 octobre 2026, §8) :
// les ressources des modèles chargés, que la route ?memtest=1 relève et publie au lieu d'un nombre écrit en dur.
describe('modelResources : ressources des modèles chargés, gardées pour la session', () => {
  it('géométries et textures distinctes des sept modèles chargés', () => {
    const res = glbResources()
    const geometries = new Set(res.filter(r => r.isBufferGeometry)).size
    const textures = new Set(res.filter(r => r.isTexture)).size
    expect([geometries, textures]).toEqual([7 * 2, 7 * 3])   // faux modèle : deux maillages, trois textures
    expect(characters.modelResources()).toMatchObject({ geometries, textures })
  })

  it('aucun modèle chargé : rien', async () => {
    await load({ models: false })
    expect(characters.modelResources()).toMatchObject({ geometries: 0, textures: 0 })
  })

  // Chaque modèle dessiné (teinte blanche, qui garde les matériaux du modèle, ou copiée), puis tous les PNJ libérés :
  // le renderer garde exactement ce que modelResources annonce.
  it('chaque modèle dessiné puis les PNJ libérés : le renderer garde exactement modelResources()', () => {
    const r = createFakeRenderer()
    const npcs = []
    for (const [make, picks] of [[civilian, [0, 0.5, 0.9]], [KINDS['cible marquée'], [0, 0.5, 0.9]], [KINDS.garde, [0, 0.5]]]) {
      for (const k of picks) {
        const random = vi.spyOn(Math, 'random').mockReturnValue(k)
        npcs.push(make())
        random.mockRestore()
      }
    }
    expect(new Set(npcs.map(n => n.character.cfg.url)).size).toBe(7)
    r.render(scene)
    for (const npc of npcs) npc.dispose()
    r.render(scene)
    const { geometries, textures } = characters.modelResources()   // (et octets, champ du memtest : lot 5, G3)
    expect(r.info()).toEqual({ geometries, textures })
  })
})

describe('NPC.dispose, niveau 1 : tout ce que le PNJ possède est libéré, rien du modèle partagé', () => {
  for (const [name, make] of Object.entries(KINDS)) {
    it(name, () => {
      const npc = make()
      expect(npc.character).toBeTruthy()
      createFakeRenderer().render(scene)   // premier rendu : chaque squelette crée sa texture d'os
      const t = trackDisposals(npc.mesh)
      const glb = countDisposals(glbResources())
      const skins = skinnedIn(npc.mesh).length
      expect(skins).toBe(2)
      npc.dispose()
      expect(scene.children).not.toContain(npc.mesh)
      expect(t.leaks()).toEqual([])
      expect(t.sharedFreed()).toEqual([])
      expect(t.freedTwice()).toEqual([])
      expect(glb.labels).toEqual([])
      expect(t.freed()).toBeGreaterThanOrEqual(skins)   // au moins les textures d'os
      // L'animation est arrêtée et le mixer ne garde plus rien du clone
      expect(npc.mixer.stats.actions.total).toBe(0)
      expect(npc.mixer.stats.bindings.total).toBe(0)
      npc.dispose()   // deux appels : rien de plus
      expect(t.freedTwice()).toEqual([])
    })
  }

  // Témoin direct des copies teintées : écoute leur 'dispose' sans passer par la marque « partagé » (trackDisposals
  // classe toute ressource marquée comme partagée, et le faux renderer ne compte pas les matériaux). Une copie qui
  // garderait la marque recopiée par Material.clone ne serait jamais libérée : ce test rougit.
  it('civil teinté : chaque matériau copié pour la teinte émet dispose au NPC.dispose, ceux du modèle non', () => {
    const random = vi.spyOn(Math, 'random').mockReturnValue(0.5)   // teinte du milieu de la liste, jamais la blanche
    const npc = civilian()
    random.mockRestore()
    const source = gltf.loaded.find(g => g.url.endsWith(npc.character.cfg.url)).scene
    const copies = skinnedIn(npc.mesh).map(m => m.material)
    const originals = skinnedIn(source).map(m => m.material)
    expect(copies).toHaveLength(2)
    expect(copies.filter(m => originals.includes(m))).toEqual([])   // des copies, pas les matériaux du modèle
    const freed = copies.map(() => 0)
    copies.forEach((m, i) => m.addEventListener('dispose', () => { freed[i]++ }))
    const glb = countDisposals(glbResources())
    npc.dispose()
    expect(freed).toEqual([1, 1])
    expect(glb.labels).toEqual([])
  })

  // Teinte par maillage (casting, tâche A6 du lot 3) : la copie du matériau du polo est à l'instance et part avec elle ;
  // le matériau du corps reste celui du modèle. Témoin : une copie qui garderait la marque « partagé » recopiée par
  // Material.clone ne serait jamais libérée (ce test rougit) ; sur le characters.js d'avant la tâche, aucune copie (vu
  // rouge).
  it('cible au polo teinté : la copie du matériau du polo émet dispose au NPC.dispose, le corps garde celui du modèle', () => {
    const npc = KINDS['cible au polo teinté']()
    const source = gltf.loaded.find(g => g.url.endsWith(npc.character.cfg.url)).scene
    const [corps, polo] = ['Body', 'Shirt'].map(n => npc.character.model.getObjectByName(n).material)
    expect(corps).toBe(source.getObjectByName('Body').material)
    expect(polo).not.toBe(source.getObjectByName('Shirt').material)
    expect(polo.color.getHex()).toBe(0xd9c19a)
    let libere = 0
    polo.addEventListener('dispose', () => { libere++ })
    const glb = countDisposals(glbResources())
    npc.dispose()
    expect(libere).toBe(1)
    expect(glb.labels).toEqual([])
  })

  // Le téléphone du commanditaire (tâche 3b.5 du lot 3, src/gfx/phonePose.js) : coque, écran et halo, trois maillages à
  // lui, sous l'os de sa main droite.
  it('marqueurs de la cible et téléphone du commanditaire : possédés, donc libérés', () => {
    const target = KINDS['cible marquée']()
    const boss = KINDS['commanditaire au téléphone']()
    const marker = target.mesh.userData.marker, ring = target.mesh.userData.ring
    const phone = []
    boss.mesh.traverse(o => { if (o.isMesh && !o.isSkinnedMesh) phone.push(o) })
    expect([marker, ring].every(Boolean)).toBe(true)
    expect(phone.map(o => o.parent === boss.telephone)).toEqual([true, true, true])
    const freed = []
    for (const o of [marker, ring, ...phone]) for (const r of [o.geometry, o.material]) r.addEventListener('dispose', () => freed.push(r))
    target.dispose(); boss.dispose()
    expect(freed).toHaveLength(10)
  })

  it('PNJ procédural (modèles absents) : tout est à lui, tout est libéré', async () => {
    await load({ models: false })
    const npc = new NPC({ isTarget: true, isGuard: false, color: 0xcc4422, x: 0, z: 0, bounds: BOUNDS, female: true, hat: 0x222222 })
    expect(npc.character).toBe(null)
    const t = trackDisposals(npc.mesh)
    expect(t.shared()).toBe(0)
    npc.dispose()
    expect(scene.children).not.toContain(npc.mesh)
    expect(t.leaks()).toEqual([])
    expect(t.freedTwice()).toEqual([])
  })
})

describe('corps d\'un PNJ abattu', () => {
  const run = (npc, seconds, dt = 1 / 60) => { for (let s = 0; s < seconds; s += dt) npc.update(dt) }

  for (const models of [true, false]) {
    it(`${models ? 'modèle GLB' : 'procédural'} : retiré et libéré au bout de 8 s de jeu, sans minuteur`, async () => {
      if (!models) await load({ models: false })
      vi.useFakeTimers()
      const npc = civilian()
      createFakeRenderer().render(scene)
      const t = trackDisposals(npc.mesh)
      npc.die()
      expect(vi.getTimerCount()).toBe(0)   // plus de setTimeout : la pause et le ralenti comptent comme le jeu
      run(npc, 7.9)
      expect(scene.children).toContain(npc.mesh)
      expect(t.freed()).toBe(0)
      run(npc, 0.2)
      expect(scene.children).not.toContain(npc.mesh)
      expect(t.leaks()).toEqual([])
      run(npc, 1)   // update suivants (le PNJ reste dans la liste de la mission) : rien de plus
      expect(t.freedTwice()).toEqual([])
    })
  }
})

describe('NPC.dispose, niveau 2 : faux renderer', () => {
  // Montage de M6 comme mountLevel depuis la fête à rôles fixes (tâche 3b.12 du lot 3) : le commanditaire au téléphone à
  // la place que la fête lui tire (son modèle et son polo sombre, tâche A6 : ici sur Shirt, le nom de ce maillage dans
  // le faux modèle), et ses 23 invités (src/campaign/party.js : 10 danseurs, 13 immobiles, dont deux leurres à son polo),
  // soit 24 PNJ, sans garde ; hasard à graine (même fête, mêmes modèles à chaque montage). Démontage comme unmountLevel :
  // chaque PNJ libéré ; la carte, elle, est libérée par la carte suivante (src/maps/, tâche L2).
  function mountM6() {
    return withSeed(1006, () => {
      const { places } = MAP_BUILDERS[5]().ancres
      const polo = { Shirt: 0x3a3f4a }
      const fete = invitesDeLaFete(places, { random: Math.random, fete: M6.casting.fete, cible: { ...M6.casting.cibles[0], teinteMaillage: polo } })
      const p = places[fete.cible]
      const npcs = [new NPC({ isTarget: true, color: 0xcc4422, x: p.x, z: p.z, hideMarker: true, lockState: 'phone',
        telephone: true, assise: p.assise ?? null, standUp: p.debout ?? null, cap: p.cap, shadowRole: 'civil',
        casting: { model: 'gangster_man_02', strict: true, teinte: 0xffffff, teinteMaillage: polo } })]
      const commun = { groundY: 0, allure: M6.allure, sideFlee: true, civilColors: [0x7a6aaa] }
      for (const [i, invite] of fete.invites.entries()) npcs.push(new NPC(optionsDInvite(invite, places[invite.place], commun, i)))
      return npcs
    })
  }

  it('10 montages de la fête de M6 (24 PNJ) : Δ = 0 entre le 1er et le 10e', () => {
    const r = createFakeRenderer()
    const counts = []
    for (let k = 0; k < 10; k++) {
      const npcs = mountM6()
      expect(npcs).toHaveLength(24)
      r.render(scene)
      counts.push(r.info())
      for (const npc of npcs) npc.dispose()
      r.render(scene)
    }
    expect(counts[0].textures).toBeGreaterThanOrEqual(24 * 2)   // une texture d'os par maillage animé
    for (const c of counts) expect(c).toEqual(counts[0])
  })
})
