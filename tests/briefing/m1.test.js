import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { playCinematic, registerScene } from '../../src/briefing/index.js'
import { estimate } from '../../src/briefing/kit.js'
import { RACINE, KITS, TIRET_CADRATIN, lireScene, lireCss, decouper, contraste, sur } from './analyse-scenes.js'

// M1, cinématiques v2 (spec §3.4, « M1 » ; plan, tâche C10) : ★ le plan se met à parler pendant la consigne (T7 à T9,
// calés sur la réplique) ; l'écoute (REC, cascade sous l'onde, mots soulignés, triangulation, télex) ; le dossier prend
// matière (carton, arrêt sur image, halo, caviardage au feutre, encre, réglette, reflet, fils rouges) ; le plan habillé
// (papier, lumières vraies, poste au muret côté rue et tracé droit, ruban de mesure, chenillard) ; le bokeh du titre.
// Même durée, mêmes répliques, mêmes repères : tests/briefing/montage.test.js (G1 à G3).
// Scène jouée telle que le jeu la charge (src/briefing/scenes/m1.js, générée depuis la maquette), sous faux minuteurs,
// avec la feuille du kit du jeu posée sous son id (sous Vitest, l'import kit.css?raw de src/briefing/index.js est vide) ;
// les instants sont comptés depuis le montage, comme dans tests/briefing/references/chronologie-v1.json.

