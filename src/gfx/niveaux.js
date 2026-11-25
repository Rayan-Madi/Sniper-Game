// ─── Niveaux de détail des personnages, choisis au rendu (spec du lot 5 §3.4 ; plan du lot 5, tâche N2) ──────────
// Chaque modèle livré (scripts/modeles.mjs, étape b) porte, à côté de chaque maillage dessiné, deux maillages détachés
// « <maillage>#n1 » et « #n2 » : mêmes sommets, un index plus court (50 % puis 15 % des triangles). Chaque personnage
// garde son maillage animé, son squelette et ses appels de dessin ; seule sa géométrie change, d'après l'erreur
// projetée en pixels du tampon de dessin : le niveau le plus grossier dont l'erreur (relative à la hauteur du modèle),
// multipliée par la hauteur du personnage à l'écran, reste sous le seuil du préréglage. Aucune exception de rôle :
// cible, garde, civil, commanditaire et avatar du PvP suivent la même règle (sinon la cible se trahirait par son
// détail, comme par son ombre).

import * as THREE from 'three'
import { markShared } from './dispose.js'

// Seuil en pixels du tampon, par préréglage graphique (spec §0.5 et §3.4)
export const SEUIL_PX = { bas: 1, moyen: 0.5, auto: 0.5, haut: 0.25 }
// Pour passer à un niveau plus grossier que celui de l'image d'avant, l'erreur doit tomber sous HYSTERESIS × seuil ; pour
// revenir au plus fin, dépasser le seuil : entre les deux, le niveau ne change pas (pas de clignotement).
export const HYSTERESIS = 0.8

// Hauteur projetée (pixels du tampon) d'un objet de hauteur h (m) à la distance d (m) de la caméra, de champ vertical fov
// (degrés) : h / (2 d tan(fov / 2)) × hauteur du tampon. Le champ est celui de la caméra qui rend : la lunette le
// resserre (×20 : 3°), et la règle de THREE.LOD (distance / camera.zoom, LOD.js:259), qui ne le lit pas, choisirait sous
// la lunette le niveau de l'œil nu.
function projeter(hauteur, distance, fovDeg, hauteurTampon) {
  return hauteur / (2 * distance * Math.tan(fovDeg * Math.PI / 360)) * hauteurTampon
}

export function hauteurProjetee({ hauteur, distance, fovDeg, hauteurTampon }) {
  return projeter(hauteur, distance, fovDeg, hauteurTampon)
}

// Niveau (0, 1 ou 2) d'un personnage de hauteur projetée hauteurPx, d'erreurs relatives [0, e1, e2], au seuil seuilPx,
// qui avait le niveau precedent à l'image d'avant. Hauteur inconnue, négative ou infinie (caméra dans le personnage),
// erreurs absentes : LOD0, le niveau sans erreur.
export function niveauPour(hauteurPx, erreurs, seuilPx, precedent = 0) {
  if (!(hauteurPx >= 0) || hauteurPx === Infinity || !Array.isArray(erreurs)) return 0
  for (let k = erreurs.length - 1; k > 0; k--) {
    const limite = k > precedent ? HYSTERESIS * seuilPx : seuilPx
    if (erreurs[k] * hauteurPx <= limite) return k
  }
  return 0
}

// ─── Préparation, au chargement d'un modèle ─────────────────────────────────────────────────────────────────────
// Erreurs suivies : l'écart mesuré par le pipeline (asset.extras.ecartsNiveaux : plus grande distance d'un sommet du LOD0
// à la surface du niveau, en pose de liaison), et non l'estimation du simplificateur (asset.extras.niveaux), qu'il
// dépasse de 1,2 à 4,7 fois (plan du lot 5, N1, écart 2) : avec l'estimation, l'erreur réellement dessinée pourrait
// passer le seuil, donc le pixel (jusqu'à 3,7 fois le seuil, deux sommets de gangster_man_02 au LOD1). Prix : M6 lunette
// ×4 en Moyen à 1 136 421 triangles à 1 080 lignes, au-dessus du plafond de 1,0 M (982 484 au memtest, 720 lignes) ;
// 'niveaux' le tient (656 478). Spec du lot 5 §11, décision 7, retenue sur la recommandation (a) : le plafond se lit
// au memtest, à 720 lignes ; 'niveaux' reste le repli si Rayan la reprend.
export const CHAMP_ERREURS = 'ecartsNiveaux'
const NIVEAUX = 3

// Géométrie (de n'importe quel niveau) → { niveaux: [g0, g1, g2], erreurs: [0, e1, e2] } de son maillage. Une Map du
// module, jamais un userData : Object3D.copy et BufferGeometry.clone le recopient (en JSON pour le premier,
// three/src/core/Object3D.js:1628), à chaque PNJ cloné. Les modèles sont gardés pour la session (aucun déchargement,
// spec §3.5) : leurs niveaux aussi.
const ensembles = new Map()

