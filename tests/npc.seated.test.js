import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import * as THREE from 'three'
import M6_MISSION from '../src/campaign/missions/m6.js'
import { resoudreAncres, castingDesCivils } from '../src/campaign/missions/index.js'
import * as APPARITIONS from '../src/campaign/apparitions.js'
import { moduleModifie } from './campaign/moduleModifie.js'

// Commanditaire de M6 (spec du lot 2, §3.7) : assis sur le canapé (clip Talk, une pose assise, le groupe posé à la
// hauteur de l'assise de sa place), il ne danse jamais et reste assis tant qu'il négocie, même quand un tir le fait
// sursauter. Une fois en fuite, il se lève et court (clip Run) sur le parquet : avant le lot 2, il gardait le clip Talk et
// glissait assis à 5,6 m/s, 20 cm au-dessus du sol. En se levant, il passe devant l'assise (le pas debout de sa place,
// une ancre de la carte depuis la tâche A2 du lot 3), au-dessus de ses pieds : resté à la place de ses hanches assises,
// il courait le long du canapé, les jambes dans la banquette (vu en capture).
// Faux modèle Mixamo (tests/gfx/fakeGltf.js, fakeModel : ses maillages nommés comme ceux du vrai, Ch01_Shirt pour
// gangster_man_02, où se pose la teinte du polo du commanditaire) complété des clips Talk (hanches 40 cm plus bas, comme
// les vrais modèles) et Run, que portent les sept GLB du jeu ; vraie carte M6 (canapés, guéridon, obstacles). Depuis la
// tâche 3b.5 du lot 3, le commanditaire est construit par optionsDeCible (src/campaign/apparitions.js), comme mountLevel :
// assis par l'option assise (la pose et la hauteur), au téléphone par l'option telephone ; onPhone, qui faisait les deux,
// est retiré.
//
// Témoin : au commit 04a4bd7, le commanditaire en fuite garde le clip Talk et reste à 20 cm du sol (vu rouge) ; avant
// le pas en avant, il court dans la banquette (vu rouge).
vi.mock('../src/scene.js', async () => {
  const THREE = await import('three')
  return { scene: new THREE.Scene(), setLighting: () => {} }
})
vi.mock('three/examples/jsm/loaders/GLTFLoader.js', async () => {
  const THREE = await import('three')
  const { fakeModel } = await import('./gfx/fakeGltf.js')
  return {
    GLTFLoader: class {
      async loadAsync(url) {
        const g = fakeModel(url)
        const hips = (times, ys) => new THREE.VectorKeyframeTrack('mixamorigHips.position', times, ys.flatMap(y => [0, y, 0]))
        g.animations.push(
          new THREE.AnimationClip('Talk', 2, [hips([0, 2], [0.6, 0.6])]),
          new THREE.AnimationClip('Run', 0.6, [hips([0, 0.3, 0.6], [1.0, 0.95, 1.0])]),
        )
        return g
      }
    },
  }
})

let NPC, STATES, maps, M6
beforeEach(async () => {
  vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.resetModules()
  const characters = await import('../src/characters.js')
  ;({ NPC, STATES } = await import('../src/npc.js'))
  maps = await import('../src/maps/index.js')
  await characters.preloadCharacters()
  M6 = maps.MAP_BUILDERS[5]()   // la fête : canapés, guéridon, leurs obstacles ; le commanditaire et son canapé
})
afterEach(() => vi.restoreAllMocks())

const SHOT_FROM = new THREE.Vector3(0, 17.6, 14.2)   // l'atelier sous verrière, sur le toit d'en face (tâche 3b.11 du lot 3)

// La place du commanditaire dans la carte de M6. Depuis la tâche 3b.12 du lot 3, la fête la tire parmi les places des
// non-danseurs (src/campaign/party.js) : ici, celle du milieu du canapé du fond, assis2 (celle du canapé de 3b.11), comme
// mountLevel la pose avec la route ?placeCible=assis2 ; une place que la mission cite (casting.fete.places).
const CIBLE_ASSISE = { ...M6_MISSION.casting.cibles[0], place: 'assis2' }
const canape = () => M6.ancres.places[CIBLE_ASSISE.place]

