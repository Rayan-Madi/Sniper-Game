import { describe, it, expect, vi, afterAll } from 'vitest'
import * as THREE from 'three'

// M6, la fête à rôles fixes (spec du lot 3, §2 « 3b », Tests 3b : « M6 : exactement un téléphone à l'oreille parmi 24
// invités, 10 danseurs fixes, place de la cible qui change selon la graine » ; écart 11 ; plan du sous-lot 3b, tâche
// 3b.12). La vraie carte de M6, la vraie mission (missionFor(6)), les PNJ montés par mountLevel de main.js exécuté tel
// quel (executer, tests/gfx/mainSource.js : invitesDeLaFete et optionsDInvite de src/campaign/party.js, optionsDeCible),
// puis :
// - le compte : 24 PNJ (la cible et 23 invités), aucun garde (question 1 du plan : le briefing n'en a aucun) ;
// - 30 s d'images de 1/60 s : dix PNJ en DANCE à chaque image ; chacun des 24 à moins de 0,3 m de sa place (la cible
//   comprise, gardée à sa place par lockState 'phone' depuis 3b.5) ; au bout, exactement un téléphone visible, celui de
//   la cible, posé à l'oreille droite (son centre à 12 cm au plus de l'oreille) ;
// - 20 graines : la place de la cible prend au moins 6 valeurs ;
// - les modèles posés sont ceux de modelesDeLaMission(M6) (D1 du lot 5) ;
// - la cible imposée en bar2 (placeCibleDev, la route ?placeCible= du bloc de développement) : du poste, un tir visé au
//   milieu de son crâne la touche à la tête ;
// - les invités assis se lèvent devant leur place, comme la cible : après 2 s, la fuite autour du milieu de la piste
//   (fuirAutour, 20 m : la fuite latérale des civils de M6) ; au bout du fondu (0,25 s), assis5 a avancé de −1,2 m en z,
//   assis2 de +1,2 m, à 2 cm près, les pieds sur le parquet ;
// - les danses et les poses assises décalées (la phase d'optionsDInvite, vue sur les captures : sans elle, les dix
//   danseurs, nés à la même image, dansent à l'unisson) : au bout de 2 s, d'un danseur à l'autre, au moins 5 % de la
//   danse d'écart ; d'un invité assis à l'autre, au moins 2 % de la pose ;
// - la fuite par la porte (tâche 3b.13) : un tir manqué au parquet à 2 m de la cible, les règles de main.js en harnais
//   (tests/campaign/reglesHarnais.js) : depuis bar1, la cible reste à sa place jusqu'à son instant de réaction plus 0,5 s
//   de stupeur, puis court vers la porte à 2,5 m/s, l'échec « Le commanditaire a quitté la fête. » en moins de 12 s ;
//   assise en assis2, sa stupeur ne la tourne pas, elle se lève devant le canapé au bout du fondu, le téléphone lâché, et
//   passe la porte en moins de 4 s. Témoins : la mission de 3b.12 (fuite latérale, jamais à la porte) et la copie de
//   panique.js qui n'écarte les cibles que sur apresTirManque (la cible part dès l'impact), rejoués plus bas ;
// - le passage du commanditaire (relectures de 3b.13) : de chacune des 14 places hors de la piste, tir à 2 m d'elle, aucun
//   invité à moins de 0,5 m d'elle au sol jusqu'à la porte (les fuyards s'écartent de sa course, NPC._cederLePassage),
//   aucun n'entre dans un meuble ni dans un mur, aucun n'hésite entre deux caps, l'échec à la porte ; puis la balle perdue
//   (seconde relecture : personne ne fuit, la cible court seule au son du coup) : le même écart, les invités calmes font
//   un pas de côté et reviennent à leur place (NPC._laisserPasser), les dix danseurs dansent toujours. Témoins, des
//   copies de src/npc.js montées à la place du NPC (moduleModifie, rejouées plus bas) : fuirVers sans _commencerFuite
//   (elle glisse assise, sans se lever devant le canapé) ; react qui tourne une cible assise vers le tireur ; aucun écart
//   (les invités la traversent, jusqu'à 0,03 m) ; le quart de tour d'avant, sans chercher de cap libre (des invités
//   entrent dans les meubles) ; aucun pas de côté (la balle perdue : sept places sous 0,5 m, jusqu'à 0,02 m) ; la course
//   qui part de l'assise pendant le lever (assis2 à 0,49 m d'assis3) ; sans le cap gardé (des invités hésitent). Puis
//   (troisième et quatrième relectures) : aucune paire d'invités plus proche que min(son écart sur 22 s de fête au calme,
//   0,45 m), hanches contre hanches, et aucun pas de côté plus vif que PASSAGE.pasMaxMS ; témoins : le pas sans regarder
//   les autres invités (danse3 et danse8 à 0,26 m depuis bar1, 0,06 m depuis bar4) et le pas sans plafond de vitesse.
//
// - l'appel de 90 s (tâche 3b.14) : la fenêtre appel ouverte au départ, son échéance raccroche ; assise en assis2, la
//   cible téléphone jusqu'à 89,9 s, raccroche à 90 s (l'écran éteint, la ligne d'Anton), se lève devant son canapé et
//   marche vers la porte à 1,3 m/s ; l'atteindre, l'échec avant 97 s ; abattue en chemin, la réussite. Témoin : la
//   mission de 3b.13 (aucune fenêtre : à 120 s, elle téléphone encore). Le départ en marchant depuis les 14 places
//   (casPassage, depart) : les invités s'écartent de sa marche ; témoin, le _course de 3b.13 (nul hors de la fuite).
//
// Faux modèles au squelette Mixamo complet (tests/shot/fakeMixamo.js), le maillage nommé comme le polo de chaque vrai
// modèle (Ch01_Shirt pour gangster_man_02 : le polo des leurres et de la cible s'y pose), un clip de course, un clip de
// danse de 21,4 s qui porte les hanches comme le vrai (1 m en 5 s, puis les y garde jusqu'à sa boucle ; troisième
// relecture de 3b.13 : immobile, il cachait que le pas de côté poussait un danseur dans son voisin).
//
// Témoins (rejoués plus bas) : la mission de 3b.11 (24 civils au hasard qui dansent 55 % du temps, 2 gardes, la cible
// toujours au canapé du fond : rouge sur les trois points) ; standUp omis dans optionsDInvite (l'invité se lève dans le
// canapé, z inchangé : le défaut du lot 2, §3.7) ; une seule phase pour tous dans optionsDInvite (la danse à l'unisson).
vi.mock('../src/scene.js', async () => {
  const THREE = await import('three')
  return { scene: new THREE.Scene(), setLighting: () => {}, camera: new THREE.PerspectiveCamera(), sun: new THREE.DirectionalLight() }
})
vi.mock('three/examples/jsm/loaders/GLTFLoader.js', async () => {
  const THREE = await import('three')
  const { fakeMixamo } = await import('./shot/fakeMixamo.js')
  const { PREFIXES_MAILLAGES } = await import('./gfx/fakeGltf.js')
  const prefixes = { gangster_man_01: 'mixamorig7', gangster_man_02: 'mixamorig12', mafia_boss: 'mixamorig',
    mafia_henchman: 'mixamorig', mafia_woman_01: 'mixamorig4', mafia_woman_02: 'mixamorig8', mafia_woman_03: 'mixamorig2' }
  return {
    GLTFLoader: class {
      async loadAsync(url) {
        const key = Object.keys(prefixes).find(k => url.includes(k))
        const g = fakeMixamo({ prefix: prefixes[key] })
        g.scene.traverse(o => { if (o.isSkinnedMesh) o.name = `${PREFIXES_MAILLAGES[key]}_Shirt` })
        g.animations.push(new THREE.AnimationClip('Run', 0.6, [
          new THREE.QuaternionKeyframeTrack(`${g.bones.Spine.name}.quaternion`, [0, 0.6], [0, 0, 0, 1, 0, 0, 0, 1])]))
        // La danse du jeu, au sol : les hanches avancent de 1 m en 5 s, restent là, puis reviennent à l'ancre d'un coup en
        // bouclant (21,4 s ; mesuré sur les modèles de la fête, NPC.corps)
        g.animations.push(new THREE.AnimationClip('Dance', 21.4, [
          new THREE.QuaternionKeyframeTrack(`${g.bones.Spine.name}.quaternion`, [0, 21.4], [0, 0, 0, 1, 0, 0, 0, 1]),
          new THREE.VectorKeyframeTrack(`${g.bones.Hips.name}.position`, [0, 5, 21.4], [0, 1.03, 0, 0, 1.03, 1, 0, 1.03, 1])]))
        return g
      }
    },
  }
})

