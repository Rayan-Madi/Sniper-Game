import * as THREE from 'three'
import { scene } from './scene.js'
import { spawnCharacter, animateRig } from './characters.js'
import { getObstacles } from './maps/index.js'
import { disposeObject } from './gfx/dispose.js'
import { npcCastsShadow } from './gfx/quality.js'
import { zonesFromSkeleton, zonesFromProcedural, boneKey } from './shot/hitzones.js'
import { osDuTelephone, poserTelephone, creerTelephone, tenirTelephone, allumerEcran } from './gfx/phonePose.js'
import { APPEL, PASSAGE } from './shot/tuning.js'
import { allerVers } from './campaign/routines.js'

// Ombre des personnages (préréglage graphique, spec du lot 1 §4.3) : 'tous', 'cibles-gardes' ou 'aucun'. main.js le pose
// (applyQuality) avant de monter une mission ; il vaut pour les PNJ créés ensuite, applyShadows le reporte sur ceux
// qui sont déjà en scène. 'tous' par défaut : le rendu d'avant le lot 1.
let shadowMode = 'tous'
export function setNpcShadows(mode) { shadowMode = mode }
export function npcShadowMode() { return shadowMode }

// Durée (s de jeu) pendant laquelle le corps d'un PNJ abattu reste à terre.
const BODY_TIME = 8

// Fondu entre deux clips (s) ; le commanditaire qui se lève pour fuir quitte le canapé pendant ce temps, et le bras du
// téléphone quitte l'oreille (_lacherTelephone).
const CLIP_FADE = 0.25

// À la mort, le bras du téléphone quitte l'oreille pour le clip de mort en ce temps (s de jeu, 1,9 s vues au ralenti de
// la kill-cam) : coupée net, la pose laissait le clip réécrire le bras à l'image suivante, la main passant de l'oreille
// aux genoux en une image (relecture de 3b.5).
const POSE_MORT_S = 0.35

// Durée d'une réaction sans durée donnée (react) : figé, accroupi, avant le retour au calme (s de jeu).
const REACT_S = 3

// Accessoires tenus sur un os (tâche 3b.10 du lot 3 ; contrat livré à 3c et à 3d) : option accessoire du NPC, un nom de
// cette table (casting.cibles[i].accessoire d'une mission ; ACCESSOIRES_CONNUS de src/campaign/missions/index.js en
// recopie les noms). os : le nom Mixamo nu de l'os qui le porte (boneKey, src/shot/hitzones.js : le préfixe change d'un
// modèle à l'autre) ; decalage : [x, y, z] (m) dans le repère de cet os, l'échelle du monde compensée (une armature
// exportée de FBX met les os à 0,01) : pour les modèles du jeu, x vers la gauche du personnage, y vers le haut, z devant
// lui ; repli : sur le personnage de secours, le pivot de userData qui le porte (pivot), sinon le groupe du PNJ à cette
// hauteur (hauteur, m) ; fabrique : l'objet, sa géométrie et sa matière propres au PNJ (dispose() les libère, rien n'est
// marqué partagé). Ni ombre, ni solide, ni zone touchée (les zones suivent les os), aucun tirage. 3c.8 y ajoute casque,
// registre et planchette ; 3d.11 passe un objet déjà construit (la casquette de Haas).
export const ACCESSOIRES = {
  // La sacoche d'encaissement de Luc (M2 ; décision 10 de la spec du lot 3, première lecture : la fiche la nomme, le jeu
  // la montre), à la taille, devant la hanche gauche, portée sur le polo : cuir sombre sur le polo blanc, une boîte de 12
  // triangles. Décalage réglé sur gangster_man_02 (le modèle de Luc) : le bas du polo est 8 cm sous l'os Hips et le
  // devant du corps à 11 cm devant lui, de ce côté ; la sacoche descend de 3 cm sous l'os (de -0,11 à +0,05 m : sur le
  // polo, son bas sur l'ourlet) et son dos touche le polo (15,5 cm devant l'os, 4 cm d'épaisseur de chaque côté)
  sacoche: { os: 'Hips', decalage: [0.12, -0.03, 0.155], repli: { hauteur: 0.95 },
    fabrique: () => new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x3b2618, roughness: 0.7 })) },
}

// Les PNJ qui courent droit vers un point (fuirVers : une cible vers une issue), dont les autres laissent passer la
// course (relectures de la tâche 3b.13 du lot 3) : les fuyards n'y entrent pas (_cederLePassage), les PNJ calmes font un
// pas de côté (_laisserPasser). Un PNJ en sort dès que sa course est finie (_course rend null : mort, repassé par une
// fuite loin d'un tir, ou sorti de la scène sans être libéré), à son arrivée (_move) et à sa libération (dispose) : rien
// n'y reste d'une mission démontée (unmountLevel, main.js, les libère tous).
const COUREURS = new Set()
// La première course en cours dans la scène de sauf (le PNJ qui demande), hors celles de sauf et d'ignoree, dont le
// couloir (PASSAGE, src/shot/tuning.js) contient le point (x ; z), ou null : { c (le coureur), a (m le long de la course,
// devant lui si positif), lat (m en travers, du côté de la normale (-uz ; ux) si positif), x, z (d'où part la course),
// ux, uz }.
function couloirAutour(x, z, sauf, ignoree = null) {
  for (const c of COUREURS) {
    const l = c._course()
    if (!l) { COUREURS.delete(c); continue }
    if (c === sauf || c === ignoree || c.mesh.parent !== sauf.mesh.parent) continue
    const px = x - l.x, pz = z - l.z
    const a = px * l.ux + pz * l.uz, lat = pz * l.ux - px * l.uz
    if (a >= -PASSAGE.derriereM && a <= PASSAGE.devantM && Math.abs(lat) < PASSAGE.demiLargeurM) {
      return { c, a, lat, x: l.x, z: l.z, ux: l.ux, uz: l.uz }
    }
  }
  return null
}
// Les PNJ construits et pas encore libérés (dispose les en retire) : ceux dont un pas de côté se tient à l'écart
// (_laisserPasser, troisième relecture de la tâche 3b.13 du lot 3)
const PNJS = new Set()
// La distance au sol (m) du segment (ax ; az)-(bx ; bz) au segment (cx ; cz)-(dx ; dz) : deux empreintes, de l'ancre aux
// hanches (NPC.corps)
function ecartDesSegments(ax, az, bx, bz, cx, cz, dx, dz) {
  const auPoint = (px, pz, x0, z0, x1, z1) => {
    const ux = x1 - x0, uz = z1 - z0, l = ux * ux + uz * uz
    const t = l > 0 ? Math.max(0, Math.min(1, ((px - x0) * ux + (pz - z0) * uz) / l)) : 0
    return Math.hypot(px - x0 - t * ux, pz - z0 - t * uz)
  }
  const cote = (x0, z0, x1, z1, px, pz) => (x1 - x0) * (pz - z0) - (z1 - z0) * (px - x0)
  const c1 = cote(ax, az, bx, bz, cx, cz), c2 = cote(ax, az, bx, bz, dx, dz)
  const c3 = cote(cx, cz, dx, dz, ax, az), c4 = cote(cx, cz, dx, dz, bx, bz)
  if (((c1 > 0 && c2 < 0) || (c1 < 0 && c2 > 0)) && ((c3 > 0 && c4 < 0) || (c3 < 0 && c4 > 0))) return 0
  return Math.min(auPoint(ax, az, cx, cz, dx, dz), auPoint(bx, bz, cx, cz, dx, dz),
    auPoint(cx, cz, ax, az, bx, bz), auPoint(dx, dz, ax, az, bx, bz))
}
// Les caps de qui s'écarte d'une course (_cederLePassage), dans l'ordre : [le long de la course, en s'éloignant du coureur ;
// en travers, du côté où il est] : à angle droit, de biais en s'éloignant du coureur, de biais vers lui, le long
const ECARTS = [[0, 1], [Math.SQRT1_2, Math.SQRT1_2], [-Math.SQRT1_2, Math.SQRT1_2], [1, 0]]

// Collision XZ contre les obstacles de la map (rayon PNJ ~0.35)
function blocked(x, z, r = 0.35) {
  for (const o of getObstacles()) {
    if (x > o.minX - r && x < o.maxX + r && z > o.minZ - r && z < o.maxZ + r) return true
  }
  return false
}

export const STATES = {
  WALK: 'walk', IDLE: 'idle', SCRATCH: 'scratch',
  PHONE: 'phone', TALK: 'talk', REACT: 'react',
  ALERT: 'alert', FLEE: 'flee', DANCE: 'dance'
}

// État → clip d'animation (modèles .glb, jeu de 20 clips standardisés)
// IMPORTANT : le clip "Talk" est en réalité une pose ASSISE (hanches ~0.4m plus
// basses que debout, mesuré sur tous les modèles) — probablement prévu pour un
// dialogue de cinématique avec chaise/table, pas pour un PNJ debout au sol.
// Utilisé tel quel sur un PNJ debout, ça donne l'effet "assis dans le vide".
// "Wave" a des hanches quasi identiques à "Idle" (écart <0.01) → remplaçant sûr.
const STATE_CLIPS = {
  walk: 'Walk', flee: 'Run', idle: 'Idle', scratch: 'Look',
  phone: 'Wave', talk: 'Wave', react: 'Crouch', alert: 'Threaten', dance: 'Dance',
}
// Les états calmes d'un PNJ immobile (option immobile : un invité de la fête qui ne danse pas)
const ETATS_CALMES = [STATES.IDLE, STATES.SCRATCH, STATES.TALK]

