// @vitest-environment node
import { describe, it, expect, beforeAll, vi } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { resolve, join } from 'node:path'
import * as THREE from 'three'
import { chargeurGltf } from '../../src/gfx/gltf.js'
import { prefixeDe, composerClips } from '../../src/gfx/clips.js'
import { MODELS } from '../../src/characters.js'
import { executer } from '../../scripts/modeles.mjs'

// Modèles livrés (spec du lot 5 §3.3, §3.5, §5 et §7 ; plan, tâches G2 et G3) : les sorties de l'étape B du pipeline
// (scripts/modeles.mjs : reorder, quantize, EXT_meshopt_compression à filtres), dans public/models/, lues comme le jeu
// les lit : par chargeurGltf() (GLTFLoader équipé du décodeur meshopt de three) et composées par composerClips
// (src/gfx/clips.js) avec animations/clips_mixamo.glb. Comparées aux sources (modeles/sources/, lues par le même
// chargeur) :
// - chaque clip composé a la structure du clip de la source : même nom, même ordre (Idle en tête), mêmes pistes (nom,
//   type, interpolation), mêmes temps au bit près ; ses valeurs sont quantifiées (étape B) : rotations à 0,01° près
//   (quaternions sur 16 bits), translations à 2^-10 près de la plus grande composante de chaque clé (exponentiel sur
//   12 bits, exposant partagé par la clé) ;
// - chaque piste composée se lie à un os du modèle (PropertyBinding.findNode) ;
// - hanches et pieds à 1 mm près de ceux de la source sur Idle, Talk, Sit, Crouch et Death à 0,3 s (0,01 mm à l'étape
//   A, 1 mm à l'étape B : spec §7) ;
// - une seule copie des rotations des 18 clips communs (dans clips_mixamo.glb) ; EXT_meshopt_compression requise
//   partout, KHR_mesh_quantization dans les 7 modèles ; public/models/** sous 6,5 Mo niveaux de détail compris (spec
//   §5 ; 6,0 Mo sans eux à G3), chaque modèle sous 1,1 Mo, les clips communs sous 0,7 Mo (spec §5) ; manifeste
//   modeles.json de l'étape b, conforme aux empreintes des sources et des sorties, et rien d'autre dans public/models/
//   que ces fichiers ;
// - les fichiers livrés sont, à l'octet près, ceux que rend le pipeline (étape b, en mémoire, outils figés).
// La fidélité de la géométrie (positions, normales, triangles, poses des sommets) est dans tests/modeles/fidelite.test.js,
// les niveaux de détail (tâche N1) dans tests/modeles/niveaux.test.js.
//
// Témoins rouges (rapports des tâches G2 et G3) : sorties où chaque modèle porte les hanches de gangster_man_01
// (pipeline muté le temps du témoin) ; pistes communes renommées « mixamorig7… » pour tous (src/gfx/clips.js muté) :
// aucune ne se lie sur mafia_boss ; sorties de l'étape A (G3 : 11 051 652 o, sans KHR_mesh_quantization, manifeste de
// l'étape a, pipeline qui refuse l'étape b).

const RACINE = resolve(__dirname, '../..')
const SORTIES = join(RACINE, 'public', 'models')
const SOURCES = join(RACINE, 'modeles', 'sources')
const CLIPS = 'animations/clips_mixamo.glb'
const NOMS = Object.values(MODELS).flatMap(c => (c.variants || [c]).map(v => v.url.split('/').pop()))
const LONG = 180000

const sha256 = octets => createHash('sha256').update(octets).digest('hex')
const octetsDe = a => Buffer.from(a.buffer, a.byteOffset, a.byteLength)
const enTete = octets => JSON.parse(octets.subarray(20, 20 + octets.readUInt32LE(12)).toString('utf8'))
const tamponDe = octets => octets.buffer.slice(octets.byteOffset, octets.byteOffset + octets.byteLength)
// Structure d'un clip : son nom et, piste par piste, nom, type, interpolation, temps (empreinte), nombre de valeurs
const structure = clip => [clip.name, ...clip.tracks.map(t =>
  `${t.name} ${t.ValueTypeName} ${t.getInterpolation()} ${sha256(octetsDe(t.times))} ${t.values.length}`)]
