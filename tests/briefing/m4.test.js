import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { playCinematic, registerScene } from '../../src/briefing/index.js'
import { RACINE, KITS, TIRET_CADRATIN, lireScene, lireCss, contraste, luminance } from './analyse-scenes.js'

// M4, cinématiques v2 (spec §3.4, « M4 » ; plan, tâche C14), 430 m gardés : ★ la frise des 6 s sous « 3 TIRS EN 6 S »
// (tirs à 0, 1,5 et 3 s, 0,54 s de vol chacun, le son à 1,25 s, l'igloo à 6 s) et les fuites vers les abris ; le
// nuancier des officiers et la signature « V. » sur les bordereaux ; la carte de tir (cercles de 100 à 400 m, 430 m en
// jaune, « ZÉRO 430 m »), la coupe à 4,9° ; les itinéraires, la parallaxe du travelling, l'horloge du rendez-vous, la
// fuite de lumière du plein soleil ; CAM 2 vivante (compteur, mise au point), le post-it, l'encre, les billets, la
// douille sous scellé ; le désaveu éteint le REC et baisse la lampe. Même durée, mêmes répliques, mêmes repères :
// tests/briefing/montage.test.js (G1 à G3).
// Scène jouée telle que le jeu la charge (src/briefing/scenes/m4.js, générée depuis la maquette), sous faux minuteurs,
// avec la feuille du kit du jeu posée sous son id (sous Vitest, l'import kit.css?raw de src/briefing/index.js est vide) ;
// les instants sont comptés depuis le montage, comme dans tests/briefing/references/chronologie-v1.json.

const FAKE = { toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date', 'performance'] }
const flush = async () => { for (let i = 0; i < 10; i++) await Promise.resolve() }
beforeEach(() => { vi.useFakeTimers(FAKE); document.body.innerHTML = '<div id="briefing-root" hidden></div>' })
afterEach(() => { vi.useRealTimers(); document.body.innerHTML = ''; document.head.innerHTML = '' })

// Débuts des temps de la v1 (champ temps de la chronologie)
const [, CLASSIFIE, TABLEAU, OFFICIERS, BASE, POSTE, TIRS, DESAVEU, TITRE] = [0, 1900, 5156, 11068, 16542, 21886, 25996, 30974, 35962]

async function monter(options = {}, id = 'm4') {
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

// Feuille de la scène, lue en règles : dernière valeur déclarée d'une propriété pour un sélecteur.
const scene = lireScene('m4')
const { regles } = lireCss(scene.css)
const declaree = (selecteur, propriete) => {
  const r = regles.filter(x => x.selecteurs.includes(selecteur)).flatMap(x => x.declarations).filter(([p]) => p === propriete)
  expect(r.length, `${selecteur} { ${propriete} } absente`).toBeGreaterThan(0)
  return r.at(-1)[1]
}
const nombre = (valeur, unite) => {
  const m = String(valeur).match(new RegExp(`^(-?(?:\\d+\\.?\\d*|\\.\\d+))${unite}$`))
  expect(m, `« ${valeur} » : longueur en ${unite} attendue`).toBeTruthy()
  return +m[1]
}
// translate(X Y) ou translate(X) d'un attribut transform SVG
const translate = el => { const m = (el.getAttribute('transform') || '').match(/translate\(\s*(-?[\d.]+)(?:[\s,]+(-?[\d.]+))?\s*\)/); return m ? [+m[1], +(m[2] || 0)] : [0, 0] }
const points = d => [...String(d).matchAll(/(-?\d+(?:\.\d+)?)[ ,](-?\d+(?:\.\d+)?)/g)].map(([, x, y]) => [+x, +y])
const premier = d => points(d)[0]
const dernier = d => points(d).at(-1)
const distance = ([a, b], [c, d]) => Math.hypot(a - c, b - d)
// part d'un tracé (pathLength 1) qui reste à tracer : 1 tant que rien ne l'a tracé (style vide), 0 une fois tracé
const aTracer = el => { const v = el.style.strokeDashoffset; return v === '' ? 1 : +v }
// arc « M x y A r r 0 grand sens x2 y2 » → { depart, rayon, arrivee }
const arc = d => {
  const m = String(d).match(/^M\s*(-?[\d.]+)[ ,](-?[\d.]+)\s*A\s*([\d.]+)[ ,]([\d.]+)\s+[\d.]+\s+[01][ ,]?[01]\s+(-?[\d.]+)[ ,](-?[\d.]+)$/)
  expect(m, `arc attendu : « ${d} »`).toBeTruthy()
  return { depart: [+m[1], +m[2]], rayon: +m[3], arrivee: [+m[5], +m[6]] }
}
const hexa = h => { const m = h.match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i); expect(m, `couleur ${h}`).toBeTruthy(); return m.slice(1).map(x => parseInt(x, 16)) }
// #rrggbb ou rgb[a](r, g, b[, a]) → [r, g, b, a]
const rgba = valeur => {
  const h = valeur.match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i)
  if (h) return [...h.slice(1).map(x => parseInt(x, 16)), 1]
  const r = valeur.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)$/)
  expect(r, `couleur illisible : ${valeur}`).toBeTruthy()
  return [+r[1], +r[2], +r[3], r[4] === undefined ? 1 : +r[4]]
}
// « opacity .1s .26s, transform .2s cubic-bezier(.3,1.4,.5,1) .26s » → [{ prop, duree, delai }] en ms
const transitions = valeur => String(valeur).split(/,(?![^(]*\))/).map(p => {
  const temps = [...p.matchAll(/(?:^|\s)(\d*\.?\d+)(ms|s)(?=\s|$)/g)].map(([, n, u]) => +n * (u === 's' ? 1000 : 1))
  return { prop: p.trim().split(/\s+/)[0], duree: temps[0] || 0, delai: temps[1] || 0 }
})
const transition = (selecteur, propriete) => {
  const t = transitions(declaree(selecteur, 'transition')).find(x => x.prop === propriete)
  expect(t, `${selecteur} : transition de ${propriete}`).toBeDefined()
  return t
}
// cadre de la caméra : glissé (cqw) et échelle de #m4-cam ; { x: 0, e: 1 } est le cadre de la v1
const cadre = m => {
  const t = m.$('#m4-cam').style.transform || '', x = t.match(/translateX\((-?[\d.]+)cqw\)/), e = t.match(/scale\((-?[\d.]+)\)/)
  return { x: x ? +x[1] : 0, e: e ? +e[1] : 1 }
}
const V1 = { x: 0, e: 1 }

// Repères du plan satellite (svg .sat, viewBox 705 × 398 sur 70,5 × 39,8 cqw : 10 unités par cqw), posé dans le
// tableau à (100 ; 1,2) cqw ; marques V, H, R dans le svg des fils (unités du tableau, en cqw).
const versPlan = ([x, y]) => [(x - 100) * 10, (y - 1.2) * 10]
const CHATEAU = [634, 280]           // château d'eau (v1 : cercle 634,280)
const PAR_METRE = 120 / 100          // échelle de la v1 : 120 unités pour « 100 m »

