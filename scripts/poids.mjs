// Poids du livrable, mesuré sur un build de Vite fait en mémoire (aucun fichier écrit, aucun npx vite build préalable).
//
// Créé par la tâche C0 des cinématiques v2 : poids des cinématiques au téléchargement (spec des cinématiques,
// docs/superpowers/specs/2026-10-02-cinematiques-design.md §8 : « moins de 1,5 Mo au total ») : images de
// public/briefing/img plus morceaux des scènes et, avec --avec-enquete, morceau de l'enquête. Décision D1 des
// cinématiques v2 (T1 de decisions-rayan.md) : l'enquête compte ; la vérification de fin est donc `--check --avec-enquete`.
// Étendu par la tâche E0 du lot 5 (docs/superpowers/specs/2026-10-28-lot5-poids-design.md §3.1, §5) : JS de démarrage
// (l'entrée et la fermeture de ses imports statiques), modules interdits au démarrage, morceaux à la demande, modèles,
// fichiers audio, contre les budgets de scripts/budgets.mjs. Options --check et --avec-enquete, seuil de 1 500 000 o et
// partie pure sommePoids gardés tels que C0 les a publiés.
//
// Usage (racine du dépôt) : node scripts/poids.mjs [--check] [--avec-enquete] [--rapport] [--annexe=<nom>.json] [--racine=<dossier>]
//   --check          code 1 au-delà d'un plafond déjà tenu (PLAFONDS_TENUS de scripts/budgets.mjs : aujourd'hui le seuil des
//                    cinématiques) ou avec un module de INTERDITS_AU_DEMARRAGE au démarrage ; le démarrage à 700 000 o n'y
//                    entre qu'à la tâche Z1 du lot 5
//   --avec-enquete   compte aussi le morceau de l'enquête (src/prologue/investigation.js, chargé à la demande)
//   --rapport        imprime l'écart à la cible de fin de lot (BUDGETS et INTERDITS_VISES), ligne par ligne, sans rien bloquer
//   --annexe=<nom>   écrit aussi le rapport dans docs/superpowers/specs/annexes/<nom>.json (refusé si elle existe déjà)
//   --racine=<dos.>  mesure un autre arbre que ce dépôt, par exemple un commit extrait par git archive dans un dossier de
//                    la copie (ses node_modules sont ceux de la copie) ; le commit n'est alors pas relevé (null)
// Sortie : le rapport en JSON (mesure, demarrage, morceaux, modeles, audio, cinematiques, check, cible) ; un résumé, puis
// l'écart (--rapport) et les dépassements (--check) sur la sortie d'erreur. Codes : 0, 1 (dépassement avec --check, ou
// mesure en échec), 2 (argument refusé, racine sans index.html, annexe déjà écrite).
import { readdirSync, statSync, existsSync, writeFileSync } from 'node:fs'
import { join, dirname, resolve, relative } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { spawnSync } from 'node:child_process'
import { SCENES } from './port-maquette.mjs'
import { BUDGETS, PLAFONDS_TENUS, CATEGORIES, INTERDITS_VISES, INTERDITS_AU_DEMARRAGE } from './budgets.mjs'

export const RACINE = join(dirname(fileURLToPath(import.meta.url)), '..')
export const ANNEXES = join(RACINE, 'docs', 'superpowers', 'specs', 'annexes')
export const SEUIL = BUDGETS.briefing
// Module de l'enquête, chargé à la demande par src/main.js : import('./prologue/investigation.js').
export const ENQUETE = 'investigation'
export const USAGE = 'Usage : node scripts/poids.mjs [--check] [--avec-enquete] [--rapport] [--annexe=<nom>.json] [--racine=<dossier>]'
// Extensions de fichiers audio : aucun n'est livré, les bips restent (spec du lot 5, §3.1).
const AUDIO = /\.(?:mp3|ogg|oga|opus|wav|m4a|aac|flac|weba|mid|midi)$/i

// Partie pure : fichiers [{ nom, octets, groupe }] → { total, seuil, marge, ok, parGroupe }. Le seuil est permis.
export function sommePoids(fichiers, { seuil = SEUIL } = {}) {
  const parGroupe = {}
  let total = 0
  for (const { octets, groupe = 'autre' } of fichiers) {
    total += octets
    parGroupe[groupe] = (parGroupe[groupe] || 0) + octets
  }
  return { total, seuil, marge: seuil - total, ok: total <= seuil, parGroupe }
}

