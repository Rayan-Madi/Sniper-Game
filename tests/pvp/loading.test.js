import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { modelesDuPvp, modelesDeLaMission } from '../../src/campaign/modeles.js'
import { missionFor } from '../../src/campaign/missions/index.js'
import { MAIN_SRC, analyse, executer } from '../gfx/mainSource.js'

// Départ d'une manche PvP pendant le chargement des modèles (spec du lot 1 §4.4 et §6) : la manche attend les modèles
// derrière l'écran PRÉPARATION DU DOSSIER, sinon la foule et l'avatar seraient procéduraux (et l'avatar du
// contre-tueur, sans modèle, invisible). Le relais envoie le départ dès que les deux joueurs sont là : celui dont les
// modèles arrivent encore attend chez lui, son intro de rôle et son chrono partent ensuite (ils sont locaux).
// Vrai net.js sur un faux WebSocket, vrai characters.js dont on pilote la fin du chargement.

vi.mock('../../src/main.js', () => ({ setCampaignPaused: vi.fn() }))
vi.mock('../../src/scene.js', async () => {
  const THREE = await import('three')
  return {
    scene: new THREE.Scene(),
    camera: new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 500),
    sun: new THREE.DirectionalLight(),   // l'arène du PvP et le décor du menu y posent leur profil de caméra
    renderer: { render() {}, domElement: document.createElement('canvas') },
    setLighting() {},
  }
})
const intro = vi.hoisted(() => ({ active: false, onDone: null, role: null, plays: 0 }))
vi.mock('../../src/pvp/pvpIntro.js', () => ({
  playPvpIntro(role, arena, onTick, onDone) { intro.active = true; intro.onDone = onDone; intro.role = role; intro.plays++ },
  isPvpIntroActive: () => intro.active,
  stopPvpIntro() { intro.active = false; intro.onDone = null },
}))
// Chargement des modèles piloté : en cours tant que load.settled est faux, fini quand load.finish() est appelé. Un
// ensemble passé aux adaptateurs (urls : la manche attend le pool du PvP, tâche D2 du lot 5) suit le même état, sauf
// quand load.prets le pilote à part : ses fichiers prêts, quand le reste de ce qui a été demandé est encore en route.
const load = vi.hoisted(() => ({ settled: true, progress: 1, promise: Promise.resolve(), finish: () => {}, prets: null }))
const pretsSeuls = urls => !!(urls && load.prets && urls.every(u => load.prets.has(u)))
vi.mock('../../src/characters.js', async (importOriginal) => ({
  ...(await importOriginal()),
  charactersSettled: urls => (pretsSeuls(urls) ? true : load.settled),
  charactersReady: urls => (pretsSeuls(urls) ? Promise.resolve() : load.promise),
  charactersProgress: urls => (pretsSeuls(urls) ? 1 : load.progress),
}))

class FakeWebSocket {
  static OPEN = 1
  static last = null
  constructor(url) { this.url = url; this.readyState = 0; this.sent = []; FakeWebSocket.last = this }
  send(s) { this.sent.push(JSON.parse(s)) }
  close() { this.readyState = 3; setTimeout(() => this.onclose && this.onclose(), 0) }
  open() { this.readyState = 1; this.onopen && this.onopen() }
  receive(msg) { this.onmessage && this.onmessage({ data: JSON.stringify(msg) }) }
  drop() { this.readyState = 3; this.onclose && this.onclose() }
}
const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} })
const node = () => ({ connect() {}, disconnect() {}, start() {}, stop() {}, gain: param(), frequency: param(), pan: param(), type: '', loop: false, buffer: null })
class FakeAudioContext {
  constructor() { this.currentTime = 0; this.sampleRate = 100; this.destination = node() }
  createGain() { return node() }
  createOscillator() { return node() }
  createBufferSource() { return node() }
  createBiquadFilter() { return node() }
  createStereoPanner() { return node() }
  createBuffer(ch, length) { return { length, getChannelData: () => new Float32Array(length) } }
}

const $ = (id) => document.getElementById(id)
const wait = ms => new Promise(r => setTimeout(r, ms))
let pvp, scene

