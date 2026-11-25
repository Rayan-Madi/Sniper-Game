// Contrôle des postes et des cartes du lot 3 (spec du lot 3, §2 « 3b », Tests 3b ; plan du sous-lot 3b, tâche 3b.2 ;
// contraintes globales des plans du lot 3, « Postes » et « Lignes droites »). Three seulement, ni DOM ni scène du jeu :
// chaque contrôle reçoit ce qu'il vérifie (l'œil, des maillages, des obstacles, des lumières) et rend une liste de
// défauts en texte, vide si tout va bien ; ecartALAnnonce et eclairement rendent un nombre. Chaque carte réécrite y
// passe par son entrée de tests/maps.postes.test.js (M1, M2, M6 au sous-lot 3b ; M3 et M4 en 3c, qui ajoute ici
// oeilDegageParRayons et l'éclairement des SpotLight ; M5 en 3d).
import * as THREE from 'three'

// Un maillage dans un défaut : sa matière et sa géométrie (« pierre BoxGeometry »).
const nomDe = m => `${m.userData.surface || 'solide'} ${m.geometry?.type || m.type}`
// Boîte englobante du maillage dans le monde, ses parents compris (les pièces d'une voiture dans leur groupe).
const boiteDe = m => { m.updateWorldMatrix(true, false); return new THREE.Box3().setFromObject(m) }
// Les maillages solides (userData.solid) d'une liste de maillages et de groupes, leurs enfants compris, chacun une fois,
// comme solidMeshes() et solidHit : un groupe passé tel quel (une voiture, la racine d'une carte) n'est jamais ignoré ni
// pris pour une seule boîte, et une vitre, un feuillage, une bâche qu'il porte ne comptent pas.
const solidesDe = objets => {
  const out = new Set()
  for (const o of objets) o.traverse(m => { if (m.isMesh && m.userData.solid) out.add(m) })
  return [...out]
}

// L'œil du poste : dans aucun solide, et aucun solide à moins de near + 0,1 m (spec du lot 3, Tests 3b), pour que le plan
// proche de la caméra ne coupe rien. Par la boîte englobante du maillage dans le monde : exacte pour les boîtes non
// fusionnées, que les cartes gardent près des postes (fusionnesPres). Un solide en anneau autour de l'œil, dont la boîte
// contient l'œil sans que l'anneau l'approche, passe par oeilDegageParRayons (3c). Les solides : maillages et groupes,
// lus par solidesDe.
export function oeilDegage(oeil, solides, near) {
  const p = new THREE.Vector3(...oeil), marge = near + 0.1, out = []
  for (const m of solidesDe(solides)) {
    const d = boiteDe(m).distanceToPoint(p)
    if (d === 0) out.push(`œil dans un solide (${nomDe(m)})`)
    else if (d < marge) out.push(`solide à ${d.toFixed(2)} m de l'œil (${nomDe(m)}), moins de near + 0,1 = ${marge.toFixed(2)} m`)
  }
  return out
}

// Un rayon de l'œil vers chaque point [x, y, z], contre les seuls maillages solides de la liste et de ses groupes (une
// vitre, un feuillage, une bâche ne coupent pas la ligne : la balle les traverse), jusqu'à 2 cm avant le point (ce qui
// est derrière lui, ou le porte, ne compte pas). Un défaut par point coupé, qui nomme le point et la matière du premier
// solide rencontré.
export function lignesDeTir(oeil, points, maillages) {
  const o = new THREE.Vector3(...oeil), out = []
  const solides = solidesDe(maillages)
  for (const m of solides) m.updateWorldMatrix(true, false)   // pièces des voitures dans leur groupe, comme solidHit
  for (const q of points) {
    const p = new THREE.Vector3(...q), d = p.distanceTo(o)
    const hit = new THREE.Raycaster(o, p.clone().sub(o).normalize(), 0, d - 0.02).intersectObjects(solides, false)[0]
    if (hit) out.push(`ligne de tir vers (${q.map(v => v.toFixed(2)).join(' ; ')}) coupée à ${hit.distance.toFixed(2)} m (${nomDe(hit.object)})`)
  }
  return out
}

