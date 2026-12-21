import { describe, it, expect } from 'vitest'
import { readFileSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve, join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { memtestSteps, withSeed, seedOf, measure, runMemtest } from '../../src/gfx/memtest.js'
import { checkMemtest, parseDump, memtestUrl, measureWithRetry, compareM6, compareMenu, ETAPES_MENU, checkBudgets,
  BUDGETS_MISSIONS, optionsSansNom } from '../../scripts/memtest.mjs'
import { readSource, analyse } from './mainSource.js'

describe('memtestSteps : la partie scriptée de la spec du lot 1 §4.1', () => {
  const steps = memtestSteps()
  const names = steps.map(s => s.etape)

  it('menu, première image de M1, M1 à M6, retour au menu, 10 montages de M6, menu, 5 arènes PvP, menu', () => {
    expect(names).toEqual([
      'menu', 'premiere-image', 'M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'menu-campagne',
      'M6-1', 'M6-2', 'M6-3', 'M6-4', 'M6-5', 'M6-6', 'M6-7', 'M6-8', 'M6-9', 'M6-10', 'menu-m6',
      'pvp-1', 'pvp-2', 'pvp-3', 'pvp-4', 'pvp-5', 'menu-final', 'M6-x4',
    ])
  })

  it('chaque étape dit quoi monter', () => {
    expect(steps[0]).toEqual({ etape: 'menu', type: 'menu' })
    expect(steps[1]).toEqual({ etape: 'premiere-image', type: 'premiere', n: 1 })
    expect(steps[4]).toEqual({ etape: 'M3', type: 'mission', n: 3 })
    expect(steps[18]).toEqual({ etape: 'M6-10', type: 'mission', n: 6 })
    expect(steps[20]).toEqual({ etape: 'pvp-1', type: 'pvp', i: 1 })
    expect(steps[25]).toEqual({ etape: 'menu-final', type: 'menu', apresPvp: true })
  })

  // Première image d'une mission (spec du lot 1 §4.6) : mesurée à froid, aucun shader de mission encore compilé, donc
  // juste après le menu de départ, comme la première mission d'une session.
  it('la première image est mesurée juste après le menu de départ, avant toute mission', () => {
    expect(steps.findIndex(s => s.type === 'premiere')).toBe(1)
    expect(steps.filter(s => s.type === 'premiere')).toHaveLength(1)
  })
})

describe('withSeed et seedOf : chaque montage d\'une même étape tire le même hasard', () => {
  it('même graine, même suite ; Math.random rendu ensuite', () => {
    const orig = Math.random
    const a = withSeed(42, () => [Math.random(), Math.random(), Math.random()])
    const b = withSeed(42, () => [Math.random(), Math.random(), Math.random()])
    expect(a).toEqual(b)
    expect(new Set(a).size).toBe(3)
    expect(Math.random).toBe(orig)
  })

  it('Math.random rendu même si le montage échoue', () => {
    const orig = Math.random
    expect(() => withSeed(1, () => { throw new Error('carte') })).toThrow('carte')
    expect(Math.random).toBe(orig)
  })

  // La première image monte la foule de M1 : l'étape M1 qui suit dessine les mêmes modèles et garde ses compteurs.
  it('la première image tire le hasard de M1', () => {
    const steps = memtestSteps()
    expect(seedOf(steps.find(s => s.etape === 'premiere-image'))).toBe(seedOf(steps.find(s => s.etape === 'M1')))
  })

  it('les montages de M6 partagent une graine, différente de celle de M5', () => {
    const steps = memtestSteps()
    const m6 = steps.filter(s => s.type === 'mission' && s.n === 6).map(seedOf)
    expect(new Set(m6).size).toBe(1)
    expect(seedOf(steps.find(s => s.etape === 'M5'))).not.toBe(m6[0])
    const pvp = steps.filter(s => s.type === 'pvp').map(seedOf)
    expect(new Set(pvp).size).toBe(1)
  })
})

describe('measure : compteurs du renderer et tas JS', () => {
  it('relève géométries, textures, programmes, appels, triangles et tas en Mo', () => {
    const info = { memory: { geometries: 461, textures: 31 }, programs: Array(14).fill({}), render: { calls: 312, triangles: 1254321 } }
    expect(measure(info, { usedJSHeapSize: 85.4e6 }))
      .toEqual({ geometries: 461, textures: 31, programmes: 14, appels: 312, triangles: 1254321, tasMo: 85 })
  })

  it('tas inconnu hors de Chrome : null', () => {
    const info = { memory: { geometries: 0, textures: 0 }, programs: null, render: { calls: 0, triangles: 0 } }
    expect(measure(info, undefined)).toEqual({ geometries: 0, textures: 0, programmes: 0, appels: 0, triangles: 0, tasMo: null })
  })

  // Critère « partie complète » (spec du lot 1 §6, reformulé le 9 octobre 2026, §8) : son seuil ajoute les ressources
  // des modèles chargés, relevées par la route (characters.js, modelResources) et publiées avec chaque relevé.
  it('publie les géométries et textures des modèles chargés quand on les lui donne', () => {
    const info = { memory: { geometries: 447, textures: 32 }, programs: [], render: { calls: 540, triangles: 10506 } }
    expect(measure(info, undefined, { geometries: 38, textures: 29 })).toEqual({
      geometries: 447, textures: 32, programmes: 0, appels: 540, triangles: 10506, tasMo: null,
      geometriesModeles: 38, texturesModeles: 29,
    })
  })

  // Mémoire des modèles (spec du lot 5 §5 : géométries ≤ 9 Mo niveaux compris ; plan, tâche G3) : les octets des
  // géométries des modèles chargés (sharedResources de src/gfx/dispose.js), publiés avec le relevé.
  it('publie les octets des géométries des modèles chargés (octetsModeles) quand on les lui donne', () => {
    const info = { memory: { geometries: 447, textures: 32 }, programs: [], render: { calls: 540, triangles: 10506 } }
    expect(measure(info, undefined, { geometries: 38, textures: 29, octets: 7123456 })).toEqual({
      geometries: 447, textures: 32, programmes: 0, appels: 540, triangles: 10506, tasMo: null,
      geometriesModeles: 38, texturesModeles: 29, octetsModeles: 7123456,
    })
  })
})

describe('runMemtest : monte, rend, mesure, publie', () => {
  const steps = [{ etape: 'menu', type: 'menu' }, { etape: 'M1', type: 'mission', n: 1 }]

  it('une entrée par étape, dans l\'ordre, publiée au fil de l\'eau puis terminée', async () => {
    const log = []
    let k = 0
    const reports = []
    const entries = await runMemtest({
      steps,
      act: s => log.push('monte ' + s.etape),
      render: s => log.push('rend ' + s.etape),
      snapshot: () => ({ geometries: ++k }),
      report: (e, state) => reports.push([e.length, state]),
      pause: async () => {},
    })
    expect(log).toEqual(['monte menu', 'rend menu', 'monte M1', 'rend M1'])
    expect(entries).toEqual([{ etape: 'menu', geometries: 1 }, { etape: 'M1', geometries: 2 }])
    expect(reports).toEqual([[1, 'en-cours'], [2, 'en-cours'], [2, 'fini']])
  })

  // Étape premiere-image : la préparation (act) et la première image (render) publient leurs durées et leurs comptes,
  // rangés après les compteurs du renderer. Une étape qui ne renvoie rien (ou autre chose qu'un objet) n'ajoute rien.
  it('ce que renvoient act et render est ajouté à l\'entrée de l\'étape', async () => {
    const entries = await runMemtest({
      steps,
      act: async s => s.etape === 'M1' ? { precompilation: true, preparationMs: 12.5 } : 3,
      render: s => s.etape === 'M1' ? { premiereImageMs: 40.2 } : undefined,
      snapshot: () => ({ geometries: 7 }),
      report: () => {},
      pause: async () => {},
    })
    expect(entries).toEqual([
      { etape: 'menu', geometries: 7 },
      { etape: 'M1', geometries: 7, precompilation: true, preparationMs: 12.5, premiereImageMs: 40.2 },
    ])
  })

  it('une étape qui échoue arrête la mesure et le dit', async () => {
    const reports = []
    const entries = await runMemtest({
      steps,
      act: s => { if (s.etape === 'M1') throw new Error('carte introuvable') },
      render: () => {},
      snapshot: () => ({ geometries: 1 }),
      report: (e, state) => reports.push([e.map(x => x.etape), state]),
      pause: async () => {},
    })
    expect(entries.at(-1)).toEqual({ etape: 'M1', erreur: 'carte introuvable' })
    expect(reports.at(-1)).toEqual([['menu', 'M1'], 'erreur'])
  })
})

describe('checkMemtest : seuils du §6 de la spec', () => {
  // Résultat qui tient tous les seuils : on en dérive un qui en casse un seul à la fois. Chaque relevé porte les
  // ressources des modèles chargés, publiées par la route (geometriesModeles, texturesModeles).
  const base = { geometries: 500, textures: 40, programmes: 20, appels: 300, triangles: 900000, tasMo: 80,
    geometriesModeles: 38, texturesModeles: 29 }
  const good = () => memtestSteps().map(s => ({ etape: s.etape, ...base }))
  const set = (entries, etape, patch) => entries.map(e => e.etape === etape ? { ...e, ...patch } : e)
  const failed = r => r.filter(c => !c.ok).map(c => c.critere)
  // Les trois retours au menu d'après le menu de départ, changés ensemble (ils doivent rester identiques).
  const RETOURS = ['menu-campagne', 'menu-m6', 'menu-final']
  const retours = (entries, patch) => RETOURS.reduce((e, etape) => set(e, etape, patch), entries)

  it('tout tenu : aucun échec', () => {
    const r = checkMemtest(good())
    expect(failed(r)).toEqual([])
    expect(r.length).toBeGreaterThanOrEqual(4)
  })

  // Critère « partie complète » reformulé le 9 octobre 2026 (spec du lot 1 §8, qui remplace le §6 d'origine) : au
  // retour de campagne, le renderer garde en plus les ressources des modèles GLB, partagées et gardées pour la session.
  it('partie complète : géométries au plus menu + 2 % + celles des modèles, textures au plus menu + 2 + celles des modèles', () => {
    // 500 × 1,02 + 38 = 548 ; 40 + 2 + 29 = 71
    expect(failed(checkMemtest(retours(good(), { geometries: 548 })))).toEqual([])
    expect(failed(checkMemtest(retours(good(), { geometries: 549 })))).toEqual(['partie complète'])
    expect(failed(checkMemtest(retours(good(), { textures: 71 })))).toEqual([])
    expect(failed(checkMemtest(retours(good(), { textures: 72 })))).toEqual(['partie complète'])
  })

  it('partie complète : les nombres des modèles sont ceux que la route publie, jamais des constantes', () => {
    const autres = good().map(e => ({ ...e, geometriesModeles: 10, texturesModeles: 5 }))
    // 500 × 1,02 + 10 = 520 ; 40 + 2 + 5 = 47
    expect(failed(checkMemtest(retours(autres, { geometries: 520, textures: 47 })))).toEqual([])
    expect(failed(checkMemtest(retours(autres, { geometries: 521 })))).toEqual(['partie complète'])
    expect(failed(checkMemtest(retours(autres, { textures: 48 })))).toEqual(['partie complète'])
  })

  // Les nombres des modèles sont ceux du retour de campagne, l'étape dont on juge le seuil : ceux d'une autre étape
  // (menu de départ avant tout chargement, ou modèle arrivé plus tard) ne comptent pas.
  it('partie complète : les nombres des modèles sont lus au retour de campagne, pas à une autre étape', () => {
    const avant = good().map(e => ({ ...e, geometriesModeles: 0, texturesModeles: 0 }))
    const charges = set(avant, 'menu-campagne', { geometriesModeles: 38, texturesModeles: 29 })
    // 500 × 1,02 + 38 = 548 ; 40 + 2 + 29 = 71, alors que les autres étapes donneraient 510 et 42
    expect(failed(checkMemtest(retours(charges, { geometries: 548, textures: 71 })))).toEqual([])
    const plusTard = set(good(), 'menu-campagne', { geometriesModeles: 10, texturesModeles: 5 })
    // 500 × 1,02 + 10 = 520 ; 40 + 2 + 5 = 47, alors que les autres étapes donneraient 548 et 71
    expect(failed(checkMemtest(retours(plusTard, { geometries: 521 })))).toEqual(['partie complète'])
    expect(failed(checkMemtest(retours(plusTard, { textures: 48 })))).toEqual(['partie complète'])
  })

  it('partie complète : sans les nombres des modèles, échec (jamais un succès par défaut)', () => {
    const sans = good().map(({ geometriesModeles, texturesModeles, ...e }) => e)
    expect(failed(checkMemtest(sans))).toEqual(['partie complète'])
    expect(failed(checkMemtest(set(good(), 'menu-campagne', { geometriesModeles: null })))).toEqual(['partie complète'])
  })

  it('partie complète : menu-m6 et menu-final identiques à menu-campagne, en géométries et en textures', () => {
    expect(failed(checkMemtest(set(good(), 'menu-m6', { geometries: 501 })))).toEqual(['partie complète'])
    expect(failed(checkMemtest(set(good(), 'menu-final', { textures: 41 })))).toEqual(['partie complète'])
    expect(failed(checkMemtest(set(good(), 'menu-final', { geometries: 499 })))).toEqual(['partie complète'])   // sous le seuil, mais différent
    expect(failed(checkMemtest(good().filter(e => e.etape !== 'menu-m6')))).toEqual(['partie complète'])
    // Les programmes n'en sont pas : les shaders du PvP restent compilés, menu-final en a plus.
    expect(failed(checkMemtest(set(good(), 'menu-final', { programmes: 25 })))).toEqual([])
  })

  it('10 montages de M6 : rien ne bouge entre le 2e et le 10e', () => {
    for (const k of ['geometries', 'textures', 'programmes']) {
      expect(failed(checkMemtest(set(good(), 'M6-10', { [k]: base[k] + 1 })))).toEqual(['10 montages de M6'])
    }
    expect(failed(checkMemtest(set(good(), 'M6-1', { geometries: 400 })))).toEqual([])   // le 1er peut différer
  })

  it('PvP : rien ne bouge après la 1re arène', () => {
    expect(failed(checkMemtest(set(good(), 'pvp-3', { textures: 41 })))).toEqual(['PvP'])
    expect(failed(checkMemtest(set(good(), 'pvp-5', { geometries: 499 })))).toEqual(['PvP'])
  })

  // Seuil Bas : 1,4 M pour le lot 1 (géométrie des personnages seule), 0,8 M reporté au lot poids (spec du lot 1 §8).
  it('triangles de M6 à la vue de départ : 1,5 M en Moyen (par défaut), 1,4 M en Bas', () => {
    expect(failed(checkMemtest(set(good(), 'M6', { triangles: 1.5e6 })))).toEqual([])
    expect(failed(checkMemtest(set(good(), 'M6', { triangles: 1.5e6 + 1 })))).toEqual(['triangles de M6'])
    expect(failed(checkMemtest(set(good(), 'M6', { triangles: 1.4e6 }), { qualite: 'bas' }))).toEqual([])
    expect(failed(checkMemtest(set(good(), 'M6', { triangles: 1.4e6 + 1 }), { qualite: 'bas' }))).toEqual(['triangles de M6'])
    expect(failed(checkMemtest(set(good(), 'M6', { triangles: 1330361 }), { qualite: 'bas' }))).toEqual([])   // mesure de L4
    expect(failed(checkMemtest(set(good(), 'M6', { triangles: 1.5e6 + 1 }), { qualite: 'auto' }))).toEqual(['triangles de M6'])
    expect(failed(checkMemtest(set(good(), 'M6', { triangles: 3e6 }), { qualite: 'haut' }))).toEqual([])   // pas de seuil en Haut
  })

  // Reste de la relecture de 3b.1, repris en 3b.16 : un compteur null passait (null <= 1.5e6 est vrai en JavaScript).
  it('triangles de M6 absents, null ou non numériques : échec, jamais un succès par défaut', () => {
    for (const triangles of [null, undefined, '900000', NaN]) {
      const r = checkMemtest(set(good(), 'M6', { triangles }))
      expect([triangles, failed(r)]).toEqual([triangles, ['triangles de M6']])
    }
    expect(failed(checkMemtest(set(good(), 'M6', { triangles: null }), { qualite: 'haut' }))).toEqual(['triangles de M6'])
  })

  it('étape absente ou en erreur : échec, jamais un succès par défaut', () => {
    const sansPvp = good().filter(e => !e.etape.startsWith('pvp'))
    expect(failed(checkMemtest(sansPvp))).toEqual(['PvP'])
    const erreur = [...good().slice(0, 3), { etape: 'M3', erreur: 'x' }]
    expect(failed(checkMemtest(erreur))).toEqual(['mesure complète', 'partie complète', '10 montages de M6', 'PvP', 'triangles de M6'])
  })
})

// ─── Niveaux de détail des foules (spec du lot 5 §5 et §8, critères 5 à 7 ; plan du lot 5, tâche N2) ──────────────
// Une étape neuve, M6-x4 : M6 montée comme l'étape M6 (même graine, même foule), vue de départ lunette ×4 sur la piste
// (le regard de départ de M6 vise la piste de danse ; champ de 60 / 4 = 15°), après menu-final : les étapes et les
// critères d'avant ne bougent pas. Trois seuils, à part de checkMemtest (ses cinq critères gardent les annexes des lots
// 1 à 3, mesurées avant les niveaux) : triangles de M6 à la vue de départ (Bas ≤ 0,8 M, Moyen et Auto ≤ 1,0 M), de M6-x4
// (Moyen et Auto ≤ 1,0 M), de l'arène PvP (≤ 1,2 M) ; aucun en Haut. --check les applique après ceux du lot 1.
// Témoin : les mesures d'avant N2 (socle du lot 3 : M6 à 1,39 M en Moyen et 1,30 M en Bas, arène à 2,75 M, pas d'étape
// M6-x4) les dépassent.
import { checkNiveaux, TRIANGLES_NIVEAUX, tailleFenetre, optionsFenetre } from '../../scripts/memtest.mjs'
// (noms propres à ce bloc : d'autres blocs importent aussi de mainSource.js, node:child_process, node:fs, node:os et
// node:path)
import { MAIN_SRC as SOURCE_MAIN, analyse as analyseMain, callsInNode as appelsMain } from './mainSource.js'
import { spawnSync as lancerNode } from 'node:child_process'
import { mkdtempSync as dossierJetable, readdirSync as lireDossier, rmSync as supprimer } from 'node:fs'
import { tmpdir as dossierTemp } from 'node:os'
import { join as joindre } from 'node:path'

describe('niveaux de détail : l\'étape M6-x4 et les seuils du lot 5', () => {
  const annexe = nom => JSON.parse(readFileSync(resolve(__dirname, '../../docs/superpowers/specs/annexes', nom), 'utf8'))
  const failed = r => r.filter(c => !c.ok).map(c => c.critere)
  const avec = (M6, x4, pvp) => [{ etape: 'M6', triangles: M6 }, { etape: 'M6-x4', triangles: x4 }, { etape: 'pvp-1', triangles: pvp }]
  const CRITERES = ['triangles de M6 (niveaux de détail)', 'triangles de M6-x4 (niveaux de détail)', 'triangles de l\'arène PvP (niveaux de détail)']

  it('M6-x4 : M6 montée comme l\'étape M6, même graine, lunette ×4 (champ de 15°), après menu-final', () => {
    const steps = memtestSteps()
    const x4 = steps.find(s => s.etape === 'M6-x4')
    expect(x4).toEqual({ etape: 'M6-x4', type: 'mission', n: 6, fov: 15 })
    expect(steps.at(-1)).toBe(x4)
    expect(seedOf(x4)).toBe(seedOf(steps.find(s => s.etape === 'M6')))
    expect(steps.filter(s => s.fov !== undefined)).toEqual([x4])
    // pas un des montages répétés de M6 (critère « 10 montages de M6 ») : il ne compte pas parmi eux
    const repetes = steps.filter(s => /^M\d+-\d+$/.test(s.etape))
    expect(repetes).toHaveLength(10)
  })

  it('seuils : M6 Bas ≤ 0,8 M, Moyen et Auto ≤ 1,0 M ; M6-x4 Moyen et Auto ≤ 1,0 M ; arène ≤ 1,2 M ; aucun en Haut', () => {
    expect(TRIANGLES_NIVEAUX).toEqual({
      M6: { bas: 0.8e6, moyen: 1.0e6, auto: 1.0e6 },
      'M6-x4': { moyen: 1.0e6, auto: 1.0e6 },
      'pvp-1': { bas: 1.2e6, moyen: 1.2e6, auto: 1.2e6 },
    })
    expect(checkNiveaux(avec(1e6, 1e6, 1.2e6), { qualite: 'moyen' }).map(c => c.critere)).toEqual(CRITERES)
    expect(failed(checkNiveaux(avec(1e6, 1e6, 1.2e6), { qualite: 'moyen' }))).toEqual([])
    expect(failed(checkNiveaux(avec(1e6 + 1, 1e6 + 1, 1.2e6 + 1), { qualite: 'moyen' }))).toEqual(CRITERES)
    expect(failed(checkNiveaux(avec(1e6 + 1, 1e6 + 1, 1.2e6 + 1), { qualite: 'auto' }))).toEqual(CRITERES)
    expect(failed(checkNiveaux(avec(0.8e6, 5e6, 1.2e6), { qualite: 'bas' }))).toEqual([])   // M6-x4 sans seuil en Bas
    expect(failed(checkNiveaux(avec(0.8e6 + 1, 0, 1.2e6 + 1), { qualite: 'bas' }))).toEqual([CRITERES[0], CRITERES[2]])
    expect(checkNiveaux(avec(5e6, 5e6, 5e6), { qualite: 'haut' })).toEqual([])
    expect(failed(checkNiveaux(avec(1e6 + 1, 0, 0)))).toEqual([CRITERES[0]])   // sans qualité : Moyen, comme checkMemtest
  })

  it('étape absente, en erreur ou sans triangles : échec, jamais un succès par défaut', () => {
    expect(failed(checkNiveaux([], { qualite: 'moyen' }))).toEqual(CRITERES)
    expect(failed(checkNiveaux([{ etape: 'M6', erreur: 'x' }, { etape: 'M6-x4', triangles: null }, { etape: 'pvp-1' }], { qualite: 'moyen' })))
      .toEqual(CRITERES)
  })

  it('témoin : les mesures d\'avant N2 (socle du lot 3, Moyen et Bas) dépassent les seuils', () => {
    const moyen = annexe('2026-11-24-memtest-socle-lot3.json'), bas = annexe('2026-11-24-memtest-socle-lot3-bas.json')
    expect(failed(checkNiveaux(moyen.etapes, { qualite: moyen.qualite }))).toEqual(CRITERES)
    expect(failed(checkNiveaux(bas.etapes, { qualite: bas.qualite }))).toEqual([CRITERES[0], CRITERES[2]])
  })

  // La route ?memtest=1 (main.js) monte chaque étape : une étape qui porte un champ de vision le pose sur la caméra après
  // la vue de départ de la mission (aimMissionCamera), sinon M6-x4 serait la vue de départ à 60°. main.js ne s'importe
  // pas sous jsdom : la garde lit le source.
  const fautesRoute = source => {
    const a = analyseMain(source)
    const appels = appelsMain(a, a.program)
    const vise = appels.filter(c => c.callee === 'aimMissionCamera').map(c => c.end)
    const pose = source.search(/camera\.fov = step\.fov/)
    const out = []
    if (pose < 0) out.push('camera.fov = step.fov absent')
    else if (!vise.some(fin => fin < pose && !source.slice(fin, pose).includes('} else if'))) out.push('camera.fov = step.fov hors de l\'étape mission, après aimMissionCamera()')
    else if (!/camera\.fov = step\.fov[^\n]*camera\.updateProjectionMatrix\(\)/.test(source)) out.push('projection non mise à jour')
    return out
  }
  it('main.js : l\'étape mission de la route pose le champ de l\'étape, après la vue de départ', () => {
    expect(fautesRoute(SOURCE_MAIN)).toEqual([])
  })

  // Critère « partie complète » avec les niveaux : les géométries de modèle que le renderer garde dépendent des vues (une
  // arène vue de près dessine un LOD0 que les missions, vues de loin, n'avaient jamais dessiné : 447 géométries au retour
  // de campagne, 452 au menu final, mesure de N2 en Moyen). La route publie celles qu'il a déjà dessinées
  // (geometriesModelesDessinees, src/characters.js, modelResources) ; les retours au menu se comparent sans elles. Sans ce
  // nombre d'un côté (annexes des lots 1 à 3), la règle d'avant : géométries identiques.
  it('measure publie les géométries de modèle déjà dessinées (geometriesModelesDessinees) quand on les lui donne', () => {
    const info = { memory: { geometries: 452, textures: 32 }, programs: [], render: { calls: 540, triangles: 10506 } }
    expect(measure(info, undefined, { geometries: 100, textures: 29, octets: 7e6, dessinees: 43 })).toEqual({
      geometries: 452, textures: 32, programmes: 0, appels: 540, triangles: 10506, tasMo: null,
      geometriesModelesDessinees: 43, geometriesModeles: 100, texturesModeles: 29, octetsModeles: 7e6,
    })
  })

  it('partie complète : un retour au menu peut garder de plus les géométries de modèle dessinées depuis, et rien d\'autre', () => {
    const base = { geometries: 500, textures: 40, programmes: 20, appels: 300, triangles: 900000, tasMo: 80,
      geometriesModeles: 100, texturesModeles: 29, geometriesModelesDessinees: 30 }
    const good = () => memtestSteps().map(s => ({ etape: s.etape, ...base }))
    const set = (entries, etape, patch) => entries.map(e => e.etape === etape ? { ...e, ...patch } : e)
    const partie = r => r.find(c => c.critere === 'partie complète').ok
    expect(partie(checkMemtest(good()))).toBe(true)
    // le menu final garde 5 géométries de plus : 5 géométries de modèle dessinées pour la première fois dans l'arène
    expect(partie(checkMemtest(set(good(), 'menu-final', { geometries: 505, geometriesModelesDessinees: 35 })))).toBe(true)
    expect(partie(checkMemtest(set(good(), 'menu-m6', { geometries: 502, geometriesModelesDessinees: 32 })))).toBe(true)
    // une de plus qui n'est pas d'un modèle (une fuite) : échec
    expect(partie(checkMemtest(set(good(), 'menu-final', { geometries: 505, geometriesModelesDessinees: 34 })))).toBe(false)
    expect(partie(checkMemtest(set(good(), 'menu-m6', { geometries: 501 })))).toBe(false)
    // textures toujours identiques
    expect(partie(checkMemtest(set(good(), 'menu-final', { textures: 41, geometriesModelesDessinees: 30 })))).toBe(false)
    // le nombre absent d'un côté : la règle d'avant (géométries identiques)
    const sans = set(good(), 'menu-final', { geometries: 505, geometriesModelesDessinees: undefined })
    expect(partie(checkMemtest(sans))).toBe(false)
    expect(partie(checkMemtest(set(good(), 'menu-final', { geometriesModelesDessinees: undefined })))).toBe(true)
  })

  // Fenêtre de la mesure (relecture de N2) : avec les niveaux, les triangles dépendent de la hauteur du tampon. Le memtest
  // mesure à 1 280 × 720 (fenêtre des annexes, 720 lignes en Moyen, 540 en Bas) ; --lignes=1080 mesure à 1 920 × 1 080,
  // la résolution des budgets du lot 5 (spec §3.4, tableau « Effet attendu » : 1 080 lignes en Moyen, 810 en Bas). Une
  // valeur illisible est refusée avant toute mesure, jamais ignorée (une mesure à 720 lignes prise pour une à 1 080).
  it('--lignes : 1 280 × 720 par défaut, 16:9 à la hauteur demandée, valeur illisible refusée (null)', () => {
    expect(tailleFenetre()).toBe('1280,720')
    expect(tailleFenetre(null)).toBe('1280,720')
    expect(tailleFenetre('1080')).toBe('1920,1080')
    expect(tailleFenetre('720')).toBe('1280,720')
    expect(tailleFenetre('1440')).toBe('2560,1440')
    expect(tailleFenetre('2160')).toBe('3840,2160')
    for (const v of [true, '', 'abc', '1080.5', '-1080', '0', '359', '2161', '1e3', ' 1080']) expect(tailleFenetre(v), String(v)).toBe(null)
  })

  // La ligne de commande (seconde relecture de N2 : la lecture de --lignes sort de main pour être essayée par son
  // comportement, et non par le texte du script). argv → la fenêtre de Chrome et ce que le relevé en dit (rien sans
  // --lignes : le « rendu » des mesures d'avant ne change pas), ou l'erreur que main imprime avant de rendre 2, sans rien
  // mesurer. Comme ses autres options, main lit la première forme de l'option.
  const ILLISIBLE = 'memtest : --lignes illisible (attendu : --lignes=<entier de 360 à 2160>, par exemple --lignes=1080) ; rien n\'est mesuré'
  it('optionsFenetre : sans --lignes, 1 280 × 720 et rien de dit ; --lignes=<hauteur>, 16:9 dit dans le relevé', () => {
    expect(optionsFenetre([])).toEqual({ fenetre: '1280,720', mention: '' })
    expect(optionsFenetre(['--check', '--qualite=moyen', '--temps-reel'])).toEqual({ fenetre: '1280,720', mention: '' })
    expect(optionsFenetre(['--check', '--lignes=1080', '--qualite=moyen'])).toEqual({ fenetre: '1920,1080', mention: ', fenêtre 1920 × 1080' })
    expect(optionsFenetre(['--lignes=810'])).toEqual({ fenetre: '1440,810', mention: ', fenêtre 1440 × 810' })
    // demandée, la fenêtre par défaut est dite aussi
    expect(optionsFenetre(['--lignes=720'])).toEqual({ fenetre: '1280,720', mention: ', fenêtre 1280 × 720' })
    // une option dont le nom commence pareil n'est pas --lignes ; l'option répétée : la première
    expect(optionsFenetre(['--lignesx=1080'])).toEqual({ fenetre: '1280,720', mention: '' })
    expect(optionsFenetre(['--lignes=1080', '--lignes=720'])).toEqual({ fenetre: '1920,1080', mention: ', fenêtre 1920 × 1080' })
  })

  // Une mesure à 720 lignes prise pour une à 1 080 : le défaut à éviter. Sans valeur (« --lignes », « --lignes 1080 »
  // avec une espace, « --lignes= ») ou hors de 360 à 2 160, jamais la fenêtre par défaut.
  it('optionsFenetre : --lignes sans valeur ou illisible, une erreur et aucune fenêtre', () => {
    for (const argv of [['--lignes'], ['--check', '--lignes', '1080'], ['--lignes='], ['--lignes=abc'], ['--lignes=2161'],
      ['--lignes=1080.5'], ['--lignes', '--lignes=1080']]) {
      expect(optionsFenetre(argv), argv.join(' ')).toEqual({ erreur: ILLISIBLE })
    }
  })

  // La vraie commande, lancée telle quelle. CHROME désigne un fichier absent et le dossier temporaire est celui de
  // l'essai : même sans le refus, aucun Chrome ne part, et le profil que le script créerait reste dans ce dossier, où on
  // le compte avant de le supprimer.
  const SCRIPT_MEMTEST = resolve(__dirname, '../../scripts/memtest.mjs')
  const lancerMemtest = (...args) => {
    const temp = dossierJetable(joindre(dossierTemp(), 'lignes-memtest-'))
    try {
      const r = lancerNode(process.execPath, [SCRIPT_MEMTEST, ...args], {
        encoding: 'utf8', timeout: 30000, windowsHide: true,
        env: { ...process.env, CHROME: joindre(temp, 'chrome-absent.exe'), BASE_URL: 'http://127.0.0.1:9/', TEMP: temp, TMP: temp },
      })
      return { status: r.status, stdout: r.stdout, stderr: r.stderr, profils: lireDossier(temp) }
    } finally { supprimer(temp, { recursive: true, force: true }) }
  }
  it('la commande : « --lignes=abc » ou « --lignes » seul, rien n\'est mesuré, aucun Chrome, le message, code de sortie 2', () => {
    for (const lignes of ['--lignes=abc', '--lignes']) {
      const r = lancerMemtest('--check', '--qualite=moyen', lignes)
      expect(r.stdout, lignes).not.toContain('memtest : http')   // la ligne qui ouvre une mesure
      expect(r.profils, lignes).toEqual([])                       // aucun profil de Chrome créé
      expect(r.stderr.trim(), lignes).toBe(ILLISIBLE)
      expect(r.status, lignes).toBe(2)
    }
  }, 60000)

  // Que Chrome reçoive bien cette fenêtre (dumpMemtest, dumpMemtestTempsReel) ne s'essaie qu'en le lançant : la mesure
  // réelle à 1 080 lignes le montre (triangles d'une autre hauteur de tampon que celle des 720 lignes). Seule garde lue
  // dans le texte, insensible aux noms et à la mise en forme : aucune fenêtre écrite en dur, qui rendrait --lignes muette.
  it('scripts/memtest.mjs : aucune fenêtre de Chrome écrite en dur', () => {
    expect(readFileSync(SCRIPT_MEMTEST, 'utf8')).not.toMatch(/--window-size=\d/)
  })
})

describe('memtestUrl : adresse de la route', () => {
  it('images par étape, qualité transmise, précompilation coupée sur demande (mesure d\'avant la tâche L7)', () => {
    const base = 'http://localhost:5173/'
    expect(memtestUrl(base, { images: 3 })).toBe('http://localhost:5173/?memtest=1&images=3')
    expect(memtestUrl(base, { images: 5, qualite: 'bas' })).toBe('http://localhost:5173/?memtest=1&images=5&qualite=bas')
    expect(memtestUrl(base, { images: 3, precompilation: false })).toBe('http://localhost:5173/?memtest=1&images=3&precompilation=0')
    expect(memtestUrl(base, { images: 3, precompilation: true })).toBe('http://localhost:5173/?memtest=1&images=3')
  })
})

describe('parseDump : sortie de Chrome --dump-dom', () => {
  it('lit le titre, la qualité demandée et les étapes du <pre id="memtest">', () => {
    const html = `<html><head><title>memtest:fini</title></head><body><div id="menu">x</div>
<pre id="memtest" data-qualite="bas" style="position:fixed">[
 {
  "etape": "menu",
  "geometries": 461
 },
 {
  "etape": "M1",
  "erreur": "a &lt; b &amp;&amp; c &gt; d"
 }
]</pre></body></html>`
    expect(parseDump(html)).toEqual({
      title: 'memtest:fini',
      qualite: 'bas',
      etapes: [{ etape: 'menu', geometries: 461 }, { etape: 'M1', erreur: 'a < b && c > d' }],
    })
  })

  it('page sans mesure : titre lu, aucune étape', () => {
    expect(parseDump('<html><head><title>Sniper</title></head><body></body></html>'))
      .toEqual({ title: 'Sniper', qualite: '', etapes: [] })
  })
})

// Critère de performance du lot 2 (spec du lot 2, §5) : triangles et appels de dessin de M6, à la vue de départ, à
// ±3 % d'une mesure de référence (celle du lot 1, en Moyen).
describe('compareM6 : M6 à ±3 % d\'une mesure de référence', () => {
  const avec = (appels, triangles) => [{ etape: 'menu', appels: 540, triangles: 10506 }, { etape: 'M6', appels, triangles }]
  const ref = avec(294, 1422955)
  const failed = r => r.filter(c => !c.ok).map(c => c.critere)

  it('mêmes compteurs : tenu ; un critère pour les triangles, un pour les appels', () => {
    const r = compareM6(avec(294, 1422955), ref)
    expect(r.map(c => c.critere)).toEqual(['triangles de M6', 'appels de M6'])
    expect(failed(r)).toEqual([])
  })

  it('écart de 3 % au plus, dans les deux sens : tenu ; au-delà : échec', () => {
    expect(failed(compareM6(avec(294, 1422955 * 1.03), ref))).toEqual([])
    expect(failed(compareM6(avec(294, 1422955 * 0.97), ref))).toEqual([])
    expect(failed(compareM6(avec(294, 1422955 * 1.031), ref))).toEqual(['triangles de M6'])
    expect(failed(compareM6(avec(294, 1422955 * 0.969), ref))).toEqual(['triangles de M6'])
    expect(failed(compareM6(avec(302, 1422955), ref))).toEqual([])          // 294 × 1,03 = 302,8
    expect(failed(compareM6(avec(303, 1422955), ref))).toEqual(['appels de M6'])
    expect(failed(compareM6(avec(285, 1422955), ref))).toEqual(['appels de M6'])   // 294 × 0,97 = 285,2
  })

  it('M6 absente ou en erreur, d\'un côté ou de l\'autre : échec, jamais un succès par défaut', () => {
    const sans = [{ etape: 'menu', appels: 540, triangles: 10506 }]
    expect(failed(compareM6(sans, ref))).toEqual(['triangles de M6', 'appels de M6'])
    expect(failed(compareM6(ref, sans))).toEqual(['triangles de M6', 'appels de M6'])
    expect(failed(compareM6([{ etape: 'M6', erreur: 'x' }], ref))).toEqual(['triangles de M6', 'appels de M6'])
  })
})

// Le menu figé (spec du lot 3, §2 « 3b », tests : « Le menu garde ses compteurs du memtest », et son écart 2 ; plan du
// sous-lot 3b, tâche 3b.1) : le décor du menu (src/maps/menu.js) ne change pas quand les cartes des missions changent.
// compareMenu compare les quatre étapes du menu à celles d'une mesure de référence, à l'unité près : les cinq compteurs
// à l'étape menu, et, aux retours au menu, géométries, textures, appels et triangles (leurs programmes comptent aussi
// les shaders des modèles, compilés pendant les missions sous l'éclairage de chaque carte, que 3b change exprès).
// Témoins : le menu qui emprunterait la carte de M1 (l'entrée M1 à la place de l'entrée menu), et un menu redessiné que
// le critère « partie complète » de checkMemtest, qui ne regarde que géométries et textures, laisse passer.
describe('compareMenu : le menu garde ses compteurs', () => {
  const annexe = nom => JSON.parse(readFileSync(resolve(__dirname, '../../docs/superpowers/specs/annexes', nom), 'utf8'))
  const failed = r => r.filter(c => !c.ok).map(c => c.critere)
  const set = (entries, etape, patch) => entries.map(e => e.etape === etape ? { ...e, ...patch } : e)
  const LOT1 = '2026-10-07-memtest-apres-lot1.json', LOT2 = '2026-10-09-memtest-apres-lot2.json'
  const lot2 = () => annexe(LOT2).etapes
  const CRITERES = ['menu figé (menu)', 'menu figé (menu-campagne)', 'menu figé (menu-m6)', 'menu figé (menu-final)']

  it('quatre étapes, celles où la partie scriptée monte le menu', () => {
    expect(ETAPES_MENU).toEqual(['menu', 'menu-campagne', 'menu-m6', 'menu-final'])
    const menus = memtestSteps().filter(s => s.type === 'menu').map(s => s.etape)
    for (const n of ETAPES_MENU) expect(menus, n).toContain(n)
  })

  it('une mesure comparée à elle-même : quatre critères tenus, un par étape du menu', () => {
    const r = compareMenu(lot2(), lot2())
    expect(r.map(c => c.critere)).toEqual(CRITERES)
    expect(failed(r)).toEqual([])
    expect(r[0].detail).toBe('geometries 409, textures 3, appels 540, triangles 10506, programmes 5')
    expect(r[1].detail).toBe('geometries 447, textures 32, appels 540, triangles 10506')
  })

  it('les annexes du lot 2 contre celles du lot 1 : le même menu, en Moyen et en Bas', () => {
    for (const bas of ['', '-bas']) {
      const a = annexe(LOT2.replace('.json', bas + '.json')).etapes, b = annexe(LOT1.replace('.json', bas + '.json')).etapes
      expect([bas, failed(compareMenu(a, b))]).toEqual([bas, []])
      const de = n => a.find(e => e.etape === n)
      expect([de('menu').geometries, de('menu').textures, de('menu').programmes, de('menu').appels, de('menu').triangles])
        .toEqual([409, 3, 5, 540, 10506])
      for (const n of ['menu-campagne', 'menu-m6', 'menu-final']) {
        expect([n, de(n).geometries, de(n).textures, de(n).appels, de(n).triangles]).toEqual([n, 447, 32, 540, 10506])
      }
    }
  })

  // Le socle du lot 3 a 8 programmes de plus aux retours au menu (les modèles que dessinent ses missions) : même menu.
  it('les annexes du socle du lot 3 contre celles du lot 2 : le même menu, les programmes des retours mis à part', () => {
    for (const bas of ['', '-bas']) {
      const socle = annexe(`2026-11-24-memtest-socle-lot3${bas}.json`).etapes, l2 = annexe(LOT2.replace('.json', bas + '.json')).etapes
      expect(socle.find(e => e.etape === 'menu-campagne').programmes - l2.find(e => e.etape === 'menu-campagne').programmes).toBe(8)
      expect([bas, failed(compareMenu(socle, l2))]).toEqual([bas, []])
    }
  })

  it('un compteur qui bouge d\'une unité, à n\'importe quelle étape du menu : échec de cette étape seule', () => {
    for (const etape of ETAPES_MENU) {
      for (const k of ['geometries', 'textures', 'appels', 'triangles']) {
        const avant = lot2().find(e => e.etape === etape)[k]
        const r = compareMenu(set(lot2(), etape, { [k]: avant + 1 }), lot2())
        expect([etape, k, failed(r)]).toEqual([etape, k, [`menu figé (${etape})`]])
        expect(r.find(c => !c.ok).detail).toBe(`${k} ${avant + 1} contre ${avant}`)
      }
    }
  })

  it('les programmes d\'un retour au menu ne sont pas comparés ; ceux du menu de départ le sont', () => {
    expect(lot2().find(e => e.etape === 'menu-campagne').programmes).toBe(31)
    expect(failed(compareMenu(set(lot2(), 'menu-campagne', { programmes: 33 }), lot2()))).toEqual([])
    expect(failed(compareMenu(set(lot2(), 'menu-final', { programmes: 99 }), lot2()))).toEqual([])
    const r = compareMenu(set(lot2(), 'menu', { programmes: 6 }), lot2())
    expect(failed(r)).toEqual(['menu figé (menu)'])
    expect(r[0].detail).toBe('programmes 6 contre 5')
  })

  it('une étape absente ou en erreur, d\'un côté ou de l\'autre : échec, jamais un succès par défaut', () => {
    const sans = lot2().filter(e => e.etape !== 'menu-m6')
    expect(failed(compareMenu(sans, lot2()))).toEqual(['menu figé (menu-m6)'])
    expect(failed(compareMenu(lot2(), sans))).toEqual(['menu figé (menu-m6)'])
    const erreur = lot2().map(e => e.etape === 'menu-final' ? { etape: 'menu-final', erreur: 'x' } : e)
    const r = compareMenu(erreur, lot2())
    expect(failed(r)).toEqual(['menu figé (menu-final)'])
    expect(r[3].detail).toBe('étape absente ou en erreur')
    // en erreur, même avec ses compteurs d'avant l'erreur, d'un côté ou de l'autre
    expect(failed(compareMenu(set(lot2(), 'menu', { erreur: 'x' }), lot2()))).toEqual(['menu figé (menu)'])
    expect(failed(compareMenu(lot2(), set(lot2(), 'menu', { erreur: 'x' })))).toEqual(['menu figé (menu)'])
    expect(failed(compareMenu([], lot2()))).toEqual(CRITERES)
    expect(failed(compareMenu(lot2(), []))).toEqual(CRITERES)
  })

  // Un relevé sans un compteur, des deux côtés : undefined === undefined ne doit pas passer pour « identique ».
  it('un compteur absent des deux côtés : échec', () => {
    const sansAppels = list => list.map(({ appels, ...e }) => e)
    const r = compareMenu(sansAppels(lot2()), sansAppels(lot2()))
    expect(failed(r)).toEqual(CRITERES)
    expect(r[1].detail).toBe('appels absent contre absent')
  })

  it('une étape neuve d\'un autre chantier (menu-bar, M6-x4) n\'est jamais comparée : toujours quatre critères', () => {
    const neuves = [...lot2(), { etape: 'menu-bar', geometries: 900, textures: 80, programmes: 50, appels: 700, triangles: 99000 },
      { etape: 'M6-x4', geometries: 127, textures: 184, programmes: 31, appels: 294, triangles: 1422955 }]
    const r = compareMenu(neuves, lot2())
    expect(r.map(c => c.critere)).toEqual(CRITERES)
    expect(failed(r)).toEqual([])
    expect(failed(compareMenu(lot2(), neuves))).toEqual([])
  })

  it('témoin : le menu qui emprunterait la carte de M1 (l\'entrée M1 à la place de l\'entrée menu) est relevé', () => {
    const m1 = lot2().find(e => e.etape === 'M1')
    expect([m1.geometries, m1.appels, m1.triangles]).toEqual([460, 608, 386303])
    const r = compareMenu(lot2().map(e => e.etape === 'menu' ? { ...m1, etape: 'menu' } : e), lot2())
    expect(failed(r)).toEqual(['menu figé (menu)'])
    expect(r[0].detail).toContain('geometries 460 contre 409')
    expect(r[0].detail).toBe('geometries 460 contre 409, textures 52 contre 3, appels 608 contre 540, triangles 386303 contre 10506, programmes 11 contre 5')
  })

  // Les niveaux de détail des foules (lot 5, tâche N2 ; fusionnés dans la branche avant la tâche 3b.12 du lot 3) : les
  // géométries de modèle que le renderer garde au retour au menu dépendent des vues (un niveau jamais dessiné n'est pas
  // gardé), et la mesure les publie (geometriesModelesDessinees). Mesuré à d5138d6, avant 3b.12, et après : 442
  // géométries au retour de campagne, dont 33 de modèles dessinés, contre 447 dans l'annexe de départ de 3b, dont ses 38
  // géométries de modèle (avant les niveaux, toutes gardées dès le premier personnage dessiné) : 409 hors modèles des
  // deux côtés, le même menu. Quand un des deux relevés d'un retour publie ses géométries de modèle dessinées, compareMenu
  // compare les géométries hors modèles gardés (celles-là, sinon geometriesModeles), comme le critère « partie complète »
  // de checkMemtest depuis N2 ; sans elles des deux côtés, à l'unité près, comme avant. Le menu de départ, qui n'a dessiné
  // aucun personnage, est toujours comparé tel quel.
  const depart3b = () => annexe('2026-11-24-memtest-depart-3b.json').etapes
  const avecNiveaux = (list, patch = {}) => ['menu-campagne', 'menu-m6'].reduce((l, n) => set(l, n,
    { geometries: 442, geometriesModeles: 100, geometriesModelesDessinees: 33, ...patch }), set(list, 'menu-final',
    { geometries: 447, geometriesModeles: 100, geometriesModelesDessinees: 38 }))

  it('avec les niveaux de détail : les géométries des retours comparées hors modèles gardés (442 dont 33, contre 447 dont 38)', () => {
    const r = compareMenu(avecNiveaux(depart3b()), depart3b())
    expect(failed(r)).toEqual([])
    expect(r[1].detail).toBe('geometries 442 (409 hors modèles), textures 32, appels 540, triangles 10506')
    expect(failed(compareMenu(depart3b(), avecNiveaux(depart3b())))).toEqual([])
    expect(failed(compareMenu(avecNiveaux(depart3b()), avecNiveaux(depart3b())))).toEqual([])
  })

  it('témoin : avec les niveaux, une géométrie de plus hors modèles (443 dont 33) : échec de ces retours', () => {
    const r = compareMenu(avecNiveaux(depart3b(), { geometries: 443 }), depart3b())
    expect(failed(r)).toEqual(['menu figé (menu-campagne)', 'menu figé (menu-m6)'])
    expect(r[1].detail).toBe('geometries hors modèles 410 contre 409 (geometries 443 contre 447, modèles gardés 33 contre 38)')
  })

  it('témoin : les géométries de modèle dessinées comptées hors modèles (447 dont 33) : échec', () => {
    expect(failed(compareMenu(avecNiveaux(depart3b(), { geometries: 447 }), depart3b())))
      .toEqual(['menu figé (menu-campagne)', 'menu figé (menu-m6)'])
  })

  it('le menu de départ toujours comparé tel quel, même avec ses géométries de modèle publiées', () => {
    const menu = set(depart3b(), 'menu', { geometries: 410, geometriesModeles: 100, geometriesModelesDessinees: 0 })
    expect(failed(compareMenu(menu, depart3b()))).toEqual(['menu figé (menu)'])
  })

  it('un retour qui publie ses géométries dessinées contre un relevé sans aucun compte de modèles : échec, jamais deviné', () => {
    const sansModeles = depart3b().map(({ geometriesModeles, ...e }) => e)
    const r = compareMenu(avecNiveaux(depart3b()), sansModeles)
    expect(failed(r)).toEqual(['menu figé (menu-campagne)', 'menu figé (menu-m6)', 'menu figé (menu-final)'])
    expect(r[1].detail).toBe('geometries hors modèles 409 contre absent (geometries 442 contre 447, modèles gardés 33 contre absent)')
  })

  // Ce que checkMemtest ne voit pas : son critère « partie complète » ne compare que géométries et textures. Un menu
  // redessiné aux mêmes géométries et textures (600 appels au lieu de 540) y passe ; compareMenu le relève.
  it('témoin : un menu redessiné à 600 appels passe « partie complète » de checkMemtest, pas compareMenu', () => {
    const redessine = ETAPES_MENU.reduce((list, etape) => set(list, etape, { appels: 600 }), lot2())
    expect(checkMemtest(redessine, { qualite: 'moyen' }).filter(c => !c.ok)).toEqual([])
    const r = compareMenu(redessine, lot2())
    expect(failed(r)).toEqual(CRITERES)
    expect(r.map(c => c.detail)).toEqual(Array(4).fill('appels 600 contre 540'))
  })
})

// Budgets des missions à la vue de départ (spec du lot 3, critères de fin de 3b : M1 ≤ 650 appels, M2 ≤ 450, M6 ≤ 330 ;
// plan du sous-lot 3b, tâche 3b.1). À part de checkMemtest, dont les cinq critères gardent les annexes des lots 1 et 2.
// La table grandit : 3c y ajoute M3 et M4 avec leur décor, 3d M5 avec son virage et sa ligne. Les cas qui lisent une
// annexe passent donc en troisième paramètre la table réduite aux missions de cette annexe (tableDe) : sans elle, les
// entrées ajoutées plus tard, sans étape dans ces annexes, y échoueraient.
describe('checkBudgets : budgets des missions du lot 3', () => {
  const annexe = nom => JSON.parse(readFileSync(resolve(__dirname, '../../docs/superpowers/specs/annexes', nom), 'utf8'))
  const failed = r => r.filter(c => !c.ok).map(c => c.critere)
  const set = (entries, etape, patch) => entries.map(e => e.etape === etape ? { ...e, ...patch } : e)
  const tableDe = cles => Object.fromEntries(cles.filter(k => k in BUDGETS_MISSIONS).map(k => [k, BUDGETS_MISSIONS[k]]))
  const TABLE_3B = tableDe(['M1', 'M2', 'M6'])
  const lot2 = () => annexe('2026-10-09-memtest-apres-lot2.json').etapes
  const lot2Bas = () => annexe('2026-10-09-memtest-apres-lot2-bas.json').etapes

  it('la table de 3b : M1 650 appels, M2 450, M6 330', () => {
    expect(BUDGETS_MISSIONS).toMatchObject({ M1: { appels: 650 }, M2: { appels: 450 }, M6: { appels: 330 } })
    expect(Object.keys(TABLE_3B)).toEqual(['M1', 'M2', 'M6'])
  })

  it('l\'annexe du lot 2 en Moyen (M1 608 appels, M2 382, M6 294) : trois budgets tenus', () => {
    const r = checkBudgets(lot2(), { qualite: 'moyen' }, TABLE_3B)
    expect(r.map(c => c.critere)).toEqual(['budget de M1', 'budget de M2', 'budget de M6'])
    expect(failed(r)).toEqual([])
    expect(r.map(c => c.detail)).toEqual(['608 appels (650 au plus)', '382 appels (450 au plus)', '294 appels (330 au plus)'])
  })

  it('en Bas (M6 290 appels) et en Auto : les mêmes budgets, tenus ; sans qualité donnée aussi', () => {
    const r = checkBudgets(lot2Bas(), { qualite: 'bas' }, TABLE_3B)
    expect(r.map(c => c.critere)).toEqual(['budget de M1', 'budget de M2', 'budget de M6'])
    expect(failed(r)).toEqual([])
    expect(r[2].detail).toBe('290 appels (330 au plus)')
    expect(checkBudgets(lot2(), { qualite: 'auto' }, TABLE_3B)).toHaveLength(3)
    expect(checkBudgets(lot2(), undefined, TABLE_3B)).toHaveLength(3)
  })

  it.each([['M1', 650], ['M2', 450], ['M6', 330]])('%s à %i appels : tenu ; un appel de plus : son budget échoue, lui seul', (m, limite) => {
    expect(failed(checkBudgets(set(lot2(), m, { appels: limite }), { qualite: 'moyen' }, TABLE_3B))).toEqual([])
    const r = checkBudgets(set(lot2(), m, { appels: limite + 1 }), { qualite: 'moyen' }, TABLE_3B)
    expect(failed(r)).toEqual([`budget de ${m}`])
    expect(r.find(c => !c.ok).detail).toBe(`${limite + 1} appels (${limite} au plus)`)
  })

  it('étape absente, en erreur ou sans compteur : échec, jamais un succès par défaut', () => {
    const r = checkBudgets(lot2().filter(e => e.etape !== 'M2'), { qualite: 'moyen' }, TABLE_3B)
    expect(failed(r)).toEqual(['budget de M2'])
    expect(r[1].detail).toBe('absente')
    expect(failed(checkBudgets(lot2().map(e => e.etape === 'M2' ? { etape: 'M2', erreur: 'x' } : e), { qualite: 'moyen' }, TABLE_3B)))
      .toEqual(['budget de M2'])
    // en erreur, même avec ses compteurs d'avant l'erreur
    expect(failed(checkBudgets(set(lot2(), 'M2', { erreur: 'x' }), { qualite: 'moyen' }, TABLE_3B))).toEqual(['budget de M2'])
    // sans compteur d'appels : échec, et le détail le dit en clair (comme compareMenu), jamais « undefined appels »
    const sansAppels = checkBudgets(lot2().map(({ appels, ...e }) => e.etape === 'M6' ? e : { ...e, appels }), { qualite: 'moyen' }, TABLE_3B)
    expect(failed(sansAppels)).toEqual(['budget de M6'])
    expect(sansAppels[2].detail).toBe('appels absents (330 au plus)')
    expect(failed(checkBudgets([], { qualite: 'moyen' }, TABLE_3B))).toEqual(['budget de M1', 'budget de M2', 'budget de M6'])
  })

  // JSON écrit null pour un NaN : un compteur que la page n'aurait pas su lire arrive ainsi. null <= 650 est vrai en
  // JavaScript : sans garde, ce compteur passerait pour tenu.
  it('un compteur nul (le NaN d\'une mesure, écrit null par JSON) n\'est jamais sous son budget : échec, « absents »', () => {
    const r = checkBudgets(set(lot2(), 'M6', { appels: null }), { qualite: 'moyen' }, TABLE_3B)
    expect(failed(r)).toEqual(['budget de M6'])
    expect(r[2].detail).toBe('appels absents (330 au plus)')
    const table = { M6: { appels: 330, triangles: 1.5e6 } }
    const t = checkBudgets(set(lot2(), 'M6', { triangles: null }), { qualite: 'moyen' }, table)
    expect(failed(t)).toEqual(['budget de M6'])
    expect(t[0].detail).toBe('294 appels (330 au plus), triangles absents (1500000 au plus)')
  })

  it('aucun budget en Haut', () => {
    expect(checkBudgets(set(lot2(), 'M1', { appels: 9999 }), { qualite: 'haut' }, TABLE_3B)).toEqual([])
  })

  it('sans table donnée, celle du jeu : les budgets de 3b y sont, et tenus par l\'annexe du lot 2', () => {
    const r = checkBudgets(lot2(), { qualite: 'moyen' })
    expect(r.map(c => c.critere)).toEqual(expect.arrayContaining(['budget de M1', 'budget de M2', 'budget de M6']))
    expect(r.filter(c => /^budget de M[126]$/.test(c.critere)).map(c => c.ok)).toEqual([true, true, true])
    const trop = checkBudgets(set(lot2(), 'M1', { appels: 651 }), { qualite: 'moyen' })
    expect(trop.find(c => c.critere === 'budget de M1').ok).toBe(false)
  })

  it('une table réduite ne rend que ses missions (la garde d\'une annexe d\'avant un ajout)', () => {
    const r = checkBudgets(lot2(), { qualite: 'moyen' }, { M1: BUDGETS_MISSIONS.M1 })
    expect(r.map(c => c.critere)).toEqual(['budget de M1'])
    expect(failed(r)).toEqual([])
  })

  it('un budget de triangles, s\'il est donné, compte aussi', () => {
    const table = { M6: { appels: 330, triangles: 1.5e6 } }
    const r = checkBudgets(lot2(), { qualite: 'moyen' }, table)
    expect(failed(r)).toEqual([])
    expect(r[0].detail).toBe('294 appels (330 au plus), 1422955 triangles (1500000 au plus)')
    expect(failed(checkBudgets(set(lot2(), 'M6', { triangles: 1.5e6 + 1 }), { qualite: 'moyen' }, table))).toEqual(['budget de M6'])
    const sansTriangles = checkBudgets(lot2().map(({ triangles, ...e }) => e), { qualite: 'moyen' }, table)
    expect(failed(sansTriangles)).toEqual(['budget de M6'])
    expect(sansTriangles[0].detail).toBe('294 appels (330 au plus), triangles absents (1500000 au plus)')
    // Sans budget de triangles, ils ne comptent pas
    expect(failed(checkBudgets(set(lot2(), 'M6', { triangles: 9e9 }), { qualite: 'moyen' }, TABLE_3B))).toEqual([])
  })

  // Une clé dont la valeur est un objet est une étape de plus, `${mission}-${clé}` : le décor de M3 et de M4 (3c), le
  // virage et la ligne de M5 (3d).
  it('une clé à objet est une étape de plus : decor (la forme que 3c étend)', () => {
    const table = { M9: { appels: 10, decor: { appels: 5, triangles: 100 } } }
    const mesure = [{ etape: 'M9', appels: 10, triangles: 5000 }, { etape: 'M9-decor', appels: 5, triangles: 100 }]
    const r = checkBudgets(mesure, { qualite: 'moyen' }, table)
    expect(r.map(c => c.critere)).toEqual(['budget de M9', 'budget de M9-decor'])
    expect(failed(r)).toEqual([])
    expect(r.map(c => c.detail)).toEqual(['10 appels (10 au plus)', '5 appels (5 au plus), 100 triangles (100 au plus)'])
    expect(failed(checkBudgets(set(mesure, 'M9-decor', { triangles: 101 }), { qualite: 'moyen' }, table))).toEqual(['budget de M9-decor'])
    expect(failed(checkBudgets(set(mesure, 'M9-decor', { appels: 6 }), { qualite: 'moyen' }, table))).toEqual(['budget de M9-decor'])
    expect(failed(checkBudgets(mesure.slice(0, 1), { qualite: 'moyen' }, table))).toEqual(['budget de M9-decor'])
  })

  it('une clé à objet est une étape de plus : virage et ligne (la forme que 3d étend)', () => {
    const table = { M8: { appels: 10, virage: { appels: 5 }, ligne: { appels: 5 } } }
    const mesure = [{ etape: 'M8', appels: 9, triangles: 1 }, { etape: 'M8-virage', appels: 5, triangles: 1 }, { etape: 'M8-ligne', appels: 4, triangles: 1 }]
    const r = checkBudgets(mesure, { qualite: 'moyen' }, table)
    expect(r.map(c => c.critere)).toEqual(['budget de M8', 'budget de M8-virage', 'budget de M8-ligne'])
    expect(failed(r)).toEqual([])
    expect(failed(checkBudgets(set(mesure, 'M8-ligne', { appels: 6 }), { qualite: 'moyen' }, table))).toEqual(['budget de M8-ligne'])
  })
})

// Câblage de la ligne de commande (scripts/memtest.mjs, main) : --check applique les budgets des missions avec les
// seuils de checkMemtest, à la qualité de la mesure, et --menu=<annexe> compare le menu à cette annexe ; un échec de
// l'un ou de l'autre compte dans le code de sortie. Lu dans le source : main lance Chrome.
describe('ligne de commande : --check applique les budgets, --menu compare le menu', () => {
  const SRC = readSource(resolve(__dirname, '../../scripts/memtest.mjs'))
  const fn = analyse(SRC).fns.get('main')
  const corps = SRC.slice(fn.start, fn.end)
  // Le bloc d'une option de main : de son « if (…opt('nom')…) { » à l'accolade fermante de même retrait.
  const bloc = nom => (corps.match(new RegExp(`\\n  if \\([^\\n]*opt\\('${nom}'\\)[^\\n]*\\{\\n([\\s\\S]*?)\\n  \\}`)) || [])[1] || ''

  it('--check : checkMemtest puis checkBudgets, sur les étapes et à la qualité de la mesure, les échecs comptés', () => {
    const check = bloc('check')
    expect(check).toContain('...checkMemtest(dump.etapes, { qualite: result.qualite })')
    expect(check).toContain('...checkBudgets(dump.etapes, { qualite: result.qualite })')
    expect(check).toMatch(/ko \+= /)
  })

  it('--menu=<annexe> : compareMenu sur les étapes de la mesure et celles de l\'annexe, les échecs comptés', () => {
    const menu = bloc('menu')
    expect(menu).toContain("join(repo, 'docs', 'superpowers', 'specs', 'annexes', opt('menu'))")
    expect(menu).toContain('compareMenu(dump.etapes, ref.etapes)')
    expect(menu).toMatch(/ko \+= crit\.filter\(c => !c\.ok\)\.length/)
  })

  it('le code de sortie vaut 1 dès qu\'un critère échoue', () => {
    expect(corps).toMatch(/return ko \? 1 : 0\n\}$/)
  })
})

