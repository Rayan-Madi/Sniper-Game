// Chargeur des modèles, à la demande (spec du lot 5 §3.5 ; plan, tâche G2). GLTFLoader (et BufferGeometryUtils, qu'il
// importe), le décodeur meshopt de three (WASM intégré, aucun fichier à servir : Electron hors ligne) et SkeletonUtils
// ne sont importés que par import(), donc hors du JS de démarrage (scripts/budgets.mjs, INTERDITS_AU_DEMARRAGE).
// Le même chargeur sert le jeu et les tests qui lisent les vrais modèles : un test ne peut plus passer pendant que le
// jeu échoue. Un import en échec (morceau absent du paquet) rejette et n'est pas gardé : l'appel suivant réessaie ;
// src/characters.js en fait un échec de chargement ([characters] échec), les PNJ restent procéduraux.

let chargeur = null
let squelette = null

// Ne garde la promesse que si elle aboutit
function memoriser(promesse, oublier) {
  return promesse.catch(e => { oublier(); throw e })
}

// Promise<GLTFLoader> équipé du décodeur meshopt, prêt (WASM compilé) : les modèles compressés par le pipeline
// (EXT_meshopt_compression, requise) se lisent. Un seul chargeur pour la session.
export function chargeurGltf() {
  if (!chargeur) {
    chargeur = memoriser(Promise.all([
      import('three/examples/jsm/loaders/GLTFLoader.js'),
      import('three/examples/jsm/libs/meshopt_decoder.module.js'),
    ]).then(async ([{ GLTFLoader }, { MeshoptDecoder }]) => {
      await MeshoptDecoder.ready
      // Ce que fait setMeshoptDecoder (GLTFLoader.js:376-379 en 0.185), posé directement : les faux GLTFLoader des tests
      // qui chargent des personnages (tests/gfx/*.dispose, npc.*, shot/hitzones…) n'ont que loadAsync. Le décodeur est
      // vérifié sur un vrai GLB compressé (tests/gfx/gltf.test.js) et sur les modèles livrés (tests/modeles/sortie.test.js).
      const loader = new GLTFLoader()
      loader.meshoptDecoder = MeshoptDecoder
      return loader
    }), () => { chargeur = null })
  }
  return chargeur
}

// Promise<{ clone }> : SkeletonUtils.clone, qui clone un personnage avec son squelette (src/characters.js,
// spawnCharacter). Mémorisé de même.
export function outilsSquelette() {
  if (!squelette) {
    squelette = memoriser(import('three/examples/jsm/utils/SkeletonUtils.js').then(m => ({ clone: m.clone })), () => { squelette = null })
  }
  return squelette
}
