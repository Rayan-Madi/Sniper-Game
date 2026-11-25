// Pipeline des modèles (spec du lot 5 §3.3 ; plan, tâches G1, puis G2, G3 et N1), sur l'API de gltf-transform : jamais
// « gltf-transform optimize », ni join, ni simplify du LOD0, ni resample, ni réencodage des textures (spec §2.1) ;
// jamais un os ni un maillage renommé.
// Usage : node scripts/modeles.mjs [--etape=a|b] [--a-blanc] [--sources=<dossier>] [--sortie=<dossier>]
//   sources : les 7 GLB d'origine, lus dans l'ordre de MODELS (src/characters.js) ; défaut modeles/sources/ (la tâche
//             G2 les y déplace ; avant elle, --sources=public/models) ;
//   sortie  : défaut public/models/ : les 7 GLB, animations/clips_mixamo.glb et le manifeste modeles.json ;
//   --a-blanc : tout en mémoire, tailles et empreintes imprimées, rien d'écrit ;
//   --etape : b par défaut depuis G3 (celle des modèles livrés), a pour l'étape sans perte.
// Étape A, sans perte (la seule écrite à G1) :
// 1. contrôle d'identité : les rotations des 18 clips communs (tous sauf Idle et Walk) sont identiques au bit près
//    dans les 7 sources ; sinon arrêt, en nommant le modèle, le clip et l'os ;
// 2. clips_mixamo.glb : squelette de 65 os « mixamorig:<Os> » posé dans une scène, et les rotations des 18 clips ;
// 3. chaque modèle garde Idle et Walk entiers et, de chaque clip commun, la translation de ses hanches ;
// 4. prune réglé (PRUNE_A), puis EXT_meshopt_compression sans filtre, index au bit près (MeshoptSansRotation).
// Résultat du 24 novembre 2026 : 24 862 676 o de sources, 11 051 652 o en sortie (−55,5 %).
// Étape B, perte contrôlée (tâche G3, spec §3.3, étape B), après les points 1 à 3 de l'étape A et le même prune :
// reorder (cache de sommets puis ordre de lecture, cible « size ») ; quantize (QUANTIFICATION_B : positions sur 14
// bits, coordonnées de texture sur 12, poids sur 8, indices d'os en u8 ; normales et tangentes laissées en flottants
// pour le filtre octaédrique) ; puis EXT_meshopt_compression posée à la main en méthode FILTER : normales et tangentes
// octaédriques sur 8 bits, rotations des clips en quaternions sur 16 bits, translations en exponentiel sur 12 bits,
// index par le codec des triangles (l'ordre a changé de toute façon). Rien d'autre : les niveaux de détail (tâche N1)
// viendront entre quantize et l'extension.
// Lecture des sources de gltf-transform 4.5.1 (G1, pour G3 et N1) : la fonction meshopt() relance reorder (qui sépare
// les sommets de primitives qui partagent leurs attributs avec des index différents) et quantize avant de poser
// l'extension : l'étape B pose donc l'extension à la main (spec §3.3, étape B, point 4). Elle fait sinon ce que fait
// meshopt() au niveau « high » (gltf-transform 4.5.1, functions/src/meshopt.ts) : mêmes étapes, même motif d'attributs.
import { readFileSync } from 'node:fs'
import * as fsPromesses from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { Document, Logger, NodeIO, PropertyType } from '@gltf-transform/core'
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions'
import { prune, reorder, quantize } from '@gltf-transform/functions'
import { MeshoptEncoder } from 'meshoptimizer'

export const REFERENCE = 'gangster_man_01.glb'
export const COMMUNS = ['Run', 'Talk', 'Taunt', 'Point', 'Sit', 'Aim', 'React', 'Death', 'Look', 'Crouch', 'Wave', 'Punch',
  'Kick', 'Dance', 'Jump', 'InjuredWalk', 'Death2', 'Threaten']
