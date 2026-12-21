import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import * as THREE from 'three'
import { MAIN_SRC, analyse, executer } from '../gfx/mainSource.js'
import { missionFor } from '../../src/campaign/missions/index.js'
import { bonusEnchainement, mentionsDuRapport } from '../../src/campaign/mentions.js'
import { ciblesExclues } from '../../src/campaign/panique.js'
import { creerRadio } from '../../src/campaign/radio.js'
import { canClear } from '../../src/campaign/phase.js'
import { rankFor, precisionOf } from '../../src/campaign/rank.js'

// Le câblage de M1 dans main.js (plan du sous-lot 3b, tâche 3b.8 ; spec du lot 3, §3 ligne M1 : « Il décroche » dans
// le fil, mention UNE BALLE au rapport ; écart 5 de la spec, §2 « 3b » : l'enchaînement au temps de la mission). Les
// fonctions de main.js sont exécutées telles quelles (executer, tests/gfx/mainSource.js), avec les vrais modules des
// mentions, de la radio, des phases et du rang, sur le vrai HUD d'index.html ; le reste du jeu en doublures :
// - la boucle prend les événements des PNJ juste après leur mise à jour (signalerEvenementsDesPnj), avant le convoi, et
//   signale à la mission ceux des cibles : Markov qui décroche fait dire « Il décroche. » à Anton ;
// - killTarget range chaque cible abattue avec l'instant de la mission (mortsDeCibles, { cibleId, t: missionClock }) et
//   compte l'enchaînement sur cet instant (bonusEnchainement), jamais sur performance.now() : une pause entre deux
//   cibles n'y compte plus, M3 et M4 compris ; la mention d'enchaînement de la mission est retenue (enchaineFait) ;
// - startLevel remet mortsDeCibles à [] et enchaineFait à faux, à côté des statistiques ;
// - triggerLevelClear écrit sous le rang une ligne par mention (mentionsDuRapport(currentMission, bilanDeMission())).
//
// Témoin : le main.js de 3b.7 (lastTargetKillAt en millisecondes de performance.now(), aucune mention, aucun événement
// pris aux PNJ), vu rouge (journal de la tâche). Témoins rejoués plus bas : chaque pièce du câblage retirée du main.js
// d'aujourd'hui fait rougir.

const ROOT = resolve(__dirname, '../..')
const a = analyse(MAIN_SRC)

// Le HUD et l'écran de réussite du jeu, tels qu'index.html les déclare.
function poserEcrans() {
  const page = new DOMParser().parseFromString(readFileSync(resolve(ROOT, 'index.html'), 'utf8'), 'text/html')
  document.body.replaceChildren(...['game-hud', 'level-clear'].map(id => document.importNode(page.getElementById(id), true)))
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); document.body.replaceChildren() })

