// La fête à rôles fixes de M6 (spec du lot 3, §2 « 3b » ; plan du sous-lot 3b, tâche 3b.12) : 24 places nommées par
// rôle (ancres places de src/maps/m6-fete.js), 10 danseurs sur la piste et 14 invités qui ne dansent pas (4 au bar, 2 au
// DJ, 2 à la baie, 6 assis sur les canapés). Le commanditaire est l'un des 14 : sa place est tirée à chaque montage,
// et seul lui téléphone. Deux leurres ont son modèle et son polo : le premier à côté de lui, le second dans l'autre
// posture (debout s'il est assis, assis sinon) ; l'identification se fait au comportement (il ne danse pas, il a le
// téléphone à l'oreille), jamais à la silhouette.
//
// Module pur : ni three ni DOM. Les états s'écrivent comme STATES de src/npc.js ('dance'), que ce module n'importe pas.
// Le hasard est celui qu'on lui passe (Math.random dans le jeu, à graine dans les captures et le memtest), toujours tiré
// le même nombre de fois pour une même fête : la place de la cible (1 tirage), le second leurre (1), puis le mélange
// des autres modèles (Fisher-Yates : un tirage de moins que de modèles).

// Le nombre de places de chaque rôle (24 en tout)
export const ROLES = { danse: 10, bar: 4, dj: 2, baie: 2, assis: 6 }

// Le rôle d'une place, lu dans son nom ('danse3' : 'danse') ; null pour un nom qui n'est pas une place de la fête.
export function roleDePlace(nom) {
  const m = /^([a-z]+)(\d+)$/.exec(nom ?? '')
  return m && m[1] in ROLES ? m[1] : null
}

const estAssise = place => place.assise != null

// La place libre (parmi libres, des noms) de même rôle que nom, la plus proche de lui ; à égalité, la première dans
// l'ordre de libres. null s'il n'y en a aucune.
export function placeVoisine(nom, places, libres) {
  const role = roleDePlace(nom), p = places[nom]
  let meilleure = null, dMin = Infinity
  for (const n of libres) {
    if (n === nom || roleDePlace(n) !== role) continue
    const d = Math.hypot(places[n].x - p.x, places[n].z - p.z)
    if (d < dMin) { dMin = d; meilleure = n }
  }
  return meilleure
}

// Les invités de la fête : { cible, invites }.
//   places : les ancres places de la carte (lieux.places) ; fete : casting.fete de la mission { places, modeles,
//   leurres } ; cible : l'entrée de la cible (casting.cibles[0] : son modele, sa teinte et son teinteMaillage).
//   cible rendue : le nom de sa place, tiré parmi les places des non-danseurs ; placeImposee (la route de développement
//   ?placeCible=) la remplace après ce même tirage, sans rien changer à la suite.
//   invites : une entrée par autre place, dans l'ordre de fete.places : { place, role, modele, leurre } (leurre : 0, ou
//   le numéro du leurre, 1 ou 2), plus teinte et teinteMaillage, ceux de la cible, pour un leurre.
export function invitesDeLaFete(places, { random, fete, cible, placeImposee = null }) {
  for (const nom of fete.places) {
    if (!places[nom]) throw new Error(`fête : la place « ${nom} » manque aux lieux de la mission`)
  }
  const nonDanseurs = fete.places.filter(n => roleDePlace(n) !== 'danse')
  const tiree = nonDanseurs[Math.floor(random() * nonDanseurs.length)]
  if (placeImposee !== null && !nonDanseurs.includes(placeImposee)) {
    throw new Error(`fête : « ${placeImposee} » n'est pas une place de non-danseur de la fête`)
  }
  const placeCible = placeImposee ?? tiree

  const libres = fete.places.filter(n => n !== placeCible)
  const leurres = []
  if (fete.leurres >= 1) {
    const voisine = placeVoisine(placeCible, places, libres)
    if (!voisine) throw new Error(`fête : aucune place voisine libre pour le leurre de « ${placeCible} »`)
    leurres.push(voisine)
  }
  if (fete.leurres >= 2) {
    const assiseCible = estAssise(places[placeCible])
    const autres = libres.filter(n => roleDePlace(n) !== 'danse' && !leurres.includes(n) && estAssise(places[n]) !== assiseCible)
    if (!autres.length) throw new Error(`fête : aucune place de l'autre posture libre pour le second leurre`)
    leurres.push(autres[Math.floor(random() * autres.length)])
  }

  // Les autres modèles de la fête, dans l'ordre de fete.modeles, moins ceux des leurres, mélangés (Fisher-Yates)
  const modeles = []
  for (const [modele, nombre] of Object.entries(fete.modeles)) for (let k = 0; k < nombre; k++) modeles.push(modele)
  for (let k = 0; k < leurres.length; k++) modeles.splice(modeles.indexOf(cible.modele), 1)
  for (let i = modeles.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[modeles[i], modeles[j]] = [modeles[j], modeles[i]]
  }

  let k = 0
  const invites = libres.map(place => {
    const role = roleDePlace(place), n = leurres.indexOf(place) + 1
    if (n) return { place, role, modele: cible.modele, leurre: n, teinte: cible.teinte ?? 0xffffff, teinteMaillage: cible.teinteMaillage }
    return { place, role, modele: modeles[k++], leurre: 0 }
  })
  return { cible: placeCible, invites }
}

