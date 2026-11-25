// Pluie du jeu : celle de l'enquête du prologue (src/prologue/ambience.js) et de la mission du port (src/audio.js).
// Sortie telle quelle de l'ambiance de l'enquête (tâche J1 du lot 5, spec
// docs/superpowers/specs/2026-10-28-lot5-poids-design.md §3.6, ligne 1) : audio.js, chargé au démarrage, ne tire plus
// l'enquête ni le kit des cinématiques. Même graine, même bruit.
import { generateur } from '../shot/acoustics.js'

// Pluie de l'enquête, reprise par la mission du port (M3, src/audio.js ; spec du lot 2, §3.5) : un bruit en boucle,
// filtré en bruissement, qui monte en monteeS jusqu'à niveau, puis s'éteint en fonduS à l'arrêt, sur la destination
// donnée (celle du jeu : son volume général s'applique). 6 s de bruit : une boucle de 2 s s'entendait se répéter. Une
// pluie ne sert qu'une fois : start puis stop ; sans contexte audio en marche, elle reste muette (start rend faux).
// Son bruit vient d'un générateur à graine fixe, pas de Math.random : la pluie ne tire pas dans le hasard du jeu (à
// graine dans les captures), que le contexte tourne ou non (relecture de T6 du lot 2 : 6 s à 48 kHz, 288 000 tirages).
const RAIN_S = 6
const RAIN_GRAINE = 0x5eed9a1e
export function createRain(audio) {
  const c = audio && audio.ctx ? audio.ctx : null
  let rain = null, over = false
  return {
    start({ niveau = 0.06, monteeS = 2 } = {}) {
      if (over || rain || !c || c.state !== 'running') return false
      const buf = c.createBuffer(1, c.sampleRate * RAIN_S, c.sampleRate)
      const hasard = generateur(RAIN_GRAINE)
      const d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = hasard() * 2 - 1
      const src = c.createBufferSource(); src.buffer = buf; src.loop = true
      const band = c.createBiquadFilter(); band.type = 'bandpass'; band.frequency.value = 1400; band.Q.value = 0.5
      const high = c.createBiquadFilter(); high.type = 'highpass'; high.frequency.value = 380
      const g = c.createGain(); g.gain.value = 0.0001
      src.connect(band); band.connect(high); high.connect(g); g.connect(audio.dest)
      try { g.gain.linearRampToValueAtTime(niveau, c.currentTime + monteeS) } catch (e) { /* contexte fermé */ }
      src.start()
      rain = { src, g }
      return true
    },
    // fonduS : 0,3 s pour l'enquête, le temps du fondu de la nappe pour une mission. Le fondu a perdu 60 dB quand la
    // source s'arrête, au bout de fonduS (constante de temps fonduS / ln 1000) : avant la relecture de T6 du lot 2, la
    // constante valait fonduS / 3,75, et la source s'arrêtait à 32 dB seulement sous le niveau de la pluie.
    stop({ fonduS = 0.3 } = {}) {
      over = true
      if (!rain) return
      const { src, g } = rain; rain = null
      // la montée peut être encore programmée : l'annuler d'abord, sinon elle reprend le dessus sur le fondu, mais en
      // gardant le niveau déjà atteint (cancelScheduledValues seul ramènerait le gain à 0,0001 : coupure sèche au lieu d'un fondu)
      try {
        const t = c.currentTime
        if (g.gain.cancelAndHoldAtTime) g.gain.cancelAndHoldAtTime(t)
        else { const v = g.gain.value; g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(v, t) }   // Firefox n'a pas cancelAndHoldAtTime
        g.gain.setTargetAtTime(0.0001, t, fonduS / Math.log(1000))
      } catch (e) { /* contexte fermé */ }
      setTimeout(() => { try { src.stop() } catch (e) { /* déjà arrêtée */ } try { g.disconnect() } catch (e) { /* déjà débranché */ } }, fonduS * 1000)
    },
  }
}