export const FICHIER_CLIPS = 'animations/clips_mixamo.glb'

const sha256 = octets => createHash('sha256').update(octets).digest('hex')

// Premier écart trouvé par le contrôle d'identité : le modèle, le clip et l'os (sans préfixe), et ce qui diffère.
export class EcartClipCommun extends Error {
  constructor({ modele, clip, os, raison }) {
    super(`clip commun différent de la référence (${raison}) : modèle ${modele}, clip ${clip}, os ${os}`)
    this.name = 'EcartClipCommun'
    Object.assign(this, { modele, clip, os, raison })
  }
}

const RACINE = join(dirname(fileURLToPath(import.meta.url)), '..')
const osDe = nom => nom.replace(/^mixamorig\d*:/, '')                 // « mixamorig7:Hips » → « Hips »
const octetsDe = a => Buffer.from(a.buffer, a.byteOffset, a.byteLength)
const memesDonnees = (a, b) => a.constructor === b.constructor && octetsDe(a).equals(octetsDe(b))
// Journal de gltf-transform limité aux avertissements : prune dirait sinon « Removed types... Accessor (1182) » pour
// chaque modèle, sans le nommer (ce qu'il enlève est vérifié par tests/modeles/pipeline.test.js : rien qu'on voie)
const DISCRET = new Logger(Logger.Verbosity.WARN)
const animation = (doc, nom) => doc.getRoot().listAnimations().find(a => a.getName() === nom)
const rotations = anim => anim.listChannels().filter(c => c.getTargetPath() === 'rotation')

// Les fichiers des modèles dans l'ordre de MODELS, lus dans le texte de src/characters.js (le module ne se charge pas
// hors de Vite : import.meta.env) : chaque « MODEL_DIR + '<nom>.glb' », dans l'ordre où il apparaît.
function ordreDesModeles() {
  const texte = readFileSync(join(RACINE, 'src', 'characters.js'), 'utf8')
  return [...texte.matchAll(/MODEL_DIR \+ '([\w-]+\.glb)'/g)].map(m => m[1])
}

// Les sources, dans l'ordre de MODELS : { nom, doc (Document gltf-transform), octets (taille du fichier), sha256 }.
export async function lireSources(dossier) {
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  const sources = []
  for (const nom of ordreDesModeles()) {
    const octets = await fsPromesses.readFile(join(dossier, nom))
    const doc = (await io.readBinary(new Uint8Array(octets))).setLogger(DISCRET)
    sources.push({ nom, doc, octets: octets.byteLength, sha256: sha256(octets) })
  }
  return sources
}

// Contrôle d'identité (spec §3.3, étape A, point 1) : dans chaque modèle, chaque clip commun a les mêmes pistes de
// rotation que la référence, dans le même ordre, sur les mêmes os (préfixe « mixamorigN: » retiré), avec la même
// interpolation et les mêmes temps et valeurs au bit près. Les autres pistes (la translation des hanches, propre à la
// taille de chaque modèle) ne sont pas comparées. Au premier écart : EcartClipCommun (modèle, clip, os). Une référence
// sans aucune rotation dans un clip commun (sources déjà traitées par ce script, par exemple) est refusée.
export function controlerClipsCommuns(sources, { reference = REFERENCE, communs = COMMUNS } = {}) {
  const ref = sources.find(s => s.nom === reference)?.doc
  if (!ref) throw new Error(`référence absente des sources : ${reference}`)
  for (const clip of communs) {
    const attendues = animation(ref, clip) ? rotations(animation(ref, clip)) : []
    if (!attendues.length) throw new Error(`la référence ${reference} n'a aucune rotation dans le clip commun ${clip} (sources déjà traitées ?)`)
    for (const { nom, doc } of sources) {
      if (nom === reference) continue
      const anim = animation(doc, clip)
      if (!anim) throw new EcartClipCommun({ modele: nom, clip, os: '-', raison: 'clip absent' })
      const lues = rotations(anim)
      for (let i = 0; i < Math.max(attendues.length, lues.length); i++) {
        const a = attendues[i], b = lues[i]
        const os = osDe((a || b).getTargetNode().getName())
        const raison = !b ? 'piste absente' : !a ? 'piste en trop' : osDe(b.getTargetNode().getName()) !== os ? `os ${osDe(b.getTargetNode().getName())} à sa place`
          : b.getSampler().getInterpolation() !== a.getSampler().getInterpolation() ? 'interpolation'
          : !memesDonnees(b.getSampler().getInput().getArray(), a.getSampler().getInput().getArray()) ? 'temps'
          : !memesDonnees(b.getSampler().getOutput().getArray(), a.getSampler().getOutput().getArray()) ? 'valeurs' : null
        if (raison) throw new EcartClipCommun({ modele: nom, clip, os, raison })
      }
    }
  }
}

