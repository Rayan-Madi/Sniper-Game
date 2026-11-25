import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { playCinematic } from '../../src/briefing/index.js'
import { lireScene, lireCss, KITS } from './analyse-scenes.js'

// Épilogue, cinématiques v2 (spec §3.4, « Épilogue » ; plan, tâche C9) : ★ le signal se tait (calm1 à calm3 sur #st,
// le signal du kit baisse jusqu'à la fin la plus nette du jeu) ; le mur a vécu (fils détendus, trous, café, coins
// arrachés, fiches jaunies, la traque sur le « ? ») ; la caméra d'épaule à mi-amplitude puis arrêtée au matin ; l'encre
// fraîche de la dernière croix et l'ombre de la main collée au liège ; les punaises en bokeh, la batterie en ambre, la
// trace de la voix, la lumière de l'écran qui pulse au vibreur ; le Ken Burns, le pli, la flèche et le soulignement de
// la coupure ; le ciel qui se réchauffe (libres), le chariot d'impression et la brume (enfermés) ; le compte à rebours
// à chiffres qui roulent et le cadre qui s'érode ; « ANTON » qui se dissout ; le verre qui attrape le soleil, les
// longues ombres et les carreaux qui dérivent. Même durée, mêmes répliques, mêmes repères : montage.test.js (G1 à G3) ;
// « NUMÉRO MASQUÉ » jamais et premier écran d'appel : scenes.test.js.
// Scène jouée telle que le jeu la charge (src/briefing/scenes/epilogue.js, générée depuis la maquette), sous faux
// minuteurs ; instants comptés depuis le montage, comme dans tests/briefing/references/chronologie-v1.json. Sous
// Vitest, la feuille du kit importée en ?raw est vide : la vraie est posée sous le même id (comme attenue.test.js).

