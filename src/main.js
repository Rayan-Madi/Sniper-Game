import * as THREE from 'three'
import { initScene, scene, camera, renderer, ambient, sun, fill, applyRenderQuality, setLighting } from './scene.js'
import { showScope, closeScope, hideScope, isVisible, isScopeReady, updateScope, getScopeFov, getScopeOpenness, setZoom, getZoom, getEffectiveZoom, setStress, setSteady, updateTremble, getTrembleOffset, getTrembleMrad, drawScope, resizeScope, shotGlow, setBoltProgress, setZero, setTelemetre } from './scope.js'
import { NPC, STATES, setNpcShadows } from './npc.js'
import { getStats, state as upgradeState, UPGRADES, saveProgress, loadProgress, resetProgress, markBriefingSeen, markPrologueSeen, resetCampaignFlags } from './upgrades.js'
import { MAP_BUILDERS, buildMenuDecor, updateMapAmbient, makeJeep, isMapObject, solidMeshes, vitres, setSolidTint, clearMap, getObstacles } from './maps/index.js'
import { missionFor, resoudreAncres, nombreDeCivils, castingDesCivils } from './campaign/missions/index.js'
import { optionsDeCible, optionsDeGarde, optionsDeCivil, nombreDeGardes } from './campaign/apparitions.js'
import { invitesDeLaFete, optionsDInvite, roleDePlace, raccrocherEtPartir } from './campaign/party.js'
import { creerRoutine } from './campaign/routines.js'
import { playShot, playSilencedShot, playShotSounds, playAlert, playGameOver, playLevelClear, playCivilKill, playBoltOpen, playBoltClose, updateStressAudio, setHoldingBreath, startMissionAmbience, stopMissionAmbience, couperFete, mountEcho, unmountEcho, audioState, audioContext, masterNode, playRadio, stopRadio } from './audio.js'
import { spawnTrail, retargetTrail, spawnImpact, spawnSpray, updateEffects, clearEffects, spawnBulletHole, clearBulletHoles } from './effects.js'
import { settings, loadSettings, saveSettings, applySettings, sensMultiplier, invertY, resetPvpKeys, effectsReduced } from './settings.js'
import { chargerModeles, TOUS_LES_MODELES, charactersReady, charactersProgress, charactersSettled, modelResources, loadedModel } from './characters.js'
import { modelesDeLaMission, modelesDuPvp } from './campaign/modeles.js'
import { initMultiplayerMenu, buildRoundScene, releaseRoundScene } from './pvp/index.js'
import { aimAngles, stepStress, clampPitch, bornesDuZoom, zoomApresCran } from './aim.js'
import { STRESS, APNEE, SILLAGE, BALLE, TELEMETRE, FUITE, OCCLUSION, FETE } from './shot/tuning.js'
import { createRecoil } from './shot/recoil.js'
import { createBolt } from './shot/bolt.js'
import { impactSurSegment, solidHit } from './shot/occlusion.js'
import { lancerBalle, avancerBalle, predireImpact } from './shot/balle.js'
import { tirMortel } from './shot/tirMortel.js'
import { createTelemetre } from './shot/telemetre.js'
import { targetScore, guardHit, missFeed } from './shot/score.js'
import { planShotSounds } from './shot/soundPlan.js'
import { MAX_LEVEL, recordClear, jumpToLevel } from './campaign/progress.js'
import { canPause, canShoot, canClear, canFail, canRebrief, canFinish, creerFin } from './campaign/phase.js'
import { creerAlarme, reagir } from './campaign/alarm.js'
import { creerFuite, issueLaPlusProche } from './campaign/escape.js'
import { fuirAutour, reagirAutour, reactionsAuTirManque, ciblesExclues } from './campaign/panique.js'
import { creerFenetres } from './campaign/window.js'
import { creerRadio } from './campaign/radio.js'
import { rankFor, precisionOf, isHit } from './campaign/rank.js'
import { levelShortcut } from './campaign/shortcuts.js'
import { stepConvoy, releaseConvoy, abscisseConvoi, supportDuTir } from './campaign/convoy.js'
import { buildMoralLock, releaseMoralLock } from './campaign/lock.js'
import { afficherFiche, barrerCible } from './campaign/fiche.js'
import { bonusEnchainement, mentionsDuRapport } from './campaign/mentions.js'
import { journalNote, JOURNAL_PAPER } from './campaign/journal.js'
import { statsRequested } from './gfx/statsCalcul.js'   // le panneau (gfx/stats.js) se charge une fois demandé : syncStatsPanel
import { PRESETS, presetFor, createResolutionController, npcCastsShadow } from './gfx/quality.js'
import { onPixelRatioChange } from './gfx/pixelRatio.js'
import { applyCameraProfile } from './gfx/cameraProfile.js'
import { poserCrochetNiveaux } from './gfx/niveaux.js'
import { stopInvestigation } from './prologue/stop.js'
import { startWhenReady, waitForCharacters, createLoadingScreen, watchContextLoss, makeModal } from './campaign/loading.js'
import { prepareDuringBriefing, afterPaint } from './campaign/prepare.js'
import { bindFullscreenButton } from './comfort.js'

// ─── État ──────────────────────────────────────────────────────────
let npcs = [], targets = [], guards = [], civilians = []
let stress = 0
let score = 0
let gamePhase = 'menu'
let alertActive = false
let alertTimer = 0
// Mission en cours (src/campaign/missions/), sa carte (ce que son constructeur a rendu : sol, écho, pluie, ancres), et
// les ancres de la carte que la mission cite (resoudreAncres : œil et regard du poste, zone des PNJ, places, cadenas,
// route du convoi)
let currentMission = null
let currentMapInfo = null
let currentAnchors = null
// La fête à rôles fixes de M6 (tâche 3b.12 du lot 3 ; src/campaign/party.js). placeCibleDev : la place imposée à sa
// cible par la route de développement ?placeCible= (posée par le seul bloc import.meta.env.DEV ; null en production :
// la place est tirée). feteMontee : la fête de la mission montée, { placeCible, assise } (la place de la cible, et si
// elle y est assise), relue par __mission() ; null hors d'une mission à fête.
let placeCibleDev = null
let feteMontee = null
let clock = new THREE.Clock()

// Hauteur du sol de la carte en cours (dalle du port, tarmac, route du convoi) : pieds des PNJ, tirs manqués
const mapGround = () => (currentMapInfo && currentMapInfo.groundY) || 0

// Caméra
let yaw = 0, pitch = 0
const SENSITIVITY = 0.0018

// Tir
// La balle en vol (spec du lot 3, §2 c ; src/shot/balle.js), null sans balle en vol : lancée au coup, elle avance à
// chaque image, après les PNJ, sur l'horloge de la mission. Elle porte aussi ce que le coup laisse au dernier tir
// mortel (la vue de la lunette, vue ; l'abscisse du convoi, sTir) et son sillage, que l'arrivée recale.
let balle = null
let lastImpact = null       // ce que la dernière balle a touché (relu par __mission() en développement)
// Dernier tir mortel (src/shot/tirMortel.js ; contrat avec le lot 4, les kill-cams) : enregistré à chaque mort d'une
// cible nommée, avant les sons de l'impact ; null au départ de chaque mission.
let dernierTirMortel = null
// Télémètre de la lunette (src/shot/telemetre.js) : la distance au point visé, relevée à 10 Hz lunette tenue (affichée
// par la lunette, relue par __aim() en développement).
const telemetre = createTelemetre()
let distanceVisee = null
// Coup de feu (spec du lot 2, §3.3) : recul ajouté au regard du joueur (recoilOffset, en radians, relu à chaque image)
// et culasse, toutes deux au temps de la mission (missionClock, en secondes, avancé de dt en jeu : arrêté en pause,
// ralenti pendant la kill-cam).
const recoil = createRecoil()
let recoilOffset = { pitch: 0, yaw: 0 }
const bolt = createBolt()
let missionClock = 0
// Départ du sillage de la balle, dans le repère de la caméra : le canon (SILLAGE.canon, src/shot/tuning.js).
const MUZZLE = new THREE.Vector3(...SILLAGE.canon)

// Statistiques de mission (rapport de fin de niveau + rang)
let statShots = 0, statHits = 0, statStart = 0, statAlerts = 0

// Kill-cam (ralenti sur la dernière cible)
let timeScale = 1
let killcamActive = false

// Civil abattu : l'échec tombe 600 ms plus tard. D'ici là, ni pause, ni tir, ni briefing revu.
let failPending = false

// Préréglage graphique en vigueur (applyQuality) ; résolution dynamique d'Auto (contrôleur et échelle de la densité de
// pixels), qui ne pilote l'échelle qu'en mission : 1 partout ailleurs.
let quality = null
let resolution = null
let resolutionScale = 1

// Ce que les gardes de phase (campaign/phase.js) doivent savoir de la mission en cours
const missionPhase = () => ({ phase: gamePhase, killcam: killcamActive, failPending })

// Jeton de mission : incrémenté à chaque lancement, il neutralise les minuteurs de fin d'une mission abandonnée
let missionToken = 0
// Contexte WebGL perdu (onRenderLost) : la page attend d'être rechargée derrière l'écran « Le rendu a été interrompu ».
// Échap n'y reprend pas la partie, et aucune mission ne démarre dessous (attente des modèles, fin d'un briefing).
let renderLost = false

// Choix moral (cadenas du conteneur, niveau du port)
let moralLockMesh = null, moralLockBox = null, moralLockLight = null

// Bilan de la mission (tâche 3b.8 du lot 3) : les cibles abattues, chacune avec l'instant de la mission (missionClock : la
// pause et le ralenti n'y comptent pas), et la mention d'enchaînement gagnée ; remis à zéro par startLevel. Le bonus
// d'enchaînement s'y lit, et les mentions du rapport en sortent (bilanDeMission, src/campaign/mentions.js).
let mortsDeCibles = []
let enchaineFait = false

// La fête qu'on entend (M6, champ musique de la mission ; tâche 3b.15 du lot 3) : coupée dès la panique (un PNJ entre en
// fuite) ou la mort de la cible (couperLaFete), elle ne revient pas avant le départ suivant, même au retour de REVOIR LE
// BRIEFING ; remise à faux par startLevel.
let feteCoupee = false

// Règles de la mission (spec du lot 3, §2 f et g ; tâche A8), montées à chaque départ (monterRegles) d'après sa mission :
// les réactions des cibles en attente (src/campaign/alarm.js), leur fuite vers les sorties et les abris, ou le cône
// (escape.js), les fenêtres de tir (window.js), la radio d'Anton (radio.js), et la fin, immédiate ou différée (phase.js).
const alarme = creerAlarme()
let fuite = creerFuite({ sorties: [], abris: [] }, null)
let fenetres = creerFenetres()
let radio = creerRadio()
let fin = creerFin()

// Apnée (retenir son souffle)
let breathMeter = 1        // 1 = plein, 0 = vide
let holdBreathKey = false  // touche Shift enfoncée
let isHolding = false      // apnée effectivement active

// Convoi (véhicule mobile)
let convoyCar = null       // { baseX, z, groundY, dir, speed, vehicles }, détaillé en tête de campaign/convoy.js
let convoyTarget = null    // la cible assise dans le véhicule

// Dernière mission réussie dans cette session (journal de Viktor, écran des améliorations). La sauvegarde, elle,
// pointe déjà sur la mission suivante dès la réussite.
let lastCleared = 0

// ─── DOM ───────────────────────────────────────────────────────────
const menuEl       = document.getElementById('menu')
const hudEl        = document.getElementById('game-hud')
const upgradeEl    = document.getElementById('upgrade-screen')
const gameOverEl   = document.getElementById('game-over')
const levelClearEl = document.getElementById('level-clear')
const alertBanner  = document.getElementById('alert-banner')
const stressFill   = document.getElementById('stress-fill')
const hudTargets   = document.getElementById('hud-targets')
const hudScore     = document.getElementById('hud-score')
const hudLevel     = document.getElementById('hud-level')
const killFeed     = document.getElementById('kill-feed')
const dossierEl    = document.getElementById('target-dossier')   // la fiche des cibles (src/campaign/fiche.js)
const instruction  = document.getElementById('instruction')
const loadingScreen = createLoadingScreen(document.getElementById('loading-screen'))   // PRÉPARATION DU DOSSIER

// ─── Init ──────────────────────────────────────────────────────────
initScene()
loadSettings()
applyQuality()       // préréglage graphique avant la première image (densité de pixels, ombres)
poserCrochetNiveaux(scene, renderer, { preReglage: () => settings.graphics })   // niveaux de détail (gfx/niveaux.js)
loadProgress()        // reprend l'histoire là où le joueur s'était arrêté
buildMenuDecor()      // décor vivant derrière le menu principal (caméra qui dérive ; src/maps/menu.js)
initMultiplayerMenu() // mode 1v1 Sniper vs Contre-tueur (voir pvp.js)
// Modèles (.glb) chargés à la demande (spec du lot 5 §3.5 ; plan, tâche D2), aucun au chargement du module : au repos
// du menu, l'ensemble de la mission proposée (chargerAuRepos) ; au clic d'une mission, le sien (launchLevel) ; au clic
// MULTIJOUEUR, le pool du PvP, pendant la création de la partie (src/pvp/ attend ce pool seul au départ de la manche).
chargerAuRepos()
document.getElementById('btn-multiplayer').addEventListener('click', () => chargerModeles(modelesDuPvp()))
// RETOUR du menu MULTIJOUEUR rend le menu sans passer par showMenu (src/pvp/salon.js) : son repos y est reprogrammé.
document.getElementById('btn-mp-back').addEventListener('click', () => chargerAuRepos())

// Panneau de performances : ?stats=1 (voir syncStatsPanel)
const STATS_URL = statsRequested(location.search)
let statsPanel = null, statsDemande = false   // créé à l'arrivée de son module, demandé une seule fois

// Libellé du bouton selon la progression sauvegardée
function refreshMenuButtons() {
  const lvl = upgradeState.currentLevel
  const done = upgradeState.campaignDone   // M6 réussie, épilogue pas encore vu jusqu'au bout
  document.getElementById('btn-start').textContent =
    done ? 'VOIR LA FIN' : lvl > 1 ? `REPRENDRE : MISSION ${Math.min(lvl, MAX_LEVEL)}` : 'COMMENCER'
  const rs = document.getElementById('btn-reset-save')
  if (rs) rs.style.display = (done || lvl > 1) ? 'block' : 'none'
}
refreshMenuButtons()
const resetBtn = document.getElementById('btn-reset-save')
if (resetBtn) resetBtn.onclick = () => { resetProgress(); refreshMenuButtons(); chargerAuRepos() }

// Prologue, une fois par campagne : A (l'offre, le 14 mars) → l'enquête dans l'appartement → B (le message de sa
// femme, l'appel d'Anton, le tableau de chasse) → mission 1, avec son briefing s'il n'a pas été vu. Chaque pièce se
// passe à part.
function playPrologue() {
  menuEl.style.display = 'none'
  hudEl.style.display = 'none'
  instruction.style.opacity = '0' // l'aide des missions (CLIC DROIT : Viser…) ne s'affiche pas sur l'appartement
  gamePhase = 'briefing'          // cinématique en motion design : pas de rendu WebGL
  clock.getDelta()
  cinematic('prologue-a', {
    audio: cinematicAudio(),      // appelé dans le clic : l'AudioContext reprend sur ce geste
    onDone: () => investigate(() => cinematic('prologue-b', {
      audio: cinematicAudio(),
      onDone: () => { markPrologueSeen(); saveProgress(); launchLevel(upgradeState.currentLevel) },
    })),
  })
}

document.getElementById('btn-start').onclick = () => {
  if (upgradeState.campaignDone) playEnding()   // campagne finie : la fin, jamais un rejeu de M6 qui recréditerait
  else if (upgradeState.currentLevel === 1 && !upgradeState.prologueSeen) playPrologue()
  else launchLevel(upgradeState.currentLevel)
}
document.getElementById('btn-retry').onclick     = () => launchLevel(upgradeState.currentLevel)
document.getElementById('btn-rebrief').onclick   = () => launchLevel(upgradeState.currentLevel, { forceBriefing: true })
document.getElementById('btn-menu').onclick      = () => showMenu()
document.getElementById('btn-upgrades').onclick  = () => showJournal(() => showUpgradeScreen())

