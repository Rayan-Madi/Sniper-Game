import { describe, it, expect } from 'vitest'

// Mentions du rapport et bonus d'enchaînement (spec du lot 3, §3 ligne M1 : « Une balle » : mention UNE BALLE au
// rapport ; écart 5 de la spec, §2 « 3b » ; plan du sous-lot 3b, tâche 3b.8 ; contrat livré à 3c et au lot 4).
// src/campaign/mentions.js, module pur, seul point d'entrée des mentions (le rapport de fin, le fil, la colonne « Autre »
// de la kill-cam du lot 4) :
// - bonusEnchainement(ecartS, regle) : deux cibles abattues à moins de regle.fenetreS secondes l'une de l'autre, au temps
//   de la mission, rapportent regle.points, que le fil dit (regle.fil), et la mention de la mission s'il y en a une
//   (ENCHAÎNÉ en M2, 3b.10) ; sans règle de la mission, celle d'avant le lot 3 : 4 s, 100 points, « ⚡ DOUBLE ÉLIMINATION
//   (+100 pts) », sans mention ;
// - mentionsDuRapport(mission, bilan) : les mentions que la mission promet et que le bilan tient (UNE BALLE en M1 : une
//   seule balle a suffi, la cible abattue ; la mention d'enchaînement quand le bonus l'a donnée), [] sinon.
//
// Témoin : la règle de main.js d'avant la tâche (4 s sur performance.now(), aucune mention), écrite d'abord dans le
// module : le rapport de M1 sans UNE BALLE, vu rouge (journal de la tâche). Rejoué ici : une copie du module sans la
// mention UNE BALLE, exécutée telle quelle (tests/campaign/moduleModifie.js).
import * as MENTIONS from '../../src/campaign/mentions.js'
import { ENCHAINEMENT } from '../../src/shot/tuning.js'
import { missionFor } from '../../src/campaign/missions/index.js'
import { moduleModifie } from './moduleModifie.js'

const m1 = missionFor(1)
// Une mission qui promet ENCHAÎNÉ, telle que 3b.10 l'écrira pour M2 (fenêtre de 2 s, 150 points).
const ENCHAINE = { fenetreS: 2, points: 150, fil: '⚡ ENCHAÎNÉ (+150 pts)', mention: 'ENCHAÎNÉ' }
const m2e = { ...missionFor(2), enchainement: ENCHAINE }
const rouge = f => {
  try { f() } catch (e) { if (e?.name === 'AssertionError') return true; throw e }
  return false
}

describe('bonusEnchainement : deux cibles à moins de la fenêtre l\'une de l\'autre, au temps de la mission', () => {
  it('règle par défaut (celle d\'avant le lot 3) : 3,9 s, 100 points et « ⚡ DOUBLE ÉLIMINATION (+100 pts) », sans mention', () => {
    expect(ENCHAINEMENT).toEqual({ fenetreS: 4, points: 100 })
    expect(MENTIONS.bonusEnchainement(3.9)).toEqual({ points: 100, fil: '⚡ DOUBLE ÉLIMINATION (+100 pts)', mention: null })
    expect(MENTIONS.bonusEnchainement(3.9, undefined)).toEqual(MENTIONS.bonusEnchainement(3.9))
  })

  it('4,1 s : rien ; 4 s tout juste : rien (moins de 4 s, comme avant) ; la première cible (écart infini) : rien', () => {
    expect(MENTIONS.bonusEnchainement(4.1)).toBe(null)
    expect(MENTIONS.bonusEnchainement(4)).toBe(null)
    expect(MENTIONS.bonusEnchainement(Infinity)).toBe(null)
  })

  it('la règle de la mission : sa fenêtre, ses points, son fil et sa mention', () => {
    expect(MENTIONS.bonusEnchainement(1.9, ENCHAINE)).toEqual({ points: 150, fil: '⚡ ENCHAÎNÉ (+150 pts)', mention: 'ENCHAÎNÉ' })
    expect(MENTIONS.bonusEnchainement(2.1, ENCHAINE)).toBe(null)
  })
})

