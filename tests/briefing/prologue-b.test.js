import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { createHash } from 'node:crypto'
import { playCinematic } from '../../src/briefing/index.js'
import { lireScene, lireCss, contraste, sur, decomposer, simples, pseudoElement, decouper } from './analyse-scenes.js'

// Prologue B, le téléphone (B1 à B13), cinématiques v2 (spec §3.4, « Prologue B » ; plan, tâche C7) : l'onde qui
// raconte le message, la main qui se crispe, ★ le silence habité (veille sur la photo de famille, buée des
// respirations, photo de l'appui nette), la lumière qui tremble au vibreur, « CHIFFRÉ » qui se brouille, la trace de la
// voix, la vignette rouge des bornes, l'avatar qui rougeoie, le canal refermé en une ligne, l'accolade à l'encre, le
// raccord de l'écran vers la lampe du mur. Même durée, mêmes répliques, mêmes repères : tests/briefing/montage.test.js
// (G1 à G3) ; le reste du prologue B (8 / 8 fiches, ANTON, radio éteinte) : tests/briefing/scenes.test.js.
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
const [B1, , B3, B4, B5, B6, , B8, , , B11, B12, B13, , , , B17] =
  [0, 5152, 8272, 10500, 14300, 17600, 21466, 23608, 26482, 28712, 31128, 32528, 35328, 38828, 41928, 44628, 48928, 53328, 57628, 62540]
// Repères de la v1 : la piste lue part à 1 700 ms (vmbar.play) ; la veille (ph1.dim) à 500 ms de B4 ; les respirations
// à 900 et 2 500 ms de B4 ; les vibreurs de l'appel à 0, 280, 900, 1 180, 1 800 et 2 080 ms de B5 ; le décroché à
// 2 650 ms de B5 ; ANTON (ph1.ant) à 1 800 ms de B6 ; « les bornes » (sWin.red) à 1 700 ms de B8 ; le raccroché au
// début de B11 ; la deuxième ligne du numéro (lg2) à 1 400 ms de B12, REFUSÉ (lgt) à 2 100 ms ; la coupure vers le mur
// à 2 700 ms de B13.
const PISTE = B1 + 1700, PISTE_MS = 8500, BARRES = 34
const VEILLE = B4 + 500, RESPIRATIONS = [B4 + 900, B4 + 2500]
const VIBREURS = [0, 280, 900, 1180, 1800, 2080].map(t => B5 + t), DECROCHE = B5 + 2650
const ANT = B6 + 1800, BORNES = B8 + 1700, COUPURE = B13 + 2700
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

describe('B6 à B10 : la trace de la voix, l\'avatar qui rougeoie, la vignette des bornes', () => {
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

  it('à « les bornes », une vignette rouge se resserre des bords (K.anim) ; en atténué, un fondu sans mouvement', async () => {
    const avant = await gele(BORNES - 100, vignette)
    expect(avant, 'aucune vignette').toBeTruthy()
    expect(avant.opacite).toBe('0')
    const pendant = await gele(BORNES + RESSERRE / 4, vignette)
    expect(pendant.opacite).toBe('1')
    expect(pendant.echelle).toBeGreaterThan(1.05)
    const fin = await gele(BORNES + RESSERRE + 50, vignette)
    expect(fin.echelle).toBe(1)
    expect(pendant.echelle).toBeLessThan((await gele(BORNES + 50, vignette)).echelle)
    expect((await gele(BORNES + 50, vignette, true)).echelle).toBe(1)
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