// Éclaircit une couleur hex (0..1)
function lighten(hex, amt) {
  const c = new THREE.Color(hex)
  c.r = Math.min(1, c.r + amt); c.g = Math.min(1, c.g + amt); c.b = Math.min(1, c.b + amt)
  return c.getHex()
}

// ─── Modèle humanoïde articulé (capsules + sphères, vraies articulations) ──
// Les handles userData (legL, legR, armL, armR, head) sont des GROUPES-pivots
// placés aux articulations → l'animation existante (rotation.x/.z) reste compatible.
function makePerson(color, isTarget, isGuard, opts = {}) {
  const group = new THREE.Group()
  const std = (c, rough = 0.85) => new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: 0.05 })
  const bodyMat = std(color)
  const skinMat = std(isGuard ? 0x9a8a6a : 0xe8b880, 0.7)
  const hairMat = std(isGuard ? 0x223322 : 0x2a1d12, 0.9)
  const pantMat = std(isGuard ? 0x2a3a2a : 0x33384a)
  const shoeMat = std(0x161616, 0.5)

  // Teinte plus claire pour la veste (deux-tons), ceinture sombre
  const jacketMat = std(isGuard ? 0x223322 : lighten(color, 0.12))
  const beltMat   = std(0x1a1712, 0.6)

  const cap = (r, len) => new THREE.CapsuleGeometry(r, len, 4, 10)
  const limb = (geo, mat, py = 0) => { const m = new THREE.Mesh(geo, mat); m.position.y = py; m.castShadow = true; m.receiveShadow = true; return m }

  // TRONC — bassin, ceinture, torse effilé, col
  group.add(limb(cap(0.18, 0.1), pantMat, 0.9))         // bassin
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.08, 12), beltMat)
  belt.position.y = 1.0; belt.castShadow = true; group.add(belt)
  group.add(limb(cap(0.21, 0.34), jacketMat, 1.22))     // torse (veste)
  const shoulders = limb(cap(0.11, 0.36), jacketMat, 1.44)
  shoulders.rotation.z = Math.PI / 2; group.add(shoulders)
  // col
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 0.1, 12), jacketMat)
  collar.position.y = 1.52; collar.castShadow = true; group.add(collar)

  // COU + TÊTE (pivot au cou)
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.12, 8), skinMat)
  neck.position.y = 1.56; group.add(neck)
  const headPivot = new THREE.Group(); headPivot.position.y = 1.62; group.add(headPivot)
  // tête légèrement ovale
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 14), skinMat)
  head.scale.set(0.95, 1.08, 1); head.position.y = 0.14; head.castShadow = true; headPivot.add(head)
  // cheveux (calotte) + petite mèche
  const hairm = new THREE.Mesh(new THREE.SphereGeometry(0.182, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat)
  hairm.scale.set(0.95, 1.08, 1); hairm.position.y = 0.16; headPivot.add(hairm)
  // oreilles
  for (const sx of [-0.17, 0.17]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 6), skinMat)
    ear.position.set(sx, 0.13, 0); headPivot.add(ear)
  }
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.07, 6), skinMat)
  nose.rotation.x = Math.PI / 2; nose.position.set(0, 0.12, 0.17); headPivot.add(nose)
  for (const sx of [-0.07, 0.07]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.024, 6, 6), new THREE.MeshBasicMaterial({ color: 0x15110d }))
    eye.position.set(sx, 0.17, 0.15); headPivot.add(eye)
  }
  group.userData.head = headPivot

  // BRAS (épaule → coude → avant-bras → main)
  function makeArm(sx) {
    const sh = new THREE.Group(); sh.position.set(sx, 1.44, 0); group.add(sh)
    sh.add(limb(cap(0.062, 0.22), jacketMat, -0.17))
    const elbow = new THREE.Group(); elbow.position.y = -0.34; sh.add(elbow)
    elbow.add(limb(cap(0.052, 0.2), jacketMat, -0.15))
    // main : paume + pouce esquissé
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.062, 8, 8), skinMat)
    hand.scale.set(1, 1.15, 0.7); hand.position.y = -0.3; hand.castShadow = true; elbow.add(hand)
    return { sh, hand }
  }
  const aL = makeArm(-0.26), aR = makeArm(0.26)
  group.userData.armL = aL.sh; group.userData.armR = aR.sh
  group.userData.handL = aL.hand; group.userData.handR = aR.hand

  // JAMBES (hanche → genou → pied)
  function makeLeg(hx) {
    const hip = new THREE.Group(); hip.position.set(hx, 0.95, 0); group.add(hip)
    hip.add(limb(cap(0.08, 0.24), pantMat, -0.22))
    const knee = new THREE.Group(); knee.position.y = -0.46; hip.add(knee)
    knee.add(limb(cap(0.07, 0.22), pantMat, -0.2))
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.26), shoeMat)
    foot.position.set(0, -0.42, 0.07); foot.castShadow = true; knee.add(foot)
    return hip
  }
  group.userData.legL = makeLeg(-0.1)
  group.userData.legR = makeLeg(0.1)

  // Gardes : gilet, casque, fusil
  if (isGuard) {
    const vest = limb(cap(0.21, 0.3), std(0x1a2a1a), 1.2); group.add(vest)
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.6), std(0x2a3a2a))
    helmet.position.y = 0.2; headPivot.add(helmet)
    const rifle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.8), std(0x141414, 0.4))
    rifle.position.set(0, -0.2, 0.2); aR.hand.add(rifle)   // fusil tenu en main
    group.userData.rifle = rifle
  }

  // Variante FEMME : épaules affinées, hanches marquées, cheveux longs + queue de cheval
  if (opts.female) {
    shoulders.scale.x = 0.82
    // hanches plus larges
    const hips = new THREE.Mesh(new THREE.CapsuleGeometry(0.21, 0.06, 4, 10), pantMat)
    hips.position.y = 0.92; hips.castShadow = true; group.add(hips)
    // chevelure longue
    const longHair = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.22, 4, 10), hairMat)
    longHair.position.set(0, 0.02, -0.1); headPivot.add(longHair)
    // queue de cheval
    const pony = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.26, 4, 8), hairMat)
    pony.position.set(0, -0.05, -0.18); pony.rotation.x = 0.5; headPivot.add(pony)
    // lèvres (touche de couleur)
    const lips = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.02, 0.02), new THREE.MeshStandardMaterial({ color: 0xaa3344 }))
    lips.position.set(0, 0.06, 0.165); headPivot.add(lips)
  }

  // Chapeau (indice visuel pour la cible à identifier)
  if (opts.hat) {
    const hm = std(opts.hat, 0.6)
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.03, 14), hm)
    brim.position.y = 0.32; headPivot.add(brim)
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.17, 0.2, 14), hm)
    top.position.y = 0.43; headPivot.add(top)
  }

  // Marqueur cible (sauf si masqué — cible à débusquer)
  if (isTarget && !opts.hideMarker) addMarker(group)

  return group
}

// Marqueur cible (cône + anneau pulsant) — réutilisable (procédural ou .glb)
function addMarker(group) {
  const marker = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.3, 6),
    new THREE.MeshBasicMaterial({ color: 0xff2222 }))
  marker.position.y = 2.35; marker.rotation.x = Math.PI
  group.add(marker); group.userData.marker = marker

  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.02, 8, 20),
    new THREE.MeshBasicMaterial({ color: 0xff4444, transparent: true, opacity: 0.6 }))
  ring.position.y = 2.2; ring.rotation.x = Math.PI / 2
  group.add(ring); group.userData.ring = ring
}

