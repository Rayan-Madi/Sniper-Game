// Budgets du livrable et modules interdits au démarrage (spec du lot 5, docs/superpowers/specs/2026-10-28-lot5-poids-design.md,
// §3.1, §3.6 et §5), lus par scripts/poids.mjs. Tout est en octets, comme la taille des fichiers.
// En .mjs (la spec dit budgets.js) : un .js en syntaxe ES, sans « type » dans package.json (electron/main.js est en
// CommonJS), fait avertir Node 22 (MODULE_TYPELESS_PACKAGE_JSON) à chaque lancement ; renommé à la relecture de E0.
//
// Deux niveaux, durcis tâche par tâche (plan du lot 5, tâche E0) :
// - la cible de fin de lot : BUDGETS et INTERDITS_VISES (écart imprimé par « node scripts/poids.mjs --rapport ») ;
// - ce qui est déjà tenu, bloquant pour « --check » et pour tests/scripts/poids.test.js : PLAFONDS_TENUS (clés de
//   BUDGETS) et INTERDITS_AU_DEMARRAGE (noms de INTERDITS_VISES). Une tâche qui tient un plafond ou sort un module du
//   démarrage y fait passer son nom ; le plafond de 700 000 o du démarrage y entre à Z1.

export const BUDGETS = {
  demarrage: 700000,                 // JS de démarrage, minifié : l'entrée et la fermeture de ses imports statiques
  // chaque morceau chargé à la demande ; le bar à 170 000 o bruts depuis la décision 15 du bar (25 novembre 2026 :
  // 162 066 o mesurés, marge de 5 % comme l'enquête ; 120 000 auparavant, spec du lot 5 §5)
  morceaux: { scene: 100000, enquete: 110000, bar: 170000, autre: 140000 },
  modeles: 6.5e6,                    // public/models/** (11,5 Mo après l'étape sans perte seule, spec §5)
  parModele: 1.1e6,                  // chaque GLB posé dans public/models/
  clips: 0.7e6,                      // public/models/animations/** (clips communs)
  briefing: 1.5e6,                   // cinématiques : public/briefing/img et morceaux des scènes, l'enquête avec --avec-enquete (seuil de C0)
  audio: 0,                          // aucun fichier audio livré : les bips restent (spec §3.1)
}

// Plafonds de BUDGETS déjà tenus. Le seuil des cinématiques bloquait --check dès sa création (tâche C0 des cinématiques v2).
export const PLAFONDS_TENUS = ['briefing']

// Catégorie d'un morceau à la demande, pour BUDGETS.morceaux : la première dont le motif prend un module du morceau
// (chemin depuis la racine du dépôt), sinon « autre ».
export const CATEGORIES = [
  { categorie: 'scene', motif: /^src\/briefing\/scenes\// },
  { categorie: 'enquete', motif: /^src\/prologue\/investigation\.js$/ },
  { categorie: 'bar', motif: /^src\/bar\// },
]

// Modules qui n'ont rien à faire au démarrage (spec §3.1 ; §3.6 ligne 8 pour la kill-cam du lot 4, ligne 6 pour le
// panneau de performances) : propres à une mission, au PvP, aux cinématiques, à l'enquête, au bar, à la kill-cam, aux
// modèles ou au panneau. Motif sur le chemin du module depuis la racine mesurée, « / » partout, requête comprise
// (src/briefing/kit.css?raw) ; « * » ne passe pas un « / ». src/prologue/ laisse stop.js : la fin de l'enquête vue du jeu
// (plan du lot 3a, A3), qui rend son profil à la caméra même quand le module de l'enquête n'est jamais arrivé ; elle
// sert le jeu, pas l'enquête (plan du lot 5, tâche J2, écart 1). src/gfx/stats.js : le panneau seul, ses calculs purs
// (src/gfx/statsCalcul.js) restent au démarrage, lus par la résolution dynamique (src/gfx/quality.js).
export const INTERDITS_VISES = [
  { nom: 'src/pvp*', motif: /^src\/pvp[^/]*$/ },
  { nom: 'src/pvp/', motif: /^src\/pvp\// },
  { nom: 'src/briefing/', motif: /^src\/briefing\// },
  { nom: 'src/prologue/', motif: /^src\/prologue\/(?!stop\.js$)/ },
  { nom: 'src/bar/', motif: /^src\/bar\// },
  { nom: 'src/maps/m[1-6]', motif: /^src\/maps\/m[1-6]/ },
  { nom: 'src/campaign/missions/m[1-6]', motif: /^src\/campaign\/missions\/m[1-6]/ },
  { nom: 'src/killcam/', motif: /^src\/killcam\// },
  { nom: 'src/gfx/stats.js', motif: /^src\/gfx\/stats\.js$/ },
  { nom: 'three/examples/jsm/loaders/GLTFLoader', motif: /three\/examples\/jsm\/loaders\/GLTFLoader/ },
  { nom: 'SkeletonUtils', motif: /SkeletonUtils/ },
  { nom: 'BufferGeometryUtils', motif: /BufferGeometryUtils/ },
  { nom: 'meshopt_decoder', motif: /meshopt_decoder/ },
  { nom: '?raw', motif: /\?(?:[^#]*&)?raw(?:&|$)/ },
]

// Modules de INTERDITS_VISES déjà sortis du démarrage (vide au départ du lot 5, tâche E0). G2 : le chargeur des modèles
// (GLTFLoader, et BufferGeometryUtils qu'il importe), SkeletonUtils et le décodeur meshopt, importés à la demande par
// src/gfx/gltf.js. J1 : « ?raw », les feuilles des cinématiques et de l'enquête importées en ?inline (minifiées au build).
// J2 : le kit des cinématiques et ses scènes, importés par main.js à la première cinématique ; l'enquête (déjà à la
// demande, sa fin vue du jeu exceptée) ; le panneau de performances, importé une fois demandé.
export const INTERDITS_AU_DEMARRAGE = ['three/examples/jsm/loaders/GLTFLoader', 'SkeletonUtils', 'BufferGeometryUtils', 'meshopt_decoder', '?raw',
  'src/briefing/', 'src/prologue/', 'src/gfx/stats.js']