const FAKE = { toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date', 'performance'] }
const flush = async () => { for (let i = 0; i < 10; i++) await Promise.resolve() }
beforeEach(() => { vi.useFakeTimers(FAKE); document.body.innerHTML = '<div id="briefing-root" hidden></div>' })
afterEach(() => { vi.useRealTimers(); document.body.innerHTML = ''; document.head.innerHTML = '' })

// Débuts des temps de la v1 (champ temps de la chronologie) et répliques de la v1 (references/repliques-v1.json).
const [T1, T2, T3, T4, T5, T6, T7, T8, T9, T10] = [0, 900, 4924, 9720, 14574, 19862, 25336, 30314, 34362, 38588]
const REPLIQUES = JSON.parse(readFileSync(join(__dirname, 'references/repliques-v1.json'), 'utf8')).m1.map(([, say]) => say)
const [LIGNE_TEL, , , LIGNE_T5, , LIGNE_T7, LIGNE_T8, LIGNE_T9] = REPLIQUES
// Le kit tape une réplique en 0,8 fois son estimation, à pas égal ; la voix (et l'onde de l'écoute) dure l'estimation.
const pas = ligne => estimate(ligne) * 0.8 / ligne.length
const FRAPPE_TEL = estimate(LIGNE_TEL) * 0.8, VOIX_TEL = estimate(LIGNE_TEL)

const VERT = 'm1'
async function monter(options = {}, id = VERT) {
  const kit = document.createElement('style'); kit.id = 'k-kit-css'; kit.textContent = KITS[0].css
  document.head.appendChild(kit)
  const handle = await playCinematic(id, options)
  const root = document.getElementById('briefing-root')
  return { handle, root, t0: performance.now(), $: sel => root.querySelector(sel), $$: sel => [...root.querySelectorAll(sel)] }
}
// capture gelée à `freeze` ms (l'appelant démonte : m.handle.cancel())
async function gele(freeze, reducedMotion = false) {
  const m = await monter({ freeze, reducedMotion })
  await vi.advanceTimersByTimeAsync(freeze + 500)
  expect(m.handle.kit.frozen).toBe(true)
  expect(m.handle.kit.errors).toEqual([])
  return m
}
// capture gelée lue par `lecture(m)`, puis démontée (une seule scène montée à la fois : elles partagent #briefing-root)
async function lireGele(freeze, lecture, reducedMotion = false) {
  const m = await gele(freeze, reducedMotion)
  try { return lecture(m) } finally { m.handle.cancel() }
}
// opacité vue : produit des opacités calculées jusqu'à la racine (0 si un ancêtre est masqué)
function opacite(el, root) {
  let o = 1
  for (let e = el; e && e !== root; e = e.parentElement) {
    const cs = getComputedStyle(e)
    if (cs.display === 'none' || cs.visibility === 'hidden') return 0
    o *= parseFloat(cs.opacity === '' ? '1' : cs.opacity)
  }
  return o
}
const soustitre = m => (m.$('#sub .tx') || { textContent: '' }).textContent
// Relevé des classes : la première fois que chaque élément à id porte chaque classe, avec l'instant et ce que
// `extra(m)` lit alors (sous-titre tapé, texte de l'interception…).
async function relever(jusqua, { options = {}, extra = m => ({ sub: soustitre(m) }) } = {}) {
  const m = await monter(options)
  const vus = new Map()
  const obs = new MutationObserver(recs => {
    const t = Math.round(performance.now() - m.t0)
    for (const r of recs) {
      const el = r.target
      if (!el.id) continue
      for (const c of el.classList) { const k = `${el.id}+${c}`; if (!vus.has(k)) vus.set(k, { t, ...extra(m) }) }
    }
  })
  obs.observe(m.root, { subtree: true, attributes: true, attributeFilter: ['class'] })
  await vi.advanceTimersByTimeAsync(jusqua); await flush()
  obs.disconnect()
  expect(m.handle.kit.errors).toEqual([])
  m.handle.cancel()
  return vus
}
// translate(Xcqw, Ycqw) ou translateY(Ycqw) posé en ligne par un dessin de K.anim → [X, Y]
function translation(el) {
  const t = el.style.transform || ''
  const a = t.match(/translate\(\s*(-?[\d.e-]+)cqw\s*,\s*(-?[\d.e-]+)cqw\s*\)/)
  if (a) return [+a[1], +a[2]]
  const y = t.match(/translateY\(\s*(-?[\d.e-]+)cqw\s*\)/)
  return y ? [0, +y[1]] : [0, 0]
}

// Feuille de la scène, lue en règles par l'outil commun : dernière valeur déclarée d'une propriété pour un sélecteur.
const scene = lireScene('m1')
const { regles } = lireCss(scene.css)
const declaree = (selecteur, propriete) => {
  const r = regles.filter(x => x.selecteurs.includes(selecteur)).flatMap(x => x.declarations).filter(([p]) => p === propriete)
  expect(r.length, `${selecteur} { ${propriete} } absente`).toBeGreaterThan(0)
  return r.at(-1)[1]
}
// Fin d'une transition (raccourci `transition`, une ou plusieurs) : la plus tardive, durée et délai compris, en ms.
const finTransition = valeur => Math.max(...decouper(valeur, ',').map(t => {
  const [duree = 0, delai = 0] = (t.match(/(?<![\w.(,-])-?(?:\d+\.?\d*|\.\d+)m?s\b/g) || []).map(v => parseFloat(v) * (v.endsWith('ms') ? 1 : 1000))
  return duree + delai
}))
const nombre = (valeur, unite) => {
  const m = String(valeur).match(new RegExp(`^(-?(?:\\d+\\.?\\d*|\\.\\d+))${unite}$`))
  expect(m, `« ${valeur} » : longueur en ${unite} attendue`).toBeTruthy()
  return +m[1]
}
// Plan : le svg (viewBox 0 0 100 100, étiré sans garder les proportions) couvre le panneau #plan.
const PANNEAU = { l: nombre(declaree('.m1 #plan', 'left'), 'cqw'), t: nombre(declaree('.m1 #plan', 'top'), 'cqw'),
  w: nombre(declaree('.m1 #plan', 'width'), 'cqw'), h: nombre(declaree('.m1 #plan', 'height'), 'cqw') }
const versPanneau = ([x, y]) => [x * PANNEAU.w / 100, y * PANNEAU.h / 100]
const segment = d => {
  const m = (d || '').match(/^M\s*(-?[\d.]+)[ ,](-?[\d.]+)\s*L\s*(-?[\d.]+)[ ,](-?[\d.]+)$/)
  expect(m, `tracé droit attendu : « ${d} »`).toBeTruthy()
  return [[+m[1], +m[2]], [+m[3], +m[4]]]
}
const PUNAISE = [53, 34]   // translate(53 34) du groupe de #pin (v1)

describe('★ T7 à T9 : le plan se met à parler, calé sur la réplique', () => {
  it('au moins un repère neuf dans chacun des temps 7, 8 et 9 (la v1 n\'en a aucun)', async () => {
    const mod = await import('../../src/briefing/scenes/m1.js')
    let beats = null
    registerScene('m1:temps', async () => ({ ...mod, start(K, ctx) { const run = K.run; K.run = cfg => { beats = cfg.beats; return run(cfg) }; return mod.start(K, ctx) } }))
    const m = await monter({}, 'm1:temps')
    m.handle.cancel()
    expect([6, 7, 8].map(i => (beats[i].cues || []).length).every(n => n >= 1), 'repères des temps 7, 8 et 9').toBe(true)
  })

  it('chaque ajout tombe sur son mot : visée et « 31 m » sur « Trente », crochets sur « Costume », téléphone, livraison, anneaux, « Une balle », sortie, note, OFFERT, onde', async () => {
    const vus = await relever(T10)
    // [classe posée, début du temps, réplique, mot] : à l'instant où la classe paraît, le sous-titre tapé finit dans le
    // mot (de sa première lettre à la lettre qui suit sa fin)
    const attendus = [
      ['m1-visee+on', T7, LIGNE_T7, 'Trente'], ['dist+cadre', T7, LIGNE_T7, 'Trente'], ['m1-brk+on', T7, LIGNE_T7, 'Costume'],
      ['m1-tel+on', T7, LIGNE_T7, 'téléphone'], ['m1-livr+on', T7, LIGNE_T7, 'livrer'],
      ['m1-anneaux+on', T8, LIGNE_T8, 'civil'], ['m1-balle+on', T8, LIGNE_T8, 'Une'], ['plan+baisse', T8, LIGNE_T8, 'Une'],
      ['m1-sortie+on', T8, LIGNE_T8, 'quittes'],
      ['m1-offert+on', T9, LIGNE_T9, 'offre'], ['pin+calme', T9, LIGNE_T9, 'Bonne'],
    ]
    const ecarts = []
    for (const [cle, debut, ligne, mot] of attendus) {
      const v = vus.get(cle)
      if (!v) { ecarts.push(`${cle} : jamais`); continue }
      const i = ligne.indexOf(mot), n = v.sub.length
      if (v.t < debut || !ligne.startsWith(v.sub) || n < i || n > i + mot.length + 1) ecarts.push(`${cle} à ${v.t} ms, sous-titre « ${v.sub} » (mot « ${mot} »)`)
    }
    // la note d'honoraires glisse dès le début de la réplique de T9, avant « Cette »
    const note = vus.get('m1-note+on')
    if (!note || note.t < T9 || note.sub.length > LIGNE_T9.indexOf('Cette')) ecarts.push(`m1-note+on : ${note ? `${note.t} ms, « ${note.sub} »` : 'jamais'}`)
    expect(ecarts).toEqual([])
  })

  it('un seul « 31 m » sur le plan (gel à 27 000 ms) : #dist, encadré, déplacé sur le milieu de la ligne de visée', async () => {
    const m = await gele(27000)
    const portent = m.$$('#st *').filter(e => !e.children.length && e.textContent.trim() === '31 m' && opacite(e, m.root) > 0)
    expect(portent.map(e => e.id || e.className)).toEqual(['dist'])
    const dist = m.$('#dist')
    expect(dist.classList.contains('cadre'), '« 31 m » encadré').toBe(true)
    // centre du libellé dans le panneau : sa place (left, top), la moitié de sa boîte (4 signes de 0,6 em, une ligne de
    // 1,133 em, Courier New), sa translation
    const taille = nombre(declaree('.m1 .dist', 'font-size'), 'cqw'), [X, Y] = translation(dist)
    const centre = [nombre(declaree('.m1 .dist', 'left'), 'cqw') + 2 * 0.6 * taille + X, nombre(declaree('.m1 .dist', 'top'), 'cqw') + 1.133 * taille / 2 + Y]
    const [a, b] = segment(m.$('#m1-visee').getAttribute('d')).map(versPanneau)
    const [ux, uy] = [b[0] - a[0], b[1] - a[1]], L2 = ux * ux + uy * uy
    const s = ((centre[0] - a[0]) * ux + (centre[1] - a[1]) * uy) / L2
    const d = Math.abs((centre[0] - a[0]) * uy - (centre[1] - a[1]) * ux) / Math.sqrt(L2)
    expect(s, 'place le long de la visée').toBeGreaterThan(0.4)
    expect(s).toBeLessThan(0.6)
    expect(d, 'écart à la visée, en cqw').toBeLessThan(0.6)
    m.handle.cancel()
  })

  it('effets atténués : le « 31 m » se fond à sa place sur la visée, sans glisser', async () => {
    const lire = m => ({ t: translation(m.$('#dist')), o: +m.$('#dist').style.opacity })
    const debut = await lireGele(T7 + 100, lire, true), fin = await lireGele(T7 + 1000, lire, true)
    expect(debut.t).toEqual(fin.t)
    expect(Math.hypot(...debut.t)).toBeGreaterThan(5)
    expect(debut.o).toBeLessThan(1)
  })

  it('le plan baisse à 60 % en T8 (« Une balle ») sauf la punaise, la visée et le poste ; pas avant', async () => {
    const lire = m => ({
      rues: opacite(m.$('#plan svg path.draw'), m.root), etals: opacite(m.$('#plan .fadein rect'), m.root),
      passants: opacite(m.$('#m1-pass circle'), m.root), livraison: opacite(m.$('#m1-livr'), m.root), anneaux: opacite(m.$('#m1-anneaux'), m.root),
      punaise: opacite(m.$('#pin image'), m.root), visee: opacite(m.$('#m1-visee'), m.root), poste: opacite(m.$('#post rect'), m.root),
      balle: opacite(m.$('#m1-balle'), m.root), sortie: opacite(m.$('#m1-sortie'), m.root), distance: opacite(m.$('#dist'), m.root),
    })
    const a = await lireGele(T8 + 700, lire), b = await lireGele(T8 + 2800, lire)
    for (const k of ['rues', 'etals', 'passants', 'livraison', 'anneaux']) {
      expect(a[k], `${k} avant « Une balle »`).toBeCloseTo(1, 5)
      expect(b[k], `${k} en T8`).toBeCloseTo(0.6, 5)
    }
    for (const k of ['punaise', 'visee', 'poste', 'balle', 'sortie', 'distance']) expect(b[k], `${k} en T8`).toBeCloseTo(1, 5)
  })

  it('T7 : la ligne de visée en pointillés prend la place du tracé plein, du poste à la punaise ; le chenillard s\'arrête', async () => {
    const lire = m => ({ visee: m.$('#m1-visee').getAttribute('d'), route: m.$('#route').getAttribute('d'), points: m.$('#m1-visee').getAttribute('stroke-dasharray'),
      oVisee: opacite(m.$('#m1-visee'), m.root), oRoute: opacite(m.$('#route'), m.root), chen: m.$('#m1-chen').classList.contains('on') })
    const t6 = await lireGele(T7 - 300, lire), t7 = await lireGele(T7 + 600, lire)
    expect(segment(t7.visee)).toEqual(segment(t7.route))
    expect(t7.points, 'pointillés').toMatch(/\d/)
    expect([t6.oVisee, t6.oRoute, t6.chen]).toEqual([0, 1, true])
    expect([t7.oVisee, t7.oRoute, t7.chen]).toEqual([1, 0, false])
  })

  // les crochets du visage (.brk.lock : inset 14 % 27 % 42 % 27 % de la photo) descendent sur le costume
  describe('les crochets quittent le visage pour le costume', () => {
    const lire = m => ({ coins: m.$$('#m1-brk i').map(c => translation(c)), visage: opacite(m.$('#brk'), m.root),
      tissu: opacite(m.$('#m1-tissu'), m.root), o: m.$('#m1-brk').style.opacity })
    it('ils partent du visage et y descendent en 500 ms, sur la courbe douce (K.anim, exact au gel)', async () => {
      const debut = await lireGele(T7 + 1130 + 20, lire), quart = await lireGele(T7 + 1130 + 125, lire), fin = await lireGele(T7 + 1130 + 700, lire)
      const [d, q, f] = [debut.coins, quart.coins, fin.coins]
      expect(d.length).toBe(4)
      expect(f.every(([x, y]) => Math.abs(x) < 1e-6 && Math.abs(y) < 1e-6), 'au repos sur le costume').toBe(true)
      expect(d.every(([, y]) => y < -5), 'au départ, sur le visage (plus haut)').toBe(true)
      // au quart du temps, 0,156 du chemin sur la courbe douce : il reste 0,844 de l'écart
      d.forEach(([x, y], i) => { expect(q[i][0] / x).toBeCloseTo(0.844, 1); expect(q[i][1] / y).toBeCloseTo(0.844, 1) })
      expect(debut.visage, 'les crochets du visage s\'éteignent').toBe(0)
      expect(fin.tissu, 'pastille de tissu').toBe(1)
    })
    it('effets atténués : un fondu sur le costume, sans descente', async () => {
      const lu = await lireGele(T7 + 1130 + 100, lire, true)
      expect(lu.coins.every(([x, y]) => x === 0 && y === 0)).toBe(true)
      expect(+lu.o).toBeLessThan(1)
    })
  })

  it('itinéraire de livraison en tirets rouges jusqu\'à la camionnette ; sortie en tirets jaunes du poste à la trappe (K.anim)', async () => {
    const reste = (m, id) => +m.$(`#${id} .rev`).style.strokeDashoffset
    const bout = (m, id) => m.$(`#${id} .tir`).getAttribute('d').trim().split(/[\s,LQMC]+/).filter(Boolean).map(Number).slice(-2)
    const boite = el => ['x', 'y', 'width', 'height'].map(a => +el.getAttribute(a))
    const mi = await lireGele(T7 + 3330 + 300, m => reste(m, 'm1-livr'))
    expect(mi).toBeGreaterThan(30)
    expect(mi).toBeLessThan(70)
    const fin = await lireGele(T8 + 2100 + 600, m => ({ livr: reste(m, 'm1-livr'), sortie: reste(m, 'm1-sortie'),
      rouge: m.$('#m1-livr .tir').getAttribute('stroke'), jaune: m.$('#m1-sortie .tir').getAttribute('stroke'),
      van: boite(m.$('#m1-van rect')), boutLivr: bout(m, 'm1-livr'), trappe: boite(m.$('#m1-trappe rect')), boutSortie: bout(m, 'm1-sortie') }))
    expect([fin.livr, fin.sortie, fin.rouge, fin.jaune]).toEqual([0, 0, '#e04848', '#f0c040'])
    // la livraison finit à la camionnette (son flanc droit), la sortie à la trappe
    const [vx, vy, vw, vh] = fin.van, [lx, ly] = fin.boutLivr
    expect(Math.hypot(lx - (vx + vw), ly - (vy + vh / 2))).toBeLessThan(3)
    const [hx, hy, hw, hh] = fin.trappe, [sx, sy] = fin.boutSortie
    expect(Math.hypot(sx - (hx + hw / 2), sy - (hy + hh / 2))).toBeLessThan(4)
  })

  it('les passants (8 à 12, posés en T6) prennent un anneau gris en T8, la punaise reste seule en rouge', async () => {
    const places = cercles => cercles.map(c => [c.getAttribute('cx'), c.getAttribute('cy')])
    const t6 = await lireGele(T7 - 200, m => ({ pass: places(m.$$('#m1-pass circle')), oPass: opacite(m.$('#m1-pass circle'), m.root), oAnn: opacite(m.$('#m1-anneaux'), m.root) }))
    const t8 = await lireGele(T8 + 600, m => ({ ann: places(m.$$('#m1-anneaux circle')), oAnn: opacite(m.$('#m1-anneaux'), m.root),
      attributs: m.$$('#m1-anneaux circle').filter(c => c.hasAttribute('stroke')).length,
      rouges: m.$$('#plan [stroke="#e04848"], #plan [fill="#e04848"]').filter(e => !e.closest('#pin') && !e.closest('#m1-tel') && !e.closest('#m1-livr'))
        .map(e => e.id || e.getAttribute('class') || e.localName) }))
    expect(t6.pass.length).toBeGreaterThanOrEqual(8)
    expect(t6.pass.length).toBeLessThanOrEqual(12)
    expect([t6.oPass, t6.oAnn]).toEqual([1, 0])
    expect(t8.ann).toEqual(t6.pass)
    expect(t8.oAnn).toBe(1)
    expect(t8.rouges).toEqual([])
    // les anneaux prennent leur trait de la feuille (jsdom ne calcule pas stroke) : l'encre du papier, en gris
    expect(t8.attributs).toBe(0)
    expect(declaree('.m1 .m1-anneaux circle', 'stroke')).toMatch(/^rgba\(215,\s*220,\s*207,\s*[.\d]+\)$/)
  })

  it('aucun anneau de passant ne touche la livraison, sa flèche ni la camionnette : la flèche montre la camionnette, pas un passant', async () => {
    const pts = d => [...d.matchAll(/(-?[\d.]+)[ ,](-?[\d.]+)/g)].map(([, x, y]) => [+x, +y])
    const lu = await lireGele(T8 + 2100 + 600, m => ({
      pass: m.$$('#m1-pass circle').map(c => [+c.getAttribute('cx'), +c.getAttribute('cy')]),
      r: Math.max(...m.$$('#m1-anneaux circle').map(c => +c.getAttribute('r'))),
      tir: pts(m.$('#m1-livr .tir').getAttribute('d')), tete: pts(m.$('#m1-livr .fl').getAttribute('d')),
      van: ['x', 'y', 'width', 'height'].map(a => +m.$('#m1-van rect').getAttribute(a)) }))
    // distance d'un point à un segment ; le tracé pris par ses points (la courbe Q reste dans son polygone de contrôle)
    const aSegment = ([x, y], [x1, y1], [x2, y2]) => {
      const dx = x2 - x1, dy = y2 - y1, k = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy)))
      return Math.hypot(x - x1 - k * dx, y - y1 - k * dy)
    }
    const aLigne = (p, l) => Math.min(...l.slice(1).map((b, i) => aSegment(p, l[i], b)))
    const [vx, vy, vw, vh] = lu.van
    const aVan = ([x, y]) => Math.hypot(Math.max(vx - x, 0, x - vx - vw), Math.max(vy - y, 0, y - vy - vh))
    const marge = lu.r + 0.5
    expect(lu.pass.length).toBeGreaterThanOrEqual(8)
    for (const p of lu.pass) {
      expect(aLigne(p, lu.tir), `passant ${p} sur la livraison`).toBeGreaterThan(marge)
      expect(aLigne(p, [...lu.tete, lu.tete[0]]), `passant ${p} sur la flèche`).toBeGreaterThan(marge)
      expect(aVan(p), `passant ${p} contre la camionnette`).toBeGreaterThan(marge)
    }
  })

  it('T9 : la note d\'honoraires glisse en travers des pièces (K.anim) ; OFFERT frappé (k-frappe, k-frappe-attenue en atténué) ; l\'onde de la punaise s\'arrête', async () => {
    const lire = m => ({ t: translation(m.$('#m1-note')), o: +m.$('#m1-note').style.opacity })
    const mi = await lireGele(T9 + 100 + 325, lire), fin = await lireGele(T9 + 1400, lire), att = await lireGele(T9 + 160, lire, true)
    expect(Math.hypot(...mi.t), 'en chemin').toBeGreaterThan(0.5)
    expect(fin.t).toEqual([0, 0])
    expect(att.t).toEqual([0, 0])
    expect(att.o).toBeLessThan(1)
    const frappe = async reduit => { const m = await monter({ reducedMotion: reduit }); await vi.advanceTimersByTimeAsync(T9 + 1600); const a = getComputedStyle(m.$('#m1-offert')).animation; m.handle.cancel(); return a }
    expect(await frappe(false)).toMatch(/\bk-frappe\b(?!-)/)
    expect(await frappe(true)).toMatch(/\bk-frappe-attenue\b/)
    const onde = m => { const cs = getComputedStyle(m.$('#pin .pulse')); return { calme: m.$('#pin').classList.contains('calme'), etat: cs.animationPlayState, trait: cs.strokeOpacity } }
    expect((await lireGele(T9 + 1800, onde)).calme).toBe(false)
    expect(await lireGele(T9 + 2100, onde)).toEqual({ calme: true, etat: 'paused', trait: '0' })
  })
})

