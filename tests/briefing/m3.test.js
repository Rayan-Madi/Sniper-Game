import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { playCinematic, registerScene } from '../../src/briefing/index.js'
import { RACINE, KITS, TIRET_CADRATIN, lireScene, lireCss, animationsDe } from './analyse-scenes.js'

// M3, cinématiques v2 (spec §3.4, « M3 » ; plan, tâche C12), T1 à T5 : le panorama en trois plans (ville ; eau ; quai,
// grues et conteneurs), poussés chacun à son facteur, le plan du quai aux facteurs de la v1 pour que FRET et 2 CIBLES
// restent calés (un seul facteur en atténué) ; une troisième pluie ; les gouttes sur l'objectif ; la Kalina à quai ; le
// projecteur au sodium fixe ; le quai mouillé ; les ronds de pluie (tirés par K.graine, pas par le générateur partagé
// de M3:607) ; trois portiques au lieu de quatre (D6 = A). Caméras A et B : parasites à l'allumage, macroblocs que la
// barre de l'amélioration recouvre, gouttes réfractées, files de points sur les flèches du flux, cadran de 21 h à
// minuit, traits du registre tracés à la main, « 0 ERREUR » entouré. Les horodatages des caméras ne défilent pas.
// Même durée, mêmes répliques, mêmes repères : tests/briefing/montage.test.js (G1 à G3).
// Scène jouée telle que le jeu la charge (src/briefing/scenes/m3.js, générée depuis la maquette), sous faux minuteurs,
// avec la feuille du kit du jeu posée sous son id (sous Vitest, l'import kit.css?raw de src/briefing/index.js est vide) ;
// les instants sont comptés depuis le montage, comme dans tests/briefing/references/chronologie-v1.json.

