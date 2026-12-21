// M6, la fête : la villa Moreau vue de l'atelier sous verrière d'en face (spec du lot 3, §3, ligne M6, décision 7 ;
// plan du sous-lot 3b, tâche 3b.11 ; rapport de la mission M6, §3). 23 h : la fête bat son plein dans le salon de la
// villa, derrière une baie vitrée de 30 m qui donne sur la rue ; de l'autre côté de la rue, sur le toit d'un immeuble
// reculé de 9 m (la rue fait 29,5 m de façade à façade), Viktor tire de l'ouverture d'un atelier de peintre sous verrière,
// au ras de la façade. Le salon est réaménagé comme le plan du briefing : le bar le long du mur droit, le DJ au fond un
// peu à droite, la piste au milieu, les canapés à gauche (l'un au fond, l'autre dos à la baie), la porte d'entrée au
// milieu du mur gauche (une double porte vers le couloir), la plaque VILLA MOREAU sur la façade.
// L'œil (0 ; 17,6 ; 14,2), 0,6 m derrière l'ouverture sans verre de l'atelier (de x = −0,9 à 0,9, de l'allège à 16,95 m à
// la traverse à 18,2 m), est à 37,74 m du milieu de la piste (0 ; 1,65 ; −20) pour les 38 qu'annonce Anton ; les têtes de
// la salle de 35,6 à 43,0 m, en plongée de 22,5 à 27,0° (écart 4 de la spec, §2 « 3b »). À ×3, le zoom de départ de la
// mission, tout le champ de la lunette passe par l'ouverture ; les montants de la baie sont hors des lignes de tir des
// places de la fête. La baie est une vitre (vitre, src/maps/prims.js) : la balle la traverse, sa traversée est relevée
// (dernierTirMortel.traversees : la kill-cam du lot 4 y fera ses éclats). La lumière : l'ambiante de la nuit d'avant, les
// plafonniers et les projecteurs de couleur de la fête, deux néons derrière la baie, deux lampadaires côté villa (14
// PointLight) ; la lune se règle dans le profil de la mission (missions/m6.js), jamais ici : elle entre par la baie,
// au-dessus de l'immeuble du tireur. Chaque contrôle du poste est dans tests/maps.postes.test.js.
import * as THREE from 'three'
import { scene, setLighting } from '../scene.js'
import {
  clear, add, box, plane, cylinder, tree, car, solide, vitre, fenetres, lampe, panneau, blocs, addObstacle,
} from './prims.js'
import { fusionnerGeometries } from './geometries.js'

// La baie, 5 cm devant le salon (la façade de la villa est en z = −16) ; l'atelier du tireur : le plan de son vitrage
// avant, le dessus du toit de son immeuble, le haut de sa verrière (sur le toit, de z = 13,6 à 17).
const Z_BAIE = -16.05
const Z_ATELIER = 13.6
const TOIT = 16.45
const MUR_SALLE = 0x231a2e
const FACADE = 0x12121c

// Les canapés et leurs places assises (relecture de la tâche 3b.12), taillés sur la pose assise des invités, mesurée sur
// les trois modèles de la fête (clip Talk, le personnage posé sur le parquet, 1,8 m ± 6 % ; tests/m6.invites.glb.test.js) :
// le dessous du bassin de 0,42 à 0,50 m, les pieds sur le parquet (0,03 à 0,06 m), le dos 0,20 à 0,31 m derrière les
// hanches, les mollets et les talons 0,31 m devant elles au moins. L'assise : son dessus à 0,46 m (le bassin s'y enfonce
// de 4 cm au plus, ou reste au-dessus de 4 cm au plus), profonde de 0,55 m, du dossier à 0,25 m devant les hanches, dont
// les tibias tombent devant sa face ; les hanches (la place) à 0,3 m du dossier. Le dossier, posé sur le parquet, et les
// accoudoirs montent à 0,66 m (0,2 m au-dessus de l'assise : un canapé bas, d'une seule ligne de dessus) : le geste du
// clip Talk porte le bras droit en arrière, au-dessus du dossier, le coude à 0,71 m au plus bas (seconde relecture ; avec
// un dossier à 0,85 m, le bras et l'avant-bras y entraient jusqu'à 14 cm sous son dessus). Avant la relecture, la
// banquette de 1,2 m, centrée sur la place et haute de 0,55 m, et le personnage posé à 0,2 m : les tibias et les
// chaussures dans la banquette, les pieds à 20 cm du parquet.
const CANAPE = { assise: 0.46, profondeur: 0.55, dos: 0.3, dossier: 0.66, accoudoir: 0.66 }
// La face des dossiers qui regarde l'assise : contre le mur du fond (sa face intérieure en z = −24,85 ; dossier de 0,5 m),
// et côté baie (dossier de 0,4 m, de −16,3 à −16,7)
const DOSSIER_FOND = -24.35
const DOSSIER_BAIE = -16.7

