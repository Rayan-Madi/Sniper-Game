// Apparitions des PNJ d'une mission (plan du sous-lot 3b, tâche 3b.4 ; contrat livré à 3c et à 3d) : les options du NPC
// de chaque cible, de chaque garde et de chaque civil que mountLevel crée (src/main.js), et l'endroit où il apparaît.
// Module pur : ni three ni DOM (l'état de verrouillage du téléphone s'écrit 'phone', la valeur de STATES.PHONE de
// src/npc.js, que ce module n'importe pas).
//
// Une entrée sans champ neuf (les six missions du socle) apparaît comme avant la tâche, au même hasard : x puis z tirés
// dans la zone de la mission, deux tirages, et rien d'autre (le sexe d'un civil ensuite) ; elle y marche (bounds). Un
// point tiré ainsi dans un obstacle y reste : un tirage de plus décalerait le hasard à graine des captures et du
// memtest. Une entrée à zone nommée (la zone d'une cible, de l'entrée d'un garde, des civils : une ancre du groupe zones
// de la carte, lieux.zones) apparaît dans sa zone, hors des obstacles de la carte élargis du rayon d'un PNJ, et y marche.
// Une cible posée à une place (lieux.places) ne tire rien : sa position, son assise, son pas debout et son cap viennent
// de la place. Une zone ou une place que les lieux n'ont pas est une erreur qui la nomme.
//
// La routine d'une cible ou d'un garde (tâche 3b.6 ; src/campaign/routines.js), que mountLevel crée avant le PNJ, arrive
// en cinquième paramètre : un PNJ dont la routine a un point de départ (point0 : le suiveur, à sa place auprès de son
// meneur) y apparaît, sans tirage ; sinon (l'appel) il apparaît comme sans routine. Son cap de départ est celui de sa
// routine (cap0) : le suiveur tourné comme son meneur, la cible à l'appel vers son point d'appel. Une cible à l'appel a
// son téléphone dans la poche (telephone: 'poche', créé avec la mission et sorti à chaque appel).
//
// commun : ce que mountLevel donne à toutes les apparitions d'une mission, { random (Math.random dans le jeu, à graine
// dans les captures et le memtest), obstacles (getObstacles() de src/maps/index.js), groundY, allure, sideFlee (la
// fuite latérale de la mission), marqueurs, civilColors }.
import { castingDesCivils } from './missions/index.js'

// Rayon d'un PNJ contre les obstacles (m) : celui de blocked() de src/npc.js.
export const RAYON_PNJ = 0.35

// (x, z) est-il hors des obstacles élargis de rayon ? Bords exclus, comme blocked() de src/npc.js : un point sur le bord
// exact de l'obstacle élargi est libre.
export function libre(x, z, obstacles, rayon = RAYON_PNJ) {
  for (const o of obstacles) {
    if (x > o.minX - rayon && x < o.maxX + rayon && z > o.minZ - rayon && z < o.maxZ + rayon) return false
  }
  return true
}

// Un point de la zone : x puis z, deux tirages (l'ordre de mountLevel d'avant la tâche, qui garde les captures).
export function pointDansZone(zone, random) {
  const x = zone.minX + random() * (zone.maxX - zone.minX)
  return { x, z: zone.minZ + random() * (zone.maxZ - zone.minZ) }
}

// Un point de la zone hors des obstacles : retiré tant qu'il tombe dans un obstacle, essais fois au plus ; au bout, le
// dernier tiré (le contrôle des apparitions des cartes, apparitionsLibres de src/maps/controle.js, le relève).
export function pointLibreDansZone(zone, obstacles, random, essais = 30) {
  let p = pointDansZone(zone, random)
  for (let k = 1; k < essais && !libre(p.x, p.z, obstacles); k++) p = pointDansZone(zone, random)
  return p
}

// Le nombre de gardes : casting.gardes { nombre, modele?, teinte?, entrees? } (A6, puis 3b.4). entrees, quand il est
// donné, a cette longueur (tests/campaign/missions.test.js, defautsDeForme) : le nombre se lit toujours dans nombre.
export function nombreDeGardes(gardes) {
  return gardes.nombre
}

// La zone où un PNJ marche : la zone nommée de son entrée (une ancre de lieux.zones), sinon celle de la mission.
function zoneDe(nomZone, lieux) {
  if (nomZone === undefined) return lieux.zone
  const zone = lieux.zones?.[nomZone]
  if (!zone) throw new Error(`apparition : la zone « ${nomZone} » manque aux lieux de la mission`)
  return zone
}

// La place d'une cible (une ancre de lieux.places), sinon null. Une place que les lieux n'ont pas est une erreur qui la
// nomme, comme une zone (resoudreAncres l'a déjà refusée au montage) : jamais un tirage en silence dans une zone.
function placeDe(nomPlace, lieux) {
  if (!nomPlace) return null
  const place = lieux.places?.[nomPlace]
  if (!place) throw new Error(`apparition : la place « ${nomPlace} » manque aux lieux de la mission`)
  return place
}

