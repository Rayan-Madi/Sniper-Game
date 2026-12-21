import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { playCinematic, registerScene } from '../../src/briefing/index.js'
import { RACINE, KITS, TIRET_CADRATIN, lireScene, lireCss, animationsDe } from './analyse-scenes.js'

// M2, cinématiques v2 (spec §3.4, « M2 » ; plan, tâche C11), les frères : ★ un seul visage (chaque photo porte 600 ms
// la photo de l'autre frère à 30 %, seul le polo diffère) et les échantillons de polo ; le fil de l'acier dans la fente,
// le carrelage à 4 %, la fente qui respire ; le carton à fibres, les étiquettes de suspension, l'impulsion sur le fil ;
// le néon froid en deux à-coups, le laser de caisse sur chaque code-barres, le papier thermique, le givre ; la lumière
// de la vitrine et le néon BOUCHERIE, la balle fantôme sur les lignes de visée ; la paire qui glisse et revient, tout
// qui baisse à 70 % sauf la vitrine, la paire et le poste ; l'anneau de 2 s autour de « < 2 s » ; l'auréole du verre ;
// à la fermeture, le dernier éclat d'acier et les estampilles en filigrane. Même durée, mêmes répliques, mêmes
// repères : tests/briefing/montage.test.js (G1 à G3).
// Scène jouée telle que le jeu la charge (src/briefing/scenes/m2.js, générée depuis la maquette), sous faux minuteurs,
// avec la feuille du kit du jeu posée sous son id (sous Vitest, l'import kit.css?raw de src/briefing/index.js est vide) ;
// les instants sont comptés depuis le montage, comme dans tests/briefing/references/chronologie-v1.json.

const FAKE = { toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date', 'performance'] }
const flush = async () => { for (let i = 0; i < 10; i++) await Promise.resolve() }
beforeEach(() => { vi.useFakeTimers(FAKE); document.body.innerHTML = '<div id="briefing-root" hidden></div>' })
afterEach(() => { vi.useRealTimers(); document.body.innerHTML = ''; document.head.innerHTML = '' })

// Débuts des temps de la v1 (champ temps de la chronologie)
const [COUPERET, FRERES, CERVEAU, PIECES, PLAN, POLO, ENCHAINER, VERRE, TITRE] = [0, 1500, 5486, 9596, 15194, 21660, 25460, 29260, 33486]
const FIN = 36286

async function monter(options = {}, id = 'm2') {
  const kit = document.createElement('style'); kit.id = 'k-kit-css'; kit.textContent = KITS[0].css
  document.head.appendChild(kit)
  const handle = await playCinematic(id, options)
  const root = document.getElementById('briefing-root')
  return { handle, root, t0: performance.now(), $: sel => root.querySelector(sel), $$: sel => [...root.querySelectorAll(sel)] }
}
async function gele(freeze, reducedMotion = false) {
  const m = await monter({ freeze, reducedMotion })
  await vi.advanceTimersByTimeAsync(freeze + 500)
  expect(m.handle.kit.frozen).toBe(true)
  expect(m.handle.kit.errors).toEqual([])
  return m
}
async function lireGele(freeze, lecture, reducedMotion = false) {
  const m = await gele(freeze, reducedMotion)
  try { return lecture(m) } finally { m.handle.cancel() }
}
// Relevé des classes : la première fois que chaque élément à id porte chaque classe, avec l'instant et ce que
// `extra(m)` lit alors.
async function relever(jusqua, { options = {}, extra = () => ({}) } = {}) {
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
const instant = (vus, cle) => { const v = vus.get(cle); expect(v, `${cle} jamais vu`).toBeDefined(); return v.t }
// Lecture en temps réel (sans gel) : `lecture(m)` relevée tous les `pas` ms, de `debut` à `fin` (instants du montage).
async function suivre(debut, fin, lecture, { pas = 16, reducedMotion = false } = {}) {
  const m = await monter({ reducedMotion })
  await vi.advanceTimersByTimeAsync(debut)
  const releves = []
  for (let t = debut; t <= fin; t += pas) { releves.push([t, lecture(m)]); await vi.advanceTimersByTimeAsync(pas) }
  expect(m.handle.kit.errors).toEqual([])
  m.handle.cancel()
  return releves
}
// opacité vue : produit des opacités (style calculé, ou attribut opacity d'un élément svg) jusqu'à la racine
function opacite(el, root) {
  let o = 1
  for (let e = el; e && e !== root; e = e.parentElement) {
    const cs = getComputedStyle(e)
    if (cs.display === 'none' || cs.visibility === 'hidden') return 0
    o *= parseFloat(cs.opacity === '' ? '1' : cs.opacity)
    if (e.hasAttribute && e.hasAttribute('opacity')) o *= +e.getAttribute('opacity')
  }
  return o
}

// Feuille de la scène, lue en règles : dernière valeur déclarée d'une propriété pour un sélecteur.
const scene = lireScene('m2')
const { regles, keyframes } = lireCss(scene.css)
const declaree = (selecteur, propriete) => {
  const r = regles.filter(x => x.selecteurs.includes(selecteur)).flatMap(x => x.declarations).filter(([p]) => p === propriete)
  expect(r.length, `${selecteur} { ${propriete} } absente`).toBeGreaterThan(0)
  return r.at(-1)[1]
}
// propriétés animées par des @keyframes de la scène
const proprietesDe = nom => { const k = keyframes.find(x => x.nom === nom); expect(k, `@keyframes ${nom}`).toBeDefined(); return k.etapes.flatMap(e => e.declarations.map(([p]) => p)) }
const translateY = el => { const m = (el.style.transform || '').match(/translateY\((-?[\d.]+)cqw\)/); return m ? +m[1] : null }
const translateX = el => { const m = (el.style.transform || '').match(/translateX\((-?[\d.]+)cqw\)/); return m ? +m[1] : 0 }
const rotation = el => { const m = (el.style.transform || '').match(/rotate\((-?[\d.]+)deg\)/); return m ? +m[1] : 0 }
const attr = (el, a) => +el.getAttribute(a)
// attribut transform d'un élément svg (translate, rotate, scale) appliqué à un point, comme le navigateur le compose
const appliquer = (el, [x, y]) => {
  const ops = [...(el.getAttribute('transform') || '').matchAll(/(translate|rotate|scale)\(([^)]*)\)/g)].map(m => [m[1], m[2].trim().split(/[\s,]+/).map(Number)])
  for (const [op, v] of ops.reverse()) {
    if (op === 'translate') { x += v[0]; y += v[1] || 0 }
    else if (op === 'scale') { x *= v[0]; y *= v.length > 1 ? v[1] : v[0] }
    else { const a = v[0] * Math.PI / 180;[x, y] = [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)] }
  }
  return [+x.toFixed(2), +y.toFixed(2)]
}
const translateSvg = el => { const m = (el.getAttribute('transform') || '').match(/translate\(\s*(-?[\d.]+)[\s,]+(-?[\d.]+)\s*\)/); return m ? [+m[1], +m[2]] : null }
// distance d'un point à la droite (a, b), dans les unités du svg
const aLaDroite = ([x, y], [ax, ay], [bx, by]) => Math.abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / Math.hypot(bx - ax, by - ay)
// « opacity .15s, transform .22s cubic-bezier(.3,1.5,.5,1) » → { prop: durée en ms }
const durees = valeur => Object.fromEntries(String(valeur).split(/,(?![^(]*\))/).map(p => {
  const t = p.trim().match(/^(\S+)\s+(\d*\.?\d+)(ms|s)/); return t ? [t[1], +t[2] * (t[3] === 's' ? 1000 : 1)] : [p.trim(), 0]
}))

