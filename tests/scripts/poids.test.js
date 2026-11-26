// @vitest-environment node
import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, realpathSync } from 'node:fs'
import { join, dirname, resolve, relative } from 'node:path'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'
import { sommePoids, choisirMorceaux, SEUIL, fichiersCinematiques, construireEnMemoire, demarrage, checkPoids, mesurer,
  budgetsTenus, budgetsVises, commitDe, lireArguments, main, USAGE } from '../../scripts/poids.mjs'
import { BUDGETS, PLAFONDS_TENUS, CATEGORIES, INTERDITS_VISES, INTERDITS_AU_DEMARRAGE } from '../../scripts/budgets.mjs'
import { SCENES } from '../../scripts/port-maquette.mjs'

// Budget de la spec des cinématiques (§8) : images de public/briefing/img plus morceaux des scènes (et de l'enquête
// selon la décision D1 des cinématiques v2) au plus 1 500 000 octets. Partie pure de scripts/poids.mjs, reprise par
// la tâche E0 du lot 5 : options (--check, --avec-enquete) et seuil gelés.
// Environnement node (pas jsdom) : les tests de la tâche E0 (plus bas) lancent le vrai build de Vite.

const IDS = Object.keys(SCENES)
// Noms d'un vrai build (vite 8.1, 28 octobre 2026, main 3cd328d) : [nom]-[empreinte de 8 caractères].js
const BUILD = ['index-BeKb6yH0.js', 'm1-Cr_wHj27.js', 'm2-By00QjWS.js', 'm3-CrX0SG_o.js', 'm4-b7wmN0JH.js', 'm5-kzM9nynY.js',
  'm6-Z3srbubh.js', 'epilogue-UyIUbI2i.js', 'prologue-a-B3JsXEnr.js', 'prologue-b-CwhPBXrR.js', 'investigation-CrEHPsYC.js']
const SCENES_DU_BUILD = ['m1-Cr_wHj27.js', 'm2-By00QjWS.js', 'm3-CrX0SG_o.js', 'm4-b7wmN0JH.js', 'm5-kzM9nynY.js', 'm6-Z3srbubh.js',
  'epilogue-UyIUbI2i.js', 'prologue-a-B3JsXEnr.js', 'prologue-b-CwhPBXrR.js']

describe('sommePoids', () => {
  it('additionne les fichiers, en tout et par groupe, et donne la marge sous le seuil', () => {
    const r = sommePoids([
      { nom: 'public/briefing/img/a.webp', octets: 1000, groupe: 'images' },
      { nom: 'dist/assets/m1-Cr_wHj27.js', octets: 200, groupe: 'scenes' },
      { nom: 'public/briefing/img/b.jpg', octets: 30, groupe: 'images' },
      { nom: 'dist/assets/investigation-CrEHPsYC.js', octets: 7, groupe: 'enquete' },
    ], { seuil: 2000 })
    expect(r).toEqual({ total: 1237, seuil: 2000, marge: 763, ok: true, parGroupe: { images: 1030, scenes: 200, enquete: 7 } })
  })

  it('le seuil est permis ; un octet de plus est un échec', () => {
    const fichiers = dernier => [{ nom: 'a', octets: 1000000, groupe: 'images' }, { nom: 'b', octets: dernier, groupe: 'scenes' }]
    expect(sommePoids(fichiers(500000), { seuil: 1500000 })).toMatchObject({ total: 1500000, marge: 0, ok: true })
    expect(sommePoids(fichiers(500001), { seuil: 1500000 })).toMatchObject({ total: 1500001, marge: -1, ok: false })
  })

  it('seuil par défaut : 1 500 000 octets (spec des cinématiques §8)', () => {
    expect(SEUIL).toBe(1500000)
    expect(sommePoids([{ nom: 'a', octets: 1500000, groupe: 'images' }]).ok).toBe(true)
    expect(sommePoids([{ nom: 'a', octets: 1500001, groupe: 'images' }])).toMatchObject({ seuil: 1500000, ok: false })
  })
})

describe('choisirMorceaux', () => {
  it('garde le morceau de chaque scène, ni l\'enquête ni le reste du jeu', () => {
    expect(choisirMorceaux(BUILD, { ids: IDS })).toEqual(SCENES_DU_BUILD.map(nom => ({ nom, groupe: 'scenes' })))
  })

  it('ajoute le morceau de l\'enquête avec avecEnquete', () => {
    expect(choisirMorceaux(BUILD, { ids: IDS, avecEnquete: true })).toEqual([
      ...SCENES_DU_BUILD.map(nom => ({ nom, groupe: 'scenes' })), { nom: 'investigation-CrEHPsYC.js', groupe: 'enquete' },
    ])
  })

  it('compte la feuille de style qu\'un morceau aurait à son nom', () => {
    const avecCss = [...BUILD, 'investigation-Df8_k2Pq.css']
    expect(choisirMorceaux(avecCss, { ids: IDS, avecEnquete: true }).filter(f => f.groupe === 'enquete')).toEqual([
      { nom: 'investigation-CrEHPsYC.js', groupe: 'enquete' }, { nom: 'investigation-Df8_k2Pq.css', groupe: 'enquete' },
    ])
  })

  // Une carte du lot 3 (src/maps/m1-rue.js) chargée à la demande donnerait un morceau m1-rue-<empreinte>.js.
  it('ne prend pas pour une scène un morceau dont le nom la prolonge', () => {
    const voisins = [...BUILD, 'm1-rue-Dx3kP9aQ.js', 'prologue-a-bis-0aZ_9-Yx.js', 'prologue-Q1w2E3r4.js']
    expect(choisirMorceaux(voisins, { ids: IDS })).toEqual(SCENES_DU_BUILD.map(nom => ({ nom, groupe: 'scenes' })))
  })

  it('échoue, en nommant la scène, si son morceau manque ou se trouve en double (jamais une somme fausse en silence)', () => {
    expect(() => choisirMorceaux(BUILD.filter(n => n !== 'm3-CrX0SG_o.js'), { ids: IDS })).toThrow(/m3/)
    expect(() => choisirMorceaux([...BUILD, 'm3-AAAAAAAA.js'], { ids: IDS })).toThrow(/m3/)
    expect(() => choisirMorceaux(BUILD.filter(n => !n.startsWith('investigation-')), { ids: IDS, avecEnquete: true })).toThrow(/investigation/)
    expect(() => choisirMorceaux(BUILD.filter(n => !n.startsWith('investigation-')), { ids: IDS })).not.toThrow()
  })
})

