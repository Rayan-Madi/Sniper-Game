import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { playCinematic, registerScene } from '../../src/briefing/index.js'
import { RACINE, KITS, TIRET_CADRATIN, lireScene, lireCss, animationsDe, contraste, sur } from './analyse-scenes.js'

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
const [, PORT, VOSKO, COSTUME, MIRA, DUO, CONTENEUR, GRUE, CHOIX, TITRE] = [0, 900, 4662, 9912, 15100, 20412, 25848, 31780, 35790, 41514]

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
    expect(await lireGele(MIRA + 3700, trait)).toEqual(['1', '1.01'])   // repos des tracés en bout rond : dans l'intervalle (reprise de C13)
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

// C13 (spec §3.4, « M3 », T6 à T10 ; plan, tâche C13) : l'onde du premier tir et le téléphone de Mira (le duo) ; la
// caméra thermique aux 14 taches, le listing et son barré ondulé (le conteneur) ; la coupe à l'échelle, l'arc de la
// balle, « ZÉRO 155 m » et la navette des deux cibles (la grue) ; le cadenas, les 14 traits, la pluie qui redouble (le
// choix) ; le reflet du titre et les feux des grues dans le noir (le titre).
const cqw = v => { const m = String(v).match(/^(-?[\d.]+)cqw$/); expect(m, `cqw attendu : « ${v} »`).toBeTruthy(); return +m[1] }
const offsetDe = el => +(el.style.strokeDashoffset !== '' ? el.style.strokeDashoffset : getComputedStyle(el).strokeDashoffset)
const opaciteDe = el => +(el.style.opacity !== '' ? el.style.opacity : getComputedStyle(el).opacity)
const echelleSvg = g => +((g.getAttribute('transform') || '').match(/scale\(\s*([\d.e-]+)/)?.[1] ?? NaN)
const rgba = v => {
  const s = String(v).trim(), h = s.match(/^#([0-9a-f]{6})$/i)
  if (h) return [0, 2, 4].map(i => parseInt(h[1].slice(i, i + 2), 16)).concat(1)
  const m = s.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)$/)
  expect(m, `couleur attendue : « ${v} »`).toBeTruthy()
  return [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]]
}

