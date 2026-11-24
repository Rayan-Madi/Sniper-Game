import { describe, it, expect, vi, beforeEach } from 'vitest'

// Faux GLTFLoader : le n-ième fichier demandé répond APRÈS le (n+1)-ième
// (délais décroissants), comme un réseau où les gros fichiers arrivent en
// dernier. Les URL listées dans `failing` échouent. `reponse(url, THREE)`, si
// elle est posée, donne le contenu du fichier (sinon une scène vide, sans clip).
const loaderState = vi.hoisted(() => ({ calls: 0, failing: new Set(), requested: [], reponse: null }))
vi.mock('three/examples/jsm/loaders/GLTFLoader.js', async () => {
  const THREE = await import('three')
  return {
    GLTFLoader: class {
      loadAsync(url) {
        loaderState.requested.push(url)
        const delay = Math.max(1, 40 - loaderState.calls++ * 4)
        return new Promise((resolve, reject) => setTimeout(() => {
          if (loaderState.failing.has(url)) reject(new Error('404 ' + url))
          else resolve(loaderState.reponse ? loaderState.reponse(url, THREE) : { scene: new THREE.Group(), animations: [] })
        }, delay))
      }
    },
  }
})

async function freshModule() {
  vi.resetModules()
  return import('../src/characters.js')
}

function urlsOf(cfg) {
  return cfg.variants ? cfg.variants.map(v => v.url) : [cfg.url]
}

describe('preloadCharacters', () => {
  beforeEach(() => {
    loaderState.calls = 0
    loaderState.failing = new Set()
    loaderState.requested = []
    loaderState.reponse = null
    vi.spyOn(console, 'log').mockImplementation(() => {})
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  it('chaque pool suit l\'ordre de MODELS, quel que soit l\'ordre d\'arrivée des fichiers', async () => {
    const { preloadCharacters, poolUrls, MODELS } = await freshModule()
    await preloadCharacters()
    for (const [type, cfg] of Object.entries(MODELS)) {
      expect(poolUrls(type), type).toEqual(urlsOf(cfg))
    }
  })

  it('un modèle en échec est écarté sans changer l\'ordre des autres', async () => {
    const { preloadCharacters, poolUrls, MODELS } = await freshModule()
    const civ = urlsOf(MODELS.civilian)
    loaderState.failing.add(civ[1])
    await preloadCharacters()
    expect(poolUrls('civilian')).toEqual([civ[0], civ[2]])
    expect(poolUrls('target')).toEqual(urlsOf(MODELS.target))
  })
})

// Clips communs (spec du lot 5 §3.5 ; plan, tâche G2) : les modèles du pipeline ne gardent que Idle et Walk entiers
// et, des 18 clips communs, la translation des hanches ; les rotations sont une fois pour toutes dans
// public/models/animations/clips_mixamo.glb, chargé avec les modèles et composé avec les clips de chacun
// (src/gfx/clips.js). Sans lui, les clips réduits aux hanches sont écartés : Idle en tête, jamais un corps qui glisse
// en pose de repos ; la mort retombe sur la chute procédurale (npc.js, die).
// Faux modèle : un os des hanches au préfixe « mixamorig5 », Idle et Walk entiers, Run et Death réduits aux hanches ;
// faux fichier commun : Run et Death en rotations, sur des os « mixamorig<Os> ».
// Témoins rouges : src/characters.js d'avant la tâche G2 (le fichier commun n'est jamais demandé ; Run et Death, réduits
// aux hanches, restent des actions) ; composition sans écart (src/gfx/clips.js qui garde les clips réduits).
describe('clips communs', () => {
  const COMMUN = /models\/animations\/clips_mixamo\.glb$/
  const piste = (THREE, Type, nom, n) => new Type(nom, new Float32Array([0, 1]), new Float32Array(n * 2))
  function reponse(url, THREE) {
    const rotation = nom => piste(THREE, THREE.QuaternionKeyframeTrack, nom, 4)
    if (COMMUN.test(url)) {
      return { scene: new THREE.Group(), animations: ['Run', 'Death'].map(n => new THREE.AnimationClip(n, -1, [rotation('mixamorigHips.quaternion'), rotation('mixamorigSpine.quaternion')])) }
    }
    const scene = new THREE.Group()
    const hips = new THREE.Bone(); hips.name = 'mixamorig5Hips'
    const spine = new THREE.Bone(); spine.name = 'mixamorig5Spine'
    hips.add(spine); scene.add(hips)
    const hanches = () => piste(THREE, THREE.VectorKeyframeTrack, 'mixamorig5Hips.position', 3)
    return { scene, animations: [
      new THREE.AnimationClip('Idle', -1, [hanches(), rotation('mixamorig5Hips.quaternion')]),
      new THREE.AnimationClip('Walk', -1, [hanches(), rotation('mixamorig5Spine.quaternion')]),
      new THREE.AnimationClip('Run', -1, [hanches()]),
      new THREE.AnimationClip('Death', -1, [hanches()]),
    ] }
  }

  beforeEach(() => {
    loaderState.calls = 0
    loaderState.failing = new Set()
    loaderState.requested = []
    loaderState.reponse = reponse
    vi.spyOn(console, 'log').mockImplementation(() => {})
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  it('le fichier des clips communs est demandé avec les modèles, une fois', async () => {
    const { preloadCharacters, MODELS } = await freshModule()
    await preloadCharacters()
    expect(loaderState.requested.filter(u => COMMUN.test(u))).toHaveLength(1)
    expect(loaderState.requested.filter(u => !COMMUN.test(u)).sort()).toEqual(Object.values(MODELS).flatMap(urlsOf).sort())
  })

  it('chaque modèle reçoit les rotations communes, renommées à son préfixe, après la translation de ses hanches', async () => {
    const { preloadCharacters, spawnCharacter } = await freshModule()
    await preloadCharacters()
    const { actions, firstAction } = spawnCharacter('guard')
    expect(Object.keys(actions)).toEqual(['Idle', 'Walk', 'Run', 'Death'])
    expect(actions.Run.getClip().tracks.map(t => t.name)).toEqual(['mixamorig5Hips.position', 'mixamorig5Hips.quaternion', 'mixamorig5Spine.quaternion'])
    expect(firstAction.getClip().name).toBe('Idle')
  })

  it('fichier commun en échec : Idle en tête, aucune action n\'est un clip réduit aux hanches, l\'échec est écrit', async () => {
    const { preloadCharacters, spawnCharacter, poolUrls, MODELS } = await freshModule()
    loaderState.failing.add('/models/animations/clips_mixamo.glb')   // BASE_URL vaut « / » sous vitest
    await preloadCharacters()
    // les modèles restent chargés : personnages en Idle et Walk, pas procéduraux
    for (const [type, cfg] of Object.entries(MODELS)) expect(poolUrls(type), type).toEqual(urlsOf(cfg))
    for (const type of Object.keys(MODELS)) {
      const { actions, firstAction } = spawnCharacter(type)
      expect(firstAction.getClip().name, type).toBe('Idle')
      expect(Object.keys(actions), type).toEqual(['Idle', 'Walk'])
      for (const a of Object.values(actions)) expect(a.getClip().tracks.some(t => t.name.endsWith('.quaternion')), `${type} ${a.getClip().name}`).toBe(true)
    }
    expect(loaderState.requested).toContain('/models/animations/clips_mixamo.glb')
    expect(console.warn.mock.calls.some(([m, url]) => m === '[characters] échec' && COMMUN.test(url))).toBe(true)
  })
})
