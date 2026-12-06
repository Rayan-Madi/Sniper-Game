import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { createHash } from 'node:crypto'
import { playCinematic } from '../../src/briefing/index.js'
import { lireScene, lireCss, contraste, sur, decomposer, simples, pseudoElement, decouper, KITS } from './analyse-scenes.js'

// Prologue B, le téléphone (B1 à B13), cinématiques v2 (spec §3.4, « Prologue B » ; plan, tâche C7) : l'onde qui
// raconte le message, la main qui se crispe, ★ le silence habité (veille sur la photo de famille, buée des
// respirations, photo de l'appui nette), la lumière qui tremble au vibreur, « CHIFFRÉ » qui se brouille, la trace de la
// voix, la vignette rouge de « la ligne », l'avatar qui rougeoie, le canal refermé en une ligne, l'accolade à l'encre, le
// raccord de l'écran vers la lampe du mur. Puis le mur (B14 à B20, tâche C8) : la lampe qui vit (faisceau, poussière),
// l'ombre des fiches collée au liège, le papier vrai, les fils qui se tendent, le mur qui encaisse le « ? », deux
// lumières, les trois points, les tampons qui bavent, la tournée du réticule, le réticule qui se referme sur le trait
// du titre et LINE qui s'ouvre depuis lui (tâche LINE : le jeu s'appelle LINE, décision de Rayan du 3 décembre 2026).
// Même durée, mêmes répliques, mêmes repères : tests/briefing/montage.test.js (G1 à G3) ; le reste du prologue B (8 / 8 fiches, ANTON, radio éteinte) : tests/briefing/scenes.test.js.
// Scène jouée telle que le jeu la charge (src/briefing/scenes/prologue-b.js, générée depuis la maquette), sous faux
// minuteurs ; les instants sont comptés depuis le montage, comme dans tests/briefing/references/chronologie-v1.json.

