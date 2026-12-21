import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { playCinematic, registerScene } from '../../src/briefing/index.js'
import { RACINE, KITS, TIRET_CADRATIN, lireScene, lireCss, contraste } from './analyse-scenes.js'

// M6, cinématiques v2 (spec §3.4, « M6 » ; plan, tâche C15), la fête : ★ le trou noir vivant (des grains d'or et de
// rouge spiralent vers le disque, avalés avec lui au carton) ; à l'écoute, VOIX 1 et VOIX 2, l'onde d'une autre
// couleur dès « Oui » et la durée d'appel qui court ; au dossier, les onglets 01 à 05 barrés et leurs fils vers le
// « ? », la recherche faciale qui échoue, le télex NÉANT à chaque source barrée ; à l'invitation, la dorure qui
// accroche la lumière une fois et la liste des 24 invités qui se noircit avec le compteur ; à la fête, la salle qui vit,
// le réticule qui cherche sans verrouiller, le téléphone à lueur d'écran, la porte ENTRÉE cerclée ; au traçage, la
// chaîne de nœuds qui rougissent avec le compteur. Même durée, mêmes répliques, mêmes repères :
// tests/briefing/montage.test.js (G1 à G3).
// Scène jouée telle que le jeu la charge (src/briefing/scenes/m6.js, générée depuis la maquette), sous faux minuteurs,
// avec la feuille du kit du jeu posée sous son id ; instants comptés depuis le montage (chronologie de la v1).

const FAKE = { toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date', 'performance'] }
const flush = async () => { for (let i = 0; i < 10; i++) await Promise.resolve() }
beforeEach(() => { vi.useFakeTimers(FAKE); document.body.innerHTML = '<div id="briefing-root" hidden></div>' })
afterEach(() => { vi.useRealTimers(); document.body.innerHTML = ''; document.head.innerHTML = '' })

// Débuts des temps de la v1 (champ temps de la chronologie)
const [PH1, PH2, DOS, SRC, INV, FETE, VERR, TRAC, TERM, TITRE] = [900, 4848, 8140, 14224, 18966, 23770, 28854, 33286, 38214, 41630]

async function monter(options = {}, id = 'm6') {
  const kit = document.createElement('style'); kit.id = 'k-kit-css'; kit.textContent = KITS[0].css
  document.head.appendChild(kit)
  const handle = await playCinematic(id, options)
  const root = document.getElementById('briefing-root')
  return { handle, root, t0: performance.now(), $: sel => root.querySelector(sel), $$: sel => [...root.querySelectorAll(sel)] }
}
async function lireGele(freeze, lecture, reducedMotion = false) {
  const m = await monter({ freeze, reducedMotion })
  await vi.advanceTimersByTimeAsync(freeze + 500)
  expect(m.handle.kit.frozen).toBe(true)
  expect(m.handle.kit.errors).toEqual([])
  try { return lecture(m) } finally { m.handle.cancel() }
}
// Lecture en temps réel (sans gel) : `lecture(m)` relevée tous les `pas` ms, de `debut` à `fin`.
async function suivre(debut, fin, lecture, { pas = 16, reducedMotion = false } = {}) {
  const m = await monter({ reducedMotion })
  await vi.advanceTimersByTimeAsync(debut)
  const releves = []
  for (let t = debut; t <= fin; t += pas) { releves.push([t, lecture(m)]); await vi.advanceTimersByTimeAsync(pas) }
  expect(m.handle.kit.errors).toEqual([])
  m.handle.cancel()
  return releves
}
// opacité vue : produit des opacités (style, ou attribut opacity d'un élément svg) jusqu'à la racine
function opacite(el, root) {
  let o = 1
  for (let e = el; e && e !== root; e = e.parentElement) {
    const cs = getComputedStyle(e)
    if (cs.display === 'none' || cs.visibility === 'hidden') return 0
    o *= parseFloat(cs.opacity === '' ? '1' : cs.opacity)
    if (e.hasAttribute && e.hasAttribute('opacity')) o *= +e.getAttribute('opacity')
  }
  return +o.toFixed(3)
}

const scene = lireScene('m6')
const { regles, keyframes } = lireCss(scene.css)
const declaree = (selecteur, propriete) => {
  const r = regles.filter(x => x.selecteurs.includes(selecteur)).flatMap(x => x.declarations).filter(([p]) => p === propriete)
  expect(r.length, `${selecteur} { ${propriete} } absente`).toBeGreaterThan(0)
  return r.at(-1)[1]
}
const rgba = valeur => {
  const h = valeur.match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i)
  if (h) return [...h.slice(1).map(x => parseInt(x, 16)), 1]
  const r = valeur.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)$/)
  expect(r, `couleur illisible : ${valeur}`).toBeTruthy()
  return [+r[1], +r[2], +r[3], r[4] === undefined ? 1 : +r[4]]
}
const nombre = (valeur, unite) => {
  const m = String(valeur).match(new RegExp(`^(-?(?:\\d+\\.?\\d*|\\.\\d+))${unite}$`))
  expect(m, `« ${valeur} » : longueur en ${unite} attendue`).toBeTruthy()
  return +m[1]
}
const grain = el => {
  const m = (el.style.transform || '').match(/^rotate\((-?[\d.]+)deg\) scale\(([\d.]+)\)$/)
  return m ? { rot: +m[1], s: +m[2], o: el.style.opacity === '' ? 1 : +el.style.opacity } : null
}
const fn = (el, nom, unite = 'cqw') => { const m = (el.style.transform || '').match(new RegExp(`${nom}\\((-?[\\d.]+)${unite}\\)`)); return m ? +m[1] : null }
const translateSvg = el => { const m = (el.getAttribute('transform') || '').match(/translate\(\s*(-?[\d.]+)[\s,]+(-?[\d.]+)\s*\)/); return m ? [+m[1], +m[2]] : null }
const aTracer = el => { const v = el.style.strokeDashoffset; return v === '' ? 1 : +v }
const points = d => [...String(d).matchAll(/(-?\d+(?:\.\d+)?)[ ,](-?\d+(?:\.\d+)?)/g)].map(([, x, y]) => [+x, +y])
const distance = ([a, b], [c, d]) => Math.hypot(a - c, b - d)
const visibles = (m, sel) => m.$$(sel).filter(e => opacite(e, m.root) > 0.05)