// ─── Journal de Viktor : une page de carnet entre les missions ─────
const JOURNAL = {
  1: ["Markov est tombé au milieu de son marché.", "Une ligne de rayée. La première.", "Je croyais que ça me soulagerait. Pas encore."],
  2: ["Les frères Sanctechair ont fermé boutique.", "J'ai vu ce qu'il y avait sur leur table.", "Certaines images ne partent jamais. La leur non plus."],
  3: ["Le port est silencieux ce soir.", "Des conteneurs qui ne partiront jamais.", "La marchandise, c'était des gens. C'ÉTAIT."],
  4: ["Trois uniformes vendus au plus offrant.", "L'armée fera le ménage dans ses rangs.", "Moi, je fais le ménage tout court."],
  5: ["Le colonel n'a pas passé la frontière.", "Les registres sont entre de bonnes mains maintenant.", "Des centaines de noms. Des centaines de raisons."],
}

function showJournal(onDone) {
  const lvl = lastCleared
  const lines = JOURNAL[((lvl - 1) % 6) + 1] || []
  levelClearEl.style.display = 'none'

  const ov = document.createElement('div')
  ov.style.cssText = `position:fixed;inset:0;z-index:170;display:flex;align-items:center;justify-content:center;
    background:rgba(0,0,0,0.9);font-family:'Courier New',monospace;`
  const note = journalNote(lvl, { freedVictims: upgradeState.freedVictims })
  const noteHtml = note ? `<div style="color:${note.color};margin-top:14px;">${note.text}</div>` : ''
  ov.innerHTML = `
    <div style="background:linear-gradient(160deg,${JOURNAL_PAPER.join(',')});color:#2a241c;max-width:480px;width:86%;
      padding:34px 38px;border-radius:3px;box-shadow:0 24px 80px rgba(0,0,0,0.8), inset 0 0 60px rgba(120,100,60,0.25);
      transform:rotate(-1.2deg);position:relative;">
      <div style="position:absolute;left:30px;top:0;bottom:0;width:1px;background:rgba(160,60,60,0.35);"></div>
      <div style="font-size:12px;letter-spacing:0.25em;color:#7a6a4a;margin-bottom:14px;">JOURNAL DE VIKTOR</div>
      <div style="font-size:15px;line-height:2.1;">
        ${lines.map(l => `<div>${l}</div>`).join('')}
        ${noteHtml}
      </div>
      <div style="margin-top:22px;font-size:11px;color:#8a7a5a;">Mission ${lvl} : terminée. <span style="text-decoration:line-through;">cible</span></div>
      <button id="journal-next" style="margin-top:18px;background:transparent;border:1px solid #6a5a3a;color:#4a3d28;
        padding:9px 26px;font-family:inherit;font-size:13px;letter-spacing:0.12em;cursor:pointer;">CONTINUER →</button>
    </div>`
  document.body.appendChild(ov)
  ov.querySelector('#journal-next').onclick = () => { ov.remove(); onDone() }
}
// La mission suivante est déjà enregistrée par triggerLevelClear (recordClear) : il ne reste qu'à la lancer.
document.getElementById('btn-next-level').onclick = () => launchLevel(upgradeState.currentLevel)

// Épilogue, puis nouvelle campagne. Depuis l'écran de réussite de M6, ou depuis le menu si le jeu a été quitté
// avant la fin de l'épilogue (campaignDone est sauvegardé dès la réussite).
function playEnding() {
  menuEl.style.display = 'none'
  levelClearEl.style.display = 'none'
  hudEl.style.display = 'none'
  clearEntities()
  gamePhase = 'briefing'
  clock.getDelta()
  cinematic('epilogue', {
    audio: cinematicAudio(),
    params: { port: upgradeState.freedVictims ? 'libres' : 'enfermes' },
    onDone: () => {
      // Nouvelle campagne : retour à la mission 1, choix du port, briefings vus, prologue et fin remis à zéro
      upgradeState.currentLevel = 1
      resetCampaignFlags()
      saveProgress()
      showMenu()
    },
  })
}
document.getElementById('btn-see-ending').onclick = () => playEnding()

// ── Menu pause ──
const pauseEl    = document.getElementById('pause-menu')
const settingsEl = document.getElementById('settings-screen')
let settingsReturnTo = 'menu'   // d'où on a ouvert les paramètres

document.getElementById('btn-resume').onclick  = () => resumeGame()
document.getElementById('btn-restart').onclick = () => {
  pauseEl.style.display = 'none'
  launchLevel(upgradeState.currentLevel)
}
document.getElementById('btn-rebrief-pause').onclick = () => rebriefFromPause()
document.getElementById('btn-pause-menu').onclick = () => { pauseEl.style.display = 'none'; showMenu() }

// ── Paramètres ──
document.getElementById('btn-settings-menu').onclick  = () => openSettings('menu')
document.getElementById('btn-settings-pause').onclick = () => openSettings('pause')
document.getElementById('btn-settings-back').onclick  = () => closeSettings()

const volSlider = document.getElementById('set-volume')
const sensSlider = document.getElementById('set-sens')
const invertChk = document.getElementById('set-inverty')

function syncSettingsUI() {
  volSlider.value = settings.volume
  sensSlider.value = settings.sensitivity
  invertChk.checked = settings.invertY
  document.getElementById('set-volume-val').textContent = settings.volume + '%'
  document.getElementById('set-sens-val').textContent = (settings.sensitivity / 100).toFixed(2)
  syncKeybindUI()
  syncDisplayUI()
}
volSlider.oninput = () => {
  settings.volume = +volSlider.value
  document.getElementById('set-volume-val').textContent = settings.volume + '%'
  applySettings(); saveSettings()
}
sensSlider.oninput = () => {
  settings.sensitivity = +sensSlider.value
  document.getElementById('set-sens-val').textContent = (settings.sensitivity / 100).toFixed(2)
  saveSettings()
}
invertChk.onchange = () => { settings.invertY = invertChk.checked; saveSettings() }

// ── Affichage (spec du lot 1 §4.3 et §4.5) ──
// Qualité (appliquée tout de suite, setGraphics), panneau de performances, effets atténués (enregistrés ; le flash du
// tir et chaque cinématique relisent effectsReduced() à leur lancement), plein écran (libellé à jour sur
// fullscreenchange, sortie par Échap comprise).
const choiceGroups = document.querySelectorAll('#settings-display [data-setting]')
const showStatsChk = document.getElementById('set-showstats')
function syncDisplayUI() {
  for (const g of choiceGroups) {
    for (const b of g.querySelectorAll('[data-value]')) b.setAttribute('aria-pressed', String(settings[g.dataset.setting] === b.dataset.value))
  }
  showStatsChk.checked = settings.showStats
}
for (const g of choiceGroups) {
  g.addEventListener('click', (e) => {
    const b = e.target.closest('[data-value]')
    if (!b) return
    if (g.dataset.setting === 'graphics') setGraphics(b.dataset.value)
    else { settings[g.dataset.setting] = b.dataset.value; saveSettings() }
    syncDisplayUI()
  })
}
showStatsChk.onchange = () => { settings.showStats = showStatsChk.checked; saveSettings() }
bindFullscreenButton(document.getElementById('set-fullscreen'))

// ── Remappage des touches PvP ──
// Code physique (e.code) → étiquette lisible. 'Key*'/'Digit*' sont les seuls
// codes utilisés par défaut, mais on reste tolérant à un remap plus exotique.
function codeToLabel(code) {
  if (!code) return 'AUCUNE'
  if (code.startsWith('Key')) return code.slice(3)
  if (code.startsWith('Digit')) return code.slice(5)
  return code
}

const keybindEls = document.querySelectorAll('.keybind-key')
let listeningFor = null

function syncKeybindUI() {
  for (const el of keybindEls) el.textContent = codeToLabel(settings.pvpKeys[el.dataset.action])
}

for (const el of keybindEls) {
  el.addEventListener('click', () => {
    if (listeningFor) listeningFor.classList.remove('listening')
    listeningFor = el
    el.classList.add('listening')
    el.textContent = '...'
  })
}

// Capture la touche suivante quand une case est en écoute — Échap annule.
// stopImmediatePropagation empêche les AUTRES raccourcis clavier (ex: 1-6 pour
// sauter à un niveau, ou les capacités PvP) de se déclencher pendant la
// capture — ce listener est enregistré avant eux, donc il passe en premier.
document.addEventListener('keydown', (e) => {
  if (!listeningFor) return
  e.preventDefault()
  e.stopImmediatePropagation()
  const action = listeningFor.dataset.action
  if (e.code !== 'Escape') {
    settings.pvpKeys[action] = e.code
    saveSettings()
  }
  listeningFor.classList.remove('listening')
  listeningFor = null
  syncKeybindUI()
})

document.getElementById('btn-pvpkeys-reset').onclick = () => { resetPvpKeys(); syncKeybindUI() }

function openSettings(from) {
  settingsReturnTo = from
  syncSettingsUI()
  settingsEl.style.display = 'flex'
}
function closeSettings() {
  settingsEl.style.display = 'none'
  // revient à l'écran d'origine (déjà affiché en dessous)
}

// ─── Flow ──────────────────────────────────────────────────────────
// playCinematic ne doit jamais bloquer la partie : si la scène ne se charge pas, on enchaîne quand même.
// Toute cinématique passe par ici : elle suit les effets atténués du moment (réglage, ou système en Auto).
// Le kit et ses scènes (src/briefing/) arrivent à la première cinématique (spec du lot 5 §3.6, ligne 5 ; plan du lot 5,
// tâche J2) ; un kit qui ne se charge pas ne bloque pas plus la partie qu'une scène. Le kit là, la cinématique part dans
// l'appel, comme avant. Sinon, le fond noir de sa feuille est posé dans l'appel (fondNoir), puis rendu au kit à son
// arrivée : l'image du jeu ne se voit pas plus qu'avant, et la mission montée pendant son briefing (launchLevel,
// afterPaint) l'est toujours sur un écran noir.
let kitCinematiques = null   // src/briefing/index.js, une fois arrivé
let kitEnRoute = null        // sa promesse ; oubliée s'il échoue, pour que la cinématique suivante le redemande
function chargerCinematiques() {
  if (!kitEnRoute) kitEnRoute = import('./briefing/index.js').then(m => (kitCinematiques = m), err => { kitEnRoute = null; throw err })
  return kitEnRoute
}
function cinematic(id, opts) {
  const jouer = ({ playCinematic }) => playCinematic(id, { ...opts, reducedMotion: effectsReduced() })
    .catch(err => { console.error('[cinématique]', err); opts.onDone() })
  if (kitCinematiques) { jouer(kitCinematiques); return }
  const root = document.getElementById('briefing-root')
  fondNoir(root, true)
  chargerCinematiques().then(m => { fondNoir(root, false); jouer(m) },
    err => { fondNoir(root, false); console.error('[cinématique]', err); opts.onDone() })
}
// Le fond que la feuille du kit donne à #briefing-root (src/briefing/kit.css), posé à la main le temps que le kit arrive ;
// retiré (conteneur caché, sans style à la main) juste avant que playCinematic ne le montre avec cette feuille.
function fondNoir(root, pose) {
  if (pose) { root.style.cssText = 'position:fixed;top:0;right:0;bottom:0;left:0;z-index:400;background:#000;cursor:pointer'; root.hidden = false }
  else if (root.style.cssText) { root.style.cssText = ''; root.hidden = true }
}

function cinematicAudio() {
  const ctx = audioContext()
  if (ctx.state === 'suspended') ctx.resume()
  return { ctx, dest: masterNode() }
}

// ── Enquête du prologue (module chargé à la demande) ──
// Elle ne doit jamais bloquer la partie : erreur de chargement, de démarrage ou en cours d'image → on enchaîne.
// Toute fin de l'enquête, achevée (run.next), abandonnée (abortInvestigation) ou finie pendant son démarrage, passe par
// stopInvestigation (src/prologue/stop.js) : l'enquête se démonte et rend la caméra telle qu'elle l'a trouvée, puis le
// profil de caméra repart du profil hors mission (spec du lot 3, §2 b ; src/gfx/cameraProfile.js).
let enquete = null   // { handle, next, ended }
function investigate(onNext, options = {}) {
  abortInvestigation()   // une enquête déjà en cours (ou en chargement) ne reste pas orpheline
  const run = { handle: null, ended: false, next: null }
  run.next = () => {
    if (run.ended) return
    run.ended = true
    if (enquete === run) enquete = null
    stopInvestigation(run, camera, scene, sun)
    releaseMouse()
    gamePhase = 'briefing'          // la suite est une cinématique : plus de rendu WebGL
    clock.getDelta()
    onNext()
  }
  enquete = run
  // le canvas garde la dernière image rendue (le décor du menu) : noir pendant le chargement du module, sinon elle
  // apparaît entre la fin de A (#briefing-root masqué) et le noir de l'enquête. setClearColor d'abord : clear() seul
  // reprendrait la couleur de fond du dernier rendu (le ciel du menu)
  try { renderer.setRenderTarget(null); renderer.setClearColor(0x000000, 1); renderer.clear() } catch (e) { /* sans effet */ }
  import('./prologue/investigation.js')
    .then(m => {
      if (run.ended) return
      run.handle = m.startInvestigation({ renderer, camera, audio: cinematicAudio(), onDone: run.next, options: { stats: STATS_URL || settings.showStats, ...options } })
      // finie pendant son démarrage (son contrat l'exclut : onDone jamais pendant l'appel) : arrêtée comme toute fin
      if (run.ended) { stopInvestigation(run, camera, scene, sun); return }
      gamePhase = 'investigation'
      clock.getDelta()
    })
    .catch(err => { console.error('[enquête]', err); run.next() })
}
// Quitter sans enchaîner (retour au menu, mission lancée par un raccourci de test).
function abortInvestigation() {
  const run = enquete
  if (!run) return
  enquete = null; run.ended = true
  stopInvestigation(run, camera, scene, sun)
}

// Briefing de la mission au premier essai seulement (ou sur demande), puis le niveau.
function launchLevel(n, { forceBriefing = false } = {}) {
  abortInvestigation()
  missionToken++
  menuEl.style.display = 'none'
  upgradeEl.style.display = 'none'
  gameOverEl.style.display = 'none'
  levelClearEl.style.display = 'none'
  pauseEl.style.display = 'none'
  settingsEl.style.display = 'none'
  hudEl.style.display = 'none'
  instruction.style.opacity = '0'   // l'aide revient avec la mission (startLevel), jamais sous le briefing
  hideScope()
  releaseMouse()

  // Nettoie la scène AVANT le briefing (sinon résidus du niveau précédent)
  clearEntities()

  // Ses modèles (spec du lot 5 §3.5 ; plan, tâche D2) : son ensemble, s'il n'est pas déjà là (repos du menu), et un
  // fichier en échec redemandé ; en route pendant son briefing, ou attendu derrière PRÉPARATION DU DOSSIER (enterLevel).
  // Elle n'attend que lui, jamais le pool du PvP ni l'ensemble d'une autre mission encore en route.
  const ensemble = modelesDeLaMission(missionFor(n))
  chargerModeles(ensemble)

  const idx = (n - 1) % 6
  if (!forceBriefing && upgradeState.briefingSeen[idx]) { enterLevel(n); return }
  stopMissionAmbience()   // jamais la nappe d'une mission sous un briefing
  gamePhase = 'briefing'
  clock.getDelta()
  // La mission se monte pendant la cinématique et ses shaders s'y compilent (spec du lot 1 §4.6, campaign/prepare.js) :
  // si les modèles sont chargés, sur son écran noir (afterPaint : le clic ne reste pas figé le temps du montage), avant
  // que son animation ne démarre (ready) ; sinon à leur arrivée. Rien n'est rendu en phase 'briefing' : la mission
  // n'apparaît jamais sous la cinématique.
  const token = missionToken
  const prep = prepareDuringBriefing({
    settled: charactersSettled.bind(null, ensemble),
    ready: charactersReady.bind(null, ensemble),
    prepare: () => prepareLevel(n),
    isCurrent: () => token === missionToken && !renderLost,
    onError: err => console.error('[préparation]', err),
    schedule: afterPaint,
  })
  cinematic('m' + (idx + 1), {
    audio: cinematicAudio(),
    ready: prep.begun,
    onDone: () => { markBriefingSeen(idx); saveProgress(); clock.getDelta(); enterLevel(n, prep) },
  })
}

