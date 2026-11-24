// @vitest-environment node
import { describe, it, expect, beforeAll, vi } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { resolve, join } from 'node:path'
import * as THREE from 'three'
import { chargeurGltf } from '../../src/gfx/gltf.js'
import { prefixeDe, composerClips } from '../../src/gfx/clips.js'
import { MODELS } from '../../src/characters.js'

// Modèles livrés (spec du lot 5 §3.3, §3.5, §5 et §7 ; plan, tâche G2) : les sorties de l'étape A du pipeline
// (scripts/modeles.mjs), dans public/models/, lues comme le jeu les lit : par chargeurGltf() (GLTFLoader équipé du
// décodeur meshopt de three) et composées par composerClips (src/gfx/clips.js) avec animations/clips_mixamo.glb.
// Comparées aux sources (modeles/sources/, lues par le même chargeur) :
// - chaque clip composé est égal au bit près au clip de la source : même nom, même ordre (Idle en tête), mêmes pistes
//   (nom, type, interpolation, temps et valeurs) ;
// - chaque piste composée se lie à un os du modèle (PropertyBinding.findNode) ;
// - hanches et pieds à 0,01 mm près de ceux de la source sur Idle, Talk, Sit, Crouch et Death à 0,3 s ;
// - une seule copie des rotations des 18 clips communs (dans clips_mixamo.glb) ; EXT_meshopt_compression requise
//   partout ; public/models/** sous 11,5 Mo (étape A seule, spec §5) ; manifeste modeles.json conforme aux empreintes
//   des sources et des sorties, et rien d'autre dans public/models/ que ces fichiers.
//
// Témoins rouges (rapport de la tâche G2) : sorties où chaque modèle porte les hanches de gangster_man_01 (pipeline
// muté le temps du témoin) ; pistes communes renommées « mixamorig7… » pour tous (src/gfx/clips.js muté) : aucune ne se
// lie sur mafia_boss.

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
// Empreinte d'un clip : son nom et, piste par piste, nom, type, interpolation, temps et valeurs
const empreinte = clip => [clip.name, ...clip.tracks.map(t =>
  `${t.name} ${t.ValueTypeName} ${t.getInterpolation()} ${sha256(octetsDe(t.times))} ${sha256(octetsDe(t.values))}`)]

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

  it('chaque clip composé est égal au bit près à celui de la source (nom, ordre, Idle en tête, pistes, temps, valeurs)', () => {
    for (const nom of NOMS) {
      const { source, clips } = lus[nom]
      expect(clips.map(c => c.name), nom).toEqual(source.animations.map(c => c.name))
      expect(clips[0].name, nom).toBe('Idle')
      source.animations.forEach((a, i) => expect(empreinte(clips[i]), `${nom} ${a.name}`).toEqual(empreinte(a)))
    }
  })

  it('chaque piste composée se lie à un os du modèle', () => {
    for (const nom of NOMS) {
      const { sortie, clips } = lus[nom]
      const orphelines = clips.flatMap(c => c.tracks.filter(t => !THREE.PropertyBinding.findNode(sortie.scene, THREE.PropertyBinding.parseTrackName(t.name).nodeName)).map(t => `${c.name} ${t.name}`))
      expect(orphelines, nom).toEqual([])
    }
  })

  it('hanches et pieds à 0,01 mm près de ceux de la source sur Idle, Talk, Sit, Crouch et Death à 0,3 s', () => {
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
          if (!(mm <= 0.01)) ecarts.push(`${nom} ${nomClip} ${os} : ${mm.toFixed(2)} mm`)
        }
      }
    }
    expect(ecarts).toEqual([])
  })
})

describe('fichiers livrés', () => {
  const fichiers = () => readdirSync(SORTIES, { recursive: true }).map(f => f.replace(/\\/g, '/')).filter(f => f.endsWith('.glb')).sort()

  it('public/models/ : les 7 modèles et clips_mixamo.glb, rien d\'autre ; total sous 11,5 Mo (étape A, spec §5)', () => {
    expect(fichiers()).toEqual([...NOMS, CLIPS].sort())
    const total = readdirSync(SORTIES, { recursive: true, withFileTypes: true }).filter(d => d.isFile())
      .reduce((s, d) => s + statSync(join(d.parentPath, d.name)).size, 0)
    expect(total).toBeLessThanOrEqual(11.5e6)
  })

  it('EXT_meshopt_compression requise dans les 8 fichiers', () => {
    for (const f of [...NOMS, CLIPS]) expect(enTete(readFileSync(join(SORTIES, f))).extensionsRequired, f).toContain('EXT_meshopt_compression')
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
    expect(manifeste.etape).toBe('a')
    expect(Object.keys(manifeste.fichiers)).toEqual([...NOMS, CLIPS])
    for (const [f, { source, sortie }] of Object.entries(manifeste.fichiers)) {
      const lu = readFileSync(join(SORTIES, f))
      expect(sortie, f).toEqual({ octets: lu.byteLength, sha256: sha256(lu) })
      const s = readFileSync(join(SOURCES, source.nom))
      expect(source, f).toEqual({ nom: f === CLIPS ? manifeste.reference : f, octets: s.byteLength, sha256: sha256(s) })
    }
  })
})
