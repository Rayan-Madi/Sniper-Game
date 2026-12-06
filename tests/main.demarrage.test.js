import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { MAIN_SRC, readSource, analyse, callsInNode, executer, dynamicImports } from './gfx/mainSource.js'

// Démarrage allégé (spec du lot 5, §3.6, lignes 5 et 6 ; plan du lot 5, tâche J2) : le kit des cinématiques et ses
// scènes (src/briefing/) n'arrivent qu'à la première cinématique, le panneau de performances (src/gfx/stats.js) qu'une
// fois demandé (?stats=1 ou réglage). Le poids du démarrage est gardé par tests/scripts/poids.test.js (--check :
// INTERDITS_AU_DEMARRAGE de scripts/budgets.mjs) ; ici, le câblage de main.js, lu dans le source, et ses fonctions
// exécutées telles quelles (executer), l'import() remplacé par une doublure de la portée.

const KIT = './briefing/index.js'
const PANNEAU = './gfx/stats.js'
const flush = async () => { for (let i = 0; i < 20; i++) await Promise.resolve() }

// main.js où import('<module>') devient importer('<module>'), la doublure ; un seul import() de chaque module attendu.
function avecImporteur(source, ...modules) {
  let s = source
  for (const m of modules) {
    const texte = `import('${m}')`
    const n = s.split(texte).length - 1
    if (n !== 1) throw new Error(`main.js : ${n} ${texte} au lieu d'un`)
    s = s.replace(texte, `importer('${m}')`)
  }
  return s
}

// ─── Câblage, lu dans le source ─────────────────────────────────────────────────────────────────────────────────────
// Rien des cinématiques, de l'enquête (sa fin vue du jeu, src/prologue/stop.js, exceptée) ni du panneau importé au
// démarrage ; le kit demandé par chargerCinematiques seule, le panneau par syncStatsPanel seule ; aucun panneau créé
// au chargement du module.
function cablageFautes(source) {
  const a = analyse(source)
  const fautes = []
  for (const [nom, { from }] of a.imports) {
    if (from.startsWith('./briefing/') || from === PANNEAU || (from.startsWith('./prologue/') && from !== './prologue/stop.js')) {
      fautes.push(`${nom} importé au démarrage (${from})`)
    }
  }
  const demandeurs = m => dynamicImports(a).filter(d => d.from === m).map(d => d.fn).join(', ') || 'aucune fonction'
  if (demandeurs(KIT) !== 'chargerCinematiques') fautes.push(`kit des cinématiques demandé par « ${demandeurs(KIT)} » au lieu de chargerCinematiques seule`)
  if (demandeurs(PANNEAU) !== 'syncStatsPanel') fautes.push(`panneau de performances demandé par « ${demandeurs(PANNEAU)} » au lieu de syncStatsPanel seule`)
  const premierNiveau = a.program.body.filter(n => n.type !== 'FunctionDeclaration' && n.type !== 'ImportDeclaration')
  if (callsInNode(a, premierNiveau).some(c => /(^|\.)createStatsPanel$/.test(c.callee))) fautes.push('panneau de performances créé au chargement du module')
  return fautes
}

describe('main.js : cinématiques et panneau de performances à la demande (câblage)', () => {
  it('aucun module des cinématiques, de l\'enquête ni du panneau importé au démarrage ; chacun demandé par sa seule fonction', () => {
    expect(cablageFautes(MAIN_SRC)).toEqual([])
  })

  it('dynamicImports (tests/gfx/mainSource.js) : module et fonction de premier niveau de chaque import()', () => {
    const a = analyse("function f() { return import('./a.js').then(m => import('./b.js')) }\nconst g = () => import('./c.js')\nimport(x)\n")
    expect(dynamicImports(a).map(({ from, fn }) => [from, fn])).toEqual([['./a.js', 'f'], ['./b.js', 'f'], ['./c.js', '(module)'], [null, '(module)']])
  })

  describe('témoins de la garde', () => {
    const muter = (avant, apres) => { expect(MAIN_SRC, `« ${avant} » absent de main.js : témoin impossible`).toContain(avant); return MAIN_SRC.replace(avant, apres) }

    it('kit importé au démarrage : rouge', () => {
      expect(cablageFautes(`import { playCinematic } from '${KIT}'\n` + MAIN_SRC)).toContain(`playCinematic importé au démarrage (${KIT})`)
    })
    it('enquête importée au démarrage (hors de sa fin vue du jeu) : rouge ; stop.js permise', () => {
      expect(cablageFautes(`import { startInvestigation } from './prologue/investigation.js'\n` + MAIN_SRC))
        .toContain('startInvestigation importé au démarrage (./prologue/investigation.js)')
      expect(MAIN_SRC).toMatch(/from '\.\/prologue\/stop\.js'/)
    })
    it('panneau importé au démarrage, ou créé au chargement du module : rouge', () => {
      expect(cablageFautes(`import { createStatsPanel } from '${PANNEAU}'\n` + MAIN_SRC)).toContain(`createStatsPanel importé au démarrage (${PANNEAU})`)
      expect(cablageFautes(MAIN_SRC + `\nconst p = (await import('${PANNEAU}')).createStatsPanel({ renderer })\n`))
        .toEqual(expect.arrayContaining(['panneau de performances créé au chargement du module',
          'panneau de performances demandé par « syncStatsPanel, (module) » au lieu de syncStatsPanel seule']))
    })
    it('kit demandé ailleurs que par chargerCinematiques : rouge', () => {
      expect(cablageFautes(muter(`import('${KIT}')`, `import('./briefing/autre.js')`)))
        .toContain('kit des cinématiques demandé par « aucune fonction » au lieu de chargerCinematiques seule')
      expect(cablageFautes(MAIN_SRC + `\nfunction rejouer() { return import('${KIT}') }\n`))
        .toContain('kit des cinématiques demandé par « chargerCinematiques, rejouer » au lieu de chargerCinematiques seule')
    })
  })
})