// Une option qui nomme une annexe, écrite sans son nom (« --menu » au lieu de « --menu=<nom>.json ») : main ne la lisait
// pas (typeof opt('menu') === 'string'), ne comparait rien et sortait en 0, un succès par défaut (relecture de 3b.1 ;
// le même défaut datait du lot 2 pour --comparer). Elle est refusée avant toute mesure, code de sortie 2.
describe('ligne de commande : une option d\'annexe sans son nom est refusée', () => {
  it('optionsSansNom : --menu, --comparer et --annexe écrites sans « =<nom>.json », rendues telles qu\'écrites', () => {
    expect(optionsSansNom(['--check', '--menu'])).toEqual(['--menu'])
    expect(optionsSansNom(['--comparer', '--check', '--annexe', '--menu'])).toEqual(['--comparer', '--annexe', '--menu'])
    // un nom vide n'est pas un nom
    expect(optionsSansNom(['--menu=', '--comparer=', '--annexe='])).toEqual(['--menu=', '--comparer=', '--annexe='])
    // « --menu x.json » (une espace au lieu du signe égal) et l'option répétée : main lit la première forme, sans nom
    expect(optionsSansNom(['--menu', 'x.json'])).toEqual(['--menu'])
    expect(optionsSansNom(['--menu', '--menu=x.json'])).toEqual(['--menu'])
  })

  it('optionsSansNom : rien à redire aux options complètes, ni à celles qui ne nomment aucune annexe', () => {
    expect(optionsSansNom([])).toEqual([])
    expect(optionsSansNom(['--check', '--qualite=bas', '--menu=2026-11-24-memtest-depart-3b-bas.json',
      '--comparer=2026-10-09-memtest-apres-lot2-bas.json', '--annexe=x.json'])).toEqual([])
    expect(optionsSansNom(['--reference', '--check', '--temps-reel', '--gpu', '--sans-precompilation', '--images=3'])).toEqual([])
  })

  // La vraie commande, lancée telle quelle. CHROME désigne un fichier absent et le dossier temporaire est celui de
  // l'essai : même sans le refus (le script d'avant, qui partait mesurer), aucun Chrome n'est lancé, et le profil que
  // le script créerait reste dans ce dossier, où on le compte (profils) avant de le supprimer.
  describe('la commande elle-même', () => {
    const SCRIPT = resolve(__dirname, '../../scripts/memtest.mjs')
    const lancer = (...args) => {
      const temp = mkdtempSync(join(tmpdir(), 'usage-memtest-'))
      try {
        const r = spawnSync(process.execPath, [SCRIPT, ...args], {
          encoding: 'utf8', timeout: 30000, windowsHide: true,
          env: { ...process.env, CHROME: join(temp, 'chrome-absent.exe'), BASE_URL: 'http://127.0.0.1:9/', TEMP: temp, TMP: temp },
        })
        return { status: r.status, stdout: r.stdout, stderr: r.stderr, profils: readdirSync(temp) }
      } finally { rmSync(temp, { recursive: true, force: true }) }
    }

    it('« --check --menu » : rien n\'est mesuré, le message dit quoi écrire, code de sortie 2', () => {
      const r = lancer('--check', '--menu')
      expect(r.stdout).not.toContain('memtest : http')   // la ligne qui ouvre une mesure
      expect(r.profils).toEqual([])                       // aucun profil de Chrome créé
      expect(r.stderr).toContain('memtest : --menu sans nom d\'annexe (attendu : --menu=<nom>.json')
      expect(r.stderr).toContain('rien n\'est mesuré')
      expect(r.status).toBe(2)
    }, 40000)

    it('« --comparer= --annexe » avec un « --menu » complet : les deux fautives nommées, code de sortie 2', () => {
      const r = lancer('--menu=2026-11-24-memtest-depart-3b.json', '--comparer=', '--annexe')
      expect(r.stdout).not.toContain('memtest : http')
      expect(r.profils).toEqual([])
      expect(r.stderr).toContain('memtest : --comparer=, --annexe sans nom d\'annexe (attendu : --comparer=<nom>.json, --annexe=<nom>.json')
      expect(r.status).toBe(2)
    }, 40000)
  })
})

