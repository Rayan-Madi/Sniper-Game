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
const { oeilDegage, fusionnesPres, lignesDeTir, apparitionsLibres, cheminsLibres, ecartALAnnonce, eclairement } = await import('../src/maps/controle.js')

const GRAINES = 20
const MONTAGES = 50

// Points [x, y, z] d'une grille : x de x0 à x1 par pas, chaque z, chaque hauteur.
function grille([x0, x1, pas], zs, ys) {
  const out = []
  for (let x = x0; x <= x1 + 1e-9; x += pas) for (const z of zs) for (const y of ys) out.push([Math.round(x * 100) / 100, y, z])
  return out
}

// Une entrée par mission réécrite. lignes : les points que l'œil doit voir ; lampe : le point qu'une lampe de la mission
// éclaire, et l'éclairement voulu (unités de three r185, comparable à l'ambiante de nuit, 0,85).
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
// les options de src/campaign/apparitions.js, sur les obstacles de la carte. Rend les points d'apparition, nommés. Un
// meneur de suiveur est relu sur les options de sa cible (sa place et son cap).
function montage(m, lieux, obstacles, random) {
  const commun = { random, obstacles, groundY: 0, allure: m.allure, sideFlee: m.fuite === 'laterale', marqueurs: m.marqueurs, civilColors: [0x7a6aaa] }
  const points = [], cibles = []
  const meneur = o => ({ mesh: { position: { x: o.x, z: o.z }, rotation: { y: o.cap } }, alive: true, state: 'walk', speed: m.allure.cibles })
  const routineDe = (def, zone, vitesseMS) => (def ? creerRoutine(def, lieux, {
    random, meneur: def.type === 'suiveur' ? meneur(cibles[def.meneur]) : null, vitesseMS, zone: zone ? lieux.zones[zone] : null,
  }) : null)
  m.casting.cibles.forEach((c, i) => {
    const o = optionsDeCible(c, i, lieux, commun, routineDe(c.routine, c.zone, m.allure.cibles))
    cibles.push(o); points.push({ nom: `cible ${i}`, x: o.x, z: o.z })
  })
  const gardes = m.casting.gardes
  for (let i = 0; i < nombreDeGardes(gardes); i++) {
    const e = gardes.entrees?.[i]
    const o = optionsDeGarde(gardes, i, lieux, commun, routineDe(e?.routine, e?.zone, m.allure.gardes))
    points.push({ nom: `garde ${i}`, x: o.x, z: o.z })
  }
  const n = nombreDeCivils(m.casting.civils, random)
  for (let i = 0; i < n; i++) {
    const o = optionsDeCivil(m, i, lieux, commun)
    points.push({ nom: `civil ${i}`, x: o.x, z: o.z })
  }
  return points
}

describe.each(POSTES)('poste de M$numero', ({ numero, lignes, lampe }) => {
  const m = missionFor(numero)
  const lesCartes = cartes(numero)
  clearMap()

  it('l\'œil n\'est dans aucun solide, et aucun solide n\'est à moins de near + 0,1 m', () => {
    for (const c of lesCartes) expect(oeilDegage(c.lieux.oeil, c.solides, m.profil.near), `graine ${c.graine}`).toEqual([])
  })

  it('aucun solide fusionné à moins de 3 m de l\'œil', () => {
    for (const c of lesCartes) expect(fusionnesPres(c.lieux.oeil, c.solides), `graine ${c.graine}`).toEqual([])
  })

  it(`aucun solide entre l'œil et les ${lignes.length} points que la mission laisse voir`, () => {
    for (const c of lesCartes) expect(lignesDeTir(c.lieux.oeil, lignes, c.solides), `graine ${c.graine}`).toEqual([])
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

  it(`la lampe de la mission éclaire (${lampe.point.join(' ; ')}) d'au moins ${lampe.min}, et la carte a au plus 8 PointLight`, () => {
    for (const c of lesCartes) {
      expect(eclairement(c.lumieres, lampe.point), `graine ${c.graine}`).toBeGreaterThanOrEqual(lampe.min)
      expect(c.lumieres.filter(l => l.isPointLight).length, `graine ${c.graine}`).toBeLessThanOrEqual(8)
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
