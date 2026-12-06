import { describe, it, expect, vi } from 'vitest'
import * as THREE from 'three'

// Contrôle des postes des cartes réécrites (spec du lot 3, §2 « 3b », Tests 3b ; plan du sous-lot 3b, tâche 3b.7 ;
// contraintes globales des plans du lot 3, « Postes » et « Lignes droites »). Une entrée par mission réécrite : M1 au
// sous-lot 3b (3b.7), puis M2 (3b.9) et M6 (3b.11) ; 3c y ajoute M3 et M4, 3d M5. Pour chaque entrée, la vraie carte
// (src/maps/), construite sous 20 graines comme la route ?memtest=1, et la vraie mission (missionFor, ses lieux par
// resoudreAncres) passent par les contrôles de src/maps/controle.js (tâche 3b.2) :
// - l'œil n'est dans aucun solide, et aucun solide n'est à moins de near + 0,1 m (oeilDegage) ;
// - aucun solide fusionné à moins de 3 m de l'œil (fusionnesPres) : sa boîte ne dirait plus où est le solide ;
// - aucun solide entre l'œil et les points que la mission doit laisser voir (lignesDeTir) ;
// - aucun PNJ n'apparaît dans un obstacle élargi de 0,35 m, sur 50 montages au hasard (apparitionsLibres), les options
//   de chaque PNJ prises à src/campaign/apparitions.js comme mountLevel ;
// - la distance de l'œil au point de référence (le regard du poste) est celle qu'annonce Anton à ±10 % (ecartALAnnonce) ;
// - la lampe de la mission éclaire son point (eclairement), et la carte garde au plus 8 PointLight (risque 3 du §5 : la
//   nuit lisible sans marqueur ; chaque PointLight compte dans chaque shader de la carte).
//
// M1 (tâche 3b.7) : le toit d'en face, la rue en travers, le marché de nuit. L'œil en (10 ; 14,2 ; 26,1) derrière le
// muret côté rue ; l'allée entre les deux rangées d'étals, où Markov marche et téléphone (3b.8), se voit d'un bout à
// l'autre, à hauteur de poitrine et de tête ; le point d'appel (2 ; 0 ; −1), sous sa lampe de 8 cd, à 31,1 m de l'œil
// pour 31 annoncés.
// Témoin : la carte et la mission d'avant la tâche (l'œil à 8 m au-dessus de la route, sans regard, des voitures dans la
// zone, un kiosque, 18 arbres tirés au hasard, six lampadaires de 1,2 cd), vues rouges (journal de la tâche).
//
// M2 (tâche 3b.9) : la place de nuit vue du toit de 18 m. L'œil en (0 ; 19,35 ; 22,15), 0,35 m au-dessus du muret ;
// l'encaissement devant la boucherie, où Luc et Marc se tiennent (x de −3 à −1, z de −20,5 à −18,5), se voit des genoux à
// la tête ; le regard, son milieu à hauteur de poitrine, à 45,48 m en oblique pour 42 annoncés (41,70 à l'horizontale),
// sous la lumière chaude de la vitrine. Pour la paire des frères (3b.10, règle « Lignes droites ») : où que Luc soit dans
// l'encaissement et quel que soit son cap, les places de Marc à 1,2 m de lui sont libres, le rattrapage de Marc en ligne
// droite ne rencontre aucun obstacle, et la ligne droite de chacun vers l'embouchure de la ruelle passe devant l'étal et
// la boucherie : (9,48 ; −23,07) depuis la tâche 3b.10, (9 ; −22,92) reculé du rayon d'atteinte d'une sortie
// (FUITE.rayonArriveeM, 0,5 m) le long de l'axe qui vient du milieu de l'encaissement.
// Témoins : la carte et la mission d'avant la tâche (l'œil dans la dalle et le muret, 31,5 m pour 42, lampadaires de
// 1,2 cd, ni encaissement ni ruelle), vues rouges ; la boucherie et l'étal au premier jet du plan (un mètre plus près de
// la place), rejoués plus bas sur les obstacles de la vraie carte avancés d'un mètre.
//
// M6 (tâche 3b.11) : la villa Moreau vue de l'atelier sous verrière, sur le toit de l'immeuble d'en face, reculé de 9 m.
// L'œil en (0 ; 17,6 ; 14,2), 0,6 m derrière l'ouverture de l'atelier (sans verre, de x = −0,9 à 0,9, de l'allège à
// 16,95 m à la traverse à 18,2 m) ; la salle se voit à travers la baie vitrée (une vitre : la balle la traverse, sa
// traversée est relevée), entre les montants. Les places des 14 invités qui ne dansent pas (4 au bar, 2 au DJ, 2 debout
// côté baie, 6 sur les deux canapés : la fête de 3b.12, écrites ici dès 3b.11) et le canapé du commanditaire se voient
// des hanches à la tête ; le regard, le milieu de la piste à hauteur de tête, à 37,74 m pour 38 annoncés. La cible
// assise compte par son point debout (le pas debout de sa place) : assise, elle est dans la banquette, c'est voulu.
// Témoin : la carte et la mission d'avant la tâche (l'œil dans le volume de l'immeuble du tireur, 25,7 m pour 38, la
// cible née dans le canapé et levée à 0,5 m, contre la table basse), vues rouges.
// Tâche 3b.12 : la fête à rôles fixes. L'entrée M6 passe sur les 24 places de la carte (ancres places) : les lignes de
// tir des 14 non-danseurs (lues sur la carte : debout, des hanches à la tête ; assis, du ventre à la tête), et les
// apparitions de la fête telle que mountLevel la monte (invitesDeLaFete, optionsDInvite, la cible par optionsDeCible à
// sa place tirée ; un invité assis compte, comme la cible, par son point debout). Témoin : le canapé côté baie tourné
// face à la baie (son pas debout en z = −16,1, dans l'obstacle de la baie), remis le temps d'une passe, vu rouge.