beforeAll(async () => {
  const html = readFileSync(resolve(__dirname, '../../index.html'), 'utf8')
  document.body.innerHTML = html.slice(html.indexOf('<body'), html.lastIndexOf('</body>')).replace(/^<body[^>]*>/, '')
  HTMLElement.prototype.requestPointerLock = function () {}
  vi.stubGlobal('WebSocket', FakeWebSocket)
  vi.stubGlobal('AudioContext', FakeAudioContext)
  vi.stubGlobal('requestAnimationFrame', () => 1)
  vi.stubGlobal('cancelAnimationFrame', () => {})
  vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  ;({ scene } = await import('../../src/scene.js'))
  pvp = await import('../../src/pvp/index.js')
  pvp.initMultiplayerMenu()
})

// Modèles en cours de chargement jusqu'à load.finish().
beforeEach(() => {
  intro.active = false; intro.onDone = null; intro.role = null; intro.plays = 0
  load.prets = null
  load.settled = false
  load.progress = 0.4
  load.promise = new Promise(r => { load.finish = () => { load.settled = true; load.progress = 1; r() } })
})

afterEach(async () => {
  load.finish()
  await wait(0)
  if ($('mp-hud').style.display === 'block' || intro.active) FakeWebSocket.last.receive({ t: 'peer_left' })
  if ($('mp-result').style.display === 'flex') $('btn-mp-quit').onclick()
  $('mp-result').style.display = 'none'
  await wait(400)   // fermetures de socket en attente, fondu de l'écran de chargement
})

// Partie créée, départ de manche reçu du relais.
function startMatch(role) {
  $('btn-mp-create').onclick()
  const ws = FakeWebSocket.last
  ws.open()
  ws.receive({ t: 'created', room: 'ABCD' })
  ws.receive({ t: 'start', role, serverTime: 4242 })
  return ws
}
// Objets de la scène à un instant donné ; ce qui a été ajouté ou retiré depuis (la manche retire la rue du menu).
const snap = () => new Set(scene.children)
const added = s => scene.children.filter(o => !s.has(o)).length
const untouched = s => added(s) === 0 && [...s].every(o => scene.children.includes(o))

describe('départ de manche pendant le chargement des modèles', () => {
  it('la manche attend les modèles : rien n\'est monté, pas d\'intro, puis départ à la fin du chargement', async () => {
    const before = snap()
    startMatch('sniper')
    expect(untouched(before)).toBe(true)      // ni arène, ni foule, ni avatar procéduraux
    expect(intro.active).toBe(false)
    await wait(50)
    expect(untouched(before)).toBe(true)
    load.finish()
    await wait(0)
    expect(added(before)).toBeGreaterThan(54)   // arène, 54 PNJ de foule, laser, avatar
    expect(intro.active).toBe(true)
    expect(intro.role).toBe('sniper')
  })

  it('écran PRÉPARATION DU DOSSIER au-delà de 150 ms d\'attente, effacé au départ', async () => {
    startMatch('pnj')
    const screen = $('loading-screen')
    expect(screen.hidden).toBe(true)
    await wait(220)
    expect(screen.hidden).toBe(false)
    expect(screen.classList.contains('on')).toBe(true)
    expect(screen.textContent.replace(/\s+/g, ' ')).toContain('PRÉPARATION DU DOSSIER · 40 %')
    load.finish()
    await wait(0)
    expect(screen.classList.contains('on')).toBe(false)
    await wait(400)
    expect(screen.hidden).toBe(true)
  })

  it('adversaire parti pendant l\'attente : écran de fin, écran de chargement retiré, aucune manche ensuite', async () => {
    const before = snap()
    const ws = startMatch('sniper')
    await wait(220)
    ws.receive({ t: 'peer_left' })
    expect($('mp-result').style.display).toBe('flex')
    expect($('mp-result-title').textContent).toBe('ADVERSAIRE PARTI')
    expect($('loading-screen').classList.contains('on')).toBe(false)
    load.finish()
    await wait(0)
    expect(untouched(before)).toBe(true)
    expect(intro.active).toBe(false)
    expect($('mp-result').style.display).toBe('flex')
  })

  it('relais perdu pendant l\'attente : écran de fin CONNEXION PERDUE, aucune manche ensuite', async () => {
    const before = snap()
    const ws = startMatch('pnj')
    ws.drop()
    expect($('mp-result').style.display).toBe('flex')
    expect($('mp-result-title').textContent).toBe('CONNEXION PERDUE')
    load.finish()
    await wait(0)
    expect(untouched(before)).toBe(true)
    expect(intro.active).toBe(false)
  })

  it('second départ reçu pendant l\'attente : un seul décor monté, celui du dernier départ', async () => {
    const before = snap()
    const ws = startMatch('sniper')
    ws.receive({ t: 'start', role: 'pnj', serverTime: 99 })
    load.finish()
    await wait(0)
    const game = added(before)
    expect(intro.role).toBe('pnj')
    expect(intro.plays).toBe(1)
    ws.receive({ t: 'peer_left' })
    $('btn-mp-quit').onclick()
    // la même manche montée directement : autant d'objets, donc un seul décor dans la partie
    const before2 = snap()
    pvp.buildRoundScene(99, 'pnj')
    expect(added(before2)).toBe(game)
    pvp.releaseRoundScene()
  })

  it('modèles déjà prêts : départ immédiat, dans le même message', () => {
    load.finish()
    const before = snap()
    startMatch('sniper')
    expect(added(before)).toBeGreaterThan(54)
    expect(intro.active).toBe(true)
  })

  // Tâche D2 du lot 5 : le pool du PvP est chargé au clic MULTIJOUEUR ; l'ensemble de la mission proposée au repos du
  // menu peut être encore en route. La manche n'attend que son pool (témoin rouge : le départ d'avant D2, qui attendait
  // tout ce qui avait été demandé).
  it('pool du PvP prêt, l\'ensemble d\'une mission encore en route : départ immédiat, dans le même message', () => {
    load.prets = new Set(modelesDuPvp())
    const before = snap()
    startMatch('sniper')
    expect(added(before)).toBeGreaterThan(54)
    expect(intro.active).toBe(true)
  })
})