const { scene } = await import('../src/scene.js')
const characters = await import('../src/characters.js')
const { NPC, STATES } = await import('../src/npc.js')
const { MAP_BUILDERS, getObstacles, clearMap, solidMeshes } = await import('../src/maps/index.js')
const { withSeed } = await import('../src/gfx/memtest.js')
const { missionFor, resoudreAncres, nombreDeCivils, castingDesCivils } = await import('../src/campaign/missions/index.js')
const { optionsDeCible, optionsDeGarde, optionsDeCivil, nombreDeGardes } = await import('../src/campaign/apparitions.js')
const { invitesDeLaFete, optionsDInvite } = await import('../src/campaign/party.js')
const { creerRoutine, allerVers } = await import('../src/campaign/routines.js')
const { fuirAutour, reactionsAuTirManque } = await import('../src/campaign/panique.js')
const { fuiteParSorties } = await import('../src/campaign/escape.js')
const { modelesDeLaMission } = await import('../src/campaign/modeles.js')
const hz = await import('../src/shot/hitzones.js')
const { MAIN_SRC, executer } = await import('./gfx/mainSource.js')
const { moduleModifie } = await import('./campaign/moduleModifie.js')
const { harnais } = await import('./campaign/reglesHarnais.js')
const { disposeObject } = await import('../src/gfx/dispose.js')
const { npcCastsShadow } = await import('../src/gfx/quality.js')
const phonePose = await import('../src/gfx/phonePose.js')
const { APPEL, PASSAGE } = await import('../src/shot/tuning.js')

const journal = vi.spyOn(console, 'log').mockImplementation(() => {})
await characters.preloadCharacters()
afterAll(() => journal.mockRestore())

const DT = 1 / 60
const M6 = missionFor(6)
// La mission de la tâche 3b.11 : la cible au canapé du fond (sa place d'alors, -9,5 ; -23,75, est assis2), 2 gardes et
// 24 civils qui dansent au hasard. Leur zone d'alors (salle, retirée de la carte avec la fête) est remplacée par celle
// de la mission (le salon).
const M6_3B11 = { ...M6, casting: { cibles: [{ ...M6.casting.cibles[0], place: 'assis2' }], gardes: { nombre: 2 },
  civils: { nombre: 24, danse: true } } }

// mountLevel exécuté tel quel (comme tests/m2.ruelle.test.js) ; placeCibleDev : la place que pose la route ?placeCible= ;
// deps : les modules de la fête (les vrais, ou une copie).
function monteur(mission, { placeCibleDev = null, deps = {} } = {}) {
  return executer(['mountLevel'], {
    removeMoralLock: () => {}, applyQuality: () => {},
    currentMission: null, missionFor: () => mission,
    MAP_BUILDERS, currentMapInfo: null,
    applyCameraProfile: () => {}, camera: new THREE.PerspectiveCamera(), scene, sun: null,
    mountEcho: () => {}, currentAnchors: null, resoudreAncres,
    moralLockMesh: null, moralLockBox: null, moralLockLight: null,
    buildMoralLock: () => ({ mesh: null, box: null, light: null }),
    yaw: 0, pitch: 0, aimAngles: () => ({ yaw: 0, pitch: 0 }),
    setZoom: () => {}, setZero: () => {}, recoil: { reset() {} }, recoilOffset: null,
    mapGround: () => 0, NPC, STATES, npcs: [], targets: [], guards: [], civilians: [], nombreDeCivils, castingDesCivils,
    convoyCar: null, convoyTarget: null, makeJeep: () => new THREE.Group(),
    optionsDeCible, optionsDeGarde, optionsDeCivil, nombreDeGardes, getObstacles, creerRoutine,
    invitesDeLaFete, optionsDInvite, placeCibleDev, feteMontee: null, ...deps,
  }, MAIN_SRC)
}

// La mission montée sous la graine ; f(état du montage, place de chaque PNJ) ; puis tout est démonté. La place d'un PNJ :
// l'ancre places de la carte la plus proche de son point d'apparition.
function monte(mission, graine, f, opts) {
  return withSeed(graine, () => {
    const s = monteur(mission, opts)
    s.fns.mountLevel(6)
    const e = s.etat()
    try {
      const places = Object.entries(e.currentAnchors.places)
      const placeDe = new Map(e.npcs.map(n => {
        const p = n.mesh.position
        const [nom, a] = places.reduce((m, q) => Math.hypot(q[1].x - p.x, q[1].z - p.z) < Math.hypot(m[1].x - p.x, m[1].z - p.z) ? q : m)
        return [n, { nom, ...a, ecart0: Math.hypot(a.x - p.x, a.z - p.z) }]
      }))
      return f(e, placeDe)
    } finally {
      for (const npc of e.npcs) npc.dispose()
      scene.clear()
      clearMap()
    }
  })
}

const rouge = f => {
  try { f() } catch (e) { if (e?.name === 'AssertionError') return true; throw e }
  return false
}
const W = o => { o.updateWorldMatrix(true, false); return o.getWorldPosition(new THREE.Vector3()) }
function os(npc, bare) {
  let found = null
  npc.character.model.traverse(o => { if (o.isBone && hz.boneKey(o.name) === bare) found = o })
  return found
}
// L'oreille droite : 7,5 cm à droite et 5 cm au-dessus de l'os Head, dans le repère de la tête (tests/npc.telephone.test.js).
const oreilleDroite = npc => {
  const tete = os(npc, 'Head')
  return W(tete).add(new THREE.Vector3(-0.075, 0.05, 0).applyQuaternion(tete.getWorldQuaternion(new THREE.Quaternion())))
}
const crane = npc => W(os(npc, 'Head')).lerp(W(os(npc, 'HeadTop_End')), 0.5)

// ─── Les cas, joués sur la mission et sur ses témoins ───────────────────────
// Le compte : 24 PNJ, la cible et 23 invités, aucun garde ; chacun né à sa place, chaque place prise une fois.
function casCompte(mission, deps) {
  monte(mission, 1006, ({ npcs, targets, guards, civilians }, placeDe) => {
    expect(npcs.length, 'PNJ').toBe(24)
    expect(guards.length, 'gardes').toBe(0)
    expect(targets.length, 'cibles').toBe(1)
    expect(civilians.length, 'invités').toBe(23)
    expect(new Set(npcs.map(n => placeDe.get(n).nom)).size, 'une place chacun').toBe(24)
    for (const n of npcs) expect(placeDe.get(n).ecart0, `${placeDe.get(n).nom} : né à sa place`).toBeLessThan(1e-9)
  }, { deps })
}

// 30 s de fête : dix danseurs à chaque image, chacun à sa place, un seul téléphone, celui de la cible, à l'oreille.
function casTrenteSecondes(mission, deps) {
  monte(mission, 1006, ({ npcs, targets: [cible] }, placeDe) => {
    const horsDix = [], loin = []
    for (let k = 1; k * DT <= 30 + 1e-9; k++) {
      for (const n of npcs) n.update(DT)
      const danseurs = npcs.filter(n => n.state === STATES.DANCE)
      if (danseurs.length !== 10 && horsDix.length < 3) horsDix.push(`${(k * DT).toFixed(2)} s : ${danseurs.length} danseurs`)
      if (k % 30 === 0) for (const n of npcs) {
        const p = placeDe.get(n), q = n.mesh.position
        const d = Math.hypot(q.x - p.x, q.z - p.z)
        if (d >= 0.3 && loin.length < 3) loin.push(`${(k * DT).toFixed(2)} s : ${p.nom} à ${d.toFixed(2)} m`)
      }
    }
    expect(horsDix, 'dix danseurs à chaque image').toEqual([])
    for (const n of npcs) expect(n.state === STATES.DANCE, `${placeDe.get(n).nom} : danse selon son rôle`).toBe(placeDe.get(n).nom.startsWith('danse'))
    expect(loin, 'chacun à moins de 0,3 m de sa place').toEqual([])
    const telephones = npcs.filter(n => n.telephone?.visible)
    expect(telephones.length, 'un seul téléphone visible').toBe(1)
    expect(telephones[0]).toBe(cible)
    expect(hz.boneKey(cible.telephone.parent?.name), 'dans la main droite').toBe('RightHand')
    expect(W(cible.telephone).distanceTo(oreilleDroite(cible)), 'à l\'oreille droite').toBeLessThanOrEqual(0.12)
    expect(placeDe.get(cible).nom.startsWith('danse'), 'la cible ne danse pas').toBe(false)
  }, { deps })
}

