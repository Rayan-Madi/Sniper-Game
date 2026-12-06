import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest'
import * as THREE from 'three'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { MAIN_SRC, executer } from '../gfx/mainSource.js'

// Ensembles de modèles (spec du lot 5 §3.5 et §5 ; plan, tâche D1) : modelesDeLaMission(mission) et modelesDuPvp()
// (src/campaign/modeles.js), purs, lus dans les données du lot 3 (casting des cibles, des gardes et des civils, moins
// leurs exclusions, victimes du cadenas comprises) et dans MODELS (src/characters.js), jamais écrits à la main ailleurs.
// spawnCharacter tire parmi les modèles déclarés (tests/characters.test.js) : une session qui n'a chargé que l'ensemble
// de la mission monte chaque PNJ avec un modèle, et tire les mêmes que si elle avait tout chargé (les captures ne
// dépendent pas de l'histoire de la session). Le PvP de même : une session qui a joué M3 avant tire la même foule
// qu'une autre (les deux machines d'une manche, même graine).
// mountLevel de main.js est exécuté tel quel (tests/gfx/mainSource.js, comme tests/campaign/main.casting.test.js), la
// manche du PvP montée par buildRoundScene (comme tests/pvp/tirages.test.js), sur des faux modèles distincts par leur
// adresse (tests/gfx/fakeGltf.js, fakeModel) ; chaque session repart de modules neufs (vi.resetModules).
//
// Témoins rouges, par mutation (plan, tâche D1) : de src/characters.js, pools rangés à l'arrivée et tirage dans le pool
// chargé (la session qui a joué M3 tire une autre foule) ; le tirage dans le pool chargé seul (la session qui a joué
// M3, un civil du PvP en échec : aucun personnage de secours, test ajouté à la relecture de D1) ; de
// src/campaign/modeles.js, un civil du pool oublié (la session de la mission lève
// « jamais demandé »), un modèle de trop (l'ensemble n'est plus ce que les montages tirent), exclusions ignorées,
// gardes, victimes ou cibles sans modèle oubliés, civils en [0, max] oubliés, ordre d'ajout au lieu de celui de
// MODELS, modèle inconnu accepté, toute la liste pour M1 (5 677 668 o) et le pool du PvP dans le désordre.
// Le budget de 4,0 Mo par mission (spec §5) est tenu par M1, M2, M3, M5 et M6 ; M4 le dépasse avec le casting du lot 3
// (six modèles sur sept, 4 813 388 o) : plafond particulier de 5,0 Mo (plan, tâche D1, écart 1 ; décision 8 proposée à
// Rayan, recommandation appliquée).

vi.mock('../../src/scene.js', async () => {
  const THREE = await import('three')
  return {
    scene: new THREE.Scene(),
    camera: new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 500),
    sun: new THREE.DirectionalLight(),
    renderer: { render() {}, domElement: document.createElement('canvas') },
    setLighting() {},
  }
})
vi.mock('../../src/main.js', () => ({ setCampaignPaused: vi.fn() }))
vi.mock('../../src/pvp/pvpIntro.js', () => ({ playPvpIntro() {}, isPvpIntroActive: () => false, stopPvpIntro() {} }))
// Fichiers que le faux chargeur refuse, par leur nom (un fichier absent du livrable) : vide hors du test qui le remplit.
const refuses = vi.hoisted(() => new Set())
vi.mock('three/examples/jsm/loaders/GLTFLoader.js', async () => {
  const { fakeModel } = await import('../gfx/fakeGltf.js')
  return {
    GLTFLoader: class {
      async loadAsync(url) {
        if (refuses.has(url.split('/').pop())) throw new Error('404 ' + url)
        return fakeModel(url)
      }
    },
  }
})

const ROOT = resolve(__dirname, '../..')
const fichier = url => String(url).split('/').pop().replace(/\.glb$/, '')

// Les cartes, construites une fois (hasard à graine) : mountLevel les reçoit telles quelles à chaque montage.
const { MAP_BUILDERS, clearMap } = await import('../../src/maps/index.js')
const { withSeed } = await import('../../src/gfx/memtest.js')
const CARTES = MAP_BUILDERS.map((build, i) => withSeed(1000 + i, build))
clearMap()

