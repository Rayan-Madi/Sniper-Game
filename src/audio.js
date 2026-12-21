// Sons synthétiques via Web Audio API — pas de fichiers externes
import { SON, PLUIE, FETE } from './shot/tuning.js'
import { impulseResponse } from './shot/acoustics.js'
import { createRain } from './sons/pluie.js'

let ctx = null
let master = null
let masterVolume = 0.7

function getCtx() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)()
    master = ctx.createGain()
    master.gain.value = masterVolume
    master.connect(ctx.destination)
  }
  return ctx
}

// Nœud de sortie commun (tous les sons passent par le master)
function out() {
  getCtx()
  return master
}

export function setMasterVolume(v) {
  masterVolume = Math.max(0, Math.min(1, v))
  if (master) master.gain.value = masterVolume
}

// vers : les nœuds où le son part (le maître seul par défaut ; le maître et l'écho de la carte, sorties()).
function tone(freq, type, duration, gainStart, gainEnd, delay = 0, vers = null) {
  const c   = getCtx()
  const osc = c.createOscillator()
  const g   = c.createGain()
  osc.connect(g)
  for (const d of vers || [out()]) g.connect(d)
  osc.type = type
  osc.frequency.setValueAtTime(freq, c.currentTime + delay)
  g.gain.setValueAtTime(gainStart, c.currentTime + delay)
  g.gain.exponentialRampToValueAtTime(Math.max(gainEnd, 0.001), c.currentTime + delay + duration)
  osc.start(c.currentTime + delay)
  osc.stop(c.currentTime + delay + duration + 0.01)
}

function noise(duration, gainStart, delay = 0, filterFreq = 800, filterType = 'bandpass', vers = null) {
  const c    = getCtx()
  const size = Math.max(1, Math.floor(c.sampleRate * duration))
  const buf  = c.createBuffer(1, size, c.sampleRate)
  const data = buf.getChannelData(0)
  for (let i = 0; i < size; i++) data[i] = Math.random() * 2 - 1
  const src  = c.createBufferSource()
  const g    = c.createGain()
  const filt = c.createBiquadFilter()
  filt.type  = filterType
  filt.frequency.value = filterFreq
  src.buffer = buf
  src.connect(filt); filt.connect(g)
  for (const d of vers || [out()]) g.connect(d)
  g.gain.setValueAtTime(gainStart, c.currentTime + delay)
  g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + delay + duration)
  src.start(c.currentTime + delay)
  src.stop(c.currentTime + delay + duration + 0.01)
  return { src, g, filt }
}

// Respiration : noise filtré avec montée (inspire) puis descente (expire)
function breathPuff(duration, peakGain, filterFreq) {
  const c    = getCtx()
  const size = Math.max(1, Math.floor(c.sampleRate * duration))
  const buf  = c.createBuffer(1, size, c.sampleRate)
  const data = buf.getChannelData(0)
  for (let i = 0; i < size; i++) data[i] = Math.random() * 2 - 1
  const src  = c.createBufferSource()
  const g    = c.createGain()
  const filt = c.createBiquadFilter()
  filt.type  = 'bandpass'
  filt.frequency.value = filterFreq
  filt.Q.value = 0.7
  src.buffer = buf
  src.connect(filt); filt.connect(g); g.connect(out())
  const t = c.currentTime
  g.gain.setValueAtTime(0.001, t)
  g.gain.linearRampToValueAtTime(peakGain, t + duration * 0.4)   // inspire
  g.gain.linearRampToValueAtTime(0.001, t + duration)            // expire
  src.start(t)
  src.stop(t + duration + 0.01)
}

// ─── Écho de la carte (spec du lot 2, §3.5) ───────────────────────────
// Une ConvolverNode par mission, montée avec sa carte (mountEcho, main.js) et chargée de la réponse impulsionnelle de
// son acoustique (src/shot/acoustics.js) : le départ du coup et les impacts lointains y sont envoyés à SON.echoDb, sa
// sortie va au maître. Démontée avec la mission (unmountEcho) : nœuds débranchés, réponse lâchée.
let echo = null   // { acoustique, envoi, conv }