const echapper = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// Fichiers de dist/assets d'un module chargé à la demande : Vite les nomme [nom]-[empreinte de 8 caractères].js (plus
// un .css du même nom s'il importait une feuille de style). Exactement un .js, sinon une erreur qui nomme le module :
// une somme fausse ne doit jamais passer en silence (morceau absent, ou deux modules du même nom).
function fichiersDuModule(noms, module) {
  const motif = new RegExp(`^${echapper(module)}-[A-Za-z0-9_-]{8}\\.(?:js|css)$`)
  const trouves = noms.filter(n => motif.test(n)).sort()
  const js = trouves.filter(n => n.endsWith('.js'))
  if (js.length === 0) throw new Error(`morceau de « ${module} » introuvable dans dist/assets (build périmé ou absent ?)`)
  if (js.length > 1) throw new Error(`morceau de « ${module} » en double dans dist/assets : ${js.join(', ')}`)
  return [...js, ...trouves.filter(n => n.endsWith('.css'))]
}

// Partie pure : noms des fichiers de dist/assets → [{ nom, groupe }] des scènes (ids de SCENES), puis de l'enquête.
export function choisirMorceaux(noms, { ids = Object.keys(SCENES), avecEnquete = false } = {}) {
  const choisis = ids.flatMap(id => fichiersDuModule(noms, id).map(nom => ({ nom, groupe: 'scenes' })))
  if (avecEnquete) choisis.push(...fichiersDuModule(noms, ENQUETE).map(nom => ({ nom, groupe: 'enquete' })))
  return choisis
}

// Fichiers des cinématiques : [{ nom, octets, groupe }]. Images lues dans public/briefing/img de `racine` ; morceaux
// pris dans `sortie`, les fichiers du build en mémoire ([{ nom: 'assets/…', octets }], construireEnMemoire), jamais
// dans un dist/ qui pourrait être périmé. Nommés comme ils seront livrés (dist/assets/…).
export function fichiersCinematiques(racine, { avecEnquete = false, sortie } = {}) {
  if (!sortie) throw new Error('fichiersCinematiques : sortie du build manquante (construireEnMemoire)')
  const img = join(racine, 'public', 'briefing', 'img')
  const images = readdirSync(img, { withFileTypes: true }).filter(d => d.isFile()).map(d => d.name).sort()
    .map(nom => ({ nom: `public/briefing/img/${nom}`, octets: statSync(join(img, nom)).size, groupe: 'images' }))
  const assets = new Map(sortie.filter(f => f.nom.startsWith('assets/')).map(f => [f.nom.slice('assets/'.length), f.octets]))
  const morceaux = choisirMorceaux([...assets.keys()], { avecEnquete })
    .map(({ nom, groupe }) => ({ nom: `dist/assets/${nom}`, octets: assets.get(nom), groupe }))
  return [...images, ...morceaux]
}

// Chemin d'un module du build depuis la racine mesurée, « / » partout, requête gardée (src/briefing/kit.css?raw).
// Un module virtuel de Vite (\0vite/preload-helper.js) garde son nom, sans le \0.
function cheminDuModule(racine, id) {
  const nom = id.replace(/^\0/, '')
  if (!/^(?:[A-Za-z]:)?[\\/]/.test(nom)) return nom
  return relative(racine, nom).split('\\').join('/')
}

// Build de Vite en mémoire (configuration du projet, write: false) : { morceaux: [{ nom, octets, entree,
// importsStatiques, importsDynamiques, modules }], fichiers: [{ nom, octets }] }, noms relatifs à dist/, octets en
// UTF-8 comme les fichiers écrits. Toujours un build de production : Vite prend process.env.NODE_ENV (vitest le pose à
// « test ») et ferait sinon un build de développement (import.meta.env.DEV vrai, routes de développement comprises).
export async function construireEnMemoire({ racine }) {
  const { build } = await import('vite')
  const config = join(racine, 'vite.config.js')
  const avant = process.env.NODE_ENV
  process.env.NODE_ENV = 'production'
  let resultat
  try {
    resultat = await build({
      root: racine, configFile: existsSync(config) ? config : false, mode: 'production', logLevel: 'error',
      build: { write: false },
    })
  } finally {
    if (avant === undefined) delete process.env.NODE_ENV
    else process.env.NODE_ENV = avant
  }
  const sorties = (Array.isArray(resultat) ? resultat : [resultat]).flatMap(r => r.output)
  const octets = o => Buffer.byteLength(o.type === 'chunk' ? o.code : o.source)
  const morceaux = sorties.filter(o => o.type === 'chunk').map(o => ({
    nom: o.fileName, octets: octets(o), entree: o.isEntry, importsStatiques: [...o.imports],
    importsDynamiques: [...o.dynamicImports], modules: o.moduleIds.map(id => cheminDuModule(racine, id)),
  }))
  return { morceaux, fichiers: sorties.map(o => ({ nom: o.fileName, octets: octets(o) })) }
}