describe('★ trois tirs : la frise des 6 s sous « 3 TIRS EN 6 S »', () => {
  const lireFrise = m => ({
    tirs: [1, 2, 3].map(i => translate(m.$(`#m4-ft${i}`))[0]),
    impacts: [1, 2, 3].map(i => translate(m.$(`#m4-ft${i}`))[0] + +m.$(`#m4-ft${i} .vol`).getAttribute('x2')),
    son: translate(m.$('#m4-fson'))[0], igloo: translate(m.$('#m4-figl'))[0],
    etiquettes: [1, 2, 3].map(i => m.$(`#m4-ft${i} text`).textContent).concat(m.$('#m4-figl text').textContent),
    fond: ['x', 'y', 'width', 'height'].map(a => +m.$('#m4-frise .fond').getAttribute(a)),
    tir: ['x', 'y', 'width', 'height'].map(a => +m.$('#a-tir rect').getAttribute(a)),
  })
  it('tirs à 0, 1,5 et 3 s (0,54 s de vol chacun), son à 1,25 s, igloo à 6 s : positions proportionnelles au temps (± 1 %)', async () => {
    const f = await lireGele(TIRS + 3500, lireFrise)
    const x0 = f.tirs[0], echelle = (f.igloo - x0) / 6
    expect(echelle).toBeGreaterThan(0)
    const attendus = [[f.tirs[1], 1.5], [f.tirs[2], 3], [f.impacts[0], 0.54], [f.impacts[1], 2.04], [f.impacts[2], 3.54], [f.son, 1.25]]
    for (const [x, t] of attendus) expect(Math.abs((x - x0) / (f.igloo - x0) - t / 6), `${t} s`).toBeLessThanOrEqual(0.01)
    expect(f.etiquettes).toEqual(['0 s', '1,5 s', '3 s', '6 s'])
  })
  it('elle dit la vérité : seul le premier tir arrive avant le son', async () => {
    const f = await lireGele(TIRS + 3500, lireFrise)
    expect(f.impacts[0]).toBeLessThan(f.son)
    expect(f.impacts[1]).toBeGreaterThan(f.son)
    expect(f.impacts[2]).toBeGreaterThan(f.son)
  })
  it('sous « 3 TIRS EN 6 S » : sous son cartouche, qu\'elle déborde à droite', async () => {
    const f = await lireGele(TIRS + 3500, lireFrise)
    const [fx, fy, fw] = f.fond, [tx, ty, tw, th] = f.tir
    expect(fy).toBeGreaterThanOrEqual(ty + th)
    expect(fx).toBeLessThanOrEqual(tx)
    expect(fx + fw).toBeGreaterThan(tx + tw)
  })
  it('les tirs se posent avec les pastilles 1, 2 et 3, le son et l\'igloo avec « 3 TIRS EN 6 S » ; la frise paraît avant', async () => {
    const vus = await relever(DESAVEU)
    expect(instant(vus, 'm4-ft1+on')).toBe(instant(vus, 'sh1+on'))
    expect(instant(vus, 'm4-ft2+on')).toBe(instant(vus, 'sh2+on'))
    expect(instant(vus, 'm4-ft3+on')).toBe(instant(vus, 'sh3+on'))
    expect(instant(vus, 'm4-fson+on')).toBe(instant(vus, 'a-tir+on'))
    expect(instant(vus, 'm4-figl+on')).toBe(instant(vus, 'a-tir+on'))
    expect(instant(vus, 'm4-frise+on')).toBeGreaterThan(instant(vus, 'a-guards+on'))
    expect(instant(vus, 'm4-frise+on')).toBeLessThan(instant(vus, 'sh1+on'))
  })
  it('elle entre en se déroulant de son bord haut, déroulée avant le premier tir ; en fondu seul en atténué', async () => {
    expect(declaree('.m4 .m4-sur .m4-frise', 'transform')).toBe('scaleY(0)')
    expect(declaree('.m4 .m4-sur .m4-frise', 'transform-origin')).toBe('50% 0')
    expect(declaree('.m4 .m4-sur .m4-frise.on', 'transform')).toBe('none')
    expect(declaree('.m4.k-reduced .m4-sur .m4-frise', 'transform')).toBe('none')
    const t = transition('.m4 .m4-sur .m4-frise', 'transform')
    expect(t.duree).toBeGreaterThan(0)
    expect(t.duree + t.delai).toBeLessThanOrEqual(300)
    const vus = await relever(DESAVEU)
    expect(instant(vus, 'm4-frise+on') + t.duree + t.delai).toBeLessThanOrEqual(instant(vus, 'm4-ft1+on'))
  })
  it('chaque tir se pose en se resserrant sur l\'axe, puis son vol se trace jusqu\'à l\'impact ; posé sans se resserrer en atténué', () => {
    expect(declaree('.m4 .m4-frise .pas', 'transform')).toMatch(/^scale\(1\.\d+\)$/)
    expect(declaree('.m4 .m4-frise .ft.on .pas', 'transform')).toBe('none')
    expect(declaree('.m4.k-reduced .m4-frise .pas', 'transform')).toBe('none')
    const pose = transition('.m4 .m4-frise .pas', 'transform'), vol = transition('.m4 .m4-frise .vol', 'stroke-dashoffset')
    expect(pose.duree).toBeGreaterThan(0)
    expect(pose.duree + pose.delai).toBeLessThanOrEqual(300)
    expect(declaree('.m4 .m4-frise .vol', 'stroke-dashoffset')).toBe('1')
    expect(declaree('.m4 .m4-frise .ft.on .vol', 'stroke-dashoffset')).toBe('0')
    expect(vol.delai, 'le vol part une fois le tir à moitié posé au moins').toBeGreaterThanOrEqual(pose.duree * 0.4)
    expect(vol.duree).toBeGreaterThan(0)
    // tracé avant le tir suivant (300 ms plus tard)
    expect(vol.duree + vol.delai).toBeLessThanOrEqual(300)
  })
  it('à « 3 TIRS EN 6 S », l\'alerte court du son jusqu\'à 6 s et l\'igloo se ferme au bout ; posés d\'emblée en atténué', () => {
    expect(declaree('.m4 .m4-frise .alerte', 'transform')).toBe('scaleX(0)')
    expect(declaree('.m4 .m4-frise .alerte', 'transform-origin')).toBe('0 50%')
    expect(declaree('.m4 .m4-frise .fs.on .alerte', 'transform')).toBe('none')
    const alerte = transition('.m4 .m4-frise .alerte', 'transform'), abri = transition('.m4 .m4-frise .abri', 'transform')
    expect(alerte.duree).toBeGreaterThan(0)
    expect(alerte.duree + alerte.delai).toBeLessThanOrEqual(300)
    expect(declaree('.m4 .m4-frise .abri', 'transform')).toMatch(/^scale\(0?\.\d+\)$/)
    expect(declaree('.m4 .m4-frise .fi.on .abri', 'transform')).toBe('none')
    expect(abri.delai, 'l\'igloo se ferme quand l\'alerte l\'atteint').toBeGreaterThanOrEqual(alerte.duree + alerte.delai - 40)
    expect(abri.duree).toBeGreaterThan(0)
    expect(abri.duree).toBeLessThanOrEqual(300)
    for (const sel of ['.m4.k-reduced .m4-frise .alerte', '.m4.k-reduced .m4-frise .abri']) expect(declaree(sel, 'transform'), sel).toBe('none')
    expect(transitions(declaree('.m4.k-reduced .m4-frise .abri', 'transition')).every(x => x.delai === 0)).toBe(true)
  })
})