// Des pièces fusionnées en un maillage de la carte, qui ne sont pas solides (peinture, verre, bouteilles) : la balle les
// traverse. Rend le maillage.
function fusionNonSolide(geos, nom, materiau) {
  const geo = fusionnerGeometries(geos, nom)
  for (const g of geos) g.dispose()
  const m = new THREE.Mesh(geo, materiau)
  m.userData.fusionne = true
  return add(m)
}

// Le verre : léger, il laisse voir ce qui est derrière lui (depthWrite faux : il ne cache rien de ce qu'on dessine après).
const verre = (opacite, couleur = 0x9fb8d0) => new THREE.MeshStandardMaterial({
  color: couleur, roughness: 0.15, metalness: 0, transparent: true, opacity: opacite, depthWrite: false, side: THREE.DoubleSide,
})

// Le tableau du salon : une marine abstraite aux tons sourds (un ciel de bleu canard, une bande d'ocre éteint et une de
// terre sombre sous un trait d'horizon clair), dessinée une fois (512 px de large, à la proportion de la toile) et
// éclairée par la salle (MeshLambertMaterial). Des bandes calmes, ni disque ni couleur vive : au-dessus du canapé du
// commanditaire, un rond d'ocre et des bandes de rouille prenaient l'œil avant lui (une seule chose à regarder).
// Libérée avec la carte (disposeObject). Sans contexte 2D, la texture reste unie.
function textureDuTableau() {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = Math.round(512 * 1.3 / 2.4)
  const g = c.getContext('2d')
  const W = c.width, H = c.height
  if (g) {
    const ciel = g.createLinearGradient(0, 0, 0, H)
    ciel.addColorStop(0, '#16292c')
    ciel.addColorStop(0.62, '#24403e')
    ciel.addColorStop(1, '#101f22')
    g.fillStyle = ciel
    g.fillRect(0, 0, W, H)
    g.fillStyle = '#5a4728'
    g.fillRect(0, H * 0.62, W, H * 0.1)
    g.fillStyle = '#33251a'
    g.fillRect(0, H * 0.72, W, H * 0.07)
    g.strokeStyle = '#8f8872'
    g.lineWidth = 2
    g.beginPath()
    g.moveTo(W * 0.06, H * 0.62)
    g.lineTo(W * 0.94, H * 0.62)
    g.stroke()
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

// ─── Le salon de la villa (30 × 9 m), ouvert sur la rue par la baie ───
function salon() {
  // Le parquet, sa surface à y = 0 (les PNJ ont les pieds à 0) ; le plafond à 8 m ; le mur du fond ; le mur droit
  solide(box(30, 0.2, 9, 0x7a5a36, 0, -0.1, -20.5), 'sol')
  box(30, 0.3, 9, 0x15101e, 0, 8, -20.5)
  box(30, 8, 0.3, MUR_SALLE, 0, 4, -25)
  box(0.3, 8, 9, MUR_SALLE, 15, 4, -20.5)
  // Le mur gauche, percé en son milieu d'une double porte de 2,2 × 2,4 m (z de −21,6 à −19,4 ; écart 13 de la spec) : de
  // chaque place, la ligne droite vers la porte passe (3b.13). Le linteau, de 2,4 à 8 m, n'est pas un obstacle. Les murs
  // restent un maillage chacun : fusionnés, leur boîte englobante couvrirait la salle (les contrôles qui lisent la boîte
  // d'un solide, tests/npc.seated.test.js, y verraient un meuble partout)
  box(0.3, 8, 3.4, MUR_SALLE, -15, 4, -23.3)
  box(0.3, 8, 3.4, MUR_SALLE, -15, 4, -17.7)
  box(0.3, 5.6, 2.2, MUR_SALLE, -15, 5.2, -20.5)
  // Le chambranle, d'un bois clair, sur la face intérieure du mur et hors du passage : la porte se lit de loin
  blocs([
    { w: 0.06, h: 2.52, d: 0.12, x: -14.82, y: 1.26, z: -21.66 },
    { w: 0.06, h: 2.52, d: 0.12, x: -14.82, y: 1.26, z: -19.34 },
    { w: 0.06, h: 0.12, d: 2.44, x: -14.82, y: 2.46, z: -20.5 },
  ], 0x8a6a48, { surface: 'bois', ombre: false })
  // Le couloir d'entrée derrière la porte, sombre : son sol, son mur du fond en x = −18, son bout au fond ; côté rue, le
  // mur de la villa le ferme (villa())
  plane(3, 9, 0x2a2420, 0, -16.5, -20.5)
  box(0.3, 8, 9, 0x1a1418, -18, 4, -20.5)
  box(3, 8, 0.3, 0x1a1418, -16.5, 4, -25)
  // Le panneau ENTRÉE au-dessus de la porte, côté salon, d'un vert de sortie de secours
  panneau('ENTRÉE', {
    largeur: 1.2, hauteur: 0.3, x: -14.83, y: 2.75, z: -20.5, rotY: Math.PI / 2, fond: 0x0a2a10, encre: '#7dffa0',
  })

  // Le DJ, au fond un peu à droite : la table et son plateau (bois) ; ses enceintes de part et d'autre, à 20 cm de la
  // table comme avant ; une diode sur la face de chaque enceinte, une sous le plateau
  solide(box(5, 1.1, 1.2, 0x1a1a1a, 3, 0.55, -24), 'bois')
  solide(box(4.6, 0.15, 0.9, 0x222222, 3, 1.18, -24), 'bois')
  blocs([-0.2, 6.2].map(ex => ({ w: 1.0, h: 1.8, d: 0.8, x: ex, y: 0.9, z: -24 })), 0x111111, { surface: 'bois' })
  for (const [lx, ly, lz, c] of [[-0.2, 1.4, -23.58, 0xff2200], [6.2, 1.4, -23.58, 0x2244ff], [3, 0.8, -23.38, 0x00ff88]]) {
    const led = new THREE.Mesh(new THREE.CircleGeometry(0.12, 12), new THREE.MeshBasicMaterial({ color: c }))
    led.position.set(lx, ly, lz)
    add(led)
  }

  // Le bar, le long du mur droit : le meuble et son comptoir (bois, un obstacle) ; derrière lui, contre le mur, deux
  // étagères (bois) et leurs bouteilles (verre : la balle les traverse), fusionnées par couleur
  solide(box(1.2, 1.1, 7.4, 0x2a1a10, 13.2, 0.55, -20.5), 'bois')
  solide(box(1.4, 0.1, 7.6, 0x3a2810, 13.2, 1.15, -20.5), 'bois')
  blocs([1.5, 2.0].map(y => ({ w: 0.35, h: 0.04, d: 6, x: 14.675, y, z: -20.5 })), 0x2a1a10, { surface: 'bois', ombre: false })
  const COULEURS_BOUTEILLES = [0x2f6a26, 0x8a4a18, 0x5e2a6e, 0xb8a060]
  const parCouleur = COULEURS_BOUTEILLES.map(() => [])
  let k = 0
  for (const y of [1.52, 2.02]) {
    for (let z = -23.2; z <= -17.8 + 1e-9; z += 0.45) {
      const bouteille = new THREE.CylinderGeometry(0.055, 0.07, 0.3, 8).translate(14.66, y + 0.15, z)
      parCouleur[k % COULEURS_BOUTEILLES.length].push(bouteille)
      k++
    }
  }
  COULEURS_BOUTEILLES.forEach((c, i) => {
    fusionNonSolide(parCouleur[i], 'bouteilles', new THREE.MeshLambertMaterial({ color: c })).name = 'bouteilles'
  })

  // Les canapés, à gauche : celui du fond (le dossier contre le mur), tourné vers la baie ; le second dos à la baie.
  // Chacun : l'assise, le dossier posé sur le parquet, deux accoudoirs. Taillés sur la pose assise des invités (clip
  // Talk, le personnage posé sur le parquet : CANAPE, plus bas), pour que rien ne flotte ni ne se traverse : leurs
  // tibias tombent devant la face de l'assise, leurs pieds sur le parquet. Bois, trop bas pour que box() en fasse des
  // obstacles : déclarés à la main, du dos du dossier au bord de l'assise.
  // faceDossier : le z de la face du dossier qui regarde l'assise ; sens : +1, l'assise vers +Z (le canapé du fond), −1
  // vers −Z (celui de la baie)
  const canape = (faceDossier, sens, dDossier, couleur) => {
    const zAssise = faceDossier + sens * CANAPE.profondeur / 2
    blocs([
      { w: 4, h: CANAPE.assise, d: CANAPE.profondeur, x: -9.5, y: CANAPE.assise / 2, z: zAssise },
      { w: 4, h: CANAPE.dossier, d: dDossier, x: -9.5, y: CANAPE.dossier / 2, z: faceDossier - sens * dDossier / 2 },
      { w: 0.25, h: CANAPE.accoudoir, d: CANAPE.profondeur, x: -11.375, y: CANAPE.accoudoir / 2, z: zAssise },
      { w: 0.25, h: CANAPE.accoudoir, d: CANAPE.profondeur, x: -7.625, y: CANAPE.accoudoir / 2, z: zAssise },
    ], couleur, { surface: 'bois' })
    const [a, b] = [faceDossier - sens * dDossier, faceDossier + sens * CANAPE.profondeur]
    addObstacle({ minX: -11.5, maxX: -7.5, minZ: Math.min(a, b), maxZ: Math.max(a, b) })
  }
  canape(DOSSIER_FOND, 1, 0.5, 0x3a1a2a)      // le dossier de z = −24,85 (le mur) à −24,35, l'assise jusqu'à −23,8
  canape(DOSSIER_BAIE, -1, 0.4, 0x1a2a3a)     // le dossier de z = −16,3 à −16,7, l'assise jusqu'à −17,25
  // Le guéridon, au bout du canapé du fond
  solide(box(0.5, 0.5, 0.5, 0x2a2a2a, -12.2, 0.25, -24.0), 'bois')
  addObstacle({ minX: -12.45, maxX: -11.95, minZ: -24.25, maxZ: -23.75 })
  // Un tableau au-dessus du canapé du fond (de 1,8 à 3,3 m), dans son cadre de bois sombre : à ×6, la lunette tournée
  // vers le canapé ne montre plus un mur vide ; ses tons sourds restent sous ceux des visages et des polos
  solide(box(2.6, 1.5, 0.06, 0x1e140c, -9.5, 2.55, -24.82), 'bois')
  const toile = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.3), new THREE.MeshLambertMaterial({ map: textureDuTableau() }))
  toile.position.set(-9.5, 2.55, -24.785)
  add(toile)

  // La piste de danse : un plan de lumière au ras du parquet et son damier (ce qui brille de lui-même n'est jamais solide)
  const piste = new THREE.Mesh(new THREE.PlaneGeometry(10, 5),
    new THREE.MeshBasicMaterial({ color: 0x220033, transparent: true, opacity: 0.6 }))
  piste.rotation.x = -Math.PI / 2
  piste.position.set(0, 0.03, -20)
  add(piste)
  const carreaux = []
  for (let dx = -4; dx <= 4; dx += 2) {
    for (let dz = -2; dz <= 2; dz += 2) {
      if ((dx + dz) % 4 !== 0) continue
      carreaux.push(new THREE.PlaneGeometry(1.8, 1.8).rotateX(-Math.PI / 2).translate(dx, 0.04, -20 + dz))
    }
  }
  fusionNonSolide(carreaux, 'piste', new THREE.MeshBasicMaterial({ color: 0x440055, transparent: true, opacity: 0.5 }))

  // La boule à facettes, pendue au plafond par son fil
  const boule = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 12), new THREE.MeshLambertMaterial({ color: 0xdddddd }))
  boule.position.set(0, 6.5, -20)
  add(solide(boule, 'metal'))
  solide(box(0.04, 0.8, 0.04, 0x888888, 0, 7.45, -20, false), 'metal')

  // Les lumières du salon, aux places d'avant la tâche : cinq plafonniers blanc chaud, et par-dessus cinq projecteurs de
  // couleur, pendus au plafond (leur lumière, à 6 m, sur les danseurs). En candelas (three r185) : 16 et 6 au lieu de 1,6
  // et 1,8, qui n'ajoutaient à l'ambiante bleutée de la nuit que 0,14 sur une tête sous un plafonnier. Avec le parquet
  // clair (0x7a5a36 : sous des murs sombres, c'est le sol qui renvoie la lumière vers l'œil, 17 m plus haut), la fête
  // est le lieu le plus chaud et le plus clair de la vue, au milieu de la rue froide (une seule chose à regarder)
  for (let lx = -10; lx <= 10; lx += 5) {
    const plafonnier = new THREE.PointLight(0xfff0dd, 16, 22)
    plafonnier.position.set(lx, 5, -20)
    add(plafonnier)
  }
  const COULEURS_FETE = [0xff0066, 0x00ffcc, 0xff6600, 0x9900ff, 0x00aaff]
  COULEURS_FETE.forEach((c, i) => {
    const l = new THREE.PointLight(c, 6, 12)
    l.position.set(-10 + i * 5, 6, -20)
    add(l)
    const projecteur = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.35, 8), new THREE.MeshBasicMaterial({ color: c }))
    projecteur.position.set(-10 + i * 5, 7.675, -20)
    add(projecteur)
  })

  // Deux néons fixés au revers de la baie (5 mm derrière le verre : rien ne flotte), en haut du vitrage, rouge contre le
  // mur gauche, bleu au-dessus du bar, et leur lueur ; chacun entre deux montants. À 7,3 m, ils sont au-dessus de toute
  // ligne de vue de l'œil vers un invité (la tête d'un invité du fond de la salle se voit à travers la baie sous 5,3 m,
  // le haut du tableau sous 6,6 m) : à 4,5 m, le néon bleu cachait la tête de l'invité du bout du bar
  for (const [nx, ny, w, h, c] of [[-13.9, 7.3, 2, 0.5, 0xff2200], [11, 7.3, 3, 0.4, 0x0088ff]]) {
    const neon = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.15), new THREE.MeshBasicMaterial({ color: c }))
    neon.position.set(nx, ny, Z_BAIE - 0.08)
    add(neon)
    const l = new THREE.PointLight(c, 1.0, 5)
    l.position.set(nx, ny, -16)
    add(l)
  }
}