export class NPC {
  // groundY : hauteur du sol de la carte (dalle du port, tarmac, route du convoi), 0 par défaut (menu, PvP).
  // allure : celle de la mission (src/campaign/missions/), { cibles, gardes, imprevisibles, fuite? } : pas des cibles,
  // que les civils suivent aussi, et des gardes (m/s) ; cibles imprévisibles ; fuite, la vitesse de fuite (m/s,
  // vitesseFuite ; sans elle, speed × 8). Sans elle (PvP) : 0,5 m/s, 0,4 pour les gardes.
  // casting : les options du modèle (spawnCharacter, src/characters.js : model, strict, teinte, teinteMaillage,
  // exclure), que donne la mission ; sans lui, un modèle tiré dans le pool du rôle, comme la foule du PvP.
  // shadowRole : le rôle que montre son ombre ('cible', 'garde' ou 'civil' ; npcCastsShadow, src/gfx/quality.js) ; sans
  // lui, son rôle. female : le sexe du personnage de secours (modèle absent).
  // cap : vers où il regarde au départ (rad, rotation du groupe : 0 regarde +Z, comme la marche). assise : la hauteur du
  // groupe d'un personnage assis (m), posée au lieu de groundY (le canapé du commanditaire de M6) ; groundY reste le sol,
  // où il se pose en se levant. Ni l'un ni l'autre ne tire au hasard (tâche 3b.4 du lot 3, src/campaign/apparitions.js).
  // Depuis la tâche 3b.5, assise fait aussi la pose assise (clip Talk) jusqu'à ce qu'il se lève (sa fuite).
  // telephone (tâche 3b.5, src/gfx/phonePose.js) : true, le téléphone dans la main droite, à l'oreille dès le départ
  // (écran allumé, bras posé à chaque image) ; 'poche', le même téléphone créé caché sous la main droite (compilé avec la
  // mission par prepareLevel), que la routine d'appel sortira (3b.6). onPhone, qui faisait à la fois la pose assise et le
  // téléphone, est retiré : le passer est une erreur qui le nomme (un test d'une autre copie qui le passerait encore
  // échoue au lieu de mentir).
  // routine (tâche 3b.6, src/campaign/routines.js) : l'objet de creerRoutine (suiveur, appel ; 3c y ajoute la navette et
  // le poste fixe), qui mène sa place, son cap, son état, son clip et son téléphone à chaque image, tant qu'il ne réagit
  // ni ne fuit (update) ; sans elle, rien ne change. Ni elle ni le téléphone ne tirent au hasard.
  // accessoire (tâche 3b.10) : un nom d'ACCESSOIRES, l'objet porté sur son os (la sacoche de Luc) ; npc.accessoire, l'objet
  // posé (null sans lui). Aucun tirage.
  // immobile (tâche 3b.12, les invités de la fête de M6 qui ne dansent pas : src/campaign/party.js) : il part en IDLE et
  // change d'état parmi les états calmes, IDLE, SCRATCH et TALK, d'un tirage comme les autres, jamais la marche : il reste
  // à sa place ; assis, il garde la pose assise (clip Talk), debout l'Idle, dans ses trois états (relecture de 3b.12 :
  // _clipDuMoment). Il fuit comme les autres. Sans lui, rien ne change (le départ en marche) ; aucun tirage de plus.
  // phase (même tâche) : la fraction de sa durée (0 à 1) où commence le clip qui ne change pas de la soirée, la danse
  // verrouillée (lockState), la pose assise (Talk) ou l'Idle d'un invité immobile debout : dix danseurs nés à la même
  // image ne dansent plus à l'unisson, ni trois invités d'un canapé du même geste, ni quatre au bar du même balancement.
  // Les autres clips partent de leur début. 0 : rien ne change ; aucun tirage.
  constructor({ isTarget = false, isGuard = false, isCivilian = false, color, x, z, groundY = 0, allure, bounds, fleeSideways = false, hideMarker = false, hat = 0, lockState = null, female = false, casting = null, shadowRole = null, partyMode = false, onPhone, telephone = false, standUp = null, cap = 0, assise = null, routine = null, accessoire = null, immobile = false, phase = 0 }) {
    if (onPhone !== undefined) throw new Error('NPC : l\'option onPhone est retirée (assise et telephone)')
    this.groundY    = groundY
    this.isTarget   = isTarget
    this.isGuard    = isGuard
    this.isCivilian = isCivilian
    this.fleeSideways = fleeSideways
    this.lockState  = lockState   // bloque le PNJ dans un état (ex: téléphone)
    this.immobile   = immobile    // les états calmes, jamais la marche (un invité de la fête qui ne danse pas)
    this.phase      = phase       // où commence la danse verrouillée ou la pose assise, en fraction de sa durée
    this.assis      = assise !== null   // assis (clip Talk) jusqu'à ce qu'il se lève (le commanditaire de M6)
    this.standUp    = standUp     // [dx, dz] (m) : où il se tient une fois levé, depuis l'assise (place de la carte)
    this._rising    = null        // { fromY, t, k } : commanditaire qui se lève, du canapé vers le sol, devant l'assise
    this.alive      = true
    this.allure     = allure
    this.bounds     = bounds || { minX: -12, maxX: 12, minZ: -15, maxZ: 15 }

    // Modèle 3D importé (.glb), sinon le personnage de secours, procédural. Son casting (spec du lot 3, §2 d) : le modèle
    // imposé d'une cible, cherché dans tous les pools (le commanditaire de M6 a un modèle de la foule), les sosies
    // écartés des civils ; sans casting, le pool du rôle, sans rien tirer de plus (la graine du PvP).
    this.partyMode = partyMode
    const type = isTarget ? 'target' : isGuard ? 'guard' : 'civilian'
    this.character = casting ? spawnCharacter(type, casting) : spawnCharacter(type)
    if (this.character) {
      this.mesh = new THREE.Group()
      this.mesh.add(this.character.model)
      this.mixer = this.character.mixer
      this._clip = null
      this._playClip('idle')
      if (isTarget && !hideMarker) addMarker(this.mesh)   // marqueur au-dessus du modèle
    } else {
      this.mesh = makePerson(color, isTarget, isGuard, { hideMarker, hat, female })
    }
    // Téléphone : le groupe (npc.telephone), le poids de la pose du bras (0 à 1), sa menée en cours (_menerPoseTelephone)
    // et les os qu'elle mène
    this.telephone = null
    this._poidsTel = 0
    this._meneeTel = null
    this._osTel    = null
    this._auTelephone = telephone === true   // décroché : la routine raccroche quand son appel finit (decrocher, raccrocher)
    if (telephone) this._prendreTelephone(telephone)
    this.accessoire = accessoire ? this._addAccessoire(accessoire) : null
    this.mesh.position.set(x, assise ?? groundY, z)   // les pieds sur le sol de la carte, pas sous la dalle ; assis, à l'assise
    this.mesh.rotation.y = cap
    // Ombre : le rôle que montre le personnage, donné par qui le crée, sinon son rôle ; jamais le pool de son modèle
    // (sans rôle donné, Verne, une cible au modèle du pool des civils, aurait l'ombre des cibles). Une cible sans
    // marqueur (de M2 à M6, tâche A7 du lot 3) reçoit celle des civils (main.js) : sinon son ombre la distinguerait des
    // civils quand seules les cibles et les gardes en ont une.
    this.shadowRole = shadowRole || (isGuard ? 'garde' : isTarget ? 'cible' : 'civil')
    this._shadowCasters = []
    this.mesh.traverse(o => { if (o.isMesh && o.castShadow) this._shadowCasters.push(o) })
    this.applyShadows(shadowMode)
    scene.add(this.mesh)

    this.state        = lockState || (immobile ? STATES.IDLE : STATES.WALK)
    this.stateTimer   = 0
    this.walkDir      = new THREE.Vector3(Math.random() - 0.5, 0, Math.random() - 0.5).normalize()
    this.fleeDir      = new THREE.Vector3()
    this.cibleFuite   = null    // [x, z] : le point vers lequel il fuit (fuirVers : une sortie, un abri), null sinon
    this._ecarte      = null    // le coureur dont il s'écarte dans sa fuite (_cederLePassage), null sinon
    this._pasDeCote   = null    // { x, z, vx, vz, cote, d } : son pas de côté (_laisserPasser), null à sa place
    // m/s : la vitesse de sa fuite, vers un point (fuirVers) comme loin d'un tir (flee) ; allure.fuite de la mission
    // dès la construction (tâche 3b.13 : M6, 2,5 m/s dans la foule), que fuirVers(point, v) remplace ; null : speed × 8
    this.vitesseFuite = allure?.fuite ?? null
    this._dureeReaction = REACT_S   // la durée de la réaction en cours (react), s de jeu
    this._suiteReaction = null      // ce qui suit la réaction en cours (react, option puis), appelé une fois à sa fin
    this.corpsGarde   = false   // garderCorps : abattu, son corps reste jusqu'au démontage de la mission
    this.animT        = Math.random() * Math.PI * 2
    this.ringPulse    = 0
    this.onVehicle    = false   // cible à bord d'un véhicule (position gérée par main.js)

    this.speed        = isGuard ? (allure?.gardes || 0.4) : (allure?.cibles || 0.5)
    this.stateInterval = this._pickInterval()

    // Routine (tâche 3b.6) : routineType reste après sa fin (__mission) ; vitesseRoutine, son pas du moment (m/s, la visée
    // qui mène un PNJ le lit) ; evenements, ce qu'elle a signalé ('decroche') et l'entrée en fuite ('fuite', tâche
    // 3b.15), que la boucle prend (prendreEvenements)
    this.routine        = routine
    this.routineType    = routine?.type ?? null
    this.vitesseRoutine = 0
    this.evenements     = []
    PNJS.add(this)
  }

  _pickInterval() {
    return this.isTarget && this.allure?.imprevisibles
      ? 1.2 + Math.random() * 2
      : 2.5 + Math.random() * 5
  }