describe('T1 et T2 : l\'écoute', () => {
  describe('incrustation « ● REC » : une seconde par seconde, 22:47:00 au carton-titre (l\'heure de la mission)', () => {
    const rec = async (t, reduit = false) => { const m = await gele(t, reduit); const lu = { heure: m.$('#m1-rech').textContent, vue: opacite(m.$('#m1-rec'), m.root) }; m.handle.cancel(); return lu }
    it('gelée à 38 700 ms sur « 22:47:00 », visible avec le titre ; avec ou sans l\'option', async () => {
      expect(await rec(T10 + 112)).toEqual({ heure: '22:47:00', vue: 1 })
      expect((await rec(T10 + 112, true)).heure).toBe('22:47:00')
    })
    it('elle garde 22:47:00 sur tout le titre, jusqu\'au noir (1 900 ms de T10)', async () => {
      // relecture de C10 : l'heure affichée vaut le départ plus le temps écoulé, quelle que soit la durée du K.anim ; une
      // durée plus longue (41 000 ms) passait le gel à 38 700 ms et comptait 22:47:01, 22:47:02 sur le titre
      expect(await rec(T10 + 1812)).toEqual({ heure: '22:47:00', vue: 1 })
      expect((await rec(T10 + 1812, true)).heure).toBe('22:47:00')
    })
    it('voyant allumé fixe ; REC et triangulation paraissent avec l\'interception, sans transition à elles : rien ne s\'ajoute à l\'onde qui part (spec §3.6, D8)', async () => {
      // Relecture de C10 : leurs fondus de 0,2 s (550 et 600 ms) devaient finir avant l'onde (900 ms) ; à ×4, l'image du
      // montage (jusqu'à 700 ms) retarde ces premiers repères, et les deux fondus finissaient sur le départ de l'onde :
      // 67 animations en cours au premier relevé de l'onde, au-delà du maximum de la v1. Le REC paraît d'un coup, comme une
      // incrustation de caméra ; la triangulation, dans le panneau de l'interception, paraît dans son fondu (celui de la v1).
      const vus = await relever(T2)
      expect(vus.get('m1-rec+on').t).toBe(vus.get('icpt+on').t)
      expect(vus.get('m1-tri+on').t).toBe(vus.get('icpt+on').t)
      const m0 = await monter()
      expect(m0.$('#icpt #m1-tri'), 'triangulation dans le panneau de l\'interception').toBeTruthy()
      m0.handle.cancel()
      const propres = ['.m1 .m1-rec', '.m1 .m1-rec.on', '.m1 .m1-tri', '.m1 .m1-tri.on']
      const transitions = regles.filter(r => r.selecteurs.some(s => propres.includes(s)))
        .flatMap(r => r.declarations).filter(([p]) => /^transition/.test(p))
      expect(transitions, 'transition propre au REC ou à la triangulation').toEqual([])
      const m = await gele(T2 + 500)
      expect(getComputedStyle(m.$('#m1-rec b')).animation || '').not.toMatch(/k-blink/)
      m.handle.cancel()
    })
    it('elle avance d\'une seconde par seconde depuis son allumage (550 ms), au temps exact du gel', async () => {
      expect((await rec(1500)).heure).toBe('22:46:22')
      expect((await rec(1600)).heure).toBe('22:46:23')
      expect((await rec(20600)).heure).toBe('22:46:42')
      expect((await rec(38500)).heure).toBe('22:46:59')
    })
  })

  describe('cascade spectrale sous l\'onde', () => {
    const LIGNES = 30, FENETRE = 12, PAS_LIGNE = 120   // une rangée par 120 ms de voix, douze visibles
    it('elle défile au temps vrai de la voix (K.anim linéaire, exact au gel), une rangée par 120 ms', async () => {
      expect(Math.ceil(VOIX_TEL / PAS_LIGNE)).toBe(LIGNES)
      const haut = nombre(declaree('.m1 .m1-casc', 'height'), 'cqw'), rangee = haut / FENETRE
      for (const k of [0.25, 0.5]) {
        const m = await gele(T2 + 1 + VOIX_TEL * k)
        expect(translation(m.$('#m1-cascs'))[1]).toBeCloseTo(-(1 - k) * LIGNES * rangee, 1)
        m.handle.cancel()
      }
    })
    it('écrite d\'après le message : les rangées des points (pauses) plus creuses que celles des mots ; mêmes tirages d\'un montage à l\'autre', async () => {
      const lire = async () => { const m = await monter(); const d = m.$$('#m1-cascs path').map(p => p.getAttribute('d')).join('|'); m.handle.cancel(); return d }
      const d = await lire()
      expect(await lire()).toBe(d)
      // cellules par rangée : sous-chemins « M x y … », y de 0 (rangée la plus récente) à LIGNES − 1 rangées
      const parRangee = new Array(LIGNES).fill(0)
      for (const [, , y] of d.matchAll(/M\s*([\d.]+)[ ,]([\d.]+)/g)) parRangee[LIGNES - 1 - Math.round(+y)]++
      const msParSigne = VOIX_TEL / LIGNE_TEL.length
      const signes = r => LIGNE_TEL.slice(Math.floor(r * PAS_LIGNE / msParSigne), Math.floor(((r + 1) * PAS_LIGNE - 1) / msParSigne) + 1)
      const moyenne = rs => rs.reduce((s, r) => s + parRangee[r], 0) / rs.length
      const rangees = [...Array(LIGNES).keys()]
      const pauses = rangees.filter(r => /\./.test(signes(r))), mots = rangees.filter(r => /^[A-Za-zÀ-ÿ]+$/.test(signes(r)))
      expect(pauses.length).toBeGreaterThanOrEqual(3)
      expect(moyenne(pauses)).toBeLessThan(moyenne(mots) / 2)
    })
    it('effets atténués : posée d\'emblée en entier, en fondu', async () => {
      const m = await gele(T2 + 100, true)
      expect(translation(m.$('#m1-cascs'))[1]).toBeCloseTo(0, 5)
      expect(+m.$('#m1-cascs').style.opacity).toBeLessThan(1)
      m.handle.cancel()
    })
  })

  it('les mots-clés soulignés au feutre une fois tapés : « Livraison », puis « Jeune », chacun sous son mot', async () => {
    const vus = await relever(T3, { extra: m => ({ trans: m.$('#trans').textContent }) })
    const AVANCE = 2.6 * 0.63   // .trans : 2,6 cqw, Courier New (0,6 em) et 0,03 em d'espacement
    const m = await gele(T3 - 100)
    for (const [id, mot, suivant] of [['m1-sl1', 'Livraison', 'ce'], ['m1-sl2', 'Jeune', 'Propre']]) {
      const v = vus.get(`${id}+on`), i = LIGNE_TEL.indexOf(mot)
      expect(v, `${id} jamais souligné`).toBeDefined()
      expect(v.trans.length, `${id} : « ${v.trans} »`).toBeGreaterThanOrEqual(i + mot.length)
      expect(v.trans.length).toBeLessThanOrEqual(LIGNE_TEL.indexOf(suivant))
      const el = m.$('#' + id)
      expect(nombre(el.style.left, 'cqw')).toBeCloseTo(i * AVANCE, 2)
      expect(nombre(el.style.width, 'cqw')).toBeCloseTo(mot.length * AVANCE, 2)
      expect(i + mot.length, 'sur la première ligne de la réplique (70 cqw)').toBeLessThanOrEqual(Math.floor(70 / AVANCE))
    }
    m.handle.cancel()
  })

  it('pendant la frappe de la réplique du téléphone, seuls bougent l\'onde, la cascade, le soulignement (et le chiffre du REC)', async () => {
    const m = await monter()
    await vi.advanceTimersByTimeAsync(T2 + 5)
    const bouge = new Set()
    const nomme = n => { for (let e = n.nodeType === 1 ? n : n.parentElement; e; e = e.parentElement) if (e.id) return e.id; return '?' }
    const obs = new MutationObserver(recs => recs.forEach(r => bouge.add(nomme(r.target))))
    obs.observe(m.root, { subtree: true, attributes: true, childList: true, characterData: true })
    await vi.advanceTimersByTimeAsync(FRAPPE_TEL - 10); await flush()
    obs.disconnect()
    const permis = new Set(['wave', 'trans', 'm1-cascs', 'm1-sl1', 'm1-sl2', 'm1-rech', 'st', 'scene'])
    expect([...bouge].filter(id => !permis.has(id) && !id.startsWith('k-'))).toEqual([])
    for (const id of ['m1-cascs', 'm1-sl1', 'm1-sl2']) expect(bouge.has(id), `${id} ne bouge pas`).toBe(true)
    m.handle.cancel()
  })

  it('triangulation : antennes et DÉCROCHÉ en T1 (muet) ; le point se fixe au raccroché, l\'onde retombée, RACCROCHÉ ; télex « COPIE À A. » après la frappe ; puis plus rien ne bouge', async () => {
    const vus = await relever(T3, { extra: m => ({ trans: m.$('#trans').textContent, onde: [...m.$('#wave').children].every(b => b.style.height === '6%') }) })
    const tri = vus.get('m1-tri+on'), fixe = vus.get('m1-tri+fixe'), telex = vus.get('m1-telex+on')
    expect(tri && tri.t, 'antennes').toBeGreaterThanOrEqual(550)
    expect(tri.t).toBeLessThan(T2)
    expect(fixe, 'point fixé').toBeDefined()
    expect(fixe.t, `fixé à ${fixe.t} ms, pendant la voix`).toBeGreaterThan(T2 + VOIX_TEL)
    expect(fixe.onde, 'au raccroché, l\'onde se tait').toBe(true)
    // Relecture de C10 : à la fin de la voix, les 56 barres de l'onde retombent en une transition du kit (`.st .wave i`),
    // comptées parmi les animations en cours (spec §3.6, D8 : m1 au plus au maximum de la v1, 63) ; fixé 6 ms après la
    // voix, le point en posait 8 de plus sur elles (71 à ×4). Il se fixe donc l'onde retombée, avec une marge pour les
    // images et les minuteurs ralentis (×4), et ses transitions finissent avant le glitch de T3 : vu fixe avant le repli.
    const onde = finTransition(lireCss(KITS[0].css).regles.filter(r => r.selecteurs.includes('.st .wave i'))
      .flatMap(r => r.declarations).filter(([p]) => p === 'transition').at(-1)[1])
    expect(onde, 'transition de l\'onde du kit').toBeGreaterThan(0)
    expect(fixe.t, `fixé à ${fixe.t} ms, l'onde retombant jusqu'à ${T2 + VOIX_TEL + onde} ms`).toBeGreaterThanOrEqual(T2 + VOIX_TEL + onde + 100)
    const pose = Math.max(...['.m1 .m1-tri .arc', '.m1 .m1-tri .pt', '.m1 .m1-tri b + b'].map(s => finTransition(declaree(s, 'transition'))))
    expect(fixe.t + pose, `transitions du point finies à ${fixe.t + pose} ms`).toBeLessThanOrEqual(T3)
    expect(telex && telex.t).toBeGreaterThanOrEqual(T2 + FRAPPE_TEL)
    expect(telex.trans).toBe(LIGNE_TEL)
    // puis restent fixes jusqu'au repli de l'interception (150 ms de T3)
    const m = await monter()
    await vi.advanceTimersByTimeAsync(T2 + VOIX_TEL + 400)
    expect(m.$('#m1-telt').textContent).toBe('COPIE À A.')
    expect(m.$('#m1-tri2').textContent).toBe('21:47:06 · RACCROCHÉ')
    expect(m.$('#m1-tri1').textContent).toBe('21:47:02 · DÉCROCHÉ')
    const bouge = []
    const obs = new MutationObserver(recs => recs.forEach(r => bouge.push(r.target.id || r.target.nodeName)))
    for (const id of ['m1-tri', 'm1-telex']) obs.observe(m.$('#' + id), { subtree: true, attributes: true, childList: true, characterData: true })
    await vi.advanceTimersByTimeAsync(T3 + 140 - (T2 + VOIX_TEL + 400)); await flush()
    obs.disconnect()
    expect(bouge).toEqual([])
    m.handle.cancel()
  })
})