// ─── La villa côté rue : la baie, la façade, la plaque, ses voisins ───
function villa() {
  // La baie : une vitre de 30 × 7,9 m, du parquet au plafond, que la balle traverse en y laissant sa trace ; ses
  // montants (métal), placés hors des lignes de tir des places de la fête ; son cadre, en haut et en bas ; un obstacle
  // des PNJ le long d'elle (ils ne sortent pas par la vitre). Montants et cadre, dans le plan de la baie, sont un seul
  // maillage (blocs : un appel de dessin au lieu de cinq ; le budget de M6 est de 330 appels, la vue de départ en
  // comptait 331 avec un maillage par montant) ; de même les deux enceintes, les trois corniches, les deux parapets
  const baie = new THREE.Mesh(new THREE.PlaneGeometry(30, 7.9), verre(0.16))
  baie.position.set(0, 4, Z_BAIE)
  add(vitre(baie))
  blocs([
    ...[-12.8, -5.5, 5.5, 12.8].map(mx => ({ w: 0.08, h: 8, d: 0.12, x: mx, y: 4, z: Z_BAIE })),
    { w: 30, h: 0.05, d: 0.12, x: 0, y: 0.025, z: Z_BAIE },
    { w: 30, h: 0.05, d: 0.12, x: 0, y: 7.975, z: Z_BAIE },
  ], 0x0a0a12, { surface: 'metal' })
  addObstacle({ minX: -15, maxX: 15, minZ: -16.15, maxZ: -15.95 })

  // La façade sur la rue : au-dessus de la baie (de 8 à 18 m), et de part et d'autre du salon au rez-de-chaussée (elle
  // ferme le couloir d'entrée côté rue) ; sa corniche ; les fenêtres des étages, fusionnées, au-dessus de la plaque
  box(40, 10, 0.5, FACADE, 0, 13, -16)
  box(4.85, 8, 0.5, FACADE, -17.575, 4, -16)
  box(4.85, 8, 0.5, FACADE, 17.575, 4, -16)
  tamiser(fenetres(40, 18, 0.5, 0, -16, { faces: [1], premierEtage: 10.2, couleurLinteaux: 0x0c0c14 }), 0x3e3020, 0x10141c)
  // La plaque de la villa, en laiton, au-dessus de la baie (lisible à ×3 depuis l'atelier : des lettres d'une trentaine
  // de pixels en 1080p) ; elle ne brille pas, la nuit l'éclaire
  panneau('VILLA MOREAU', {
    largeur: 2.4, hauteur: 0.5, x: -10, y: 8.7, z: -15.72, fond: 0x6a5420, encre: '#f0e0b0', lumineux: false,
  })

  // Les immeubles voisins, de part et d'autre de la villa, façades alignées sur la sienne ; la corniche de la villa et
  // les leurs en un maillage, leurs deux parapets en un autre (tous au-dessus de 15 m)
  const voisins = [voisin(14, 15, 10, 0x2a2a34, -27, -21), voisin(14, 21, 10, 0x302e38, 27, -21)]
  blocs([{ w: 40.5, h: 0.35, d: 0.9, x: 0, y: 18.17, z: -16 }, ...voisins.map(v => v.corniche)], 0x2e2c30)
  blocs(voisins.map(v => v.parapet), 0x1e1e26)
}