// Comme mountLevel en M6 : les options de sa vraie mission sur sa vraie carte (optionsDeCible, tâche 3b.4), le modèle de
// sa mission (un modèle de la foule, casting de la tâche A6 du lot 3) et son polo sombre, l'ombre des civils, verrouillé
// au téléphone, fuite vers les côtés, assis sur le canapé (l'option assise, tâche 3b.5). Depuis la relecture de 3b.12,
// le canapé est taillé sur la pose assise : le personnage assis est posé sur le parquet (assise 0), les pieds au sol.
// surSiege : la hauteur d'un siège surélevé (un tabouret : une pose assise qui ne touche pas le sol), à la place de celle
// de la carte, pour les cas du lever qui descend du siège au parquet (le canapé de M6 avant la relecture, à 0,2 m).
const SIEGE_HAUT = 0.2
function commanditaire(surSiege = null) {
  const commun = { random: () => 0.5, obstacles: maps.getObstacles(), groundY: M6.groundY, allure: M6_MISSION.allure,
    sideFlee: M6_MISSION.fuite === 'laterale', marqueurs: M6_MISSION.marqueurs, civilColors: [0x7a6aaa] }
  const o = APPARITIONS.optionsDeCible(CIBLE_ASSISE, 0, resoudreAncres(M6_MISSION, M6.ancres), commun)
  expect([o.lockState, o.telephone, o.assise, o.fleeSideways]).toEqual([STATES.PHONE, true, canape().assise, true])
  return new NPC(surSiege === null ? o : { ...o, assise: surSiege })
}
const run = (npc, seconds, dt = 1 / 60) => { for (let s = 0; s < seconds - 1e-9; s += dt) npc.update(dt) }
// Poids d'un clip dans la pose : 0 s'il ne joue pas (three donne un poids de 1 à une action jamais lancée).
const weight = (npc, clip) => { const a = npc.character.actions[clip]; return a.isRunning() ? a.getEffectiveWeight() : 0 }
const hipsY = npc => {
  npc.mesh.updateMatrixWorld(true)
  let y = null
  npc.mesh.traverse(o => { if (o.isBone && o.name === 'mixamorigHips') y = o.getWorldPosition(new THREE.Vector3()).y })
  return y
}
// Meubles de la carte à hauteur des jambes (maillages solides hors sols, entre 5 cm et 1 m) traversés par un PNJ en
// (x, z) : jambes et bassin tenus à 15 cm de part et d'autre de son axe.
const JAMBES = 0.15
function meublesTraverses(x, z) {
  const out = []
  for (const m of maps.solidMeshes()) {
    if (m.userData.surface === 'sol') continue
    const b = new THREE.Box3().setFromObject(m)
    if (b.max.y < 0.05 || b.min.y > 1) continue
    if (x > b.min.x - JAMBES && x < b.max.x + JAMBES && z > b.min.z - JAMBES && z < b.max.z + JAMBES) out.push(m)
  }
  return out
}