describe('T3 à T5 : le dossier prend matière', () => {
  const DEV = T3 + 800, LOCK = T3 + 1500
  const timecode = async (t, reduit = false) => { const m = await gele(t, reduit); const v = { tc: m.$('#m1-camt').textContent, arret: m.$('#m1-cam').classList.contains('arret') }; m.handle.cancel(); return v }
  it('arrêt sur image : le temps de la caméra avance (25 images par seconde) du développement au verrouillage, puis s\'arrête', async () => {
    // 17,5 images en 700 ms, au temps vrai ('lineaire') : au quart, 4,4 images passées ; à mi-course, 8,75
    expect(await timecode(DEV + 175)).toEqual({ tc: '21:52:07:01', arret: false })
    expect(await timecode(DEV + 350)).toEqual({ tc: '21:52:07:05', arret: false })
    expect(await timecode(LOCK + 50)).toEqual({ tc: '21:52:07:14', arret: true })
    expect(await timecode(T4)).toEqual({ tc: '21:52:07:14', arret: true })
    expect((await timecode(DEV + 100, true)).tc, 'en atténué, posé d\'emblée').toBe('21:52:07:14')
  })

  it('halo de développement avec la photo ; carton du dossier en fibres de papier ; encre commune sur CIBLE ; caviardage au feutre', async () => {
    const m = await monter()
    await vi.advanceTimersByTimeAsync(DEV - 50)
    expect(getComputedStyle(m.$('#m1-halo')).animation || '').not.toMatch(/m1-halo/)
    await vi.advanceTimersByTimeAsync(100)
    expect(getComputedStyle(m.$('#m1-halo')).animation).toMatch(/m1-halo/)
    expect(m.$$('#redact svg path').length, 'traits de feutre').toBeGreaterThanOrEqual(2)
    m.handle.cancel()
    expect(declaree('.m1 .dossier', 'background-image')).toMatch(/var\(--k-papier\),\s*linear-gradient\(180deg, rgba\(16,19,27,\.97\), rgba\(10,12,18,\.97\)\)$/)
    for (const p of ['mask-image', '-webkit-mask-image']) expect(declaree('.m1 .stamp', p)).toBe('var(--k-encre)')
    for (const p of ['mask-image', '-webkit-mask-image']) expect(declaree('.m1 .redact', p)).toBe('var(--k-encre)')
  })

  it('réglette médico-légale et reflet glacé sur chaque photo des pièces, qui restent telles quelles', () => {
    const pieces = [...scene.html.matchAll(/<div class="pic">(.*?)<\/div><\/div>/g)].map(x => x[1])
    expect(pieces.length).toBe(3)
    pieces.forEach((p, i) => {
      expect(p).toMatch(new RegExp(`<img src="briefing/img/portrait-crime-${i + 1}\\.jpg" alt="">`))
      expect(p).toMatch(/class="m1-regl"/)
    })
    expect(declaree('.m1 .evp .pic::before', 'background')).toMatch(/linear-gradient/)
  })

  it('trois fils rouges des pièces au portrait sur « c\'est lui », retirés avant que le dossier ne passe sur le côté', async () => {
    const vus = await relever(T6 + 400)
    const on = vus.get('m1-fils+on')
    expect(on, 'fils jamais tendus').toBeDefined()
    expect(on.t).toBeGreaterThanOrEqual(T5 + LIGNE_T5.indexOf('c\'est lui') * pas(LIGNE_T5))
    expect(on.t).toBeLessThan(T6)
    const m = await gele(T6 + 250)
    expect(m.$('#m1-fils').classList.contains('on')).toBe(false)
    expect(m.$('#dossier').classList.contains('side'), 'le dossier n\'est pas encore sur le côté').toBe(false)
    const bouts = m.$$('#m1-fils path').map(p => p.getAttribute('d').trim().split(/[\s,MLQ]+/).filter(Boolean).map(Number))
    expect(bouts.length).toBe(3)
    const arrivees = bouts.map(b => b.slice(-2).join(' ')), departs = bouts.map(b => b[0])
    expect(new Set(arrivees).size, 'au même point du portrait').toBe(1)
    expect([...departs].sort((a, b) => a - b)).toEqual(departs)
    m.handle.cancel()
  })
})