// Partie pure : le démarrage, l'entrée et la fermeture de ses imports statiques (un morceau importé statiquement par
// l'entrée part avec elle, avant toute interaction) → { octets, morceaux, modules }. Une seule entrée ; un import
// statique absent du build est une erreur : jamais une somme fausse en silence.
export function demarrage(morceaux) {
  const parNom = new Map(morceaux.map(m => [m.nom, m]))
  const entrees = morceaux.filter(m => m.entree)
  if (entrees.length === 0) throw new Error('démarrage : aucune entrée dans le build')
  if (entrees.length > 1) throw new Error(`démarrage : ${entrees.length} entrées dans le build (${entrees.map(m => m.nom).join(', ')}), une seule attendue`)
  const vus = []
  const visiter = (nom, depuis) => {
    if (vus.includes(nom)) return
    if (!parNom.has(nom)) throw new Error(`démarrage : ${nom}, importé statiquement par ${depuis}, absent du build`)
    vus.push(nom)
    for (const i of parNom.get(nom).importsStatiques) visiter(i, nom)
  }
  visiter(entrees[0].nom, 'index.html')
  const choisis = vus.map(n => parNom.get(n))
  return { octets: choisis.reduce((s, m) => s + m.octets, 0), morceaux: vus, modules: choisis.flatMap(m => m.modules) }
}

function categorieDu(morceau) {
  for (const { categorie, motif } of CATEGORIES) if (morceau.modules.some(m => motif.test(m))) return categorie
  return 'autre'
}
const somme = fichiers => fichiers.reduce((s, f) => s + f.octets, 0)

// Partie pure : le rapport de mesurer contre des budgets (forme de BUDGETS, plus `interdits` : [{ nom, motif }]) →
// { ok, depassements: [{ critere, valeur, plafond, detail }] }. Un budget absent n'est pas vérifié ; un plafond est permis.
export function checkPoids(rapport, budgets) {
  const depassements = []
  const plafond = (critere, valeur, max, detail) => {
    if (max !== undefined && valeur > max) depassements.push({ critere, valeur, plafond: max, detail })
  }
  const dem = rapport.demarrage
  const auDemarrage = rapport.morceaux.filter(m => dem.morceaux.includes(m.nom))
  plafond('demarrage', dem.octets, budgets.demarrage, dem.morceaux.join(', '))
  for (const { nom, motif } of budgets.interdits || []) {
    for (const m of auDemarrage) for (const module of m.modules) {
      if (motif.test(module)) depassements.push({ critere: 'interdit', valeur: module, plafond: nom, detail: m.nom })
    }
  }
  if (budgets.morceaux) {
    for (const m of rapport.morceaux.filter(m => !dem.morceaux.includes(m.nom))) {
      const categorie = categorieDu(m)
      plafond(`morceaux.${categorie}`, m.octets, budgets.morceaux[categorie], m.nom)
    }
  }
  const modeles = rapport.modeles.fichiers
  plafond('modeles', rapport.modeles.total, budgets.modeles, 'public/models/')
  if (budgets.parModele !== undefined) {
    for (const f of modeles.filter(f => /^public\/models\/[^/]+\.glb$/i.test(f.nom))) plafond('parModele', f.octets, budgets.parModele, f.nom)
  }
  plafond('clips', somme(modeles.filter(f => f.nom.startsWith('public/models/animations/'))), budgets.clips, 'public/models/animations/')
  plafond('briefing', rapport.cinematiques.total, budgets.briefing, `cinématiques ${rapport.cinematiques.avecEnquete ? 'avec' : 'sans'} l'enquête`)
  plafond('audio', rapport.audio.total, budgets.audio, rapport.audio.fichiers.map(f => f.nom).join(', '))
  return { ok: depassements.length === 0, depassements }
}