// Montage de la mission n pendant son briefing, par la fonction du jeu (mountLevel), puis compilation de ses shaders
// avec l'éclairage de sa carte : la première image de la mission n'a plus à les compiler. Les ombres des lumières
// (variantes de profondeur) restent compilées par la première image. Appelée par launchLevel (prepareDuringBriefing)
// et par la route ?memtest=1 (étape premiere-image).
function prepareLevel(n) {
  mountLevel(n)
  renderer.compile(scene, camera)
}

// Départ sans briefing (le briefing déjà vu, RECOMMENCER, RÉESSAYER : startLevel sans préparation) : rien ne précompile
// la mission, et la première image ne compile que ce qu'elle voit. Ce que la mission cache encore mais montrera en jeu,
// le téléphone de Markov dans sa poche jusqu'à son premier appel (tâche 3b.8 du lot 3), se compilait à son apparition :
// un programme de plus au décroché, dans la lunette. Il est compilé ici, avec l'éclairage de la scène. Avec briefing,
// prepareLevel l'a déjà fait (renderer.compile prépare aussi les objets cachés).
function compilerLesCaches() {
  for (const npc of npcs) if (npc.telephone && !npc.telephone.visible) renderer.compile(npc.telephone, camera, scene)
}

// Départ de la mission n une fois les modèles chargés (spec du lot 1 §4.4) : tout de suite s'ils le sont, le cas
// ordinaire (rien ne change alors), sinon derrière l'écran PRÉPARATION DU DOSSIER, 20 s au plus, sans rendu WebGL ni
// nappe de mission. Sans cette attente, une mission lancée juste après l'ouverture du jeu (REPRENDRE, briefing déjà vu)
// partait avec des PNJ procéduraux. Une mission relancée ou quittée pendant l'attente ne démarre pas (jeton de mission),
// ni une mission dont le rendu a été interrompu entre-temps (pendant l'attente ou son briefing). prep : la préparation
// faite pendant le briefing (launchLevel), reprise par startLevel ; null sans briefing.
function enterLevel(n, prep = null) {
  const token = missionToken
  const isCurrent = () => token === missionToken && !renderLost
  const ensemble = modelesDeLaMission(missionFor(n))   // ses modèles seuls (plan du lot 5, tâche D2)
  startWhenReady({
    settled: charactersSettled.bind(null, ensemble),
    wait: () => {
      gamePhase = 'loading'
      stopMissionAmbience()
      return waitForCharacters({ ready: charactersReady.bind(null, ensemble), progress: charactersProgress.bind(null, ensemble),
        show: loadingScreen.show, hide: loadingScreen.hide, isCurrent })
    },
    start: () => startLevel(n, prep),
    isCurrent,
  })
}

function clearConvoy() {
  if (convoyCar) {
    releaseConvoy(convoyCar)
    convoyCar = null; convoyTarget = null
  }
}

// Retire toutes les entités de jeu de la scène (PNJ, véhicules, effets)
function clearEntities() {
  unmountLevel()
}

// Démontage de la scène d'une mission (PNJ, convoi, cadenas, impacts, effets) : relance, mission suivante, retour au
// menu, et la route ?memtest=1. PNJ, jeeps, cadenas et effets libèrent leurs ressources GPU ; les trous d'impact et
// les modèles GLB partagent les leurs (effects.js, characters.js). Un PNJ abattu déjà retiré au bout de 8 s ne
// libère rien de plus (NPC.dispose est idempotent). L'écho de la carte (une ConvolverNode et sa réponse) est libéré
// aussi.
function unmountLevel() {
  for (const npc of npcs) npc.dispose()
  clearConvoy()
  removeMoralLock()   // sinon le cadenas du port restait sous le menu, posé dans la rue
  npcs = []; targets = []; guards = []; civilians = []
  feteMontee = null
  alarme.vider()   // les réactions en attente tenaient des PNJ libérés
  clearBulletHoles()
  clearEffects()
  unmountEcho()
}

// prep : mission montée pendant son briefing (launchLevel), reprise telle quelle. Sinon (sans briefing, modèles arrivés
// trop tard, montage en échec), elle est démontée et montée ici, comme avant le lot 1.
function startLevel(n, prep = null) {
  const prepared = !!prep && prep.take()
  if (!prepared) clearEntities()
  breathMeter = 1; isHolding = false; holdBreathKey = false
  statShots = 0; statHits = 0; statStart = performance.now(); statAlerts = 0
  mortsDeCibles = []; enchaineFait = false; feteCoupee = false
  timeScale = 1; killcamActive = false; failPending = false
  const token = missionToken   // minuteurs de cette mission : sans effet si elle est relancée ou abandonnée
  if (missionFor(n).choixMoral) upgradeState.freedVictims = false   // chaque essai du port repart d'un choix vierge

  if (!prepared) mountLevel(n)
  if (!prepared) compilerLesCaches()   // sans briefing : le téléphone caché de Markov, compilé avant la première image

  // Cadenas du port : l'indice du choix moral au bout de quelques secondes
  if (moralLockMesh) {
    const { indice } = currentMission.choixMoral
    setTimeout(() => {
      if (token === missionToken && gamePhase === 'playing' && moralLockMesh) {
        addKillFeed(indice.texte)
      }
    }, indice.apresS * 1000)
  }

  stress = 0; alertActive = false; alertTimer = 0
  balle = null; lastImpact = null; dernierTirMortel = null
  telemetre.reset(); distanceVisee = null
  missionClock = 0; bolt.reset()   // culasse prête au premier coup
  // Règles de la mission (tâche A8), neuves à chaque départ, sur l'horloge de la mission remise à zéro ; le départ est son
  // premier événement (une ligne d'Anton, une fenêtre de tir)
  monterRegles()
  signaler('depart')
  score = upgradeState.totalScore

  hudEl.style.display = 'block'
  hudLevel.textContent = `${currentMission.nom}  ·  ${Math.min(n, MAX_LEVEL)}/${MAX_LEVEL}`
  alertBanner.style.display = 'none'
  // Nappe sonore de tension pendant la mission, la pluie du port, la fête d'en face en M6
  startMissionAmbience({ rain: !!currentMapInfo.rain, fete: currentMission.musique === 'fete' && !feteCoupee })

  // Fiche des cibles dans le HUD (spec du lot 3, §2 e) : une entrée par cible, son portrait, son nom et le signe de son
  // briefing ; sans marqueur après le tutoriel, c'est elle qui les fait reconnaître. Vierge à chaque départ.
  afficherFiche(dossierEl, currentMission)

  updateHUD()
  gamePhase = 'playing'
  clock.getDelta()

  // Aide des 5 premières secondes. Quitter ou relancer la mission la masque (showMenu, launchLevel) ; le jeton
  // empêche seulement l'ancien minuteur d'éteindre l'aide de la mission suivante.
  instruction.style.opacity = '1'
  setTimeout(() => { if (token === missionToken) instruction.style.opacity = '0' }, 5000)
}

// Montage de la scène d'une mission (carte, PNJ, cadenas, convoi, caméra de départ, écho de la carte), sans écran, son
// ni minuteur : startLevel l'appelle, la route ?memtest=1 aussi. La mission est décrite dans son fichier
// (src/campaign/missions/) ; ses lieux (poste, zone, places, cadenas, route) sont les ancres de sa carte qu'elle cite.
// Le hasard est tiré dans le même ordre qu'avant l'extraction (l'écho a sa propre graine).
function mountLevel(n) {
  removeMoralLock()
  applyQuality()   // ombre des personnages pour les PNJ qui suivent, résolution dynamique repartie de 1

  const m = currentMission = missionFor(n)

  // La carte de la mission (cyclique au-delà de 6), puis les lieux qu'elle cite parmi ses ancres
  const mapIdx = (n - 1) % MAP_BUILDERS.length
  currentMapInfo = MAP_BUILDERS[mapIdx]()
  // Profil de caméra de la mission (spec du lot 3, §2 b ; src/gfx/cameraProfile.js) : plans proche et lointain, brume,
  // position et cible du soleil, cadre d'ombre. Après la carte, qui règle ses lumières (setLighting remet le soleil à sa
  // place par défaut) et ne pose plus de brume ; avant la compilation des shaders (prepareLevel), qui dépendent de la
  // brume. Hors mission, le décor du menu, l'arène du PvP et la fin de l'enquête reposent le profil hors mission.
  applyCameraProfile(camera, scene, sun, m.profil)
  // Écho de la carte (spec du lot 2, §3.5) : sa réponse impulsionnelle est générée ici, pendant le briefing, pas au
  // premier tir ; aucun son n'est joué
  mountEcho(currentMapInfo.acoustics)
  const lieux = currentAnchors = resoudreAncres(m, currentMapInfo.ancres)

  // Cadenas du choix moral (port) : un tir dessus libère les victimes du conteneur
  if (m.choixMoral) {
    ({ mesh: moralLockMesh, box: moralLockBox, light: moralLockLight } = buildMoralLock(lieux.cadenas))
  }

  // La caméra au poste : l'œil, et le regard de départ vers son point (à l'horizontale, vers -Z, sans regard)
  const [cx, cy, cz] = lieux.oeil
  camera.position.set(cx, cy, cz)
  if (lieux.regard) {
    ({ yaw, pitch } = aimAngles(lieux.oeil, lieux.regard))
  } else {
    yaw = 0; pitch = 0
  }

  // La lunette part du zoom de départ de la mission (spec du lot 3, précisions de la tâche A5), posé d'un coup, pas lissé
  // depuis la mission d'avant ; la caméra suit dans loop() (syncFov)
  setZoom(m.zoom.depart, { instant: true })
  // La lunette réglée sur la distance qu'annonce Anton (spec du lot 3, décision 1) : la balle recroise la ligne de visée
  // à cette distance, et la lunette l'affiche (« ZÉRO 430 m »)
  setZero(m.zero)
  recoil.reset(); recoilOffset = { pitch: 0, yaw: 0 }   // cadrage de départ sans recul de la mission d'avant

  const groundY = mapGround()   // les pieds des PNJ sur la dalle du port, le tarmac, la route du convoi

  // Les PNJ de la mission : leurs options sortent de src/campaign/apparitions.js (tâche 3b.4 du lot 3), qui les pose
  // chacun à sa place, dans sa zone nommée hors des obstacles de la carte, ou au hasard dans la zone de la mission (x puis
  // z, comme avant : le hasard à graine des captures et du memtest ne bouge pas).
  const commun = {
    random: Math.random, obstacles: getObstacles(), groundY, allure: m.allure, sideFlee: m.fuite === 'laterale',
    marqueurs: m.marqueurs,
    civilColors: [0x7a6aaa, 0xaa7a3a, 0x3a7aaa, 0xaaaaaa, 0x6a9a6a, 0xaa5a8a, 0x5aaa8a, 0xccaa44],
  }

  // La fête à rôles fixes (M6 ; tâche 3b.12 du lot 3, src/campaign/party.js) : la place de la cible, tirée parmi celles
  // des invités qui ne dansent pas (ou imposée par la route de développement ?placeCible=), et les 23 invités, chacun à
  // sa place, deux d'entre eux au modèle et au polo de la cible. Tirée avant tout PNJ, au hasard du jeu.
  const fete = m.casting.fete ? invitesDeLaFete(lieux.places, {
    random: Math.random, fete: m.casting.fete, cible: m.casting.cibles[0], placeImposee: placeCibleDev,
  }) : null

  // Cibles : chacune porte son indice dans casting.cibles (cibleId : la fiche du HUD et le dernier tir mortel la
  // retrouvent par lui). Sa routine (src/campaign/routines.js, tâche 3b.6 du lot 3 : l'appel de Markov, le frère qui suit
  // l'autre) est créée avant elle : elle la pose (un suiveur auprès de son meneur, une cible d'avant) et la mène ensuite.
  // Seule la routine d'appel tire au hasard, celui du jeu. À la fête, la cible 0 est posée à la place que la fête lui a
  // tirée.
  for (const [i, entree] of m.casting.cibles.entries()) {
    const c = fete && i === 0 ? { ...entree, place: fete.cible } : entree
    const routine = c.routine ? creerRoutine(c.routine, lieux, {
      random: Math.random, meneur: c.routine.type === 'suiveur' ? targets[c.routine.meneur] : null,
      vitesseMS: m.allure.cibles, zone: c.zone ? lieux.zones[c.zone] : null,
    }) : null
    const npc = new NPC({ ...optionsDeCible(c, i, lieux, commun, routine), routine })
    npc.cibleId = i
    npcs.push(npc); targets.push(npc)
  }

  // Gardes : une entrée par garde au besoin (sa zone, sa routine : le garde du corps qui suit une cible), le modèle de la
  // mission pour tous
  const gardes = m.casting.gardes
  for (let i = 0; i < nombreDeGardes(gardes); i++) {
    const entree = gardes.entrees?.[i]
    const routine = entree?.routine ? creerRoutine(entree.routine, lieux, {
      random: Math.random, meneur: entree.routine.type === 'suiveur' ? targets[entree.routine.meneur] : null,
      vitesseMS: m.allure.gardes, zone: entree.zone ? lieux.zones[entree.zone] : null,
    }) : null
    const npc = new NPC({ ...optionsDeGarde(gardes, i, lieux, commun, routine), routine })
    npcs.push(npc); guards.push(npc)
  }

  // Civils innocents : tirer dessus, c'est l'échec. À la fête, ce sont les invités, chacun à sa place, dans l'ordre des
  // places (les danseurs dansent sans fin, les autres restent à leur place) ; sinon, les civils de la mission.
  if (fete) {
    for (const [i, invite] of fete.invites.entries()) {
      const npc = new NPC(optionsDInvite(invite, lieux.places[invite.place], commun, i))
      npcs.push(npc); civilians.push(npc)
    }
    feteMontee = { placeCible: fete.cible, assise: lieux.places[fete.cible].assise != null }
  } else {
    const numCivils = nombreDeCivils(m.casting.civils)
    for (let i = 0; i < numCivils; i++) {
      const npc = new NPC(optionsDeCivil(m, i, lieux, commun))
      npcs.push(npc); civilians.push(npc)
    }
  }

  // ── Convoi : 3 jeeps (escorte avant, cible+chauffeur, escorte arrière) ──
  convoyCar = null; convoyTarget = null
  if (m.convoi && targets.length > 0) {
    convoyTarget = targets[0]
    convoyTarget.onVehicle = true

    // Position des sièges (local jeep : avant = +X)
    // Hauteurs calées sur le clip "Sit" (bassin ~0,5 m au-dessus de l'origine)
    // → les fesses tombent PILE sur le châssis/banquette, plus d'assis dans le vide
    const DRIVER = { dx: 0.6, dy: 0.62, dz: 0.55 }   // chauffeur, avant droite
    const PASS   = { dx: 0.6, dy: 0.62, dz: -0.55 }  // passager, avant gauche
    const BACK   = { dx: -1.4, dy: 0.82, dz: 0 }     // banquette arrière (cible)

    const g = guards   // 4 gardes spawnés
    g.forEach(gd => { gd.onVehicle = true })

    const vehicles = []

    // Jeep d'escorte AVANT (offset +16) : 1 chauffeur
    const lead = makeJeep(0x2a3a4a)
    scene.add(lead)
    vehicles.push({ mesh: lead, offsetX: 16, riders: [
      { npc: g[0], ...DRIVER },
    ]})

    // Jeep CIBLE (offset 0) : chauffeur + colonel à l'arrière
    const mid = makeJeep(0x3a4a2a)
    scene.add(mid)
    vehicles.push({ mesh: mid, offsetX: 0, riders: [
      { npc: g[1], ...DRIVER },
      { npc: convoyTarget, ...BACK },
    ]})

    // Jeep d'escorte ARRIÈRE (offset -16) : chauffeur + passager
    const rear = makeJeep(0x4a3a2a)
    scene.add(rear)
    vehicles.push({ mesh: rear, offsetX: -16, riders: [
      { npc: g[2], ...DRIVER },
      { npc: g[3], ...PASS },
    ]})

    // La route de la carte, le long de X, chaussée à groundY : jeeps et occupants sont posés dessus (campaign/convoy.js) ;
    // depart, son entrée, d'où se compte l'abscisse du convoi (dernier tir mortel)
    const route = lieux.route
    convoyCar = { baseX: route.depart, depart: route.depart, z: route.z, groundY, dir: route.sens, speed: m.convoi.vitesse, vehicles }
  }
}