const FAKE = { toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date', 'performance'] }
const flush = async () => { for (let i = 0; i < 10; i++) await Promise.resolve() }
// chaque test joue la scène plusieurs fois, jusqu'à 38 s de temps simulé, avec les dessins de K.anim à chaque image :
// sur machine chargée, plus que les 20 s de la configuration
vi.setConfig({ testTimeout: 60000 })
beforeEach(() => { vi.useFakeTimers(FAKE); document.body.innerHTML = '<div id="briefing-root" hidden></div>' })
afterEach(() => { vi.useRealTimers(); document.body.innerHTML = ''; document.head.innerHTML = '' })

// Débuts des temps de la v1 (champ temps de la chronologie), B1 à B20.
const [B1, , B3, B4, B5, B6, , B8, , , B11, B12, B13, B14, B15, B16, B17, B18, B19, B20] =
  [0, 5152, 8272, 10500, 14300, 17600, 21466, 23608, 26482, 28712, 31128, 32528, 35328, 38828, 41928, 44628, 48928, 53328, 57628, 62540]
// Repères de la v1 : la piste lue part à 1 700 ms (vmbar.play) ; la veille (ph1.dim) à 500 ms de B4 ; les respirations
// à 900 et 2 500 ms de B4 ; les vibreurs de l'appel à 0, 280, 900, 1 180, 1 800 et 2 080 ms de B5 ; le décroché à
// 2 650 ms de B5 ; ANTON (ph1.ant) à 1 800 ms de B6 ; « la ligne » (sWin.red) à 1 700 ms de B8 ; le raccroché au
// début de B11 ; la deuxième ligne du numéro (lg2) à 1 400 ms de B12, REFUSÉ (lgt) à 2 100 ms ; la coupure vers le mur
// à 2 700 ms de B13.
const PISTE = B1 + 1700, PISTE_MS = 8500, BARRES = 34
const VEILLE = B4 + 500, RESPIRATIONS = [B4 + 900, B4 + 2500]
const VIBREURS = [0, 280, 900, 1180, 1800, 2080].map(t => B5 + t), DECROCHE = B5 + 2650
const ANT = B6 + 1800, LA_LIGNE = B8 + 1700, COUPURE = B13 + 2700
// Choix de la maquette, lus ici comme dans la scène : la buée s'étale en 400 ms puis s'évapore en 1,5 s ; « CHIFFRÉ »
// se brouille 300 ms ; l'avatar grossit jusqu'au raccroché ; la vignette se resserre en 1,2 s ; l'accolade se trace en
// 450 ms à partir de 1 550 ms de B12 ; la chemise grandit de 2 500 à 2 700 ms de B13, la lumière gagne la lampe de
// 2 700 à 3 000 ms.
const ETALE = 400, EVAPORE = 1500, BROUILLE = 300, AVATAR_MS = 11700, RESSERRE = 1200
const ACCOLADE = B12 + 1550, TRACE = 450, CHEMISE = B13 + 2500, GRANDIT = 200, LAMPE = 300

async function monter(options = {}) {
  const handle = await playCinematic('prologue-b', options)
  const root = document.getElementById('briefing-root')
  return { handle, root, t0: performance.now(), $: sel => root.querySelector(sel) }
}
// Lecture d'une capture gelée à `freeze` ms : lire(m) relève ce qu'il faut, puis la scène est démontée.
async function gele(freeze, lire, reducedMotion = false) {
  const m = await monter({ freeze, reducedMotion })
  await vi.advanceTimersByTimeAsync(freeze + 500)
  expect(m.handle.kit.frozen).toBe(true)
  expect(m.handle.kit.errors).toEqual([])
  const lu = lire(m)
  m.handle.cancel()
  return lu
}
// valeur d'une fonction de transform posée en ligne par un dessin de K.anim (scale, scaleY, translateX…), 1 pour une
// échelle absente, 0 sinon
const fonction = (el, fn) => {
  const m = ((el && el.style.transform) || '').match(new RegExp(fn + '\\(\\s*([-\\d.e]+)'))
  return m ? +m[1] : /^scale/.test(fn) ? 1 : 0
}
const opacite = el => (el && el.style.opacity !== '' ? +el.style.opacity : null)
// Spécificité d'un sélecteur (identifiants, classes, types), en un nombre comparable : celle qui départage les règles
// qui prennent un même élément.
const specificite = sel => {
  if (/:(?:not|is|where|has)\(/.test(sel)) throw new Error(`sélecteur non pris en charge par la garde : ${sel}`)
  let [a, b, c] = [0, 0, 0]
  for (const compose of decomposer(sel).composes) for (const s of simples(compose)) {
    if (s.startsWith('#')) a++
    else if (s.startsWith('::')) c++
    else if (/^[.[:]/.test(s)) b++
    else if (s !== '*') c++
  }
  return a * 1e6 + b * 1e3 + c
}

// Empreinte de la ville et du bokeh de la v1 (e839e7a), tirés par la graine 7 du générateur de la scène (la même qu'au
// prologue A, qui a la même ville).
const VILLE_V1 = 'e8f5da85b1270801'

describe('B1 à B3 : l\'onde raconte le message', () => {
  const barres = m => [...m.root.querySelectorAll('#vmbar .vb i')]
  const allumees = m => (m.$('#vmbar').classList.contains('play') ? barres(m).filter(b => b.style.opacity !== '0').length : 0)
  const piste = m => ({ allumees: allumees(m), compteur: m.$('#ph1vc')?.textContent ?? null, tete: fonction(m.$('#ph1vh'), 'translateX') })

  it('gelée à 5 000 ms, la piste a exactement ⌊(5000 − 1700) / 250⌋ = 13 barres allumées (K.anim, exacte au gel), avec ou sans l\'option', async () => {
    // témoin : la v1 allumait la piste par une transition de clip-path de 8,5 s, entière au gel (34 barres)
    expect((await gele(5000, piste)).allumees).toBe(Math.floor((5000 - PISTE) / 250))
    expect((await gele(5000, piste, true)).allumees).toBe(13)
    expect((await gele(PISTE + 260, piste)).allumees).toBe(1)
    expect((await gele(PISTE + PISTE_MS + 100, piste)).allumees).toBe(BARRES)
  })

  it('la tête de lecture et le compteur suivent le temps vrai (courbe linéaire) : 0:03 à 5 000 ms, 0:09 à la fin', async () => {
    const a5000 = await gele(5000, piste)
    expect(a5000.compteur).toBe('0:03')
    expect(Math.abs(a5000.tete - (100 * (5000 - PISTE)) / PISTE_MS)).toBeLessThan(0.2)
    expect((await gele(PISTE - 200, piste)).compteur).toBe('0:00')
    const fin = await gele(PISTE + PISTE_MS + 100, piste)
    expect(fin.compteur).toBe('0:09')
    expect(fin.tete).toBe(100)
  })

  it('les 34 hauteurs sont écrites d\'après le message : trois pics nets (15 à 17, les coups) au-dessus de tout, silences 13-14 et 26-27 sous toute parole', async () => {
    const m = await monter()
    const [grise, lue] = [...m.root.querySelectorAll('#ph1 .vw .vb')].map(vb => [...vb.children].map(i => parseFloat(i.style.height)))
    m.handle.cancel()
    expect(grise).toHaveLength(BARRES)
    expect(lue).toEqual(grise)
    const pics = [15, 16, 17], silences = [13, 14, 26, 27]
    const autres = grise.filter((h, i) => !pics.includes(i))
    const parole = grise.filter((h, i) => !pics.includes(i) && !silences.includes(i))
    // témoin : la v1 tirait ces hauteurs au hasard (graine de la ville)
    for (const i of pics) expect(grise[i], `barre ${i}`).toBeGreaterThan(Math.max(...autres))
    for (const i of silences) expect(grise[i], `barre ${i}`).toBeLessThan(Math.min(...parole))
  })

  it('la ville et son bokeh gardent les tirages de la v1 (le message ne tire plus rien)', async () => {
    // empreinte relevée sur la v1 (e839e7a) : la ville et son bokeh tirent leur graine 7 avant l'onde
    const m = await monter()
    const empreinte = createHash('sha256').update(m.$('#citySvg').innerHTML + m.$('#bok').innerHTML).digest('hex').slice(0, 16)
    m.handle.cancel()
    expect(empreinte).toBe(VILLE_V1)
  })

  it('la main se crispe sur « Vite. » et se relâche quand le téléphone retombe', async () => {
    const m = await monter()
    const vu = { vite: null, crispe: null, low: null, relache: null }
    const obs = new MutationObserver(() => {
      const t = Math.round(performance.now() - m.t0), rig = m.$('#rig'), tx = m.$('#sub .tx')
      if (vu.vite === null && tx && tx.textContent.includes('Rappelle-moi. V')) vu.vite = t
      if (vu.crispe === null && rig.classList.contains('crispe')) vu.crispe = t
      if (vu.crispe !== null && vu.relache === null && !rig.classList.contains('crispe')) vu.relache = t
      if (vu.low === null && rig.classList.contains('low')) vu.low = t
    })
    obs.observe(m.root, { subtree: true, attributes: true, attributeFilter: ['class'], childList: true, characterData: true })
    await vi.advanceTimersByTimeAsync(B5 - 100); await flush()
    obs.disconnect()
    expect(m.handle.kit.errors).toEqual([])
    expect(vu.vite, '« Vite. » jamais tapé').not.toBeNull()
    expect(vu.crispe, 'la main ne se crispe jamais').not.toBeNull()
    expect(Math.abs(vu.crispe - vu.vite), `crispée à ${vu.crispe} ms, « V » tapé à ${vu.vite} ms`).toBeLessThanOrEqual(40)
    expect(vu.relache).toBe(vu.low)
    m.handle.cancel()
  })

  // Durée, en ms, de la transition de transform que le navigateur prend pour un élément : règles de la scène qui le
  // prennent, la plus précise l'emporte, puis la dernière ; le raccourci transition, puis transition-property et
  // transition-duration qui le retouchent.
  const enMs = t => (t.endsWith('ms') ? parseFloat(t) : parseFloat(t) * 1000)
  const estDuree = j => /^[-+]?(?:\d+\.?\d*|\.\d+)m?s$/.test(j)
  const dureeDeTransform = (regles, el) => {
    expect(el.style.transition + el.style.transitionDuration, 'transition posée en ligne').toBe('')
    const prises = regles.flatMap((r, ordre) => {
      const sels = r.selecteurs.filter(s => !pseudoElement(s) && el.matches(s))
      return sels.length ? [{ poids: Math.max(...sels.map(specificite)), ordre, r }] : []
    }).sort((x, y) => x.poids - y.poids || x.ordre - y.ordre)
    let proprietes = ['all'], durees = [0]
    for (const { r } of prises) for (const [p, v] of r.declarations) {
      if (p === 'transition') {
        const items = decouper(v, ',').map(i => decouper(i.trim(), ' ').map(j => j.trim()).filter(Boolean))
        proprietes = items.map(js => js.find(j => /^[a-z-]+$/i.test(j) && !/^(?:ease|ease-in|ease-out|ease-in-out|linear|step-start|step-end)$/.test(j)) || 'all')
        durees = items.map(js => enMs(js.find(estDuree) || '0s'))
      } else if (p === 'transition-property') proprietes = decouper(v, ',').map(x => x.trim())
      else if (p === 'transition-duration') durees = decouper(v, ',').map(x => enMs(x.trim()))
    }
    const i = proprietes.findLastIndex(x => x === 'transform' || x === 'all')
    return i < 0 ? 0 : durees[i % durees.length]
  }

  it('elle se crispe en 200 ms au plus : doigts et leur lumière, pouce, téléphone', async () => {
    // témoin : le pouce gardait la transition de 0,28 s de la v1 (.pro #thumb), plus précise que nulle autre
    const { regles } = lireCss(lireScene('prologue-b').css)
    const m = await monter()
    await vi.advanceTimersByTimeAsync(B3 + 1300 + 50)
    expect(m.$('#rig').classList.contains('crispe'), 'la main n\'est pas crispée').toBe(true)
    const durees = Object.fromEntries(['#fingers', '.lumd', '#thumb', '.rpose'].map(sel => {
      const el = m.$('#rig ' + sel)
      expect(el, `${sel} introuvable`).not.toBeNull()
      return [sel, dureeDeTransform(regles, el)]
    }))
    m.handle.cancel()
    // ni d'un bond (0 ms : la lumière des doigts sauterait devant eux), ni plus lente que 200 ms
    expect(Object.entries(durees).filter(([, d]) => !(d > 0 && d <= 200)), JSON.stringify(durees)).toEqual([])
  })
})

describe('★ B4 : le silence habité', () => {
  it('l\'écran passe en veille sur la photo de famille, à 22:40, avec la veille de la v1 (ph1.dim), jusqu\'à l\'appel', async () => {
    const m = await monter()
    const veille = () => m.$('#ph1 .p-lock')
    await vi.advanceTimersByTimeAsync(VEILLE - 50)
    expect(veille(), 'aucun écran de veille').not.toBeNull()
    expect(getComputedStyle(veille()).opacity).toBe('0')
    await vi.advanceTimersByTimeAsync(1000)
    expect(m.$('#ph1').classList.contains('dim')).toBe(true)
    expect(getComputedStyle(veille()).opacity).toBe('1')
    expect(veille().querySelector('use').getAttribute('href')).toBe('#pro-fam')
    expect(veille().querySelector('b').textContent).toBe('22:40')
    await vi.advanceTimersByTimeAsync(B5 + 500 - (VEILLE + 950))
    expect(getComputedStyle(veille()).opacity).toBe('0')
    expect(m.handle.kit.errors).toEqual([])
    m.handle.cancel()
  })

  it('la photo de l\'appui devient nette pendant le silence (fondu), floue de nouveau quand l\'appel sonne', async () => {
    const m = await monter()
    const nette = () => m.$('#pro-net')
    await vi.advanceTimersByTimeAsync(VEILLE - 50)
    expect(nette(), 'aucune photo nette').not.toBeNull()
    expect(getComputedStyle(nette()).opacity).toBe('0')
    await vi.advanceTimersByTimeAsync(100)
    expect(getComputedStyle(nette()).opacity).toBe('1')
    expect(nette().querySelector('use').getAttribute('href')).toBe('#pro-fam')
    await vi.advanceTimersByTimeAsync(B5 + 100 - (VEILLE + 50))
    expect(getComputedStyle(nette()).opacity).toBe('0')
    m.handle.cancel()
  })

  // opacité et échelle des deux buées dans une capture gelée
  const buees = m => [1, 2].map(n => { const b = m.$('#pro-buee' + n); return b && { opacite: opacite(b) ?? 0, echelle: fonction(b, 'scale') } })

  it('à chaque respiration, une buée s\'étale sur la vitre puis s\'évapore en 1,5 s : visible au gel à 11 500 ms', async () => {
    const [avant] = await gele(RESPIRATIONS[0] - 50, buees)
    expect(avant, 'aucune buée').toBeTruthy()
    expect(avant.opacite).toBe(0)
    const [b1] = await gele(11500, buees)
    expect(b1.opacite).toBeGreaterThan(0.1)
    expect(b1.echelle).toBeLessThan(1)
    const [pleine] = await gele(RESPIRATIONS[0] + ETALE + 20, buees)
    expect(pleine.echelle).toBe(1)
    expect(pleine.opacite).toBeGreaterThan(b1.opacite)
    const [evaporee, b2] = await gele(RESPIRATIONS[0] + ETALE + EVAPORE + 30, buees)
    expect(evaporee.opacite).toBe(0)
    expect(b2.opacite, 'la deuxième respiration').toBeGreaterThan(0.1)
    const [, fin] = await gele(RESPIRATIONS[1] + ETALE + EVAPORE + 30, buees)
    expect(fin.opacite).toBe(0)
  })

  it('effets atténués : elle paraît et s\'évapore en fondu, sans s\'étaler', async () => {
    const [b1] = await gele(11500, buees, true)
    expect(b1.opacite).toBeGreaterThan(0.1)
    expect(b1.echelle).toBe(1)
    const [evaporee] = await gele(RESPIRATIONS[0] + ETALE + EVAPORE + 30, buees, true)
    expect(evaporee.opacite).toBe(0)
  })
})

describe('B5 : la vibration fait trembler la lumière', () => {
  // Lecture toutes les 10 ms, de la fin du silence au décroché : échelle des lueurs de l'écran (gant, pouce) et du reflet
  // dans la vitre ; une pulsation commence quand l'échelle passe 1,001 (première image du dessin).
  const lueurs = ['#pro-lgd', '#pro-lgp', '#pro-refl i']
  const pulsations = async reducedMotion => {
    const m = await monter({ reducedMotion })
    await vi.advanceTimersByTimeAsync(B5 - 100)
    const lu = lueurs.map(() => ({ debuts: [], fins: [], max: 1 }))
    let avant = lueurs.map(() => 1)
    for (let t = B5 - 100; t < DECROCHE; t += 10) {
      await vi.advanceTimersByTimeAsync(10)
      lueurs.forEach((sel, i) => {
        const s = fonction(m.$(sel), 'scale')
        if (s > 1.001 && avant[i] <= 1.001) lu[i].debuts.push(t + 10)
        if (s <= 1.001 && avant[i] > 1.001) lu[i].fins.push(t + 10)
        lu[i].max = Math.max(lu[i].max, s)
        avant[i] = s
      })
    }
    expect(m.handle.kit.errors).toEqual([])
    for (const sel of lueurs) expect(m.$(sel), `${sel} introuvable`).not.toBeNull()
    expect(m.$('#pro-refl').classList.contains('on'), 'reflet éteint pendant l\'appel').toBe(true)
    m.handle.cancel()
    return lu
  }

  it('sans l\'option, gant, pouce et reflet gonflent de 20 % à chaque vibreur (six fois)', async () => {
    for (const l of await pulsations(false)) {
      expect(l.debuts).toHaveLength(VIBREURS.length)
      l.debuts.forEach((t, i) => expect(Math.abs(t - VIBREURS[i]), `pulsation ${i} à ${t} ms`).toBeLessThanOrEqual(30))
      expect(l.max).toBeGreaterThan(1.17)
      expect(l.max).toBeLessThanOrEqual(1.2)
    }
  })

  it('effets atténués : la lumière tremble encore (seul signe de vibration), lente, deux pulsations par seconde au plus', async () => {
    for (const l of await pulsations(true)) {
      expect(l.debuts.length).toBeGreaterThanOrEqual(2)
      for (let i = 1; i < l.debuts.length; i++) expect(l.debuts[i] - l.debuts[i - 1]).toBeGreaterThanOrEqual(500)
      l.debuts.forEach((t, i) => expect(l.fins[i] - t, 'pulsation lente').toBeGreaterThanOrEqual(400))
    }
  })

  const chiffre = m => m.$('#ph1x')?.textContent ?? null

  it('« CHIFFRÉ » se brouille 300 ms au décroché, puis se pose ; sans brouillage en atténué', async () => {
    const brouille = await gele(DECROCHE + 100, chiffre)
    expect(brouille, '« CHIFFRÉ » introuvable').not.toBeNull()
    expect(brouille).toHaveLength(7)
    expect(brouille).not.toBe('CHIFFRÉ')
    expect(await gele(DECROCHE + 100, chiffre), 'même brouillage d\'une capture à l\'autre').toBe(brouille)
    expect(await gele(DECROCHE + BROUILLE + 30, chiffre)).toBe('CHIFFRÉ')
    expect(await gele(DECROCHE + 100, chiffre, true)).toBe('CHIFFRÉ')
  })
})

describe('B6 à B10 : la trace de la voix, l\'avatar qui rougeoie, la vignette de « la ligne »', () => {
  // Lecture toutes les 50 ms de l'appel : la trace (.osc .w) et sa ligne plate (.osc .plat), selon que le canal parle.
  const oscilloscope = async reducedMotion => {
    const m = await monter({ reducedMotion })
    await vi.advanceTimersByTimeAsync(B6)
    const vu = { parle: [], muet: [] }
    for (let t = B6; t < B11; t += 50) {
      await vi.advanceTimersByTimeAsync(50)
      const radio = m.$('#radio'), w = m.$('#radio .osc .w'), fl = m.$('#radio .osc .plat')
      if (!radio.classList.contains('on')) continue
      expect(w && fl, 'oscilloscope introuvable').toBeTruthy()
      const etat = { anime: /pro-osc/.test(getComputedStyle(w).animation), trace: getComputedStyle(w).opacity, plate: getComputedStyle(fl).opacity }
      vu[radio.classList.contains('talk') ? 'parle' : 'muet'].push(JSON.stringify(etat))
    }
    expect(m.handle.kit.errors).toEqual([])
    m.handle.cancel()
    return { parle: [...new Set(vu.parle)], muet: [...new Set(vu.muet)] }
  }
  const TRACE_ANIMEE = JSON.stringify({ anime: true, trace: '1', plate: '0' })
  const PLATE = JSON.stringify({ anime: false, trace: '0', plate: '1' })

  it('la trace défile tant que .radio.talk est posée ; ligne plate entre les répliques', async () => {
    const { parle, muet } = await oscilloscope(false)
    expect(parle).toEqual([TRACE_ANIMEE])
    expect(muet).toEqual([PLATE])
  })

  it('effets atténués : l\'oscilloscope reste plat, même quand le canal parle', async () => {
    const { parle, muet } = await oscilloscope(true)
    expect(parle).toEqual([PLATE])
    expect(muet).toEqual([PLATE])
  })

  it('la trace boucle sans couture : son dernier quart reprend le premier (même tirage d\'un montage à l\'autre)', async () => {
    const lire = async () => { const m = await monter(); const d = m.$('#pro-oscw')?.getAttribute('d'); m.handle.cancel(); return d }
    const d = await lire()
    expect(d, 'trace introuvable').toBeTruthy()
    expect(await lire()).toBe(d)
    const pts = [...d.matchAll(/(-?[\d.]+)[ ,](-?[\d.]+)/g)].map(p => [+p[1], +p[2]])
    const largeur = Math.max(...pts.map(([x]) => x)), quart = largeur / 4
    const premier = pts.filter(([x]) => x <= quart), dernier = pts.filter(([x]) => x >= 3 * quart).map(([x, y]) => [+(x - 3 * quart).toFixed(2), y])
    expect(dernier).toEqual(premier.map(([x, y]) => [+x.toFixed(2), y]))
    expect(new Set(premier.map(([, y]) => y)).size, 'trace plate').toBeGreaterThan(5)
  })

  const avatar = m => ({ echelle: fonction(m.$('#ph1 .p-av'), 'scale'), lueur: opacite(m.$('#ph1gl i')) ?? 0 })

  it('l\'avatar « ? » grossit lentement et rougeoie, d\'ANTON au raccroché (K.anim, courbe douce)', async () => {
    const avant = await gele(ANT - 100, avatar)
    expect(avant).toEqual({ echelle: 1, lueur: 0 })
    const milieu = await gele(ANT + AVATAR_MS / 2, avatar), fin = await gele(B11 - 20, avatar)
    expect(milieu.echelle).toBeGreaterThan(1.05)
    expect(milieu.echelle).toBeLessThan(fin.echelle)
    expect(fin.echelle).toBeGreaterThan(1.12)
    expect(fin.echelle).toBeLessThanOrEqual(1.2)
    expect(milieu.lueur).toBeGreaterThan(0)
    expect(fin.lueur).toBeGreaterThan(milieu.lueur)
  })

  it('effets atténués : il rougeoie en fondu, sans grossir', async () => {
    const lu = await gele(ANT + 500, avatar, true)
    expect(lu.echelle).toBe(1)
    expect(lu.lueur).toBeGreaterThan(0.3)
  })

  const vignette = m => { const v = m.$('#pro-vign'); return v && { echelle: fonction(v, 'scale'), opacite: getComputedStyle(v).opacity } }

  it('à « la ligne », une vignette rouge se resserre des bords (K.anim) ; en atténué, un fondu sans mouvement', async () => {
    const avant = await gele(LA_LIGNE - 100, vignette)
    expect(avant, 'aucune vignette').toBeTruthy()
    expect(avant.opacite).toBe('0')
    const pendant = await gele(LA_LIGNE + RESSERRE / 4, vignette)
    expect(pendant.opacite).toBe('1')
    expect(pendant.echelle).toBeGreaterThan(1.05)
    const fin = await gele(LA_LIGNE + RESSERRE + 50, vignette)
    expect(fin.echelle).toBe(1)
    expect(pendant.echelle).toBeLessThan((await gele(LA_LIGNE + 50, vignette)).echelle)
    expect((await gele(LA_LIGNE + 50, vignette, true)).echelle).toBe(1)
  })

  // Tâche LINE (décision de Rayan du 3 décembre 2026, D4 de la conception LINE) : la réplique d'Anton en B8 devient
  // « Ils ont franchi la ligne. », deux signes de moins que « Ils ont dépassé les bornes. » (124 ms d'estimation). Même
  // durée, mêmes repères : la radio s'ouvre au même instant (400 ms, repère de la v1), la voix se tait au même instant
  // (2 424 ms, radio.talk retirée : repère de la v1), la frappe part 124 ms plus tard (pre de 400 à 524 ms), post
  // inchangé (450 ms). La vignette tombe donc encore sur le mot qui donne son titre au jeu, en train de se taper.
  const SAY = 'Ils ont franchi la ligne.'
  const sousTitre = m => ({ qui: m.$('#sub .spk')?.textContent ?? null, tx: m.$('#sub .tx')?.textContent ?? null })

  it('Anton dit « Ils ont franchi la ligne. » ; la vignette rouge part sur le mot « ligne », en train de se taper', async () => {
    const lu = await gele(LA_LIGNE + 10, sousTitre)
    expect(lu.qui).toBe('INCONNU')
    expect(SAY.startsWith(lu.tx), lu.tx).toBe(true)
    expect(lu.tx.startsWith('Ils ont franchi la l'), lu.tx).toBe(true)
    expect(lu.tx.length, lu.tx).toBeLessThan('Ils ont franchi la ligne'.length)
    expect((await gele(B8 + 2500, sousTitre)).tx).toBe(SAY)
  })

  it('la voix d\'Anton se tait au même instant que dans la v1 (2 424 ms de B8), la radio s\'ouvre au même instant (400 ms)', async () => {
    // témoin : la réplique raccourcie gardée à pre 400, post passé de 450 à 574 (même durée de temps) : la voix se tait
    // 124 ms plus tôt, repère de la v1 déplacé (G3 rougit aussi)
    const parle = m => m.$('#radio').classList.contains('talk')
    expect(await gele(B8 + 390, parle)).toBe(false)
    expect(await gele(B8 + 410, parle)).toBe(true)
    expect(await gele(B8 + 2400, parle)).toBe(true)
    expect(await gele(B8 + 2440, parle)).toBe(false)
  })
})

describe('B11 : le canal se referme en une ligne', () => {
  it('la classe cut est posée sur la radio à l\'instant où on est retirée ; en atténué, sans se refermer (fondu)', async () => {
    for (const reducedMotion of [false, true]) {
      const m = await monter({ reducedMotion })
      // le canal s'allume pendant l'appel (B6), puis s'éteint ; les glitchs d'ambiance mutent les classes à tout moment
      const vu = { allume: false, off: null, cut: null }
      const obs = new MutationObserver(() => {
        const t = Math.round(performance.now() - m.t0), r = m.$('#radio')
        if (r.classList.contains('on')) vu.allume = true
        else if (vu.off === null && vu.allume) vu.off = t
        if (vu.cut === null && r.classList.contains('cut')) vu.cut = t
      })
      obs.observe(m.root, { subtree: true, attributes: true, attributeFilter: ['class'] })
      await vi.advanceTimersByTimeAsync(B12); await flush()
      obs.disconnect()
      expect(m.handle.kit.errors).toEqual([])
      expect(vu.cut, 'cut jamais posée').not.toBeNull()
      expect(vu.cut).toBe(vu.off)
      expect(Math.abs(vu.off - B11)).toBeLessThanOrEqual(2)
      const t = getComputedStyle(m.$('#radio')).transform
      if (reducedMotion) expect(t === '' || t === 'none', `transform en atténué : ${t}`).toBe(true)
      else expect(t).toMatch(/^scaleY\(0?\.\d+\)$/)
      m.handle.cancel()
    }
  })
})

describe('B12 : l\'accolade à l\'encre, REFUSÉ à l\'encre vraie', () => {
  const trace = m => { const a = m.$('#pro-acc'); return a && (a.style.strokeDashoffset === '' ? 1 : +a.style.strokeDashoffset) }

  it('elle relie les deux lignes du même numéro, tracée après la deuxième et finie avant REFUSÉ, avec ou sans l\'option', async () => {
    for (const reducedMotion of [false, true]) {
      const m = await monter({ reducedMotion })
      const vu = { lg2: null, debut: null, fin: null, refuse: null }
      await vi.advanceTimersByTimeAsync(B12)
      for (let t = B12; t < B13; t += 10) {
        await vi.advanceTimersByTimeAsync(10)
        const reste = trace(m)
        expect(reste, 'aucune accolade').not.toBeNull()
        if (vu.lg2 === null && m.$('#lg2').classList.contains('on')) vu.lg2 = t + 10
        if (vu.refuse === null && m.$('#lgt').classList.contains('on')) vu.refuse = t + 10
        if (vu.debut === null && reste < 1) vu.debut = t + 10
        if (vu.fin === null && reste === 0) vu.fin = t + 10
      }
      expect(m.handle.kit.errors).toEqual([])
      expect(vu.debut).toBeGreaterThanOrEqual(vu.lg2 + 100)
      expect(vu.fin).toBeLessThanOrEqual(vu.refuse)
      // elle part de la ligne du haut (22:41) et finit à celle du bas (18:52), à gauche des numéros
      const acc = m.$('#pro-acc').closest('svg')
      expect(acc.closest('.p-log'), 'accolade hors du journal').not.toBeNull()
      m.handle.cancel()
    }
  })

  it('au gel à mi-tracé, la moitié de l\'accolade (K.anim, courbe douce)', async () => {
    const lu = await gele(ACCOLADE + TRACE / 2, trace)
    expect(Math.abs(lu - 0.5)).toBeLessThan(0.03)
  })

  it('l\'encre commune : REFUSÉ et l\'accolade reçoivent le masque de .k-encre (mask-image et mask-size, doublés en -webkit-)', () => {
    const { regles } = lireCss(lireScene('prologue-b').css)
    for (const sel of ['.pro .lr .tag', '.pro .p-log svg.acc']) {
      const decl = Object.fromEntries(regles.filter(r => r.selecteurs.includes(sel)).flatMap(r => r.declarations).map(([p, v]) => [p, v]))
      expect(decl['mask-image'], sel).toBe('var(--k-encre)')
      expect(decl['-webkit-mask-image'], sel).toBe('var(--k-encre)')
      expect(decl['mask-size'], sel).toBe('10cqw 10cqw')
      expect(decl['-webkit-mask-size'], sel).toBe('10cqw 10cqw')
    }
  })
})

describe('B13 : le raccord de l\'écran vers le mur', () => {
  const raccord = m => {
    const ch = m.$('#ph1ch'), rac = m.$('#pro-rac')
    return ch && rac && { chemise: { opacite: opacite(ch) ?? 0, echelle: fonction(ch, 'scale') }, lumiere: { opacite: opacite(rac) ?? 0, x: fonction(rac, 'translate') } }
  }

  it('de 2,5 à 2,7 s, une chemise ambre grandit depuis la bulle DOSSIER, sur l\'écran ; la coupure reste à 2,7 s', async () => {
    const avant = await gele(CHEMISE - 100, raccord)
    expect(avant, 'raccord introuvable').toBeTruthy()
    expect(avant.chemise.opacite).toBe(0)
    const pendant = await gele(CHEMISE + GRANDIT / 2, raccord)
    expect(pendant.chemise.opacite).toBe(1)
    expect(pendant.chemise.echelle).toBeGreaterThan(0.3)
    expect(pendant.chemise.echelle).toBeLessThan(1)
    expect(pendant.lumiere.opacite).toBe(0)
  })

  it('de 2,7 à 3 s, sa lumière quitte l\'écran pour la lampe du mur et s\'y fond ; la chemise s\'efface du téléphone', async () => {
    const pendant = await gele(COUPURE + LAMPE / 2, raccord)
    expect(pendant.lumiere.opacite).toBeGreaterThan(0.2)
    expect(pendant.lumiere.x, 'la lumière va vers la lampe, à gauche').toBeLessThan(0)
    expect(pendant.chemise.opacite).toBeLessThan(1)
    const fin = await gele(COUPURE + LAMPE + 50, raccord)
    expect(fin.lumiere.opacite).toBe(0)
    expect(fin.chemise.opacite).toBe(0)
    expect(fin.lumiere.x).toBeLessThan(pendant.lumiere.x)
  })

  it('effets atténués : un fondu enchaîné (la chemise paraît sans grandir, la lumière ne voyage pas)', async () => {
    const pendant = await gele(CHEMISE + 100, raccord, true)
    expect(pendant.chemise.echelle).toBe(1)
    expect(pendant.chemise.opacite).toBeGreaterThan(0)
    expect(pendant.chemise.opacite).toBeLessThan(1)
    for (const t of [COUPURE + 50, COUPURE + LAMPE / 2]) expect((await gele(t, raccord, true)).lumiere.opacite).toBe(0)
  })

  it('le téléphone revenu devant le mur (B17) montre ses messages, plus la chemise, avec ou sans l\'option', async () => {
    for (const reducedMotion of [false, true]) expect((await gele(B17 + 600, raccord, reducedMotion)).chemise.opacite).toBe(0)
  })
})

// Étiquettes neuves ou devenues vivantes (audit de design, CIN-6 ; spec §3.3) : 4,5:1 au moins sur leur fond. Couleurs
// lues dans la feuille de la scène (variables de .pro résolues) ; fonds nommés, opaques.
describe('contraste des étiquettes', () => {
  const scene = lireScene('prologue-b')
  const { regles } = lireCss(scene.css)
  const declaree = (selecteur, propriete) => {
    const r = regles.filter(x => x.selecteurs.includes(selecteur)).flatMap(x => x.declarations).filter(([p]) => p === propriete)
    expect(r.length, `${selecteur} { ${propriete} } absente`).toBeGreaterThan(0)
    return r.at(-1)[1]
  }
  const couleur = valeur => {
    const v = valeur.match(/^var\((--[\w-]+)\)$/)
    if (v) return couleur(declaree('.pro', v[1]))
    const h = valeur.match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i)
    if (h) return [...h.slice(1).map(x => parseInt(x, 16)), 1]
    const r = valeur.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)$/)
    expect(r, `couleur illisible : ${valeur}`).toBeTruthy()
    return [+r[1], +r[2], +r[3], r[4] === undefined ? 1 : +r[4]]
  }

  it('l\'heure de l\'écran de veille : 4,5:1 au moins sur le ciel le plus clair de la photo, sous son voile', () => {
    const ciel = scene.html.match(/<linearGradient id="pro-sky"[^>]*><stop offset="0" stop-color="(#[0-9a-f]{6})"/i)
    expect(ciel, 'ciel de la photo introuvable').toBeTruthy()
    const fond = sur(couleur(declaree('.pro .p-lock::after', 'background')), couleur(ciel[1]).slice(0, 3))
    expect(contraste(couleur(declaree('.pro .p-lock b', 'color')), fond)).toBeGreaterThanOrEqual(4.5)
  })

  it('le compteur de la messagerie, qui avance désormais : 4,5:1 au moins sur le haut de l\'écran (#1c2637, le plus clair)', () => {
    // témoin : 0,5 dans la v1, 3,8:1
    expect(contraste(couleur(declaree('.pro .vt', 'color')), [28, 38, 55])).toBeGreaterThanOrEqual(4.5)
  })
})