describe('M2 ★, un seul visage (T3)', () => {
  it('vers 2 000 ms du temps, chaque photo porte 600 ms la photo de l\'autre frère à 30 % : présente au gel à 7 700 ms, absente à 7 400 et 8 500 ms', async () => {
    const lire = m => ['#m2-sosieA', '#m2-sosieB'].map(s => { expect(m.$(s), s).not.toBeNull(); return +opacite(m.$(s), m.root).toFixed(3) })
    expect(await lireGele(7400, lire)).toEqual([0, 0])
    expect(await lireGele(7700, lire)).toEqual([0.3, 0.3])
    expect(await lireGele(8500, lire)).toEqual([0, 0])
  })
  it('la photo de Luc porte celle de Marc et inversement, cadrées visage sur visage, sous la teinte et les lignes, sans développement à elles', async () => {
    const lu = await lireGele(7700, m => ({
      a: [m.$('#phA #m2-sosieA img')?.getAttribute('src'), m.$('#phA #m2-sosieA').nextElementSibling?.className],
      b: [m.$('#phB #m2-sosieB img')?.getAttribute('src'), m.$('#phB #m2-sosieB').nextElementSibling?.className],
    }))
    expect(lu.a[0]).toMatch(/portrait-freres-b\./)
    expect(lu.b[0]).toMatch(/portrait-freres-a\./)
    expect([lu.a[1], lu.b[1]]).toEqual(['tint', 'tint'])
    expect(declaree('.m2 .photo.dev .m2-sosie img', 'animation')).toBe('none')
    // visages : centre des crochets de la v1 (phA 46,5 % ; phB 51,5 % en largeur), photo agrandie à 1,12
    expect(declaree('.m2 #m2-sosieA img', 'transform')).toBe('translateX(-5.6%) scale(1.12)')
    expect(declaree('.m2 #m2-sosieB img', 'transform')).toBe('translateX(5.6%) scale(1.12)')
  })
  it('en effets atténués, aucune surimpression', async () => {
    const lire = m => ['#m2-sosieA', '#m2-sosieB'].map(s => +opacite(m.$(s), m.root).toFixed(3))
    expect(await lireGele(7700, lire, true)).toEqual([0, 0])
  })
  it('un échantillon de tissu au bout de POLO BLANC et de POLO BEIGE, posé une fois le mot tapé, à la couleur du polo', async () => {
    const vus = await relever(PIECES, { extra: m => ({ a: m.$('#dosA .fl:nth-child(4) .v')?.textContent, b: m.$('#dosB .fl:nth-child(4) .v')?.textContent }) })
    expect(vus.get('m2-echA+on')?.a).toBe('POLO BLANC')
    expect(vus.get('m2-echB+on')?.b).toBe('POLO BEIGE')
    expect(instant(vus, 'm2-echA+on')).toBeGreaterThan(CERVEAU)
    expect(declaree('.m2 #m2-echA', 'background-color')).toBe('#f4f2ec')
    expect(declaree('.m2 #m2-echB', 'background-color')).toBe('#d9c19a')
    const m = await gele(PIECES)
    expect(m.$('#dosA #m2-echA')).not.toBeNull(); expect(m.$('#dosB #m2-echB')).not.toBeNull()
    m.handle.cancel()
  })
})

