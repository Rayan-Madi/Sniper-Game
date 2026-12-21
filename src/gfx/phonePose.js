import * as THREE from 'three'
import { boneKey } from '../shot/hitzones.js'

// Le téléphone à l'oreille droite (spec du lot 3, §2 « 3b », choix « Téléphone à l'oreille » : pose procédurale des os
// du bras droit après mixer.update, objet sur la main droite ; plan du sous-lot 3b, tâche 3b.5). Partagé par le
// commanditaire de M6, Markov (M1, routine d'appel de 3b.6) et Mira (M3, 3c). Aucun des 20 clips des sept modèles n'a de
// pose au téléphone : le bras droit est posé à chaque image, après le clip, os par os (bras, avant-bras, main), et le
// téléphone tenu dans la paume. Module three seulement : ni DOM ni scène du jeu.
//
// Repères (mesurés sur les sept modèles Mixamo du dépôt) :
// - la tête (os Head) : x vers la gauche du personnage, y vers son sommet, z vers le visage (tests/shot/glb-bones.test.js) ;
// - le buste (os Spine2) : celui du personnage, penché avec lui (assis, il se penche en avant) ;
// - la main droite (os RightHand) : ses doigts vers l'os du majeur (RightHandMiddle1, presque +Y), sa paume vers +Z (les
//   doigts s'y replient dans chaque clip), le pouce vers +X.
//
// Réglés sur des images des sept modèles, debout (Idle) et assis (Talk) : le poignet sous l'oreille, à la mâchoire, et la
// main qui remonte le long de la joue jusqu'à couvrir l'oreille, la paume contre elle ; le coude vers le bas et l'avant.
// Le poignet à l'oreille même (la place que le plan proposait) laissait la main au-dessus de la tête, doigts écartés, et
// le coude à hauteur d'épaule.

// Le poignet droit, dans le repère de la tête (m) : à droite (-x), un peu sous l'os Head (la mâchoire), devant.
export const MAIN_A_L_OREILLE = [-0.09, -0.07, 0.10]
// Les doigts, dans le repère de la tête : vers le haut, un peu vers l'arrière (de la mâchoire vers l'oreille et la tempe).
export const DOIGTS_VERS = [0, 1, -0.55]
// Le coude, dans le repère du buste : vers le bas, un peu en dehors (à droite) et devant.
export const COUDE = [-0.2, -1, 0.6]
// Le téléphone : sa coque (m), sa place dans la main (le long des doigts, puis vers la paume, m), les couleurs de l'écran
// allumé et éteint.
export const TELEPHONE = { taille: [0.05, 0.11, 0.012], leLongDesDoigts: 0.08, versLaPaume: 0.02,
  ecranAllume: 0x9fd0ff, ecranEteint: 0x0b0f14, coque: 0x0a0a0a }
// La lueur de l'écran sur la joue : un disque additif (rayon, m), plus clair au centre et éteint au bord, de la couleur
// d'un écran (intensité au centre, de 0 à 1, que multiplie l'opacité) ; au rendu, il fait face à la caméra et avance vers
// elle de avanceM depuis l'écran, pour que la joue, plus près de la caméra, ne le cache pas tout entier.
// Ses anneaux ([rayon relatif, intensité]) : la lueur perçue décroît en courbe douce (1 - smoothstep du rayon), donc,
// l'écran affichant en sRGB, l'intensité en lumière linéaire suit cette courbe à la puissance 2,2. Une décroissance
// linéaire jusqu'au bord (0,22 à 60 % du rayon, 0,11 à 80 %) remontait en sRGB et dessinait sur le fond sombre, au-delà
// de la joue, le rond bleuté du disque (relecture de 3b.5) ; le centre éclaire la joue comme avant.
const lueurPercue = r => 1 - r * r * (3 - 2 * r)
export const HALO = { rayonM: 0.08, couleur: 0x6fa8ff, opacite: 0.35, avanceM: 0.04,
  anneaux: [0, 0.2, 0.4, 0.6, 0.8, 1].map(r => [r, lueurPercue(r) ** 2.2]), cotes: 20 }

// Le nom de la main droite parmi des noms d'os : celui dont le nom Mixamo nu (boneKey) est RightHand, ou null. Le filtre
// d'avant la tâche (« hand » et la lettre « r », que « mixamorig » contient déjà) prenait la main gauche.
export function nomDeLaMainDroite(noms) {
  return noms.find(n => boneKey(n) === 'RightHand') ?? null
}