// Les fenêtres des étages, tamisées : rideaux tirés, lampes basses. Les fenêtres de fenetres (0xffdd88 allumées) seraient
// les surfaces les plus vives de la vue de départ, au-dessus du salon : l'œil irait à elles avant la fête, qui est ce
// qu'on regarde (une seule chose à la fois).
function tamiser({ allumees, eteintes }, allumee, eteinte) {
  if (allumees) allumees.material.color.setHex(allumee)
  if (eteintes) eteintes.material.color.setHex(eteinte)
}

// Un immeuble voisin, tourné vers la rue (+Z) : le corps (un obstacle), ses fenêtres tamisées ; rend sa corniche et son
// parapet, que villa() fusionne avec ceux d'à côté
function voisin(w, h, d, couleur, x, z) {
  box(w, h, d, couleur, x, h / 2, z)
  tamiser(fenetres(w, h, d, x, z, { faces: [1], couleurLinteaux: 0x1a1a22 }), 0x33281a, 0x0e1218)
  return {
    corniche: { w: w + 0.5, h: 0.35, d: d + 0.5, x, y: h + 0.17, z },
    parapet: { w: w + 0.2, h: 0.5, d: d + 0.2, x, y: h + 0.55, z },
  }
}

// ─── La rue de 29,5 m entre les deux façades ───
function rue() {
  plane(200, 200, 0x1a1a1a, -0.05)
  plane(200, 18, 0x222226, -0.04, 0, -1.25)                 // la chaussée, de z = −10,25 à 7,75
  box(200, 0.15, 5.75, 0x2e2e32, 0, 0.025, -13.125)          // le trottoir côté villa, de z = −16 à −10,25
  box(200, 0.15, 5.75, 0x2e2e32, 0, 0.025, 10.625)           // le trottoir côté tireur, de z = 7,75 à 13,5
  // La ligne médiane, en tirets de peinture mate (MeshLambertMaterial : une lumière brillerait dans la nuit)
  const tirets = []
  for (let x = -57; x <= 57; x += 6) {
    tirets.push(new THREE.PlaneGeometry(3, 0.15).rotateX(-Math.PI / 2).translate(x, -0.035, -1.25))
  }
  fusionNonSolide(tirets, 'marquage', new THREE.MeshLambertMaterial({ color: 0x6a6a62 })).receiveShadow = true
  // Deux lampadaires côté villa : un fût de métal de 5,95 m posé sur le trottoir, qui porte l'ampoule (rien ne flotte)
  for (const lx of [-14, 14]) {
    solide(cylinder(0.08, 0.1, 5.95, 0x666666, lx, 3.075, -14.5), 'metal')
    addObstacle({ minX: lx - 0.1, maxX: lx + 0.1, minZ: -14.6, maxZ: -14.4 })
    lampe(lx, 6.2, -14.5, { candelas: 4, portee: 12 })
  }
  // Une voiture garée côté villa, contre le trottoir (10 cm de la bordure), ses roues sur la chaussée (4 cm sous le
  // pas des trottoirs, où car() la poserait) ; deux arbres côté tireur
  car(-3, -9.2, 0x2a2a35, Math.PI / 2).position.y = -0.04
  tree(-12, 11)
  tree(12, 11)
}