describe('M6 ★, le trou noir vivant', () => {
  it('16 à 24 grains d\'or et de rouge, posés en rotation et échelle seulement, rien avant le disque', async () => {
    const lu = await lireGele(6000, m => ({ g: m.$$('#m6-grains .m6-grain'), r: m.$$('#m6-grains .m6-grain.r').length }))
    expect(lu.g.length).toBeGreaterThanOrEqual(16)
    expect(lu.g.length).toBeLessThanOrEqual(24)
    expect(lu.r).toBeGreaterThan(0)
    expect(lu.r).toBeLessThan(lu.g.length)
    for (const e of lu.g) expect(grain(e), e.style.transform).not.toBeNull()
    expect(await lireGele(250, m => visibles(m, '#m6-grains .m6-grain').length)).toBe(0)
  })
  it('ils spiralent vers le disque : l\'échelle ne remonte qu\'une fois le grain éteint (nouveau tour), la rotation tourne dans le sens du disque', async () => {
    const rel = await suivre(400, 14000, m => m.$$('#m6-grains .m6-grain').map(grain), { pas: 48 })
    let descentes = 0
    for (let i = 1; i < rel.length; i++) rel[i][1].forEach((g, j) => {
      const p = rel[i - 1][1][j]
      if (!g || !p) return
      if (g.s > p.s + 1e-3) expect(p.o, `grain ${j} remonte à ${rel[i][0]} ms en restant visible`).toBeLessThan(0.08)
      else if (g.s < p.s - 1e-3) { descentes++; expect(g.rot, `grain ${j} à ${rel[i][0]} ms`).toBeGreaterThanOrEqual(p.rot) }
    })
    expect(descentes).toBeGreaterThan(200)
  })
  it('les mêmes à chaque montage (graine) et exacts au gel', async () => {
    const lire = m => m.$$('#m6-grains .m6-grain').map(e => e.style.transform + '|' + e.style.opacity)
    const a = await lireGele(9000, lire)
    expect(a.length).toBeGreaterThanOrEqual(16)
    expect(a).toEqual(await lireGele(9000, lire))
  })
  it('figés en atténué : même pose à 5 000 et à 20 000 ms, visibles ; ils bougent sans l\'option', async () => {
    const lire = m => m.$$('#m6-grains .m6-grain').map(e => e.style.transform + '|' + e.style.opacity)
    const a = await lireGele(5000, lire, true), b = await lireGele(20000, lire, true)
    expect(a).toEqual(b)
    expect(await lireGele(5000, m => visibles(m, '#m6-grains .m6-grain').length, true)).toBeGreaterThanOrEqual(12)
    expect(await lireGele(5000, lire)).not.toEqual(await lireGele(20000, lire))
  })
  it('ils vivent avec le disque : plus aucun tour après l\'arrivée du dossier, tous éteints de 18 000 à 37 000 ms ; renés à « Termine ça »', async () => {
    for (const t of [18000, 26000, 37000]) expect(await lireGele(t, m => visibles(m, '#m6-grains .m6-grain').length), `${t} ms`).toBe(0)
    expect(await lireGele(TERM + 3500, m => visibles(m, '#m6-grains .m6-grain').length)).toBeGreaterThanOrEqual(10)
  }, 60000)
  it('avalés avec le disque au carton (void.big, 1 300 ms du temps) : visibles avant, tous éteints après, au centre ; en fondu sur place en atténué', async () => {
    expect(await lireGele(TITRE + 1200, m => visibles(m, '#m6-grains .m6-grain').length)).toBeGreaterThanOrEqual(10)
    const apres = await lireGele(TITRE + 2400, m => m.$$('#m6-grains .m6-grain').map(e => ({ o: opacite(e, m.root), g: grain(e) })))
    for (const x of apres) { expect(x.o).toBe(0); expect(x.g.s).toBeLessThan(0.2) }
    const lire = m => m.$$('#m6-grains .m6-grain').map(e => e.style.transform)
    expect(await lireGele(TITRE + 2400, lire, true)).toEqual(await lireGele(20000, lire, true))
    expect(await lireGele(TITRE + 2400, m => visibles(m, '#m6-grains .m6-grain').length, true)).toBe(0)
  })
})