// Les cartes posent leurs objets dans la scène du jeu : une vraie THREE.Scene ici, sans rendu.
vi.mock('../src/scene.js', async () => {
  const THREE = await import('three')
  return { scene: new THREE.Scene(), setLighting: () => {}, camera: new THREE.PerspectiveCamera(), sun: new THREE.DirectionalLight() }
})

const { scene } = await import('../src/scene.js')
const { MAP_BUILDERS, solidMeshes, getObstacles, clearMap } = await import('../src/maps/index.js')
const { withSeed } = await import('../src/gfx/memtest.js')
const { missionFor, resoudreAncres, nombreDeCivils } = await import('../src/campaign/missions/index.js')
const { optionsDeCible, optionsDeGarde, optionsDeCivil, nombreDeGardes } = await import('../src/campaign/apparitions.js')
const { creerRoutine, pointDuSuiveur } = await import('../src/campaign/routines.js')
const { invitesDeLaFete, optionsDInvite, roleDePlace } = await import('../src/campaign/party.js')
const { oeilDegage, fusionnesPres, lignesDeTir, apparitionsLibres, cheminsLibres, ecartALAnnonce, eclairement } = await import('../src/maps/controle.js')

const GRAINES = 20
const MONTAGES = 50

// Points [x, y, z] d'une grille : x de x0 à x1 par pas, chaque z, chaque hauteur.
function grille([x0, x1, pas], zs, ys) {
  const out = []
  for (let x = x0; x <= x1 + 1e-9; x += pas) for (const z of zs) for (const y of ys) out.push([Math.round(x * 100) / 100, y, z])
  return out
}

// Les places des 14 invités de M6 qui ne dansent pas (plan du sous-lot 3b, tâche 3b.12 ; ancres de la carte à partir
// de cette tâche) : [x, z]. Debout : quatre au bar, deux au DJ, deux côté baie ; assis : trois sur le canapé du fond,
// trois sur le canapé côté baie.
const PLACES_M6_DEBOUT = [
  [11.7, -22.5], [11.7, -21], [11.7, -19.5], [11.7, -18], [1.5, -22.4], [4.5, -22.4], [6.5, -17], [9, -17],
]
// Assis : les hanches à 0,3 m du dossier depuis la relecture de 3b.12 (avant, z = −23,75 et −17,3).
const PLACES_M6_ASSIS = [[-10.7, -24.05], [-9.5, -24.05], [-8.3, -24.05], [-10.7, -17], [-9.5, -17], [-8.3, -17]]

// Une entrée par mission réécrite. lignes : les points que l'œil doit voir ; lampe : le point qu'une lampe de la mission
// éclaire, et l'éclairement voulu (unités de three r185, comparable à l'ambiante de nuit, 0,85), ou null ; maxLumieres :
// le nombre de PointLight que la carte garde au plus (8 par défaut).
const POSTES = [
  {
    numero: 1,
    // L'allée entre les deux rangées d'étals (x de −1,6 à 8,4 par 0,5 m, trois lignes, de la poitrine à la tête) et le
    // point d'appel (2 ; 0 ; −1), du bas du corps à la tête
    lignes: [...grille([-1.6, 8.4, 0.5], [-1.6, -1.0, -0.4], [1.0, 1.4, 1.8]), [2, 0.7, -1], [2, 1.2, -1], [2, 1.7, -1]],
    lampe: { point: [2, 1.2, -1], min: 1.0 },
    // Le garde du corps de Markov (tâche 3b.8) : pour Markov sur la grille de l'allée (x de −1,6 à 8,4 par 0,25 m, trois
    // lignes) et ses deux caps (le long de l'allée), chaque place de son suiveur (pointDuSuiveur, le décalage de la
    // mission et son symétrique devant lui)
    garde: { grille: [[-1.6, 8.4, 0.25], [-1.1, -1.0, -0.9]], caps: [Math.PI / 2, -Math.PI / 2] },
  },
  {
    numero: 2,
    // L'encaissement devant la boucherie (x de −3 à −1, z de −20,5 à −18,5 par 0,5 m), des genoux à la tête
    lignes: grille([-3, -1, 0.5], [-20.5, -20, -19.5, -19, -18.5], [0.5, 1.0, 1.5, 1.8]),
    lampe: { point: [-2, 1.2, -19.5], min: 1.0 },
    // La paire des frères (tâche 3b.10) : Luc sur la grille de l'encaissement (pas de 0,25 m), à 24 caps (tous les 15°) ;
    // Marc à 1,2 m de lui, à sa droite ou à sa gauche ; l'embouchure de la ruelle, la sortie de la carte
    paire: { zone: 'encaissement', pas: 0.25, caps: 24, decalage: 1.2, sortie: 'ruelle' },
  },
  {
    numero: 6,
    // Les places des 14 invités qui ne dansent pas (la fête de 3b.12), lues sur la carte : debout, des hanches à la tête ;
    // assis, du ventre à la tête (posés sur le parquet depuis la relecture de 3b.12 : le ventre vers 0,8 m, la tête vers
    // 1,15 m) ; la cible en est une, tirée à chaque montage
    lignes: ancres => Object.entries(ancres.places).filter(([nom]) => roleDePlace(nom) !== 'danse')
      .flatMap(([, p]) => (p.assise != null ? [0.8, 1.05, 1.3] : [1.0, 1.35, 1.7]).map(y => [p.x, y, p.z])),
    // Une salle de fête : ses lumières sont celles du jeu d'avant la tâche (cinq plafonniers, cinq projecteurs de
    // couleur), les néons et les deux lampadaires côté villa ; aucune lampe de mission ne vise un point, l'ambiante de la
    // carte éclaire la salle
    lampe: null,
    maxLumieres: 14,
  },
]