// ─── L'immeuble du tireur, reculé de 9 m, et l'atelier sous verrière sur son toit ───
function atelier() {
  box(22, 16, 7, 0x111118, 0, 8, 17)                          // x de −11 à 11, z de 13,5 à 20,5
  box(22, 0.3, 7, 0x1a1a22, 0, 16.3, 17)                      // la dalle du toit, dessus à 16,45 m
  fenetres(22, 16, 7, 0, 17, { faces: [-1], couleurLinteaux: 0x0e0e14 })   // linteaux fusionnés jusqu'à 13,5 m

  // L'atelier, au bord avant du toit, large de 6 m (x de −3 à 3), profond de 3,4 m (z de 13,6 à 17). Devant : l'allège
  // (pierre, de 16,45 à 16,95 m), quatre montants et la traverse à 18,2 m (métal, chacun son maillage : ils sont à moins
  // de 3 m de l'œil, dont la vérification lit les boîtes) ; entre les montants du milieu, l'ouverture sans verre, par
  // laquelle Viktor tire ; de part et d'autre, deux vitrages. Le panneau de l'ouverture est relevé au-dessus de la
  // traverse, à 60° (hors du champ). Aucun ne porte d'ombre.
  box(6, 0.5, 0.2, 0x1a1a22, 0, 16.7, Z_ATELIER, false)
  for (const mx of [-3, -0.9, 0.9, 3]) solide(box(0.06, 1.25, 0.06, 0x0a0a0a, mx, 17.575, Z_ATELIER, false), 'metal')
  solide(box(6, 0.06, 0.06, 0x0a0a0a, 0, 18.2, Z_ATELIER, false), 'metal')
  // La verrière : le toit vitré incliné de la traverse (z = 13,6, y = 18,2) au fond (z = 17, y = 19,6), ses chevrons de
  // métal tous les 2 m (aucun au-dessus de l'œil : la boîte d'un chevron incliné l'engloberait à 0,57 m, la traverse
  // reste le solide le plus proche, à 0,81 m), les montants du fond et le faîte ; les côtés et le fond vitrés
  const L = Math.hypot(3.4, 1.4), pente = Math.atan2(1.4, 3.4)
  for (const cx of [-3, -1, 1, 3]) {
    const chevron = solide(box(0.05, 0.05, L, 0x0a0a0a, cx, 18.9, 15.3, false), 'metal')
    chevron.rotation.x = -pente
  }
  for (const mx of [-3, 3]) solide(box(0.06, 3.15, 0.06, 0x0a0a0a, mx, 18.025, 17, false), 'metal')
  solide(box(6, 0.06, 0.06, 0x0a0a0a, 0, 19.6, 17, false), 'metal')
  // Le verre de l'atelier, d'un seul maillage : les deux vitrages avant, le panneau relevé, le toit, les côtés, le fond
  const cote = new THREE.Shape([[0, TOIT], [3.4, TOIT], [3.4, 19.6], [0, 18.2]].map(([u, v]) => new THREE.Vector2(u, v)))
  const vitrages = [
    new THREE.PlaneGeometry(2.04, 1.25).translate(-1.95, 17.575, Z_ATELIER),
    new THREE.PlaneGeometry(2.04, 1.25).translate(1.95, 17.575, Z_ATELIER),
    new THREE.PlaneGeometry(1.8, 1.25).rotateX(-Math.PI / 6)
      .translate(0, 18.2 + 0.625 * Math.sin(Math.PI / 3), Z_ATELIER - 0.625 * Math.cos(Math.PI / 3)),
    new THREE.PlaneGeometry(6, L).rotateX(Math.PI / 2 - pente).translate(0, 18.9, 15.3),
    new THREE.ShapeGeometry(cote).rotateY(-Math.PI / 2).translate(-3, 0, Z_ATELIER),
    new THREE.ShapeGeometry(cote).rotateY(-Math.PI / 2).translate(3, 0, Z_ATELIER),
    new THREE.PlaneGeometry(6, 19.6 - TOIT).translate(0, (19.6 + TOIT) / 2, 17),
  ]
  vitre(fusionNonSolide(vitrages, 'atelier', verre(0.1)))
  // Le chevalet du peintre, derrière l'œil : trois pieds et la tablette (bois), la toile
  fusionNonSolide([
    new THREE.BoxGeometry(0.04, 1.7, 0.04).rotateX(0.12).translate(1.45, TOIT + 0.83, 16.0),
    new THREE.BoxGeometry(0.04, 1.7, 0.04).rotateX(0.12).translate(2.05, TOIT + 0.83, 16.0),
    new THREE.BoxGeometry(0.04, 1.6, 0.04).rotateX(-0.35).translate(1.75, TOIT + 0.77, 16.35),
    new THREE.BoxGeometry(0.8, 0.04, 0.08).translate(1.75, TOIT + 0.85, 15.96),
  ], 'chevalet', new THREE.MeshLambertMaterial({ color: 0x6a4a2a }))
  const toile = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.9, 0.03), new THREE.MeshLambertMaterial({ color: 0xcfc6b4 }))
  toile.position.set(1.75, TOIT + 1.33, 15.93)
  toile.rotation.x = 0.12
  add(toile)
}