beforeAll(() => {
  const html = readFileSync(resolve(ROOT, 'index.html'), 'utf8')
  document.body.innerHTML = html.slice(html.indexOf('<body'), html.lastIndexOf('</body>')).replace(/^<body[^>]*>/, '')
  HTMLElement.prototype.requestPointerLock = function () {}
  vi.stubGlobal('requestAnimationFrame', () => 1)
  vi.stubGlobal('cancelAnimationFrame', () => {})
  vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterAll(() => { vi.restoreAllMocks(); vi.unstubAllGlobals() })

// Une session : modules neufs (aucun modèle chargé), puis les ensembles chargés dans l'ordre donné.
async function session(...ensembles) {
  vi.resetModules()
  const s = {
    characters: await import('../../src/characters.js'),
    modeles: await import('../../src/campaign/modeles.js'),
    missions: await import('../../src/campaign/missions/index.js'),
    npc: await import('../../src/npc.js'),
    scene: (await import('../../src/scene.js')).scene,
    apparitions: await import('../../src/campaign/apparitions.js'),
    routines: await import('../../src/campaign/routines.js'),
    party: await import('../../src/campaign/party.js'),
    cartes: await import('../../src/maps/index.js'),
  }
  for (const e of ensembles) await s.characters.chargerModeles(typeof e === 'function' ? e(s) : e)
  return s
}
const ensembleDe = numero => s => s.modeles.modelesDeLaMission(s.missions.missionFor(numero))

// n montages à graine de la mission numero, par le mountLevel du jeu : pour chacun, le modèle de chaque PNJ (null :
// le personnage de secours), dans l'ordre cibles, gardes, civils.
function montages(s, numero, n) {
  const { NPC, STATES } = s.npc
  const { missionFor, resoudreAncres, nombreDeCivils, castingDesCivils } = s.missions
  const { optionsDeCible, optionsDeGarde, optionsDeCivil, nombreDeGardes } = s.apparitions
  const m = executer(['mountLevel'], {
    removeMoralLock: () => {}, applyQuality: () => {},
    currentMission: null, missionFor,
    MAP_BUILDERS: CARTES.map(info => () => info), currentMapInfo: null,
    applyCameraProfile: () => {}, camera: new THREE.PerspectiveCamera(), scene: s.scene, sun: null,
    mountEcho: () => {}, currentAnchors: null, resoudreAncres,
    moralLockMesh: null, moralLockBox: null, moralLockLight: null,
    buildMoralLock: () => ({ mesh: null, box: null, light: null }),
    yaw: 0, pitch: 0, aimAngles: () => ({ yaw: 0, pitch: 0 }),
    setZoom: () => {}, setZero: () => {}, recoil: { reset() {} }, recoilOffset: null,
    mapGround: () => 0, NPC, STATES, npcs: [], targets: [], guards: [], civilians: [], nombreDeCivils, castingDesCivils,
    convoyCar: null, convoyTarget: null, makeJeep: () => new THREE.Group(),
    optionsDeCible, optionsDeGarde, optionsDeCivil, nombreDeGardes, getObstacles: s.cartes.getObstacles,
    creerRoutine: s.routines.creerRoutine,
    invitesDeLaFete: s.party.invitesDeLaFete, optionsDInvite: s.party.optionsDInvite, placeCibleDev: null, feteMontee: null,
  }, MAIN_SRC)
  const out = []
  for (let k = 0; k < n; k++) {
    m.poser({ npcs: [], targets: [], guards: [], civilians: [] })
    withSeed(100 * numero + k, () => m.fns.mountLevel(numero))
    const { targets, guards, civilians, npcs } = m.etat()
    out.push([...targets, ...guards, ...civilians].map(p => (p.character ? p.character.cfg.url : null)))
    for (const p of npcs) p.dispose()
    s.scene.clear()
  }
  return out
}

describe('modelesDeLaMission : ce que 50 montages à graine tirent, rien de plus', () => {
  for (const numero of [1, 2, 3, 4, 5, 6]) {
    it(`M${numero} : chaque PNJ a un modèle de l'ensemble, les mêmes que si la session avait tout chargé`, async () => {
      const seule = await session(ensembleDe(numero))
      const ensemble = seule.modeles.modelesDeLaMission(seule.missions.missionFor(numero))
      const vus = montages(seule, numero, 50)
      expect(vus.flat().filter(u => u === null), 'PNJ sans modèle (personnage de secours)').toEqual([])
      expect([...new Set(vus.flat())].sort(), 'modèles tirés sur 50 montages').toEqual([...ensemble].sort())
      expect(ensemble, 'dans l\'ordre de MODELS').toEqual(seule.characters.TOUS_LES_MODELES.filter(u => ensemble.includes(u)))
      const complete = await session(s => s.characters.TOUS_LES_MODELES)
      expect(montages(complete, numero, 50)).toEqual(vus)
    })
  }
})

describe('modelesDeLaMission : chaque rôle du casting', () => {
  let M
  beforeAll(async () => { M = await session() })
  const mission = casting => ({ numero: 9, choixMoral: null, ...casting })
  const noms = urls => urls.map(fichier)
  const CIVILS = ['gangster_man_02', 'mafia_woman_02', 'mafia_woman_03']

  it('cibles imposées, gardes du pool, civils moins leurs exclus, dans l\'ordre de MODELS et sans doublon', () => {
    const m = mission({ casting: {
      cibles: [{ modele: 'mafia_woman_03' }, { modele: 'mafia_woman_03' }, { modele: 'gangster_man_01' }],
      gardes: { nombre: 2 }, civils: { nombre: [3, 5], exclure: ['mafia_woman_02.glb'] },
    } })
    expect(noms(M.modeles.modelesDeLaMission(m))).toEqual(['gangster_man_01', 'mafia_henchman', 'gangster_man_02', 'mafia_woman_03'])
  })

  it('gardes au modèle imposé : lui seul, pas le pool des gardes', () => {
    const m = mission({ casting: { cibles: [], gardes: { nombre: 4, modele: 'mafia_boss' }, civils: { nombre: 0 } } })
    expect(noms(M.modeles.modelesDeLaMission(m))).toEqual(['mafia_boss'])
  })

  it('aucun garde, aucun civil : ni le pool des gardes, ni celui des civils', () => {
    const m = mission({ casting: { cibles: [{ modele: 'mafia_boss' }], gardes: { nombre: 0 }, civils: { nombre: [0, 0] } } })
    expect(noms(M.modeles.modelesDeLaMission(m))).toEqual(['mafia_boss'])
  })

  // nombreDeCivils tire entre min et max : dès que max dépasse 0, un montage peut avoir des civils
  it('des civils en nombre [0, max] : le pool des civils, même si un montage peut n\'en tirer aucun', () => {
    const m = mission({ casting: { cibles: [], gardes: { nombre: 0 }, civils: { nombre: [0, 2], exclure: ['gangster_man_02'] } } })
    expect(noms(M.modeles.modelesDeLaMission(m))).toEqual(['mafia_woman_02', 'mafia_woman_03'])
  })

  it('les victimes du cadenas sont des civils de la mission, même sans autre civil', () => {
    const m = mission({ casting: { cibles: [], gardes: { nombre: 0 }, civils: { nombre: 0, exclure: ['mafia_woman_03'] } },
      choixMoral: { victimes: 3 } })
    expect(noms(M.modeles.modelesDeLaMission(m))).toEqual(['gangster_man_02', 'mafia_woman_02'])
  })

  // La fête à rôles fixes (tâche 3b.12 du lot 3 : M6) : ses invités ont les modèles de casting.fete.modeles, jamais un
  // tirage dans le pool des civils (src/campaign/party.js) ; leurs modèles, et eux seuls. Témoin : la version de D1, qui
  // ne lit pas la fête (le pool des civils à la place : mafia_boss, invité de cette fête, manque), vue rouge.
  it('une fête : les modèles de ses invités, sans le pool des civils', () => {
    const m = mission({ casting: { cibles: [{ modele: 'gangster_man_02' }], gardes: { nombre: 0 }, civils: { nombre: 3 },
      fete: { places: ['danse1', 'bar1', 'bar2', 'assis1'], modeles: { mafia_boss: 2, gangster_man_02: 1 }, leurres: 1 } } })
    expect(noms(M.modeles.modelesDeLaMission(m))).toEqual(['mafia_boss', 'gangster_man_02'])
    // Les victimes du cadenas restent des civils tirés dans le pool, fête ou non
    expect(noms(M.modeles.modelesDeLaMission({ ...m, choixMoral: { victimes: 1 } }))).toEqual(['mafia_boss', ...CIVILS])
    const inconnu = mission({ casting: { ...m.casting, fete: { ...m.casting.fete, modeles: { mafia_boss: 2, gangster_man_9: 1 } } } })
    expect(() => M.modeles.modelesDeLaMission(inconnu)).toThrow(/M9.*gangster_man_9/)
  })

  it('une cible sans modèle tire dans le pool des cibles, comme spawnCharacter', () => {
    const m = mission({ casting: { cibles: [{ femme: true }], gardes: { nombre: 0 }, civils: { nombre: 1 } } })
    expect(noms(M.modeles.modelesDeLaMission(m))).toEqual(['gangster_man_01', 'mafia_boss', 'mafia_woman_01', ...CIVILS])
  })

  it('un modèle que le jeu n\'a pas : une erreur qui nomme la mission et le modèle', () => {
    const cible = mission({ casting: { cibles: [{ modele: 'gangster_man_09' }], gardes: { nombre: 0 }, civils: { nombre: 0 } } })
    expect(() => M.modeles.modelesDeLaMission(cible)).toThrow(/M9.*gangster_man_09/)
    const garde = mission({ casting: { cibles: [], gardes: { nombre: 1, modele: 'vanguard' }, civils: { nombre: 0 } } })
    expect(() => M.modeles.modelesDeLaMission(garde)).toThrow(/M9.*vanguard/)
    const exclu = mission({ casting: { cibles: [], gardes: { nombre: 0 }, civils: { nombre: 2, exclure: ['mafia_woman_9'] } } })
    expect(() => M.modeles.modelesDeLaMission(exclu)).toThrow(/M9.*mafia_woman_9/)
  })
})

// Budget d'un ensemble (spec §5) : ses modèles et le fichier des clips communs, aux tailles du manifeste du pipeline
// (public/models/modeles.json, celles des fichiers livrés).
describe('modelesDeLaMission : un ensemble pèse au plus 4,0 Mo (5,0 Mo pour M4, plan, tâche D1, écart 1)', () => {
  const manifeste = JSON.parse(readFileSync(resolve(ROOT, 'public/models/modeles.json'), 'utf8')).fichiers
  const PLAFOND = 4.0e6
  const PLAFONDS_PARTICULIERS = { 4: 5.0e6 }

  it('M1 à M6 : modèles et clips communs sous leur plafond', async () => {
    const s = await session()
    const poids = {}
    for (const m of s.missions.MISSIONS) {
      const urls = [...s.modeles.modelesDeLaMission(m), s.characters.CLIPS_COMMUNS]
      poids[m.numero] = urls.reduce((n, u) => n + manifeste[u.split('/models/').pop()].sortie.octets, 0)
    }
    for (const [numero, octets] of Object.entries(poids)) {
      expect(octets, `M${numero} : ${octets} o`).toBeLessThanOrEqual(PLAFONDS_PARTICULIERS[numero] ?? PLAFOND)
    }
    // M4 seule au-delà de 4,0 Mo : un plafond particulier ne couvre pas une autre mission
    expect(Object.keys(poids).filter(n => poids[n] > PLAFOND)).toEqual(Object.keys(PLAFONDS_PARTICULIERS))
  })
})

// PvP (spec §3.5) : le pool des civils, la foule (54) et l'avatar du contre-tueur. Une manche montée comme au départ
// (buildRoundScene), son empreinte (modèle, teinte, échelle et place de chaque personnage, comme
// tests/pvp/tirages.test.js), puis la manche retirée.
describe('modelesDuPvp : le pool des civils ; une session qui a joué M3 avant tire la même foule', () => {
  const r = (v, n) => v.toFixed(n)
  // Une entrée par personnage : « modèle teinte échelle x,z », ou « secours x,z » pour le personnage de secours
  // (makePerson, npc.js : seul groupe de la scène à porter userData.head), modèle absent.
  function empreinte(scene) {
    const out = []
    for (const g of scene.children) {
      const modele = g.children.find(c => c.userData && c.userData.url)
      if (!modele) {
        if (g.userData.head) out.push(`secours ${r(g.position.x, 3)},${r(g.position.z, 3)}`)
        continue
      }
      let teinte = null
      modele.traverse(o => { if (teinte === null && o.isSkinnedMesh) teinte = o.material.color.getHexString() })
      out.push(`${fichier(modele.userData.url)} ${teinte} ${r(modele.scale.x, 5)} ${r(g.position.x, 3)},${r(g.position.z, 3)}`)
    }
    return out
  }
  async function manches(s) {
    const pvp = await import('../../src/pvp/index.js')
    const out = {}
    for (const seed of [777, 4242]) {
      for (const role of ['sniper', 'pnj']) {
        pvp.buildRoundScene(seed, role)
        out[`${seed} ${role}`] = empreinte(s.scene)
        pvp.releaseRoundScene()
      }
    }
    return out
  }

  it('modelesDuPvp : les modèles du pool des civils, dans l\'ordre de MODELS', async () => {
    const s = await session()
    const civ = s.characters.MODELS.civilian
    expect(s.modeles.modelesDuPvp()).toEqual(civ.variants.map(v => v.url))
  })

  it('deux sessions, dont l\'une a chargé M3 avant : mêmes personnages à même graine, chacun avec son modèle', async () => {
    const neuve = await manches(await session(s => s.modeles.modelesDuPvp()))
    const apresM3 = await manches(await session(ensembleDe(3), s => s.modeles.modelesDuPvp()))
    for (const [cle, e] of Object.entries(neuve)) expect(e, `${cle} : 54 de foule et l'avatar, tous modélisés`).toHaveLength(55)
    expect(apresM3).toEqual(neuve)
  })

  // L'ensemble de M3 ne charge que deux des trois civils (gangster_man_02, et mafia_woman_03 pour Mira) ; le troisième,
  // mafia_woman_02, reste en échec quand le PvP le demande (son fichier manque). La foule se tire quand même parmi les
  // trois déclarés, comme dans une session neuve qui les a tous : chaque personnage tiré avant le premier
  // mafia_woman_02 est le même, et celui-ci est le personnage de secours, à la même place. Après lui, la suite des
  // tirages n'est plus celle de l'autre session (three tire au hasard l'identifiant de chaque objet qu'il crée, et le
  // personnage de secours n'en crée pas autant que le clone d'un modèle) : la comparaison s'arrête à lui.
  // Témoin rouge : le tirage dans le pool chargé, seul (les deux civils chargés se partagent la part du troisième, aucun
  // personnage de secours ; relecture de D1).
  it('un civil du PvP en échec après M3 : les mêmes personnages jusqu\'au premier qui le tire, à sa place le personnage de secours', async () => {
    const neuve = await manches(await session(s => s.modeles.modelesDuPvp()))
    refuses.add('mafia_woman_02.glb')
    let apresM3
    try {
      apresM3 = await manches(await session(ensembleDe(3), s => s.modeles.modelesDuPvp()))
    } finally {
      refuses.clear()
    }
    const place = entree => entree.split(' ').pop()
    for (const [cle, e] of Object.entries(neuve)) {
      const k = e.findIndex(x => x.startsWith('mafia_woman_02 '))
      expect(k, `${cle} : la session neuve tire mafia_woman_02 dans la foule`).toBeGreaterThanOrEqual(0)
      expect(k, `${cle} : dans la foule (54), pas l'avatar`).toBeLessThan(54)
      expect(apresM3[cle].slice(0, k + 1), cle).toEqual([...e.slice(0, k), `secours ${place(e[k])}`])
    }
  })
})