// La carte de la mission sous chaque graine, avec ce que les contrôles lisent : ses lieux, ses solides, ses obstacles,
// ses lumières. Les listes sont gardées : clear() en refait de neuves pour la carte suivante.
function cartes(numero) {
  const m = missionFor(numero)
  return Array.from({ length: GRAINES }, (_, k) => {
    const info = withSeed(1000 + k, MAP_BUILDERS[numero - 1])
    const lumieres = []
    scene.traverse(o => { if (o.isLight) lumieres.push(o) })
    scene.updateMatrixWorld(true)
    return { graine: 1000 + k, info, lieux: resoudreAncres(m, info.ancres), solides: solidMeshes().slice(), obstacles: getObstacles(), lumieres }
  })
}

// Un montage comme mountLevel (src/main.js) : chaque cible (sa routine créée avant elle), chaque garde, chaque civil, par
// les options de src/campaign/apparitions.js, sur les obstacles de la carte ; la fête (tâche 3b.12) : la cible à la
// place que tire invitesDeLaFete, chaque invité par optionsDInvite, au lieu des civils. Rend les points d'apparition,
// nommés ; un PNJ assis (sa place a un pas debout) compte par le point où il se lève. Un meneur de suiveur est relu sur
// les options de sa cible (sa place et son cap).
function montage(m, lieux, obstacles, random) {
  const commun = { random, obstacles, groundY: 0, allure: m.allure, sideFlee: m.fuite === 'laterale', marqueurs: m.marqueurs, civilColors: [0x7a6aaa] }
  const points = [], cibles = []
  const meneur = o => ({ mesh: { position: { x: o.x, z: o.z }, rotation: { y: o.cap } }, alive: true, state: 'walk', speed: m.allure.cibles })
  const routineDe = (def, zone, vitesseMS) => (def ? creerRoutine(def, lieux, {
    random, meneur: def.type === 'suiveur' ? meneur(cibles[def.meneur]) : null, vitesseMS, zone: zone ? lieux.zones[zone] : null,
  }) : null)
  const fete = m.casting.fete
    ? invitesDeLaFete(lieux.places, { random, fete: m.casting.fete, cible: m.casting.cibles[0], placeImposee: null }) : null
  m.casting.cibles.forEach((entree, i) => {
    const c = fete && i === 0 ? { ...entree, place: fete.cible } : entree
    const o = optionsDeCible(c, i, lieux, commun, routineDe(c.routine, c.zone, m.allure.cibles))
    cibles.push(o)
    // Une cible assise (sa place a un pas debout) est dans la banquette, c'est voulu : compte le point où elle se lève
    if (o.standUp) points.push({ nom: `cible ${i}, debout`, x: o.x + o.standUp[0], z: o.z + o.standUp[1] })
    else points.push({ nom: `cible ${i}`, x: o.x, z: o.z })
  })
  const gardes = m.casting.gardes
  for (let i = 0; i < nombreDeGardes(gardes); i++) {
    const e = gardes.entrees?.[i]
    const o = optionsDeGarde(gardes, i, lieux, commun, routineDe(e?.routine, e?.zone, m.allure.gardes))
    points.push({ nom: `garde ${i}`, x: o.x, z: o.z })
  }
  if (fete) {
    for (const [i, invite] of fete.invites.entries()) {
      const o = optionsDInvite(invite, lieux.places[invite.place], commun, i)
      if (o.standUp) points.push({ nom: `invité en ${invite.place}, debout`, x: o.x + o.standUp[0], z: o.z + o.standUp[1] })
      else points.push({ nom: `invité en ${invite.place}`, x: o.x, z: o.z })
    }
    return points
  }
  const n = nombreDeCivils(m.casting.civils, random)
  for (let i = 0; i < n; i++) {
    const o = optionsDeCivil(m, i, lieux, commun)
    points.push({ nom: `civil ${i}`, x: o.x, z: o.z })
  }
  return points
}