// Les places de la fête (ancres places) : { nom: { x, z, cap, assise?, debout? } }.
function placesDeLaFete() {
  const places = {}
  const versLaPiste = (x, z) => Math.atan2(0 - x, -20 - z)
  for (const [k, x] of [-4, -2, 0, 2, 4].entries()) {
    places[`danse${k + 1}`] = { x, z: -21.3, cap: versLaPiste(x, -21.3) }
    places[`danse${k + 6}`] = { x, z: -18.7, cap: versLaPiste(x, -18.7) }
  }
  for (const [k, z] of [-22.5, -21, -19.5, -18].entries()) places[`bar${k + 1}`] = { x: 11.7, z, cap: Math.PI / 2 }
  places.dj1 = { x: 1.5, z: -22.4, cap: Math.PI / 2 }
  places.dj2 = { x: 4.5, z: -22.4, cap: Math.PI / 2 }
  places.baie1 = { x: 6.5, z: -17, cap: Math.PI / 2 }
  places.baie2 = { x: 9, z: -17, cap: Math.PI / 2 }
  // Assis : les hanches à CANAPE.dos du dossier (z = −24,05 et −17), le personnage posé sur le parquet (assise 0 : la
  // pose assise a ses pieds au sol et son bassin à la hauteur de l'assise du canapé)
  for (const [k, x] of [-10.7, -9.5, -8.3].entries()) {
    places[`assis${k + 1}`] = { x, z: DOSSIER_FOND + CANAPE.dos, assise: 0, debout: [0, 1.2], cap: 0 }
    places[`assis${k + 4}`] = { x, z: DOSSIER_BAIE - CANAPE.dos, assise: 0, debout: [0, -1.2], cap: Math.PI }
  }
  return places
}

