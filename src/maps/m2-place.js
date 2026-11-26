// M2, les frères : la place de nuit vue du toit d'en face (spec du lot 3, §3, ligne M2 ; plan du sous-lot 3b, tâche
// 3b.9 ; rapport de la mission M2, §3). 23 h : Viktor tire du muret d'un immeuble de 18 m, au bord sud de la place ; de
// l'autre côté, au milieu d'une rangée de trois immeubles, la boucherie Sanctechair, sa vitrine allumée, son enseigne,
// son auvent rayé et son étal bâché. Luc et Marc encaissent devant elle (l'encaissement), sous la lumière chaude de la
// vitrine ; leurs deux gardes se tiennent de part et d'autre, côté poste ; la ruelle, entre la boucherie et l'immeuble
// de droite, remonte vers le nord : c'est par elle que le survivant file (3b.10).
// L'œil (0 ; 19,35 ; 22,15), 0,35 m au-dessus du muret, est à 45,48 m en oblique du milieu de l'encaissement
// (−2 ; 1,2 ; −19,5), 41,70 m à l'horizontale pour les 42 qu'annonce Anton, en plongée de 23,5°. La boucherie, son étal et
// la ruelle sont reculés d'un mètre par rapport au premier jet du plan (écart 14 de la spec, §2 « 3b ») : où que Luc soit
// dans l'encaissement, Marc peut se tenir à 1,2 m de lui sans entrer dans l'étal, et chacun file vers l'embouchure en
// ligne droite, devant l'étal et la boucherie. La lumière de la nuit : celle d'avant (ambiante bleutée, lune froide),
// plus six lampes réglées en candelas (la vitrine, quatre lampadaires aux coins de la place, la ruelle) ; la lune
// elle-même se règle dans le profil de la mission (missions/m2.js), jamais ici. Chaque contrôle du poste (œil dégagé,
// lignes de tir vers l'encaissement, apparitions, places de la paire, chemins vers la ruelle, distance, éclairement)
// est dans tests/maps.postes.test.js.
import * as THREE from 'three'
import { scene, setLighting } from '../scene.js'
import { clear, add, box, plane, cylinder, car, solide, traversable, immeuble, fenetres, lampe, panneau, blocs, addObstacle } from './prims.js'
import { fusionnerGeometries } from './geometries.js'

// La façade de la rangée du nord (boucherie et immeuble de droite), et l'embouchure de la ruelle, 0,43 m devant elle. La
// sortie de la mission (tâche 3b.10) : un frère en fuite l'atteint à FUITE.rayonArriveeM (0,5 m, src/shot/tuning.js) ;
// l'ancre est donc reculée de 0,5 m depuis (9 ; −22,92), le long de l'axe qui vient du milieu de l'encaissement
// (−2 ; −19,5), pour que la sortie soit atteinte à 11,52 m de lui : 2,8 s après la chute de son frère, 0,4 s de stupeur
// et 2,4 s de course à 4,8 m/s (spec du lot 3, §3, M2 ; plan du sous-lot 3b, tâche 3b.10).
const Z_FACADES = -23.5
const RUELLE = { x: 9.48, z: -23.07 }

// Des pièces fusionnées en un maillage de la carte, qui ne sont pas solides (peinture, toile) : la balle les traverse.
// Rend le maillage.
function fusionNonSolide(geos, nom, materiau) {
  const geo = fusionnerGeometries(geos, nom)
  for (const g of geos) g.dispose()
  const m = new THREE.Mesh(geo, materiau)
  m.userData.fusionne = true
  return add(m)
}