// Séparation (spec §3.3, étape A, points 2 et 3), après le contrôle d'identité :
// - clips : un Document neuf, le fichier des clips communs. Son squelette est celui de la référence : ses 65 os, dans
//   leur ordre, avec leur hiérarchie et leur pose de repos, renommés « mixamorig:<Os> » (GLTFLoader en fera des
//   pistes « mixamorigHips.quaternion », renommées au préfixe de chaque modèle à la composition, tâche G2), sans
//   maillage, posés dans une scène (sinon prune les retire avec les canaux qui les visent). Ses clips sont les clips
//   communs, dans l'ordre donné, chacun avec les rotations de la référence dans leur ordre (temps et valeurs recopiés,
//   accesseurs partagés comme dans la source) ;
// - modeles : les sources elles-mêmes, modifiées sur place : chaque clip commun n'y garde que ses autres pistes (la
//   translation des hanches), même nom, même place ; Idle et Walk restent entiers. Les échantillonneurs retirés
//   laissent leurs accesseurs orphelins : prune les enlève (compresser).
export function separerClips(sources, { reference = REFERENCE, communs = COMMUNS } = {}) {
  const ref = sources.find(s => s.nom === reference)?.doc
  if (!ref) throw new Error(`référence absente des sources : ${reference}`)

  const clips = new Document().setLogger(DISCRET)
  const tampon = clips.createBuffer()
  const os = ref.getRoot().listNodes().filter(n => /^mixamorig\d*:/.test(n.getName()))
  const copie = new Map(os.map(n => [n, clips.createNode('mixamorig:' + osDe(n.getName()))
    .setTranslation(n.getTranslation()).setRotation(n.getRotation()).setScale(n.getScale())]))
  const scene = clips.createScene('squelette')
  for (const n of os) {
    const parent = n.getParentNode()
    if (parent && copie.has(parent)) copie.get(parent).addChild(copie.get(n))
    else scene.addChild(copie.get(n))
  }
  clips.getRoot().setDefaultScene(scene)

  const accesseurs = new Map()
  const copier = a => {
    if (!accesseurs.has(a)) accesseurs.set(a, clips.createAccessor().setType(a.getType()).setArray(a.getArray().slice()).setNormalized(a.getNormalized()).setBuffer(tampon))
    return accesseurs.get(a)
  }
  for (const nom of communs) {
    const anim = clips.createAnimation(nom)
    for (const canal of rotations(animation(ref, nom))) {
      const e = canal.getSampler()
      const echantillon = clips.createAnimationSampler().setInput(copier(e.getInput())).setOutput(copier(e.getOutput())).setInterpolation(e.getInterpolation())
      anim.addSampler(echantillon).addChannel(clips.createAnimationChannel().setTargetNode(copie.get(canal.getTargetNode())).setTargetPath('rotation').setSampler(echantillon))
    }
  }

  for (const { doc } of sources) {
    for (const nom of communs) {
      for (const canal of rotations(animation(doc, nom))) {
        const echantillon = canal.getSampler()
        canal.dispose()
        if (!echantillon.listParents().some(p => p.propertyType === PropertyType.ANIMATION_CHANNEL)) echantillon.dispose()
      }
    }
  }
  return { clips, modeles: sources }
}

