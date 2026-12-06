import { describe, it, expect } from 'vitest'
import * as THREE from 'three'
import { prefixeDe, composerClips, PREFIXE_COMMUN } from '../../src/gfx/clips.js'

// Composition des clips des personnages (spec du lot 5 §3.5 ; plan, tâche G2), sur des objets three synthétiques :
// chaque modèle garde Idle et Walk entiers et, de chaque clip commun, la seule translation de ses hanches ; le fichier
// des clips communs (public/models/animations/clips_mixamo.glb) porte leurs rotations, sur des os « mixamorig:<Os> »
// que GLTFLoader nomme « mixamorig<Os> ». La composition :
// - garde l'ordre des clips du modèle (Idle en tête : firstAction de src/characters.js) ;
// - ajoute à chaque clip réduit (aucune rotation) les pistes communes de même nom, après les siennes, renommées au
//   préfixe du modèle (« mixamorig7Hips.quaternion »), recréées sur les MÊMES tableaux (temps, valeurs) : une seule
//   copie en mémoire ;
// - laisse tel quel un clip qui anime déjà le corps (Idle, Walk, un modèle qui n'est pas passé par le pipeline) ;
// - écarte un clip réduit sans clip commun (sans fichier commun, sans préfixe, ou absent du fichier) : il ferait glisser
//   un corps en pose de repos ; _playClip retombe alors sur Idle, die sur la chute.
//
// Témoins rouges (par mutation de src/gfx/clips.js, rapport de la tâche G2) : clips communs ajoutés à la fin ; pistes
// copiées (slice) ; clips réduits gardés sans fichier commun ; clip entier recomposé (Idle reçoit les pistes communes).

const piste = (Type, nom, temps, valeurs, interpolation) => new Type(nom, new Float32Array(temps), new Float32Array(valeurs), interpolation)
const hanches = (prefixe, fin = 1) => piste(THREE.VectorKeyframeTrack, `${prefixe}Hips.position`, [0, fin], [0, 1, 0, 0, 1.1, 0])
const rotation = (prefixe, os, fin = 1, interpolation) => piste(THREE.QuaternionKeyframeTrack, `${prefixe}${os}.quaternion`, [0, fin], [0, 0, 0, 1, 0, 0, 0, 1], interpolation)

// Un modèle au préfixe « mixamorig7 » : Idle et Walk entiers, Run et Talk réduits aux hanches, dans un ordre qui
// mêle les deux (Run entre Idle et Walk) ; le fichier commun donne Talk avant Run.
function modele() {
  return [
    new THREE.AnimationClip('Idle', -1, [hanches('mixamorig7'), rotation('mixamorig7', 'Hips'), rotation('mixamorig7', 'Spine')]),
    new THREE.AnimationClip('Run', -1, [hanches('mixamorig7', 0.8)]),
    new THREE.AnimationClip('Walk', -1, [hanches('mixamorig7'), rotation('mixamorig7', 'Hips')]),
    new THREE.AnimationClip('Talk', -1, [hanches('mixamorig7', 2)]),
  ]
}
function communs() {
  return [
    new THREE.AnimationClip('Talk', -1, [rotation(PREFIXE_COMMUN, 'Hips', 2), rotation(PREFIXE_COMMUN, 'Head', 2.5, THREE.InterpolateDiscrete)]),
    new THREE.AnimationClip('Run', -1, [rotation(PREFIXE_COMMUN, 'Hips', 0.8), rotation(PREFIXE_COMMUN, 'Spine', 0.8), rotation(PREFIXE_COMMUN, 'LeftUpLeg', 0.8)]),
  ]
}

describe('prefixeDe', () => {
  const squelette = nomDesHanches => {
    const racine = new THREE.Group()
    const armature = new THREE.Object3D()
    const hips = new THREE.Bone(); hips.name = nomDesHanches
    const spine = new THREE.Bone(); spine.name = nomDesHanches.replace(/Hips$/, 'Spine')
    hips.add(spine); armature.add(hips); racine.add(armature)
    return racine
  }

  it('le nom de l\'os des hanches moins « Hips », préfixe numéroté ou non', () => {
    expect(prefixeDe(squelette('mixamorig7Hips'))).toBe('mixamorig7')
    expect(prefixeDe(squelette('mixamorig12Hips'))).toBe('mixamorig12')
    expect(prefixeDe(squelette('mixamorigHips'))).toBe('mixamorig')
  })

  it('aucun os des hanches : null (un objet qui n\'est pas un os ne compte pas)', () => {
    const racine = new THREE.Group()
    const leurre = new THREE.Object3D(); leurre.name = 'mixamorig3Hips'
    racine.add(leurre)
    expect(prefixeDe(racine)).toBeNull()
    expect(prefixeDe(new THREE.Group())).toBeNull()
  })
})