describe('M6, l\'écoute', () => {
  it('« NUMÉRO MASQUÉ » reste la source de l\'écoute, à l\'écran pendant l\'appel', async () => {
    const lu = await lireGele(3000, m => ({ who: m.$('#icpt .who').textContent, on: m.$('#icpt').classList.contains('on') }))
    expect(lu.who).toContain('NUMÉRO MASQUÉ')
    expect(lu.on).toBe(true)
  })
  it('durée d\'appel dans l\'en-tête : seconde par seconde depuis l\'interception (550 ms), arrêtée quand la voix se tait (7 740 ms)', async () => {
    const duree = m => m.$('.ih #m6-duree')?.textContent
    expect(await lireGele(600, duree)).toBe('00:00')
    expect(await lireGele(3600, duree)).toBe('00:03')
    expect(await lireGele(7500, duree)).toBe('00:06')
    expect(await lireGele(8000, duree)).toBe('00:07')
    expect(await lireGele(8200, duree)).toBe('00:07')
    expect(await lireGele(3600, duree, true)).toBe('00:03')
  })
  it('VOIX 1, puis VOIX 2 dès « Oui » (son « O » tapé à 2 220 ms), puis VOIX 1 pour la seconde ligne', async () => {
    const lire = m => ({ v: m.$$('#m6-voix span.on').map(e => e.textContent), c: m.$('#icpt').classList.contains('voix2') })
    expect(await lireGele(1500, lire)).toEqual({ v: ['VOIX 1'], c: false })
    expect(await lireGele(2200, lire)).toEqual({ v: ['VOIX 1'], c: false })
    expect(await lireGele(2400, lire)).toEqual({ v: ['VOIX 2'], c: true })
    expect(await lireGele(5200, lire)).toEqual({ v: ['VOIX 1'], c: false })
  })
  it('l\'onde de VOIX 2 prend l\'écran froid (#9db8ff), sur toutes ses barres', () => {
    expect(declaree('.m6 .icpt.voix2 .wave i', 'background')).toBe('#9db8ff')
    expect(declaree('.m6 .icpt.voix2 .wave i', 'opacity')).toBe('.85')
  })
})

