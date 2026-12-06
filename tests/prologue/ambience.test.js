import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createAmbience, BUZZ } from '../../src/prologue/ambience.js'
import { estimate } from '../../src/briefing/kit.js'
import { createSound } from '../../src/briefing/sound.js'

const FAKE = { toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date', 'performance'] }
beforeEach(() => vi.useFakeTimers(FAKE))
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks() })

const param = () => ({ value: 0, setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn(), setTargetAtTime: vi.fn(), cancelScheduledValues: vi.fn() })
const node = () => ({ connect: vi.fn(), disconnect: vi.fn(), start: vi.fn(), stop: vi.fn(), gain: param(), frequency: param(), Q: param(), loop: false, buffer: null })
// hold : les gains offrent cancelAndHoldAtTime (Chrome) ; sans lui, comme Firefox, le fondu retombe sur cancelScheduledValues
function fakeAudio(state = 'running', { hold = false } = {}) {
  const ctx = { state, currentTime: 0, sampleRate: 100,
    createGain: vi.fn(() => { const n = node(); if (hold) n.gain.cancelAndHoldAtTime = vi.fn(); return n }), createOscillator: vi.fn(node), createBufferSource: vi.fn(node), createBiquadFilter: vi.fn(node),
    createBuffer: vi.fn((ch, length) => ({ length, getChannelData: () => new Float32Array(length) })) }
  return { ctx, dest: node() }
}
// vrai si le signal de n arrive jusqu'à dest en suivant ses branchements
const reaches = (n, dest, seen = new Set()) => n === dest || (!seen.has(n) && (seen.add(n), n.connect.mock.calls.some(([d]) => reaches(d, dest, seen))))