export function mountEcho(acoustique) {
  unmountEcho()
  const c = getCtx()
  const ir = impulseResponse(acoustique, c.sampleRate)
  if (!ir) return   // menu, PvP : pas d'écho
  const buf = c.createBuffer(ir.canaux.length, ir.length, c.sampleRate)
  ir.canaux.forEach((d, i) => buf.getChannelData(i).set(d))
  const conv = c.createConvolver()
  conv.buffer = buf
  const envoi = c.createGain()
  envoi.gain.value = 10 ** (SON.echoDb / 20)
  envoi.connect(conv); conv.connect(master)
  echo = { acoustique, envoi, conv }
}

export function unmountEcho() {
  if (!echo) return
  const { envoi, conv } = echo
  echo = null
  envoi.disconnect(); conv.disconnect()
  try { conv.buffer = null } catch (e) { /* navigateur qui refuse : la réponse part avec le nœud */ }
}

// Où part un son du tir : le maître, et l'écho de la carte s'il y en a un et que le son y va.
const sorties = versEcho => (versEcho && echo ? [out(), echo.envoi] : [out()])

// ─── Sons du jeu ───────────────────────────────────────────────────────
// Le départ du coup part aussi vers l'écho de la carte, détonation comme crack ; au silencieux de même.
export function playShot() {
  const vers = sorties(true)
  // Détonation grave + crack haute fréquence
  noise(0.08, 1.2, 0, 800, 'bandpass', vers)
  tone(80,  'sawtooth', 0.15, 0.6, 0.001, 0, vers)
  tone(220, 'square',   0.04, 0.3, 0.001, 0, vers)
  // « Crack » supersonique (spec du lot 2, §3.5) : la balle franchit le mur du son, un claquement sec et aigu de 20 ms
  noise(0.02, 0.5, 0, 3500, 'highpass', vers)
  // Queue de réverbération simulée
  noise(0.3, 0.15, 0.08, 800, 'bandpass', vers)
}

// Sons de l'arrivée de la balle (spec du lot 2, §3.5), au niveau d'un impact entendu de loin : bien sous le tir. Le
// calendrier (src/shot/soundPlan.js) dit lequel, quand (delay, s) et s'il part vers l'écho (vers) ; k est le niveau
// réglé pour la matière (SON.impactDb, src/shot/tuning.js), appliqué à chaque composante de la recette.
const IMPACTS = {
  // chair : un coup mat et sourd, sans note
  'impact-chair': (delay, vers, k) => {
    noise(0.025, 0.3 * k, delay, 1100, 'bandpass', vers)        // la claque de l'impact
    noise(0.11, 0.45 * k, delay, 380, 'lowpass', vers)          // le corps, sourd
    tone(95, 'sine', 0.12, 0.35 * k, 0.001, delay, vers)
  },
  // métal : claquement sec, puis la tôle qui sonne (trois notes inharmoniques qui s'éteignent)
  'impact-metal': (delay, vers, k) => {
    noise(0.012, 0.45 * k, delay, 4200, 'highpass', vers)
    tone(1870, 'sine', 0.35, 0.12 * k, 0.001, delay, vers)
    tone(2710, 'sine', 0.25, 0.08 * k, 0.001, delay, vers)
    tone(4130, 'sine', 0.16, 0.05 * k, 0.001, delay, vers)
  },
  // pierre : éclat sec, puis les débris qui s'effritent
  'impact-pierre': (delay, vers, k) => {
    noise(0.04, 0.45 * k, delay, 2600, 'bandpass', vers)
    noise(0.14, 0.16 * k, delay + 0.012, 900, 'bandpass', vers)
  },
  // bois : un « toc » creux
  'impact-bois': (delay, vers, k) => {
    noise(0.05, 0.38 * k, delay, 1100, 'bandpass', vers)
    tone(260, 'triangle', 0.09, 0.25 * k, 0.001, delay, vers)
  },
  // sol : un souffle de terre et de poussière
  'impact-sol': (delay, vers, k) => {
    noise(0.18, 0.3 * k, delay, 700, 'lowpass', vers)
    noise(0.05, 0.1 * k, delay, 1800, 'bandpass', vers)
  },
}