// ---------------------------------------------------------------------------------------------------------------
// Tâche E0 du lot 5 (spec docs/superpowers/specs/2026-10-28-lot5-poids-design.md §3.1, §5, §7) : build de Vite en
// mémoire, JS de démarrage (l'entrée et la fermeture de ses imports statiques), modules interdits au démarrage,
// budgets de scripts/budgets.mjs, annexe. Les cibles (BUDGETS, INTERDITS_VISES) ne bloquent --check qu'une fois tenues
// (PLAFONDS_TENUS, INTERDITS_AU_DEMARRAGE, durcis tâche par tâche) ; --rapport imprime l'écart à la cible.

const RACINE = resolve(__dirname, '..', '..')
const temporaires = []
afterAll(() => { for (const d of temporaires) rmSync(d, { recursive: true, force: true }) })
// Dossier jetable, chemin long (Vite rend des chemins réels : un nom court 8.3 de %TEMP% fausserait les relatifs).
function dossierTemporaire() {
  const d = realpathSync.native(mkdtempSync(join(tmpdir(), 'poids-')))
  temporaires.push(d)
  return d
}
function ecrire(racine, chemin, texte) {
  mkdirSync(dirname(join(racine, chemin)), { recursive: true })
  writeFileSync(join(racine, chemin), texte)
}
const MO = (nom, octets, champs = {}) => ({ nom, octets, entree: false, importsStatiques: [], importsDynamiques: [], modules: [], ...champs })

describe('scripts/budgets.mjs', () => {
  it('budgets de la spec du lot 5 (§5, §3.1) ; le seuil des cinématiques est celui de C0 ; le bar à 170 000 o (décision 15 du bar)', () => {
    expect(BUDGETS).toEqual({
      demarrage: 700000, morceaux: { scene: 100000, enquete: 110000, bar: 170000, autre: 140000 },
      modeles: 6500000, parModele: 1100000, clips: 700000, briefing: 1500000, audio: 0,
    })
    expect(SEUIL).toBe(1500000)
    expect(BUDGETS.briefing).toBe(SEUIL)
  })

  it('modules interdits visés : la liste de la spec (§3.1), plus la kill-cam du lot 4 (§3.6, ligne 8) et le panneau de performances (§3.6, ligne 6)', () => {
    expect(INTERDITS_VISES.map(i => i.nom)).toEqual(['src/pvp*', 'src/pvp/', 'src/briefing/', 'src/prologue/', 'src/bar/',
      'src/maps/m[1-6]', 'src/campaign/missions/m[1-6]', 'src/killcam/', 'src/gfx/stats.js', 'three/examples/jsm/loaders/GLTFLoader',
      'SkeletonUtils', 'BufferGeometryUtils', 'meshopt_decoder', '?raw'])
  })

  // Chemins des modules tels que les rend construireEnMemoire : depuis la racine mesurée, « / » partout, requête
  // gardée (?raw) ; node_modules hors de la racine (extraction de git archive dans la copie) commence par « ../ ».
  it('chaque motif prend les modules qu\'il vise et laisse leurs voisins', () => {
    const cas = {
      'src/pvp*': [['src/pvp.js', 'src/pvpMap.js', 'src/pvpIntro.js', 'src/pvpMath.js'], ['src/pvp/menu.js', 'src/campaign/pvp.js', 'src/npc.js']],
      'src/pvp/': [['src/pvp/menu.js', 'src/pvp/arene/sol.js'], ['src/pvp.js', 'src/pvpMap.js']],
      'src/briefing/': [['src/briefing/kit.js', 'src/briefing/kit.css?raw', 'src/briefing/scenes/m1.js'], ['src/briefingX.js', 'tests/briefing/kit.js']],
      // stop.js : la fin de l'enquête vue du jeu (plan du lot 3a, A3), qui rend le profil de caméra même quand le module
      // de l'enquête n'est jamais arrivé ; elle reste au démarrage (plan du lot 5, tâche J2)
      'src/prologue/': [['src/prologue/ambience.js', 'src/prologue/enquete.css?raw', 'src/prologue/investigation.js', 'src/prologue/stop.json'],
        ['src/prologues.js', 'src/sons/pluie.js', 'src/prologue/stop.js']],
      'src/bar/': [['src/bar/index.js'], ['src/barre.js', 'src/campaign/bar.js']],
      'src/maps/m[1-6]': [['src/maps/m1-rue.js', 'src/maps/m6-fete.js'], ['src/maps/menu.js', 'src/maps/prims.js', 'src/maps/index.js', 'src/maps/m7.js', 'src/maps.js']],
      'src/campaign/missions/m[1-6]': [['src/campaign/missions/m1.js', 'src/campaign/missions/m6.js'], ['src/campaign/missions/index.js', 'src/campaign/modeles.js']],
      'src/killcam/': [['src/killcam/index.js'], ['src/killcamera.js', 'src/briefing/scenes/killcam.js']],
      // le panneau seul : ses calculs purs (src/gfx/statsCalcul.js) restent au démarrage, lus par la résolution dynamique
      'src/gfx/stats.js': [['src/gfx/stats.js'], ['src/gfx/statsCalcul.js', 'src/gfx/quality.js', 'src/stats.js', 'tests/gfx/stats.js']],
      'three/examples/jsm/loaders/GLTFLoader': [['node_modules/three/examples/jsm/loaders/GLTFLoader.js', '../node_modules/three/examples/jsm/loaders/GLTFLoader.js'],
        ['node_modules/three/build/three.module.js', 'node_modules/three/examples/jsm/loaders/OBJLoader.js']],
      'SkeletonUtils': [['node_modules/three/examples/jsm/utils/SkeletonUtils.js'], ['node_modules/three/examples/jsm/utils/BufferGeometryUtils.js']],
      'BufferGeometryUtils': [['node_modules/three/examples/jsm/utils/BufferGeometryUtils.js'], ['node_modules/three/examples/jsm/utils/SkeletonUtils.js']],
      'meshopt_decoder': [['node_modules/three/examples/jsm/libs/meshopt_decoder.module.js'], ['node_modules/three/examples/jsm/libs/draco/draco_decoder.js']],
      '?raw': [['src/briefing/kit.css?raw', 'src/prologue/enquete.css?raw', 'src/a.txt?inline&raw'], ['src/raw.js', 'src/briefing/kit.css?inline', 'src/brut.css?rawx']],
    }
    expect(Object.keys(cas)).toEqual(INTERDITS_VISES.map(i => i.nom))
    for (const { nom, motif } of INTERDITS_VISES) {
      const [pris, laisses] = cas[nom]
      for (const m of pris) expect(motif.test(m), `${nom} doit prendre ${m}`).toBe(true)
      for (const m of laisses) expect(motif.test(m), `${nom} doit laisser ${m}`).toBe(false)
    }
  })

  it('les listes tenues ne nomment que des cibles : INTERDITS_AU_DEMARRAGE dans INTERDITS_VISES, PLAFONDS_TENUS dans BUDGETS', () => {
    const noms = INTERDITS_VISES.map(i => i.nom)
    for (const n of INTERDITS_AU_DEMARRAGE) expect(noms, n).toContain(n)
    for (const k of PLAFONDS_TENUS) expect(Object.keys(BUDGETS), k).toContain(k)
    expect(PLAFONDS_TENUS, 'le seuil des cinématiques bloquait déjà --check (C0)').toContain('briefing')
  })

  it('catégorie d\'un morceau à la demande : scène, enquête, bar, sinon autre', () => {
    const cat = m => (CATEGORIES.find(c => c.motif.test(m)) || { categorie: 'autre' }).categorie
    expect(cat('src/briefing/scenes/m1.js')).toBe('scene')
    expect(cat('src/briefing/scenes/prologue-a.js')).toBe('scene')
    expect(cat('src/prologue/investigation.js')).toBe('enquete')
    expect(cat('src/prologue/enquete.css?raw')).toBe('autre')
    expect(cat('src/bar/salle.js')).toBe('bar')
    expect(cat('src/pvp.js')).toBe('autre')
  })
})

