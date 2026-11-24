import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { createHash } from 'node:crypto'
import { playCinematic } from '../../src/briefing/index.js'
import { lireScene, lireCss, contraste, sur, KITS } from './analyse-scenes.js'

// Prologue A, cinématiques v2 (spec §3.4, « Prologue A » ; plan, tâche C6) : la photo sous le pouce (★), l'horodatage
// de caméscope qui roule de trois semaines, les rigoles sur la vitre, la porte entrebâillée du 14 mars, le tube qui
// s'éteint et la date qui reste. Même durée, mêmes répliques, mêmes repères : tests/briefing/montage.test.js (G1 à G3).
// Scène jouée telle que le jeu la charge (src/briefing/scenes/prologue-a.js, générée depuis la maquette), sous faux
// minuteurs ; les instants sont comptés depuis le montage, comme dans tests/briefing/references/chronologie-v1.json.

const FAKE = { toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date', 'performance'] }
const flush = async () => { for (let i = 0; i < 10; i++) await Promise.resolve() }
beforeEach(() => { vi.useFakeTimers(FAKE); document.body.innerHTML = '<div id="briefing-root" hidden></div>' })
afterEach(() => { vi.useRealTimers(); document.body.innerHTML = ''; document.head.innerHTML = '' })

// Débuts des temps de la v1 (champ temps de la chronologie) ; APPEL TERMINÉ : repère de 520 ms d'A3 (9 596 ms).
const A2 = 2600, A3 = 9076, A4 = 13002, A5 = 19672, FIN = 21272, APPEL_TERMINE = A3 + 520
// Choix de la maquette, lus ici comme dans la scène : le roulement de l'horodatage dure 180 ms dès le glitch d'A4, fini
// avant que le carton ne se tape (relecture de C6 : une seule chose à regarder) ; la porte s'ouvre en 4 s à partir de
// 1 500 ms d'A4 (après le carton tapé) ; le tube s'éteint en 350 ms au noir du kit (800 ms d'A5), la date reste 600 ms
// à partir de 900 ms.
const ROULEMENT = 180, PORTE = A4 + 1500, OUVERTURE = 4000, TUBE = A5 + 800, EXTINCTION = 350, REMANENCE = A5 + 900

async function monter(options = {}) {
  const handle = await playCinematic('prologue-a', options)
  const root = document.getElementById('briefing-root')
  return { handle, root, t0: performance.now(), $: sel => root.querySelector(sel) }
}
// valeur d'une fonction de transform posée en ligne par un dessin de K.anim (scaleX, scaleY…), 0 si absente
const echelle = (el, fn) => { const m = (el.style.transform || '').match(new RegExp(fn + '\\(([-\\d.e]+)\\)')); return m ? +m[1] : 0 }

describe('★ A3 : la photo sous le pouce', () => {
  it('1,4 s après APPEL TERMINÉ, l\'écran passe en veille sur la photo de famille, l\'heure en grand, avant la fin d\'A3', async () => {
    const m = await monter()
    const vus = {}
    const obs = new MutationObserver(() => {
      const t = Math.round(performance.now() - m.t0), ph = m.$('#ph1'), win = m.$('#sWin')
      if (!ph) return
      if (vus.end === undefined && ph.classList.contains('end')) vus.end = t
      if (vus.veille === undefined && ph.classList.contains('veille')) vus.veille = t
      if (vus.a4 === undefined && win.classList.contains('out')) vus.a4 = t
    })
    obs.observe(m.root, { subtree: true, attributes: true, attributeFilter: ['class'] })
    await vi.advanceTimersByTimeAsync(A4 + 500); await flush()
    obs.disconnect()
    expect(m.handle.kit.errors).toEqual([])
    expect(Math.abs(vus.end - APPEL_TERMINE), `APPEL TERMINÉ vu à ${vus.end} ms`).toBeLessThanOrEqual(2)
    expect(vus.veille, 'l\'écran ne passe jamais en veille').toBeDefined()
    expect(Math.abs(vus.veille - vus.end - 1400), `veille à ${vus.veille} ms`).toBeLessThanOrEqual(2)
    expect(vus.veille).toBeLessThan(vus.a4)
    // l'écran de veille : la photo de famille (le symbole du rebord de fenêtre) et 23:12, visibles en veille seulement
    const veille = m.$('#ph1 .p-lock')
    expect(veille.querySelector('use').getAttribute('href')).toBe('#pro-fam')
    expect(veille.textContent.trim()).toBe('23:12')
    expect(getComputedStyle(veille).opacity).toBe('1')
    m.handle.cancel()
  })

  it('avant la veille, l\'écran d\'appel ne montre pas la photo', async () => {
    const m = await monter()
    await vi.advanceTimersByTimeAsync(APPEL_TERMINE + 1000)
    expect(m.$('#ph1').classList.contains('veille')).toBe(false)
    expect(getComputedStyle(m.$('#ph1 .p-lock')).opacity).toBe('0')
    m.handle.cancel()
  })
})

describe('horodatage de caméscope (A1 à A5)', () => {
  // texte et allumage de l'horodatage dans une capture gelée à `freeze` ms
  const gele = async (freeze, reducedMotion = false) => {
    const m = await monter({ freeze, reducedMotion })
    await vi.advanceTimersByTimeAsync(freeze + 500)
    expect(m.handle.kit.frozen).toBe(true)
    expect(m.handle.kit.errors).toEqual([])
    const ts = m.$('#pro-ts'), lu = ts && { texte: ts.textContent, allume: ts.classList.contains('on') }
    m.handle.cancel()
    return lu
  }
  // « JJ MM AA HH:MM » → minutes (temps universel, aucun fuseau)
  const enMinutes = texte => {
    const m = texte.match(/^(\d\d) (\d\d) (\d\d) (\d\d):(\d\d)$/)
    expect(m, `horodatage illisible : « ${texte} »`).toBeTruthy()
    return Date.UTC(2000 + +m[3], +m[2] - 1, +m[1], +m[4], +m[5]) / 60000
  }
  const DEPART = Date.UTC(2026, 1, 21, 23, 12) / 60000, ARRIVEE = Date.UTC(2026, 2, 14, 21, 47) / 60000

  it('gelé à 15 000 ms : « 14 03 26 21:47 » ; en A1, A2 et A3 : « 21 02 26 23:12 »', async () => {
    expect(await gele(15000)).toEqual({ texte: '14 03 26 21:47', allume: true })
    for (const t of [2000, 6000, 11500]) expect(await gele(t), `à ${t} ms`).toEqual({ texte: '21 02 26 23:12', allume: true })
  })

  it('il roule au glitch d\'A4, minute par minute, sur la courbe douce (K.anim, exact au gel) : 0,156 du trajet au quart', async () => {
    // le repère à 0 ms d'A4 part 1 ms après le début du temps (faux minuteurs, comme dans la chronologie)
    const part = (enMinutes((await gele(A4 + 1 + ROULEMENT / 4)).texte) - DEPART) / (ARRIVEE - DEPART)
    expect(part).toBeGreaterThan(0.11)
    expect(part).toBeLessThan(0.2)
    expect((await gele(A4 + 1 + ROULEMENT + 20)).texte).toBe('14 03 26 21:47')
  })

  it('une seule chose à regarder : il a fini de rouler, sous le glitch, avant que le carton du 14 mars ne se tape', async () => {
    // relecture de C6 : roulement (0 à 600 ms) et frappe du carton (dès 200 ms) bougeaient ensemble
    const m = await monter()
    await vi.advanceTimersByTimeAsync(A4 - 50)
    // le carton garde « 21 FÉVR. · 23:12 » d'A1 jusqu'au glitch d'A4, qui le vide ; la frappe commence à sa première lettre
    const vu = { roule: null, vide: false, frappe: null }
    let avant = m.$('#pro-ts').textContent
    for (let t = A4 - 50; t <= A4 + 1000; t += 2) {
      await vi.advanceTimersByTimeAsync(2)
      const ts = m.$('#pro-ts').textContent, cd = m.$('#cd').textContent
      if (ts !== avant) { vu.roule = t + 2; avant = ts }
      if (!cd) vu.vide = true
      else if (vu.vide && vu.frappe === null) vu.frappe = t + 2
    }
    expect(m.handle.kit.errors).toEqual([])
    expect(avant).toBe('14 03 26 21:47')
    expect(vu.frappe, 'carton jamais tapé').not.toBeNull()
    expect(vu.roule, `dernier chiffre posé à ${vu.roule - A4} ms d'A4, première lettre du carton à ${vu.frappe - A4} ms`)
      .toBeLessThan(vu.frappe)
    m.handle.cancel()
  })

  it('effets atténués : bascule directe au glitch d\'A4, sans roulement', async () => {
    expect((await gele(A4 - 100, true)).texte).toBe('21 02 26 23:12')
    expect((await gele(A4 + 40, true)).texte).toBe('14 03 26 21:47')
  })
})

describe('A2 : rigoles sur la vitre', () => {
  const rigoles = m => [...m.root.querySelectorAll('#sWin .rg')]
  const empreinte = texte => createHash('sha256').update(texte).digest('hex').slice(0, 16)
  // La ville et son bokeh, tirés par la graine 7 de la v1 (générateur de la scène) : une graine neuve par élément neuf
  // (K.graine), pour qu'aucun ajout ne déplace leurs tirages. Empreinte relevée sur la v1 (87266d8).
  const VILLE_V1 = 'e8f5da85b1270801'

  it('6 à 8 gouttes et leur traînée, placées par leur propre graine : mêmes places d\'un montage à l\'autre', async () => {
    const places = []
    for (let i = 0; i < 2; i++) {
      const m = await monter()
      const r = rigoles(m)
      expect(r.length).toBeGreaterThanOrEqual(6)
      expect(r.length).toBeLessThanOrEqual(8)
      places.push(r.map(e => e.getAttribute('style')).join(' | '))
      m.handle.cancel()
    }
    expect(places[1]).toBe(places[0])
  })

  it('la ville et son bokeh gardent les tirages de la v1', async () => {
    const m = await monter()
    expect(empreinte(m.$('#citySvg').innerHTML + m.$('#bok').innerHTML)).toBe(VILLE_V1)
    m.handle.cancel()
  })

  it('elles glissent sans l\'option (pro-rg) ; avec, elles restent dans leur pose de repos (garde atténuée dynamique)', async () => {
    for (const reducedMotion of [false, true]) {
      const m = await monter({ reducedMotion })
      await vi.advanceTimersByTimeAsync(A2 + 1000)
      expect(m.$('#sWin').classList.contains('on')).toBe(true)
      const animations = rigoles(m).map(e => getComputedStyle(e).animation)
      expect(animations.length).toBeGreaterThan(0)
      if (reducedMotion) expect(animations.filter(a => /pro-rg/.test(a)), 'avec l\'option').toEqual([])
      else expect(animations.filter(a => !/pro-rg/.test(a)), 'sans l\'option').toEqual([])
      m.handle.cancel()
    }
  })
})

describe('A4 : la porte entrebâillée derrière le carton', () => {
  const fente = async (freeze, reducedMotion = false) => {
    const m = await monter({ freeze, reducedMotion })
    await vi.advanceTimersByTimeAsync(freeze + 500)
    const porte = m.$('#pro-porte'), pf = porte && porte.querySelector('.pf')
    const lu = pf && { ouverte: porte.classList.contains('on'), echelle: echelle(pf, 'scaleX'), opacite: +(pf.style.opacity || 1) }
    expect(m.handle.kit.errors).toEqual([])
    m.handle.cancel()
    return lu
  }

  it('s\'ouvre de 2 px à 1,2 cqw en 4 s (K.anim, exact au gel) : à mi-course, à mi-largeur ; fermée en A1', async () => {
    expect((await fente(2000)).ouverte).toBe(false)
    const debut = await fente(PORTE + 50), milieu = await fente(PORTE + 1 + OUVERTURE / 2), fin = await fente(PORTE + OUVERTURE + 100)
    expect(debut.ouverte).toBe(true)
    expect(debut.echelle).toBeLessThan(0.2)
    expect(milieu.echelle).toBeGreaterThan(0.5)
    expect(milieu.echelle).toBeLessThan(0.62)
    expect(fin.echelle).toBe(1)
  })

  it('effets atténués : un fondu, sans ouverture (entrebâillée d\'emblée)', async () => {
    const lu = await fente(PORTE + 100, true)
    expect(lu.echelle).toBe(1)
    expect(lu.opacite).toBeLessThan(1)
    expect((await fente(PORTE + 400, true)).opacite).toBe(1)
  })
})

describe('A5 : le tube s\'éteint, la date reste', () => {
  // Lecture d'A5 toutes les 10 ms : volets (scaleY), trait (opacité et scaleX), rémanence de la date (opacité).
  const extinction = async reducedMotion => {
    const m = await monter({ reducedMotion })
    await vi.advanceTimersByTimeAsync(A5)
    const lu = { premierVolet: null, voletsFermes: null, trait: [], rem: [] }
    for (let t = A5 + 10; t < FIN - 10; t += 10) {
      await vi.advanceTimersByTimeAsync(10)
      const tube = m.$('#pro-tube'), rem = m.$('#pro-rem')
      if (!tube) break
      const v = echelle(tube.querySelector('.vh'), 'scaleY'), tl = tube.querySelector('.tl')
      if (v > 0 && lu.premierVolet === null) lu.premierVolet = t
      if (v >= 1 && lu.voletsFermes === null) lu.voletsFermes = t
      if (+(tl.style.opacity || 0) > 0 && echelle(tl, 'scaleX') > 0) lu.trait.push([t, v])
      lu.rem.push([t, +(rem.style.opacity || 0), rem.textContent])
    }
    expect(m.handle.kit.errors).toEqual([])
    m.handle.cancel()
    return lu
  }

  it('au noir du kit, les volets se ferment, puis le trait se resserre et s\'éteint, en 350 ms', async () => {
    const lu = await extinction(false)
    expect(lu.premierVolet).toBeGreaterThanOrEqual(TUBE)
    expect(lu.premierVolet).toBeLessThanOrEqual(TUBE + 30)
    expect(lu.voletsFermes).not.toBeNull()
    expect(lu.trait.length, 'trait jamais vu').toBeGreaterThan(0)
    expect(lu.trait.filter(([, v]) => v < 0.85), 'trait vu avant que les volets ne soient presque fermés').toEqual([])
    expect(lu.trait.at(-1)[0]).toBeLessThanOrEqual(TUBE + EXTINCTION + 20)
  })

  it('effets atténués : les volets seuls, jamais le trait', async () => {
    const lu = await extinction(true)
    expect(lu.voletsFermes).not.toBeNull()
    expect(lu.trait).toEqual([])
  })

  it('la date reste 600 ms au-dessus du noir, puis s\'éteint la dernière, avec ou sans l\'option', async () => {
    for (const reducedMotion of [false, true]) {
      const lu = await extinction(reducedMotion)
      const vue = lu.rem.filter(([, o]) => o > 0)
      expect(vue.length, 'date jamais vue').toBeGreaterThan(0)
      expect(vue[0][0]).toBeGreaterThanOrEqual(REMANENCE)
      expect(vue.every(([, , texte]) => texte === '14 03 26 21:47')).toBe(true)
      expect(vue.at(-1)[0]).toBeGreaterThanOrEqual(REMANENCE + 500)
      expect(vue.at(-1)[0]).toBeLessThanOrEqual(REMANENCE + 600 + 20)
      expect(vue.at(-1)[0]).toBeGreaterThan(lu.voletsFermes)
    }
  })
})

// Feuille de la scène (et celle du kit du jeu), lues en règles et @keyframes par l'outil commun : dernière valeur
// déclarée d'une propriété pour un sélecteur.
const scene = lireScene('prologue-a')
const { regles, keyframes } = lireCss(scene.css)
const declaree = (selecteur, propriete, feuille = regles) => {
  const r = feuille.filter(x => x.selecteurs.includes(selecteur)).flatMap(x => x.declarations).filter(([p]) => p === propriete)
  expect(r.length, `${selecteur} { ${propriete} } absente`).toBeGreaterThan(0)
  return r.at(-1)[1]
}
// valeur numérique d'une longueur écrite dans l'unité attendue (« 8cqw », « .14em », « 50% »…)
const nombre = (valeur, unite) => {
  const m = String(valeur).match(new RegExp(`^(-?(?:\\d+\\.?\\d*|\\.\\d+))${unite}$`))
  expect(m, `« ${valeur} » : longueur en ${unite} attendue`).toBeTruthy()
  return +m[1]
}

// L'horodatage pendant les plans de la fenêtre (relecture de C6). À 10 cqw du bas, la moitié haute de ses chiffres
// passait sur la bande de ville, dont les fenêtres ambre ont sa teinte, et il coupait l'arête de l'appui ; le contraste
// plus bas, compté sur l'appui (FONDS_HORODATAGE), ne voyait ni l'une ni l'autre. Il repose donc tout entier sur l'appui,
// sous son arête, et reste au-dessus des sous-titres sur deux lignes. Géométrie lue dans la scène et dans la feuille du
// kit, en cqw (scène de 100 sur 56,25) :
//  - l'arête : le trait du haut de l'appui, dans le svg .wf (viewBox 0 0 1000 562.5, étiré sur le plan de la vitre
//    .wplane, qui couvre la scène), passé par la transformation de .wplane (perspective, rotateY, scale, autour de son
//    origine), puis par chaque pas de la caméra d'épaule (pro-hh sur .hh, autour du centre de la scène : entre deux pas,
//    une courbe ease-in-out reste entre leurs valeurs) ; on en garde le point le plus bas sous l'horodatage ;
//  - l'horodatage : sa boîte de ligne, line-height normal de Courier New (1,133 em, police de .st dans le jeu comme dans
//    les maquettes, et rien ne règle line-height au-dessus), 0,6 em d'avance par caractère plus l'espacement des lettres.
describe('horodatage : sur l\'appui de fenêtre, au-dessus des sous-titres', () => {
  const W = 100, H = 56.25, LIGNE = 1.133, AVANCE = 0.6
  const ts = {
    droite: nombre(declaree('.pro .ts', 'right'), 'cqw'), bas: nombre(declaree('.pro .ts', 'bottom'), 'cqw'),
    taille: nombre(declaree('.pro .ts', 'font-size'), 'cqw'), espacement: nombre(declaree('.pro .ts', 'letter-spacing'), 'em'),
  }
  const texte = scene.html.match(/<div class="ts" id="pro-ts">([^<]*)<\/div>/)
  const largeur = texte ? texte[1].length * (AVANCE + ts.espacement) * ts.taille : NaN
  const boite = { gauche: W - ts.droite - largeur, droite: W - ts.droite, haut: H - ts.bas - LIGNE * ts.taille }

  // l'arête, en unités du svg .wf : <path d="M30 432 H970" stroke="…" stroke-width="2.5"> (dernier tracé du svg, que le
  // port referme en </path>) ; on prend le bas du trait
  const wf = scene.html.match(/<svg class="wf" viewBox="0 0 ([\d.]+) ([\d.]+)" preserveAspectRatio="none">/)
  const trait = scene.html.match(/<path d="M([\d.]+) ([\d.]+) H([\d.]+)" stroke="[^"]+" stroke-width="([\d.]+)"\s*(?:\/>|><\/path>)\s*<\/svg>\s*<div class="sillph">/)
  // .wplane : perspective(p) rotateY(a) scale(s), origine en pour-cent de la scène ; appliquées de droite à gauche
  const plan = declaree('.pro .wplane', 'transform').match(/^perspective\(([\d.]+)cqw\) rotateY\((-?[\d.]+)deg\) scale\(([\d.]+)\)$/)
  const origine = declaree('.pro .wplane', 'transform-origin').split(/\s+/).map(v => nombre(v, '%'))
  const projeter = (x, y) => {
    const [p, a, s] = [+plan[1], +plan[2] * Math.PI / 180, +plan[3]], [ox, oy] = [W * origine[0] / 100, H * origine[1] / 100]
    const dx = (x - ox) * s, dy = (y - oy) * s, z = -dx * Math.sin(a), w = 1 - z / p   // rotateY : z' = −x sin a
    return [ox + dx * Math.cos(a) / w, oy + dy / w]
  }
  // pas de pro-hh : translate(x, y) rotate(r), appliqués à un point autour du centre de .hh (la scène)
  const pas = (keyframes.find(k => k.nom === 'pro-hh')?.etapes ?? []).map(e => {
    const t = e.declarations.find(([p]) => p === 'transform')[1]
    const m = t.match(/^translate\(\s*(-?[\d.]+)(?:cqw)?\s*,\s*(-?[\d.]+)(?:cqw)?\s*\) rotate\((-?[\d.]+)(?:deg)?\)$/)
    expect(m, `pas de pro-hh illisible : ${t}`).toBeTruthy()
    return [+m[1], +m[2], +m[3] * Math.PI / 180]
  })
  const secouer = ([x, y], [tx, ty, r]) => [
    W / 2 + (x - W / 2) * Math.cos(r) - (y - H / 2) * Math.sin(r) + tx, H / 2 + (x - W / 2) * Math.sin(r) + (y - H / 2) * Math.cos(r) + ty]

  it('la date rémanente d\'A5 est au même endroit que l\'horodatage (même bord, même taille)', () => {
    for (const p of ['right', 'bottom', 'font-size', 'letter-spacing']) {
      expect(declaree('.pro .tube .rem', p), p).toBe(declaree('.pro .ts', p))
    }
  })

  it('il repose tout entier sur l\'appui : sa boîte sous l\'arête, sur toute sa largeur, caméra d\'épaule comprise', () => {
    expect(texte && wf && trait && plan && origine.length === 2, 'géométrie de la fenêtre introuvable dans la scène').toBe(true)
    expect(pas.length, 'pas de pro-hh').toBeGreaterThan(1)
    const [u, v] = [W / +wf[1], H / +wf[2]], y = (+trait[2] + +trait[4] / 2) * v
    let arete = -Infinity
    for (let x = +trait[1]; x <= +trait[3]; x += 0.5) {
      for (const p of pas) {
        const [X, Y] = secouer(projeter(x * u, y), p)
        if (X >= boite.gauche && X <= boite.droite) arete = Math.max(arete, Y)
      }
    }
    expect(arete, 'arête de l\'appui jamais sous l\'horodatage').toBeGreaterThan(0)
    expect(boite.haut, `haut de l'horodatage à ${boite.haut.toFixed(2)} cqw, arête de l'appui jusqu'à ${arete.toFixed(2)} cqw`)
      .toBeGreaterThanOrEqual(arete)
  })

  it('il reste au-dessus des sous-titres sur deux lignes (feuille du kit du jeu)', () => {
    const kit = lireCss(KITS[0].css).regles
    const sub = { bas: nombre(declaree('.st .sub', 'bottom', kit), 'cqw'), taille: nombre(declaree('.st .sub', 'font-size', kit), 'cqw'),
      ligne: +declaree('.st .sub', 'line-height', kit) }
    const hautDesSousTitres = sub.bas + 2 * sub.taille * sub.ligne
    expect(ts.bas, `sous-titres sur deux lignes jusqu'à ${hautDesSousTitres.toFixed(2)} cqw du bas`).toBeGreaterThanOrEqual(hautDesSousTitres)
  })
})

// Étiquettes neuves (audit de design, CIN-6 ; spec §3.3) : 4,5:1 au moins sur leur fond, qu'elles servent à jouer ou
// non. Couleurs lues dans la feuille de la scène (variables de .pro résolues) ; fonds nommés, opaques.
describe('contraste des étiquettes neuves', () => {
  const couleur = valeur => {
    const v = valeur.match(/^var\((--[\w-]+)\)$/)
    if (v) return couleur(declaree('.pro', v[1]))
    const h = valeur.match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i)
    if (h) return [...h.slice(1).map(x => parseInt(x, 16)), 1]
    const r = valeur.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)$/)
    expect(r, `couleur illisible : ${valeur}`).toBeTruthy()
    return [+r[1], +r[2], +r[3], r[4] === undefined ? 1 : +r[4]]
  }
  const FOND = [6, 7, 11]   // fond de .st (feuille du kit)
  // le carton daté (#sCard, rgba(3,4,7,.9) sur le fond) ; le haut de l'appui de fenêtre (#262a33, le plus clair de son
  // dégradé), sous l'horodatage pendant les plans de la fenêtre : il y repose tout entier, sous l'arête et loin de la
  // ville (garde de géométrie ci-dessus), sinon ce fond ne serait pas le sien
  const FONDS_HORODATAGE = { 'carton daté': sur(couleur(declaree('.pro #sCard', 'background')), FOND), 'appui de fenêtre': [38, 42, 51] }
  // l'écran de veille : le ciel le plus clair de la photo de famille (premier arrêt de #pro-sky), sous son voile
  const ciel = scene.html.match(/<linearGradient id="pro-sky"[^>]*><stop offset="0" stop-color="(#[0-9a-f]{6})"/i)
  const sousLeVoile = () => sur(couleur(declaree('.pro .p-lock::after', 'background')), couleur(ciel[1]).slice(0, 3))
  const ecarts = (selecteur, fonds) => Object.entries(fonds)
    .map(([nom, fond]) => [nom, contraste(couleur(declaree(selecteur, 'color')), fond)])
    .filter(([, r]) => r < 4.5).map(([nom, r]) => `${selecteur} sur ${nom} : ${r.toFixed(2)}:1`)

  it('horodatage et date rémanente (ville ambre) : 4,5:1 au moins sur le carton et sur l\'appui de fenêtre', () => {
    expect([...ecarts('.pro .ts', FONDS_HORODATAGE), ...ecarts('.pro .tube .rem', { 'noir du tube': [0, 0, 0] })]).toEqual([])
  })

  it('l\'heure de l\'écran de veille : 4,5:1 au moins sur le ciel le plus clair de la photo, sous son voile', () => {
    expect(ciel, 'ciel de la photo introuvable').toBeTruthy()
    expect(ecarts('.pro .p-lock b', { 'ciel sous le voile': sousLeVoile() })).toEqual([])
  })
})