describe('★ trois tirs : les fuites vers les abris', () => {
  const lire = m => {
    const portes = m.$$('#print .sat g[fill="#d2cbb0"] rect').map(r => [+r.getAttribute('x') + +r.getAttribute('width') / 2, +r.getAttribute('y') + +r.getAttribute('height') / 2])
    const marques = ['mk-v', 'mk-h', 'mk-r'].map(id => { const c = m.$(`#${id} circle`); return versPlan([+c.getAttribute('cx'), +c.getAttribute('cy')]) })
    const fuites = ['v', 'h', 'r'].map(l => ({ d: m.$(`#m4-fu${l} .tir`).getAttribute('d'), reste: aTracer(m.$(`#m4-fu${l} .rev`)) }))
    const cercles = m.$$('#m4-fuites circle.porte').map(c => ({ c: [+c.getAttribute('cx'), +c.getAttribute('cy')], r: +c.getAttribute('r'), on: c.classList.contains('on') }))
    return { portes, marques, fuites, cercles, couleur: m.$('#m4-fuv .tir').getAttribute('stroke'), points: m.$('#m4-fuv .tir').getAttribute('stroke-dasharray') }
  }
  it('flèches pointillées rouges de V, H et R vers la porte d\'igloo la plus proche, portes cerclées de rouge', async () => {
    const f = await lireGele(DESAVEU - 100, lire)
    expect(f.portes.length).toBe(6)
    expect([f.couleur, /\d/.test(f.points)]).toEqual(['#e04848', true])
    const cerclees = new Set()
    f.marques.forEach((p, i) => {
      const proche = f.portes.reduce((a, b) => (distance(p, b) < distance(p, a) ? b : a))
      const { d, reste } = f.fuites[i]
      expect(distance(premier(d), p), `départ de la fuite ${i}`).toBeLessThan(1)
      const cercle = f.cercles.find(c => distance(c.c, proche) < 0.5)
      expect(cercle, `porte ${proche} cerclée`).toBeDefined()
      expect(Math.abs(distance(dernier(d), proche) - cercle.r), `arrivée de la fuite ${i} sur le cercle de sa porte`).toBeLessThan(1.5)
      expect(reste).toBe(0)
      cerclees.add(cercle)
    })
    expect(f.cercles.length).toBe(cerclees.size)
    expect(f.cercles.every(c => c.on)).toBe(true)
  })
  it('elles partent après l\'igloo de la frise (2 750 ms), une fois l\'igloo fermé, jamais pendant les pastilles : la frise d\'abord, la carte ensuite', async () => {
    const vus = await relever(DESAVEU)
    const igloo = instant(vus, 'm4-figl+on'), abri = transition('.m4 .m4-frise .abri', 'transform')
    const depart = instant(vus, 'm4-fuv+on')
    expect(depart).toBeGreaterThanOrEqual(igloo + abri.delai + abri.duree)
    for (const l of ['h', 'r']) expect(instant(vus, `m4-fu${l}+on`)).toBe(depart)
    const reste = async t => lireGele(t, m => aTracer(m.$('#m4-fuv .rev')))
    expect(await reste(depart - 20), 'rien de tracé avant que l\'igloo soit fermé').toBe(1)
    expect(await reste(depart + 200), 'à mi-tracé au gel à mi-course (courbe douce)').toBeCloseTo(0.5, 1)
    // les portes se cerclent quand les flèches les atteignent
    expect(instant(vus, 'm4-po1+on')).toBeGreaterThanOrEqual(depart + 400)
    expect(instant(vus, 'm4-po1+on')).toBeLessThan(DESAVEU - 500)
  })
  it('effets atténués : les fuites se tracent aussi (le tracé informe)', async () => {
    const f = await lireGele(DESAVEU - 100, lire, true)
    expect(f.fuites.map(x => x.reste)).toEqual([0, 0, 0])
  })
})

describe('les officiers : nuancier d\'identification, signature « V. »', () => {
  const couleur = c => { const [r, g, b] = hexa(c); return { l: luminance([r, g, b]), bleu: b - Math.max(r, g), ecart: Math.max(r, g, b) - Math.min(r, g, b) } }
  it('au gel à 16 000 ms, trois pastilles aux couleurs bleu nuit, noir et blanc ; Halder a aussi la pastille sable barrée', async () => {
    const lu = await lireGele(16000, m => ({
      pastilles: [1, 2, 3].map(i => m.$(`#m4-nu${i} circle.pas`).getAttribute('fill')),
      vues: [1, 2, 3].map(i => opacite(m.$(`#m4-nu${i}`), m.root)),
      silhouettes: [1, 2, 3].map(i => m.$$(`#m4-nu${i} .sil *`).length),
      sable: m.$('#m4-nu2 .barre circle') && m.$('#m4-nu2 .barre circle').getAttribute('fill'), barre: !!m.$('#m4-nu2 .barre path'),
    }))
    expect(lu.vues).toEqual([1, 1, 1])
    expect(lu.silhouettes.every(n => n >= 3), 'silhouettes').toBe(true)
    const [nuit, noir, blanc] = lu.pastilles.map(couleur)
    expect(nuit.l, 'bleu nuit : sombre').toBeLessThan(0.05)
    expect(nuit.bleu, 'bleu nuit : bleu').toBeGreaterThan(15)
    expect(noir.l, 'noir').toBeLessThan(0.012)
    expect(noir.ecart, 'noir : neutre').toBeLessThan(12)
    expect(blanc.l, 'blanc').toBeGreaterThan(0.8)
    const sable = couleur(lu.sable)
    expect(sable.l).toBeGreaterThan(0.25)
    expect(lu.barre).toBe(true)
  })
  it('les pastilles se lisent : 1 cqw au moins, cerclées d\'un trait sombre, aucune sous la punaise de l\'étiquette', async () => {
    const largeur = nombre(declaree('.m4 .m4-nu', 'width'), 'cqw'), hauteur = nombre(declaree('.m4 .m4-nu', 'height'), 'cqw'), haut = nombre(declaree('.m4 .m4-nu', 'top'), 'cqw')
    const lu = await lireGele(16000, m => [1, 2, 3].map(i => {
      const svg = m.$(`#m4-nu${i}`)
      return { vb: svg.getAttribute('viewBox').split(/\s+/).map(Number),
        pastilles: [...svg.querySelectorAll('circle.pas, .barre circle')].map(c => ({ r: +c.getAttribute('r'), cy: +c.getAttribute('cy'), trait: c.getAttribute('stroke'), ep: +c.getAttribute('stroke-width') })) }
    }))
    expect(lu.map(x => x.pastilles.length)).toEqual([1, 2, 1])
    for (const { vb, pastilles } of lu) {
      for (const p of pastilles) {
        expect(2 * p.r * largeur / vb[2], 'diamètre en cqw').toBeGreaterThanOrEqual(1)
        const [r, g, b, a] = rgba(p.trait)
        expect(luminance([r, g, b]), 'contour sombre').toBeLessThan(0.05)
        expect(a).toBeGreaterThanOrEqual(0.7)
        expect(p.ep * largeur / vb[2], 'contour de 0,06 cqw au moins').toBeGreaterThanOrEqual(0.06)
        // la punaise rouge de l'étiquette (rayon 0,52 cqw, à 0,4 cqw de son haut) et son ombre : 1,2 cqw
        expect(haut + (p.cy - p.r) * hauteur / vb[3], 'sous la punaise').toBeGreaterThanOrEqual(1.2)
      }
    }
  })
  it('chaque pastille paraît au verrouillage de son officier (1 010, 2 110 et 4 660 ms du temps)', async () => {
    const vus = await relever(BASE)
    for (const i of [1, 2, 3]) expect(instant(vus, `m4-nu${i}+on`)).toBe(instant(vus, `brk${i}+lock`))
  })
  it('effets atténués : les pastilles paraissent en fondu, sans grossir', () => {
    expect(declaree('.m4.k-reduced .m4-nu', 'transform')).toBe('none')
  })
  it('signature « V. » tracée sur les trois bordereaux, après le verrouillage de Rossi', async () => {
    const vus = await relever(BASE)
    const lock = instant(vus, 'brk3+lock')
    for (const i of [1, 2, 3]) {
      const t = instant(vus, `m4-v${i}+on`)
      expect(t).toBeGreaterThan(lock)
      expect(t).toBeLessThan(BASE)
    }
    const m = await gele(BASE - 100)
    for (const i of [1, 2, 3]) expect(m.$(`#sl${i} #m4-v${i} path`), `signature du bordereau ${i}`).not.toBeNull()
    m.handle.cancel()
    expect(declaree('.m4 .m4-sig.on path', 'stroke-dashoffset')).toBe('0')
  })
})