describe('commanditaire de M6 : assis tant qu\'il négocie, debout quand il fuit', () => {
  it('assis, il est sur le canapé du fond (la carte le pose dans la banquette)', () => {
    const npc = commanditaire()
    const { x, z } = canape()
    expect(meublesTraverses(x, z).length).toBeGreaterThan(0)
    expect(npc.mesh.position.y).toBe(canape().assise)
  })

  // Le canapé du fond de la villa réaménagée (tâche 3b.11 du lot 3) : contre le mur du fond, tourné vers la baie et le
  // tireur (cap 0) ; levé, le commanditaire se tient 1,2 m devant sa place, sans table basse devant le canapé : du bord
  // de l'assise, élargi des jambes, à 1 m au-delà du point debout, rien à hauteur des jambes. Depuis la relecture de
  // 3b.12, les hanches à 0,3 m du dossier, le bord de l'assise 0,25 m devant elles (les jambes assises tombent devant)
  // et le personnage posé sur le parquet (z = −24,05, assise 0 ; avant, −23,75 et 0,2 : les tibias dans la banquette).
  // Témoin : le canapé d'avant la tâche 3b.11 (debout à 0,5 m, la table basse 0,35 m plus loin), vu rouge.
  it('le canapé du fond : debout 1,2 m devant la place, tourné vers le tireur, sans table basse devant', () => {
    expect(canape()).toEqual({ x: -9.5, z: -24.05, assise: 0, debout: [0, 1.2], cap: 0 })
    const { x, z, debout: [, dz] } = canape()
    const genes = []
    for (let k = 0; k <= 30; k++) {
      // du bord de l'assise élargi des jambes (0,25 + 0,15 m devant la place, et 5 cm) à 1 m au-delà du point debout
      const zz = z + 0.45 + k * 0.1
      if (zz > z + dz + 1 + 1e-9) break
      for (const m of meublesTraverses(x, zz)) genes.push(`z = ${zz.toFixed(2)} : ${m.userData.surface}`)
    }
    expect(genes).toEqual([])
  })

  it('au téléphone, et quand un tir le fait sursauter : clip Talk, sur le canapé', () => {
    const npc = commanditaire()
    run(npc, 1)
    expect(weight(npc, 'Talk')).toBe(1)
    npc.react(SHOT_FROM)
    run(npc, 1)
    expect(weight(npc, 'Talk')).toBe(1)
    expect(npc.mesh.position.y).toBe(canape().assise)
  })

  it('en fuite : il quitte la pose assise (clip Run), descend sur le parquet et court', () => {
    const npc = commanditaire()
    run(npc, 1)
    const seatedHips = hipsY(npc)
    npc.flee(SHOT_FROM)
    run(npc, 1)
    expect(npc.state).toBe(STATES.FLEE)
    expect(weight(npc, 'Run')).toBe(1)
    expect(weight(npc, 'Talk')).toBe(0)
    expect(npc.mesh.position.y).toBe(M6.groundY)            // les pieds sur le parquet, plus à la hauteur du canapé
    // Debout : hanches remontées de 14 à 19 cm selon la taille tirée au hasard (civils : 1,8 m ± 6 %), au moins 10.
    expect(hipsY(npc) - seatedHips).toBeGreaterThan(0.1)
    // il court vers la sortie de gauche, à 2,5 m/s (allure.fuite de M6, tâche 3b.13 ; 5,6 m/s avant, 3 m de plus exigés)
    expect(npc.mesh.position.x).toBeLessThan(canape().x - 2)
  })

  it('il se lève pendant le fondu des clips (0,25 s) : du canapé, sur le parquet de bout en bout ; d\'un siège surélevé, sans tomber d\'un coup', () => {
    const duCanape = commanditaire()
    run(duCanape, 1)
    duCanape.flee(SHOT_FROM)
    for (let i = 0; i < 30; i++) { duCanape.update(1 / 60); expect(duCanape.mesh.position.y, `image ${i}`).toBe(M6.groundY) }
    const npc = commanditaire(SIEGE_HAUT)
    run(npc, 1)
    npc.flee(SHOT_FROM)
    const ys = []
    for (let i = 0; i < 30; i++) { npc.update(1 / 60); ys.push(npc.mesh.position.y) }
    expect(ys[0]).toBeGreaterThan(0.15)                    // première image de la fuite : encore presque au siège
    expect(ys[0]).toBeLessThan(SIEGE_HAUT)
    for (let i = 1; i < ys.length; i++) expect(ys[i]).toBeLessThanOrEqual(ys[i - 1])
    expect(ys[14]).toBeCloseTo(0, 6)                       // au parquet au bout de 0,25 s
    expect(ys[29]).toBe(0)
  })

  it('en se levant, il passe devant l\'assise (le pas debout de sa place), au même rythme', () => {
    const npc = commanditaire()
    const { x: x0, z: z0, debout: [dx, dz] } = canape()
    run(npc, 1)
    npc.flee(SHOT_FROM)
    run(npc, 0.15)
    expect(npc.mesh.position.z).toBeCloseTo(z0 + 0.6 * dz, 6)   // aux 3/5 du fondu, aux 3/5 du pas
    run(npc, 0.5)
    expect(npc.mesh.position.z).toBeCloseTo(z0 + dz, 6)       // puis il garde cette ligne : sa fuite est latérale
    expect(dx).toBe(0)
    // Le pas de la carte n'est pas nul : sans lui, les lignes du dessus tiendraient avec un pas de 0 (relecture de T7).
    expect(dz).toBeGreaterThan(0.3)
    expect(npc.mesh.position.x).toBeLessThan(x0)
  })

  // Relecture de T7 : tué pendant les 0,25 s du lever, il restait à la hauteur du moment (jusqu'à 20 cm au-dessus du
  // parquet), update ne finissant plus le lever d'un corps. Il le finit d'un coup en tombant : au parquet, devant l'assise.
  it('tué pendant qu\'il se lève (d\'un siège surélevé), son corps finit au parquet et devant l\'assise', () => {
    const npc = commanditaire(SIEGE_HAUT)
    const { z: z0, debout: [, dz] } = canape()
    run(npc, 1)
    npc.flee(SHOT_FROM)
    run(npc, 0.1)                                          // 0,1 s dans le fondu : encore 12 cm au-dessus du parquet
    expect(npc.mesh.position.y).toBeGreaterThan(0.1)
    npc.die()
    expect(weight(npc, 'Death')).toBeGreaterThan(0)        // le clip de mort joue, pas la bascule de secours
    expect(npc.mesh.position.y).toBe(M6.groundY)
    expect(npc.mesh.position.z).toBeCloseTo(z0 + dz, 6)
    run(npc, 1)
    expect(npc.mesh.position.y).toBe(M6.groundY)
    expect(npc.mesh.position.z).toBeCloseTo(z0 + dz, 6)
  })

  it('debout, il court devant le canapé, sans traverser les meubles', () => {
    const npc = commanditaire()
    run(npc, 1)
    npc.flee(SHOT_FROM)
    run(npc, 0.25)   // levé
    const traverses = []
    // 1,2 s de course à 2,5 m/s (allure.fuite de M6, tâche 3b.13 ; 0,6 s à 5,6 m/s avant) : il dépasse le canapé et le
    // guéridon (x de −12,45 à −11,95), vers la gauche
    for (let i = 0; i < 72; i++) {
      npc.update(1 / 60)
      const { x, z } = npc.mesh.position
      for (const m of meublesTraverses(x, z)) traverses.push(`${x.toFixed(2)}, ${z.toFixed(2)} : ${m.userData.surface}`)
    }
    expect(traverses).toEqual([])
    expect(npc.mesh.position.x).toBeLessThan(-12.45 - JAMBES)
  })

  it('même chose à 144 images par seconde : le lever suit le temps, pas les images', () => {
    const at = (fps, t) => {
      const npc = commanditaire(SIEGE_HAUT)
      run(npc, 1, 1 / fps)
      npc.flee(SHOT_FROM)
      run(npc, t, 1 / fps)
      return npc.mesh.position
    }
    const p60 = at(60, 1 / 6), p144 = at(144, 1 / 6)
    expect(p144.y).toBeCloseTo(p60.y, 6)
    expect(p144.y).toBeCloseTo(SIEGE_HAUT / 3, 6)   // les deux tiers du fondu : un tiers de la hauteur du siège reste
    expect(p144.z).toBeCloseTo(p60.z, 6)
    expect(p144.x).toBeCloseTo(p60.x, 6)
  })

  it('les autres cibles gardent la fuite d\'avant : ni descente ni pas en avant (debout, déjà au sol)', () => {
    const npc = new NPC({ isTarget: true, color: 0xcc4422, x: 2, z: -20, groundY: 0.5, bounds: M6.ancres.zone,
      fleeSideways: true })
    run(npc, 0.5)
    const z = npc.mesh.position.z
    npc.flee(SHOT_FROM)
    run(npc, 0.5)
    expect(npc.mesh.position.y).toBe(0.5)
    expect(npc.mesh.position.z).toBe(z)
    expect(weight(npc, 'Run')).toBe(1)
  })
})