// EXT_meshopt_compression dont les index passent par le codec des suites d'index (mode INDICES), qui les rend au bit
// près, au lieu du codec des triangles (mode TRIANGLES, celui que gltf-transform choisit pour des triangles), qui fait
// tourner sur lui-même environ un triangle sur deux (sens gardé) : sans perte pour la forme, mais un tampon d'index
// différent, donc des images qui pourraient différer d'un bit (interpolation sur le GPU), alors que l'étape A doit
// rendre des captures identiques à l'octet. Coût mesuré : environ 251 ko de plus sur les 7 modèles. Le mode est changé
// dans les vues que la classe parente vient de préparer, avant leur encodage (même version figée de gltf-transform ; le
// test du pipeline relit chaque index au bit près).
class MeshoptSansRotation extends EXTMeshoptCompression {
  prewrite(context, propertyType) {
    super.prewrite(context, propertyType)
    if (propertyType === PropertyType.ACCESSOR) {
      for (const vue of Object.values(this._encoderBufferViews)) {
        const ext = vue.extensions[EXTMeshoptCompression.EXTENSION_NAME]
        if (ext.mode === 'TRIANGLES') ext.mode = 'INDICES'
      }
    }
    return this
  }
}

// prune de l'étape A (spec §3.3, étape A, point 4) : keepLeaves (HeadTop_End et les autres os terminaux restent,
// celui-là sert à la zone de la tête, src/shot/hitzones.js) ; keepAttributes et keepSolidTextures pour ne toucher ni
// aux sommets ni aux textures (la seconde décoderait chaque image pour chercher les unies). Il n'enlève ainsi que ce que
// la séparation a laissé orphelin (les accesseurs des rotations retirées). Ni dedup, ni weld, ni join, ni reorder, ni
// resample.
export const PRUNE_A = { keepLeaves: true, keepAttributes: true, keepSolidTextures: true }

// reorder de l'étape B : cible « size », celle de meshopt() (meilleure compression ; cache de sommets puis ordre de
// lecture dans les deux cibles).
export const REORDER_B = { target: 'size' }

// quantize de l'étape B (spec §3.3, étape B, point 2 ; plan, G3). Le motif laisse NORMAL et TANGENT en flottants :
// EXT_meshopt_compression les encode lui-même, en octaédrique sur 8 bits (méthode FILTER) ; les quantifier avant
// ajouterait une seconde perte. Volume par maillage (défaut de gltf-transform) : chaque maillage a sa propre grille, et
// son échelle et son décalage passent dans les matrices inverses de liaison de son squelette (copié par maillage).
// Indices d'os en u8 dès que le squelette a 256 os au plus (quantize le fait de lui-même). Poids normalisés à 255 près
// (sortPrimitiveWeights : la somme reste exacte, la pose de liaison aussi).
export const QUANTIFICATION_B = {
  pattern: /^(POSITION|TEXCOORD|JOINTS|WEIGHTS|COLOR)(_\d+)?$/,
  quantizationVolume: 'mesh',
  quantizePosition: 14,
  quantizeTexcoord: 12,
  quantizeWeight: 8,
  quantizeColor: 8,
  normalizeWeights: true,
}