describe('M2, le couperet (T1) et la fermeture (T9)', () => {
  it('le fil de l\'acier descend la fente quand l\'écran s\'ouvre, en accélérant puis en ralentissant, puis s\'éteint', async () => {
    const r = await suivre(800, 1500, m => { const e = m.$('#m2-acier'); return e ? [translateY(e), +(e.style.opacity || 0)] : null })
    expect(r.every(([, v]) => v !== null), '#m2-acier').toBe(true)
    const vus = r.filter(([, [y, o]]) => o > 0)
    expect(vus.length).toBeGreaterThan(10)
    const ys = vus.map(([, [y]]) => y)
    for (let i = 1; i < ys.length; i++) expect(ys[i]).toBeGreaterThanOrEqual(ys[i - 1])
    expect(ys.at(-1) - ys[0]).toBeGreaterThan(40)
    // jamais à vitesse constante : le pas du milieu est plus grand que ceux des bouts
    const pas = ys.slice(1).map((y, i) => y - ys[i]), mil = pas[Math.floor(pas.length / 2)]
    expect(mil).toBeGreaterThan(1.5 * pas[0]); expect(mil).toBeGreaterThan(1.5 * pas.at(-2))
    expect(r.at(-1)[1][1]).toBe(0)
  })
  it('en effets atténués, le fil ne passe pas', async () => {
    const r = await suivre(800, 1500, m => { const e = m.$('#m2-acier'); return e ? +(e.style.opacity || 0) : null }, { reducedMotion: true, pas: 50 })
    expect(r.every(([, o]) => o !== null), '#m2-acier').toBe(true)
    expect(r.filter(([, o]) => o > 0)).toEqual([])
  })
  it('le carrelage de la boucherie à 4 %, aligné sur la trame de la v1, sous chaque moitié', () => {
    expect(declaree('.m2 .half::before', 'opacity')).toBe('.04')
    expect(declaree('.m2 .half::before', 'background-size')).toBe('3.2cqw 3.2cqw')
    expect(declaree('.m2 .half.l::before', 'background-position')).toBe('1cqw 1cqw')
    expect(declaree('.m2 .half.r::before', 'background-position')).toBe('-1.6cqw 1cqw')
  })
  it('la fente respire (transform, aller et retour adoucis), fixe en effets atténués', () => {
    const a = animationsDe([['animation', declaree('.m2 .seam.on', 'animation')]])[0]
    expect(a.nom).toBe('m2-souffle')
    expect(declaree('.m2 .seam.on', 'animation')).toMatch(/ease-in-out .* infinite alternate$/)
    expect(proprietesDe('m2-souffle')).toEqual(['transform', 'transform'])
    expect(declaree('.m2.k-reduced .seam.on', 'animation')).toBe('none')
  })
  it('à la fermeture, le dernier éclat d\'acier redescend la fente pendant que l\'écran se referme', async () => {
    const r = await suivre(TITRE + 500, TITRE + 1100, m => +(m.$('#m2-acier')?.style.opacity || 0))
    const vus = r.filter(([, o]) => o > 0).map(([t]) => t - TITRE)
    expect(vus.length).toBeGreaterThan(8)
    expect(vus[0]).toBeGreaterThanOrEqual(550)
    expect(vus.at(-1)).toBeLessThanOrEqual(1000)
  })
  it('les estampilles 02-A et 02-B en filigrane derrière le titre, qui s\'écartent en miroir pendant qu\'il tient', async () => {
    const lire = m => ['#m2-filA', '#m2-filB'].map(s => { const e = m.$(s); expect(e, s).not.toBeNull(); return [e.closest('#title') !== null, e.textContent.replace(/\s+/g, ''), +opacite(e, m.root).toFixed(2), translateX(e)] })
    const fin = await lireGele(TITRE + 2000, lire)
    expect(fin.map(x => x.slice(0, 2))).toEqual([[true, 'FRCIBLE02-A'], [true, 'FRCIBLE02-B']])
    for (const [, , o] of fin) { expect(o).toBeGreaterThan(0.05); expect(o).toBeLessThanOrEqual(0.15) }
    expect(fin[0][3]).toBeLessThan(-0.8); expect(fin[1][3]).toBeGreaterThan(0.8)
    expect(fin[0][3]).toBeCloseTo(-fin[1][3], 6)
    expect(declaree('.m2 .m2-fil', 'z-index')).toBe('-1')
    const att = await lireGele(TITRE + 1000, lire, true)
    expect(att.map(x => x[3])).toEqual([fin[0][3], fin[1][3]])
  })
})

