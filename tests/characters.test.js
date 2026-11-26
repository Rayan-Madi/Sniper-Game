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

// Chargement par ensembles (spec du lot 5 §3.5 ; plan, tâche D1) : chargerModeles(urls) ne demande que les fichiers de
// l'ensemble (et celui des clips communs, une fois pour toute la session), dédoublonne les fichiers en route ou chargés
// (un fichier en échec est redemandé par l'ensemble suivant), ne rejette jamais et range chaque pool dans l'ordre de
// MODELS, quels que soient l'ordre des ensembles et celui d'arrivée des fichiers (délais décroissants du faux
// chargeur). preloadCharacters charge TOUS_LES_MODELES, les sept modèles dans l'ordre de MODELS.
// Témoins rouges (première version de chargerModeles, puis par mutation) : les sept demandés quel que soit l'ensemble ;
// chargement sans dédoublonnage ; pool rangé à l'arrivée ; échec gardé (jamais redemandé) ; TOUS_LES_MODELES trié par
// nom ; adresse inconnue passée au chargeur.
describe('chargerModeles : chargement par ensembles', () => {
  const COMMUN = /models\/animations\/clips_mixamo\.glb$/
  const modelesDemandes = () => loaderState.requested.filter(u => !COMMUN.test(u))
  const communsDemandes = () => loaderState.requested.filter(u => COMMUN.test(u))
  beforeEach(() => {
    loaderState.calls = 0
    loaderState.failing = new Set()
    loaderState.requested = []
    loaderState.reponse = null
    vi.spyOn(console, 'log').mockImplementation(() => {})
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  it('TOUS_LES_MODELES : les sept modèles de MODELS, dans son ordre ; preloadCharacters les charge', async () => {
    const { TOUS_LES_MODELES, MODELS, preloadCharacters } = await freshModule()
    expect(TOUS_LES_MODELES).toEqual(Object.values(MODELS).flatMap(urlsOf))
    expect(TOUS_LES_MODELES).toHaveLength(7)
    await preloadCharacters()
    expect(modelesDemandes().sort()).toEqual([...TOUS_LES_MODELES].sort())
  })

  it('ne demande que les fichiers de l\'ensemble, plus le fichier des clips communs une fois', async () => {
    const { chargerModeles, poolUrls, MODELS } = await freshModule()
    const civ = urlsOf(MODELS.civilian), garde = MODELS.guard.url
    await chargerModeles([civ[2], garde])
    expect(modelesDemandes().sort()).toEqual([civ[2], garde].sort())
    expect(communsDemandes()).toHaveLength(1)
    expect(poolUrls('civilian')).toEqual([civ[2]])
    expect(poolUrls('guard')).toEqual([garde])
    expect(poolUrls('target')).toEqual([])
  })

  it('deux ensembles en route qui se recoupent : un seul chargement par fichier ; chacun se tient avec ses fichiers', async () => {
    const { chargerModeles, poolUrls, MODELS } = await freshModule()
    const civ = urlsOf(MODELS.civilian), cib = urlsOf(MODELS.target)
    const a = chargerModeles([cib[0], civ[0], civ[1]])
    const b = chargerModeles([civ[1], civ[0], civ[2], cib[0], civ[2]])
    await a
    expect(poolUrls('target')).toEqual([cib[0]])
    expect(poolUrls('civilian')).toEqual(expect.arrayContaining([civ[0], civ[1]]))
    await b
    expect(poolUrls('civilian')).toEqual(civ)
    expect(modelesDemandes().sort()).toEqual([cib[0], ...civ].sort())
    expect(communsDemandes()).toHaveLength(1)
    // déjà chargés : plus rien n'est demandé
    await chargerModeles([civ[0], cib[0]])
    expect(loaderState.requested).toHaveLength(5)
  })

  it('pools rangés dans l\'ordre de MODELS, quels que soient l\'ordre des ensembles et celui d\'arrivée', async () => {
    const { chargerModeles, poolUrls, MODELS } = await freshModule()
    const civ = urlsOf(MODELS.civilian), cib = urlsOf(MODELS.target)
    await chargerModeles([civ[2], cib[2]])
    await chargerModeles([civ[0], cib[1], civ[1], cib[0]])   // les derniers demandés arrivent les premiers
    expect(poolUrls('civilian')).toEqual(civ)
    expect(poolUrls('target')).toEqual(cib)
  })

  it('un fichier en échec n\'est pas gardé : l\'ensemble suivant le redemande ; jamais de rejet', async () => {
    const { chargerModeles, poolUrls, MODELS } = await freshModule()
    const civ = urlsOf(MODELS.civilian)
    loaderState.failing.add(civ[1])
    await expect(chargerModeles([civ[1]])).resolves.toBeUndefined()
    expect(poolUrls('civilian')).toEqual([])
    expect(console.warn.mock.calls.some(([m, url]) => m === '[characters] échec' && url === civ[1])).toBe(true)
    loaderState.failing.clear()
    await chargerModeles([civ[1], civ[0]])
    expect(poolUrls('civilian')).toEqual([civ[0], civ[1]])
    expect(modelesDemandes().filter(u => u === civ[1])).toHaveLength(2)
  })

  it('une adresse que MODELS ne déclare pas : jamais demandée au chargeur, écrite en échec, sans rejet', async () => {
    const { chargerModeles, poolUrls, MODELS } = await freshModule()
    const garde = MODELS.guard.url
    await expect(chargerModeles(['/models/inconnu.glb', garde])).resolves.toBeUndefined()
    expect(loaderState.requested).not.toContain('/models/inconnu.glb')
    expect(poolUrls('guard')).toEqual([garde])
    expect(console.warn.mock.calls.some(([m, url]) => m === '[characters] échec' && url === '/models/inconnu.glb')).toBe(true)
  })
})

// Tirage parmi les modèles déclarés, jamais parmi ceux chargés (spec du lot 5 §3.5 ; plan, tâche D1) : spawnCharacter
// tire dans le pool que déclare MODELS pour le rôle, moins les exclus (le casting de la mission, que
// modelesDeLaMission lit de même), puis prend le modèle tiré s'il est chargé. Un modèle déclaré en échec ou encore en
// route garde sa part du tirage et rend null (le personnage de secours, jamais le visage d'un autre) : le tirage ne
// dépend pas de ce que la session a chargé. Un modèle qu'aucun ensemble n'a demandé est, en mode strict, une erreur
// qui le nomme (l'ensemble de la mission l'a oublié) ; sans strict, null.
// Témoins rouges : src/characters.js d'avant la tâche, qui tire dans le pool chargé (les autres modèles prennent la part
// du modèle en échec) et rend null en silence pour un modèle jamais demandé.
describe('spawnCharacter : tirage parmi les modèles déclarés', () => {
  const GRILLE = Array.from({ length: 100 }, (_, i) => i / 100)
  const avecHasard = (r, f) => {
    const s = vi.spyOn(Math, 'random').mockReturnValue(r)
    try { return f() } finally { s.mockRestore() }
  }
  beforeEach(() => {
    loaderState.calls = 0
    loaderState.failing = new Set()
    loaderState.requested = []
    loaderState.reponse = null
    vi.spyOn(console, 'log').mockImplementation(() => {})
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  it('un civil déclaré en échec garde sa part : null à sa place, les autres aux mêmes hasards qu\'avec le pool complet', async () => {
    const C = await freshModule()
    const civ = urlsOf(C.MODELS.civilian)
    loaderState.failing.add(civ[1])
    await C.preloadCharacters()
    for (const r of GRILLE) {
      const attendu = civ[Math.floor(r * civ.length)]
      const ch = avecHasard(r, () => C.spawnCharacter('civilian'))
      expect(ch && ch.cfg.url, `hasard ${r}`).toBe(attendu === civ[1] ? null : attendu)
      // avec un exclu (les civils de M2, sans gangster_man_02) : le modèle en échec garde aussi sa part
      const ex = avecHasard(r, () => C.spawnCharacter('civilian', { exclure: ['gangster_man_02'], strict: true }))
      expect(ex && ex.cfg.url, `hasard ${r}, exclu`).toBe(r < 0.5 ? null : civ[2])
    }
  })

  it('strict : un modèle déclaré qu\'aucun ensemble n\'a demandé est une erreur qui le nomme ; sans strict, null', async () => {
    const C = await freshModule()
    await C.chargerModeles([C.MODELS.guard.url])
    expect(() => C.spawnCharacter('target', { model: 'gangster_man_01', strict: true })).toThrow(/jamais demandé.*gangster_man_01/)
    expect(() => avecHasard(0.9, () => C.spawnCharacter('civilian', { exclure: ['gangster_man_02'], strict: true })))
      .toThrow(/jamais demandé.*mafia_woman_03/)
    expect(C.spawnCharacter('target', { model: 'gangster_man_01' })).toBeNull()
    expect(avecHasard(0.9, () => C.spawnCharacter('civilian'))).toBeNull()
    expect(C.spawnCharacter('guard', { model: 'mafia_henchman', strict: true }).cfg.url).toBe(C.MODELS.guard.url)
  })

  // Avant tout chargement, le jeu n'a aucun modèle : le personnage de secours partout, sans erreur, comme un jeu sans
  // fichier GLB (tests/npc.casting.test.js et tests/gfx/npc.shadows.test.js, « modèles absents »).
  it('aucun ensemble demandé : null, en mode strict ou non', async () => {
    const C = await freshModule()
    for (const strict of [true, false]) {
      expect(C.spawnCharacter('target', { model: 'gangster_man_01', strict }), `strict ${strict}`).toBeNull()
      expect(avecHasard(0.9, () => C.spawnCharacter('civilian', { exclure: ['gangster_man_02'], strict })), `strict ${strict}`).toBeNull()
    }
  })

  it('après un ensemble partiel : le modèle chargé sort, celui jamais demandé lève en strict, celui en échec rend null', async () => {
    const C = await freshModule()
    const civ = urlsOf(C.MODELS.civilian)
    loaderState.failing.add(civ[2])
    await C.chargerModeles([civ[0], civ[2]])
    const tirer = (r, opts) => avecHasard(r, () => C.spawnCharacter('civilian', opts))
    expect(tirer(0.1, { strict: true, exclure: [] }).cfg.url).toBe(civ[0])
    expect(() => tirer(0.5, { strict: true, exclure: [] })).toThrow(/jamais demandé.*mafia_woman_02/)
    expect(tirer(0.9, { strict: true, exclure: [] })).toBeNull()
    expect(tirer(0.5)).toBeNull()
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
