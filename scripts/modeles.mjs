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
// index par le codec des triangles (l'ordre a changé de toute façon). Entre quantize et l'extension, les niveaux de
// détail (tâche N1, spec §3.4 ; genererNiveaux, plus bas) : deux maillages détachés par maillage dessiné, qui
// reprennent ses sommets, et leurs erreurs relatives dans asset.extras.niveaux et le manifeste.
// Résultat du 25 novembre 2026 : 5 245 460 o sans niveaux (G3), 5 677 668 o avec (N1), −77,2 % depuis les sources.
// Lecture des sources de gltf-transform 4.5.1 (G1, pour G3 et N1) : la fonction meshopt() relance reorder (qui sépare
// les sommets de primitives qui partagent leurs attributs avec des index différents) et quantize avant de poser
// l'extension : l'étape B pose donc l'extension à la main (spec §3.3, étape B, point 4). Elle fait sinon ce que fait
// meshopt() au niveau « high » (gltf-transform 4.5.1, functions/src/meshopt.ts) : mêmes étapes, même motif d'attributs.
import { readFileSync } from 'node:fs'
import * as fsPromesses from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { Document, Logger, NodeIO, Primitive, PropertyType } from '@gltf-transform/core'
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions'
import { prune, reorder, quantize } from '@gltf-transform/functions'
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'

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

// Niveaux de détail (spec du lot 5 §3.4 ; plan, tâche N1), générés après reorder et quantize (et après le prune que
// quantize fait lui-même : un prune plus tard élaguerait les maillages qu'aucun nœud ne porte) :
// - chaque maillage dessiné reçoit deux maillages détachés, « <maillage>#n1 » et « <maillage>#n2 », qu'aucun nœud ne
//   porte, rangés après les maillages dessinés (dont les indices ne bougent pas) ; leurs primitives reprennent les
//   accesseurs d'attributs, le matériau et le mode de celles du LOD0 et ne portent qu'un accesseur d'index neuf (aucun
//   sommet neuf : le simplificateur n'en crée pas, poids et indices d'os restent valides) ;
// - index d'un niveau : MeshoptSimplifier.simplify sur l'index du LOD0, sans LockBorder (vêtements ouverts), visant
//   50 % puis 15 % de ses triangles, sans limite d'erreur, sur les positions de la pose de liaison (plus bas) ;
// - plancher : une primitive de moins de 1 000 triangles n'est pas simplifiée (la chemise de 992 triangles de
//   mafia_woman_02 aurait 46 mm d'erreur au LOD2, témoin de N1 ; 55 mm selon le L1), ni celle que le simplificateur
//   ne réduit pas (mafia_boss, soupe de triangles à arêtes vives) : leurs niveaux reprennent l'accesseur d'index du
//   LOD0 (GLTFLoader en fait la même géométrie) ;
// - cils (ChNN_Eyelashes) : vides au LOD2 (index de 0 élément : three ne les dessine pas, un appel de moins par
//   personnage), traités comme le reste au LOD1. Écart à la spec, qui les vide aussi au LOD1 (plan, tâche N1) : leur
//   retrait s'écarte de 5,2 à 11,4 mm de la peau (relevé de N1), trois à six fois l'erreur du LOD1 de leur modèle (1,3
//   à 2,3 mm) ; vides au LOD1, ils disparaîtraient bien au-dessus du pixel, ou, leur écart compté, le LOD1 ne servirait
//   plus (lunette ×4 de M6) ;
// - erreur d'une primitive à un niveau (spec §3.4) : celle qu'estime le simplificateur (en mètres, ErrorAbsolute), ou,
//   pour des cils vides, la plus grande distance d'un de leurs sommets à la surface des autres primitives du modèle ;
//   rapportée à la hauteur du modèle en pose de liaison. Celle d'un niveau : la plus grande de ses primitives. Arrondies
//   au millionième supérieur : [0, e1, e2] dans asset.extras.niveaux (que la tâche N2 lira) et dans le manifeste ;
// - écart mesuré, à côté : la plus grande distance d'un sommet du LOD0 à la surface du niveau, en pose de liaison. Le
//   simplificateur l'estime par ses quadriques et le sous-estime : de 1,2 à 2 fois en général, 4,7 fois pour deux
//   sommets d'un passant de la ceinture de gangster_man_02 au LOD1 (relevé de N1). Rapporté et arrondi de même :
//   asset.extras.ecartsNiveaux et le manifeste (« ecarts »), pour que N2 choisisse sur les captures lequel des deux
//   suivre.
// Pose de liaison : chaque position par la matrice de l'os 0 du squelette de son maillage (monde de l'os × matrice
// inverse de liaison), une similitude qui porte aussi l'échelle et le décalage de quantize ; la même à 2e-4 près pour
// tous les os des modèles simplifiés (relevé de N1 ; jusqu'à 1,5 % pour mafia_boss, sans effet : il n'est pas
// réductible). Une seule matrice par maillage garde au bit près l'égalité des positions d'une couture d'UV, que le
// simplificateur reconnaît à ce signe : elle reste soudée.
export const NIVEAUX = { parts: [0.5, 0.15], plancher: 1000, cils: /_Eyelashes$/ }
export const SUFFIXES_NIVEAUX = ['#n1', '#n2']
const SANS_LIMITE = 1e9   // erreur visée par le simplificateur, en mètres : seule la part des triangles l'arrête
const arrondi = e => Math.ceil(e * 1e6) / 1e6
const RELEVES = new WeakMap()   // Document → relevé de genererNiveaux, que executer verse au manifeste