// Cadenas du port retiré et libéré (tiré, mission relancée ou quittée).
function removeMoralLock() {
  if (moralLockMesh) releaseMoralLock(moralLockMesh)
  moralLockMesh = null; moralLockBox = null; moralLockLight = null
}

// Repos du menu (spec du lot 5 §3.5, décision 1, b, T4 de Rayan ; plan, tâche D2) : la première image du menu peinte
// (afterPaint), une seconde de repos, puis au premier moment libre du fil principal (requestIdleCallback, une seconde
// au plus), l'ensemble de la mission que propose alors le bouton principal : COMMENCER, celui de M1 ; REPRENDRE :
// MISSION n, celui de Mn ; VOIR LA FIN, aucun. La première image n'est jamais retardée, et aucun modèle n'est demandé
// dans la première seconde du menu (critère 4 du §8). Rien si le menu a été quitté entre-temps (mission ou briefing
// lancés, menu MULTIJOUEUR, manche du PvP, route de développement) : jamais pendant la phase de jeu. Appelée au
// démarrage, au retour au menu (showMenu) et quand la sauvegarde est effacée.
function chargerAuRepos() {
  afterPaint(() => setTimeout(() => {
    const auRepos = typeof requestIdleCallback === 'function' ? requestIdleCallback : fn => setTimeout(fn, 0)
    auRepos(() => {
      if (gamePhase !== 'menu' || campaignPaused || menuEl.style.display === 'none') return
      chargerModeles(upgradeState.campaignDone ? [] : modelesDeLaMission(missionFor(upgradeState.currentLevel)))
    }, { timeout: 1000 })
  }, 1000))
}

function showMenu() {
  abortInvestigation()
  missionToken++   // la mission est abandonnée : ses minuteurs de fin (kill-cam, civil abattu) ne doivent plus tomber sur le menu
  unmountLevel()   // PNJ, convoi, cadenas, impacts et effets de la mission quittée
  buildMenuDecor()    // la carte de la mission est libérée, le décor du menu revient (comme au démarrage)
  applyQuality()      // hors mission, la résolution dynamique rend la densité pleine
  hideScope()
  releaseMouse()
  hudEl.style.display = 'none'
  instruction.style.opacity = '0'   // l'aide d'une mission quittée avant 5 s ne reste pas sous le menu
  menuEl.style.display = 'flex'
  gameOverEl.style.display = 'none'
  levelClearEl.style.display = 'none'
  pauseEl.style.display = 'none'
  settingsEl.style.display = 'none'
  stopMissionAmbience()
  refreshMenuButtons()
  gamePhase = 'menu'
  chargerAuRepos()   // l'ensemble de la mission proposée, au repos du menu
}

function pauseGame() {
  if (!canPause(missionPhase())) return   // ralenti de la dernière cible, civil abattu : la fin de mission arrive
  gamePhase = 'paused'
  radio.suspendre(); stopRadio()   // Anton se tait sous la pause, la ligne en cours coupée
  hideScope()
  releaseMouse()
  pauseEl.style.display = 'flex'
}

function resumeGame() {
  if (renderLost) return   // seul chemin de la reprise (Échap, REPRENDRE) : jamais sous « Le rendu a été interrompu »
  if (gamePhase !== 'paused') return
  pauseEl.style.display = 'none'
  settingsEl.style.display = 'none'
  gamePhase = 'playing'
  radio.reprendre()
  clock.getDelta()   // évite un grand dt après la pause
}

// Un écran de fin ne s'ouvre jamais sous la pause, ni sous les paramètres ouverts depuis elle.
function hidePause() {
  pauseEl.style.display = 'none'
  settingsEl.style.display = 'none'
}

// Écran de fin (échec, réussite) : seul à l'écran, sans la pause et sans l'aide des commandes, qui restait pâle
// dessous jusqu'à son minuteur de 5 s quand la mission finissait plus tôt.
function clearForEndScreen() {
  hidePause()
  instruction.style.opacity = '0'
}

// REVOIR LE BRIEFING depuis la pause : la cinématique se joue par-dessus la mission figée (la boucle ne met rien à
// jour en phase 'briefing'), puis on revient à la pause sans rien perdre : cibles, score, chrono du rapport.
// Sur l'écran d'échec, le même bouton (btn-rebrief) relance la mission avec son briefing.
function rebriefFromPause() {
  if (!canRebrief(missionPhase())) return
  const t0 = performance.now()
  const token = missionToken
  hidePause()
  stopMissionAmbience()
  gamePhase = 'briefing'
  clock.getDelta()
  cinematic('m' + (((upgradeState.currentLevel - 1) % 6) + 1), {
    audio: cinematicAudio(),   // appelé dans le clic : l'AudioContext reprend sur ce geste
    onDone: () => {
      if (token !== missionToken) return   // mission quittée entre-temps : rien à rétablir
      statStart += performance.now() - t0   // le temps passé dans le briefing ne compte pas dans le rapport
      gamePhase = 'paused'
      pauseEl.style.display = 'flex'
      startMissionAmbience({ rain: !!currentMapInfo.rain, fete: currentMission.musique === 'fete' && !feteCoupee })   // la fête, si la panique ne l'a pas coupée
      clock.getDelta()
    },
  })
}

function showUpgradeScreen() {
  levelClearEl.style.display = 'none'
  upgradeEl.style.display = 'flex'
  renderUpgradeUI()
}

// ─── Règles de la mission (spec du lot 3, §2 f et g ; tâche A8) ────
// Réaction des cibles au coup, fuite vers les sorties et les abris (ou le cône), fenêtres de tir, radio d'Anton, fin
// immédiate ou différée : des modules purs (src/campaign/alarm.js, escape.js, window.js, radio.js, phase.js), menés ici
// sur l'horloge de la mission. Les six missions d'aujourd'hui n'ont ni sortie, ni abri, ni fenêtre, ni ligne, et leur
// fin est immédiate : le jeu y reste celui d'avant la tâche ; les sous-lots 3b à 3d les remplissent.

// Les règles de la mission en cours, d'après ses données (src/campaign/missions/) et ses lieux : startLevel, à chaque
// départ.
function monterRegles() {
  alarme.vider()
  fuite = creerFuite(currentMission, currentAnchors)
  fenetres = creerFenetres(currentMission.fenetres)
  radio = creerRadio(currentMission.radio)
  fin = creerFin(currentMission.fin)
}

// Un événement de la mission (EVENEMENTS, src/campaign/missions/index.js), à l'instant de son horloge : la radio dit les
// lignes qui l'attendent, les fenêtres de tir qui l'attendent s'ouvrent.
function signaler(evenement) {
  radio.signaler(evenement, missionClock)
  fenetres.signaler(evenement, missionClock)
}

// Les événements que les PNJ ont poussés pendant leur mise à jour (NPC.prendreEvenements), pris à chaque image juste
// après elle (loop). 'fuite' (un PNJ entre en fuite, quelle qu'en soit la cause : le cône, la réaction d'A8, un tir
// manqué ; tâche 3b.15) coupe la fête, et n'est jamais signalé (fuirVersLaSortie signale déjà la fuite d'une cible) ; les
// autres événements des cibles sont signalés à la mission ('decroche' : « Il décroche. » d'Anton, tâche 3b.8), ceux des
// autres PNJ sont pris et tus.
function signalerEvenementsDesPnj() {
  for (const npc of npcs) for (const e of npc.prendreEvenements()) {
    if (e === 'fuite') couperLaFete()
    else if (npc.isTarget) signaler(e)
  }
}

// La foule panique ou la cible tombe : la musique de la fête s'arrête (src/audio.js, couperFete ; sans fête, rien), et
// ne revient pas avant le départ suivant (feteCoupee, lue aux départs de la nappe).
function couperLaFete() {
  feteCoupee = true
  couperFete()
}

// Le coup de feu s'entend (shoot) : la radio et les fenêtres apprennent le tir (le premier de la mission, puis chacun),
// et, dans une mission à sorties ou abris, ses cibles réagiront au son du départ, d / 343 s plus tard (alarm.js) ; au
// silencieux, rien à entendre.
function coupEntendu(stats) {
  if (statShots === 1) signaler('premier-tir')
  signaler('tir')
  planifierReactions({ son: stats.silenced ? null : { t: missionClock, depuis: camera.position.toArray() }, chutes: [] })
}

// Une mort dans la mission (cible, garde, civil) : la fin différée garde les corps dès la première (contrat avec le lot
// 4), et les cibles qui voient tomber un collègue (une cible ou un garde, jamais un civil) réagiront à sa chute. Une
// cible tombée est dite à l'alarme : le coup qui l'a tuée n'accroupit personne (la seconde chance de M2, alarm.js).
function surUneMort(npc) {
  if (fin.differee) garderLesCorps()
  if (npc.isTarget) alarme.cibleAbattue(missionClock)
  planifierReactions({ son: null, chutes: [{ t: missionClock, pnj: npc }] })
}

// Les corps de la mission restent jusqu'à son démontage (NPC.garderCorps) : fin différée, la kill-cam du lot 4.
function garderLesCorps() {
  for (const npc of npcs) npc.garderCorps()
}

// Les réactions des cibles à un coup (reagir, alarm.js), mises en attente sur l'horloge de la mission ; rien dans une
// mission sans sortie ni abri.
function planifierReactions(coup) {
  alarme.planifier(reagir(coup, npcs, currentMission, { enVue: voitLaChute }))
}

// Vrai si rien de solide (la carte, les jeeps du convoi) ne coupe le segment de a à b (THREE.Vector3) ; near : ce qui est
// plus près de a ne compte pas (l'appui du poste, devant l'œil du tireur).
function ligneDeVue(a, b, { near = 0 } = {}) {
  const d = b.distanceTo(a)
  if (d < 1e-6) return true
  const ray = new THREE.Ray(a.clone(), b.clone().sub(a).divideScalar(d))
  return !solidHit(ray, missionSolids(), [], { near, far: d })
}

// Une cible voit tomber un collègue : de ses yeux (1,6 m) à son torse (1 m), au moment du coup.
function voitLaChute(observateur, tombe) {
  const yeux = observateur.mesh.position.clone(), torse = tombe.mesh.position.clone()
  yeux.y += 1.6; torse.y += 1
  return ligneDeVue(yeux, torse)
}

// Le tireur voit une cible : de l'œil (au-delà de l'appui du poste) à son torse.
function enVueDuTireur(cible) {
  const torse = cible.mesh.position.clone()
  torse.y += 1
  return ligneDeVue(camera.position, torse, { near: OCCLUSION.departM })
}

// La suite de la réaction d'une cible (alarm.js) : elle fuit vers l'issue de la mission la plus proche (escape.js).
function fuirVersLaSortie(npc) {
  const p = npc.mesh.position
  const issue = issueLaPlusProche([p.x, p.z], fuite.issues)
  if (!issue) return
  npc.fuirVers([issue.x, issue.z])
  signaler('fuite')
}

// Les règles, à chaque image, au temps de la mission, après la balle (dont l'arrivée peut tuer et lancer la fin) : les
// réactions des cibles (la stupeur, puis la fuite vers une issue ; ou, à la seconde chance d'un tir manqué, accroupies,
// la course vers l'issue en suite de leur réaction : tâche 3b.10), les échéances des fenêtres de tir, la radio d'Anton,
// et l'échéance du calme d'une fin différée (le ralenti, jamais avec un échec en attente : canFinish).
function avancerRegles() {
  for (const r of alarme.avancer(missionClock)) {
    if (r.quoi === 'stupeur') r.pnj.react(new THREE.Vector3(...r.depuis))
    else if (r.quoi === 'accroupi') r.pnj.react(new THREE.Vector3(...r.depuis), { dureeS: r.dureeS, puis: npc => fuirVersLaSortie(npc) })
    else fuirVersLaSortie(r.pnj)
  }
  for (const e of fenetres.avancer(missionClock)) {
    echeanceDeFenetre(e)
    if (gamePhase !== 'playing') return   // la fenêtre a fait échouer la mission
  }
  for (const ligne of radio.avancer(missionClock)) direALaRadio(ligne)
  if (fin.echue(missionClock, { cadenas: !!moralLockMesh }) && canFinish(missionPhase())) startKillcam()
}

// L'échéance d'une fenêtre de tir (window.js) : l'échec à son texte, une pénalité (le score et le fil), ou un événement
// de la mission. L'événement raccroche (l'appel de 90 s de M6 fini ; tâche 3b.14) : signalé (« Il raccroche. Il s'en
// va. » d'Anton), et la cible qui téléphone encore raccroche, se lève et part vers la porte (src/campaign/party.js).
function echeanceDeFenetre({ echeance }) {
  if (echeance.echec) triggerGameOver(echeance.echec)
  else if (echeance.penalite) {
    score -= echeance.penalite
    addKillFeed(echeance.fil, true)
    updateHUD()
  } else if (echeance.evenement === 'raccroche') {
    signaler('raccroche')
    raccrocherEtPartir(targets, currentAnchors.sorties.porte, FETE.departVitesse)
  } else if (echeance.evenement) signaler(echeance.evenement)
}

// Une ligne d'Anton (radio.js) : écrite dans le fil, sous son nom, le temps de la lire (2 s après ses bips, et pas moins
// qu'une ligne ordinaire du fil), et dite en bips radio le temps de la ligne (playRadio, src/audio.js).
function direALaRadio(ligne) {
  const el = document.createElement('div')
  el.className = 'kill-entry radio'
  const qui = document.createElement('span')
  qui.className = 'radio-qui'
  qui.textContent = 'ANTON'
  el.append(qui, ligne.texte)
  const tenueS = Math.max(2.8, ligne.dureeS + 2)
  el.style.animationDelay = `0s, ${tenueS - 0.5}s`   // la sortie (index.html), sur la dernière demi-seconde
  killFeed.appendChild(el)
  setTimeout(() => el.remove(), tenueS * 1000)
  playRadio(ligne.dureeS)
}

// La fin de la mission, à la mort de la dernière cible (spec du lot 3, §2 c et g ; contrat avec le lot 4) : la seule
// porte de la fin. tir : le dernier tir mortel ; sa fin dit 'immediate' (le ralenti tout de suite, comme avant la tâche)
// ou 'differee' (le calme de fin.calmeS, en jeu, Anton qui parle, puis le ralenti : avancerRegles). Les fenêtres de tir
// s'arrêtent : il n'y a plus rien à rater.
function lancerFin(tir) {
  if (killcamActive || fin.lancee) return
  fenetres.arreter()
  if ((tir ? tir.fin : fin.differee ? 'differee' : 'immediate') === 'differee') {
    fin.lancer(missionClock)
    signaler('calme')
  } else {
    startKillcam()
  }
}

// ─── Alerte & Game over ────────────────────────────────────────────
function triggerAlert(reason) {
  if (alertActive) return
  alertActive = true
  statAlerts++
  alertTimer = 6
  alertBanner.style.display = 'block'
  playAlert()
  addKillFeed(reason || '⚠ ALERTE : restez caché', true)
  signaler('alerte')

  // Gardes réagissent
  for (const g of guards) {
    if (g.alive) g.alertReact(camera.position)
  }
}

function releaseMouse() {
  if (document.pointerLockElement) document.exitPointerLock()
}

// Échec de la mission, quelle qu'en soit la cause (civil abattu, cible en fuite, convoi parti) : un seul son d'échec,
// le même pour toutes, joué une fois (spec du lot 2, §3.5).
function triggerGameOver(reason) {
  if (!canFail(missionPhase())) return   // une seule fin de mission : pas pendant la kill-cam, pas après la réussite
  gamePhase = 'dead'
  document.getElementById('game-over-reason').textContent = reason
  stopMissionAmbience()
  hideScope()
  releaseMouse()
  clearForEndScreen()
  hudEl.style.display = 'none'
  playGameOver()
  gameOverEl.style.display = 'flex'
}

