import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest'
import * as THREE from 'three'

// La panique autour d'un coup (plan du sous-lot 3b, tâche 3b.10 ; spec du lot 3, §2 « 3a » f et décision 13) :
// src/campaign/panique.js, pur. fuirAutour (l'ancien corps de fleeNearby de main.js), reagirAutour (celui de
// reactNearby), ciblesExclues(mission) et reactionsAuTirManque(npcs, point, mission), la branche du tir manqué de
// resolveBullet : la fuite à 20 m sans les cibles que la mission écarte, la réaction à 28 m.
// - Les cibles d'une mission à sorties, à abris ou à seconde chance (apresTirManque) ne fuient que par leur réaction
//   (src/campaign/alarm.js : le son du départ, la chute d'un collègue en vue, la stupeur, puis l'issue) ; ni l'impact ni
//   la mort d'une autre cible ne les font fuir sur-le-champ, à l'opposé du coup. Les civils et les gardes gardent la
//   fuite et la réaction d'avant. Sans aucun de ces champs, la règle d'avant (le cône : spec §2 « 3a » f).
// - La seconde chance des frères de M2 : accroupis à leur instant de réaction, réaction à suite (NPC.react(pos,
//   { dureeS, puis }), tests/npc.routines.test.js), ni la fuite ni la réaction autour de l'impact ne leur ôtent leur
//   suite.
// - Non-régression : pour une mission sans sortie, sans abri ni seconde chance, reactionsAuTirManque fait exactement ce
//   que faisait la branche du tir manqué du main.js de la base du sous-lot (après A8) : fleeNearby(shotPos, 20), puis
//   reactNearby(shotPos, 28), recopiés ici tels qu'ils étaient (FUITE_A8, REACTION_A8).
//
// PNJ : de vrais NPC sur le faux modèle Mixamo (tests/shot/fakeMixamo.js, clip Crouch ajouté), ou des doublures qui
// relèvent leurs appels (non-régression). Témoins rejoués dans le fichier (moduleModifie) : fuirAutour sans exclusion (les
// cibles fuient dès l'impact) ; l'exclusion de la révision précédente du plan, sur apresTirManque seul (la cible d'une
// mission à sorties sans seconde chance fuit dès l'impact). Le nombre rendu au fil (relecture de 3b.10) : vu rouge sur le
// panique.js de 3b.10 (tous les fuyards comptés), son témoin rejoué dans tests/campaign/main.m2.test.js. Témoin par
// mutation de src/npc.js (journal de la tâche) : react qui remplace toujours la réaction en cours (reagirAutour efface
// la suite).
vi.mock('../../src/scene.js', async () => {
  const THREE = await import('three')
  return { scene: new THREE.Scene(), setLighting: () => {} }
})
vi.mock('three/examples/jsm/loaders/GLTFLoader.js', async () => {
  const THREE = await import('three')
  const { fakeMixamo } = await import('../shot/fakeMixamo.js')
  return {
    GLTFLoader: class {
      async loadAsync() {
        const g = fakeMixamo()
        for (const nom of ['Run', 'Crouch']) {
          g.animations.push(new THREE.AnimationClip(nom, 1, [
            new THREE.QuaternionKeyframeTrack(`${g.bones.Spine.name}.quaternion`, [0, 1], [0, 0, 0, 1, 0, 0, 0, 1])]))
        }
        return g
      }
    },
  }
})

const { scene } = await import('../../src/scene.js')
const characters = await import('../../src/characters.js')
const { NPC, STATES } = await import('../../src/npc.js')
const { MISSIONS } = await import('../../src/campaign/missions/index.js')
const PANIQUE = await import('../../src/campaign/panique.js')
const { fuiteParSorties } = await import('../../src/campaign/escape.js')
const { moduleModifie } = await import('./moduleModifie.js')

beforeAll(async () => {
  vi.spyOn(console, 'log').mockImplementation(() => {})
  await characters.preloadCharacters()
})
afterEach(() => { scene.clear() })

const DT = 1 / 60
const [M1, M2] = MISSIONS
const M2_SANS_SECONDE_CHANCE = { ...M2, apresTirManque: undefined }   // des sorties seules, comme M6 dès 3b.13
const POINT = new THREE.Vector3(-2, 0, -16.5)   // un impact au sol, à 3 m des frères
const rouge = f => {
  try { f() } catch (e) { if (e?.name === 'AssertionError') return true; throw e }
  return false
}