// L'intérieur de la boucherie, vu par sa vitrine (5,5 × 2 m) : le carrelage du fond sous la rampe du plafond, la barre
// aux crochets et ses pièces de viande, le comptoir réfrigéré et son verre, les montants de la devanture. La boutique
// ferme : la lumière tombe du milieu du plafond et les coins restent dans l'ombre, pour que la vitrine reste un fond
// chaud et jamais la surface la plus vive de la lunette, devant les frères qui encaissent (une seule chose à regarder).
// Une texture dessinée une fois (1 024 px de large, à la proportion de la vitrine), que la vitrine montre telle quelle
// (MeshBasicMaterial : elle brille d'elle-même). Libérée avec la carte (disposeObject).
function textureDeLaVitrine() {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = Math.round(1024 * 2 / 5.5)
  const g = c.getContext('2d')
  const W = c.width, H = c.height
  if (g) {
    // Le carrelage du fond, plus clair en haut, sous la rampe du plafond
    const fond = g.createLinearGradient(0, 0, 0, H)
    fond.addColorStop(0, '#c9a874')
    fond.addColorStop(0.55, '#a8865a')
    fond.addColorStop(1, '#6a4c30')
    g.fillStyle = fond
    g.fillRect(0, 0, W, H)
    g.strokeStyle = 'rgba(70, 46, 22, 0.35)'
    g.lineWidth = 2
    for (let x = 0; x <= W; x += 34) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H * 0.62); g.stroke() }
    for (let y = 0; y <= H * 0.62; y += 34) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke() }
    // La barre aux crochets et les pièces pendues (deux tiers gauches de la vitrine), d'un rouge sombre
    g.fillStyle = '#2a1e16'
    g.fillRect(40, 70, W * 0.66, 7)
    const pieces = [[90, 46, 92], [175, 38, 74], [250, 50, 98], [345, 40, 80], [430, 46, 90], [520, 36, 70], [600, 48, 94]]
    // Chaque pièce, un gigot : étroite au crochet, large en bas
    const gigot = (x, y, l, h) => {
      g.beginPath()
      g.moveTo(x - l * 0.12, y)
      g.quadraticCurveTo(x - l * 0.62, y + h * 0.7, x - l * 0.3, y + h)
      g.quadraticCurveTo(x, y + h * 1.08, x + l * 0.3, y + h)
      g.quadraticCurveTo(x + l * 0.62, y + h * 0.7, x + l * 0.12, y)
      g.closePath()
      g.fill()
    }
    for (const [x, l, h] of pieces) {
      g.fillStyle = '#3a2a20'
      g.fillRect(x - 2, 77, 4, 14)
      g.fillStyle = '#5a1c16'
      gigot(x, 89, l, h)
      g.fillStyle = '#76301f'
      gigot(x - l * 0.06, 95, l * 0.6, h * 0.82)
    }
    // Le comptoir réfrigéré : le verre, les plateaux, la façade de bois
    const yVerre = Math.round(H * 0.62), yBois = Math.round(H * 0.8)
    g.fillStyle = '#bca27a'
    g.fillRect(0, yVerre, W, yBois - yVerre)
    for (let x = 30; x < W - 60; x += 92) {
      g.fillStyle = x % 3 ? '#7a3428' : '#8e4a36'
      g.fillRect(x, yVerre + 18, 70, yBois - yVerre - 28)
    }
    g.fillStyle = '#34200f'
    g.fillRect(0, yBois, W, H - yBois)
    g.fillStyle = '#4e3018'
    g.fillRect(0, yBois, W, 6)
    // Les coins dans l'ombre : la rampe n'éclaire que le milieu de la boutique
    const ombre = g.createRadialGradient(W * 0.45, H * 0.2, H * 0.3, W * 0.45, H * 0.2, W * 0.62)
    ombre.addColorStop(0, 'rgba(10, 6, 4, 0)')
    ombre.addColorStop(1, 'rgba(10, 6, 4, 0.6)')
    g.fillStyle = ombre
    g.fillRect(0, 0, W, H)
    // La devanture : le cadre et deux montants, d'un bois sombre
    g.fillStyle = '#1e100a'
    g.fillRect(0, 0, W, 12); g.fillRect(0, H - 10, W, 10); g.fillRect(0, 0, 12, H); g.fillRect(W - 12, 0, 12, H)
    for (const x of [W / 3, 2 * W / 3]) g.fillRect(x - 5, 0, 10, H)
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