  update(dt) {
    if (!this.alive) {
      // laisse l'animation de mort se jouer jusqu'au bout ; le bras du téléphone redescend par-dessus (die)
      if (this.mixer && this.deathTimer > 0) {
        this.deathTimer -= dt
        this.mixer.update(dt)
        this._avancerPoseTelephone(dt)
        if (this._osTel && this._telephoneALOreille()) poserTelephone(this._osTel, this._poidsTel)
      }
      // Corps retiré et libéré au bout de BODY_TIME secondes de jeu. Une durée et non un minuteur : la pause n'avance
      // pas, le ralenti de la kill-cam ralentit, et rien ne tombe sur une mission déjà démontée.
      if (this.removeIn > 0) {
        this.removeIn -= dt
        if (this.removeIn <= 0) this.dispose()
      }
      return
    }
    this.stateTimer += dt
    this.animT      += dt

    // Pulse du marqueur cible
    if (this.mesh.userData.ring) {
      this.ringPulse += dt * 2
      const s = 1 + Math.sin(this.ringPulse) * 0.3
      this.mesh.userData.ring.scale.setScalar(s)
      this.mesh.userData.ring.material.opacity = 0.4 + Math.sin(this.ringPulse) * 0.3
    }

    // À bord d'un véhicule : la position est gérée par main.js, on ne bouge pas seul
    if (this.onVehicle) {
      // Assis dans le véhicule (clip Sit) — jamais de T-pose
      if (this.mixer) { this.mixer.update(dt); this._playClip('Sit') }
      else if (this.mesh.userData.head) {
        this.mesh.userData.head.rotation.z = Math.sin(this.animT * 8) * 0.06
      }
      return
    }

    // Routine (suiveur, appel ; 3c y ajoute navette et poste fixe) : tant que le PNJ ne réagit ni ne fuit, elle mène sa
    // place, son cap, son clip et son téléphone ; ni changement d'état au hasard, ni marche libre (_move). La seule
    // accroche des routines dans le PNJ.
    if (this.routine && ![STATES.FLEE, STATES.REACT, STATES.ALERT].includes(this.state)) {
      // Un PNJ qui se lève (raccroché sur son canapé) avance d'abord de son lever, puis la routine part de sa position :
      // le départ commence au lever (tâche 3b.14 ; avant, l'accroche rendait la main sans lever : relecture de 3b.6)
      if (this._rising) this._rise(dt)
      const r = this.routine.pas(dt, this.mesh.position)
      if (r === null) this.suspendreRoutine()   // finie d'elle-même : le comportement d'avant reprend à cette image
      else {
        this.mesh.position.x = r.x; this.mesh.position.z = r.z; this.mesh.rotation.y = r.cap
        this.state = r.etat === 'marche' ? STATES.WALK : r.clip === 'Look' ? STATES.SCRATCH : STATES.IDLE
        if (r.etat === 'marche') this.walkDir.set(Math.sin(r.cap), 0, Math.cos(r.cap))
        this.vitesseRoutine = r.vitesse; this.stateTimer = 0
        if (r.telephone && !this._auTelephone) this.decrocher()
        else if (!r.telephone && this._auTelephone) this.raccrocher()
        if (r.evenement) this.evenements.push(r.evenement)
        this._animerSelonEtat(dt)
        return
      }
    }

    const alertDur  = 4

    // FLEE : ne s'arrête JAMAIS seul — checkFledTargets() dans main.js gère la sortie du FOV
    if (this.state === STATES.REACT && this.stateTimer > this._dureeReaction) this._finirReaction()
    else if (this.state === STATES.ALERT && this.stateTimer > alertDur) this._changeState()
    else if (![STATES.FLEE, STATES.REACT, STATES.ALERT].includes(this.state) && this.stateTimer > this.stateInterval) {
      this._changeState()
    }

    this._animerSelonEtat(dt)
    if (this._rising) this._rise(dt)
    this._move(dt)
    if (this._pasDeCote || COUREURS.size) this._laisserPasser(dt)
  }

  // L'animation de l'état du moment, avec ou sans routine : le poids de la pose du téléphone mené vers 0 ou 1
  // (_menerPoseTelephone), puis le clip de l'état et le bras posé à l'oreille par-dessus, ou le modèle procédural.
  _animerSelonEtat(dt) {
    this._avancerPoseTelephone(dt)

    // Modèle .glb : chaque état joue SON clip (Walk, Run, Talk, Dance, Crouch…)
    if (this.character) {
      const moving = this.state === STATES.WALK || this.state === STATES.FLEE
      if (this.character.firstAction) {
        this.mixer.update(dt)
        this._playClip(this._clipDuMoment())
        // Le bras droit posé à l'oreille, par-dessus le clip qui vient d'avancer (src/gfx/phonePose.js)
        if (this._osTel && this._telephoneALOreille()) poserTelephone(this._osTel, this._poidsTel)
      } else if (this.character.rig) {
        this.mixer.update(dt)
        animateRig(this.character.rig, moving, this.animT, this.character.cfg.bendAxis || 'x')
      }
    } else {
      this._animate()
    }
  }

  // La routine arrêtée (la fuite, __placer de main.js, ou la routine finie d'elle-même) : le PNJ reprend son
  // comportement d'avant ; routineType reste.
  suspendreRoutine() {
    this.routine = null
    this.vitesseRoutine = 0
  }

  // Les événements depuis la dernière prise ('decroche' de la routine, 'fuite' à l'entrée en fuite), que la boucle prend
  // (main.js, signalerEvenementsDesPnj) ; vidés.
  prendreEvenements() {
    const e = this.evenements
    this.evenements = []
    return e
  }

  // Décrocher : le téléphone sorti de la poche, l'écran allumé, le bras le porte à l'oreille en APPEL.poseS (la routine
  // d'appel ; 3c en fait telephoner). Sans téléphone, il en prend un : à éviter en mission, ses matériaux se
  // compileraient au premier rendu (une routine d'appel le donne d'office, créé caché avec la mission).
  decrocher() {
    if (!this.telephone) this._prendreTelephone('poche')
    this._auTelephone = true
    this.telephone.visible = true
    allumerEcran(this.telephone, true)
    this._menerPoseTelephone(1, APPEL.poseS)
  }

  // Raccrocher : l'écran éteint, le bras redescend en APPEL.poseS, puis le téléphone rangé. Il n'est plus verrouillé au
  // téléphone (lockState nul : il peut marcher ensuite ; l'état phone, sans téléphone, jouerait le Wave) ; assis, il se
  // lève devant son assise (_rise), comme en fuite.
  raccrocher() {
    this._auTelephone = false
    this.lockState = null
    if (this.state === STATES.PHONE) this.state = STATES.IDLE
    if (this.telephone) {
      allumerEcran(this.telephone, false)
      if (this._telephoneALOreille()) this._menerPoseTelephone(0, APPEL.poseS, true)
      else { this.telephone.visible = false; this._poidsTel = 0; this._meneeTel = null }
    }
    if (this.assis) {
      this.assis = false
      this._rising = { fromY: this.mesh.position.y, t: 0, k: 0 }
    }
  }

  // Lever du canapé, au fil du fondu du clip assis vers la course (CLIP_FADE), à toute cadence : le groupe descend de
  // l'assise au sol et avance de standUp, les hanches passant au-dessus des pieds. Le pas s'ajoute à la course, qui
  // part dès la première image.
  _rise(dt) {
    const r = this._rising, pos = this.mesh.position
    r.t += dt
    const k = Math.min(1, r.t / CLIP_FADE)
    pos.y = r.fromY + (this.groundY - r.fromY) * k
    if (this.standUp) {
      pos.x += this.standUp[0] * (k - r.k)
      pos.z += this.standUp[1] * (k - r.k)
    }
    r.k = k
    if (k === 1) this._rising = null
  }

  // Le clip du moment : assis (le commanditaire, jusqu'à son lever), la pose assise qui gesticule, Talk, jamais le
  // « coucou » du Wave ni la danse ; debout au téléphone, Idle (le Wave de l'état phone lèverait l'autre bras) ; un
  // invité immobile debout, dans ses états calmes, Idle (relecture de 3b.12, mesuré sur les vrais modèles : le Wave de
  // TALK lève la main 13 à 16 cm au-dessus de l'épaule, près de la tête, et dans la fête de M6 seul le téléphone du
  // commanditaire doit porter une main à une tête ; le Look de SCRATCH fait reculer les hanches de 77 à 79 cm, puis les
  // ramène d'un bond quand il boucle : l'invité quitterait sa place) ; sinon le clip de son état.
  _clipDuMoment() {
    if (this.assis) return 'Talk'
    if (this.state === STATES.PHONE && this._telephoneALOreille()) return 'Idle'
    if (this.immobile && ETATS_CALMES.includes(this.state)) return 'Idle'
    return STATE_CLIPS[this.state] || 'Idle'
  }

  // Le téléphone (src/gfx/phonePose.js) : dans la paume de la main droite d'un modèle, sous l'os RightHand ; contre
  // l'oreille droite de la tête du personnage de secours. mode : true, à l'oreille ; 'poche', caché, sans pose.
  _prendreTelephone(mode) {
    const telephone = this.telephone = creerTelephone()
    this._osTel = this.character ? osDuTelephone(this.character.model) : null
    if (this._osTel) {
      tenirTelephone(telephone, this._osTel)
    } else if (this.mesh.userData.head) {
      // Personnage de secours : l'écran vers la tête (+x du téléphone tourné vers son côté), à l'oreille droite (-x)
      telephone.position.set(-0.2, 0.13, 0.03)
      telephone.rotation.y = Math.PI / 2
      this.mesh.userData.head.add(telephone)
    } else {
      // Modèle sans main droite : près de l'oreille droite, à hauteur de tête debout
      telephone.position.set(-0.12, 1.62, 0.04)
      telephone.rotation.y = Math.PI / 2
      this.mesh.add(telephone)
    }
    const aLOreille = mode === true
    telephone.visible = aLOreille
    this._poidsTel = aLOreille ? 1 : 0
  }

  // L'accessoire nom (ACCESSOIRES) posé sur son os, l'échelle du monde compensée, ou sur le personnage de secours ; rend
  // l'objet. Un nom inconnu est une erreur qui le nomme.
  _addAccessoire(nom) {
    const def = ACCESSOIRES[nom]
    if (!def) throw new Error(`NPC : accessoire inconnu : « ${nom} »`)
    const objet = def.fabrique()
    objet.name = `accessoire:${nom}`
    objet.traverse(o => { o.castShadow = false })
    let os = null
    if (this.character) {
      this.character.model.updateWorldMatrix(true, true)
      this.character.model.traverse(o => { if (!os && o.isBone && boneKey(o.name) === def.os) os = o })
    }
    if (os) {
      const e = os.getWorldScale(new THREE.Vector3())
      objet.scale.set(1 / e.x, 1 / e.y, 1 / e.z)
      objet.position.set(def.decalage[0] / e.x, def.decalage[1] / e.y, def.decalage[2] / e.z)
      os.add(objet)
    } else {
      const pivot = def.repli.pivot && this.mesh.userData[def.repli.pivot]
      objet.position.set(def.decalage[0], def.decalage[1] + (pivot ? 0 : def.repli.hauteur ?? 0), def.decalage[2])
      ;(pivot || this.mesh).add(objet)
    }
    return objet
  }

