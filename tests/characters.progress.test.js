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
const loader = vi.hoisted(() => ({ pending: new Map(), appels: [] }))
vi.mock('three/examples/jsm/loaders/GLTFLoader.js', async () => {
  const THREE = await import('three')
  return {
    GLTFLoader: class {
      loadAsync(url, onProgress) {
        loader.appels.push(url)   // chaque demande, dans l'ordre (un fichier redemandé y est deux fois)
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
// Attend que n fichiers soient en route ; le fichier url en route
const enRoute = async n => { for (let k = 0; k < 500 && loader.pending.size < n; k++) await flush() }
const de = url => loader.pending.get(url)

beforeEach(async () => {
  loader.pending = new Map()
  loader.appels = []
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
    // depuis la tâche D1, chaque modèle entre dans son pool à son arrivée, rangé dans l'ordre de MODELS : le dernier
    // des civils manque encore, les deux premiers y sont
    expect(C.poolUrls('civilian')).toEqual([urls[5], urls[6]])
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

// Par ensemble (spec du lot 5 §3.5 ; plan, tâche D1) : les fichiers d'un ensemble sont ses modèles et celui des clips
// communs, dont chacun a besoin. modelesPrets(urls) : chacun chargé ou en échec (un modèle jamais demandé ne l'est
// pas ; l'ensemble vide l'est) ; avancementModeles(urls) : progressOf de ses fichiers. charactersReady,
// charactersSettled et charactersProgress, appelés sans ensemble (waitForCharacters, startWhenReady, inchangés), valent
// pour tout ce qui a été demandé jusque-là, et non pour les sept modèles.
// Témoins rouges (par mutation) : ensemble qui attend aussi les fichiers d'un autre ensemble ; fichier commun oublié de
// l'avancement ; adaptateurs sur TOUS_LES_MODELES (rien n'est prêt tant que les sept ne sont pas demandés).
describe('par ensemble : modelesPrets et avancementModeles', () => {
  it('l\'ensemble vide est prêt, à 1 ; un ensemble jamais demandé n\'est pas prêt', () => {
    expect(C.modelesPrets([])).toBe(true)
    expect(C.avancementModeles([])).toBe(1)
    expect(C.modelesPrets([urls[1]])).toBe(false)
  })

  it('un ensemble se tient avec ses fichiers et le fichier commun, sans attendre ceux d\'un autre ensemble', async () => {
    const [communs, ...modeles] = urls
    const a = [modeles[0], modeles[4]], b = [modeles[6]]
    let aPret = false
    C.chargerModeles(a).then(() => { aPret = true })
    C.chargerModeles(b)
    await enRoute(4)
    expect([...loader.pending.keys()].sort()).toEqual([communs, ...a, ...b].sort())
    de(communs).progress(500, 1000)
    de(a[0]).progress(1000, 2000)
    de(a[1]).progress(0, 3000)
    de(b[0]).progress(0, 4000)
    expect(C.avancementModeles(a)).toBeCloseTo(1500 / 6000, 9)
    expect(C.avancementModeles(b)).toBeCloseTo(500 / 5000, 9)
    de(b[0]).ok()
    await flush()
    expect(C.modelesPrets(b)).toBe(false)   // son modèle attend les clips communs
    de(communs).ok()
    await flush()
    expect(C.modelesPrets(b)).toBe(true)
    expect(C.avancementModeles(b)).toBe(1)
    expect(C.modelesPrets(a)).toBe(false)
    expect(C.avancementModeles(a)).toBeCloseTo(2000 / 6000, 9)   // le fichier commun fini compte entier
    de(a[0]).ok(); de(a[1]).fail()
    await flush()
    expect(aPret).toBe(true)
    expect(C.modelesPrets(a)).toBe(true)
    expect(C.avancementModeles(a)).toBe(1)
  })

  it('sans ensemble, les adaptateurs suivent ce qui a été demandé, pas les sept modèles', async () => {
    const [communs, ...modeles] = urls
    const a = [modeles[3], modeles[5]]
    C.chargerModeles(a)
    let pret = false
    C.charactersReady().then(() => { pret = true })
    await enRoute(3)
    expect(loader.pending.size).toBe(3)   // rien d'autre n'est demandé
    expect(C.charactersSettled()).toBe(false)
    for (const u of [communs, ...a]) de(u).progress(250, 1000)
    expect(C.charactersProgress()).toBeCloseTo(0.25, 9)
    for (const u of [communs, ...a]) de(u).ok()
    await flush()
    expect(pret).toBe(true)
    expect(C.charactersSettled()).toBe(true)
    expect(C.charactersProgress()).toBe(1)
    expect(loader.pending.size).toBe(0)
  })
})

// L'attente d'une mission ou d'une manche (waitForCharacters, prepareDuringBriefing : ready, appelé sans ensemble)
// attend les fichiers déjà demandés, sans rien demander ni redemander (relecture de D1) : un fichier en échec n'est
// redemandé que par chargerModeles (D2 : au repos du menu et au clic, spec §3.5), jamais par une attente, dont le
// rechargement pourrait finir après ses 20 s, en pleine phase de jeu. Une adresse que MODELS ne déclare pas n'est pas un
// modèle demandé : ni attendue, ni comptée dans l'avancement, ni réécrite en échec à chaque attente.
// Témoins rouges : charactersReady = chargerModeles(demandes()) (le code de la tâche D1 : le fichier en échec redemandé,
// l'adresse inconnue réécrite en échec à chaque attente) ; demandes() qui garde l'adresse inconnue (avancement compté
// par fichiers).
describe('attente sans ensemble : rien de redemandé', () => {
  const INCONNUE = '/models/inconnu.glb'
  const echecsDe = url => console.warn.mock.calls.filter(([m, u]) => m === '[characters] échec' && u === url).length

  it('un fichier en échec n\'est pas redemandé par l\'attente, qui se tient avec les autres fichiers', async () => {
    const [communs, ...modeles] = urls
    const a = [modeles[0], modeles[2], modeles[4]]
    C.chargerModeles(a)
    await enRoute(4)
    de(communs).ok(); de(a[0]).ok(); de(a[1]).fail()   // a[2] encore en route au clic
    await flush()
    let pret = false
    C.charactersReady().then(() => { pret = true })    // l'attente de la mission cliquée
    for (let k = 0; k < 20; k++) await flush()
    expect(loader.appels.filter(u => u === a[1]), 'fichier en échec redemandé par l\'attente').toHaveLength(1)
    expect(pret).toBe(false)
    de(a[2]).ok()
    await flush()
    expect(pret).toBe(true)
    expect(loader.appels).toHaveLength(4)
  })

  it('une adresse que MODELS ne déclare pas : ni comptée dans l\'avancement, ni réécrite en échec par l\'attente', async () => {
    const [communs, ...modeles] = urls
    const a = [modeles[1], modeles[6]]
    C.chargerModeles([INCONNUE])
    C.chargerModeles(a)
    await enRoute(3)
    expect(echecsDe(INCONNUE)).toBe(1)
    for (const u of [communs, ...a]) de(u).progress(250, 1000)
    // par octets reçus : l'adresse inconnue, sans taille, ne fait pas passer au décompte par fichiers
    expect(C.charactersProgress()).toBeCloseTo(0.25, 9)
    C.charactersReady(); C.charactersReady()
    for (let k = 0; k < 5; k++) await flush()
    expect(echecsDe(INCONNUE), '« [characters] échec » répété à chaque attente').toBe(1)
  })
})