// ─── cinematic : le kit à la demande ────────────────────────────────────────────────────────────────────────────────
// Kit pas encore là : le fond noir que sa feuille donne à #briefing-root est posé dans l'appel (l'image du jeu ne se voit
// pas plus qu'avant, et la mission montée pendant son briefing l'est sur un écran noir), puis rendu au kit à son arrivée :
// conteneur caché et sans style à la main au moment où playCinematic le montre. Kit là : la cinématique part dans
// l'appel, comme avant J2. Kit en échec : onDone une fois, comme une scène en échec, et la suivante le redemande.
describe('cinematic : kit des cinématiques chargé à la première', () => {
  let root, appels, kit, importer, attente, onDone
  const fond = () => ({ cache: root.hidden, style: root.style.cssText })

  function monter({ reduit = () => false, scene = 'ok' } = {}) {
    document.body.innerHTML = '<div id="briefing-root" hidden></div>'
    root = document.getElementById('briefing-root')
    appels = []
    // playCinematic réduite à ce que le vrai fait dans l'appel (src/briefing/index.js) : il montre le conteneur, puis
    // charge sa scène ; scene 'echec' : la scène ne se charge pas, il le recache et rejette
    kit = { playCinematic: vi.fn((id, o) => {
      appels.push({ id, o, ...fond() })
      root.hidden = false
      if (scene === 'echec') { root.hidden = true; return Promise.reject(new Error('scène introuvable')) }
      return Promise.resolve({})
    }) }
    attente = []
    importer = vi.fn(() => new Promise((ok, ko) => attente.push({ ok: () => ok(kit), ko })))
    onDone = vi.fn()
    return executer(['cinematic', 'chargerCinematiques', 'fondNoir'],
      { kitCinematiques: null, kitEnRoute: null, importer, effectsReduced: () => reduit() }, avecImporteur(MAIN_SRC, KIT)).fns
  }

  beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => {}) })
  afterEach(() => { vi.restoreAllMocks(); document.body.innerHTML = '' })

  it('kit pas encore là : fond noir posé dans l\'appel, kit demandé une fois, puis la cinématique part sur un conteneur rendu au kit', async () => {
    const f = monter({ reduit: () => true })
    const audio = {}
    f.cinematic('m3', { onDone, audio })
    expect(importer.mock.calls).toEqual([[KIT]])
    expect(root.hidden, 'fond noir affiché dans l\'appel').toBe(false)
    const s = root.style
    expect([s.position, s.top, s.right, s.bottom, s.left, s.zIndex, s.backgroundColor])
      .toEqual(['fixed', '0px', '0px', '0px', '0px', '400', 'rgb(0, 0, 0)'])
    expect(kit.playCinematic).not.toHaveBeenCalled()
    attente[0].ok(); await flush()
    expect(appels).toEqual([{ id: 'm3', o: { onDone, audio, reducedMotion: true }, cache: true, style: '' }])
    expect(fond()).toEqual({ cache: false, style: '' })   // montré par le kit, plus par la main
    expect(onDone).not.toHaveBeenCalled()
    expect(console.error).not.toHaveBeenCalled()
  })

  it('kit arrivé : la cinématique part dans l\'appel, sans nouvel import ni fond posé à la main ; effets atténués relus', async () => {
    let reduit = false
    const f = monter({ reduit: () => reduit })
    f.cinematic('m1', { onDone }); attente[0].ok(); await flush()
    root.hidden = true   // la première s'est finie
    reduit = true
    const onDone2 = vi.fn()
    f.cinematic('m2', { onDone: onDone2 })
    expect(appels.map(x => x.id), 'm2 partie dans l\'appel').toEqual(['m1', 'm2'])
    expect(appels[1]).toEqual({ id: 'm2', o: { onDone: onDone2, reducedMotion: true }, cache: true, style: '' })
    expect(appels[0].o.reducedMotion).toBe(false)
    expect(importer).toHaveBeenCalledTimes(1)
  })

  it('kit en échec : onDone appelé une fois, erreur journalisée, fond noir retiré ; la cinématique suivante le redemande', async () => {
    const f = monter()
    f.cinematic('prologue-a', { onDone })
    const erreur = new Error('morceau introuvable')
    attente[0].ko(erreur); await flush()
    expect(onDone).toHaveBeenCalledTimes(1)
    expect(console.error).toHaveBeenCalledWith('[cinématique]', erreur)
    expect(fond(), 'rien ne reste sur l\'image du jeu').toEqual({ cache: true, style: '' })
    await flush()
    expect(onDone).toHaveBeenCalledTimes(1)
    const onDone2 = vi.fn()
    f.cinematic('prologue-a', { onDone: onDone2 })
    expect(importer).toHaveBeenCalledTimes(2)
    expect(root.hidden).toBe(false)
    attente[1].ok(); await flush()
    expect(appels.map(x => [x.id, x.cache, x.style])).toEqual([['prologue-a', true, '']])
    expect(onDone2).not.toHaveBeenCalled()
  })

  it('scène en échec (playCinematic rejette) : onDone appelé une fois, kit arrivé pendant l\'appel ou avant', async () => {
    const f = monter({ scene: 'echec' })
    f.cinematic('m4', { onDone }); attente[0].ok(); await flush()
    expect(onDone).toHaveBeenCalledTimes(1)
    const onDone2 = vi.fn()
    f.cinematic('m5', { onDone: onDone2 }); await flush()
    expect(onDone2).toHaveBeenCalledTimes(1)
    expect(console.error).toHaveBeenCalledTimes(2)
    expect(fond()).toEqual({ cache: true, style: '' })
  })

  it('deux cinématiques demandées avant l\'arrivée du kit : un import, jouées dans l\'ordre, le fond rendu au kit une fois', async () => {
    const f = monter()
    f.cinematic('a', { onDone }); f.cinematic('b', { onDone })
    expect(importer).toHaveBeenCalledTimes(1)
    attente[0].ok(); await flush()
    expect(appels.map(x => [x.id, x.cache, x.style])).toEqual([['a', true, ''], ['b', false, '']])
    expect(fond()).toEqual({ cache: false, style: '' })
  })

  it('le fond posé à la main est celui que la feuille du kit donne à #briefing-root (src/briefing/kit.css)', () => {
    const css = readSource(resolve(__dirname, '../src/briefing/kit.css'))
    const bloc = css.match(/(?:^|\n)#briefing-root\s*\{([^}]*)\}/)
    expect(bloc, 'règle #briefing-root absente de kit.css').not.toBeNull()
    const regle = Object.fromEntries(bloc[1].split(';').map(d => d.split(':').map(x => x.trim())).filter(([k]) => k))
    expect(regle).toMatchObject({ position: 'fixed', inset: '0', 'z-index': '400', background: '#000', cursor: 'pointer' })
    const f = monter()
    f.fondNoir(root, true)
    const s = root.style
    expect(root.hidden).toBe(false)
    expect([s.position, s.top, s.right, s.bottom, s.left, s.zIndex, s.backgroundColor, s.cursor])
      .toEqual(['fixed', '0px', '0px', '0px', '0px', '400', 'rgb(0, 0, 0)', 'pointer'])
    f.fondNoir(root, false)
    expect(fond()).toEqual({ cache: true, style: '' })
  })

  it('avec le vrai kit : à son arrivée, le conteneur est montré par sa feuille, sans style posé à la main, et la scène démarre', async () => {
    const vrai = await import('../src/briefing/index.js')
    vrai.registerScene('j2-essai', async () => ({ stClass: 'st j2', css: '', html: '<div class="scene" id="scene"></div>', start(K) { K.run({ beats: [{ min: 60000 }] }) } }))
    document.head.innerHTML = ''
    monter()
    const importe = vi.fn(() => Promise.resolve(vrai))
    const f = executer(['cinematic', 'chargerCinematiques', 'fondNoir'],
      { kitCinematiques: null, kitEnRoute: null, importer: importe, effectsReduced: () => false }, avecImporteur(MAIN_SRC, KIT)).fns
    f.cinematic('j2-essai', { onDone })
    expect(fond().cache).toBe(false)
    expect(root.style.cssText).not.toBe('')
    await flush(); await new Promise(r => setTimeout(r, 0)); await flush()
    expect(vrai.isCinematicPlaying()).toBe(true)
    expect(fond()).toEqual({ cache: false, style: '' })
    expect(document.getElementById('k-kit-css')).not.toBeNull()
    expect(root.querySelector('.st.j2 #scene')).not.toBeNull()
    ;(await vrai.playCinematic('j2-essai', {})).cancel()
    expect(vrai.isCinematicPlaying()).toBe(false)
    document.head.innerHTML = ''
  })
})