// Messages de manche reçus pendant l'attente des modèles (relecture de L5). Le relais envoie le départ aux deux joueurs
// à la fois : celui dont les modèles sont prêts passe son intro et joue pendant que l'autre attend, jusqu'à 20 s. Ce
// qu'il fait pendant ce temps ne doit pas se perdre chez celui qui attend.
// Pièces d'arme du décor monté (groupes de pvpMap.js : un octaèdre et sa lumière), dans l'ordre de arena.partSpots.
const partGroups = () => scene.children.filter(o => o.isGroup && o.children.some(c => c.geometry?.type === 'OctahedronGeometry'))
const taken = g => g.children.find(c => c.isLight).intensity === 0

describe('messages de manche reçus pendant l\'attente des modèles', () => {
  // Fin de manche de l'adversaire (touché, bavure) : la même fin ici, sinon l'un voit VICTOIRE et l'autre démarre
  // ensuite une manche seul, jusqu'au chrono de 10 min, et les scores divergent.
  const ENDS = [
    ['hit_pnj', 'pnj', 'DÉFAITE'],          // le sniper a abattu l'avatar immobile du contre-tueur qui attend
    ['hit_civilian', 'pnj', 'VICTOIRE'],    // bavure du sniper
    ['hit_sniper', 'sniper', 'DÉFAITE'],    // le contre-tueur a touché le nid
  ]
  for (const [t, role, title] of ENDS) {
    it(`${t} pendant l'attente (${role}) : ${title}, comme chez l'adversaire, et aucune manche ensuite`, async () => {
      const before = snap()
      const ws = startMatch(role)
      await wait(220)
      ws.receive({ t })
      expect($('mp-result').style.display).toBe('flex')
      expect($('mp-result-title').textContent).toBe(title)
      expect($('btn-mp-rematch').style.display).toBe('inline-block')   // revanche possible, comme après toute manche jouée
      expect($('loading-screen').classList.contains('on')).toBe(false)
      load.finish()
      await wait(0)
      expect(untouched(before)).toBe(true)
      expect(intro.active).toBe(false)
      expect($('mp-result').style.display).toBe('flex')
    })
  }

  // Le même défaut existait pendant l'intro de rôle (11 s au plus, manche pas encore active) : traité de la même façon.
  it('touché pendant l\'intro de rôle : l\'intro s\'arrête sur la même fin que chez l\'adversaire, décor retiré', () => {
    load.finish()
    const before = snap()
    const ws = startMatch('pnj')
    expect(intro.active).toBe(true)
    ws.receive({ t: 'hit_pnj' })
    expect(intro.active).toBe(false)
    expect($('mp-result').style.display).toBe('flex')
    expect($('mp-result-title').textContent).toBe('DÉFAITE')
    expect(added(before)).toBe(0)
  })

  it('pièce ramassée par l\'adversaire pendant l\'attente : retirée et comptée dans la manche montée ensuite', async () => {
    const ws = startMatch('sniper')
    ws.receive({ t: 'part_pickup', idx: 1 })
    load.finish()
    await wait(0)
    expect(partGroups().map(taken)).toEqual([false, true, false])
    ws.receive({ t: 'part_pickup', idx: 0 })
    expect($('mp-killfeed').textContent).toContain('(2/3)')
    expect(partGroups().map(taken)).toEqual([true, true, false])
  })

  it('pièces reçues pour un départ remplacé par un autre : oubliées avec lui', async () => {
    const ws = startMatch('sniper')
    ws.receive({ t: 'part_pickup', idx: 2 })
    ws.receive({ t: 'start', role: 'sniper', serverTime: 77 })
    load.finish()
    await wait(0)
    expect(partGroups().map(taken)).toEqual([false, false, false])
  })

  // Téléphone, alarme, PNJ collant : des effets de quelques secondes sur une manche qui n'est pas montée ici (beginRound
  // les remettrait à zéro). Ni son sous l'écran de chargement, ni message.
  it('capacité du sniper reçue pendant l\'attente : sans effet', () => {
    const ws = startMatch('pnj')
    $('mp-killfeed').textContent = ''
    for (const kind of ['phone', 'alarm', 'cling']) ws.receive({ t: 'ability', kind })
    expect($('mp-killfeed').textContent).toBe('')
  })
})