// 20 graines : au moins 6 places de cible ; jamais une place de danseur.
function casVingtGraines(mission, deps) {
  const places = new Set()
  for (let g = 1; g <= 20; g++) {
    monte(mission, g, ({ targets: [cible] }, placeDe) => { places.add(placeDe.get(cible).nom) }, { deps })
  }
  expect([...places].filter(p => p.startsWith('danse')), 'aucune cible sur la piste').toEqual([])
  expect(places.size, `places de la cible : ${[...places].join(', ')}`).toBeGreaterThanOrEqual(6)
}

// Les invités assis se lèvent devant leur place (la cible en bar2) : assis5 de −1,2 m en z, assis2 de +1,2 m.
function casLever(mission, deps) {
  monte(mission, 1006, ({ npcs, targets: [cible] }, placeDe) => {
    expect(placeDe.get(cible).nom).toBe('bar2')
    const invite = nom => npcs.find(n => placeDe.get(n).nom === nom)
    const a5 = invite('assis5'), a2 = invite('assis2')
    for (let k = 0; k < 120; k++) for (const n of npcs) n.update(DT)
    const z0 = [a5.mesh.position.z, a2.mesh.position.z]
    expect(a5.assis, 'assis5 assis').toBe(true)
    expect(a5.mesh.position.y, 'assis5 à la hauteur de sa place').toBeCloseTo(placeDe.get(a5).assise, 6)
    fuirAutour(npcs, new THREE.Vector3(0, 0, -20), 20)
    expect(a5.state).toBe(STATES.FLEE)
    expect(a2.state).toBe(STATES.FLEE)
    for (let k = 0; k < 16; k++) for (const n of npcs) n.update(DT)
    const dz = [a5.mesh.position.z - z0[0], a2.mesh.position.z - z0[1]]
    expect(Math.abs(dz[0] + 1.2), `assis5 levé devant le canapé côté baie (z a avancé de ${dz[0].toFixed(3)} m, -1,2 attendu à 2 cm près)`).toBeLessThanOrEqual(0.02)
    expect(Math.abs(dz[1] - 1.2), `assis2 levé devant le canapé du fond (z a avancé de ${dz[1].toFixed(3)} m, 1,2 attendu à 2 cm près)`).toBeLessThanOrEqual(0.02)
    expect(a5.mesh.position.y, 'assis5 sur le parquet').toBeCloseTo(0, 6)
    expect(a2.mesh.position.y, 'assis2 sur le parquet').toBeCloseTo(0, 6)
  }, { placeCibleDev: 'bar2', deps })
}

// Les danses et les poses assises décalées : 2 s de fête, puis l'écart de temps, sur le cercle de la durée du clip, d'un
// danseur à l'autre (au moins 5 % de la danse) et d'un invité assis à l'autre (au moins 2 % de la pose ; la cible, à
// sa place tirée, n'en est pas : sa pose est menée par le téléphone).
function casDecalage(mission, deps) {
  monte(mission, 1006, ({ npcs, civilians }, placeDe) => {
    for (let k = 0; k < 120; k++) for (const n of npcs) n.update(DT)
    const ecartMin = (pnj, clip) => {
      const ts = pnj.map(n => { const a = n.character.actions[clip]; return (a.time % a.getClip().duration) / a.getClip().duration })
      return Math.min(...ts.flatMap((a, i) => ts.slice(i + 1).map(b => { const d = Math.abs(a - b); return Math.min(d, 1 - d) })))
    }
    const danseurs = civilians.filter(n => placeDe.get(n).nom.startsWith('danse'))
    const assis = civilians.filter(n => n.assis)
    expect(danseurs.length, 'dix danseurs').toBe(10)
    expect(assis.length, 'des invités assis').toBeGreaterThanOrEqual(4)
    expect(ecartMin(danseurs, 'Dance'), 'd\'un danseur à l\'autre').toBeGreaterThanOrEqual(0.05)
    expect(ecartMin(assis, 'Talk'), 'd\'un invité assis à l\'autre').toBeGreaterThanOrEqual(0.02)
  }, { deps })
}

describe('M6 : la fête à rôles fixes, montée par mountLevel', () => {
  it('24 PNJ, la cible et 23 invités, aucun garde ; chacun né à sa place', () => casCompte(M6))

  it('30 s : dix danseurs à chaque image, chacun à sa place, un seul téléphone, celui de la cible, à l\'oreille', () => casTrenteSecondes(M6), 60000)

  it('20 graines : la cible chez les non-danseurs, au moins 6 places', () => casVingtGraines(M6), 60000)

  it('les modèles posés sont ceux de modelesDeLaMission(M6)', () => {
    const voulus = modelesDeLaMission(M6)
    for (const g of [1, 2, 3]) {
      monte(M6, g, ({ npcs }) => {
        for (const n of npcs) expect(voulus, n.character.cfg.url).toContain(n.character.cfg.url)
      })
    }
  })

  it('la cible imposée en bar2 : du poste, un tir au milieu de son crâne la touche à la tête', () => {
    monte(M6, 1006, ({ npcs, targets: [cible], currentAnchors }, placeDe) => {
      expect(placeDe.get(cible).nom).toBe('bar2')
      expect(placeDe.get(cible).ecart0).toBeLessThan(1e-9)
      for (let k = 0; k < 60; k++) for (const n of npcs) n.update(DT)
      const oeil = new THREE.Vector3(...currentAnchors.oeil)
      const vise = crane(cible)
      const hit = hz.npcHit(new THREE.Ray(oeil, vise.clone().sub(oeil).normalize()), npcs)
      expect(hit?.npc).toBe(cible)
      expect(hit?.part).toBe('tete')
    }, { placeCibleDev: 'bar2' })
  })

  it('les invités assis se lèvent devant leur place à la fuite, comme la cible', () => casLever(M6))

  it('au bout de 2 s, les danses et les poses assises décalées d\'un invité à l\'autre', () => casDecalage(M6))
})

// ─── Témoins rejoués ─────────────────────────────────────────────────
describe('témoins rejoués', () => {
  it('la mission de 3b.11 : rouge sur le compte, la danse et la place de la cible', () => {
    expect(rouge(() => casCompte(M6_3B11)), 'le compte').toBe(true)
    expect(rouge(() => casTrenteSecondes(M6_3B11)), 'la danse').toBe(true)
    expect(rouge(() => casVingtGraines(M6_3B11)), 'la place de la cible').toBe(true)
  }, 120000)

  it('standUp omis dans optionsDInvite : rouge ; la copie neutre passe', () => {
    const copie = r => moduleModifie('src/campaign/party.js', r)
    expect(rouge(() => casLever(M6, copie(['standUp: place.debout ?? null,', ''])))).toBe(true)
    casLever(M6, copie(['standUp: place.debout ?? null,', 'standUp: place.debout ?? null,']))
  }, 60000)

  it('une seule phase pour tous dans optionsDInvite (la danse à l\'unisson) : rouge ; la copie neutre passe', () => {
    const copie = r => moduleModifie('src/campaign/party.js', r)
    expect(rouge(() => casDecalage(M6, copie(['phase: (i * PHI) % 1,', 'phase: 0.5,'])))).toBe(true)
    casDecalage(M6, copie(['phase: (i * PHI) % 1,', 'phase: (i * PHI) % 1,']))
  }, 60000)
})

// ─── La fuite par la porte (tâche 3b.13) ───────────────────────────────
// La mission de la tâche 3b.12 : aucune sortie, ni réaction ni message, la fuite à speed × 8 (la foule et la cible fuient
// vers les côtés, à l'opposé du coup, dès l'impact).
const M6_3B12 = { ...M6, sorties: [], reaction: null, fuiteMessages: undefined, allure: { cibles: 0.7, gardes: 0.5, imprevisibles: true } }
const MESSAGE_PORTE = 'Le commanditaire a quitté la fête.'