// La phase de l'invité de rang i : la partie fractionnaire de i fois le nombre d'or (moins un). Les rangs qui se suivent
// tombent loin l'un de l'autre sur le cercle, et les écarts restent larges : d'un danseur à l'autre (rangs 0 à 9), au
// moins 5,6 % de la danse ; d'un invité à l'autre (0 à 22), au moins 2,1 %.
const PHI = (Math.sqrt(5) - 1) / 2

// Les options du NPC d'un invité (invite : une entrée de invitesDeLaFete ; place : son ancre ; commun : celui des
// apparitions de mountLevel, src/campaign/apparitions.js ; i : son rang, pour la couleur du personnage de secours et
// la phase de sa danse ou de sa pose assise : les dix danseurs, nés à la même image, ne dansent pas à l'unisson).
// Il apparaît à sa place, tourné selon son cap, sans tirage. Un danseur est verrouillé sur la danse ; les autres sont
// immobiles (des états calmes, jamais la marche : src/npc.js) ; assis, il a l'assise et le pas debout de sa place (en
// fuite, il se lève devant le canapé, jamais dedans, comme la cible). Le modèle de l'invité, sans retombée ; un leurre a
// la teinte et le polo de la cible, les autres la teinte tirée du pool (la variété de la foule).
export function optionsDInvite(invite, place, commun, i = 0) {
  const danse = invite.role === 'danse'
  const casting = { model: invite.modele, strict: true }
  if (invite.leurre) { casting.teinte = invite.teinte; casting.teinteMaillage = invite.teinteMaillage }
  return {
    isTarget: false,
    isGuard: false,
    isCivilian: true,
    color: commun.civilColors[i % commun.civilColors.length],
    x: place.x, z: place.z,
    groundY: commun.groundY,
    allure: commun.allure,
    fleeSideways: commun.sideFlee,
    lockState: danse ? 'dance' : null,
    immobile: !danse,
    assise: place.assise ?? null,
    standUp: place.debout ?? null,
    cap: place.cap ?? 0,
    phase: (i * PHI) % 1,
    casting,
    female: invite.modele.includes('woman'),   // le personnage de secours, sans modèle chargé
  }
}

// L'appel de 90 s fini (tâche 3b.14 ; décision 8 de la spec du lot 3 : « l'écran s'éteint et il se lève ») : chaque cible
// vivante qui téléphone encore (auTelephone du NPC, hors fuite : une cible en fuite a lâché son téléphone) raccroche
// (l'écran éteint, le bras qui redescend ; assise, elle se lève devant son canapé), puis part en marchant vers la porte
// (partirVers, à vitesseMS : FETE.departVitesse de src/shot/tuning.js). porte : l'ancre de la sortie, { x, z }
// (lieux.sorties.porte). L'atteindre fait échouer la mission (src/campaign/escape.js), comme la fuite.
export function raccrocherEtPartir(cibles, porte, vitesseMS) {
  for (const c of cibles) {
    if (!c.alive || c.state === 'flee' || !c.auTelephone) continue
    c.raccrocher()
    c.partirVers([porte.x, porte.z], vitesseMS)
  }
}
