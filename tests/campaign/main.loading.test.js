import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { MAIN_SRC as SRC, analyse, callsIn, callsInNode, executer } from '../gfx/mainSource.js'

// Faux GLTFLoader piloté fichier par fichier (comme tests/characters.progress.test.js), pour les fonctions de main.js
// exécutées telles quelles avec le vrai characters.js (chargement à la demande, plus bas) : chaque fichier demandé reste
// en route jusqu'à ok() ou echec().
const chargeur = vi.hoisted(() => ({ enRoute: new Map(), demandes: [] }))
vi.mock('three/examples/jsm/loaders/GLTFLoader.js', async () => {
  const THREE = await import('three')
  return {
    GLTFLoader: class {
      loadAsync(url) {
        chargeur.demandes.push(url)
        return new Promise((resolve, reject) => chargeur.enRoute.set(url, {
          ok: () => { chargeur.enRoute.delete(url); resolve({ scene: new THREE.Group(), animations: [] }) },
          echec: () => { chargeur.enRoute.delete(url); reject(new Error('404 ' + url)) },
        }))
      }
    },
  }
})

// Câblage du chargement des modèles et du contexte perdu dans main.js (spec du lot 1 §4.4). main.js ne s'importe pas
// sous jsdom : les aides (campaign/loading.js, characters.js) ont leurs tests, cette garde vérifie leurs points d'appel
// en lisant le source. Critère du §6 : aucune mission ne démarre avec des PNJ procéduraux si les modèles sont encore en
// cours de chargement. startLevel (qui monte la mission, mountLevel) n'est donc appelée que par enterLevel, qui passe
// par startWhenReady : avant ce lot, launchLevel l'appelait directement, sans rien attendre.

const IMPORTS = {
  startWhenReady: './campaign/loading.js',
  waitForCharacters: './campaign/loading.js',
  createLoadingScreen: './campaign/loading.js',
  watchContextLoss: './campaign/loading.js',
  makeModal: './campaign/loading.js',
  charactersReady: './characters.js',
  charactersProgress: './characters.js',
  charactersSettled: './characters.js',
}

// [fonction de main.js, appel qu'elle doit faire, nombre d'appels attendus (1 par défaut)]
const CALLS = [
  ['launchLevel', 'enterLevel', 2],   // briefing déjà vu, et à la fin du briefing
  ['enterLevel', 'startWhenReady'],
  ['enterLevel', 'waitForCharacters'],
  ['enterLevel', 'startLevel'],
  ['onRenderLost', 'pauseGame'],      // la partie s'arrête derrière l'écran « Le rendu a été interrompu »
  ['onRenderLost', 'releaseMouse'],   // le pointeur revient pour cliquer RECHARGER
  ['onRenderLost', 'makeModal'],      // le reste de la page devient inerte : ni clic ni clavier sous l'écran
]

// Identifiants que enterLevel doit passer à startWhenReady et waitForCharacters (sans les appeler elle-même)
const REFS = { enterLevel: ['charactersSettled', 'charactersReady', 'charactersProgress'] }

// Noms des fonctions de main.js (et '(module)' pour le premier niveau) qui appellent `callee`.
function callersOf(a, callee) {
  const out = new Set()
  for (const [name, fn] of a.fns) if (callsInNode(a, fn.body).some(c => c.callee === callee)) out.add(name)
  const top = a.program.body.filter(n => n.type !== 'FunctionDeclaration' && n.type !== 'ImportDeclaration')
  if (callsInNode(a, top).some(c => c.callee === callee)) out.add('(module)')
  return [...out].sort()
}

// Instruction de premier niveau qui appelle `callee`, et les appels qu'elle contient (arguments compris).
function topLevelCall(a, callee) {
  const st = a.program.body.find(n => n.type === 'ExpressionStatement' && n.expression.type === 'CallExpression'
    && a.source.slice(n.expression.callee.start, n.expression.callee.end) === callee)
  return st ? { text: a.source.slice(st.start, st.end), calls: callsInNode(a, st).map(c => c.callee) } : null
}

// Écouteur clavier de premier niveau qui gère Échap (pause et reprise de la mission) : son texte, ou null.
function escapeListener(a) {
  const st = a.program.body.find(n => n.type === 'ExpressionStatement'
    && a.source.slice(n.start, n.end).startsWith("document.addEventListener('keydown'")
    && a.source.slice(n.start, n.end).includes('resumeGame()'))
  return st ? a.source.slice(st.start, st.end) : null
}