// Budgets bloquants pour --check : les plafonds tenus et les motifs déjà sortis du démarrage (scripts/budgets.mjs).
// Un nom qui n'est pas une cible est refusé : une faute de frappe ne tiendrait rien.
export function budgetsTenus({ plafonds = PLAFONDS_TENUS, interdits = INTERDITS_AU_DEMARRAGE } = {}) {
  const budgets = {}
  for (const k of plafonds) {
    if (!Object.hasOwn(BUDGETS, k)) throw new Error(`plafond tenu inconnu de BUDGETS (scripts/budgets.mjs) : ${k}`)
    budgets[k] = BUDGETS[k]
  }
  for (const n of interdits) {
    if (!INTERDITS_VISES.some(i => i.nom === n)) throw new Error(`module interdit inconnu de INTERDITS_VISES (scripts/budgets.mjs) : ${n}`)
  }
  budgets.interdits = INTERDITS_VISES.filter(i => interdits.includes(i.nom))
  return budgets
}

// La cible de fin de lot : tous les budgets, tous les modules interdits.
export function budgetsVises() {
  return { ...BUDGETS, interdits: INTERDITS_VISES }
}

// Fichiers sous `dossier` (relatif à `racine`), récursivement : [{ nom, octets }] triés par chemin ; [] s'il manque.
function fichiersSous(racine, dossier) {
  const out = []
  const parcourir = rel => {
    for (const e of readdirSync(join(racine, rel), { withFileTypes: true })) {
      const enfant = `${rel}/${e.name}`
      if (e.isDirectory()) parcourir(enfant)
      else if (e.isFile()) out.push({ nom: enfant, octets: statSync(join(racine, enfant)).size })
    }
  }
  if (existsSync(join(racine, dossier))) parcourir(dossier)
  return out.sort((a, b) => (a.nom < b.nom ? -1 : a.nom > b.nom ? 1 : 0))
}

// Mesure de l'arbre `racine` : le build en mémoire, puis les fichiers livrés de public/. `construire` se remplace en test.
export async function mesurer({ racine, avecEnquete = false, construire = construireEnMemoire }) {
  const { morceaux, fichiers } = await construire({ racine })
  const modeles = fichiersSous(racine, 'public/models')
  const audio = [
    ...fichiers.filter(f => AUDIO.test(f.nom)).map(f => ({ nom: `dist/${f.nom}`, octets: f.octets })),
    ...fichiersSous(racine, 'public').filter(f => AUDIO.test(f.nom)),
  ]
  const cinematiques = fichiersCinematiques(racine, { avecEnquete, sortie: fichiers })
  return {
    demarrage: demarrage(morceaux), morceaux,
    modeles: { total: somme(modeles), fichiers: modeles },
    audio: { total: somme(audio), fichiers: audio },
    cinematiques: { ...sommePoids(cinematiques), avecEnquete, fichiers: cinematiques },
  }
}

// Commit court du dépôt dont `racine` est la racine ; null sinon (dossier extrait par git archive dans la copie, qui
// prendrait à tort le commit de la copie ; dossier hors de tout dépôt ; git absent).
export function commitDe(racine) {
  const git = args => spawnSync('git', ['-C', racine, ...args], { encoding: 'utf8' })
  const haut = git(['rev-parse', '--show-toplevel'])
  if (haut.status !== 0 || relative(resolve(haut.stdout.trim()), resolve(racine)) !== '') return null
  const commit = git(['rev-parse', '--short', 'HEAD'])
  return commit.status === 0 ? commit.stdout.trim() : null
}

// Arguments → { check, avecEnquete, rapport, annexe, racine }, ou { erreur }. L'annexe est un nom de fichier .json du
// dossier des annexes (ni chemin ni « .. ») ; une valeur vide ou donnée deux fois est refusée.
export function lireArguments(argv) {
  const args = { check: false, avecEnquete: false, rapport: false, annexe: null, racine: null }
  for (const a of argv) {
    let m
    if (a === '--check') args.check = true
    else if (a === '--avec-enquete') args.avecEnquete = true
    else if (a === '--rapport') args.rapport = true
    else if ((m = /^--annexe=([A-Za-z0-9_-][A-Za-z0-9._-]*\.json)$/.exec(a)) && !m[1].includes('..') && args.annexe === null) args.annexe = m[1]
    else if ((m = /^--racine=(.+)$/.exec(a)) && args.racine === null) args.racine = m[1]
    else return { erreur: `argument refusé : « ${a} »\n${USAGE}` }
  }
  return args
}