// Un PNJ de la mission, immobile (verrouillé au repos), en (x ; z)
function pnj(role, x, z) {
  return new NPC({ isTarget: role === 'cible', isGuard: role === 'garde', isCivilian: role === 'civil', color: 0x888888,
    x, z, allure: M2.allure, hideMarker: true, lockState: STATES.IDLE, bounds: { minX: -30, maxX: 30, minZ: -40, maxZ: 20 } })
}
// Les frères au milieu de l'encaissement, accroupis à leur réaction à suite ; un civil à 6 m du point (il fuit), un autre
// à 25 m (il réagit seulement)
function scene2() {
  const luc = pnj('cible', -2, -19.5), marc = pnj('cible', -3.2, -19.5)
  const proche = pnj('civil', 4, -16.5), loin = pnj('civil', 23, -16.5)
  return { luc, marc, proche, loin, npcs: [luc, marc, proche, loin] }
}

// Les frères accroupis (react à suite, 2,5 s), puis le tir manqué à 3 m d'eux (reactionsAuTirManque de P sur la mission
// m) ; 5 s d'images. → les instants des suites, les états des frères à 1 s et à 2 s, ceux des deux civils à 1 s
function secondeChance(P, m, { ordre = 'suite-puis-impact' } = {}) {
  const { luc, marc, proche, loin, npcs } = scene2()
  const suite = vi.fn()
  const accroupir = () => { for (const f of [luc, marc]) f.react(POINT, { dureeS: 2.5, puis: suite }) }
  if (ordre === 'suite-puis-impact') { accroupir(); P.reactionsAuTirManque(npcs, POINT, m) }
  else { P.reagirAutour(npcs, POINT, 28); accroupir() }
  const appels = [], etats = {}
  let civils = null
  for (let k = 1; k * DT <= 5 + 1e-9; k++) {
    for (const n of npcs) n.update(DT)
    while (suite.mock.calls.length > appels.length) appels.push(k * DT)
    for (const t of [1, 2]) if (Math.abs(k * DT - t) < DT / 2) etats[t] = [luc.state, marc.state]
    if (Math.abs(k * DT - 1) < DT / 2) civils = [proche.state, loin.state]
  }
  return { appels, etats, civils }
}
function casSecondeChance(r) {
  expect(r.etats, 'les frères accroupis jusqu\'à leur suite')
    .toEqual({ 1: [STATES.REACT, STATES.REACT], 2: [STATES.REACT, STATES.REACT] })
  expect(r.appels.length, 'la suite, une fois par frère').toBe(2)
  for (const t of r.appels) {
    expect(t).toBeGreaterThan(2.5)
    expect(t).toBeLessThanOrEqual(2.5 + DT + 1e-9)
  }
}

describe('le tir manqué près des frères de M2 : accroupis à leur réaction à suite, seconde chance gardée', () => {
  // Les frères en réaction à suite, puis reactionsAuTirManque à 3 m ; le civil à 6 m fuit, celui à 25 m réagit
  it('reactionsAuTirManque à 3 m des frères accroupis : la suite une fois chacun à 2,5 s ; civils à 6 et 25 m', () => {
    const r = secondeChance(PANIQUE, M2)
    casSecondeChance(r)
    expect(r.civils, 'à 1 s').toEqual([STATES.FLEE, STATES.REACT])
  })

  it('l\'ordre inverse (la réaction sans suite autour de l\'impact, puis la réaction à suite) : la même fin', () => {
    casSecondeChance(secondeChance(PANIQUE, M2, { ordre: 'impact-puis-suite' }))
  })

  // reagirAutour sans exclusion, appelée sur les frères accroupis : leur suite reste (une réaction sans suite ne remplace
  // pas une réaction à suite, NPC.react)
  it('reagirAutour sur des frères déjà accroupis : leur suite garde son instant', () => {
    const { luc, marc, npcs } = scene2()
    const suite = vi.fn()
    for (const f of [luc, marc]) f.react(POINT, { dureeS: 2.5, puis: suite })
    const appels = []
    for (let k = 1; k * DT <= 5 + 1e-9; k++) {
      if (Math.abs(k * DT - 1) < DT / 2) PANIQUE.reagirAutour(npcs, POINT, 28)
      for (const n of npcs) n.update(DT)
      while (suite.mock.calls.length > appels.length) appels.push(k * DT)
    }
    expect(appels.length).toBe(2)
    for (const t of appels) expect(t).toBeLessThanOrEqual(2.5 + DT + 1e-9)
  })

  it('témoin : fuirAutour sans exclusion, les frères fuient dès l\'impact', () => {
    const P = moduleModifie('src/campaign/panique.js', ['if (!n.alive || exclure(n)) continue', 'if (!n.alive) continue'],
      { fuiteParSorties })
    expect(rouge(() => casSecondeChance(secondeChance(P, M2)))).toBe(true)
  })

  it('la copie neutre du module se comporte comme lui', () => {
    const P = moduleModifie('src/campaign/panique.js',
      ['if (!n.alive || exclure(n)) continue', 'if (!n.alive || exclure(n)) continue'], { fuiteParSorties })
    casSecondeChance(secondeChance(P, M2))
  })
})