function triggerLevelClear() {
  // Défense en profondeur : canFail refuse déjà l'échec pendant la kill-cam. Mission déjà finie (échec, réussite),
  // quittée ou sous la pause : rien n'est crédité, la mission n'avance pas.
  if (!canClear(missionPhase())) return
  gamePhase = 'cleared'
  stopMissionAmbience()
  hideScope()
  releaseMouse()
  clearForEndScreen()
  playLevelClear()
  hudEl.style.display = 'none'
  // Réussite enregistrée en une fois : points, score ET mission suivante, avant la sauvegarde.
  // Quitter le jeu ici ne doit pas laisser rejouer (et recréditer) la mission qu'on vient de réussir.
  const n = upgradeState.currentLevel
  const reward = currentMission.points
  const { last } = recordClear(upgradeState, { level: n, reward, score })
  lastCleared = n
  saveProgress()
  // Rapport de mission : rang + temps, tirs, précision
  const elapsed = Math.max(1, Math.round((performance.now() - statStart) / 1000))
  const precision = precisionOf({ shots: statShots, hits: statHits })
  const { label: rank, color: rankCol } = rankFor({ shots: statShots, hits: statHits, alerts: statAlerts })
  // Sous le rang, une ligne par mention que la mission promet et que le bilan tient (UNE BALLE en M1 ; src/campaign/
  // mentions.js), à l'or du jeu
  const mentions = mentionsDuRapport(currentMission, bilanDeMission())
    .map(m => `<div class="lc-mention" style="font-size:14px;letter-spacing:0.3em;color:#ffd44e;margin-bottom:10px;">${m}</div>`).join('')
  document.getElementById('lc-score').innerHTML =
    `<div style="font-size:24px;letter-spacing:0.35em;color:${rankCol};margin-bottom:8px;text-shadow:0 0 18px ${rankCol}55;">${rank}</div>` + mentions +
    `Score : ${score} pts  ·  +${reward} point${reward > 1 ? 's' : ''} d'amélioration<br>` +
    `<span style="color:rgba(200,240,200,0.55);font-size:12px;">⏱ ${elapsed}s &nbsp;·&nbsp; ${statShots} tir${statShots > 1 ? 's' : ''} &nbsp;·&nbsp; précision ${precision}% &nbsp;·&nbsp; alertes ${statAlerts}</span>`

  // Dernier niveau : on propose de voir la fin au lieu d'enchaîner
  document.getElementById('lc-title').textContent = last ? 'RÉSEAU ANÉANTI' : 'MISSION ACCOMPLIE'
  document.getElementById('btn-upgrades').style.display    = last ? 'none' : 'block'
  document.getElementById('btn-see-ending').style.display  = last ? 'block' : 'none'

  levelClearEl.style.display = 'flex'
}

function triggerFleeGameOver() {
  triggerGameOver('Une cible a fui votre champ de vision')
}

// Le convoi a traversé toute la zone sans que le colonel soit abattu : il file
// vers la frontière. Une seule fenêtre de tir — mission ratée (pas de 2e passage).
function triggerConvoyEscaped() {
  triggerGameOver('Le convoi a filé : le colonel a rejoint la frontière')
}

// ─── Tir ───────────────────────────────────────────────────────────
function shoot() {
  // Lunette ouverte à 100 % seulement (spec du lot 2, §3.2), culasse revenue (§3.3), aucune balle en vol, ni pendant le
  // ralenti, ni après un civil abattu
  if (!isScopeReady() || balle || !bolt.ready(missionClock) || !canShoot(missionPhase())) return
  const stats = getStats()
  bolt.fire(missionClock, stats.boltS)   // 1,2 s sans pouvoir tirer (moins avec la Vélocité), sons et jauge
  statShots++
  shotGlow(effectsReduced())   // lueur chaude sur les bords de la lunette : 0,12 d'opacité, 0,06 en effets atténués
  stats.silenced ? playSilencedShot() : playShot()
  stress = Math.min(1, stress + STRESS.parTir)
  coupEntendu(stats)   // la radio, les fenêtres de tir, et les cibles qui entendront le départ (tâche A8)

  // CAPTURER la visée MAINTENANT (le réticule visible au clic), sinon le tremblement a dérivé pendant le vol. La caméra
  // est d'abord recadrée sur le regard du clic : la souris a pu bouger depuis l'image, et le rayon du tir comme la vue
  // gardée pour le rejeu (balle.vue, plus bas) partent de ce même regard.
  aimMissionCamera()
  const ray = rayonDuReticule()
  // La balle (spec du lot 3, §2 c) : de l'œil, le long du réticule, relevée pour recroiser la visée à la distance de
  // réglage de la mission (décision 1), à la vitesse de la Vélocité ; elle vole sur l'horloge de la mission
  balle = lancerBalle({ origine: ray.origin, dir: ray.direction, v0: stats.v0, g: BALLE.gravite, zero: currentMission.zero, tTir: missionClock })
  // Ce que le coup laisse au dernier tir mortel (contrat du lot 4) : la vue de la lunette, avant le recul (le rejeu
  // commence dans la lunette), et l'abscisse du convoi
  balle.vue = { lacet: yaw + recoilOffset.yaw, tangage: pitch + recoilOffset.pitch, zoom: getEffectiveZoom(), fov: camera.fov }
  balle.sTir = convoyCar ? abscisseConvoi(convoyCar) : null
  // Sillage : du canon, sur la trajectoire, jusqu'à ce que la balle rencontrerait si le monde ne bougeait plus (le PNJ,
  // le décor, sinon le bout de son vol) ; l'arrivée le recale si elle trouve autre chose (resolveBullet)
  balle.sillage = spawnTrail(camera.localToWorld(MUZZLE.clone()), balle.traj, predireImpact(balle, toucherSegment))
  // Recul : la vue monte après le départ de la balle, qui va là où l'on visait
  recoil.kick()
}

// Rayon du réticule tel qu'il est dessiné (le tremblement compris), de l'œil, dans le champ que la caméra affiche :
// celui du tir et du télémètre.
function rayonDuReticule() {
  const t = getTrembleOffset()
  const raycaster = new THREE.Raycaster()
  syncFov()   // la caméra prend le champ affiché, celui que getTrembleOffset utilise : réticule et rayon cohérents
  camera.updateMatrixWorld()   // le cadrage de cette image (aimMissionCamera), que le rendu n'a pas encore pris
  raycaster.setFromCamera(new THREE.Vector2((t.x / innerWidth) * 2, -(t.y / innerHeight) * 2), camera)
  return raycaster.ray
}

// Ce qui arrête une balle dans la mission, hors PNJ (spec du lot 2, §3.4) : le décor solide de la carte (src/maps/),
// les jeeps du convoi, et le cadenas du port par sa boîte (plus large que lui : il se vise facilement).
const missionSolids = () => (convoyCar ? [...solidMeshes(), ...convoyCar.vehicles.map(v => v.mesh)] : solidMeshes())
const missionBoxes = () => (moralLockBox ? [{ box: moralLockBox, surface: 'metal', cadenas: true }] : [])

// Ce que la balle rencontre sur un segment de sa trajectoire (spec du lot 3, §2 c ; impactSurSegment,
// src/shot/occlusion.js) : les zones des PNJ de la mission à leur pose du moment, le décor solide de la mission (la
// carte, les jeeps, le cadenas) et les vitres de la carte, traversées. Le télémètre s'en sert aussi (mesurerDistance).
function toucherSegment(seg) {
  return impactSurSegment({ ...seg, npcs, objets: missionSolids(), boites: missionBoxes(), vitres: vitres() })
}

// Distance au point visé (m) : le rayon du réticule contre le décor solide, le sol et les zones des PNJ, jusqu'à la
// portée du télémètre ; null s'il n'y rencontre rien (le ciel).
function mesurerDistance() {
  const { impact } = toucherSegment({ ray: rayonDuReticule(), longueur: TELEMETRE.porteeM, depuisM: 0 })
  return impact ? impact.distance : null
}

// La jeep du convoi dont fait partie un maillage touché, ou null : une marque y reste et roule avec elle.
function jeepOf(objet) {
  const jeeps = convoyCar ? convoyCar.vehicles.map(v => v.mesh) : []
  for (let o = objet; o; o = o.parent) if (jeeps.includes(o)) return o
  return null
}

// Le rôle de ce que la balle a touché : 'target', 'civilian', 'guard' (PNJ), 'lock' (le cadenas), 'decor' ou 'rien'.
function roleDe(impact) {
  return impact.kind === 'npc' ? (impact.npc.isTarget ? 'target' : impact.npc.isCivilian ? 'civilian' : 'guard')
    : impact.cadenas ? 'lock' : impact.kind
}

// Arrivée de la balle (avancerBalle, src/shot/balle.js) : ce qu'elle a rencontré sur sa trajectoire, à l'instant de
// l'impact interpolé dans son segment, contre la pose des PNJ et des jeeps de l'image ; ou rien, une balle perdue au
// bout de son vol (BALLE.volMaxS). hit : l'impact (resolveImpact, src/shot/occlusion.js), plus son rôle ; point : où la
// balle s'arrête.
function resolveBullet(arrivee) {
  const b = balle
  balle = null
  const stats = getStats()

  const hit = { ...arrivee.impact, role: roleDe(arrivee.impact) }
  const { role, npc: closestNpc, part, point: closestPt } = hit
  // Le sillage finit là où la balle est arrivée, même si un PNJ a quitté la ligne, ou y est entré, depuis le coup
  retargetTrail(b.sillage, arrivee.t - b.tTir)
  // Dernier tir mortel (contrat avec le lot 4, src/shot/tirMortel.js) : enregistré à la mort d'une cible, AVANT les sons
  // de l'impact, dont le lot 4 coupe celui de la dernière cible (derniere) quand la kill-cam le rejoue
  if (role === 'target') {
    dernierTirMortel = tirMortel({ balle: b, arrivee, cible: closestNpc, cibles: targets, fin: currentMission.fin,
      support: supportDuTir(convoyCar, closestNpc, b.sTir) })
  }
  // Le son de ce que la balle touche (spec du lot 2, §3.5) : chair, métal, pierre, bois ou sol, entendu le temps que le
  // son revienne du point d'impact jusqu'au tireur (distance / 343 s), vers l'écho de la carte s'il est loin ; rien pour
  // une balle perdue. Il confirme la touche : plus de bip.
  const sons = planShotSounds({ distance: closestPt.distanceTo(b.traj.origine), surface: hit.surface, part })
  playShotSounds(sons)
  lastImpact = { role, surface: hit.surface || null, part: part || null, sons }
  if (isHit(role)) statHits++   // précision du rapport de fin : le cadenas compte, libérer n'interdit pas FANTÔME

  if (closestNpc) {
    // Éclaboussure de sang au point d'impact
    spawnImpact(closestPt, closestNpc.isCivilian ? 0xcc0000 : 0xaa2222, 16)
    // La cible meurt quelle que soit la zone touchée (tête, torse ou membre) ; la zone fixe ses points
    if (closestNpc.isTarget) {
      killTarget(closestNpc, part)
    } else if (closestNpc.isCivilian) {
      killCivilian(closestNpc)
    } else if (closestNpc.isGuard) {
      hitGuard(closestNpc, stats)
    }
  }

  // CHOIX MORAL : tir sur le cadenas du conteneur → les victimes s'échappent
  if (role === 'lock') {
    spawnImpact(moralLockMesh.position.clone(), 0xc9a227, 10)
    const lockPos = moralLockMesh.position.clone()
    removeMoralLock()
    upgradeState.freedVictims = true
    const { points, victimes } = currentMission.choixMoral
    score += points
    addKillFeed(`🔓 Conteneur ouvert : ils s'échappent... (+${points} pts)`)
    signaler('cadenas')
    // les victimes (des silhouettes) s'enfuient du conteneur ; des civils de la mission, sans sosie de ses cibles
    for (let i = 0; i < victimes; i++) {
      const freed = new NPC({
        isCivilian: true, color: 0x8a7a5a,
        x: lockPos.x + 0.5 + i * 0.4, z: lockPos.z + 1 + i * 0.6, groundY: mapGround(),
        allure: currentMission.allure, bounds: currentAnchors.zone,
        casting: castingDesCivils(currentMission),
      })
      freed.flee(lockPos)
      npcs.push(freed); civilians.push(freed)
    }
  }

  // Tir raté : la balle s'arrête dans le décor (gerbe de sa matière, marque persistante sur la surface, qui roule avec
  // une jeep touchée), ou se perd au bout de son vol (BALLE.volMaxS). Sans silencieux, le stress du tir manqué monte, et
  // les PNJ proches du point d'impact réagissent. Une balle perdue ne fait réagir personne (spec du lot 3, §2 c : ni son
  // ni réaction), où qu'elle se perde : en M4 à 430 m, une balle passée au-dessus des PNJ du fond de la zone se perd à
  // une trentaine de mètres d'eux. Le fil ne parle de fuite que si des PNJ fuient : dans une mission à issues, des cibles
  // (reactionsAuTirManque, relecture de 3b.10 : en M2, pas pendant la seconde chance des frères).
  if (role === 'decor' || role === 'rien') {
    const shotPos = closestPt
    if (role === 'decor') {
      spawnSpray(shotPos, hit.normal, hit.surface)
      spawnBulletHole(shotPos, hit.normal, jeepOf(hit.objet))
    }

    let fuyards = 0
    if (!stats.silenced) {
      stress = Math.min(1, stress + STRESS.tirManque)
      if (role === 'decor') {
        // la fuite à 20 m et la réaction à 28 m, sans les cibles d'une mission à issues (src/campaign/panique.js : elles
        // ne fuient que par leur réaction, alarm.js, accroupies d'abord en M2)
        fuyards = reactionsAuTirManque(npcs, shotPos, currentMission)
        checkGuardAlert(shotPos, stats)
      }
    }
    addKillFeed(missFeed(fuyards))
  }

  updateHUD()
}

function killCivilian(npc) {
  npc.die()
  surUneMort(npc)
  fleeNearby(npc.mesh.position, 25)
  playCivilKill()
  addKillFeed('⚠ CIVIL ABATTU : MISSION ÉCHOUÉE', true)
  failPending = true   // d'ici l'échec : ni pause, ni tir, ni briefing revu
  const token = missionToken
  setTimeout(() => {
    if (token !== missionToken) return   // mission relancée entre-temps
    triggerGameOver('Vous avez éliminé un civil innocent')   // le son d'échec une seule fois, dans triggerGameOver
  }, 600)
}

// Le bilan de la mission en cours, lisible à tout moment (le rapport de fin ; la kill-cam du lot 4, à son gel) : les tirs,
// les cibles abattues avec leur instant de la mission, l'enchaînement gagné. mentionsDuRapport (src/campaign/
// mentions.js) en tire les mentions.
function bilanDeMission() {
  return { tirs: statShots, morts: mortsDeCibles.slice(), enchaine: enchaineFait }
}

function killTarget(npc, part = 'torse') {
  npc.die()
  surUneMort(npc)   // ses collègues en vue réagiront ; la fin différée garde les corps
  // Son entrée de la fiche barrée, retrouvée par son cibleId (d'un coup en effets atténués)
  barrerCible(dossierEl, npc.cibleId, { anime: !effectsReduced() })
  // Plus de bip de confirmation : le son de l'impact sur la chair confirme la touche (resolveBullet)
  // Cible en mouvement (véhicule) = tir difficile = plus de points ; tête ×2, torse ×1, membre ×0,6 (src/shot/score.js)
  const bonus = targetScore({ onVehicle: npc.onVehicle, still: npc.isStill(), part })
  score += bonus
  stress = Math.max(0, stress - STRESS.cibleAbattue)
  addKillFeed(part === 'tete' ? `🎯 HEADSHOT : cible éliminée (+${bonus} pts)`
    : part === 'membre' ? `✓ Cible éliminée, touchée au membre (+${bonus} pts)` : `✓ Cible éliminée (+${bonus} pts)`)

  // Enchaînement (src/campaign/mentions.js) : deux cibles abattues à moins de la fenêtre de la mission, au temps de la
  // mission (la pause et le ralenti n'y comptent pas) ; par défaut, la double élimination de 4 s
  const ecart = mortsDeCibles.length ? missionClock - mortsDeCibles.at(-1).t : Infinity
  mortsDeCibles.push({ cibleId: npc.cibleId, t: missionClock })
  const enchaine = bonusEnchainement(ecart, currentMission.enchainement)
  if (enchaine) {
    score += enchaine.points
    addKillFeed(enchaine.fil)
    if (enchaine.mention) enchaineFait = true
  }
  signaler('cible')
  couperLaFete()   // la cible abattue : la fête s'arrête

  // Si c'était la cible du convoi, la jeep part en roue libre et s'arrête
  if (npc === convoyTarget && convoyCar) {
    convoyCar.speed *= 0.15
    convoyTarget = null
  }

  const shotPos = npc.mesh.position.clone()
  // Témoins fuient, gardes réagissent ; les cibles d'une mission à issues attendent leur réaction (alarm.js) : en M2, le
  // survivant ne fuit pas sur-le-champ, à l'opposé de son frère, il se fige, puis court vers la ruelle
  fleeNearby(shotPos, 18, { exclure: ciblesExclues(currentMission) })
  reactNearby(shotPos, 30)

  for (const g of guards) {
    if (g.alive && g.mesh.position.distanceTo(shotPos) < 22) {
      g.alertReact(camera.position)
    }
  }

  if (!getStats().silenced) {
    checkGuardAlert(shotPos, getStats())
  }

  checkWin()
}