describe('demarrage', () => {
  const entree = MO('assets/index-A.js', 700000, { entree: true, importsStatiques: ['assets/Ray-B.js'], importsDynamiques: ['assets/m1-C.js'], modules: ['src/main.js'] })
  const ray = MO('assets/Ray-B.js', 103000, { modules: ['node_modules/three/src/math/Ray.js'] })
  const m1 = MO('assets/m1-C.js', 8000, { importsStatiques: ['assets/index-A.js'], modules: ['src/briefing/scenes/m1.js'] })

  it('compte l\'entrée et le morceau qu\'elle importe statiquement (un faux « Ray » de 103 kB), pas ceux chargés à la demande', () => {
    expect(demarrage([m1, entree, ray])).toEqual({
      octets: 803000, morceaux: ['assets/index-A.js', 'assets/Ray-B.js'], modules: ['src/main.js', 'node_modules/three/src/math/Ray.js'],
    })
  })

  it('suit les imports statiques de proche en proche, chaque morceau une fois, cycles compris', () => {
    const a = MO('a.js', 10, { entree: true, importsStatiques: ['b.js'], modules: ['src/a.js'] })
    const b = MO('b.js', 20, { importsStatiques: ['c.js', 'a.js'], modules: ['src/b.js'] })
    const c = MO('c.js', 30, { importsStatiques: ['b.js'], importsDynamiques: ['d.js'], modules: ['src/c.js'] })
    const d = MO('d.js', 40, { importsStatiques: ['a.js'], modules: ['src/d.js'] })
    expect(demarrage([d, c, b, a])).toEqual({ octets: 60, morceaux: ['a.js', 'b.js', 'c.js'], modules: ['src/a.js', 'src/b.js', 'src/c.js'] })
  })

  it('refuse, en le disant, un build sans entrée, à deux entrées, ou un import statique introuvable (jamais une somme fausse en silence)', () => {
    expect(() => demarrage([ray, m1])).toThrow(/aucune entrée/)
    expect(() => demarrage([entree, ray, { ...m1, entree: true }])).toThrow(/2 entrées/)
    expect(() => demarrage([entree, m1])).toThrow(/assets\/Ray-B\.js/)
  })
})

// Rapport fabriqué, de la forme que rend mesurer.
function rapportFactice({ morceaux, modeles = [], audio = [], cinematiques = 1000 } = {}) {
  morceaux ||= [MO('assets/index-A.js', 600000, { entree: true, modules: ['src/main.js'] })]
  const somme = fs => fs.reduce((s, f) => s + f.octets, 0)
  return {
    demarrage: demarrage(morceaux), morceaux,
    modeles: { total: somme(modeles), fichiers: modeles }, audio: { total: somme(audio), fichiers: audio },
    cinematiques: { total: cinematiques, seuil: 1500000, marge: 1500000 - cinematiques, ok: cinematiques <= 1500000,
      parGroupe: { images: cinematiques }, avecEnquete: true, fichiers: [] },
  }
}