describe('ciblesExclues : les cibles qui ne fuient que par leur réaction', () => {
  const cible = { isTarget: true }, civil = { isCivilian: true }, garde = { isGuard: true }

  it('M1 (ni sortie, ni abri, ni seconde chance) : aucune', () => {
    expect([cible, civil, garde].map(PANIQUE.ciblesExclues(M1))).toEqual([false, false, false])
  })

  it('M2 : ses cibles, ni ses civils ni ses gardes', () => {
    expect([cible, civil, garde].map(PANIQUE.ciblesExclues(M2))).toEqual([true, false, false])
  })

  it('une copie de M2 sans seconde chance (des sorties seules) : ses cibles ; une copie de M1 avec un abri : ses cibles', () => {
    expect(PANIQUE.ciblesExclues(M2_SANS_SECONDE_CHANCE)(cible)).toBe(true)
    expect(PANIQUE.ciblesExclues({ ...M1, abris: ['x'] })(cible)).toBe(true)
  })

  // Une mission à sorties sans seconde chance : la cible à 3 m de l'impact ne fuit pas (elle attend sa réaction, alarm.js),
  // le civil à 6 m fuit ; le nombre rendu (le fil) ne compte que les cibles en fuite (relecture de 3b.10) : 0
  function sortiesSeules(P) {
    const { luc, proche, npcs } = scene2()
    const fuyards = P.reactionsAuTirManque(npcs, POINT, M2_SANS_SECONDE_CHANCE)
    return { luc: luc.state, proche: proche.state, fuyards }
  }
  it('reactionsAuTirManque, sorties sans seconde chance : la cible ne fuit pas, le civil à 6 m fuit, 0 au fil', () => {
    expect(sortiesSeules(PANIQUE)).toEqual({ luc: STATES.IDLE, proche: STATES.FLEE, fuyards: 0 })
  })

  it('témoin : l\'exclusion sur la seule seconde chance (révision précédente du plan), la cible fuit dès l\'impact', () => {
    const P = moduleModifie('src/campaign/panique.js', ['const ecarteSesCibles = m => fuiteParSorties(m) || !!m.apresTirManque',
      'const ecarteSesCibles = m => !!m.apresTirManque'], { fuiteParSorties })
    expect(sortiesSeules(P).luc).toBe(STATES.FLEE)
  })
})