  // Le téléphone est-il à l'oreille (visible, la pose du bras en cours) ?
  _telephoneALOreille() {
    return !!this.telephone && this.telephone.visible && this._poidsTel > 0
  }

  // Poids de la pose du bras au téléphone (0 à 1), pour les tests et le développement.
  get poidsTelephone() { return this._poidsTel }

  // La pose du téléphone menée vers vise (0 ou 1) en dureeS secondes de jeu, accélérée puis freinée (jamais d'un coup ni
  // à vitesse constante) ; arrivée à 0, le téléphone est caché si cacher. Avancée à chaque image par update, avant la
  // pose du bras ; la fuite et la mort s'en servent (relecture de 3b.5), décrocher et raccrocher aussi (3b.6). Une durée
  // nulle ou négative (un réglage mis à 0) mène au but d'un coup : sur une image sans temps, 0 / 0 rendrait le poids NaN.
  _menerPoseTelephone(vise, dureeS, cacher = false) {
    if (!(dureeS > 0)) { this._finirPoseTelephone(vise, cacher); return }
    this._meneeTel = { de: this._poidsTel, vise, dureeS, cacher, t: 0 }
  }

  _avancerPoseTelephone(dt) {
    const m = this._meneeTel
    if (!m) return
    m.t += dt
    const k = Math.min(1, m.t / m.dureeS)
    this._poidsTel = m.de + (m.vise - m.de) * k * k * (3 - 2 * k)
    if (k < 1 && this._poidsTel !== m.vise) return   // arrivée : k à 1, ou la courbe arrondie au but une image plus tôt
    this._finirPoseTelephone(m.vise, m.cacher)
  }

  // La menée finie : le poids posé à son but, le téléphone caché si la pose finit à 0 et qu'il faut le cacher.
  _finirPoseTelephone(vise, cacher) {
    this._poidsTel = vise
    this._meneeTel = null
    if (cacher && vise === 0) this.telephone.visible = false
  }

  // Le téléphone lâché (la fuite) : l'appel coupé (écran et lueur éteints), le bras quitte l'oreille au fil du fondu
  // vers la course (CLIP_FADE, comme le lever), puis le téléphone est caché ; la main redevient une zone touchée dès
  // que la pose passe sous la moitié. Hors pose (rangé, 'poche'), il reste caché.
  _lacherTelephone() {
    if (!this.telephone) return
    allumerEcran(this.telephone, false)
    if (this._telephoneALOreille()) { this._menerPoseTelephone(0, CLIP_FADE, true); return }
    this.telephone.visible = false
    this._poidsTel = 0
    this._meneeTel = null
  }

  // Crossfade vers un clip nommé (mappé via cfg.anims). Sans correspondance, ne fait rien.
  _playClip(name) {
    if (!this.character) return
    // nom direct (Sit, Dance…), sinon mapping cfg.anims, sinon 1re animation
    const acts = this.character.actions
    const action = acts[name] || acts[this.character.cfg.anims?.[name]] || this.character.firstAction
    if (!action || this._clip === action) return
    if (this._clip) this._clip.fadeOut(CLIP_FADE)
    action.reset().fadeIn(CLIP_FADE).play()
    // La phase : le clip de toute la soirée (la danse verrouillée, la pose assise, l'Idle d'un invité immobile debout)
    // part à cette fraction de sa durée (l'Idle reconnu à son action : le constructeur le demande sous le nom 'idle')
    const deLaSoiree = (name === 'Talk' && this.assis) || (this.lockState && name === STATE_CLIPS[this.lockState]) ||
      (this.immobile && !this.assis && action === acts.Idle)
    if (this.phase && deLaSoiree) action.time = this.phase * action.getClip().duration
    this._clip = action
  }

  _changeState() {
    this.stateTimer    = 0
    // Mené par une routine (après une réaction ou une alerte) : immobile, sans tirage ; la routine le reprend à l'image
    // suivante
    if (this.routine) { this.state = STATES.IDLE; return }
    this.stateInterval = this._pickInterval()
    // Cible verrouillée sur un comportement (ex: toujours au téléphone)
    if (this.lockState) { this.state = this.lockState; return }
    const r = Math.random()
    // Immobile (un invité de la fête qui ne danse pas) : les états calmes de la règle d'en dessous, dans ses proportions
    // (IDLE 0,18, SCRATCH 0,14, TALK 0,14, ramenés à 0,4, 0,3 et 0,3), sans la marche ni le téléphone (le seul de la
    // salle est celui du commanditaire)
    if (this.immobile) {
      this.state = r < 0.4 ? STATES.IDLE : r < 0.7 ? STATES.SCRATCH : STATES.TALK
      return
    }
    if (this.partyMode && this.isCivilian) {
      // À la fête : on danse, on discute, on bouge peu
      if (r < 0.55)      this.state = STATES.DANCE
      else if (r < 0.72) this.state = STATES.TALK
      else if (r < 0.85) this.state = STATES.IDLE
      else               this.state = STATES.WALK
    } else if (this.isGuard) {
      this.state = r < 0.55 ? STATES.WALK : STATES.IDLE
    } else {
      if (r < 0.40)      this.state = STATES.WALK
      else if (r < 0.58) this.state = STATES.IDLE
      else if (r < 0.72) this.state = STATES.SCRATCH
      else if (r < 0.86) this.state = STATES.PHONE
      else               this.state = STATES.TALK
    }
    if (this.state === STATES.WALK) {
      this.walkDir = new THREE.Vector3(Math.random() - 0.5, 0, Math.random() - 0.5).normalize()
    }
  }

  // Fuit dans la direction opposée au tir
  flee(shotPos) {
    if (this.onVehicle) return   // une cible en voiture ne fuit pas à pied
    this._commencerFuite()
    this.cibleFuite = null

    if (this.fleeSideways) {
      // Appartement : on court vers la sortie latérale la plus proche (±X)
      const dirX = this.mesh.position.x >= 0 ? 1 : -1
      this.fleeDir.set(dirX, 0, 0)
      return
    }

    this.fleeDir = new THREE.Vector3()
      .subVectors(this.mesh.position, shotPos)
      .setY(0)
      .normalize()
    // Si trop proche retourne sur lui-même → fuit dans direction aléatoire
    if (this.fleeDir.length() < 0.01) {
      this.fleeDir.set(Math.random() - 0.5, 0, Math.random() - 0.5).normalize()
    }
  }

  // Fuit vers le point [x, z] (spec du lot 3, §2 f ; fuirVersLaSortie, main.js) : une sortie ou un abri de la mission, au
  // bout de la réaction d'une cible (src/campaign/alarm.js). Tout d'une fuite (_commencerFuite : état, routine suspendue,
  // téléphone lâché, lever du canapé), le verrou d'état levé (lockState : le commanditaire au téléphone), à vitesseMS
  // (vitesseFuite ; sans elle, celle d'avant, speed × 8 ; tâche 3b.10 du lot 3). En ligne droite, le cap repris vers le
  // point à chaque image (_move), sans détour (chaque carte garantit ce chemin libre : cheminsLibres, src/maps/
  // controle.js) ; elle s'arrête au point.
  fuirVers([x, z], vitesseMS) {
    if (this.onVehicle) return
    this._commencerFuite()
    this.lockState = null
    this.cibleFuite = [x, z]
    if (vitesseMS != null) this.vitesseFuite = vitesseMS
    this._capVersLaCible()
    COUREURS.add(this)
  }

  // Part en marchant vers le point [x, z] (tâche 3b.14 : le commanditaire de M6, son appel de 90 s fini, vers la porte ;
  // raccrocherEtPartir de src/campaign/party.js) : la routine allerVers (src/campaign/routines.js), droit vers le point à
  // vitesseMS, puis l'arrêt ; le verrou d'état levé (lockState : le commanditaire au téléphone). Encore au téléphone, la
  // routine le fait raccrocher (l'accroche) ; assis, il se lève d'abord devant son assise. Il entre parmi les coureurs
  // (COUREURS) : les invités calmes font un pas de côté (_laisserPasser), les fuyards s'écartent (_cederLePassage) ; il
  // en sort à l'arrivée (_course rend null). L'atteindre fait échouer la mission (src/campaign/escape.js).
  partirVers([x, z], vitesseMS) {
    if (this.onVehicle) return
    this.lockState = null
    this.routine = allerVers({ point: [x, z], vitesseMS })
    this.routineType = 'depart'
    COUREURS.add(this)
  }

  // Au téléphone (décroché, ou né le téléphone à l'oreille), tant qu'il n'a pas raccroché : raccrocherEtPartir le lit.
  get auTelephone() { return this._auTelephone }

  // Ce que fait toute fuite : l'état, la routine suspendue (tâche 3b.6), le téléphone lâché, et le personnage assis qui
  // se lève : il quitte la pose assise (clip de course, update) et le canapé (_rise) (spec du lot 2, §3.7 ; avant, il
  // glissait assis, 20 cm au-dessus du parquet). À l'entrée en fuite seulement (pas s'il fuyait déjà), 'fuite' rejoint
  // ses événements, que la boucle prend : la panique coupe la musique de la fête (main.js ; tâche 3b.15).
  _commencerFuite() {
    if (this.state !== STATES.FLEE) this.evenements.push('fuite')
    this.state      = STATES.FLEE
    this.stateTimer = 0
    this._suiteReaction = null   // la réaction en cours ne finira pas : sa suite n'a plus lieu
    this._pasDeCote = null       // écarté d'une course, il fuit d'où il est
    this.suspendreRoutine()
    this._lacherTelephone()
    if (this.assis) {
      this.assis = false
      this._rising = { fromY: this.mesh.position.y, t: 0, k: 0 }
    }
  }