// Erreurs relatives [0, e1, e2] lues dans l'en-tête du fichier ; null si elles manquent ou sont mal formées.
function lireErreurs(json) {
  const e = json && json.asset && json.asset.extras && json.asset.extras[CHAMP_ERREURS]
  const bonnes = Array.isArray(e) && e.length === NIVEAUX && e[0] === 0 && e.every(x => Number.isFinite(x) && x >= 0)
  return bonnes ? e : null
}

// Géométrie d'un niveau : les objets d'attributs du LOD0 (aucune copie de sommet : le simplificateur n'en crée aucun),
// l'index du niveau, ses boîtes englobantes (celles des mêmes sommets). Ni groupes (une primitive glTF n'en a pas) ni
// userData (seule la marque « partagé »).
function geometrieDeNiveau(g0, index) {
  const g = new THREE.BufferGeometry()
  g.name = g0.name
  for (const [nom, attribut] of Object.entries(g0.attributes)) g.setAttribute(nom, attribut)
  for (const [nom, liste] of Object.entries(g0.morphAttributes)) g.morphAttributes[nom] = liste
  g.morphTargetsRelative = g0.morphTargetsRelative
  g.setIndex(index)
  if (g0.boundingBox) g.boundingBox = g0.boundingBox.clone()
  if (g0.boundingSphere) g.boundingSphere = g0.boundingSphere.clone()
  return g
}

// Niveaux d'un modèle chargé par GLTFLoader (gltf.scene, gltf.parser) : pour chaque maillage dessiné, les index de
// « <maillage>#n1 » et « #n2 » (maillages détachés, qu'aucun nœud ne porte : parser.json.meshes, même rang de
// primitive), lus par les accesseurs du parser (décodés avec ceux du LOD0, une seule vue d'index par fichier). Un niveau
// qui reprend l'index du LOD0 (plancher, modèle non réductible) est la géométrie du LOD0 elle-même ; un niveau absent
// aussi. Toutes marquées partagées. → Promise<Map g0 → [g0, g1, g2]>, vide pour un modèle sans niveaux (sans parser, sans
// erreurs dans son en-tête) : ses personnages restent au LOD0.
export async function preparerNiveaux(gltf) {
  const sortie = new Map()
  const parser = gltf && gltf.parser, json = parser && parser.json
  const erreurs = lireErreurs(json)
  if (!erreurs || !Array.isArray(json.meshes) || !parser.associations) return sortie
  const parNom = new Map(json.meshes.map(m => [m.name, m]))
  const maillages = []
  gltf.scene.traverse(o => { if (o.isMesh) maillages.push(o) })
  for (const o of maillages) {
    const a = parser.associations.get(o)
    const def = a && a.meshes !== undefined ? json.meshes[a.meshes] : null
    const p = def && def.primitives[a.primitives || 0]
    const g0 = o.geometry
    if (!p || sortie.has(g0)) continue
    const niveaux = [g0]
    for (let n = 1; n < NIVEAUX; n++) {
      const d = parNom.get(`${def.name}#n${n}`)
      const q = d && d.primitives[a.primitives || 0]
      niveaux.push(!q || q.indices === undefined || q.indices === p.indices ? g0
        : geometrieDeNiveau(g0, await parser.getDependency('accessor', q.indices)))
    }
    for (const g of niveaux) markShared(g)
    const ensemble = { niveaux, erreurs }
    for (const g of niveaux) if (!ensembles.has(g)) ensembles.set(g, ensemble)
    sortie.set(g0, niveaux)
  }
  return sortie
}

// { niveaux, erreurs } de la géométrie (de n'importe quel niveau), ou null.
export function niveauxDe(geometrie) {
  return ensembles.get(geometrie) || null
}

// Géométries de tous les niveaux des maillages de ces racines (scènes des modèles chargés) : modelResources
// (src/characters.js) les compte avec celles des scènes, qu'elles ne sont pas, pour le memtest.
export function geometriesDeNiveau(racines) {
  const out = new Set()
  for (const r of racines) r.traverse(o => { const e = o.geometry && ensembles.get(o.geometry); if (e) for (const g of e.niveaux) out.add(g) })
  return [...out]
}

