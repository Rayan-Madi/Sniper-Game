import { AnimationClip } from 'three'

// Composition des clips des personnages (spec du lot 5 §3.5 ; plan, tâche G2), pure sur des objets three.
// Le pipeline des modèles (scripts/modeles.mjs, étape A) ne laisse dans chaque modèle que Idle et Walk entiers et, de
// chacun des 18 clips communs, la translation de ses hanches (propre à la taille du modèle) ; les rotations de ces clips,
// identiques au bit près dans les sept modèles, ne sont plus qu'une fois dans public/models/animations/clips_mixamo.glb,
// sur un squelette d'os « mixamorig:<Os> », que GLTFLoader nomme « mixamorig<Os> » (deux-points retirés).
// Aucun Math.random ici : les tirages du jeu et du PvP n'en dépendent pas.

// Préfixe des os du fichier des clips communs, tel que GLTFLoader le rend
export const PREFIXE_COMMUN = 'mixamorig'

// Préfixe des os d'un modèle : le nom de son os des hanches moins « Hips » (« mixamorig7Hips » → « mixamorig7 »), ou
// null sans os des hanches (rien ne peut alors être composé).
export function prefixeDe(racine) {
  let prefixe = null
  racine.traverse(o => { if (prefixe === null && o.isBone && o.name.endsWith('Hips')) prefixe = o.name.slice(0, -'Hips'.length) })
  return prefixe
}

// Une piste commune (« mixamorigHips.quaternion ») recréée au préfixe du modèle (« mixamorig7Hips.quaternion ») sur
// les mêmes tableaux de temps et de valeurs : une seule copie en mémoire pour les sept modèles.
function renommer(piste, prefixe) {
  return new piste.constructor(prefixe + piste.name.slice(PREFIXE_COMMUN.length), piste.times, piste.values, piste.getInterpolation())
}

// Un clip qui n'anime aucune rotation ne bouge pas le corps : réduit aux hanches, il le ferait glisser en pose de repos.
const animeLeCorps = clip => clip.tracks.some(t => t.name.endsWith('.quaternion'))

// Clips d'un modèle composés avec les clips communs, dans l'ordre de `propres` (Idle en tête, firstAction de
// src/characters.js) :
// - un clip qui anime déjà le corps (Idle, Walk, ou tout clip d'un modèle qui n'est pas passé par le pipeline) reste
//   tel quel ;
// - un clip réduit aux hanches qui a un clip commun de même nom reçoit, après ses propres pistes (la translation des
//   hanches, comme dans la source), les pistes communes renommées au préfixe du modèle, dans leur ordre ;
// - un clip réduit sans clip commun (fichier commun absent ou en échec : `communs` vide ; modèle sans préfixe ; clip
//   absent du fichier) est écarté, jamais joué : _playClip retombe sur Idle, die sur la chute procédurale.
// Rend des clips neufs pour les clips composés ; ni `propres` ni `communs` ne changent.
export function composerClips(propres, communs, prefixe) {
  const parNom = new Map(prefixe === null ? [] : communs.map(c => [c.name, c]))
  const composes = []
  for (const p of propres) {
    const c = parNom.get(p.name)
    if (animeLeCorps(p)) composes.push(p)
    else if (c) composes.push(new AnimationClip(p.name, -1, [...p.tracks, ...c.tracks.map(t => renommer(t, prefixe))], p.blendMode))
  }
  return composes
}