// Joue le calendrier de l'arrivée d'une balle (planShotSounds, src/shot/soundPlan.js) : [{ son, at, echo }], at en
// secondes à partir de maintenant, au niveau réglé pour sa matière. Un son inconnu est ignoré.
export function playShotSounds(plan) {
  for (const { son, at, echo: versEcho } of plan) {
    const jouer = IMPACTS[son]
    if (jouer) jouer(Math.max(0, at), sorties(versEcho), 10 ** ((SON.impactDb?.[son.slice('impact-'.length)] ?? 0) / 20))
  }
}

// Culasse (spec du lot 2, §3.3) : la boucle de main.js joue l'ouverture puis la fermeture aux instants de
// src/shot/bolt.js. Bruits métalliques brefs, bien sous le niveau du tir.
export function playBoltOpen() {
  noise(0.025, 0.22, 0, 3200)                 // levier relevé : clic sec
  noise(0.09, 0.08, 0.05, 1800)               // culasse tirée : frottement du métal
  tone(1250, 'square', 0.02, 0.06, 0.001, 0.13)   // butée arrière
}

export function playBoltClose() {
  noise(0.08, 0.08, 0, 1600)                  // culasse poussée
  noise(0.03, 0.25, 0.09, 3600)               // verrouillage : claquement
  tone(900, 'square', 0.03, 0.08, 0.001, 0.09)
}

export function playSilencedShot() {
  // Son mat, court
  const vers = sorties(true)
  noise(0.04, 0.35, 0, 800, 'bandpass', vers)
  tone(120, 'sine', 0.06, 0.2, 0.001, 0, vers)
}

export function playAlert() {
  // Alarme pulsante
  for (let i = 0; i < 3; i++) {
    tone(880, 'square', 0.1, 0.3, 0.001, i * 0.22)
    tone(660, 'square', 0.1, 0.2, 0.001, i * 0.22 + 0.11)
  }
}

export function playGameOver() {
  // Descente dramatique
  tone(440, 'sine', 0.4, 0.5, 0.001)
  tone(330, 'sine', 0.5, 0.4, 0.001, 0.35)
  tone(220, 'sine', 0.7, 0.4, 0.001, 0.75)
}

export function playLevelClear() {
  // Montée triomphante
  const notes = [523, 659, 784, 1047]
  notes.forEach((f, i) => tone(f, 'sine', 0.18, 0.35, 0.001, i * 0.14))
}

export function playCivilKill() {
  // Son choquant — dissonance
  tone(200, 'sawtooth', 0.5, 0.6, 0.001)
  tone(201, 'sawtooth', 0.5, 0.6, 0.001)
}

// Un battement de cœur (lub-dub) — bien grave et présent
function heartbeat(intensity) {
  const g = 0.4 + intensity * 0.7
  tone(50, 'sine', 0.14, g, 0.001, 0)
  tone(42, 'sine', 0.16, g * 0.85, 0.001, 0.15)
}

// ─── Système respiration + cœur lié au stress ───────────────────────────
// Appelé chaque frame depuis le game loop : updateStressAudio(dt, stress, scoped)
let breathTimer = 0
let heartTimer  = 0
let holdingBreath = false

export function setHoldingBreath(v) { holdingBreath = v }

export function updateStressAudio(dt, stress, scoped) {
  if (!scoped) { breathTimer = 0; heartTimer = 0; return }

  // ── Respiration ── (toujours audible dès qu'on vise)
  if (holdingBreath) {
    // Apnée : on entend l'effort retenu une seule fois au début
    breathTimer = 0.6
  } else {
    breathTimer -= dt
    if (breathTimer <= 0) {
      // Intervalle plus court quand stressé (respiration rapide/haletante)
      const interval = 2.8 - stress * 1.9          // 2.8s calme → 0.9s paniqué
      breathTimer = interval
      const peak     = 0.18 + stress * 0.5         // bien plus fort qu'avant
      const dur      = 0.85 - stress * 0.4         // plus saccadé si stressé
      const freq     = 500 + stress * 900          // sifflement aigu sous stress
      breathPuff(dur, peak, freq)
      // Sous gros stress : double inspiration haletante
      if (stress > 0.7) breathPuff(dur * 0.5, peak * 0.7, freq * 1.2)
    }
  }

  // ── Battements de cœur (dès 25% de stress) ──
  if (stress > 0.25) {
    heartTimer -= dt
    if (heartTimer <= 0) {
      const bpmFactor = 1.5 - stress * 1.0         // intervalle entre battements
      heartTimer = Math.max(0.38, bpmFactor)
      heartbeat((stress - 0.25) / 0.75)
    }
  } else {
    heartTimer = 0
  }
}