// Rendu interrompu (relecture de L5) : la pause de la spec §4.4 tient jusqu'au rechargement. onRenderLost pose le
// drapeau renderLost ; Échap ne reprend pas la partie sous l'écran (le focus est sur RECHARGER, mais la touche remonte
// au document) ; une mission en attente des modèles ou au bout de son briefing ne démarre pas dessous ; resumeGame,
// seul chemin vers la reprise (Échap, bouton REPRENDRE), refuse de reprendre, même si un bouton du menu pause était
// activé sous l'écran (la page est rendue inerte, makeModal, mais la garde ne dépend pas d'elle).
const RENDER_LOST_GUARD = /if \([^)]*\brenderLost\b[^)]*\) return\b/
function renderLostFaults(a) {
  const faults = []
  const body = name => { const fn = a.fns.get(name); return fn ? a.source.slice(fn.body.start, fn.body.end) : '' }
  if (!/\brenderLost = true\b/.test(body('onRenderLost'))) faults.push('onRenderLost ne pose pas renderLost')
  if (!/isCurrent = \(\) => [^\n]*\brenderLost\b/.test(body('enterLevel'))) faults.push('enterLevel démarre une mission sous le rendu interrompu')
  const resume = body('resumeGame')
  const resumeGuard = RENDER_LOST_GUARD.exec(resume)
  if (!resumeGuard || resumeGuard.index > resume.indexOf("gamePhase = 'playing'")) faults.push('resumeGame reprend la partie sous le rendu interrompu')
  if (!/makeModal\(contextLostEl\)/.test(body('onRenderLost'))) faults.push('onRenderLost ne rend pas son écran modal')
  const esc = escapeListener(a)
  if (!esc) faults.push('Échap n\'est plus géré au clavier')
  else {
    const guard = RENDER_LOST_GUARD.exec(esc)
    if (!guard || guard.index > esc.indexOf('resumeGame()')) faults.push('Échap reprend la partie sous le rendu interrompu')
  }
  return faults
}

function wiringFaults(source) {
  const a = analyse(source)
  const faults = renderLostFaults(a)
  for (const [name, from] of Object.entries(IMPORTS)) {
    if (a.imports.get(name)?.from !== from) faults.push(`${name} n'est pas importé de ${from}`)
  }
  for (const [fn, callee, count = 1] of CALLS) {
    const calls = callsIn(a, fn)
    if (!calls) faults.push(`${fn} absente de main.js`)
    else if (calls.filter(c => c.callee === callee).length < count) faults.push(`${fn} n'appelle pas ${callee}()`)
  }
  for (const [fn, ids] of Object.entries(REFS)) {
    const node = a.fns.get(fn)
    if (!node) continue
    const body = a.source.slice(node.body.start, node.body.end)
    for (const id of ids) if (!new RegExp(`\\b${id}\\b`).test(body)) faults.push(`${fn} ne passe pas ${id}`)
  }
  const starters = callersOf(a, 'startLevel')
  if (starters.join() !== 'enterLevel') faults.push(`startLevel appelée hors de enterLevel : ${starters.join(', ')}`)
  const watch = topLevelCall(a, 'watchContextLoss')
  if (!watch) faults.push('watchContextLoss n\'est pas appelée au chargement')
  else {
    if (!watch.text.includes('renderer.domElement')) faults.push('watchContextLoss n\'écoute pas le canevas du renderer')
    if (!watch.text.includes('onRenderLost')) faults.push('watchContextLoss ne passe pas onRenderLost')
    if (!watch.calls.includes('location.reload')) faults.push('contexte rendu sans rechargement de la page')
  }
  const reload = a.program.body.find(n => n.type === 'ExpressionStatement' && a.source.slice(n.start, n.end).includes("'btn-context-reload'"))
  if (!reload || !callsInNode(a, reload).some(c => c.callee === 'location.reload')) faults.push('RECHARGER ne recharge pas la page')
  return faults
}

describe('main.js : les missions attendent les modèles, le contexte perdu est rattrapé', () => {
  it('chaque aide est importée de son module et appelée là où il faut', () => {
    expect(wiringFaults(SRC)).toEqual([])
  })
})