  // Sa course, s'il court droit vers un point sans contourner personne (fuirVers : la fuite d'une cible vers une issue ;
  // 3b.14 y ajoute le départ en marchant, partirVers) : { x, z (d'où elle part : où il se tient ; s'il se lève d'un
  // canapé, le point où il sera debout, _rise : il y glisse en CLIP_FADE, plus vite qu'on ne s'écarte), ux, uz (son
  // cap) } ; null dès qu'elle est finie (abattu, repassé par une fuite loin d'un tir, flee, ou hors de la scène : une
  // scène vidée sans libérer ses PNJ).
  _course() {
    const depart = this.state !== STATES.FLEE && this.routine?.type === 'depart' && this.routine.phase === 'marche'
    const but = this.state === STATES.FLEE ? this.cibleFuite : depart ? this.routine.point : null
    if (!this.alive || !but || !this.mesh.parent) return null
    const p = this.mesh.position, r = this._rising, s = r && this.standUp
    const x = p.x + (s ? s[0] * (1 - r.k) : 0), z = p.z + (s ? s[1] * (1 - r.k) : 0)
    if (!depart) return { x, z, ux: this.fleeDir.x, uz: this.fleeDir.z }
    // Le départ en marchant (tâche 3b.14) : son cap, du point où il se tient (debout) vers le point où il va
    const d = Math.hypot(but[0] - x, but[1] - z)
    if (d < 1e-9) return null
    return { x, z, ux: (but[0] - x) / d, uz: (but[1] - z) / d }
  }

  // Le corps du PNJ au sol, [x, z] dans le monde : ses hanches (l'os Hips du modèle), sinon son ancre (mesh.position).
  // Les deux diffèrent : mesuré sur les modèles de la fête de M6, le clip de danse avance les hanches de 1 m en 5 s, les
  // garde jusqu'à 1,1 m devant l'ancre, puis les y ramène d'un coup à chaque boucle (21,4 s) ; les clips de repos, de
  // marche et de course, de 4 cm au plus.
  corps() {
    if (this._hanches === undefined) {
      this._hanches = null
      if (this.character) this.character.model.traverse(o => { if (!this._hanches && o.isBone && boneKey(o.name) === 'Hips') this._hanches = o })
    }
    if (!this._hanches) return [this.mesh.position.x, this.mesh.position.z]
    this._hanches.updateWorldMatrix(true, false)
    const m = this._hanches.matrixWorld.elements
    return [m[12], m[14]]
  }

  // Le pas de côté (seconde relecture de la tâche 3b.13 du lot 3) : un PNJ calme (ni en fuite, ni cible, ni assis, ni
  // mené par une routine) laisse passer qui court droit vers un point (COUREURS), quand le coup ne l'a pas fait fuir (la
  // balle perdue : la cible de M6 court alors à travers une foule qui danse toujours). Son empreinte va de son ancre à
  // son corps (corps : ses hanches), tels qu'ils seraient à sa place : la danse porte le corps jusqu'à 1,1 m de l'ancre,
  // puis l'y ramène d'un coup en bouclant. Si l'un ou l'autre est dans le couloir d'une course (PASSAGE, src/shot/
  // tuning.js), il glisse à angle droit de la course jusqu'à ce que toute l'empreinte en soit sortie, du côté du milieu
  // de l'empreinte (le pas le plus court), sinon de l'autre (un mur ou une autre course de ce côté : il traverse devant le
  // coureur encore loin) ; ni l'un ni l'autre, il reste où il est. Le coureur passé (ou abattu, arrivé, libéré), il
  // revient à sa place. Il ne se tourne pas et ne change ni d'état ni de clip : un danseur s'écarte en dansant, un PNJ
  // accroupi par un impact, accroupi ; un PNJ qui marche dévie, puis reprend sa ligne. Le pas est amorti (accéléré puis
  // freiné, PASSAGE.pasS) ; tant qu'il est dans le couloir, il garde son côté (sur la ligne même, il changerait d'une
  // image à l'autre) et son pas ne raccourcit pas (le corps ramené à l'ancre par la boucle, la danse l'en reportera
  // aussi loin). Les autres PNJ vivants de la scène (troisième relecture : le pas poussait un danseur dans son voisin) :
  // le pas ne mène pas son empreinte à moins de PASSAGE.voisinM de la leur (de leur ancre à leurs hanches), ni plus près
  // que la danse seule ne les met, tous deux à leur place ; il s'arrête avant, et s'il laisse ainsi plus de PASSAGE.retenueM de
  // l'empreinte dans le couloir, il passe de l'autre côté ; serré contre un autre que la danse rapproche, il recule sans
  // amorti. Jamais plus vite que PASSAGE.pasMaxMS (quatrième relecture : à 3 m/s, les pieds d'un danseur patinaient).
  // Aucun tirage.
  _laisserPasser(dt) {
    let e = this._pasDeCote
    if (this.state === STATES.FLEE || this.isTarget || this.assis || this.routine) { this._pasDeCote = null; return }
    const pos = this.mesh.position
    // Son ancre et son corps tels qu'ils seraient à sa place : ceux du moment, moins le pas déjà fait
    const ex = e ? e.x : 0, ez = e ? e.z : 0
    const ax = pos.x - ex, az = pos.z - ez
    const [bx, bz] = this.corps()
    const hx = bx - ex, hz = bz - ez
    const m = couloirAutour(hx, hz, this) || couloirAutour(ax, az, this)
    let cx = 0, cz = 0   // le pas voulu, depuis sa place
    let serre = false
    if (m) {
      if (!e) e = this._pasDeCote = { x: 0, z: 0, vx: 0, vz: 0, cote: 0, d: 0 }
      // Son empreinte en travers de la course, de l'ancre au corps (la danse porte l'un loin de l'autre, puis l'y ramène)
      const la = (az - m.z) * m.ux - (ax - m.x) * m.uz, lh = (hz - m.z) * m.ux - (hx - m.x) * m.uz
      const bas = Math.min(la, lh), haut = Math.max(la, lh)
      const cote = e.cote || (bas + haut >= 0 ? 1 : -1)
      cx = e.x; cz = e.z
      // Les empreintes des autres PNJ vivants de la scène, hors des coureurs, et l'écart de la sienne à la plus proche,
      // décalée de (x ; z) depuis sa place
      // (et à leur place, moins leur propre pas de côté)
      const autres = [], places = []
      for (const n of PNJS) {
        if (n === this || !n.alive || COUREURS.has(n) || n.mesh.parent !== this.mesh.parent) continue
        const [qx, qz] = n.corps(), p = n._pasDeCote, px = p ? p.x : 0, pz = p ? p.z : 0
        autres.push([n.mesh.position.x, n.mesh.position.z, qx, qz])
        places.push([n.mesh.position.x - px, n.mesh.position.z - pz, qx - px, qz - pz])
      }
      const ecart = (x, z, liste = autres) => liste.reduce((p, [px, pz, qx, qz]) =>
        Math.min(p, ecartDesSegments(ax + x, az + z, hx + x, hz + z, px, pz, qx, qz)), Infinity)
      // Le pas ne le mène pas à moins de PASSAGE.voisinM d'un autre, ni plus près de lui que la danse seule, tous deux à
      // leur place (s'ils y sont plus près l'un de l'autre) : le pas suit ce que la danse fait des deux corps, image par
      // image ; l'autre déjà écarté de la même course, lui à côté de lui garde leur écart du calme (cinquième relecture :
      // l'écart pris jusqu'à l'autre déjà écarté remontait le seuil à voisinM, et deux invités à 0,40 m l'un derrière
      // l'autre ne pouvaient s'écarter côte à côte ; le second faisait demi-tour d'un coup à travers la ligne)
      const calme = ecart(0, 0, places)
      const seuil = Math.min(PASSAGE.voisinM, calme) - 1e-6
      // Le pas le plus long de ce côté (s), de sa place à d (celui qui sortirait toute l'empreinte du couloir, m), qui le
      // tient ainsi à l'écart des autres
      const pasLibre = (s, d) => {
        const en = k => ecart(-m.uz * s * k, m.ux * s * k) >= seuil
        let k0 = 0, k1 = s * d
        if (en(k1)) return k1
        for (let i = 0; i < 12; i++) { const k = (k0 + k1) / 2; if (en(k)) k0 = k; else k1 = k }
        return k0
      }
      let repli = null   // le pas que lui laissent les autres PNJ, faute de mieux
      for (const s of [cote, -cote]) {
        // Le long de la normale (-uz ; ux), jusqu'à ce que toute l'empreinte soit hors du couloir, de ce côté ; jamais
        // moins que le pas déjà voulu de ce côté (le corps ramené à l'ancre, la danse l'en reportera aussi loin)
        let d = s > 0 ? PASSAGE.demiLargeurM - bas : -PASSAGE.demiLargeurM - haut
        if (s === e.cote) d = s * Math.max(s * d, s * e.d)
        const x = -m.uz * d, z = m.ux * d
        if (blocked(ax + x, az + z) || blocked(hx + x, hz + z) || couloirAutour(ax + x, az + z, this, m.c) ||
          couloirAutour(hx + x, hz + z, this, m.c)) continue
        // Un autre PNJ de ce côté : le pas s'arrête avant lui ; il lui suffit s'il laisse au plus PASSAGE.retenueM de
        // l'empreinte dans le couloir (le coureur passe encore à l'écart), sinon il essaie l'autre côté ; les deux trop
        // courts, il fait le plus long des deux
        const k = pasLibre(s, d)
        if (k < s * d - PASSAGE.retenueM) { if (!repli || k > repli.k) repli = { s, k }; continue }
        repli = null
        e.cote = s; e.d = s * k; cx = -m.uz * e.d; cz = m.ux * e.d
        break
      }
      if (repli) { e.cote = repli.s; e.d = repli.s * repli.k; cx = -m.uz * e.d; cz = m.ux * e.d }
      // Déjà trop près d'un autre (la danse les rapproche) : il recule vers ce pas sans attendre l'amorti
      serre = ecart(e.x, e.z) < seuil
    } else if (!e) return
    else { e.cote = 0; e.d = 0 }
    // Amorti critique vers le pas voulu (un ressort sans rebond, stable à toute cadence) ; serré contre un autre, droit
    // vers lui
    const w = 2 / PASSAGE.pasS, k = w * dt, f = 1 / (1 + k + 0.48 * k * k + 0.235 * k * k * k)
    const dx = e.x - cx, dz = e.z - cz
    const tx = (e.vx + w * dx) * dt, tz = (e.vz + w * dz) * dt
    e.vx = (e.vx - w * tx) * f; e.vz = (e.vz - w * tz) * f
    let nx = serre ? cx : cx + (dx + tx) * f, nz = serre ? cz : cz + (dz + tz) * f
    if (serre) { e.vx = 0; e.vz = 0 }
    // Jamais plus vite que PASSAGE.pasMaxMS : un pas de danse qui glisse plus vite, les pieds patinent
    const pas = Math.hypot(nx - e.x, nz - e.z), max = PASSAGE.pasMaxMS * dt
    if (pas > max) {
      nx = e.x + (nx - e.x) * max / pas; nz = e.z + (nz - e.z) * max / pas
      e.vx = (nx - e.x) / dt; e.vz = (nz - e.z) / dt
    }
    // Revenu : à sa place au millimètre, presque arrêté, il y est posé
    if (!m && Math.hypot(nx, nz) < 1e-3 && Math.hypot(e.vx, e.vz) < 1e-2) { nx = 0; nz = 0; this._pasDeCote = null }
    pos.x += nx - e.x; pos.z += nz - e.z
    e.x = nx; e.z = nz
  }