describe('M2, les frères et les pièces (T2 et T4)', () => {
  it('carton à fibres (--k-papier sous un voile du carton) pour les deux dossiers', () => {
    expect(declaree('.m2 .dossier', 'background-image')).toMatch(/^linear-gradient\(rgba\([^)]+\), rgba\([^)]+\)\), var\(--k-papier\), linear-gradient\(180deg/)
    expect(declaree('.m2 .dossier', 'background-size')).toBe('auto, 18cqw 18cqw, auto')
  })
  it('une étiquette de suspension par dossier, qui balance quand il arrive (en miroir) puis se pose, immobile en atténué', async () => {
    const lire = m => ['#dosA #m2-suspA', '#dosB #m2-suspB'].map(s => { const e = m.$(s); return e ? rotation(e) : null })
    const r = await suivre(FRERES, FRERES + 2000, lire, { pas: 50 })
    expect(r.every(([, v]) => v[0] !== null && v[1] !== null), 'étiquettes').toBe(true)
    const a = r.map(([, v]) => v[0]), b = r.map(([, v]) => v[1])
    expect(Math.max(...a)).toBeGreaterThan(6); expect(Math.min(...a)).toBeLessThan(-2)
    expect(Math.min(...b)).toBeLessThan(-6); expect(Math.max(...b)).toBeGreaterThan(2)
    expect(r.at(-1)[1]).toEqual([0, 0])
    const att = await suivre(FRERES, FRERES + 2000, lire, { pas: 100, reducedMotion: true })
    expect(att.every(([, v]) => v[0] === 0 && v[1] === 0)).toBe(true)
  })
  it('une impulsion court sur le fil, de Luc à Marc, une fois le fil tendu', async () => {
    const vus = await relever(FRERES + 1300)
    expect(instant(vus, 'link+on')).toBe(FRERES + 1300)
    const r = await suivre(FRERES + 1300, FRERES + 2600, m => { const e = m.$('#m2-influx'); return e ? [translateX(e), +(e.style.opacity || 0)] : null })
    expect(r.every(([, v]) => v !== null), '#m2-influx').toBe(true)
    const vis = r.filter(([, [, o]]) => o > 0)
    expect(vis[0][0]).toBeGreaterThanOrEqual(FRERES + 1800)   // le fil est tendu en 0,5 s
    expect(vis[0][1][0]).toBeLessThan(2); expect(vis.at(-1)[1][0]).toBeGreaterThan(13)
    expect(r.at(-1)[1][1]).toBe(0)
  })
  it('le néon froid s\'allume en deux à-coups (lumière de l\'écran froid, 0,3 au plus), en fondu en atténué ; le givre avec lui', async () => {
    const lire = m => +(m.$('#m2-neon')?.style.opacity || 0)
    const r = (await suivre(PIECES + 500, PIECES + 1400, lire)).map(([, o]) => o)
    const fronts = r.filter((o, i) => i > 0 && o > 0.5 && r[i - 1] <= 0.5).length
    expect(fronts).toBe(2)
    expect(r.at(-1)).toBe(1)
    const att = (await suivre(PIECES + 500, PIECES + 1400, lire, { reducedMotion: true })).map(([, o]) => o)
    for (let i = 1; i < att.length; i++) expect(att[i]).toBeGreaterThanOrEqual(att[i - 1])
    expect(att.at(-1)).toBe(1)
    expect(declaree('.m2 .m2-neon', 'background')).toMatch(/rgba\(157,\s*184,\s*255,\s*\.3\)/)
    const vus = await relever(PIECES + 1000)
    expect(instant(vus, 'm2-givreL+on')).toBe(PIECES + 550)
    expect(instant(vus, 'm2-givreR+on')).toBe(PIECES + 550)
  })
  it('le laser de caisse passe sur chaque code-barres, étiquette pendue et pas encore tamponnée', async () => {
    const vus = await relever(PLAN)
    for (let i = 1; i <= 4; i++) {
      const t = instant(vus, `m2-lz${i}+on`)
      expect(t, `laser ${i}`).toBeGreaterThan(instant(vus, `tk${i}+on`))
      expect(t, `laser ${i}`).toBeLessThan(instant(vus, `tk${i}s+on`))
    }
    const m = await gele(PLAN)
    for (let i = 1; i <= 4; i++) expect(m.$(`#tk${i} .bc #m2-lz${i}`), `laser ${i} dans le code-barres`).not.toBeNull()
    m.handle.cancel()
    expect(declaree('.m2 .m2-laser', 'background')).toBe('#e04848')
    expect(proprietesDe('m2-laser').every(p => p === 'transform' || p === 'opacity')).toBe(true)
  })
  it('papier thermique : un reflet lisse sur le papier des étiquettes', () => {
    expect(declaree('.m2 .tkp', 'background')).toMatch(/^linear-gradient\(115deg, transparent [\d.]+%, rgba\(255,\s*255,\s*255,\s*\.3\d?\)/)
  })
})

