import { describe, it, expect, vi, afterAll } from 'vitest'
import * as THREE from 'three'

// M2 : les frères ne se quittent pas, le survivant file par la ruelle, la seconde chance après un tir manqué (spec du lot
// 3, §2 « 3b », Tests 3b : « M2 : le survivant atteint l'embouchure de la ruelle en 2,8 ± 0,1 s, puis échec » ; §3 ligne
// M2 ; écarts 6 et 7 du §2 « 3b » ; décision 13 ; plan du sous-lot 3b, tâche 3b.10).
// La vraie carte de M2, la vraie mission (missionFor(2)), les PNJ montés par mountLevel de main.js exécuté tel quel
// (executer, tests/gfx/mainSource.js : creerRoutine, optionsDeCible, optionsDeGarde, optionsDeCivil, sur les obstacles de
// la carte), puis :
// - la paire : 60 s d'images de 1/60 s sous trois graines, chaque PNJ mis à jour : Marc à 1,2 m de Luc à 0,5 m près hors
//   d'un rattrapage (sa place à plus de 0,3 m de lui), jamais à plus de 2,5 m ni à moins de 0,8 m (aucun passage au
//   travers quand Luc fait demi-tour), toujours hors des obstacles de la carte ;
// - la ruelle : les règles de main.js exécutées telles quelles (tests/campaign/reglesHarnais.js : killTarget,
//   avancerRegles, checkFledTargets…), image par image dans l'ordre de la boucle ; Luc au milieu de l'encaissement
//   (−2 ; −19,5), cap 0, Marc à sa place de suiveur (−3,2 ; −19,5) ; Marc abattu à 0 s par killTarget : Luc voit sa
//   chute, se fige 0,4 s, court vers l'embouchure (4,8 m/s), l'atteint à 2,8 ± 0,1 s : « Luc a filé par la ruelle. » ;
//   Luc abattu, Marc depuis sa place : 3,04 ± 0,1 s ; Luc aux quatre coins de l'encaissement : de 2,5 à 3,1 s ;
// - le tir manqué : le coup entendu (coupEntendu, sans silencieux), la balle au sol à 3 m des frères à 0,06 s
//   (reactionsAuTirManque, la branche du tir manqué de resolveBullet, et checkGuardAlert) : les deux s'accroupissent
//   (STATES.REACT, clip Crouch) de leur instant de réaction (d / 343 ≈ 0,13 s) à cet instant + 2,5 s, puis courent vers
//   la ruelle.
// - la sacoche : Luc la porte, Marc non.
//
// Faux modèles au squelette Mixamo complet (tests/shot/fakeMixamo.js, clips Run et Crouch ajoutés).
// Témoins, vus rouges : les frères indépendants de 3b.9 (la paire) ; la mission de 3b.9, sans sortie (la fuite à
// l'opposé, sans fin : jamais à la ruelle en 10 s) ; le killTarget sans exclusion (fleeNearby(shotPos, 18) d'avant A8 :
// Luc fuit dès le coup, à l'opposé de Marc) ; la réaction d'A8 telle quelle au tir manqué (stupeur de 0,4 s, puis la
// fuite vers 0,53 s) ; optionsDeCible sans l'accessoire (Luc sans sacoche).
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
        for (const nom of ['Run', 'Crouch']) {
          g.animations.push(new THREE.AnimationClip(nom, 1, [
            new THREE.QuaternionKeyframeTrack(`${g.bones.Spine.name}.quaternion`, [0, 1], [0, 0, 0, 1, 0, 0, 0, 1])]))
        }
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
const { optionsDeCible, optionsDeGarde, optionsDeCivil, nombreDeGardes, libre, RAYON_PNJ } = await import('../src/campaign/apparitions.js')
const { creerRoutine, placeLaPlusProche } = await import('../src/campaign/routines.js')
const { reactionsAuTirManque } = await import('../src/campaign/panique.js')
const { MAIN_SRC, executer } = await import('./gfx/mainSource.js')
const { harnais } = await import('./campaign/reglesHarnais.js')
const { moduleModifie } = await import('./campaign/moduleModifie.js')

const journal = vi.spyOn(console, 'log').mockImplementation(() => {})
await characters.preloadCharacters()
afterAll(() => journal.mockRestore())

const DT = 1 / 60
const M2 = missionFor(2)
// La mission de la tâche 3b.9 : chacun des frères de son côté dans l'encaissement, ni sortie, ni réaction, ni seconde
// chance (le cône décide)
const M2_3B9 = { ...M2, sorties: [], reaction: null, fuiteMessages: undefined, apresTirManque: undefined, enchainement: undefined,
  casting: { ...M2.casting, cibles: [
    { modele: 'gangster_man_02', femme: false, prenom: 'Luc', zone: 'encaissement' },
    { modele: 'gangster_man_02', teinteMaillage: { Ch01_Shirt: 0xd9c19a }, femme: false, prenom: 'Marc', zone: 'encaissement' },
  ] } }

