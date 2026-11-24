import { describe, it, expect, vi, beforeEach } from 'vitest'

// Avancement et fin du chargement des modèles (spec du lot 1 §4.4) : charactersReady (promesse), charactersProgress
// (0 à 1, par octets reçus si les réponses donnent leur taille, sinon par fichiers) et charactersSettled (synchrone :
// main.js et pvp.js partent tout de suite quand les modèles sont prêts). Faux GLTFLoader piloté fichier par fichier :
// progrès annoncé comme le FileLoader de three (ProgressEvent : lengthComputable, loaded, total), puis réussite ou échec.
// Depuis la tâche G2 du lot 5, les fichiers sont les sept modèles et celui des clips communs
// (public/models/animations/clips_mixamo.glb), chargé avec eux et composé avec chacun : un modèle n'est prêt, et
// annoncé chargé (« [characters] chargé », que scripts/capture-mission.mjs compte avant de cliquer), qu'une fois ses
// clips composés. Le chargeur est importé à la demande (src/gfx/gltf.js) : les fichiers sont demandés quelques tâches
// après l'appel, d'où demandes().
const loader = vi.hoisted(() => ({ pending: new Map() }))
vi.mock('three/examples/jsm/loaders/GLTFLoader.js', async () => {
  const THREE = await import('three')
  return {
    GLTFLoader: class {
      loadAsync(url, onProgress) {
        return new Promise((resolve, reject) => {
          loader.pending.set(url, {
            progress: (loaded, total) => onProgress && onProgress({ lengthComputable: total > 0, loaded, total }),
            ok: () => { loader.pending.delete(url); resolve({ scene: new THREE.Group(), animations: [] }) },
            fail: () => { loader.pending.delete(url); reject(new Error('404 ' + url)) },
          })
        })
      }
    },
  }
})

let C, urls
const flush = () => new Promise(r => setTimeout(r, 0))
const file = i => loader.pending.get(urls[i])
// Attend que chaque fichier soit demandé (le chargeur arrive par import())
const demandes = async () => { for (let k = 0; k < 500 && loader.pending.size < urls.length; k++) await flush() }
const annonces = () => console.log.mock.calls.filter(([m]) => m === '[characters] chargé:').length

beforeEach(async () => {
  loader.pending = new Map()
  vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.resetModules()
  C = await import('../src/characters.js')
  const modeles = Object.values(C.MODELS).flatMap(cfg => cfg.variants ? cfg.variants.map(v => v.url) : [cfg.url])
  // le fichier des clips communs d'abord, puis les modèles dans l'ordre de MODELS
  urls = [modeles[0].replace(/[^/]+$/, 'animations/clips_mixamo.glb'), ...modeles]
})

describe('chargement des modèles : fin et avancement', () => {
  it('rien en cours (aucun chargement lancé) : prêt, avancement à 1', async () => {
    expect(C.charactersSettled()).toBe(true)
    expect(C.charactersProgress()).toBe(1)
    await expect(C.charactersReady()).resolves.toBeUndefined()
  })

  it('charactersReady se tient quand chaque fichier, clips communs compris, est chargé ou en échec, pas avant', async () => {
    C.preloadCharacters()
    let ready = false
    C.charactersReady().then(() => { ready = true })
    expect(C.charactersSettled()).toBe(false)
    await demandes()
    expect([...loader.pending.keys()].sort()).toEqual([...urls].sort())
    for (let i = 0; i < urls.length - 1; i++) (i === 2 ? file(i).fail() : file(i).ok())
    await flush()
    expect(ready).toBe(false)
    expect(C.charactersSettled()).toBe(false)
    expect(C.poolUrls('civilian')).toEqual([])   // le dernier modèle des civils manque encore
    file(urls.length - 1).ok()
    await flush()
    expect(ready).toBe(true)
    expect(C.charactersSettled()).toBe(true)
    expect(C.charactersProgress()).toBe(1)
    for (const type of Object.keys(C.MODELS)) expect(C.poolUrls(type).length, type).toBeGreaterThan(0)
  })

  it('un modèle arrivé avant les clips communs n\'est ni prêt ni annoncé chargé avant eux', async () => {
    C.preloadCharacters()
    await demandes()
    for (let i = 1; i < urls.length; i++) file(i).ok()
    for (let k = 0; k < 20; k++) await flush()
    expect(annonces()).toBe(0)
    expect(C.charactersSettled()).toBe(false)
    for (const type of Object.keys(C.MODELS)) expect(C.poolUrls(type), type).toEqual([])
    file(0).ok()
    await flush()
    expect(annonces()).toBe(urls.length - 1)
    expect(C.charactersSettled()).toBe(true)
  })

  it('avancement par octets reçus quand chaque réponse donne sa taille', async () => {
    C.preloadCharacters()
    expect(C.charactersProgress()).toBe(0)
    await demandes()
    urls.forEach((u, i) => file(i).progress(0, 1000 * (i + 1)))
    const total = urls.reduce((s, u, i) => s + 1000 * (i + 1), 0)
    file(0).progress(500, 1000)
    file(3).progress(2000, 4000)
    expect(C.charactersProgress()).toBeCloseTo(2500 / total, 9)
    file(0).ok()                       // fichier fini : toute sa taille compte
    file(3).progress(4000, 4000)
    await flush()
    expect(C.charactersProgress()).toBeCloseTo(5000 / total, 9)
  })

  it('avancement par fichiers quand une réponse ne donne pas sa taille ; un échec compte comme fini', async () => {
    C.preloadCharacters()
    await demandes()
    file(0).ok()
    file(1).fail()
    file(2).progress(300, 0)           // taille inconnue : compte pour 0 jusqu'à la fin
    await flush()
    expect(C.charactersProgress()).toBeCloseTo(2 / urls.length, 9)
  })
})