// Témoins : chaque mutation reproduit un câblage manquant ; elle doit changer le source et faire apparaître son défaut.
describe('témoins de la garde', () => {
  const mutated = (next) => { expect(next).not.toBe(SRC); return next }
  const a = analyse(SRC)

  it('launchLevel qui lance startLevel directement, comme avant ce lot : rouge', () => {
    const fn = a.fns.get('launchLevel')
    const body = SRC.slice(fn.start, fn.end)
    const next = mutated(SRC.slice(0, fn.start) + body.replaceAll('enterLevel(n)', 'startLevel(n)') + SRC.slice(fn.end))
    const faults = wiringFaults(next)
    expect(faults).toContain('launchLevel n\'appelle pas enterLevel()')
    expect(faults).toContain('startLevel appelée hors de enterLevel : enterLevel, launchLevel')
  })

  // Chaque appel attendu retiré tour à tour (les deux chemins de launchLevel, chacun de son côté).
  for (const [fn, callee] of CALLS) {
    const found = (callsIn(a, fn) || []).filter(x => x.callee === callee)
    it(`${fn} sans ${callee}() : rouge`, () => {
      expect(found.length, `${fn} n'appelle déjà plus ${callee}() : témoin impossible`).toBeGreaterThan(0)
      for (const c of found) {
        const next = mutated(SRC.slice(0, c.start) + 'void 0' + SRC.slice(c.end))
        expect(wiringFaults(next)).toContain(`${fn} n'appelle pas ${callee}()`)
      }
    })
  }

  for (const [name, from] of Object.entries(IMPORTS)) {
    it(`${name} remplacé par une copie locale : rouge`, () => {
      const s = a.imports.get(name)?.node
      expect(s, `${name} n'est déjà plus importé : témoin impossible`).toBeDefined()
      const next = mutated(SRC.slice(0, s.start) + `${name} as ${name}Importe` + SRC.slice(s.end) + `\nfunction ${name}() {}\n`)
      expect(wiringFaults(next)).toContain(`${name} n'est pas importé de ${from}`)
    })
  }

  it('enterLevel qui attend sans dire si les modèles sont déjà prêts : rouge', () => {
    const fn = a.fns.get('enterLevel')
    const body = SRC.slice(fn.start, fn.end)
    const next = mutated(SRC.slice(0, fn.start) + body.replace(/charactersSettled/g, '() => false') + SRC.slice(fn.end))
    expect(wiringFaults(next)).toContain('enterLevel ne passe pas charactersSettled')
  })

  it('un autre départ direct de startLevel (raccourci, route) : rouge', () => {
    const next = mutated(SRC + '\nfunction raccourci() { startLevel(2) }\n')
    expect(wiringFaults(next)).toContain('startLevel appelée hors de enterLevel : enterLevel, raccourci')
  })

  it('sans écoute du contexte perdu : rouge', () => {
    const st = topLevelCall(a, 'watchContextLoss')
    expect(st, 'watchContextLoss n\'est déjà plus appelée : témoin impossible').not.toBeNull()
    const next = mutated(SRC.replace(st.text, ''))
    expect(wiringFaults(next)).toContain('watchContextLoss n\'est pas appelée au chargement')
  })

  it('contexte rendu sans rechargement : rouge', () => {
    const st = topLevelCall(a, 'watchContextLoss')
    const next = mutated(SRC.replace(st.text, st.text.replace('location.reload()', 'void 0')))
    expect(wiringFaults(next)).toContain('contexte rendu sans rechargement de la page')
  })

  it('rendu interrompu sans drapeau : rouge', () => {
    const fn = a.fns.get('onRenderLost')
    const body = SRC.slice(fn.body.start, fn.body.end)
    expect(body, 'onRenderLost ne pose déjà plus renderLost : témoin impossible').toMatch(/\brenderLost = true\b/)
    const next = mutated(SRC.slice(0, fn.body.start) + body.replace(/\brenderLost = true\b/, 'void 0') + SRC.slice(fn.body.end))
    expect(wiringFaults(next)).toContain('onRenderLost ne pose pas renderLost')
  })

  it('mission en attente des modèles ou au bout du briefing, lancement qui ignore le rendu interrompu : rouge', () => {
    const fn = a.fns.get('enterLevel')
    const body = SRC.slice(fn.body.start, fn.body.end)
    const next = mutated(SRC.slice(0, fn.body.start) + body.replace(/ && !renderLost\b/, '') + SRC.slice(fn.body.end))
    expect(wiringFaults(next)).toContain('enterLevel démarre une mission sous le rendu interrompu')
  })

  it('Échap sans garde du rendu interrompu, comme dans le commit de L5 : rouge', () => {
    const esc = escapeListener(a)
    expect(esc, 'Échap n\'est déjà plus géré : témoin impossible').not.toBeNull()
    const next = mutated(SRC.replace(esc, esc.replace(/\n[^\n]*if \([^)]*\brenderLost\b[^)]*\) return\b[^\n]*/, '')))
    expect(wiringFaults(next)).toContain('Échap reprend la partie sous le rendu interrompu')
  })

  // Relecture de L5 : depuis RECHARGER, Maj+Tab jusqu'à REPRENDRE puis Entrée reprenait la partie sous l'écran.
  it('resumeGame sans garde du rendu interrompu, comme dans le commit de relecture de L5 : rouge', () => {
    const fn = a.fns.get('resumeGame')
    const body = SRC.slice(fn.body.start, fn.body.end)
    expect(body, 'resumeGame n\'a déjà plus de garde : témoin impossible').toMatch(RENDER_LOST_GUARD)
    const next = mutated(SRC.slice(0, fn.body.start) + body.replace(/\n[^\n]*if \([^)]*\brenderLost\b[^)]*\) return\b[^\n]*/, '') + SRC.slice(fn.body.end))
    expect(wiringFaults(next)).toContain('resumeGame reprend la partie sous le rendu interrompu')
  })

  it('garde de resumeGame placée après la reprise : rouge', () => {
    const fn = a.fns.get('resumeGame')
    const body = SRC.slice(fn.body.start, fn.body.end)
    const guard = /\n[^\n]*if \([^)]*\brenderLost\b[^)]*\) return\b[^\n]*/.exec(body)
    expect(guard, 'resumeGame n\'a déjà plus de garde : témoin impossible').not.toBeNull()
    const moved = body.replace(guard[0], '').replace(/\n\}$/, guard[0] + '\n}')
    const next = mutated(SRC.slice(0, fn.body.start) + moved + SRC.slice(fn.body.end))
    expect(wiringFaults(next)).toContain('resumeGame reprend la partie sous le rendu interrompu')
  })

  it('écran modal posé sur un autre élément que celui du rendu interrompu : rouge', () => {
    const fn = a.fns.get('onRenderLost')
    const body = SRC.slice(fn.body.start, fn.body.end)
    expect(body, 'onRenderLost ne rend déjà plus son écran modal : témoin impossible').toContain('makeModal(contextLostEl)')
    const next = mutated(SRC.slice(0, fn.body.start) + body.replace('makeModal(contextLostEl)', 'makeModal(pauseEl)') + SRC.slice(fn.body.end))
    expect(wiringFaults(next)).toContain('onRenderLost ne rend pas son écran modal')
  })

  it('RECHARGER sans rechargement : rouge', () => {
    const st = a.program.body.find(n => n.type === 'ExpressionStatement' && SRC.slice(n.start, n.end).includes("'btn-context-reload'"))
    expect(st, 'RECHARGER n\'est déjà plus branché : témoin impossible').toBeDefined()
    const text = SRC.slice(st.start, st.end)
    const next = mutated(SRC.replace(text, text.replace('location.reload()', 'void 0')))
    expect(wiringFaults(next)).toContain('RECHARGER ne recharge pas la page')
  })
})