// Plus grand écart des valeurs d'une piste à celles de la source : en degrés pour une rotation (angle entre les deux
// quaternions), sinon rapporté à la plus grande composante de chaque clé
function ecartValeurs(lue, source) {
  const n = source.getValueSize(), v = lue.values, s = source.values
  let max = 0
  for (let k = 0; k < s.length / n; k++) {
    if (n === 4 && source.ValueTypeName === 'quaternion') {
      // angle par la corde (stable près de zéro, contrairement à acos du produit scalaire) : 4·asin(|a ∓ b| / 2)
      let moins = 0, plus = 0
      for (let c = 0; c < 4; c++) { moins += (v[k * 4 + c] - s[k * 4 + c]) ** 2; plus += (v[k * 4 + c] + s[k * 4 + c]) ** 2 }
      max = Math.max(max, 4 * Math.asin(Math.min(1, Math.sqrt(Math.min(moins, plus)) / 2)) * 180 / Math.PI)
    } else {
      let grand = 0, ecart = 0
      for (let c = 0; c < n; c++) { grand = Math.max(grand, Math.abs(s[k * n + c])); ecart = Math.max(ecart, Math.abs(v[k * n + c] - s[k * n + c])) }
      max = Math.max(max, grand ? ecart / grand : ecart)
    }
  }
  return max
}

// GLTFLoader sous Node : les textures échouent sans bruit (géométrie, os et clips suffisent) ; il lit URL sur `self`
async function lire(chargeur, chemin) {
  return chargeur.parseAsync(tamponDe(readFileSync(chemin)), '')
}

const lus = {}   // nom → { source, sortie, clips (composés) }
let communs
beforeAll(async () => {
  vi.stubGlobal('self', globalThis)
  const muets = [vi.spyOn(console, 'error').mockImplementation(() => {}), vi.spyOn(console, 'warn').mockImplementation(() => {})]
  try {
    const chargeur = await chargeurGltf()
    communs = (await lire(chargeur, join(SORTIES, CLIPS))).animations
    for (const nom of NOMS) {
      const source = await lire(chargeur, join(SOURCES, nom))
      const sortie = await lire(chargeur, join(SORTIES, nom))
      lus[nom] = { source, sortie, clips: composerClips(sortie.animations, communs, prefixeDe(sortie.scene)) }
    }
  } finally {
    muets.forEach(s => s.mockRestore())
    vi.unstubAllGlobals()
  }
}, LONG)

describe('clips composés contre les sources', () => {
  it('les 7 modèles de MODELS', () => {
    expect(Object.keys(lus)).toEqual(NOMS)
    expect(NOMS).toHaveLength(7)
  })

  it('chaque clip composé a la structure de celui de la source (nom, ordre, Idle en tête, pistes, temps au bit près)', () => {
    for (const nom of NOMS) {
      const { source, clips } = lus[nom]
      expect(clips.map(c => c.name), nom).toEqual(source.animations.map(c => c.name))
      expect(clips[0].name, nom).toBe('Idle')
      source.animations.forEach((a, i) => expect(structure(clips[i]), `${nom} ${a.name}`).toEqual(structure(a)))
    }
  })

  it('valeurs des clips quantifiées : rotations à 0,01° près, translations à 2^-10 près de la plus grande composante de la clé', () => {
    const ecarts = []
    for (const nom of NOMS) {
      const { source, clips } = lus[nom]
      source.animations.forEach((a, i) => a.tracks.forEach((t, j) => {
        const e = ecartValeurs(clips[i].tracks[j], t)
        const plafond = t.ValueTypeName === 'quaternion' ? 0.01 : 2 ** -10
        if (!(e <= plafond)) ecarts.push(`${nom} ${a.name} ${t.name} : ${e}`)
      }))
    }
    expect(ecarts).toEqual([])
  })

  it('chaque piste composée se lie à un os du modèle', () => {
    for (const nom of NOMS) {
      const { sortie, clips } = lus[nom]
      const orphelines = clips.flatMap(c => c.tracks.filter(t => !THREE.PropertyBinding.findNode(sortie.scene, THREE.PropertyBinding.parseTrackName(t.name).nodeName)).map(t => `${c.name} ${t.name}`))
      expect(orphelines, nom).toEqual([])
    }
  })

  it('hanches et pieds à 1 mm près de ceux de la source sur Idle, Talk, Sit, Crouch et Death à 0,3 s (étape B)', () => {
    const poser = (scene, clips, nomClip) => {
      const melangeur = new THREE.AnimationMixer(scene)
      melangeur.clipAction(clips.find(c => c.name === nomClip)).play()
      melangeur.setTime(0.3)
      scene.updateMatrixWorld(true)
      const os = {}
      scene.traverse(o => { const m = o.isBone && /(Hips|LeftFoot|RightFoot)$/.exec(o.name); if (m) os[m[1]] = o.getWorldPosition(new THREE.Vector3()) })
      melangeur.stopAllAction()
      melangeur.uncacheRoot(scene)
      return os
    }
    const ecarts = []
    for (const nom of NOMS) {
      const { source, sortie, clips } = lus[nom]
      for (const nomClip of ['Idle', 'Talk', 'Sit', 'Crouch', 'Death']) {
        const attendu = poser(source.scene, source.animations, nomClip), lu = poser(sortie.scene, clips, nomClip)
        expect(Object.keys(attendu).sort(), `${nom} ${nomClip}`).toEqual(['Hips', 'LeftFoot', 'RightFoot'])
        for (const os of Object.keys(attendu)) {
          const mm = attendu[os].distanceTo(lu[os]) * 1000
          if (!(mm <= 1)) ecarts.push(`${nom} ${nomClip} ${os} : ${mm.toFixed(2)} mm`)
        }
      }
    }
    expect(ecarts).toEqual([])
  })
})