describe('M2, la place (T5) : la vitrine, le néon, la balle fantôme', () => {
  it('la vitrine éclaire la place depuis l\'auvent, sur le plan et sur la coupe, à l\'ambre de la ville, quand « boucherie » est tapé', async () => {
    const lire = m => ['#m2-vitrine', '#m2-vitrinec', '#m2-neonB'].map(s => { expect(m.$(s), s).not.toBeNull(); return +opacite(m.$(s), m.root).toFixed(2) })
    expect(await lireGele(PLAN + 2400, lire)).toEqual([0, 0, 0])
    expect(await lireGele(PLAN + 3800, lire)).toEqual([1, 1, 1])
    const m = await gele(PLAN + 3800)
    const pts = m.$('#m2-vitrine').getAttribute('points').trim().split(/\s+/).map(p => p.split(',').map(Number))
    expect(pts.slice(0, 2)).toEqual([[158, 113], [292, 113]])   // le bas de l'auvent de la v1
    expect(m.$('#m2-sur #m2-vitrine')).not.toBeNull(); expect(m.$('#m2-surc #m2-vitrinec')).not.toBeNull()
    expect(m.$('#m2-sur').getAttribute('viewBox')).toBe('0 0 455 394'); expect(m.$('#m2-surc').getAttribute('viewBox')).toBe('0 0 455 394')
    expect(m.$$('#m2-sur stop, #m2-surc stop').map(s => s.getAttribute('stop-color')).every(c => c === '#f2b36b')).toBe(true)
    m.handle.cancel()
  })
  it('BOUCHERIE s\'allume en néon, en deux à-coups, en fondu en atténué', async () => {
    const lire = m => +(m.$('#m2-neonB')?.getAttribute('opacity') || 0)
    const r = (await suivre(PLAN + 2500, PLAN + 3400, lire)).map(([, o]) => o)
    expect(r.filter((o, i) => i > 0 && o > 0.5 && r[i - 1] <= 0.5).length).toBe(2)
    const att = (await suivre(PLAN + 2500, PLAN + 3400, lire, { reducedMotion: true })).map(([, o]) => o)
    for (let i = 1; i < att.length; i++) expect(att[i]).toBeGreaterThanOrEqual(att[i - 1])
    expect(att.at(-1)).toBe(1)
  })
  it('la balle fantôme parcourt une fois les deux lignes de visée, du poste aux cibles, après leur tracé ; jamais en atténué', async () => {
    const lire = m => ['#m2-balle', '#m2-ballec'].map(s => { const g = m.$(s); return g ? [+g.getAttribute('opacity'), ...appliquer(g.querySelector('circle'), [attr(g.querySelector('circle'), 'cx'), attr(g.querySelector('circle'), 'cy')])] : null })
    const r = await suivre(PLAN + 4800, PLAN + 6466, lire, { pas: 20 })
    expect(r.every(([, v]) => v[0] && v[1]), 'balles').toBe(true)
    const vis = r.filter(([, v]) => v[0][0] > 0)
    expect(vis.length).toBeGreaterThan(10)
    expect(vis[0][0]).toBeGreaterThanOrEqual(PLAN + 5000)   // lignes tracées (1 s depuis 4 000 ms)
    for (const [, [p, c]] of vis) {
      expect(aLaDroite([p[1], p[2]], [300, 342], [228, 170])).toBeLessThan(0.5)
      expect(aLaDroite([c[1], c[2]], [396, 232], [165, 321])).toBeLessThan(0.5)
    }
    // du poste vers la cible
    expect(vis[0][1][0][2]).toBeGreaterThan(vis.at(-1)[1][0][2])
    expect(vis[0][1][1][1]).toBeGreaterThan(vis.at(-1)[1][1][1])
    expect(r.at(-1)[1].map(v => v[0])).toEqual([0, 0])
    const att = await suivre(PLAN + 4800, PLAN + 6466, lire, { pas: 40, reducedMotion: true })
    expect(att.filter(([, v]) => v[0][0] > 0 || v[1][0] > 0)).toEqual([])
  })
})