// Où apparaît un PNJ et où il marche : dans la zone nommée de son entrée, hors des obstacles ; sans elle, dans la zone de
// la mission, comme avant la tâche (deux tirages, sans regarder les obstacles).
function apparition(nomZone, lieux, commun) {
  const zone = zoneDe(nomZone, lieux)
  const p = nomZone === undefined ? pointDansZone(zone, commun.random) : pointLibreDansZone(zone, commun.obstacles, commun.random)
  return { x: p.x, z: p.z, bounds: zone }
}

// La cible i de la mission (c : casting.cibles[i]) : posée à sa place (le canapé du commanditaire de M6), sans tirage,
// sinon tirée dans sa zone. mountLevel pose ensuite npc.cibleId = i.
export function optionsDeCible(c, i, lieux, commun, routine = null) {
  const place = placeDe(c.place, lieux)
  const auTelephone = c.routine?.type === 'telephone'
  // Où elle apparaît : au point de départ de sa routine (un suiveur auprès de son meneur), sans tirage ; sinon à sa place ;
  // sinon tirée dans sa zone
  const pose = routine?.point0 ? { x: routine.point0[0], z: routine.point0[1] } : place
  const { x, z, bounds } = pose ? { x: pose.x, z: pose.z, bounds: zoneDe(c.zone, lieux) } : apparition(c.zone, lieux, commun)
  return {
    isTarget: true,
    color: 0xcc4422,
    x, z,
    groundY: commun.groundY,
    allure: commun.allure,
    bounds,
    fleeSideways: commun.sideFlee,
    hideMarker: !commun.marqueurs,
    lockState: auTelephone ? 'phone' : null,   // au téléphone, il reste à sa place (sinon, l'état de départ est la marche)
    // le téléphone à l'oreille droite (src/gfx/phonePose.js, tâche 3b.5) ; dans la poche pour l'appel (tâche 3b.6)
    telephone: auTelephone ? true : routine?.type === 'appel' ? 'poche' : false,
    standUp: place ? place.debout : null,   // en fuite, il se lève devant le canapé (src/maps/m6-fete.js)
    assise: place?.assise ?? null,   // assis (la pose "Talk" est assise) : il se démarque des danseurs
    cap: routine ? routine.cap0(x, z) : place?.cap ?? 0,
    // Son visage (spec du lot 3, §2 d) : le modèle de son portrait, cherché dans tous les pools, sans tirage ni
    // retombée (une erreur si la mission cite un modèle que le jeu n'a pas), sans teinte sauf mention
    casting: { model: c.modele, strict: true, teinte: c.teinte ?? 0xffffff, teinteMaillage: c.teinteMaillage },
    // Sans marqueur (de M2 à M6, tâche A7), l'ombre des civils : une ombre que les civils n'ont pas la désignerait
    shadowRole: commun.marqueurs ? 'cible' : 'civil',
    female: c.femme,   // le personnage de secours, sans modèle chargé
    accessoire: c.accessoire ?? null,   // l'objet qu'elle porte (src/npc.js, ACCESSOIRES : la sacoche de Luc ; tâche 3b.10)
  }
}

// Le garde i (gardes : casting.gardes entier ; son entrée : gardes.entrees?.[i]). Le modèle de la mission s'il y en a un
// (M4, mafia_boss : Halder a celui du pool des gardes), pour tous les gardes, sinon un modèle tiré dans le pool des
// gardes. Sa routine (tâche 3b.6 : le suiveur d'une cible, le garde du corps de M1) le pose à son point de départ, sans
// tirage, tourné comme elle le dit.
export function optionsDeGarde(gardes, i, lieux, commun, routine = null) {
  const p0 = routine?.point0
  const { x, z, bounds } = p0 ? { x: p0[0], z: p0[1], bounds: zoneDe(gardes.entrees?.[i]?.zone, lieux) }
    : apparition(gardes.entrees?.[i]?.zone, lieux, commun)
  return {
    isGuard: true,
    color: 0x334433,
    x, z,
    groundY: commun.groundY,
    allure: commun.allure,
    bounds,
    fleeSideways: commun.sideFlee,
    cap: routine ? routine.cap0(x, z) : 0,
    casting: gardes.modele ? { model: gardes.modele, strict: true, teinte: gardes.teinte ?? 0xffffff } : null,
  }
}

// Le civil i de la mission m : tirer dessus, c'est l'échec. Les sosies des cibles sont écartés de son tirage ; son sexe
// est tiré après sa position.
export function optionsDeCivil(m, i, lieux, commun) {
  const civils = m.casting.civils
  const { x, z, bounds } = apparition(civils.zone, lieux, commun)
  return {
    isTarget: false,
    isGuard: false,
    isCivilian: true,
    color: commun.civilColors[i % commun.civilColors.length],
    x, z,
    groundY: commun.groundY,
    allure: commun.allure,
    bounds,
    fleeSideways: commun.sideFlee,
    partyMode: !!civils.danse,   // à la fête, la foule danse
    casting: castingDesCivils(m),
    female: commun.random() < 0.5,   // mixité des civils
  }
}