// Serveur Vite fraîchement lancé (plan du lot 2, tâche T8) : la première mesure peut s'arrêter à « memtest:modeles »
// sans aucune étape, les modules se compilant à la première visite pendant que le temps virtuel de Chrome s'écoule ;
// une seconde mesure trouve les modules prêts. measureWithRetry la relance alors une fois, et le dit.
describe('measureWithRetry : un nouvel essai après un arrêt sur serveur froid', () => {
  const page = (title, etapes = []) => `<html><head><title>${title}</title></head><body>` +
    (title.startsWith('memtest:') ? `<pre id="memtest" data-qualite="moyen">${JSON.stringify(etapes)}</pre>` : '') + '</body></html>'
  const froid = page('memtest:modeles')
  const fini = page('memtest:fini', [{ etape: 'menu', geometries: 409 }])
  // Fausse mesure : rend les pages données, une par appel, et compte les appels.
  const mesures = (...pages) => {
    const appels = []
    const measure = async essai => { appels.push(essai); return { html: pages[appels.length - 1], code: 0, secondes: appels.length } }
    return { measure, appels }
  }

  it('arrêt à memtest:modeles sans aucune étape : un second essai, signalé, dont le résultat est rendu', async () => {
    const { measure, appels } = mesures(froid, fini)
    const log = []
    const r = await measureWithRetry(measure, { log: m => log.push(m) })
    expect(appels).toEqual([1, 2])
    expect(r.essais).toBe(2)
    expect(r.dump.title).toBe('memtest:fini')
    expect(r.dump.etapes).toEqual([{ etape: 'menu', geometries: 409 }])
    expect(r.secondes).toBe(2)
    expect(log).toHaveLength(1)
    expect(log[0]).toMatch(/memtest:modeles/)
    expect(log[0]).toMatch(/nouvel essai/)
  })

  it('un seul nouvel essai : deux arrêts de suite rendent le second, inachevé', async () => {
    const { measure, appels } = mesures(froid, froid, fini)
    const r = await measureWithRetry(measure, { log: () => {} })
    expect(appels).toEqual([1, 2])
    expect(r.essais).toBe(2)
    expect(r.dump.title).toBe('memtest:modeles')
  })

  it('mesure finie, en erreur, arrêtée en cours d\'étapes ou page sans mesure : aucun nouvel essai', async () => {
    for (const p of [fini, page('memtest:erreur'), page('memtest:en-cours', [{ etape: 'menu' }, { etape: 'M1' }]),
      page('memtest:modeles', [{ etape: 'menu' }]), page('Sniper'), '']) {
      const { measure, appels } = mesures(p, fini)
      const log = []
      const r = await measureWithRetry(measure, { log: m => log.push(m) })
      expect([p, appels, r.essais, log]).toEqual([p, [1], 1, []])
    }
  })
})