// ─── Ambiance de mission (nappe grave discrète pendant le gameplay) ────
let ambTimer = null, ambGain = null
// Pluie de la mission du port (spec du lot 2, §3.5) : celle de l'enquête (createRain, src/sons/pluie.js), démarrée et
// coupée avec la nappe, en fondu aux deux bouts ; niveau et montée réglés dans src/shot/tuning.js (PLUIE).
let rain = null

// rain : la carte a sa pluie (le port, src/maps/m3-port.js) ; fete : la musique de la fête d'en face (M6, champ musique
// de la mission ; startFete). REVOIR LE BRIEFING les coupe avec la nappe, le retour les relance (la fête, si la panique
// ne l'a pas coupée : main.js).
export function startMissionAmbience({ rain: pluie = false, fete = false } = {}) {
  if (pluie && !rain) {
    const r = createRain({ ctx: getCtx(), dest: out() })
    if (r.start({ niveau: PLUIE.niveau, monteeS: PLUIE.monteeS })) rain = r   // contexte suspendu : pas de pluie, le départ suivant la relancera
  }
  if (fete) startFete()
  if (ambTimer) return
  const c = getCtx()
  ambGain = c.createGain()
  ambGain.gain.value = 0.0001
  ambGain.connect(master)
  ambGain.gain.linearRampToValueAtTime(0.16, c.currentTime + 3)
  const roots = [98, 87.3, 110, 82.4]   // sol grave mouvant
  let bar = 0
  const playBar = () => {
    const f = roots[bar % roots.length]
    for (const [freq, gn] of [[f, 0.5], [f * 1.5, 0.18], [f * 2.02, 0.1]]) {
      const osc = c.createOscillator(); const g = c.createGain()
      osc.type = 'sine'; osc.frequency.value = freq
      osc.connect(g); g.connect(ambGain)
      g.gain.setValueAtTime(0.0001, c.currentTime)
      g.gain.linearRampToValueAtTime(gn, c.currentTime + 1.6)
      g.gain.linearRampToValueAtTime(0.0001, c.currentTime + 5.2)
      osc.start(); osc.stop(c.currentTime + 5.3)
    }
    bar++
  }
  playBar()
  ambTimer = setInterval(playBar, 4800)
}

// Fondu de sortie (s), puis le gain est débranché du maître : sans cela, chaque mission laissait un nœud branché.
const AMB_FADE = 1.2
export function stopMissionAmbience() {
  stopRadio()   // la ligne d'Anton en cours se tait avec la mission
  couperFete(AMB_FADE)
  if (rain) { rain.stop({ fonduS: AMB_FADE }); rain = null }
  if (ambTimer) { clearInterval(ambTimer); ambTimer = null }
  if (ambGain) {
    const c = getCtx(), g = ambGain
    ambGain = null   // une relance crée sa propre nappe ; un second arrêt ne touche plus à celle-ci
    const end = c.currentTime + AMB_FADE
    g.gain.setValueAtTime(g.gain.value, c.currentTime)
    g.gain.linearRampToValueAtTime(0.0001, end)
    disconnectAt(c, g, end)
  }
}