describe('checkPoids', () => {
  it('démarrage : le plafond est permis ; au-delà, il sort, imports statiques compris (816 532 o, ou 700 000 + 103 000)', () => {
    const seul = [MO('assets/index-A.js', 700000, { entree: true })]
    expect(checkPoids(rapportFactice({ morceaux: seul }), { demarrage: 700000 })).toEqual({ ok: true, depassements: [] })
    expect(checkPoids(rapportFactice({ morceaux: [MO('assets/index-A.js', 816532, { entree: true })] }), { demarrage: 700000 })).toEqual({
      ok: false, depassements: [{ critere: 'demarrage', valeur: 816532, plafond: 700000, detail: 'assets/index-A.js' }],
    })
    const avecRay = [MO('assets/index-A.js', 700000, { entree: true, importsStatiques: ['assets/Ray-B.js'] }), MO('assets/Ray-B.js', 103000)]
    expect(checkPoids(rapportFactice({ morceaux: avecRay }), { demarrage: 700000 }).depassements).toEqual([
      { critere: 'demarrage', valeur: 803000, plafond: 700000, detail: 'assets/index-A.js, assets/Ray-B.js' },
    ])
  })

  it('un module interdit au démarrage sort, avec le motif et le morceau qui le porte ; à la demande, il ne compte pas', () => {
    const morceaux = [
      MO('assets/index-A.js', 600000, { entree: true, importsStatiques: ['assets/pvp-B.js'], importsDynamiques: ['assets/m1-C.js'],
        modules: ['src/main.js', 'src/briefing/kit.css?raw', 'node_modules/three/examples/jsm/loaders/GLTFLoader.js'] }),
      MO('assets/pvp-B.js', 30000, { modules: ['src/pvp.js'] }),
      MO('assets/m1-C.js', 8000, { modules: ['src/briefing/scenes/m1.js', 'src/campaign/missions/m1.js'] }),
    ]
    expect(checkPoids(rapportFactice({ morceaux }), { interdits: INTERDITS_VISES })).toEqual({ ok: false, depassements: [
      { critere: 'interdit', valeur: 'src/pvp.js', plafond: 'src/pvp*', detail: 'assets/pvp-B.js' },
      { critere: 'interdit', valeur: 'src/briefing/kit.css?raw', plafond: 'src/briefing/', detail: 'assets/index-A.js' },
      { critere: 'interdit', valeur: 'node_modules/three/examples/jsm/loaders/GLTFLoader.js', plafond: 'three/examples/jsm/loaders/GLTFLoader', detail: 'assets/index-A.js' },
      { critere: 'interdit', valeur: 'src/briefing/kit.css?raw', plafond: '?raw', detail: 'assets/index-A.js' },
    ] })
    expect(checkPoids(rapportFactice({ morceaux }), { interdits: INTERDITS_VISES.filter(i => i.nom === 'src/campaign/missions/m[1-6]') }).ok).toBe(true)
    expect(checkPoids(rapportFactice({ morceaux }), { interdits: [] }).ok).toBe(true)
  })

  it('cinématiques : le seuil est permis, un octet de plus est un échec', () => {
    expect(checkPoids(rapportFactice({ cinematiques: 1500000 }), { briefing: 1500000 }).ok).toBe(true)
    expect(checkPoids(rapportFactice({ cinematiques: 1500001 }), { briefing: 1500000 })).toEqual({
      ok: false, depassements: [{ critere: 'briefing', valeur: 1500001, plafond: 1500000, detail: 'cinématiques avec l\'enquête' }],
    })
  })

  it('chaque morceau à la demande sous le plafond de sa catégorie ; ceux du démarrage comptent dans le démarrage', () => {
    const morceaux = [
      MO('assets/index-A.js', 600000, { entree: true, importsStatiques: ['assets/gros-B.js'], modules: ['src/main.js'] }),
      MO('assets/gros-B.js', 200000, { modules: ['src/gros.js'] }),
      MO('assets/m3-C.js', 100001, { modules: ['src/briefing/scenes/m3.js'] }),
      MO('assets/m4-D.js', 100000, { modules: ['src/briefing/scenes/m4.js'] }),
      MO('assets/investigation-E.js', 110000, { modules: ['src/prologue/investigation.js', 'src/prologue/enquete.css?raw'] }),
      MO('assets/salle-F.js', 170001, { modules: ['src/bar/salle.js'] }),
      MO('assets/pvp-G.js', 140001, { modules: ['src/pvp.js'] }),
    ]
    expect(checkPoids(rapportFactice({ morceaux }), { morceaux: BUDGETS.morceaux }).depassements).toEqual([
      { critere: 'morceaux.scene', valeur: 100001, plafond: 100000, detail: 'assets/m3-C.js' },
      { critere: 'morceaux.bar', valeur: 170001, plafond: 170000, detail: 'assets/salle-F.js' },
      { critere: 'morceaux.autre', valeur: 140001, plafond: 140000, detail: 'assets/pvp-G.js' },
    ])
    // le morceau du bar mesuré à sa décision 15 (162 066 o, 25 novembre 2026) tient son plafond (témoin : 120 000 o)
    const bar = morceaux.map(m => m.nom === 'assets/salle-F.js' ? { ...m, octets: 162066 } : m)
    expect(checkPoids(rapportFactice({ morceaux: bar }), { morceaux: BUDGETS.morceaux }).depassements.map(d => d.critere))
      .toEqual(['morceaux.scene', 'morceaux.autre'])
    const enquete = morceaux.map(m => m.nom === 'assets/investigation-E.js' ? { ...m, octets: 110001 } : m)
    expect(checkPoids(rapportFactice({ morceaux: enquete }), { morceaux: BUDGETS.morceaux }).depassements).toContainEqual(
      { critere: 'morceaux.enquete', valeur: 110001, plafond: 110000, detail: 'assets/investigation-E.js' })
  })

  it('modèles : le total, chaque GLB de public/models, les clips communs de public/models/animations', () => {
    const modeles = [
      { nom: 'public/models/README.txt', octets: 100 },
      { nom: 'public/models/a.glb', octets: 1100000 },
      { nom: 'public/models/animations/clips_mixamo.glb', octets: 700001 },
      { nom: 'public/models/b.glb', octets: 1100001 },
      { nom: 'public/models/modeles.json', octets: 2000000 },
    ]
    const r = rapportFactice({ modeles })
    expect(checkPoids(r, { parModele: 1100000 }).depassements).toEqual([{ critere: 'parModele', valeur: 1100001, plafond: 1100000, detail: 'public/models/b.glb' }])
    expect(checkPoids(r, { clips: 700000 }).depassements).toEqual([{ critere: 'clips', valeur: 700001, plafond: 700000, detail: 'public/models/animations/' }])
    expect(checkPoids(r, { modeles: 4900102 }).ok).toBe(true)
    expect(checkPoids(r, { modeles: 4900101 }).depassements).toEqual([{ critere: 'modeles', valeur: 4900102, plafond: 4900101, detail: 'public/models/' }])
  })

  it('aucun fichier audio livré (les bips restent)', () => {
    expect(checkPoids(rapportFactice(), { audio: 0 }).ok).toBe(true)
    expect(checkPoids(rapportFactice({ audio: [{ nom: 'public/sons/voix.mp3', octets: 5000 }] }), { audio: 0 }).depassements).toEqual([
      { critere: 'audio', valeur: 5000, plafond: 0, detail: 'public/sons/voix.mp3' },
    ])
  })

  it('seuls les budgets donnés comptent', () => {
    const tout = rapportFactice({
      morceaux: [MO('assets/index-A.js', 900000, { entree: true, modules: ['src/pvp.js'] }), MO('assets/m1-B.js', 900000, { modules: ['src/briefing/scenes/m1.js'] })],
      modeles: [{ nom: 'public/models/a.glb', octets: 9e6 }], audio: [{ nom: 'public/a.ogg', octets: 1 }], cinematiques: 9e6,
    })
    expect(checkPoids(tout, {})).toEqual({ ok: true, depassements: [] })
    expect(checkPoids(tout, budgetsVises()).depassements.map(d => d.critere)).toEqual(
      ['demarrage', 'interdit', 'morceaux.scene', 'modeles', 'parModele', 'briefing', 'audio'])
  })
})