const FAKE = { toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date', 'performance'] }
const flush = async () => { for (let i = 0; i < 10; i++) await Promise.resolve() }
beforeEach(() => { vi.useFakeTimers(FAKE); document.body.innerHTML = '<div id="briefing-root" hidden></div>' })
afterEach(() => { vi.useRealTimers(); document.body.innerHTML = ''; document.head.innerHTML = '' })

// Débuts des temps de la v1 (champ temps de la chronologie)
const [, PORT, VOSKO, COSTUME, MIRA, , , , , TITRE] = [0, 900, 4662, 9912, 15100, 20412, 25848, 31780, 35790, 41514]

async function monter(options = {}, id = 'm3') {
  const kit = document.createElement('style'); kit.id = 'k-kit-css'; kit.textContent = KITS[0].css
  document.head.appendChild(kit)
  const handle = await playCinematic(id, options)
  const root = document.getElementById('briefing-root')
  return { handle, root, $: sel => root.querySelector(sel), $$: sel => [...root.querySelectorAll(sel)] }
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

// Feuille de la scène, lue en règles : dernière valeur déclarée d'une propriété pour un sélecteur.
const scene = lireScene('m3')
const { regles, keyframes } = lireCss(scene.css)
const declaree = (selecteur, propriete) => {
  const r = regles.filter(x => x.selecteurs.includes(selecteur)).flatMap(x => x.declarations).filter(([p]) => p === propriete)
  expect(r.length, `${selecteur} { ${propriete} } absente`).toBeGreaterThan(0)
  return r.at(-1)[1]
}
// « transform 3.35s cubic-bezier(.45,0,.55,1) » → { duree (ms), courbe }
const transitionDe = valeur => {
  const p = String(valeur).split(/,(?![^(]*\))/).map(x => x.trim()).find(x => x.startsWith('transform'))
  expect(p, `transition de transform dans « ${valeur} »`).toBeDefined()
  const t = p.match(/\s(\d*\.?\d+)(ms|s)\b/)
  return { duree: +t[1] * (t[2] === 's' ? 1000 : 1), courbe: p.replace(/^transform\s+\d*\.?\d+m?s\s*/, '').trim() }
}
const echelle = el => { const t = getComputedStyle(el).transform, m = t.match(/^scale\(([\d.]+)\)$/); return m ? +m[1] : t }
// animation que jsdom calcule pour un élément (le raccourci `animation` tel qu'écrit, sinon animation-name), ou null
const animee = el => {
  const cs = getComputedStyle(el)
  const l = cs.animation ? animationsDe([['animation', cs.animation]]) : animationsDe([['animation-name', cs.animationName || 'none']])
  return l && l.length ? l[0].nom : null
}
const translate = el => { const m = (el.getAttribute('transform') || '').match(/translate\(\s*(-?[\d.]+)[\s,]+(-?[\d.]+)\s*\)/); return [+m[1], +m[2]] }
const nombres = d => [...String(d).matchAll(/-?(?:\d+(?:\.\d+)?|\.\d+)/g)].map(x => +x[0])
const pct = v => { const m = String(v).match(/^(-?[\d.]+)%$/); expect(m, `pourcentage attendu : « ${v} »`).toBeTruthy(); return +m[1] }

// Repères du panorama (svg de viewBox 940 × 413 sur 94 × 41,3 cqw : 10 unités par cqw), posé à (3 ; 4,8) cqw, poussé
// autour de 59,5 % 69,7 % de sa boîte : (559,3 ; 287,861) unités.
const ORIGINE = [940 * 0.595, 413 * 0.697]
const VISTA = [3, 4.8]
// position dans la scène (cqw) d'un point (unités du svg) d'un plan à l'échelle e
const ecran = ([x, y], e) => [VISTA[0] + (ORIGINE[0] + (x - ORIGINE[0]) * e) / 10, VISTA[1] + (ORIGINE[1] + (y - ORIGINE[1]) * e) / 10]
// v1 au gel de 4 000 ms : plongée finie, échelle 2,7 ; FRET à (487 ; 264,5), 2 CIBLES à (559 ; 288)
const FRET_V1 = ecran([487, 264.5], 2.7), CIBLES_V1 = ecran([559, 288], 2.7)

// Empreintes des tirages de la v1 (générateur partagé, graine 11), relevées sur d384b76 : la ville (43 rectangles,
// silhouettes et fenêtres) et l'eau (112 : reflets des lampadaires, traînées, vagues). Une empreinte égale dit que
// rien n'a déplacé un tirage : les ajouts de C12 ne tirent que par K.graine.
// Le plan du port (T9), tiré ensuite par le même générateur (81 éléments : cour, bittes, vagues), le dit aussi.
const VILLE_V1 = { n: 43, empreinte: '4abb0824dee1bdf9' }
const EAU_V1 = { n: 112, empreinte: '52ad9f52a7c691a6' }
const PLAN_V1 = { n: 81, empreinte: 'cd2b79e0bc3e9b77' }
const attributs = (els, noms) => els.map(e => e.localName + ':' + noms.map(a => e.getAttribute(a) ?? '').join(',')).join(';')
const hache = texte => createHash('sha256').update(texte).digest('hex').slice(0, 16)
const empreinte = els => ({ n: els.length, empreinte: hache(attributs(els, ['x', 'y', 'width', 'height', 'd', 'opacity'])) })
const empreintePlan = els => ({ n: els.length, empreinte: hache(attributs(els, ['x', 'y', 'width', 'height', 'd', 'cx', 'cy'])) })
const ville = p => [...p.querySelectorAll('g[fill="#071022"] rect'), ...p.querySelectorAll('rect[fill="#ffb35a"]')]
const eau = p => [...p.querySelectorAll('rect[fill="url(#m3refl)"], rect[fill="#ff9a40"]'), ...p.querySelectorAll('g[stroke="rgba(108,200,255,.13)"] path')]

describe('M3, le panorama en trois plans (T1 et T2)', () => {
  it('trois plans de même viewBox, dans l\'ordre de peinture : la ville, l\'eau, puis le quai qui porte FRET et 2 CIBLES', async () => {
    const lu = await lireGele(2000, m => m.$$('#port > svg').map(s => [s.id, s.getAttribute('viewBox'), s.classList.contains('m3-plan'),
      !!s.querySelector('#fret'), !!s.querySelector('#tgt')]))
    expect(lu).toEqual([
      ['m3-ville', '0 0 940 413', true, false, false],
      ['m3-eau', '0 0 940 413', true, false, false],
      ['m3-quai', '0 0 940 413', true, true, true],
    ])
  })

  it('les tirages de la v1 sont les mêmes, chacun dans son plan : la ville au fond, reflets et vagues sur l\'eau ; le plan du port (T9) aussi', async () => {
    const lu = await lireGele(2000, m => {
      expect(m.$('#m3-ville'), 'plan de la ville').not.toBeNull()
      return { ville: empreinte(ville(m.$('#m3-ville'))), eau: empreinte(eau(m.$('#m3-eau'))), quai: ville(m.$('#m3-quai')).length + eau(m.$('#m3-quai')).length,
        plan: empreintePlan(m.$$('#m3yard rect, #m3boll circle, #m3waves path')) }
    })
    expect(lu).toEqual({ ville: VILLE_V1, eau: EAU_V1, quai: 0, plan: PLAN_V1 })
  })

  it('poussée en parallaxe : ville ×1,03, quai ×1,08 (v1), eau ×1,10 ; plongée : 2,575, 2,7 (v1) et 2,75', async () => {
    const plans = m => ['#m3-ville', '#m3-eau', '#m3-quai', '#m3-ronds'].map(s => { expect(m.$(s), s).not.toBeNull(); return echelle(m.$(s)) })
    expect(await lireGele(2000, plans)).toEqual([1.03, 1.1, 1.08, 1.1])
    expect(await lireGele(4000, plans)).toEqual([2.575, 2.75, 2.7, 2.75])
  })

  it('FRET et 2 CIBLES restent où la v1 les pose au gel de 4 000 ms (à 0,1 cqw près)', async () => {
    const lu = await lireGele(4000, m => {
      const svg = m.$('#fret').ownerSVGElement
      expect(svg, 'FRET et 2 CIBLES dans le même plan').toBe(m.$('#tgt').ownerSVGElement)
      expect(getComputedStyle(svg).transformOrigin).toBe('59.5% 69.7%')
      const e = echelle(svg)
      return { fret: ecran(translate(m.$('#fret').parentElement), e), cibles: ecran(translate(m.$('#tgt').parentElement), e) }
    })
    for (const [lu_, v1] of [[lu.fret, FRET_V1], [lu.cibles, CIBLES_V1]]) {
      expect(Math.abs(lu_[0] - v1[0])).toBeLessThanOrEqual(0.1)
      expect(Math.abs(lu_[1] - v1[1])).toBeLessThanOrEqual(0.1)
    }
  })

  it('la poussée suit une courbe nommée et finit quand la plongée part (v1 : 7 s linéaire) ; la plongée prend son élan', () => {
    const poussee = transitionDe(declaree('.m3 .vista.push svg', 'transition'))
    expect(poussee.duree).toBe(3350)                                    // de 550 à 3 900 ms
    expect(poussee.courbe).not.toMatch(/linear/)
    const plongee = transitionDe(declaree('.m3 .vista.zoom svg', 'transition'))
    const [, y1] = nombres(plongee.courbe.match(/cubic-bezier\(([^)]*)\)/)?.[1] ?? '')
    expect(y1, 'cubic-bezier dont le premier point recule (anticipation)').toBeLessThan(0)
    for (const plan of ['.m3-ville', '.m3-eau']) {
      expect(transitionDe(declaree(`.m3 .vista.push ${plan}`, 'transition'))).toEqual(poussee)
      expect(transitionDe(declaree(`.m3 .vista.zoom ${plan}`, 'transition'))).toEqual(plongee)
    }
  })

  it('en atténué, un seul facteur pour les trois plans (1,08 puis 2,7), aux transitions de la v1', async () => {
    const plans = m => ['#m3-ville', '#m3-eau', '#m3-quai', '#m3-ronds'].map(s => { expect(m.$(s), s).not.toBeNull(); return echelle(m.$(s)) })
    expect(await lireGele(2000, plans, true)).toEqual([1.08, 1.08, 1.08, 1.08])
    expect(await lireGele(4000, plans, true)).toEqual([2.7, 2.7, 2.7, 2.7])
    expect(transitionDe(declaree('.m3.k-reduced .vista.push .m3-plan', 'transition'))).toEqual({ duree: 7000, courbe: 'linear' })
    expect(transitionDe(declaree('.m3.k-reduced .vista.zoom .m3-plan', 'transition'))).toEqual({ duree: 800, courbe: 'cubic-bezier(.7,0,.2,1)' })
  })

  it('trois portiques au panorama (témoin : quatre dans la v1, M3:624 ; décision D6 = A)', async () => {
    const lu = await lireGele(2000, m => [m.$$('#port path.draw').length, m.$$('#port circle.blinkr').length])
    expect(lu).toEqual([3, 3])
  })

  it('la Kalina à quai, à droite des deux cibles : proue sombre et hublots, dans le plan du quai, reflets sur l\'eau', async () => {
    const lu = await lireGele(2000, m => {
      const k = m.$('#m3-kalina')
      expect(k, 'la Kalina').not.toBeNull()
      const coque = k.querySelector('.m3-coque'), hublots = [...k.querySelectorAll('circle')]
      return {
        plan: k.ownerSVGElement.id, gauche: Math.min(...nombres(coque.getAttribute('d')).filter((_, i) => i % 2 === 0)),
        coque: coque.getAttribute('fill'), hublots: hublots.length, allumes: hublots.filter(h => h.getAttribute('fill') === '#f2b36b').length,
        reflets: m.$$('#m3-eau .m3-reflet-hublot').length,
      }
    })
    expect(lu.plan).toBe('m3-quai')
    expect(lu.gauche).toBeGreaterThan(700)                              // 2 CIBLES finit à 574
    expect(lu.coque).toBe('#070d18')
    expect(lu.hublots).toBeGreaterThanOrEqual(8)
    expect(lu.allumes).toBeGreaterThanOrEqual(2)
    expect(lu.allumes).toBeLessThan(lu.hublots)
    expect(lu.reflets).toBe(lu.allumes)
  })

  it('projecteur au sodium fixe et quai mouillé, dans le plan du quai, à la lumière de la ville (ambre #f2b36b)', async () => {
    const lu = await lireGele(2000, m => {
      const sodium = m.$('#m3-sodium'), mouille = m.$('#m3-mouille')
      expect(sodium, 'projecteur').not.toBeNull()
      expect(mouille, 'quai mouillé').not.toBeNull()
      const tous = [sodium, ...sodium.querySelectorAll('*'), mouille, ...mouille.querySelectorAll('*')]
      const reflets = [...mouille.querySelectorAll('rect')]
      return {
        plans: [sodium.ownerSVGElement.id, mouille.ownerSVGElement.id],
        ambre: tous.some(e => e.getAttribute('fill') === '#f2b36b' || e.getAttribute('stop-color') === '#f2b36b'),
        animes: tous.filter(animee).length, classes: tous.filter(e => e.getAttribute('class')).length,
        reflets: reflets.length, surLeQuai: reflets.every(r => +r.getAttribute('y') >= 268 && +r.getAttribute('y') + +r.getAttribute('height') <= 300),
      }
    })
    expect(lu).toEqual({ plans: ['m3-quai', 'm3-quai'], ambre: true, animes: 0, classes: 0, reflets: lu.reflets, surLeQuai: true })
    expect(lu.reflets).toBeGreaterThanOrEqual(10)
  })

  it('troisième pluie, la plus proche : plus rapide que les deux de la v1, en transform, arrêtée en atténué', async () => {
    const anim = declaree('.m3 .rain .m3-p3', 'animation')
    expect(anim).toMatch(/\bm3-rainC\b/)
    expect(anim).toMatch(/\binfinite\b/)
    const kf = keyframes.find(k => k.nom === 'm3-rainC')
    expect(kf, '@keyframes m3-rainC').toBeDefined()
    expect([...new Set(kf.etapes.flatMap(e => e.declarations.map(([p]) => p)))]).toEqual(['transform'])
    const chute = Math.abs(nombres(kf.etapes[0].declarations[0][1])[1])      // cqw par tour
    const duree = +anim.match(/(\d*\.?\d+)s/)[1]
    expect(chute / duree).toBeGreaterThan(33 / 0.42)                        // m3-rainA, la plus rapide de la v1
    expect(await lireGele(2000, m => [m.$('#m3-pluie3')?.parentElement?.id, animee(m.$('#m3-pluie3'))])).toEqual(['rain', 'm3-rainC'])
    expect(await lireGele(2000, m => animee(m.$('#m3-pluie3')), true)).toBe(null)
  })

  it('ronds de pluie sur l\'eau : tirés par K.graine (mêmes places à chaque montage), sous le quai, arrêtés à la sortie du panorama et en atténué', async () => {
    const places = m => m.$$('#m3-ronds i').map(i => [i.style.left, i.style.top].join(' '))
    const a = await lireGele(2000, m => ({ places: places(m), animes: m.$$('#m3-ronds i').map(animee) }))
    const b = await lireGele(2000, places)
    expect(a.places.length).toBeGreaterThanOrEqual(8)
    expect(b).toEqual(a.places)
    expect(new Set(a.places).size).toBe(a.places.length)
    for (const p of a.places) expect(pct(p.split(' ')[1])).toBeGreaterThan(100 * 300 / 413)   // sous la ligne du quai
    expect(a.animes.every(n => n === 'm3-rond')).toBe(true)
    expect(await lireGele(VOSKO + 600, m => m.$$('#m3-ronds i').map(animee).filter(Boolean))).toEqual([])
    expect(await lireGele(2000, m => m.$$('#m3-ronds i').map(animee).filter(Boolean), true)).toEqual([])
  })

  it('gouttes sur l\'objectif : hors des plans qui bougent, loin de FRET et des deux cibles', async () => {
    const lu = await lireGele(4000, m => {
      const g = m.$('#m3-gouttes')
      expect(g, 'gouttes').not.toBeNull()
      return { plan: g.closest('.m3-plan') === null && getComputedStyle(g).transform === 'none',
        places: m.$$('#m3-gouttes i').map(i => [pct(i.style.left), pct(i.style.top)]) }
    })
    expect(lu.plan).toBe(true)
    expect(lu.places.length).toBeGreaterThanOrEqual(5)
    // FRET et 2 CIBLES, en % de la boîte du panorama, poussés (2 000 ms) puis plongés (4 000 ms)
    const cibles = [1.08, 2.7].flatMap(e => [[487, 264.5], [559, 288]].map(p => { const [x, y] = ecran(p, e); return [(x - VISTA[0]) / 0.94, (y - VISTA[1]) / 0.413] }))
    for (const g of lu.places) for (const c of cibles) expect(Math.hypot(g[0] - c[0], g[1] - c[1])).toBeGreaterThan(9)
  })
})

describe('M3, les caméras A et B (T3 à T5)', () => {
  it('parasites à l\'allumage de chaque caméra, effacés en 420 ms ; rien en effets atténués', async () => {
    const op = (s, m) => { const e = m.$(s); expect(e, s).not.toBeNull(); return +(e.style.opacity || getComputedStyle(e).opacity) }
    expect(await lireGele(VOSKO + 250, m => op('#m3-parA', m))).toBeGreaterThan(0.15)       // 100 ms après camA
    expect(await lireGele(VOSKO + 700, m => op('#m3-parA', m))).toBe(0)
    expect(await lireGele(MIRA + 300, m => op('#m3-parB', m))).toBeGreaterThan(0.15)        // 100 ms après camB
    expect(await lireGele(MIRA + 800, m => op('#m3-parB', m))).toBe(0)
    expect(await lireGele(VOSKO + 250, m => op('#m3-parA', m), true)).toBe(0)
  })

  it('macroblocs dans l\'image pixelisée, sous l\'image nette que la barre de l\'amélioration descend', async () => {
    const lu = await lireGele(VOSKO + 1000, m => ['A', 'B'].map(s => {
      const mb = m.$(`#m3-mb${s}`)
      expect(mb, `#m3-mb${s}`).not.toBeNull()
      return { dansLaBasse: mb.parentElement === m.$(`#cam${s} img.lo`).parentElement,
        sousLaNette: !!(mb.compareDocumentPosition(m.$(`#cam${s} .hw`)) & Node.DOCUMENT_POSITION_FOLLOWING),
        blocs: mb.querySelectorAll('i').length, places: [...mb.querySelectorAll('i')].map(i => i.getAttribute('style')).join(';') }
    }))
    for (const c of lu) { expect(c.dansLaBasse).toBe(true); expect(c.sousLaNette).toBe(true); expect(c.blocs).toBeGreaterThanOrEqual(12) }
    expect(lu[0].places).not.toBe(lu[1].places)
    expect(await lireGele(VOSKO + 1000, m => [...m.$('#m3-mbA').querySelectorAll('i')].map(i => i.getAttribute('style')).join(';'))).toBe(lu[0].places)
  })

  it('gouttes réfractées sur le boîtier des deux caméras, teintées avec l\'image (après l\'image nette, avant la teinte)', async () => {
    const lu = await lireGele(VOSKO + 1000, m => ['A', 'B'].map(s => {
      const gr = m.$(`#m3-gr${s}`)
      expect(gr, `#m3-gr${s}`).not.toBeNull()
      const kids = [...m.$(`#cam${s}`).children]
      return { ordre: kids.indexOf(m.$(`#cam${s} > .hw`)) < kids.indexOf(gr) && kids.indexOf(gr) < kids.indexOf(m.$(`#cam${s} > .tn`)), gouttes: gr.querySelectorAll('i').length }
    }))
    for (const c of lu) { expect(c.ordre).toBe(true); expect(c.gouttes).toBeGreaterThanOrEqual(3) }
  })

  it('files de points sur les flèches du flux : elles avancent tant que la fiche est là ; arrêtées en atténué', async () => {
    const points = m => m.$$('#fA .fr .ar .m3-flux i').map(animee)
    expect(await lireGele(VOSKO + 4300, points)).toEqual(['m3-flux', 'm3-flux'])
    expect(await lireGele(MIRA + 900, points)).toEqual([null, null])
    expect(await lireGele(VOSKO + 4300, points, true)).toEqual([null, null])
    const kf = keyframes.find(k => k.nom === 'm3-flux')
    expect([...new Set(kf.etapes.flatMap(e => e.declarations.map(([p]) => p)))]).toEqual(['transform'])
    expect(declaree('.m3 .fiche:not(.out) .fr.on .m3-flux i', 'animation')).not.toMatch(/linear/)
  })

  it('cadran de 21 h à minuit : l\'aiguille saute avec chaque coup d\'horloge (45 min), en atténué aussi', async () => {
    const angle = m => { const a = m.$('#m3-aiguille'); expect(a, 'aiguille').not.toBeNull(); return +a.getAttribute('transform').match(/rotate\((-?[\d.]+)/)[1] }
    const dansLaRoutine = await lireGele(COSTUME + 2600, m => m.$('#m3-cadran')?.closest('#rtA') !== null)
    expect(dansLaRoutine).toBe(true)
    expect(await lireGele(COSTUME + 2600, angle)).toBe(-90)            // 21 h, avant le deuxième coup (2 800)
    expect(await lireGele(COSTUME + 3100, angle)).toBeCloseTo(-67.5, 5)  // 21 h 45
    expect(await lireGele(COSTUME + 3450, angle)).toBeCloseTo(-45, 5)    // 22 h 30
    expect(await lireGele(COSTUME + 4250, angle)).toBe(0)              // minuit, au dernier coup (4 000)
    expect(await lireGele(COSTUME + 3100, angle, true)).toBeCloseTo(-67.5, 5)
  })

  it('cadran : en plein saut, l\'aiguille passe un peu l\'heure d\'arrivée vers minuit, puis s\'y pose ; d\'un saut en atténué', async () => {
    const angle = m => +m.$('#m3-aiguille').getAttribute('transform').match(/rotate\((-?[\d.]+)/)[1]
    // à mi-saut (100 ms sur 200, 0,875 de la courbe 'sortie') : au-delà de l'heure d'arrivée, d'un léger dépassement
    // (1,9° au plus) ; sans lui, l'aiguille serait encore en deçà (-70,3° au premier saut, -2,8° au dernier)
    const premier = await lireGele(COSTUME + 2900, angle)                // de 21 h (-90) à 21 h 45 (-67,5)
    expect(premier).toBeGreaterThan(-67.5 + 1)
    expect(premier).toBeLessThan(-67.5 + 3)
    const dernier = await lireGele(COSTUME + 4100, angle)                // de 23 h 15 (-22,5) à minuit (0)
    expect(dernier).toBeGreaterThan(1)
    expect(dernier).toBeLessThan(3)
    // posée à l'heure juste une fois le saut fini (les essais du cadran ci-dessus), et d'emblée en atténué
    expect(await lireGele(COSTUME + 2900, angle, true)).toBeCloseTo(-67.5, 5)
    expect(await lireGele(COSTUME + 4100, angle, true)).toBe(0)
  })

  it('traits du registre tracés à la main : courbes, mêmes à chaque montage, chacun se trace quand il tombe', async () => {
    const traits = m => m.$$('#tally .tk').map(t => ({ d: t.getAttribute('d'), l: t.getAttribute('pathLength'), o: getComputedStyle(t).strokeDashoffset }))
    const avant = await lireGele(MIRA + 1800, traits)
    const pendant = await lireGele(MIRA + 2400, traits)                  // traits 0 à 6 tombés (1 900 + i × 80)
    expect(avant.length).toBe(14)
    expect(avant.every(t => /Q/.test(t.d) && t.l === '1')).toBe(true)
    expect(pendant.map(t => t.d)).toEqual(avant.map(t => t.d))
    expect(avant.map(t => t.o)).toEqual(Array(14).fill('1'))
    expect(pendant.map(t => t.o)).toEqual([...Array(7).fill('0'), ...Array(7).fill('1')])
  })

  it('« 0 ERREUR » entouré à la main, une fois écrit (3 750 ms de T5)', async () => {
    const trait = m => { const p = m.$('#rge #m3-cerc path'); expect(p, 'cercle').not.toBeNull(); return [p.getAttribute('pathLength'), getComputedStyle(p).strokeDashoffset] }
    expect(await lireGele(MIRA + 3700, trait)).toEqual(['1', '1'])
    expect(await lireGele(MIRA + 4100, trait)).toEqual(['1', '0'])
    expect(await lireGele(MIRA + 4100, m => m.$('#rge').textContent)).toBe('· 0 ERREUR')
    // tracé en 320 ms sur une courbe nommée, 180 ms après que « 0 ERREUR » paraît (le gel saute à la fin des transitions)
    expect(declaree('.m3 .reg .rgn b.on .m3-cerc path', 'transition')).toBe('stroke-dashoffset .32s cubic-bezier(.4,0,.2,1) .18s')
  })

  it('ce qui ne se voit plus ne tourne plus : voyants du panorama sorti, défilement et REC d\'une caméra sortie', async () => {
    expect(await lireGele(VOSKO + 1300, m => [...m.$$('#port .blinkr'), m.$('#port .vt b')].map(animee).filter(Boolean))).toEqual([])
    expect(await lireGele(MIRA + 900, m => [animee(m.$('#camA .roll')), animee(m.$('#camA .rec')), animee(m.$('#camB .roll')), animee(m.$('#camB .rec'))]))
      .toEqual([null, null, 'm3-roll', 'k-blink'])
  })

  it('les horodatages des caméras et du panorama ne défilent pas (23:52, 23:54, DIRECT · 23:41:07)', async () => {
    const heures = m => [m.$('#port .vt').textContent, m.$('#camA .hud.tl').textContent, m.$('#camB .hud.tl').textContent]
    const v1 = ['● DIRECT · 23:41:07', '● CAM 4 · 23:52', '● CAM 4-B · 23:54']
    for (const t of [2000, VOSKO + 3000, MIRA + 2000, MIRA + 5000]) expect(await lireGele(t, heures)).toEqual(v1)
  })
})

describe('M3, la scène', () => {
  it('ids neufs préfixés m3-', () => {
    const ids = [...scene.html.matchAll(/\bid="([^"]+)"/g)].map(x => x[1])
    const neufs = ids.filter(id => !/^(st|scene|chans|ch[1-5]|port|m3sky|m3lamp|m3refl|m3port|fret|tgt|pc[AB]2?|cam[AB]|zf[AB]|fx[AB]|co[AB][12]|lb[AB][12]|lk[AB]|id[AB]|st[AB]|zx[AB]|f[AB]|nm[AB]|al[AB]|frA[12]|rtA|s[AB]|regB|tally|rgn|rge|d[AB]|dl|tac|m3tc|tv[VMDRA]|tq[123]|mx|stk|tru|mk|fst|plan|m3pc2?|m3waves|m3yard|m3boll|zone|pv|pm|sight|pdist|poste|b[12]|det|db[12]|dlk|lockmk|rc|rstamp|ord|or[123]|pz|tch|elev|ecab|eh|ed|rain|radio|sub|title)$/.test(id))
    expect(neufs.length).toBeGreaterThan(0)
    expect(neufs.filter(id => !id.startsWith('m3-'))).toEqual([])
  })

  it('« rejouer » remet le cadran à 21 h et efface les parasites', async () => {
    const m = await monter()
    await vi.advanceTimersByTimeAsync(TITRE + 300)
    expect(m.$('#m3-aiguille').getAttribute('transform')).toMatch(/rotate\(0\b/)
    m.$('#k-replay').click(); await flush()
    expect(m.$('#m3-aiguille').getAttribute('transform')).toMatch(/rotate\(-90\b/)
    expect(m.$('#m3-parA').style.opacity).toBe('')
    m.handle.cancel()
  })

  it('la maquette n\'a plus de tiret cadratin (titre de l\'onglet, commentaires)', () => {
    const maquette = readFileSync(join(RACINE, 'docs/superpowers/maquettes/cinematiques/briefing-m3.html'), 'utf8')
    expect(maquette.includes(TIRET_CADRATIN)).toBe(false)
    expect(maquette).toMatch(/<title>Briefing M3 · Le passeur<\/title>/)
  })

  it('la scène part sans erreur et finit (registerScene, montage complet)', async () => {
    const mod = await import('../../src/briefing/scenes/m3.js')
    let fini = false
    registerScene('m3:fin', async () => mod)
    const m = await monter({ onDone: () => { fini = true } }, 'm3:fin')
    await vi.advanceTimersByTimeAsync(TITRE + 3000); await flush()
    expect(m.handle.kit.errors).toEqual([])
    expect(fini).toBe(true)
    m.handle.cancel()
  })
})