// ── Le mur (B14 à B20), tâche C8 ──
// Repères de la v1 : chaque fiche arrive (fc.on) 40 ms après le geste de la main et s'épingle (fc.set) 340 ms plus tard
// (MARKOV : 340 et 680 ms de B14) ; le « ? » (fQ) s'épingle, lourd, à 630 ms de B16 ; les fils s1 à s8 partent à
// 1 400 ms de B16, tous les 230 ms ; le téléphone revient devant le tableau (rig.on.aside) au début de B17 et repart au
// début de B19 ; le premier message tapé (bm1) paraît à 500 ms de B17, le second (bm2) à 300 ms de B18 ; le réticule
// part (ret.q) à 450 ms de B19, pour 2,6 s ; le titre paraît (title.on) à 750 ms de B20.
const MARKOV_ON = B14 + 340, MARKOV_SET = B14 + 680, IMPACT = B16 + 630, FIL0 = B16 + 1400, FIL_PAS = 230
const BM2 = B18 + 300, TOUR = B19 + 450, TOUR_MS = 2600, TITRE = B20 + 750
const FICHES_V1 = ['fMk', 'fFr', 'fVo', 'fVe', 'fHa', 'fRo', 'fKe', 'fQ']

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
// distance de p à la droite (a, b) ; avancée de p le long de a → b, depuis a
const ecartALaDroite = (p, a, b) => Math.abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / dist(a, b)
const avancee = (p, a, b) => ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / dist(a, b)

