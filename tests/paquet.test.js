import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { spawnSync } from 'node:child_process'

// Paquet Electron (spec du lot 5 §3.2 et §8 critère 13 ; plan, tâche E2), lu dans package.json : ce qu'electron-builder
// copie dans app.asar et à côté, ce qu'il construit et ce qui le lance. Le contenu réel du paquet (asar list, tailles,
// fumée sur win-unpacked) se vérifie au paquet construit : README des annexes, « Lot 5 : paquet Electron ».

const ROOT = resolve(__dirname, '..')
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
const build = pkg.build ?? {}

// Seule dépendance de production permise : ws, le relais embarqué du lot 6 (tâche R2), permise sans être exigée.
const PERMISES_EN_PRODUCTION = ['ws']

// Motifs de fichiers d'electron-builder (files, extraResources, extraFiles) : chaîne, ou objet { from, to, filter }
// dont seul from désigne ce qui est copié (relatif à la racine du dépôt ; absent, c'est la racine entière). Un motif
// en « ! » retire, il ne copie rien. Le dossier de tête se lit en « / » comme en « \ ».
const motifsPositifs = liste => [].concat(liste ?? [])
  .map(m => (typeof m === 'string' ? m : m?.from ?? ''))
  .filter(m => !m.startsWith('!'))
const parties = m => m.replace(/^\.[\\/]/, '').split(/[\\/]/)
const tete = m => parties(m)[0]
// Fautif : pas de dossier de tête (racine entière, « . », « .. »), un joker de tête (« ** », « *.glb »), modeles (les
// sources des GLB, tâche G1) en tête, ou node_modules n'importe où.
const fautif = m => ['', '.', '..'].includes(tete(m)) || /[*?{[]/.test(tete(m)) || tete(m) === 'modeles' || parties(m).includes('node_modules')

describe('paquet Electron (package.json)', () => {
  // electron-builder copie dans app.asar les dependencies et les optionalDependencies (node-module-collector,
  // isProdDependency) ; npm installe aussi les peerDependencies de la racine, et bundleDependencies (ou
  // bundledDependencies) nomme des paquets à embarquer : tous comptent comme dépendances de production.
  it('aucune dépendance de production hors ws : three est embarqué par Vite dans dist/, jamais copié dans app.asar', () => {
    const noms = [
      ...['dependencies', 'optionalDependencies', 'peerDependencies'].flatMap(groupe => Object.keys(pkg[groupe] ?? {})),
      ...['bundleDependencies', 'bundledDependencies'].flatMap(groupe => (Array.isArray(pkg[groupe]) ? pkg[groupe] : [])),
    ]
    const enTrop = [...new Set(noms)].filter(nom => !PERMISES_EN_PRODUCTION.includes(nom))
    expect(enTrop).toEqual([])
    // Vite en a toujours besoin pour construire dist/
    expect(pkg.devDependencies?.three).toBeDefined()
  })

  // electron-builder ajoute lui-même package.json et les node_modules de production (aucun, ws mis à part) : un motif de
  // build.files qui nomme node_modules, ou qui part d'un joker (« ** », « *.glb ») ou de la racine, y ferait entrer
  // three ou les sources des modèles (modeles/sources, tâche G1 du lot 5). Chaque motif nomme donc son dossier ou son
  // fichier de tête.
  it('build.files : chaque motif nomme son dossier ou son fichier de tête, jamais node_modules ni modeles', () => {
    const positifs = motifsPositifs(build.files)
    expect(positifs.length).toBeGreaterThan(0)
    expect(positifs.filter(fautif)).toEqual([])
    expect(positifs.map(tete)).toEqual(expect.arrayContaining(['dist', 'electron']))
  })

  // extraResources (copiés dans resources/, à côté d'app.asar) et extraFiles (à côté de Sniper.exe) échappent à
  // build.files, et build.win reprend files, extraResources et extraFiles pour Windows seul : même règle partout, sans
  // rien y exiger (aucun n'est utilisé aujourd'hui).
  it('extraResources, extraFiles et les réglages de build.win suivent la même règle que build.files', () => {
    const reglages = [
      ['build.extraResources', build.extraResources], ['build.extraFiles', build.extraFiles],
      ['build.win.files', build.win?.files], ['build.win.extraResources', build.win?.extraResources], ['build.win.extraFiles', build.win?.extraFiles],
    ]
    const fautifs = reglages.flatMap(([nom, liste]) => motifsPositifs(liste).filter(fautif).map(m => `${nom} : ${m}`))
    expect(fautifs).toEqual([])
  })

  it('tout le code reste dans app.asar : asar actif, rien de décompressé à côté (asarUnpack vide), Windows compris', () => {
    for (const [nom, niveau] of [['build', build], ['build.win', build.win ?? {}]]) {
      expect(niveau.asar, `${nom}.asar`).not.toBe(false)
      expect([].concat(niveau.asarUnpack ?? []), `${nom}.asarUnpack`).toEqual([])
    }
  })

  // Décision 5 de la spec (T5 de decisions-rayan.md, recommandation c) : l'installeur pour jouer, le dossier portable
  // zippé pour tester et prêter ; aucun des deux n'est signé (payant).
  it('livrable Windows : installeur NSIS et dossier portable zippé, les deux', () => {
    const cibles = [].concat(build.win?.target ?? []).map(c => (typeof c === 'string' ? c : c.target))
    expect([...cibles].sort()).toEqual(['nsis', 'zip'])
  })

  // L'Electron empaqueté est celui de node_modules (42.5.0, celui de la fumée E1, vérifié à son installation par les
  // sommes de contrôle du paquet npm electron) : sans electronDist, electron-builder 26 repasse par @electron/get, qui
  // retélécharge SHASUMS256.txt à chaque construction pour contrôler le zip du cache, voire le zip (environ 148 Mo).
  it('l\'Electron du paquet est celui de node_modules : aucun téléchargement d\'Electron à la construction', () => {
    expect(build.electronDist).toBe('node_modules/electron/dist')
  })
})

// electron-builder 26.15.3 télécharge son propre 7-Zip (7zip@1.0.0, electron-userland/electron-builder-binaries)
// quand ELECTRON_BUILDER_7ZIP_PATH n'est pas posée ou ne contient que des espaces (builder-util, envUtil.js) ; ce
// téléchargement n'est pas dans la liste acceptée par Rayan le 28 octobre. Un chemin faux, lui, arrête electron-builder
// sans repli sur le téléchargement. Chaque commande npm qui lance electron-builder commence donc par une garde, une
// étape « node … » placée avant vite build (rien de construit pour rien), qui refuse sans la variable. Ces étapes sont
// lancées ici telles quelles, sans rien construire.
const VAR_7ZIP = 'ELECTRON_BUILDER_7ZIP_PATH'
const etapes = commande => commande.split('&&').map(e => e.trim())
const COMMANDES_DU_PAQUET = Object.entries(pkg.scripts ?? {})
  .filter(([, commande]) => etapes(commande).some(e => /^electron-builder(\s|$)/.test(e)))
function gardes(commande) {
  const tout = etapes(commande)
  const debut = tout.findIndex(e => /^(vite build|electron-builder)(\s|$)/.test(e))
  return tout.slice(0, debut).filter(e => /^node\s/.test(e))
}
// Lance une garde dans le dépôt, la variable retirée de l'environnement (quelle que soit sa casse), puis posée à
// valeur si elle est donnée.
function lancer(etape, valeur) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([cle]) => cle.toUpperCase() !== VAR_7ZIP))
  if (valeur !== undefined) env[VAR_7ZIP] = valeur
  const r = spawnSync(etape, { cwd: ROOT, env, shell: true, encoding: 'utf8', timeout: 20000 })
  return { code: r.status, sortie: `${r.stdout ?? ''}${r.stderr ?? ''}` }
}
// Refus : code de sortie non nul, message qui nomme la variable et renvoie au README des annexes.
const refuse = r => typeof r.code === 'number' && r.code !== 0 && r.sortie.includes(VAR_7ZIP) && r.sortie.includes('README')
// Les commandes dont aucune garde ne refuse avec cette valeur (undefined : variable absente).
const sansRefus = valeur => COMMANDES_DU_PAQUET.filter(([, commande]) => !gardes(commande).some(g => refuse(lancer(g, valeur)))).map(([nom]) => nom)