function multiplier(a, b) {   // matrices 4 × 4 par colonnes (glTF)
  const m = new Array(16).fill(0)
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) m[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]
  return m
}

// Matrice de la pose de liaison d'un maillage : os 0 de son squelette, ou monde de son nœud s'il n'en a pas
function matriceDeLiaison(mesh) {
  const noeud = mesh.listParents().find(p => p.propertyType === PropertyType.NODE)
  if (!noeud) throw new Error(`niveaux : le maillage ${mesh.getName()} n'est porté par aucun nœud`)
  const skin = noeud.getSkin()
  return skin ? multiplier(skin.listJoints()[0].getWorldMatrix(), skin.getInverseBindMatrices().getElement(0, [])) : noeud.getWorldMatrix()
}

function positionsDeLiaison(prim, m) {
  const a = prim.getAttribute('POSITION'), n = a.getCount(), P = new Float32Array(n * 3), v = [0, 0, 0]
  for (let i = 0; i < n; i++) {
    a.getElement(i, v)
    for (let r = 0; r < 3; r++) P[i * 3 + r] = m[r] * v[0] + m[4 + r] * v[1] + m[8 + r] * v[2] + m[12 + r]
  }
  return P
}

// Carré de la distance d'un point à un triangle (a, b, c : sommets de P) par son point le plus proche (Ericson,
// « Real-Time Collision Detection », 5.1.5)
function distance2Triangle(px, py, pz, P, a, b, c) {
  const carre = (x, y, z) => x * x + y * y + z * z
  const ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2]
  const abx = P[b * 3] - ax, aby = P[b * 3 + 1] - ay, abz = P[b * 3 + 2] - az
  const acx = P[c * 3] - ax, acy = P[c * 3 + 1] - ay, acz = P[c * 3 + 2] - az
  const apx = px - ax, apy = py - ay, apz = pz - az
  const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz
  if (d1 <= 0 && d2 <= 0) return carre(apx, apy, apz)
  const bpx = px - P[b * 3], bpy = py - P[b * 3 + 1], bpz = pz - P[b * 3 + 2]
  const d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz
  if (d3 >= 0 && d4 <= d3) return carre(bpx, bpy, bpz)
  const vc = d1 * d4 - d3 * d2
  if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); return carre(apx - v * abx, apy - v * aby, apz - v * abz) }
  const cpx = px - P[c * 3], cpy = py - P[c * 3 + 1], cpz = pz - P[c * 3 + 2]
  const d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz
  if (d6 >= 0 && d5 <= d6) return carre(cpx, cpy, cpz)
  const vb = d5 * d2 - d1 * d6
  if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); return carre(apx - w * acx, apy - w * acy, apz - w * acz) }
  const va = d3 * d6 - d5 * d4
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const w = (d4 - d3) / ((d4 - d3) + (d5 - d6))
    return carre(bpx - w * (P[c * 3] - P[b * 3]), bpy - w * (P[c * 3 + 1] - P[b * 3 + 1]), bpz - w * (P[c * 3 + 2] - P[b * 3 + 2]))
  }
  const den = 1 / (va + vb + vc), v = vb * den, w = vc * den
  return carre(apx - abx * v - acx * w, apy - aby * v - acy * w, apz - abz * v - acz * w)
}