// ─── La fête de M6 (spec du lot 3, §3, M6 : « fête audible et étouffée » ; tâche 3b.15) ───
// La basse de la fête d'en face, entendue de la verrière à travers la baie et la rue : un motif à quatre temps (un sinus
// à 55 Hz par temps, un sous-rythme à 110 Hz un temps sur deux), programmé mesure après mesure sur l'horloge audio, tout
// entier à travers un passe-bas (FETE.musique.passeBasHz) : on n'en entend que le grave. Son gain, branché au maître,
// monte en 1,5 s au niveau FETE.musique.niveau. Aucun hasard : la même mesure à chaque fois.
let fete = null   // { gain, filtre, minuteur, prochaine (l'instant de la mesure suivante, horloge audio) }
const FETE_MONTEE_S = 1.5
const TEMPS_S = 0.18   // durée d'un temps de basse : l'attaque, puis la chute
const FETE_AVANCE_S = 1.2   // les mesures programmées d'avance (s) : plus que le minuteur d'un onglet en arrière-plan

function startFete() {
  if (fete) return   // une seule fête à la fois
  const c = getCtx(), { niveau, tempoBpm, passeBasHz } = FETE.musique
  const gain = c.createGain(), filtre = c.createBiquadFilter()
  filtre.type = 'lowpass'; filtre.frequency.value = passeBasHz; filtre.Q.value = 0.7
  filtre.connect(gain); gain.connect(out())
  gain.gain.setValueAtTime(0.0001, c.currentTime)
  gain.gain.linearRampToValueAtTime(niveau, c.currentTime + FETE_MONTEE_S)
  const temps = 60 / tempoBpm, mesure = 4 * temps
  const coup = (freq, t, crete) => {
    const o = c.createOscillator(), g = c.createGain()
    o.type = 'sine'; o.frequency.value = freq
    g.gain.setValueAtTime(0.0001, t)
    g.gain.linearRampToValueAtTime(crete, t + 0.012)
    g.gain.exponentialRampToValueAtTime(0.0001, t + TEMPS_S)
    o.connect(g); g.connect(filtre)
    o.start(t); o.stop(t + TEMPS_S + 0.02)
  }
  const f = { gain, filtre, minuteur: null, prochaine: c.currentTime + 0.05 }
  // Les mesures programmées d'avance jusqu'à FETE_AVANCE_S devant l'horloge audio, à la suite l'une de l'autre : un
  // minuteur en retard (onglet en arrière-plan, minuteurs ralentis à 1 s) ne décale pas le tempo. Une horloge passée
  // devant la mesure suivante (contexte suspendu puis repris) repart de l'instant présent.
  const programmer = () => {
    if (f.prochaine < c.currentTime) f.prochaine = c.currentTime + 0.05
    while (f.prochaine < c.currentTime + FETE_AVANCE_S) {
      for (let k = 0; k < 4; k++) {
        coup(55, f.prochaine + k * temps, 1)
        if (k % 2 === 0) coup(110, f.prochaine + k * temps, 0.45)
      }
      f.prochaine += mesure
    }
  }
  programmer()
  f.minuteur = setInterval(programmer, 250)
  fete = f
}

// La foule panique, ou la cible est abattue (main.js, couperLaFete) : la musique tombe en fonduS, puis son gain est
// débranché du maître (fin du fondu à l'horloge audio) ; plus aucune mesure. Sans fête : rien.
export function couperFete(fonduS = FETE.musique.coupureS) {
  if (!fete) return
  const c = getCtx(), f = fete
  fete = null
  clearInterval(f.minuteur)
  const fin = c.currentTime + fonduS
  f.gain.gain.cancelScheduledValues(c.currentTime)
  f.gain.gain.setValueAtTime(f.gain.gain.value, c.currentTime)
  f.gain.gain.linearRampToValueAtTime(0.0001, fin)
  disconnectAt(c, f.gain, fin)
}

// ─── Voix radio d'Anton en mission (spec du lot 3, §2 g ; tâche A8) ───
// Les bips des cinématiques (src/briefing/sound.js, voice('radio')) le temps d'une ligne (src/campaign/radio.js) : un
// déclic, le souffle du canal, des syllabes synthétiques, un déclic de fin. Tout est programmé d'un coup sur l'horloge
// audio, dans un gain à elle branché au maître ; stopRadio() la coupe (la pause, une ligne suivante, et
// stopMissionAmbience : fin de mission, menu, briefing). Son hasard vient d'un générateur à graine (une graine par
// ligne), pas de Math.random : la voix ne tire pas dans le hasard du jeu, à graine dans les captures.
let radioVoix = null
let radioLignes = 0

