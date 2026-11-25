// @vitest-environment node
import { describe, it, expect, beforeAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { resolve, join } from 'node:path'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { MODELS } from '../../src/characters.js'
import {
  COMMUNS, REFERENCE, FICHIER_CLIPS, EcartClipCommun,
  lireSources, controlerClipsCommuns, separerClips, executer, ecrireSorties, lireArguments, main,
} from '../../scripts/modeles.mjs'

// Pipeline des modèles, étape A sans perte (spec du lot 5 §3.3 et §7 ; plan, tâche G1), sur les vraies sources lues
// en mémoire ; aucun fichier écrit (les écritures passent par un faux système de fichiers qui les note) :
// - sources lues dans l'ordre de MODELS ; les 18 clips communs (tous sauf Idle et Walk) relevés sur les sources ;
// - contrôle d'identité : les rotations des 18 clips communs sont identiques au bit près dans les 7 sources (les
//   hanches, propres à chaque modèle, ne sont pas comparées) ; une piste changée d'un ulp arrête tout, en nommant le
//   modèle, le clip et l'os ; des sources déjà traitées (clips communs sans rotations) sont refusées ;
// - séparation : clips_mixamo.glb porte un squelette de 65 os « mixamorig:<Os> » posé dans une scène et les rotations
//   des 18 clips communs, dans l'ordre d'origine ; chaque modèle garde Idle et Walk entiers et, de chaque clip commun,
//   la seule translation de ses hanches ;
// - sortie de l'étape A, relue avec le décodeur meshopt de three (celui du jeu) : mêmes nœuds, maillages, primitives,
//   matériaux, textures et squelettes, attributs et index identiques au bit près (aucun triangle tourné), clips
//   recomposés (rotations communes, hanches du modèle) identiques au bit près aux clips des sources ; HeadTop_End
//   présent partout ; EXT_meshopt_compression requis, aucune quantification ; total sous 11,5 Mo ; manifeste fidèle
//   aux empreintes ;
// - écriture : rien avec ecrire: false ou --a-blanc ; avec ecrire: true, les 8 GLB et modeles.json dans la sortie ;
//   jamais par-dessus les sources ; argument inconnu refusé (une faute de frappe sur --a-blanc écrirait).
//
// Témoins rouges (rapport de la tâche G1 et journal) : contrôle qui compare aussi les hanches (aucun des six autres
// modèles ne passe) ; contrôle à tolérance (la piste changée d'un ulp passe) ; prune sans keepLeaves (HeadTop_End et
// les 12 autres os terminaux quittent clips_mixamo.glb : 52 nœuds) ; squelette des clips hors de la scène (prune retire
// nœuds et canaux : 0) ; index par le codec des triangles (la moitié des triangles tournés) ; etc.

const RACINE = resolve(__dirname, '../..')
// Sources de l'étape A : modeles/sources/, où la tâche G2 les a déplacées de public/models/ (git mv) ; public/models/
// reçoit les sorties du pipeline.
const SOURCES = join(RACINE, 'modeles', 'sources')
const NOMS = Object.values(MODELS).flatMap(c => (c.variants || [c]).map(v => v.url.split('/').pop()))
const LONG = 180000

const octetsDe = a => Buffer.from(a.buffer, a.byteOffset, a.byteLength)
const memesDonnees = (a, b) => a.constructor === b.constructor && octetsDe(a).equals(octetsDe(b))
const sha256 = octets => createHash('sha256').update(octets).digest('hex')
const osDe = nom => nom.replace(/^mixamorig\d*:/, '')
const doc = (sources, nom) => sources.find(s => s.nom === nom).doc
const clip = (d, nom) => d.getRoot().listAnimations().find(a => a.getName() === nom)
// Une piste : os (nom complet du nœud visé), chemin, interpolation, temps et valeurs (octets)
const pistes = (anim, renommer = n => n) => anim.listChannels().map(c => ({
  noeud: renommer(c.getTargetNode().getName()), chemin: c.getTargetPath(), interpolation: c.getSampler().getInterpolation(),
  temps: octetsDe(c.getSampler().getInput().getArray()).toString('base64'),
  valeurs: octetsDe(c.getSampler().getOutput().getArray()).toString('base64'),
}))
const prefixeDe = d => d.getRoot().listNodes().find(n => /^mixamorig\d*:Hips$/.test(n.getName())).getName().slice(0, -'Hips'.length)
const triangles = d => d.getRoot().listMeshes().flatMap(m => m.listPrimitives()).reduce((s, p) => s + p.getIndices().getCount() / 3, 0)
// En-tête JSON d'un GLB
const enTete = octets => { const b = Buffer.from(octets); return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8')) }

async function lecteur() {
  await MeshoptDecoder.ready
  return new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
}

function fauxFs() {
  const appels = []
  return {
    appels,
    mkdir: async (chemin, options) => { appels.push({ op: 'mkdir', chemin, options }) },
    writeFile: async (chemin, donnees) => { appels.push({ op: 'writeFile', chemin, donnees }) },
  }
}

let originales   // sources intactes, pour comparer
beforeAll(async () => { originales = await lireSources(SOURCES) }, LONG)

describe('sources', () => {
  it('les 7 sources, lues dans l\'ordre de MODELS (src/characters.js)', () => {
    expect(NOMS).toHaveLength(7)
    expect(originales.map(s => s.nom)).toEqual(NOMS)
  })

  it('les 18 clips communs sont tous les clips de la référence sauf Idle et Walk, dans leur ordre ; chaque source a Idle, Walk, puis eux', () => {
    const clipsDeLaReference = doc(originales, REFERENCE).getRoot().listAnimations().map(a => a.getName())
    expect(COMMUNS).toEqual(clipsDeLaReference.filter(n => n !== 'Idle' && n !== 'Walk'))
    expect(COMMUNS).toHaveLength(18)
    for (const s of originales) expect(s.doc.getRoot().listAnimations().map(a => a.getName()), s.nom).toEqual(['Idle', 'Walk', ...COMMUNS])
  })
})

describe('contrôle d\'identité des clips communs', () => {
  it('passe sur les 7 sources (rotations identiques au bit près, hanches propres à chaque modèle)', () => {
    expect(() => controlerClipsCommuns(originales, { reference: REFERENCE, communs: COMMUNS })).not.toThrow()
  })

  it('une rotation changée d\'un ulp arrête tout, en nommant le modèle, le clip et l\'os', async () => {
    const sources = await lireSources(SOURCES)
    const d = doc(sources, 'mafia_woman_02.glb')
    const canal = clip(d, 'Sit').listChannels().find(c => osDe(c.getTargetNode().getName()) === 'LeftForeArm' && c.getTargetPath() === 'rotation')
    const echantillon = canal.getSampler(), avant = echantillon.getOutput()
    const valeurs = avant.getArray().slice()
    new Uint32Array(valeurs.buffer)[5] += 1   // un ulp sur une composante d'une clé
    echantillon.setOutput(d.createAccessor().setType(avant.getType()).setArray(valeurs).setBuffer(avant.getBuffer()))
    let erreur = null
    try { controlerClipsCommuns(sources, { reference: REFERENCE, communs: COMMUNS }) } catch (e) { erreur = e }
    expect(erreur).toBeInstanceOf(EcartClipCommun)
    expect({ modele: erreur.modele, clip: erreur.clip, os: erreur.os }).toEqual({ modele: 'mafia_woman_02.glb', clip: 'Sit', os: 'LeftForeArm' })
    expect(erreur.message).toMatch(/mafia_woman_02\.glb/)
    expect(erreur.message).toMatch(/Sit/)
    expect(erreur.message).toMatch(/LeftForeArm/)
  }, LONG)
})

describe('séparation des clips', () => {
  let separees, clips, modeles
  beforeAll(async () => {
    separees = await lireSources(SOURCES)
    ;({ clips, modeles } = separerClips(separees, { reference: REFERENCE, communs: COMMUNS }))
  }, LONG)

  it('clips_mixamo : un squelette de 65 os « mixamorig:<Os> », celui de la référence, posé dans une scène', () => {
    const ref = doc(originales, REFERENCE).getRoot().listNodes().filter(n => /^mixamorig\d*:/.test(n.getName()))
    const noeuds = clips.getRoot().listNodes()
    expect(noeuds).toHaveLength(65)
    expect(noeuds.map(n => n.getName())).toEqual(ref.map(n => 'mixamorig:' + osDe(n.getName())))
    const parentDe = n => n.getParentNode() ? osDe(n.getParentNode().getName()) : null
    expect(noeuds.map(parentDe)).toEqual(ref.map(n => /Hips$/.test(n.getName()) ? null : parentDe(n)))
    const scenes = clips.getRoot().listScenes()
    expect(scenes).toHaveLength(1)
    let poses = 0
    scenes[0].traverse(() => { poses++ })
    expect(poses).toBe(65)
    expect(clips.getRoot().listMeshes()).toHaveLength(0)
  })

  it('clips_mixamo : les 18 clips communs, rotations seulement, celles de la référence dans leur ordre, au bit près', () => {
    const ref = doc(originales, REFERENCE)
    expect(clips.getRoot().listAnimations().map(a => a.getName())).toEqual(COMMUNS)
    for (const nom of COMMUNS) {
      const attendues = pistes(clip(ref, nom), osDe).filter(p => p.chemin === 'rotation')
      expect(attendues.length, nom).toBeGreaterThan(0)
      expect(pistes(clip(clips, nom), osDe), nom).toEqual(attendues)
    }
  })

  it('chaque modèle garde ses clips dans le même ordre, Idle et Walk entiers, et de chaque clip commun la seule translation de ses hanches', () => {
    expect(modeles.map(m => m.nom)).toEqual(NOMS)
    for (const { nom, doc: d } of modeles) {
      const source = doc(originales, nom)
      expect(d.getRoot().listAnimations().map(a => a.getName()), nom).toEqual(['Idle', 'Walk', ...COMMUNS])
      for (const propre of ['Idle', 'Walk']) expect(pistes(clip(d, propre)), `${nom} ${propre}`).toEqual(pistes(clip(source, propre)))
      for (const commun of COMMUNS) {
        const gardees = pistes(clip(d, commun))
        expect(gardees.map(p => `${p.noeud}.${p.chemin}`), `${nom} ${commun}`).toEqual([`${prefixeDe(source)}Hips.translation`])
        expect(gardees, `${nom} ${commun}`).toEqual(pistes(clip(source, commun)).filter(p => p.chemin === 'translation'))
      }
    }
  })

  it('des sources déjà traitées (clips communs réduits aux hanches) sont refusées par le contrôle', () => {
    expect(() => controlerClipsCommuns(separees, { reference: REFERENCE, communs: COMMUNS })).toThrow(/aucune rotation/)
  })
})

describe('étape A en mémoire (executer, ecrire: false)', () => {
  let resultat, fs, sorties
  const SORTIE = join(RACINE, 'sortie-fictive-jamais-ecrite')
  beforeAll(async () => {
    fs = fauxFs()
    resultat = await executer({ sources: SOURCES, sortie: SORTIE, etape: 'a', ecrire: false, fs })
    const io = await lecteur()
    sorties = {}
    for (const f of resultat.fichiers) sorties[f.nom] = await io.readBinary(f.donnees)
  }, LONG)

  it('n\'écrit rien', () => {
    expect(fs.appels).toEqual([])
  })

  it('rend les 7 modèles dans l\'ordre de MODELS puis animations/clips_mixamo.glb, avec taille et empreinte', () => {
    expect(FICHIER_CLIPS).toBe('animations/clips_mixamo.glb')
    expect(resultat.fichiers.map(f => f.nom)).toEqual([...NOMS, FICHIER_CLIPS])
    for (const f of resultat.fichiers) {
      expect(f.octets, f.nom).toBe(f.donnees.byteLength)
      expect(f.sha256, f.nom).toBe(sha256(f.donnees))
    }
  })

  it('total sous 11,5 Mo (étape A seule, spec §5)', () => {
    const total = resultat.fichiers.reduce((s, f) => s + f.octets, 0)
    expect(total).toBeLessThanOrEqual(11.5e6)
  })

  it('chaque sortie exige EXT_meshopt_compression, sans quantification ni autre extension neuve', () => {
    for (const f of resultat.fichiers) {
      const json = enTete(f.donnees)
      const avant = f.nom === FICHIER_CLIPS ? [] : (enTete(readFileSync(join(SOURCES, f.nom))).extensionsUsed || [])
      expect([...json.extensionsUsed].sort(), f.nom).toEqual([...avant, 'EXT_meshopt_compression'].sort())
      expect(json.extensionsRequired, f.nom).toContain('EXT_meshopt_compression')
      expect(json.extensionsUsed, f.nom).not.toContain('KHR_mesh_quantization')
    }
  })

  it('mêmes nœuds, maillages, primitives, matériaux, textures et squelettes ; attributs et index identiques au bit près', () => {
    for (const nom of NOMS) {
      const s = doc(originales, nom).getRoot(), o = sorties[nom].getRoot()
      expect(o.listNodes().map(n => n.getName()), nom).toEqual(s.listNodes().map(n => n.getName()))
      expect(o.listMeshes().map(m => m.getName()), nom).toEqual(s.listMeshes().map(m => m.getName()))
      expect(o.listMaterials().map(m => m.getName()), nom).toEqual(s.listMaterials().map(m => m.getName()))
      s.listMeshes().forEach((m, i) => {
        const ps = m.listPrimitives(), po = o.listMeshes()[i].listPrimitives()
        expect(po.length, `${nom} ${m.getName()}`).toBe(ps.length)
        ps.forEach((p, j) => {
          const q = po[j], ou = `${nom} ${m.getName()} primitive ${j}`
          expect(q.listSemantics(), ou).toEqual(p.listSemantics())
          expect(q.getMode(), ou).toBe(p.getMode())
          expect(q.getMaterial()?.getName(), ou).toBe(p.getMaterial()?.getName())
          for (const sem of p.listSemantics()) expect(memesDonnees(q.getAttribute(sem).getArray(), p.getAttribute(sem).getArray()), `${ou} ${sem}`).toBe(true)
          expect(memesDonnees(q.getIndices().getArray(), p.getIndices().getArray()), `${ou} index`).toBe(true)
        })
      })
      expect(o.listSkins().length, nom).toBe(s.listSkins().length)
      s.listSkins().forEach((sk, i) => {
        const ok = o.listSkins()[i]
        expect(ok.listJoints().map(n => n.getName()), `${nom} squelette ${i}`).toEqual(sk.listJoints().map(n => n.getName()))
        expect(memesDonnees(ok.getInverseBindMatrices().getArray(), sk.getInverseBindMatrices().getArray()), `${nom} squelette ${i}`).toBe(true)
      })
      expect(o.listTextures().length, nom).toBe(s.listTextures().length)
      s.listTextures().forEach((t, i) => {
        const u = o.listTextures()[i]
        expect(u.getMimeType(), `${nom} texture ${i}`).toBe(t.getMimeType())
        expect(Buffer.from(u.getImage()).equals(Buffer.from(t.getImage())), `${nom} texture ${i}`).toBe(true)
      })
    }
  })

  it('HeadTop_End présent dans les 7 modèles et dans clips_mixamo.glb, qui garde ses 65 os', () => {
    for (const nom of NOMS) expect(sorties[nom].getRoot().listNodes().some(n => osDe(n.getName()) === 'HeadTop_End'), nom).toBe(true)
    const os = sorties[FICHIER_CLIPS].getRoot().listNodes().map(n => n.getName())
    expect(os).toContain('mixamorig:HeadTop_End')
    expect(os).toHaveLength(65)
  })

  it('clips_mixamo.glb garde toutes les rotations des 18 clips communs (881 pistes)', () => {
    const ref = doc(originales, REFERENCE)
    const lues = sorties[FICHIER_CLIPS].getRoot().listAnimations()
    expect(lues.map(a => a.getName())).toEqual(COMMUNS)
    for (const a of lues) expect(a.listChannels().length, a.getName()).toBe(clip(ref, a.getName()).listChannels().filter(c => c.getTargetPath() === 'rotation').length)
    expect(lues.reduce((s, a) => s + a.listChannels().length, 0)).toBe(881)
  })

  it('clips recomposés (rotations communes renommées au préfixe du modèle, puis pistes du modèle) identiques au bit près aux clips des sources', () => {
    const communs = sorties[FICHIER_CLIPS]
    for (const nom of NOMS) {
      const source = doc(originales, nom), sortie = sorties[nom], prefixe = prefixeDe(source)
      expect(sortie.getRoot().listAnimations().map(a => a.getName()), nom).toEqual(['Idle', 'Walk', ...COMMUNS])
      for (const a of source.getRoot().listAnimations()) {
        const n = a.getName()
        const recompose = COMMUNS.includes(n)
          ? [...pistes(clip(sortie, n)), ...pistes(clip(communs, n), x => prefixe + osDe(x))]
          : pistes(clip(sortie, n))
        expect(recompose, `${nom} ${n}`).toEqual(pistes(a))
      }
    }
  })

  it('manifeste : empreintes des sources et des sorties, triangles, options, versions des outils', () => {
    const m = resultat.manifeste
    expect(m.etape).toBe('a')
    expect(m.reference).toBe(REFERENCE)
    expect(m.communs).toEqual(COMMUNS)
    expect(m.options.prune.keepLeaves).toBe(true)
    for (const paquet of ['@gltf-transform/core', '@gltf-transform/extensions', '@gltf-transform/functions', 'meshoptimizer']) {
      expect(m.outils[paquet], paquet).toBe(JSON.parse(readFileSync(join(RACINE, 'node_modules', paquet, 'package.json'), 'utf8')).version)
    }
    expect(Object.keys(m.fichiers)).toEqual([...NOMS, FICHIER_CLIPS])
    for (const f of resultat.fichiers) expect(m.fichiers[f.nom].sortie, f.nom).toEqual({ octets: f.octets, sha256: f.sha256 })
    for (const nom of NOMS) {
      const octets = readFileSync(join(SOURCES, nom))
      expect(m.fichiers[nom].source, nom).toEqual({ nom, octets: octets.byteLength, sha256: sha256(octets) })
      expect(m.fichiers[nom].triangles, nom).toEqual([triangles(doc(originales, nom))])
    }
    const ref = readFileSync(join(SOURCES, REFERENCE))
    expect(m.fichiers[FICHIER_CLIPS].source).toEqual({ nom: REFERENCE, octets: ref.byteLength, sha256: sha256(ref) })
  })

  it('écriture (ecrire: true) : les 8 GLB et modeles.json dans la sortie, octet pour octet, rien d\'autre', async () => {
    const fs2 = fauxFs()
    await ecrireSorties(SORTIE, resultat, fs2)
    const ecrits = fs2.appels.filter(a => a.op === 'writeFile')
    expect(ecrits.map(a => a.chemin).sort()).toEqual([...NOMS, FICHIER_CLIPS, 'modeles.json'].map(n => join(SORTIE, n)).sort())
    for (const f of resultat.fichiers) expect(Buffer.from(ecrits.find(a => a.chemin === join(SORTIE, f.nom)).donnees).equals(Buffer.from(f.donnees)), f.nom).toBe(true)
    expect(JSON.parse(ecrits.find(a => a.chemin === join(SORTIE, 'modeles.json')).donnees)).toEqual(resultat.manifeste)
    const dossiers = fs2.appels.filter(a => a.op === 'mkdir')
    expect(dossiers.map(a => a.chemin)).toEqual([join(SORTIE, 'animations')])
    expect(dossiers[0].options).toEqual({ recursive: true })
    expect(fs2.appels.findIndex(a => a.op === 'mkdir')).toBe(0)
  })
})

describe('outils du pipeline', () => {
  it('en devDependencies, versions figées (ni ^ ni ~), celles installées : la sortie est reproductible', () => {
    const paquet = JSON.parse(readFileSync(join(RACINE, 'package.json'), 'utf8'))
    for (const outil of ['@gltf-transform/core', '@gltf-transform/extensions', '@gltf-transform/functions', 'meshoptimizer']) {
      expect(paquet.devDependencies[outil], outil).toMatch(/^\d+\.\d+\.\d+$/)
      expect(paquet.devDependencies[outil], outil).toBe(JSON.parse(readFileSync(join(RACINE, 'node_modules', outil, 'package.json'), 'utf8')).version)
      expect(paquet.dependencies?.[outil], outil).toBeUndefined()
    }
  })
})

describe('garde-fous de l\'écriture', () => {
  it('jamais par-dessus les sources : refus avant toute lecture et toute écriture', async () => {
    const fs = fauxFs()
    await expect(executer({ sources: SOURCES, sortie: SOURCES + '/', etape: 'a', ecrire: true, fs })).rejects.toThrow(/sources/)
    // Windows : le même dossier, écrit avec d'autres majuscules
    if (process.platform === 'win32') await expect(executer({ sources: SOURCES, sortie: SOURCES.toUpperCase(), etape: 'a', ecrire: true, fs })).rejects.toThrow(/sources/)
    expect(fs.appels).toEqual([])
  })

  it('arguments : --a-blanc n\'écrit pas ; un argument inconnu (faute de frappe sur --a-blanc) est refusé', () => {
    // étape b par défaut depuis G3 (spec §3.3 : « défaut une fois validée ») : une commande nue ne réécrit pas les
    // modèles livrés avec l'étape a
    expect(lireArguments([])).toEqual({ etape: 'b', aBlanc: false, sources: 'modeles/sources', sortie: 'public/models' })
    expect(lireArguments(['--etape=a'])).toMatchObject({ etape: 'a' })
    expect(lireArguments(['--etape=a', '--a-blanc', '--sources=public/models'])).toEqual({ etape: 'a', aBlanc: true, sources: 'public/models', sortie: 'public/models' })
    expect(lireArguments(['--sortie=ailleurs'])).toMatchObject({ sortie: 'ailleurs' })
    for (const faux of [['--ablanc'], ['--a_blanc'], ['a-blanc'], ['--etape=c'], ['--etape'], ['--sources='], ['--sortie=']]) {
      expect(lireArguments(faux).erreur, faux.join(' ')).toMatch(/argument refusé/)
    }
  })

  it('main : --a-blanc lance le pipeline sans écrire et imprime tailles et empreintes ; un argument refusé ne lance rien (code 2)', async () => {
    const appels = [], lignes = []
    const faux = async options => { appels.push(options); return { fichiers: [{ nom: 'x.glb', octets: 3, sha256: 'abc', donnees: new Uint8Array(3) }], manifeste: {} } }
    expect(await main(['--etape=a', '--a-blanc', '--sources=public/models'], { executer: faux, journal: l => lignes.push(l) })).toBe(0)
    expect(appels).toEqual([{ sources: join(RACINE, 'public/models'), sortie: join(RACINE, 'public/models'), etape: 'a', ecrire: false }])
    expect(lignes.join('\n')).toMatch(/x\.glb/)
    expect(lignes.join('\n')).toMatch(/abc/)
    appels.length = 0
    expect(await main(['--ablanc'], { executer: faux, journal: () => {} })).toBe(2)
    expect(appels).toEqual([])
  })
})