describe('budgets du check et de la cible', () => {
  it('budgetsTenus : les plafonds de PLAFONDS_TENUS et les motifs de INTERDITS_AU_DEMARRAGE, rien d\'autre', () => {
    const t = budgetsTenus()
    expect(Object.keys(t).sort()).toEqual([...PLAFONDS_TENUS, 'interdits'].sort())
    for (const k of PLAFONDS_TENUS) expect(t[k]).toEqual(BUDGETS[k])
    expect(t.interdits.map(i => i.nom).sort()).toEqual([...INTERDITS_AU_DEMARRAGE].sort())
    const durci = budgetsTenus({ plafonds: ['briefing', 'demarrage'], interdits: ['?raw', 'src/pvp*'] })
    expect(durci).toEqual({ briefing: 1500000, demarrage: 700000, interdits: INTERDITS_VISES.filter(i => i.nom === '?raw' || i.nom === 'src/pvp*') })
  })

  it('budgetsTenus refuse un nom qui n\'est pas une cible (une faute de frappe ne tiendrait rien)', () => {
    expect(() => budgetsTenus({ plafonds: ['briefing'], interdits: ['src/pvp'] })).toThrow(/src\/pvp/)
    expect(() => budgetsTenus({ plafonds: ['demarage'], interdits: [] })).toThrow(/demarage/)
  })

  it('budgetsVises : tous les budgets et tous les motifs de la cible', () => {
    expect(budgetsVises()).toEqual({ ...BUDGETS, interdits: INTERDITS_VISES })
  })
})

describe('fichiersCinematiques', () => {
  it('lit les morceaux des scènes dans le build en mémoire, pas dans un dist/ périmé ; images de public/briefing/img', () => {
    const racine = dossierTemporaire()
    ecrire(racine, 'public/briefing/img/a.webp', 'x'.repeat(1000))
    ecrire(racine, 'public/briefing/img/b.jpg', 'y'.repeat(30))
    for (const n of BUILD) ecrire(racine, `dist/assets/${n}`, 'périmé')
    const sortie = [{ nom: 'index.html', octets: 5 }, ...BUILD.map((n, i) => ({ nom: `assets/${n}`, octets: 100 + i }))]
    expect(fichiersCinematiques(racine, { sortie, avecEnquete: true })).toEqual([
      { nom: 'public/briefing/img/a.webp', octets: 1000, groupe: 'images' },
      { nom: 'public/briefing/img/b.jpg', octets: 30, groupe: 'images' },
      ...SCENES_DU_BUILD.map(n => ({ nom: `dist/assets/${n}`, octets: 100 + BUILD.indexOf(n), groupe: 'scenes' })),
      { nom: 'dist/assets/investigation-CrEHPsYC.js', octets: 100 + BUILD.indexOf('investigation-CrEHPsYC.js'), groupe: 'enquete' },
    ])
  })
})