describe('construction du paquet : jamais le 7-Zip d\'electron-builder', () => {
  it('npm run dist et toute commande qui lance electron-builder refusent sans ELECTRON_BUILDER_7ZIP_PATH, avant vite build', () => {
    expect(COMMANDES_DU_PAQUET.map(([nom]) => nom)).toContain('dist')
    expect(sansRefus(undefined)).toEqual([])
  })

  it('une valeur vide ou faite d\'espaces vaut absence (electron-builder téléchargerait) : refusée aussi', () => {
    expect(sansRefus('')).toEqual([])
    expect(sansRefus('   ')).toEqual([])
  })

  it('avec ELECTRON_BUILDER_7ZIP_PATH posée vers un fichier, les gardes laissent construire', () => {
    const bloquees = COMMANDES_DU_PAQUET.flatMap(([nom, commande]) => gardes(commande)
      .map(g => ({ nom, g, r: lancer(g, process.execPath) }))
      .filter(({ r }) => r.code !== 0)
      .map(({ nom, g, r }) => `${nom} : ${g} (code ${r.code}) ${r.sortie.trim()}`))
    expect(bloquees).toEqual([])
    expect(COMMANDES_DU_PAQUET.filter(([, commande]) => !gardes(commande).length).map(([nom]) => nom)).toEqual([])
  })
})