// ── Chargement à la demande (spec du lot 5 §3.5, décision 1, b : T4 de Rayan ; plan, tâche D2) ──────────────────────
// Plus aucun modèle au chargement du module : au repos du menu, l'ensemble de la mission que propose le bouton principal
// (chargerAuRepos), jamais dans la première seconde du menu ; au clic d'une mission, son ensemble (launchLevel), qu'elle
// attend seul (enterLevel, et la préparation pendant son briefing) ; au clic MULTIJOUEUR, le pool du PvP ; les routes
// ?memtest=1 et ?sonde=1, les sept (références comparables). Témoins rouges, sur le main.js d'avant D2 : les modèles
// demandés au chargement du module (« const charactersLoading = preloadCharacters() ») ; aucun ensemble demandé au clic ;
// une mission qui attend tout ce qui a été demandé (un autre ensemble en route la retient) ; ni MULTIJOUEUR, ni route
// memtest. chargerAuRepos, fonction neuve : témoins par mutation.

const IMPORTS_D2 = {
  chargerModeles: './characters.js',
  TOUS_LES_MODELES: './characters.js',
  modelesDeLaMission: './campaign/modeles.js',
  modelesDuPvp: './campaign/modeles.js',
}

// Appels faits hors de toute fonction (au chargement du module) : ni les fonctions déclarées, ni les rappels (flèches,
// expressions de fonction), qui tournent plus tard.
function appelsAuChargement(a) {
  const out = []
  const walk = node => {
    if (Array.isArray(node)) return node.forEach(walk)
    if (!node || typeof node !== 'object') return
    if (['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression'].includes(node.type)) return
    if (node.type === 'CallExpression') out.push(a.source.slice(node.callee.start, node.callee.end))
    for (const k in node) if (k !== 'parent') walk(node[k])
  }
  walk(a.program.body.filter(n => n.type !== 'ImportDeclaration'))
  return out
}