// Mesures versionnées dans les annexes (README des annexes, « Après le lot 1 ») : la mesure de fin de lot (tâche L8)
// tient les seuils du §6 de la spec, reformulés le 9 octobre 2026 (§8), en Moyen et en Bas ; la référence d'avant
// correction en dépasse quatre sur cinq. Sans cette garde, un changement de checkMemtest pourrait démentir les annexes
// et leur README sans que rien ne le signale.
describe('annexes : mesures versionnées du lot 1', () => {
  const annexe = nom => JSON.parse(readFileSync(resolve(__dirname, '../../docs/superpowers/specs/annexes', nom), 'utf8'))
  const failed = r => r.filter(c => !c.ok).map(c => c.critere)

  it('fin de lot : les cinq seuils tenus en Moyen et en Bas', () => {
    for (const nom of ['2026-10-07-memtest-apres-lot1.json', '2026-10-07-memtest-apres-lot1-bas.json']) {
      const r = annexe(nom)
      expect(r.etat).toBe('memtest:fini')
      const crit = checkMemtest(r.etapes, { qualite: r.qualite })
      expect(crit).toHaveLength(5)
      expect([nom, r.qualite, failed(crit)]).toEqual([nom, nom.endsWith('-bas.json') ? 'bas' : 'moyen', []])
    }
  })

  it('référence d\'avant correction : quatre seuils dépassés sur cinq', () => {
    const r = annexe('2026-10-07-memtest-reference.json')
    expect(failed(checkMemtest(r.etapes, { qualite: r.qualite })))
      .toEqual(['partie complète', '10 montages de M6', 'PvP', 'triangles de M6'])
  })
})