// Garde touché (spec du lot 2, §3.4) : il tombe toujours, quelle que soit la zone ; sans silencieux, le bruit du tir
// déclenche l'alerte ; au silencieux, les autres gardes réagissent sans alerte (guardHit, src/shot/score.js).
function hitGuard(npc, stats) {
  const issue = guardHit(stats)
  if (issue.meurt) { npc.die(); surUneMort(npc) }
  addKillFeed(issue.feed)
  if (issue.gardesReagissent) {
    for (const g of guards) {
      if (g.alive) g.react(npc.mesh.position)
    }
  }
  if (issue.alerte) {
    triggerAlert('⚠ Garde abattu : ALERTE DÉCLENCHÉE')
    stress = Math.min(1, stress + STRESS.gardeTouche)
  }
}

function checkGuardAlert(shotPos, stats) {
  if (stats.silenced) return
  for (const g of guards) {
    if (!g.alive) continue
    const dist = g.mesh.position.distanceTo(shotPos)
    if (dist < 25) {
      g.react(shotPos)
      if (dist < 12 && !alertActive) {
        triggerAlert('⚠ Garde alerté par le tir')
      }
    }
  }
}

// Fait fuir les PNJ vivants à moins de `radius` de `pos` (fuirAutour, src/campaign/panique.js) ; rend le nombre de ceux
// qui fuient (une cible à bord d'un véhicule ne fuit pas à pied). exclure : ceux qui n'y fuient pas ; par défaut, les
// cibles d'une mission à sorties, à abris ou à seconde chance (ciblesExclues) : leur fuite passe par leur réaction au coup
// (src/campaign/alarm.js), vers une issue (tâches A8 et 3b.10).
function fleeNearby(pos, radius, { exclure = ciblesExclues(currentMission) } = {}) {
  return fuirAutour(npcs, pos, radius, { exclure })
}

// Fige (react) les PNJ vivants à moins de `radius` de `pos`, à l'instant de l'impact (reagirAutour, src/campaign/
// panique.js). exclure : par défaut, les cibles d'une mission à issues (ciblesExclues) : elles se figent au plus tôt du son
// du départ et de la chute vue d'un collègue (leur réaction au coup, src/campaign/alarm.js), jamais à l'arrivée de la
// balle, ni au silencieux sans chute vue (relecture de A8).
function reactNearby(pos, radius, { exclure = ciblesExclues(currentMission) } = {}) {
  reagirAutour(npcs, pos, radius, { exclure })
}

function isInCameraFOV(worldPos) {
  const toTarget = new THREE.Vector3().subVectors(worldPos, camera.position).normalize()
  const forward  = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion)
  const dot      = forward.dot(toTarget)
  // Toujours utiliser 80° (pas le FOV zoomé) — sinon game over injuste au moindre écart
  const halfFovRad = THREE.MathUtils.degToRad(FUITE.coneDeg / 2)
  return dot > Math.cos(halfFovRad)
}

// La fuite des cibles (spec du lot 3, §2 f ; src/campaign/escape.js), à chaque image : dans une mission à sorties ou
// abris, une cible en fuite qui en atteint un fait échouer la mission (au texte de l'issue), et, en option, une cible
// en fuite hors de vue plus de perteDeVueS s ; sans eux, le cône d'avant le lot 3 : une cible en fuite hors du cône de
// FUITE.coneDeg, à plus de FUITE.coneDistanceM de la caméra (le délai pour se retourner). dt : la durée de l'image.
function checkFledTargets(dt) {
  const fui = fuite.verifier(targets, dt, {
    horsDuCone: t => !isInCameraFOV(t.mesh.position) && t.mesh.position.distanceTo(camera.position) > FUITE.coneDistanceM,
    enVue: enVueDuTireur,
  })
  if (!fui) return
  if (fui.message) triggerGameOver(fui.message)
  else triggerFleeGameOver()
}

function checkWin() {
  if (targets.filter(t => t.alive).length === 0 && !killcamActive) lancerFin(dernierTirMortel)
}

// ─── Kill-cam : le temps ralentit sur la dernière cible ────────────
function startKillcam() {
  killcamActive = true
  timeScale = 0.18                       // ralenti dramatique
  const ov = document.createElement('div')
  ov.id = 'killcam-ov'
  ov.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:140;'
  ov.innerHTML = `
    <div style="position:absolute;top:0;left:0;right:0;height:12vh;background:#000;"></div>
    <div style="position:absolute;bottom:0;left:0;right:0;height:12vh;background:#000;"></div>
    <div style="position:absolute;inset:0;background:radial-gradient(ellipse at center, rgba(0,0,0,0) 55%, rgba(120,0,0,0.35) 100%);"></div>
    <div style="position:absolute;top:46%;left:0;right:0;text-align:center;
      font-family:'Courier New',monospace;font-size:30px;letter-spacing:0.45em;
      color:#ff5544;text-shadow:0 0 24px rgba(255,40,20,0.7);">CIBLE NEUTRALISÉE</div>`
  document.body.appendChild(ov)
  // Pendant le ralenti, ni pause, ni tir, ni échec (gardes de phase) : la fin du minuteur trouve la mission en jeu.
  // Le ralenti et le calque s'arrêtent dans tous les cas, la réussite seulement pour la mission qui l'a lancé.
  const token = missionToken
  setTimeout(() => {
    timeScale = 1
    ov.remove()
    if (token === missionToken) triggerLevelClear()   // mission relancée entre-temps : pas d'écran de réussite
  }, 1500)
}

function addKillFeed(text, danger = false) {
  const el = document.createElement('div')
  el.className = 'kill-entry'
  el.textContent = text
  if (danger) { el.style.borderLeftColor = '#ff4444'; el.style.color = '#ff8888' }
  killFeed.appendChild(el)
  setTimeout(() => el.remove(), 2800)
}

// ─── HUD ───────────────────────────────────────────────────────────
function updateHUD() {
  hudTargets.textContent = targets.filter(t => t.alive).length
  hudScore.textContent = score
  document.getElementById('hud-zoom').textContent = `×${getZoom().toFixed(1)}`
}

// ─── Inputs ────────────────────────────────────────────────────────
document.addEventListener('contextmenu', e => e.preventDefault())

document.addEventListener('mousedown', e => {
  if (gamePhase !== 'playing') return
  if (e.button === 2) { showScope(); stress = Math.min(1, stress + STRESS.ouvertureLunette) }
  if (e.button === 0 && isVisible()) shoot()
})

document.addEventListener('mouseup', e => {
  if (e.button === 2) {
    closeScope()   // la visée s'arrête, l'image se referme en douceur (LUNETTE.fermetureMs)
    stress = Math.max(0, stress - STRESS.fermetureLunette)
  }
})

document.addEventListener('mousemove', e => {
  if (!isVisible() || gamePhase !== 'playing') return
  // Sensibilité sur le zoom affiché (lissé), celui de l'image que le joueur voit
  const zoom = getEffectiveZoom()
  const s = SENSITIVITY * sensMultiplier() / (zoom * 0.4)
  yaw   -= e.movementX * s
  pitch -= e.movementY * s * invertY()
  pitch  = clampPitch(pitch)   // [-1,35 ; 0,5] rad : toute la place de M2 atteignable depuis le toit
  // Pas de limite sur yaw — rotation libre à 360°
})

// Molette, lunette tenue pendant la mission : un cran de zoom (0,5, sur la grille de ce pas), entre les bornes de la
// mission, son minimum et son maximum relevé par l'amélioration Lunette (décision 2 de la spec du lot 3 ; src/aim.js)
function zoomALaMolette(e) {
  if (!isVisible() || gamePhase !== 'playing') return
  const bornes = bornesDuZoom(currentMission.zoom, getStats().maxZoomScale)
  setZoom(zoomApresCran(getZoom(), e.deltaY > 0 ? -1 : 1, bornes))   // le champ de vision suit dans loop() (syncFov)
}
document.addEventListener('wheel', zoomALaMolette, { passive: true })

document.getElementById('canvas').addEventListener('click', () => {
  if (gamePhase === 'playing') document.getElementById('canvas').requestPointerLock()
})

// Clavier du mode histoire : toujours les touches physiques (e.code), le clavier de Rayan est en AZERTY.
const isShift = code => code === 'ShiftLeft' || code === 'ShiftRight'

// Écrans où l'on tape (code de partie, touche à remapper) : le raccourci de mission s'y tait.
const TYPING_SCREENS = ['mp-menu', 'mp-create', 'mp-join', 'mp-result', 'settings-screen']
const overlayOpen = () => TYPING_SCREENS.some(id => {
  const el = document.getElementById(id)
  return !!el && getComputedStyle(el).display !== 'none'
})

// Apnée : maintenir Maj pour stabiliser la visée
document.addEventListener('keydown', e => {
  if (campaignPaused) return   // mode PvP actif : le mode histoire ne réagit pas
  if (renderLost) return       // écran « Le rendu a été interrompu » : ni reprise de la partie dessous, ni mission lancée
  if (isShift(e.code)) holdBreathKey = true

  // Échap : pause / reprise
  if (e.code === 'Escape' && !e.repeat) {
    if (gamePhase === 'playing') pauseGame()
    else if (gamePhase === 'paused') {
      // Si on est dans les paramètres, on les ferme d'abord
      if (settingsEl.style.display === 'flex') closeSettings()
      else resumeGame()
    }
  }

  // Raccourci de développement : 1 à 6 (rangée du haut ou pavé numérique) depuis le menu ou un écran de fin pour
  // sauter à une mission (campaign/shortcuts.js). Jamais en production, ni pendant une saisie : les codes PvP
  // contiennent des chiffres.
  if (e.target.closest && e.target.closest('input, textarea')) return
  const n = levelShortcut(e.code, { dev: import.meta.env.DEV, phase: gamePhase, overlayOpen })   // appelée au besoin
  if (n !== null) {
    jumpToLevel(upgradeState, n)   // la campagne reprend à cette mission : elle n'est plus finie
    launchLevel(upgradeState.currentLevel)
  }
})
document.addEventListener('keyup', e => {
  if (isShift(e.code)) holdBreathKey = false
})
// Alt-Tab avec Maj enfoncée : le keyup n'arrive jamais à la page, l'apnée resterait bloquée.
window.addEventListener('blur', () => { holdBreathKey = false })

// ─── Upgrade UI ────────────────────────────────────────────────────
function renderUpgradeUI() {
  document.getElementById('upgrade-points').textContent = `Points disponibles : ${upgradeState.points}`
  document.getElementById('level-info').textContent =
    `Mission ${lastCleared} terminée → Mission ${lastCleared + 1}`

  const grid = document.getElementById('upgrade-grid')
  grid.innerHTML = ''

  for (const [key, upg] of Object.entries(UPGRADES)) {
    const lvl = upgradeState.levels[key]
    const maxed = lvl >= upg.max
    const cost = maxed ? 0 : upg.cost[lvl]
    const canAfford = upgradeState.points >= cost

    const card = document.createElement('div')
    card.className = 'upg-card' + (maxed ? ' maxed' : '')

    card.innerHTML = `
      <div class="upg-name">${upg.name}</div>
      <div class="upg-desc">${upg.desc}</div>
      <div class="upg-level">${Array.from({ length: upg.max }, (_, i) =>
        `<div class="upg-pip ${i < lvl ? 'filled' : ''}"></div>`
      ).join('')}</div>
      <div class="upg-cost">${maxed ? 'MAX' : canAfford ? `Coût : ${cost} pt` : `<span style="color:#ff8080">${cost} pt, insuffisant</span>`}</div>
    `

    if (!maxed && canAfford) {
      card.onclick = () => {
        upgradeState.points -= cost
        upgradeState.levels[key]++
        saveProgress()
        renderUpgradeUI()
      }
    }
    grid.appendChild(card)
  }
}

// ─── Game Loop ─────────────────────────────────────────────────────
// Mis à true par le mode PvP (pvp.js) le temps qu'il prend la main sur
// scene/camera/renderer — sinon la dérive caméra du menu et la boucle
// du mode histoire entreraient en conflit avec le rendu du PvP.
export let campaignPaused = false
export function setCampaignPaused(v) { campaignPaused = v; if (v) clock.getDelta() }

// Champ de vision de la mission : celui de la lunette (60 / zoom affiché ouverte, 60 fermée, et entre les deux pendant
// l'ouverture et la fermeture).
function syncFov() {
  const f = getScopeFov()
  if (camera.fov !== f) { camera.fov = f; camera.updateProjectionMatrix() }
}

// Caméra sniper (position fixe, rotation libre, zoom de la lunette) : chaque image de la mission, et la vue de départ
// de la route ?memtest=1.
function aimMissionCamera() {
  syncFov()
  const [baseX, baseY, baseZ] = currentAnchors ? currentAnchors.oeil : [0, 8, 30]   // l'œil du poste de la mission
  // Regard du joueur, plus le recul du dernier coup qui y revient (spec du lot 2, §3.3)
  const euler = new THREE.Euler(pitch + recoilOffset.pitch, yaw + recoilOffset.yaw, 0, 'YXZ')
  const dir = new THREE.Vector3(0, 0, -1).applyEuler(euler)
  camera.position.set(baseX, baseY, baseZ)
  camera.lookAt(baseX + dir.x, baseY + dir.y, baseZ + dir.z)
}

// Menu principal : la caméra tourne lentement autour du décor (tm en secondes).
function driftMenuCamera(tm) {
  camera.position.set(Math.sin(tm * 0.07) * 26, 11 + Math.sin(tm * 0.045) * 2, Math.cos(tm * 0.07) * 26)
  camera.lookAt(0, 4, 0)
  camera.fov = 55
  camera.updateProjectionMatrix()
}

// Préréglage graphique (spec du lot 1 §4.3, gfx/quality.js) : densité de pixels et ombre du soleil (scene.js), ombre
// des personnages selon leur rôle (npc.js : PNJ créés ensuite, et ceux déjà en scène), résolution dynamique d'Auto
// remise à 1. Au démarrage, au changement de réglage, à chaque montage de mission et au retour au menu.
function applyQuality() {
  quality = presetFor(settings.graphics, window.devicePixelRatio)
  resolution = quality.dynamic ? createResolutionController({ min: 0.7, max: 1 }) : null
  resolutionScale = 1
  applyRenderQuality(quality, resolutionScale)
  resizeScope(innerWidth, innerHeight, quality.pixelRatio)   // réticule net, à la densité du rendu
  setNpcShadows(quality.npcShadows)
  for (const npc of npcs) npc.applyShadows(quality.npcShadows)
}

// Canevas de la lunette redimensionné avec la fenêtre (et au préréglage, applyQuality), jamais à chaque image.
window.addEventListener('resize', () => resizeScope(innerWidth, innerHeight, quality.pixelRatio))
// Densité d'écran changée (zoom du navigateur, fenêtre passée sur un écran d'une autre densité, ce qui ne déclenche pas
// toujours resize) : le préréglage est réappliqué pour le nouvel écran, au rendu comme au canevas de la lunette, et la
// résolution dynamique d'Auto repart de 1 (la cadence de l'écran a pu changer).
onPixelRatioChange(window, () => applyQuality())

// Qualité choisie dans les Paramètres : enregistrée et appliquée tout de suite (en pause aussi).
function setGraphics(name) {
  settings.graphics = name
  saveSettings()
  applyQuality()
}

// Résolution dynamique (Auto) : nourrie de la durée de chaque image en mission seulement ; la densité de pixels n'est
// réappliquée que quand l'échelle change (au plus une fois par seconde, voir createResolutionController). La durée est
// l'écart entre les horodatages de deux images, tels que requestAnimationFrame les passe à loop : sur un écran à 60 Hz,
// elle ne descend jamais sous 16,7 ms, et le contrôleur compte une image à la cadence de l'écran comme rapide (sinon
// une échelle abaissée par un à-coup ne remonterait plus de la mission). applyQuality en recrée un, à l'échelle 1, à
// chaque montage de mission, au retour au menu et au changement de réglage.
function feedResolution(frameMs, t) {
  if (!resolution || gamePhase !== 'playing') return
  const s = resolution.push(frameMs, t)
  if (s !== resolutionScale) {
    resolutionScale = s
    applyRenderQuality(quality, resolutionScale)
  }
}