// ─── Registre des personnages ───────────────────────────────────────────────────────────────────────────────────
// Chaque personnage cloné d'un modèle (spawnCharacter : PNJ des missions, foule et avatar du PvP ; la sonde de
// lisibilité) s'inscrit une fois, sans rôle : le crochet le traite comme tous les autres. Fiche : ses maillages et leurs
// niveaux, les erreurs de son modèle, sa hauteur d'ajustement (m), le centre de sa sphère dans le repère d'un de ses
// maillages (le capteur) et son niveau de l'image d'avant (hystérésis : un seul par personnage, toutes caméras
// confondues ; une scène rendue deux fois par image par deux caméras, une incrustation de la kill-cam du lot 4 par
// exemple, ferait repartir chaque passe du niveau de l'autre : chaque passe reste juste, l'hystérésis s'affaiblit ; garder
// alors un niveau d'avant par caméra). Le registre ne garde aucun personnage en vie :
// références faibles, et fiches dans une WeakMap ; un PNJ libéré n'est plus dans aucune scène, le crochet l'ignore
// jusqu'à ce que le ramasse-miettes l'emporte.
const fiches = new WeakMap()
const registre = new Set()
const forces = new WeakMap()

// Inscrit le personnage de racine `racine` (le clone d'un modèle), de hauteur `hauteur` (m, celle de son ajustement :
// les erreurs sont relatives à la hauteur du modèle, que l'ajustement ramène à celle-ci). Rien à inscrire sans maillage
// à niveaux (modèle sans niveaux, faux modèle des tests) ni sans hauteur : il reste au LOD0. Aucun objet three créé (ni
// tirage d'identifiant : les tirages à graine du PvP n'en voient aucun). → vrai s'il est inscrit.
export function enregistrerPersonnage(racine, { hauteur } = {}) {
  if (!racine || !(hauteur > 0)) return false
  if (fiches.has(racine)) return true
  const maillages = []
  let erreurs = null
  racine.traverse(o => {
    const e = o.isMesh && ensembles.get(o.geometry)
    if (!e) return
    // vides : les niveaux à index vide (cils au LOD2), où le maillage est caché ; null s'il n'en a pas
    const vides = e.niveaux.map(g => !!g.index && g.index.count === 0)
    maillages.push({ mesh: o, niveaux: e.niveaux, vides: vides.some(Boolean) ? vides : null })
    if (!erreurs) erreurs = e.erreurs
  })
  if (!maillages.length) return false
  // Centre : la sphère de l'instance (posée par spawnCharacter, setCullSpheres : à mi-hauteur), sinon la plus grande
  // sphère des géométries (le corps), dans le repère de son maillage
  let capteur = null, sphere = null
  for (const { mesh } of maillages) {
    const s = mesh.boundingSphere || mesh.geometry.boundingSphere
    if (s && (!sphere || s.radius > sphere.radius)) { capteur = mesh; sphere = s }
  }
  if (!capteur) capteur = maillages[0].mesh
  const niveau = Math.max(0, maillages[0].niveaux.indexOf(maillages[0].mesh.geometry))
  fiches.set(racine, { maillages, erreurs, hauteur, capteur, centre: sphere ? sphere.center.clone() : new THREE.Vector3(), niveau })
  registre.add(new WeakRef(racine))
  return true
}

// Personnages inscrits encore en vie (le registre oublie au passage ceux que le ramasse-miettes a emportés)
function* inscrits() {
  for (const ref of registre) {
    const racine = ref.deref()
    if (racine) yield racine
    else registre.delete(ref)
  }
}

// La racine est-elle dans cette scène ? (un PNJ libéré, ou d'une autre scène, n'en est pas)
function dansLaScene(racine, scene) {
  let o = racine
  while (o.parent) o = o.parent
  return o === scene
}

// ─── Géométries de modèle dessinées ─────────────────────────────────────────────────────────────────────────────
// Le renderer garde pour la session une géométrie partagée dès qu'il l'a dessinée (projetée, ou dans la passe d'ombre) :
// avec les niveaux, celles des modèles qu'il garde dépendent des vues (une arène vue de près dessine un LOD0 que les
// missions, vues de loin, n'ont jamais dessiné). Le memtest (critère « partie complète », scripts/memtest.mjs) compte
// donc à part celles qu'il a dessinées : notées à leur premier dessin par les rappels publics de three, onAfterRender
// (WebGLRenderer, passe principale) et onAfterShadow (WebGLShadowMap), que le crochet pose sur un maillage tant que sa
// géométrie n'a jamais été dessinée, et qui se retirent d'eux-mêmes ensuite (la méthode vide du prototype revient).
const dessinees = new Set()
function noterDessin() {
  dessinees.add(this.geometry)
  if (this.onAfterRender === noterDessin) delete this.onAfterRender
  if (this.onAfterShadow === noterDessin) delete this.onAfterShadow
}
function ecouterDessin(mesh) {
  if (dessinees.has(mesh.geometry) || mesh.onAfterRender === noterDessin) return
  if (Object.hasOwn(mesh, 'onAfterRender') || Object.hasOwn(mesh, 'onAfterShadow')) return   // rappels posés par d'autres : on n'y touche pas
  mesh.onAfterRender = noterDessin
  mesh.onAfterShadow = noterDessin
}

// L'ensemble des géométries de modèle déjà dessinées (relecture, tests).
export function geometriesDessinees() {
  return dessinees
}

