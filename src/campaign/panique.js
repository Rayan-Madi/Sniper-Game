// La panique autour d'un coup (plan du sous-lot 3b, tâche 3b.10 ; contrat livré à 3c et à 3d ; spec du lot 3, §2 « 3a »
// f). Module pur : ni three ni DOM ; un PNJ y est lu par ses champs (alive, state, isTarget, mesh.position { x, y, z }) et
// ses méthodes (flee, react), une position est un { x, y, z } (le point d'impact, un THREE.Vector3 dans le jeu).
//
// La fuite et la réaction immédiates autour d'un point (un impact sur le décor, une mort) : celles des civils et des
// gardes partout, et celles des cibles d'une mission sans issue. Les cibles d'une mission à sorties, à abris ou à seconde
// chance (apresTirManque) ne fuient que par leur réaction (src/campaign/alarm.js : le son du départ, la chute d'un
// collègue en vue, la stupeur ou l'accroupissement, puis l'issue), jamais sur-le-champ, à l'opposé du coup : ni le tir
// manqué, ni la mort d'une autre cible, ni un civil abattu. Elles ne réagissent pas non plus à l'impact (relecture de
// A8 : elles se figent au plus tôt de leur réaction, pas à l'arrivée de la balle). main.js passe par ce module (fleeNearby,
// reactNearby, la branche du tir manqué de resolveBullet).
import { fuiteParSorties } from './escape.js'

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)

// Vrai quand la mission m a des sorties, des abris ou une seconde chance : ses cibles ne fuient que par leur réaction
const ecarteSesCibles = m => fuiteParSorties(m) || !!m.apresTirManque

// Les cibles que la mission m écarte de la fuite et de la réaction immédiates : npc => booléen. Vrai pour une cible quand
// la mission a des sorties, des abris ou une seconde chance (elle ne fuit que par sa réaction, alarm.js) ; sinon
// toujours faux (le cône d'avant décide : spec §2 « 3a » f, « le cône actuel reste la règle quand une mission ne déclare
// aucune sortie »).
export function ciblesExclues(m) {
  return ecarteSesCibles(m) ? npc => !!npc.isTarget : () => false
}

// Fait fuir les PNJ vivants à moins de rayon de pos (npc.flee(pos) : à l'opposé de pos), sauf ceux qu'exclure écarte ;
// rend le nombre de ceux qui fuient (une cible à bord d'un véhicule ne fuit pas à pied).
export function fuirAutour(npcs, pos, rayon, { exclure = () => false } = {}) {
  let fuyards = 0
  for (const n of npcs) {
    if (!n.alive || exclure(n)) continue
    if (distance(n.mesh.position, pos) < rayon) {
      n.flee(pos)
      if (n.state === 'flee') fuyards++
    }
  }
  return fuyards
}

// Fige (npc.react(pos) : accroupi, tourné vers pos) les PNJ vivants à moins de rayon de pos, ni en fuite ni écartés par
// exclure. Une réaction sans suite ne remplace pas une réaction à suite (NPC.react) : les frères accroupis de M2 gardent
// leur course vers la ruelle.
export function reagirAutour(npcs, pos, rayon, { exclure = () => false } = {}) {
  for (const n of npcs) {
    if (!n.alive || n.state === 'flee' || exclure(n)) continue
    if (distance(n.mesh.position, pos) < rayon) n.react(pos)
  }
}

// La branche du tir manqué de resolveBullet (sans silencieux, la balle arrêtée par le décor) : la fuite à 20 m, sans les
// cibles que la mission écarte, puis la réaction à 28 m, sans elles non plus. L'alerte des gardes reste à main.js
// (checkGuardAlert). Rend le nombre de fuyards dont parle le fil (missFeed : « Tir manqué : cibles en fuite ») : ceux que
// l'impact fait fuir à 20 m ; dans une mission qui écarte ses cibles, les seules cibles déjà en fuite à moins de 20 m
// (relecture de 3b.10 : en M2, les frères accroupis par leur seconde chance ne fuient pas, et le civil qui détale n'est
// pas une cible).
export function reactionsAuTirManque(npcs, point, m) {
  const exclure = ciblesExclues(m)
  const fuyards = fuirAutour(npcs, point, 20, { exclure })
  reagirAutour(npcs, point, 28, { exclure })
  if (!ecarteSesCibles(m)) return fuyards
  return npcs.filter(n => n.alive && exclure(n) && n.state === 'flee' && distance(n.mesh.position, point) < 20).length
}