// ─── syncStatsPanel : le panneau à la demande ───────────────────────────────────────────────────────────────────────
// Rien de chargé tant que le panneau n'est demandé (?stats=1 ou réglage « Afficher les performances »), ni pendant
// l'enquête (son propre compteur) ; demandé, son module arrive une fois, le panneau est créé avec le renderer du jeu,
// puis affiché, caché et nourri comme avant J2. Module en échec : le jeu continue sans panneau, sans nouvel essai.
describe('syncStatsPanel : panneau de performances chargé une fois demandé', () => {
  let attente, panneau, createStatsPanel, importer, renderer, settings

  function monter({ url = false, reglage = false, phase = 'menu' } = {}) {
    panneau = { visible: false, show: vi.fn(() => { panneau.visible = true }), hide: vi.fn(() => { panneau.visible = false }), update: vi.fn() }
    createStatsPanel = vi.fn(() => panneau)
    attente = []
    importer = vi.fn(() => new Promise((ok, ko) => attente.push({ ok: () => ok({ createStatsPanel }), ko })))
    renderer = { info: {} }
    settings = { showStats: reglage }
    return executer(['syncStatsPanel'], { STATS_URL: url, settings, gamePhase: phase, statsPanel: null, statsDemande: false, renderer, importer },
      avecImporteur(MAIN_SRC, PANNEAU))
  }
  const images = (x, n, ms = 16) => { for (let i = 0; i < n; i++) x.fns.syncStatsPanel(ms) }

  beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => {}) })
  afterEach(() => { vi.restoreAllMocks() })

  it('ni ?stats=1 ni réglage : son module n\'est jamais demandé', async () => {
    const x = monter()
    images(x, 120); await flush()
    expect(importer).not.toHaveBeenCalled()
    expect(x.etat().statsPanel).toBeNull()
  })

  it('?stats=1 : module demandé une fois, panneau créé à son arrivée avec le renderer du jeu, puis affiché et nourri', async () => {
    const x = monter({ url: true })
    images(x, 5)
    expect(importer.mock.calls).toEqual([[PANNEAU]])
    expect(createStatsPanel).not.toHaveBeenCalled()
    attente[0].ok(); await flush()
    expect(createStatsPanel.mock.calls).toEqual([[{ renderer }]])
    expect(panneau.show).not.toHaveBeenCalled()
    x.fns.syncStatsPanel(17)
    expect(panneau.show).toHaveBeenCalledTimes(1)
    expect(panneau.update.mock.calls).toEqual([[17]])
    images(x, 3)
    expect(panneau.show).toHaveBeenCalledTimes(1)
    expect(panneau.update).toHaveBeenCalledTimes(4)
    expect(importer).toHaveBeenCalledTimes(1)
  })

  it('réglage coché en cours de partie : demandé à ce moment-là ; décoché : caché', async () => {
    const x = monter()
    images(x, 10)
    expect(importer).not.toHaveBeenCalled()
    settings.showStats = true
    images(x, 1)
    expect(importer).toHaveBeenCalledTimes(1)
    attente[0].ok(); await flush()
    images(x, 1)
    expect(panneau.visible).toBe(true)
    settings.showStats = false
    images(x, 1)
    expect(panneau.hide).toHaveBeenCalledTimes(1)
    expect(panneau.visible).toBe(false)
  })

  it('pendant l\'enquête (son propre compteur) : rien de demandé, même avec ?stats=1', async () => {
    const x = monter({ url: true, phase: 'investigation' })
    images(x, 30); await flush()
    expect(importer).not.toHaveBeenCalled()
    x.poser({ gamePhase: 'menu' })
    images(x, 1)
    expect(importer).toHaveBeenCalledTimes(1)
  })

  it('module en échec : erreur journalisée une fois, le jeu continue sans panneau ni nouvel essai', async () => {
    const x = monter({ url: true })
    images(x, 1)
    const erreur = new Error('morceau introuvable')
    attente[0].ko(erreur); await flush()
    expect(() => images(x, 60)).not.toThrow()
    await flush()
    expect(importer).toHaveBeenCalledTimes(1)
    expect(console.error.mock.calls).toEqual([['[performances]', erreur]])
    expect(x.etat().statsPanel).toBeNull()
  })
})