// La caméra au poste de M6, le regard sur le milieu de la piste.
function cameraM6(lieux) {
  const c = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 200)
  c.position.set(...lieux.oeil)
  c.lookAt(...lieux.regard)
  c.updateMatrixWorld()
  return c
}
// La mission montée (graine 1006), la cible imposée à placeCible (la route ?placeCible=) ; les règles de main.js en
// harnais (tests/campaign/reglesHarnais.js), image par image dans l'ordre de la boucle. Le coup entendu à 0 s, sans
// silencieux (coupEntendu : la réaction d'A8 planifiée au son du départ) ; la balle au parquet en impact [x, y, z],
// arrivée à 0,06 s : la branche du tir manqué de resolveBullet (reactionsAuTirManque, de panique.js ou d'une copie, puis
// checkGuardAlert) ; impact null : la balle perdue (rien rencontré : ni fuite ni réaction de la foule, resolveBullet ne
// passe pas par cette branche), la cible fuit seule, au son. 13 s d'images au plus, puis 3 s pour les PNJ seuls, la
// mission finie. deps : des modules à la place des vrais dans mountLevel (monteur ; une copie de src/npc.js pour les
// témoins). → { images (la cible après chaque image : t, x, y, z, cap, etat, telephone, danseurs (les invités en DANCE),
// et proche : { d, nom }, le PNJ vivant le plus près d'elle, distance au sol), echecs, t (l'horloge à l'échec), son
// (l'instant de réaction de la cible, sa distance à l'œil / 343), place, porte, entrees (les invités passés du dehors au
// dedans d'un meuble ou d'un mur élargi de 0,3 m, en clair : sa place, l'instant, la position), hesitations (les invités
// qui ont viré plus de trois fois en une demi-seconde, en clair), fuyards (le plus d'invités en fuite à la fois), loin
// ({ d, nom, t } : le plus loin qu'un invité a été de sa place, m, sa place et l'instant), pasRevenus (les invités qui
// ne fuient pas et ne sont pas à leur place 3 s après la fin, en clair), paires (pour chaque paire d'invités, nommée par
// leurs places, leur plus petit écart au sol, hanches contre hanches : mesurerPaires), vitesse ({ v, nom } : le pas le
// plus vif d'un invité qui ne fuit pas, m/s, et sa place) }
function fuiteDansLaFete(mission, placeCible, impact, { panique = { reactionsAuTirManque }, deps, depart = false } = {}) {
  return monte(mission, 1006, ({ targets, guards, civilians, currentAnchors }, placeDe) => {
    const [cible] = targets
    const h = harnais({ mission, lieux: currentAnchors, cibles: targets, gardes: guards, autres: civilians,
      camera: cameraM6(currentAnchors), objets: solidMeshes() })
    // depart (tâche 3b.14) : aucun coup ; l'échéance de l'appel tombe à 0 s (raccroche), la cible part en marchant
    if (depart) h.s.fns.echeanceDeFenetre({ echeance: { evenement: 'raccroche' } })
    else {
      h.s.poser({ statShots: 1 })
      h.s.fns.coupEntendu({ silenced: false })
    }
    const son = cible.mesh.position.distanceTo(h.s.etat().camera.position) / 343
    const point = impact && new THREE.Vector3(...impact)
    const images = [], entrees = [], hesitations = []
    const invites = h.s.etat().npcs.filter(n => n !== cible)
    const dedans = new Map(invites.map(n => [n, dansUnObstacle(n.mesh.position)]))
    const caps = new Map(invites.map(n => [n, { cap: n.mesh.rotation.y, virages: [] }]))
    const ecartASaPlace = n => Math.hypot(n.mesh.position.x - placeDe.get(n).x, n.mesh.position.z - placeDe.get(n).z)
    let t = null, impacte = false, fuyards = 0, loin = { d: 0 }
    // L'écart au sol le plus petit de chaque paire d'invités, hanches contre hanches (NPC.corps), à chaque image
    const paires = new Map()
    const mesurerLesPaires = () => mesurerPaires(invites, placeDe, paires)
    // Le pas le plus vif d'un invité qui ne fuit pas, son ancre d'une image à l'autre (m/s)
    const avant = new Map(invites.map(n => [n, { x: n.mesh.position.x, z: n.mesh.position.z }]))
    let vitesse = { v: 0 }
    for (let k = 1; k <= (depart ? 25 : 13) * 60 && h.s.etat().gamePhase === 'playing'; k++) {
      if (point && !impacte && h.s.etat().missionClock + DT >= 0.06) {
        impacte = true
        panique.reactionsAuTirManque(h.s.etat().npcs, point, mission)
        h.s.fns.checkGuardAlert(point, { silenced: false })
      }
      h.image()
      if (h.s.etat().gamePhase !== 'playing') { t = h.s.etat().missionClock; break }
      const p = cible.mesh.position
      let proche = null
      for (const n of invites) {
        if (!n.alive) continue
        const q = n.mesh.position, d = Math.hypot(q.x - p.x, q.z - p.z)
        if (!proche || d < proche.d) proche = { d, nom: placeDe.get(n).nom }
        const dans = dansUnObstacle(q)
        if (dans && !dedans.get(n)) entrees.push(`${placeDe.get(n).nom} à ${h.s.etat().missionClock.toFixed(2)} s, (${q.x.toFixed(2)} ; ${q.z.toFixed(2)})`)
        dedans.set(n, dans)
        const c = caps.get(n), maintenant = h.s.etat().missionClock
        if (ecartDAngle(n.mesh.rotation.y, c.cap) > VIRAGE.angle) {
          c.virages.push(maintenant)
          const recents = c.virages.filter(v => v > maintenant - VIRAGE.fenetreS - 1e-9).length
          if (recents > VIRAGE.auPlus && !c.hesite) {
            c.hesite = true
            hesitations.push(`${placeDe.get(n).nom} : ${recents} virages en ${VIRAGE.fenetreS} s, à ${maintenant.toFixed(2)} s`)
          }
        }
        c.cap = n.mesh.rotation.y
        const e = ecartASaPlace(n)
        if (e > loin.d) loin = { d: e, nom: placeDe.get(n).nom, t: h.s.etat().missionClock }
      }
      mesurerLesPaires()
      for (const n of invites) {
        const a = avant.get(n), q = n.mesh.position, v = Math.hypot(q.x - a.x, q.z - a.z) / DT
        if (n.state !== STATES.FLEE && v > vitesse.v) vitesse = { v, nom: placeDe.get(n).nom }
        avant.set(n, { x: q.x, z: q.z })
      }
      fuyards = Math.max(fuyards, invites.filter(n => n.state === STATES.FLEE).length)
      images.push({ t: h.s.etat().missionClock, x: p.x, y: p.y, z: p.z, cap: cible.mesh.rotation.y, etat: cible.state,
        telephone: !!cible.telephone?.visible, proche, danseurs: invites.filter(n => n.state === STATES.DANCE).length })
    }
    // La mission finie (la cible à la porte), 3 s de plus pour les PNJ : ceux qui s'étaient écartés sans fuir reviennent
    for (let k = 0; k < 3 * 60; k++) for (const n of h.s.etat().npcs) n.update(DT)
    const pasRevenus = invites.filter(n => n.state !== STATES.FLEE && ecartASaPlace(n) > 1e-6)
      .map(n => `${placeDe.get(n).nom} à ${ecartASaPlace(n).toFixed(3)} m de sa place`)
    return { images, entrees, hesitations, fuyards, loin, pasRevenus, paires, vitesse, echecs: h.journal.echecs, t, son,
      place: placeDe.get(cible),
      porte: currentAnchors.sorties.porte }
  }, { placeCibleDev: placeCible, deps })
}
// Les paires d'invités vivants (nommées par leurs places, dans l'ordre de invites) : l'écart au sol de leurs corps
// (NPC.corps : les hanches), le plus petit jusqu'ici, gardé dans paires
function mesurerPaires(invites, placeDe, paires) {
  const corps = invites.map(n => n.alive ? n.corps() : null)
  for (let a = 0; a < invites.length; a++) {
    if (!corps[a]) continue
    for (let b = a + 1; b < invites.length; b++) {
      if (!corps[b]) continue
      const cle = `${placeDe.get(invites[a]).nom} et ${placeDe.get(invites[b]).nom}`
      const d = Math.hypot(corps[a][0] - corps[b][0], corps[a][1] - corps[b][1])
      if (!(paires.get(cle) <= d)) paires.set(cle, d)
    }
  }
}
// La fête au calme, la cible imposée à placeCible, montée comme fuiteDansLaFete (graine 1006) : CALME_S d'images sans
// coup de feu (une boucle entière du clip de danse, 21,4 s), la plus petite distance de chaque paire d'invités (mesurerPaires)
const CALME_S = 22
function pairesAuCalme(placeCible, deps) {
  return monte(M6, 1006, ({ targets, npcs }, placeDe) => {
    const invites = npcs.filter(n => n !== targets[0])
    const paires = new Map()
    for (let k = 1; k <= CALME_S * 60; k++) {
      for (const n of npcs) n.update(DT)
      mesurerPaires(invites, placeDe, paires)
    }
    return paires
  }, { placeCibleDev: placeCible, deps })
}
// Dans un obstacle de la carte élargi de 0,3 m (blocked de src/npc.js élargit de 0,35 m : un PNJ qui longe un mur s'arrête
// à 0,35 m moins un pas de sa boîte)
const dansUnObstacle = ({ x, z }, r = 0.3) => getObstacles().some(o => x > o.minX - r && x < o.maxX + r && z > o.minZ - r && z < o.maxZ + r)
const ecartDAngle = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))
// Un virage : le cap d'un invité qui change de plus de 45° d'une image à la suivante. Au plus trois en une demi-seconde
// (un coin de murs : deux quarts de tour, puis un écart) ; au-delà, il hésite entre deux caps (le cap gardé de
// NPC._cederLePassage l'évite : sans lui, mesuré, quatre virages en 0,5 s, l'invité de baie1 quand la cible part de
// baie2, celui d'assis4 quand elle part d'assis6 ; témoin rejoué plus bas)
const VIRAGE = { angle: Math.PI / 4, auPlus: 3, fenetreS: 0.5 }
const fmt = i => `${i.t.toFixed(3)} s : (${i.x.toFixed(2)} ; ${i.z.toFixed(2)}), ${i.etat}`