// Instruction de premier niveau dont le texte contient `bout`.
const instruction = (a, bout) => a.program.body.find(n => n.type !== 'FunctionDeclaration' && a.source.slice(n.start, n.end).includes(bout))

function demandeFaults(source) {
  const a = analyse(source)
  const faults = []
  for (const [name, from] of Object.entries(IMPORTS_D2)) {
    if (a.imports.get(name)?.from !== from) faults.push(`${name} n'est pas importé de ${from}`)
  }
  const auChargement = appelsAuChargement(a)
  if (/\bpreloadCharacters\b/.test(source) || auChargement.includes('chargerModeles')) faults.push('modèles demandés au chargement du module')
  if (auChargement.filter(c => c === 'chargerAuRepos').length !== 1) faults.push('repos du menu non programmé au chargement')
  if (!(callsIn(a, 'showMenu') || []).some(c => c.callee === 'chargerAuRepos')) faults.push('repos du menu non programmé au retour au menu')
  const reset = instruction(a, 'resetBtn.onclick')
  if (!reset || !callsInNode(a, reset).some(c => c.callee === 'chargerAuRepos')) faults.push('repos du menu non programmé quand la sauvegarde est effacée')
  const multi = instruction(a, "getElementById('btn-multiplayer').addEventListener('click'")
  const appels = multi ? callsInNode(a, multi).map(c => a.source.slice(c.start, c.end)) : []
  if (!appels.includes('chargerModeles(modelesDuPvp())')) faults.push('MULTIJOUEUR ne demande pas le pool du PvP')
  // RETOUR du menu MULTIJOUEUR rend le menu sans showMenu (src/pvp/salon.js) : le repos y est reprogrammé (relecture de D2).
  const retour = instruction(a, "getElementById('btn-mp-back').addEventListener('click'")
  if (!retour || !callsInNode(a, retour).some(c => c.callee === 'chargerAuRepos')) faults.push('repos du menu non programmé au RETOUR du menu MULTIJOUEUR')
  const dev = a.program.body.find(n => n.type === 'IfStatement' && a.source.slice(n.test.start, n.test.end) === 'import.meta.env.DEV')
  const route = dev && a.source.slice(dev.start, dev.end).match(/if \(q\.has\('memtest'\)\) \{[\s\S]*?\n {2}\}\n/)
  if (!route || !/await chargerModeles\(TOUS_LES_MODELES\)/.test(route[0])) faults.push('route ?memtest=1 sans les sept modèles')
  return faults
}

describe('main.js : chargement des modèles à la demande (lot 5, D2)', () => {
  it('aucun modèle au chargement du module ; repos du menu programmé ; MULTIJOUEUR, son RETOUR et route memtest câblés', () => {
    expect(demandeFaults(SRC)).toEqual([])
  })
})