// L'auvent rayé de la boucherie : des bandes de toile de 0,9 m, de la façade jusqu'à 1,5 m devant elle, penchées de 10°
// vers la place (de 3,3 m contre le mur à 3,04 m au bord), et leur lambrequin de 25 cm pendu au bord. Deux maillages
// fusionnés (les bandes rouges, les crème), que la balle traverse.
function auvent(x0, nombre, largeur, couleurs) {
  const profondeur = 1.5, pente = 10 * Math.PI / 180
  const haut = 3.3, bord = haut - Math.tan(pente) * profondeur
  const parCouleur = couleurs.map(() => [])
  for (let i = 0; i < nombre; i++) {
    const x = x0 + (i + 0.5) * largeur
    parCouleur[i % couleurs.length].push(
      // rotateX(pente) : le bord tourné vers la place (+Z) descend
      new THREE.BoxGeometry(largeur, 0.04, profondeur / Math.cos(pente)).rotateX(pente).translate(x, (haut + bord) / 2, Z_FACADES + profondeur / 2),
      new THREE.BoxGeometry(largeur, 0.25, 0.02).translate(x, bord - 0.125, Z_FACADES + profondeur),
    )
  }
  return couleurs.map((couleur, k) => fusionNonSolide(parCouleur[k], 'auvent', new THREE.MeshLambertMaterial({ color: couleur })))
}