// Mesures versionnées du lot 2 (tâche T8, README des annexes, « Lot 2 ») : les cinq seuils du lot 1 restent tenus en
// Moyen et en Bas, et M6, à la vue de départ, garde ses triangles et ses appels de dessin à ±3 % du lot 1 (spec du lot
// 2, §5), dans les deux préréglages. Témoin : la référence d'avant le lot 1 sort des ±3 %.
describe('annexes : mesures versionnées du lot 2', () => {
  const annexe = nom => JSON.parse(readFileSync(resolve(__dirname, '../../docs/superpowers/specs/annexes', nom), 'utf8'))
  const failed = r => r.filter(c => !c.ok).map(c => c.critere)
  const LOTS = [['2026-10-09-memtest-apres-lot2.json', '2026-10-07-memtest-apres-lot1.json', 'moyen'],
    ['2026-10-09-memtest-apres-lot2-bas.json', '2026-10-07-memtest-apres-lot1-bas.json', 'bas']]

  it('fin du lot 2 : les cinq seuils tenus en Moyen et en Bas', () => {
    for (const [nom, , qualite] of LOTS) {
      const r = annexe(nom)
      expect([nom, r.etat, r.qualite]).toEqual([nom, 'memtest:fini', qualite])
      const crit = checkMemtest(r.etapes, { qualite: r.qualite })
      expect(crit).toHaveLength(5)
      expect([nom, failed(crit)]).toEqual([nom, []])
    }
  })

  it('M6 : triangles et appels à ±3 % du lot 1, dans le même préréglage', () => {
    for (const [nom, lot1] of LOTS) {
      expect([nom, failed(compareM6(annexe(nom).etapes, annexe(lot1).etapes))]).toEqual([nom, []])
    }
  })

  it('témoin : la référence d\'avant le lot 1 sort des ±3 % du lot 1, en triangles comme en appels', () => {
    const r = compareM6(annexe('2026-10-07-memtest-reference.json').etapes, annexe('2026-10-07-memtest-apres-lot1.json').etapes)
    expect(failed(r)).toEqual(['triangles de M6', 'appels de M6'])
  })
})