describe('M2, la paire (T6), enchaîner (T7), le verre (T8)', () => {
  const V1 = { gL: [205, 152], gM: [247, 152], lbL: [172, 156], lbM: [280, 156], plink: [217.5, 152, 234.5, 152] }
  const paire = m => ({
    gL: translateSvg(m.$('#m2-gL')), gM: translateSvg(m.$('#m2-gM')),
    lbL: appliquer(m.$('#lbL'), [attr(m.$('#lbL'), 'x'), attr(m.$('#lbL'), 'y')]), lbM: appliquer(m.$('#lbM'), [attr(m.$('#lbM'), 'x'), attr(m.$('#lbM'), 'y')]),
    plink: [...appliquer(m.$('#m2-plinkT'), [attr(m.$('#plink'), 'x1'), attr(m.$('#plink'), 'y1')]), ...appliquer(m.$('#m2-plinkT'), [attr(m.$('#plink'), 'x2'), attr(m.$('#plink'), 'y2')])],
  })
  it('la paire, ses noms et son lien passent au calque du plan (svg superposé), dans l\'ordre de peinture de la v1', async () => {
    const lu = await lireGele(POLO + 500, m => [...m.$('#m2-sur').children].map(e => e.id || e.localName))
    expect(lu.filter(x => ['m2-plinkT', 'm2-gL', 'm2-gM', 'lbL', 'lbM', 'm2-gR', 'flee', 'fleeT', 'b1', 'b2'].includes(x)))
      .toEqual(['m2-plinkT', 'm2-gL', 'm2-gM', 'lbL', 'lbM', 'm2-gR', 'flee', 'fleeT', 'b1', 'b2'])
    const m = await gele(POLO + 500)
    // le lien bouge par son groupe, qui ne porte aucune classe (voir l'essai des règles qui déclarent transform)
    expect(m.$('#m2-plinkT > #plink')).not.toBeNull(); expect(m.$('#m2-plinkT').getAttribute('class')).toBeNull()
    expect(m.$('#m2-gL > #pinL')).not.toBeNull(); expect(m.$('#m2-gM > #pinM')).not.toBeNull(); expect(m.$('#m2-gR > #retL')).not.toBeNull()
    expect(m.$('#plan > svg:not(.m2-sur) #pinL')).toBeNull()
    m.handle.cancel()
  })
  it('la paire glisse puis revient : Luc s\'écarte, Marc le suit en gardant son écart, en arc', async () => {
    const r = await suivre(POLO + 1600, POLO + 3700, paire, { pas: 50 })
    const xs = r.map(([, p]) => p.gL[0]), ys = r.map(([, p]) => p.gL[1])
    expect(Math.min(...xs)).toBeLessThan(205 - 30)
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(6)      // un arc, pas une ligne droite
    for (const [, p] of r) {
      expect(Math.abs(p.gM[0] - p.gL[0] - 42), 'écart').toBeLessThan(8)
      expect(p.lbL).toEqual([+(p.gL[0] - 33).toFixed(2), +(p.gL[1] + 4).toFixed(2)])
      p.plink.forEach((v, i) => expect(v, 'lien').toBeCloseTo([p.gL[0] + 12.5, p.gL[1], p.gM[0] - 12.5, p.gM[1]][i], 1))
    }
    // Marc suit : il part après Luc
    const partL = r.find(([, p]) => p.gL[0] < 204.5)[0], partM = r.find(([, p]) => p.gM[0] < 246.5)[0]
    expect(partM).toBeGreaterThan(partL)
  })
  it('revenue à sa place avant le temps 7 : au gel à 25 400 ms, les positions de la v1 ; immobile en atténué', async () => {
    expect(await lireGele(25400, paire)).toEqual(V1)
    expect(await lireGele(POLO + 2600, paire, true)).toEqual(V1)
  })
  it('tout baisse à 70 % en T6, sauf la vitrine, la paire et le poste (et sa visée)', async () => {
    const lire = m => ({
      fond: m.$$('#plan .m2-fond, #coupe .m2-fond').map(e => +opacite(e, m.root).toFixed(2)),
      gardes: ['#m2-vitrine', '#m2-vitrinec', '#pinL', '#pinM', '#post', '#post2', '#sl', '#sl2', '#det'].map(s => +opacite(m.$(s), m.root).toFixed(2)),
      zone: +opacite(m.$('#zone'), m.root).toFixed(2), guards: +opacite(m.$('#guards'), m.root).toFixed(2),
    })
    const avant = await lireGele(POLO - 100, lire)
    expect(avant.fond.length).toBe(3)
    expect(avant.fond).toEqual([1, 1, 1])
    const apres = await lireGele(POLO + 1000, lire)
    expect(apres.fond).toEqual([0.7, 0.7, 0.7])
    expect(apres.gardes).toEqual([1, 1, 1, 1, 1, 1, 1, 1, 1])
    expect([apres.zone, apres.guards]).toEqual([0.7, 0.7])
    expect(durees(declaree('.m2 .m2-fond', 'transition')).opacity).toBe(600)
  })
  it('« < 2 s » : un anneau de 2 s, rouge, qui se vide au temps vrai, paru avec le minuteur ; plein en atténué', async () => {
    const vus = await relever(VERRE)
    expect(instant(vus, 'm2-anneau+on')).toBe(instant(vus, 'timer+on'))
    const t = instant(vus, 'timer+on')
    const lire = m => [+(m.$('#m2-anneau').style.strokeDashoffset || 0), +opacite(m.$('#m2-anneau'), m.root).toFixed(2)]
    const mi = await lireGele(t + 1000, lire)
    expect(mi[0]).toBeCloseTo(-0.5, 1); expect(mi[1]).toBe(1)
    expect((await lireGele(t + 500, lire))[0]).toBeCloseTo(-0.25, 1)   // linéaire : un temps vrai
    expect((await lireGele(t + 2100, lire))[0]).toBe(-1)
    expect(await lireGele(t + 1000, lire, true)).toEqual([0, 1])
    // vidé, il s'éteint (aucun reste au point de départ) ; en atténué, il reste plein, sans tirets (aucune encoche)
    expect((await lireGele(t + 2400, lire))[1]).toBe(0)
    expect(await lireGele(t + 2400, lire, true)).toEqual([0, 1])
    expect(await lireGele(t + 1000, m => m.$('#m2-anneau').classList.contains('m2-vide'))).toBe(true)
    expect(await lireGele(t + 1000, m => m.$('#m2-anneau').classList.contains('m2-vide'), true)).toBe(false)
    expect(declaree('.m2 #m2-anneau.m2-vide', 'stroke-dasharray')).toBe('1 1.01')
    expect(regles.filter(x => x.selecteurs.includes('.m2 #m2-anneau')).flatMap(x => x.declarations).filter(([p]) => p === 'stroke-dasharray')).toEqual([])
    expect(declaree('.m2 #m2-anneau', 'stroke')).toBe('#e04848')
    expect(scene.html).toMatch(/<path id="m2-anneau" pathLength="1"/)
  })
  it('l\'auréole du verre mouillé se pose quand « verre » est tapé, aussi en atténué', async () => {
    const lire = m => +opacite(m.$('#m2-aureole'), m.root).toFixed(2)
    expect(await lireGele(VERRE + 1000, lire)).toBe(0)
    expect(await lireGele(VERRE + 2500, lire)).toBe(1)
    expect(await lireGele(VERRE + 2500, lire, true)).toBe(1)
    const r = await suivre(VERRE + 1100, VERRE + 1600, m => translateSvg(m.$('#m2-aureole')) && (m.$('#m2-aureole').getAttribute('transform').match(/scale\(([\d.]+)\)/) || [])[1], { pas: 20 })
    const e = r.map(([, s]) => +s).filter(Boolean)
    expect(Math.max(...e)).toBeGreaterThan(1.05); expect(e.at(-1)).toBe(1)
  })
})