// Projet Vite minuscule : une entrée qui importe a.js et commun.js (rangé dans son propre morceau par la config),
// b.js à la demande, dev.js seulement en développement.
function projetFactice() {
  const racine = dossierTemporaire()
  ecrire(racine, 'index.html', '<!doctype html><meta charset="utf-8"><title>é</title><script type="module" src="./src/main.js"></script>\n')
  ecrire(racine, 'src/main.js', "import { a } from './a.js'\nimport { c } from './commun.js'\nconsole.log(a, c)\n"
    + "import('./b.js').then(m => console.log(m.b))\nif (import.meta.env.DEV) import('./dev.js').then(m => console.log(m.d))\n")
  ecrire(racine, 'src/a.js', "export const a = 'module a ' + Date.now()\n")
  ecrire(racine, 'src/commun.js', "export const c = 'commun ' + Math.random()\n")
  ecrire(racine, 'src/b.js', `import { c } from './commun.js'\nexport const b = '${'é'.repeat(1000)}' + c\n`)
  ecrire(racine, 'src/dev.js', "export const d = 'développement ' + Date.now()\n")
  ecrire(racine, 'vite.config.js', "export default { build: { rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'commun', test: /commun/ }] } } } } }\n")
  return racine
}

describe('construireEnMemoire (vrai Vite, projet factice)', () => {
  let racine, build, nodeEnvApres
  const nodeEnvAvant = process.env.NODE_ENV
  beforeAll(async () => {
    racine = projetFactice()
    process.env.NODE_ENV = 'development'   // le pire cas : une console de développement (vitest pose « test »)
    try { build = await construireEnMemoire({ racine }) } finally { nodeEnvApres = process.env.NODE_ENV; process.env.NODE_ENV = nodeEnvAvant }
  }, 120000)
  const morceauDe = module => build.morceaux.find(m => m.modules.includes(module))

  it('rend chaque morceau : nom, octets, entrée, imports statiques et à la demande, modules depuis la racine', () => {
    const entree = morceauDe('src/main.js'), commun = morceauDe('src/commun.js'), b = morceauDe('src/b.js')
    expect(build.morceaux.filter(m => m.entree)).toEqual([entree])
    expect(entree.modules).toEqual(expect.arrayContaining(['src/main.js', 'src/a.js', 'index.html']))
    expect(commun.nom).toMatch(/^assets\/commun-[\w-]{8}\.js$/)
    expect(entree.importsStatiques).toEqual([commun.nom])
    expect(entree.importsDynamiques).toEqual([b.nom])
    expect(b.importsStatiques).toEqual([commun.nom])
    expect(demarrage(build.morceaux).morceaux).toEqual([entree.nom, commun.nom])
  })

  it('compte les octets en UTF-8, comme le fichier écrit (1 000 « é » font au moins 2 000 octets)', () => {
    expect(morceauDe('src/b.js').octets).toBeGreaterThanOrEqual(2000)
    for (const m of build.morceaux) expect(build.fichiers).toContainEqual({ nom: m.nom, octets: m.octets })
    expect(build.fichiers.map(f => f.nom)).toContain('index.html')
  })

  it('build de production même lancé en développement : le code réservé au développement n\'y est pas ; NODE_ENV rendu', () => {
    expect(build.morceaux.flatMap(m => m.modules)).not.toContain('src/dev.js')
    expect(nodeEnvApres).toBe('development')
  })

  it('n\'écrit rien : pas de dist/ dans le projet', () => {
    expect(existsSync(join(racine, 'dist'))).toBe(false)
  })
})

describe('mesurer', () => {
  it('assemble démarrage, morceaux, modèles, audio et cinématiques : le build, puis les fichiers de public/', async () => {
    const racine = dossierTemporaire()
    ecrire(racine, 'public/models/a.glb', 'x'.repeat(50))
    ecrire(racine, 'public/models/animations/clips_mixamo.glb', 'x'.repeat(20))
    ecrire(racine, 'public/models/README.txt', 'lisez')
    ecrire(racine, 'public/briefing/img/p.webp', 'x'.repeat(7))
    ecrire(racine, 'public/sons/bip.OGG', 'x'.repeat(3))
    const scenes = SCENES_DU_BUILD.map(n => MO(`assets/${n}`, 10, { modules: [`src/briefing/scenes/${n.replace(/-[\w-]{8}\.js$/, '')}.js`] }))
    const morceaux = [MO('assets/index-BeKb6yH0.js', 600000, { entree: true, modules: ['src/main.js'] }), ...scenes,
      MO('assets/investigation-CrEHPsYC.js', 100, { modules: ['src/prologue/investigation.js'] })]
    const fichiers = [...morceaux.map(m => ({ nom: m.nom, octets: m.octets })), { nom: 'index.html', octets: 9 }, { nom: 'assets/tir-Ab12Cd34.mp3', octets: 4 }]
    const vus = []
    const construire = async o => { vus.push(o); return { morceaux, fichiers } }
    const r = await mesurer({ racine, avecEnquete: true, construire })
    expect(vus).toEqual([{ racine }])
    expect(r.demarrage).toEqual(demarrage(morceaux))
    expect(r.morceaux).toEqual(morceaux)
    expect(r.modeles).toEqual({ total: 75, fichiers: [
      { nom: 'public/models/README.txt', octets: 5 }, { nom: 'public/models/a.glb', octets: 50 },
      { nom: 'public/models/animations/clips_mixamo.glb', octets: 20 },
    ] })
    expect(r.audio).toEqual({ total: 7, fichiers: [{ nom: 'dist/assets/tir-Ab12Cd34.mp3', octets: 4 }, { nom: 'public/sons/bip.OGG', octets: 3 }] })
    expect(r.cinematiques).toMatchObject({ total: 7 + 9 * 10 + 100, avecEnquete: true, parGroupe: { images: 7, scenes: 90, enquete: 100 } })
    const sansEnquete = await mesurer({ racine, avecEnquete: false, construire })
    expect(sansEnquete.cinematiques).toMatchObject({ total: 97, avecEnquete: false })
  })
})