const FAKE = { toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date', 'performance'] }
const flush = async () => { for (let i = 0; i < 10; i++) await Promise.resolve() }
// chaque test joue la scène plusieurs fois, jusqu'à 48 s de temps simulé, avec les dessins de K.anim à chaque image
vi.setConfig({ testTimeout: 90000 })
beforeEach(() => {
  vi.useFakeTimers(FAKE)
  document.body.innerHTML = '<div id="briefing-root" hidden></div>'
  const kit = document.createElement('style'); kit.id = 'k-kit-css'; kit.textContent = KITS[0].css
  document.head.appendChild(kit)
})
afterEach(() => { vi.useRealTimers(); document.body.innerHTML = ''; document.head.innerHTML = '' })

// Débuts des temps de la v1 (champ temps de la chronologie), E1 à E13, et fin, dans les deux variantes.
const TEMPS = {
  libres: [0, 3300, 6196, 9396, 12796, 16348, 21140, 25498, 29422, 32456, 35156, 39734, 42334],
  enfermes: [0, 3300, 6196, 9396, 12796, 16348, 21140, 25870, 29794, 32828, 35528, 40106, 42706],
}
const FIN = { libres: 48534, enfermes: 48906 }
const E = (n, port = 'libres') => TEMPS[port][n - 1]
const PORTS = ['libres', 'enfermes']
// Choix de la maquette, lus ici comme dans la scène :
// - calm() de la v1 : 0,6 à 3 100 ms d'E4, 0,4 à 2 200 ms d'E8, 0 à 500 ms d'E11 (le soleil) ; calm1, calm2, calm3 ;
// - la croix de la v1 : premier trait de 780 à 1 350 ms d'E3, second de 1 560 à 2 130 ms ; l'encre sèche en 1,5 s ;
// - vibreurs de la v1 : 200, 1 300 et 2 400 ms d'E4, deux vibrations chacun (0 et 420 ms) ;
// - Ken Burns de 250 ms d'E6 (la coupure arrive) à 4 750 ms ; cercle de la v1 (ink1) de 2 700 à 3 400 ms ; puis le
//   soulignement de 3 500 à 3 950 ms, la flèche de 4 000 à 4 500 ms ;
// - ciel réchauffé en 3 s depuis 250 ms d'E7 (libres) ; ligne clé tapée de 800 à 2 300 ms d'E7 (enfermés, 50 signes) ;
// - compte à rebours dès 1 400 ms d'E8, un pas par seconde, chaque chiffre roule en 220 ms ; le cadre s'érode jusqu'à
//   APPEL TERMINÉ (E10) ;
// - « ANTON » se dissout de 300 à 1 200 ms d'E10 ;
// - le verre attrape le soleil de 3 200 à 4 000 ms d'E11 ; les carreaux dérivent de 0,8 cqw en 9 s dès le soleil.
const CALMES = [['calm1', 4, 3100], ['calm2', 8, 2200], ['calm3', 11, 500]]
const TRAIT1 = 1350, TRAIT2 = 2130, SECHE = 1500
const VIBREURS = [200, 1300, 2400]
const KB = 250, KB_MS = 4500, SOULIGNE = 3500, SOULIGNE_MS = 450, FLECHE = 4000, FLECHE_MS = 500, CERCLE_FINI = 3400
const CIEL = 250, CIEL_MS = 3000, LIGNE = 800, LIGNE_MS = 1500, SIGNES = 50, CELLULE = 0.75
const DECOMPTE = 1400, ROULE = 220
const DISSOUT = 300, DISSOUT_MS = 900
const ECLAT = 3200, ECLAT_MS = 800, DERIVE = 500, DERIVE_MS = 9000

async function monter(options = {}) {
  const handle = await playCinematic('epilogue', { params: { port: 'libres' }, ...options })
  const root = document.getElementById('briefing-root')
  return { handle, root, t0: performance.now(), $: sel => root.querySelector(sel), $$: sel => [...root.querySelectorAll(sel)] }
}
// Lecture d'une capture gelée à `freeze` ms : lire(m) relève ce qu'il faut, puis la scène est démontée.
async function gele(freeze, lire, { port = 'libres', reducedMotion = false } = {}) {
  const m = await monter({ freeze, reducedMotion, params: { port } })
  await vi.advanceTimersByTimeAsync(freeze + 500)
  expect(m.handle.kit.frozen).toBe(true)
  expect(m.handle.kit.errors).toEqual([])
  const lu = lire(m)
  m.handle.cancel()
  return lu
}
// Lecture pas à pas de `de` à `a` ms (pas de `pas` ms) : lire(m, t) à chaque pas.
async function suivre(de, a, pas, lire, { port = 'libres', reducedMotion = false } = {}) {
  const m = await monter({ reducedMotion, params: { port } })
  await vi.advanceTimersByTimeAsync(de)
  for (let t = de + pas; t <= a; t += pas) { await vi.advanceTimersByTimeAsync(pas); lire(m, t) }
  expect(m.handle.kit.errors).toEqual([])
  m.handle.cancel()
}
// valeur d'une fonction de transform posée en ligne (scale, translateX…) ; `defaut` si absente
const fonction = (el, fn, defaut = 0) => {
  const m = (el?.style.transform || '').match(new RegExp(fn + '\\(([-\\d.e]+)'))
  return m ? +m[1] : defaut
}
// translate(xcqw, ycqw) posée en ligne → [x, y]
const translation = el => {
  const m = (el?.style.transform || '').match(/translate\(([-\d.e]+)cqw,\s*([-\d.e]+)cqw\)/)
  return m ? [+m[1], +m[2]] : [0, 0]
}
const opacite = el => (el && el.style.opacity !== '' ? +el.style.opacity : 1)
const pres = (a, b, tol) => Math.abs(a - b) <= tol

const scene = lireScene('epilogue')
const { regles, keyframes } = lireCss(scene.css)
const kitCss = lireCss(KITS[0].css).regles
const declaree = (selecteur, propriete, feuille = regles) => {
  const r = feuille.filter(x => x.selecteurs.includes(selecteur)).flatMap(x => x.declarations).filter(([p]) => p === propriete)
  expect(r.length, `${selecteur} { ${propriete} } absente`).toBeGreaterThan(0)
  return r.at(-1)[1]
}

describe.each(PORTS)('★ le signal se tait (%s)', port => {
  it('calm1, calm2 puis calm3 sur #st aux paliers de calm() (0,6, 0,4 et 0) ; calm3 jusqu\'à la fin', async () => {
    const m = await monter({ params: { port } })
    const vus = {}
    const obs = new MutationObserver(() => {
      const t = Math.round(performance.now() - m.t0), st = m.$('#st')
      for (const [c] of CALMES) if (st && vus[c] === undefined && st.classList.contains(c)) vus[c] = t
    })
    obs.observe(m.root, { subtree: true, attributes: true, attributeFilter: ['class'] })
    await vi.advanceTimersByTimeAsync(FIN[port] - 200); await flush()
    obs.disconnect()
    expect(m.handle.kit.errors).toEqual([])
    for (const [c, n, ms] of CALMES) expect(vus[c], `${c} jamais posée`).toBeDefined()
    for (const [c, n, ms] of CALMES) expect(Math.abs(vus[c] - E(n, port) - ms), `${c} à ${vus[c]} ms`).toBeLessThanOrEqual(2)
    expect(['calm1', 'calm2', 'calm3'].every(c => m.$('#st').classList.contains(c))).toBe(true)
    m.handle.cancel()
  })

  it('sous calm3, grain, lignes et bande du signal plus faibles que dans la v1, scintillement coupé : la fin la plus nette', async () => {
    const grainV1 = +declaree('.st .grain', 'opacity', kitCss)
    const m = await monter({ params: { port } })
    await vi.advanceTimersByTimeAsync(FIN[port] - 300)
    const st = m.$('#st'), cs = sel => getComputedStyle(st.querySelector(sel))
    expect(st.classList.contains('calm3')).toBe(true)
    expect(+cs('.grain').opacity).toBeLessThan(grainV1 / 2)
    expect(+cs('.scan').opacity).toBeLessThanOrEqual(0.3)
    expect(+cs('.track').opacity).toBeLessThanOrEqual(0.1)
    expect(cs('.flick').animation).toMatch(/^none/)
    m.handle.cancel()
  })
})

describe('★ le signal se tait : paliers en fondus de 3 s', () => {
  it('chaque palier baisse le signal en fondu de 3 s, de palier en palier (calm1 > calm2 > calm3)', async () => {
    const m = await monter()
    const lus = []
    for (const [c, n, ms] of CALMES) {
      await vi.advanceTimersByTimeAsync(E(n) + ms + 100 - (performance.now() - m.t0))
      const st = m.$('#st'), cs = sel => getComputedStyle(st.querySelector(sel))
      expect(st.classList.contains(c), c).toBe(true)
      lus.push({ c, scan: +cs('.scan').opacity, grain: +cs('.grain').opacity, track: +cs('.track').opacity })
      for (const sel of ['.scan', '.grain', '.track']) expect(cs(sel).transition, `${c} ${sel}`).toMatch(/opacity 3s/)
    }
    for (let i = 1; i < lus.length; i++) for (const p of ['scan', 'grain', 'track']) expect(lus[i][p], `${lus[i].c} ${p}`).toBeLessThan(lus[i - 1][p])
    expect(lus[0].scan).toBeLessThan(1)
    m.handle.cancel()
  })

  it('avant le premier palier, le signal de la v1 (rien ne bouge avant E4)', async () => {
    const m = await monter()
    await vi.advanceTimersByTimeAsync(E(4) + 3000)
    const st = m.$('#st')
    expect(CALMES.filter(([c]) => st.classList.contains(c))).toEqual([])
    expect(getComputedStyle(st.querySelector('.scan')).opacity).toBe('1')
    expect(getComputedStyle(st.querySelector('.flick')).animation).toMatch(/k-flick/)
    m.handle.cancel()
  })
})

describe('la caméra d\'épaule : à mi-amplitude dès « C\'est fini », arrêtée au matin', () => {
  it('epi-hhd vaut la moitié d\'epi-hh à chaque pas (deux moitiés font le tremblé de la v1)', () => {
    const pas = nom => keyframes.find(k => k.nom === nom)?.etapes.map(e => [e.cles, e.declarations.find(([p]) => p === 'transform')?.[1] ?? ''])
    const plein = pas('epi-hh'), demi = pas('epi-hhd')
    expect(demi, '@keyframes epi-hhd absent').toBeTruthy()
    const nombres = t => [...t.matchAll(/-?\d*\.?\d+/g)].map(x => +x[0])
    expect(demi.length).toBe(plein.length)
    demi.forEach(([cle, t], i) => {
      expect(cle).toEqual(plein[i][0])
      expect(nombres(t).map(v => +(2 * v).toFixed(4))).toEqual(nombres(plein[i][1]).map(v => +v.toFixed(4)))
    })
  })

  it('plan A : deux moitiés en marche, l\'une s\'arrête à E2, les deux au panoramique ; plan C : arrêtée au soleil', async () => {
    const etat = m => {
      const ha = m.$('#povA > .hh'), hb = m.$('#povA .hh2'), hc = m.$('#povB > .hh')
      return [ha, hb, hc].map(e => (e ? `${/epi-hhd?\b/.test(getComputedStyle(e).animation) ? getComputedStyle(e).animation.split(' ')[0] : 'aucune'}:${getComputedStyle(e).animationPlayState}` : 'absent'))
    }
    const m = await monter()
    await vi.advanceTimersByTimeAsync(E(2) - 200)
    expect(etat(m)).toEqual(['epi-hhd:running', 'epi-hhd:running', 'epi-hh:running'])
    await vi.advanceTimersByTimeAsync(400)
    expect(etat(m)).toEqual(['epi-hhd:running', 'epi-hhd:paused', 'epi-hh:running'])
    await vi.advanceTimersByTimeAsync(E(10) + 1400 - E(2) - 200)
    expect(etat(m)).toEqual(['epi-hhd:paused', 'epi-hhd:paused', 'epi-hh:running'])
    await vi.advanceTimersByTimeAsync(E(11) + 600 - E(10) - 1400)
    expect(etat(m)).toEqual(['epi-hhd:paused', 'epi-hhd:paused', 'epi-hh:paused'])
    expect(m.handle.kit.errors).toEqual([])
    m.handle.cancel()
  })

  it('effets atténués : aucune des deux moitiés ne tremble (garde atténuée dynamique)', async () => {
    const m = await monter({ reducedMotion: true })
    await vi.advanceTimersByTimeAsync(1000)
    for (const sel of ['#povA > .hh', '#povA .hh2']) expect(getComputedStyle(m.$(sel)).animation, sel).not.toMatch(/epi-hh/)
    m.handle.cancel()
  })
})

describe('E1-E2 : le mur a vécu', () => {
  // fils de la v1, en unités du svg .strs (viewBox 0 0 92 46, celui du liège : 1 unité = 1 cqw) : [x1, y1, x2, y2]
  const FILS_V1 = [[14.5, 30.6, 46, 17.4], [30.75, 30.6, 46, 17.4], [46.5, 30.6, 46, 17.4], [18.6, 16.7, 40.9, 9], [26.7, 16.7, 40.9, 9],
    [34.8, 16.7, 40.9, 9], [57, 16.1, 46, 17.4], [84.3, 30.1, 51.05, 9]]

  it('les fils, détendus, pendent en courbes entre les punaises de la v1 (plus aucun line)', async () => {
    const m = await monter()
    const strs = m.$('.strs')
    expect(strs.querySelectorAll('line').length).toBe(0)
    const fils = [...strs.querySelectorAll('path')].map(p => p.getAttribute('d'))
    expect(fils.length).toBe(FILS_V1.length)
    fils.forEach((d, i) => {
      const n = [...d.matchAll(/-?\d*\.?\d+/g)].map(x => +x[0])
      expect(d, `fil ${i + 1}`).toMatch(/^M[\d.]+ [\d.]+ Q[\d.]+ [\d.]+ [\d.]+ [\d.]+$/)
      const [x1, y1, cx, cy, x2, y2] = n, [a, b, c, e] = FILS_V1[i]
      expect([x1, y1, x2, y2], `fil ${i + 1}`).toEqual([a, b, c, e])
      // flèche du fil au milieu (moitié de l'écart du point de contrôle) : vers le bas, 7 % de l'écart horizontal, 1,8 au plus
      const fleche = (cy - (y1 + y2) / 2) / 2
      expect(cx).toBeCloseTo((x1 + x2) / 2, 2)
      expect(fleche, `fil ${i + 1}`).toBeCloseTo(Math.min(1.8, 0.07 * Math.abs(x2 - x1)), 2)
    })
    m.handle.cancel()
  })

  it('le liège porte de vieux trous, groupés, aux mêmes places d\'un montage à l\'autre ; une auréole de café ; des coins arrachés', async () => {
    const places = []
    for (let i = 0; i < 2; i++) {
      const m = await monter()
      const trous = m.$$('#epi-trous circle')
      expect(trous.length).toBeGreaterThanOrEqual(12)
      expect(trous.length).toBeLessThanOrEqual(20)
      places.push(trous.map(c => `${c.getAttribute('cx')},${c.getAttribute('cy')}`).join(' '))
      expect(m.$('#epi-cafe'), 'auréole de café').toBeTruthy()
      expect(m.$$('.wall .coin').length).toBeGreaterThanOrEqual(2)
      m.handle.cancel()
    }
    expect(places[1]).toBe(places[0])
  })

  it('les fiches ont jauni (papier vrai sur un dégradé plus jaune que celui de la v1)', () => {
    const fond = declaree('.epi .fc', 'background')
    expect(fond).toMatch(/var\(--k-papier\)/)
    expect(fond).not.toMatch(/#ece6d6/)
  })

  it('de près, le « ? » montre la traque : « ? » gommés, cercle repassé, anciens trous', async () => {
    const m = await monter()
    const q = m.$('#fQ')
    expect(q.querySelectorAll('.gomme').length).toBeGreaterThanOrEqual(2)
    expect(q.querySelectorAll('.repasse').length).toBeGreaterThanOrEqual(3)
    expect(q.querySelectorAll('.vieux i').length).toBeGreaterThanOrEqual(3)
    m.handle.cancel()
  })

  it('aucun ajout ne porte fc : les neuf fiches de la v1, chacune barrée par le script (une croix chacune)', async () => {
    const m = await monter()
    const fiches = m.$$('.epi .fc')
    expect(fiches.map(f => f.id)).toEqual(['fMk', 'fFr', 'fVo', 'fMi', 'fVe', 'fHa', 'fRo', 'fKe', 'fQ'])
    for (const f of fiches) expect(f.querySelectorAll(':scope > svg.xx').length, f.id).toBe(1)
    m.handle.cancel()
  })

  it('aucun id en double dans la scène (un ajout qui reprendrait l\'id d\'un dégradé de la v1 ne serait jamais dessiné)', async () => {
    const m = await monter()
    await vi.advanceTimersByTimeAsync(100)
    // la scène tourne (une erreur au départ la démonterait : plus aucun id, rien en double)
    expect(m.handle.kit.errors).toEqual([])
    const ids = m.$$('[id]').map(e => e.id), doubles = ids.filter((id, i) => ids.indexOf(id) !== i)
    expect(ids.length).toBeGreaterThan(50)
    expect(doubles).toEqual([])
    m.handle.cancel()
  })
})

describe('E3 : l\'encre fraîche de la dernière croix, l\'ombre de la main collée au liège', () => {
  const brillant = m => m.$$('#fQ > svg.mouil').map(g => opacite(g))

  it('l\'encre de chaque trait brille fraîche, puis sèche en 1,5 s une fois le trait tracé (K.anim, exact au gel)', async () => {
    expect(await gele(E(3) + 1000, brillant)).toEqual([1, 1])
    const [a, b] = await gele(E(3) + TRAIT1 + SECHE / 2, brillant)
    expect(a).toBeCloseTo(0.5, 1)
    expect(b).toBe(1)
    // au quart du séchage du second trait, le premier a presque séché (77 % de son temps : 0,134 sur la courbe douce)
    const [c, d] = await gele(E(3) + TRAIT2 + SECHE / 4, brillant)
    expect(c).toBeCloseTo(0.134, 1)
    expect(d).toBeCloseTo(1 - 0.156, 1)
    expect(await gele(E(3) + TRAIT2 + SECHE + 60, brillant)).toEqual([0, 0])
  })

  it('le brillant suit chaque trait de la croix (mêmes classes s1 et s2, donc même tracé)', async () => {
    const m = await monter()
    const g = m.$$('#fQ > svg.mouil')
    expect(g.length).toBe(2)
    expect(g.map(x => [...new Set([...x.querySelectorAll('path')].map(p => p.getAttribute('class')))])).toEqual([['s1'], ['s2']])
    // tracé avec la croix : la même animation (epi-ink), aux mêmes délais, dès que la croix part
    const anim = () => g.map(x => getComputedStyle(x.querySelector('path')).animation || 'none')
    expect(anim()).toEqual(['none', 'none'])
    await vi.advanceTimersByTimeAsync(E(3) + 100)
    const croix = ['s1', 's2'].map(c => getComputedStyle(m.$(`#xq .${c}`)).animation)
    expect(croix[0]).toMatch(/^epi-ink /)
    expect(anim()).toEqual(croix)
    m.handle.cancel()
  })

  it('l\'ombre de la main se colle au liège pendant les deux traits et reprend sa distance ensuite', () => {
    const mark = keyframes.find(k => k.nom === 'epi-mark'), ombre = keyframes.find(k => k.nom === 'epi-ombre')
    expect(ombre, '@keyframes epi-ombre absent').toBeTruthy()
    const decalages = new Map(ombre.etapes.map(e => {
      const t = e.declarations.find(([p]) => p === 'transform')[1].match(/translate\(([-\d.]+)cqw,\s*([-\d.]+)cqw\)/)
      return [e.cles, Math.hypot(+t[1], +t[2])]
    }))
    const cles = mark.etapes.map(e => e.cles)
    expect([...decalages.keys()]).toEqual(cles)
    for (const cle of ['30%', '52%', '60%', '82%']) expect(decalages.get(cle), cle).toBeLessThanOrEqual(0.35)
    for (const cle of ['0%', '100%']) expect(decalages.get(cle), cle).toBeGreaterThanOrEqual(1.2)
    expect(declaree('.epi .mhand.on .omb', 'animation')).toMatch(/^epi-ombre 2\.6s/)
    expect(declaree('.epi .mhand.on', 'animation')).toMatch(/^epi-mark 2\.6s/)
  })

  it('l\'ombre est une copie de la main, noire et floue ; la main ne porte plus l\'ombre de la v1', async () => {
    const m = await monter()
    const omb = m.$('#mhand .omb'), main = m.$('#mhand svg:not(.omb)')
    expect(omb && omb.querySelector('use').getAttribute('href')).toBe('#epi-mkh')
    expect(getComputedStyle(omb).filter).toMatch(/brightness\(0\).*blur/)
    expect(getComputedStyle(main).filter || 'none').not.toMatch(/drop-shadow/)
    m.handle.cancel()
  })
})

describe('E4-E5 : les punaises en bokeh, la batterie, la trace de la voix, la lumière qui pulse', () => {
  it('quand le mur se floute, chaque punaise éclot en bokeh (un disque par punaise du liège, fondu d\'1 s)', async () => {
    const m = await monter()
    const bokeh = m.$('#epi-bokeh')
    expect(bokeh, 'bokeh introuvable').toBeTruthy()
    expect(bokeh.querySelectorAll('i').length).toBe(m.$$('.wall .pin').length)
    await vi.advanceTimersByTimeAsync(E(4) - 200)
    expect(getComputedStyle(bokeh).opacity).toBe('0')
    await vi.advanceTimersByTimeAsync(400)
    expect(getComputedStyle(bokeh).opacity).toBe('1')
    expect(getComputedStyle(bokeh).transition).toMatch(/opacity 1s/)
    m.handle.cancel()
  })

  it('la batterie est en ambre (fin de nuit)', async () => {
    const m = await monter()
    expect(getComputedStyle(m.$('.p-ic b')).borderTopColor).toBe('rgb(242, 179, 107)')
    m.handle.cancel()
  })

  // Lecture toutes les 50 ms de l'appel : la trace (.osc .w) et sa ligne plate (.osc .plat), selon que le canal parle.
  const oscilloscope = async reducedMotion => {
    const vu = { parle: [], muet: [] }
    await suivre(E(4), E(10), 50, m => {
      const radio = m.$('#radio'), w = m.$('#radio .osc .w'), fl = m.$('#radio .osc .plat')
      if (!radio.classList.contains('on')) return
      expect(w && fl, 'oscilloscope introuvable').toBeTruthy()
      const etat = { anime: /epi-osc/.test(getComputedStyle(w).animation), trace: getComputedStyle(w).opacity, plate: getComputedStyle(fl).opacity }
      vu[radio.classList.contains('talk') ? 'parle' : 'muet'].push(JSON.stringify(etat))
    }, { reducedMotion })
    return { parle: [...new Set(vu.parle)], muet: [...new Set(vu.muet)] }
  }
  const TRACE_ANIMEE = JSON.stringify({ anime: true, trace: '1', plate: '0' })
  const PLATE = JSON.stringify({ anime: false, trace: '0', plate: '1' })

  it('la trace de la voix défile tant qu\'Anton parle ; ligne plate entre ses répliques', async () => {
    const { parle, muet } = await oscilloscope(false)
    expect(parle).toEqual([TRACE_ANIMEE])
    expect(muet).toEqual([PLATE])
  })

  it('effets atténués : la trace reste plate, même quand Anton parle', async () => {
    const { parle, muet } = await oscilloscope(true)
    expect(parle).toEqual([PLATE])
    expect(muet).toEqual([PLATE])
  })

  it('la trace boucle sans couture et se tire par sa graine (la même d\'un montage à l\'autre)', async () => {
    const lire = async () => { const m = await monter(); const d = m.$('#epi-oscw')?.getAttribute('d'); m.handle.cancel(); return d }
    const d = await lire()
    expect(d, 'trace introuvable').toBeTruthy()
    expect(await lire()).toBe(d)
    const pts = [...d.matchAll(/(-?[\d.]+)[ ,](-?[\d.]+)/g)].map(p => [+p[1], +p[2]])
    const largeur = Math.max(...pts.map(([x]) => x)), quart = largeur / 4
    const premier = pts.filter(([x]) => x <= quart), dernier = pts.filter(([x]) => x >= 3 * quart).map(([x, y]) => [+(x - 3 * quart).toFixed(2), y])
    expect(dernier).toEqual(premier.map(([x, y]) => [+x.toFixed(2), y]))
    expect(new Set(premier.map(([, y]) => y)).size, 'trace plate').toBeGreaterThan(5)
  })

  // Pulsations de la lumière de l'écran pendant E4 : [début, fin, échelle au plus] de chaque gonflement.
  const pulsations = async reducedMotion => {
    const vues = []
    let en = null
    await suivre(E(4), E(5), 10, (m, t) => {
      const s = fonction(m.$('#epi-lueur i'), 'scale', 1)
      if (s > 1.005) { if (!en) { en = [t, t, s]; vues.push(en) } else { en[1] = t; en[2] = Math.max(en[2], s) } } else en = null
    }, { reducedMotion })
    return vues
  }

  it('à chaque vibration, la lumière de l\'écran gonfle de 20 % (six fois, 300 ms au plus chacune)', async () => {
    const vues = await pulsations(false)
    expect(vues.length).toBe(6)
    for (const [d, f, s] of vues) { expect(f - d).toBeLessThanOrEqual(300); expect(s).toBeGreaterThan(1.15); expect(s).toBeLessThanOrEqual(1.2001) }
    const departs = VIBREURS.flatMap(v => [v, v + 420]).map(v => E(4) + v)
    vues.forEach(([d], i) => expect(Math.abs(d - departs[i]), `pulsation ${i + 1} à ${d} ms`).toBeLessThanOrEqual(30))
  })

  it('effets atténués : seul signe de la vibration, une pulsation lente par vibreur (500 ms d\'écart au moins)', async () => {
    const vues = await pulsations(true)
    expect(vues.length).toBe(3)
    for (const [d, f] of vues) expect(f - d).toBeGreaterThanOrEqual(400)
    for (let i = 1; i < vues.length; i++) expect(vues[i][0] - vues[i - 1][1]).toBeGreaterThanOrEqual(500)
  })
})

describe('E6 : la coupure de presse, Ken Burns, pli, soulignement et flèche', () => {
  const kb = m => fonction(m.$('#epi-kb'), 'scale', 1)

  it('la photo du policier avance lentement vers son visage (K.anim, courbe douce, exact au gel)', async () => {
    expect(await gele(E(6) + 100, kb)).toBe(1)
    expect(await gele(E(6) + KB + KB_MS / 4, kb)).toBeCloseTo(1 + 0.12 * 0.156, 2)
    expect(await gele(E(6) + KB + KB_MS / 2, kb)).toBeCloseTo(1.06, 2)
    expect(await gele(E(6) + KB + KB_MS + 50, kb)).toBeCloseTo(1.12, 4)
  })

  it('effets atténués : la photo est fixe (cadrée d\'emblée)', async () => {
    expect(await gele(E(6) + KB + 100, kb, { reducedMotion: true })).toBeCloseTo(1.12, 4)
    expect(await gele(E(6) + KB + KB_MS / 2, kb, { reducedMotion: true })).toBeCloseTo(1.12, 4)
  })

  it('le journal est plié', async () => {
    const m = await monter()
    expect(m.$('#clip1 .pli')).toBeTruthy()
    m.handle.cancel()
  })

  it('après le cercle de la v1, un soulignement puis une flèche rouges, sans mot, l\'un après l\'autre, avant la variante', async () => {
    const vus = { sou: [], fl: [] }
    await suivre(E(6) + 2600, E(7) + 100, 10, (m, t) => {
      for (const [k, id] of [['sou', '#epi-souligne'], ['fl', '#epi-fleche']]) {
        const p = m.$(id)
        expect(p && p.localName, id).toBe('path')
        expect(p.closest('#clip1'), `${id} sur la coupure`).toBeTruthy()
        const o = p.style.strokeDashoffset === '' ? 1 : +p.style.strokeDashoffset
        if (o < 1 && o > 0) vus[k].push(t)
        if (o === 0 && vus[k].fini === undefined) vus[k].fini = t
      }
    })
    for (const k of ['sou', 'fl']) expect(vus[k].length, k).toBeGreaterThan(10)
    expect(vus.sou[0]).toBeGreaterThanOrEqual(E(6) + CERCLE_FINI)
    expect(vus.fl[0]).toBeGreaterThanOrEqual(vus.sou.fini)
    expect(vus.fl.fini).toBeLessThan(E(7))
    expect(Math.abs(vus.sou[0] - E(6) - SOULIGNE)).toBeLessThanOrEqual(20)
    expect(Math.abs(vus.fl[0] - E(6) - FLECHE)).toBeLessThanOrEqual(20)
  })

  it('rien n\'y est écrit : l\'annotation n\'a ni texte ni étiquette', async () => {
    const m = await monter()
    expect(m.$('#epi-annot').textContent.trim()).toBe('')
    m.handle.cancel()
  })
})

describe('E7 : les quatorze du port', () => {
  const chaud = m => opacite(m.$('#epi-chaud'))
  it('libres : le ciel de la photo se réchauffe en 3 s (K.anim, exact au gel), aussi en effets atténués', async () => {
    const m0 = await gele(E(7) + 100, m => m.$('#epi-chaud').style.opacity)
    expect(m0 === '' || m0 === '0').toBe(true)
    expect(await gele(E(7) + CIEL + CIEL_MS / 2, chaud)).toBeCloseTo(0.5, 1)
    expect(await gele(E(7) + CIEL + CIEL_MS + 50, chaud)).toBe(1)
    expect(await gele(E(7) + CIEL + CIEL_MS / 2, chaud, { reducedMotion: true })).toBeCloseTo(0.5, 1)
  })

  it('enfermés : le chariot d\'impression accompagne la ligne clé, signe après signe, puis s\'efface', async () => {
    const vus = []
    await suivre(E(7, 'enfermes') + LIGNE - 50, E(7, 'enfermes') + LIGNE + LIGNE_MS + 300, 10, (m, t) => {
      const c = m.$('#epi-char'), x = translation(c)[0] || fonction(c, 'translateX'), tape = m.$('#mkt').textContent.length
      vus.push({ t, x, o: c.style.opacity === '' ? 0 : +c.style.opacity, tape })
    }, { port: 'enfermes' })
    const visibles = vus.filter(v => v.o > 0)
    expect(visibles.length).toBeGreaterThan(100)
    // la tête d'impression est juste après le dernier signe tapé (une cellule de Courier près)
    for (const v of visibles) expect(Math.abs(v.x - v.tape * CELLULE), `à ${v.t} ms : ${v.x} cqw pour ${v.tape} signes`).toBeLessThanOrEqual(CELLULE + 0.05)
    expect(vus.filter(v => v.t < E(7, 'enfermes') + LIGNE).every(v => v.o === 0)).toBe(true)
    expect(vus.at(-1).o).toBe(0)
    expect(vus.at(-1).tape).toBe(SIGNES)
  })

  it('enfermés, effets atténués : pas de chariot qui glisse', async () => {
    await suivre(E(7, 'enfermes') + LIGNE, E(7, 'enfermes') + LIGNE + LIGNE_MS + 100, 50, m => {
      const c = m.$('#epi-char')
      expect(c.style.opacity === '' || c.style.opacity === '0').toBe(true)
    }, { port: 'enfermes', reducedMotion: true })
  })

  it('enfermés : une brume sur la mer, sur le navire qui part', async () => {
    const m = await monter({ params: { port: 'enfermes' } })
    expect(m.$('#ship svg .brume')).toBeTruthy()
    m.handle.cancel()
  })
})

describe('E8-E9 : le compte à rebours à chiffres qui roulent, le cadre qui s\'érode', () => {
  // colonne d'un chiffre en train de rouler : [chiffres présents, part du chemin parcourue]
  const roulement = m => {
    const cols = m.$$('#phx .rl').filter(c => c.querySelectorAll('i').length > 1)
    return cols.map(c => { const s = c.querySelector('.rs'), ty = -fonction(s, 'translateY'); return [s.textContent, +(ty / 50).toFixed(3)] })
  }
  const premierPas = E(8) + DECOMPTE + 1000

  it('chaque seconde, le chiffre qui change roule vers le haut (K.anim, courbe de sortie, exact au gel)', async () => {
    const [[chiffres, part]] = await gele(premierPas + ROULE / 2, roulement)
    expect(chiffres).toBe('43')
    expect(part).toBeGreaterThan(0.8)
    expect(part).toBeLessThan(0.95)
    const apres = await gele(premierPas + ROULE + 30, m => [roulement(m), m.$('#phx').textContent])
    expect(apres).toEqual([[], '18:12:43'])
  })

  it('effets atténués : sauts simples, sans roulement', async () => {
    expect(await gele(premierPas + ROULE / 2, m => [roulement(m), m.$('#phx').textContent], { reducedMotion: true })).toEqual([[], '18:12:43'])
  })

  // Le cadre est un seul tracé (pathLength = nombre de morceaux) ; ses tirets sont les morceaux qui restent :
  // [longueur visible, nombre de morceaux, tirets posés]. Sans tirets, le tracé entier.
  const cadre = m => {
    const p = m.$('#epi-cadre path'), n = +p.getAttribute('pathLength'), tirets = p.style.strokeDasharray
    if (!tirets || tirets === 'none') return [n, n, '']
    const runs = tirets.split(/[\s,]+/).map(Number)
    expect(runs.reduce((a, b) => a + b, 0), 'les tirets couvrent le tracé une fois').toBe(n)
    return [runs.filter((_, i) => i % 2 === 0).reduce((a, b) => a + b, 0), n, tirets]
  }
  const duree = E(10) - E(8) - DECOMPTE

  it('le cadre d\'expiration s\'érode morceau par morceau, du numéro affiché à l\'appel terminé (temps vrai)', async () => {
    const [visible, n] = await gele(E(8) + DECOMPTE + 30, cadre)
    expect(n).toBeGreaterThanOrEqual(16)
    expect(visible).toBe(n)
    const [milieu] = await gele(E(8) + DECOMPTE + duree / 2, cadre)
    expect(Math.abs(milieu - n / 2)).toBeLessThanOrEqual(1)
    expect((await gele(E(10) + 30, cadre))[0]).toBe(0)
    // des trous épars, pas un tracé qui raccourcit d'un bout : au tiers, plusieurs tirets
    const [, , tiers] = await gele(E(8) + DECOMPTE + duree / 3, cadre)
    expect(tiers.split(' ').length).toBeGreaterThan(4)
    // le même ordre d'une capture à l'autre (graine)
    expect((await gele(E(8) + DECOMPTE + duree / 3, cadre))[2]).toBe(tiers)
  })

  it('le cadre remplace la bordure de la v1 (même couleur, plus de bordure CSS)', async () => {
    const m = await monter()
    expect(getComputedStyle(m.$('.p-exp')).borderTopColor).toMatch(/rgba\(0, 0, 0, 0\)|transparent/)
    expect(getComputedStyle(m.$('#epi-cadre path')).stroke).toMatch(/240,\s*192,\s*64,\s*0?\.45/)
    m.handle.cancel()
  })
})

describe('E10 : « ANTON » se dissout', () => {
  const lettres = m => m.$$('#phn .lt').map(s => +opacite(s).toFixed(2))

  it('lettre par lettre, de gauche à droite, une fois l\'appel terminé (le texte reste « ANTON »)', async () => {
    expect(await gele(E(10) + 200, m => m.$('#phn').textContent)).toBe('« ANTON »')
    const milieu = await gele(E(10) + DISSOUT + DISSOUT_MS / 2, lettres)
    expect(milieu.length).toBe(9)
    expect(milieu[0]).toBeLessThan(0.5)
    expect(milieu.at(-1)).toBe(1)
    for (let i = 1; i < milieu.length; i++) expect(milieu[i]).toBeGreaterThanOrEqual(milieu[i - 1])
    const fin = await gele(E(10) + DISSOUT + DISSOUT_MS + 50, m => [lettres(m), m.$('#phn').textContent])
    expect(fin).toEqual([Array(9).fill(0), '« ANTON »'])
  })

  it('effets atténués : un seul fondu, toutes les lettres ensemble', async () => {
    const vu = await gele(E(10) + DISSOUT + 150, lettres, { reducedMotion: true })
    expect(new Set(vu).size).toBe(1)
    expect(vu[0]).toBeGreaterThan(0.2)
    expect(vu[0]).toBeLessThan(0.8)
  })
})

describe.each(PORTS)('E11-E12 : le matin (%s)', port => {
  it('le verre du cadre attrape le soleil une fois (le reflet le traverse en 800 ms) ; jamais en effets atténués', async () => {
    for (const reducedMotion of [false, true]) {
      const dedans = []
      await suivre(E(11, port) + 2000, E(13, port), 20, (m, t) => {
        const x = fonction(m.$('#epi-eclat i'), 'translateX', -999)
        if (x > -100 && x < 100) dedans.push(t)
      }, { port, reducedMotion })
      if (reducedMotion) expect(dedans).toEqual([])
      else {
        expect(dedans.length).toBeGreaterThan(10)
        expect(dedans[0]).toBeGreaterThanOrEqual(E(11, port) + ECLAT)
        expect(dedans.at(-1)).toBeLessThanOrEqual(E(11, port) + ECLAT + ECLAT_MS)
      }
    }
  })

  it('les longues ombres du matin paraissent avec le soleil, après que le cadre est posé', async () => {
    const m = await monter({ params: { port } })
    await vi.advanceTimersByTimeAsync(E(11, port))
    const ombres = m.$('#epi-ombres')
    expect(getComputedStyle(ombres).opacity).toBe('0')
    await vi.advanceTimersByTimeAsync(700)
    expect(getComputedStyle(ombres).opacity).toBe('1')
    expect(getComputedStyle(ombres).transition).toMatch(/opacity 4\.5s 1\.2s/)
    m.handle.cancel()
  })

  it('les carreaux de lumière dérivent de 0,8 cqw (svg.lit entier, K.anim) ; immobiles en effets atténués', async () => {
    const derive = m => Math.hypot(...translation(m.$('#povB .lit')))
    expect(await gele(E(11, port) + DERIVE - 100, derive, { port })).toBe(0)
    expect(await gele(E(11, port) + DERIVE + DERIVE_MS / 2, derive, { port })).toBeCloseTo(0.4, 2)
    expect(await gele(E(11, port) + DERIVE + DERIVE_MS + 50, derive, { port })).toBeCloseTo(0.8, 2)
    expect(await gele(E(11, port) + DERIVE + DERIVE_MS / 2, derive, { port, reducedMotion: true })).toBe(0)
  })
})

describe('coût : ce qui ne se voit pas ne tourne pas', () => {
  it('la poussière du matin ne tourne qu\'au soleil (avant, son plan est invisible)', async () => {
    const m = await monter()
    await vi.advanceTimersByTimeAsync(5000)
    const grains = m.$$('#dust i')
    expect(grains.length).toBe(26)
    expect(new Set(grains.map(g => getComputedStyle(g).animationPlayState))).toEqual(new Set(['paused']))
    await vi.advanceTimersByTimeAsync(E(11) + 600 - 5000)
    expect(new Set(grains.map(g => getComputedStyle(g).animationPlayState))).toEqual(new Set(['running']))
    m.handle.cancel()
  })

  // Ce que K.anim fait bouger, ou fondre longtemps, est un calque à part (will-change) : sinon chaque image repeint
  // son plan, souvent sous une ombre portée (coupures, cadre) ou dans le liège en 3D. Mesuré en C9 (cine-perf à ×4) :
  // sans eux, des images de 200 à 300 ms pendant le ciel qui se réchauffe, le chariot, les vibrations et le reflet.
  it('ce qui bouge ou fond longtemps est un calque à part (will-change), hors des svg qu\'il repeindrait', async () => {
    const m = await monter({ params: { port: 'enfermes' } })
    const CALQUES = { '#epi-kb': 'transform', '#epi-lueur i': 'transform', '#epi-annot': 'transform', '#epi-char': 'transform',
      '#epi-eclat i': 'transform', '#povB .lit': 'transform', '#epi-ombres': 'opacity', '#epi-chaud': 'opacity', '#phx': null }
    const manquants = []
    for (const [sel, prop] of Object.entries(CALQUES)) {
      if (!prop) continue
      const e = m.$(sel)
      if (!e || !(getComputedStyle(e).willChange || '').includes(prop)) manquants.push(sel)
    }
    for (const g of m.$$('#fQ > svg.mouil')) if (!(getComputedStyle(g).willChange || '').includes('opacity')) manquants.push('#fQ > svg.mouil')
    expect(m.$$('#fQ > svg.mouil').length).toBe(2)
    // le ciel réchauffé est un calque HTML sur la photo, pas un élément de son svg
    expect(m.$('#epi-chaud').namespaceURI).toBe('http://www.w3.org/1999/xhtml')
    expect(manquants).toEqual([])
    m.handle.cancel()
  })
})