  // Le passage (relecture de la tâche 3b.13 du lot 3) : un PNJ qui fuit loin d'un tir (flee) ne coupe pas la course d'un
  // PNJ qui court vers un point (COUREURS : la cible qui fuit vers une issue, en ligne droite, qui ne contourne personne).
  // Si son pas de spd (m) le mettait dans le couloir de cette course (PASSAGE, src/shot/tuning.js : à moins de
  // demiLargeurM de la ligne du coureur, de derriereM derrière lui à devantM devant), il prend le premier cap libre
  // d'ECARTS, du côté où il est : à angle droit de la course, de biais, ou le long d'elle en s'éloignant du coureur ;
  // aucun de libre, il attend cette image. Le cap pris, il le garde (_ecarte) tant qu'il reste dans le couloir, que ce cap
  // ne le rapproche ni de la ligne ni du coureur et qu'il est libre : sans cela, serré entre un mur et la course, il
  // changerait de cap d'une image à l'autre. Rend le pas à faire (spd, ou 0) ; fleeDir est le cap. dedans : il est déjà
  // dans un obstacle (le lever d'un canapé), qu'il quitte sans regarder devant lui, comme au quart de tour de _move.
  // Aucun tirage.
  _cederLePassage(spd, dedans) {
    const pos = this.mesh.position, d = this.fleeDir
    const libre = (x, z) => dedans || !blocked(pos.x + x * spd * 4, pos.z + z * spd * 4)
    // Son prochain pas : s'il entre dans le couloir d'une course, a le long de la ligne (devant le coureur si positif)
    const m = couloirAutour(pos.x + d.x * spd, pos.z + d.z * spd, this)
    if (!m) { this._ecarte = null; return spd }
    const c = m.c, ux = m.ux, uz = m.uz
    // Le côté : celui où il est, vu du coureur tel qu'il est (encore assis, il arrive de son canapé)
    const t = c.mesh.position
    const cote = (pos.z - t.z) * ux - (pos.x - t.x) * uz >= 0 ? 1 : -1
    const sens = m.a >= 0 ? 1 : -1
    // Son cap dans le même repère : le long (en s'éloignant du coureur si positif), en travers (vers son côté si positif)
    const l = (d.x * ux + d.z * uz) * sens, e = (d.z * ux - d.x * uz) * cote
    if (this._ecarte === c && e >= Math.max(0, -l) - 1e-9 && libre(d.x, d.z)) return spd
    this._ecarte = c
    for (const [el, ee] of ECARTS) {
      const x = el * sens * ux - ee * cote * uz, z = el * sens * uz + ee * cote * ux
      if (libre(x, z)) { d.set(x, 0, z); return spd }
    }
    return 0
  }

  // Cap de la fuite vers cibleFuite ; rend la distance qui reste (m).
  _capVersLaCible() {
    const pos = this.mesh.position
    const dx = this.cibleFuite[0] - pos.x, dz = this.cibleFuite[1] - pos.z
    const d = Math.hypot(dx, dz)
    if (d > 1e-6) this.fleeDir.set(dx / d, 0, dz / d)
    return d
  }

  // Réagit à ce qui se passe en pos : figé, accroupi (clip Crouch), tourné vers pos, dureeS s de jeu ; puis le retour au
  // calme, ou, avec puis, puis(npc) appelée une fois à la place (la seconde chance des frères de M2 : accroupis 2,5 s,
  // puis la course vers la ruelle ; tâche 3b.10 du lot 3). Une réaction à suite remplace la réaction en cours ; une
  // réaction sans suite ne remplace pas une réaction à suite : le PNJ se tourne seulement vers pos. Fuir l'emporte.
  // Assis, il garde le cap de sa place (tâche 3b.13 : tourné vers le tireur, ses jambes entreraient dans le canapé ; il
  // se tourne en se levant, vers sa fuite).
  react(shotPos, { dureeS = REACT_S, puis = null } = {}) {
    if (this.state === STATES.FLEE) return  // fuir > réagir
    const dir = new THREE.Vector3().subVectors(shotPos, this.mesh.position).setY(0)
    if (dir.length() > 0.01 && !this.assis) {
      this.mesh.rotation.y = Math.atan2(dir.x, dir.z)
    }
    if (!puis && this.state === STATES.REACT && this._suiteReaction) return
    this.state      = STATES.REACT
    this.stateTimer = 0
    this._dureeReaction = dureeS
    this._suiteReaction = puis
  }

  // La réaction finie : sa suite, une fois, s'il y en a une ; sinon (ou si la suite le laisse figé) le retour au calme.
  _finirReaction() {
    const suite = this._suiteReaction
    this._suiteReaction = null
    this._dureeReaction = REACT_S
    if (suite) suite(this)
    if (this.state === STATES.REACT) this._changeState()
  }

  alertReact(camPos) {
    this.state      = STATES.ALERT
    this.stateTimer = 0
    this._suiteReaction = null
    const dir = new THREE.Vector3().subVectors(camPos, this.mesh.position).setY(0)
    if (dir.length() > 0.01) {
      this.mesh.rotation.y = Math.atan2(dir.x, dir.z)
    }
  }

  _animate() {
    const { legL, legR, armL, armR, head, handL, handR } = this.mesh.userData
    const t = this.animT

    const reset = () => {
      legL.rotation.x = 0; legR.rotation.x = 0
      armL.rotation.x = 0; armR.rotation.x = 0
      armL.rotation.z = 0; armR.rotation.z = 0
      head.rotation.x = 0; head.rotation.y = 0; head.rotation.z = 0
    }

    if (this.state === STATES.WALK) {
      const s = Math.sin(t * 6) * 0.45
      legL.rotation.x =  s; legR.rotation.x = -s
      armL.rotation.x = -s * 0.5; armR.rotation.x = s * 0.5
      head.rotation.y = Math.sin(t * 2) * 0.05

    } else if (this.state === STATES.FLEE) {
      // Course paniquée — mouvement amplifié + tête regardant derrière
      const s = Math.sin(t * 9) * 0.7
      legL.rotation.x =  s; legR.rotation.x = -s
      armL.rotation.x = -s * 0.8; armR.rotation.x = s * 0.8
      head.rotation.x = -0.2
      head.rotation.y = Math.sin(t * 3) * 0.3 + 0.5  // regarde derrière

    } else if (this.state === STATES.REACT) {
      reset()
      // Se baisse, couvre la tête
      legL.rotation.x = -0.35; legR.rotation.x = -0.35
      armL.rotation.x = -1.6; armR.rotation.x = -1.6
      armL.rotation.z = 0.3;  armR.rotation.z = -0.3
      head.rotation.x = 0.3
      head.rotation.z = Math.sin(t * 8) * 0.08  // légère panique

    } else if (this.state === STATES.ALERT) {
      reset()
      head.rotation.y = Math.sin(t * 1.8) * 0.7
      armR.rotation.x = -0.9
      armR.rotation.z = -0.5

    } else if (this.state === STATES.SCRATCH) {
      reset()
      armR.rotation.x = -1.2 + Math.sin(t * 8) * 0.12
      armR.rotation.z = 0.4
      head.rotation.z = Math.sin(t * 3) * 0.06

    } else if (this.state === STATES.PHONE) {
      reset()
      armR.rotation.x = -1.1
      armR.rotation.z = 0.3
      head.rotation.x = -0.2
      head.rotation.y = Math.sin(t * 0.8) * 0.08

    } else if (this.state === STATES.TALK) {
      reset()
      armL.rotation.x = -0.3 + Math.sin(t * 3) * 0.2
      armL.rotation.z = -0.35
      head.rotation.y = Math.sin(t * 1.5) * 0.18

    } else if (this.state === STATES.DANCE) {
      reset()
      armL.rotation.x = -2.4 + Math.sin(t * 5) * 0.5
      armR.rotation.x = -2.4 + Math.sin(t * 5 + Math.PI) * 0.5
      head.rotation.z = Math.sin(t * 5) * 0.12

    } else {
      reset()
    }
  }