const o = n => n.toLocaleString('fr-FR') + ' o'
function ligne(d) {
  if (d.critere === 'interdit') return `interdit au démarrage : ${d.valeur} (${d.detail}), motif ${d.plafond}`
  return `${d.critere} : ${o(d.valeur)} pour un plafond de ${o(d.plafond)}, dépassé de ${o(d.valeur - d.plafond)} (${d.detail})`
}

// Ligne de commande ; tout se remplace en test (racine du dépôt, dossier des annexes, budgets tenus, mesure, sorties).
export async function main(argv, {
  racineDepot = RACINE, dossierAnnexes = ANNEXES, tenus = budgetsTenus(), vises = budgetsVises(), mesurer: mesure = mesurer,
  sortie = t => console.log(t), journal = t => console.error(t),
} = {}) {
  const args = lireArguments(argv)
  if (args.erreur) { journal(args.erreur); return 2 }
  const racine = args.racine ? resolve(args.racine) : racineDepot
  if (!existsSync(join(racine, 'index.html'))) { journal(`racine refusée : ${racine} n'a pas d'index.html (ce n'est pas l'arbre du jeu)`); return 2 }
  const annexe = args.annexe && join(dossierAnnexes, args.annexe)
  if (annexe && existsSync(annexe)) {
    journal(`annexe refusée : ${annexe} existe déjà (une référence ne s'écrase pas ; la supprimer à la main pour la refaire)`)
    return 2
  }
  let rapport
  try {
    rapport = await mesure({ racine, avecEnquete: args.avecEnquete })
  } catch (e) {
    journal(`poids : ${e.message}`)
    return 1
  }
  const check = checkPoids(rapport, tenus)
  const cible = checkPoids(rapport, vises)
  const mesureFaite = { date: new Date().toISOString(), racine: relative(racineDepot, racine).split('\\').join('/') || '.', commit: commitDe(racine) }
  const json = JSON.stringify({ mesure: mesureFaite, ...rapport, check, cible }, null, 2)
  sortie(json)
  const { demarrage: dem, cinematiques: cine, modeles } = rapport
  const ecart = (valeur, max) => (valeur <= max ? `tenue, marge ${o(max - valeur)}` : `dépassée de ${o(valeur - max)}`)
  journal(`démarrage : ${o(dem.octets)} en ${dem.morceaux.length} morceau${dem.morceaux.length > 1 ? 'x' : ''} (cible ${o(vises.demarrage)} : ${ecart(dem.octets, vises.demarrage)})`)
  journal(`cinématiques ${cine.avecEnquete ? 'avec' : 'sans'} l'enquête : ${o(cine.total)} pour un seuil de ${o(cine.seuil)}`
    + ` (${cine.ok ? 'marge ' + o(cine.marge) : 'dépassé de ' + o(-cine.marge)})`)
  const glb = modeles.fichiers.filter(f => /\.glb$/i.test(f.nom))
  journal(`modèles (public/models) : ${o(modeles.total)} en ${modeles.fichiers.length} fichiers, dont ${glb.length} GLB pour ${o(somme(glb))}`
    + ` (cible ${o(vises.modeles)} : ${ecart(modeles.total, vises.modeles)})`)
  if (args.rapport) {
    const n = cible.depassements.length
    journal(`écart à la cible (scripts/budgets.mjs : BUDGETS et INTERDITS_VISES) : ${n ? `${n} écart${n > 1 ? 's' : ''}` : 'aucun'}`)
    for (const d of cible.depassements) journal(`  ${ligne(d)}`)
  }
  if (annexe) {
    writeFileSync(annexe, json + '\n')
    journal(`annexe écrite : ${annexe}`)
  }
  if (args.check && !check.ok) {
    journal('--check : budgets tenus dépassés (scripts/budgets.mjs : PLAFONDS_TENUS et INTERDITS_AU_DEMARRAGE) :')
    for (const d of check.depassements) journal(`  ${ligne(d)}`)
    return 1
  }
  return 0
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).then(code => { process.exitCode = code }, e => { console.error(`poids : ${e.stack || e}`); process.exitCode = 1 })
}