// Menu MULTIJOUEUR ouvert puis RETOUR pendant le repos du menu (plan du lot 5, relecture de D2). RETOUR rend le menu
// sans passer par showMenu (src/pvp/salon.js) ; le repos de main.js (chargerAuRepos, exécuté tel quel) renonce tant que
// le menu est caché, et main.js le reprogramme au RETOUR. Vrais boutons du salon (index.html, initMultiplayerMenu) ; les
// écoutes de main.js sur RETOUR (instructions de premier niveau qui citent btn-mp-back) posées pour ce test, puis retirées.
describe('repos du menu et menu MULTIJOUEUR', () => {
  it('MULTIJOUEUR ouvert pendant le repos, puis RETOUR : l\'ensemble de la mission proposée demandé au repos suivant', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
    const retirer = []
    try {
      const demandes = []
      const m = executer(['chargerAuRepos'], {
        afterPaint: fn => setTimeout(fn, 16),
        requestIdleCallback: fn => setTimeout(fn, 0),
        gamePhase: 'menu', campaignPaused: false, menuEl: $('menu'),
        upgradeState: { currentLevel: 3, campaignDone: false },
        chargerModeles: urls => demandes.push([...urls]),
        modelesDeLaMission, missionFor,
      })
      const ecoutes = analyse(MAIN_SRC).program.body
        .filter(n => n.type === 'ExpressionStatement' && MAIN_SRC.slice(n.start, n.end).includes("'btn-mp-back'"))
      const doc = { getElementById: id => ({ addEventListener: (type, fn) => {
        $(id).addEventListener(type, fn)
        retirer.push(() => $(id).removeEventListener(type, fn))
      } }) }
      for (const n of ecoutes) new Function('document', 'chargerAuRepos', MAIN_SRC.slice(n.start, n.end))(doc, m.fns.chargerAuRepos)

      $('menu').style.display = 'flex'
      m.fns.chargerAuRepos()         // première image du menu
      vi.advanceTimersByTime(300)
      $('btn-multiplayer').click()   // le salon cache le menu
      vi.advanceTimersByTime(2200)   // le repos est passé sur un menu caché : il a renoncé
      expect($('menu').style.display).toBe('none')
      expect(demandes, 'menu MULTIJOUEUR ouvert').toEqual([])
      $('btn-mp-back').click()       // le salon rend le menu
      expect($('menu').style.display).toBe('flex')
      vi.advanceTimersByTime(16 + 999)
      expect(demandes, 'première seconde après RETOUR').toEqual([])
      vi.advanceTimersByTime(5000)
      expect(demandes, 'après RETOUR, au repos du menu').toEqual([modelesDeLaMission(missionFor(3))])
    } finally {
      for (const r of retirer) r()
      vi.useRealTimers()
    }
  })
})