describe('ton poste : la carte de tir', () => {
  const anneaux = m => [100, 200, 300, 400, 430].map(r => {
    const g = m.$(`#m4-a${r}`)
    const arcs = [...g.querySelectorAll('path.arc')]
    return { r, on: g.classList.contains('on'), arcs: arcs.map(a => ({ d: a.getAttribute('d'), reste: aTracer(a) })),
      etiquette: (g.querySelector('text') || { textContent: null }).textContent }
  })
  it('cercles de 100 à 400 m et de 430 m autour du château d\'eau, à l\'échelle de la vue (120 unités pour 100 m)', async () => {
    const a = await lireGele(TIRS + 100, anneaux)
    for (const { r, arcs, etiquette } of a) {
      expect(arcs.length).toBe(2)
      for (const { d } of arcs) {
        const { depart, rayon, arrivee } = arc(d)
        expect(rayon, `rayon du cercle de ${r} m`).toBeCloseTo(r * PAR_METRE, 1)
        expect(distance(depart, CHATEAU)).toBeCloseTo(rayon, 0)
        expect(distance(arrivee, CHATEAU)).toBeCloseTo(rayon, 0)
      }
      expect(etiquette).toBe(r === 430 ? null : `${r} m`)
    }
    expect(declaree('.m4 #m4-a430 path.arc', 'stroke')).toBe('#f0c040')
  })
  it('le cercle de 430 m est tracé au gel à 26 000 ms, pas à 24 800 ms', async () => {
    const lire = m => anneaux(m).find(a => a.r === 430)
    const avant = await lireGele(24800, lire), apres = await lireGele(26000, lire)
    expect(avant.on).toBe(false)
    expect(avant.arcs.map(x => x.reste)).toEqual([1, 1])
    expect(apres.on).toBe(true)
    expect(apres.arcs.map(x => x.reste)).toEqual([0, 0])
  })
  it('chaque cercle se trace quand le compteur le franchit (départ à 3 000 ms du temps, 1 000 ms jusqu\'à 430)', async () => {
    const vus = await relever(TIRS)
    for (const r of [100, 200, 300, 400, 430]) {
      const t = instant(vus, `m4-a${r}+on`), franchi = POSTE + 3000 + 1000 * r / 430
      expect(t, `cercle de ${r} m à ${t} ms, compteur à ${r} à ${franchi.toFixed(0)} ms`).toBeGreaterThanOrEqual(Math.floor(franchi))
      expect(t).toBeLessThan(franchi + 20)
    }
  })
  it('les itinéraires passent en retrait quand le champ de tir s\'ouvre (1 150 ms du temps) : la carte de tir d\'abord', async () => {
    const loin = m => m.$('#m4-iti').classList.contains('loin')
    expect(await lireGele(POSTE + 1100, loin)).toBe(false)
    expect(await lireGele(POSTE + 1200, loin)).toBe(true)
    expect(await lireGele(TIRS + 4000, loin)).toBe(true)
    const o = +declaree('.m4 .m4-iti.loin', 'opacity')
    expect(o).toBeGreaterThanOrEqual(0.3)
    expect(o).toBeLessThanOrEqual(0.55)
    expect(transition('.m4 .m4-iti', 'opacity').duree).toBeLessThanOrEqual(300)
  })
  it('« ZÉRO 430 m » sous le compteur, quand il arrive à 430', async () => {
    const vus = await relever(TIRS, { extra: m => ({ v: m.$('#a-distv').textContent }) })
    const z = vus.get('m4-zero+on')
    expect(z && z.t).toBeGreaterThanOrEqual(POSTE + 4000)
    expect(z.t).toBeLessThan(TIRS)
    const m = await gele(TIRS + 200)
    expect(m.$('#m4-zero text').textContent).toBe('ZÉRO 430 m')
    const [zx, zy, zw] = ['x', 'y', 'width'].map(a => +m.$('#m4-zero rect').getAttribute(a))
    const [dx, dy, dw, dh] = ['x', 'y', 'width', 'height'].map(a => +m.$('#a-dist rect').getAttribute(a))
    expect(zy).toBeGreaterThanOrEqual(dy + dh)
    expect(zy - (dy + dh)).toBeLessThan(4)
    expect(Math.abs(zx + zw / 2 - (dx + dw / 2))).toBeLessThan(1)
    m.handle.cancel()
  })
  it('« ZÉRO 430 m » sort de sous le compteur comme un tiroir, coupé au bas de son cartouche ; en fondu sur place en atténué', async () => {
    expect(declaree('.m4 .m4-sur #m4-zero', 'transform')).toMatch(/^translateY\(-1\d(\.\d+)?px\)$/)
    expect(declaree('.m4 .m4-sur #m4-zero.on', 'transform')).toBe('none')
    expect(declaree('.m4.k-reduced .m4-sur #m4-zero', 'transform')).toBe('none')
    const t = transition('.m4 .m4-sur #m4-zero', 'transform')
    expect(t.duree).toBeGreaterThan(0)
    expect(t.duree + t.delai).toBeLessThanOrEqual(300)
    const m = await monter()
    const coupe = m.$('#m4-zero').parentElement.getAttribute('clip-path')
    expect(coupe || '', 'le groupe parent de « ZÉRO 430 m » le coupe').toMatch(/^url\(#m4-[a-z0-9-]+\)$/)
    const r = m.$(coupe.slice(4, -1) + ' rect'), compteur = m.$('#a-dist rect')
    expect(+r.getAttribute('y'), 'rien ne passe sur le compteur').toBeGreaterThanOrEqual(+compteur.getAttribute('y') + +compteur.getAttribute('height'))
    m.handle.cancel()
  })
  it('coupe à l\'échelle : la ligne de tir descend à 4,9° (œil à 37,5 m, 428,5 m au sol, la cible à 1 m), tracée sur « toute la base »', async () => {
    const m = await gele(POSTE + 2400)
    const [o, c] = points(m.$('#m4-ctir').getAttribute('d'))
    const pente = Math.atan2(c[1] - o[1], o[0] - c[0]) * 180 / Math.PI
    expect(pente).toBeGreaterThan(4.6)
    expect(pente).toBeLessThan(5.2)
    const sol = +m.$('#m4-coupe .sol').getAttribute('y1')
    expect((sol - o[1]) / (o[0] - c[0])).toBeCloseTo(37.5 / 428.5, 2)
    expect(aTracer(m.$('#m4-ctir'))).toBe(0)
    m.handle.cancel()
    const vus = await relever(TIRS)
    expect(instant(vus, 'm4-coupe+on')).toBeGreaterThan(instant(vus, 'a-view+on'))
    expect(instant(vus, 'm4-coupe+on')).toBeLessThan(instant(vus, 'a-postt+on'))
  })
})

describe('la base : itinéraires, parallaxe, horloge, plein soleil', () => {
  it('itinéraires des trois officiers par le portail du dépôt jusqu\'à V, H et R, tracés après les marques et avant le rendez-vous', async () => {
    const m = await gele(BASE + 3440)
    const portail = m.$('#print .sat rect[fill="#3b382c"]'), p = [+portail.getAttribute('x') + 3, +portail.getAttribute('y') + 10]
    const marques = ['mk-v', 'mk-h', 'mk-r'].map(id => { const c = m.$(`#${id} circle`); return versPlan([+c.getAttribute('cx'), +c.getAttribute('cy')]) })
    ;['v', 'h', 'r'].forEach((l, i) => {
      const d = m.$(`#m4-i${l} .tir`).getAttribute('d'), pts = points(d)
      expect(distance(dernier(d), marques[i]), `itinéraire ${l} jusqu'à sa marque`).toBeLessThan(1)
      expect(Math.min(...pts.map(q => distance(q, p))), `itinéraire ${l} par le portail`).toBeLessThan(5)
      expect(aTracer(m.$(`#m4-i${l} .rev`)), `itinéraire ${l} tracé`).toBe(0)
    })
    expect(m.$('#m4-iv .tir').getAttribute('stroke')).toBe('#e04848')
    m.handle.cancel()
    const vus = await relever(POSTE)
    expect(instant(vus, 'm4-iti+on')).toBeGreaterThan(instant(vus, 'mk-v+on'))
    expect(instant(vus, 'm4-iti+on')).toBeLessThan(instant(vus, 'a-rdv+on'))
  })
  it('les itinéraires contournent le cartouche « 3 TIRS EN 6 S », qui paraît après eux (4 unités au moins)', async () => {
    const m = await gele(TIRS + 3000)
    const r = m.$('#a-tir rect'), [x0, y0, l, h] = ['x', 'y', 'width', 'height'].map(a => +r.getAttribute(a))
    const ecart = ([x, y]) => Math.hypot(Math.max(x0 - x, 0, x - x0 - l), Math.max(y0 - y, 0, y - y0 - h))
    for (const lettre of ['v', 'h', 'r']) {
      const pts = points(m.$(`#m4-i${lettre} .tir`).getAttribute('d'))
      let pres = Infinity
      for (let i = 1; i < pts.length; i++) {
        const n = Math.ceil(distance(pts[i - 1], pts[i]) * 2)
        for (let j = 0; j <= n; j++) pres = Math.min(pres, ecart([pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * j / n, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * j / n]))
      }
      expect(pres, `itinéraire ${lettre}`).toBeGreaterThanOrEqual(4)
    }
    m.handle.cancel()
  })
  it('parallaxe du travelling : le mur, plus large, glisse moins que le liège (deux fois moins), du même mouvement ; un seul facteur en atténué', async () => {
    const pan = nombre(declaree('.m4 .pan.go', 'transform').match(/translateX\((.*)\)/)[1], 'cqw')
    const mur = nombre(declaree('.m4 .pan.go .m4-mur', 'transform').match(/translateX\((.*)\)/)[1], 'cqw')
    expect((pan + mur) / pan, 'facteur du mur').toBeCloseTo(0.5, 2)
    expect(declaree('.m4 .m4-mur', 'transition')).toBe(declaree('.m4 .pan', 'transition'))
    // il couvre le cadre du début à la fin du travelling, glissé et dépassement de la caméra compris (3,5 cqw)
    const gauche = nombre(declaree('.m4 .m4-mur', 'left'), 'cqw')
    expect(gauche).toBeLessThanOrEqual(-3.5)
    expect(gauche + nombre(declaree('.m4 .m4-mur', 'width'), 'cqw')).toBeGreaterThanOrEqual(100 - pan - mur + 3.5)
    // rien du mur dans la bande des sous-titres : ses détails restent au-dessus du tableau (4,9 cqw)
    const m = await monter()
    const details = m.$$('#m4-mur > *').map(e => e.classList[0])
    m.handle.cancel()
    expect(details.length).toBeGreaterThanOrEqual(2)
    for (const c of new Set(details)) {
      expect(nombre(declaree(`.m4 .m4-mur .${c}`, 'top'), 'cqw') + nombre(declaree(`.m4 .m4-mur .${c}`, 'height'), 'cqw'), `.${c}`).toBeLessThanOrEqual(4.9)
    }
    const lire = m => getComputedStyle(m.$('#m4-mur')).transform
    expect(await lireGele(BASE + 2000, lire)).toBe('translateX(38.2cqw)')
    expect(await lireGele(BASE + 2000, lire, true)).toBe('none')
    expect(await lireGele(BASE - 100, lire)).toBe('none')
  })
  it('l\'horloge du rendez-vous tourne de 11:40 à midi avant le plein soleil : l\'aiguille dépasse midi une fois, puis s\'y pose ; posée à midi d\'emblée en atténué', async () => {
    const angles = m => ['m4-hm', 'm4-hh'].map(id => { const a = (m.$('#' + id).getAttribute('transform') || '').match(/rotate\((-?[\d.]+)/); return a ? +a[1] : null })
    expect(await lireGele(BASE + 3950, angles)).toEqual([0, 0])
    const minutes = (await suivre(BASE + 3450, BASE + 3950, angles)).map(([, a]) => a[0])
    expect(minutes[0], '11:40 au départ').toBe(-120)
    const sommet = Math.max(...minutes), i = minutes.indexOf(sommet)
    expect(sommet, 'dépassement de midi, en degrés').toBeGreaterThan(4)
    expect(sommet).toBeLessThan(15)
    for (let j = 0; j < minutes.length - 1; j++) {
      if (j < i) expect(minutes[j + 1], `elle monte jusqu'au sommet (${j})`).toBeGreaterThanOrEqual(minutes[j])
      else expect(minutes[j + 1], `puis revient à midi (${j})`).toBeLessThanOrEqual(minutes[j])
    }
    expect(minutes.at(-1)).toBe(0)
    // partie vite, posée lentement : à mi-durée elle a déjà passé midi
    expect(minutes[Math.round(225 / 16)]).toBeGreaterThan(0)
    expect(await lireGele(BASE + 3460, angles, true)).toEqual([0, 0])
    const vus = await relever(POSTE)
    expect(instant(vus, 'm4-horl+on')).toBe(instant(vus, 'a-rdv+on'))
  })
  it('fuite de lumière chaude au plein soleil : elle passe en dérivant, puis s\'éteint ; en atténué, sans dériver et à 0,3 au plus', async () => {
    const lire = m => { const e = m.$('#m4-fuite'); return { o: +e.style.opacity || 0, x: e.style.transform } }
    const vus = await relever(POSTE)
    expect(instant(vus, 'm4-fuite+on')).toBe(instant(vus, 'print+sun'))
    const mi = await lireGele(BASE + 3950 + 700, lire), fin = await lireGele(POSTE + 200, lire)
    expect(mi.o).toBeGreaterThan(0.15)
    expect(mi.o).toBeLessThanOrEqual(0.3)
    expect(mi.x).toMatch(/translateX\(-?[1-9]/)
    expect(fin.o).toBe(0)
    const att = await lireGele(BASE + 3950 + 700, lire, true)
    expect(att.o).toBeGreaterThan(0)
    expect(att.o).toBeLessThanOrEqual(0.3)
    expect(att.x).toMatch(/translateX\(0(cqw)?\)/)
    expect(declaree('.m4 .m4-fuite', 'mix-blend-mode')).toBe('screen')
  })
  it('raccord de lumière vers « ton poste » : quand la fuite de lumière s\'éteint, le soleil accroche la cuve du château d\'eau, juste avant l\'anneau du poste ; jamais en atténué', async () => {
    const lire = m => { const g = m.$('#m4-reflet'); return { o: +(g.style.opacity || 0), c: translate(g), forme: (m.$('#m4-reflet path').getAttribute('transform') || '') } }
    const suite = await suivre(BASE + 3950, POSTE + 400, lire)
    expect(suite[0][1].c).toEqual(CHATEAU)
    const visibles = suite.filter(([, v]) => v.o > 0).map(([t]) => t)
    expect(visibles.length).toBeGreaterThan(10)
    expect(visibles[0], 'la fuite a passé son sommet').toBeGreaterThanOrEqual(BASE + 3950 + 700)
    expect(visibles.at(-1), 'éteint quand l\'anneau du poste paraît (250 ms du temps)').toBeLessThan(POSTE + 250)
    expect(Math.max(...suite.map(([, v]) => v.o))).toBeGreaterThan(0.6)
    // il grandit puis retombe en tournant (une forme, pas un voile)
    const echelles = suite.map(([, v]) => { const e = v.forme.match(/scale\((-?[\d.]+)\)/); return e ? +e[1] : 0 })
    expect(Math.max(...echelles)).toBeGreaterThan(0.9)
    expect(new Set(suite.map(([, v]) => (v.forme.match(/rotate\((-?[\d.]+)\)/) || [])[1])).size).toBeGreaterThan(5)
    const vus = await relever(POSTE + 400)
    expect(visibles.at(-1)).toBeGreaterThan(instant(vus, 'a-post+on') - 400)
    const attenue = await suivre(BASE + 3950, POSTE + 400, lire, { reducedMotion: true })
    expect(attenue.filter(([, v]) => v.o > 0)).toEqual([])
  })
})

describe('la caméra de CAM 2 : un mouvement voulu par plan, des raccords de mouvement', () => {
  it('un calque à elle autour du travelling de la v1 ; « rejouer » la remet au repos', async () => {
    const m = await monter()
    expect(m.$('#m4-cam').parentElement.id).toBe('wall')
    expect(m.$('#pan').parentElement.id).toBe('m4-cam')
    expect(declaree('.m4 .m4-cam', 'will-change')).toBe('transform')
    await vi.advanceTimersByTimeAsync(CLASSIFIE + 2500)
    expect(cadre(m).e).toBeGreaterThan(1)
    m.$('#k-replay').click(); await flush()
    expect(m.$('#m4-cam').style.transform).toBe('')
    m.handle.cancel()
  })
  it('classifié : elle pousse sur le document, en douceur (0,156 de la poussée au quart du temps) ; le tableau : elle recule pendant qu\'il s\'épingle', async () => {
    const fin = await lireGele(TABLEAU + 100, m => ({ ...cadre(m), origine: m.$('#m4-cam').style.transformOrigin }))
    expect(fin.e).toBeGreaterThanOrEqual(1.02)
    expect(fin.e).toBeLessThanOrEqual(1.05)
    expect(fin.origine, 'vers le document, au milieu du cadre').toMatch(/^50% \d+%$/)
    const quart = await lireGele(CLASSIFIE + 800, cadre)
    expect(quart.x).toBe(0)
    expect((quart.e - 1) / (fin.e - 1)).toBeCloseTo(0.156, 1)
    // le recul suit le document (150 ms du temps, 950 ms) : parti vite, posé lentement (0,578 du retour au quart)
    const recul = await lireGele(TABLEAU + 150 + 237, cadre)
    expect((fin.e - recul.e) / (fin.e - 1)).toBeCloseTo(0.578, 1)
    expect(await lireGele(TABLEAU + 1150, cadre)).toEqual(V1)
    expect(await lireGele(10500, cadre)).toEqual(V1)
  })
  it('les officiers : elle glisse vers eux, en douceur ; la base : un recul avant le travelling, un dépassement à l\'arrivée, puis le cadre de la v1', async () => {
    const X = (await lireGele(BASE - 50, cadre)).x
    expect(X).toBeLessThanOrEqual(-2)
    expect(X).toBeGreaterThanOrEqual(-3.5)
    const quart = await lireGele(OFFICIERS + 200 + 1250, cadre)
    expect(quart.e).toBe(1)
    expect(quart.x / X).toBeCloseTo(0.156, 1)
    // anticipation : la caméra recule (le tableau repart vers la droite) avant que le travelling ait pris sa vitesse
    const recul = (await lireGele(BASE + 220, cadre)).x
    expect(recul - X).toBeGreaterThanOrEqual(0.5)
    expect(recul - X).toBeLessThanOrEqual(1.2)
    // le travelling de la v1 finit à 100 + 1 350 ms : elle est alors au-delà, puis revient au cadre de la v1
    const arrivee = (await lireGele(BASE + 1440, cadre)).x
    expect(arrivee).toBeLessThanOrEqual(-0.4)
    expect(arrivee).toBeGreaterThanOrEqual(-1.2)
    expect(await lireGele(BASE + 1900, cadre)).toEqual(V1)
    expect(await lireGele(20500, cadre)).toEqual(V1)
  })
  it('ton poste, trois tirs : une poussée lente vers la carte, d\'un seul mouvement ; le désaveu : elle se retire quand la lampe baisse', async () => {
    const lire = m => ({ ...cadre(m), origine: m.$('#m4-cam').style.transformOrigin })
    const a = await lireGele(POSTE + 2000, lire), b = await lireGele(TIRS + 100, lire), c = await lireGele(TIRS + 4000, lire), d = await lireGele(DESAVEU + 3200, lire)
    expect(a.e).toBeGreaterThan(1)
    expect(b.e).toBeGreaterThan(a.e)
    expect(c.e).toBeGreaterThan(b.e)
    expect(d.e).toBeGreaterThanOrEqual(c.e)
    expect(d.e).toBeGreaterThanOrEqual(1.02)
    expect(d.e).toBeLessThanOrEqual(1.04)
    expect([a.x, b.x, c.x, d.x]).toEqual([0, 0, 0, 0])
    expect(+b.origine.match(/^(\d+)% \d+%$/)[1], 'vers la carte, à droite du milieu').toBeGreaterThan(50)
    const retrait = await lireGele(DESAVEU + 3300 + 600, cadre)
    expect(retrait.e).toBeLessThan(d.e)
    expect(retrait.e).toBeGreaterThan(1)
    expect(await lireGele(DESAVEU + 4700, cadre)).toEqual(V1)
  })
  it('d\'un plan à l\'autre, jamais de saut de cadre : chaque mouvement part d\'où le précédent s\'arrête', async () => {
    const suite = await suivre(0, TITRE + 400, cadre, { pas: 48 })
    for (let i = 1; i < suite.length; i++) {
      expect(Math.abs(suite[i][1].x - suite[i - 1][1].x), `glissé à ${suite[i][0]} ms`).toBeLessThan(0.35)
      expect(Math.abs(suite[i][1].e - suite[i - 1][1].e), `échelle à ${suite[i][0]} ms`).toBeLessThan(0.008)
    }
    expect(Math.max(...suite.map(([, v]) => v.e))).toBeLessThanOrEqual(1.05)
    expect(Math.min(...suite.map(([, v]) => v.x))).toBeGreaterThanOrEqual(-3.5)
    expect(Math.max(...suite.map(([, v]) => v.x)), 'jamais à gauche du cadre de la v1').toBeLessThanOrEqual(0)
    expect(suite.filter(([, v]) => v.e !== 1).length, 'elle bouge').toBeGreaterThan(100)
    expect(suite.at(-1)[1], 'rien ne reste au carton-titre').toEqual(V1)
  })
  it('ses poussées s\'ancrent sous le bandeau du haut : la gaine du mur ne monte pas dans le texte de CAM 2', async () => {
    const gaine = nombre(declaree('.m4 .m4-mur .gaine', 'top'), 'cqw'), HAUT = 56.25   // cadre 16:9 : 56,25 cqw de haut
    const suite = await suivre(0, TITRE + 400, m => ({ ...cadre(m), origine: m.$('#m4-cam').style.transformOrigin }), { pas: 96 })
    const montees = suite.filter(([, v]) => v.e !== 1).map(([t, v]) => {
      const oy = +v.origine.match(/^\d+% (\d+(?:\.\d+)?)%$/)[1] / 100 * HAUT
      return [t, Math.abs((oy - gaine) * (v.e - 1))]
    })
    expect(montees.length, 'elle pousse').toBeGreaterThan(100)
    const pire = montees.reduce((a, b) => (b[1] > a[1] ? b : a))
    expect(pire[1], `gaine déplacée de ${pire[1].toFixed(2)} cqw à ${pire[0]} ms`).toBeLessThan(0.1)
  })
  it('effets atténués : la caméra ne bouge pas', async () => {
    const suite = await suivre(0, TITRE + 400, cadre, { pas: 96, reducedMotion: true })
    expect(suite.filter(([, v]) => v.x !== 0 || v.e !== 1)).toEqual([])
  })
})

describe('CAM 2 vivante, le désaveu', () => {
  const rec = async (t, reduit = false) => lireGele(t, m => m.$('#m4-rech').textContent, reduit)
  it('compteur REC : une seconde par seconde depuis l\'allumage (400 ms), au temps exact du gel ; avec ou sans l\'option', async () => {
    expect(await rec(1300)).toBe('00:00:00')
    expect(await rec(1500)).toBe('00:00:01')
    expect(await rec(20500)).toBe('00:00:20')
    expect(await rec(33000)).toBe('00:00:32')
    expect(await rec(20500, true)).toBe('00:00:20')
  })
  it('le désaveu arrête le REC quand le lieu est censuré (2 950 ms du temps) : compteur figé, voyant éteint', async () => {
    expect(await rec(TITRE + 200)).toBe('00:00:33')
    const vus = await relever(TITRE)
    expect(instant(vus, 'hud+arret')).toBe(instant(vus, 'hloc+gone'))
    const m = await gele(DESAVEU + 3200)
    expect(getComputedStyle(m.$('#hud .rec')).animation || '').not.toMatch(/k-blink/)
    m.handle.cancel()
  })
  it('la lampe du liège vacille deux fois puis s\'éteint, après la censure du lieu ; en atténué, un fondu sans vaciller', async () => {
    const lire = m => opacite(m.$('#m4-ombre'), m.root)
    expect(await lireGele(DESAVEU + 3000, lire)).toBe(0)
    expect(await lireGele(DESAVEU + 4800, lire)).toBe(1)
    const voile = m => +(m.$('#m4-ombre').style.opacity || 0)
    const suite = (await suivre(DESAVEU + 3300, DESAVEU + 4500, voile)).map(([, v]) => v)
    // deux baisses brusques de la lumière (le voile monte d'un coup), chacune rattrapée, avant l'extinction
    let sauts = 0, retours = 0
    for (let i = 1; i < suite.length; i++) { const d = suite[i] - suite[i - 1]; if (d > .2) sauts++; if (d < -.2) retours++ }
    expect([sauts, retours]).toEqual([2, 2])
    expect(suite.at(-1)).toBe(1)
    const attenue = (await suivre(DESAVEU + 3300, DESAVEU + 4500, voile, { reducedMotion: true })).map(([, v]) => v)
    for (let i = 1; i < attenue.length; i++) expect(attenue[i], `fondu sans retour (${i})`).toBeGreaterThanOrEqual(attenue[i - 1])
    expect(attenue[Math.round(150 / 16)]).toBeGreaterThan(0)
    expect(attenue[Math.round(150 / 16)]).toBeLessThan(1)
    expect(attenue[Math.round(340 / 16)], 'fondu de 300 ms').toBe(1)
    const m = await monter()
    expect(m.$('#board').lastElementChild.id, 'voile de la lampe sur tout le tableau, au-dessus des papiers et des fils').toBe('m4-ombre')
    m.handle.cancel()
  })
  it('cadre de mise au point à l\'allumage, puis à la fin du travelling ; sans grossir en atténué', async () => {
    const vus = await relever(POSTE)
    expect(instant(vus, 'm4-af1+on')).toBe(instant(vus, 'hud+on'))
    expect(instant(vus, 'm4-af1+off')).toBeLessThan(CLASSIFIE)
    expect(instant(vus, 'm4-af2+on')).toBe(BASE + 1450)
    expect(instant(vus, 'm4-af2+off')).toBeLessThan(instant(vus, 'a-depot+on'))
    expect(declaree('.m4.k-reduced .m4-af', 'transform')).toBe('none')
  })
})

describe('le tableau : post-it, encre, billets, douille', () => {
  it('« ×2 » entouré au feutre une fois le post-it collé ; éclaboussures avec le tampon CLASSIFIÉ', async () => {
    const vus = await relever(TABLEAU)
    expect(instant(vus, 'm4-x2+on')).toBeGreaterThanOrEqual(instant(vus, 'sticky+on') + 300)
    expect(instant(vus, 'm4-x2+on')).toBeLessThan(TABLEAU)
    expect(scene.html).toMatch(/<b class="m4-x2">×2<svg/)
    const lire = m => opacite(m.$('#m4-ecl'), m.root)
    expect(await lireGele(CLASSIFIE + 1400, lire)).toBe(0)
    expect(await lireGele(CLASSIFIE + 1700, lire)).toBe(1)
  })
  it('les éclaboussures giclent à l\'impact du tampon (elles s\'écartent en paraissant) ; en fondu sur place en atténué', () => {
    const repos = declaree('.m4 .doc .stamp.on ~ .m4-ecl', 'transform')
    expect(repos).toMatch(/^rotate\(-?[\d.]+deg\)$/)
    expect(declaree('.m4 .m4-ecl', 'transform')).toMatch(/^rotate\(-?[\d.]+deg\) scale\(0?\.\d+\)$/)
    expect(declaree('.m4.k-reduced .doc .m4-ecl', 'transform')).toBe(repos)
    // à l'impact : la frappe de la v1 (k-stamp) dure 220 ms, les éclaboussures partent dans ses 80 dernières ms
    const t = transition('.m4 .m4-ecl', 'transform')
    expect(t.delai).toBeGreaterThanOrEqual(140)
    expect(t.delai).toBeLessThanOrEqual(220)
    expect(t.duree + t.delai).toBeLessThanOrEqual(400)
  })
  it('encre commune sur les tampons CLASSIFIÉ et PAYÉ CASH et sur les éclaboussures (masque de .k-encre)', () => {
    for (const sel of ['.m4 .doc .stamp', '.m4 .paid', '.m4 .m4-ecl']) {
      for (const p of ['mask-image', '-webkit-mask-image']) expect(declaree(sel, p), `${sel} ${p}`).toBe('var(--k-encre)')
      for (const p of ['mask-size', '-webkit-mask-size']) expect(declaree(sel, p), `${sel} ${p}`).toBe('10cqw 10cqw')
    }
  })
  it('liasse de billets épinglée avec la fiche RÉSEAU ; douille de 5,56 sous scellé avec le bordereau des fusils', async () => {
    const vus = await relever(OFFICIERS)
    expect(instant(vus, 'm4-liasse+on')).toBe(instant(vus, 'net+on'))
    const m = await gele(OFFICIERS)
    expect(m.$('#sl1 #m4-scelle'), 'douille dans le bordereau de 40 fusils, cal. 5,56').not.toBeNull()
    expect(m.$('#sl1 .sd').textContent).toMatch(/5,56/)
    expect(opacite(m.$('#m4-scelle'), m.root)).toBe(1)
    expect(opacite(m.$('#m4-liasse'), m.root)).toBe(1)
    m.handle.cancel()
  })
})

describe('noms et classes d\'état', () => {
  it('ids neufs préfixés m4- ; les classes d\'état neuves sont déclarées (« rejouer » les retire toutes)', async () => {
    const ids = [...scene.html.matchAll(/\bid="([^"]+)"/g)].map(x => x[1])
    const neufs = ids.filter(id => !/^(st|scene|hud|hloc|wall|pan|board|doc|stamp|sticky|clip|net|netring|sl[123]|pd[123]|pol[123]|ph[123]|brk[123]|tg[123]|helm|casque|print|a-[a-z0-9]+|strings|radio|aname|sub|title)$/.test(id))
    expect(neufs.filter(id => !id.startsWith('m4-'))).toEqual([])
    const m = await monter()
    await vi.advanceTimersByTimeAsync(TITRE + 300)
    expect(m.root.querySelector('.arret')).not.toBeNull()
    expect(m.root.querySelector('.loin')).not.toBeNull()
    m.$('#k-replay').click(); await flush()
    expect(m.root.querySelector('.arret')).toBeNull()
    expect(m.root.querySelector('.loin')).toBeNull()
    expect(m.$('#m4-rech').textContent).toBe('00:00:00')
    m.handle.cancel()
  })
  it('la maquette n\'a plus de tiret cadratin (titre de l\'onglet, commentaires)', () => {
    const maquette = readFileSync(join(RACINE, 'docs/superpowers/maquettes/cinematiques/briefing-m4.html'), 'utf8')
    expect(maquette.includes(TIRET_CADRATIN)).toBe(false)
    expect(maquette).toMatch(/<title>Briefing M4 · Les trois officiers<\/title>/)
  })
})

// Étiquettes neuves (audit de design, CIN-6 ; spec §3.3) : 4,5:1 au moins sur leur fond ; sous 1,3 cqw, sans l'ombre
// rouge et cyan de .scene. Couleurs lues dans la feuille de la scène ; fonds nommés, opaques (ceux de la v1).
describe('contraste des étiquettes neuves', () => {
  const FOND = [6, 7, 11], CARTOUCHE = [0x15, 0x13, 0x0d]
  const PLAN = [0xab, 0x9d, 0x70], AIRE = [0xba, 0xb4, 0x9c], ROUTE = [0xcb, 0xc3, 0xa3], CHAMP = [0xbf, 0xb6, 0x99]
  const cas = [
    ['.m4 .m4-rec', 'color', { fond: FOND }],
    ['.m4 .m4-ann text', 'fill', { plan: PLAN, aire: AIRE, route: ROUTE, 'aire du dépôt': CHAMP }],
    ['.m4 .m4-frise text', 'fill', { cartouche: CARTOUCHE }],
    ['.m4 .m4-frise text.n', 'fill', { 'pastille jaune': [0xf0, 0xc0, 0x40] }],
    ['.m4 #m4-zero text', 'fill', { cartouche: CARTOUCHE }],
  ]
  it('4,5:1 au moins', () => {
    const ecarts = []
    for (const [sel, prop, fonds] of cas) {
      for (const [nom, fond] of Object.entries(fonds)) {
        const r = contraste(rgba(declaree(sel, prop)), fond)
        if (r < 4.5) ecarts.push(`${sel} sur ${nom} : ${r.toFixed(2)}:1`)
      }
    }
    expect(ecarts).toEqual([])
  })
  it('sous 1,3 cqw, text-shadow: none', () => {
    expect(nombre(declaree('.m4 .hud', 'font-size'), 'cqw')).toBeLessThan(1.3)
    expect(declaree('.m4 .m4-rec', 'text-shadow')).toBe('none')
    expect(declaree('.m4 .m4-sur text', 'text-shadow')).toBe('none')
    // textes du svg superposé au plan : 10 unités par cqw, 9 au moins (0,9 cqw)
    expect(+declaree('.m4 .m4-sur text', 'font-size').replace('px', '')).toBeGreaterThanOrEqual(9)
  })
})

describe('règles de fabrication', () => {
  it('le svg superposé au plan a le viewBox de la vue satellite et son calque à lui', () => {
    expect(scene.html).toMatch(/<svg class="m4-sur" id="m4-sur" viewBox="0 0 705 398" preserveAspectRatio="none">/)
    expect(declaree('.m4 .m4-sur', 'will-change')).toBe('transform')
    for (const sel of ['.m4 .m4-fuite', '.m4 .m4-ombre']) expect(declaree(sel, 'will-change'), sel).toMatch(/opacity/)
  })
  it('la scène part sans erreur et finit (registerScene, montage complet)', async () => {
    const mod = await import('../../src/briefing/scenes/m4.js')
    let fini = false
    registerScene('m4:fin', async () => mod)
    const m = await monter({ onDone: () => { fini = true } }, 'm4:fin')
    await vi.advanceTimersByTimeAsync(TITRE + 3000); await flush()
    expect(m.handle.kit.errors).toEqual([])
    expect(fini).toBe(true)
    m.handle.cancel()
  })
})