// Plus grande distance d'un sommet utilisé par `index` (positions P) à la surface des triangles de `surfaces`
// ([{ P, index }], mises bout à bout). Les triangles sont rangés dans une grille de mailles de 1 cm (chacun dans toutes
// les mailles que touche sa boîte) ; autour de chaque sommet, la recherche parcourt des couronnes de mailles de plus en
// plus larges, jusqu'à ce que le triangle le plus proche trouvé le soit moins que le rayon parcouru : aucun autre ne
// peut l'être plus.
function eloignement(P, index, surfaces) {
  const Q = new Float32Array(surfaces.reduce((s, x) => s + x.P.length, 0)), I = new Uint32Array(surfaces.reduce((s, x) => s + x.index.length, 0))
  let decalage = 0, k = 0
  for (const s of surfaces) {
    Q.set(s.P, decalage * 3)
    for (const v of s.index) I[k++] = v + decalage
    decalage += s.P.length / 3
  }
  const M = 0.01, K = 4096, cle = (x, y, z) => ((x + K) * 2 * K + (y + K)) * 2 * K + (z + K), grille = new Map()
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3
    const bas = [0, 1, 2].map(r => Math.floor(Math.min(Q[a + r], Q[b + r], Q[c + r]) / M))
    const haut = [0, 1, 2].map(r => Math.floor(Math.max(Q[a + r], Q[b + r], Q[c + r]) / M))
    for (let x = bas[0]; x <= haut[0]; x++) for (let y = bas[1]; y <= haut[1]; y++) for (let z = bas[2]; z <= haut[2]; z++) {
      const cellule = grille.get(cle(x, y, z))
      if (cellule) cellule.push(t)
      else grille.set(cle(x, y, z), [t])
    }
  }
  if (!grille.size) throw new Error('niveaux : aucune surface où mesurer un écart')
  let max = 0
  for (const i of new Set(index)) {
    const px = P[i * 3], py = P[i * 3 + 1], pz = P[i * 3 + 2]
    const ix = Math.floor(px / M), iy = Math.floor(py / M), iz = Math.floor(pz / M)
    let d2 = Infinity
    for (let r = 0; ; r++) {
      for (let x = ix - r; x <= ix + r; x++) for (let y = iy - r; y <= iy + r; y++) for (let z = iz - r; z <= iz + r; z++) {
        if (Math.max(Math.abs(x - ix), Math.abs(y - iy), Math.abs(z - iz)) !== r) continue
        const cellule = grille.get(cle(x, y, z))
        if (cellule) for (const t of cellule) d2 = Math.min(d2, distance2Triangle(px, py, pz, Q, I[t], I[t + 1], I[t + 2]))
      }
      if (d2 < (r * M) ** 2) break
    }
    max = Math.max(max, d2)
  }
  return Math.sqrt(max)
}

// Ajoute les niveaux de détail à un Document quantifié (voir plus haut), sur place. Rend le relevé :
// { hauteur (m, pose de liaison), erreurs: [0, e1, e2], ecarts: [0, m1, m2], triangles: [t0, t1, t2], primitives:
// [{ maillage, primitive, triangles, erreurs, ecarts, regles }] } ; regles : pour les niveaux 1 et 2, « simplifiée »,
// « plancher », « non réductible » ou « vide » (cils au LOD2). Un niveau qui reprend l'index du LOD0 ne s'écarte de rien.
export async function genererNiveaux(doc) {
  await MeshoptSimplifier.ready
  const root = doc.getRoot()
  const dessines = root.listMeshes()
  if (dessines.some(m => SUFFIXES_NIVEAUX.some(s => m.getName().endsWith(s)))) throw new Error('niveaux : déjà générés')
  const prims = dessines.flatMap(mesh => {
    const m = matriceDeLiaison(mesh)
    return mesh.listPrimitives().map((p, k) => {
      if (p.getMode() !== Primitive.Mode.TRIANGLES || !p.getIndices() || p.listTargets().length) {
        throw new Error(`niveaux : ${mesh.getName()} primitive ${k}, des triangles indexés sans cible de morphose sont attendus`)
      }
      return { mesh, k, p, P: positionsDeLiaison(p, m), index: p.getIndices().getArray() }
    })
  })
  let bas = Infinity, haut = -Infinity
  for (const { P } of prims) for (let i = 1; i < P.length; i += 3) { bas = Math.min(bas, P[i]); haut = Math.max(haut, P[i]) }
  const hauteur = haut - bas

  const primitives = prims.map(x => {
    const { mesh, k, p, P, index } = x, lod0 = p.getIndices(), n = index.length / 3
    const indexNeuf = tableau => doc.createAccessor().setType('SCALAR').setArray(tableau).setBuffer(lod0.getBuffer())
    x.niveaux = [lod0]
    const erreurs = [0], ecarts = [0], regles = []
    NIVEAUX.parts.forEach((part, j) => {
      let accesseur = lod0, erreur = 0, ecart = 0, regle
      if (j === 1 && NIVEAUX.cils.test(mesh.getName())) {
        accesseur = indexNeuf(new index.constructor(0))
        erreur = ecart = eloignement(P, index, prims.filter(y => y !== x))
        regle = 'vide'
      } else if (n < NIVEAUX.plancher) regle = 'plancher'
      else {
        const [simplifie, e] = MeshoptSimplifier.simplify(new Uint32Array(index), P, 3, Math.floor(n * part) * 3, SANS_LIMITE, ['ErrorAbsolute'])
        if (simplifie.length >= index.length) regle = 'non réductible'
        else {
          accesseur = indexNeuf(new index.constructor(simplifie))
          erreur = e
          ecart = eloignement(P, index, [{ P, index: simplifie }])
          regle = 'simplifiée'
        }
      }
      x.niveaux.push(accesseur)
      erreurs.push(arrondi(erreur / hauteur))
      ecarts.push(arrondi(ecart / hauteur))
      regles.push(regle)
    })
    return { maillage: mesh.getName(), primitive: k, triangles: x.niveaux.map(a => a.getCount() / 3), erreurs, ecarts, regles }
  })

  for (const mesh of dessines) {
    SUFFIXES_NIVEAUX.forEach((suffixe, j) => {
      const niveau = doc.createMesh(mesh.getName() + suffixe)
      for (const { p, niveaux } of prims.filter(x => x.mesh === mesh)) {
        const q = doc.createPrimitive().setMode(p.getMode()).setMaterial(p.getMaterial()).setIndices(niveaux[j + 1])
        for (const semantique of p.listSemantics()) q.setAttribute(semantique, p.getAttribute(semantique))
        niveau.addPrimitive(q)
      }
    })
  }
  const auPire = champ => [0, 1, 2].map(j => Math.max(...primitives.map(p => p[champ][j])))
  const erreurs = auPire('erreurs'), ecarts = auPire('ecarts')
  const asset = root.getAsset()
  asset.extras = { ...(asset.extras || {}), niveaux: erreurs, ecartsNiveaux: ecarts }
  return {
    hauteur: Math.round(hauteur * 1e4) / 1e4,
    erreurs,
    ecarts,
    triangles: [0, 1, 2].map(j => primitives.reduce((s, p) => s + p.triangles[j], 0)),
    primitives,
  }
}

