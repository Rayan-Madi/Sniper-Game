# LINE : le nouveau nom, et une ville sans blocs (conception)

> 26 novembre 2026, après la v2 du trailer. Conception écrite dans le dépôt vidéo ; le plan d'exécution la recopiera dans la branche `line` du jeu, où travailleront les agents.

## 1. La demande et les décisions

Retour de Rayan sur la v2 (26 nov.) :

- « je veux plus de cubique imeuble en bloque etc »
- « le jeu ne se nommera plus Sniper Mais Line genre ligne de visé mais en meme temps ligne de non retour »
- le son du trailer est bon, le début sombre convient : rien à reprendre là.

Décisions du 26 nov. (questions groupées, recommandations retenues) :

| | Question | Décision |
|---|---|---|
| D1 | Ce qu'on corrige | **Le jeu lui-même**, M2 en pilote (la carte du tir du trailer), validé sur captures, puis étendu aux autres cartes. Le trailer est refilmé sur le résultat. |
| D2 | Méthode | **Kit de façades modélisé dans Blender** (déjà installé) et **textures CC0 de Poly Haven**, téléchargées avec l'accord de Rayan (liste et tailles annoncées avant). |
| D3 | Jusqu'où va le renommage | **Tout ce qui se voit.** Les noms techniques restent : dossiers, dépôt GitHub, clés de sauvegarde, rôle « sniper » du PvP. Rien ne casse, aucune sauvegarde perdue. |
| D4 | Écho au titre | Anton dit **« Ils ont franchi la ligne. »** au lieu de « Ils ont dépassé les bornes. » |

Point signalé à Rayan, sans décision attendue : LINE est aussi une messagerie connue, et « LINE Games » un éditeur coréen. Sans gêne pour le portfolio ; à revoir (sous-titre ou graphie) avant toute publication sur une boutique.

## 2. Deux sous-projets, un ordre

- **A. LINE** : petit, indépendant de la carte. Fait en premier.
- **B. Façades, pilote M2** : gros chantier de direction artistique. Il se pose sur la M2 du sous-lot 3b (`lot3-proches`, tâche 3b.9), dont il garde le plan.

