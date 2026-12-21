// Mentions du rapport de mission et bonus d'enchaînement (spec du lot 3, §3 : « Une balle » en M1, ENCHAÎNÉ en M2 ;
// plan du sous-lot 3b, tâche 3b.8 ; contrat livré à 3c et au lot 4). Module pur : ni three ni DOM. Seul point d'entrée
// des mentions : le rapport de fin (main.js, triggerLevelClear), le fil, la colonne « Autre » de la kill-cam du lot 4,
// qui les lit à tout moment de la mission par mentionsDuRapport(mission, bilanDeMission()). 3c y ajoute ORDRE RESPECTÉ et
// TRIPLÉ, lus dans les champs de la mission.
import { ENCHAINEMENT } from '../shot/tuning.js'

// La règle d'avant le lot 3, celle des missions qui n'ont pas la leur (champ enchainement, src/campaign/missions/) :
// moins de 4 s, 100 points, sans mention au rapport.
const REGLE_PAR_DEFAUT = { ...ENCHAINEMENT, fil: `⚡ DOUBLE ÉLIMINATION (+${ENCHAINEMENT.points} pts)`, mention: null }

// Deux cibles abattues à ecartS secondes l'une de l'autre, au temps de la mission (missionClock : la pause et le ralenti
// n'y comptent pas) : { points, fil, mention } si l'écart est sous la fenêtre de la règle, null sinon (Infinity : la
// première cible). regle : celle de la mission (enchainement { fenetreS, points, fil, mention }), ou la règle par défaut.
export function bonusEnchainement(ecartS, regle = REGLE_PAR_DEFAUT) {
  const r = regle ?? REGLE_PAR_DEFAUT
  if (!(ecartS < r.fenetreS)) return null
  return { points: r.points, fil: r.fil, mention: r.mention ?? null }
}

// Les mentions que la mission promet et que le bilan tient, dans l'ordre du rapport. bilan : { tirs, morts: [{ cibleId,
// t }], enchaine } (bilanDeMission, main.js). UNE BALLE (rapport.uneBalle, M1) : un seul tir, et toutes les cibles de la
// mission abattues ; la mention d'enchaînement de la mission (enchainement.mention, ENCHAÎNÉ en M2) : le bonus l'a
// donnée (enchaine).
export function mentionsDuRapport(mission, { tirs, morts, enchaine }) {
  const out = []
  if (mission.rapport?.uneBalle && tirs === 1 && morts.length === mission.casting.cibles.length) out.push('UNE BALLE')
  if (mission.enchainement?.mention && enchaine) out.push(mission.enchainement.mention)
  return out
}