// Prépare un Document à l'écriture, sur place. Étape 'a', sans perte : prune réglé, puis EXT_meshopt_compression,
// requise, en méthode QUANTIZE de gltf-transform, qui n'applique aucun filtre (aucune quantification n'est faite avant :
// le codec d'octets de meshopt rend attributs, index et animations au bit près). Étape 'b', perte contrôlée (tâche
// G3) : le même prune, puis reorder et quantize s'il y a des maillages (le fichier des clips communs n'en a pas), puis
// EXT_meshopt_compression, requise, en méthode FILTER, posée à la main (voir l'en-tête).
export async function compresser(doc, { etape }) {
  if (etape !== 'a' && etape !== 'b') throw new Error(`étape inconnue : ${etape} (a ou b)`)
  await doc.transform(prune(PRUNE_A))
  if (etape === 'a') {
    doc.createExtension(MeshoptSansRotation).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE })
    return doc
  }
  if (doc.getRoot().listMeshes().length) {
    await MeshoptEncoder.ready
    await doc.transform(reorder({ encoder: MeshoptEncoder, ...REORDER_B }), quantize(QUANTIFICATION_B))
  }
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER })
  return doc
}

// Options d'une étape, telles que le manifeste les écrit
function optionsDe(etape) {
  if (etape === 'a') return { prune: PRUNE_A, meshopt: { methode: 'QUANTIZE (aucun filtre, aucune quantification)', index: 'INDICES' } }
  return {
    prune: PRUNE_A,
    reorder: REORDER_B,
    quantize: { ...QUANTIFICATION_B, pattern: String(QUANTIFICATION_B.pattern) },
    meshopt: {
      methode: 'FILTER', index: 'TRIANGLES', normales: 'octaédriques, 8 bits', tangentes: 'octaédriques, 8 bits',
      rotations: 'quaternions, 16 bits', translations: 'exponentiel, 12 bits',
    },
  }
}

const OUTILS = ['@gltf-transform/core', '@gltf-transform/extensions', '@gltf-transform/functions', 'meshoptimizer']
const versionDe = paquet => JSON.parse(readFileSync(join(RACINE, 'node_modules', paquet, 'package.json'), 'utf8')).version
const triangles = doc => doc.getRoot().listMeshes().flatMap(m => m.listPrimitives()).reduce((s, p) => s + p.getIndices().getCount() / 3, 0)

// Même dossier, sans compter la casse sous Windows (C:\x et c:\X y désignent le même)
const memeDossier = (a, b) => process.platform === 'win32' ? resolve(a).toLowerCase() === resolve(b).toLowerCase() : resolve(a) === resolve(b)

async function ecrivain() {
  await MeshoptEncoder.ready
  return new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder })
}

// Tout le pipeline : lecture des sources (dossier `sources`, dans l'ordre de MODELS), contrôle, séparation,
// compression, écriture en mémoire. Rend { fichiers: [{ nom, octets, sha256, donnees }], manifeste } : les 7 modèles
// dans l'ordre de MODELS, puis animations/clips_mixamo.glb ; noms relatifs au dossier de sortie. Avec ecrire: true
// seulement, ecrireSorties les écrit dans `sortie`, jamais quand c'est le dossier des sources (refus avant toute
// lecture). `fs` : node:fs/promises, remplaçable dans les tests.
export async function executer({ sources, sortie, etape = 'a', ecrire = false, fs = fsPromesses }) {
  if (ecrire && memeDossier(sortie, sources)) throw new Error(`refus : la sortie est le dossier des sources (${resolve(sources)}), elles seraient écrasées`)
  const lues = await lireSources(sources)
  controlerClipsCommuns(lues)
  const tailles = new Map(lues.map(s => [s.nom, { triangles: triangles(s.doc) }]))
  const { clips, modeles } = separerClips(lues)
  const io = await ecrivain()
  const fichiers = []
  const ajouter = (nom, donnees) => fichiers.push({ nom, octets: donnees.byteLength, sha256: sha256(donnees), donnees })
  for (const { nom, doc } of modeles) ajouter(nom, await io.writeBinary(await compresser(doc, { etape })))
  ajouter(FICHIER_CLIPS, await io.writeBinary(await compresser(clips, { etape })))

  const source = nom => { const s = lues.find(x => x.nom === nom); return { nom, octets: s.octets, sha256: s.sha256 } }
  const manifeste = {
    etape,
    outils: Object.fromEntries(OUTILS.map(p => [p, versionDe(p)])),
    options: optionsDe(etape),
    reference: REFERENCE,
    communs: [...COMMUNS],
    fichiers: Object.fromEntries(fichiers.map(f => [f.nom, f.nom === FICHIER_CLIPS
      ? { source: source(REFERENCE), sortie: { octets: f.octets, sha256: f.sha256 } }
      : { source: source(f.nom), sortie: { octets: f.octets, sha256: f.sha256 }, triangles: [tailles.get(f.nom).triangles] }])),
  }
  const resultat = { fichiers, manifeste }
  if (ecrire) await ecrireSorties(sortie, resultat, fs)
  return resultat
}