// Depuis bar1, la place la plus loin de la porte : la cible reste à sa place (0,3 m près) jusqu'à son instant de réaction
// plus 0,5 s de stupeur ; elle part alors (à deux images près), le cap vers l'ancre porte à 5° près dès sa première image
// de course, à 2,5 m/s ; l'échec « Le commanditaire a quitté la fête. » en moins de 12 s (calcul : 27,37 m jusqu'à
// l'ancre, 26,87 jusqu'à son rayon d'atteinte, 10,75 s à 2,5 m/s, plus le son et la stupeur : 11,37 s).
function casFuiteDuBar(r) {
  expect(r.place.nom).toBe('bar1')
  const depart = r.son + 0.5
  expect(r.images.filter(i => i.t < depart - 1e-9 && Math.hypot(i.x - r.place.x, i.z - r.place.z) > 0.3).slice(0, 3).map(fmt),
    `à sa place jusqu'à sa réaction (${r.son.toFixed(3)} s) plus 0,5 s de stupeur`).toEqual([])
  const k = r.images.findIndex(i => i.etat === STATES.FLEE)
  expect(k, 'en fuite').toBeGreaterThan(0)
  const f = r.images[k]
  expect(f.t, 'la fuite au bout de la stupeur').toBeGreaterThanOrEqual(depart - DT)
  expect(f.t).toBeLessThanOrEqual(depart + 2 * DT)
  const c = r.images[k + 1]
  const versLaPorte = Math.atan2(r.porte.x - f.x, r.porte.z - f.z)
  expect(ecartDAngle(c.cap, versLaPorte) * 180 / Math.PI, 'le cap vers la porte dès la première image de course').toBeLessThanOrEqual(5)
  const d = r.images[k + 61]
  expect(Math.hypot(d.x - f.x, d.z - f.z) / (d.t - f.t), 'à 2,5 m/s').toBeCloseTo(2.5, 1)
  expect(r.echecs).toEqual([MESSAGE_PORTE])
  expect(r.t, `l'échec à ${r.t?.toFixed(3)} s`).toBeLessThan(12)
}

// Assise en assis2, téléphone à l'oreille, le même tir à 2 m : sa stupeur passée, elle se lève par fuirVers (comme
// toute fuite : _commencerFuite) ; au bout du fondu (0,25 s, 16 images), sur le parquet, sa position moins les pas de
// course (2,5 × dt par image vers la porte, depuis la position d'avant l'image) a avancé de son standUp [0 ; 1,2] à 2 cm
// près, le téléphone lâché ; elle franchit la porte en moins de 4 s après le coup (calcul : 3,2 s, son et stupeur
// compris). Assise, la stupeur ne la tourne pas vers le tireur : son cap reste celui de sa place jusqu'à son lever
// (écart de la tâche : tournée, ses jambes entreraient dans le canapé).
function casFuiteAssise(r) {
  expect(r.place.nom).toBe('assis2')
  const k = r.images.findIndex(i => i.etat === STATES.FLEE)
  expect(k, 'en fuite').toBeGreaterThan(0)
  const depart = r.images[k]
  const course = new THREE.Vector3()
  for (let j = k + 1; j <= k + 16; j++) {
    const a = r.images[j - 1]
    course.add(new THREE.Vector3(r.porte.x - a.x, 0, r.porte.z - a.z).normalize().multiplyScalar(2.5 * DT))
  }
  const leve = r.images[k + 16]
  const pas = [leve.x - depart.x - course.x, leve.z - depart.z - course.z]
  expect(leve.y, 'sur le parquet').toBeCloseTo(0, 6)
  expect(Math.hypot(pas[0], pas[1] - 1.2), `levée devant le canapé : (${pas.map(v => v.toFixed(3)).join(' ; ')}), standUp [0 ; 1,2] à 2 cm près`).toBeLessThanOrEqual(0.02)
  expect(leve.telephone, 'le téléphone lâché').toBe(false)
  expect(r.echecs).toEqual([MESSAGE_PORTE])
  expect(r.t, `l'échec à ${r.t?.toFixed(3)} s`).toBeLessThan(4)
}
function casStupeurAssise(r) {
  const stupeur = r.images.filter(i => i.etat === STATES.REACT)
  expect(stupeur.length, 'une stupeur').toBeGreaterThan(20)
  expect(stupeur.filter(i => ecartDAngle(i.cap, r.place.cap) > 1e-9).slice(0, 3).map(i => `${fmt(i)}, cap ${i.cap.toFixed(3)}`),
    `assise, le cap de sa place (${r.place.cap})`).toEqual([])
}

const BAR1 = [9.7, 0, -22.5], ASSIS2 = [-9.5, 0, -22.05]
// La copie de panique.js de la révision précédente du plan : seule la seconde chance (apresTirManque) écarte les cibles
const paniqueSurApresTirManque = () => moduleModifie('src/campaign/panique.js',
  ['const ecarteSesCibles = m => fuiteParSorties(m) || !!m.apresTirManque', 'const ecarteSesCibles = m => !!m.apresTirManque'], { fuiteParSorties })

describe('M6 : un tir manqué, le commanditaire fuit par la porte à travers la foule (tâche 3b.13)', () => {
  it('depuis bar1 : à sa place jusqu\'à sa réaction et 0,5 s de stupeur, puis vers la porte à 2,5 m/s ; l\'échec en moins de 12 s', () => {
    casFuiteDuBar(fuiteDansLaFete(M6, 'bar1', BAR1))
  }, 60000)

  it('assise en assis2 : levée devant le canapé au bout du fondu, le téléphone lâché ; la porte en moins de 4 s', () => {
    const r = fuiteDansLaFete(M6, 'assis2', ASSIS2)
    casStupeurAssise(r)
    casFuiteAssise(r)
  }, 60000)

  it('témoin : la mission de 3b.12 (fuite latérale, aucune sortie) : jamais à la porte ; rouge', () => {
    const r = fuiteDansLaFete(M6_3B12, 'bar1', BAR1)
    expect(r.echecs.includes(MESSAGE_PORTE)).toBe(false)
    expect(rouge(() => casFuiteDuBar(r))).toBe(true)
  }, 60000)

  it('témoin : les cibles écartées sur apresTirManque seul : la cible part dès l\'impact ; rouge sur « à sa place »', () => {
    const r = fuiteDansLaFete(M6, 'bar1', BAR1, { panique: paniqueSurApresTirManque() })
    const partie = r.images.find(i => i.t < r.son + 0.5 - 1e-9 && Math.hypot(i.x - r.place.x, i.z - r.place.z) > 0.3)
    expect(partie, 'partie avant sa réaction').toBeTruthy()
    expect(rouge(() => casFuiteDuBar(r))).toBe(true)
  }, 60000)
})

// ─── Le passage du commanditaire (relecture de 3b.13) ───────────────────────
// Les 14 places des non-danseurs, où la cible est tirée (3b.12)
const NON_DANSEURS = ['bar1', 'bar2', 'bar3', 'bar4', 'dj1', 'dj2', 'baie1', 'baie2',
  'assis1', 'assis2', 'assis3', 'assis4', 'assis5', 'assis6']