describe('composerClips', () => {
  it('les clips dans l\'ordre du modèle, Idle en tête, jamais les clips communs ajoutés à la fin', () => {
    const clips = composerClips(modele(), communs(), 'mixamorig7')
    expect(clips.map(c => c.name)).toEqual(['Idle', 'Run', 'Walk', 'Talk'])
  })

  it('un clip réduit reçoit, après ses propres pistes, les pistes communes de même nom, renommées au préfixe du modèle, dans leur ordre', () => {
    const clips = composerClips(modele(), communs(), 'mixamorig7')
    const parNom = Object.fromEntries(clips.map(c => [c.name, c.tracks.map(t => t.name)]))
    expect(parNom.Run).toEqual(['mixamorig7Hips.position', 'mixamorig7Hips.quaternion', 'mixamorig7Spine.quaternion', 'mixamorig7LeftUpLeg.quaternion'])
    expect(parNom.Talk).toEqual(['mixamorig7Hips.position', 'mixamorig7Hips.quaternion', 'mixamorig7Head.quaternion'])
    // les clips entiers du modèle restent tels quels
    expect(parNom.Idle).toEqual(['mixamorig7Hips.position', 'mixamorig7Hips.quaternion', 'mixamorig7Spine.quaternion'])
    expect(parNom.Walk).toEqual(['mixamorig7Hips.position', 'mixamorig7Hips.quaternion'])
  })

  it('pistes communes recréées sur les mêmes tableaux (aucune copie), même type, même interpolation', () => {
    const c = communs()
    const clips = composerClips(modele(), c, 'mixamorig7')
    const talk = clips.find(x => x.name === 'Talk')
    c[0].tracks.forEach((origine, i) => {
      const composee = talk.tracks[1 + i]
      expect(composee.times).toBe(origine.times)
      expect(composee.values).toBe(origine.values)
      expect(composee.constructor).toBe(origine.constructor)
      expect(composee.getInterpolation()).toBe(origine.getInterpolation())
    })
    expect(talk.tracks[2].getInterpolation()).toBe(THREE.InterpolateDiscrete)
  })

  it('les pistes propres du modèle sont gardées telles quelles ; la durée est la plus longue des pistes', () => {
    const m = modele()
    const clips = composerClips(m, communs(), 'mixamorig7')
    expect(clips.find(x => x.name === 'Talk').tracks[0]).toBe(m[3].tracks[0])
    expect(clips.find(x => x.name === 'Talk').duration).toBe(2.5)
    expect(clips.find(x => x.name === 'Run').duration).toBeCloseTo(0.8, 6)
  })

  it('les entrées ne sont pas modifiées', () => {
    const m = modele(), c = communs()
    composerClips(m, c, 'mixamorig7')
    expect(m.map(x => x.tracks.length)).toEqual([3, 1, 2, 1])
    expect(c.map(x => x.tracks.map(t => t.name))).toEqual([
      ['mixamorigHips.quaternion', 'mixamorigHead.quaternion'],
      ['mixamorigHips.quaternion', 'mixamorigSpine.quaternion', 'mixamorigLeftUpLeg.quaternion'],
    ])
  })

  it('sans fichier commun : les clips réduits aux hanches sont écartés, Idle reste en tête', () => {
    const clips = composerClips(modele(), [], 'mixamorig7')
    expect(clips.map(c => c.name)).toEqual(['Idle', 'Walk'])
  })

  it('sans préfixe (aucun os des hanches) : rien n\'est composé, les clips réduits sont écartés', () => {
    expect(composerClips(modele(), communs(), null).map(c => c.name)).toEqual(['Idle', 'Walk'])
  })

  it('un clip réduit absent du fichier commun est écarté, les autres sont composés', () => {
    const clips = composerClips(modele(), [communs()[1]], 'mixamorig7')
    expect(clips.map(c => c.name)).toEqual(['Idle', 'Run', 'Walk'])
  })

  it('un clip qui anime déjà le corps n\'est jamais composé, même si le fichier commun a un clip de même nom (modèle hors du pipeline)', () => {
    const m = modele()
    const c = [...communs(), new THREE.AnimationClip('Idle', -1, [rotation(PREFIXE_COMMUN, 'Head')])]
    const clips = composerClips(m, c, 'mixamorig7')
    expect(clips[0]).toBe(m[0])
    expect(clips[0].tracks.map(t => t.name)).toEqual(['mixamorig7Hips.position', 'mixamorig7Hips.quaternion', 'mixamorig7Spine.quaternion'])
  })
})