describe('mentionsDuRapport : ce que la mission promet et que le bilan tient', () => {
  const bilan = (tirs, morts, enchaine = false) => ({ tirs, morts: morts.map((cibleId, k) => ({ cibleId, t: 12 + k })), enchaine })

  it('M1 : une balle, Markov abattu : UNE BALLE', () => {
    expect(m1.rapport).toEqual({ uneBalle: true })
    expect(MENTIONS.mentionsDuRapport(m1, bilan(1, [0]))).toEqual(['UNE BALLE'])
  })

  it('M1 : deux balles : rien ; une balle partie, Markov encore debout (lisible à tout moment de la mission) : rien', () => {
    expect(MENTIONS.mentionsDuRapport(m1, bilan(2, [0]))).toEqual([])
    expect(MENTIONS.mentionsDuRapport(m1, bilan(1, []))).toEqual([])
    expect(MENTIONS.mentionsDuRapport(m1, bilan(0, []))).toEqual([])
  })

  it('une mission sans rapport ni enchaînement : rien, même d\'une seule balle', () => {
    const { rapport, enchainement, ...sans } = m1
    expect([rapport === undefined, enchainement === undefined]).toEqual([false, true])
    expect(MENTIONS.mentionsDuRapport(sans, bilan(1, [0]))).toEqual([])
    expect(MENTIONS.mentionsDuRapport({ ...m1, rapport: { uneBalle: false } }, bilan(1, [0]))).toEqual([])
  })

  it('la mention d\'enchaînement de la mission, quand le bonus l\'a donnée ; après UNE BALLE si les deux tiennent', () => {
    expect(MENTIONS.mentionsDuRapport(m2e, bilan(2, [0, 1], true))).toEqual(['ENCHAÎNÉ'])
    expect(MENTIONS.mentionsDuRapport(m2e, bilan(2, [0, 1], false))).toEqual([])
    expect(MENTIONS.mentionsDuRapport({ ...m2e, rapport: { uneBalle: true } }, bilan(1, [0, 1], true))).toEqual(['UNE BALLE', 'ENCHAÎNÉ'])
  })

  it('témoin : sans la mention UNE BALLE (le rapport d\'avant la tâche), le rapport de M1 n\'a rien : rouge', () => {
    const neutre = moduleModifie('src/campaign/mentions.js', ['\'UNE BALLE\'', '\'UNE BALLE\''], { ENCHAINEMENT })
    expect(rouge(() => expect(neutre.mentionsDuRapport(m1, bilan(1, [0]))).toEqual(['UNE BALLE']))).toBe(false)
    const sans = moduleModifie('src/campaign/mentions.js', ['out.push(\'UNE BALLE\')', 'void 0'], { ENCHAINEMENT })
    expect(rouge(() => expect(sans.mentionsDuRapport(m1, bilan(1, [0]))).toEqual(['UNE BALLE']))).toBe(true)
  })
})

// M2 (tâche 3b.10) : « Enchaîne, Viktor », « TIR 1 → TIR 2 < 2 s » au briefing : la règle de la vraie mission, 2 s, 100
// points, « ⚡ ENCHAÎNÉ (+100 pts) » au fil et ENCHAÎNÉ au rapport. Témoin : la règle par défaut (4 s) appliquée à M2, qui
// donne le bonus à 2,1 s (vu rouge sur le m2.js de 3b.9, sans enchaînement).
describe('M2 : ENCHAÎNÉ sous 2 s', () => {
  const m2 = missionFor(2)
  const casM2 = regle => {
    expect(MENTIONS.bonusEnchainement(1.9, regle)).toEqual({ points: 100, fil: '⚡ ENCHAÎNÉ (+100 pts)', mention: 'ENCHAÎNÉ' })
    expect(MENTIONS.bonusEnchainement(2.1, regle), '2,1 s : rien').toBe(null)
  }

  it('1,9 s : 100 points, « ⚡ ENCHAÎNÉ (+100 pts) » et la mention ; 2,1 s : rien', () => {
    expect(m2.enchainement).toEqual({ fenetreS: 2, points: 100, fil: '⚡ ENCHAÎNÉ (+100 pts)', mention: 'ENCHAÎNÉ' })
    casM2(m2.enchainement)
  })

  it('le rapport : Luc à 5 s, Marc à 6,9 s, deux tirs, l\'enchaînement donné : ENCHAÎNÉ', () => {
    expect(MENTIONS.mentionsDuRapport(m2, { tirs: 2, morts: [{ cibleId: 0, t: 5 }, { cibleId: 1, t: 6.9 }], enchaine: true })).toEqual(['ENCHAÎNÉ'])
    expect(MENTIONS.mentionsDuRapport(m2, { tirs: 2, morts: [{ cibleId: 0, t: 5 }, { cibleId: 1, t: 8 }], enchaine: false })).toEqual([])
  })

  it('témoin : la règle par défaut (4 s) appliquée à M2 donne le bonus à 2,1 s : rouge', () => {
    expect(rouge(() => casM2(undefined))).toBe(true)
  })
})