// Le tir manqué au parquet à 2 m de la place (de son point debout pour une place assise), vers le milieu de la piste
function impactPres(place) {
  const x = place.x + (place.debout?.[0] ?? 0), z = place.z + (place.debout?.[1] ?? 0)
  const dx = 0 - x, dz = -20 - z, d = Math.hypot(dx, dz)
  return [x + 2 * dx / d, 0, z + 2 * dz / d]
}
// Au sol, jamais moins de cet écart entre la cible qui court et un invité (m) : deux corps côte à côte, épaule contre
// épaule, en sont à 0,45 m environ
const ECART_MIN_M = 0.5
// Entre deux invités, hanches contre hanches, jamais moins que cet écart (épaule contre épaule), ou que le leur au calme
// s'il est plus petit (troisième relecture de 3b.13 : le pas de côté poussait un danseur dans son voisin)
const ECART_PAIRE_M = 0.45
// Le pas de côté d'un invité, au plus (m) : la moitié de son empreinte (la danse porte les hanches à 1 m de l'ancre :
// 0,5 m) et le couloir (PASSAGE.demiLargeurM, 0,7 m) quand le milieu de l'empreinte est sur la ligne de la cible, plus
// 0,3 m (la ligne qui dérive pendant qu'il s'écarte) ; avant la troisième relecture de 3b.13, le faux clip de danse ne
// portait pas les hanches, et la borne était de 1 m
const PAS_MAX_M = 1.5
// Depuis chacune des 14 places, un tir manqué à 2 m (ou, perdue, la balle perdue : personne d'autre ne fuit) : de sa
// première image de fuite à la porte, la cible ne passe jamais à moins d'ECART_MIN_M d'un invité vivant ; aucun invité
// n'entre dans un meuble ou un mur (élargi de 0,3 m), aucun n'hésite (plus de trois virages en 0,5 s) ; ceux qui ne fuient pas sont
// revenus à leur place 3 s après la fin ; elle passe toujours la porte. La balle perdue : aucun invité ne fuit, les dix
// danseurs dansent à chaque image, aucun ne s'éloigne de plus de PAS_MAX_M de sa place ni plus vite que
// PASSAGE.pasMaxMS, et aucune paire d'invités ne se
// rapproche sous min(son écart au calme, ECART_PAIRE_M), hanches contre hanches. → les défauts, place par place
function casPassage(deps, { perdue = false, depart = false } = {}) {
  const places = monte(M6, 1006, e => e.currentAnchors.places, { deps })
  const defauts = []
  for (const nom of NON_DANSEURS) {
    const r = fuiteDansLaFete(M6, nom, perdue || depart ? null : impactPres(places[nom]), { deps, depart })
    expect(r.echecs, `${nom} : la porte`).toEqual([MESSAGE_PORTE])
    // Le départ en marchant (tâche 3b.14) : sa marche, de sa première image à la porte ; personne ne fuit (aucun coup)
    const course = r.images.slice(r.images.findIndex(i => i.etat === (depart ? STATES.WALK : STATES.FLEE)))
    const pire = course.reduce((m, i) => i.proche.d < m.proche.d ? i : m)
    const sous = course.filter(i => i.proche.d < ECART_MIN_M).length
    if (sous) defauts.push(`${nom} : ${pire.proche.d.toFixed(2)} m de l'invité de ${pire.proche.nom} à ${pire.t.toFixed(2)} s, ${sous} images sous ${ECART_MIN_M} m`)
    for (const e of r.entrees) defauts.push(`${nom} : l'invité de ${e} dans un meuble ou un mur`)
    for (const v of r.hesitations) defauts.push(`${nom} : l'invité de ${v}`)
    for (const v of r.pasRevenus) defauts.push(`${nom} : l'invité de ${v}, 3 s après la fin`)
    if (!perdue && !depart) continue
    if (r.fuyards) defauts.push(`${nom} : ${r.fuyards} invités en fuite`)
    if (r.images.some(i => i.danseurs !== 10)) defauts.push(`${nom} : les dix danseurs ne dansent pas à chaque image`)
    if (r.vitesse.v > PASSAGE.pasMaxMS + 1e-6) {
      defauts.push(`${nom} : l'invité de ${r.vitesse.nom} s'écarte à ${r.vitesse.v.toFixed(2)} m/s`)
    }
    if (r.loin.d >= PAS_MAX_M) {
      defauts.push(`${nom} : l'invité de ${r.loin.nom} à ${r.loin.d.toFixed(2)} m de sa place, à ${r.loin.t.toFixed(2)} s`)
    }
    // Le pas de côté ne pousse pas un invité dans un autre : chaque paire reste à min(son écart au calme, ECART_PAIRE_M)
    const calme = pairesAuCalme(nom, deps)
    for (const [cle, d] of r.paires) {
      const seuil = Math.min(calme.get(cle) ?? Infinity, ECART_PAIRE_M)
      if (d < seuil - 1e-3) {
        defauts.push(`${nom} : les invités de ${cle} à ${d.toFixed(3)} m, ${calme.get(cle).toFixed(3)} m au calme`)
      }
    }
  }
  return defauts
}

describe('M6 : la course du commanditaire vers la porte, à travers la foule qui s\'écarte (relectures de 3b.13)', () => {
  it(`depuis les 14 places, un tir manqué à 2 m : jamais à moins de ${ECART_MIN_M} m d'un invité, aucun invité dans un meuble`, () => {
    expect(casPassage(), `écart au sol de la cible à l'invité le plus proche`).toEqual([])
  }, 120000)

  it(`depuis les 14 places, la balle perdue (la foule ne fuit pas) : jamais à moins de ${ECART_MIN_M} m d'un invité, qui s'écarte d'un pas et revient`, () => {
    expect(casPassage(undefined, { perdue: true }), `écart au sol de la cible à l'invité le plus proche`).toEqual([])
  }, 120000)

  // Le départ en marchant (tâche 3b.14) : l'appel fini, la cible raccroche et marche vers la porte à 1,3 m/s, à travers une
  // foule qui ne fuit pas ; les invités sur sa ligne font un pas de côté (partirVers l'inscrit parmi les coureurs).
  // Témoin : le _course de 3b.13, nul hors de la fuite (rejoué plus bas)
  it(`depuis les 14 places, le départ en marchant au bout de l'appel : jamais à moins de ${ECART_MIN_M} m d'un invité, qui s'écarte d'un pas et revient`, () => {
    expect(casPassage(undefined, { depart: true }), `écart au sol de la cible à l'invité le plus proche`).toEqual([])
  }, 240000)
})

// ─── Témoins de src/npc.js rejoués ─────────────────────────────────
// Une copie de src/npc.js modifiée par un remplacement exact (moduleModifie), ses imports rendus par les vrais modules,
// montée à la place du NPC (monteur, deps) : les témoins de la fuite assise (tâche 3b.13) et du passage (sa relecture),
// gardés dans ce fichier au lieu d'une mutation passagère.
const DEPS_NPC = {
  THREE, scene, spawnCharacter: characters.spawnCharacter, animateRig: characters.animateRig, getObstacles, disposeObject,
  npcCastsShadow, zonesFromSkeleton: hz.zonesFromSkeleton, zonesFromProcedural: hz.zonesFromProcedural, boneKey: hz.boneKey,
  osDuTelephone: phonePose.osDuTelephone, poserTelephone: phonePose.poserTelephone, creerTelephone: phonePose.creerTelephone,
  tenirTelephone: phonePose.tenirTelephone, allumerEcran: phonePose.allumerEcran, APPEL, PASSAGE, allerVers,
}
function npcModifie(remplacement) {
  const { NPC: N, STATES: S } = moduleModifie('src/npc.js', remplacement, DEPS_NPC)
  return { NPC: N, STATES: S }
}
const MENER_LE_PASSAGE = '      const pas = this._cederLePassage(spd, wasInside)'
const CAP_LIBRE = '        const [x, z] = caps.find(([cx, cz]) => !devant(cx, cz)) ?? caps[0]'
// Le pas de côté des invités calmes (seconde relecture de 3b.13) : son appel dans NPC.update
const PAS_DE_COTE = '    if (this._pasDeCote || COUREURS.size) this._laisserPasser(dt)\n'
// Le cap gardé de NPC._cederLePassage (relecture de 3b.13)
const CAP_GARDE = '    if (this._ecarte === c && e >= Math.max(0, -l) - 1e-9 && libre(d.x, d.z)) return spd\n'