describe.each(POSTES)('poste de M$numero', ({ numero, lignes: lignesDuPoste, lampe, maxLumieres = 8 }) => {
  const m = missionFor(numero)
  const lesCartes = cartes(numero)
  clearMap()
  // Les points à voir : écrits dans l'entrée, ou lus sur les ancres de la carte (M6 : ses places)
  const lignesDe = c => (typeof lignesDuPoste === 'function' ? lignesDuPoste(c.info.ancres) : lignesDuPoste)
  const lignes = lignesDe(lesCartes[0])

  it('l\'œil n\'est dans aucun solide, et aucun solide n\'est à moins de near + 0,1 m', () => {
    for (const c of lesCartes) expect(oeilDegage(c.lieux.oeil, c.solides, m.profil.near), `graine ${c.graine}`).toEqual([])
  })

  it('aucun solide fusionné à moins de 3 m de l\'œil', () => {
    for (const c of lesCartes) expect(fusionnesPres(c.lieux.oeil, c.solides), `graine ${c.graine}`).toEqual([])
  })

  it(`aucun solide entre l'œil et les ${lignes.length} points que la mission laisse voir`, () => {
    for (const c of lesCartes) expect(lignesDeTir(c.lieux.oeil, lignesDe(c), c.solides), `graine ${c.graine}`).toEqual([])
  })

  it(`aucune apparition dans un obstacle, sur ${MONTAGES} montages`, () => {
    for (let j = 0; j < MONTAGES; j++) {
      const c = lesCartes[j % GRAINES]
      const points = withSeed(2000 + j, () => montage(m, c.lieux, c.obstacles, Math.random))
      expect(points.length).toBeGreaterThan(0)
      expect(apparitionsLibres(points, c.obstacles), `montage ${j}, carte de la graine ${c.graine}`).toEqual([])
    }
  })

  it(`la distance de l'œil au regard du poste : ${m.zero} m annoncés, à ±10 %`, () => {
    for (const c of lesCartes) {
      expect(c.lieux.regard, 'le poste regarde un point').toBeTruthy()
      const ecart = ecartALAnnonce(c.lieux.oeil, c.lieux.regard, m.zero)
      expect(Math.abs(ecart), `écart de ${(ecart * 100).toFixed(1)} %`).toBeLessThanOrEqual(0.10)
    }
  })

  it.runIf(!!lampe)(`la lampe de la mission éclaire (${lampe?.point.join(' ; ')}) d'au moins ${lampe?.min}`, () => {
    for (const c of lesCartes) {
      expect(eclairement(c.lumieres, lampe.point), `graine ${c.graine}`).toBeGreaterThanOrEqual(lampe.min)
    }
  })

  it(`la carte a au plus ${maxLumieres} PointLight`, () => {
    for (const c of lesCartes) {
      expect(c.lumieres.filter(l => l.isPointLight).length, `graine ${c.graine}`).toBeLessThanOrEqual(maxLumieres)
    }
  })

  // Le suiveur d'une cible (routine suiveur d'une entrée de garde) : chaque place qu'il peut prendre auprès d'elle est
  // libre, et le segment de la cible à cette place aussi (règle « Lignes droites » : il la rejoint sans contourner)
  it.runIf(!!POSTES.find(p => p.numero === numero).garde)('les places du garde qui suit sa cible, et ses chemins vers elles, sont libres', () => {
    const suivi = m.casting.gardes.entrees?.find(e => e.routine?.type === 'suiveur')
    expect(suivi?.routine, 'un garde de la mission suit sa cible').toBeTruthy()
    for (const c of lesCartes) expect(placesDuGarde(numero, suivi.routine.decalage, c.obstacles), `graine ${c.graine}`).toEqual([])
  })

  // La paire des frères de M2 (3b.10 : le suiveur à 1,2 m, la fuite vers la ruelle en ligne droite)
  const paire = POSTES.find(p => p.numero === numero).paire
  it.runIf(!!paire)('les places du frère qui suit l\'autre sont libres, où qu\'il soit dans l\'encaissement et quel que soit son cap', () => {
    for (const c of lesCartes) expect(defautsDeLaPaire(paire, c.info.ancres, c.obstacles).places, `graine ${c.graine}`).toEqual([])
  })
  it.runIf(!!paire)('aucun obstacle n\'entre dans l\'encaissement élargi de la distance du suiveur : il rattrape l\'autre en ligne droite', () => {
    for (const c of lesCartes) expect(defautsDeLaPaire(paire, c.info.ancres, c.obstacles).rattrapage, `graine ${c.graine}`).toEqual([])
  })
  it.runIf(!!paire)('de chaque point de l\'encaissement et de chaque place du suiveur, la ligne droite vers la sortie est libre', () => {
    for (const c of lesCartes) expect(defautsDeLaPaire(paire, c.info.ancres, c.obstacles).chemins, `graine ${c.graine}`).toEqual([])
  })
})

// Les défauts de la paire d'une carte (paire : l'entrée de POSTES ; ancres : celles de la carte ; obstacles : les siens).
// places : les places du suiveur (pointDuSuiveur, à ±decalage à droite) dans un obstacle élargi de 0,35 m, le meneur sur
// la grille de sa zone (bords compris) à chacun des caps ; rattrapage : les obstacles élargis de 0,35 m qui recoupent sa
// zone élargie de decalage (le suiveur, toujours à decalage de son meneur, ne sort pas de ce rectangle : s'il est libre,
// tout rattrapage en ligne droite l'est) ; chemins : les segments de chaque point de la grille et de chaque place du
// suiveur à la sortie, coupés par un obstacle élargi (cheminsLibres).
function defautsDeLaPaire({ zone, pas, caps, decalage, sortie }, ancres, obstacles) {
  const z = ancres.zones[zone], s = ancres.sorties[sortie]
  const points = [], places = []
  for (let x = z.minX; x <= z.maxX + 1e-9; x += pas) for (let zz = z.minZ; zz <= z.maxZ + 1e-9; zz += pas) {
    const p = { x: Math.round(x * 100) / 100, z: Math.round(zz * 100) / 100 }
    points.push({ nom: `meneur en (${p.x} ; ${p.z})`, ...p })
    for (let k = 0; k < caps; k++) {
      const cap = k * 2 * Math.PI / caps
      for (const cote of [1, -1]) {
        const q = pointDuSuiveur({ ...p, cap }, [cote * decalage, 0])
        places.push({ nom: `suiveur du meneur en (${p.x} ; ${p.z}), cap ${Math.round(cap * 180 / Math.PI)}°, ${cote > 0 ? 'à droite' : 'à gauche'}`, x: q.x, z: q.z })
      }
    }
  }
  const r = { minX: z.minX - decalage, maxX: z.maxX + decalage, minZ: z.minZ - decalage, maxZ: z.maxZ + decalage }
  const rattrapage = obstacles.filter(o => o.minX - 0.35 < r.maxX && o.maxX + 0.35 > r.minX && o.minZ - 0.35 < r.maxZ && o.maxZ + 0.35 > r.minZ)
    .map(o => `obstacle (${o.minX.toFixed(2)} ; ${o.minZ.toFixed(2)}) à (${o.maxX.toFixed(2)} ; ${o.maxZ.toFixed(2)}) dans la zone élargie`)
  const chemins = cheminsLibres([...points, ...places].map(p => ({ nom: p.nom, de: [p.x, p.z], vers: [s.x, s.z] })), obstacles)
  return { places: apparitionsLibres(places, obstacles), rattrapage, chemins }
}