describe('T6 : le plan habillé', () => {
  it('le poste passe au muret côté rue (bord nord du toit, face à la rue) et le tracé devient droit, du poste à la punaise', async () => {
    const m = await gele(T7 - 300)
    const carre = m.$$('#post rect').find(r => +r.getAttribute('width') === 5)
    const [x, y] = [+carre.getAttribute('x') + 2.5, +carre.getAttribute('y') + 2.5]
    const toit = m.$$('#post rect').find(r => +r.getAttribute('width') === 20)
    const [tx, ty, tw] = ['x', 'y', 'width'].map(a => +toit.getAttribute(a))
    expect(x).toBeGreaterThan(tx); expect(x).toBeLessThan(tx + tw)
    expect(y - ty, 'au muret côté rue').toBeLessThan(4)
    const [a, b] = segment(m.$('#route').getAttribute('d'))
    expect(Math.hypot(a[0] - x, a[1] - y), 'part du poste').toBeLessThan(1.5)
    expect(Math.abs(Math.hypot(b[0] - PUNAISE[0], b[1] - PUNAISE[1]) - 5.6), 'finit au bord de la punaise').toBeLessThan(0.3)
    m.handle.cancel()
  })

  it('papier de plan : plis, rose des vents, « ÉCHELLE 10 m » à la bonne longueur (31 m de biais, 28,4 m au sol, spec du lot 3)', async () => {
    const m = await gele(T7 - 300)
    expect(m.$('#m1-plis')).not.toBeNull()
    expect(m.$('#m1-rose').textContent).toContain('N')
    expect(m.$('#m1-echelle text').textContent).toBe('ÉCHELLE 10 m')
    const [a, b] = segment(m.$('#m1-echelle path').getAttribute('d')).map(versPanneau)
    const carre = m.$$('#post rect').find(r => +r.getAttribute('width') === 5)
    const poste = versPanneau([+carre.getAttribute('x') + 2.5, +carre.getAttribute('y') + 2.5]), cible = versPanneau(PUNAISE)
    expect(Math.hypot(b[0] - a[0], b[1] - a[1]) / Math.hypot(cible[0] - poste[0], cible[1] - poste[1])).toBeCloseTo(10 / 28.4, 2)
    expect(declaree('.m1 #plan', 'background-image')).toMatch(/var\(--k-papier\)$/)
    m.handle.cancel()
  })

  it('lumières vraies du marché : lampadaires, guirlande (et passants) aux mêmes places d\'un montage à l\'autre ; la lampe du point d\'appel s\'allume en vacillant avec la punaise', async () => {
    const places = async () => { const m = await monter(); const p = m.$$('#m1-lamps circle.l, #m1-guirl circle.l, #m1-pass circle').map(c => `${c.getAttribute('cx')},${c.getAttribute('cy')}`); m.handle.cancel(); return p }
    const p = await places()
    expect(p.length).toBeGreaterThanOrEqual(18)
    expect(await places()).toEqual(p)
    const vus = await relever(T7)
    expect(vus.get('m1-lampe+on').t).toBe(vus.get('pin+on').t)
    for (const [reduit, nom] of [[false, 'm1-vacille'], [true, 'm1-allume']]) {
      const m = await monter({ reducedMotion: reduit })
      await vi.advanceTimersByTimeAsync(T6 + 1600)
      expect(getComputedStyle(m.$('#m1-lampe')).animation, reduit ? 'avec l\'option' : 'sans').toMatch(new RegExp(`\\b${nom}\\b`))
      m.handle.cancel()
    }
  })

  it('ruban de mesure : un trait tous les 5 m paraît quand le compteur l\'a passé et que le tracé l\'a atteint, jamais avant', async () => {
    const vus = await relever(T7, { extra: m => ({ dist: parseInt(m.$('#dist').textContent, 10) }) })
    let avant = 0
    for (const d of [5, 10, 15, 20, 25]) {
      const v = vus.get(`m1-t${d}+on`)
      expect(v, `trait de ${d} m`).toBeDefined()
      expect(v.dist, `trait de ${d} m à ${v.t} ms`).toBeGreaterThanOrEqual(d)
      expect(v.t).toBeGreaterThan(avant)
      avant = v.t
    }
    expect(avant).toBeLessThan(T7)
  })

  it('chenillard sur le tracé, une fois tracé (1 100 ms après le départ du tracé) : sans l\'option il défile, avec, non', async () => {
    const vus = await relever(T7)
    expect(vus.get('m1-chen+on').t).toBeGreaterThanOrEqual(vus.get('route+on').t + 1100)
    for (const reduit of [false, true]) {
      const m = await monter({ reducedMotion: reduit })
      await vi.advanceTimersByTimeAsync(T6 + 4000)
      const a = getComputedStyle(m.$('#m1-chen')).animation || ''
      if (reduit) expect(a).not.toMatch(/m1-chen/); else expect(a).toMatch(/m1-chen/)
      m.handle.cancel()
    }
  })
})