// Panneau de performances (?stats=1 ou réglage « Afficher les performances ») : toutes les phases, PvP compris (sa
// boucle rend, celle-ci mesure), sauf l'enquête, qui affiche son propre compteur au même endroit. Il relève la
// dernière image rendue. Son module n'est chargé qu'une fois le panneau demandé (spec du lot 5 §3.6, ligne 6 ; plan du
// lot 5, tâche J2), rien n'est affiché avant son arrivée ; en échec, le jeu continue sans panneau, sans nouvel essai.
let lastFrameAt = performance.now()
function syncStatsPanel(frameMs) {
  const wanted = (STATS_URL || settings.showStats) && gamePhase !== 'investigation'
  if (!statsPanel) {
    if (wanted && !statsDemande) {
      statsDemande = true
      import('./gfx/stats.js').then(m => { statsPanel = m.createStatsPanel({ renderer }) }, err => console.error('[performances]', err))
    }
    return
  }
  if (wanted && !statsPanel.visible) statsPanel.show()
  else if (!wanted && statsPanel.visible) statsPanel.hide()
  statsPanel.update(frameMs)
}

// rafAt : horodatage que requestAnimationFrame passe au rappel, le début de l'image (aligné sur la synchro de l'écran).
// Il mesure la durée de l'image pour le panneau et la résolution dynamique : performance.now(), lu dans le rappel,
// arriverait avec un retard variable sur la synchro (autres rappels, tâches), et cette gigue grossirait la p95 des
// écarts jusqu'à empêcher la remontée à la cadence de l'écran (relecture de L4, spec §8). Le premier appel, direct, n'a
// pas d'horodatage : performance.now(). La première image d'après peut commencer avant lui : durée nulle, pas négative.
function loop(rafAt) {
  requestAnimationFrame(loop)
  const frameAt = Number.isFinite(rafAt) ? rafAt : performance.now()
  const frameMs = Math.max(0, frameAt - lastFrameAt)
  lastFrameAt = frameAt
  syncStatsPanel(frameMs)
  feedResolution(frameMs, frameAt)
  if (campaignPaused) return
  // timeScale < 1 pendant la kill-cam (ralenti)
  const dt = Math.min(clock.getDelta(), 0.05) * timeScale
  if (gamePhase === 'investigation') {   // l'enquête du prologue : sa propre scène, la caméra du jeu
    const run = enquete
    if (run && run.handle) {
      try { run.handle.update(dt); renderer.render(run.handle.scene, camera) }
      catch (e) { console.error('[enquête]', e); run.next() }
    }
    return
  }
  // Cinématique en motion design, attente des modèles (écran PRÉPARATION DU DOSSIER) : pas de rendu WebGL, le canevas
  // garde sa dernière image
  if (gamePhase === 'briefing' || gamePhase === 'loading') return

  if (gamePhase === 'playing') {
    updateMapAmbient(dt)   // météo de la map (pluie du port…)
    // halo du cadenas moral qui pulse (attire l'œil)
    if (moralLockLight) moralLockLight.intensity = 1.5 + Math.sin(performance.now() / 170) * 0.9
    for (const npc of npcs) npc.update(dt)
    signalerEvenementsDesPnj()   // Markov qui décroche (« Il décroche. »)

    // ── Déplacement du convoi (plusieurs jeeps + occupants, abattus compris) ──
    // Convoi sorti par la droite : s'il reste un colonel VIVANT à bord, il a filé → mission ratée. Sinon (déjà
    // abattu) le convoi s'immobilise hors champ : pas de boucle infinie qui offrirait des essais gratuits.
    if (convoyCar && stepConvoy(convoyCar, dt, convoyTarget)) { triggerConvoyEscaped(); return }

    // Vérifier si une cible a fui (sauf cible en véhicule) : une issue atteinte, ou le cône (src/campaign/escape.js)
    checkFledTargets(dt)
    if (gamePhase !== 'playing') return

    // Le temps de la mission avance (la balle, la culasse)
    missionClock += dt

    // La balle (spec du lot 3, §2 c) : APRÈS les PNJ et le convoi, le bout de trajectoire parcouru pendant l'image est
    // cherché contre leur pose du moment. C'est l'ordre « PNJ, puis segments de la balle » du contrat avec le lot 4 : le
    // rejeu de la kill-cam retrouve la cible dans la pose où le segment l'a touchée.
    if (balle) {
      const arrivee = avancerBalle(balle, missionClock, toucherSegment)
      if (arrivee) resolveBullet(arrivee)
    }

    // Les règles de la mission (tâche A8), après la balle : réactions des cibles, fenêtres de tir, radio d'Anton, échéance
    // du calme d'une fin différée
    avancerRegles()
    if (gamePhase !== 'playing') return

    // Coup de feu (spec du lot 2, §3.3), au temps de la mission : la culasse s'ouvre puis se referme (sons à leurs
    // instants, jauge sous le réticule), et le recul revient vers la visée du joueur
    for (const son of bolt.cues(missionClock)) son === 'ouverture' ? playBoltOpen() : playBoltClose()
    setBoltProgress(bolt.progress(missionClock))
    recoilOffset = recoil.update(dt)

    // ── Apnée (retenir son souffle) : visée quasi stable, au plus APNEE.dureeS, jauge rechargée en APNEE.rechargeS ──
    isHolding = holdBreathKey && isVisible() && breathMeter > 0.02
    if (isHolding) {
      breathMeter = Math.max(0, breathMeter - dt / APNEE.dureeS)
      setSteady(APNEE.stabilite)
    } else {
      breathMeter = Math.min(1, breathMeter + dt / APNEE.rechargeS)   // récupération
      setSteady(1)
    }
    setHoldingBreath(isHolding)

    // Stress, en secondes : il monte lunette ouverte (moins vite avec le Sang-froid), redescend lunette fermée, et
    // l'apnée en ajoute (manque d'air). Vitesses dans src/shot/tuning.js.
    stress = stepStress(stress, dt, { scoped: isVisible(), holding: isHolding, rate: getStats().stressRate })
    setStress(stress)

    // Audio respiration / cœur
    updateStressAudio(dt, stress, isVisible())

    // HUD barre d'apnée
    const breathFill = document.getElementById('breath-fill')
    if (breathFill) {
      breathFill.style.width = (breathMeter * 100) + '%'
      breathFill.style.background = breathMeter > 0.3 ? '#6ec8ff' : '#ff6644'
    }

    // Alerte (avertissement visuel — ne fait PLUS échouer la mission)
    // Tirer révèle forcément le sniper, donc être repéré ne tue pas.
    // La seule façon d'échouer : laisser une cible fuir, ou toucher un civil.
    if (alertActive) {
      alertTimer -= dt
      if (alertTimer <= 0) {
        alertActive = false
        alertBanner.style.display = 'none'
      }
    }

    // HUD stress
    const pct = stress * 100
    stressFill.style.width = pct + '%'
    stressFill.style.background = pct < 40 ? '#4eff4e' : pct < 70 ? '#ffd44e' : '#ff4444'

    // Lunette : ouverture, fermeture et zoom lissé, avant que la caméra ne prenne son champ (aimMissionCamera)
    updateScope(dt)
    // Tremblement scope
    if (isVisible()) updateTremble(dt)

    // Effets (traceurs, impacts, poussière)
    updateEffects(dt)

    aimMissionCamera()

    // Télémètre (spec du lot 3, §2 c), sur le cadrage de cette image : lunette tenue, la distance au point visé, relevée
    // 10 fois par seconde ; lunette fermée, il repartira d'une mesure immédiate
    if (isVisible()) distanceVisee = telemetre.update(dt, mesurerDistance)
    else telemetre.reset()
    setTelemetre(distanceVisee)

    updateHUD()
  } else {
    // Effets continuent même hors-jeu (pour la dernière éclaboussure)
    updateEffects(dt)
    // Menu principal : la caméra dérive lentement autour du décor (fond vivant)
    if (gamePhase === 'menu') {
      driftMenuCamera(performance.now() / 1000)
    } else {
      syncFov()   // pause, échec, réussite : lunette fermée, la vue revient à 60° sous l'écran affiché
    }
  }

  renderer.render(scene, camera)
  drawScope()
}

loop()

// ─── Contexte WebGL perdu (spec du lot 1 §4.4) ─────────────────────
// Pilote graphique réinitialisé, mise en veille, carte saturée : plus rien ne s'affiche. La partie se met en pause
// derrière l'écran « Le rendu a été interrompu » et le pointeur revient ; elle y reste (renderLost : ni Échap ni
// REPRENDRE ne la reprennent, une mission en attente des modèles ou en briefing ne démarre pas ; makeModal : le reste
// de la page est inerte, le menu pause dessous n'est plus atteignable au clavier). Contexte rendu par le navigateur, ou
// RECHARGER : la page se recharge (la sauvegarde est faite à chaque réussite). Pendant la kill-cam ou un échec en
// attente, la pause est refusée (canPause) : la fin de mission tombe sous l'écran, et la réussite est enregistrée.
const contextLostEl = document.getElementById('context-lost')
function onRenderLost() {
  renderLost = true
  if (gamePhase === 'playing') pauseGame()
  hideScope()
  releaseMouse()
  contextLostEl.hidden = false
  makeModal(contextLostEl)
  document.getElementById('btn-context-reload').focus()
}
watchContextLoss(renderer.domElement, { onLost: onRenderLost, onRestored: () => location.reload() })
document.getElementById('btn-context-reload').onclick = () => location.reload()

// Le menu principal s'affiche directement au chargement.
// Le prologue se joue après le clic sur COMMENCER, une fois par campagne (voir playPrologue).