// mountLevel exécuté tel quel (comme tests/m1.appel.test.js) ; deps : les modules des apparitions (le vrai, ou une copie).
function monteur(mission, deps = { optionsDeCible }) {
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
    optionsDeGarde, optionsDeCivil, nombreDeGardes, getObstacles, creerRoutine, ...deps,
  }, MAIN_SRC)
}

// La mission montée sous la graine ; f(état du montage) ; puis tout est démonté.
function monte(mission, graine, f, deps) {
  return withSeed(graine, () => {
    const s = monteur(mission, deps)
    s.fns.mountLevel(2)
    const e = s.etat()
    try { return f(e) } finally {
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

// ─── La paire ─────────────────────────────────────────────────────────
// 60 s d'images, chaque PNJ mis à jour dans l'ordre de npcs (Luc avant Marc). → une entrée par image : { t, d (Marc à
// Luc), ecart (Marc à sa place la plus proche), libre (Marc hors des obstacles), pos }
function paire(mission, graine) {
  return monte(mission, graine, ({ targets: [luc, marc], npcs, currentAnchors }) => {
    const obstacles = getObstacles()
    const decalage = mission.casting.cibles[1].routine?.decalage ?? [1.2, 0]
    const out = []
    for (let k = 1; k * DT <= 60 + 1e-9; k++) {
      for (const n of npcs) n.update(DT)
      const pl = luc.mesh.position, pm = marc.mesh.position
      const place = placeLaPlusProche(luc, decalage, pm)
      out.push({ t: k * DT, d: Math.hypot(pm.x - pl.x, pm.z - pl.z), ecart: Math.hypot(place.x - pm.x, place.z - pm.z),
        libre: libre(pm.x, pm.z, obstacles, RAYON_PNJ), pos: [pm.x, pm.z] })
    }
    return { images: out, zone: currentAnchors.zones.encaissement }
  })
}
function casPaire({ images }) {
  const f = i => `${i.t.toFixed(2)} s : ${i.d.toFixed(2)} m`
  expect(images.filter(i => i.ecart <= 0.3 && Math.abs(i.d - 1.2) > 0.5).slice(0, 3).map(f), 'Marc à 1,2 ± 0,5 m de Luc, hors rattrapage').toEqual([])
  expect(images.filter(i => i.d > 2.5).slice(0, 3).map(f), 'jamais à plus de 2,5 m').toEqual([])
  expect(images.filter(i => i.d < 0.8).slice(0, 3).map(f), 'jamais à moins de 0,8 m (aucun passage au travers)').toEqual([])
  expect(images.filter(i => !i.libre).slice(0, 3).map(i => `${i.t.toFixed(2)} s : (${i.pos.map(v => v.toFixed(2)).join(' ; ')})`),
    'Marc hors des obstacles').toEqual([])
}

describe('M2 : la paire, Marc ne quitte pas Luc (60 s de jeu, trois graines)', () => {
  it.each([2001, 2002, 2003])('graine %i : à 1,2 m de lui, jamais au travers, jamais dans un obstacle', graine => {
    casPaire(paire(M2, graine))
  })

  it('témoin : les frères indépendants de 3b.9 (chacun de son côté dans l\'encaissement) : rouge', () => {
    expect(rouge(() => casPaire(paire(M2_3B9, 2001)))).toBe(true)
  })
})

// ─── La sacoche ──────────────────────────────────────────────────────
describe('M2 : Luc porte la sacoche que nomme sa fiche, Marc non', () => {
  const sacoches = deps => monte(M2, 2001, ({ targets }) => targets.map(t => !!t.accessoire && t.accessoire.name), deps)

  it('au montage : Luc la porte (accessoire:sacoche), Marc non', () => {
    expect(sacoches()).toEqual(['accessoire:sacoche', false])
  })

  it('témoin : optionsDeCible qui ne transmet pas l\'accessoire : Luc sans sacoche', () => {
    const copie = moduleModifie('src/campaign/apparitions.js', ['accessoire: c.accessoire ?? null,', ''], { castingDesCivils })
    expect(sacoches({ optionsDeCible: copie.optionsDeCible })).toEqual([false, false])
  })
})

// ─── La ruelle ───────────────────────────────────────────────────────
// La caméra au poste de M2, le regard sur l'encaissement.
function cameraM2(lieux) {
  const c = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 200)
  c.position.set(...lieux.oeil)
  c.lookAt(...lieux.regard)
  c.updateMatrixWorld()
  return c
}
// La mission montée (graine 2001), Luc posé en (x ; z), cap 0, Marc à sa place de suiveur (1,2 m à sa droite, -X) ; les
// règles de main.js en harnais (source : main.js, ou une copie) ; quoi(h, luc, marc) au départ, puis 10 s d'images au
// plus, voir(t, luc, marc) après chacune ; impact { aS, f(h) } : f appelé une fois, avant l'image où l'horloge de la
// mission passe aS (l'arrivée de la balle, que le harnais ne mène pas). → { echecs, t (l'horloge de la mission à l'échec) }
function ruelle(mission, [x, z], quoi, { source = MAIN_SRC, voir = () => {}, impact = null } = {}) {
  return monte(mission, 2001, ({ targets, guards, civilians, currentAnchors }) => {
    const [luc, marc] = targets
    luc.mesh.position.set(x, 0, z); luc.mesh.rotation.y = 0
    marc.mesh.position.set(x - 1.2, 0, z); marc.mesh.rotation.y = 0
    const h = harnais({ mission, lieux: currentAnchors, cibles: targets, gardes: guards, autres: civilians,
      camera: cameraM2(currentAnchors), objets: solidMeshes(), source })
    quoi(h, luc, marc)
    let t = null, impacte = !impact
    for (let k = 1; k <= 600 && h.s.etat().gamePhase === 'playing'; k++) {
      if (!impacte && h.s.etat().missionClock + DT >= impact.aS) { impacte = true; impact.f(h) }
      h.image()
      if (h.s.etat().gamePhase !== 'playing') t = h.s.etat().missionClock
      else voir(h.s.etat().missionClock, luc, marc)
    }
    return { echecs: h.journal.echecs, t }
  })
}
const tuer = qui => (h, luc, marc) => h.s.fns.killTarget(qui === 'marc' ? marc : luc)

describe('M2 : le survivant file par la ruelle', () => {
  it('Marc abattu : Luc, du milieu de l\'encaissement, figé 0,4 s puis à l\'embouchure en 2,8 ± 0,1 s : « Luc a filé par la ruelle. »', () => {
    const etats = {}
    const r = ruelle(M2, [-2, -19.5], tuer('marc'), { voir: (t, luc) => {
      for (const k of [0.2, 0.38, 0.45]) if (t >= k && !etats[k]) etats[k] = luc.state
    } })
    expect(etats).toEqual({ 0.2: STATES.REACT, 0.38: STATES.REACT, 0.45: STATES.FLEE })
    expect(r.echecs).toEqual(['Luc a filé par la ruelle.'])
    expect(Math.abs(r.t - 2.8), `à ${r.t?.toFixed(3)} s`).toBeLessThanOrEqual(0.1)
  })

  it('Luc abattu : Marc, depuis sa place, à l\'embouchure en 3,04 ± 0,1 s : « Marc a filé par la ruelle. »', () => {
    const r = ruelle(M2, [-2, -19.5], tuer('luc'))
    expect(r.echecs).toEqual(['Marc a filé par la ruelle.'])
    expect(Math.abs(r.t - 3.04), `à ${r.t?.toFixed(3)} s`).toBeLessThanOrEqual(0.1)
  })

  it('Luc aux quatre coins de l\'encaissement, Marc abattu : de 2,5 à 3,1 s', () => {
    for (const coin of [[-3, -20.5], [-1, -20.5], [-3, -18.5], [-1, -18.5]]) {
      const r = ruelle(M2, coin, tuer('marc'))
      expect(r.echecs, `(${coin})`).toEqual(['Luc a filé par la ruelle.'])
      expect(r.t, `(${coin})`).toBeGreaterThanOrEqual(2.5)
      expect(r.t, `(${coin})`).toBeLessThanOrEqual(3.1)
    }
  })

  it('témoin : la mission de 3b.9, sans sortie : Luc fuit à l\'opposé, jamais à la ruelle en 10 s', () => {
    const r = ruelle(M2_3B9, [-2, -19.5], tuer('marc'))
    expect(r.echecs.includes('Luc a filé par la ruelle.')).toBe(false)
  })

  it('témoin : killTarget sans exclusion (fleeNearby(shotPos, 18) d\'avant) : Luc fuit dès le coup, à l\'opposé de Marc ; rouge', () => {
    const appel = 'fleeNearby(shotPos, 18, { exclure: ciblesExclues(currentMission) })'
    expect(MAIN_SRC.split(appel), 'témoin impossible').toHaveLength(2)
    const avant = MAIN_SRC.replace(appel, 'fleeNearby(shotPos, 18, { exclure: () => false })')
    let a002 = null
    const r = ruelle(M2, [-2, -19.5], tuer('marc'), { source: avant, voir: (t, luc) => { if (a002 === null && t > 0.02) a002 = [luc.state, luc.fleeDir.x] } })
    expect(a002[0], 'Luc fuit dès le coup').toBe(STATES.FLEE)
    expect(a002[1], 'à l\'opposé de Marc, vers +X').toBeGreaterThan(0.9)
    expect(r.echecs.length === 1 && Math.abs(r.t - 2.8) <= 0.1, `échec à ${r.t} : ${r.echecs}`).toBe(false)
  })
})

// ─── Le tir manqué ───────────────────────────────────────────────────
// Le coup entendu à 0 s, sans silencieux (coupEntendu, au départ : la réaction d'A8 planifiée) ; la balle au sol à 3 m des
// frères, arrivée à 0,06 s (la branche du tir manqué de resolveBullet : reactionsAuTirManque, puis checkGuardAlert).
// → par frère, l'instant de sa réaction (d / 343 de l'œil) et ses états image par image ; l'échec
const IMPACT = new THREE.Vector3(-2, 0, -16.5)
function tirManque(mission) {
  const vus = { luc: [], marc: [] }
  let sons = null
  const r = ruelle(mission, [-2, -19.5], (h, luc, marc) => {
    h.s.poser({ statShots: 1 })
    h.s.fns.coupEntendu({ silenced: false })
    const oeil = h.s.etat().camera.position
    sons = { luc: luc.mesh.position.distanceTo(oeil) / 343, marc: marc.mesh.position.distanceTo(oeil) / 343 }
  }, {
    impact: { aS: 0.06, f: h => { reactionsAuTirManque(h.s.etat().npcs, IMPACT, mission); h.s.fns.checkGuardAlert(IMPACT, { silenced: false }) } },
    voir: (t, luc, marc) => {
      for (const [nom, n] of [['luc', luc], ['marc', marc]]) {
        vus[nom].push({ t, etat: n.state, crouch: n.character.actions.Crouch.getEffectiveWeight(), fuite: n.cibleFuite })
      }
    },
  })
  return { vus, sons, r }
}
// Chaque frère : debout avant son instant de réaction ; accroupi (REACT, Crouch à plein passé le fondu de 0,25 s) de cet
// instant (à une image près) à cet instant + 2,5 s (à deux images près) ; puis en fuite vers la ruelle.
function casSecondeChance({ vus, sons }, ruelle) {
  for (const nom of ['luc', 'marc']) {
    const v = vus[nom], s = sons[nom]
    const fmt = i => `${nom} ${i.t.toFixed(3)} s : ${i.etat}, Crouch ${i.crouch.toFixed(2)}`
    expect(v.filter(i => i.t < s - 1e-9 && i.etat === STATES.REACT).slice(0, 2).map(fmt), 'pas avant le son').toEqual([])
    expect(v.filter(i => i.t >= s + DT && i.t <= s + 2.5 && i.etat !== STATES.REACT).slice(0, 2).map(fmt), 'accroupi 2,5 s').toEqual([])
    expect(v.filter(i => i.t >= s + DT + 0.26 && i.t <= s + 2.5 && i.crouch !== 1).slice(0, 2).map(fmt), 'clip Crouch').toEqual([])
    const fuite = v.find(i => i.etat === STATES.FLEE)
    expect(fuite, `${nom} : en fuite`).toBeTruthy()
    expect(fuite.t, `${nom} : la course après l'accroupissement`).toBeGreaterThan(s + 2.5)
    expect(fuite.t).toBeLessThanOrEqual(s + 2.5 + 3 * DT)
    expect(fuite.fuite, `${nom} : vers la ruelle`).toEqual([ruelle.x, ruelle.z])
  }
}

describe('M2 : un tir manqué près des frères, la seconde chance (décision 13)', () => {
  const ruelleM2 = withSeed(2001, MAP_BUILDERS[1]).ancres.sorties.ruelle
  clearMap()

  it('les deux s\'accroupissent à leur instant de réaction (0,13 s), 2,5 s, puis courent vers la ruelle ; la mission échoue à la ruelle', () => {
    const t = tirManque(M2)
    expect(t.sons.luc).toBeCloseTo(0.13, 2)
    casSecondeChance(t, ruelleM2)
    expect(t.r.echecs.length).toBe(1)
    expect(t.r.echecs[0]).toMatch(/^(Luc|Marc) a filé par la ruelle\.$/)
  })

  it('témoin : la réaction d\'A8 telle quelle (sans seconde chance) : stupeur 0,4 s, fuite vers 0,53 s ; rouge', () => {
    const t = tirManque({ ...M2, apresTirManque: undefined })
    expect(t.vus.luc.find(i => i.etat === STATES.FLEE).t).toBeLessThan(0.6)
    expect(rouge(() => casSecondeChance(t, ruelleM2))).toBe(true)
  })
})