// Mesures versionnées du socle du lot 3 (plan du lot 3a, tâche A9 ; spec du lot 3, §5, risque 9 : les références du
// memtest à republier ; README des annexes, « Lot 3 : socle vérifié »). Les cinq seuils du lot 1 restent tenus en Moyen
// et en Bas ; M6, à la vue de départ, garde ses triangles et ses appels à ±3 % du lot 2 (le commanditaire et la foule y
// changent : casting de A6, spec du lot 3 §2 d, et hasard décalé ; README des annexes, captures) ; le menu de départ
// est celui du lot 2 à l'unité près, et aux retours au menu comme au PvP seuls les programmes changent (shaders des
// modèles dessinés dès M2, gardés pour la session). Les étapes des missions, elles, changent avec leurs visages et
// leurs marqueurs : elles ne sont comparées qu'au README.
describe('annexes : mesures versionnées du socle du lot 3', () => {
  const annexe = nom => JSON.parse(readFileSync(resolve(__dirname, '../../docs/superpowers/specs/annexes', nom), 'utf8'))
  const failed = r => r.filter(c => !c.ok).map(c => c.critere)
  const SOCLE = [['2026-11-24-memtest-socle-lot3.json', '2026-10-09-memtest-apres-lot2.json', 'moyen'],
    ['2026-11-24-memtest-socle-lot3-bas.json', '2026-10-09-memtest-apres-lot2-bas.json', 'bas']]
  const COMPTEURS = ['geometries', 'textures', 'programmes', 'appels', 'triangles']
  const HORS_MISSION = ['menu-campagne', 'menu-m6', 'pvp-1', 'pvp-2', 'pvp-3', 'pvp-4', 'pvp-5', 'menu-final']
  // Écarts des étapes nommées de a à celles de b, sur les compteurs donnés : « étape compteur avant → après » ; une étape
  // absente ou en erreur d'un côté est un écart (jamais un succès par défaut).
  const ecarts = (a, b, etapes, cles) => etapes.flatMap(nom => {
    const x = a.find(e => e.etape === nom), y = b.find(e => e.etape === nom)
    if (!x || !y || x.erreur || y.erreur) return [`${nom} absente`]
    return cles.filter(k => x[k] !== y[k]).map(k => `${nom} ${k} ${y[k]} → ${x[k]}`)
  })

  it('socle : les cinq seuils tenus en Moyen et en Bas, sur l\'arbre commité', () => {
    for (const [nom, , qualite] of SOCLE) {
      const r = annexe(nom)
      expect([nom, r.etat, r.qualite, r.commit]).toEqual([nom, 'memtest:fini', qualite, '153696b'])
      const crit = checkMemtest(r.etapes, { qualite: r.qualite })
      expect(crit).toHaveLength(5)
      expect([nom, failed(crit)]).toEqual([nom, []])
    }
  })

  it('M6 : triangles et appels à ±3 % du lot 2, dans le même préréglage', () => {
    for (const [nom, lot2] of SOCLE) {
      expect([nom, failed(compareM6(annexe(nom).etapes, annexe(lot2).etapes))]).toEqual([nom, []])
    }
  })

  it('le menu de départ du lot 2 à l\'unité près ; retours au menu et PvP : seuls les programmes changent', () => {
    for (const [nom, lot2] of SOCLE) {
      const s = annexe(nom).etapes, l = annexe(lot2).etapes
      expect([nom, ecarts(s, l, ['menu'], COMPTEURS)]).toEqual([nom, []])
      expect([nom, ecarts(s, l, HORS_MISSION, COMPTEURS.filter(k => k !== 'programmes'))]).toEqual([nom, []])
    }
  })

  it('témoins : un autre menu, une arène qui garde une texture, une étape absente sont relevés', () => {
    // La référence d'avant le lot 1 : la rue du menu tirait un hasard libre (416 géométries au lieu de 409).
    expect(ecarts(annexe('2026-10-07-memtest-reference.json').etapes, annexe(SOCLE[0][1]).etapes, ['menu'], COMPTEURS))
      .toContain('menu geometries 409 → 416')
    const socle = annexe(SOCLE[0][0]).etapes, lot2 = annexe(SOCLE[0][1]).etapes
    const garde = socle.map(e => e.etape === 'pvp-3' ? { ...e, textures: e.textures + 1 } : e)
    expect(ecarts(garde, lot2, HORS_MISSION, ['textures'])).toEqual(['pvp-3 textures 357 → 358'])
    expect(ecarts(socle.filter(e => e.etape !== 'menu-m6'), lot2, HORS_MISSION, ['textures'])).toEqual(['menu-m6 absente'])
  })
})