describe('M6, le dossier et les sources', () => {
  it('onglets 01 à 05 barrés, sortis de derrière le dossier à son entrée', async () => {
    expect(await lireGele(8500, m => m.$$('#m6-onglets span').map(e => e.textContent))).toEqual(['01', '02', '03', '04', '05'])
    expect(await lireGele(DOS + 400, m => m.$('#m6-onglets').classList.contains('on'))).toBe(false)
    expect(await lireGele(DOS + 520, m => m.$('#m6-onglets').classList.contains('on'))).toBe(true)
    expect(declaree('.m6 .m6-onglets span::after', 'background')).toBe('#e04848')
  })
  it('leurs fils se tracent vers le « ? » sur « Pas de visage » (900 ms des sources), en 450 ms sur la courbe douce', async () => {
    const lire = m => m.$$('#m6-fils path').map(aTracer)
    expect((await lireGele(SRC + 850, lire))).toEqual([1, 1, 1, 1, 1])
    for (const v of await lireGele(SRC + 900 + 225, lire)) expect(v).toBeCloseTo(0.5, 1)
    for (const v of await lireGele(SRC + 900 + 112, lire)) expect(v).toBeCloseTo(1 - 0.156, 1)
    expect(await lireGele(SRC + 1500, lire)).toEqual([0, 0, 0, 0, 0])
    // chaque fil part de son onglet (bord gauche du dossier) et finit près du « ? » (95, 76 : dixièmes de cqw)
    const d = await lireGele(SRC + 1500, m => m.$$('#m6-fils path').map(p => points(p.getAttribute('d'))))
    d.forEach((pts, i) => {
      expect(pts[0][0]).toBe(0)
      expect(distance(pts.at(-1), [95, 76])).toBeLessThan(36)
      expect(distance(pts.at(-1), [95, 76])).toBeGreaterThan(20)
      if (i) expect(pts[0][1]).toBeGreaterThan(d[i - 1][0][1])
    })
  })
  it('recherche faciale : un balayage descend la photo de 1 000 à 2 150 ms du dossier, ses repères s\'allument puis s\'éteignent à « 0 CORRESPONDANCE »', async () => {
    expect(await lireGele(DOS + 1575, m => fn(m.$('#m6-scan'), 'translateY'))).toBeCloseTo(9.38, 0)
    expect(await lireGele(DOS + 2100, m => visibles(m, '#m6-reperes circle').length)).toBe(5)
    expect(await lireGele(DOS + 1200, m => visibles(m, '#m6-reperes circle').length)).toBeLessThan(5)
    expect(await lireGele(DOS + 2700, m => visibles(m, '#m6-reperes circle').length + visibles(m, '#m6-scan').length)).toBe(0)
    // atténué : aucun balayage, les repères en fondu
    expect(await lireGele(DOS + 1575, m => visibles(m, '#m6-scan').length, true)).toBe(0)
    expect(await lireGele(DOS + 2100, m => visibles(m, '#m6-reperes circle').length, true)).toBe(5)
  })
  it('télex : « NÉANT » imprimé sous chaque source à l\'instant où elle est barrée', async () => {
    const lire = m => m.$$('#src > span').map(s => s.querySelector('.m6-neant')?.textContent ?? null)
    expect(await lireGele(SRC + 1950, lire)).toEqual(['', '', '', '', '', ''])
    const a = await lireGele(SRC + 2000 + 260, lire)
    expect(a[0]).toBe('NÉANT'); expect(a[1]).toBe('')
    expect(await lireGele(SRC + 4000, lire)).toEqual(Array(6).fill('NÉANT'))
    expect(await lireGele(SRC + 2100, m => m.$('#m6-ruban').classList.contains('on'))).toBe(true)
  })
})

describe('M6, l\'invitation', () => {
  it('la dorure accroche la lumière une fois, une fois le carton posé ; jamais en atténué', async () => {
    const compte = rel => rel.reduce((n, [, v], i) => n + (v > 0.05 && !(i && rel[i - 1][1] > 0.05) ? 1 : 0), 0)
    const lire = m => opacite(m.$('#m6-reflet'), m.root)
    const rel = await suivre(INV, FETE, lire, { pas: 40 })
    expect(compte(rel)).toBe(1)
    expect(rel.find(([, v]) => v > 0.05)[0]).toBeGreaterThan(INV + 1200)
    expect(compte(await suivre(INV, FETE, lire, { pas: 40, reducedMotion: true }))).toBe(0)
  })
  it('la liste sort de sous le carton avec le compteur (2 950 ms), en arrivée qui se pose ; en fondu en atténué', async () => {
    const x = m => fn(m.$('#m6-liste'), 'translateX')
    expect(await lireGele(INV + 2950 + 225, x)).toBeCloseTo(-8 * 0.125, 1)
    expect(await lireGele(INV + 3600, x)).toBe(0)
    expect(await lireGele(INV + 2950 + 225, x, true)).toBe(0)
    expect(await lireGele(FETE + 600, m => opacite(m.$('#m6-liste'), m.root))).toBe(0)
  })
  it('24 lignes, noircies avec le compteur : autant que le compteur en affiche, les 24 au gel à la fin du compteur', async () => {
    const lire = m => ({ n: m.$$('#m6-liste .m6-ligne b').filter(b => fn(b, 'scaleX', '') === 1).length, t: m.$$('#m6-liste .m6-ligne').length, c: m.$('#gtn').textContent })
    expect(await lireGele(INV + 2900, lire)).toMatchObject({ n: 0, t: 24 })
    const mi = await lireGele(INV + 2950 + 450, lire)
    expect(mi.n).toBe(+mi.c); expect(mi.n).toBe(12)
    expect(await lireGele(INV + 2950 + 900, lire)).toEqual({ n: 24, t: 24, c: '24' })
    expect(await lireGele(INV + 2950 + 900, lire, true)).toEqual({ n: 24, t: 24, c: '24' })
  })
})