// Générateur à graine (mulberry32) : une suite de nombres dans [0, 1).
function aGraine(graine) {
  let s = graine | 0
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function playRadio(dureeS) {
  stopRadio()
  const c = getCtx()
  const hasard = aGraine(0x5a7e + radioLignes++)
  const voix = c.createGain()
  voix.gain.value = 0.5
  voix.connect(out())
  radioVoix = voix
  const t0 = c.currentTime, fin = t0 + dureeS
  // Bruit du canal : 2 s à graine, en boucle
  const buf = c.createBuffer(1, Math.max(1, Math.floor(c.sampleRate * 2)), c.sampleRate)
  const data = buf.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = hasard() * 2 - 1
  const bruit = (debut, duree, niveau, freq, type, tenu = false) => {
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain()
    s.buffer = buf; s.loop = true
    f.type = type; f.frequency.value = freq
    if (tenu) g.gain.value = niveau
    else { g.gain.setValueAtTime(niveau, debut); g.gain.exponentialRampToValueAtTime(0.001, debut + duree) }
    s.connect(f); f.connect(g); g.connect(voix)
    s.start(debut); s.stop(debut + duree + (tenu ? 0 : 0.01))
  }
  bruit(t0, 0.09, 0.25, 3000, 'highpass')           // déclic d'ouverture
  bruit(t0, dureeS, 0.03, 2400, 'bandpass', true)   // souffle du canal
  // Syllabes : une place toutes les 125 ms, parfois un silence (une respiration), parfois rien
  let silenceJusqua = t0
  for (let t = t0; t < fin - 0.05; t += 0.125) {
    if (t < silenceJusqua) continue
    if (hasard() < 0.12) { silenceJusqua = t + 0.25 + hasard() * 0.4; continue }
    if (hasard() > 0.8) continue
    const duree = Math.min(0.05 + hasard() * 0.11, fin - t)
    const f0 = (82 + hasard() * 45) * (1 + hasard() * 0.25)
    const o = c.createOscillator(), bande = c.createBiquadFilter(), passeBas = c.createBiquadFilter(), g = c.createGain()
    bande.type = 'bandpass'; bande.frequency.value = 1150; bande.Q.value = 1.4
    passeBas.type = 'lowpass'; passeBas.frequency.value = 2200
    o.type = 'sawtooth'
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f0 * 0.85, t + 0.11)
    g.gain.setValueAtTime(0.001, t)
    g.gain.linearRampToValueAtTime(0.5 + hasard() * 0.4, t + 0.015)
    g.gain.exponentialRampToValueAtTime(0.001, t + duree)
    o.connect(bande); bande.connect(passeBas); passeBas.connect(g); g.connect(voix)
    o.start(t); o.stop(t + duree + 0.02)
  }
  bruit(fin, 0.07, 0.18, 2600, 'highpass')          // déclic de fin
}

export function stopRadio() {
  if (radioVoix) { radioVoix.disconnect(); radioVoix = null }
}

// Débranche node quand l'horloge audio a passé end (fin d'un fondu). Le minuteur peut tomber avant l'horloge audio, en
// retard sur l'horloge de la page : on attend alors encore. Contexte arrêté (suspendu, fermé) : rien ne joue, on
// débranche tout de suite.
function disconnectAt(c, node, end) {
  setTimeout(() => {
    if (c.state === 'running' && c.currentTime < end) return disconnectAt(c, node, end)
    node.disconnect()
  }, Math.max(0, end - c.currentTime) * 1000 + 50)
}

// Contexte et nœud maître partagés : les cinématiques s'y branchent pour suivre le volume du jeu.
export function audioContext() { return getCtx() }
export function masterNode() { return out() }

// État du son de la mission, pour les vérifications (__son() en développement, scripts/verif-mission.mjs) : l'écho
// monté (son acoustique, ou null), la pluie, la nappe, la fête de M6, l'état du contexte (sans le créer).
export function audioState() {
  return { contexte: ctx ? ctx.state : null, echo: echo ? echo.acoustique : null, pluie: !!rain, nappe: !!ambTimer, fete: !!fete }
}