// Depuis la tâche A2 du lot 3, la place du commanditaire est une ancre de la carte (places.canape, puis, depuis la fête
// de 3b.12, une des places de la fête, tirée), que sa mission cite (casting.cibles[0].place, puis casting.fete.places) ;
// avant, c'était le champ hiddenTarget de la carte. Depuis la tâche 3b.4, mountLevel crée
// ses cibles par optionsDeCible (src/campaign/apparitions.js ; tests/campaign/main.apparitions.test.js) : la garde lit
// ce que cette fonction rend pour la vraie mission de M6 sur sa vraie carte, au lieu du corps de mountLevel. Témoins :
// sur le main.js d'avant la tâche A2 (commit 71edf6a), l'ancienne garde était rouge (aucune place prise dans les
// ancres) ; ici, optionsDeCible sans standUp, copie fautive exécutée telle quelle (tests/campaign/moduleModifie.js).
describe('la cible posée à une place reçoit le pas de cette place (optionsDeCible, tâche 3b.4)', () => {
  // Le pas debout que reçoit chaque cible de M6 (et la même cible sans place), par les options d'apparitions.js.
  const pas = A => {
    const lieux = resoudreAncres(M6_MISSION, M6.ancres)
    const commun = { random: () => 0.5, obstacles: [], groundY: M6.groundY, allure: M6_MISSION.allure, sideFlee: true,
      marqueurs: false, civilColors: [0x7a6aaa] }
    return [CIBLE_ASSISE].flatMap((c, i) => [
      { attendu: c.place ? lieux.places[c.place].debout : null, recu: A.optionsDeCible(c, i, lieux, commun).standUp },
      { attendu: null, recu: A.optionsDeCible({ ...c, place: undefined, routine: undefined }, i, lieux, commun).standUp },
    ])
  }

  it('optionsDeCible passe le pas debout de sa place (une ancre de la carte) à la cible qui en a une, à elle seule', () => {
    const vus = pas(APPARITIONS)
    expect(M6_MISSION.casting.fete.places, 'sa place, une place de la fête de M6').toContain(CIBLE_ASSISE.place)
    expect(canape().debout, 'le canapé a un pas debout').toBeTruthy()
    for (const v of vus) expect(v.recu).toEqual(v.attendu)
  })

  it('témoin : optionsDeCible sans standUp, le pas du canapé perdu', () => {
    const fautive = moduleModifie('src/campaign/apparitions.js', ['standUp: place ? place.debout : null,', ''], { castingDesCivils })
    expect(pas(fautive).some(v => JSON.stringify(v.recu) !== JSON.stringify(v.attendu))).toBe(true)
  })
})