describe('M6, la fête et la verrière', () => {
  it('la salle vit pendant la fête (piste qui pulse, ondes des enceintes, moins de 2 Hz), ni avant le plan ni en atténué', async () => {
    const anims = async (t, reducedMotion = false) => {
      const m = await monter({ reducedMotion }); await vi.advanceTimersByTimeAsync(t)
      const v = [m.$('#m6-piste'), ...m.$$('.m6-onde')].map(e => (getComputedStyle(e).animation.match(/m6-[a-z]+/) || ['none'])[0])
      m.handle.cancel(); return v
    }
    expect(await anims(27000)).toEqual(['m6-piste', 'm6-onde', 'm6-onde'])
    expect((await anims(20000)).every(a => a === 'none' || a === '')).toBe(true)
    expect((await anims(27000, true)).every(a => a === 'none' || a === '')).toBe(true)
    for (const sel of ['.m6 #plan.on .m6-piste', '.m6 #plan.on .m6-onde']) {
      const d = declaree(sel, 'animation').match(/(\d*\.?\d+)s/)
      expect(+d[1], sel).toBeGreaterThanOrEqual(0.5)
    }
  })
  it('★ le réticule cherche : 7 non-danseurs distincts (graine fixe), sauts en arc qui décélèrent, sans dépassement, un « ? » à chaque arrivée', async () => {
    const lire = m => ({ p: translateSvg(m.$('#m6-ret')), o: opacite(m.$('#m6-ret'), m.root) })
    const invites = await lireGele(26000, m => m.$$('#guests circle').map(c => ({ x: +c.getAttribute('cx'), y: +c.getAttribute('cy'), dn: c.classList.contains('dn') })))
    const rel = await suivre(25900, 29400, lire, { pas: 8 })
    const sur = p => p && invites.findIndex(g => Math.abs(g.x - p[0]) < 0.01 && Math.abs(g.y - p[1]) < 0.01)
    const arrets = []   // [indice de l'invité, premier relevé]
    rel.forEach(([, v], i) => { const g = sur(v.p); if (g >= 0 && v.o > 0.5 && (!arrets.length || arrets.at(-1)[0] !== g)) arrets.push([g, i]) })
    expect(arrets.length).toBe(7)
    expect(new Set(arrets.map(a => a[0])).size).toBe(7)
    for (const [g] of arrets) expect(invites[g].dn, `invité ${g}`).toBe(false)
    // chaque saut, du départ de l'arrêt précédent à l'arrivée
    for (let s = 1; s < arrets.length; s++) {
      const A = [invites[arrets[s - 1][0]].x, invites[arrets[s - 1][0]].y], B = [invites[arrets[s][0]].x, invites[arrets[s][0]].y]
      const vol = rel.slice(arrets[s - 1][1], arrets[s][1] + 1).map(([, v]) => v.p).filter(p => distance(p, A) > 1e-3)
      const L = distance(A, B)
      const prog = vol.map(p => ((p[0] - A[0]) * (B[0] - A[0]) + (p[1] - A[1]) * (B[1] - A[1])) / L)
      for (let i = 1; i < prog.length; i++) expect(prog[i], `saut ${s}`).toBeGreaterThanOrEqual(prog[i - 1] - 1e-6)
      expect(Math.max(...prog)).toBeLessThanOrEqual(L + 1e-3)
      const fleche = Math.max(...vol.map(p => Math.abs((B[0] - A[0]) * (A[1] - p[1]) - (A[0] - p[0]) * (B[1] - A[1])) / L))
      expect(fleche, `saut ${s} en arc`).toBeGreaterThan(0.4)
      // décélère : plus de chemin dans la première moitié du vol que dans la seconde
      const mi = Math.floor(prog.length / 2)
      expect(prog[mi], `saut ${s} décélère`).toBeGreaterThan(0.7 * L)
    }
    const q = await lireGele(FETE + 5050, m => m.$$('.m6-q').filter(e => opacite(e, m.root) > 0.5).map(e => e.textContent))
    expect(q).toEqual(Array(7).fill('?'))
    expect(await lireGele(FETE + 2300, m => visibles(m, '.m6-q').length)).toBe(0)
  })
  it('il ne verrouille jamais : aucune classe lock sur la scène, il s\'efface vers la baie vitrée avant la verrière', async () => {
    const m = await monter()
    const vues = new Set()
    const obs = new MutationObserver(recs => { for (const r of recs) if (r.target.classList?.contains('lock')) vues.add(r.target.id || r.target.tagName) })
    obs.observe(m.root, { subtree: true, attributes: true, attributeFilter: ['class'] })
    await vi.advanceTimersByTimeAsync(VERR + 1000); await flush()
    obs.disconnect()
    expect([...vues]).toEqual([])
    expect(m.$('#m6-ret').classList.contains('lock')).toBe(false)
    m.handle.cancel()
    const fin = await lireGele(VERR + 600, mm => ({ p: translateSvg(mm.$('#m6-ret')), o: opacite(mm.$('#m6-ret'), mm.root), q: visibles(mm, '.m6-q').length }))
    expect(fin.o).toBe(0); expect(fin.q).toBe(0)
    expect(fin.p[0]).toBeGreaterThan(100)
  })
  it('en atténué, il coupe d\'un non-danseur à l\'autre : jamais entre deux', async () => {
    const invites = await lireGele(26000, m => m.$$('#guests circle').map(c => [+c.getAttribute('cx'), +c.getAttribute('cy')]))
    const rel = await suivre(26000, 28900, m => ({ p: translateSvg(m.$('#m6-ret')), o: opacite(m.$('#m6-ret'), m.root) }), { pas: 8, reducedMotion: true })
    const vus = rel.filter(([, v]) => v.o > 0.05)
    expect(vus.length).toBeGreaterThan(50)
    for (const [t, v] of vus) expect(invites.some(g => distance(g, v.p) < 0.01), `${t} ms`).toBe(true)
  })
  it('le téléphone à lueur d\'écran paraît sur « OUI » (3 100 ms de la fête), en arrivée ; sans grossir en atténué', async () => {
    expect(await lireGele(FETE + 3050, m => opacite(m.$('#m6-tel'), m.root))).toBe(0)
    expect(await lireGele(FETE + 3100 + 150, m => fn(m.$('#m6-tel'), 'scale', ''))).toBeCloseTo(0.6 + 0.4 * 0.875, 2)
    expect(await lireGele(FETE + 3600, m => opacite(m.$('#m6-tel'), m.root))).toBe(1)
    expect(await lireGele(FETE + 3100 + 150, m => fn(m.$('#m6-tel'), 'scale', ''), true)).toBe(1)
    expect(declaree('.m6 .m6-tel .ecran', 'fill')).toBe('#9db8ff')
  })
  it('la porte ENTRÉE cerclée de rouge après la distance (3 800 ms de la verrière), en 500 ms', async () => {
    const t = m => aTracer(m.$('#m6-entree'))
    expect(await lireGele(VERR + 3750, t)).toBe(1)
    expect(await lireGele(VERR + 3800 + 250, t)).toBeCloseTo(0.5, 1)
    expect(await lireGele(VERR + 4400, t)).toBe(0)
    expect(declaree('.m6 .m6-sur .m6-entree', 'stroke')).toBe('#e04848')
    const pts = points(scene.html.match(/id="m6-entree"[^>]*d="([^"]+)"/)[1])
    const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length, cy = pts.reduce((s, p) => s + p[1], 0) / pts.length
    expect(Math.abs(cx - 50)).toBeLessThan(2); expect(Math.abs(cy - 85)).toBeLessThan(2)
  })
  it('rien du trait avant son tracé : au décalage de repos (1), le motif ne pose aucun tiret sur le tracé, pas même un point au bout rond (porte et fils)', async () => {
    // tiret [a, a + d[ du motif (Chrome commence un tiret de longueur nulle au point exact où le trou s'achève, et le
    // bout rond le dessine) : la position s du tracé (pathLength 1) est encrée si (s + décalage) mod période tombe dans un tiret
    const encre = (motif, decalage) => {
      let m = String(motif).trim().split(/[\s,]+/).map(Number)
      if (m.length % 2) m = [...m, ...m]
      const periode = m.reduce((a, b) => a + b, 0), vus = []
      for (let i = 0; i <= 1000; i++) {
        const s = i / 1000, p = ((s + decalage) % periode + periode) % periode
        let a = 0
        for (let j = 0; j < m.length; a += m[j], j++) if (j % 2 === 0 && p >= a - 1e-9 && p < a + m[j] - 1e-9) vus.push(s)
      }
      return vus
    }
    for (const sel of ['.m6 .m6-sur .m6-entree', '.m6 .m6-fils path']) {
      const motif = declaree(sel, 'stroke-dasharray'), decalage = +declaree(sel, 'stroke-dashoffset')
      expect(decalage, sel).toBe(1)
      expect(encre(motif, decalage), `${sel} { stroke-dasharray: ${motif} } au repos`).toEqual([])
      expect(encre(motif, 0).filter(s => s < 1).length, `${sel} tracé en entier`).toBe(1000)
    }
    // et le décalage reste au repos (style vide ou 1) jusqu'au tracé, sur tout le plan de la fête et la verrière
    for (const t of [FETE + 500, VERR + 2000, VERR + 3790]) expect(await lireGele(t, m => m.$('#m6-entree').style.strokeDashoffset), `${t} ms`).toMatch(/^(1?)$/)
  })
})