// Les os du téléphone d'un modèle : { bras, avantBras, main, tete, buste, doigts, paume } (os RightArm, RightForeArm,
// RightHand, Head, Spine2 ; doigts et paume : les axes de la main dans le repère de son os). null sans main droite. Un os
// absent vaut null : sans bras, avant-bras ou tête, la pose ne se fait pas (poserTelephone), le téléphone reste tenu.
export function osDuTelephone(modele) {
  const os = {}
  modele.traverse(o => { if (o.isBone) { const k = boneKey(o.name); if (!os[k]) os[k] = o } })
  const main = os.RightHand ?? null   // la main droite par son nom nu (nomDeLaMainDroite)
  if (!main) return null
  const doigts = os.RightHandMiddle1 ? os.RightHandMiddle1.position.clone().normalize() : new THREE.Vector3(0, 1, 0)
  const paume = new THREE.Vector3(0, 0, 1).addScaledVector(doigts, -doigts.z).normalize()
  return { bras: os.RightArm ?? null, avantBras: os.RightForeArm ?? null, main, tete: os.Head ?? null,
    buste: os.Spine2 ?? os.Spine1 ?? os.Spine ?? null, doigts, paume }
}

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _cible = new THREE.Vector3()
const _qTete = new THREE.Quaternion(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4()

// L'os prend l'orientation monde voulue, mêlée à poids près à celle du clip (son orientation locale avant la pose).
function meler(os, monde, poids) {
  const local = os.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(monde)
  os.quaternion.slerp(local, poids)
  os.updateWorldMatrix(false, true)
}
// L'os tourne pour que la direction monde `de` devienne `vers`.
function tourner(os, de, vers, poids) {
  _q.setFromUnitVectors(de.normalize(), vers.normalize())
  meler(os, _q.clone().multiply(os.getWorldQuaternion(new THREE.Quaternion())), poids)
}

// Après mixer.update : le bras droit plié, le poignet à sa place (MAIN_A_L_OREILLE), la main contre l'oreille ; poids
// de 0 (le clip seul) à 1 (la pose pleine). Le bras et l'avant-bras par une pose à deux os (le coude dans le plan que
// donne COUDE), puis la main tournée : ses doigts vers DOIGTS_VERS, sa paume vers la tête.
export function poserTelephone(os, poids = 1) {
  if (!os || !os.bras || !os.avantBras || !os.tete || poids <= 0) return
  os.bras.parent.updateWorldMatrix(true, true)
  os.tete.updateWorldMatrix(true, false)
  os.tete.getWorldQuaternion(_qTete)
  const A = os.bras.getWorldPosition(_a), B = os.avantBras.getWorldPosition(_b), C = os.main.getWorldPosition(_c)
  const cible = os.tete.getWorldPosition(_cible).add(new THREE.Vector3(...MAIN_A_L_OREILLE).applyQuaternion(_qTete))
  // Le coude : à la distance du bras de l'épaule et de l'avant-bras du poignet, vers COUDE
  const a = A.distanceTo(B), b = B.distanceTo(C)
  const axe = cible.clone().sub(A)
  const d = THREE.MathUtils.clamp(axe.length(), Math.abs(a - b) + 1e-4, a + b - 1e-4)
  axe.normalize()
  const cosA = THREE.MathUtils.clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1)
  const pole = new THREE.Vector3(...COUDE)
  if (os.buste) pole.applyQuaternion(os.buste.getWorldQuaternion(new THREE.Quaternion()))
  const perp = pole.addScaledVector(axe, -pole.dot(axe)).normalize()
  const coude = A.clone().addScaledVector(axe, a * cosA).addScaledVector(perp, a * Math.sqrt(1 - cosA * cosA))
  tourner(os.bras, B.clone().sub(A), coude.sub(A), poids)
  const B2 = os.avantBras.getWorldPosition(new THREE.Vector3()), C2 = os.main.getWorldPosition(new THREE.Vector3())
  tourner(os.avantBras, C2.sub(B2), cible.sub(B2), poids)
  // La main : ses axes (doigts, paume, dans le repère de son os) menés sur ceux voulus dans le monde
  const vd = new THREE.Vector3(...DOIGTS_VERS).normalize().applyQuaternion(_qTete)
  const vp = new THREE.Vector3(1, 0, 0).applyQuaternion(_qTete)   // vers la tête, depuis sa droite
  vp.addScaledVector(vd, -vp.dot(vd)).normalize()
  const monde = new THREE.Quaternion().setFromRotationMatrix(_m.makeBasis(vd.clone().cross(vp), vd, vp))
  const local = new THREE.Quaternion().setFromRotationMatrix(_m.makeBasis(os.doigts.clone().cross(os.paume), os.doigts, os.paume))
  meler(os.main, monde.multiply(local.invert()), poids)
}