describe('le son de l\'enquête', () => {
  it('sans contexte audio, tout est muet et ne laisse aucun minuteur', async () => {
    const a = createAmbience(null)
    a.start(); a.setProximity(0.5); a.step(); a.tinnitus(); a.glitch(200, 0.7)
    expect(a.speak('Elle s\'est défendue.')).toBe(estimate('Elle s\'est défendue.'))
    await vi.advanceTimersByTimeAsync(5000)
    a.stop(); await vi.advanceTimersByTimeAsync(500)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('la pluie est une boucle continue branchée sur la destination du jeu', () => {
    const audio = fakeAudio()
    const a = createAmbience(audio); a.start()
    // les bruits du kit (grincement de la porte) bouclent aussi, mais programment leur arrêt dès leur création ; la pluie, non
    const rain = audio.ctx.createBufferSource.mock.results.map(r => r.value)
      .filter(s => s.loop && s.start.mock.calls.length && !s.stop.mock.calls.length)
    expect(rain).toHaveLength(1)
    expect(reaches(rain[0], audio.dest)).toBe(true)
    expect(audio.dest.connect).not.toHaveBeenCalled()   // ce sont les nœuds qui se branchent sur dest, pas l'inverse
    a.stop()
  })

  it("la pluie boucle sur un bruit de 6 s (2 s se répétaient à l'oreille)", () => {
    const audio = fakeAudio()
    const a = createAmbience(audio); a.start()
    const [rain] = audio.ctx.createBufferSource.mock.results.map(r => r.value)
      .filter(s => s.loop && s.start.mock.calls.length && !s.stop.mock.calls.length)
    expect(rain.buffer.length).toBeGreaterThanOrEqual(6 * audio.ctx.sampleRate)
    a.stop()
  })

  // le gain de la pluie : source → passe-bande → passe-haut → gain
  const rainGain = audio => {
    const [rain] = audio.ctx.createBufferSource.mock.results.map(r => r.value)
      .filter(s => s.loop && s.start.mock.calls.length && !s.stop.mock.calls.length)
    return rain.connect.mock.calls[0][0].connect.mock.calls[0][0].connect.mock.calls[0][0].gain
  }
  // écart en décibels entre deux niveaux de gain
  const dB = (v, ref) => 20 * Math.log10(v / ref)

  // spec docs/superpowers/specs/2026-10-11-prologue-v2-design.md §4 : la pluie était trop forte (montée à 0,06)
  it('la pluie monte à la moitié de son ancien niveau (−6 dB environ), toujours audible', () => {
    const audio = fakeAudio()
    const a = createAmbience(audio); a.start()
    const g = rainGain(audio)
    expect(g.linearRampToValueAtTime).toHaveBeenCalledTimes(1)
    const [[level, at]] = g.linearRampToValueAtTime.mock.calls
    expect(at).toBe(2)                                               // la montée de 2 s ne change pas
    expect(dB(level, 0.06)).toBeGreaterThan(-7)                      // baissée d'environ 6 dB, pas éteinte
    expect(dB(level, 0.06)).toBeLessThan(-5)
    a.stop()
  })

  it("à l'arrêt, sans cancelAndHoldAtTime, le fondu de la pluie annule la montée puis repart du niveau atteint (pas de coupure sèche)", () => {
    const audio = fakeAudio()
    const a = createAmbience(audio); a.start()
    const g = rainGain(audio)
    audio.ctx.currentTime = 0.7; g.value = 0.01                      // en pleine montée de 2 s : la valeur lue est celle atteinte
    a.stop()
    expect(g.cancelScheduledValues).toHaveBeenCalledWith(0.7)
    expect(g.setValueAtTime).toHaveBeenCalledWith(0.01, 0.7)         // sans cela, cancelScheduledValues ramènerait le gain à 0,0001
    expect(g.setTargetAtTime).toHaveBeenCalledWith(0.0001, 0.7, expect.any(Number))
    const order = f => f.mock.invocationCallOrder[0]
    expect(order(g.cancelScheduledValues)).toBeLessThan(order(g.setValueAtTime))
    expect(order(g.setValueAtTime)).toBeLessThan(order(g.setTargetAtTime))
  })

  it("à l'arrêt, avec cancelAndHoldAtTime, le fondu de la pluie fige la montée à l'instant présent puis s'éteint", () => {
    const audio = fakeAudio('running', { hold: true })
    const a = createAmbience(audio); a.start()
    const g = rainGain(audio)
    audio.ctx.currentTime = 0.7; g.value = 0.01
    a.stop()
    expect(g.cancelAndHoldAtTime).toHaveBeenCalledWith(0.7)
    expect(g.cancelScheduledValues).not.toHaveBeenCalled()           // il remettrait le gain à sa valeur intrinsèque
    expect(g.setTargetAtTime).toHaveBeenCalledWith(0.0001, 0.7, expect.any(Number))
    expect(g.cancelAndHoldAtTime.mock.invocationCallOrder[0]).toBeLessThan(g.setTargetAtTime.mock.invocationCallOrder[0])
  })

  // Tâche J1 du lot 5 : la pluie passe dans src/sons/pluie.js, même graine, même bruit. Empreinte relevée dans Chrome
  // avant le déplacement (48 kHz : 288 000 échantillons, FNV-1a des bits du canal), la même qu'au port
  // (tests/audio.test.js) ; non-régression, verte avant comme après, vue rouge par mutation de la graine.
  it("même graine, même bruit : à 48 kHz, 6 s d'échantillons dont l'empreinte est celle relevée dans Chrome avant J1", () => {
    const audio = fakeAudio()
    audio.ctx.sampleRate = 48000
    audio.ctx.createBuffer = vi.fn((ch, length) => { const d = new Float32Array(length); return { length, getChannelData: () => d } })
    const a = createAmbience(audio); a.start()
    const [rain] = audio.ctx.createBufferSource.mock.results.map(r => r.value)
      .filter(s => s.loop && s.start.mock.calls.length && !s.stop.mock.calls.length)
    const bruit = rain.buffer.getChannelData(0)
    expect(bruit.length).toBe(288000)
    expect(Array.from(bruit.slice(0, 4))).toEqual([0.5157279968261719, -0.1628197878599167, -0.24342080950737, 0.4465349316596985])
    const mots = new Uint32Array(bruit.slice().buffer)
    let h = 0x811c9dc5
    for (let i = 0; i < mots.length; i++) h = Math.imul(h ^ mots[i], 0x01000193)
    expect((h >>> 0).toString(16)).toBe('faa8ad3d')
    a.stop()
  })

  // Tâche J1 du lot 5 : une seule pluie dans le jeu, celle de src/sons/pluie.js, que la mission du port reprend
  // (src/audio.js) ; l'ambiance de l'enquête l'importe au lieu d'en garder une copie (lecture des sources).
  it("la pluie de l'enquête est celle du port : createRain importée de src/sons/pluie.js, pas définie ici", () => {
    const source = readFileSync(resolve(__dirname, '../../src/prologue/ambience.js'), 'utf8')
    expect(source).toMatch(/^import \{[^}]*\bcreateRain\b[^}]*\} from '\.\.\/sons\/pluie\.js'/m)
    expect(source).not.toMatch(/function createRain\b/)
  })

  it('le cœur bat plus vite près du salon', async () => {
    const count = async p => {
      const audio = fakeAudio(); const a = createAmbience(audio); a.start(); a.setProximity(p)
      const before = audio.ctx.createOscillator.mock.calls.length
      await vi.advanceTimersByTimeAsync(10000)
      const n = audio.ctx.createOscillator.mock.calls.length - before
      a.stop(); await vi.advanceTimersByTimeAsync(500)
      return n
    }
    expect(await count(1)).toBeGreaterThan(await count(0))
  })

  // spec prologue v2 §4 : le cœur était trop fort ; celui des cinématiques (le battement du kit) ne change pas
  it('le cœur bat à 0,6 fois le niveau du battement des cinématiques (−4,5 dB environ), toujours audible', async () => {
    // les deux coups d'un battement : les gains créés pendant le battement, leur niveau de crête
    const peaks = (audio, beat) => {
      const before = audio.ctx.createGain.mock.results.length
      return beat().then(() => audio.ctx.createGain.mock.results.slice(before).map(r => r.value.gain.linearRampToValueAtTime.mock.calls[0][0]))
    }
    const ref = fakeAudio()
    const kit = createSound(ref, { every: () => 0, stopEvery: () => {} })
    const cine = await peaks(ref, async () => kit.heart())
    const audio = fakeAudio(); const a = createAmbience(audio); a.start()
    const oscs = audio.ctx.createOscillator.mock.results.length
    const inv = await peaks(audio, () => vi.advanceTimersByTimeAsync(950))   // premier battement à 0,9 s, le suivant 1,15 s après
    expect(cine).toHaveLength(2)
    expect(inv).toHaveLength(2)
    inv.forEach((p, i) => {
      expect(dB(p, cine[i])).toBeGreaterThan(-5.5)                   // baissé d'environ 4,5 dB, pas éteint
      expect(dB(p, cine[i])).toBeLessThan(-3.5)
    })
    for (const o of audio.ctx.createOscillator.mock.results.slice(oscs).map(r => r.value)) expect(reaches(o, audio.dest)).toBe(true)
    a.stop(); kit.destroy(); await vi.advanceTimersByTimeAsync(500)
  })

  it('speak fait parler Viktor le temps estimé, puis se tait', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5)                    // babil déterministe : une syllabe tous les 125 ms
    const audio = fakeAudio(); const a = createAmbience(audio)
    const before = audio.ctx.createOscillator.mock.calls.length
    const ms = a.speak('Ils voulaient que je sache.')
    expect(ms).toBe(estimate('Ils voulaient que je sache.'))
    await vi.advanceTimersByTimeAsync(ms + 50)
    const n = audio.ctx.createOscillator.mock.calls.length
    expect(n).toBeGreaterThan(before)                                  // Viktor a parlé pendant la réplique
    await vi.advanceTimersByTimeAsync(1000)
    expect(audio.ctx.createOscillator.mock.calls.length).toBe(n)     // plus de syllabes après la réplique
    a.stop()
  })

  it('hush() coupe la voix en cours et annule son arrêt programmé ; sans voix ou après l\'arrêt, sans effet', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5)
    const audio = fakeAudio(); const a = createAmbience(audio)
    a.speak('Elles étaient là. Ma femme. Ma fille.')
    await vi.advanceTimersByTimeAsync(400)
    const n = audio.ctx.createOscillator.mock.calls.length
    expect(n).toBeGreaterThan(0)
    a.hush()
    expect(vi.getTimerCount()).toBe(0)                               // ni babil, ni arrêt programmé
    await vi.advanceTimersByTimeAsync(5000)
    expect(audio.ctx.createOscillator.mock.calls.length).toBe(n)
    expect(() => { a.hush(); a.stop(); a.hush() }).not.toThrow()
    expect(() => createAmbience(null).hush()).not.toThrow()
  })

  it('une nouvelle réplique fait d\'abord taire la précédente : un seul babil, un seul arrêt programmé', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5)
    const audio = fakeAudio(); const a = createAmbience(audio)
    const hush = vi.spyOn(a, 'hush')
    a.speak('Ce jour-là, j\'avais oublié mon téléphone.')
    await vi.advanceTimersByTimeAsync(300)
    a.speak('Elle ne dormait jamais sans lui.')
    expect(hush).toHaveBeenCalledTimes(2)
    expect(vi.getTimerCount()).toBe(2)
    a.stop()
  })

  // la vibration du téléphone (spec docs/superpowers/specs/2026-10-11-enquete-fin-design.md §3.1 et §3.6)
  const created = (audio, kind, from = 0) => audio.ctx[kind].mock.results.slice(from).map(r => r.value)
  const counts = audio => ['createOscillator', 'createGain', 'createBiquadFilter', 'createBufferSource'].map(k => audio.ctx[k].mock.results.length)
  const since = (audio, before) => ['createOscillator', 'createGain', 'createBiquadFilter', 'createBufferSource'].flatMap((k, i) => created(audio, k, before[i]))

  it('buzz() : une salve de bourdonnement jusqu\'à la destination du jeu, ses nœuds débranchés dès la salve finie', async () => {
    const audio = fakeAudio(); const a = createAmbience(audio)
    const before = counts(audio)
    a.buzz()
    const nodes = since(audio, before)
    const sources = created(audio, 'createOscillator', before[0])
    expect(sources.length).toBeGreaterThan(0)
    for (const s of sources) { expect(s.start).toHaveBeenCalled(); expect(reaches(s, audio.dest)).toBe(true) }
    expect(nodes.some(n => n.disconnect.mock.calls.length)).toBe(false)     // la salve joue
    await vi.advanceTimersByTimeAsync(BUZZ.salve * 1000 - 20)
    expect(nodes.some(n => n.disconnect.mock.calls.length)).toBe(false)     // elle joue encore
    await vi.advanceTimersByTimeAsync(100)
    for (const n of nodes) expect(n.disconnect).toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
    a.stop()
  })

  it('buzz() sans contexte, ou après l\'arrêt : muet, sans minuteur', async () => {
    const a = createAmbience(null)
    a.buzz()
    expect(vi.getTimerCount()).toBe(0)
    const audio = fakeAudio(); const b = createAmbience(audio)
    b.stop(); await vi.advanceTimersByTimeAsync(400)
    const before = counts(audio)
    b.buzz()
    expect(since(audio, before)).toHaveLength(0)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('stop() pendant une salve : la vibration est débranchée elle aussi, aucun minuteur restant', async () => {
    const audio = fakeAudio(); const a = createAmbience(audio)
    const before = counts(audio)
    a.buzz()
    const nodes = since(audio, before)
    const gains = nodes.filter(n => n.connect.mock.calls.some(([d]) => d === audio.dest))
    expect(gains.length).toBeGreaterThan(0)
    a.stop()
    await vi.advanceTimersByTimeAsync(400)
    for (const g of gains) expect(g.disconnect).toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('stop() coupe tout : nœuds débranchés après le fondu, aucun minuteur restant, idempotent', async () => {
    const audio = fakeAudio(); const a = createAmbience(audio)
    a.start(); a.speak('Elle ne dormait jamais sans lui.')
    a.stop(); a.stop()
    await vi.advanceTimersByTimeAsync(400)
    const gains = audio.ctx.createGain.mock.results.map(r => r.value).filter(g => g.connect.mock.calls.some(([d]) => d === audio.dest))
    for (const g of gains) expect(g.disconnect).toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
    a.start(); a.step()                                              // après l'arrêt : sans effet, sans erreur
    expect(vi.getTimerCount()).toBe(0)
  })
})