// Développement : ?cine=m3&freeze=12000&port=libres joue (ou fige) une cinématique directement.
if (import.meta.env.DEV) {
  const q = new URLSearchParams(location.search)
  // Mémoire GPU / JS de la partie (contrôle du nettoyage, spec §6.8) : __mem() dans la console. images : rendus de la
  // scène depuis le chargement (renderer.info), immobile pendant une cinématique, où rien ne doit être rendu.
  window.__mem = () => {
    let objets = 0; scene.traverse(() => objets++)
    const i = renderer.info
    return { geometries: i.memory.geometries, textures: i.memory.textures, programmes: i.programs ? i.programs.length : 0,
      appels: i.render.calls, triangles: i.render.triangles, objets, images: i.render.frame,
      tasJSMo: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e6) : null }
  }
  // Décor de la scène (scripts/capture-mission.mjs, retour au menu) : couleur du fond (celle de la carte affichée,
  // 87a0b0 pour la rue) et type des objets qui ne sont ni la carte ni les trois lumières du jeu (impacts, effets,
  // cadenas, PNJ ou jeeps restés dans la scène).
  window.__decor = () => ({ fond: scene.background && scene.background.getHexString(),
    horsCarte: scene.children.filter(o => !isMapObject(o) && o !== ambient && o !== sun && o !== fill).map(o => o.type) })
  // Direction où la caméra regarde (degrés ; tangage positif vers le haut) : la visée du joueur et le recul compris.
  const viewAngles = () => {
    const d = camera.getWorldDirection(new THREE.Vector3())
    const deg = r => +THREE.MathUtils.radToDeg(r).toFixed(4)
    return { lacet: deg(Math.atan2(-d.x, -d.z)), tangage: deg(Math.asin(Math.max(-1, Math.min(1, d.y)))) }
  }
  // Visée (relectures du zoom choisi et affiché, de l'ouverture de la lunette, de la culasse, du stress, du
  // tremblement en milliradians et en pixels, du regard et du recul) : __aim() dans la console ; pret : le clic gauche
  // tire (lunette ouverte à 100 %, culasse revenue, aucune balle en vol) ; horloge : le temps de la mission en secondes
  // (missionClock, celui de la culasse et de la balle), pour mesurer une durée du jeu sans dépendre de la vitesse de la
  // machine ; telemetre : la distance au point visé qu'affiche la lunette (m, null sans mesure) ; zero : son réglage (m)
  window.__aim = () => ({ fov: camera.fov, zoom: getZoom(), zoomAffiche: getEffectiveZoom(), scoped: isVisible(),
    ouverture: getScopeOpenness(), pret: isScopeReady() && bolt.ready(missionClock) && !balle,
    telemetre: distanceVisee, zero: currentMission ? currentMission.zero : null,
    culasse: +bolt.progress(missionClock).toFixed(3), horloge: missionClock, stress,
    trembleMrad: getTrembleMrad(), tremblePx: getTrembleOffset(), regard: viewAngles(),
    reculDeg: { tangage: +THREE.MathUtils.radToDeg(recoilOffset.pitch).toFixed(4), lacet: +THREE.MathUtils.radToDeg(recoilOffset.yaw).toFixed(4) } })
  // ?solides=1 : chaque maillage qui arrête la balle prend la couleur de sa matière (pierre gris clair, métal bleu,
  // bois orange, sol vert ; src/maps/prims.js, SOLID_TINTS), la carte affichée et toutes celles qui suivent, jeeps et
  // décor du menu compris.
  if (q.has('solides')) setSolidTint(true)
  // ?placeCible=assis2 : la cible de la fête de M6 posée à cette place (une place de la fête où l'on ne danse pas ; tâche
  // 3b.12 du lot 3), au lieu de la place tirée, à chaque montage : les captures et scripts/verif-mission.mjs (tete) la
  // trouvent assise ou debout sans relancer la mission. Un nom qui n'en est pas une est ignoré, avec un avertissement.
  if (q.has('placeCible')) {
    const nom = q.get('placeCible'), places = missionFor(6).casting.fete?.places ?? []
    if (places.includes(nom) && roleDePlace(nom) !== 'danse') placeCibleDev = nom
    else console.warn(`?placeCible=${nom} ignoré : pas une place de la fête de M6 où l'on ne danse pas`)
  }
  // Son de la mission (spec du lot 2, §3.5 ; scripts/verif-mission.mjs) : __son() dit l'écho monté (son acoustique),
  // la pluie, la nappe et l'état du contexte audio
  window.__son = () => audioState()
  // Mission en cours (relectures des gardes de phase, vérifications sans interface) : __mission() dans la console ;
  // balle : une balle en vol ; dernierImpact : ce que la dernière balle a touché ({ role, surface, part, sons }, voir
  // resolveBullet ; sons : le calendrier joué à son arrivée, planShotSounds) ; tirMortel : le dernier tir mortel, résumé
  // (instants, temps de vol, distance, zone, cible, derniere, fin, réglage, vitesse, vitres traversées ; le PNJ et les
  // vecteurs restent dans la page) ; regles : les règles de la mission (tâche A8 du lot 3) : les réactions en attente,
  // les fenêtres ouvertes, les lignes d'Anton en attente, le calme d'une fin différée (secondes restantes, null sans
  // calme) et l'état de chaque PNJ ; routines (tâche 3b.8) : les PNJ qui ont eu une routine, dans l'ordre de npcs ({ role,
  // routine, etat : la phase de la routine, 'appel' quand Markov téléphone ; 'finie' une fois suspendue }) ; telephones :
  // les téléphones à l'oreille (visibles, la pose du bras finie) ; fete (tâche 3b.12) : la fête montée, { placeCible,
  // assise } en M6, null ailleurs ; mentions : celles du rapport, à cet instant (mentionsDuRapport,
  // src/campaign/mentions.js) ; corps (seconde relecture de 3b.13) : les hanches de chaque PNJ au sol, [x, z] dans l'ordre
  // de pnj (NPC.corps : le clip de danse les porte jusqu'à un mètre de l'ancre, que pnj donne)
  const resumeTir = r => r && { tTir: r.tTir, tImpact: r.tImpact, volS: +(r.tImpact - r.tTir).toFixed(5),
    distance: +r.point.distanceTo(r.origine).toFixed(2), zone: r.zone, cibleId: r.cibleId, derniere: r.derniere, fin: r.fin,
    zero: r.zero, v0: r.v0, traversees: r.traversees.length, support: r.support && r.support.type }
  window.__mission = () => ({ ...missionPhase(), cibles: targets.filter(t => t.alive).length,
    pnj: npcs.map(n => n.mesh.position.toArray().map(v => +v.toFixed(3))),
    corps: npcs.map(n => n.corps().map(v => +v.toFixed(3))),
    chronoMs: Math.round(performance.now() - statStart), tirs: statShots, touches: statHits, alertes: statAlerts, score,
    balle: !!balle, sol: mapGround(), souffle: holdBreathKey, dernierImpact: lastImpact, tirMortel: resumeTir(dernierTirMortel),
    jeeps: convoyCar ? convoyCar.vehicles.map(v => v.mesh.position.toArray().map(c => +c.toFixed(3))) : null,
    regles: { reactions: alarme.enAttente().length, fenetres: fenetres.ouvertes(missionClock), radio: radio.enAttente(),
      calme: fin.lancee ? +fin.resteS(missionClock).toFixed(3) : null, etats: npcs.map(n => n.state) },
    routines: npcs.filter(n => n.routineType).map(n => ({ role: n.isTarget ? 'cible' : n.isGuard ? 'garde' : 'civil',
      routine: n.routineType, etat: n.routine ? n.routine.phase : 'finie' })),
    telephones: npcs.filter(n => n.alive && n.telephone?.visible && n.poidsTelephone === 1).length,
    fete: feteMontee,
    mentions: currentMission ? mentionsDuRapport(currentMission, bilanDeMission()) : [] })
  // Visée scriptée (scripts/verif-mission.mjs) : __aimAt('cadenas') vise le cadenas du port, __aimAt('civil', 2) le
  // troisième civil vivant ('cible', 'garde', 'civil'). Rend le point visé ([x, y, z], dans le monde), faux si rien ne
  // correspond. Le tir reste celui du joueur.
  // avance (s) : vise là où le PNJ sera après le vol de la balle : une cible du convoi, qui roule (M5), ou un PNJ qui
  // marche ou qui fuit (vitesses de NPC._move : speed en marche, ou le pas de sa routine, vitesseRoutine ; en fuite, vers
  // son point de fuite à vitesseFuite (tâche 3b.10 : la ruelle de M2), sinon speed × 8 ; déviations ignorées). 'balle' : le
  // temps de vol de la balle jusqu'au point visé (sa distance à la vitesse de la Vélocité), plus l'image où la visée est
  // prise.
  // zone : 'torse' (défaut), 'tete' ou 'membre' : vise le milieu de la première zone touchée de cette partie (pour la
  // tête, le crâne), sur la pose du moment (NPC.hitZones, src/shot/hitzones.js) ; le milieu de sa boîte grossière s'il
  // n'en a pas.
  // __aimAt([x, y, z]) vise ce point de la carte (tâche 3b.13 du lot 3 : le tir au parquet à 2 m du commanditaire,
  // scénario m6-porte) ; avance et zone n'y comptent pas.
  const vitessePnj = npc => {
    if (npc.state === STATES.FLEE) {
      const v = npc.vitesseFuite ?? npc.speed * 8
      if (!npc.cibleFuite) return npc.fleeDir.clone().multiplyScalar(v)
      const p = npc.mesh.position, vers = new THREE.Vector3(npc.cibleFuite[0] - p.x, 0, npc.cibleFuite[1] - p.z)
      return vers.length() > 1e-6 ? vers.normalize().multiplyScalar(v) : vers
    }
    return npc.state === STATES.WALK ? npc.walkDir.clone().multiplyScalar(npc.routine ? npc.vitesseRoutine : npc.speed) : new THREE.Vector3()
  }
  const role = npc => npc.isTarget ? 'cible' : npc.isCivilian ? 'civil' : 'garde'
  window.__aimAt = (what, n = 0, avance = 0, zone = 'torse') => {
    if (Array.isArray(what)) { ({ yaw, pitch } = aimAngles(camera.position.toArray(), what)); return what }
    const npc = what === 'cadenas' ? null : npcs.filter(x => x.alive && role(x) === what)[n]
    const z = npc && npc.hitZones().find(x => x.part === zone)
    const p = what === 'cadenas' ? moralLockBox && moralLockBox.getCenter(new THREE.Vector3())
      : z ? z.a.clone().lerp(z.b, 0.5) : npc?.getBounds().center
    if (!p) return false
    if (avance === 'balle') avance = p.distanceTo(camera.position) / getStats().v0 + 1 / 60
    if (avance && convoyCar && npc) p.x += convoyCar.dir * convoyCar.speed * avance
    else if (avance && npc) p.addScaledVector(vitessePnj(npc), avance)
    ;({ yaw, pitch } = aimAngles(camera.position.toArray(), p.toArray()))
    return p.toArray()
  }
  // Pose un PNJ vivant (quoi, n : comme __aimAt) en (x, z), sur le sol de la carte, et l'y garde immobile jusqu'à ce
  // qu'il fuie : scripts/verif-mission.mjs, cible cachée derrière un conteneur (spec du lot 2, §4). etat : 'idle'
  // (défaut, debout) ou 'react' (accroupi, la pose d'un PNJ qui se baisse après un tir proche : la cible accroupie du
  // scénario tete). Faux sans PNJ ou pour un autre état. Sa routine est suspendue (tâche 3b.6) : elle le reprendrait à
  // l'image suivante.
  window.__placer = (what, n, x, z, etat = STATES.IDLE) => {
    const npc = npcs.filter(p => p.alive && role(p) === what)[n]
    if (!npc || ![STATES.IDLE, STATES.REACT].includes(etat)) return false
    npc.suspendreRoutine()
    npc.mesh.position.set(x, npc.groundY, z)
    npc.lockState = etat; npc.state = etat; npc.stateTimer = 0
    return true
  }
  // ?memtest=1&images=3 : mesure mémoire scriptée (spec du lot 1 §4.1), lue par scripts/memtest.mjs. Pas de
  // requestAnimationFrame : la boucle du jeu est suspendue, chaque étape monte sa scène par les fonctions du jeu
  // (showMenu, clearEntities puis mountLevel ou prepareLevel, buildRoundScene et releaseRoundScene, le bouton QUITTER
  // du PvP), rend quelques images par appel direct, puis relève renderer.info. Résultat en JSON dans <pre id="memtest">,
  // document.title passe à 'memtest:fini' (ou 'memtest:erreur').
  if (q.has('memtest')) {
    import('./gfx/memtest.js').then(async ({ memtestSteps, withSeed, seedOf, measure, runMemtest }) => {
      setCampaignPaused(true)   // seuls les rendus de la mesure comptent
      const pre = document.createElement('pre')
      pre.id = 'memtest'
      // &qualite=bas : préréglage de la mesure (triangles de M6 en Bas, en Moyen), pas enregistré. Le <pre> porte le
      // préréglage effectif ('auto' sans paramètre, dans un profil neuf) : scripts/memtest.mjs en tire ses seuils.
      if (PRESETS.includes(q.get('qualite'))) { settings.graphics = q.get('qualite'); applyQuality() }
      pre.dataset.qualite = settings.graphics
      pre.style.cssText = `position:fixed;top:0;right:0;z-index:2000;max-height:100vh;overflow:auto;margin:0;padding:8px;
        background:rgba(0,0,0,0.85);color:#c8f0c8;font:10px/1.3 'Courier New',monospace;`
      document.body.appendChild(pre)
      document.title = 'memtest:modeles'
      // Les sept, comme avant le chargement à la demande (plan du lot 5, tâche D2 : relevés comparables entre eux) : sans
      // les modèles, les PNJ seraient procéduraux et la mesure fausse
      await chargerModeles(TOUS_LES_MODELES)
      const images = Math.max(1, +q.get('images') || 3)
      // Étape premiere-image (spec du lot 1 §4.6) : la mission montée comme pendant son briefing (prepareLevel, shaders
      // compilés), puis l'attente de leur compilation, que le briefing couvre ; &precompilation=0 : montée sans
      // compilation, comme avant la tâche L7. Durées en temps réel seulement (scripts/memtest.mjs --temps-reel) : sous
      // le temps virtuel de --dump-dom, performance.now ne bouge pas pendant une tâche. Les comptes de programmes, eux,
      // valent partout : programmes créés (compilés) pendant la préparation, la première image, les images suivantes,
      // repérés par leur numéro (WebGLProgram.id, croissant), ceux qu'une étape libère n'étant pas décomptés.
      const precompile = q.get('precompilation') !== '0'
      const programs = () => renderer.info.programs || []
      const lastProgram = () => programs().reduce((m, p) => Math.max(m, p.id), -1)
      const programsSince = id => programs().filter(p => p.id > id).length
      const ms = v => Math.round(v * 10) / 10
      const gl = renderer.getContext()
      const pixel = new Uint8Array(4)
      // Une image rendue jusqu'au bout : la lecture d'un pixel attend que tout ce qu'elle a demandé soit exécuté
      // (shaders encore en compilation, textures envoyées).
      const timedFrame = () => {
        const t0 = performance.now()
        renderer.render(scene, camera)
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
        return performance.now() - t0
      }
      let round = false
      const mount = step => withSeed(seedOf(step), () => {
        if (step.type === 'premiere') {
          clearEntities()   // comme launchLevel
          const last = lastProgram()
          const t0 = performance.now()
          if (precompile) prepareLevel(step.n)
          else mountLevel(step.n)
          const preparationMs = ms(performance.now() - t0)
          aimMissionCamera()
          return { precompilation: precompile, preparationMs, programmesPreparation: programsSince(last) }
        } else if (step.type === 'mission') {
          clearEntities()   // comme launchLevel puis startLevel
          mountLevel(step.n)
          aimMissionCamera()
          if (step.fov) { camera.fov = step.fov; camera.updateProjectionMatrix() }   // M6-x4 : la lunette (lot 5, N2)
        } else if (step.type === 'pvp') {
          if (round) releaseRoundScene()   // fin de la manche précédente (endRound)
          const arena = buildRoundScene(seedOf(step), 'sniper')
          round = true
          // Vue du nid du sniper, comme setupSniper puis sniperFrame (regard par défaut de la carte)
          const [x, y, z] = arena.nest.cameraPos
          const dir = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(arena.nest.defaultPitch ?? -0.2, 0, 0, 'YXZ'))
          camera.position.set(x, y, z)
          camera.lookAt(x + dir.x, y + dir.y, z + dir.z)
          camera.fov = 74
          camera.updateProjectionMatrix()
        } else {
          if (step.apresPvp && round) {
            releaseRoundScene()
            round = false
            document.getElementById('btn-mp-quit').click()   // quitToMenu : la rue revient derrière le menu
            setCampaignPaused(true)                          // quitToMenu relance la boucle du jeu
          }
          // Graine du menu tirée à nouveau : la rue de quitToMenu a déjà consommé le début de la suite, et showMenu en
          // reconstruirait une autre (fenêtres allumées, arbres), avec d'autres objets dans le champ que les étapes menu.
          withSeed(seedOf(step), () => { showMenu(); driftMenuCamera(0) })
        }
      })
      const act = async step => {
        const mounted = mount(step)
        if (step.type === 'premiere' && precompile) {
          const t0 = performance.now()
          await renderer.compileAsync(scene, camera)   // aucun nouveau programme : attend ceux de prepareLevel
          mounted.attenteShadersMs = ms(performance.now() - t0)
        }
        return mounted
      }
      const render = step => {
        if (step.type !== 'premiere') { for (let i = 0; i < images; i++) renderer.render(scene, camera); return }
        const avant = lastProgram()
        const premiereImageMs = ms(timedFrame())
        const programmesPremiereImage = programsSince(avant)
        const apres = lastProgram()
        const imageSuivanteMs = ms(timedFrame())
        for (let i = 2; i < images; i++) renderer.render(scene, camera)
        return { premiereImageMs, programmesPremiereImage, imageSuivanteMs, programmesImagesSuivantes: programsSince(apres) }
      }
      // Avec chaque relevé, les géométries et textures des modèles chargés (critère « partie complète » de
      // scripts/memtest.mjs : jamais un nombre écrit en dur).
      const snapshot = () => {
        if (typeof window.gc === 'function') window.gc()   // Chrome lancé avec --js-flags=--expose-gc
        return measure(renderer.info, performance.memory, modelResources())
      }
      const report = (entries, state) => { pre.textContent = JSON.stringify(entries, null, 1); document.title = 'memtest:' + state }
      await runMemtest({ steps: memtestSteps(), act, render, snapshot, report })
    }).catch(err => { console.error('[memtest]', err); document.title = 'memtest:erreur' })
  }
  // ?sonde=1&poste=x,y,z&regard=x,y,z&near=…&far=…&brume=lin:debut:fin|exp2:densite&soleil=x,y,z&zoom=…&qualite=…
  // &modele=nom[,nom…]&ecart=…&carte=1…6|nu : sonde de lisibilité à longue distance (spec du lot 3, §1 « 3.0 » et §4,
  // porte de décision ; src/gfx/sonde.js et sondeScene.js), lue par scripts/capture-mission.mjs (cible sonde). La carte
  // de la mission en cours (ou celle de carte=n, ou un sol nu), sans PNJ ; l'œil au poste, avec le profil demandé et le
  // zoom de la lunette ; les modèles demandés côte à côte sous le point regardé, tournés vers le poste, sans teinte, à
  // leur hauteur d'ajustement, avec l'ombre des cibles de M2 à M6 (rôle « civil »). Chacun est mesuré par un rendu
  // d'identification : silhouette, tête et buste, en pixels rendus. La boucle du jeu s'arrête : l'image de la sonde,
  // rendue une fois, reste à l'écran. __sonde() rend l'état (pret, erreur, mesures). &qualite= : le préréglage de la
  // mesure, pas enregistré (sinon celui du profil).
  if (q.has('sonde')) {
    let etat = { pret: false, erreur: null }
    window.__sonde = () => etat
    Promise.all([import('./gfx/sonde.js'), import('./gfx/sondeScene.js')]).then(async ([{ lireSonde }, { monterSonde }]) => {
      setCampaignPaused(true)   // plus aucun rendu du jeu : la caméra du menu ne dérive plus après la mesure
      menuEl.style.display = 'none'
      const config = lireSonde(location.search)
      if (config.qualite) settings.graphics = config.qualite
      applyQuality()
      await chargerModeles(TOUS_LES_MODELES)   // les modèles imposés viennent du jeu (loadedModel), les sept (plan du lot 5, D2)
      const n = config.carte ?? upgradeState.currentLevel
      let carte = null
      if (n === 'nu') { clearMap(); setLighting() }
      else {
        // La carte, avec le profil de sa mission, comme au montage : sa brume (la carte n'en pose plus), dont la sonde
        // garde la couleur ; puis la sonde pose le sien
        carte = MAP_BUILDERS[(n - 1) % MAP_BUILDERS.length]()
        applyCameraProfile(camera, scene, sun, missionFor(n).profil)
      }
      etat = monterSonde({ renderer, scene, camera, sun }, config, {
        carte, solides: solidMeshes(), modele: loadedModel, ombre: npcCastsShadow(quality.npcShadows, 'civil'),
        fenetre: [innerWidth, innerHeight],
      })
    }).catch(err => { console.error('[sonde]', err); etat = { pret: false, erreur: String((err && err.message) || err) } })
  }
  if (q.has('cine')) {
    menuEl.style.display = 'none'
    gamePhase = 'briefing'
    const params = {}
    for (const [k, v] of q) if (k !== 'cine' && k !== 'freeze') params[k] = v
    cinematic(q.get('cine'), {
      freeze: q.has('freeze') ? +q.get('freeze') : null,
      params,
      onDone: () => showMenu(),
    })
  }
  // ?enquete=1&indices=4&cam=9.5,1.65,4.3,0.4,-0.6&ouvrir=mot&stats=1 : l'enquête directement (captures, réglages).
  // Son compteur suit STATS_URL, passé par investigate comme sur le chemin du prologue.
  if (q.has('enquete')) {
    menuEl.style.display = 'none'
    hudEl.style.display = 'none'
    instruction.style.opacity = '0'
    gamePhase = 'briefing'
    const cam = q.get('cam') ? q.get('cam').split(',').map(Number) : null
    investigate(() => showMenu(), {
      indices: +q.get('indices') || 0,
      cam: cam && cam.length === 5 ? { x: cam[0], y: cam[1], z: cam[2], yaw: cam[3], pitch: cam[4] } : null,
      ouvrir: q.get('ouvrir') || null,
    })
  }
}
