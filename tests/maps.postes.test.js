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
})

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