describe('T10 : le titre', () => {
  it('le bokeh ne reprend que les lumières du marché (lampadaires, guirlande, lampe du point d\'appel), aux mêmes places, avec le titre', async () => {
    const m = await gele(T10 + 1300)
    const lumieres = m.$$('#m1-lamps circle.l, #m1-guirl circle.l, #m1-lampe circle.l').map(c => [+c.getAttribute('cx'), +c.getAttribute('cy')])
    const disques = m.$$('#m1-bokeh i').map(d => [nombre(d.style.left, 'cqw'), nombre(d.style.top, 'cqw')])
    expect(disques.length).toBe(lumieres.length)
    disques.forEach(([x, y], i) => { expect(x).toBeCloseTo(lumieres[i][0], 1); expect(y).toBeCloseTo(lumieres[i][1] * 0.5625, 1) })
    expect(m.$('#m1-bokeh').classList.contains('on')).toBe(true)
    expect(m.$('#title').classList.contains('on')).toBe(true)
    m.handle.cancel()
    const avant = await gele(T10 + 500)
    expect(avant.$('#m1-bokeh').classList.contains('on')).toBe(false)
    avant.handle.cancel()
  })
})

describe('noms et classes d\'état', () => {
  it('ids neufs préfixés m1- ; les classes d\'état neuves sont déclarées (« rejouer » les retire toutes)', async () => {
    const ids = [...scene.html.matchAll(/\bid="([^"]+)"/g)].map(x => x[1])
    const v1 = ['st', 'scene', 'icpt', 'wave', 'trans', 'dossier', 'photo', 'brk', 'idtag', 'redact', 'stamp', 'evh', 'ev1', 'ev2', 'ev3', 'plan', 'pinclip', 'route', 'post', 'pin', 'dist', 'radio', 'sub', 'title']
    expect(ids.filter(id => !v1.includes(id) && !id.startsWith('m1-'))).toEqual([])
    const m = await monter()
    await vi.advanceTimersByTimeAsync(T10 + 500)
    const etats = ['fixe', 'arret', 'quitte', 'vise', 'cadre', 'baisse', 'calme']
    const porte = () => etats.filter(c => m.root.querySelector('.' + c))
    expect(porte()).toEqual(etats)
    m.$('#k-replay').click(); await flush()
    expect(porte()).toEqual([])
    m.handle.cancel()
  })

  it('la maquette n\'a plus de tiret cadratin (titre de l\'onglet, commentaires)', () => {
    const maquette = readFileSync(join(RACINE, 'docs/superpowers/maquettes/cinematiques/briefing-m1.html'), 'utf8')
    expect(maquette.includes(TIRET_CADRATIN)).toBe(false)
    expect(maquette).toMatch(/<title>Briefing M1 · Markov<\/title>/)
  })
})