export function buildMapParty() {
  clear()
  // Nuit : ambiante bleutée, lune froide ; le ciel de la couleur de la brume du profil
  setLighting({ ambientI: 0.85, sunI: 0.55, fillI: 0.4, sunColor: 0x8fa0cc, ambColor: 0x93a2c6 })
  scene.background = new THREE.Color(0x0a0a14)

  rue()
  salon()
  villa()
  atelier()

  // groundY : la surface du parquet (les pieds des PNJ) ; acoustics : le tireur est dans l'atelier vitré, écho court et
  // sourd ; ancres : les lieux nommés que la mission cite (src/campaign/missions/m6.js ; sortes décrites dans son index.js)
  return {
    groundY: 0,
    acoustics: 'interieur',
    ancres: {
      oeil: [0, 17.6, 14.2],                                        // 0,6 m derrière l'ouverture de l'atelier
      regard: [0, 1.65, -20],                                       // le milieu de la piste, à hauteur de tête
      zone: { minX: -14, maxX: 14, minZ: -24.5, maxZ: -16.5 },      // le salon
      // Les 24 places de la fête à rôles fixes (plan du sous-lot 3b, tâche 3b.12 ; src/campaign/party.js), citées par la
      // mission : dix danseurs sur la piste, tournés vers son milieu (0 ; −20) ; quatre au bar et deux au DJ, de profil
      // (cap π/2 : tournés vers +X, leur côté droit vers le tireur) ; deux debout côté baie, de même ; six sur les deux
      // canapés, les hanches à 0,3 m du dossier, posés sur le parquet (assise 0 : la pose assise a les pieds au sol et le
      // bassin sur l'assise du canapé, CANAPE), et levés pour fuir 1,2 m devant leur place (debout : pas en x et z, m),
      // hors de l'assise élargie (celui du fond tourné vers la baie et le tireur, celui de la baie dos à elle). Le
      // commanditaire est tiré à l'une des 14 places des non-danseurs ; un téléphone à l'oreille droite ne s'y cache
      // jamais derrière la tête.
      places: placesDeLaFete(),
      // La double porte du mur gauche : le point de sortie, 0,6 m au-delà du mur, au milieu de la porte (citée en 3b.13)
      sorties: { porte: { x: -15.6, z: -20.5 } },
      abris: {},
    },
  }
}
