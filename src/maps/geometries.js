// Fusion des géométries du décor (spec du lot 3, §2 « 3b » ; plan du sous-lot 3b, tâche 3b.3 ; contrat livré à 3c et à
// 3d). Les répétitions d'une carte (fenêtres d'une façade, comptoirs d'un marché, blocs d'une même matière) deviennent un
// seul maillage, donc un seul appel de dessin : sans cela, une box() est un appel, et M1 en est à 608 en Moyen.
//
// Une fusion maison, et non mergeGeometries de three/examples/jsm/utils/BufferGeometryUtils.js, que l'enquête charge à
// la demande (src/prologue/apartment.js) : la tâche G2 du lot 5 interdit ce module au démarrage
// (INTERDITS_AU_DEMARRAGE de scripts/budgets.js), et les cartes y sont jusqu'à la tâche J4 (MAP_BUILDERS, importé par
// src/main.js). Three seulement. Consommée par src/maps/prims.js (fenetres, blocs), puis par 3c (fusion.js) et 3d.
import * as THREE from 'three'

// Les attributs des primitives de three (BoxGeometry, PlaneGeometry, CylinderGeometry, SphereGeometry…), seuls fusionnés.
const ATTRIBUTS = ['position', 'normal', 'uv']

// geos : les pièces, déjà placées (translate, rotate…) ; nom : la fusion, cité par l'erreur. Rend une BufferGeometry
// indexée : position, normal et uv mis bout à bout, les index de chaque pièce décalés de ses sommets d'avant (une pièce
// non indexée est indexée au passage), boîte et sphère englobantes calculées. Une pièce qui n'a pas exactement ces trois
// attributs (une teinte par sommet, une pièce sans uv) est une erreur qui nomme la fusion : la fusion la perdrait ou la
// mélangerait. Liste vide : null, aucun maillage à créer (une façade sans fenêtre allumée, ou sans linteau). Les pièces
// ne sont ni changées ni libérées : c'est à l'appelant.
export function fusionnerGeometries(geos, nom = '') {
  if (!geos.length) return null
  let sommets = 0, indices = 0
  for (const g of geos) {
    const noms = Object.keys(g.attributes)
    if (noms.length !== ATTRIBUTS.length || !ATTRIBUTS.every(a => g.attributes[a]))
      throw new Error(`fusion ${nom} : attributs ${noms.join(', ')} (position, normal et uv attendus)`)
    sommets += g.attributes.position.count
    indices += g.index ? g.index.count : g.attributes.position.count
  }
  const tampons = ATTRIBUTS.map(a => new Float32Array(sommets * geos[0].attributes[a].itemSize))
  const index = new (sommets > 65535 ? Uint32Array : Uint16Array)(indices)
  let s = 0, k = 0
  for (const g of geos) {
    ATTRIBUTS.forEach((a, j) => tampons[j].set(g.attributes[a].array, s * g.attributes[a].itemSize))
    const n = g.attributes.position.count
    if (g.index) for (let i = 0; i < g.index.count; i++) index[k++] = g.index.array[i] + s
    else for (let i = 0; i < n; i++) index[k++] = s + i
    s += n
  }
  const out = new THREE.BufferGeometry()
  ATTRIBUTS.forEach((a, j) => out.setAttribute(a, new THREE.BufferAttribute(tampons[j], geos[0].attributes[a].itemSize)))
  out.setIndex(new THREE.BufferAttribute(index, 1))
  out.computeBoundingBox()
  out.computeBoundingSphere()
  return out
}