// startLevel, killTarget, triggerLevelClear et ce qu'ils appellent de neuf, dans une portée faite de doublures. Seules les
// fonctions que `source` déclare sont exécutées (le main.js d'avant la tâche n'a pas les neuves). → { s, fil, lancer,
// tuer(cibleId, missionClock) }
function jeu(source = MAIN_SRC, { mission = missionFor(1) } = {}) {
  poserEcrans()
  const fil = []
  const noms = ['startLevel', 'killTarget', 'triggerLevelClear', 'bilanDeMission', 'signalerEvenementsDesPnj', 'compilerLesCaches',
    'couperLaFete']
  const s = executer(noms.filter(n => analyse(source).fns.has(n)), {
    // départ de la mission
    clearEntities: () => {}, mountLevel: () => {}, missionFor: () => mission, missionToken: 1,
    upgradeState: { totalScore: 0, currentLevel: mission.numero }, currentMission: mission, currentMapInfo: {},
    moralLockMesh: null, gamePhase: 'playing', MAX_LEVEL: 6,
    breathMeter: 1, isHolding: false, holdBreathKey: false, statShots: 0, statHits: 0, statStart: 0, statAlerts: 0,
    timeScale: 1, killcamActive: false, failPending: false,
    lastTargetKillAt: -99999,   // le main.js d'avant la tâche (témoin) ; plus lu depuis
    mortsDeCibles: [], enchaineFait: false, bonusEnchainement, mentionsDuRapport,
    stress: 0, alertActive: false, alertTimer: 0, balle: null, lastImpact: null, dernierTirMortel: null,
    telemetre: { reset() {} }, distanceVisee: null, missionClock: 0, bolt: { reset() {} }, score: 0,
    hudEl: document.getElementById('game-hud'), hudLevel: document.getElementById('hud-level'),
    alertBanner: document.getElementById('alert-banner'), instruction: { style: {} },
    startMissionAmbience: () => {}, updateHUD: () => {}, clock: { getDelta: () => 0 }, addKillFeed: t => fil.push(t),
    // mort d'une cible
    targetScore: () => 100, STRESS: { cibleAbattue: 0.1 }, convoyTarget: null, convoyCar: null,
    fleeNearby: () => 0, reactNearby: () => {}, guards: [], camera: { position: new THREE.Vector3() },
    ciblesExclues,   // la fuite autour de la cible abattue, sans les cibles que la mission écarte (tâche 3b.10)
    getStats: () => ({ silenced: true }), checkGuardAlert: () => {}, checkWin: () => {},
    monterRegles: () => {}, signaler: () => {}, surUneMort: () => {},
    dossierEl: document.getElementById('target-dossier'), afficherFiche: () => {}, barrerCible: () => {}, effectsReduced: () => false,
    // la réussite
    missionPhase: () => ({ phase: 'playing', killcam: false, failPending: false }), canClear,
    stopMissionAmbience: () => {}, hideScope: () => {}, releaseMouse: () => {}, clearForEndScreen: () => {}, playLevelClear: () => {},
    recordClear: () => ({ last: false }), lastCleared: 0, saveProgress: () => {}, precisionOf, rankFor,
    levelClearEl: document.getElementById('level-clear'),
    // les événements des PNJ ; leurs objets cachés compilés au départ sans briefing
    npcs: [], scene: null, renderer: { compile() {} },
    // la fête qu'on entend (tâche 3b.15) : coupée à toute 'fuite' d'un PNJ et à la mort de la cible
    feteCoupee: false, couperFete: () => {},
  }, source)
  const tuer = (cibleId, missionClock) => {
    s.poser({ missionClock })
    s.fns.killTarget({ cibleId, die() {}, onVehicle: false, isStill: () => true, mesh: { position: new THREE.Vector3() } })
  }
  return { s, fil, tuer }
}

const DOUBLE = '⚡ DOUBLE ÉLIMINATION (+100 pts)'

describe('killTarget : l\'enchaînement au temps de la mission, chaque mort rangée avec son instant', () => {
  it('deux cibles à 3 s de mission, 10 s réelles entre elles (une pause) : le bonus et le fil', () => {
    const { s, fil, tuer } = jeu()
    vi.spyOn(performance, 'now').mockReturnValue(50_000)
    tuer(0, 10)
    vi.spyOn(performance, 'now').mockReturnValue(60_000)
    tuer(1, 13)
    expect(fil.filter(t => t === DOUBLE)).toHaveLength(1)
    expect(s.etat().score).toBe(300)
  })

  it('deux cibles à 4,5 s de mission, au même instant réel : rien', () => {
    const { s, fil, tuer } = jeu()
    vi.spyOn(performance, 'now').mockReturnValue(50_000)
    tuer(0, 10)
    tuer(1, 14.5)
    expect(fil).not.toContain(DOUBLE)
    expect(s.etat().score).toBe(200)
  })

  it('chaque cible abattue rangée dans mortsDeCibles, { cibleId, t: missionClock } ; bilanDeMission les rend', () => {
    const { s, tuer } = jeu()
    s.poser({ statShots: 3 })
    tuer(1, 7.25)
    tuer(0, 20)
    expect(s.etat().mortsDeCibles).toEqual([{ cibleId: 1, t: 7.25 }, { cibleId: 0, t: 20 }])
    expect(s.fns.bilanDeMission?.()).toEqual({ tirs: 3, morts: [{ cibleId: 1, t: 7.25 }, { cibleId: 0, t: 20 }], enchaine: false })
  })

  it('la mention d\'enchaînement de la mission est retenue (enchaineFait) ; la règle par défaut n\'en a pas', () => {
    const ENCHAINE = { fenetreS: 2, points: 150, fil: '⚡ ENCHAÎNÉ (+150 pts)', mention: 'ENCHAÎNÉ' }
    const m2 = jeu(MAIN_SRC, { mission: { ...missionFor(2), enchainement: ENCHAINE } })
    m2.tuer(0, 10); m2.tuer(1, 11.5)
    expect([m2.s.etat().enchaineFait, m2.s.etat().score, m2.fil.includes('⚡ ENCHAÎNÉ (+150 pts)')]).toEqual([true, 350, true])
    const m1 = jeu()
    m1.tuer(0, 10); m1.tuer(1, 11.5)
    expect([m1.s.etat().enchaineFait, m1.s.etat().score, m1.fil.includes(DOUBLE)]).toEqual([false, 300, true])
  })
})