describe('noms, classes d\'état et maquette', () => {
  it('ids neufs préfixés m2- ; la classe d\'état neuve est déclarée (« rejouer » remet tout)', async () => {
    const ids = [...scene.html.matchAll(/\bid="([^"]+)"/g)].map(x => x[1])
    const V1_IDS = /^(halves|seam|dosA|dosB|phA|phB|brkA|brkB|idA|idB|estA|estB|mid|link|lnkT|lnkB|evid|tkhL|tkhR|railL|railR|hooks|tk[1-4]s?|plan|zone|guards|post|sl|dist|plink|pinL|pinM|lbL|lbM|retL|flee|fleeT|b1|b2|coupe|fL|fM|dL|dM|det|dlink|post2|sl2|hgt|hd|ang|scl|timer|cut|flash2|radio|sub|title|scene)$/
    const neufs = ids.filter(id => !V1_IDS.test(id))
    expect(neufs.length).toBeGreaterThan(15)
    expect(neufs.filter(id => !id.startsWith('m2-'))).toEqual([])
    const m = await monter()
    await vi.advanceTimersByTimeAsync(TITRE + 300)
    expect(m.root.querySelector('.baisse')).not.toBeNull()
    m.$('#k-replay').click(); await flush()
    expect(m.root.querySelector('.baisse')).toBeNull()
    expect(translateSvg(m.$('#m2-gL'))).toEqual([205, 152])
    expect(m.$('#m2-anneau').style.strokeDashoffset).toBe('')
    expect(m.$('#m2-neon').style.opacity).toBe('')
    expect(m.$('#m2-neonB').getAttribute('opacity')).toBe('0')
    expect(m.$('#m2-aureole').getAttribute('opacity')).toBe('0')
    m.handle.cancel()
  })
  it('dans les svg superposés, ce qui bouge n\'anime que transform et opacité (et le tracé de l\'anneau), aucun attribut de géométrie (spec §3.3)', async () => {
    const m = await monter()
    await vi.advanceTimersByTimeAsync(PLAN)
    const vus = new Set()
    const obs = new MutationObserver(recs => { for (const r of recs) if (r.target.closest && r.target.closest('.m2-sur')) vus.add(r.attributeName) })
    obs.observe(m.root, { subtree: true, attributes: true })
    for (let t = PLAN; t < TITRE; t += 16) await vi.advanceTimersByTimeAsync(16)
    await flush(); obs.disconnect()
    expect(m.handle.kit.errors).toEqual([])
    m.handle.cancel()
    expect([...vus].filter(a => !['transform', 'opacity', 'class', 'style'].includes(a)).sort()).toEqual([])
  })
  // Règles qui posent transform sur un élément : celles qui le déclarent, et celles qui lancent une animation dont
  // les @keyframes (du kit ou de la scène) l'animent. Une telle règle l'emporte sur l'attribut transform.
  const feuilleKit = lireCss(KITS[0].css)
  const keyframesTransform = new Set([...feuilleKit.keyframes, ...keyframes]
    .filter(k => k.etapes.some(e => e.declarations.some(([p]) => p.replace(/^-webkit-/, '') === 'transform'))).map(k => k.nom))
  const reglesTransform = [...feuilleKit.regles, ...regles].filter(r => r.declarations.some(([p]) => p.replace(/^-webkit-/, '') === 'transform')
    || (animationsDe(r.declarations) || []).some(a => keyframesTransform.has(a.nom))).flatMap(r => r.selecteurs)
  it.each([['normal', false], ['atténué', true]])('dans toute la scène (%s), aucun élément dont le script écrit l\'attribut transform n\'est visé par une règle qui déclare transform ou l\'anime par ses @keyframes (une propriété CSS l\'emporte sur l\'attribut, le mouvement serait perdu dans le navigateur)', async (_, reducedMotion) => {
    expect(reglesTransform).toContain('.st .pop.on')
    expect(keyframesTransform.size).toBeGreaterThan(0)
    const m = await monter({ reducedMotion })
    const ecrits = new Set(), fautes = new Set()
    const obs = new MutationObserver(recs => { for (const r of recs) if (r.target.matches) ecrits.add(r.target) })
    obs.observe(m.root, { subtree: true, attributes: true, attributeFilter: ['transform'] })
    // Vérifié à chaque pas, pas seulement à l'écriture : une classe posée après l'attribut peut amener la règle.
    const verifier = () => {
      for (const el of ecrits) for (const sel of reglesTransform) {
        let ok = false; try { ok = el.matches(sel) } catch { /* sélecteur hors de jsdom */ }
        if (ok) fautes.add(`${el.id || el.localName} ← ${sel}`)
      }
    }
    for (let t = 0; t < FIN + 500; t += 16) { await vi.advanceTimersByTimeAsync(16); verifier() }
    await flush(); verifier(); obs.disconnect()
    expect(m.handle.kit.errors).toEqual([])
    m.handle.cancel()
    expect(ecrits.size).toBeGreaterThan(0)
    expect([...fautes].sort()).toEqual([])
  })
  it('la maquette n\'a plus de tiret cadratin (titre de l\'onglet, commentaires)', () => {
    const maquette = readFileSync(join(RACINE, 'docs/superpowers/maquettes/cinematiques/briefing-m2.html'), 'utf8')
    expect(maquette.includes(TIRET_CADRATIN)).toBe(false)
    expect(maquette).toMatch(/<title>Briefing M2 · Les frères<\/title>/)
  })
  it('code couleur : rouge du danger pour le laser et l\'anneau, jaune de Viktor pour la balle, lumières nommées (ambre de la ville, écran froid)', () => {
    expect(scene.html).toMatch(/<g id="m2-balle"[^>]*>[^]*?stroke="#f0c040"/)
    expect(declaree('.m2 .m2-givre', 'background-image')).toMatch(/rgba\(157,\s*184,\s*255/)
  })
  it('la scène part sans erreur et finit (registerScene, montage complet)', async () => {
    const mod = await import('../../src/briefing/scenes/m2.js')
    let fini = false
    registerScene('m2:fin', async () => mod)
    const m = await monter({ onDone: () => { fini = true } }, 'm2:fin')
    await vi.advanceTimersByTimeAsync(FIN + 2000); await flush()
    expect(m.handle.kit.errors).toEqual([])
    expect(fini).toBe(true)
    m.handle.cancel()
  })
})
