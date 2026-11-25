═══════════════════════════════════════════════════════════════
  PERSONNAGES 3D DU JEU : CE DOSSIER EST ÉCRIT PAR UN SCRIPT
═══════════════════════════════════════════════════════════════

Ce dossier (public/models/) ne contient que des fichiers produits
par le pipeline des modèles, scripts/modeles.mjs (gratuit, sur
gltf-transform) : ne pas les éditer à la main.

  - les 7 modèles .glb, quantifiés et compressés (étape b :
    KHR_mesh_quantization, EXT_meshopt_compression), chacun avec
    deux niveaux de détail plus légers (maillages « ...#n1 » et
    « ...#n2 », qu'aucun nœud ne porte, sur les mêmes sommets) ;
  - animations/clips_mixamo.glb : les rotations des 18 clips
    communs aux 7 modèles, une seule fois (chaque modèle ne garde
    que Idle, Walk et la translation de ses hanches) ;
  - modeles.json : le manifeste (empreintes des sources et des
    sorties, options, versions des outils, triangles et erreurs
    des niveaux de détail).

Les modèles d'origine sont dans modeles/sources/ (jamais livrés
avec le jeu). Le jeu les lit par src/gfx/gltf.js (chargeur et
décodeur meshopt chargés à la demande) et recompose leurs clips
par src/gfx/clips.js.

AJOUTER OU REMPLACER UN PERSONNAGE (MIXAMO) :

1) Récupère le personnage sur https://www.mixamo.com (compte
   Adobe gratuit, à créer toi-même), avec les mêmes 20 clips que
   les modèles du jeu (Idle, Walk, puis Run, Talk, Taunt, Point,
   Sit, Aim, React, Death, Look, Crouch, Wave, Punch, Kick, Dance,
   Jump, InjuredWalk, Death2, Threaten), dans cet ordre, en un
   seul .glb (Blender : actions renommées, export glTF Binary).

2) Dépose ce .glb dans  modeles/sources/  (pas ici).

3) Déclare-le dans  src/characters.js  (MODELS), son url sous la
   forme  MODEL_DIR + 'nom.glb'  (le pipeline relit cette forme
   pour connaître l'ordre des modèles). Jamais un chemin qui
   commence par /models/ : il casse le jeu ouvert en file://
   (Electron).

4) Lance, à la racine du dépôt :
      node scripts/modeles.mjs --a-blanc   (essai, rien d'écrit)
      node scripts/modeles.mjs             (écrit ce dossier)
   (étape b par défaut, celle des modèles du jeu ; --etape=a
   donne l'étape sans perte, deux fois plus lourde, à ne pas
   livrer)
   Le pipeline vérifie que les rotations des 18 clips communs du
   nouveau modèle sont identiques au bit près à celles des
   autres ; sinon il s'arrête en nommant le modèle, le clip et
   l'os (le modèle doit alors être reciblé sur le même squelette
   Mixamo).

5) Recharge le jeu. Sans fichier, ou si un fichier manque, les
   PNJ restent procéduraux : tout fonctionne quand même.

NOTE : garde des modèles légers (peu de polygones) : jusqu'à une
cinquantaine de personnages s'affichent en même temps (foule de
M6, arène du multijoueur).