describe('startLevel : le bilan repart de zéro', () => {
  it('mortsDeCibles vide et enchaineFait faux à chaque départ, avec les statistiques', () => {
    const { s } = jeu()
    s.poser({ mortsDeCibles: [{ cibleId: 0, t: 3 }], enchaineFait: true, statShots: 4 })
    s.fns.startLevel(1)
    expect([s.etat().mortsDeCibles, s.etat().enchaineFait, s.etat().statShots]).toEqual([[], false, 0])
  })

  // Le téléphone de Markov, caché dans sa poche jusqu'à son premier appel, compilé avant la première image : sans
  // briefing (le briefing déjà vu, RECOMMENCER, RÉESSAYER), rien ne précompile la mission, la première image ne compile
  // que ce qu'elle voit, et le shader de la lueur de l'écran se compilait au décroché, dans la lunette (vu dans le vrai
  // jeu : un programme de plus, scenario m1-appel de scripts/verif-mission.mjs). Avec briefing, prepareLevel compile
  // déjà toute la scène, cachés compris (renderer.compile parcourt aussi ce qui est caché).
  it('départ sans briefing : chaque téléphone caché compilé avec l\'éclairage de la scène ; départ préparé : rien de plus', () => {
    const { s } = jeu()
    const scene = { nom: 'scène' }, camera = { nom: 'caméra' }
    const cache = { visible: false }, aLOreille = { visible: true }
    const compiles = []
    s.poser({ scene, camera, renderer: { compile: (o, cam, cible) => compiles.push([o, cam, cible]) },
      npcs: [{ telephone: cache }, { telephone: null }, { telephone: aLOreille }] })
    s.fns.startLevel(1)
    expect(compiles).toEqual([[cache, camera, scene]])
    compiles.length = 0
    s.fns.startLevel(1, { take: () => true })
    expect(compiles, 'préparée pendant le briefing : prepareLevel a tout compilé').toEqual([])
  })
})

describe('triggerLevelClear : les mentions du rapport, sous le rang', () => {
  const mentions = () => [...document.querySelectorAll('#lc-score .lc-mention')].map(e => e.textContent)

  it('M1, une balle, Markov abattu : UNE BALLE, en or, sous le rang', () => {
    const { s, tuer } = jeu()
    s.poser({ statShots: 1, statHits: 1 })
    tuer(0, 12)
    s.fns.triggerLevelClear()
    expect(document.getElementById('lc-score').textContent).toContain('UNE BALLE')
    expect(mentions()).toEqual(['UNE BALLE'])
    const ligne = document.querySelector('#lc-score .lc-mention')
    expect([ligne.style.color, ligne.style.letterSpacing]).toEqual(['rgb(255, 212, 78)', '0.3em'])
    // sous le rang : la première ligne du rapport, puis la mention
    expect(ligne.previousElementSibling?.textContent).toBe(rankFor({ shots: 1, hits: 1, alerts: 0 }).label)
  })

  it('M1, deux balles : aucune mention', () => {
    const { s, tuer } = jeu()
    s.poser({ statShots: 2, statHits: 1 })
    tuer(0, 12)
    s.fns.triggerLevelClear()
    expect(mentions()).toEqual([])
    expect(document.getElementById('lc-score').textContent).not.toContain('UNE BALLE')
  })
})