// Mesure de départ du sous-lot 3b (plan du sous-lot 3b, tâche 3b.1 ; spec du lot 3, §2 « 3b », écart 2 ; README des
// annexes, « Lot 3 : sous-lot 3b, mesure de départ »). Prise sur la base de la branche, avant toute carte refaite, elle
// est la référence du menu pour tout le sous-lot (--menu=2026-11-24-memtest-depart-3b.json, et -bas) : son menu est
// celui du lot 2 à l'unité près, et les budgets de 3b y sont tenus, en Moyen et en Bas. Les seuils de checkMemtest n'y
// sont pas rejoués : ils sont ceux du lot 1 le jour de la mesure, et le lot 5 les resserrera (N2).
// Témoin : la référence d'avant le lot 1 (une rue de menu au hasard libre, M6 à 448 appels) y est relevée.
describe('annexes : mesure de départ du sous-lot 3b', () => {
  const annexe = nom => JSON.parse(readFileSync(resolve(__dirname, '../../docs/superpowers/specs/annexes', nom), 'utf8'))
  const failed = r => r.filter(c => !c.ok).map(c => c.critere)
  const DEPART = [['2026-11-24-memtest-depart-3b.json', '2026-10-09-memtest-apres-lot2.json', 'moyen'],
    ['2026-11-24-memtest-depart-3b-bas.json', '2026-10-09-memtest-apres-lot2-bas.json', 'bas']]
  const TABLE_3B = { M1: BUDGETS_MISSIONS.M1, M2: BUDGETS_MISSIONS.M2, M6: BUDGETS_MISSIONS.M6 }

  it('mesure finie, en Moyen et en Bas', () => {
    for (const [nom, , qualite] of DEPART) {
      const r = annexe(nom)
      expect([nom, r.etat, r.qualite]).toEqual([nom, 'memtest:fini', qualite])
    }
  })

  it('le menu du lot 2 à l\'unité près, dans le même préréglage', () => {
    for (const [nom, lot2] of DEPART) {
      const r = compareMenu(annexe(nom).etapes, annexe(lot2).etapes)
      expect(r).toHaveLength(4)
      expect([nom, failed(r)]).toEqual([nom, []])
    }
  })

  it('les trois budgets de 3b tenus avant toute carte refaite', () => {
    for (const [nom, , qualite] of DEPART) {
      const r = checkBudgets(annexe(nom).etapes, { qualite }, TABLE_3B)
      expect(r.map(c => c.critere)).toEqual(['budget de M1', 'budget de M2', 'budget de M6'])
      expect([nom, failed(r)]).toEqual([nom, []])
    }
  })

  it('témoin : la référence d\'avant le lot 1, comparée à la mesure de départ, est relevée (menu et budget de M6)', () => {
    const avant = annexe('2026-10-07-memtest-reference.json').etapes
    const r = compareMenu(avant, annexe(DEPART[0][0]).etapes)
    expect(failed(r)).toEqual(['menu figé (menu)', 'menu figé (menu-campagne)', 'menu figé (menu-m6)', 'menu figé (menu-final)'])
    expect(r[0].detail).toBe('geometries 416 contre 409, appels 549 contre 540, triangles 10944 contre 10506')
    const budgets = checkBudgets(avant, { qualite: 'moyen' }, TABLE_3B)
    expect(failed(budgets)).toEqual(['budget de M6'])
    expect(budgets[2].detail).toBe('448 appels (330 au plus)')
  })
})