| Morceau | Qui | Où |
|---|---|---|
| A, jeu (menu, fenêtre, exécutable, README) | cette session | branche `line` du jeu |
| A, cinématiques (carton du prologue, réplique d'Anton) | session « Reprise du Sniper Game » | branche `cine-v2`, où le prologue est en cours de refonte |
| A, trailer (carton final) | cette session | dépôt Motion-Design |
| A, portfolio (fiche du jeu) | session « Portfolio refonte 2026 » | sa copie, rien de poussé sans Rayan |
| B, kit, textures, M2 | cette session | branche `line` du jeu |
| Fusion de `line` dans `main` | session « Reprise du Sniper Game » | selon sa feuille de route, après 3b |

La branche `line` part de `lot3-proches` (3ab1db0), dans une copie à elle, `C:\Users\shark\Sniper-Game-line` (port Vite 5183, son propre `npm ci`, aucune jonction). Elle reprend `lot3-proches` au fil de 3b.

## 3. Sous-projet A : LINE

### 3.1 Le sens, pour qui écrit

LINE porte trois lignes :

- la ligne de visée : le trait du réticule et la trajectoire de la balle ;
- la ligne de non-retour : Viktor refuse le contrat, ils tuent sa famille, et après le premier tir il ne revient plus en arrière ;
- la liste : des noms barrés, ligne par ligne.

Graphie : **LINE** en capitales dans les titres (comme SNIPER aujourd'hui), « Line » dans le texte courant.

### 3.2 Ce qui change dans le jeu (branche `line`)

- `index.html` : `<title>Line</title>` ; `.menu-title` du menu principal : LINE.
- `electron/main.js` : `title: 'Line'`.
- `package.json` : `build.productName` « Line » (l'exécutable devient `Line.exe`), `nsis.shortcutName` « Line ».
- `scripts/fumee.mjs` : chemin par défaut et messages, `Line.exe`.
- `README.md` : titre LINE, texte courant « Line » ; le mode « Sniper vs Contre-tueur » garde son nom (§3.3).
- Tests à suivre : `tests/electron.fumee.test.js` (chemins `Sniper.exe`), et un garde-fou nouveau, `tests/nom.test.js`. Il vérifie qu'aucun texte visible du menu, de la fenêtre ni du README ne dit plus « SNIPER » comme nom du jeu. Les rôles et le mode PvP sont listés en exceptions. Il est vu rouge sur le code d'aujourd'hui.

**Sauvegardes du livrable Electron** (corrigé le 21 déc. 2026). Electron range les données (et donc `localStorage`, la clé `sniper-save`) dans un dossier nommé d'après `app.getName()` : `productName` en tête du `package.json` de l'application, sinon `name`. electron-builder copie dans `app.asar` un `package.json` dont il retire le bloc `build`, sans y remettre `build.productName` (celui-ci ne nomme que l'exécutable, le raccourci et les artefacts). Le `package.json` du jeu n'ayant pas de `productName` en tête et son `name` valant `sniper-game`, le jeu installé range ses données dans **`%APPDATA%\sniper-game`**, avant comme après le renommage. Il n'y a donc rien à faire dans `electron/main.js`. Une garde de `tests/nom.test.js` vérifie que `name` reste `sniper-game` et qu'aucun `productName` n'apparaît en tête du `package.json` : y toucher déplacerait les sauvegardes des joueurs.

La première version de ce paragraphe disait que le dossier suivait `build.productName`, et faisait fixer par `electron/main.js` un `app.setPath('userData', %APPDATA%\Sniper)`. C'était faux (vérifié dans `node_modules/electron/electron.d.ts`, doc de `getName()`, et `node_modules/app-builder-lib/out/fileTransformer.js`, `cleanupPackageJson`) : cette ligne aurait envoyé le jeu dans un dossier vide, la perte qu'elle voulait éviter. Elle a été retirée, avec ses tests, qui contrôlaient l'hypothèse sur un faux module.

### 3.3 Ce qui ne change pas, et pourquoi

| Reste | Pourquoi |
|---|---|
| `appId` `com.sniper.game` | Identité de l'installeur Windows : la changer installerait un second jeu à côté du premier. |
| Clés `sniper-save`, `sniper-settings` | Sauvegardes et réglages des joueurs. |
| `name` `sniper-game` du `package.json`, sans `productName` en tête | Ils nomment le dossier des données, `%APPDATA%\sniper-game` (§3.2) : y toucher déplacerait les sauvegardes. |
| Dépôt GitHub `Sniper-Game`, dossiers `Sniper-Game-*` | Noms techniques ; les renommer casserait les liens et les chantiers en cours (D3). |
| Rôle « sniper » et mode « SNIPER VS CONTRE-TUEUR » du PvP | C'est un rôle, pas le nom du jeu. |
| « Alors trouvez-moi ce sniper. » (briefing de M6) | Idem : le métier de Viktor. |
| Nom du dossier du trailer (`sniper-trailer`) | Technique. |

### 3.4 Cinématiques (session du jeu, branche `cine-v2`)

Le prologue est en pleine refonte sur `cine-v2` (scène B refaite, vignette rouge de « les bornes » en B8). Changer ses maquettes sur `main` créerait un conflit : tout se fait sur `cine-v2`.

- **Carton titre.** Dans `prologue.html` et `prologue-b.html`, le `.t2` du carton passe de SNIPER à LINE. Le trait `.ln` entre PROLOGUE et le nom y est déjà.
- **Réplique d'Anton.** La ligne `{ label: 'les bornes', ..., say: 'Ils ont dépassé les bornes.' }` devient `{ label: 'la ligne', ..., say: 'Ils ont franchi la ligne.' }`, avec la même durée et les mêmes pauses. La vignette rouge de B8 reste ; seuls son nom et ses commentaires suivent.
- **Scènes et tests.** Les scènes sont régénérées par `scripts/port-maquette.mjs`, jamais éditées à la main. La garde des répliques de la v1 (`tests/briefing/references/repliques-v1.json`, `tests/briefing/scenes.test.js`) change par décision écrite (D4), citée dans le commit. Les constantes `BORNES` de `tests/briefing/prologue-b.test.js` sont renommées.

### 3.5 Carton final du trailer (dépôt Motion-Design)

Le carton « fin » garde sa durée (5 s), sa place et ses deux lignes : « Qui a donné l'ordre ? » et « Un jeu de Rayan Madi ». Seul le titre change, et il gagne **une ligne** :

1. Sur le fond de nuit, le point ambre du réticule est au centre.
2. Le trait horizontal du réticule (papier, 2 px en 1080) part du point et file jusqu'aux deux bords de l'image en 0,6 s. C'est le seul mouvement du carton : la ligne de visée devient la ligne qu'on ne repasse pas.
3. LINE se fait net au-dessus du trait, dans le style Lunette déjà en place : flou de 18 px à 0, échelle de 1,04 à 1, en 0,5 s. Bahnschrift étroite, graisse 300, lettres très espacées.
4. Le coup sonore du titre reste calé sur le moment où le titre devient net.

Même chose en 9:16, trait bord à bord. Rendus renommés `line-trailer-16x9.mp4` et `line-trailer-9x16.mp4`, la v2 archivée dans `renders/v2/`. Un test du montage vérifie qu'aucun texte du trailer ne dit SNIPER. Ce carton ne demande aucun refilm : il peut partir tout de suite.

### 3.6 Portfolio (session « Portfolio refonte 2026 »)

- **Change** : le nom affiché du jeu devient « Line » dans `mesprojets.html` et `index.html` (titres `h2` et `h3`, `data-title`, `aria-label`, nom de la galerie : SNIPER devient LINE).
- **Restent** : les identifiants `#sniper` et `data-project="sniper"` (liens et tests), et le lien GitHub (dépôt inchangé).
- **Hors périmètre** : le CV en PDF, que Rayan régénère lui-même, et la description du dépôt GitHub. C'est une publication, donc son accord d'abord.

Rien n'est poussé ni déployé sans Rayan.

## 4. Sous-projet B : façades, pilote M2

### 4.1 Ce que « cubique » veut dire ici

Diagnostic sur la planche de 3b.9 (`shots/3b/3b.9/planche-avant-apres-moyen.png`, copie reprise). La M2 refaite n'a plus de sol quadrillé, mais :

- ses immeubles sont des boîtes à arêtes vives, d'une couleur unie par façade ;
- ses fenêtres sont des aplats collés à 5 cm du mur, jaunes quand elles sont allumées ;
- ses toits sont plats et vides ;
- aucune matière : ni brique, ni enduit, ni pierre ;
- toutes les silhouettes sont des parallélépipèdes.

### 4.2 Les leviers, du plus visible au plus fin

1. **Silhouette** : toits en zinc à la mansarde avec lucarnes, ou terrasse à parapet et couvertine. Plus des souches de cheminée, des antennes et un édicule d'ascenseur. Le haut des immeubles est ce que la lunette voit le plus depuis le toit du poste.
2. **Profondeur** : fenêtres en creux (embrasure de 20 cm) avec encadrement, appui et volets ou garde-corps. Puis bandeaux d'étage, corniche, soubassement, chaînes d'angle et balcons filants.
3. **Matière** : textures PBR (couleur, normale, rugosité) d'enduit, de brique, de pierre, de zinc et de pavés. La teinte varie par immeuble, avec une salissure en pied de façade.
4. **Lumière** : une fenêtre allumée suggère une pièce (rideau, plafonnier, teinte chaude ou froide) au lieu d'un aplat jaune. Le taux reste à 45 %, comme aujourd'hui.
5. **Encombrement** : descentes d'eau, climatiseurs, enseignes. Règle de 3b : rien ne flotte, tout touche le mur.

### 4.3 Approches pour poser le kit

| | Approche | Pour | Contre |
|---|---|---|---|
| **1 (retenue)** | **Une peau sur le plan de 3b.** Les cartes gardent leurs volumes, leurs ancres et leurs solides. `immeuble()` reçoit un style, et le kit habille la boîte de modules instanciés. | Le plan de 3b et ses tests (lignes de tir, solides, postes) ne bougent pas. Aucun conflit quand 3b avance. Peu d'appels de rendu. Les autres cartes changent par une option. | Les volumes restent des boîtes : la silhouette passe par les toits et les saillies. |
| 2 | Immeubles entiers modélisés dans Blender, carte par carte | Le meilleur rendu immeuble par immeuble | Le plan est refait dans Blender et casse au moindre changement de 3b. Plus lourd, plus long. |
| 3 | Façades en code seul, avec les textures | Aucun Blender | Moins de relief : retombe vite dans la boîte texturée. |

### 4.4 Architecture (approche 1)

- **Le kit, `outils/blender/kit-facades.py`.** Un script Python lancé par Blender 5.2.3 portable en ligne de commande (`blender --background --python ...`). Il est déterministe et versionné, pour refaire le kit à l'identique.
  - Il écrit `modeles/sources/kit-facades.glb` : des modules nommés, sur une grille de travées de 2,4 m et d'étages de 3 m, origine au nu du mur.
  - Modules : fenêtre (allumée et éteinte), trumeau, angle, bandeau, corniche, soubassement, porte d'immeuble, balcon, mansarde et lucarne, parapet, cheminée, descente d'eau, climatiseur.
  - Le serveur MCP de Blender sert à regarder le kit ; la ligne de commande suffit à le produire.
  - Un GLB sans compression, s'il tient sous 400 kB ; la compression meshopt reste au lot 5.
- **Les textures, `public/textures/decor/`.** Cinq matières Poly Haven (CC0) :
  - enduit, brique, pierre de taille, zinc, pavés ;
  - téléchargées en 1K, converties en WebP 1024², trois cartes par matière (couleur, normale, rugosité) ;
  - un `LICENCE.txt` cite la source de chacune.

  La liste exacte et les tailles sont soumises à Rayan avant tout téléchargement.
- **Le placement, `src/maps/facades.js`.**
  - **Partie pure** (ni three ni DOM), testée sous vitest : `planFacade({ w, h, d, faces, style, graine, premierEtage })` rend la liste des modules placés (module, position, rotation, variante, allumée ou non). Les tirages sont faits d'un trait avant de créer le moindre objet, comme `fenetres()` de 3b.3.
  - **Partie rendu** : `construireFacades(plans, kit, qualite)` crée un `InstancedMesh` par module et par matière pour toute la carte.
- **`immeuble()` de `src/maps/prims.js`.** Il reçoit `options.style` (`'enduit'`, `'brique'` ou `'pierre'`). Sans style, rien ne change : le menu garde ses octets, les cartes non converties aussi.
- **Collision.** Le corps de l'immeuble reste la boîte solide d'aujourd'hui, en matière pierre : la balistique, les solides et les lignes de tir de 3b sont intacts. Les modules à moins de 15 cm du nu du mur (embrasures, encadrements, bandeaux) ne sont pas solides. Ceux qui saillent plus loin (balcons, corniches, mansardes) portent une boîte simple, solide et fusionnée, de leur matière. La balle ne traverse donc jamais un balcon visible.
- **Chargement et mémoire.**
  - Le kit et les textures se chargent avec la mission, jamais au démarrage (règle du lot 5). Ils sont montés et compilés sur l'écran noir du briefing (précompilation du lot 1).
  - Géométries et textures du kit sont marquées partagées (`markShared`), comme les modèles. Les `InstancedMesh` sont libérés par `clear()`.
- **Qualité.**
  - Haut et Moyen : le kit entier.
  - Bas : sans encombrement (descentes, climatiseurs, antennes), et sans cartes de normales.

### 4.5 Le pilote : M2

- Les quatre `immeuble()` de la place prennent chacun un style.
- L'immeuble du poste aussi : son parapet et son muret se voient au bas de la vue de départ.
- La boucherie, montée à la main, garde sa vitrine, son auvent et son enseigne. Ses étages reçoivent les fenêtres, la corniche et la mansarde du kit.
- La place pavée passe aux pavés texturés, avec des flaques plus lisses qui renvoient les lampadaires (la nuit de M2).
- Plan, ancres, zones, sorties et poste ne bougent pas.

### 4.6 Budgets (M2, vue de départ)

| Mesure | Plafond |
|---|---|
| Triangles ajoutés par le décor, en Moyen | ≤ 120 000 |
| Triangles ajoutés par le décor, en Bas | ≤ 60 000 |
| Appels de rendu ajoutés, en Moyen | ≤ 30 |
| Kit et textures livrés | ≤ 2,5 Mo |
| Bundle principal | inchangé (le code du kit va dans le morceau des cartes) |
| `node scripts/memtest.mjs --check` | vert en Moyen et en Bas |

### 4.7 Tests (TDD, chaque témoin vu rouge)

- `planFacade` :
  - les fenêtres tombent sur la grille et alignées sur `premierEtage` ;
  - aucun module ne déborde d'un angle ni du toit ;
  - tout module touche le mur (rien ne flotte) ;
  - même graine, même plan ;
  - toutes les faces demandées sont habillées, et aucune autre ;
  - les saillies de plus de 15 cm ont leur boîte solide.
- Rendu :
  - nombre d'appels et de triangles du décor de M2 sous les plafonds de §4.6 ;
  - `immeuble()` sans style identique à aujourd'hui ;
  - kit et textures marqués partagés.
- Les tests de 3b restent verts sans retouche (`maps.postes`, `maps.solid`, `missions`, `pitch`) : c'est la preuve que le plan n'a pas bougé.

### 4.8 Validation par Rayan, puis extension

Une planche avant et après lui est envoyée, avec trois vues :

- la vue de départ ;
- la lunette ×6 sur les frères ;
- le cadre du plan p5 du trailer.

Son verdict décide de la suite. L'extension a chacune sa conception, hors de ce document :

1. M1 et M6, les deux autres villes de 3b.
2. La rue figée du menu. Elle est visible au démarrage : le chargement y est à trancher avec la règle du lot 5.
3. Le port de M3, la base de M4 et le convoi de M5, avec 3c et 3d. Ils demandent d'autres kits : conteneurs, bâtiments militaires, roche.

### 4.9 Le trailer après le pilote

Le plan p5 est refilmé sur la nouvelle M2, puisque 3b y a déjà déplacé le poste et les frères (Luc à 48 m). La branche `trailer` reprend `line`. La procédure de refilm est dans `docs/journal.md`, et l'image d'impact affichée par la capture est reportée dans `IMAGE_IMPACT`.

## 5. Coordination, machine, quota

- **Session « Reprise du Sniper Game »** : prévenue dès la validation de cette conception, avec les mots de Rayan (D1 à D4). Elle porte le §3.4 sur `cine-v2` et la fusion de `line` dans `main`. Cette session ne touche à aucune autre copie du jeu.
- **Machine partagée** :
  - tests par `verrou.sh tests`, tout Chrome par `verrou.sh chrome`, `--maxWorkers=2` ;
  - `BASE_URL=http://localhost:5183/`, un seul Chrome ;
  - Blender en ligne de commande, basse priorité ;
  - tout s'arrête si Rayan a besoin de son PC.
- **Quota** : 72 % de l'hebdomadaire au 26 nov. vers 17 h, remise à zéro le dimanche 29 nov. à minuit.
  - A et le carton du trailer partent tout de suite.
  - Le pilote B avance à un agent à la fois et s'arrête à 88 %, pour reprendre après la remise à zéro.

## 6. Risques

| Risque | Parade |
|---|---|
| Serveur MCP de Blender injoignable | Le script en ligne de commande produit le kit ; le MCP ne sert qu'à regarder. |
| Le kit ne tient pas les budgets | Bas sans encombrement ; modules simplifiés au-delà de 60 m (un seul niveau de détail, choisi par distance au montage). |
| 3b retouche encore M2 | La peau ne lit que les volumes : `lot3-proches` est reprise dans `line` à chaque étape, et ses tests restent la référence. |
| Sauvegardes du livrable perdues au renommage | Dossier de données d'Electron fixé sur l'ancien nom (§3.2), sous test. |
| Textures trop lourdes pour un PC moyen | 1024² au plus, WebP, mipmaps ; en Bas, sans normales. |

## 7. Fini quand

- **A, côté jeu** : le menu, la fenêtre, l'exécutable et le README disent LINE ; `tests/nom.test.js` et la garde des sauvegardes Electron sont verts (témoins rouges notés) ; la suite complète est verte.
- **A, ailleurs** : la session du jeu a reçu le §3.4 ; le trailer est rendu avec LINE, en 16:9 et 9:16, et envoyé à Rayan ; la session du portfolio a reçu le §3.6.
- **B, le pilote** :
  - la M2 est habillée, sous les budgets du §4.6 ;
  - les tests de 3b sont verts sans retouche ;
  - `memtest --check` est vert ;
  - la planche du §4.8 est envoyée, et Rayan a donné son verdict.