// Le nombre que rend reactionsAuTirManque, dont parle le fil (missFeed, relecture de 3b.10) : dans une mission qui écarte
// ses cibles, les seules cibles en fuite à moins de 20 m du point (celles que la mission y trouve déjà en fuite : elle ne
// les fait pas fuir), ni civils ni gardes, ni une cible morte ; sans issue, tous les fuyards (non-régression, plus bas).
describe('reactionsAuTirManque : le nombre rendu au fil, dans une mission qui écarte ses cibles', () => {
  // Des doublures à d m du point, dans l'état donné
  const doublure = (role, d, state, alive = true) => ({
    alive, state, isTarget: role === 'cible', isCivilian: role === 'civil', isGuard: role === 'garde',
    mesh: { position: POINT.clone().add(new THREE.Vector3(d, 0, 0)) },
    flee() { this.state = 'flee' }, react() {},
  })

  it('M2 : une cible en fuite à 5 m compte ; à 21 m, morte, ou un civil et un garde qui fuient : non', () => {
    const npcs = [doublure('cible', 5, 'flee'), doublure('cible', 21, 'flee'), doublure('cible', 4, 'flee', false),
      doublure('cible', 3, 'walk'), doublure('civil', 6, 'walk'), doublure('garde', 8, 'idle'), doublure('civil', 10, 'flee')]
    expect(PANIQUE.reactionsAuTirManque(npcs, POINT, M2)).toBe(1)
    expect(npcs.map(n => n.state), 'le civil et le garde fuient, la cible qui marche non')
      .toEqual(['flee', 'flee', 'flee', 'walk', 'flee', 'flee', 'flee'])
  })

  it('M2, aucune cible en fuite : 0, même si trois civils et gardes fuient', () => {
    const npcs = [doublure('cible', 3, 'walk'), doublure('civil', 6, 'walk'), doublure('garde', 8, 'idle'),
      doublure('civil', 10, 'flee')]
    expect(PANIQUE.reactionsAuTirManque(npcs, POINT, M2)).toBe(0)
  })
})

// La branche du tir manqué du main.js de la base du sous-lot (efae9f0, après A8), recopiée telle qu'elle était :
// fuyards = fleeNearby(shotPos, 20) ; reactNearby(shotPos, 28) ; ciblesAPart = fuiteParSorties(currentMission).
function FUITE_A8(npcs, pos, radius, ciblesAPart) {
  let fuyards = 0
  for (const npc of npcs) {
    if (!npc.alive || (ciblesAPart && npc.isTarget)) continue
    if (npc.mesh.position.distanceTo(pos) < radius) {
      npc.flee(pos)
      if (npc.state === 'flee') fuyards++
    }
  }
  return fuyards
}
function REACTION_A8(npcs, pos, radius, ciblesAPart) {
  for (const npc of npcs) {
    if (!npc.alive || npc.state === 'flee' || (ciblesAPart && npc.isTarget)) continue
    if (npc.mesh.position.distanceTo(pos) < radius) npc.react(pos)
  }
}
// Une foule de 10 doublures autour du point, de chaque rôle, une morte, une à bord d'un véhicule ; elles relèvent ce qui
// leur arrive, dans l'ordre
function foule(journal) {
  const roles = ['cible', 'civil', 'garde', 'civil', 'cible', 'civil', 'garde', 'civil', 'civil', 'cible']
  const distances = [3, 6, 9, 12, 19.9, 21, 24, 27.9, 29, 5]
  return roles.map((role, i) => ({
    nom: `${role} ${i}`, alive: i !== 7, isTarget: role === 'cible', isCivilian: role === 'civil', isGuard: role === 'garde',
    onVehicle: i === 9, state: 'idle',
    mesh: { position: POINT.clone().add(new THREE.Vector3(Math.cos(i) * distances[i], 0, Math.sin(i) * distances[i])) },
    flee(p) { journal.push(`${this.nom} fuit (${p.x}, ${p.z})`); if (!this.onVehicle) this.state = 'flee' },
    react(p) { journal.push(`${this.nom} réagit (${p.x}, ${p.z})`) },
  }))
}

describe('non-régression : sans sortie, abri ni seconde chance, la branche du tir manqué d\'avant', () => {
  const sansRegle = MISSIONS.filter(m => m.sorties.length === 0 && m.abris.length === 0 && !m.apresTirManque)
  it.each(sansRegle.map(m => [`M${m.numero}`, m]))('%s : mêmes fuyards, mêmes réactions, sur une foule de 10 PNJ', (_, m) => {
    const avant = [], apres = []
    const npcsAvant = foule(avant)
    const fuyardsAvant = FUITE_A8(npcsAvant, POINT, 20, false)
    REACTION_A8(npcsAvant, POINT, 28, false)
    const fuyardsApres = PANIQUE.reactionsAuTirManque(foule(apres), POINT, m)
    expect(apres).toEqual(avant)
    expect(fuyardsApres).toBe(fuyardsAvant)
    expect(avant.length).toBeGreaterThan(5)
  })

  it('M1 en fait partie (et M3 à M5 tant que leurs sous-lots ne les refont pas)', () => {
    expect(sansRegle.map(m => m.numero)).toContain(1)
  })
})