describe('témoins de src/npc.js rejoués (une copie modifiée, montée à la place du NPC)', () => {
  it('la copie neutre passe : la stupeur et le lever d\'assis2, le passage depuis les 14 places, tir à 2 m et balle perdue', () => {
    const deps = npcModifie([MENER_LE_PASSAGE, MENER_LE_PASSAGE])
    const r = fuiteDansLaFete(M6, 'assis2', ASSIS2, { deps })
    casStupeurAssise(r)
    casFuiteAssise(r)
    expect(casPassage(deps)).toEqual([])
    expect(casPassage(deps, { perdue: true })).toEqual([])
    expect(casPassage(deps, { depart: true })).toEqual([])
  }, 240000)

  it('le _course de 3b.13, nul hors de la fuite : la cible qui part en marchant passe à travers des invités ; rouge', () => {
    const defauts = casPassage(npcModifie(['const but = this.state === STATES.FLEE ? this.cibleFuite : depart ? this.routine.point : null',
      'const but = this.state === STATES.FLEE ? this.cibleFuite : null']), { depart: true })
    expect(defauts.filter(d => d.includes(' images sous ')).length, defauts.join('\n')).toBeGreaterThan(0)
  }, 240000)

  it('sans le pas de côté (le code de la première relecture) : la balle perdue, la cible passe à travers des danseurs ; rouge', () => {
    // Vu rouge sur le src/npc.js de 5df82ef lui-même, les mêmes sept places : bar1 (0,05 m de danse1), bar2, bar4 (0,02 m
    // de danse10), dj1, dj2 (0,28 m de dj1), baie1 (0,04 m de danse6), baie2 (0,13 m de danse7)
    const defauts = casPassage(npcModifie([PAS_DE_COTE, '']), { perdue: true })
    expect(defauts.filter(d => d.includes(' images sous ')).length, defauts.join('\n')).toBeGreaterThanOrEqual(7)
  }, 120000)

  it('le pas de côté sans regarder les autres invités (seconde relecture) : un danseur entre dans son voisin ; rouge', () => {
    // Vu rouge sur le src/npc.js de 836cd42 lui-même (le faux clip de danse portant les hanches comme le vrai) : danse3 et
    // danse8, 0,61 m au calme, à 0,26 m depuis bar1, 0,01 m depuis bar2, 0,06 m depuis bar4, 0,33 m depuis baie2
    const sansVoisins = npcModifie(['        const k = pasLibre(s, d)\n', '        const k = s * d\n'])
    const defauts = casPassage(sansVoisins, { perdue: true })
    const paires = defauts.filter(d => d.includes(' au calme'))
    expect(paires.filter(d => /^(bar1|bar4) : les invités de danse3 et danse8/.test(d)).length, defauts.join('\n')).toBe(2)
  }, 120000)

  it('le pas de côté sans plafond de vitesse : la balle perdue, un danseur glisse à plus de 1,5 m/s ; rouge', () => {
    const neutre = ['    const w = 2 / PASSAGE.pasS', '    const w = 2 / PASSAGE.pasS']
    const { NPC: N, STATES: S } = moduleModifie('src/npc.js', neutre, { ...DEPS_NPC, PASSAGE: { ...PASSAGE, pasMaxMS: Infinity } })
    const defauts = casPassage({ NPC: N, STATES: S }, { perdue: true })
    expect(defauts.filter(d => / s'écarte à /.test(d)).length, defauts.join('\n')).toBeGreaterThan(0)
  }, 120000)

  it('la course qui part de l\'assise pendant le lever, au lieu du point debout : la cible frôle un invité ; rouge', () => {
    const defauts = casPassage(npcModifie(['const x = p.x + (s ? s[0] * (1 - r.k) : 0), z = p.z + (s ? s[1] * (1 - r.k) : 0)',
      'const x = p.x, z = p.z']))
    expect(defauts.filter(d => d.includes(' images sous ')).length, defauts.join('\n')).toBeGreaterThan(0)
  }, 120000)

  it('sans le cap gardé de _cederLePassage : des invités hésitent entre deux caps ; rouge', () => {
    const defauts = casPassage(npcModifie([CAP_GARDE, '']))
    expect(defauts.filter(d => d.includes(' virages en ')).length, defauts.join('\n')).toBeGreaterThan(0)
  }, 120000)

  it('fuirVers sans _commencerFuite (l\'état FLEE posé seul) : elle glisse assise, sans pas debout ; rouge', () => {
    const deps = npcModifie(['    this._commencerFuite()\n    this.lockState = null', '    this.state = STATES.FLEE\n    this.lockState = null'])
    expect(rouge(() => casFuiteAssise(fuiteDansLaFete(M6, 'assis2', ASSIS2, { deps })))).toBe(true)
  }, 60000)

  it('react qui tourne un PNJ assis vers le tireur : rouge sur le cap de sa place pendant la stupeur', () => {
    const deps = npcModifie(['if (dir.length() > 0.01 && !this.assis) {', 'if (dir.length() > 0.01) {'])
    expect(rouge(() => casStupeurAssise(fuiteDansLaFete(M6, 'assis2', ASSIS2, { deps })))).toBe(true)
  }, 60000)

  it('sans _cederLePassage (le code de 3b.13) : la cible passe à travers des invités ; rouge', () => {
    const defauts = casPassage(npcModifie([MENER_LE_PASSAGE, '      const pas = spd']))
    expect(defauts.filter(d => d.includes(' images sous ')).length, defauts.join('\n')).toBeGreaterThanOrEqual(10)
  }, 120000)

  it('le quart de tour d\'avant (toujours le même, sans regarder le nouveau cap) : des invités entrent dans un meuble ; rouge', () => {
    const defauts = casPassage(npcModifie([CAP_LIBRE, '        const [x, z] = caps[0]']))
    expect(defauts.filter(d => d.endsWith('dans un meuble ou un mur')).length, defauts.join('\n')).toBeGreaterThan(0)
  }, 120000)
})

// ─── L'appel de 90 s (tâche 3b.14 ; décision 8 de la spec : « l'écran s'éteint et il se lève ») ─────────────────
// La mission montée (graine 1006), la cible imposée à placeCible ; les règles de main.js en harnais, le départ signalé à
// 0 s (startLevel : signaler('depart') ouvre la fenêtre appel), puis les images de la boucle : à l'échéance, la fenêtre
// d'A8 (window.js) rend l'événement raccroche, qu'echeanceDeFenetre signale (la ligne d'Anton) et passe à
// raccrocherEtPartir. tuerA : l'instant (horloge de la mission) où la cible est abattue (le dernier tir mortel, puis
// killTarget), null sinon ; jusqua : la dernière seconde d'horloge menée. → { images (la cible après chaque image : t, x,
// y, z, etat, auTelephone, ecran (le halo allumé), routine), echecs, t (l'horloge à l'échec), radio (les lignes d'Anton
// dans le fil), killcam, place, porte }
function appelDansLaFete(mission, placeCible, { tuerA = null, jusqua = 100, deps } = {}) {
  return monte(mission, 1006, ({ targets, guards, civilians, currentAnchors }, placeDe) => {
    const [cible] = targets
    const h = harnais({ mission, lieux: currentAnchors, cibles: targets, gardes: guards, autres: civilians,
      camera: cameraM6(currentAnchors), objets: solidMeshes() })
    h.s.fns.signaler('depart')
    const images = []
    let t = null, tue = false
    for (let k = 1; k <= jusqua * 60 && h.s.etat().gamePhase === 'playing'; k++) {
      if (tuerA !== null && !tue && h.s.etat().missionClock >= tuerA) {
        tue = true
        h.s.poser({ dernierTirMortel: { cible, cibleId: 0, derniere: true, fin: 'immediate' } })
        h.s.fns.killTarget(cible)
      }
      h.image()
      if (h.s.etat().gamePhase !== 'playing') { t = h.s.etat().missionClock; break }
      const p = cible.mesh.position
      images.push({ t: h.s.etat().missionClock, x: p.x, y: p.y, z: p.z, etat: cible.state, auTelephone: cible.auTelephone,
        ecran: !!cible.telephone?.userData.halo.visible, routine: cible.routineType, alive: cible.alive })
    }
    return { images, echecs: h.journal.echecs, t, killcam: h.s.etat().killcamActive,
      radio: [...h.killFeed.querySelectorAll('.kill-entry.radio')].map(e => e.lastChild.textContent),
      place: placeDe.get(cible), porte: currentAnchors.sorties.porte }
  }, { placeCibleDev: placeCible, deps })
}
const fmtA = i => `${i.t.toFixed(3)} s : (${i.x.toFixed(2)} ; ${i.y.toFixed(2)} ; ${i.z.toFixed(2)}), ${i.etat}, téléphone ${i.auTelephone}, écran ${i.ecran}`

// Assise en assis2 : à 89,9 s, elle téléphone (à l'oreille, l'écran allumé, à sa place, assise) ; à la première image de
// 90 s, l'événement raccroche : l'écran éteint, « Il raccroche. Il s'en va. » dans le fil ; au bout du fondu (0,25 s),
// debout sur le parquet devant son canapé (son pas debout [0 ; 1,2] fait, moins la marche) ; puis elle marche (état walk,
// routine depart) vers la porte à 1,3 m/s ; l'atteindre : l'échec « Le commanditaire a quitté la fête. », avant 97 s
// (calcul : 4,1 s de marche, lever compris, depuis un canapé).
function casAppel(r) {
  expect(r.place.nom).toBe('assis2')
  const avant = r.images.filter(i => i.t <= 89.9 + 1e-9)
  expect(avant.filter(i => !i.auTelephone || !i.ecran || Math.hypot(i.x - r.place.x, i.z - r.place.z) > 0.05).slice(0, 3).map(fmtA),
    'à sa place, au téléphone, l\'écran allumé, jusqu\'à 89,9 s').toEqual([])
  // la première image où elle a raccroché : celle de 90 s (l'horloge, somme d'images de 1/60 s, peut y rester d'un
  // cheveu sous 90 : l'échéance tombe alors à l'image suivante)
  const k = r.images.findIndex(i => !i.auTelephone)
  expect(k, 'elle raccroche').toBeGreaterThan(0)
  const a90 = r.images[k]
  expect(a90.t, `elle raccroche à 90 s (${fmtA(a90)})`).toBeGreaterThanOrEqual(90 - 1e-6)
  expect(a90.t).toBeLessThanOrEqual(90 + DT + 1e-6)
  expect([a90.auTelephone, a90.ecran, a90.routine], `à 90 s, raccroché, l'écran éteint, le départ (${fmtA(a90)})`).toEqual([false, false, 'depart'])
  expect(r.radio, 'Anton au raccroché').toEqual(['Il raccroche. Il s\'en va.'])
  // au bout du fondu : debout devant son canapé ; la marche, vers la porte depuis la position d'avant chaque image
  const marche = new THREE.Vector3()
  for (let j = k; j <= k + 15; j++) {
    const a = r.images[j - 1]
    marche.add(new THREE.Vector3(r.porte.x - a.x, 0, r.porte.z - a.z).normalize().multiplyScalar(1.3 * DT))
  }
  const leve = r.images[k + 15]
  const pas = [leve.x - r.images[k - 1].x - marche.x, leve.z - r.images[k - 1].z - marche.z]
  expect(leve.y, 'debout sur le parquet').toBeCloseTo(0, 6)
  expect(Math.hypot(pas[0], pas[1] - 1.2), `levée devant son canapé : (${pas.map(v => v.toFixed(3)).join(' ; ')})`).toBeLessThanOrEqual(0.03)
  const b = r.images[k + 30], c = r.images[k + 90]
  expect([b.etat, b.routine]).toEqual([STATES.WALK, 'depart'])
  const versLaPorte = i => Math.hypot(r.porte.x - i.x, r.porte.z - i.z)
  expect((versLaPorte(b) - versLaPorte(c)) / (c.t - b.t), 'vers la porte à 1,3 m/s').toBeCloseTo(1.3, 1)
  expect(r.echecs).toEqual([MESSAGE_PORTE])
  expect(r.t, `l'échec à ${r.t?.toFixed(3)} s`).toBeLessThan(97)
}

describe('M6 : l\'appel de 90 s, le commanditaire raccroche et s\'en va par la porte (tâche 3b.14)', () => {
  it('assise en assis2 : au téléphone jusqu\'à 89,9 s ; à 90 s, l\'écran éteint, levée, vers la porte à 1,3 m/s ; l\'échec à la porte avant 97 s', () => {
    casAppel(appelDansLaFete(M6, 'assis2'))
  }, 120000)

  it('abattue en marchant vers la porte, à 92 s : la réussite (le ralenti), aucun échec', () => {
    const r = appelDansLaFete(M6, 'assis2', { tuerA: 92, jusqua: 100 })
    const k = r.images.findIndex(i => !i.alive)
    expect(r.images[k - 1].routine, 'abattue pendant son départ').toBe('depart')
    expect([r.killcam, r.echecs]).toEqual([true, []])
  }, 120000)

  it('témoin : sans fenêtre (la mission de 3b.13) : à 120 s, elle téléphone encore ; rouge', () => {
    const r = appelDansLaFete({ ...M6, fenetres: [], radio: [] }, 'assis2', { jusqua: 120 })
    expect([r.images.at(-1).auTelephone, r.images.at(-1).ecran, r.echecs], 'à 120 s, toujours au téléphone').toEqual([true, true, []])
    expect(rouge(() => casAppel(r))).toBe(true)
  }, 120000)
})

// ─── La fête qu'on entend, coupée par la panique (tâche 3b.15) ─────────
// La musique de la fête se coupe à la panique, quelle qu'en soit la cause : la boucle de main.js le lit dans les
// événements des PNJ ('fuite', poussé à l'entrée en fuite : NPC._commencerFuite). Ici, un tir manqué au parquet à 2 m de
// la cible en bar1, la réaction d'A8 planifiée au son du départ (le harnais des règles, comme fuiteDansLaFete) : dans les
// 2 s, au moins un PNJ rend 'fuite' par prendreEvenements(), et la cible en est (elle fuit vers la porte au bout de sa
// stupeur, par fuirVersLaSortie). Témoin : le src/npc.js de 3b.14, dont la fuite ne pousse rien (vu rouge).
// La chaîne entière (relecture de 3b.15) : l'image du harnais prend ces événements comme la boucle
// (signalerEvenementsDesPnj, juste après les PNJ), et la fête est coupée dans les 2 s (couperLaFete : feteCoupee vraie,
// couperFete appelée, journal.feteCoupee). Les événements rendus sont relevés au passage (prendreEvenements enveloppé),
// sans en prendre aucun à la place de la boucle. Témoin : main.js sans « if (e === 'fuite') couperLaFete() » (vu rouge).
function fuitesDansLaFete(mission, placeCible, impact, source = MAIN_SRC) {
  return monte(mission, 1006, ({ targets, guards, civilians, currentAnchors }, placeDe) => {
    const [cible] = targets
    const h = harnais({ mission, lieux: currentAnchors, cibles: targets, gardes: guards, autres: civilians,
      camera: cameraM6(currentAnchors), objets: solidMeshes(), source })
    h.s.poser({ statShots: 1 })
    h.s.fns.coupEntendu({ silenced: false })
    const point = new THREE.Vector3(...impact)
    const fuites = []
    for (const n of h.s.etat().npcs) {
      const prendre = n.prendreEvenements.bind(n)
      n.prendreEvenements = () => {
        const evs = prendre()
        for (const e of evs) if (e === 'fuite') fuites.push({ qui: n === cible ? 'cible' : placeDe.get(n).nom, t: h.s.etat().missionClock })
        return evs
      }
    }
    let impacte = false
    for (let k = 1; k <= 2 * 60 && h.s.etat().gamePhase === 'playing'; k++) {
      if (!impacte && h.s.etat().missionClock + DT >= 0.06) {
        impacte = true
        reactionsAuTirManque(h.s.etat().npcs, point, mission)
        h.s.fns.checkGuardAlert(point, { silenced: false })
      }
      h.image()
      // ce que la boucle n'a pas pris (un harnais sans signalerEvenementsDesPnj) est relevé ici
      for (const n of h.s.etat().npcs) n.prendreEvenements()
    }
    return { fuites, coupures: h.journal.feteCoupee, coupee: h.s.etat().feteCoupee }
  }, { placeCibleDev: placeCible })
}

const casFeteCoupee = r => {
  expect(r.fuites.length, 'au moins un PNJ entre en fuite').toBeGreaterThan(0)
  expect(r.coupures, 'couperFete appelée dans les 2 s').toBeGreaterThanOrEqual(1)
  expect(r.coupee, 'feteCoupee vraie').toBe(true)
}

describe('M6 : la panique se lit dans les événements des PNJ (tâche 3b.15)', () => {
  it('un tir manqué à 2 m de la cible en bar1 : des \'fuite\' dans les 2 s, la cible parmi eux, une fois chacun', () => {
    const { fuites } = fuitesDansLaFete(M6, 'bar1', BAR1)
    expect(fuites.length, 'au moins un PNJ entre en fuite').toBeGreaterThan(0)
    expect(fuites.filter(f => f.qui === 'cible').length, `la cible entre en fuite (${JSON.stringify(fuites)})`).toBe(1)
    expect(new Set(fuites.map(f => f.qui)).size, 'une fois chacun').toBe(fuites.length)
  }, 60000)

  it('la chaîne entière : la réaction d\'A8, le \'fuite\' pris par la boucle, la fête coupée dans les 2 s', () => {
    casFeteCoupee(fuitesDansLaFete(M6, 'bar1', BAR1))
  }, 60000)

  it('témoin : main.js sans « if (e === \'fuite\') couperLaFete() » : la fête jamais coupée ; rouge', () => {
    const avant = "if (e === 'fuite') couperLaFete()\n    else if (npc.isTarget)"
    expect(MAIN_SRC.includes(avant), 'la ligne du témoin est dans main.js').toBe(true)
    const r = fuitesDansLaFete(M6, 'bar1', BAR1, MAIN_SRC.replace(avant, 'if (npc.isTarget)'))
    expect(r.fuites.length, 'les PNJ fuient toujours').toBeGreaterThan(0)
    expect(rouge(() => casFeteCoupee(r))).toBe(true)
  }, 60000)
})