export function buildMapWarehouse() {
  clear()
  // Nuit : ambiante bleutée, lune froide et faible ; le ciel de la couleur de la brume du profil
  setLighting({ ambientI: 0.85, sunI: 0.6, fillI: 0.4, sunColor: 0x9fb0dd, ambColor: 0x8fa0c8 })
  scene.background = new THREE.Color(0x0a0a18)
  add(new THREE.AmbientLight(0x111133, 0.8))

  // ─── Le sol : 200 m de terre et de bitume, la place pavée, ses joints ───
  plane(200, 200, 0x2e2e30)
  // La place, de x = −16 à 16 et du pied de la rangée du nord (z = −23,5) à 16 m, à 5 mm au-dessus du sol : les PNJ,
  // posés à 0, n'y enfoncent pas les pieds de façon visible
  plane(32, 39.5, 0x3c3b3a, 0.005, 0, -3.75)
  // Les joints du dallage, tous les 4 m : une peinture mate que les lampes éclairent (et non une lumière :
  // MeshBasicMaterial brillerait dans la nuit). Ni en x = 0 ni sur les quarts de la zone, où se mesure le sol
  const joints = []
  for (let x = -14; x <= 14; x += 4) joints.push(new THREE.PlaneGeometry(0.08, 39.5).rotateX(-Math.PI / 2).translate(x, 0.012, -3.75))
  for (let z = -22; z <= 14; z += 4) joints.push(new THREE.PlaneGeometry(32, 0.08).rotateX(-Math.PI / 2).translate(0, 0.012, z))
  const dallage = fusionNonSolide(joints, 'dallage', new THREE.MeshLambertMaterial({ color: 0x4c4b48 }))
  dallage.receiveShadow = true

  // ─── La fontaine et les bancs, au milieu de la place ───
  // La vasque de pierre, son eau sombre (un disque 5 mm au-dessus de la pierre, qui en garde un rebord de 20 cm ; la
  // balle le traverse et s'arrête sur la vasque), le pilier
  cylinder(2.5, 0.5, 0.6, 0x5a5854, 0, 0.3, 0)
  const eau = new THREE.Mesh(new THREE.CircleGeometry(2.3, 24).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x141a22 }))
  eau.position.set(0, 0.605, 0)
  add(eau)
  cylinder(0.18, 0.18, 1.4, 0x6a6862, 0, 0.7, 0)
  addObstacle({ minX: -2.5, maxX: 2.5, minZ: -2.5, maxZ: 2.5 })
  // Les bancs, obstacles des PNJ malgré leurs 35 cm (on ne marche pas au travers)
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2, bx = Math.cos(a) * 10, bz = Math.sin(a) * 10
    solide(box(1.8, 0.35, 0.5, 0x5a4a3a, bx, 0.17, bz), 'bois')
    addObstacle({ minX: bx - 0.9, maxX: bx + 0.9, minZ: bz - 0.25, maxZ: bz + 0.25 })
  }

  // ─── Les lampadaires, aux quatre coins de la place ───
  // Le fût de 5 m porte l'ampoule (de 5,0 à 5,3 m) ; 10 cd, une flaque chaude à leur pied
  for (const [x, z] of [[-13.5, -20.5], [13.5, -20.5], [-13.5, 12.5], [13.5, 12.5]]) {
    solide(cylinder(0.08, 0.08, 5, 0x888888, x, 2.5, z), 'metal')
    addObstacle({ minX: x - 0.08, maxX: x + 0.08, minZ: z - 0.08, maxZ: z + 0.08 })
    lampe(x, 5.15, z, { candelas: 10, portee: 16, couleur: 0xffe0a0 })
  }

  // ─── L'immeuble du poste : 18 m, au bord sud de la place ───
  box(24, 18, 8, 0x4a4a6a, 0, 9, 26)                    // x de −12 à 12, z de 22 à 30, toit à 18 m
  // Le muret du toit, de 18 à 19 m, de z = 22,0 à 22,3 : 0,35 m sous l'œil, qui regarde par-dessus
  box(22, 1.0, 0.3, 0x5a5a7a, 0, 18.5, 22.15)
  // Ses fenêtres, tournées vers la place (linteaux fusionnés jusqu'à 15,1 m : 4,2 m sous l'œil)
  fenetres(24, 18, 8, 0, 26, { faces: [-1], couleurLinteaux: 0x3a3a52 })
  // L'édicule de l'escalier, sur le toit, derrière l'œil
  box(3, 2.4, 3, 0x44445e, -7, 19.2, 27.5)

  // ─── Les immeubles de côté, de part et d'autre de la place ───
  immeuble(10, 14, 6, 0x3a4a3a, -22, 0)
  immeuble(10, 18, 6, 0x4a3a3a, 22, 0)

  // ─── La rangée du nord : un immeuble, la boucherie, la ruelle, un immeuble ───
  immeuble(10, 15, 8, 0x46403c, -12, -27.5, { faces: [1] })   // x de −17 à −7, contre la boucherie
  immeuble(10, 14, 8, 0x40404a, 16, -27.5, { faces: [1] })    // x de 11 à 21, de l'autre côté de la ruelle

  // La boucherie : 14 × 12 × 6 m, façade en z = −23,5 (x de −7 à 7). Montée à la main plutôt que par immeuble(), dont
  // la porte tomberait au milieu de la vitrine et le soubassement passerait devant elle et devant la porte (tâche 3b.3,
  // « Pour 3b.9 ») : le corps (obstacle des PNJ), la corniche, le parapet, les fenêtres des deux étages, la première
  // rangée au-dessus de l'enseigne (bas des fenêtres à 4,4 m, l'enseigne de 3,5 à 4,3 m), puis la devanture.
  box(14, 12, 6, 0x5a4a3e, 0, 6, -26.5)
  box(14.5, 0.35, 6.5, 0x2e2c30, 0, 12.17, -26.5)
  box(14.2, 0.5, 6.2, 0x4a3c32, 0, 12.55, -26.5)
  fenetres(14, 12, 6, 0, -26.5, { faces: [1], premierEtage: 5.1, couleurLinteaux: 0x463a30 })
  // La vitrine allumée (5,5 × 2 m, de 0,4 à 2,4 m de haut) : elle brille d'elle-même, la balle la traverse
  const vitrine = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 2.0), new THREE.MeshBasicMaterial({ map: textureDeLaVitrine() }))
  vitrine.position.set(-1.5, 1.4, Z_FACADES + 0.05)
  add(vitrine)
  // La porte, en bois sombre, à droite de la vitrine
  const porte = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 2.2), new THREE.MeshLambertMaterial({ color: 0x3a2418 }))
  porte.position.set(3.2, 1.1, Z_FACADES + 0.05)
  add(solide(porte, 'bois'))
  // L'enseigne, au-dessus de l'auvent : de 3,5 à 4,3 m, lisible à ×4 depuis le poste (lettres d'une trentaine de pixels)
  panneau('BOUCHERIE · SANCTECHAIR', { largeur: 7, hauteur: 0.8, x: 0, y: 3.9, z: Z_FACADES + 0.08, fond: 0x1a0e0a, encre: '#ffd9a0' })
  // L'auvent rayé, au-dessus de la vitrine et de la porte : huit bandes de 0,9 m, rouge et crème
  auvent(-4.5, 8, 0.9, [0xa02828, 0xc8bca6])

  // L'étal bâché devant la vitrine (la « table » du journal de Viktor) : le comptoir (bois, obstacle des PNJ), sa bâche
  // et son rabat (de la toile), la balance posée dessus (métal)
  blocs([{ w: 2.4, h: 0.9, d: 0.8, x: -3.2, y: 0.45, z: -22.8 }], 0x6b4a2e, { surface: 'bois', obstacles: true })
  traversable(blocs([
    { w: 2.5, h: 0.04, d: 0.9, x: -3.2, y: 0.92, z: -22.8 },
    { w: 2.5, h: 0.35, d: 0.02, x: -3.2, y: 0.765, z: -22.34 },
  ], 0x2e3a40))
  solide(box(0.3, 0.25, 0.25, 0x8a8a86, -2.6, 1.065, -22.8), 'metal')
  // La lumière chaude de la vitrine : 16 cd sous le bord de l'auvent, l'ampoule contre la toile ; elle éclaire
  // l'encaissement (1,5 au regard, plus que l'ambiante de la nuit : le beige du polo de Marc y garde sa teinte)
  lampe(-2, 2.97, -22.2, { candelas: 16, portee: 12, couleur: 0xfff0d0, ampoule: 0.08 })

  // ─── La ruelle : 4 m de large entre la boucherie (x ≤ 7) et l'immeuble de droite (x ≥ 11), vers le nord ───
  plane(4, 24, 0x2a2a2c, 0.01, 9, -35.5)
  box(0.3, 8, 18, 0x3a3434, 7, 4, -38.5)            // le mur de gauche, du dos de la boucherie au fond
  box(0.3, 8, 16, 0x3a3434, 11, 4, -39.5)           // le mur de droite, du dos de l'immeuble au fond
  box(4, 8, 0.3, 0x3a3434, 9, 4, -47.6)             // le fond, où la ruelle tourne
  // Sa lampe de 3 cd, au bout d'une potence de 2 m scellée dans la façade ouest de l'immeuble de droite (x = 11 ; le
  // mur de droite s'arrête en z = −31,5) : rien ne flotte
  solide(box(2, 0.05, 0.05, 0x2a2a2a, 10, 4.25, -31), 'metal')
  solide(cylinder(0.012, 0.012, 0.1, 0x2a2a2a, 9, 4.18, -31), 'metal')
  lampe(9, 4, -31, { candelas: 3, portee: 10 })

  // ─── Les voitures garées : deux au pied du poste, une au coin nord-ouest de la place ───
  car(-15, 18, 0x883322)
  car(15, 18, 0x225588)
  car(-13, -16, 0x222222, Math.PI / 2)

  // groundY : hauteur du dessus du sol dans la zone des PNJ (leurs pieds)
  // acoustics : l'écho de la carte (src/shot/acoustics.js, que main.js monte avec elle) : la place entourée d'immeubles
  // ancres : les lieux nommés que la mission cite (src/campaign/missions/m2.js ; sortes décrites dans son index.js)
  return {
    groundY: 0,
    acoustics: 'place',
    ancres: {
      oeil: [0, 19.35, 22.15],                             // au muret du toit, 0,35 m au-dessus de lui
      regard: [-2, 1.2, -19.5],                            // le milieu de l'encaissement, à hauteur de poitrine
      zone: { minX: -14, maxX: 14, minZ: -21, maxZ: 14 },  // la place, jusque devant la boucherie
      zones: {
        place: { minX: -14, maxX: 14, minZ: -16, maxZ: 14 },               // les civils
        encaissement: { minX: -3, maxX: -1, minZ: -20.5, maxZ: -18.5 },    // Luc et Marc, devant la boucherie
        gardeOuest: { minX: -8.5, maxX: -5.5, minZ: -15.5, maxZ: -12.5 },  // les deux gardes, de part et d'autre,
        gardeEst: { minX: 3.5, maxX: 6.5, minZ: -15.5, maxZ: -12.5 },      //   côté poste
      },
      // L'embouchure de la ruelle, 0,43 m devant le plan des façades : la sortie de la mission (tâche 3b.10)
      sorties: { ruelle: { ...RUELLE } },
      places: {}, abris: {},
    },
  }
}