// Les défauts des places du garde qui suit une cible (decalage : [à sa droite, devant elle], m) : la cible sur la grille
// de l'entrée, à chacun de ses caps ; les places du décalage et de son symétrique (placeLaPlusProche, src/campaign/
// routines.js), puis le segment de la cible à chacune.
function placesDuGarde(numero, [droite, devant], obstacles) {
  const { grille: [xs, zs], caps } = POSTES.find(p => p.numero === numero).garde
  const places = [], segments = []
  for (const [x] of grille(xs, [0], [0])) for (const z of zs) for (const cap of caps) {
    for (const sv of devant ? [1, -1] : [1]) for (const sd of droite ? [1, -1] : [1]) {
      const p = pointDuSuiveur({ x, z, cap }, [sd * droite, sv * devant])
      const nom = `garde de la cible en (${x} ; ${z}), cap ${cap.toFixed(2)}`
      places.push({ nom, x: p.x, z: p.z })
      segments.push({ nom, de: [x, z], vers: [p.x, p.z] })
    }
  }
  return [...apparitionsLibres(places, obstacles), ...cheminsLibres(segments, obstacles)]
}

// Témoin des places du garde de M1 (tâche 3b.8) : à côté de Markov (décalage [1,8 ; 0], à sa droite ou à sa gauche, dans
// les comptoirs des étals), au lieu de derrière lui ou devant lui dans l'allée : rouge.
describe('M1 : témoin des places du garde', () => {
  it('le garde à côté de Markov (décalage [1,8 ; 0]) tombe dans les comptoirs : relevé', () => {
    const info = withSeed(1000, MAP_BUILDERS[0])
    const defauts = placesDuGarde(1, [1.8, 0], getObstacles())
    clearMap()
    expect(defauts.length, 'places dans les comptoirs').toBeGreaterThan(0)
    expect(info.ancres.zones.allee).toEqual({ minX: -1.6, maxX: 8.4, minZ: -1.1, maxZ: -0.9 })
  })
})

// Le poste de M1, chiffré : l'œil à 31,10 m du point d'appel (31 annoncés), et le muret côté rue à 0,47 m devant lui (le
// bas de l'image au départ ; la kill-cam de M1 le voit en partant, lot 4).
describe('M1 : le poste chiffré', () => {
  it('l\'œil à 31,10 m du regard, le muret à 0,47 m de l\'œil', () => {
    const info = withSeed(1000, MAP_BUILDERS[0])
    const lieux = resoudreAncres(missionFor(1), info.ancres)
    expect(lieux.regard, 'le poste regarde un point').toBeTruthy()
    expect(Math.hypot(...lieux.oeil.map((v, i) => v - lieux.regard[i]))).toBeCloseTo(31.10, 2)
    const oeil = new THREE.Vector3(...lieux.oeil)
    const muret = solidMeshes().map(s => new THREE.Box3().setFromObject(s).distanceToPoint(oeil)).sort((a, b) => a - b)[0]
    expect(muret).toBeCloseTo(0.47, 2)
    clearMap()
  })
})

// Témoin de la paire de M2 (plan du sous-lot, écart 14) : la boucherie et son étal au premier jet du plan, un mètre plus
// près de la place (façade en z = −22,5, étal de z = −22,2 à −21,4), l'embouchure de la ruelle avec eux. Les obstacles
// de la vraie carte qui sont devant la place (entre x = −7,2 et 7,2, en deçà de z = −22,3 : le corps de la boucherie et
// l'étal) sont avancés d'un mètre : les places de Marc tombent dans l'étal et l'étal entre dans le rectangle du
// rattrapage, relevés.
describe('M2 : témoin de la boucherie au premier jet', () => {
  it('la boucherie et l\'étal un mètre plus près : places de Marc dans l\'étal et rattrapage coupé, relevés', () => {
    const info = withSeed(1000, MAP_BUILDERS[1])
    const avance = o => (o.minX >= -7.2 && o.maxX <= 7.2 && o.maxZ <= -22.3 && o.minZ >= -30 ? { ...o, minZ: o.minZ + 1, maxZ: o.maxZ + 1 } : o)
    const vrais = getObstacles().slice()
    const obstacles = vrais.map(avance)
    const ruelle = info.ancres.sorties.ruelle
    const ancres = { ...info.ancres, sorties: { ruelle: { x: ruelle.x, z: ruelle.z + 1 } } }
    clearMap()
    expect(obstacles.filter((o, i) => o !== vrais[i]).length, 'obstacles avancés').toBeGreaterThan(0)
    // Sur la vraie carte, rien à relever : le témoin ne rougit que par l'avance
    expect(defautsDeLaPaire(POSTES.find(p => p.numero === 2).paire, info.ancres, vrais)).toEqual({ places: [], rattrapage: [], chemins: [] })
    const d = defautsDeLaPaire(POSTES.find(p => p.numero === 2).paire, ancres, obstacles)
    expect(d.places.length, 'places de Marc dans l\'étal').toBeGreaterThan(0)
    expect(d.rattrapage.length, 'l\'étal dans le rectangle du rattrapage').toBeGreaterThan(0)
  })
})