// Points d'apparition [{ nom, x, z }] dans un obstacle des PNJ ({ minX, maxX, minZ, maxZ }, ceux de getObstacles())
// élargi du rayon d'un PNJ : un défaut chacun.
export function apparitionsLibres(points, obstacles, rayon = 0.35) {
  const dans = (p, o) => p.x > o.minX - rayon && p.x < o.maxX + rayon && p.z > o.minZ - rayon && p.z < o.maxZ + rayon
  return points.filter(p => obstacles.some(o => dans(p, o))).map(p => `apparition « ${p.nom} » en (${p.x.toFixed(2)} ; ${p.z.toFixed(2)}) dans un obstacle`)
}

// La ligne droite d'un PNJ mené par une routine ou par une fuite vers un point, qui ne contourne rien (règle « Lignes
// droites ») : segments [{ nom, de: [x, z], vers: [x, z] }] contre les obstacles élargis du rayon d'un PNJ, par la
// méthode des plaques (le segment, pas la droite : ses bouts comptent). Un défaut par segment coupé, qui nomme le
// premier obstacle qui le coupe.
export function cheminsLibres(segments, obstacles, rayon = 0.35) {
  const coupe = ([x0, z0], [x1, z1], o) => {
    let t0 = 0, t1 = 1
    for (const [p, d, lo, hi] of [[x0, x1 - x0, o.minX - rayon, o.maxX + rayon], [z0, z1 - z0, o.minZ - rayon, o.maxZ + rayon]]) {
      if (Math.abs(d) < 1e-12) { if (p <= lo || p >= hi) return false; continue }
      let a = (lo - p) / d, b = (hi - p) / d
      if (a > b) [a, b] = [b, a]
      t0 = Math.max(t0, a); t1 = Math.min(t1, b)
      if (t0 >= t1) return false
    }
    return true
  }
  return segments.flatMap(s => obstacles.filter(o => coupe(s.de, s.vers, o))
    .map(o => `chemin « ${s.nom} » coupé par l'obstacle (${o.minX.toFixed(2)} ; ${o.minZ.toFixed(2)}) à (${o.maxX.toFixed(2)} ; ${o.maxZ.toFixed(2)})`).slice(0, 1))
}

// Écart relatif de la distance de l'œil au point de référence [x, y, z] à la distance annoncée par Anton, en oblique
// (M2 : 45,4 m en oblique pour 42 annoncés) : (distance - annonce) / annonce.
export function ecartALAnnonce(oeil, reference, annonce) {
  return (Math.hypot(oeil[0] - reference[0], oeil[1] - reference[1], oeil[2] - reference[2]) - annonce) / annonce
}

// Éclairement d'un point par les lampes (risque 3 du §5 : la nuit lisible sans marqueur), dans les unités de three
// r185 : intensité en candelas, décroissance en 1 / d^decay bornée et fenêtre de portée, comme getDistanceAttenuation
// (1 / max(d^decay, 0,01), puis (1 - (d / portée)⁴)² si la portée n'est pas nulle) ; la couleur et l'orientation des
// surfaces sont ignorées. Comparable à l'intensité de la lumière ambiante de la carte (0,85 la nuit) : three les
// multiplie toutes deux par la couleur de la surface. Seules les PointLight comptent (3c y ajoute les SpotLight).
export function eclairement(lumieres, point) {
  const p = new THREE.Vector3(...point), pos = new THREE.Vector3()
  let e = 0
  for (const l of lumieres) {
    if (!l.isPointLight) continue
    const d = l.getWorldPosition(pos).distanceTo(p)
    const fenetre = l.distance > 0 ? Math.max(0, 1 - (d / l.distance) ** 4) ** 2 : 1
    e += l.intensity * fenetre / Math.max(d ** (l.decay ?? 2), 0.01)
  }
  return e
}

// Règle des postes (contraintes globales) : aucun solide fusionné (userData.fusionne, 3b.3) à moins de distance de
// l'œil. La boîte d'une fusion couvre toutes ses pièces : oeilDegage n'y lirait plus où est le solide. Les solides :
// maillages et groupes, lus par solidesDe.
export function fusionnesPres(oeil, solides, distance = 3) {
  const p = new THREE.Vector3(...oeil), out = []
  for (const m of solidesDe(solides)) {
    if (!m.userData.fusionne) continue
    const d = boiteDe(m).distanceToPoint(p)
    if (d < distance) out.push(`solide fusionné à ${d.toFixed(2)} m de l'œil (${nomDe(m)})`)
  }
  return out
}