// Étiquettes neuves (audit de design, CIN-6 ; spec §3.3) : 4,5:1 au moins sur leur fond ; sous 1,3 cqw, sans l'ombre
// rouge et cyan de .scene. Couleurs lues dans la feuille de la scène ; fonds nommés, opaques.
describe('contraste des étiquettes neuves', () => {
  const couleur = valeur => {
    const h = valeur.match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i)
    if (h) return [...h.slice(1).map(x => parseInt(x, 16)), 1]
    const r = valeur.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)$/)
    expect(r, `couleur illisible : ${valeur}`).toBeTruthy()
    return [+r[1], +r[2], +r[3], r[4] === undefined ? 1 : +r[4]]
  }
  const FOND = [6, 7, 11], CENTRE = sur([40, 52, 70, 0.35], FOND)   // fond de .st ; centre de son halo (.bg)
  const PANNEAU_FOND = sur([10, 12, 18, 0.95], FOND)
  const cas = () => {
    const note = sur(couleur(declaree('.m1 .m1-note', 'background-color')), FOND)
    return [
      ['.m1 .m1-rec', 'color', { fond: FOND, 'centre du halo': CENTRE }],
      ['.m1 .m1-tri b', 'color', { fond: FOND, 'centre du halo': CENTRE }],
      ['.m1 .m1-telex', 'color', { 'ruban du télex': sur(couleur(declaree('.m1 .m1-telex', 'background-color')), FOND) }],
      ['.m1 .m1-note', 'color', { 'note d\'honoraires': note }],
      ['.m1 .m1-offert', 'color', { 'tampon sur la note': sur(couleur(declaree('.m1 .m1-offert', 'background-color')), note) }],
      ['.m1 #m1-echelle text', 'fill', { 'fond du plan': PANNEAU_FOND }],
      ['.m1 .dist', 'color', { 'cadre du « 31 m »': sur(couleur(declaree('.m1 .dist::before', 'background-color')), PANNEAU_FOND) }],
    ]
  }
  it('4,5:1 au moins', () => {
    const ecarts = []
    for (const [sel, prop, fonds] of cas()) {
      for (const [nom, fond] of Object.entries(fonds)) {
        const r = contraste(couleur(declaree(sel, prop)), fond)
        if (r < 4.5) ecarts.push(`${sel} sur ${nom} : ${r.toFixed(2)}:1`)
      }
    }
    expect(ecarts).toEqual([])
  })
  it('sous 1,3 cqw, text-shadow: none', () => {
    const tailles = { '.m1 .m1-rec': '.m1 .m1-rec', '.m1 .m1-tri b': '.m1 .m1-tri b', '.m1 .m1-telex': '.m1 .m1-telex', '.m1 .m1-note': '.m1 .m1-note' }
    for (const sel of Object.keys(tailles)) {
      expect(nombre(declaree(sel, 'font-size'), 'cqw'), sel).toBeLessThan(1.3)
      expect(declaree(sel, 'text-shadow'), sel).toBe('none')
    }
    expect(declaree('.m1 #m1-echelle text', 'text-shadow')).toBe('none')
  })
})