describe('M3, le duo et le conteneur (T6 et T7)', () => {
  const TIR1 = DUO + 2900
  // front de l'onde : groupe posé en translate(cabine) scale(s), arcs tracés au rayon de Mira (s = 1 : chez elle)
  const onde = m => {
    const g = m.$('#m3-front')
    expect(g, 'front de l\'onde').not.toBeNull()
    const [ox, oy] = translate(g), R = Math.hypot(...nombres(g.querySelector('path').getAttribute('d')).slice(0, 2))
    const [mx, my] = translate(m.$('#tvM').parentElement)
    return { r: echelleSvg(g) * R, d: Math.hypot(mx - ox, my - oy), o: opaciteDe(g), cabine: [ox, oy] }
  }

  it('T6 : au TIR 1, un front part de la cabine de la grue et atteint Mira 450 ± 20 ms plus tard (155 m à 343 m/s), à vitesse constante', async () => {
    expect((await lireGele(TIR1 - 100, onde)).o).toBe(0)
    const mi = await lireGele(TIR1 + 225, onde)
    expect(mi.o).toBeGreaterThan(0.9)
    expect(mi.r / mi.d).toBeGreaterThan(0.45)
    expect(mi.r / mi.d).toBeLessThan(0.55)
    const juste = await lireGele(TIR1 + 430, onde), apres = await lireGele(TIR1 + 470, onde)
    expect(juste.r).toBeLessThan(juste.d)
    expect(apres.r).toBeGreaterThanOrEqual(apres.d)
    // la cabine de la grue, dessinée à gauche de Vosko, au-dessus du quai de la tactique
    const cab = await lireGele(TIR1 + 225, m => {
      const c = m.$('#m3-cabine')
      expect(c, 'cabine de la grue').not.toBeNull()
      return [+c.getAttribute('x') + +c.getAttribute('width') / 2, +c.getAttribute('y') + +c.getAttribute('height') / 2, translate(m.$('#tvV').parentElement)[0]]
    })
    expect(mi.cabine[0]).toBeCloseTo(cab[0], 1)
    expect(mi.cabine[1]).toBeCloseTo(cab[1], 1)
    expect(cab[0]).toBeLessThan(cab[2] - 60)
  })

  it('T6 : cote « 0,45 s » de la grue à Mira, tracée avec le front, posée quand il arrive ; téléphone allumé dans la main de Mira à l\'alerte', async () => {
    const cote = m => {
      const c = m.$('#m3-cote45'), l = m.$('#m3-cote45l')
      expect(c, 'cote').not.toBeNull()
      return { on: c.classList.contains('on'), texte: c.textContent.trim(), trace: offsetDe(l), x: nombres(l.getAttribute('d')).filter((_, i) => i % 2 === 0) }
    }
    const a = await lireGele(TIR1 + 225, cote), b = await lireGele(TIR1 + 500, cote)
    expect(a.on).toBe(false)
    expect(a.trace).toBeGreaterThan(0.4)
    expect(a.trace).toBeLessThan(0.6)
    expect([b.on, b.trace, b.texte]).toEqual([true, 0, '0,45 s'])
    const bouts = await lireGele(TIR1 + 500, m => [onde(m).cabine[0], translate(m.$('#tvM').parentElement)[0]])
    expect(Math.min(...b.x)).toBeCloseTo(bouts[0], 1)
    expect(Math.max(...b.x)).toBeCloseTo(bouts[1], 1)
    const tel = m => {
      const t = m.$('#m3-tel')
      expect(t, 'téléphone').not.toBeNull()
      const r = t.querySelector('rect')
      return { on: t.classList.contains('on'), ecran: !!t.querySelector('[fill="#9db8ff"]'),
        centre: [+r.getAttribute('x') + +r.getAttribute('width') / 2, +r.getAttribute('y') + +r.getAttribute('height') / 2] }
    }
    expect((await lireGele(DUO + 3500, tel)).on).toBe(false)
    const t = await lireGele(DUO + 3700, tel)
    expect([t.on, t.ecran]).toEqual([true, true])
    expect(Math.hypot(t.centre[0] - 290, t.centre[1] - 76)).toBeLessThan(32)  // Mira, translate(290 76)
  })

  it('T6 en atténué : pas de front qui court ; la cote « 0,45 s » posée quand même', async () => {
    expect(await lireGele(TIR1 + 225, m => onde(m).o, true)).toBe(0)
    expect(await lireGele(TIR1 + 600, m => [m.$('#m3-cote45').classList.contains('on'), offsetDe(m.$('#m3-cote45l'))], true)).toEqual([true, 0])
  })

  // Reprise de C13 (21 décembre 2026) : le front était tracé en vector-effect: non-scaling-stroke, son épaisseur comptée
  // en pixels de l'écran (2,2 px quelle que soit la largeur du jeu : sur un écran de 2 560 px, moitié moins épais que
  // l'anneau de TIR 1 à côté de lui, tracé en unités du svg). Il est mis à l'échelle par son groupe : son épaisseur le
  // compense, en unités du svg (1,7 pour le front, 0,17 cqw ; 2,2 px à 1 280 px, comme avant).
  it('T6 : le trait du front garde son épaisseur à l\'échelle du svg tout au long de sa course (jamais en pixels de l\'écran)', async () => {
    expect(regles.filter(r => new Map(r.declarations).has('vector-effect')).map(r => r.selecteurs.join(', '))).toEqual([])
    const traits = m => { const g = m.$('#m3-front'), s = echelleSvg(g); return [...g.querySelectorAll('path')].map(p => +p.getAttribute('stroke-width') * s) }
    const a = await lireGele(TIR1 + 150, traits), b = await lireGele(TIR1 + 430, traits)
    expect(a.length).toBe(3)
    a.forEach((w, i) => expect(w).toBeCloseTo(b[i], 1))                    // au tiers de la course comme chez Mira
    expect(b[0]).toBeGreaterThan(1.5); expect(b[0]).toBeLessThan(1.9)      // le front
    expect(b[1]).toBeLessThan(b[0]); expect(b[2]).toBeLessThan(b[1])       // ses deux traînes, plus fines
  })

  it('ALERTE ne clignote plus une fois la tactique sortie (ce qui ne se voit plus ne tourne plus)', async () => {
    expect(await lireGele(DUO + 4000, m => animee(m.$('#tvA .blinkr')))).toBe('k-blink')
    expect(await lireGele(CONTENEUR + 1000, m => animee(m.$('#tvA .blinkr')))).toBe(null)
  })

  const taches = m => m.$$('#m3-therm .m3-tache')
  it('★ T7 : caméra thermique, 14 taches qui s\'allument de 2 300 à 3 450 ms (gel à 29 400 : toutes ; à 28 100 : aucune ; témoin : absentes)', async () => {
    const allumees = m => { const t = taches(m); expect(t.length).toBe(14); return t.filter(x => x.classList.contains('on')).length }
    expect(await lireGele(28100, allumees)).toBe(0)
    expect(await lireGele(CONTENEUR + 2875, allumees)).toBe(7)            // 2 300 + i × 1 150 / 13 : i de 0 à 6
    expect(await lireGele(29400, allumees)).toBe(14)
    expect(await lireGele(29400, m => taches(m).map(t => +getComputedStyle(t).opacity))).toEqual(Array(14).fill(1))
  })

  it('★ T7 : dans la zone libre (78 à 97 cqw, 27 à 45 cqw), à droite du listing, étiquetée « CAM 4 · THERMIQUE », allumée après le listing', async () => {
    const [l, t, w, h] = ['left', 'top', 'width', 'height'].map(p => cqw(declaree('.m3 .m3-therm', p)))
    expect(l).toBeGreaterThanOrEqual(78.3)                                 // le listing, penché de 1,2°, finit vers 78,15 cqw
    expect(l + w).toBeLessThanOrEqual(97)
    expect(t).toBeGreaterThanOrEqual(27)
    expect(t + h).toBeLessThanOrEqual(45)
    expect(await lireGele(29400, m => [m.$('#m3-therm .m3-thh')?.textContent, m.$('#m3-therm').classList.contains('on')])).toEqual(['CAM 4 · THERMIQUE', true])
    expect(await lireGele(CONTENEUR + 1500, m => m.$('#m3-therm').classList.contains('on'))).toBe(false)
  })

  it('★ T7 : taches rondes, jamais des silhouettes, aux mêmes places à chaque montage ; le contour du conteneur tracé avant la première', async () => {
    expect(declaree('.m3 .m3-tache', 'border-radius')).toBe('50%')
    expect(declaree('.m3 .m3-tache', 'width')).toBe(declaree('.m3 .m3-tache', 'height'))
    const places = m => taches(m).map(t => [pct(t.style.left), pct(t.style.top)])
    const a = await lireGele(29400, places), b = await lireGele(29400, places)
    expect(b).toEqual(a)
    expect(new Set(a.map(String)).size).toBe(14)
    for (const [x, y] of a) {
      expect(x).toBeGreaterThanOrEqual(5); expect(x).toBeLessThanOrEqual(95)
      expect(y).toBeGreaterThanOrEqual(10); expect(y).toBeLessThanOrEqual(90)
    }
    const contour = m => { const c = m.$('#m3-thl'); expect(c, 'contour du conteneur').not.toBeNull(); return offsetDe(c) }
    expect(await lireGele(CONTENEUR + 1900, contour)).toBe(1)
    expect(await lireGele(CONTENEUR + 2300, contour)).toBe(0)
    // ordre : le contour fini à 2 250 ms (1 950 + 300), aucune tache allumée avant, la première à 2 300 ms (lue à 2 310 : le gel tombe avant un repère de son instant exact)
    const allumees = m => taches(m).filter(t => t.classList.contains('on')).length
    expect(await lireGele(CONTENEUR + 2250, m => [offsetDe(m.$('#m3-thl')), allumees(m)])).toEqual([0, 0])
    expect(await lireGele(CONTENEUR + 2310, allumees)).toBe(1)
  })

  it('★ T7 : la chaleur pulse tant que la caméra est là ; aucune pulsation en atténué ; la caméra sort avec le plan de la grue', async () => {
    const groupes = m => m.$$('#m3-therm .m3-tg').map(animee)
    // rien ne pulse sous la caméra fermée : ni au plan du port (déjà à 47 animations en cours, le plafond), ni avant
    // qu'elle s'ouvre (1 700 ms du conteneur)
    expect(await lireGele(4000, groupes)).toEqual([null, null])
    expect(await lireGele(CONTENEUR + 1000, groupes)).toEqual([null, null])
    expect(await lireGele(CONTENEUR + 3600, groupes)).toEqual(['m3-chaleur', 'm3-chaleur'])
    expect(await lireGele(CONTENEUR + 3600, groupes, true)).toEqual([null, null])
    expect(await lireGele(GRUE + 600, m => [m.$('#m3-therm').classList.contains('out'), ...groupes(m)])).toEqual([true, null, null])
    const kf = keyframes.find(k => k.nom === 'm3-chaleur')
    expect(kf, '@keyframes m3-chaleur').toBeDefined()
    expect([...new Set(kf.etapes.flatMap(e => e.declarations.map(([p]) => p)))]).toEqual(['opacity'])
  })

  it('★ T7 : la caméra s\'allume dans ses parasites (420 ms), comme A et B ; rien en atténué', async () => {
    const op = m => { const e = m.$('#m3-parT'); expect(e, '#m3-parT').not.toBeNull(); return +(e.style.opacity || getComputedStyle(e).opacity) }
    expect(await lireGele(CONTENEUR + 1800, op)).toBeGreaterThan(0.15)
    expect(await lireGele(CONTENEUR + 2200, op)).toBe(0)
    expect(await lireGele(CONTENEUR + 1800, op, true)).toBe(0)
  })

  it('barré ondulé : PIÈCES DÉTACHÉES barré d\'une vague tracée à la main, à l\'encre du fixeur, au repère de la v1 (2 500 ms)', async () => {
    const barre = m => { const p = m.$('#stk path'); expect(p, 'tracé du barré').not.toBeNull(); return { d: p.getAttribute('d'), trace: +getComputedStyle(p).strokeDashoffset } }
    const a = await lireGele(CONTENEUR + 2400, barre), b = await lireGele(CONTENEUR + 2950, barre)
    expect([a.trace, b.trace]).toEqual([1.01, 0])   // repos des tracés en bout rond : dans l'intervalle
    expect(declaree('.m3 .mx .stk path', 'stroke')).toBe('#e04848')
    expect(b.d).toMatch(/[QCST]/)
    const ys = nombres(b.d).filter((_, i) => i % 2 === 1), pas = ys.slice(1).map((y, i) => Math.sign(y - ys[i])).filter(Boolean)
    expect(pas.slice(1).filter((s, i) => s !== pas[i]).length, 'creux et bosses').toBeGreaterThanOrEqual(4)
  })

  it('listing réel : le papier du manifeste prend ses fibres (--k-papier) par-dessus les bandes de la v1, et sa pliure perforée', async () => {
    const fond = declaree('.m3 .mx', 'background')
    expect(fond).toMatch(/var\(--k-papier\)/)
    expect(fond).toMatch(/#cfe2c6/)                                         // bandes vertes de la v1, gardées
    expect(await lireGele(29400, m => m.$('#mx #m3-perfo') !== null)).toBe(true)
  })
})

describe('M3, la grue, le choix et le titre (T8 à T10)', () => {
  // la visée de la coupe ; dans la v1, le tracé en pointillés de M3:582 (témoin : 38°)
  const visee = m => m.$('#m3-visee') || m.$('#elev svg path[stroke="#6cc8ff"]')
  const pente = d => { const [x0, y0, x1, y1] = nombres(d); return Math.atan2(y1 - y0, x1 - x0) * 180 / Math.PI }

  it('T8 : coupe à l\'échelle, la visée descend de 15 ± 1° (41 m sur 155 m ; témoin : 38°, M3:582), de la cabine à Vosko', async () => {
    const lu = await lireGele(GRUE + 3900, m => {
      const v = visee(m), cab = m.$('#ecab rect'), corps = m.$('#m3-cvosko rect')
      return { d: v.getAttribute('d'), cab: [+cab.getAttribute('x') + +cab.getAttribute('width') / 2, +cab.getAttribute('y') + +cab.getAttribute('height') / 2],
        corps: corps && ['x', 'y', 'width', 'height'].map(a => +corps.getAttribute(a)) }
    })
    const a = pente(lu.d)
    expect(a).toBeGreaterThanOrEqual(14)
    expect(a).toBeLessThanOrEqual(16)
    const [x0, y0, x1, y1] = nombres(lu.d)
    expect(Math.abs((y1 - y0) / (x1 - x0) - 41 / 155)).toBeLessThan(0.005)
    expect(x0).toBeCloseTo(lu.cab[0], 1)
    expect(y0).toBeCloseTo(lu.cab[1], 1)
    expect(lu.corps, 'Vosko dans la coupe').not.toBeNull()
    const [cx, cy, cw, ch] = lu.corps
    expect(x1).toBeGreaterThanOrEqual(cx); expect(x1).toBeLessThanOrEqual(cx + cw)
    expect(y1).toBeGreaterThanOrEqual(cy); expect(y1).toBeLessThanOrEqual(cy + ch)
    // échelle uniforme : le svg de la coupe garde le rapport de son viewBox (245 × 150)
    expect(cqw(declaree('.m3 .elev svg', 'width')) / 245).toBeCloseTo(cqw(declaree('.m3 .elev svg', 'height')) / 150, 4)
  })

  it('T8 : la visée se trace et finit avec celle du plan, puis « 15° » à la cabine, l\'arc de la balle, « ZÉRO 155 m »', async () => {
    const lit = m => ({ visee: offsetDe(visee(m)), angle: !!m.$('#m3-angle')?.classList.contains('on'), balle: offsetDe(m.$('#m3-balle')), zero: !!m.$('#m3-zero')?.classList.contains('on') })
    expect(await lireGele(GRUE + 2500, lit)).toEqual({ visee: 1, angle: false, balle: 1, zero: false })
    expect(await lireGele(GRUE + 3150, lit)).toEqual({ visee: 0, angle: true, balle: 1, zero: false })
    expect(await lireGele(GRUE + 3900, lit)).toEqual({ visee: 0, angle: true, balle: 0, zero: true })
    const lu = await lireGele(GRUE + 3900, m => ({ v: visee(m).getAttribute('d'), b: m.$('#m3-balle').getAttribute('d'), textes: [m.$('#m3-angle').textContent.trim(), m.$('#m3-zero').textContent.trim()] }))
    expect(lu.textes).toEqual(['15°', 'ZÉRO 155 m'])
    expect(lu.b).toMatch(/Q/)
    const [vx0, vy0, vx1, vy1] = nombres(lu.v), b = nombres(lu.b)
    expect(b.slice(0, 2)).toEqual([vx0, vy0])
    expect(b.slice(-2)).toEqual([vx1, vy1])
    // la balle monte au-dessus de la visée puis retombe dessus à la cible (zéro à 155 m) ; son arc se lit à la taille
    // du jeu : point de contrôle à 12 unités au moins de la visée, soit une flèche de 6 (7 px à 1 280 px). Reprise de
    // C13 : à 7,2 unités (flèche de 3,6), l'arc et la visée se confondaient en un trait double à la capture.
    const [qx, qy] = b.slice(2, 4)
    expect(qy).toBeLessThan(vy0 + (qx - vx0) * (vy1 - vy0) / (vx1 - vx0) - 12)
  })

  it('T8 : navette de Vosko et Mira sur le plan, au conteneur et retour, en arc, Mira un temps derrière ; revenus avant le choix ; immobiles en atténué', async () => {
    const places = m => { const v = m.$('#m3-nav-v'), mi = m.$('#m3-nav-m'); expect(v, 'navette de Vosko').not.toBeNull(); expect(mi, 'navette de Mira').not.toBeNull(); return [translate(v), translate(mi)] }
    const HV = [600, 254], HM = [632, 270], loin = (p, h) => Math.hypot(p[0] - h[0], p[1] - h[1])
    const [v0, m0] = await lireGele(GRUE + 1600, places)
    expect(loin(v0, HV)).toBeGreaterThan(10)
    expect(loin(m0, HM)).toBeLessThan(loin(v0, HV) / 2)                  // Mira part après lui
    const [v1, m1] = await lireGele(GRUE + 2000, places)
    expect(loin(v1, HV)).toBeGreaterThan(40)
    expect(loin(m1, HM)).toBeGreaterThan(20)
    // en arc : à mi-chemin, Vosko n'est pas sur la droite qui joint son départ à son arrivée
    const va = (await lireGele(GRUE + 1700, places))[0], vd = v1
    const ecart = Math.abs((vd[0] - HV[0]) * (va[1] - HV[1]) - (vd[1] - HV[1]) * (va[0] - HV[0])) / loin(vd, HV)
    expect(ecart).toBeGreaterThan(2)
    expect(await lireGele(GRUE + 3100, places)).toEqual([HV, HM])
    expect(await lireGele(CHOIX + 100, places)).toEqual([HV, HM])
    expect(await lireGele(GRUE + 2000, places, true)).toEqual([HV, HM])
  })

  it('T9 : le cadenas dessiné, tracé avec « LE CADENAS », brille une fois ; pas d\'éclat en atténué', async () => {
    const cad = m => {
      const c = m.$('#m3-cadenas'), e = m.$('#m3-eclat')
      expect(c, 'cadenas').not.toBeNull()
      return { on: c.classList.contains('on'), trace: m.$$('#m3-cadenas path').map(offsetDe), eclat: opaciteDe(e), anime: animee(e) }
    }
    const a = await lireGele(CHOIX + 1500, cad)
    expect(a.on).toBe(false)
    expect(a.trace.every(x => x === 1.01), 'cadenas à tracer (règle .m3-cadenas path, repos des tracés en bout rond)').toBe(true)
    const b = await lireGele(CHOIX + 2150, cad)
    expect(b.on).toBe(true)
    expect(b.trace.length).toBeGreaterThan(0)
    expect(b.trace.every(x => x === 0)).toBe(true)
    expect(b.eclat).toBeGreaterThan(0.5)
    expect(await lireGele(CHOIX + 2900, m => [cad(m).eclat, cad(m).anime])).toEqual([0, null])
    expect((await lireGele(CHOIX + 2150, cad, true)).eclat).toBe(0)
  })

  it('T9 : les 14 traits du registre de Mira, à 10 %, sur le conteneur du détail', async () => {
    const lu = await lireGele(CHOIX + 3000, m => {
      const g = m.$('#m3-traits')
      expect(g, 'traits').not.toBeNull()
      return { dans: g.closest('#det') !== null, d: m.$$('#m3-traits path').map(p => p.getAttribute('d')), registre: m.$$('#tally .tk').map(p => p.getAttribute('d')),
        on: g.classList.contains('on'), op: +getComputedStyle(g).opacity, pose: [...translate(g), echelleSvg(g)] }
    })
    expect(lu.d).toEqual(lu.registre)
    expect([lu.dans, lu.on]).toEqual([true, true])
    expect(lu.op).toBeCloseTo(0.1, 5)
    const [tx, ty, s] = lu.pose                                             // dans le conteneur rouge du détail (246 à 330, 140 à 166)
    expect(tx).toBeGreaterThanOrEqual(246); expect(tx + 190 * s).toBeLessThanOrEqual(330)
    expect(ty).toBeGreaterThanOrEqual(140); expect(ty + 32 * s).toBeLessThanOrEqual(166)
  })

  it('T9 : la pluie redouble sur « C\'est toi qui vois » (4 000 ms du choix), en atténué aussi', async () => {
    const pluie = m => [m.$('#rain').classList.contains('fort'), +getComputedStyle(m.$('#rain')).opacity, +getComputedStyle(m.$('#m3-pluie3')).opacity]
    const [f0, o0, p0] = await lireGele(CHOIX + 3900, pluie)
    expect([f0, o0]).toEqual([false, 0.55])
    const [f1, o1, p1] = await lireGele(CHOIX + 4200, pluie)
    expect([f1, o1]).toEqual([true, 1])
    expect(p1).toBeGreaterThanOrEqual(2 * p0 - 1e-9)
    expect((await lireGele(CHOIX + 4200, pluie, true)).slice(0, 2)).toEqual([true, 1])
  })

  it('T10 : reflet du titre dans l\'eau, « LE PORT » renversé sous le titre, qui se pose ; posé d\'emblée en atténué', async () => {
    const reflet = m => {
      const r = m.$('#m3-reflet')
      expect(r, 'reflet').not.toBeNull()
      return { dans: r.parentElement === m.$('#title .t2'), texte: r.textContent, cache: r.getAttribute('aria-hidden'), t: r.style.transform || getComputedStyle(r).transform }
    }
    const a = await lireGele(TITRE + 900, reflet), b = await lireGele(TITRE + 2500, reflet)
    expect([b.dans, b.texte, b.cache, b.t]).toEqual([true, 'LE PORT', 'true', 'scaleY(-1)'])
    expect(a.t).toMatch(/scaleY\(-1\)/)
    expect(a.t).not.toBe('scaleY(-1)')
    expect((await lireGele(TITRE + 900, reflet, true)).t).toBe('scaleY(-1)')
  })

  it('T10 : feux des grues 300 ms dans le noir, au-dessus du noir du kit, aux places des trois portiques du panorama', async () => {
    const feux = m => { const f = m.$('#m3-feux'); expect(f, 'feux').not.toBeNull(); return f.classList.contains('on') }
    expect(await lireGele(TITRE + 2250, feux)).toBe(false)
    expect(await lireGele(TITRE + 2500, m => [feux(m), m.$('#k-black').classList.contains('on')])).toEqual([true, true])
    expect(await lireGele(TITRE + 2690, feux)).toBe(false)
    const lu = await lireGele(TITRE + 2500, m => ({
      parent: m.$('#m3-feux').parentElement.id, horsScene: m.$('#m3-feux').closest('#scene') === null,
      feux: m.$$('#m3-feux i').map(i => [cqw(i.style.left), cqw(i.style.top)]),
      portiques: m.$$('#port circle.blinkr').map(c => [3 + +c.getAttribute('cx') / 10, 4.8 + +c.getAttribute('cy') / 10]),
    }))
    expect([lu.parent, lu.horsScene]).toEqual(['st', true])
    expect(+declaree('.m3 .m3-feux', 'z-index')).toBeGreaterThan(30)       // #k-black : 30
    expect(lu.feux.length).toBe(3)
    lu.feux.forEach((f, i) => { expect(f[0]).toBeCloseTo(lu.portiques[i][0], 2); expect(f[1]).toBeCloseTo(lu.portiques[i][1], 2) })
  })
})

// Étiquettes neuves (audit de design, CIN-6 ; spec §3.3) : 4,5:1 au moins sur leur fond ; sous 1,3 cqw, sans l'ombre
// rouge et cyan de .scene. Fonds nommés, opaques : la tactique et la coupe (rgba(10,12,18,.95) sur le fond de la
// scène), la caméra thermique.
describe('M3, contraste des étiquettes neuves (T6 à T8)', () => {
  const FOND = [6, 7, 11], PANNEAU = sur([10, 12, 18, 0.95], FOND)
  it('4,5:1 au moins', () => {
    const cas = [
      ['.m3 .m3-thh', 'color', rgba(declaree('.m3 .m3-therm', 'background-color'))],
      ['.m3 .tac .m3-et', 'fill', PANNEAU],
      ['.m3 .elev .m3-et', 'fill', PANNEAU],
    ]
    const ecarts = cas.map(([sel, prop, fond]) => [sel, contraste(rgba(declaree(sel, prop)), fond.slice(0, 3))]).filter(([, r]) => r < 4.5).map(([s, r]) => `${s} : ${r.toFixed(2)}:1`)
    expect(ecarts).toEqual([])
  })
  it('sous 1,3 cqw, text-shadow: none', () => {
    expect(cqw(declaree('.m3 .m3-thh', 'font-size'))).toBeLessThan(1.3)
    expect(declaree('.m3 .m3-thh', 'text-shadow')).toBe('none')
    expect(declaree('.m3 .m3-et', 'text-shadow')).toBe('none')
  })
})

describe('M3, la scène', () => {
  // Vu aux captures de C13 : un chemin tracé par stroke-dasharray (pathLength 1) en vector-effect: non-scaling-stroke,
  // Chrome y pose les tirets à l'échelle de l'écran et la longueur à celle du svg ; dans le viewBox étiré du barré, la
  // vague se montrait à moitié avant son heure, puis restait à moitié (le cercle de « 0 ERREUR » de C12, même règle,
  // perdait sa fin au-delà de 1 280 px). Les tracés vont donc à l'échelle du svg, dans un viewBox aux proportions de
  // leur boîte (mesurées dans Chrome à 1 280 px, shots/c13/mesure : barré 204,3 × 14,7 px, cercle 135,7 × 35,4 px,
  // 1 cqw = 12,8 px), l'épaisseur en unités du svg : 0,26 et 0,2 cqw à l'écran.
  it('tracés à l\'échelle du svg : aucun chemin à tirets en non-scaling-stroke ; barré et cercle de « 0 ERREUR » aux proportions de leur boîte, à leur épaisseur', async () => {
    const fautifs = regles.filter(r => {
      const d = new Map(r.declarations)
      return /non-scaling-stroke/.test(d.get('vector-effect') || '') && d.has('stroke-dasharray')
    }).map(r => r.selecteurs.join(', '))
    expect(fautifs).toEqual([])
    const m = await monter()
    try {
      const cas = [['#stk svg', 204.3, 14.7, 0.26], ['#m3-cerc', 135.7, 35.4, 0.2]]
      for (const [sel, w, h, epaisseur] of cas) {
        const svg = m.$(sel), [, , vw, vh] = svg.getAttribute('viewBox').trim().split(/[\s,]+/).map(Number)
        expect(Math.abs((vw / vh) / (w / h) - 1), `${sel} : viewBox ${vw} × ${vh} pour une boîte ${w} × ${h}`).toBeLessThan(0.05)
        const sw = +svg.querySelector('path').getAttribute('stroke-width')
        expect(sw * (w / 12.8) / vw, `${sel} : épaisseur à l'écran (cqw)`).toBeCloseTo(epaisseur, 1)
      }
    } finally { m.handle.cancel() }
  })

  // Vu aux mêmes captures : en bout rond, un tracé de tirets 1 (pathLength 1) décalé de 1 laisse un point rouge au bout du
  // chemin avant son heure (un tiret de longueur nulle y commence, et son bout rond se dessine) : l'intervalle doit
  // dépasser la longueur du chemin. Vu aux captures de la reprise de C13 (7 décembre 2026) : avec des tirets « 1 1.01 »
  // décalés de 1 tout juste, il reste un point pâle au départ du chemin à 1 280 px (pas à 1 920 px : l'arrondi décide
  // si le tiret qui finit là garde une longueur). Le décalage de repos tombe donc dans l'intervalle, à distance de ses
  // deux bords : plus grand que le tiret (rien au départ), et le chemin fini avant le tiret suivant (rien au bout).
  it('tracés en bout rond : aucun point avant leur heure, ni au départ ni au bout du chemin (décalage de repos dans l\'intervalle des tirets, à distance de ses bords)', () => {
    const MARGE = 0.005
    const ronds = regles.filter(r => {
      const d = new Map(r.declarations)
      return d.get('stroke-linecap') === 'round' && d.has('stroke-dasharray')
    })
    expect(ronds.map(r => r.selecteurs.join(', ')).sort()).toEqual(['.m3 .m3-cadenas path', '.m3 .m3-cerc path', '.m3 .mx .stk path'])
    const fautifs = ronds.filter(r => {
      const d = new Map(r.declarations)
      const [tiret, intervalle = tiret] = d.get('stroke-dasharray').split(/[\s,]+/).map(Number)
      const repos = +d.get('stroke-dashoffset')
      return !(tiret >= 1 && repos >= tiret + MARGE && repos + 1 <= tiret + intervalle - MARGE)
    }).map(r => { const d = new Map(r.declarations); return `${r.selecteurs.join(', ')} { stroke-dasharray: ${d.get('stroke-dasharray')}; stroke-dashoffset: ${d.get('stroke-dashoffset')} }` })
    expect(fautifs).toEqual([])
  })

  it('« rejouer » remet la caméra thermique, le front, la cote, le reflet et la pluie à leur départ ; la navette, prise en chemin, à sa place', async () => {
    const m = await monter()
    await vi.advanceTimersByTimeAsync(TITRE + 900)
    expect(m.$('#rain').classList.contains('fort')).toBe(true)
    m.$('#k-replay').click(); await flush()
    expect(m.$('#rain').classList.contains('fort')).toBe(false)
    expect(m.$$('#m3-therm .m3-tache.on').length).toBe(0)
    expect(m.$('#m3-front').style.opacity).toBe('0')
    expect(offsetDe(m.$('#m3-cote45l'))).toBe(1)
    expect(m.$('#m3-reflet').style.transform).toBe('')
    m.handle.cancel()
    const n = await monter()
    await vi.advanceTimersByTimeAsync(GRUE + 2000)
    expect(translate(n.$('#m3-nav-v'))).not.toEqual([600, 254])
    n.$('#k-replay').click(); await flush()
    expect([translate(n.$('#m3-nav-v')), translate(n.$('#m3-nav-m'))]).toEqual([[600, 254], [632, 270]])
    n.handle.cancel()
  })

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