describe('fichiers livrés', () => {
  const fichiers = () => readdirSync(SORTIES, { recursive: true }).map(f => f.replace(/\\/g, '/')).filter(f => f.endsWith('.glb')).sort()

  it('public/models/ : les 7 modèles et clips_mixamo.glb, rien d\'autre ; total sous 6,5 Mo (étape B, niveaux de détail compris, spec §5)', () => {
    expect(fichiers()).toEqual([...NOMS, CLIPS].sort())
    const total = readdirSync(SORTIES, { recursive: true, withFileTypes: true }).filter(d => d.isFile())
      .reduce((s, d) => s + statSync(join(d.parentPath, d.name)).size, 0)
    expect(total).toBeLessThanOrEqual(6.5e6)
  })

  it('chaque modèle sous 1,1 Mo, les clips communs sous 0,7 Mo (spec §5)', () => {
    const lourds = NOMS.map(f => [f, statSync(join(SORTIES, f)).size]).filter(([, o]) => o > 1.1e6)
    expect(lourds).toEqual([])
    expect(statSync(join(SORTIES, CLIPS)).size).toBeLessThanOrEqual(0.7e6)
  })

  it('EXT_meshopt_compression requise dans les 8 fichiers, KHR_mesh_quantization dans les 7 modèles', () => {
    for (const f of [...NOMS, CLIPS]) expect(enTete(readFileSync(join(SORTIES, f))).extensionsRequired, f).toContain('EXT_meshopt_compression')
    for (const f of NOMS) expect(enTete(readFileSync(join(SORTIES, f))).extensionsRequired, f).toContain('KHR_mesh_quantization')
  })

  it('une seule copie des rotations des 18 clips communs : dans clips_mixamo.glb, plus dans les modèles', () => {
    const clips = enTete(readFileSync(join(SORTIES, CLIPS)))
    const nomsCommuns = clips.animations.map(a => a.name)
    expect(nomsCommuns).toHaveLength(18)
    for (const a of clips.animations) expect(a.channels.every(c => c.target.path === 'rotation'), a.name).toBe(true)
    for (const nom of NOMS) {
      const json = enTete(readFileSync(join(SORTIES, nom)))
      for (const a of json.animations) {
        const chemins = a.channels.map(c => c.target.path)
        if (nomsCommuns.includes(a.name)) expect(chemins, `${nom} ${a.name}`).toEqual(['translation'])
        else expect(['Idle', 'Walk'], `${nom} ${a.name}`).toContain(a.name)
      }
    }
  })

  it('manifeste modeles.json : empreintes et tailles des sources et des sorties', () => {
    const manifeste = JSON.parse(readFileSync(join(SORTIES, 'modeles.json'), 'utf8'))
    expect(manifeste.etape).toBe('b')
    expect(Object.keys(manifeste.fichiers)).toEqual([...NOMS, CLIPS])
    for (const [f, { source, sortie }] of Object.entries(manifeste.fichiers)) {
      const lu = readFileSync(join(SORTIES, f))
      expect(sortie, f).toEqual({ octets: lu.byteLength, sha256: sha256(lu) })
      const s = readFileSync(join(SOURCES, source.nom))
      expect(source, f).toEqual({ nom: f === CLIPS ? manifeste.reference : f, octets: s.byteLength, sha256: sha256(s) })
    }
  })

  it('les fichiers livrés et leur manifeste sont, à l\'octet près, ceux du pipeline (étape b, en mémoire)', async () => {
    const { fichiers: refaits, manifeste } = await executer({ sources: SOURCES, sortie: SORTIES, etape: 'b', ecrire: false })
    expect(refaits.map(f => f.nom)).toEqual([...NOMS, CLIPS])
    for (const f of refaits) expect({ octets: f.octets, sha256: f.sha256 }, f.nom).toEqual({ octets: statSync(join(SORTIES, f.nom)).size, sha256: sha256(readFileSync(join(SORTIES, f.nom))) })
    expect(JSON.parse(readFileSync(join(SORTIES, 'modeles.json'), 'utf8'))).toEqual(manifeste)
  }, LONG)
})