// Écrit les fichiers du pipeline et le manifeste modeles.json dans `sortie` (sous-dossier animations/ créé au besoin).
export async function ecrireSorties(sortie, { fichiers, manifeste }, fs = fsPromesses) {
  for (const dossier of new Set(fichiers.map(f => dirname(f.nom)).filter(d => d !== '.'))) await fs.mkdir(join(sortie, dossier), { recursive: true })
  for (const f of fichiers) await fs.writeFile(join(sortie, f.nom), f.donnees)
  await fs.writeFile(join(sortie, 'modeles.json'), JSON.stringify(manifeste, null, 2) + '\n')
}

const USAGE = 'usage : node scripts/modeles.mjs [--etape=a|b] [--a-blanc] [--sources=<dossier>] [--sortie=<dossier>]'

// Arguments. Défauts : étape b (depuis G3 : une commande nue ne réécrit pas les modèles livrés avec l'étape a), sources
// dans modeles/sources/ (déplacées là par la tâche G2 ; avant elle, --sources=public/models), sortie dans
// public/models/. Tout argument inconnu est refusé : une faute de frappe sur --a-blanc ferait écrire.
export function lireArguments(argv) {
  const args = { etape: 'b', aBlanc: false, sources: 'modeles/sources', sortie: 'public/models' }
  for (const a of argv) {
    let m
    if (a === '--a-blanc') args.aBlanc = true
    else if ((m = /^--etape=([ab])$/.exec(a))) args.etape = m[1]
    else if ((m = /^--(sources|sortie)=(.+)$/.exec(a))) args[m[1]] = m[2]
    else return { erreur: `argument refusé : « ${a} » (${USAGE})` }
  }
  return args
}

// Ligne de commande : code 0 (fait), 1 (erreur du pipeline, par exemple un clip commun qui diffère), 2 (argument refusé).
// --a-blanc : tout en mémoire, tailles et empreintes imprimées, rien d'écrit.
export async function main(argv, { executer: lancer = executer, journal = console.log } = {}) {
  const args = lireArguments(argv)
  if (args.erreur) { journal(args.erreur); return 2 }
  const sortie = resolve(RACINE, args.sortie)
  const { fichiers, manifeste } = await lancer({ sources: resolve(RACINE, args.sources), sortie, etape: args.etape, ecrire: !args.aBlanc })
  for (const f of fichiers) journal(`${f.nom.padEnd(30)} ${String(f.octets).padStart(10)} o  ${f.sha256}`)
  const total = fichiers.reduce((s, f) => s + f.octets, 0)
  const avant = Object.values(manifeste.fichiers || {}).filter(f => f.triangles).reduce((s, f) => s + f.source.octets, 0)
  journal(`total ${total} o${avant ? ` (sources : ${avant} o, ${(100 * (1 - total / avant)).toFixed(1)} % de moins)` : ''}`)
  journal(args.aBlanc ? 'à blanc : rien d\'écrit' : `écrit dans ${sortie} (et modeles.json)`)
  return 0
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).then(code => process.exit(code), err => { console.error(err.message || err); process.exit(1) })
}