// Le disque de la lueur : un sommet au centre, puis un anneau par palier de HALO.anneaux ([rayon relatif, intensité]),
// l'intensité en couleur de sommet (le bord noir n'ajoute rien, le mélange étant additif).
function disqueDeLueur() {
  const pos = [0, 0, 0], col = [HALO.anneaux[0][1], HALO.anneaux[0][1], HALO.anneaux[0][1]], index = []
  const n = HALO.cotes
  for (const [r, k] of HALO.anneaux.slice(1)) {
    for (let i = 0; i < n; i++) {
      const t = i / n * Math.PI * 2
      pos.push(Math.cos(t) * r * HALO.rayonM, Math.sin(t) * r * HALO.rayonM, 0)
      col.push(k, k, k)
    }
  }
  for (let i = 0; i < n; i++) index.push(0, 1 + i, 1 + (i + 1) % n)
  for (let anneau = 0; anneau < HALO.anneaux.length - 2; anneau++) {
    const d = 1 + anneau * n, e = d + n
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      index.push(d + i, e + i, e + j, d + i, e + j, d + j)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setIndex(index)
  return g
}

// Au rendu, le halo fait face à la caméra, avancé vers elle de HALO.avanceM depuis l'écran (onBeforeRender : avant que
// three ne calcule la matrice de vue du maillage, three r185).
const _p = new THREE.Vector3(), _d = new THREE.Vector3(), _s = new THREE.Vector3(), _qc = new THREE.Quaternion()
function versLaCamera(renderer, scene, camera) {
  const p = _p.setFromMatrixPosition(this.matrixWorld)
  const d = _d.setFromMatrixPosition(camera.matrixWorld).sub(p).normalize()
  p.addScaledVector(d, HALO.avanceM)
  _s.setFromMatrixScale(this.matrixWorld)
  this.matrixWorld.compose(p, _qc.setFromRotationMatrix(camera.matrixWorld), _s)
}

// Le téléphone : un groupe centré sur la coque (5 × 11 × 1,2 cm, la longueur sur y), l'écran sur sa face avant (+z),
// la lueur devant l'écran. Ni lumière (une PointLight recompilerait les shaders de la carte) ni texture ; aucune ombre.
// userData : { coque, ecran, halo }. Allumé à la création.
export function creerTelephone() {
  const [l, h, e] = TELEPHONE.taille
  const telephone = new THREE.Group()
  telephone.name = 'telephone'
  const coque = new THREE.Mesh(new THREE.BoxGeometry(l, h, e),
    new THREE.MeshStandardMaterial({ color: TELEPHONE.coque, roughness: 0.35, metalness: 0.2 }))
  const ecran = new THREE.Mesh(new THREE.PlaneGeometry(l - 0.005, h - 0.015),
    new THREE.MeshBasicMaterial({ color: TELEPHONE.ecranAllume }))
  ecran.position.z = e / 2 + 0.0005
  const halo = new THREE.Mesh(disqueDeLueur(), new THREE.MeshBasicMaterial({ color: HALO.couleur, vertexColors: true,
    transparent: true, opacity: HALO.opacite, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }))
  halo.position.z = e / 2 + 0.002
  halo.onBeforeRender = versLaCamera
  telephone.add(coque, ecran, halo)
  telephone.userData = { coque, ecran, halo }
  return telephone
}

// Le téléphone tenu dans la paume de la main droite (os.main), l'écran tourné vers la paume (donc, la main contre
// l'oreille, vers la joue), à sa taille dans le monde (l'échelle du modèle compensée).
export function tenirTelephone(telephone, os) {
  const { main, doigts, paume } = os
  const s = main.getWorldScale(new THREE.Vector3()).x
  telephone.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(doigts.clone().cross(paume), doigts, paume))
  telephone.position.copy(doigts).multiplyScalar(TELEPHONE.leLongDesDoigts).addScaledVector(paume, TELEPHONE.versLaPaume)
    .divideScalar(s)
  telephone.scale.setScalar(1 / s)
  main.add(telephone)
}

// Écran et lueur allumés ou éteints (l'appel qui finit, 3b.6 et 3b.14).
export function allumerEcran(telephone, allume) {
  const { ecran, halo } = telephone.userData
  ecran.material.color.setHex(allume ? TELEPHONE.ecranAllume : TELEPHONE.ecranEteint)
  halo.visible = allume
}