// Le poste de M2, chiffré : l'œil à 45,48 m du regard (41,70 à l'horizontale, 42 annoncés : +8,3 %), une plongée de
// 23,5° ; le muret à 0,35 m sous l'œil ; l'embouchure de la ruelle 0,43 m devant le plan des façades (z = −23,5), à
// 12,02 m du milieu de l'encaissement : un frère qui en part à 4,8 m/s l'atteint (à 0,5 m) en 2,4 s (tâche 3b.10).
describe('M2 : le poste chiffré', () => {
  it('l\'œil à 45,48 m du regard, 41,70 à l\'horizontale, 23,5° de plongée ; le muret à 0,35 m ; l\'embouchure en (9,48 ; −23,07)', () => {
    const info = withSeed(1000, MAP_BUILDERS[1])
    const lieux = resoudreAncres(missionFor(2), info.ancres)
    expect(lieux.regard, 'le poste regarde un point').toBeTruthy()
    const [dx, dy, dz] = lieux.oeil.map((v, i) => v - lieux.regard[i])
    expect(Math.hypot(dx, dy, dz)).toBeCloseTo(45.48, 2)
    expect(Math.hypot(dx, dz)).toBeCloseTo(41.70, 2)
    expect(Math.atan2(dy, Math.hypot(dx, dz)) * 180 / Math.PI).toBeCloseTo(23.5, 1)
    expect(ecartALAnnonce(lieux.oeil, lieux.regard, 42)).toBeCloseTo(0.083, 3)
    const oeil = new THREE.Vector3(...lieux.oeil)
    const plusProche = solidMeshes().map(s => new THREE.Box3().setFromObject(s).distanceToPoint(oeil)).sort((a, b) => a - b)[0]
    expect(plusProche).toBeCloseTo(0.35, 2)
    expect(info.ancres.sorties.ruelle).toEqual({ x: 9.48, z: -23.07 })
    const r = info.ancres.sorties.ruelle
    expect(Math.hypot(r.x + 2, r.z + 19.5), 'du milieu de l\'encaissement').toBeCloseTo(12.02, 2)
    clearMap()
  })
})

// La fête de M6 (tâche 3b.12) : le montage pose 24 PNJ, un par place de la carte, et les lignes de tir vont aux 14
// places des non-danseurs. Témoin : le canapé côté baie tourné face à la baie (le pas debout de assis4 à assis6 en
// [0 ; 1,2] : debout en z = −16,1, dans l'obstacle de la baie), remis le temps d'une passe : rouge.
describe('M6 : la fête sur les 24 places de la carte', () => {
  const info = withSeed(1000, MAP_BUILDERS[5])
  const obstacles = getObstacles().slice()
  clearMap()
  const m = missionFor(6)
  const passe = ancres => withSeed(2000, () => montage(m, resoudreAncres(m, ancres), obstacles, Math.random))

  it('24 PNJ, un par place ; les lignes de tir des 14 non-danseurs', () => {
    const points = passe(info.ancres)
    expect(points).toHaveLength(24)
    expect(apparitionsLibres(points, obstacles)).toEqual([])
    expect(POSTES.find(p => p.numero === 6).lignes(info.ancres)).toHaveLength(14 * 3)
  })

  it('témoin : le canapé côté baie tourné face à la baie, ses invités debout dans la baie : relevé', () => {
    const places = { ...info.ancres.places }
    for (const nom of ['assis4', 'assis5', 'assis6']) places[nom] = { ...places[nom], debout: [0, 1.2] }
    const defauts = apparitionsLibres(passe({ ...info.ancres, places }), obstacles)
    expect(defauts.length, 'invités debout dans la baie').toBeGreaterThan(0)
  })

  // Le chemin droit vers la porte (tâche 3b.13) : de chacune des 14 places des non-danseurs (le point où il se lève pour
  // un invité assis), le segment jusqu'à l'ancre porte est libre des obstacles élargis de 0,35 m (cheminsLibres), sans
  // aucune exception, le passage dans la double porte compris : la fuite d'une cible vers la sortie (A8, fuirVers) va en
  // ligne droite, sans détour, et le départ de 3b.14 aussi. Témoins : la porte du premier jet du plan (1,6 m, centrée en
  // z = −22,6, ancre en (−15,6 ; −22,6)), qui coupe les chemins du canapé côté baie ; une table basse devant le canapé du
  // fond, qui coupe ceux de ses trois invités.
  const cheminsVersLaPorte = (ancres, obs) => cheminsLibres(Object.entries(ancres.places)
    .filter(([nom]) => roleDePlace(nom) !== 'danse')
    .map(([nom, p]) => ({ nom, de: [p.x + (p.debout?.[0] ?? 0), p.z + (p.debout?.[1] ?? 0)], vers: [ancres.sorties.porte.x, ancres.sorties.porte.z] })), obs)
  const coupes = defauts => defauts.map(d => d.match(/« (\w+) »/)[1])

  it('le chemin droit de chacune des 14 places des non-danseurs à la porte : libre, sans exception', () => {
    expect(Object.keys(info.ancres.places).filter(nom => roleDePlace(nom) !== 'danse')).toHaveLength(14)
    expect(info.ancres.sorties.porte).toEqual({ x: -15.6, z: -20.5 })
    expect(cheminsVersLaPorte(info.ancres, obstacles)).toEqual([])
  })

  it('témoin : la porte du premier jet (1,6 m, centrée en z = −22,6) : les chemins du canapé côté baie coupés par le montant', () => {
    // Le mur gauche (x de −15,15 à −14,85) et ce qui le borde côté salon remplacés par le mur du premier jet
    const duMur = o => o.minX >= -15.2 && o.maxX <= -14.7
    expect(obstacles.filter(duMur).length, 'le mur gauche de la carte').toBeGreaterThan(0)
    const premierJet = [...obstacles.filter(o => !duMur(o)),
      { minX: -15.15, maxX: -14.85, minZ: -25, maxZ: -23.4 }, { minX: -15.15, maxX: -14.85, minZ: -21.8, maxZ: -16 }]
    const ancres = { ...info.ancres, sorties: { porte: { x: -15.6, z: -22.6 } } }
    expect(coupes(cheminsVersLaPorte(ancres, premierJet))).toEqual(expect.arrayContaining(['assis4', 'assis5', 'assis6']))
  })

  it('témoin : une table basse devant le canapé du fond : les chemins de ses trois invités coupés', () => {
    const table = { minX: -11, maxX: -8, minZ: -22.3, maxZ: -21.7 }
    expect(coupes(cheminsVersLaPorte(info.ancres, [...obstacles, table]))).toEqual(expect.arrayContaining(['assis1', 'assis2', 'assis3']))
  })
})