describe('B14 à B16 : la lampe vit, les fiches se collent au liège, les fils se tendent', () => {
  it('la lampe vit : un faisceau fixe en screen, 12 à 16 grains de poussière, aux mêmes places d\'un montage à l\'autre', async () => {
    const lire = async () => {
      const m = await monter()
      await vi.advanceTimersByTimeAsync(B14 + 500)
      const fsc = m.$('#pro-fsc'), grains = [...m.root.querySelectorAll('#pro-dust i')]
      const lu = {
        faisceau: fsc && { fusion: getComputedStyle(fsc).mixBlendMode, anime: getComputedStyle(fsc).animationName || 'none', auTableau: !!fsc.closest('#sBoard') },
        places: grains.map(g => `${g.style.left} ${g.style.top}`),
      }
      m.handle.cancel()
      return lu
    }
    const a = await lire(), b = await lire()
    expect(a.faisceau, 'aucun faisceau').toEqual({ fusion: 'screen', anime: 'none', auTableau: true })
    expect(a.places.length).toBeGreaterThanOrEqual(12)
    expect(a.places.length).toBeLessThanOrEqual(16)
    expect(new Set(a.places).size, 'grains tous à la même place').toBe(a.places.length)
    expect(b.places, 'tirés par leur graine').toEqual(a.places)
  })

  it('la poussière flotte tant que le tableau est à l\'écran (ni avant, ni une fois sorti) ; figée en effets atténués', async () => {
    const animes = async (t, reducedMotion) => {
      const m = await monter({ reducedMotion })
      await vi.advanceTimersByTimeAsync(t)
      const grains = [...m.root.querySelectorAll('#pro-dust i')]
      const n = grains.filter(g => /pro-dust/.test(getComputedStyle(g).animation)).length
      m.handle.cancel()
      return [n, grains.length]
    }
    const [avant] = await animes(B13 + 500, false)
    const [n, total] = await animes(B14 + 500, false)
    expect(total, 'aucune poussière').toBeGreaterThan(0)
    expect(avant, 'la poussière flotte avant le tableau').toBe(0)
    expect(n).toBe(total)
    // le tableau sort (sBoard.out, 500 ms de B20) : plus rien ne flotte dessous (chaque animation qui tourne encore
    // renchérit les glitchs du titre, qui filtrent toute la scène)
    expect((await animes(B20 + 600, false))[0], 'la poussière flotte encore, le tableau sorti').toBe(0)
    expect((await animes(B14 + 500, true))[0]).toBe(0)
  })

  const ombre = m => { const om = m.$('#fMk .om'); return om && getComputedStyle(om).opacity }

  it('l\'ombre de la fiche se colle au liège quand on l\'épingle : portée loin tant que la main la tient, plus après', async () => {
    const m = await monter()
    expect(FICHES_V1.map(id => m.root.querySelectorAll(`#${id} > .om`).length), 'une ombre portée par fiche').toEqual(FICHES_V1.map(() => 1))
    m.handle.cancel()
    expect(await gele(MARKOV_ON + 150, ombre)).toBe('1')
    expect(await gele(MARKOV_SET + 100, ombre)).toBe('0')
  })

  it('papier vrai : fiches et coupures de presse prennent la fibre commune (--k-papier)', () => {
    const { regles } = lireCss(lireScene('prologue-b').css)
    for (const sel of ['.pro .fc', '.pro .clip']) {
      const fond = regles.filter(r => r.selecteurs.includes(sel)).flatMap(r => r.declarations).filter(([p]) => /^background(-image)?$/.test(p)).map(([, v]) => v).join(' ')
      expect(fond, sel).toContain('var(--k-papier)')
    }
  })

  // Fils : extrémités (punaises) et flèche, plus grand écart d'un segment courbe à sa corde (la moitié de l'écart de son
  // point de contrôle, pour une courbe du second degré) ; 0 pour un tracé droit.
  const FILS_V1 = {
    s1: [[14.5, 30.6], [12.4, 14.6], [40.9, 9]], s2: [[30.75, 30.6], [40.2, 28.6], [46, 17.4]], s3: [[46.5, 30.6], [46, 17.4]],
    s4: [[18.6, 16.7], [40.9, 9]], s5: [[26.7, 16.7], [40.9, 9]], s6: [[34.8, 16.7], [40.9, 9]], s7: [[57, 16.1], [51.05, 9]], s8: [[84.3, 30.1], [51.05, 9]],
  }
  const geometrie = el => {
    if (el.localName === 'line') return { ancres: [['x1', 'y1'], ['x2', 'y2']].map(([x, y]) => [+el.getAttribute(x), +el.getAttribute(y)]), fleche: 0 }
    if (el.localName === 'polyline') return { ancres: el.getAttribute('points').trim().split(/\s+/).map(p => p.split(',').map(Number)), fleche: 0 }
    const jetons = el.getAttribute('d').match(/[MLQ]|-?\d*\.?\d+(?:e-?\d+)?/g), ancres = [], fleches = [0]
    for (let i = 0; i < jetons.length;) {
      const c = jetons[i++]
      if (c === 'Q') {
        const ctrl = [+jetons[i], +jetons[i + 1]], b = [+jetons[i + 2], +jetons[i + 3]]; i += 4
        fleches.push(ecartALaDroite(ctrl, ancres.at(-1), b) / 2); ancres.push(b)
      } else { ancres.push([+jetons[i], +jetons[i + 1]]); i += 2 }
    }
    return { ancres, fleche: Math.max(...fleches) }
  }
  const fils = m => Object.fromEntries(Object.keys(FILS_V1).map(id => [id, geometrie(m.$('#' + id))]))
  const memesAncres = (lu, id) => lu.ancres.length === FILS_V1[id].length && lu.ancres.every((p, i) => dist(p, FILS_V1[id][i]) < 0.01)

  it('les fils partent mous (au gel juste après leur départ) et finissent tendus à la fin de B16, entre les punaises de la v1', async () => {
    // témoin : la v1 trace chaque fil droit d'emblée
    for (const [i, id] of [[0, 's1'], [3, 's4'], [7, 's8']]) {
      const lu = (await gele(FIL0 + i * FIL_PAS + 100, fils))[id]
      expect(lu.fleche, `${id} mou au départ`).toBeGreaterThan(0.6)
      expect(memesAncres(lu, id), `${id} : ${JSON.stringify(lu.ancres)}`).toBe(true)
    }
    const fin = await gele(B17 - 30, fils)
    for (const id of Object.keys(FILS_V1)) {
      expect(fin[id].fleche, `${id} tendu`).toBeLessThan(0.01)
      expect(memesAncres(fin[id], id), `${id} : ${JSON.stringify(fin[id].ancres)}`).toBe(true)
    }
  })

  it('molle puis nette : une fois tracé, le fil se tend d\'un coup, en 300 ms au plus', async () => {
    const m = await monter()
    await vi.advanceTimersByTimeAsync(FIL0)
    const releve = []
    for (let t = 0; t <= 1000; t += 10) { releve.push([t, geometrie(m.$('#s1')).fleche]); await vi.advanceTimersByTimeAsync(10) }
    expect(m.handle.kit.errors).toEqual([])
    m.handle.cancel()
    const max = Math.max(...releve.map(([, f]) => f))
    const debut = releve.find(([t, f]) => t > 0 && f < 0.95 * max), fin = releve.find(([, f], i) => i > 0 && f < 0.01 && releve[i - 1][1] >= 0.01)
    expect(max, 'jamais mou').toBeGreaterThan(0.6)
    expect(releve.find(([t]) => t === 100)[1], 'mou pendant son tracé').toBeGreaterThan(0.95 * max)
    expect(debut, 'ne se tend jamais').toBeTruthy()
    expect(debut[0], 'se tend avant d\'être tracé').toBeGreaterThanOrEqual(300)
    expect(fin, 'pas tendu dans la seconde').toBeTruthy()
    expect(fin[0] - debut[0], 'se tend trop lentement').toBeLessThanOrEqual(300)
    expect(releve.at(-1)[1]).toBe(0)
  })

  it('effets atténués : les fils sont tracés droits d\'emblée', async () => {
    const lu = await gele(FIL0 + 100, fils, true)
    expect(lu.s1.fleche).toBe(0)
    expect(memesAncres(lu.s1, 's1')).toBe(true)
  })

  const recul = m => { const t = (m.$('#wall').style.transform || '').match(/translateZ\(\s*([-\d.e]+)cqw/); return t ? +t[1] : 0 }

  it('le mur encaisse l\'arrivée du « ? » : repoussé juste après l\'impact, revenu ensuite ; immobile en atténué', async () => {
    expect(await gele(IMPACT + 100, recul), 'le mur ne bouge pas à l\'impact').toBeLessThan(-0.3)
    expect(await gele(IMPACT + 1000, m => m.$('#wall').style.transform)).toBe('')
    expect(await gele(IMPACT + 100, recul, true)).toBe(0)
  })

  it('aucun élément neuf ne porte fc : les 8 fiches de la v1, tout du long (compteur « 8 / 8 »)', async () => {
    const m = await monter()
    const vus = new Set()
    for (let t = 0; t < 66000; t += 500) {
      await vi.advanceTimersByTimeAsync(500)
      if (!m.root.querySelector('#st')) break
      vus.add([...m.root.querySelectorAll('.fc')].map(e => e.id).join(','))
    }
    m.handle.cancel()
    expect([...vus]).toEqual([FICHES_V1.join(',')])
  })
})

describe('B17-B18 : deux lumières, les trois points, les tampons qui bavent', () => {
  const froid = m => { const f = m.$('#pro-froid'); return f && getComputedStyle(f).opacity }

  it('la lueur froide du téléphone éclaire le mur, contre l\'ambre de la lampe, tant qu\'il est tenu devant le tableau', async () => {
    expect(await gele(B16 + 500, froid), 'aucune lueur froide').toBe('0')
    expect(await gele(B12 + 500, froid), 'la lueur sur le mur pendant que le téléphone est à la fenêtre').toBe('0')
    expect(await gele(B17 + 1500, froid)).toBe('1')
    expect(await gele(B19 + 300, froid)).toBe('0')
    const { regles } = lireCss(lireScene('prologue-b').css)
    const fond = regles.filter(r => r.selecteurs.some(s => /\.froid\b/.test(s))).flatMap(r => r.declarations).filter(([p]) => /^background/.test(p)).map(([, v]) => v).join(' ')
    expect(fond.replace(/\s/g, ''), 'écran froid, la lumière nommée').toContain('157,184,255')
  })

  const points = m => {
    const p = m.$('#pro-pts')
    return p && { visible: getComputedStyle(p).display !== 'none', n: p.querySelectorAll('i').length,
      animes: [...p.querySelectorAll('i')].filter(i => /pro-pts/.test(getComputedStyle(i).animation)).length }
  }

  it('trois points « en train d\'écrire » entre les deux messages, une fois le premier tapé, jusqu\'au second', async () => {
    const m = await monter()
    await vi.advanceTimersByTimeAsync(B17)
    let paru = null, parti = null, tape = null
    for (let t = B17; t < B18 + 1000; t += 20) {
      await vi.advanceTimersByTimeAsync(20)
      const lu = points(m)
      expect(lu, 'aucun indicateur').toBeTruthy()
      if (paru === null && lu.visible) { paru = t + 20; tape = m.$('#sm1').textContent; expect(lu).toEqual({ visible: true, n: 3, animes: 3 }) }
      if (paru !== null && parti === null && !lu.visible) parti = t + 20
    }
    expect(m.handle.kit.errors).toEqual([])
    m.handle.cancel()
    expect(paru, 'jamais paru').not.toBeNull()
    expect(tape, 'paru avant la fin du premier message').toBe('Je te donne les noms. Toi, tu as le fusil.')
    expect(Math.abs(parti - BM2), `parti à ${parti} ms`).toBeLessThanOrEqual(20)
  })

  it('effets atténués : les trois points restent fixes', async () => {
    expect(await gele(B17 + 3500, points, true)).toEqual({ visible: true, n: 3, animes: 0 })
  })

  it('les tampons bavent : encre commune (masque de .k-encre) et encre accumulée au bord', () => {
    const { regles } = lireCss(lireScene('prologue-b').css)
    const decl = Object.fromEntries(regles.filter(r => r.selecteurs.includes('.pro .mt')).flatMap(r => r.declarations))
    expect(decl['mask-image']).toBe('var(--k-encre)')
    expect(decl['-webkit-mask-image']).toBe('var(--k-encre)')
    expect(decl['mask-size']).toBe('10cqw 10cqw')
    expect(decl['-webkit-mask-size']).toBe('10cqw 10cqw')
    expect(decl['box-shadow'] || '').toMatch(/^inset\b/)
  })

  it('l\'avatar reste « ? » une fois le contact enregistré « ANTON »', async () => {
    const lu = await gele(B19 + 100, m => [m.$('#ph1 .sav').textContent, m.$('#ph1sn').textContent])
    expect(lu).toEqual(['?', '« ANTON »'])
  })
})

describe('B19 : la tournée du réticule', () => {
  // Centres des dossiers sur le mur (cqw), dans l'ordre des missions : 01 (départ de la v1), 02, 03, 04 (HALDER, au
  // milieu des trois officiers), 05, puis 06, le « ? » (arrivée de la v1). Centre de la photo de chaque fiche (--x, --y,
  // --w de la fiche, photo en 4:5 sous 0,45 cqw de marge).
  const DOSSIERS = [[14.5, 35.8], [30.75, 35.5], [46.5, 35.8], [26.7, 20.8], [57, 21.6], [46, 7]]
  // centre du réticule sur le mur : sa place de départ (--rx, --ry) plus sa translation
  const centreRet = m => {
    const r = m.$('#ret'), cs = getComputedStyle(r)
    const t = (r.style.transform || cs.transform || '').match(/translate\(\s*([-\d.e]+)cqw\s*,\s*([-\d.e]+)cqw\s*\)/)
    return [parseFloat(cs.getPropertyValue('--rx')) + (t ? +t[1] : 0), parseFloat(cs.getPropertyValue('--ry')) + (t ? +t[2] : 0)]
  }
  // relevé toutes les 10 ms, de 100 ms avant le départ à 100 ms après l'arrivée : [t depuis le départ, centre]
  const tournee = async reducedMotion => {
    const m = await monter({ reducedMotion })
    await vi.advanceTimersByTimeAsync(TOUR - 100)
    const pts = []
    for (let t = -100; t <= TOUR_MS + 100; t += 10) { pts.push([t, centreRet(m)]); await vi.advanceTimersByTimeAsync(10) }
    expect(m.handle.kit.errors).toEqual([])
    m.handle.cancel()
    return pts
  }
  const a = (pts, t) => pts.find(([u]) => u === t)[1]

  it('le réticule ne paraît jamais sur le « ? » avant sa tournée, même entre deux tâches, avec ou sans l\'option', async () => {
    // .ret.q pose l'arrivée (pose de repos) ; le premier dessin de la tournée le ramène sur MARKOV. Faits dans deux
    // tâches, le navigateur peut peindre entre les deux une image du réticule sur le « ? ». Le MutationObserver est
    // servi entre deux tâches (les faux minuteurs rendent la main aux microtâches après chaque minuteur) : là où une
    // image peut se peindre, il relève la place du réticule.
    // témoin : la scène de C8 (f9264f5), où .q et la tournée partent de deux repères au même instant
    for (const reducedMotion of [false, true]) {
      const m = await monter({ reducedMotion })
      await vi.advanceTimersByTimeAsync(TOUR - 100)
      const vus = []
      const obs = new MutationObserver(() => vus.push([Math.round(performance.now() - m.t0), centreRet(m)]))
      obs.observe(m.$('#ret'), { attributes: true, attributeFilter: ['class', 'style'] })
      await vi.advanceTimersByTimeAsync(200)
      obs.disconnect()
      expect(m.handle.kit.errors).toEqual([])
      m.handle.cancel()
      expect(vus.length, 'le réticule ne part pas').toBeGreaterThan(0)
      for (const [t, p] of vus) expect(dist(p, DOSSIERS[0]), `${reducedMotion ? 'atténué, ' : ''}à ${t} ms : ${JSON.stringify(p)}`).toBeLessThan(2)
    }
  })

  it('gelé à mi-tournée (1 300 ms après le départ), le réticule est sur le 3e dossier, VOSKO', async () => {
    // témoin : la diagonale de la v1 (left et top en transition), entière au gel : le réticule y est déjà sur le « ? »
    const p = await gele(TOUR + TOUR_MS / 2, centreRet)
    expect(dist(p, DOSSIERS[2]), JSON.stringify(p)).toBeLessThan(0.3)
  })

  it('même départ, même arrivée, même durée (2,6 s), en passant par les six dossiers dans l\'ordre des missions', async () => {
    const pts = await tournee(false)
    expect(dist(a(pts, -20), DOSSIERS[0])).toBeLessThan(0.01)
    expect(dist(a(pts, TOUR_MS + 20), DOSSIERS[5])).toBeLessThan(0.01)
    expect(dist(a(pts, TOUR_MS - 40), DOSSIERS[5]), 'arrivé avant 2,6 s').toBeGreaterThan(0.02)
    let i = 0
    const visites = DOSSIERS.slice(1).map(d => { i = pts.findIndex(([, p], j) => j > i && dist(p, d) < 0.15); return i < 0 ? null : pts[i][0] })
    expect(visites.every(v => v !== null), JSON.stringify(visites)).toBe(true)
    expect(visites.slice(1).every((v, j) => v > visites[j]), JSON.stringify(visites)).toBe(true)
  })

  // Les étapes, chacune du dernier instant posé sur un dossier au premier instant posé sur le suivant (la première
  // depuis le départ, recul compris ; la dernière jusqu'à la fin du relevé, dépassement compris).
  const etapes = pts => {
    const pose = (j, d) => dist(pts[j][1], d) < 0.02
    let depart = pts.findIndex(([, p]) => dist(p, DOSSIERS[0]) > 0.02) - 1
    return DOSSIERS.slice(1).map((d, k) => {
      const arrivee = pts.findIndex((_, j) => j > depart && pose(j, d))
      const fin = k === 4 ? pts.length - 1 : arrivee
      const e = { a: DOSSIERS[k], b: d, pts: pts.slice(depart, fin + 1).map(([, p]) => p) }
      if (k < 4) { let j = arrivee; while (j + 1 < pts.length && pose(j + 1, d)) j++; depart = j }
      return e
    })
  }

  it('chaque étape suit un arc (point de contrôle décalé de 2 à 4 cqw), avec accélération et décélération', async () => {
    for (const [k, e] of etapes(await tournee(false)).entries()) {
      expect(e.pts.length, `étape ${k + 1} introuvable`).toBeGreaterThan(5)
      const fleche = Math.max(...e.pts.map(p => ecartALaDroite(p, e.a, e.b)))
      expect(fleche, `étape ${k + 1} : flèche`).toBeGreaterThanOrEqual(0.9)
      expect(fleche, `étape ${k + 1} : flèche`).toBeLessThanOrEqual(2.1)
      const v = e.pts.slice(1).map((p, j) => dist(p, e.pts[j]))
      const moy = l => l.reduce((s, x) => s + x, 0) / l.length, vmax = Math.max(...v)
      expect(moy(v.slice(0, 3)), `étape ${k + 1} : départ`).toBeLessThan(0.5 * vmax)
      expect(moy(v.slice(-3)), `étape ${k + 1} : arrivée`).toBeLessThan(0.5 * vmax)
    }
  })

  it('un petit recul avant le départ, un seul dépassement, à l\'arrivée finale', async () => {
    const pts = await tournee(false), es = etapes(pts)
    const premier = pts.find(([, p]) => dist(p, DOSSIERS[0]) > 0.05)
    expect(premier, 'le réticule ne part pas').toBeTruthy()
    expect(avancee(premier[1], DOSSIERS[0], DOSSIERS[1]), 'le réticule part sans reculer').toBeLessThan(0)
    const recul = Math.min(...es[0].pts.map(p => avancee(p, DOSSIERS[0], DOSSIERS[1])))
    expect(recul).toBeGreaterThanOrEqual(-1.5)
    expect(recul).toBeLessThanOrEqual(-0.4)
    for (const [k, e] of es.entries()) {
      const plusLoin = Math.max(...e.pts.map(p => avancee(p, e.a, e.b))) - dist(e.a, e.b)
      if (k < 4) expect(plusLoin, `étape ${k + 1} : dépassement`).toBeLessThanOrEqual(0.05)
      else { expect(plusLoin, 'arrivée finale sans dépassement').toBeGreaterThanOrEqual(0.4); expect(plusLoin).toBeLessThanOrEqual(1.5) }
    }
  })

  it('effets atténués : la diagonale de la v1, même départ, même arrivée, 2,6 s', async () => {
    const pts = await tournee(true)
    for (const [t, p] of pts) expect(ecartALaDroite(p, DOSSIERS[0], DOSSIERS[5]), `hors de la diagonale à ${t} ms`).toBeLessThan(0.05)
    const L = dist(DOSSIERS[0], DOSSIERS[5]), mi = avancee(a(pts, TOUR_MS / 2), DOSSIERS[0], DOSSIERS[5]) / L
    expect(mi, 'à mi-course').toBeGreaterThan(0.35)
    expect(mi).toBeLessThan(0.65)
    expect(dist(a(pts, -20), DOSSIERS[0])).toBeLessThan(0.01)
    expect(dist(a(pts, TOUR_MS + 20), DOSSIERS[5])).toBeLessThan(0.01)
  })
})

// Tâche LINE (décision de Rayan du 3 décembre 2026 : le jeu ne s'appelle plus SNIPER mais LINE, « ligne de visée mais
// en même temps ligne de non retour »). Le carton-titre reste le temps fort du prologue, en trois mouvements, un seul
// style (le réticule du mur, la ligne de visée) : l'entrée, le réticule du mur se referme sur le centre du trait qui
// s'étire (C8), et LINE s'ouvre depuis ce point en suivant le trait, L et E d'abord, I et N dans leur sillage, chaque
// lettre en arc, sans qu'aucune ne repasse sur une autre ; la tenue, le carton pousse lentement jusqu'au noir ; la sortie, la ligne file du trait jusqu'aux deux bords de
// l'image avant le noir (la ligne de visée devient la ligne qu'on ne repasse pas). Instants de la scène : le mot entier
// à 600 ms du titre (fin de son fondu, comme dans la v1), la poussée du titre au noir tombé (2 600 ms de B20), la ligne
// de 1 750 à 2 100 ms de B20, quand le noir part (K.black, repère de la v1).
const MOT = TITRE + 600, NOIR = B20 + 2100, NOIR_TOMBE = B20 + 2600, FIL = B20 + 1750, FIL_MS = 350

describe('B20 : le carton-titre, LINE (le réticule se referme sur le trait, le mot s\'ouvre depuis lui, la ligne file jusqu\'aux bords)', () => {
  const reticule = m => { const r = m.$('#pro-tret'); return r && { echelle: fonction(r, 'scale'), opacite: opacite(r) ?? 0, dansLeTrait: !!r.closest('#title .ln') } }

  it('le réticule se contracte pendant que le trait du titre s\'étire, au centre du trait', async () => {
    const debut = await gele(TITRE + 20, reticule)
    expect(debut, 'aucun réticule au titre').toBeTruthy()
    expect(debut.dansLeTrait).toBe(true)
    expect(debut.opacite).toBeGreaterThan(0.9)
    expect(debut.echelle).toBeGreaterThan(1.2)
    const milieu = await gele(TITRE + 400, reticule)
    expect(milieu.echelle).toBeGreaterThan(0.15 * debut.echelle)
    expect(milieu.echelle).toBeLessThan(0.85 * debut.echelle)
    expect((await gele(TITRE + 900, reticule)).opacite).toBe(0)
  })

  it('effets atténués : pas de réticule qui se contracte', async () => {
    for (const t of [TITRE + 20, TITRE + 400]) {
      const lu = await gele(t, reticule, true)
      expect(lu, 'aucun réticule au titre').toBeTruthy()
      expect(lu.opacite).toBe(0)
    }
  })

  // Corps et espacement du mot, lus dans la feuille de la scène (la dernière déclaration de la règle du titre). Courier
  // New, chasse fixe : chaque signe avance de 0,6 em, l'espacement s'ajoute après chacun.
  const regleT2 = () => {
    const { regles } = lireCss(lireScene('prologue-b').css)
    const lu = p => regles.filter(r => r.selecteurs.includes('.pro .title .t2')).flatMap(r => r.declarations).filter(([q]) => q === p).map(([, v]) => v).at(-1)
    return { corps: lu('font-size'), espacement: lu('letter-spacing'), retrait: lu('padding-left') }
  }
  const lettres = m => [...m.root.querySelectorAll('#title .t2 span')].map(s => opacite(s) ?? +getComputedStyle(s).opacity)
  // pose d'une lettre : opacité, décalages posés par le dessin (translateX en em du corps du mot, lu ici : le motif de
  // fonction() prendrait le « e » de « em » pour un exposant ; translateY en cqw), 0 sans décalage
  const enEm = s => { const x = (s.style.transform || '').match(/translateX\(\s*(-?[\d.]+)em\s*\)/); return x ? +x[1] : 0 }
  const poses = m => [...m.root.querySelectorAll('#title .t2 span')].map(s => ({
    o: opacite(s) ?? +getComputedStyle(s).opacity, x: enEm(s), y: fonction(s, 'translateY') }))

  it('le titre du jeu est LINE, quatre lettres (et plus SNIPER)', async () => {
    const m = await monter()
    expect(m.$('#title .t2').textContent).toBe('LINE')
    expect(m.root.querySelectorAll('#title .t2 span')).toHaveLength(4)
    expect(m.$('#title .t1').textContent).toBe('PROLOGUE')
    m.handle.cancel()
  })

  it('espacement revu pour quatre lettres : LINE est aussi large que le trait (30 cqw, à 1,5 cqw près), plus gros que SNIPER, centré sous le réticule', () => {
    // témoin : la règle de SNIPER (corps du kit, 5,2 cqw ; espacement de 0,5 em) : LINE n'y ferait que 20,3 cqw
    const { corps, espacement, retrait } = regleT2()
    expect(corps ?? 'absent', 'corps du mot dans la scène').toMatch(/^[\d.]+cqw$/)
    expect(espacement ?? 'absent').toMatch(/^[\d.]+em$/)
    const fs = parseFloat(corps), ls = parseFloat(espacement)
    expect(fs, 'plus gros que le corps du kit (5,2 cqw)').toBeGreaterThan(5.2)
    expect(Math.abs((4 * 0.6 + 3 * ls) * fs - 30), `largeur ${((4 * 0.6 + 3 * ls) * fs).toFixed(2)} cqw`).toBeLessThanOrEqual(1.5)
    // l'espacement qui suit la dernière lettre est rendu à gauche : le mot reste centré sur le trait et son réticule
    expect(retrait).toBe(espacement)
  })

  it('LINE s\'ouvre depuis le centre du trait : L et E d\'abord, puis I et N dans leur sillage, symétriques, chacun parti du réticule', async () => {
    // témoin : SNIPER (C8), lettre par lettre de gauche à droite, chacune montée sur place
    const ls = parseFloat(regleT2().espacement), pas = 0.6 + ls
    expect((await gele(TITRE + 50, poses)).map(p => p.o)).toEqual([0, 0, 0, 0])
    // au premier dessin de chaque paire, chaque lettre est encore presque au centre du mot : décalée de sa distance au
    // centre (1,5 pas pour L et E, un demi-pas pour I et N)
    const [L0, , , E0] = await gele(TITRE + 120, poses)
    expect(L0.x, JSON.stringify(L0)).toBeGreaterThan(0.9 * 1.5 * pas)
    expect(E0.x, JSON.stringify(E0)).toBeLessThan(-0.9 * 1.5 * pas)
    const [, I0, N0] = await gele(TITRE + 200, poses)
    expect(I0.x, JSON.stringify(I0)).toBeGreaterThan(0.9 * 0.5 * pas)
    expect(N0.x, JSON.stringify(N0)).toBeLessThan(-0.9 * 0.5 * pas)
    // en route : la paire du bord devant la paire du milieu, en miroir l'une de l'autre
    const p = await gele(TITRE + 300, poses), [L, I, N, E] = p
    expect(L.o, JSON.stringify(p)).toBeGreaterThan(I.o)
    expect(I.o, JSON.stringify(p)).toBeGreaterThan(0)
    expect(N.o).toBeCloseTo(I.o, 3)
    expect(E.o).toBeCloseTo(L.o, 3)
    expect(L.x, JSON.stringify(p)).toBeGreaterThan(I.x)
    expect(I.x, JSON.stringify(p)).toBeGreaterThan(0)
    expect(N.x).toBeCloseTo(-I.x, 3)
    expect(E.x).toBeCloseTo(-L.x, 3)
  })

  it('les lettres ne se croisent jamais en s\'ouvrant : L, I, N, E dans l\'ordre, de gauche à droite, à chaque instant', async () => {
    // témoin : la première entrée de LINE (I et N partis 80 ms avant L et E, du même point) : L et E repassaient
    // par-dessus I et N, « II NE » à 350 ms du titre (capture shots/line/v2, 63 640 ms)
    const pas = 0.6 + parseFloat(regleT2().espacement)
    for (let t = TITRE + 100; t <= MOT; t += 20) {
      const p = await gele(t, poses)
      // place de chaque lettre visible sur le trait, en em depuis le centre du mot : sa place de repos plus son décalage
      const x = p.map((l, i) => (i - 1.5) * pas + l.x).filter((_, i) => p[i].o > 0)
      for (let i = 0; i + 1 < x.length; i++) expect(x[i], `à ${t - TITRE} ms du titre : ${x.map(v => v.toFixed(3)).join(' ')}`).toBeLessThanOrEqual(x[i + 1] + 1e-3)
    }
  })

  it('chaque lettre glisse en arc, pas en ligne droite : elle monte en s\'écartant et se pose à plat sur sa place', async () => {
    // décalages mesurés depuis la place de la lettre : une ligne droite garderait le même rapport y / x tout du long
    const [a] = await gele(TITRE + 300, poses), [b] = await gele(TITRE + 500, poses)
    expect(a.y, JSON.stringify(a)).toBeGreaterThan(0)
    expect(b.x, JSON.stringify(b)).toBeGreaterThan(0)
    expect(b.y / b.x, JSON.stringify([a, b])).toBeLessThan(0.5 * a.y / a.x)
  })

  it('LINE est entier, chaque lettre à sa place, quand le titre a fini de paraître (fondu de 0,6 s du kit) : lisible 1,5 s avant le noir', async () => {
    // Dans la v1, le mot paraissait avec le titre et y était entier à la fin de son fondu (1 350 ms de B20), 750 ms
    // avant le noir (K.black à 2 100 ms), qui tombe en 0,5 s
    for (const t of [MOT + 10, TITRE + 1200]) {
      const p = await gele(t, poses)
      expect(p.map(l => l.o), `à ${t} ms`).toEqual([1, 1, 1, 1])
      expect(p.every(l => l.x === 0 && l.y === 0), JSON.stringify(p)).toBe(true)
    }
  })

  it('le style de base des lettres de LINE est leur pose de repos (visibles) : le script les cache au titre, puis les révèle', () => {
    // §3.3, « captures qui ne mentent pas » : le style de base est la pose de repos ; sans le script, LINE paraît
    // avec le titre, comme dans la v1
    const { regles } = lireCss(lireScene('prologue-b').css)
    const opacites = regles.filter(r => r.selecteurs.some(s => /\.title\b.*\.t2\b.*\bspan\b/.test(s))).flatMap(r => r.declarations).filter(([p]) => p === 'opacity').map(([, v]) => +v)
    expect(opacites.filter(o => o < 1), 'lettres cachées par la feuille').toEqual([])
  })

  it('effets atténués : LINE paraît d\'un seul fondu, avec le titre, sans glisser (aucun réticule à attendre)', async () => {
    const pendant = await gele(TITRE + 150, poses, true)
    expect(pendant).toHaveLength(4)
    expect(new Set(pendant.map(l => l.o)).size, JSON.stringify(pendant)).toBe(1)
    expect(pendant[0].o).toBeGreaterThan(0)
    expect(pendant[0].o).toBeLessThan(1)
    expect(pendant.every(l => l.x === 0 && l.y === 0), JSON.stringify(pendant)).toBe(true)
    expect(await gele(TITRE + 350, lettres, true)).toEqual([1, 1, 1, 1])
  })

  // la tenue : l'échelle du carton (#title), posée par le dessin
  const echelle = m => fonction(m.$('#title'), 'scale')

  it('tenue vivante : le carton pousse lentement, de 1 à 1,03 (courbe douce), du titre au noir tombé, sans à-coup', async () => {
    // témoin : la v1 et C8, carton fixe du titre au noir
    const s = []
    for (const t of [TITRE + 20, MOT + 10, TITRE + 1000, NOIR, NOIR_TOMBE - 20]) s.push(await gele(t, echelle))
    expect(s[0], 'départ en douceur : le relais du réticule du mur n\'en bouge pas').toBeLessThan(1.002)
    for (let i = 1; i < s.length; i++) expect(s[i], JSON.stringify(s)).toBeGreaterThan(s[i - 1])
    expect(s[3], JSON.stringify(s)).toBeGreaterThan(1.015)
    expect(s[4], JSON.stringify(s)).toBeLessThanOrEqual(1.03)
    // courbe douce, jamais à vitesse constante : au quart de la poussée, 0,156 du chemin (0,25 en linéaire)
    const quart = await gele(TITRE + (NOIR_TOMBE - TITRE) / 4, echelle)
    expect((quart - 1) / 0.03).toBeCloseTo(0.156, 1)
  })

  it('effets atténués : le carton ne pousse pas (la même échelle du titre au noir)', async () => {
    const s = []
    for (const t of [TITRE + 20, MOT + 10, NOIR]) s.push(await gele(t, echelle, true))
    expect(new Set(s).size, JSON.stringify(s)).toBe(1)
  })

  // la sortie : deux traits, un de chaque côté du trait du titre, qui filent jusqu'aux bords de l'image
  const fils = m => ['#pro-filg', '#pro-fild'].map(sel => {
    const e = m.$(sel)
    return e && { sx: fonction(e, 'scaleX'), o: opacite(e) ?? +getComputedStyle(e).opacity, dansLeTrait: !!e.closest('#title .ln') }
  })

  it('sortie : la ligne file du trait jusqu\'aux deux bords de l\'image, puis le noir tombe (ligne de visée, ligne de non-retour)', async () => {
    // témoin : la v1 et C8, rien après le mot que le noir
    const avant = await gele(FIL - 20, fils)
    expect(avant.every(Boolean), 'ligne introuvable').toBe(true)
    for (const f of avant) {
      expect(f.dansLeTrait).toBe(true)
      expect(f.sx === 0 || f.o === 0, JSON.stringify(avant)).toBe(true)
    }
    const [g, d] = await gele(FIL + FIL_MS / 3, fils)
    expect(g.sx, JSON.stringify([g, d])).toBeGreaterThan(0.3)
    expect(g.sx).toBeLessThan(1)
    expect(d.sx).toBeCloseTo(g.sx, 3)
    expect(g.o).toBeGreaterThan(0.5)
    for (const f of await gele(NOIR + 10, fils)) expect(f, 'arrivée aux bords').toMatchObject({ sx: 1, o: 1 })
  })

  // Où la ligne s'arrête. Sous Vitest, rien n'est mis en page : la géométrie se lit dans les feuilles, en cqw (l'image
  // fait 100 cqw de large). Pour chaque élément, la déclaration que le navigateur retient parmi les règles du kit du jeu
  // puis de la scène qui le prennent au gel (!important d'abord, puis la plus précise, puis la dernière), le style posé
  // en ligne par le script avant toute règle sans !important ; null si rien ne la déclare.
  const declaree = (regles, el, prop) => {
    const prises = regles.flatMap((r, ordre) => {
      const sels = r.selecteurs.filter(s => !pseudoElement(s) && el.matches(s))
      const d = r.declarations.filter(([p]) => p === prop).at(-1)
      return sels.length && d ? [{ poids: Math.max(...sels.map(specificite)), ordre, valeur: d[1], importante: !!d[2] }] : []
    }).sort((x, y) => x.importante - y.importante || x.poids - y.poids || x.ordre - y.ordre)
    const retenue = prises.at(-1), enLigne = el.style.getPropertyValue(prop)
    return retenue?.importante ? retenue.valeur : enLigne || (retenue?.valeur ?? null)
  }
  // longueur CSS en cqw : 0, n cqw, n % (de `cent` cqw), ou leur somme dans un calc() ; NaN pour toute autre forme
  const longueur = (v, cent) => {
    let reste = String(v ?? '').trim().replace(/^calc\((.*)\)$/, '$1').trim(), total = 0
    if (!reste) return NaN
    for (let premier = true; reste; premier = false) {
      const t = /^([+-]?)\s*(\d*\.?\d+)(cqw|%)?\s*/.exec(reste)
      if (!t || (!premier && !t[1]) || (!t[3] && +t[2] !== 0)) return NaN
      total += (t[1] === '-' ? -1 : 1) * +t[2] * (t[3] === '%' ? cent / 100 : 1)
      reste = reste.slice(t[0].length)
    }
    return total
  }
  // ce que la géométrie de la ligne prend en compte ; tout autre décalage déclaré la ferait mentir
  const LUES = {
    carton: ['position', 'inset', 'display', 'flex-direction', 'align-items', 'transform-origin'],
    trait: ['position', 'width', 'align-self'],
    moitie: ['position', 'width', 'left', 'right', 'transform-origin'],
  }
  const IGNOREES = {
    carton: ['left', 'right', 'width', 'margin', 'margin-left', 'margin-right', 'padding', 'padding-left', 'padding-right', 'translate', 'zoom'],
    trait: ['left', 'right', 'margin', 'margin-left', 'margin-right', 'transform', 'translate', 'scale', 'zoom', 'order'],
    moitie: ['margin', 'margin-left', 'margin-right', 'translate', 'scale', 'zoom'],
  }

  it('la ligne va vraiment d\'un bord à l\'autre de l\'image : chaque moitié part du bout du trait centré et dépasse le bord', async () => {
    // témoins (relecture de LINE) : la scène retouchée pour l'essai, le carton aligné à gauche, le trait raccourci à
    // 20 cqw, le trait décalé par une marge ; scaleX et largeur des moitiés restaient bons, la ligne s'arrêtait avant
    // un bord
    const regles = [...lireCss(KITS[0].css).regles, ...lireCss(lireScene('prologue-b').css).regles]
    const lu = await gele(NOIR + 10, m => {
      const lire = (el, quoi) => Object.fromEntries([...LUES[quoi], ...IGNOREES[quoi]].map(p => [p, declaree(regles, el, p)]))
      const titre = m.$('#title')
      return {
        carton: { ...lire(titre, 'carton'), echelle: fonction(titre, 'scale'), transform: titre.style.transform },
        trait: lire(m.$('#title .ln'), 'trait'),
        g: lire(m.$('#pro-filg'), 'moitie'), d: lire(m.$('#pro-fild'), 'moitie'),
        sx: [fonction(m.$('#pro-filg'), 'scaleX'), fonction(m.$('#pro-fild'), 'scaleX')],
      }
    })
    const { carton, trait, g, d } = lu
    // ce que la mesure ne suit pas n'est déclaré nulle part (ou neutre)
    const neutre = (p, v) => v === null || v === 'none' || (v === 'auto' && /^(?:left|right)$/.test(p)) || longueur(v, 100) === 0
    for (const [quoi, genre, decl] of [['carton', 'carton', carton], ['trait', 'trait', trait], ['moitié gauche', 'moitie', g], ['moitié droite', 'moitie', d]]) {
      expect(IGNOREES[genre].filter(p => !neutre(p, decl[p])).map(p => `${p}: ${decl[p]}`), `${quoi} décalé autrement : la mesure ne le suit pas`).toEqual([])
    }
    // le carton couvre l'image, range ses lignes en colonne et ne fait que pousser depuis son centre (échelle seule)
    expect(carton, JSON.stringify(carton)).toMatchObject({ position: 'absolute', inset: '0', display: 'flex', 'flex-direction': 'column', 'transform-origin': null })
    expect(carton.transform, 'le carton ne fait que pousser').toMatch(/^(?:scale\([\d.]+\))?$/)
    expect(carton.echelle).toBeGreaterThanOrEqual(1)
    // le trait est le repère des deux moitiés ; sa place dans l'image suit l'alignement du carton (ou le sien)
    expect(trait.position, 'repère des moitiés').toBe('relative')
    const W = longueur(trait.width, 100)
    const aligne = trait['align-self'] && trait['align-self'] !== 'auto' ? trait['align-self'] : carton['align-items']
    const place = { center: (100 - W) / 2, 'flex-start': 0, start: 0, 'flex-end': 100 - W, end: 100 - W }[aligne] ?? NaN
    // chaque moitié part du bout du trait (dedans, au recouvrement près : 5 cqw au plus) et file depuis lui
    expect([g.position, d.position]).toEqual(['absolute', 'absolute'])
    expect([g.left, d.right], 'chaque moitié placée par son bout intérieur').toEqual([null, null])
    const gInt = W - longueur(g.right, W), gExt = gInt - longueur(g.width, W)
    const dInt = longueur(d.left, W), dExt = dInt + longueur(d.width, W)
    expect(gInt, `bout intérieur de la moitié gauche à ${gInt} cqw du début du trait`).toBeGreaterThanOrEqual(0)
    expect(gInt).toBeLessThanOrEqual(5)
    expect(W - dInt, `bout intérieur de la moitié droite à ${W - dInt} cqw de la fin du trait`).toBeGreaterThanOrEqual(0)
    expect(W - dInt).toBeLessThanOrEqual(5)
    expect([g['transform-origin'], d['transform-origin']], 'chacune file depuis le trait').toEqual(['100% 50%', '0 50%'])
    // arrivées (scaleX de 1), chacune dépasse son bord : position dans l'image, le carton poussé depuis son centre
    expect(lu.sx).toEqual([1, 1])
    const image = x => 50 + carton.echelle * (place + x - 50)
    const lieu = `trait de ${W} cqw à ${place} cqw du bord gauche (${aligne}), poussé à ${carton.echelle}`
    expect(image(gExt), `la moitié gauche s'arrête à ${image(gExt).toFixed(2)} cqw du bord gauche ; ${lieu}`).toBeLessThanOrEqual(0)
    expect(image(dExt), `la moitié droite s'arrête à ${(100 - image(dExt)).toFixed(2)} cqw du bord droit ; ${lieu}`).toBeGreaterThanOrEqual(100)
    // et le trait est centré : le réticule du mur s'y referme, LINE s'ouvre depuis lui
    expect(place + W / 2, lieu).toBeCloseTo(50, 3)
  })

  it('effets atténués : la ligne paraît en fondu, déjà aux bords, sans filer', async () => {
    const pendant = await gele(FIL + 150, fils, true)
    expect(pendant.every(Boolean), 'ligne introuvable').toBe(true)
    for (const f of pendant) {
      expect(f.sx, JSON.stringify(pendant)).toBe(1)
      expect(f.o, JSON.stringify(pendant)).toBeGreaterThan(0)
      expect(f.o, JSON.stringify(pendant)).toBeLessThan(1)
    }
    for (const f of await gele(NOIR + 10, fils, true)) expect(f).toMatchObject({ sx: 1, o: 1 })
  })
})