// Prépare un Document à l'écriture, sur place. Étape 'a', sans perte : prune réglé, puis EXT_meshopt_compression,
// requise, en méthode QUANTIZE de gltf-transform, qui n'applique aucun filtre (aucune quantification n'est faite avant :
// le codec d'octets de meshopt rend attributs, index et animations au bit près). Étape 'b', perte contrôlée (tâche
// G3) : le même prune, puis reorder, quantize et les niveaux de détail (tâche N1, genererNiveaux) s'il y a des
// maillages (le fichier des clips communs n'en a pas), puis EXT_meshopt_compression, requise, en méthode FILTER, posée
// à la main (voir l'en-tête).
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
    RELEVES.set(doc, await genererNiveaux(doc))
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
    niveaux: {
      parts: NIVEAUX.parts, plancher: NIVEAUX.plancher, cils: `${NIVEAUX.cils} : vides au niveau 2`,
      simplificateur: 'MeshoptSimplifier.simplify, ErrorAbsolute, sans LockBorder ni limite d\'erreur, en pose de liaison',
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
  const niveaux = new Map()   // étape b : nom → relevé des niveaux de détail
  for (const { nom, doc } of modeles) {
    ajouter(nom, await io.writeBinary(await compresser(doc, { etape })))
    if (!RELEVES.has(doc)) continue
    const releve = RELEVES.get(doc)
    if (releve.triangles[0] !== tailles.get(nom).triangles) throw new Error(`niveaux : ${nom}, ${releve.triangles[0]} triangles au LOD0 pour ${tailles.get(nom).triangles} dans la source`)
    niveaux.set(nom, releve)
  }
  ajouter(FICHIER_CLIPS, await io.writeBinary(await compresser(clips, { etape })))

  const source = nom => { const s = lues.find(x => x.nom === nom); return { nom, octets: s.octets, sha256: s.sha256 } }
  // Entrée d'un fichier : source et sortie ; pour un modèle, ses triangles (par niveau à l'étape b, avec le relevé des
  // niveaux : hauteur, erreurs relatives, détail par primitive)
  const entree = f => {
    const sortie = { octets: f.octets, sha256: f.sha256 }
    if (f.nom === FICHIER_CLIPS) return { source: source(REFERENCE), sortie }
    if (!niveaux.has(f.nom)) return { source: source(f.nom), sortie, triangles: [tailles.get(f.nom).triangles] }
    const { triangles, ...releve } = niveaux.get(f.nom)
    return { source: source(f.nom), sortie, triangles, niveaux: releve }
  }
  const manifeste = {
    etape,
    outils: Object.fromEntries(OUTILS.map(p => [p, versionDe(p)])),
    options: optionsDe(etape),
    reference: REFERENCE,
    communs: [...COMMUNS],
    fichiers: Object.fromEntries(fichiers.map(f => [f.nom, entree(f)])),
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