describe('la boucle : les événements des PNJ, juste après leur mise à jour', () => {
  // Markov et son garde, en doublures : chacun rend ses événements une fois, puis plus rien
  const pnj = (isTarget, evenements) => ({ isTarget, prendreEvenements() { const e = evenements; evenements = []; return e } })

  it('ceux des cibles signalés à la mission (Markov décroche : « Il décroche. » à la radio), ceux des autres pris et tus', () => {
    const { s } = jeu()
    const radio = creerRadio(missionFor(1).radio)
    const signales = []
    const garde = pnj(false, ['decroche'])
    s.poser({ npcs: [pnj(true, ['decroche']), garde], signaler: e => { signales.push(e); radio.signaler(e, 0) } })
    expect(s.fns.signalerEvenementsDesPnj, 'signalerEvenementsDesPnj dans main.js').toBeTypeOf('function')
    s.fns.signalerEvenementsDesPnj()
    s.fns.signalerEvenementsDesPnj()
    expect(signales).toEqual(['decroche'])
    expect(garde.prendreEvenements(), 'les événements du garde pris quand même').toEqual([])
    expect(radio.avancer(0).map(l => l.texte)).toEqual(['Il décroche.'])
  })

  it('loop les prend juste après la mise à jour des PNJ, avant le convoi', () => {
    const fn = a.fns.get('loop')
    const corps = MAIN_SRC.slice(fn.start, fn.end)
    const maj = corps.indexOf('for (const npc of npcs) npc.update(dt)')
    const pris = corps.indexOf('signalerEvenementsDesPnj()')
    const convoi = corps.indexOf('stepConvoy(')
    expect([maj > 0, pris > maj, convoi > pris], 'mise à jour des PNJ, événements, convoi').toEqual([true, true, true])
  })
})

// Témoins du câblage : chaque pièce retirée du main.js d'aujourd'hui fait rougir un des cas plus haut.
describe('témoins du câblage', () => {
  const rouge = f => {
    try { f() } catch (e) { if (e?.name === 'AssertionError') return true; throw e }
    return false
  }
  const remplace = (avant, apres) => {
    expect(MAIN_SRC.split(avant), `« ${avant} » absent de main.js, ou plusieurs fois : témoin impossible`).toHaveLength(2)
    return MAIN_SRC.replace(avant, () => apres)
  }

  it('l\'écart pris sur performance.now() (la règle d\'avant) : la pause compte, rouge', () => {
    const src = remplace('missionClock - mortsDeCibles.at(-1).t', '(performance.now() - mortsDeCibles.at(-1).t * 1000) / 1000')
    expect(rouge(() => {
      const { fil, tuer } = jeu(src)
      vi.spyOn(performance, 'now').mockReturnValue(50_000)
      tuer(0, 10)
      vi.spyOn(performance, 'now').mockReturnValue(60_000)
      tuer(1, 13)
      expect(fil.filter(t => t === DOUBLE)).toHaveLength(1)
    })).toBe(true)
  })

  it('startLevel sans la remise à zéro du bilan : rouge', () => {
    const src = remplace('mortsDeCibles = []; enchaineFait = false', 'void 0')
    expect(rouge(() => {
      const { s } = jeu(src)
      s.poser({ mortsDeCibles: [{ cibleId: 0, t: 3 }], enchaineFait: true })
      s.fns.startLevel(1)
      expect([s.etat().mortsDeCibles, s.etat().enchaineFait]).toEqual([[], false])
    })).toBe(true)
  })

  it('startLevel sans briefing qui ne compile pas les téléphones cachés : rouge', () => {
    const src = remplace('  if (!prepared) compilerLesCaches()', '')
    expect(rouge(() => {
      const { s } = jeu(src)
      const compiles = [], cache = { visible: false }
      s.poser({ renderer: { compile: o => compiles.push(o) }, npcs: [{ telephone: cache }] })
      s.fns.startLevel(1)
      expect(compiles).toEqual([cache])
    })).toBe(true)
  })

  it('le rapport sans les mentions : rouge', () => {
    const src = remplace('const mentions = mentionsDuRapport(currentMission, bilanDeMission())', 'const mentions = []')
    expect(rouge(() => {
      const { s, tuer } = jeu(src)
      s.poser({ statShots: 1, statHits: 1 })
      tuer(0, 12)
      s.fns.triggerLevelClear()
      expect(document.getElementById('lc-score').textContent).toContain('UNE BALLE')
    })).toBe(true)
  })

  it('les événements de tous les PNJ signalés, ceux du garde compris : rouge', () => {
    const src = remplace('if (npc.isTarget) signaler(e)', 'signaler(e)')
    expect(rouge(() => {
      const { s } = jeu(src)
      const signales = []
      s.poser({ npcs: [{ isTarget: false, prendreEvenements: () => ['decroche'] }], signaler: e => signales.push(e) })
      s.fns.signalerEvenementsDesPnj()
      expect(signales).toEqual([])
    })).toBe(true)
  })
})