describe('témoins de la garde du chargement à la demande', () => {
  const mutated = (next) => { expect(next).not.toBe(SRC); return next }
  const a = analyse(SRC)

  it('les sept demandés au chargement du module, comme avant D2 : rouge', () => {
    const next = mutated(SRC.replace(/\nchargerAuRepos\(\)/, '\nconst charactersLoading = chargerModeles(TOUS_LES_MODELES)\nchargerAuRepos()'))
    expect(demandeFaults(next)).toContain('modèles demandés au chargement du module')
  })

  it('repos du menu oublié au chargement, au retour au menu, à l\'effacement de la sauvegarde, au RETOUR du menu MULTIJOUEUR : rouge', () => {
    expect(demandeFaults(mutated(SRC.replace(/\nchargerAuRepos\(\)/, '\nvoid 0')))).toContain('repos du menu non programmé au chargement')
    const fn = a.fns.get('showMenu')
    const corps = SRC.slice(fn.start, fn.end)
    expect(demandeFaults(mutated(SRC.replace(corps, corps.replace('chargerAuRepos()', 'void 0'))))).toContain('repos du menu non programmé au retour au menu')
    const reset = instruction(a, 'resetBtn.onclick')
    const texte = SRC.slice(reset.start, reset.end)
    expect(demandeFaults(mutated(SRC.replace(texte, texte.replace('chargerAuRepos()', 'void 0'))))).toContain('repos du menu non programmé quand la sauvegarde est effacée')
    const retour = instruction(a, "getElementById('btn-mp-back').addEventListener('click'")
    expect(retour, 'RETOUR non câblé : témoin impossible').toBeDefined()
    const ecoute = SRC.slice(retour.start, retour.end)
    expect(demandeFaults(mutated(SRC.replace(ecoute, ecoute.replace('chargerAuRepos()', 'void 0'))))).toContain('repos du menu non programmé au RETOUR du menu MULTIJOUEUR')
  })

  it('MULTIJOUEUR sans le pool du PvP : rouge', () => {
    const multi = instruction(a, "getElementById('btn-multiplayer').addEventListener('click'")
    const texte = SRC.slice(multi.start, multi.end)
    expect(demandeFaults(mutated(SRC.replace(texte, texte.replace('chargerModeles(modelesDuPvp())', 'chargerModeles([])'))))).toContain('MULTIJOUEUR ne demande pas le pool du PvP')
  })

  it('route ?memtest=1 qui n\'attend plus les sept : rouge', () => {
    expect(demandeFaults(mutated(SRC.replace('await chargerModeles(TOUS_LES_MODELES)', 'chargerModeles(TOUS_LES_MODELES)')))).toContain('route ?memtest=1 sans les sept modèles')
  })

  for (const [name, from] of Object.entries(IMPORTS_D2)) {
    it(`${name} remplacé par une copie locale : rouge`, () => {
      const s = a.imports.get(name)?.node
      expect(s, `${name} n'est pas importé : témoin impossible`).toBeDefined()
      const next = mutated(SRC.slice(0, s.start) + `${name} as ${name}Importe` + SRC.slice(s.end))
      expect(demandeFaults(next)).toContain(`${name} n'est pas importé de ${from}`)
    })
  }
})