// Mesures versionnées du sous-lot 3b (plan du sous-lot 3b, tâche 3b.16 ; spec du lot 3, §2 « 3b », critères de fin ;
// README des annexes, « Lot 3 : sous-lot 3b »). Prises sur la branche lot3-proches au bout du sous-lot, M1, M2 et M6
// refaites : les cinq seuils de checkMemtest et les trois seuils des niveaux de détail du lot 5 (N2) tenus en Moyen et en
// Bas, les trois budgets de 3b tenus (table réduite aux missions de 3b : celles que 3c et 3d ajouteront n'ont pas
// d'étape dans cette annexe), et le menu identique à la mesure de départ du sous-lot (compareMenu).
// Témoin : une copie de l'annexe d'après dont M1 vaut 651 appels sort rouge sur « budget de M1 ».
describe('annexes : mesures versionnées du sous-lot 3b', () => {
  const annexe = nom => JSON.parse(readFileSync(resolve(__dirname, '../../docs/superpowers/specs/annexes', nom), 'utf8'))
  const failed = r => r.filter(c => !c.ok).map(c => c.critere)
  const APRES = [['2026-12-21-memtest-apres-3b.json', '2026-11-24-memtest-depart-3b.json', 'moyen'],
    ['2026-12-21-memtest-apres-3b-bas.json', '2026-11-24-memtest-depart-3b-bas.json', 'bas']]
  const TABLE_3B = { M1: BUDGETS_MISSIONS.M1, M2: BUDGETS_MISSIONS.M2, M6: BUDGETS_MISSIONS.M6 }

  it('mesure finie ; les cinq seuils du lot 1 et ceux des niveaux de détail tenus, en Moyen et en Bas', () => {
    for (const [nom, , qualite] of APRES) {
      const r = annexe(nom)
      expect([nom, r.etat, r.qualite]).toEqual([nom, 'memtest:fini', qualite])
      const crit = checkMemtest(r.etapes, { qualite })
      expect(crit).toHaveLength(5)
      expect([nom, failed(crit)]).toEqual([nom, []])
      expect([nom, failed(checkNiveaux(r.etapes, { qualite }))]).toEqual([nom, []])
    }
  })

  it('les trois budgets de 3b tenus, M1, M2 et M6 refaites', () => {
    for (const [nom, , qualite] of APRES) {
      const r = checkBudgets(annexe(nom).etapes, { qualite }, TABLE_3B)
      expect(r.map(c => c.critere)).toEqual(['budget de M1', 'budget de M2', 'budget de M6'])
      expect([nom, failed(r)]).toEqual([nom, []])
    }
  })

  it('le menu de la mesure de départ du sous-lot à l\'unité près, dans le même préréglage', () => {
    for (const [nom, depart] of APRES) {
      const r = compareMenu(annexe(nom).etapes, annexe(depart).etapes)
      expect(r).toHaveLength(4)
      expect([nom, failed(r)]).toEqual([nom, []])
    }
  })

  it('témoin : M1 à 651 appels dans une copie de l\'annexe d\'après sort rouge sur le budget de M1', () => {
    const copie = annexe(APRES[0][0]).etapes.map(e => e.etape === 'M1' ? { ...e, appels: 651 } : e)
    const r = checkBudgets(copie, { qualite: 'moyen' }, TABLE_3B)
    expect(failed(r)).toEqual(['budget de M1'])
    expect(r[0].detail).toBe('651 appels (650 au plus)')
  })

  // Tas JS (tasMo, relevé après un ramasse-miettes forcé ; indicatif, hors des critères du §6). Seconde relecture de
  // 3b.16 : plat au départ de 3b (M6-1 49, M6-10 50, menu-final 47), il monte à la fin de 3b de 2,9 Mo par relance de
  // M6 et de 6,5 Mo par arène PvP (menu-final 103 Mo). Origine : lot 5 N1 (cdb96bd, deux niveaux de détail par
  // personnage), entrée avec main 2e1edcb, pas 3b. La correction revient au chantier du lot 5. La garde affirme la
  // fuite connue sur chaque annexe d'après (Moyen et Bas) : elle lit des annexes datées et figées, pas le code ; elle
  // sortira rouge quand une annexe d'après 3b remesurée après la correction du lot 5 sera plate (par exemple à la fusion
  // de main, critères de fin), et il faudra alors la retourner en « tas plat ». Elle ne surveille pas le code lui-même :
  // le memtest du lot 5 doit garder sa propre garde du tas. La mesure de départ, plate, est tenue à côté.
  // Une étape absente ou un tasMo manquant donne NaN, que Number.isFinite rejette par une assertion (pas une TypeError).
  const tas = (etapes, nom) => etapes.find(e => e.etape === nom)?.tasMo
  const penteTas = etapes => ({
    parRelanceM6: (tas(etapes, 'M6-10') - tas(etapes, 'M6-1')) / 9,
    parArene: (tas(etapes, 'pvp-5') - tas(etapes, 'pvp-1')) / 4,
    menuFinalContreM1: tas(etapes, 'menu-final') - tas(etapes, 'M1'),
  })
  const tasPlat = p => p.parRelanceM6 <= 0.5 && p.parArene <= 0.5 && p.menuFinalContreM1 <= 5
  const pentesFinies = p => Object.values(p).every(Number.isFinite)
  const attendFuite = (nom, etapes) => {
    const p = penteTas(etapes)
    expect([nom, p, pentesFinies(p)]).toEqual([nom, p, true])
    expect([nom, p, tasPlat(p)]).toEqual([nom, p, false])
  }
  // Vrai quand une assertion échoue ; toute autre erreur remonte telle quelle (règle de la relecture de 3b.14).
  const rouge = f => {
    try { f() } catch (e) { if (e?.name === 'AssertionError') return true; throw e }
    return false
  }

  it('tas JS plat au départ de 3b (Moyen et Bas) : au plus 0,5 Mo par relance et par arène, 5 Mo au menu final', () => {
    for (const [, depart] of APRES) {
      const p = penteTas(annexe(depart).etapes)
      expect([depart, p, pentesFinies(p), tasPlat(p)]).toEqual([depart, p, true, true])
    }
  })

  it('tas JS à la fin de 3b (Moyen et Bas) : fuite connue du lot 5 N1, affirmée sur chaque annexe d\'après', () => {
    for (const [nom] of APRES) attendFuite(nom, annexe(nom).etapes)
  })

  it('témoin : une copie de l\'annexe d\'après au tas aplati sort rouge sur la garde de la fuite', () => {
    const plate = annexe(APRES[1][0]).etapes.map(e => ({ ...e, tasMo: 50 }))
    expect(rouge(() => attendFuite(APRES[1][0], plate))).toBe(true)
  })

  it('témoin : une copie sans tasMo, ou sans une étape, sort rouge par une assertion, pas par une erreur', () => {
    const sansTas = annexe(APRES[0][0]).etapes.map(({ tasMo, ...e }) => e)
    expect(rouge(() => attendFuite(APRES[0][0], sansTas))).toBe(true)
    const sansEtape = annexe(APRES[0][0]).etapes.filter(e => e.etape !== 'pvp-5')
    expect(rouge(() => attendFuite(APRES[0][0], sansEtape))).toBe(true)
  })
})