// Le poste de M6, chiffré : l'œil à 37,74 m du regard (34,2 m à l'horizontale, 38 annoncés : −0,7 %), une plongée de
// 25,0° ; les têtes des 24 places de la fête (debout à 1,65 m, assises à 1,15 m) de 35,6 à 43,0 m, en plongée de 22,5 à
// 27,0° (écart 4 de la spec, §2 « 3b » ; 42,7 m et 26,7° avant la relecture de 3b.12, les assis à 1,25 m, 0,3 m plus
// loin du dossier), en lacet de −18,9 à 20° (le bar). Le solide le plus proche de l'œil est la
// traverse de l'atelier, à 0,81 m (puis l'allège, à 0,82 m) ; à ×3 (le zoom de départ de la mission), toute la lentille
// de la lunette voit par l'ouverture de l'atelier, vers chaque place de la salle : le premier solide rencontré est à plus
// de 3 m. La porte d'entrée : une double porte de 2,2 m au milieu du mur gauche (z de −21,6 à −19,4), la sortie à 0,6 m
// au-delà du mur (écart 13 de la spec). Rien d'opaque ne cache un invité : un néon, une diode, un panneau, une bouteille
// ne sont pas solides (la balle les traverse, lignesDeTir ne les compte pas), mais ils cachent ce qui est derrière eux.
describe('M6 : le poste chiffré', () => {
  const info = withSeed(1000, MAP_BUILDERS[5])
  const lieux = resoudreAncres(missionFor(6), info.ancres)
  const solides = solidMeshes().slice()
  // Tout ce que la carte dessine d'opaque, solide ou non : ni les vitres, ni une matière transparente (la piste)
  const opaques = []
  scene.traverse(o => { if (o.isMesh && !o.material.transparent) opaques.push(o) })
  scene.updateMatrixWorld(true)
  clearMap()

  it('l\'œil à 37,74 m du regard, 34,2 à l\'horizontale, 25,0° de plongée ; la traverse de l\'atelier à 0,81 m', () => {
    expect(lieux.regard, 'le poste regarde un point').toBeTruthy()
    const [dx, dy, dz] = lieux.oeil.map((v, i) => v - lieux.regard[i])
    expect(Math.hypot(dx, dy, dz)).toBeCloseTo(37.74, 2)
    expect(Math.hypot(dx, dz)).toBeCloseTo(34.2, 2)
    expect(Math.atan2(dy, Math.hypot(dx, dz)) * 180 / Math.PI).toBeCloseTo(25.0, 1)
    expect(ecartALAnnonce(lieux.oeil, lieux.regard, 38)).toBeCloseTo(-0.007, 3)
    const oeil = new THREE.Vector3(...lieux.oeil)
    const plusProche = solides.map(s => new THREE.Box3().setFromObject(s).distanceToPoint(oeil)).sort((a, b) => a - b)[0]
    expect(plusProche).toBeCloseTo(0.81, 2)
  })

  it('les têtes des 24 places de la fête : de 35,6 à 43,0 m, en plongée de 22,5 à 27,0°, en lacet jusqu\'à 20°', () => {
    const danse = [-4, -2, 0, 2, 4].flatMap(x => [[x, -21.3], [x, -18.7]])
    const tetes = [...PLACES_M6_DEBOUT, ...danse].map(([x, z]) => [x, 1.65, z])
      .concat(PLACES_M6_ASSIS.map(([x, z]) => [x, 1.15, z]))
    const mesures = tetes.map(([x, y, z]) => {
      const [dx, dy, dz] = [x - lieux.oeil[0], lieux.oeil[1] - y, z - lieux.oeil[2]]
      const h = Math.hypot(dx, dz)
      return { d: Math.hypot(h, dy), plongee: Math.atan2(dy, h) * 180 / Math.PI, lacet: Math.atan2(dx, -dz) * 180 / Math.PI }
    })
    const borne = (cle, f) => f(...mesures.map(m => m[cle]))
    expect([borne('d', Math.min), borne('d', Math.max)].map(v => +v.toFixed(1))).toEqual([35.6, 43.0])
    expect([borne('plongee', Math.min), borne('plongee', Math.max)].map(v => +v.toFixed(1))).toEqual([22.5, 27.0])
    expect(borne('lacet', Math.max)).toBeCloseTo(20.0, 1)
  })

  // À ×3 (champ vertical de 20°), la lunette tournée vers chaque place de la fête (à 1,2 m de haut) : son centre et le
  // bord de sa lentille (un cercle de 0,38 fois la hauteur de l'écran, plus 2 % de vignette : drawScope, src/scope.js ;
  // le reste de l'écran est noir), en 24 points. Chaque rayon passe par l'ouverture sans verre de l'atelier, et le premier
  // solide qu'il rencontre est loin de l'atelier (plus de 3 m). Rouge si l'allège, la traverse, un montant ou un vitrage
  // coupait la vue (un vitrage n'est pas solide : il est compté ici par la boîte de l'ouverture).
  it('à ×3, toute la lentille de la lunette voit par l\'ouverture de l\'atelier, vers chaque place de la fête', () => {
    const oeil = new THREE.Vector3(...lieux.oeil)
    // L'ouverture sans verre de l'atelier, au plan de ses montants (z = 13,6) : entre les montants (x = ±0,9, de 6 cm),
    // de l'allège (16,95 m) à la traverse (de 6 cm, à 18,2 m)
    const atelier = { minX: -0.87, maxX: 0.87, minY: 16.95, maxY: 18.17, z: 13.6 }
    const rc = new THREE.Raycaster()
    const defauts = []
    const danse = [-4, -2, 0, 2, 4].flatMap(x => [[x, -21.3], [x, -18.7]])
    const aspect = 16 / 9, LENTILLE = 0.38 * 2 * 1.02   // rayon de la lentille et de sa vignette, en demi-hauteurs d'écran
    const cam = new THREE.PerspectiveCamera(20, aspect, 0.1, 200)
    cam.position.copy(oeil)
    const bord = [[0, 0], ...Array.from({ length: 24 }, (_, k) => [Math.cos(k * Math.PI / 12), Math.sin(k * Math.PI / 12)])]
    for (const [x, z] of [...PLACES_M6_DEBOUT, ...PLACES_M6_ASSIS, ...danse]) {
      cam.lookAt(x, 1.2, z)
      cam.updateMatrixWorld(true)
      for (const [u, w] of bord) {
        rc.setFromCamera(new THREE.Vector2(LENTILLE * u / aspect, LENTILLE * w), cam)
        const { origin: o, direction: d } = rc.ray
        // le point où le rayon passe le plan des montants
        const p = o.clone().addScaledVector(d, (atelier.z - o.z) / d.z)
        const dedans = p.x > atelier.minX && p.x < atelier.maxX && p.y > atelier.minY && p.y < atelier.maxY
        const h = rc.intersectObjects(solides, false)[0]
        if (!dedans || (h && h.distance < 3)) {
          defauts.push(`vers (${x} ; ${z}), bord (${u.toFixed(2)} ; ${w.toFixed(2)}) : (${p.x.toFixed(2)} ; ${p.y.toFixed(2)})` +
            `${h && h.distance < 3 ? `, ${h.object.userData.surface} à ${h.distance.toFixed(2)} m` : ''}`)
        }
      }
    }
    expect(defauts).toEqual([])
  })

  // De l'œil, chaque invité se voit des hanches à la tête, à chacune des 24 places de la fête (debout : 1,0, 1,35 et
  // 1,7 m ; assis : 0,8, 1,05 et 1,3 m) : le premier maillage opaque de la carte sur la ligne est au-delà du point.
  // Témoin : le néon bleu au revers de la baie en (11 ; 4,5 ; −16,13), devant la tête de l'invité du bout du bar
  // (11,7 ; −22,5), vu rouge.
  it('rien d\'opaque ne cache un invité, des hanches à la tête, à aucune des 24 places de la fête', () => {
    const oeil = new THREE.Vector3(...lieux.oeil)
    const danse = [-4, -2, 0, 2, 4].flatMap(x => [[x, -21.3], [x, -18.7]])
    const points = [
      ...[...PLACES_M6_DEBOUT, ...danse].flatMap(([x, z]) => [1.0, 1.35, 1.7].map(y => new THREE.Vector3(x, y, z))),
      ...PLACES_M6_ASSIS.flatMap(([x, z]) => [0.8, 1.05, 1.3].map(y => new THREE.Vector3(x, y, z))),
    ]
    const rc = new THREE.Raycaster()
    const caches = []
    for (const p of points) {
      const d = oeil.distanceTo(p)
      rc.set(oeil, p.clone().sub(oeil).normalize())
      rc.far = d - 0.05
      const h = rc.intersectObjects(opaques, false)[0]
      if (h) {
        const c = new THREE.Box3().setFromObject(h.object).getCenter(new THREE.Vector3())
        const quoi = h.object.name || h.object.geometry.type
        caches.push(`(${p.x} ; ${p.y} ; ${p.z}) caché à ${h.distance.toFixed(2)} m par ${quoi} ` +
          `en (${c.toArray().map(v => v.toFixed(2)).join(' ; ')})`)
      }
    }
    expect(caches).toEqual([])
  })

  it('la porte d\'entrée : la sortie en (−15,6 ; −20,5), au milieu d\'une double porte de 2,2 m dans le mur gauche', () => {
    expect(info.ancres.sorties).toEqual({ porte: { x: -15.6, z: -20.5 } })
    // Le mur gauche, de part et d'autre de la porte : un rayon à hauteur de poitrine vers −X s'y arrête en z = −23 et
    // en z = −18 ; au milieu de la porte, il passe (le couloir est au-delà, son mur du fond en x = −18)
    const rc = new THREE.Raycaster()
    const vers = z => {
      rc.set(new THREE.Vector3(-10, 1.2, z), new THREE.Vector3(-1, 0, 0))
      return rc.intersectObjects(solides, false)[0]?.point.x
    }
    expect(vers(-23)).toBeCloseTo(-14.85, 2)
    expect(vers(-18)).toBeCloseTo(-14.85, 2)
    expect(vers(-21.55)).toBeLessThan(-17.8)
    expect(vers(-19.45)).toBeLessThan(-17.8)
  })
})