  _move(dt) {
    const pos = this.mesh.position

    if (this.state === STATES.FLEE) {
      // Fuite vers un point (fuirVers) : en ligne droite, le cap repris à chaque image, sans le détour d'en dessous (la
      // carte garantit le chemin libre : règle « Lignes droites » du lot 3) ; arrivée, elle s'y arrête
      if (this.cibleFuite) {
        const reste = this._capVersLaCible()
        const pas = Math.min(reste, (this.vitesseFuite ?? this.speed * 8) * dt)
        pos.x += this.fleeDir.x * pas
        pos.z += this.fleeDir.z * pas
        // Arrivé, il s'y arrête : sa course est finie, plus personne ne s'en écarte
        if (pas === reste) { pos.x = this.cibleFuite[0]; pos.z = this.cibleFuite[1]; COUREURS.delete(this) }
        this.mesh.rotation.y = Math.atan2(this.fleeDir.x, this.fleeDir.z)
        return
      }
      // Vitesse de fuite très élevée : sort du champ de vision rapidement (celle de la mission, allure.fuite, s'il y
      // en a une : vitesseFuite)
      const spd = (this.vitesseFuite ?? this.speed * 8.0) * dt
      // Contourne les bâtiments : si le chemin est bloqué, dévie à 90° ; le premier cap libre, du quart de tour d'avant, de
      // l'autre quart ou du demi-tour (relecture de 3b.13 : un cap de biais, celui d'un PNJ qui s'est écarté d'une course,
      // longe un mur en s'en approchant ; le quart de tour d'avant le tournait alors vers le mur, où il entrait) ; aucun de
      // libre, le quart de tour d'avant
      const wasInside = blocked(pos.x, pos.z)
      const devant = (x, z) => blocked(pos.x + x * spd * 4, pos.z + z * spd * 4)
      if (!wasInside && devant(this.fleeDir.x, this.fleeDir.z)) {
        const fx = this.fleeDir.x, fz = this.fleeDir.z
        const caps = [[-fz, fx], [fz, -fx], [-fx, -fz]]
        const [x, z] = caps.find(([cx, cz]) => !devant(cx, cz)) ?? caps[0]
        this.fleeDir.set(x, 0, z)
      }
      // Il laisse passer qui court vers un point (la cible vers une issue) : il ne coupe pas sa course
      const pas = this._cederLePassage(spd, wasInside)
      pos.x += this.fleeDir.x * pas
      pos.z += this.fleeDir.z * pas
      this.mesh.rotation.y = Math.atan2(this.fleeDir.x, this.fleeDir.z)

      // Animation sprint — jambes et bras très rapides
      const t = this.animT * 14
      if (this.mesh.userData.legL) {
        this.mesh.userData.legL.rotation.x = Math.sin(t) * 1.0
        this.mesh.userData.legR.rotation.x = Math.sin(t + Math.PI) * 1.0
        this.mesh.userData.armL.rotation.x = Math.sin(t + Math.PI) * 0.9
        this.mesh.userData.armR.rotation.x = Math.sin(t) * 0.9
        // Tête regarde en arrière (vers celui qui tire)
        if (this.mesh.userData.head) {
          this.mesh.userData.head.rotation.y = Math.PI
        }
      }
      return
    }

    if (this.state !== STATES.WALK) return

    const spd = this.speed * dt
    const nx = pos.x + this.walkDir.x * spd
    const nz = pos.z + this.walkDir.z * spd

    if (nx < this.bounds.minX || nx > this.bounds.maxX) this.walkDir.x *= -1
    if (nz < this.bounds.minZ || nz > this.bounds.maxZ) this.walkDir.z *= -1

    // Collision bâtiments/obstacles : fait demi-tour sur l'axe bloqué
    // (si déjà à l'intérieur — spawn malchanceux — on laisse sortir)
    if (!blocked(pos.x, pos.z)) {
      if (blocked(pos.x + this.walkDir.x * spd * 3, pos.z)) this.walkDir.x *= -1
      if (blocked(pos.x, pos.z + this.walkDir.z * spd * 3)) this.walkDir.z *= -1
    }

    pos.x += this.walkDir.x * spd
    pos.z += this.walkDir.z * spd

    if (this.walkDir.length() > 0) {
      this.mesh.rotation.y = Math.atan2(this.walkDir.x, this.walkDir.z)
    }
  }

  // Boîte grossière du corps debout : préfiltre du tir (npcHit, src/shot/hitzones.js, qui l'élargit), foule du PvP.
  getBounds() {
    const wp = new THREE.Vector3()
    this.mesh.getWorldPosition(wp)
    return {
      // Centre au milieu du corps (y+1 = torse)
      center: new THREE.Vector3(wp.x, wp.y + 1.0, wp.z),
      // Boîte généreuse : 0.8×2.0×0.8 — visible même vue de dessus
      size:   new THREE.Vector3(0.80, 2.0, 0.80),
    }
  }

  // Zones touchées sur la pose du moment (spec du lot 2, §3.4) : tête, torse et membres, calés sur les os du modèle,
  // ou sur les groupes articulés du modèle procédural faute de modèle. Pendant la pose du téléphone (son poids au-delà
  // de la moitié), la main qui le tient n'est pas une zone : la balle la traverse et touche la tête (spec du lot 3,
  // décision 16).
  hitZones() {
    if (!this.character) return zonesFromProcedural(this.mesh)
    return zonesFromSkeleton(this.character.model, { sansMainDroite: this._telephoneALOreille() && this._poidsTel > 0.5 })
  }

  isStill() {
    return ![STATES.WALK, STATES.FLEE].includes(this.state)
  }

  // Ombre selon le mode (npcCastsShadow) : seuls les maillages qui en projetaient une à la création (corps du modèle,
  // membres du modèle procédural) sont concernés, jamais les marqueurs ni les yeux.
  applyShadows(mode) {
    const on = npcCastsShadow(mode, this.shadowRole)
    for (const m of this._shadowCasters) m.castShadow = on
  }

  // Retire le PNJ de la scène et libère ce qu'il possède (spec du lot 1 §4.2) : son clone (un squelette par maillage
  // animé, donc une texture d'os chacun), ses matériaux teintés, ses marqueurs, le téléphone du commanditaire, ou tout
  // le modèle procédural. Rien du modèle GLB : géométries, textures et matériaux non teintés sont marqués partagés au
  // chargement (characters.js). Le mixer est arrêté et oublie le clone. Idempotent ; un PNJ libéré ne revient jamais
  // dans la scène (gfx/dispose.js).
  dispose() {
    if (this.disposed) return
    this.disposed = true
    COUREURS.delete(this)
    PNJS.delete(this)
    if (this.mixer) {
      this.mixer.stopAllAction()
      this.mixer.uncacheRoot(this.character.model)
    }
    disposeObject(this.mesh)
  }

  die() {
    this.alive = false
    // Tué pendant qu'il se lève (commanditaire de M6) : update ne mène plus le lever d'un corps, il l'achève d'un coup,
    // les pieds au sol et devant l'assise ; sinon le corps restait jusqu'à 20 cm au-dessus du parquet (relecture de T7).
    if (this._rising) this._rise(CLIP_FADE)
    // Modèle .glb : joue l'animation de mort (bien plus stylé qu'une bascule)
    const deathAct = this.character && this.character.actions['Death']
    if (deathAct) {
      if (this._clip) this._clip.fadeOut(0.12)
      deathAct.reset()
      deathAct.setLoop(THREE.LoopOnce)
      deathAct.clampWhenFinished = true
      deathAct.fadeIn(0.08).play()
      this._clip = deathAct
      this.deathTimer = 3.5   // temps laissé au clip pour se jouer (update le gère)
    } else {
      this.mesh.rotation.x = Math.PI / 2
      this.mesh.position.y = this.groundY + 0.2   // couché sur le sol de la carte
    }
    if (this.mesh.userData.marker) this.mesh.userData.marker.visible = false
    if (this.mesh.userData.ring)   this.mesh.userData.ring.visible = false
    // Le téléphone (relecture de 3b.5) : l'appel coupé, écran et lueur éteints (la main quitte la joue : la lueur
    // flotterait en bulle autour du téléphone) ; le bras quitte l'oreille pour le clip de mort en POSE_MORT_S, par-dessus
    // lui (update), et le téléphone reste dans la main
    if (this.telephone) {
      allumerEcran(this.telephone, false)
      if (this._telephoneALOreille()) this._menerPoseTelephone(0, POSE_MORT_S)
    }
    // Le corps part au bout de 8 s de jeu (update), libéré ; gardé (garderCorps), il reste jusqu'au démontage
    this.removeIn = this.corpsGarde ? Infinity : BODY_TIME
  }

  // Le corps de ce PNJ, abattu ou à venir, reste jusqu'au démontage de la mission (NPC.dispose, unmountLevel) : fin
  // différée de la mission (spec du lot 3, §2 c, contrat avec le lot 4 : « retrait des corps suspendu dès la première
  // mort »), et la kill-cam du lot 4.
  garderCorps() {
    this.corpsGarde = true
    if (!this.alive) this.removeIn = Infinity
  }
}