describe('M6, le traçage', () => {
  it('la barre devient une chaîne de 8 nœuds qui rougissent avec le compteur, le dernier à 100 %', async () => {
    const lire = m => ({ r: m.$$('.trace .m6-noeud.rouge').length, n: m.$$('.trace .m6-noeud').length, tp: parseInt(m.$('#tp').textContent || '0') })
    for (const t of [TRAC + 50, TRAC + 2200, TERM + 600]) {
      const v = await lireGele(t, lire)
      expect(v.n).toBe(8)
      expect(v.r, `${t} ms, ${v.tp} %`).toBe([1, 2, 3, 4, 5, 6, 7, 8].filter(i => v.tp >= 12.5 * i).length)
    }
    expect(await lireGele(TERM + 2700, lire)).toEqual({ r: 8, n: 8, tp: 100 })
    expect(await lireGele(TRAC + 2200, lire, true)).toMatchObject({ r: 3 })
  }, 60000)
})

describe('M6, couleurs, étiquettes et fabrication', () => {
  it('code couleur : le réticule au jaune de Viktor, les « ? », les fils, les nœuds et la porte au rouge, les lumières nommées', () => {
    expect(declaree('.m6 .m6-sur .m6-ret', 'stroke')).toBe('#f0c040')
    expect(declaree('.m6 .m6-sur .m6-q', 'fill')).toBe('#e04848')
    expect(declaree('.m6 .m6-fils path', 'stroke')).toMatch(/^rgba\(224, ?72, ?72/)
    expect(declaree('.m6 .trace .m6-noeud.rouge', 'background')).toBe('#e04848')
  })
  it('étiquettes neuves à 4,5:1 au moins sur leur fond, sans ombre sous 1,3 cqw', () => {
    const FOND = [6, 7, 11], PLAN = [10, 12, 17]
    const cas = [
      ['.m6 .m6-voix span', 'color', FOND], ['.m6 #m6-duree', 'color', FOND],
      ['.m6 .m6-onglets span', 'color', rgba(declaree('.m6 .m6-onglets span', 'background'))],
      ['.m6 .m6-neant', 'color', rgba(declaree('.m6 .m6-ruban', 'background-color'))],
      ['.m6 .m6-sur .m6-q', 'fill', PLAN],
    ]
    const ecarts = cas.map(([sel, p, f]) => [sel, contraste(rgba(declaree(sel, p)), f)]).filter(([, r]) => r < 4.5).map(([s, r]) => `${s} : ${r.toFixed(2)}`)
    expect(ecarts).toEqual([])
    for (const sel of ['.m6 .m6-voix span', '.m6 .m6-onglets span', '.m6 .m6-neant']) {
      const fs = nombre(declaree(sel, 'font-size'), 'cqw')
      expect(fs, sel).toBeGreaterThanOrEqual(0.9)
      if (fs < 1.3) expect(declaree(sel, 'text-shadow'), sel).toBe('none')
    }
    expect(declaree('.m6 .m6-sur text', 'text-shadow')).toBe('none')
  })
  it('ids neufs préfixés m6- ; classes d\'état neuves déclarées ; « rejouer » remet tout', async () => {
    const V1 = /^(void|icpt|wave|trans|dossier|vph|vtag|f0|stamp|srch|srcn|src|invit|gtag|gtn|plan|m6chk|m6hatch|cone|guests|verr|post|distg|dist|gn|prof|trace|tp|hb|radio|sub|title|scene|st)$/
    const neufs = [...scene.html.matchAll(/\bid="([^"]+)"/g)].map(x => x[1]).filter(id => !V1.test(id))
    expect(neufs.length).toBeGreaterThan(10)
    expect(neufs.filter(id => !id.startsWith('m6-'))).toEqual([])
    const m = await monter()
    await vi.advanceTimersByTimeAsync(TERM + 2800)
    expect(m.root.querySelector('.rouge')).not.toBeNull()
    m.$('#k-replay').click(); await flush()
    expect(m.root.querySelector('.rouge, .voix2')).toBeNull()
    expect(m.$$('.m6-q').filter(e => opacite(e, m.root) > 0).length).toBe(0)
    expect(m.$$('#m6-liste .m6-ligne b').filter(b => b.style.transform !== 'scaleX(0)').length).toBe(0)
    expect(m.$$('#m6-fils path').map(aTracer)).toEqual([1, 1, 1, 1, 1])
    expect(opacite(m.$('#m6-ret'), m.root)).toBe(0)
    expect(m.$('#m6-duree').textContent).toBe('00:00')
    m.handle.cancel()
    // VOIX 2 posée (2 400 ms), puis « rejouer »
    const m2 = await monter()
    await vi.advanceTimersByTimeAsync(2400)
    expect(m2.$('#icpt').classList.contains('voix2')).toBe(true)
    m2.$('#k-replay').click(); await flush()
    expect(m2.$('#icpt').classList.contains('voix2')).toBe(false)
    m2.handle.cancel()
  })
  it('« rejouer » redonne aux grains les trajectoires de la première lecture (mêmes tirages de la graine)', async () => {
    const lire = m => m.$$('#m6-grains .m6-grain').map(e => e.style.transform + '|' + e.style.opacity)
    const m = await monter()
    await vi.advanceTimersByTimeAsync(6000)
    const premiere = lire(m)
    expect(premiere.filter(x => x !== '|').length).toBeGreaterThan(8)
    // clic qui ne remonte pas à la racine : dans le jeu, un clic sur la racine passe la scène (« rejouer » sert la maquette)
    m.$('#k-replay').dispatchEvent(new MouseEvent('click', { bubbles: false })); await flush()
    await vi.advanceTimersByTimeAsync(6000)
    expect(m.handle.kit.errors).toEqual([])
    expect(lire(m)).toEqual(premiere)
    m.handle.cancel()
  })
  // Empreinte figée des poses des 16 grains à 6 000 ms de la première lecture, relevée sur 8b8dfcc (avant que
  // « rejouer » ne reprenne les graines) : un décalage des tirages dans repos(), qui sert aussi au montage, change la
  // première lecture et casse cet essai, même quand le rejeu reste égal à elle.
  const EMPREINTE_6000 = {
    normal: ['463.73 0.775 0.72', '446.66 0.775 0.98', '138.22 0.811 0.9', '362.86 0.671 0.4', '279.74 0.838 0.73', '489.92 0.711 0.99',
      '546.08 0.737 0.9', '115.6 0.898 0.82', '309.45 0.777 0.73', '348.03 0.818 1', '442.98 0.806 0.91', '122.69 0.847 0.83',
      '377.44 0.706 0.74', '264.89 0.868 0.66', '491.57 0.746 0.92', '530.65 0.779 0.83'],
    attenue: ['422.76 0.74 0.72', '332.67 0.943 0.98', '56.82 0.933 0.9', '141.38 0.923 0.81', '226.32 0.913 0.73', '311.63 0.903 0.99',
      '397.28 0.893 0.9', '123.25 0.883 0.82', '209.54 0.873 0.73', '296.12 0.863 1', '382.99 0.853 0.91', '110.14 0.843 0.83',
      '197.56 0.833 0.74', '285.25 0.822 0.66', '373.18 0.812 0.92', '461.36 0.802 0.83']
  }
  for (const [mode, reducedMotion] of [['normal', false], ['attenue', true]]) {
    it(`la première lecture des grains n'a pas bougé depuis 8b8dfcc (empreinte à 6 000 ms, ${mode})`, async () => {
      const m = await monter({ reducedMotion })
      await vi.advanceTimersByTimeAsync(6000)
      const poses = m.$$('#m6-grains .m6-grain').map(e => {
        const r = /^rotate\(([-\d.]+)deg\) scale\(([-\d.]+)\)$/.exec(e.style.transform)
        return r ? `${r[1]} ${r[2]} ${e.style.opacity}` : `? ${e.style.transform} ${e.style.opacity}`
      })
      expect(m.handle.kit.errors).toEqual([])
      expect(poses).toEqual(EMPREINTE_6000[mode])
      m.handle.cancel()
    })
  }
  it('le svg superposé au plan a son viewBox ; les grains sont des calques à part ; la maquette n\'a plus de tiret cadratin', () => {
    expect(scene.html).toMatch(/<svg class="m6-sur" viewBox="0 0 157 100">/)
    expect(declaree('.m6 .m6-grain', 'will-change')).toBe('transform, opacity')
    const maquette = readFileSync(join(RACINE, 'docs/superpowers/maquettes/cinematiques/briefing-m6.html'), 'utf8')
    expect(maquette.includes(TIRET_CADRATIN)).toBe(false)
    expect(maquette).toMatch(/<title>Briefing M6 · Le commanditaire<\/title>/)
    for (const k of keyframes.filter(x => /^m6-(piste|onde)$/.test(x.nom))) for (const e of k.etapes) for (const [p] of e.declarations) expect(['transform', 'opacity']).toContain(p)
  })
  it('la scène part sans erreur et finit (montage complet)', async () => {
    const mod = await import('../../src/briefing/scenes/m6.js')
    let fini = false
    registerScene('m6:fin', async () => mod)
    const m = await monter({ onDone: () => { fini = true } }, 'm6:fin')
    await vi.advanceTimersByTimeAsync(TITRE + 3400); await flush()
    expect(m.handle.kit.errors).toEqual([])
    expect(fini).toBe(true)
    m.handle.cancel()
  })
})