// Fonctions de main.js exécutées telles quelles (tests/gfx/mainSource.js, executer), avec le vrai characters.js et son
// faux GLTFLoader, les vrais ensembles (src/campaign/modeles.js), l'attente (campaign/loading.js) et la préparation
// pendant le briefing (campaign/prepare.js) ; le reste du jeu en doublures.
// Délais larges : chaque test réimporte ses modules (vi.resetModules), lent sur une machine chargée.
describe('au clic d\'une mission : son ensemble, qu\'elle attend seul', { timeout: 60000 }, () => {
  let C, modeles, missions, chargement, preparation
  const flush = () => new Promise(r => setTimeout(r, 0))
  // Jusqu'à ce que vrai() le soit, 20 s au plus (le chargeur arrive par import(), lent sur une machine chargée)
  const attendre = async vrai => { const t0 = Date.now(); while (!vrai() && Date.now() - t0 < 20000) await flush() }
  const finir = async urls => {
    for (const u of urls) chargeur.enRoute.get(u).ok()
    for (let k = 0; k < 20; k++) await flush()
  }
  const sauvegarde = (n, vu) => ({ currentLevel: n, campaignDone: false, briefingSeen: Array(6).fill(vu) })

  beforeEach(async () => {
    chargeur.enRoute = new Map(); chargeur.demandes = []
    vi.spyOn(console, 'log').mockImplementation(() => {})
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.resetModules()
    C = await import('../../src/characters.js')
    modeles = await import('../../src/campaign/modeles.js')
    missions = await import('../../src/campaign/missions/index.js')
    chargement = await import('../../src/campaign/loading.js')
    preparation = await import('../../src/campaign/prepare.js')
  }, 60000)
  afterEach(async () => {
    for (const f of [...chargeur.enRoute.values()]) f.ok()   // plus rien en route : les attentes finissent
    await new Promise(r => setTimeout(r, 300))
    vi.restoreAllMocks()
  }, 60000)

  // launchLevel et enterLevel du jeu ; traces : départs (startLevel), montages pendant le briefing (prepareLevel),
  // cinématiques jouées.
  function jeu(upgradeState) {
    const traces = { departs: [], preparations: [], cinematiques: [] }
    const el = () => ({ style: {} })
    const m = executer(['launchLevel', 'enterLevel'], {
      abortInvestigation: () => {}, missionToken: 0, renderLost: false,
      menuEl: el(), upgradeEl: el(), gameOverEl: el(), levelClearEl: el(), pauseEl: el(), settingsEl: el(), hudEl: el(), instruction: el(),
      hideScope: () => {}, releaseMouse: () => {}, clearEntities: () => {}, stopMissionAmbience: () => {},
      upgradeState, gamePhase: 'menu', clock: { getDelta: () => 0 }, markBriefingSeen: () => {}, saveProgress: () => {},
      cinematic: id => traces.cinematiques.push(id), cinematicAudio: () => null,
      prepareDuringBriefing: preparation.prepareDuringBriefing, afterPaint: fn => fn(), prepareLevel: n => traces.preparations.push(n),
      startWhenReady: chargement.startWhenReady, waitForCharacters: chargement.waitForCharacters, loadingScreen: { show() {}, hide() {} },
      startLevel: n => traces.departs.push(n),
      chargerModeles: C.chargerModeles, charactersSettled: C.charactersSettled, charactersReady: C.charactersReady,
      charactersProgress: C.charactersProgress, modelesDeLaMission: modeles.modelesDeLaMission, missionFor: missions.missionFor,
    })
    return { ...m, traces }
  }
  const ensembleDe = n => modeles.modelesDeLaMission(missions.missionFor(n))
  // L'ensemble de la mission n chargé (clips communs compris), puis un modèle hors de lui demandé et laissé en route :
  // le pool du PvP, ou l'ensemble d'une autre mission demandé au repos du menu.
  async function ensemblePretAutreEnRoute(n) {
    const ensemble = ensembleDe(n)
    C.chargerModeles(ensemble)
    await attendre(() => chargeur.enRoute.size === ensemble.length + 1)
    await finir([C.CLIPS_COMMUNS, ...ensemble])
    await attendre(() => C.modelesPrets(ensemble))
    expect(C.modelesPrets(ensemble), 'ensemble chargé avant le clic').toBe(true)
    const autre = C.TOUS_LES_MODELES.find(u => !ensemble.includes(u))
    C.chargerModeles([autre])
    await attendre(() => chargeur.enRoute.has(autre))
    return { ensemble, autre }
  }

  it('REPRENDRE (briefing vu) : la mission demande son ensemble, et lui seul, puis part à son arrivée', async () => {
    const n = 5
    const ensemble = ensembleDe(n)
    expect(ensemble.length, 'un ensemble plus petit que les sept : témoin possible').toBeLessThan(C.TOUS_LES_MODELES.length)
    const j = jeu(sauvegarde(n, true))
    j.fns.launchLevel(n)
    await attendre(() => chargeur.enRoute.size === ensemble.length + 1)
    expect([...chargeur.demandes].sort(), 'fichiers demandés au clic').toEqual([C.CLIPS_COMMUNS, ...ensemble].sort())
    expect(j.traces.departs, 'pas de départ avant ses modèles').toEqual([])
    await finir([C.CLIPS_COMMUNS, ...ensemble])
    await attendre(() => j.traces.departs.length > 0)
    expect(j.traces.departs).toEqual([n])
  })

  it('un fichier de l\'ensemble en échec au repos du menu est redemandé au clic', async () => {
    const n = 2
    const ensemble = ensembleDe(n)
    C.chargerModeles(ensemble)
    await attendre(() => chargeur.enRoute.size === ensemble.length + 1)
    chargeur.enRoute.get(ensemble[0]).echec()
    await finir([C.CLIPS_COMMUNS, ...ensemble.slice(1)])
    const j = jeu(sauvegarde(n, true))
    j.fns.launchLevel(n)
    await attendre(() => chargeur.enRoute.has(ensemble[0]))
    expect(chargeur.demandes.filter(u => u === ensemble[0]), 'demandé au repos, puis au clic').toHaveLength(2)
  })

  it('REPRENDRE (briefing vu) : son ensemble chargé, la mission part dans le même appel, même si un autre est en route', async () => {
    const n = 5
    const { autre } = await ensemblePretAutreEnRoute(n)
    const j = jeu(sauvegarde(n, true))
    j.fns.launchLevel(n)
    expect(j.traces.departs, `départ sans attendre ${autre.split('/').pop()}`).toEqual([n])
    expect(chargeur.demandes.filter(u => u === autre), 'l\'autre fichier n\'est pas redemandé').toHaveLength(1)
  })

  it('REPRENDRE (briefing vu) : son ensemble et un autre en route, la mission part à l\'arrivée du sien', async () => {
    const n = 5
    const ensemble = ensembleDe(n)
    const autre = C.TOUS_LES_MODELES.find(u => !ensemble.includes(u))
    C.chargerModeles([autre])
    await attendre(() => chargeur.enRoute.has(autre))
    const j = jeu(sauvegarde(n, true))
    j.fns.launchLevel(n)
    await attendre(() => ensemble.every(u => chargeur.enRoute.has(u)))
    expect(j.traces.departs).toEqual([])
    await finir([C.CLIPS_COMMUNS, ...ensemble])
    await attendre(() => j.traces.departs.length > 0)
    expect(j.traces.departs, `départ sans attendre ${autre.split('/').pop()}, encore en route`).toEqual([n])
    expect(chargeur.enRoute.has(autre)).toBe(true)
  })

  it('briefing à voir : son ensemble chargé, la mission se monte sur l\'écran noir, même si un autre est en route', async () => {
    const n = 6
    await ensemblePretAutreEnRoute(n)
    const j = jeu(sauvegarde(n, false))
    j.fns.launchLevel(n)
    expect(j.traces.cinematiques).toEqual(['m6'])
    expect(j.traces.preparations, 'montée avant que la cinématique ne démarre').toEqual([n])
  })
})