// Combien de ces géométries ont été dessinées (modelResources, src/characters.js : champ du memtest).
export function compterDessinees(geometries) {
  let n = 0
  for (const g of new Set(geometries)) if (dessinees.has(g)) n++
  return n
}

// ─── Le crochet ─────────────────────────────────────────────────────────────────────────────────────────────────
const _centre = new THREE.Vector3(), _oeil = new THREE.Vector3(), _tampon = new THREE.Vector2()

// Niveau de chaque personnage inscrit de la scène pour cette caméra (son champ effectif : fov et zoom), ce tampon (pixels)
// et ce seuil ; un niveau forcé passe avant la règle. Une caméra sans champ (orthographique) : LOD0.
function choisir(scene, camera, hauteurTampon, seuil, racines) {
  const fov = camera.isPerspectiveCamera ? camera.getEffectiveFOV() : null
  _oeil.setFromMatrixPosition(camera.matrixWorld)
  for (const racine of racines) {
    const f = fiches.get(racine)
    if (!f || !dansLaScene(racine, scene)) continue
    let n = forces.get(racine)
    if (n === undefined) {
      if (fov === null) n = 0
      else {
        _centre.copy(f.centre).applyMatrix4(f.capteur.matrixWorld)
        n = niveauPour(projeter(f.hauteur, _centre.distanceTo(_oeil), fov, hauteurTampon), f.erreurs, seuil, f.niveau)
      }
    }
    f.niveau = n
    for (const m of f.maillages) {
      const g = m.niveaux[n]
      if (m.mesh.geometry !== g) m.mesh.geometry = g
      // Un index vide coûterait encore un appel : three r185 dessine 0 sommet (WebGLRenderer.js:1236-1238 ne s'arrête que
      // sous zéro). Caché, le maillage n'est ni projeté, ni dessiné, ni dans la passe d'ombre.
      if (m.vides) m.mesh.visible = !m.vides[n]
      ecouterDessin(m.mesh)
    }
  }
}

// Pose sur la scène le choix des niveaux, à chaque rendu (scene.onBeforeRender : avant la projection et la passe d'ombre,
// WebGLRenderer.js:1650, :1681, :1708 ; la géométrie posée là vaut pour l'image et son ombre). La caméra qui rend décide :
// jeu, lunette, PvP, memtest, sonde, kill-cam du lot 4. Tampon : la cible de rendu, sinon le tampon de dessin du renderer
// (densité et résolution dynamique comprises). preReglage : le préréglage graphique en vigueur ('bas', 'moyen', 'auto',
// 'haut'), ou une fonction qui le rend à chaque image (un nom inconnu vaut Auto, comme presetFor). personnages : une
// fonction qui rend les racines à traiter (le registre par défaut). Un crochet déjà posé sur la scène reste appelé, avant.
// → une fonction qui retire le crochet et rend celui d'avant.
export function poserCrochetNiveaux(scene, renderer, { personnages = inscrits, preReglage = 'auto' } = {}) {
  const avant = scene.onBeforeRender
  const lire = typeof preReglage === 'function' ? preReglage : () => preReglage
  function crochet(rendu, s, camera, cible) {
    avant.call(this, rendu, s, camera, cible)
    const r = rendu || renderer
    const hauteurTampon = cible ? cible.height : r.getDrawingBufferSize(_tampon).y
    const p = lire()
    choisir(scene, camera, hauteurTampon, Object.hasOwn(SEUIL_PX, p) ? SEUIL_PX[p] : SEUIL_PX.auto, personnages())
  }
  scene.onBeforeRender = crochet
  return () => { if (scene.onBeforeRender === crochet) scene.onBeforeRender = avant }
}

// Contrat avec le lot 4 (spec §3.4) : forcerNiveau(personnage, 0) impose le LOD0 aux personnages inscrits sous
// `personnage` (un PNJ, son groupe npc.mesh, ou la racine de son modèle), quelle que soit leur taille projetée, à partir
// du rendu suivant ; null rend la main à la règle (qui repart du niveau forcé : hystérésis). 1 et 2 sont permis aussi.
// → le nombre de personnages touchés.
export function forcerNiveau(personnage, niveau) {
  if (niveau !== null && niveau !== 0 && niveau !== 1 && niveau !== 2) throw new RangeError(`[niveaux] niveau forcé invalide : ${niveau}`)
  const racine = personnage && (personnage.isObject3D ? personnage : personnage.mesh)
  if (!racine || !racine.isObject3D) throw new TypeError('[niveaux] forcerNiveau : ni PNJ ni objet three')
  let n = 0
  racine.traverse(o => {
    if (!fiches.has(o)) return
    if (niveau === null) forces.delete(o)
    else forces.set(o, niveau)
    n++
  })
  return n
}