describe('commitDe', () => {
  it('le commit du dépôt mesuré ; null pour un dossier qui n\'en est pas la racine (extraction de git archive dans la copie)', () => {
    expect(commitDe(RACINE)).toMatch(/^[0-9a-f]{7,40}$/)
    expect(commitDe(join(RACINE, 'scripts'))).toBeNull()
    expect(commitDe(dossierTemporaire())).toBeNull()
  })
})

describe('ligne de commande', () => {
  it('lireArguments : options de C0 (--check, --avec-enquete) et de E0 (--rapport, --annexe=, --racine=)', () => {
    expect(lireArguments([])).toEqual({ check: false, avecEnquete: false, rapport: false, annexe: null, racine: null })
    expect(lireArguments(['--check', '--avec-enquete', '--rapport', '--annexe=2026-10-28-poids-avant.json', '--racine=.mesure-3cd328d'])).toEqual(
      { check: true, avecEnquete: true, rapport: true, annexe: '2026-10-28-poids-avant.json', racine: '.mesure-3cd328d' })
  })

  it('lireArguments refuse une option inconnue, une annexe hors du dossier des annexes ou sans .json, une valeur vide ou donnée deux fois', () => {
    for (const a of [['--inconnue'], ['--check=1'], ['--annexe'], ['--annexe='], ['--annexe=../x.json'], ['--annexe=a/b.json'], ['--annexe=a\\b.json'],
      ['--annexe=x.txt'], ['--annexe=.json'], ['--racine='], ['--annexe=a.json', '--annexe=b.json'], ['--racine=a', '--racine=b']]) {
      expect(lireArguments(a).erreur, a.join(' ')).toMatch(/refusé/)
    }
  })

  const PROPRE = () => rapportFactice({ cinematiques: 1400000 })
  const SALE = () => rapportFactice({
    morceaux: [MO('assets/index-A.js', 816532, { entree: true, modules: ['src/main.js', 'src/pvp.js', 'src/briefing/kit.css?raw'] })],
    cinematiques: 1400000,
  })
  async function lancer(argv, { rapport = PROPRE(), dossierAnnexes = dossierTemporaire(), racine, tenus, echec } = {}) {
    if (!racine) { racine = dossierTemporaire(); ecrire(racine, 'index.html', '<!doctype html>') }
    const sorties = [], journal = [], mesures = []
    const code = await main(argv, {
      racineDepot: racine, dossierAnnexes, tenus, sortie: t => sorties.push(t), journal: t => journal.push(t),
      mesurer: async o => { mesures.push(o); if (echec) throw new Error(echec); return structuredClone(rapport) },
    })
    return { code, sorties, journal: journal.join('\n'), mesures, dossierAnnexes, racine }
  }

  it('sans option : le rapport en JSON sur la sortie (mesure, démarrage, cinématiques, check, cible), code 0 même au-delà des cibles', async () => {
    const r = await lancer([], { rapport: SALE() })
    expect(r.code).toBe(0)
    expect(r.mesures).toEqual([{ racine: r.racine, avecEnquete: false }])
    expect(r.sorties).toHaveLength(1)
    const j = JSON.parse(r.sorties[0])
    expect(j.mesure).toEqual({ date: expect.any(String), racine: '.', commit: null })
    expect(j.demarrage.octets).toBe(816532)
    expect(j.check).toEqual(checkPoids(SALE(), budgetsTenus()))
    expect(j.cible.depassements).toContainEqual({ critere: 'interdit', valeur: 'src/pvp.js', plafond: 'src/pvp*', detail: 'assets/index-A.js' })
    expect(r.journal).toMatch(/démarrage : 816\s532 o/u)
    expect(r.journal).toMatch(/cinématiques avec l'enquête : 1\s400\s000 o pour un seuil de 1\s500\s000 o \(marge 100\s000 o\)/u)
  })

  it('--avec-enquete est passé à la mesure', async () => {
    expect((await lancer(['--avec-enquete'])).mesures).toEqual([{ racine: expect.any(String), avecEnquete: true }])
  })

  it('--check : code 1 au-delà d\'un plafond tenu ou avec un module de INTERDITS_AU_DEMARRAGE, en les nommant ; 0 sinon', async () => {
    expect((await lancer(['--check'])).code).toBe(0)
    const cine = await lancer(['--check'], { rapport: rapportFactice({ cinematiques: 1500001 }) })
    expect(cine.code).toBe(1)
    expect(cine.journal).toMatch(/briefing/)
    const pvp = await lancer(['--check'], { rapport: SALE(), tenus: budgetsTenus({ plafonds: ['briefing'], interdits: ['src/pvp*'] }) })
    expect(pvp.code).toBe(1)
    expect(pvp.journal).toMatch(/src\/pvp\.js/)
    expect((await lancer([], { rapport: rapportFactice({ cinematiques: 1500001 }) })).code, 'sans --check, jamais 1').toBe(0)
  })

  it('--rapport : l\'écart à la cible, ligne par ligne (démarrage, modules interdits)', async () => {
    const r = await lancer(['--rapport'], { rapport: SALE() })
    expect(r.code).toBe(0)
    expect(r.journal).toMatch(/écart à la cible/)
    expect(r.journal).toMatch(/demarrage.*816\s532 o.*700\s000 o/u)
    expect(r.journal).toMatch(/src\/pvp\.js.*src\/pvp\*/)
    expect(r.journal).toMatch(/src\/briefing\/kit\.css\?raw.*\?raw/)
    expect((await lancer([], { rapport: SALE() })).journal).not.toMatch(/écart à la cible/)
  })

  it('--rapport : l\'en-tête de l\'écart compte les écarts (« 4 écarts », « 1 écart », « aucun ») ; aucune ligne ne finit par une espace', async () => {
    const UN_ECART = () => rapportFactice({ morceaux: [MO('assets/index-A.js', 700001, { entree: true, modules: ['src/main.js'] })], cinematiques: 1400000 })
    for (const [rapport, fin] of [[SALE(), ' : 4 écarts'], [UN_ECART(), ' : 1 écart'], [PROPRE(), ' : aucun']]) {
      const lignes = (await lancer(['--rapport'], { rapport })).journal.split('\n')
      const entete = lignes.find(l => l.startsWith('écart à la cible'))
      expect(entete, fin).toMatch(new RegExp(`${fin}$`))
      for (const l of lignes) expect(l, JSON.stringify(l)).not.toMatch(/\s$/)
    }
  })

  it('--annexe=<nom>.json : écrit dans le dossier des annexes le JSON imprimé', async () => {
    const r = await lancer(['--annexe=poids-test.json'], { rapport: SALE() })
    expect(r.code).toBe(0)
    expect(readFileSync(join(r.dossierAnnexes, 'poids-test.json'), 'utf8')).toBe(r.sorties[0] + '\n')
  })

  it('--annexe= vers une annexe qui existe déjà : refusé (code 2), rien mesuré ni écrit', async () => {
    const dossierAnnexes = dossierTemporaire()
    ecrire(dossierAnnexes, 'poids-test.json', 'référence')
    const r = await lancer(['--annexe=poids-test.json'], { dossierAnnexes })
    expect(r.code).toBe(2)
    expect(r.mesures).toEqual([])
    expect(r.journal).toMatch(/existe déjà/)
    expect(readFileSync(join(dossierAnnexes, 'poids-test.json'), 'utf8')).toBe('référence')
  })

  it('--racine=<dossier> : mesure ce dossier (relatif au dossier courant) ; introuvable ou sans index.html, refusé (code 2), rien mesuré', async () => {
    const racine = dossierTemporaire()
    ecrire(racine, 'index.html', '<!doctype html>')
    ecrire(racine, '.mesure-3cd328d/index.html', '<!doctype html>')
    ecrire(racine, 'vide/lisez.txt', '')
    const ici = relative(process.cwd(), join(racine, '.mesure-3cd328d'))
    const r = await lancer([`--racine=${ici}`], { racine })
    expect(r.code).toBe(0)
    expect(r.mesures).toEqual([{ racine: join(racine, '.mesure-3cd328d'), avecEnquete: false }])
    expect(JSON.parse(r.sorties[0]).mesure).toMatchObject({ racine: '.mesure-3cd328d', commit: null })
    for (const d of [join(racine, 'absent'), join(racine, 'vide')]) {
      const refus = await lancer([`--racine=${d}`], { racine })
      expect(refus.code, d).toBe(2)
      expect(refus.mesures).toEqual([])
      expect(refus.journal).toMatch(/index\.html/)
    }
  })

  it('argument refusé : code 2, l\'usage, rien mesuré ; mesure en échec (build cassé) : code 1 et la cause', async () => {
    const r = await lancer(['--inconnue'])
    expect(r.code).toBe(2)
    expect(r.mesures).toEqual([])
    expect(r.journal).toMatch(/Usage : node scripts\/poids\.mjs/)
    const casse = await lancer([], { echec: 'Could not resolve "./absent.js"' })
    expect(casse.code).toBe(1)
    expect(casse.journal).toMatch(/poids : Could not resolve/)
  })

  // Node 22 avertit (MODULE_TYPELESS_PACKAGE_JSON, quatre lignes sur la sortie d'erreur) quand il charge un .js en
  // syntaxe ES sans « type » dans package.json (qu'on ne peut pas ajouter : electron/main.js est en CommonJS). Le refus
  // d'un argument charge le script et ses budgets sans rien construire : la sortie d'erreur ne porte que le refus.
  it('charger le script et ses budgets n\'avertit pas : sur la sortie d\'erreur, le refus et l\'usage, aucun avertissement de Node', () => {
    const r = spawnSync(process.execPath, ['scripts/poids.mjs', '--inconnue'], { cwd: RACINE, encoding: 'utf8', timeout: 60000 })
    expect(r.status, r.stderr).toBe(2)
    expect(r.stderr).not.toMatch(/MODULE_TYPELESS_PACKAGE_JSON|\(node:\d+\)/)
    expect(r.stderr.trim()).toBe(`argument refusé : « --inconnue »\n${USAGE}`)
  })

  // Le vrai script sur le vrai dépôt (build en mémoire : NODE_ENV=test hérité de vitest ne doit rien changer).
  // Bloquant sur les listes tenues (INTERDITS_AU_DEMARRAGE, PLAFONDS_TENUS) dès E0 ; sur 700 000 o à Z1.
  it('node scripts/poids.mjs --check --avec-enquete --rapport sur le dépôt : vert, JSON sur la sortie, écart à la cible sur l\'erreur', () => {
    const r = spawnSync(process.execPath, ['scripts/poids.mjs', '--check', '--avec-enquete', '--rapport'], { cwd: RACINE, encoding: 'utf8', timeout: 180000 })
    expect(r.status, r.stderr).toBe(0)
    const j = JSON.parse(r.stdout)
    expect(j.check).toEqual({ ok: true, depassements: [] })
    expect(j.mesure).toMatchObject({ racine: '.', commit: expect.stringMatching(/^[0-9a-f]{7,40}$/) })
    expect(j.cinematiques).toMatchObject({ avecEnquete: true, seuil: 1500000 })
    expect(j.demarrage.modules).toContain('src/main.js')
    expect(j.demarrage.modules).not.toContain('src/gfx/memtest.js')   // réservé au développement (import.meta.env.DEV)
    expect(j.modeles.fichiers.length).toBeGreaterThan(0)
    expect(r.stderr).toMatch(/écart à la cible/)
    expect(r.stderr).toMatch(/cinématiques avec l'enquête : /)
  }, 200000)
})