// Repos du menu (chargerAuRepos), sur une horloge simulée : la première image peinte 16 ms après l'appel (afterPaint),
// le fil principal libre tout de suite, ou jamais avant l'échéance de requestIdleCallback.
describe('repos du menu : l\'ensemble de la mission proposée, jamais dans la première seconde', { timeout: 60000 }, () => {
  let modeles, missions
  beforeEach(async () => {
    vi.resetModules()
    modeles = await import('../../src/campaign/modeles.js')
    missions = await import('../../src/campaign/missions/index.js')
    vi.useFakeTimers()
  }, 60000)
  afterEach(() => vi.useRealTimers())

  function menu({ niveau = 4, fini = false, libre = true } = {}) {
    const demandes = []
    const t0 = Date.now()
    const m = executer(['chargerAuRepos'], {
      afterPaint: fn => setTimeout(fn, 16),
      requestIdleCallback: libre ? fn => setTimeout(fn, 0) : (fn, { timeout }) => setTimeout(fn, timeout),
      gamePhase: 'menu', campaignPaused: false, menuEl: { style: { display: '' } },
      upgradeState: { currentLevel: niveau, campaignDone: fini },
      chargerModeles: urls => demandes.push({ ms: Date.now() - t0, urls: [...urls] }),
      modelesDeLaMission: modeles.modelesDeLaMission, missionFor: missions.missionFor,
    })
    return { ...m, demandes }
  }
  const ensembleDe = n => modeles.modelesDeLaMission(missions.missionFor(n))

  for (const libre of [true, false]) {
    it(`REPRENDRE : MISSION 4, fil ${libre ? 'libre' : 'occupé jusqu\'à l\'échéance'} : rien la première seconde, puis l'ensemble de M4`, () => {
      const m = menu({ niveau: 4, libre })
      m.fns.chargerAuRepos()
      vi.advanceTimersByTime(16 + 999)
      expect(m.demandes, 'première seconde du menu').toEqual([])
      vi.advanceTimersByTime(1001)
      expect(m.demandes.map(d => d.urls), 'au plus tard 2 s après la première image').toEqual([ensembleDe(4)])
      vi.advanceTimersByTime(10000)
      expect(m.demandes).toHaveLength(1)
    })
  }

  it('COMMENCER : l\'ensemble de M1 ; VOIR LA FIN : aucun modèle', () => {
    const debut = menu({ niveau: 1 })
    debut.fns.chargerAuRepos()
    vi.advanceTimersByTime(5000)
    expect(debut.demandes.map(d => d.urls)).toEqual([ensembleDe(1)])
    const fin = menu({ niveau: 1, fini: true })
    fin.fns.chargerAuRepos()
    vi.advanceTimersByTime(5000)
    expect(fin.demandes.flatMap(d => d.urls)).toEqual([])
  })

  it('la mission proposée au moment du repos : sauvegarde effacée pendant la seconde de repos, l\'ensemble de M1', () => {
    const m = menu({ niveau: 5 })
    m.fns.chargerAuRepos()
    vi.advanceTimersByTime(500)
    m.poser({ upgradeState: { currentLevel: 1, campaignDone: false } })
    vi.advanceTimersByTime(5000)
    expect(m.demandes.map(d => d.urls)).toEqual([ensembleDe(1)])
  })

  for (const [quitte, valeurs] of [
    ['une mission lancée', { gamePhase: 'briefing' }],
    ['le menu MULTIJOUEUR ouvert', { menuEl: { style: { display: 'none' } } }],
    ['une manche du PvP en cours', { campaignPaused: true }],
  ]) {
    it(`menu quitté pendant le repos (${quitte}) : aucun modèle demandé`, () => {
      const m = menu({ niveau: 3 })
      m.fns.chargerAuRepos()
      vi.advanceTimersByTime(300)
      m.poser(valeurs)
      vi.advanceTimersByTime(5000)
      expect(m.demandes).toEqual([])
    })
  }
})
