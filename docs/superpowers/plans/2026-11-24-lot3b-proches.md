# Lot 3, sous-lot 3b : missions proches, M1, M2, M6 et le menu (plan d'exécution)

> **Pour les agents :** exécuter tâche par tâche, en TDD (superpowers:test-driven-development) : chaque test de comportement est écrit d'abord, lancé et **vu rouge sur son témoin nommé** (le code d'aujourd'hui, les données d'aujourd'hui, ou l'ancien comportement remis le temps d'une passe ; une fonction absente ne compte pas), puis le code, puis le test vert. Chaque tâche est relue (conformité à ce plan et à la spec, puis qualité) avant la suivante ; quand ce plan et la spec diffèrent, sa section « Écarts à la spec » tranche (le relecteur de conformité la lit avant chaque tâche). superpowers:verification-before-completion avant chaque commit, superpowers:requesting-code-review pour la relecture finale de la branche. Cases `- [ ]` pour le suivi, cochées au fil de l'eau ; journal de chantier dans `.superpowers/sdd/AAAA-MM-JJ-lot3b/progress.md` (hors dépôt, date du départ), une entrée par étape faite, pour reprendre après une coupure. Le rapport de chaque tâche donne les témoins vus rouges (commande, nombre de rouges, message), les mesures et les captures produites.
>
> **Version.** Écrit le 31 octobre 2026 hors dépôt, en lecture seule du code de `lot3-socle` figé au commit `4b6e4e8` (S0, A1 à A4 et K0 faits) ; révisé deux fois après relecture (révisions 1 et 2 du 24 novembre 2026 ; versions d'avant gardées dans `historique/lot3b-plan.v1.md` et `historique/lot3b-plan.v2.md`), puis mis en cohérence avec les plans de 3c et 3d par l'intégrateur le 24 novembre 2026 (version d'avant : `historique/coherence/lot3b-plan.md`), puis corrigé après le contrôle du même jour (`controle-2026-11-24.json` ; version d'avant : `historique/controle-2411/lot3b-plan.md`), dont la sacoche de Luc posée en 3b.10 (décision 10, première lecture, recommandation appliquée le 24 novembre 2026 en attendant la réponse de Rayan, `decisions-rayan.md`). Depuis la tête figée, A5 (`d5abe63`), A6 (`1e0f5d3`) et A7 (`02ba13b`, relue en `9a5323c`) sont commitées sur `lot3-socle` : la forme réelle de leurs données (`casting.gardes { nombre, modele, teinte }` d'A6 ; `fiche { ordre, entrees }` et `shadowRole: m.marqueurs ? 'cible' : 'civil'` d'A7) et leurs précisions dans la spec (§2 « 3a ») sont reprises ici ; A8 et A9 restent à venir. Les numéros de ligne cités le sont à `4b6e4e8` : ils se revérifient au départ (tâche 3b.1), en cherchant par nom de fonction. Ce qui viendra de A8 et A9 est marqué **(après A5..A9 : à revérifier à la fusion de 3a)**. Règle du relevé, commune aux trois plans du lot 3 : si seul un nom a changé, remplacer le nom dans la tâche, jamais le comportement testé ni ses valeurs (correspondance écrite au journal) ; si une forme de données, un fichier ou un point d'accroche diffère de ce que le plan décrit, s'arrêter avant la tâche touchée et le dire à l'intégrateur.
>
> **Dans le dépôt depuis le 24 novembre 2026 (tâche 3b.1).** Cette copie versionnée fait foi à partir de la tâche 3b.1 (cases cochées au fil de l'eau) ; la version hors dépôt (`.superpowers/sdd/2026-10-29-plans-lot3/lot3b-plan.md`) n'est plus mise à jour. Les chemins `historique/…`, `controle-2026-11-24.json` et `restes-mineurs-2026-11-24.json` cités ici sont ceux de ce dossier hors dépôt. Ajouts de la mise au dépôt : la section « Relevé de départ (tâche 3b.1, 24 novembre 2026) », qui donne le code de `main` à `a2e3fca` en face de ce que ce plan en attendait (noms réels d'A8, lignes retrouvées, chantiers fusionnés ou non) et les restes des relectures du socle que 3b reprend, tâche par tâche ; les restes mineurs du contrôle du 24 novembre 2026 qui concernent 3b, appliqués dans 3b.10 (hauteur de la sacoche sur le personnage procédural, portée de `tests/campaign/fiche.test.js`, commentaire de `BRIEFINGS`). Chaque tâche lit ce relevé avant de commencer : quand il contredit un numéro de ligne ou un nom cité plus bas, il prime.

**Spec (fait foi) :** `docs/superpowers/specs/2026-10-11-lot3-distances-missions-design.md`, à lire en entier avant toute tâche ; pour ce sous-lot : §2 « 3b Missions proches » (choix, tests, critères de fin), §3 lignes M1, M2 et M6, §4 décisions 1, 2, 4, 6, 7, 8 et 10, §5 risques 2 à 9 ; pour les briques consommées : §2 « 3a Socle » et ses précisions des tâches A2 à A7 (données de mission et ancres, profil de caméra, balistique et `dernierTirMortel`, zoom, casting, identification). Rapports d'étude (sources des renvois [R-Mx]) : `.superpowers/sdd/2026-10-07-reprise/lot3/mission-m1.md`, `mission-m2.md`, `mission-m6.md`, `synthese.md`. Coordination : `.superpowers/sdd/2026-10-28-conceptions/feuille-de-route.md` (§1 fichiers partagés, §2 règles, §3 ordre de fusion, étape 7, §5 décision H3) et `decisions-rayan.md` (décisions de Rayan, à appliquer, dont le go du 31 octobre : pour toute question ouverte d'un plan, la recommandation). Plan modèle : `docs/superpowers/plans/2026-10-15-lot3a-socle.md`.

**But :** M1, M2 et M6 deviennent les missions que leurs briefings promettent : postes en hauteur hors du décor (toit d'en face en M1, toit de 18 m en M2, atelier sous verrière en M6), distances de l'annonce (31,1 m, 45,4 m en oblique pour 42 m, 37,7 m), nuit lisible sans marqueur (lumières réglées en candelas), signes du briefing joués (Markov qui téléphone avec son garde du corps, les frères qui ne se quittent pas et dont le survivant file par la ruelle, le commanditaire qui ne danse pas et téléphone parmi 24 invités aux rôles fixes, derrière une baie vitrée), consignes d'Anton jouables (« Il décroche », UNE BALLE, « Enchaîne, < 2 s », l'appel de 90 s, la fuite par la porte) ; le menu garde son décor figé à l'unité près. Les briques faites ici (contrôle de poste, téléphone à l'oreille, routines suiveur et appel, mentions du rapport, budgets des missions, accessoire tenu sur un os) sont livrées à 3c sous la forme fixée par la section « Contrat livré à 3c et à 3d », que 3c et 3d étendent sans les recréer.

**Architecture :** les règles nouvelles vivent dans des modules purs testés sous jsdom (`src/campaign/apparitions.js`, `routines.js`, `party.js`, `mentions.js`, `panique.js`), les vérifications de carte dans `src/maps/controle.js` (three seulement), la pose du téléphone dans `src/gfx/phonePose.js` ; les cartes `src/maps/m1-rue.js`, `m2-place.js`, `m6-fete.js` sont réécrites avec quelques primitives de plus dans `src/maps/prims.js` (fenêtres fusionnées, lampe en candelas, panneau de texte, blocs fusionnés), fusionnées par `src/maps/geometries.js` (fusion maison, sans module interdit au démarrage) ; les données vont dans `src/campaign/missions/m1.js`, `m2.js`, `m6.js` ; `src/npc.js` gagne une seule accroche de routine, le téléphone, la réaction à suite, la fuite vers un point et un accessoire tenu sur un os (la sacoche de Luc) ; `src/main.js` ne fait que câbler, en morceaux courts. `src/maps/menu.js` n'est jamais touché.

**Pile :** Three.js 0.185 (r185), Vite 8, Vitest 5 (jsdom ; `@vitest-environment node` pour les tests qui chargent les GLB), Node 22, Windows + Git Bash, Chrome sans interface pour les mesures, les captures et les parcours (SwiftShader pour les captures comparées à l'octet, carte graphique pour les parcours et les mesures `--gpu`), livrable Electron non touché.

## Contraintes globales

**Communes aux trois plans du lot 3 (3b, 3c, 3d), écrites à l'identique dans chacun :**
- Celles des lots 0 à 3 (plans `2026-10-07-lot0-corrections.md`, `2026-10-07-lot1-socle-technique.md`, `2026-10-09-lot2-le-tir.md`, `2026-10-15-lot3a-socle.md`) : **témoin rouge** pour tout test de comportement (une fonction absente ne compte pas) ; raccourcis clavier en **`e.code`, jamais `e.key`** (clavier AZERTY) ; scènes de cinématique générées (`src/briefing/scenes/*.js`) et maquettes jamais éditées à la main (aucun sous-lot du lot 3 n'en touche : la décision 3 passe par B15 du bar) ; commits en français dans le style du dépôt, **sans trailer ni attribution**, auteur `Rayan Madi <madirayan75015@gmail.com>` ; **aucun tiret cadratin (U+2014) neuf**, ni dans le code, ni dans les textes du jeu (`tests/texts.test.js`), ni dans les données, les docs et les commits ; une ressource marquée partagée n'est jamais libérée ; `node scripts/memtest.mjs --check` vert en Moyen et en Bas à la fin de chaque tâche qui crée des ressources (critères du lot 1, ou du lot 5 s'il est fusionné, et budgets des missions de `checkBudgets`, 3b.1) ; effets atténués respectés ; rien de payant, voix en bips.
- Valeurs de ressenti dans `src/shot/tuning.js` (une ligne de commentaire par valeur) ; données par mission dans `src/campaign/missions/` (modules purs : ni three, ni DOM) ; décor dans `src/maps/`. Chaque champ de mission ajouté est décrit dans l'en-tête de `src/campaign/missions/index.js` et relu par `defautsDeForme` (`tests/campaign/missions.test.js`), dans la tâche qui l'ajoute (forme attendue, et une valeur fausse refusée).
- **Aucun `Math.random` de plus quand aucune option neuve n'est passée** (ordre des tirages du PvP, gardé par `tests/pvp/tirages.test.js` d'A6 ; feuille de route §1.2, conflit 8) : seuls tirent au hasard les PNJ, cartes et modules qui reçoivent une option neuve ; le convoi de M5 n'en tire jamais.
- Le soleil (la lune) d'une mission se règle uniquement dans le champ `profil` de sa mission, jamais par sa carte (spec §2, précisions de A3).
- **Démarrage et chargement à la demande** (lot 5) : aucun module de `INTERDITS_AU_DEMARRAGE` (`scripts/budgets.js` ; `BufferGeometryUtils` depuis G2) importé statiquement par une carte ou par un module qu'elle importe : les cartes sont au démarrage jusqu'à L5-J4 (`MAP_BUILDERS`, importé par `src/main.js`). Toute fusion de géométries du décor passe par `fusionnerGeometries` de `src/maps/geometries.js` (créé en 3b.3, consommé par 3c et 3d). Aucune carte importée hors de `src/maps/index.js`, aucune donnée de mission hors de `src/campaign/missions/index.js` ; `main.js` n'importe directement ni un `mN.js`, ni rien de `src/bar/` (règle de J4). `node scripts/poids.mjs --check` vert à la fin de chaque tâche qui touche `src/maps/` ou les imports de `src/main.js`, dès qu'il est dans `main` (sous le verrou des tests : il construit le jeu).
- **Postes** (règle posée par 3b, valable pour toute carte du lot) : l'œil n'est dans aucun solide et aucun solide n'est à moins de near + 0,1 m (`oeilDegage`, 3b.2, par boîtes englobantes ; `oeilDegageParRayons`, 3c.6, par 26 rayons, quand un solide en anneau ou en relief englobe l'œil sans l'approcher : garde-corps de M4, colline de M5) ; près d'un œil (moins de 3 m), aucun solide fusionné (`fusionnesPres`) ; chaque mission réécrite a son entrée dans `tests/maps.postes.test.js` (M1, M2, M6 en 3b ; M3, M4 en 3c ; M5 en 3d).
- **Lignes droites** (règle posée par 3b) : un PNJ mené par une routine (suiveur, appel, navette, départ vers un point) ou par une fuite vers un point avance en ligne droite, sans contournement : chaque carte garantit que ces segments sont libres d'obstacles élargis de 0,35 m (`cheminsLibres`, entrée de la mission dans `tests/maps.postes.test.js`).
- **Tests qui exécutent des fonctions de `main.js` telles quelles** (`executer([…], portee)` de `tests/gfx/mainSource.js`, portée fermée : un nom absent lève une `ReferenceError`). À la tête de `lot3-socle` (`23cc56e`) : `tests/campaign/main.casting.test.js` (A6 : `mountLevel` ; `resolveBullet` et `roleDe`, cadenas de M3), `tests/campaign/main.identification.test.js` (A7 : `mountLevel`), `tests/campaign/main.fiche.test.js` (A7 : `startLevel`, `killTarget`), `tests/shot/main.ballePerdue.test.js` (A4 : `resolveBullet`, `roleDe`, `fleeNearby`, `reactNearby`, `checkGuardAlert`), `tests/shot/main.vueDuTir.test.js` (A4 : `shoot`, `rayonDuReticule`, `aimMissionCamera`, `syncFov`), `tests/shot/main.zoom.test.js` (A5 : `zoomALaMolette`) ; A8 en ajoutera (relevé de départ : `git grep -n "executer(\[" -- tests`). Chaque tâche qui fait appeler à une de ces fonctions un nom neuf l'ajoute à leur portée (le vrai module, jamais une doublure qui changerait ce qu'ils vérifient) ; un témoin de câblage (`sans(…)`, `remplace(…)`) dont la chaîne quitte `main.js` passe sur le source du module qui la reçoit, la chaîne relue telle que ce module l'écrit, revu rouge une fois ; un témoin dont la mission devient une exception voulue (son assertion y tiendrait sans la mutation) passe sur une mission sans exception, revu rouge une fois (rôle d'ombre d'A7 : de M4 à M2, 3c.10). Leurs assertions ne se relâchent jamais : une exception voulue y est nommée, avec son test (ombre des officiers de M4, 3c.10 ; ombre de Kessler, 3d.4 ; victimes du cadenas en silhouettes, 3c.13).
- **Questions pour Rayan et écarts** : chaque recommandation est appliquée (go du 31 octobre 2026, `decisions-rayan.md`) et inscrite au §4 de la spec comme décision, avec sa tâche, dans le commit du plan (première tâche du sous-lot), au premier numéro libre du §4 (attendus : 12 à 17 pour 3b, 18 à 23 pour 3c, 24 à 29 pour 3d ; revérifiés au départ de chacun) ; une réponse différente de Rayan change la tâche et la décision dans le même commit. Ce qui touche une décision déjà prise (décisions 1 à 11 de la spec ; toute décision de `decisions-rayan.md` : O1 à O3, H1 à H10, G1 à G9, T1 à T5 et le Bloc, dont CIN D6, poste de M1, trois portiques et coupe à 15°) s'applique à la lettre et ne se tranche pas par le go ; une lecture que `decisions-rayan.md` note appliquée en attendant la réponse de Rayan (sacoche de Luc, décision 10, première lecture, 24 novembre 2026 : 3b.10) s'applique telle quelle, et une réponse différente de Rayan change la tâche, par l'intégrateur. Les écarts à la spec vont dans les précisions du sous-lot (spec §2), chacun avec sa raison.
- **Machine partagée** (PC de Rayan, autres chantiers en même temps) :
  - tout Chrome sans interface (captures, `memtest`, `verif-mission`, sonde, `perf-image`, scripts CDP) passe par le verrou, **un seul sur la machine** : `BASE_URL=http://localhost:5173/ bash C:/Users/shark/Sniper-Game-reprise/.superpowers/sdd/verrou.sh chrome "reprise 3x.<n>" -- <commande>` ; le verrou `chrome` est repris au bout de 2 700 s : aucune commande passée sous lui ne dure plus de 40 minutes (une passe plus longue se coupe en plusieurs appels) ;
  - la suite complète, le build et `poids.mjs` passent par `bash C:/Users/shark/Sniper-Game-reprise/.superpowers/sdd/verrou.sh tests "reprise 3x.<n>" -- npx vitest run --maxWorkers=2` (`-- npx vite build`, `-- node scripts/poids.mjs --check`), deux au plus sur la machine ; un seul fichier de test se lance sans verrou, toujours avec `--maxWorkers=2` ; dans les commandes des plans, `…/verrou.sh` et `$V` abrègent `C:/Users/shark/Sniper-Game-reprise/.superpowers/sdd/verrou.sh` ;
  - **`BASE_URL` toujours explicite** (`http://localhost:5173/`) ; le serveur Vite de la copie tourne sur **5173** (configuration `sniper-dev` de `.claude/launch.json`, port réservé à cette copie par la feuille de route, §2.1) : réutilisé s'il tourne, lancé sinon par cette configuration, jamais arrêté par une tâche ; avant une passe Chrome, vérifier qu'il répond (`curl -s -o /dev/null -w '%{http_code}' http://localhost:5173/` vaut 200) ; le port 5193 (maquettes de la copie) ne sert qu'au serveur temporaire de 3c.15, arrêté après ;
  - **jamais de port de débogage Chrome fixe** (`--remote-debugging-port=0`, port relu dans `DevToolsActivePort`), profil jetable supprimé ; après une veille du PC, chercher et tuer les Chrome sans interface orphelins avant de relancer une mesure ;
  - la copie de Rayan `C:/Users/shark/Sniper-Game-jeu` et le port 5180 ne sont **jamais** touchés ;
  - processus de travail en priorité basse (`.superpowers/sdd/basse-priorite.ps1`) ; si la machine rame ou que Rayan joue, tout arrêter et le noter au journal du sous-lot ;
  - `node_modules` jamais en jonction ; aucun `npm install` ; aucun téléchargement.

**Propres à 3b :**
- Pas d'`InstancedMesh` dans 3b (`src/gfx/dispose.js` ne les libère pas encore : c'est 3c.1) ; les répétitions sont **fusionnées** par `fusionnerGeometries` (3b.3), un maillage ordinaire par matière, marqué `userData.fusionne`. Près d'un poste, chaque solide garde son maillage (la vérification de l'œil lit leurs boîtes) ; l'entrée de chaque mission de `tests/maps.postes.test.js` le contrôle. Calculé pour ce plan : les linteaux fusionnés les plus hauts des façades des postes sont à 3,6 m de l'œil en M1, 4,2 m en M2 et 4,2 m en M6.
- Les routines, le téléphone et la fête ne tirent au hasard que pour les PNJ qui les ont.
- Dans la suite du plan, `…/verrou.sh` abrège le chemin du verrou ; le nom de la tâche passé au verrou est `"reprise 3b.<n>"`.

## Dépendances et ordre

**Ordre de fusion** (`feuille-de-route.md` §3, commun aux trois plans du lot 3) : 1, socle des cinématiques (C0 à C5) ; 2, fumée Electron du lot 5 (E1) ; 3, **3a** (`lot3-socle`, S0, A1 à A9 et K0) ; 4, P0 du lot 6 ; 5, étape 1 du bar (B0 à B13 : `src/bar/renseignements.js`, `state.m5`) ; 6, phases 0 et 1 du lot 5 (G1, G2, J1, E2, puis G3, N1, N2, D1, D2, J2) ; 7, **3b** ; 8, scènes des cinématiques (C6 à C15, C17 partiel) ; 9, **3c** ; 10, **3d, avec B18** ; 11, étape 2 du bar (B14 à B17, B19), juste après 3d. Les étapes 3, 7, 9 et 10 gardent leur ordre ; 1, 2, 5 et 8 peuvent glisser l'une par rapport aux autres. Chaque sous-lot part de `main` tel qu'il est à son départ et relève ce qui y est fusionné (« À revérifier au départ ») ; une fusion d'un autre chantier passée pendant un sous-lot entre dans sa branche par une fusion de `main` dans la branche, à la frontière d'une tâche, jamais au milieu, et toujours avant l'avance rapide finale (voir « Critères de fin »). Chaque sous-lot est fusionné en avance rapide dans `main` par l'intégrateur, puis poussé par lui ; le suivant ne démarre qu'après.

**Base.** `main` après la fusion de 3a (étape 3) et des étapes qui précèdent 3b (1, 2, 4, 5 et 6), **telles qu'elles sont fusionnées au moment du départ** ; l'étape 6 (lot 5 : G1, G2, G3, N1, N2, D1, D2, J2) est souhaitée avant les captures de 3b (sinon le comparateur du lot 5 jugera ces captures après coup, voir 3b.16). **Branche** `lot3-proches`, créée depuis `main` dans la copie `C:/Users/shark/Sniper-Game-reprise` (`git switch -c lot3-proches main`, une fois `lot3-socle` fusionnée par l'intégrateur). **3b est l'étape 7** : il ouvre K14 (kill-cams de M1, M2, M6) et la vérification C17 des cinématiques (poste de M1, décision D6 des cinématiques) ; 3c (étape 9) ne démarre qu'après la fusion de 3b.

**Premier commit de la branche :** la tâche 3b.1 (ce plan rangé dans `docs/superpowers/plans/<date>-lot3b-proches.md`, écarts reportés dans la spec, décisions 12 à 17 inscrites au §4 au premier numéro libre ; contraintes globales).

**À revérifier au départ (tâche 3b.1)**, et à noter au journal :
1. Les lignes citées ici, cherchées par nom de fonction dans le `main.js`, `npc.js`, `prims.js`, `missions/index.js`, `hitzones.js`, `memtest.mjs`, `capture-mission.mjs` et `verif-mission.mjs` du moment.
2. Les interfaces de 3a consommées (tableau ci-dessous) : nom réel, signature, forme des données (règle du relevé, en tête de ce plan). Les tests qui exécutent des fonctions de `main.js` telles quelles (contraintes globales), relevés par `git grep -n "executer(\[" -- tests`, avec la portée de chacun.
3. Les fusions des autres chantiers : lot 5 (G2 : `BufferGeometryUtils` dans `INTERDITS_AU_DEMARRAGE` et `node scripts/poids.mjs --check`, vert ou non sur `main`, noté ; 3b.3 n'importe que `src/maps/geometries.js` ; G3 : comparateur des captures ; N2 : les seuils de triangles de M6 du memtest deviennent 0,8 M en Bas et 1,0 M en Moyen, plus l'étape `M6-x4` ; modèles compressés : compteurs `geometriesModeles` et `texturesModeles` changés ; **D1** : `modelesDeLaMission(mission)` de `src/campaign/modeles.js` lit-il `casting.fete.modeles` (sinon 3b.12 l'étend, avec son test) et `spawnCharacter` lève-t-il une erreur pour un modèle non déclaré ; **D2** : `scripts/capture-mission.mjs`, `scripts/memtest.mjs` et `scripts/verif-mission.mjs` attendent l'ensemble de modèles de la mission demandée après le clic : les options neuves de 3b (`ZOOM`, `VISER`, `ATTENDRE`, `--menu`, scénarios) s'ajoutent après cette attente ; **J2** : cinématiques chargées à la demande, sans effet sur 3b sinon le temps de `rebriefFromPause`) ; lot 6 P0 (`src/pvp.js` devenu `src/pvp/index.js` : `tests/maps.menu.test.js` lit le nouveau chemin) ; étape 1 du bar (`src/gfx/batcher.js` existe ; 3b ne s'en sert pas, voir 3b.3) ; socle des cinématiques (sans effet sur 3b).
4. Le premier numéro libre du §4 de la spec (12 attendu : la spec s'arrête à la décision 11, et 3a n'en ajoute pas d'après son plan) : les décisions de ce plan le prennent.
5. La lecture de la décision 10 (sacoche de Luc) telle que la spec la note, réponse de Rayan à la question de la tâche A9 du plan de 3a : ce qu'elle change, au relevé de 3b.1.

**Interfaces de 3a consommées** (noms tirés du plan de 3a et de la spec §2 ; **(après A5..A9 : à revérifier à la fusion de 3a)**) :

| Brique | Ce que 3b attend | Utilisé par |
|---|---|---|
| A5, zoom | `zoom { depart, min, max }` de la mission, lu au montage (`setZoom(m.zoom.depart, { instant: true })`) et à la molette ; Lunette : `max × (1 + 0,15 × niveau)` | 3b.11 (M6 part à ×3) |
| A6, casting (commité : `1e0f5d3`, vu à `fcb5151`) | `spawnCharacter(type, { model, strict, teinte, teinteMaillage })` ; option `casting: { model, strict, teinte, teinteMaillage }` du `NPC` et `shadowRole` explicite ; `casting.cibles[i]` : `{ modele, femme, teinte?, teinteMaillage?, place?, routine? }` (le sexe du personnage de secours vient de `femme`, sans tirage : `female: c.femme`) ; **`casting.gardes: { nombre, modele?, teinte? }`** (`defautsDeForme` refuse un nombre seul ; `mountLevel` boucle sur `gardes.nombre` et passe `modele`, `teinte` à chaque garde) ; `casting.civils.exclure` (modèles exclus des civils) ; casting des cibles nommées de M1, M2 et M6 posé (spec §3, décision 6) ; `tests/campaign/main.casting.test.js` exécute `mountLevel` tel quel (contraintes globales) | 3b.4 (entrées des gardes), 3b.7, 3b.9 (vérifié), 3b.12 (modèle et teinte par invité) |
| A7, identification (commitée : `02ba13b`) | `marqueurs` (M1 seulement) et ombre « civil » des cibles de M2 à M6 (`shadowRole: m.marqueurs ? 'cible' : 'civil'` dans `mountLevel`, gardé par `tests/campaign/main.identification.test.js`, qui exécute `mountLevel` tel quel) ; `fiche { ordre, entrees }`, une entrée `{ cibleId, nom, role, signe, portrait }` par cible (`src/campaign/fiche.js`, `portrait(nom)` de `src/campaign/portraits.js`), titre « DOSSIER 0n » ; `startLevel` et `killTarget` gardés par `tests/campaign/main.fiche.test.js` | 3b.4, 3b.8, 3b.10, 3b.12 (textes) |
| A8, réaction, fuite, fenêtres, radio, fin | `sorties` et `abris` (noms d'ancres) avec échec à l'arrivée d'une cible (rayon d'atteinte noté `r`) ; **réaction** = min(son à `d/343` sans silencieux ; chute d'un collègue en vue) + **stupeur** par mission, planifiée par le module de réaction (`src/campaign/alarm.js` d'après le plan de 3a ; point d'entrée noté `reagir(coup, pnjs, mission)` ici), puis fuite vers la sortie (notée `fuirVersLaSortie(npc)` ici) ; `fenetres` (départ sur un événement, durée, échéance) ; `radio` (événement vers une ligne d'Anton dans le fil, avec bips) et un point d'entrée pour signaler un événement (noté `signaler(evenement)` ici) ; `fin { calmeS, tantQue }`, `lancerFin(dernierTirMortel)`, radio `suspendre()` / `reprendre()` | 3b.8 (radio), 3b.10 (ruelle, stupeur, tir manqué), 3b.13 (porte), 3b.14 (fenêtre de 90 s, radio) |
| A9 | `REPRISE.md` du socle | 3b.16 |
| A4 (fait) | `vitre(obj)` et `vitres()` (`src/maps/prims.js:56-69`) ; `dernierTirMortel.traversees` ; `__aim().horloge` | 3b.2, 3b.11, 3b.16 |

**Notation `…A6`.** Dans les blocs de données de ce plan, `…A6` tient la place des champs du casting que pose A6 (modèle imposé, teinte, teinte par maillage, exclusions des civils), gardés tels quels : 3b ajoute ses champs à côté. Valeurs attendues (spec §3 et décision 6) : M1, Markov en `gangster_man_01` sans teinte, civils sans `mafia_woman_02` ; M2, les deux frères en `gangster_man_02`, teinte sur le seul maillage `Ch01_Shirt` (Luc aucune, Marc 0xd9c19a), `gangster_man_02` exclu des civils ; M6, le commanditaire en `gangster_man_02` au polo teinté sombre (`teinteMaillage: { Ch01_Shirt: 0x3a3f4a }`). A6 les a posées (`1e0f5d3`) ; 3b.1 vérifie qu'elles sont dans `main`, et si l'une manque, la tâche de la carte de la mission la pose (3b.7, 3b.9, 3b.11), avec le test d'A6 (50 montages, modèle imposé 100 % du temps, erreur si le modèle manque).

### Relevé de départ (tâche 3b.1, 24 novembre 2026)

Fait sur `main` à `a2e3fca`, la base de la branche `lot3-proches`. Il répond aux cinq points de « À revérifier au départ » ; quand il contredit un numéro de ligne ou un nom cité dans une tâche, il prime (règle du relevé : le nom change, jamais le comportement testé ni ses valeurs). Suite complète au départ : **2 297 tests verts, 134 fichiers** (le point de comparaison du sous-lot).

**1. Chantiers fusionnés dans `main` au départ.**
- Fusionnés : le socle du lot 3 (3a : S0, A1 à A9, K0), la fumée Electron (E1 du lot 5), le socle des cinématiques v2 (C0 à C5 bis : `scripts/poids.mjs` de C0, portraits dessinés en WebP, `FORMATS` de `src/campaign/portraits.js` à jour).
- **Pas encore fusionnés** : P0 du lot 6 (étape 4 : `src/pvp.js` existe toujours, `tests/maps.menu.test.js` le lit ; il deviendra `src/pvp/index.js`) ; l'étape 1 du bar (étape 5 : ni `src/bar/`, ni `src/gfx/batcher.js`) ; les phases 0 et 1 du lot 5 (étape 6 : ni `scripts/budgets.js`, ni `INTERDITS_AU_DEMARRAGE`, ni `scripts/comparer-captures.mjs` de G3, ni `src/campaign/modeles.js` de D1 ; les seuils de N2 et l'étape `M6-x4` n'existent pas, les scripts n'attendent pas l'ensemble de modèles de D2). Ces fusions entreront dans la branche par une fusion de `main` faite par l'intégrateur entre deux tâches : **chaque tâche relit alors le point 3 de « À revérifier au départ »** (3b.3 pour G2, 3b.12 pour D1, les options neuves des scripts pour D2, `tests/maps.menu.test.js` pour P0). D'ici là : les cinq critères de `checkMemtest` sont ceux du lot 1 (1,5 M triangles en Moyen et 1,4 M en Bas pour M6) ; la règle « aucun module interdit au démarrage » se tient par construction (`fusionnerGeometries`, 3b.3), sans garde de script.
- `node scripts/poids.mjs --check` existe dans sa version du socle des cinématiques (le poids des cinématiques, après `npx vite build`) : **vert sur `main`** (598 120 o avec l'enquête pour un seuil de 1 500 000 o, `--check --avec-enquete` ; 493 244 o sans elle). Il ne mesure pas encore le démarrage (E0 du lot 5) : 3b le relance à la fin des tâches qui touchent `src/maps/` ou les imports de `src/main.js`, comme le veulent les contraintes globales, et le bundle principal vaut 845,81 kB au départ (sortie de `npx vite build`).

**2. Interfaces de 3a, telles qu'elles sont dans `main`.**

| Ce que ce plan nomme | Dans le code à `a2e3fca` |
|---|---|
| `reagir(coup, pnjs, mission)` | `reagir(coup, pnjs, mission, { enVue })` (`src/campaign/alarm.js`), avec `coup = { son: null \| { t, depuis: [x, y, z] }, chutes: [{ t, pnj }] }` ; rend `[{ pnj, tBrut, t, depuis }]`, rien pour une mission sans sortie ni abri. Dans `main.js` : `planifierReactions(coup)` (`alarme.planifier(reagir(coup, npcs, currentMission, { enVue: voitLaChute }))`), appelée par `coupEntendu(stats)` au départ du coup (`shoot`) et par `surUneMort(npc)` à chaque mort (`killTarget`, `killCivilian`, `hitGuard`) ; `avancerRegles()` joue à chaque image, après la balle, la stupeur à `tBrut` (`pnj.react(...)`) puis la fuite à `t` (`fuirVersLaSortie(pnj)`) |
| `fuirVersLaSortie(npc)` | même nom (`main.js`) : l'issue la plus proche (`issueLaPlusProche([x, z], fuite.issues)`, `src/campaign/escape.js`), puis `npc.fuirVers([issue.x, issue.z])` et `signaler('fuite')` |
| `signaler(evenement)` | même nom (`main.js`) : `radio.signaler(evenement, missionClock)` et `fenetres.signaler(evenement, missionClock)`. `EVENEMENTS` (`src/campaign/missions/index.js`) : `depart`, `premier-tir`, `tir`, `cible`, `fuite`, `alerte`, `calme`, `cadenas` ; un événement neuf (`decroche`, 3b.8) s'ajoute à cette liste, avec son signal |
| rayon d'atteinte `r` des sorties | `FUITE.rayonArriveeM`, 0,5 m (`src/shot/tuning.js`) ; `arrive([x, z], issue)` et `creerFuite(mission, lieux).verifier(cibles, dt, { horsDuCone, enVue })` (`escape.js`), appelés par `checkFledTargets(dt)` |
| vitesse de fuite par mission | A8 n'en a pas : `speed × 8` dans `NPC._move` (`src/npc.js`). `allure.fuite` et `npc.vitesseFuite` sont à créer (3b.10, 3b.13) |
| `npc.fuirVers([x, z], vitesseMS)`, « qui passe par `flee()` » | **A8 a déjà `fuirVers([x, z])`**, sans vitesse, et `cibleFuite` (repris à chaque image par `_move`, arrêt au point). Il ne passe pas par `flee()` : `flee(shotPos)` et `fuirVers` partagent `_commencerFuite()` (état `FLEE`, minuteur remis à zéro, `onPhone` levé et lever `_rising`), et `flee()` remet `cibleFuite` à null. 3b.10 **étend** ce `fuirVers` (paramètre `vitesseMS`, `vitesseFuite`, `lockState` remis à null) au lieu de le créer, et ce que le contrat demande à toute entrée en fuite (téléphone lâché, routine suspendue, `'fuite'` poussé) va dans `_commencerFuite()`, que les deux partagent : le comportement testé par 3b.10 (un PNJ assis au téléphone qui reçoit `fuirVers` se lève, lâche le téléphone, perd sa routine) est inchangé, son témoin aussi (un `fuirVers` qui ne pose que l'état, la cible et la vitesse). Tests d'A8 à garder verts : `tests/npc.fuite.test.js` |
| `npc.react(pos, { dureeS, puis })` | `react(shotPos)` seulement, durée fixe de 3 s dans `update` (`reactDur`) : l'option est à créer (3b.10) |
| message d'échec d'une sortie (`fuiteMessages`) | le champ existe sous ce nom (facultatif, en-tête d'`index.js`, relu par `defautsDeForme`) : `messageDeFuite(mission, issue)` (`escape.js`) le lit, `verifier` le rend dans `{ cible, cause, issue, message }` et `checkFledTargets` le passe à `triggerGameOver(fui.message)`. Il ne remplace pas `{prenom}` : 3b.10 l'ajoute dans `escape.js` (la cible est connue de `verifier`), avec son test ; la garde « chaque échec dit sa cause » (`tests/code-mort.test.js`) nomme déjà `triggerGameOver(fui.message)` |
| A8 exclut-il les cibles de `fleeNearby` ? | Oui, dans `fleeNearby(pos, radius)` **et** dans `reactNearby(pos, radius)`, pour toute mission à sorties **ou à abris** (`fuiteParSorties(currentMission)`), à chaque appel : tir manqué (`resolveBullet`), mort d'une cible (`killTarget`), civil abattu (`killCivilian`). `ciblesExclues` (3b.10) reprend donc cette règle telle quelle et n'y ajoute que `apresTirManque` |
| ordre de la branche du tir manqué de `resolveBullet` | sans silencieux et sur le décor seulement (`role === 'decor'` ; une balle perdue, `'rien'`, ne fait réagir personne) : `fleeNearby(shotPos, 20)`, puis `reactNearby(shotPos, 28)`, puis `checkGuardAlert(shotPos, stats)`. **La réaction d'A8 n'y est pas appelée** : elle est planifiée au départ du coup (`shoot` → `coupEntendu`), avant l'arrivée de la balle, et jouée à son instant (d / 343 s après le coup) par `avancerRegles`. À 45 m : la balle arrive à 0,06 s (l'impact : `reactionsAuTirManque`), la stupeur d'A8 tombe à 0,13 s, sa fuite à 0,53 s. Le test du tir manqué de 3b.10 suit cet ordre : `reagir` (planifié au coup), `reactionsAuTirManque` à l'impact, puis `avancer` de l'alarme |
| fenêtres, radio, fin | `fenetres: [{ nom, depart, dureeS, echeance: { echec } \| { penalite, fil } \| { evenement } }]` (`src/campaign/window.js`), `radio: [{ evenement, texte, apresS, fois }]` (`src/campaign/radio.js`, `suspendre()`, `reprendre()`), `fin: { calmeS, tantQue }`, `lancerFin(dernierTirMortel)` (`main.js`), `reaction: { stupeurS, rayonChuteM }` (obligatoire avec des sorties ou des abris), `perteDeVueS` |
| `casting.gardes` | `{ nombre, modele?, teinte? }` dans les six missions (M1 `{ nombre: 1 }`, M2 `{ nombre: 2 }`, M6 `{ nombre: 2 }`) ; `mountLevel` boucle sur `gardes.nombre` |
| `casting.cibles[i].routine` | une **chaîne**, `'telephone'` (M6 seule), que `mountLevel` teste (`c.routine === 'telephone'` → `lockState: STATES.PHONE`, `onPhone: true`) et dont `defautsDeForme` refuse toute autre valeur : elle devient un objet en 3b.6, comme le plan le prévoit |
| valeurs d'A6 (`…A6`) | toutes dans `main` : Markov en `gangster_man_01` sans teinte, civils de M1 sans `mafia_woman_02` ; les frères en `gangster_man_02`, Marc `teinteMaillage: { Ch01_Shirt: 0xd9c19a }`, `gangster_man_02` exclu des civils de M2 ; le commanditaire en `gangster_man_02`, `teinteMaillage: { Ch01_Shirt: 0x3a3f4a }`. Rien à poser en 3b.7, 3b.9, 3b.11 |
| A5, A7, A4 | comme le tableau « Interfaces de 3a consommées » : `setZoom(m.zoom.depart, { instant: true })` dans `mountLevel` ; `shadowRole: m.marqueurs ? 'cible' : 'civil'`, `hideMarker: !m.marqueurs`, `npc.cibleId = i` ; `fiche { ordre, entrees }`, `afficherFiche`, `entreeDeFiche`, `barrerCible` (`src/campaign/fiche.js`) ; `vitre(obj)` et `vitres()` (`src/maps/prims.js:56-69`, inchangés) |

**3. Lignes citées, retrouvées par nom** (à `a2e3fca` ; `src/main.js` fait 2 071 lignes, `src/npc.js` 678) :
- `scripts/memtest.mjs` : inchangé depuis la tête figée (en-tête `:5-19`, `checkMemtest` `:52-111`, `compareM6` `:113-128`, `main` `:250-321`) ; `tests/gfx/memtest.test.js` : le bloc de `compareM6` en `:276-303`, suivi des gardes des annexes (lots 1 et 2, socle du lot 3) jusqu'à `:464`.
- `src/main.js` : `startLevel` `:557`, `mountLevel` `:611` (boucles d'apparition des cibles, des gardes et des civils `:656-728`, convoi ensuite), règles d'A8 `:872-1003` (`monterRegles`, `signaler`, `coupEntendu`, `surUneMort`, `planifierReactions`, `fuirVersLaSortie`, `avancerRegles`, `echeanceDeFenetre`, `direALaRadio`, `lancerFin`), `shoot` `:1086`, `resolveBullet` `:1164` (tir manqué `:1228-1245`), `killCivilian` `:1250`, `killTarget` `:1264` (double élimination sur `performance.now()`, 4 s : `:1278-1283` ; `fleeNearby(shotPos, 18)` `:1294`), `checkGuardAlert` `:1327`, `fleeNearby` `:1344`, `reactNearby` `:1361`, `checkFledTargets` `:1384`, `checkWin` `:1394`, `startKillcam` `:1399`, `zoomALaMolette` `:1468`, `loop` `:1652`.
- `src/npc.js` : constructeur `:198-252` (`lockState`, `onPhone`, `standUp`, `casting`, `shadowRole`), `update` `:260-320` (`reactDur` 3 s, clip `Talk` tant qu'`onPhone`), `_rise` `:325`, `_addPhoneProp` `:340-357`, `_changeState` `:370`, `flee` `:397`, `fuirVers` `:422`, `_commencerFuite` `:431`, `react` `:449`, `alertReact` `:459`, `_move` `:538` (fuite `:541-577`), `dispose` `:636`, `die` `:646`, `garderCorps` `:674`.
- `src/maps/prims.js` : `solide` `:38`, `vitre` `:56`, `vitres` `:63`, `solidMeshes` `:73`, `getObstacles` `:112`, `box` `:126`, `plane` `:141`, `cylinder` `:152`, `tree` `:163`, `car` `:176`, `building` `:270`.
- `src/campaign/missions/index.js` : en-tête `:1-102`, `EVENEMENTS` `:114`, `nombreDeCivils` `:123`, `castingDesCivils` `:131`, `FORMES` `:137`, `ancresCitees` `:150`, `resoudreAncres` `:171`. `tests/campaign/missions.test.js` : copie des formes `:48-57`, `defautsDeForme` `:136`.
- `src/shot/hitzones.js` : `boneKey` `:20`, `zonesFromSkeleton` `:67`, `zonesFromProcedural` `:107`, `rayVsZones` `:197`, `npcHit` `:219`.
- `scripts/capture-mission.mjs` : `VISER` n'est lu que par `tir<n>` (`:205`), pas encore par `lunette<n>` (3b.5) ; ni `ZOOM` ni `ATTENDRE`. `src/audio.js` : `startMissionAmbience({ rain })` `:285`, `stopMissionAmbience` `:317`, `playRadio` `:351`, `stopRadio` `:397`, `audioState` `:417`. `src/gfx/sonde.js` : `pixelsAttendus` `:119`.
- Les fichiers `m1.js`, `m2.js`, `m6.js` et leurs cartes se réécrivent en entier : leurs plages de lignes ne servent plus.

**4. Tests qui exécutent des fonctions de `main.js` telles quelles** (`executer`, `tests/gfx/mainSource.js`, portée fermée). `git grep -n "executer(\[" -- tests` en trouve sept ; **A8 en ajoute deux qu'il ne voit pas** (la liste des fonctions y est une constante) : `git grep -n "executer(" -- tests` les montre tous.

| Fichier | Fonctions exécutées | Portée (noms que 3b peut avoir à étendre) |
|---|---|---|
| `tests/campaign/main.casting.test.js:55` (A6) | `mountLevel` | `missionFor`, `MAP_BUILDERS`, `applyCameraProfile`, `resoudreAncres`, `buildMoralLock`, `aimAngles`, `setZoom`, `setZero`, `recoil`, `mapGround`, `NPC`, `STATES`, `npcs`, `targets`, `guards`, `civilians`, `nombreDeCivils`, `castingDesCivils`, `makeJeep`, plus l'état du module |
| `tests/campaign/main.casting.test.js:227` (A6, cadenas de M3) | `resolveBullet`, `roleDe` | `balle`, `getStats`, `retargetTrail`, `planShotSounds`, `playShotSounds`, `isHit`, `spawnImpact`, `addKillFeed`, `updateHUD`, `moralLockMesh`, `removeMoralLock`, `upgradeState`, `currentMission`, `currentAnchors`, `mapGround`, `NPC`, `npcs`, `civilians`, `castingDesCivils`, `signaler` |
| `tests/campaign/main.identification.test.js:47` (A7) | `mountLevel` | la même que celle d'A6 |
| `tests/campaign/main.fiche.test.js:37` (A7) | `startLevel`, `killTarget` | départ (`clearEntities`, `mountLevel`, `missionFor`, `startMissionAmbience`, `monterRegles`, `signaler`…), mort d'une cible (`targetScore`, `STRESS`, `fleeNearby`, `reactNearby`, `checkGuardAlert`, `checkWin`, `surUneMort`, `lastTargetKillAt`), fiche (`dossierEl`, `afficherFiche`, `barrerCible`, `effectsReduced`) |
| `tests/shot/main.ballePerdue.test.js:70` (A4) | `resolveBullet`, `roleDe`, `fleeNearby`, `reactNearby`, `checkGuardAlert` | `balle`, `npcs`, `guards`, `currentMission`, `fuiteParSorties`, `STRESS`, `planShotSounds`, `missFeed`, `isHit`, `getStats`, `spawnSpray`, `spawnBulletHole`, `jeepOf`, `addKillFeed`, `triggerAlert`, `updateHUD` |
| `tests/shot/main.vueDuTir.test.js:27` (A4) | `shoot`, `rayonDuReticule`, `aimMissionCamera`, `syncFov` | visée et balle ; `coupEntendu` y est une doublure vide |
| `tests/shot/main.zoom.test.js:78` (A5) | `zoomALaMolette` | `isVisible`, `gamePhase`, `currentMission`, `getStats`, `getZoom`, `setZoom`, `bornesDuZoom`, `zoomApresCran` |
| `tests/campaign/main.fuite.test.js:30` (A8, `NOMS`) | `checkFledTargets`, `isInCameraFOV`, `enVueDuTireur`, `ligneDeVue`, `fleeNearby` | le vrai `escape.js` (`creerFuite`, `fuiteParSorties`), `solidHit`, `FUITE`, `OCCLUSION` |
| `tests/campaign/reglesHarnais.js:41` (A8, `NOMS_REGLES` ; harnais de `main.reaction.test.js`, `main.fin.test.js`, `main.radio.test.js`) | 26 fonctions : `monterRegles`, `signaler`, `coupEntendu`, `surUneMort`, `garderLesCorps`, `planifierReactions`, `voitLaChute`, `enVueDuTireur`, `ligneDeVue`, `fuirVersLaSortie`, `avancerRegles`, `echeanceDeFenetre`, `direALaRadio`, `killTarget`, `killCivilian`, `hitGuard`, `checkWin`, `lancerFin`, `startKillcam`, `checkFledTargets`, `isInCameraFOV`, `fleeNearby`, `reactNearby`, `checkGuardAlert`, `pauseGame`, `resumeGame` | les vrais `alarm.js`, `escape.js`, `window.js`, `radio.js`, `phase.js`, `solidHit` ; `lastTargetKillAt`, `targetScore`, `barrerCible`, `playRadio`, `stopRadio`… |

Hors de `main.js`, `tests/campaign/fiche.test.js:144` exécute `fiche.js` de la même façon (portée `{ portrait }`, voir 3b.10). Conséquence pour les tâches : 3b.4 (`mountLevel` passe par `apparitions.js`) étend les portées d'A6 et d'A7 ; 3b.8 (`bilanDeMission`, double élimination sur `missionClock`) celles de `main.fiche.test.js` et de `reglesHarnais.js`, qui exécutent `killTarget` ; 3b.10 (`fuirAutour`, `reagirAutour`, `reactionsAuTirManque`, `ciblesExclues`) celles de `main.ballePerdue.test.js`, du cadenas d'A6, de `main.fiche.test.js`, **de `main.fuite.test.js` et de `reglesHarnais.js`**, que ce plan ne nommait pas : ils exécutent `fleeNearby`, `reactNearby` et `killTarget`, et leur portée ne contient que `fuiteParSorties`.

**5. Décisions.** Le premier numéro libre du §4 de la spec est bien **12** (la spec s'arrêtait à la décision 11, 3a n'en ajoute pas) : les décisions 12 à 17 y sont inscrites par 3b.1. Décision 10, la sacoche de Luc : la spec ne notait encore aucune lecture (les précisions de la tâche A7 posaient la question, `REPRISE.md` annonçait la recommandation) ; 3b.1 y écrit la première lecture (un objet porté par Luc, que la fiche nomme), appliquée le 24 novembre 2026 en attendant la réponse de Rayan (`decisions-rayan.md`) : **3b.10 tel quel**. H1 (leurre de M5) est déjà dans la spec (ligne M5 du §3 et décision 5, commit `58f75b5`) : rien à refaire.

### Restes des relectures du socle repris par 3b

Relevés dans `REPRISE.md` (« Lot 3a : à dire à Rayan », « Bugs et restes connus ») et dans la spec (§2 « 3a », précisions des tâches A3 à A9). Ceux qui touchent M3, M4 ou M5 restent à 3c et 3d.

| Reste du socle | Source | Repris par |
|---|---|---|
| Le départ du zoom de M6 à ×3 (les valeurs d'aujourd'hui gardées par A5) | précisions de A5 ; REPRISE, « Zoom de M3, M4 et M5 » | 3b.11 (`zoom.depart` de `m6.js`) |
| La Lunette ne mène qu'à ×6,9, ×7,8 et ×8,7 en M1, M2 et M6 (maximum de base ×6) | précisions de A5 ; REPRISE, « La Lunette » | aucune tâche : la décision 2 appliquée ; 3b.16 le rappelle dans REPRISE (à dire à Rayan), avec la lisibilité mesurée à ×6 |
| Le commanditaire de M6, seul polo sombre de la salle, se repère trop vite | REPRISE, « Le casting » (relecture de A6) ; décision 6 | 3b.12 (deux leurres au polo de la cible, décision 17) ; jugé par Rayan sur les captures de 3b.16 (H3) |
| Les hommes de la foule de M6 (`party.js`) | précisions de A6, « Restent aux sous-lots » | 3b.12 (`casting.fete`) |
| « IL TÉLÉPHONE » absent de la fiche de Markov | précisions de A7 | 3b.8 (« COSTUME BLEU NUIT · IL TÉLÉPHONE », avec l'appel) |
| La sacoche de Luc, et la ligne commune « DEVANT LA BOUCHERIE · TOUJOURS ENSEMBLE » sans champ dans la fiche d'A7 | précisions de A7 ; REPRISE, « La sacoche de Luc » ; décision 10 | 3b.10 (accessoire sur l'os `Hips`, signe « POLO BLANC · SACOCHE », champ `commun` de la fiche) |
| La fiche touche la lentille dans les petites fenêtres ; des lignes passent sur deux sous 1 250 px de large | précisions de A7 ; REPRISE, restes du socle | 3b.8 et 3b.10, qui allongent les signes de M1 et de M2 et ajoutent la ligne commune : chacune regarde sa fiche en 1 280 × 720 sur ses captures et le note (la mise en page elle-même n'est reprise par aucune tâche de 3b ; 3b.16 met la mesure à jour dans REPRISE) |
| `NPC.fuirVers` garde le quart de tour de la fuite d'avant : à un coin, la cible peut entrer dans une boîte | précisions de A8 ; REPRISE, « la fuite vers un point » | 3b.2 (`cheminsLibres`), puis 3b.9 et 3b.10 (ruelle de M2) et 3b.13 (porte de M6) : chaque chemin de fuite vérifié libre derrière les vrais murs de sa carte ; 3b.10 mène la fuite vers un point en ligne droite |
| L'échec à l'arrivée ne compte que les cibles en fuite (état `flee`) | précisions de A8 | 3b.14 : la cible de M6 qui part vers la porte en marchant étend la règle, avec son témoin |
| Aucune mission ne déclare encore de sortie, de fenêtre ni de ligne : les briques d'A8 n'ont joué que sur des copies | précisions de A8 | 3b.8 (première ligne de radio, « Il décroche »), 3b.10 (première sortie, la ruelle ; `fuiteMessages`), 3b.13 (la porte), 3b.14 (première fenêtre à échéance `{ evenement }`, les 90 s) |
| Double élimination comptée sur `performance.now()` (la pause et le ralenti y comptent) | relevé de 3b.1 (`killTarget`) ; écart 5 | 3b.8 (`missionClock`, pour toutes les missions) |
| Le soleil d'une mission se règle dans son `profil`, jamais par sa carte | précisions de A3 | 3b.7, 3b.9, 3b.11 (la lune de chaque carte de nuit dans le `profil` de `m1.js`, `m2.js`, `m6.js`) ; contraintes globales |
| Les références du memtest à republier par sous-lot | spec §5, risque 9 ; A9 | 3b.1 (mesure de départ), 3b.16 (annexes d'après 3b) |
| Les tests d'A8 qui exécutent `fleeNearby`, `reactNearby` et `killTarget` (`main.fuite.test.js`, `reglesHarnais.js`) | relevé de 3b.1, point 4 | 3b.8 et 3b.10 (portées étendues avec les vrais modules, assertions inchangées) |

Ne sont pas repris par 3b (inchangés, à leur place dans `REPRISE.md`) : la molette sans défilement vertical (A5), le son de l'impact sur l'horloge audio (lot 2 ; 0,13 s au plus aux distances de 3b), `dernierTirMortel` gardé entre deux missions (lot 4), l'échec « Une cible a fui » après un civil abattu, l'ombre par cible (`ombre`, 3c.10 et 3d.4), la planchette de Verne (3c.10), le signe de Kessler (3d.11), Mira à confirmer par un rendu (3c).

## Coordination avec les autres chantiers

- **Kill-cams (lot 4), K14 après 3b** : 3b laisse à K14 la baie de M6 en `vitre()` (ses traversées dans `dernierTirMortel.traversees`), le muret du toit de M1 à 0,47 m devant l'œil (visible au départ de la poursuite), le survivant de M2 qui court vers la ruelle (élan du coureur), la cible de M6 **assise ou debout** selon la graine (champ `assise` de sa place), imposable par la route de développement `?placeCible=<place>` (3b.12 ; `PARAMS='placeCible=assis2'` pour la capture de l'affaissement sur le canapé que demande la décision G6), les mentions du rapport par une seule fonction, `mentionsDuRapport(mission, bilanDeMission())`, lisible à tout moment de la mission (avant le rapport, au gel de la kill-cam) pour sa colonne « Autre » (UNE BALLE en M1, ENCHAÎNÉ en M2 ; 3c y ajoute TRIPLÉ), et des solides fiables autour des trajectoires (les 60 points de collision de sa caméra). K14 ajoute ensuite ses champs (titre, réplique, mention) à `m1.js`, `m2.js`, `m6.js` : 3b n'y met aucun champ de kill-cam.
- **Cinématiques v2, C10 et C17 (décision D6)** : la maquette de M1 **sera corrigée en C10** (poste au muret côté rue, tracé droit ; tâche encore à faire à `2037d67`) ; C17 compare après la fusion des scènes (étape 8 de la feuille de route), pas à la fusion de 3b. 3b donne à l'intégrateur, dans le rapport de 3b.16, ce que C17 comparera : œil (10 ; 14,2 ; 26,1), muret côté rue (z de 25,6 à 25,85), point d'appel (2 ; 0 ; −1) sous sa lampe, camionnette (−6,5 ; 7,6), trappe du toit (12,5 ; 28,5), et la capture de la vue de départ de M1.
- **Lot 5 (poids)** : G2 interdit `BufferGeometryUtils` au démarrage, où sont les cartes jusqu'à J4 : 3b.3 fusionne par `fusionnerGeometries` (`src/maps/geometries.js`), que 3c et 3d reprennent. G3, N1, N2, D1, D2 de préférence fusionnées avant les captures de 3b ; sinon le comparateur `scripts/comparer-captures.mjs` (G3) compare plus tard les captures de 3b, et celles qui sortent de la tolérance repartent chez Rayan. D1 : les modèles de la fête sont écrits une seule fois, dans `m6.js` (`casting.fete.modeles`), jamais dans le code de `party.js` ; 3b.12 vérifie qu'ils sont tous dans `modelesDeLaMission(m6)`. **Décision H3** (Lise et les sosies, modèle libre) : Rayan l'a renvoyée aux captures du bar et de M6 ; 3b.16 lui pose la question sur les captures de M6, et l'intégrateur reporte la réponse dans la spec du lot 5 (§11, décision 6). J4 chargera plus tard chaque carte et ses données à la demande : 3b n'importe aucune carte hors de `src/maps/index.js`, ni aucune donnée de mission hors de `src/campaign/missions/index.js`.
- **Lot 6 (multijoueur)** : P5 ajoute une option `pilote` au `NPC` ; les options de 3b sont ajoutées sans rien renommer d'existant, sauf `onPhone`, retiré en 3b.5 (le lot 6 ne s'en sert pas) : le constructeur lève une erreur qui le nomme, pour qu'un test d'une autre copie qui le passerait encore échoue au rebasage au lieu de mentir.
- **Bar de M5** : l'étape 2 (B16, B17, après 3d) touche le rapport de fin dans `main.js` et `src/campaign/rank.js` ; 3b met ses mentions dans un module à part (`src/campaign/mentions.js`) et ne touche pas à `rank.js` : le hunk du rapport dans `main.js` reste court.
- **Fichiers partagés** (feuille de route §1.1) : `scripts/memtest.mjs` (N2 : seuils et étape `M6-x4` ; B16 : étapes du bar ; K13 : étape `killcam` ; P7), `scripts/capture-mission.mjs` et `scripts/verif-mission.mjs` (D2, B16, B19, K13), `src/audio.js` (J1 `:4`, K6, P6). Règles de 3b : hunks courts ajoutés en fin de bloc ; options existantes de `memtest.mjs` et de `capture-mission.mjs` gelées (3b n'ajoute que `--menu`, `ZOOM`, `VISER=quoi[:n]`, `ATTENDRE`) ; `ETAPES_MENU` limité aux quatre étapes nommées (une étape neuve d'un autre chantier, `menu-bar`, `M6-x4`, `killcam`, n'y entre jamais) ; dans `audio.js`, `startMissionAmbience` garde sa signature à objet d'options, pour que K6 et P6 ajoutent les leurs à côté.
- **3c (port et base), étape 9** : il consomme et **étend** les briques de 3b selon la section suivante, sans recréer `routines.js`, `mentions.js`, `panique.js`, `apparitions.js`, `controle.js`, `geometries.js` ni le mécanisme d'accessoire de `src/npc.js` (`ACCESSOIRES`, `_addAccessoire`, option `accessoire`, 3b.10 : 3c.8 y ajoute ses trois entrées). Les écarts relevés par la révision 2 de ce plan dans une version antérieure de `lot3c-plan.md` (suiveur en chaîne, option `assis`, aiguillage par `lockState`, `BUDGETS_MISSIONS` redéclaré, `fuirVers` et `suspendreRoutine` recréés, prédicat positionnel de `fleeNearby`, `lierSuiveurs`, `optionsDeGarde` sur l'entrée seule) sont tous réglés dans sa version du 24 novembre 2026 (14 h 14), vérifiée par l'intégrateur pendant la mise en cohérence des trois plans (`historique/coherence/`) : routine en objet, `gardes.entrees`, accroche hors `REACT`, `ALERT` et `FLEE`, `BUDGETS_MISSIONS.M3` et `.M4` ajoutés par affectation, `checkBudgets` à trois paramètres, `fuirVers`, `vitesseFuite`, `suspendreRoutine` et `ciblesExclues` consommés, `optionsDeGarde(gardes, i, lieux, commun, routine)`. Ce qui reste à 3c : il n'ajoute ni `modele` ni `teinte` par entrée de garde (aucune mission de 3c ni de 3d n'en a besoin : le contrat les laisse possibles, sans les exiger) ; il étend `reagirAutour`, `reactNearby` et `reactionsAuTirManque` par une option (3c.11), sans changer ce qu'elles font sans elle.
- **3d (convoi), étape 10** : il consomme de 3b `controle.js` (`fusionnesPres` ; `oeilDegageParRayons` de 3c pour la colline), l'entrée de M5 dans `tests/maps.postes.test.js`, `ZOOM`, `VISER=quoi[:n]` et `ATTENDRE` de `capture-mission.mjs`, `BUDGETS_MISSIONS` et `checkBudgets` (il y ajoute `M5` et ses étapes `M5-virage`, `M5-ligne`, sans rien redéclarer), `fusionnerGeometries`, et `_addAccessoire` (3b.10, entrées de 3c.8), qu'il étend en 3d.11 à un objet déjà construit (la casquette de Haas).
- **Numéros des décisions de la spec (§4)** (règle commune, contraintes globales) : 3b inscrit les décisions 12 à 17 dès 3b.1 (il fusionne avant 3c et 3d : étapes 7, 9 et 10) ; 3c inscrit les siennes au premier numéro libre (18 attendu) dans son premier commit, 3d de même (24 attendu) dans sa tâche 3d.1. 3b.16 le rappelle dans son rapport.

### Contrat livré à 3c et à 3d

Les noms et signatures ci-dessous sont ceux que 3c et 3d consomment (leurs blocs « Interfaces » les recopient) : un changement ici se reporte dans leurs plans, et le relevé de départ de 3c et de 3d les relit dans le code de `main`.

```js
// Données de mission (en-tête de src/campaign/missions/index.js)
//   casting.cibles[i].routine : { type: 'telephone' } | { type: 'appel', point } | { type: 'suiveur', meneur, decalage }
//     meneur : indice d'une cible posée avant (pour un garde : d'une cible) ; decalage : [à sa droite, devant elle] (m),
//     dans le repère du meneur ; le suiveur prend, parmi les quatre places symétriques (±droite, ±devant), la plus proche
//   casting.gardes : { nombre, modele?, teinte? } (forme d'A6, un nombre seul refusé) et, facultatif, entrees : [{ zone?,
//     routine? }], une entrée par garde dans l'ordre, de longueur nombre ; modele et teinte d'A6 valent pour tous les
//     gardes (un sous-lot qui voudrait le modèle d'un seul garde ajouterait modele et teinte à son entrée, noms d'A6,
//     jamais model : ni 3c ni 3d n'en ont besoin) ; M3 et M6 s'écrivent { nombre: 0 } (jamais gardes: 0 ni une liste)
//   cible : prenom, zone, accessoire ('sacoche' en 3b.10 ; 3c.8 en ajoute trois) ; civils.zone ; ancres zones {} et
//     points {} ; allure.fuite (m/s) ; rapport { uneBalle } ; enchainement ; fuiteMessages { <sortie>: texte } ; apresTirManque ; casting.fete (M6)
// src/maps/geometries.js (3b.3 ; three seulement, jamais BufferGeometryUtils, interdit au démarrage par G2)
export function fusionnerGeometries(geos, nom = '')   // position, normal, uv mis bout à bout, index décalés ; erreur qui
                                                      //   nomme la fusion pour une pièce à d'autres attributs ; liste
                                                      //   vide : null (aucun maillage à créer)
// src/maps/prims.js (3b.3) : fenetres, immeuble, lampe, panneau, blocs, plane placé ; tout maillage fusionné porte
//   userData.fusionne
// src/maps/controle.js (3b.2 ; 3c y ajoute les SpotLight dans eclairement et oeilDegageParRayons)
export function oeilDegage(oeil, solides, near) ; lignesDeTir(oeil, points, maillages) ; apparitionsLibres(points, obstacles,
  rayon = 0.35) ; cheminsLibres(segments, obstacles, rayon = 0.35) ; ecartALAnnonce(oeil, reference, annonce) ;
  eclairement(lumieres, point) ; fusionnesPres(oeil, solides, distance = 3)
//   oeilDegage, lignesDeTir et fusionnesPres prennent des maillages et des groupes (relecture de 3b.2) : un groupe compte
//   par ses maillages marqués userData.solid, un par un (solidesDe, comme solidMeshes() et solidHit) ; un maillage non
//   solide ne compte jamais. oeilDegageParRayons (3c.6) lit ses solides par solidesDe, et l'anneau de son test passe par
//   solide(). Les bornes d'un obstacle s'écrivent au centimètre dans un défaut de cheminsLibres.
// tests/maps.postes.test.js (3b.7) : une entrée par mission réécrite (3c y ajoute M3 et M4, 3d M5)
// src/campaign/apparitions.js (3b.4, 3b.6 ; pur)
export const RAYON_PNJ = 0.35 ; libre(x, z, obstacles, rayon) ; pointDansZone(zone, random) ;
  pointLibreDansZone(zone, obstacles, random, essais = 30)
export function nombreDeGardes(gardes)                                  // gardes.nombre (casting.gardes entier)
export function optionsDeCible(c, i, lieux, commun, routine = null)     // lit accessoire (3b.10) ; 3c y lit ombre (3c.10), alerte
export function optionsDeGarde(gardes, i, lieux, commun, routine = null) // gardes : casting.gardes entier ; son entrée :
                                                                        //   gardes.entrees?.[i] ; casting d'A6 tiré de
                                                                        //   gardes.modele
export function optionsDeCivil(m, i, lieux, commun)
// src/campaign/routines.js (3b le crée ; 3c y ajoute 'navette' et 'posteFixe' dans creerRoutine)
export function creerRoutine(def, lieux, { random, meneur, vitesseMS, zone })   // null pour { type: 'telephone' }
//   routine : { type, point0: [x, z] | null, cap0(x, z) → rad, pas(dt, pos) → null | { x, z, cap, etat: 'marche' |
//     'arret', clip, vitesse, telephone, evenement } } ; null rendu par pas : la routine s'arrête d'elle-même ;
//     allerVers({ point, vitesseMS }) (3b.14) suit la même forme
// src/gfx/phonePose.js (3b.5 ; three seulement) : nomDeLaMainDroite(noms), osDuTelephone(modele) → { bras, avantBras, main,
//   tete, buste, doigts, paume } | null, poserTelephone(os, poids) (bras, avant-bras et main, après mixer.update),
//   creerTelephone() (userData { coque, ecran, halo }), tenirTelephone(telephone, os), allumerEcran(telephone, allume) ;
//   MAIN_A_L_OREILLE, DOIGTS_VERS, COUDE, TELEPHONE, HALO
// src/shot/hitzones.js (3b.5) : zonesFromSkeleton(model, { sansMainDroite }) ; npc.hitZones() sans la main droite pendant
//   la pose du téléphone (poids > 0,5) ; npc.telephone (le groupe), npc.poidsTelephone, npc.assis
// src/npc.js (relecture de 3b.5) : npc._menerPoseTelephone(vise, dureeS, cacher) mène le poids de la pose vers 0 ou 1 en
//   dureeS s de jeu (smoothstep), téléphone caché à l'arrivée à 0 si cacher ; avancé par update, avant la pose, vivant ou
//   mort. La fuite (_lacherTelephone : écran éteint, CLIP_FADE, caché au bout) et la mort (die : écran éteint, 0,35 s,
//   gardé dans la main) s'en servent ; decrocher et raccrocher (3b.6) aussi, en APPEL.poseS
// src/npc.js : une seule accroche, en tête de NPC.update (hors REACT, ALERT, FLEE)
new NPC({ …, routine, telephone: true | 'poche', assise, cap, immobile, accessoire })
npc.routine ; npc.vitesseRoutine ; npc.suspendreRoutine() ; npc.prendreEvenements()   // ['decroche', 'fuite', …]
npc.decrocher() ; npc.raccrocher()        // 3c écrit telephoner(dureeS) avec ces deux-là, sur un PNJ créé telephone: 'poche'
npc.fuirVers([x, z], vitesseMS) ; npc.vitesseFuite   // créés en 3b.10 si A8 n'en a pas l'équivalent
//   fuirVers appelle d'abord flee() (lever devant l'assise, téléphone lâché, routine suspendue, 'fuite' poussé à
//   l'entrée en fuite), remet lockState à null, puis pose cibleFuite et vitesseFuite ; _move vise cibleFuite à chaque
//   image, en ligne droite ; flee() ne touche pas à cibleFuite. vitesseFuite vaut allure.fuite de la mission dès la
//   construction (3b.13)
npc.partirVers([x, z], vitesseMS)                    // (3b.14) marche droit vers un point, lockState levé
npc.react(pos, { dureeS = 3, puis = null })          // puis : fonction appelée une fois à la fin de la réaction
// src/npc.js (3b.10) : accessoires tenus sur un os, aucun tirage ; option accessoire : un nom de ACCESSOIRES
export const ACCESSOIRES   // { nom: { os, decalage, repli, fabrique } } : sacoche (3b.10) ; 3c.8 y ajoute casque, registre,
                           //   planchette ; les noms sont recopiés dans defautsDeForme (modules purs), un test les compare
npc._addAccessoire(nom)    // os trouvé par boneKey (src/shot/hitzones.js), échelle du monde compensée, castShadow faux,
                           //   géométrie et matière propres au PNJ, libérées par dispose() ; repli procédural ; 3d.11
                           //   l'étend à un objet déjà construit (la casquette de Haas)
// src/campaign/mentions.js (3b le crée ; 3c y ajoute ORDRE RESPECTÉ et TRIPLÉ, lus dans les champs de la mission)
export function mentionsDuRapport(mission, bilan)    // seul point d'entrée des mentions (rapport, fil, kill-cam)
export function bonusEnchainement(ecartS, regle)
// src/campaign/panique.js (3b.10) : fuirAutour(npcs, pos, rayon, { exclure }), reagirAutour(npcs, pos, rayon),
//   reactionsAuTirManque(npcs, point, mission), ciblesExclues(mission) → npc => booléen (les cibles d'une mission à
//   sorties, à abris ou à apresTirManque ne fuient que par la réaction d'A8)
// src/main.js : bilanDeMission() → { tirs, morts: [{ cibleId, t }], enchaine } (t : missionClock), remis à zéro par
//   startLevel ; double élimination sur missionClock pour toutes les missions ; fleeNearby(pos, rayon, { exclure }),
//   appelé par killTarget avec { exclure: ciblesExclues(currentMission) } ; au tir manqué, reactionsAuTirManque
//   applique la même exclusion
// scripts/memtest.mjs : BUDGETS_MISSIONS (M1, M2, M6 ; 3c y ajoute M3, M4 et leurs décors, 3d M5 et ses étapes virage et
//   ligne, chacun par affectation, jamais par une nouvelle déclaration) et checkBudgets(entries, { qualite } = {}, budgets =
//   BUDGETS_MISSIONS), une étape `${m}-${clé}` par clé d'un budget dont la valeur est un objet ; ETAPES_MENU, compareMenu,
//   --menu=<annexe>
// scripts/capture-mission.mjs : ZOOM=<z>, VISER=quoi[:n], ATTENDRE=<expression> (3c y ajoute NIVEAUX et ECRAN ; 3d CONVOI,
//   REGARD et MESURE, lus par scripts/capture-options.mjs)
```

## Écarts à la spec, validés

Ce que ce plan fait autrement que la spec, ou ce qu'il y ajoute. Validé par le calcul cité, ou par le go de Rayan du 31 octobre 2026 (« pour toute question ouverte d'un plan, la recommandation ») pour les points renvoyés aux « Questions pour Rayan ». 3b.1 reporte cette liste dans la spec (§2 « 3b », sous-titre « Précisions et écarts de l'exécution ») et les décisions au §4, dans le commit du plan ; 3b.16 y met les valeurs mesurées.

| # | Écart | Phrase de la spec remplacée ou complétée | Tâche |
|---|---|---|---|
| 1 | La distance au point de référence a un témoin rouge : mesurée à `4b6e4e8`, M2 est à 31,5 m pour 42 et M6 à 25,7 m pour 38 ; M1 n'a pas de regard | Tests 3b : « Vert aujourd'hui pour M1, M2 et M6 : non-régression » | 3b.7, 3b.9, 3b.11 |
| 2 | Le menu est comparé à la mesure de départ du sous-lot (`<date>-memtest-depart-3b*.json`), après avoir vérifié que les annexes des lots 1 et 2 sont identiques sur le menu ; les programmes d'un retour au menu ne sont pas comparés (shaders des matériaux partagés des modèles, compilés sous l'éclairage de chaque carte) | Tests 3b : « Le menu garde ses compteurs du memtest du lot 1 à l'unité près » | 3b.1, 3b.16 |
| 3 | Lisibilité de M6 mesurée aussi à ×6 (le téléphone y passe de 9 à 13,5 px dans le tampon de Bas) ; valeurs du calcul refait : M1 357 px et 14,5 px, M6 196 px | Critères de fin 3b, tableau de lisibilité (M1 358 px et 14,6 px, M6 ×4 194 px) | 3b.16 |
| 4 | Plongée de M6 de 22,5° à 26,7° (calcul refait sur les places de la fête) | §3, M6 : « 22,7 à 27,1° » | 3b.11 |
| 5 | Bonus d'enchaînement et double élimination comptés au temps de la mission (`missionClock`) pour toutes les missions, M3 et M4 compris (la pause et le ralenti n'y comptent plus) | Lot 2 : 4 s sur `performance.now()` ; la spec du lot 3 ne fixe pas l'horloge | 3b.8 |
| 6 | M2, tir manqué près des frères : accroupis 2,5 s sur place, puis fuite vers la ruelle (la stupeur de 0,4 s vaut pour la mort d'un frère) | §3, M2 : « survivant stupéfait 0,4 s puis course vers la ruelle » | 3b.10 (question 2) |
| 7 | M2 : 2,8 ± 0,1 s depuis le milieu de l'encaissement (Luc) ; Marc, depuis sa place de suiveur, met de 2,2 à 3,4 s | §3, M2 : « course vers la ruelle (2,8 s) » | 3b.10 |
| 8 | M6 : aucun garde | §3, M6 : 23 civils (la mission d'aujourd'hui a 2 gardes) | 3b.12 (question 1) |
| 9 | M6 : fuite à 2,5 m/s dans la foule | Rien dans la spec ; 5,6 m/s aujourd'hui | 3b.13 (question 4) |
| 10 | M6 : réplique d'Anton « Il raccroche. Il s'en va. » au raccroché | Décision 8 : « l'écran s'éteint et il se lève » | 3b.14 (question 3) |
| 11 | M6 : deux leurres en `gangster_man_02` au polo de la cible, l'un sur la place voisine de la sienne : seul le comportement (le téléphone, ne pas danser) identifie la cible ; un seul téléphone dans la salle (la danseuse qui consulte son écran du rapport M6 n'est pas reprise) | §2 « 3b », foule de M6 : rôles fixes sans leurre ; rapport M6 : « un homme assis du même modèle sans téléphone, une danseuse qui consulte son écran » | 3b.12 (question 6 ; sosie jugé par Rayan au titre de H3, 3b.16) |
| 12 | Pendant la pose du téléphone, la main droite n'est plus une zone touchée : la balle la traverse et touche la tête | Spec du lot 2, §3.4 : mains comptées « membre » | 3b.5 (question 5) |
| 13 | M6 : double porte de 2,2 m au milieu du mur gauche (z = −20,5), pour que la fuite et le départ en ligne droite passent de chaque place | §3, M6 : « porte ENTRÉE » (sans position) | 3b.11 |
| 14 | M2 : boucherie, étal et ruelle reculés d'un mètre (façade en z = −23,5), pour que la place de Marc ne tombe jamais dans l'étal et que la ligne droite vers l'embouchure passe devant le soubassement de la boucherie | §3, M2 : boucherie, ruelle, étal (sans cotes) | 3b.9 |
| 15 | M1 : le garde se tient à 1,8 m de Markov dans l'allée, derrière ou devant lui (la place symétrique la plus proche), jamais dans un comptoir | §3, M1 : « garde du corps à 3 m ou moins » | 3b.8 |
| 16 | M2 : Luc porte une sacoche d'encaissement visible (boîte de cuir sombre à la ceinture, tenue sur l'os `Hips`), que la fiche nomme (« POLO BLANC · SACOCHE ») : la fiche ne promet qu'un signe que le jeu montre. Première lecture de la décision 10, recommandation appliquée le 24 novembre 2026 en attendant la réponse de Rayan (`decisions-rayan.md` ; question de la tâche A9 du plan de 3a) ; relevée en 3b.1 | §3, M2 : « sacoche (à trancher) » ; §4, décision 10 : « sacoche de Luc dans la fiche HUD seulement » (les deux lectures : précisions de la tâche A7) | 3b.10 |

## Carte des fichiers

| Fichier | Responsabilité | Tâches |
|---|---|---|
| `scripts/memtest.mjs`, `tests/gfx/memtest.test.js` | comparaison du menu à une mesure de référence (`compareMenu`, `--menu`), budgets des missions (`BUDGETS_MISSIONS`, `checkBudgets`) | 3b.1, 3b.16 |
| `src/maps/controle.js` (neuf), `tests/maps.controle.test.js` | œil dégagé, lignes de tir, apparitions et chemins hors obstacles, écart à l'annonce, éclairement des lampes | 3b.2 |
| `src/maps/geometries.js` (neuf), `src/maps/prims.js`, `tests/maps.decor.test.js` | fusion maison des géométries (`fusionnerGeometries`, sans `BufferGeometryUtils`), `plane` placé, fenêtres fusionnées, `immeuble`, `lampe` en candelas, `panneau` de texte, `blocs` fusionnés | 3b.3 |
| `src/campaign/missions/index.js`, `src/campaign/apparitions.js` (neuf), `src/main.js` (`mountLevel`) ; `tests/campaign/main.casting.test.js` (A6) et `tests/campaign/main.identification.test.js` (A7), qui exécutent `mountLevel` | zones et points nommés, une entrée par garde (`casting.gardes.entrees`), apparitions par rôle hors des obstacles, options des PNJ (cap, assise, téléphone) | 3b.4, 3b.5, 3b.6, 3b.12 |
| `src/gfx/phonePose.js` (neuf), `src/npc.js`, `src/shot/hitzones.js` | téléphone sur la main droite, bras posé à l'oreille, écran qui éclaire la joue, main du téléphone hors des zones touchées ; `assise` séparée de `telephone` | 3b.5 |
| `src/campaign/routines.js` (neuf), `src/npc.js`, `src/shot/tuning.js` | fabrique `creerRoutine`, routines `suiveur` et `appel`, accroche unique de `NPC.update`, décrocher et raccrocher | 3b.6, 3b.14 (`allerVers`) |
| `src/maps/m1-rue.js`, `src/campaign/missions/m1.js` | M1 : toit, rue en travers, marché de nuit ; Markov, son garde, radio, UNE BALLE | 3b.7, 3b.8 |
| `src/campaign/mentions.js` (neuf) | bonus d'enchaînement par mission, mentions du rapport | 3b.8, 3b.10 |
| `src/maps/m2-place.js`, `src/campaign/missions/m2.js`, `src/campaign/panique.js` (neuf) | M2 : toit de 18 m, boucherie, ruelle ; la paire, la fuite, le tir manqué (cibles d'une mission à sorties écartées de la fuite immédiate : `ciblesExclues`), ENCHAÎNÉ | 3b.9, 3b.10 |
| `src/npc.js` (`ACCESSOIRES`, `_addAccessoire`), `tests/npc.accessoires.test.js` (neuf) | accessoire tenu sur un os : la sacoche de Luc (décision 10, première lecture), mécanisme que 3c.8 étend de trois entrées et 3d.11 à un objet déjà construit | 3b.10 |
| `src/maps/m6-fete.js`, `src/campaign/missions/m6.js`, `src/campaign/party.js` (neuf) | M6 : atelier sous verrière, rue, baie vitrée, salon ; fête à rôles fixes, porte, appel de 90 s | 3b.11 à 3b.14 |
| `src/audio.js` | la fête qu'on entend, coupée par la panique | 3b.15 |
| `scripts/verif-mission.mjs`, `scripts/capture-mission.mjs` | parcours et captures de M1, M2, M6 ; `ZOOM`, `VISER`, `ATTENDRE` | 3b.5, 3b.7 à 3b.16 |
| `docs/superpowers/REPRISE.md`, `docs/superpowers/specs/annexes/README.md`, annexes memtest, la spec du lot 3 | mesures, captures, restes, écarts et décisions | 3b.1, 3b.16 |

---

### Tâche 3b.1 : point de départ, le menu figé gardé à l'unité près, les budgets des missions [M]

**Fichiers :** créer `docs/superpowers/plans/<date>-lot3b-proches.md` (ce plan, rangé tel quel), `docs/superpowers/specs/annexes/<date>-memtest-depart-3b.json` et `<date>-memtest-depart-3b-bas.json` (`<date>` : jour de la mesure, AAAA-MM-JJ) ; modifier la spec du lot 3 (§2 « 3b » : sous-titre « Précisions et écarts de l'exécution » ; §4 : décisions 12 à 17), `scripts/memtest.mjs:52-111` (`BUDGETS_MISSIONS` et `checkBudgets` à côté de `checkMemtest`), `:113-128` (`compareMenu` à côté de `compareM6`), `:250-321` (option `--menu` ; `--check` applique aussi `checkBudgets`), en-tête `:5-19`, `tests/gfx/memtest.test.js:276-306` (deux blocs neufs après celui de `compareM6`).

**Interfaces :**
```js
// produit (scripts/memtest.mjs)
export const ETAPES_MENU = ['menu', 'menu-campagne', 'menu-m6', 'menu-final']
export function compareMenu(entries, reference)   // → [{ critere, ok, detail }], un critère par étape du menu
export const BUDGETS_MISSIONS = { M1: { appels: 650 }, M2: { appels: 450 }, M6: { appels: 330 } }
  // par étape de mission, à la vue de départ : appels, et triangles s'il est donné ; toute clé dont la valeur est un objet
  // { appels, triangles? } est une étape de plus, `${m}-${clé}` : 3c y ajoute M3 et M4 avec leur decor (étapes M3-decor,
  // M4-decor), 3d M5 avec virage et ligne (M5-virage, M5-ligne), par affectation (BUDGETS_MISSIONS.M3 = …), jamais par
  // une nouvelle déclaration. Les triangles de M6 restent dans checkMemtest.
export function checkBudgets(entries, { qualite } = {}, budgets = BUDGETS_MISSIONS)   // [{ critere, ok, detail }] ; [] en
                                                                                     //   Haut ; étape absente : échec ;
                                                                                     //   budgets : une partie de la table
                                                                                     //   pour une annexe d'avant un ajout
// ligne de commande : --menu=<annexe>.json   (code de sortie 1 si une étape du menu diffère) ;
//   --check = checkMemtest + checkBudgets (code de sortie 1 au premier échec)
```

- [x] Créer la branche `lot3-proches` depuis `main` ; ranger ce plan dans `docs/superpowers/plans/<date>-lot3b-proches.md` ; reporter dans la spec la section « Écarts à la spec, validés » (§2 « 3b », sous-titre « Précisions et écarts de l'exécution », un point par ligne du tableau) et, au §4, les décisions 12 à 17 (les six « Questions pour Rayan » de ce plan, tranchées par le go du 31 octobre 2026, chacune citée avec sa tâche ; au premier numéro libre, relevé au départ, point 4 : 12 attendu ; 3c et 3d numérotent les leurs à la suite, règle commune des contraintes globales) ; commit `docs: plan du sous-lot 3b, missions proches et menu ; écarts et décisions reportés dans la spec`.
- [x] Relevé de départ, écrit au journal : les interfaces de A5 à A9 (tableau « Interfaces de 3a consommées » : nom réel en face de chaque nom de ce plan, dont `reagir`, `fuirVersLaSortie`, `signaler`, le rayon d'atteinte `r` des sorties et la vitesse de fuite par mission si A8 en a une ; si A8 fait fuir vers un point, passe-t-il par `flee()` ; A8 exclut-il les cibles de `fleeNearby` quand la mission a des sorties, au tir manqué et à la mort d'une cible ; dans quel ordre la branche du tir manqué de `resolveBullet` appelle `fleeNearby`, `reactNearby` et la réaction d'A8), la forme de `casting.gardes` dans `main` (`{ nombre, modele, teinte }` d'A6 à `1e0f5d3`), les lignes citées retrouvées, les chantiers fusionnés dans `main` (lot 5 G1, G2, G3, N1, N2, D1, D2, J2 ? lot 6 P0 ? bar étape 1 ? cinématiques C0 à C5 ?), `node scripts/poids.mjs --check` s'il existe (vert ou non sur `main`, sous le verrou des tests), les tests qui exécutent des fonctions de `main.js` telles quelles (`git grep -n "executer(\[" -- tests` : fichier, fonctions exécutées, noms de la portée ; contraintes globales), le premier numéro libre du §4 de la spec ; la lecture de la décision 10 (sacoche de Luc) telle que la spec la note (§4, décision 10, ou précisions de la tâche A7 : réponse de Rayan à la question de la tâche A9 du plan de 3a, reportée par A9 ou par l'intégrateur). Première lecture, un objet porté par Luc que la fiche nomme (la recommandation, appliquée le 24 novembre 2026 en attendant la réponse de Rayan, `decisions-rayan.md`) : 3b.10 tel quel ; si la spec ne note encore aucune lecture, 3b.1 y écrit celle-ci à la décision 10, avec sa date et sa source, dans le commit du plan (écart 16). Seconde lecture, la fiche seulement : s'arrêter avant 3b.10 et le dire à l'intégrateur, qui retire de 3b.10 la sacoche posée sur Luc (l'objet, ses tests et ses témoins, l'écart 16) et rend à 3c.8 le mécanisme d'accessoire (`ACCESSOIRES`, `_addAccessoire`, option `accessoire`, `tests/npc.accessoires.test.js`) ; la fiche garde alors « POLO BLANC · SACOCHE ». Lancer la suite complète (`bash …/verrou.sh tests "reprise 3b.1" -- npx vitest run --maxWorkers=2`) : nombre de tests verts noté (point de comparaison du sous-lot).
- [x] **Test d'abord** (`tests/gfx/memtest.test.js`, describe « compareMenu : le menu garde ses compteurs ») :
  - l'annexe Moyen du lot 2 comparée à elle-même : 4 critères tenus, un par étape de `ETAPES_MENU` ;
  - l'annexe Moyen du lot 2 contre celle du lot 1 (`2026-10-09-memtest-apres-lot2.json` contre `2026-10-07-memtest-apres-lot1.json`) : 4 tenus (menu 409 géométries, 3 textures, 5 programmes, 540 appels, 10 506 triangles ; retours 447, 32, 540, 10 506) ; même chose en Bas ;
  - les programmes d'un **retour** au menu qui changent (`menu-campagne` à 33 au lieu de 31, par mutation d'une copie de l'entrée) : tenu ; les programmes de l'étape **`menu`** qui changent (6 au lieu de 5) : échec « menu figé (menu) » ;
  - une étape absente ou en erreur : échec, jamais un succès par défaut ; une étape neuve d'un autre chantier (`menu-bar`, `M6-x4`) ajoutée à une copie : toujours 4 critères ;
  - **témoins rouges** : (1) l'entrée `menu` remplacée par l'entrée `M1` de la même annexe (le menu qui emprunterait la carte de M1 : 460 géométries, 608 appels, 386 303 triangles) : échec, avec « geometries 460 contre 409 » dans le détail ; (2) une version de `compareMenu` qui ne compare que géométries et textures (comme le critère « partie complète » de `checkMemtest`) laisse passer un menu redessiné à 600 appels : le test « appels 600 contre 540 : échec » est vu rouge sur elle.
- [x] **Test d'abord** (même fichier, describe « checkBudgets : budgets des missions du lot 3 ») : la table de 3b telle quelle, `expect(BUDGETS_MISSIONS).toMatchObject({ M1: { appels: 650 }, M2: { appels: 450 }, M6: { appels: 330 } })` (vrai encore quand 3c et 3d y ajoutent leurs entrées) ; tous les cas qui lisent une annexe ou une mesure passent en troisième paramètre une table réduite, prise dans la vraie par l'aide du test `const tableDe = cles => Object.fromEntries(cles.filter(k => k in BUDGETS_MISSIONS).map(k => [k, BUDGETS_MISSIONS[k]]))`, ici `tableDe(['M1', 'M2', 'M6'])` : sans elle, les entrées que 3c.3 (`M3`, `M3-decor`, `M4`, `M4-decor`) puis 3d.12 (`M5`, `M5-virage`, `M5-ligne`) ajoutent à la table, sans étape dans ces annexes, y échoueraient et feraient rougir ces assertions, qui ne se relâchent jamais (3c.3 et 3d.12 ajoutent leurs cas à côté, chacun avec sa table réduite, la règle des gardes d'annexes de 3b.16 et 3c.15). Avec cette table : l'annexe Moyen du lot 2 (M1 608 appels, M2 382, M6 294) : trois critères tenus (`budget de M1`, `budget de M2`, `budget de M6`), le détail donne « 608 appels (650 au plus) » ; en Bas (M6 290) : tenus ; une copie où M1 vaut 651 appels : seul `budget de M1` échoue, de même M2 à 451 et M6 à 331 ; l'étape `M2` absente ou en erreur : échec ; qualité `haut` : aucun critère ; la table `{ M9: { appels: 10, decor: { appels: 5, triangles: 100 } } }` seule en troisième paramètre donne deux critères, `budget de M9` et `budget de M9-decor` (la forme que 3c étend), et la table `{ M8: { appels: 10, virage: { appels: 5 }, ligne: { appels: 5 } } }` seule en donne trois, `budget de M8`, `budget de M8-virage`, `budget de M8-ligne` (celle que 3d étend) ; la table réduite `{ M1: BUDGETS_MISSIONS.M1 }` passée en troisième paramètre ne rend que `budget de M1` (la garde d'une annexe d'avant un ajout, 3b.16). **Témoins** : `checkBudgets` qui rend toujours vrai (mutation, vu rouge sur les trois échecs) ; une boucle qui ne connaît que `decor` (M8 : un seul critère, vu rouge). **Contre-épreuve** : une entrée `M9` ajoutée à `BUDGETS_MISSIONS` le temps d'une passe (ce que 3c.3 fera avec M3 et M4) laisse tous ces cas verts, puis retirée ; noté au rapport.
- [x] Lancer : `npx vitest run tests/gfx/memtest.test.js --maxWorkers=2` : rouge (fonctions non exportées, puis rouge sur chaque témoin remis le temps d'une passe).
- [x] **Implémentation** :
```js
// Le menu figé (spec du lot 3, Tests 3b : « le menu garde ses compteurs ») : le décor du menu (src/maps/menu.js) ne
// change pas quand les cartes des missions changent. Étape menu : les cinq compteurs ; retours au menu : géométries,
// textures, appels et triangles. Les programmes d'un retour ne sont pas comparés : ils comptent aussi les shaders des
// matériaux partagés des modèles, compilés pendant les missions sous l'éclairage de chaque carte, que 3b change exprès.
// Seules ces quatre étapes : une étape neuve d'un autre chantier n'est jamais comparée ici.
export const ETAPES_MENU = ['menu', 'menu-campagne', 'menu-m6', 'menu-final']
const COLONNES_MENU = ['geometries', 'textures', 'appels', 'triangles']
export function compareMenu(entries, reference) {
  const get = (list, n) => list.find(e => e.etape === n && !e.erreur)
  return ETAPES_MENU.map(n => {
    const now = get(entries, n), ref = get(reference, n)
    const cols = n === 'menu' ? [...COLONNES_MENU, 'programmes'] : COLONNES_MENU
    const ecarts = now && ref ? cols.filter(k => now[k] !== ref[k]) : cols
    return {
      critere: `menu figé (${n})`,
      ok: !!now && !!ref && ecarts.length === 0,
      detail: !now || !ref ? 'étape absente ou en erreur'
        : ecarts.length ? ecarts.map(k => `${k} ${now[k]} contre ${ref[k]}`).join(', ') : cols.map(k => `${k} ${now[k]}`).join(', '),
    }
  })
}

// Budgets des missions à la vue de départ (spec du lot 3, critères de fin de 3b, 3c et 3d), en Moyen ; appliqués aussi
// en Bas et en Auto (qui rendent moins), aucun en Haut. À part de checkMemtest : ses cinq critères gardent les annexes
// des lots 1 et 2. Un budget sans triangles ne compte que les appels ; une clé dont la valeur est un objet est une étape
// de plus, `${m}-${clé}` (decor de 3c ; virage et ligne de 3d).
export const BUDGETS_MISSIONS = { M1: { appels: 650 }, M2: { appels: 450 }, M6: { appels: 330 } }
export function checkBudgets(entries, { qualite } = {}, budgets = BUDGETS_MISSIONS) {
  if (qualite === 'haut') return []
  const get = name => entries.find(e => e.etape === name && !e.erreur)
  const out = []
  for (const [m, b] of Object.entries(budgets)) {
    const sous = Object.entries(b).filter(([, v]) => v && typeof v === 'object').map(([k, v]) => [`${m}-${k}`, v])
    for (const [etape, s] of [[m, b], ...sous]) {
      const e = get(etape), tri = s.triangles ?? Infinity
      out.push({ critere: `budget de ${etape}`, ok: !!e && e.appels <= s.appels && e.triangles <= tri,
        detail: e ? `${e.appels} appels (${s.appels} au plus)` + (s.triangles ? `, ${e.triangles} triangles (${s.triangles} au plus)` : '') : 'absente' })
    }
  }
  return out
}
```
  Dans `main(argv)`, `--check` : `const crit = [...checkMemtest(dump.etapes, { qualite }), ...checkBudgets(dump.etapes, { qualite })]` ; après le bloc `--comparer` (`:312-319`), un bloc `--menu=<annexe>` qui lit l'annexe, affiche `TENU`/`ÉCHEC` par critère et ajoute les échecs à `ko`. En-tête du script (`:5-19`) complété d'une ligne pour `--menu` et d'une pour les budgets.
- [x] Lancer le fichier de test : vert ; les gardes des annexes des lots 1 et 2 (`checkMemtest`, cinq critères) inchangées et vertes.
- [x] **Vérification réelle** (mesure de départ, sur la base fraîche) :
  `BASE_URL=http://localhost:5173/ bash …/verrou.sh chrome "reprise 3b.1 memtest" -- node scripts/memtest.mjs --check --qualite=moyen --menu=2026-10-09-memtest-apres-lot2.json --annexe=<date>-memtest-depart-3b.json`, puis la même en Bas (`--qualite=bas`, `--menu=2026-10-09-memtest-apres-lot2-bas.json`, `--annexe=<date>-memtest-depart-3b-bas.json`). Attendu : les critères de `checkMemtest` tenus (les cinq du lot 1, ou ceux du lot 5 s'il est fusionné : liste notée au journal), trois budgets tenus, quatre critères du menu tenus. Si le lot 5 est déjà fusionné, les retours au menu peuvent différer du lot 2 par les ressources des modèles : écrire l'écart au journal (étape, colonne, valeurs) ; à partir d'ici, **toute comparaison du menu se fait contre `<date>-memtest-depart-3b*.json`** (écart 2).
- [x] Captures de départ (Moyen puis Bas, `QUALITE=moyen` / `QUALITE=bas`) : `BASE_URL=http://localhost:5173/ QUALITE=moyen bash …/verrou.sh chrome "reprise 3b.1 captures" -- node scripts/capture-mission.mjs 3b-depart menu 1 2 3 4 5 6 lunette1 lunette2 lunette6 retour1 retour2 retour6`, et `VISER=cible` pour `tir1 tir2 tir6` ; dossiers `shots/3b-depart/`, `shots/3b-depart-bas/` ; empreintes (16 premiers caractères du SHA-256, imprimées par le script) au journal. Deux passes du `menu` : mêmes octets (déterminisme vérifié).
- [x] Suite complète par le verrou : verte, même nombre de tests plus les neufs.
- [x] **Commit** : `test(mesure): le menu garde ses compteurs, comparés à la mesure de départ du sous-lot 3b ; budgets des missions dans --check` (annexes de départ comprises).

**Fait le 24 novembre 2026** (`<date>` vaut `2026-11-24` : `docs/superpowers/plans/2026-11-24-lot3b-proches.md`, `annexes/2026-11-24-memtest-depart-3b.json` et `-bas.json`). Mesures, témoins et captures : spec §2 « 3b », « Précisions de la tâche 3b.1 », et README des annexes, « Lot 3 : sous-lot 3b, mesure de départ ». Ce qui diffère du texte ci-dessus, pour les tâches qui suivent :
- `compareMenu` : un compteur absent est un échec, même absent des deux côtés (dans le code ci-dessus, `undefined !== undefined` le laissait passer pour identique) ; détail « appels absent contre absent ».
- `checkBudgets` : les triangles ne comptent que si le budget en donne (`s.triangles === undefined || e.triangles <= s.triangles`) ; une étape sans compteur d'appels échoue.
- `--check` écrit « 8 seuils et budgets tenus » (cinq seuils, trois budgets) ou « n seuil(s) ou budget(s) dépassé(s) sur 8 ».
- Deux gardes de plus que ce plan n'en demandait, dans `tests/gfx/memtest.test.js` : « ligne de commande : --check applique les budgets, --menu compare le menu » (le câblage de `main`, lu dans le source, rouge sur le script d'avant) ; « annexes : mesure de départ du sous-lot 3b » (le menu du lot 2 à l'unité près et les trois budgets, en Moyen et en Bas ; elle ne rejoue pas `checkMemtest`, dont N2 du lot 5 changera les seuils). La garde de 3b.16 (annexes d'après 3b) s'écrit à côté, sur le même modèle.
- Le README des annexes a dès maintenant sa section du sous-lot (mode d'emploi de `--menu` et des budgets, règle « le menu se compare à la mesure de départ du sous-lot en cours ») : 3b.16 la complète au lieu de la créer.
- Les annexes de départ disent « d5daded (modifié) » : mesurées avant le commit de la tâche, l'arbre ne portant que `scripts/memtest.mjs`, son test et des docs en plus du commit du plan ; aucun fichier de `src/`.
- Captures : `lunette1` en Bas a été refaite une fois (`EBUSY` sur `DevToolsActivePort`, l'incident connu de REPRISE.md) ; planches de départ pour Rayan dans `shots/3b/3b.1/` (`depart-moyen.png`, `depart-bas.png`).
- Suite complète : 2 297 tests au départ, 2 328 après la tâche (31 de plus, tous dans `tests/gfx/memtest.test.js`).

**Relecture de la tâche (24 novembre 2026), trois remarques mineures corrigées** dans un commit à part ; 2 333 tests après lui (5 de plus, même fichier) :
- **Une option d'annexe sans son nom est refusée** : `--menu`, `--comparer` ou `--annexe` écrite sans « `=<nom>.json` » (ou avec une espace au lieu du signe égal) n'était pas lue par `main`, qui ne comparait ni ne copiait rien et sortait en 0 ; avec un nom vide (« `--menu=` »), l'erreur ne venait qu'une fois la mesure faite. `optionsSansNom(argv)` (exportée) rend celles à qui le nom manque, nom vide compris ; `main` les refuse **avant toute mesure**, message sur la sortie d'erreur, **code de sortie 2** (celui des erreurs du script ; 1 reste « un critère échoue »). Tests : describe « ligne de commande : une option d'annexe sans son nom est refusée », dont deux lancent la vraie commande (`CHROME` sur un fichier absent, dossier temporaire jetable : aucun Chrome, même sur le script d'avant). 3b.16, qui retouche ce fichier, n'a plus rien à y faire sur ce point.
- **`checkBudgets`, un compteur absent ou qui n'est pas un nombre** (`null` compris : JSON écrit ainsi un `NaN`, et `null <= 650` est vrai en JavaScript) est un échec, et le détail dit « appels absents (650 au plus) » ou « triangles absents (… au plus) » au lieu de « undefined appels ». La garde de 3b.16 et les cas que 3c.3 et 3d.12 ajoutent lisent ces textes.
- **`REPRISE.md`** (« Suite prévue », point 2) renvoie dès maintenant à ce plan versionné, dit la branche et le nombre de tests après 3b.1 ; le plan hors dépôt porte en tête un bandeau « remplacé ». La mise à jour complète de `REPRISE.md` reste à 3b.16, qui retire la ligne « 3b en cours » ; les deux nombres de tests donnés pour `main` (« Où on en est », « Comment on travaille ») ne sont pas touchés ici, pour ne pas croiser les fusions des autres chantiers.
- Témoins (détail dans la spec, §2 « 3b », précisions de 3b.1, « Relecture de la tâche ») : sur le script d'avant, 7 rouges sur 77, dont 5 de comportement ; neuf mutations du script, chacune seule et rouge.
- Restes relevés en corrigeant, non traités (hors de la tâche), à décider avec l'intégrateur en 3b.16 (case « Restes de la relecture de 3b.1 ») : une option **inconnue** (une faute de frappe, « `--menus=…` ») est toujours ignorée en silence, alors que `scripts/poids.mjs` la refuse ; le script est partagé (N2, B16, K13, P7 y ajoutent les leurs), une liste fermée d'options se pose donc quand elles sont connues. Dans `checkMemtest` (seuils du lot 1, que N2 du lot 5 reprend), « triangles de M6 » laisserait passer de même un compteur `null`.

### Tâche 3b.2 : contrôle du poste, chemins libres, éclairement des lampes [S]

**Fichiers :** créer `src/maps/controle.js`, `tests/maps.controle.test.js`.

**Interfaces :**
```js
// produit (src/maps/controle.js ; three seulement, ni DOM ni scène du jeu ; chaque contrôle rend une liste de défauts, en
// texte, vide si tout va bien)
export function oeilDegage(oeil, solides, near)          // œil dans un solide, ou solide à moins de near + 0,1 m
export function lignesDeTir(oeil, points, maillages)     // un maillage solide (userData.solid) entre l'œil et un point :
                                                         //   un défaut par point ; les maillages non solides sont ignorés
export function apparitionsLibres(points, obstacles, rayon = 0.35)   // points [{ nom, x, z }] dans un obstacle élargi
export function cheminsLibres(segments, obstacles, rayon = 0.35)     // segments [{ nom, de: [x, z], vers: [x, z] }] qui
                                                                     //   entrent dans un obstacle élargi : un défaut chacun
export function ecartALAnnonce(oeil, reference, annonce) // (distance - annonce) / annonce
export function eclairement(lumieres, point)             // somme des I × fenêtre / d² des PointLight (décroissance 2)
export function fusionnesPres(oeil, solides, distance = 3)   // maillage solide userData.fusionne à moins de distance de l'œil
```

- [x] **Test d'abord** (`tests/maps.controle.test.js`, scènes synthétiques en `THREE.Mesh` marqués `userData.solid` ; `vi.mock('../src/scene.js')` comme `tests/maps.solid.test.js:15-22`, pour importer `vitre()` de `src/maps/prims.js`) :
  - `oeilDegage([0, 2, 0], [boîte 1 × 1 × 1 en (0, 2, 0)], 0.1)` : un défaut « œil dans un solide » ; une boîte dont le dessus est 0,15 m sous l'œil : un défaut (0,15 < near + 0,1 = 0,2) ; à 0,25 m : aucun. **Témoin** : la marge prise à `near` seul (sans + 0,1) laisse passer le cas à 0,15 m (vu rouge).
  - `lignesDeTir` : œil (0, 10, 0), muret solide de 1 m de haut à 10 m (boîte en z −10, y de 0 à 1), points (0, 1,5, −20) et (0, 0,3, −11), maillages `[muret, vitreDevantLePointHaut]` (une boîte de 2 × 2 × 0,02 m en (0 ; 2 ; −15) passée par `vitre()`, donc sans `userData.solid`) : un seul défaut, pour le point bas, qui nomme le point et la matière. **Témoin** : la version sans filtre (le rayon lancé contre tous les maillages reçus) voit la vitre devant le point haut (deux défauts, vu rouge).
  - `apparitionsLibres([{ nom: 'a', x: 2.2, z: 1 }, { nom: 'b', x: 2.4, z: 1 }], [{ minX: 0, maxX: 2, minZ: 0, maxZ: 2 }])` : un défaut, pour `a` (dans l'obstacle élargi de 0,35 m), aucun pour `b`. **Témoin** : rayon 0 (le point `a` passe, vu rouge).
  - `cheminsLibres` contre le même obstacle : `{ nom: 's1', de: [-1, 1], vers: [3, 1] }` (le traverse) : un défaut qui nomme `s1` ; `de: [-1, 2.4], vers: [3, 2.4]` (au-dessus de l'obstacle élargi, 2,35) : aucun ; `de: [-1, 2.3], vers: [3, 2.3]` : un défaut ; un segment qui finit à 0,1 m du bord élargi : aucun. **Témoin** : rayon 0 (le segment à 2,3 passe, vu rouge).
  - `ecartALAnnonce([10, 14.2, 26.1], [2, 1.2, -1], 31)` vaut 0,00333 à 1e-4 près (distance 31,103 m).
  - `eclairement([PointLight(0xffffff, 8, 12) en (0, 2.2, 0)], [0, 0, 0])` vaut 1,649 à 0,001 près (8 / 2,2² × (1 − (2,2 / 12)⁴)²) ; sans portée (`distance` 0) 1,653 ; deux lampes s'additionnent ; une lumière qui n'est pas une `PointLight` (une `DirectionalLight`, jamais une `SpotLight` : 3c.5 les compte) est ignorée. **Témoin** : une décroissance en 1/d (vu rouge : 3,6).
  - `fusionnesPres([0, 2, 0], [boîte solide fusionne à 1 m], 3)` : un défaut ; la même boîte sans `fusionne`, ou fusionnée à 3,5 m : aucun. **Témoin** : le contrôle qui ignore `fusionne` (la boîte non fusionnée à 1 m donne un défaut, vu rouge).
- [x] Lancer : `npx vitest run tests/maps.controle.test.js --maxWorkers=2` : rouge (module absent, puis chaque témoin remis le temps d'une passe).
- [x] **Implémentation** (points délicats) :
```js
import * as THREE from 'three'
const nomDe = m => `${m.userData.surface || 'solide'} ${m.geometry?.type || m.type}`
const boiteDe = m => { m.updateWorldMatrix(true, false); return new THREE.Box3().setFromObject(m) }

// L'œil du poste : dans aucun solide, et aucun solide à moins de near + 0,1 m (spec du lot 3, Tests 3b). Boîte englobante
// du maillage dans le monde : exacte pour les boîtes non fusionnées, que les cartes gardent près des postes.
export function oeilDegage(oeil, solides, near) {
  const p = new THREE.Vector3(...oeil), marge = near + 0.1, out = []
  for (const m of solides) {
    const d = boiteDe(m).distanceToPoint(p)
    if (d === 0) out.push(`œil dans un solide (${nomDe(m)})`)
    else if (d < marge) out.push(`solide à ${d.toFixed(2)} m de l'œil (${nomDe(m)}), moins de near + 0,1 = ${marge.toFixed(2)} m`)
  }
  return out
}

// Un rayon de l'œil vers chaque point, contre les seuls maillages solides de la liste (une vitre, un feuillage, une
// bâche ne coupent pas la ligne), jusqu'à 2 cm avant le point.
export function lignesDeTir(oeil, points, maillages) {
  const o = new THREE.Vector3(...oeil), out = []
  const solides = maillages.filter(m => m.userData.solid)
  for (const m of solides) m.updateWorldMatrix(true, false)   // pièces des voitures dans leur groupe, comme solidHit
  for (const q of points) {
    const p = new THREE.Vector3(...q), d = p.distanceTo(o)
    const hit = new THREE.Raycaster(o, p.clone().sub(o).normalize(), 0, d - 0.02).intersectObjects(solides, false)[0]
    if (hit) out.push(`ligne de tir vers (${q.map(v => v.toFixed(2)).join(' ; ')}) coupée à ${hit.distance.toFixed(2)} m (${nomDe(hit.object)})`)
  }
  return out
}

export function apparitionsLibres(points, obstacles, rayon = 0.35) {
  const dans = (p, o) => p.x > o.minX - rayon && p.x < o.maxX + rayon && p.z > o.minZ - rayon && p.z < o.maxZ + rayon
  return points.filter(p => obstacles.some(o => dans(p, o))).map(p => `apparition « ${p.nom} » en (${p.x.toFixed(2)} ; ${p.z.toFixed(2)}) dans un obstacle`)
}

// Segment contre rectangle élargi (méthode des plaques) : la ligne droite d'un PNJ mené par une routine ou par une fuite
// vers un point, qui ne contourne rien.
export function cheminsLibres(segments, obstacles, rayon = 0.35) {
  const coupe = ([x0, z0], [x1, z1], o) => {
    let t0 = 0, t1 = 1
    for (const [p, d, lo, hi] of [[x0, x1 - x0, o.minX - rayon, o.maxX + rayon], [z0, z1 - z0, o.minZ - rayon, o.maxZ + rayon]]) {
      if (Math.abs(d) < 1e-12) { if (p <= lo || p >= hi) return false; continue }
      let a = (lo - p) / d, b = (hi - p) / d
      if (a > b) [a, b] = [b, a]
      t0 = Math.max(t0, a); t1 = Math.min(t1, b)
      if (t0 >= t1) return false
    }
    return true
  }
  return segments.flatMap(s => obstacles.filter(o => coupe(s.de, s.vers, o))
    .map(o => `chemin « ${s.nom} » coupé par l'obstacle (${o.minX} ; ${o.minZ}) à (${o.maxX} ; ${o.maxZ})`).slice(0, 1))
}

export function ecartALAnnonce(oeil, reference, annonce) {
  return (Math.hypot(oeil[0] - reference[0], oeil[1] - reference[1], oeil[2] - reference[2]) - annonce) / annonce
}

// Éclairement d'un point par les lampes (unités physiques de three r185 : intensité en candelas, décroissance en 1/d²,
// fenêtre de portée de getDistanceAttenuation), orientation des surfaces ignorée. Comparable à l'intensité de la
// lumière ambiante de la carte (0,85 la nuit).
export function eclairement(lumieres, point) {
  const p = new THREE.Vector3(...point)
  let e = 0
  for (const l of lumieres) {
    if (!l.isPointLight) continue
    l.updateWorldMatrix(true, false)
    const d = Math.max(0.1, l.getWorldPosition(new THREE.Vector3()).distanceTo(p))
    const fenetre = l.distance > 0 ? Math.max(0, 1 - (d / l.distance) ** 4) ** 2 : 1
    e += l.intensity * fenetre / d ** (l.decay ?? 2)
  }
  return e
}

// Règle des postes (contraintes globales) : aucun solide fusionné près de l'œil.
export function fusionnesPres(oeil, solides, distance = 3) {
  const p = new THREE.Vector3(...oeil)
  return solides.filter(m => m.userData.fusionne && boiteDe(m).distanceToPoint(p) < distance)
    .map(m => `solide fusionné à ${boiteDe(m).distanceToPoint(p).toFixed(2)} m de l'œil (${nomDe(m)})`)
}
```
- [x] Lancer le fichier : vert. Aucune carte n'est encore contrôlée (chaque carte entre dans le contrôle avec sa réécriture : 3b.7, 3b.9, 3b.11).
- [x] Suite complète par le verrou : verte.
- [x] **Commit** : `feat(cartes): contrôle du poste (œil dégagé, lignes de tir, apparitions, chemins, distance) et éclairement des lampes`

**Fait le 25 novembre 2026.** Témoins et décisions : spec §2 « 3b », « Précisions de la tâche 3b.2 ». Ce qui diffère du texte ci-dessus, pour les tâches qui suivent :
- **Le cas des lignes de tir** : la vitre est en (0 ; 2 ; −18), et non en (0 ; 2 ; −15), où la ligne du point haut passe à 3,63 m, au-dessus d'elle (son témoin serait resté vert) ; un test vérifie qu'elle coupe cette ligne. Le muret a 0,6 m d'épaisseur (la ligne du point bas passe au-dessus d'un muret de moins de 0,41 m).
- **`eclairement`** borne la décroissance comme three, `1 / max(d^decay, 0,01)`, la fenêtre de portée à la distance réelle (le code ci-dessus bornait la distance à 0,1 m) : mêmes valeurs en décroissance 2. `fusionnesPres` ne calcule qu'une boîte par maillage. `nomDe` reste au niveau du module : `oeilDegageParRayons` (3c.6) s'en sert.
- **Tests de plus que le plan** (42 cas en tout) : le near de la mission (0,5 en M3) et une face sur le côté de l'œil ; un solide, un muret et une lampe posés dans un groupe ; un mur derrière le point ; un segment qui finit ou part à 0,1 m du bord élargi, une diagonale qui frôle le coin élargi et une qui le coupe, un segment coupé par deux obstacles ; un écart négatif ; deux lampes, une hors de portée, une sur le point. Les six témoins du plan et sept de plus sont rejoués dans le fichier par des copies fautives du module (`moduleModifie`), avec la copie neutre : une tâche qui retouche `controle.js` (3c.5, 3c.6) garde ces textes ou met à jour les remplacements, que la copie neutre vérifie.
- Suite complète : 2 375 tests verts, 135 fichiers (42 de plus). Build sans erreur, bundle principal à 845,81 kB comme au départ (le jeu n'importe pas `controle.js`) ; `poids.mjs --check --avec-enquete` vert (598 120 o). Aucune ressource créée ni rien de visible : ni memtest, ni capture.
- [x] **Relecture (25 novembre 2026), remarques mineures corrigées** (spec §2, « Précisions de la tâche 3b.2 », dernier point) : `oeilDegage`, `lignesDeTir` et `fusionnesPres` lisent les groupes de la liste par leurs maillages solides (`solidesDe` ; un groupe était ignoré par les lignes de tir et les solides fusionnés, pris pour une seule boîte par l'œil) ; les bornes d'un obstacle s'écrivent au centimètre dans un défaut de `cheminsLibres` ; le bord exact de l'obstacle élargi est testé libre (apparition, chemin le long du bord ou jusqu'à lui), comme pour `blocked()` de `src/npc.js` ; une copie fautive rejouée n'est rouge que sur l'échec d'une assertion. 58 cas (16 de plus), neuf témoins rejoués de plus (23 en tout). Pour 3b.7, 3b.9, 3b.11 : `solidMeshes()` reste la liste à passer ; un groupe (les voitures d'une carte) peut s'y ajouter tel quel. Suite complète : 2 391 tests verts, 135 fichiers ; build sans erreur, bundle principal à 845,81 kB ; `poids.mjs --check --avec-enquete` vert (598 120 o).

### Tâche 3b.3 : primitives de décor (fenêtres fusionnées, lampe en candelas, panneau, blocs) [S]

**Fichiers :** modifier `src/maps/prims.js:141-150` (`plane`, deux paramètres de plus en fin de liste) et ajouter après `building` (`:270-315`) ; créer `src/maps/geometries.js`, `tests/maps.decor.test.js`. `src/maps/menu.js` et `building()` ne changent pas (le menu garde ses octets).

**Interfaces :**
```js
// produit (src/maps/geometries.js ; three seulement ; consommé par 3c.2, fusion.js, et par 3d.7 en repli)
export function fusionnerGeometries(geos, nom = '')   // BufferGeometry indexée : position, normal, uv mis bout à bout,
//   index décalés (pièces non indexées indexées au passage) ; erreur qui nomme la fusion si une pièce n'a pas exactement
//   ces trois attributs ; liste vide : null (fenetres et blocs ne créent alors aucun maillage). Jamais
//   BufferGeometryUtils : interdit au démarrage par G2 du lot 5 (scripts/budgets.js), où sont les cartes jusqu'à J4
// produit (src/maps/prims.js)
export function plane(w, d, color, y = 0, x = 0, z = 0)          // x et z neufs, en fin de liste : appels d'avant inchangés
export function fenetres(w, h, d, x, z, { faces = [1, -1], premierEtage = 2.6, decalage = 0.05 } = {})
  // les fenêtres d'une façade comme building() (colonnes, rangées, 45 % allumées, linteaux), fusionnées : un maillage
  // pour les allumées, un pour les éteintes, un pour les linteaux (solide) ; faces : 1 = face +Z, -1 = face -Z
export function immeuble(w, h, d, color, x, z, options)           // building() aux fenêtres fusionnées (options de fenetres)
export function lampe(x, y, z, { candelas, portee, couleur = 0xffd9a0, ampoule = 0.15 })   // → THREE.PointLight
export function panneau(texte, { largeur, hauteur, x, y, z, rotY = 0, fond = 0x111111, encre = '#f0e0b0', lumineux = true })
export function blocs(liste, couleur, { surface = 'pierre', obstacles = false, ombre = true } = {})
  // liste [{ w, h, d, x, y, z }] fusionnée en un maillage solide de cette matière ; obstacles : chaque bloc devient un
  // obstacle des PNJ (addObstacle), quelle que soit sa hauteur ; → THREE.Mesh, ou null pour une liste vide
// tout maillage fusionné (fenetres, blocs) porte userData.fusionne = true (règle des postes, fusionnesPres de 3b.2)
```

- [x] **Test d'abord** (`tests/maps.decor.test.js`, `vi.mock('../src/scene.js')` comme `tests/maps.solid.test.js:15-22`, hasard à graine `withSeed`) :
  - `fusionnerGeometries` : deux boîtes de 1 m (la seconde posée en (3 ; 0 ; 0)) et un cylindre à 8 segments : une géométrie de 56 triangles (12 + 12 + 32) ; un rayon parti de (3 ; 0 ; 5) vers −Z touche le maillage en z = 0,5 ; une pièce qui porte un attribut `color` lève une erreur qui nomme la fusion. **Témoin** : index non décalés (la seconde boîte pointe les sommets de la première, à l'origine : le rayon passe, vu rouge). Lecture du source : ni `src/maps/geometries.js` ni `src/maps/prims.js` n'importent `BufferGeometryUtils` (ni `three/examples/jsm/utils/`). **Témoin** : l'import de `mergeGeometries` de la première version de ce plan, remis le temps d'une passe (vu rouge). Liste vide : `fusionnerGeometries([], 'vide')` rend `null` ; `fenetres(4, 6, 4, 0, 0, { faces: [1] })` (une face de quatre fenêtres, deux colonnes et deux rangées comme `building`) sous une graine où aucune fenêtre n'a de linteau (environ 36 % des graines : 0,775⁴), puis sous une graine où aucune n'est allumée (environ 9 % : 0,55⁴), graines cherchées par le test parmi 1 à 64 et notées : aucune erreur, aucun maillage pour la liste vide, les autres présents ; `blocs([], 0x6b4a2e)` rend `null` sans rien ajouter à la carte. **Témoin** : la fusion sans la garde de la liste vide (la version de la révision précédente de ce plan : `TypeError` en lisant `geos[0].attributes`, vu rouge sur les trois cas).
  - `immeuble(10, 14, 10, 0x777777, 0, 0)` ajoute au plus 12 objets à la carte ; `building` aux mêmes cotes en ajoute plus de 30 (fenêtres une à une). **Témoin** : un `immeuble` qui délègue à `building` (vu rouge).
  - Sous la même graine, `immeuble` pose autant de fenêtres que `building` (quads des deux maillages de fenêtres = colonnes × rangées × faces = 4 × 4 × 2), aux mêmes x et y, à 5 cm de la façade (z = ±(d / 2 + 0,05)) ; corps, corniche, parapet, soubassement solides en pierre, porte en bois, fenêtres et lampes jamais solides ; le maillage des linteaux est solide et porte `userData.fusionne`.
  - `fenetres(…, { faces: [-1], premierEtage: 4.6 })` : aucune fenêtre sur la face +Z, aucune sous 4,6 m.
  - `lampe(0, 2.2, 0, { candelas: 8, portee: 12 })` : une `PointLight` d'intensité 8, de portée 12, de décroissance 2, et une ampoule en `MeshBasicMaterial` non solide ; `eclairement([lampe], [0, 0, 0])` (tâche 3b.2) vaut 1,649 à 0,001 près.
  - `panneau('BOUCHERIE · SANCTECHAIR', …)` : un plan à texture de canevas (sans contexte 2D sous jsdom, texture unie : la règle de `canvasTexture` de `src/prologue/apartment.js:17-21`), non solide ; libéré par `clear()` (faux renderer `tests/gfx/fakeRenderer.js` : textures revenues à 0).
  - `blocs([{ w: 2.4, h: 0.9, d: 1.5, x: 0, y: 0.45, z: 0 }, { …, x: 3 }], 0x6b4a2e, { surface: 'bois', obstacles: true })` : un seul maillage, solide, en bois, marqué `fusionne`, deux obstacles ajoutés à `getObstacles()`. **Témoin** : `obstacles` ignoré (vu rouge : aucun obstacle, la règle de `box()` ne retient que les blocs de 1,1 m et plus).
  - `plane(8, 80, c, 0.01)` posé comme avant en (0 ; 0,01 ; 0) ; `plane(200, 8, c, 0.01, 0, 13)` en (0 ; 0,01 ; 13).
- [x] Lancer : `npx vitest run tests/maps.decor.test.js --maxWorkers=2` : rouge.
- [x] **Implémentation** : `src/maps/geometries.js` (en-tête : pourquoi une fusion maison, et non `mergeGeometries` de `three/examples/jsm/utils/BufferGeometryUtils.js`, que l'enquête charge à la demande : ce module est interdit au démarrage depuis G2, et les cartes y sont jusqu'à J4) :
```js
import * as THREE from 'three'
const ATTRIBUTS = ['position', 'normal', 'uv']
export function fusionnerGeometries(geos, nom = '') {
  if (!geos.length) return null   // rien à fusionner (une façade sans fenêtre allumée, ou sans linteau) : aucun maillage
  let sommets = 0, indices = 0
  for (const g of geos) {
    const noms = Object.keys(g.attributes)
    if (noms.length !== ATTRIBUTS.length || !ATTRIBUTS.every(a => g.attributes[a]))
      throw new Error(`fusion ${nom} : attributs ${noms.join(', ')} (position, normal et uv attendus)`)
    sommets += g.attributes.position.count
    indices += g.index ? g.index.count : g.attributes.position.count
  }
  const tampons = ATTRIBUTS.map(a => new Float32Array(sommets * geos[0].attributes[a].itemSize))
  const index = new (sommets > 65535 ? Uint32Array : Uint16Array)(indices)
  let s = 0, k = 0
  for (const g of geos) {
    ATTRIBUTS.forEach((a, j) => tampons[j].set(g.attributes[a].array, s * g.attributes[a].itemSize))
    const n = g.attributes.position.count
    if (g.index) for (let i = 0; i < g.index.count; i++) index[k++] = g.index.array[i] + s
    else for (let i = 0; i < n; i++) index[k++] = s + i
    s += n
  }
  const out = new THREE.BufferGeometry()
  ATTRIBUTS.forEach((a, j) => out.setAttribute(a, new THREE.BufferAttribute(tampons[j], geos[0].attributes[a].itemSize)))
  out.setIndex(new THREE.BufferAttribute(index, 1))
  out.computeBoundingBox(); out.computeBoundingSphere()
  return out
}
```
  `fenetres` et `blocs` fusionnent par `fusionnerGeometries(liste, 'fenetres')` et `fusionnerGeometries(liste, 'blocs')`, géométries sources libérées après fusion ; une liste vide ne crée aucun maillage (une petite façade peut n'avoir aucune fenêtre allumée ou aucun linteau ; `blocs([])` rend `null`) ; `fenetres` reprend le tirage de `building` (`Math.random() < 0.45`, puis `< 0.5` pour le linteau) dans le même ordre ; `panneau` dessine le texte dans un canevas de 512 × (512 × hauteur / largeur), police `bold 64px 'Courier New'`, `CanvasTexture` en `SRGBColorSpace`, `MeshBasicMaterial` si `lumineux`, sinon `MeshLambertMaterial`, `traversable()` ; `lampe` crée `new THREE.PointLight(couleur, candelas, portee)` (décroissance 2 par défaut de r185) et une sphère `MeshBasicMaterial` de rayon `ampoule`, les deux par `add()`. 3b ne dépend pas de `src/gfx/batcher.js` (étape 1 du bar) : si ce fichier est dans `main`, le noter au journal comme reprise possible après le lot 3, sans l'utiliser.
- [x] Lancer le fichier : vert.
- [x] **Vérification réelle** : aucune carte ne s'en sert encore. `BASE_URL=http://localhost:5173/ QUALITE=moyen bash …/verrou.sh chrome "reprise 3b.3" -- node scripts/capture-mission.mjs 3b-3 menu 1 2 3 4 5 6` : mêmes octets que `shots/3b-depart/` pour les sept. Si `scripts/poids.mjs` est dans `main` : `bash …/verrou.sh tests "reprise 3b.3" -- node scripts/poids.mjs --check` vert (ou rouge seulement de ce que `main` portait au départ, noté au journal) et `--rapport` : `BufferGeometryUtils` absent du démarrage.
- [x] Suite complète par le verrou : verte.
- [x] **Commit** : `feat(cartes): fusion maison des géométries, fenêtres fusionnées, lampe réglée en candelas, panneau de texte et blocs fusionnés`

**Fait le 25 novembre 2026.** Témoins et décisions : spec §2 « 3b », « Précisions de la tâche 3b.3 ». Ce qui diffère du texte ci-dessus, pour les tâches qui suivent :
- **`panneau`** dessine dans un canevas de **1 024 px** de large (et non 512) : l'enseigne de 7 m de la boucherie fait environ 950 px à l'écran à ×6 depuis le poste de M2 (45 m, 1080p), et 512 texels l'étireraient presque du double. Le texte n'est plus à 64 px fixes (sur 512 px, « BOUCHERIE · SANCTECHAIR » en ferait 883 : il déborderait) : 62 % de la hauteur du canevas, réduit pour tenir dans 90 % de sa largeur, en Courier New gras (`monospace` en repli).
- **`fenetres`** gagne l'option `couleurLinteaux` (0x3c3a3e par défaut ; `immeuble` passe celle de `building`, la façade assombrie) et rend `{ allumees, eteintes, linteaux }`, chacun un maillage ou `null`. Son motif est tiré d'un trait, avant de créer le moindre objet (three tire au hasard l'identifiant de chaque objet qu'il crée) : sous une même graine, il ne dépend pas du nombre de pièces, mais il n'est pas celui de `building`, qui mêle ses tirages aux créations. `premierEtage` est la hauteur du milieu de la première rangée (2,6 m : `building`) ; rangées et pas sont ceux de `building` pour 2,6, sauf sur une façade basse (relecture, ci-dessous).
- **`immeuble`** : porte et petite lampe suivent `faces` (une face sans fenêtres n'a pas de porte : 3b.7 retire les faces arrière si M1 dépasse son budget d'appels). La porte reste celle de `building` (plan à 2 cm du mur, sa moitié basse derrière le soubassement).
- **`blocs`** : `obstacles: false` (défaut) applique la règle de `box()` (bloc de 1,1 m ou plus, base sous 1,5 m), et non « aucun obstacle » ; témoin : un mur de 3 m traversable.
- **`lampe`** sans candelas est une erreur (la lumière n'éclairerait rien, sans bruit).
- **Lecture du source** : tout ce que `src/maps/index.js` importe statiquement, de proche en proche (les six cartes, le menu, `prims.js`, `geometries.js`, `scene.js`…), et non les deux seuls fichiers : aucun module de `three/examples/jsm/utils/`.
- **Pour 3b.9, vu sur la planche** (`shots/3b/3b.3/planche/`, hors dépôt) : avec `premierEtage: 4.6`, la première rangée de la boucherie descend à 3,9 m (fenêtres de 1,4 m) et l'enseigne prévue en y = 3,9 (de 3,5 à 4,3 m) en couvre le bas ; monter la rangée (`premierEtage` de 5,1 m au moins : bas des fenêtres à 4,4 m) ou baisser l'enseigne. La porte d'`immeuble` est au milieu de la face +Z, sous l'enseigne, là où 3b.9 pose sa vitrine (sa porte à lui est en x = 3,2) : la vitrine en z = −23,45 la couvre, ou 3b.9 pose sa façade avec `fenetres` et `box` plutôt qu'`immeuble`. **Rien ne flotte** (relecture) : `lampe()` ne pose qu'une ampoule, une sphère sans support ; sur la planche, celle de la vitrine flotte devant la façade. Toute lampe de vitrine, de façade ou de ruelle a une potence ou une applique (`box` ou `cylinder` fin, en métal, au-dessus de 1,5 m : pas un obstacle), un fût ou un câble, ou son ampoule touche le mur ou l'auvent, pour que rien ne flotte à ×6 depuis le poste. Relu sur les tables du plan : en M2, l'ampoule de la vitrine (0,08 m à y = 3,0, z = −22,2) touche le dessous de l'auvent (y = 3,05) s'il est posé comme prévu, mais **la lampe de la ruelle en (9 ; 4 ; −31) est à 1,85 m de chaque mur : elle prend une potence depuis le mur x = 11 ou un câble tendu entre les deux murs** ; les lampadaires de M2 (fût jusqu'à 5,0 m, ampoule de 5,0 à 5,3) et ceux de M1 (fût jusqu'à 6,5 m, ampoule de 6,45 à 6,75), la lampe du point d'appel de M1 (sous le câble à 3,5 m, ampoule jusqu'à 3,55) sont portés ; en M6 (3b.11), les deux lampadaires côté villa `lampe(±14, 6.2, -14.5)` sur le fût d'aujourd'hui (6 m, `src/maps/m6-fete.js:167`) : l'ampoule par défaut de 0,15 m s'arrête à 6,05 m, 5 cm au-dessus (près de 9 px à ×6 depuis le poste, à 34 m), d'où `ampoule: 0.2` (celle d'aujourd'hui) ou un fût de 6,05 m.
- **Constaté, d'avant la tâche** : le code de `mergeGeometries` est déjà dans le bundle principal. `GLTFLoader` (par `src/characters.js`) importe `toTrianglesDrawMode` de `BufferGeometryUtils`, qui y entre donc tout entier, avec ce qu'en prend l'enquête. C'est l'affaire de G2 du lot 5 ; les cartes n'y sont pour rien (lecture du source ci-dessus ; bundle principal à 845,82 kB, 845,81 au départ : les primitives neuves, que rien n'appelle encore, n'y sont pas). `src/gfx/batcher.js` n'est pas dans `main`.
- Tests : `tests/maps.decor.test.js`, 58 cas. Suite complète : 2 449 tests verts, 136 fichiers. Captures du menu et de M1 à M6 identiques à l'octet près à `shots/3b-depart/` ; build sans erreur ; `poids.mjs --check --avec-enquete` vert (598 120 o). Aucune ressource créée dans le jeu (rien n'appelle les primitives) : ni memtest.
- [x] **Relecture (25 novembre 2026), remarques mineures corrigées** (spec §2, « Précisions de la tâche 3b.3 », dernier point) : (1) `fenetres` ne force plus une seconde rangée qui chevauche la première : les rangées de `building` (deux au moins) tant que leur pas tient 1,6 m (`PAS_MIN` : la fenêtre de 1,4 m et une bande de 20 cm où tient le linteau), une de moins sinon ; une façade plus basse que `premierEtage + 2,4` m (pas la place d'une rangée entière, du premier étage à 0,8 m sous le toit) est une erreur qui la nomme (cotes et position), levée avant que `fenetres` ne crée rien (`immeuble` a déjà posé son corps : la carte ne se monte pas, de toute façon). Aucune façade des tables de 3b.7, 3b.9 et 3b.11 ne change (la boucherie à `premierEtage: 4.6` ou 5,1 garde ses deux rangées). `immeuble` ne diffère de `building` que sous `premierEtage + 4,0` m, là où `building` fait chevaucher ses rangées ; `building` ne change pas (le menu garde ses octets). La façade de quatre fenêtres des tests passe de 4 × 6 m (deux rangées à 1,3 m l'une de l'autre chez `building`) à 4 × 8 m ; graines inchangées (1 et 10). (2) Les linteaux partent du mur et passent 5 cm devant le plan de leurs fenêtres (profondeur `max(0,1 ; decalage + 0,05)`) : rien ne change jusqu'à 5 cm de décalage ; au-delà, ils ne restent plus derrière leur fenêtre. (3) Note « Rien ne flotte » ci-dessus, pour 3b.9 et 3b.11. 67 cas (9 de plus : trois cas, trois copies fautives rejouées et leurs copies neutres). Suite complète : 2 458 tests verts ; build identique à l'octet près au précédent (rien n'appelle encore les primitives : captures et memtest inchangés par construction) ; `poids.mjs --check --avec-enquete` vert (598 120 o). Planche avant et après (`shots/3b/3b.3/mineures/planche.png`, hors dépôt).

### Tâche 3b.4 : zones nommées, une entrée par garde, apparitions par rôle hors des obstacles [M]

**Fichiers :** modifier `src/campaign/missions/index.js:1-62` (en-tête), `:84-93` (`FORMES`, `cap` facultatif d'une place), `:97-109` (`ancresCitees`), `:112-131` (`resoudreAncres`), `src/main.js:640-703` (boucles d'apparition de `mountLevel`), `src/npc.js:194-234` (deux options sans tirage : `cap`, `assise`), `tests/campaign/missions.test.js:47-58` (copie des formes, groupes), `:136-177` (`defautsDeForme`), `:216-232` (groupes obligatoires), `:278-352` (mission inventée), `tests/npc.seated.test.js:213-222` (la garde du pas debout, qui lit le corps de `mountLevel`, passe sur `optionsDeCible`), `tests/campaign/main.casting.test.js` (A6) et `tests/campaign/main.identification.test.js` (A7), qui exécutent `mountLevel` tel quel (portée et témoins de câblage, voir plus bas) ; créer `src/campaign/apparitions.js`, `tests/campaign/apparitions.test.js`, `tests/campaign/main.apparitions.test.js`. Les points nommés (`points`) et les routines viennent en 3b.6, avec le premier champ qui cite un point.

**Interfaces :**
```js
// consomme : resoudreAncres (A2), getObstacles() (src/maps/index.js), NPC (options d'A6 : après A5..A9, à revérifier)

// produit : données de mission (en-tête de src/campaign/missions/index.js)
//   ancres d'une carte, un groupe facultatif de plus : zones { nom: zone }
//   place : { x, z, assise?, debout?, cap? } ; cap : vers où le personnage regarde (rad, comme NPC : 0 regarde +Z)
//   casting.cibles[i] : en plus des champs d'A6 (modele, femme, teinte, teinteMaillage, place, routine) :
//     prenom   prénom pour les messages d'échec et la radio ('Luc') ; zone : ancre du groupe zones où la cible apparaît
//     et marche (tirée hors des obstacles)
//   casting.gardes : { nombre, modele?, teinte? } (forme d'A6, inchangée) plus, facultatif, entrees : [{ zone? }], une
//     entrée par garde, dans l'ordre, de longueur nombre ; un garde sans entrée ou sans zone fait comme aujourd'hui ;
//     modele et teinte d'A6 valent pour tous (3b.6 ajoute routine à l'entrée ; modele et teinte par entrée restent
//     possibles pour un sous-lot qui en aurait besoin, ni 3c ni 3d)
//   casting.civils.zone : ancre du groupe zones des civils
// lieux (resoudreAncres) : en plus d'aujourd'hui, zones {}, ancres citées seulement

// produit : src/campaign/apparitions.js (pur : ni three ni DOM ; les états du PNJ en chaînes, 'phone' pour STATES.PHONE)
export const RAYON_PNJ = 0.35
export function libre(x, z, obstacles, rayon = RAYON_PNJ)               // comme blocked() de src/npc.js:23-28
export function pointDansZone(zone, random)                            // { x, z } : x puis z, deux tirages
export function pointLibreDansZone(zone, obstacles, random, essais = 30)   // retire tant que le point est dans un obstacle
export function nombreDeGardes(gardes)                                 // gardes.nombre (casting.gardes entier)
export function optionsDeCible(c, i, lieux, commun)                    // → options du NPC de la cible i (mountLevel pose ensuite
                                                                       //   npc.cibleId = i, comme aujourd'hui)
export function optionsDeGarde(gardes, i, lieux, commun)               // gardes : casting.gardes entier (modele, teinte
                                                                       //   d'A6) ; son entrée i : gardes.entrees?.[i]
export function optionsDeCivil(m, i, lieux, commun)
//   commun : { random, obstacles, groundY, allure, sideFlee, marqueurs, civilColors }
// produit (src/npc.js) : options sans tirage
//   cap       rotation de départ du groupe (rad) ; 0 par défaut, comme aujourd'hui
//   assise    hauteur du groupe d'un personnage assis (m), posée au lieu de groundY : ce que main.js:664 faisait après coup
```

- [x] **Test d'abord** :
  - `tests/campaign/apparitions.test.js` : (1) entrée sans zone (le jeu d'aujourd'hui) : `optionsDeCible({ modele: 'gangster_man_01', femme: false }, 0, lieux, commun)` tire exactement deux nombres, x puis z, sur la zone de la mission, et rien d'autre (depuis A6, le sexe du personnage de secours vient de `femme`, sans tirage ; si le `mountLevel` de `main` en tire encore un, le test suit sa suite, relevée en 3b.1) : la suite des tirages d'un hasard scripté est relue. **Témoin** : x et z échangés (vu rouge sur la suite). (2) Entrée à zone nommée : un hasard scripté qui donne d'abord un point dans un obstacle, puis un point libre : le point rendu est le second, dans la zone, hors des obstacles élargis de 0,35 m. **Témoin** : sans le nouveau tirage (vu rouge : le point est dans l'obstacle). (3) Entrée à place avec la routine `'telephone'` d'aujourd'hui : aucun tirage de position ; `assise`, `standUp` (= `place.debout`) et `cap` repris de la place ; `lockState: 'phone'` et `onPhone: true` comme `src/main.js:655-657`. **Témoin** : `standUp` omis (vu rouge : le pas debout du commanditaire, qui sortait du canapé, est perdu). (4) `optionsDeGarde({ nombre: 2 }, 0, …)` = l'apparition d'aujourd'hui (x puis z tirés dans la zone de la mission, option `casting` nulle) ; `optionsDeGarde({ nombre: 1, modele: 'mafia_boss' }, 0, …).casting` vaut `{ model: 'mafia_boss', strict: true, teinte: 0xffffff }` (la règle d'A6) ; `optionsDeGarde({ nombre: 2, entrees: [{}, { zone: 'gardeOuest' }] }, 1, …)` borne le garde à sa zone (`bounds`) et le fait apparaître dedans, hors obstacles, et l'entrée 0 (sans zone) fait comme aujourd'hui ; `nombreDeGardes({ nombre: 2 })` et `nombreDeGardes({ nombre: 2, entrees: [{}, {}] })` valent 2, `nombreDeGardes({ nombre: 0 })` vaut 0. **Témoin** : la formule de la révision précédente de ce plan, `g => Array.isArray(g) ? g.length : g`, rend l'objet d'A6 (`i < { nombre: 2 }` est faux : aucun garde monté en M2, sans erreur ; vu rouge). (5) `optionsDeCivil` sur `casting.civils.zone`. (6) Un `NPC({ cap: 1.2, assise: 0.2 })` a `mesh.rotation.y` 1,2 et `mesh.position.y` 0,2, et tire autant de nombres qu'un `NPC({})`. **Témoin** : options ignorées (vu rouge : 0 et `groundY`).
  - `tests/campaign/missions.test.js` : la mission inventée (`:288-293`) cite aussi une zone de cible, une zone de garde (`gardes: { nombre: 1, entrees: [{ zone: … }] }`) et la zone des civils ; `ancresCitees` les range avec `groupe: 'zones'` ; `resoudreAncres` les rend dans `lieux.zones` ; les témoins d'erreur (`:335-347`) gagnent « une zone absente ». La copie des formes (`:57`) gagne `zones: 'zone'`, une place à `cap` non fini est refusée ; `defautsDeForme` accepte la forme d'A6 sans `entrees` et `gardes.entrees` (liste d'objets de longueur `gardes.nombre`, `zone` facultative), refuse `{ nombre: 1, entrees: [3] }` et `{ nombre: 2, entrees: [{}] }` (longueur différente de `nombre`), chacun relevé seul sous `casting.gardes` ; le témoin d'A6 « des gardes comptés par un nombre seul » reste relevé. **Témoin** (entrées) : le `defautsDeForme` d'A6 (`1e0f5d3`), qui ignore `entrees` et accepte `{ nombre: 2, entrees: [{}] }` (vu rouge). Les groupes `places`, `sorties`, `abris` restent obligatoires sur chaque carte (`:221`), `zones` facultatif (M3 à M5 ne changent pas). **Témoin** : `index.js` de `4b6e4e8` (aucune citation neuve : la mission inventée perd trois citations, vu rouge).
  - `tests/campaign/main.apparitions.test.js` (garde du source, `tests/gfx/mainSource.js`) : `mountLevel` crée ses PNJ par `new NPC(optionsDeCible(…))`, `optionsDeGarde`, `optionsDeCivil`, compte ses gardes par `nombreDeGardes`, et ne calcule plus de position en ligne (`b.minX + Math.random()`) ni de hauteur d'assise après coup. **Témoin** : le `main.js` de `4b6e4e8` (vu rouge : aucun appel, trois positions en ligne).
  - `tests/npc.seated.test.js:213-222` : la garde « la cible posée à une place reçoit le pas de cette place » lit désormais le résultat de `optionsDeCible` sur la vraie mission de M6 (`standUp` égal à `lieux.places[c.place].debout`, pour la seule cible qui a une place) au lieu du corps de `mountLevel` (l'ancienne garde, qui cherche `standUp: place ? place.debout : null` dans `mountLevel`, serait rouge sur le `main.js` de cette tâche sans rien dire du jeu). **Témoin** : `optionsDeCible` sans `standUp` (vu rouge).
  - `tests/campaign/main.casting.test.js` (A6) et `tests/campaign/main.identification.test.js` (A7), qui exécutent `mountLevel` tel quel dans une portée fermée (contraintes globales) : (a) leur portée (`monteur`) gagne les vrais `optionsDeCible`, `optionsDeGarde`, `optionsDeCivil`, `nombreDeGardes` (`src/campaign/apparitions.js`) et `getObstacles` (`src/maps/index.js`) ; (b) leurs assertions ne changent pas (chaque cible son modèle, ses teintes, son ombre et son marqueur ; les gardes ; aucun civil sosie) ; (c) les témoins de câblage d'A6 dont la chaîne part dans `apparitions.js` (`casting: gardes.modele ? { … } : null,`, le casting des cibles `casting: { model: c.modele, strict: true, … },`, `shadowRole: m.marqueurs ? 'cible' : 'civil',`, `casting: castingDesCivils(m),`) portent désormais sur le source d'`apparitions.js` : la même aide `sans(…)` lit ce fichier (la chaîne y est une fois), et la fonction mutée (extraite par `executer` du source muté, ou une copie du module mutée) remplace la vraie dans la portée de `monteur` ; chaque témoin revu rouge une fois. Même chose pour les deux témoins de câblage d'A7 (`tests/campaign/main.identification.test.js`), dont les chaînes partent aussi dans `apparitions.js` (`optionsDeCible` reçoit `commun.marqueurs`) : « les cibles sans hideMarker : le marqueur revient en M2 » (`hideMarker: !m.marqueurs,` retiré) et « les cibles au rôle d'ombre des cibles : leur ombre les trahit en M4 » (`shadowRole: m.marqueurs ? 'cible' : 'civil',` remplacé par `shadowRole: 'cible',`) ; le second passe sur M2 en 3c.10, quand M4 devient l'exception nommée. Chaque chaîne est relue telle qu'`apparitions.js` l'écrit (`m.marqueurs` y devient `commun.marqueurs`) : un `remplace(…)` ou un `sans(…)` qui ne la trouve plus lève « absent », signe qu'un témoin n'a pas suivi sa chaîne. **Témoin** de l'adaptation : la portée d'A6 telle quelle sur le `main.js` de cette tâche (`ReferenceError: optionsDeCible is not defined`, vu rouge), puis complétée (vert).
- [x] Lancer les six fichiers : les quatre autres (`apparitions.test.js` et `main.apparitions.test.js`, neufs ; `missions.test.js` et `npc.seated.test.js`, complétés) rouges ; les deux d'A6 et d'A7 (`main.casting.test.js`, `main.identification.test.js`) ne rougiraient avant l'implémentation que par le module `apparitions.js` absent, qui ne compte pas : leur témoin d'adaptation se voit rouge après l'implémentation (la portée d'A6 telle quelle sur le `main.js` de cette tâche : `ReferenceError`), puis ils passent verts, portée complétée.
- [x] **Implémentation** : `apparitions.js` reprend exactement les objets d'options de `mountLevel` (`src/main.js:645-662`, `:671-680`, `:688-701`), avec la même suite de tirages pour une entrée sans champ neuf ; `lockState` en chaîne (`'phone'`), pour ne pas importer `src/npc.js` (qui importe three) ; une entrée à zone nommée passe par `pointLibreDansZone`. Point délicat, l'ordre des tirages, qui garde les captures de M1 à M6 identiques :
```js
export function pointDansZone(z, random) {
  const x = z.minX + random() * (z.maxX - z.minX)   // x d'abord, comme mountLevel d'avant
  return { x, z: z.minZ + random() * (z.maxZ - z.minZ) }
}
export function pointLibreDansZone(zone, obstacles, random, essais = 30) {
  let p = pointDansZone(zone, random)
  for (let k = 1; k < essais && !libre(p.x, p.z, obstacles); k++) p = pointDansZone(zone, random)
  return p   // après `essais` tirages, le dernier : le contrôle des apparitions (tests des cartes) le relève
}
// casting.gardes : { nombre, modele?, teinte?, entrees? } (A6, puis 3b) ; entrees, quand il est donné, a cette longueur
// (defautsDeForme le garde) : le nombre se lit toujours dans nombre
export const nombreDeGardes = g => g.nombre
```
  Dans `mountLevel`, les trois boucles deviennent `new NPC(optionsDeCible(c, i, lieux, commun))` (puis `npc.cibleId = i`), `new NPC(optionsDeGarde(m.casting.gardes, i, lieux, commun))` pour `i < nombreDeGardes(m.casting.gardes)` (`optionsDeGarde` lit l'entrée `gardes.entrees?.[i]`, `undefined` sans entrées, et garde l'option `casting` d'A6 : `gardes.modele ? { model: gardes.modele, strict: true, teinte: gardes.teinte ?? 0xffffff } : null`), `new NPC(optionsDeCivil(…))` ; la hauteur d'assise passe par l'option `assise` (la ligne `:664` disparaît). `commun.obstacles` = `getObstacles()` (importé de `./maps/index.js`). `lieux.zones` dans `resoudreAncres` ; en-tête d'`index.js` complété avec les champs ci-dessus (une ligne par champ).
- [x] Lancer les fichiers : verts ; `tests/campaign/main.missions.test.js`, `tests/gfx/main.cameraProfile.test.js`, le reste de `tests/npc.seated.test.js`, `tests/campaign/main.casting.test.js` et `tests/campaign/main.identification.test.js` toujours verts.
- [x] **Vérification réelle** (déplacement pur pour les six missions, qui n'utilisent aucun champ neuf) : captures `menu 1 2 3 4 5 6` en Moyen identiques à l'octet à `shots/3b-depart/` ; `node scripts/memtest.mjs --check --qualite=moyen --menu=<date>-memtest-depart-3b.json` par le verrou : 26 étapes identiques à l'unité près à l'annexe de départ (comparer les deux JSON étape par étape, tas JS et durées mis à part), écart nul au journal.
- [x] Suite complète par le verrou : verte.
- [x] **Commit** : `feat(campagne): zones nommées par rôle, une entrée par garde, apparitions hors des obstacles, sorties de mountLevel`

**Fait le 25 novembre 2026.** Témoins et décisions : spec §2 « 3b », « Précisions de la tâche 3b.4 ». Ce qui diffère du texte ci-dessus, ou le précise, pour les tâches qui suivent :
- **`optionsDeCible` rend toujours `assise` et `cap`** : ceux de la place (`place.assise ?? null`, `place.cap ?? 0`), sinon `null` et `0`, les valeurs par défaut de `NPC` (rien ne change pour une cible sans place).
- **Une cible à place qui cite aussi une zone** (cas que la tâche ne disait pas) : posée à sa place, sans tirage, et bornée à sa zone (`bounds`). Une zone absente des lieux est une erreur qui la nomme (`resoudreAncres` l'a déjà refusée au montage). Couvert après la relecture de 3b.4 (`tests/campaign/apparitions.test.js`, `casPlaceEtZone` et `casPlaceZoneAbsente`) : `{ place: 'canape', zone: 'etal' }` avec un hasard vide, aucun tirage, la position du canapé et `bounds === ZONES.etal` ; une zone absente, erreur qui la nomme. Témoins rejoués : `bounds: lieux.zone` (2 rouges vus sur le source muté : « bornée à sa zone: expected { Object (minX, maxX, ...) } to be { minX: +0, maxX: 10, … } » et « expected [Function] to throw an error ») et `bounds: lieux.zones?.[c.zone] ?? lieux.zone` (1 rouge, la zone absente sans erreur).
- **Une place que les lieux n'ont pas** est une erreur qui la nomme (`placeDe`, comme `zoneDe` pour une zone), et non plus un tirage en silence dans la zone de la mission ou dans celle que la cible cite (seconde relecture de 3b.4, remarque mineure). `resoudreAncres` la refusait déjà au montage : le jeu ne change pas. `casPlaceAbsente` (`{ place: 'tabouret' }`, puis `{ place: 'tabouret', zone: 'etal' }`, un hasard qui a de quoi tirer) vu rouge sur le module d'avant : 1 rouge, « AssertionError: expected [Function] to throw an error » ; témoin rejoué, la ligne d'avant `c.place ? lieux.places[c.place] : null` (rouge, sa copie neutre verte).
- **`commun.civilColors`** reste écrit dans `mountLevel` (les huit couleurs d'avant), pour que la portée des tests qui exécutent `mountLevel` ne gagne que les cinq noms du plan.
- **`defautsDeForme`** relit aussi `prenom`, `zone` d'une cible, `zone` d'une entrée et `civils.zone` (contraintes globales : chaque champ ajouté relu, une valeur fausse refusée), et refuse en plus des entrées qui ne sont pas une liste ou plus nombreuses que les gardes. Les groupes d'ancres obligatoires sur chaque carte sont relus dans `GROUPES_OBLIGATOIRES` (places, sorties, abris) ; `zones` est dans `GROUPES` (sa forme relue quand une carte en a).
- **Témoin de l'adaptation des tests d'A6 et d'A7** : leur version d'avant sur le `main.js` de la tâche lève `ReferenceError: getObstacles is not defined` (et non `optionsDeCible` : `commun`, construit avant la première cible, lit `getObstacles()` en premier), 23 rouges. Chacun gagne un témoin du câblage de `main.js` lui-même (le casting des options de cible écrasé ; `marqueurs: m.marqueurs` qui n'arrive plus aux apparitions).
- **Pour 3b.5** : `tests/npc.seated.test.js` (`commanditaire()`) pose encore la hauteur d'assise après la construction, comme `mountLevel` d'avant ; 3b.5, qui réécrit ce test (`onPhone`, `assise`), peut passer par l'option `assise`.
- Tests : `tests/campaign/apparitions.test.js` (37 cas après les deux relectures, dix copies fautives rejouées), `tests/campaign/main.apparitions.test.js` (4 cas, trois mutations rejouées) ; `missions.test.js`, `npc.seated.test.js`, `main.casting.test.js`, `main.identification.test.js` complétés. Captures du menu et de M1 à M6 identiques à l'octet près à `shots/3b-depart/` ; `memtest --check --qualite=moyen --menu=…` vert, 26 étapes identiques à l'unité près à l'annexe de départ. Suite complète : 2 508 tests verts, 138 fichiers ; build sans erreur, bundle principal à 850,12 kB (848,87 après la fusion de `main`) ; `poids.mjs --check` vert (493 244 o).

### Tâche 3b.5 : le téléphone à l'oreille droite [M]

**Fichiers :** créer `src/gfx/phonePose.js`, `tests/gfx/phonePose.test.js` (`@vitest-environment node`), `tests/npc.telephone.test.js` ; modifier `src/npc.js:194-246` (constructeur : option `telephone`, `assise` qui porte aussi la pose assise, `onPhone` retiré), `:254-314` (`update` : clip, pose après `mixer.update`), `:334-350` (`_addPhoneProp` remplacé par `creerTelephone`), `:391-417` (`flee` : lever si `assise`, téléphone lâché), `:578-580` (`hitZones` : main du téléphone), `src/shot/hitzones.js:67-100` (`zonesFromSkeleton`, option `sansMainDroite`), `src/campaign/apparitions.js` (`optionsDeCible` de la routine `'telephone'` : `telephone: true` au lieu d'`onPhone`, le reste inchangé), `tests/campaign/apparitions.test.js` (cas (3)), et les tests qui passent encore `onPhone` (relevés par `git grep -n onPhone` à `4b6e4e8`) : `tests/npc.seated.test.js:56-61`, `tests/gfx/npc.dispose.test.js:55-56` et `:244-245`, `tests/gfx/npc.shadows.test.js:36-37`, `tests/shot/hitzones.test.js:59-62` ; `scripts/capture-mission.mjs:204-216` et en-tête (`VISER=quoi[:n]` pour `lunette<n>` comme pour `tir<n>`, `ZOOM`).

**Interfaces :**
```js
// produit (src/gfx/phonePose.js)
export function nomDeLaMainDroite(noms)          // le nom dont boneKey (src/shot/hitzones.js) vaut 'RightHand', ou null
export function osDuTelephone(modele)            // { bras, avantBras, main, tete } : os RightArm, RightForeArm, RightHand, Head
export const MAIN_A_L_OREILLE = [-0.11, 0.07, 0.04]   // repère de la tête, en m : à droite (−X Mixamo), un peu haut, devant
export function poserTelephone(os, poids)        // après mixer.update : bras droit plié, main contre l'oreille droite ; poids 0..1
export function creerTelephone()                 // THREE.Group 5 × 11 × 1,2 cm : coque, écran lumineux, halo sur la joue
export function allumerEcran(telephone, allume)  // écran et halo allumés ou éteints
// produit (src/shot/hitzones.js)
export function zonesFromSkeleton(model, { sansMainDroite = false } = {})   // sansMainDroite : sans la capsule de la main
                                                                            //   droite (RightHand → RightHandMiddle1)
// produit (src/npc.js) : options du NPC
//   telephone: true      le téléphone dans la main droite, à l'oreille dès le départ (écran allumé, pose pleine) ;
//                        npc.telephone = le groupe
//   telephone: 'poche'   le même téléphone, créé caché sous la main droite (donc compilé avec la mission par
//                        prepareLevel : renderer.compile parcourt les matériaux par scene.traverse, visibles ou non,
//                        three r185, WebGLRenderer.js:1433) ; sorti par decrocher() (3b.6)
//   assise (3b.4)        en plus de la hauteur du groupe : la pose assise (clip Talk) et, en fuite, le lever (_rise, qui
//                        avance de standUp) ; remplace onPhone, qui faisait la pose assise et le téléphone à la fois
//   onPhone              retiré : new NPC({ onPhone }) lève « NPC : l'option onPhone est retirée (assise et telephone) »
// npc.hitZones() : pendant la pose (poids > 0,5), sans la main droite : une balle qui la traverse touche la tête
```

- [x] **Test d'abord** :
  - `tests/gfx/phonePose.test.js` (environnement Node, en-têtes et chargement des GLB comme `tests/shot/glb-bones.test.js:34-60`) : (1) sur l'en-tête de chacun des sept GLB, `nomDeLaMainDroite(noms des os)` rend un nom dont `boneKey` vaut `RightHand`. **Témoin** : le filtre de `_addPhoneProp` d'aujourd'hui (`n.includes('hand') && (n.includes('r') || n.includes('right'))`, premier os trouvé) rend `…LeftHand` sur les sept (vu rouge). (2) Chaque modèle chargé (comme le fait alors `tests/shot/glb-bones.test.js`, décodeur meshopt compris si le lot 5 a compressé les modèles), ajusté à sa taille de jeu, clip `Idle` à 0,5 s puis `poserTelephone(os, 1)` : la main droite à 6 cm au plus de sa cible (tête + `MAIN_A_L_OREILLE` tourné par la tête), à 20 cm au plus de l'os `Head`, et **du côté droit** (dans le repère du modèle, x de la main inférieur d'au moins 5 cm à celui de la tête) ; la même chose après le clip `Talk` à 1 s (assis). **Témoin** : sans `poserTelephone`, la main est à plus de 50 cm de l'oreille sur les sept (vu rouge). (3) Le poids mêle la pose : la distance de la main à sa cible avec `poids` 0,5 est strictement entre celle du clip seul (poids 0) et celle de la pose pleine (poids 1), sur les sept. **Témoin** : le poids ignoré (pose pleine à 0,5 : distance égale à celle du poids 1, vu rouge). (4) La main du téléphone ne prend pas les tirs à la tête : pose pleine debout (`Idle`), un rayon tiré de 40 m, du côté droit du personnage et 25° au-dessus de l'horizontale (comme le poste de M6 sur une cible qui lui montre son côté droit), vers le milieu du crâne (milieu des os `Head` et `HeadTop_End`) : `rayVsZones(rayon, zonesFromSkeleton(modele, { sansMainDroite: true }))` rend la partie `tete`, sur les sept. **Témoin** : sans l'option, la main posée à l'oreille rend `membre` (vu rouge). Si l'avant-bras droit retient encore le rayon sur un modèle, l'option retire aussi la capsule `RightForeArm → RightHand` (la règle porte alors sur l'avant-bras et la main droits, à dire au rapport), et le test le vérifie.
  - `tests/npc.telephone.test.js` (jsdom, GLTFLoader remplacé par `tests/shot/fakeMixamo.js` comme `tests/npc.seated.test.js:21-37`) : un `NPC({ telephone: true })` porte le téléphone sous l'os `RightHand` ; après `update(1 / 60)` répété 30 fois, le centre du téléphone est à 12 cm au plus du côté droit de la tête ; assis (`assise: 0.2`), même chose ; `allumerEcran(t, false)` éteint écran et halo ; `dispose()` libère coque, écran et halo (faux renderer : Δ géométries et matériaux = 0 sur 10 PNJ) ; `NPC({ telephone: 'poche' })` a son téléphone créé, invisible ; `new NPC({ onPhone: true })` lève une erreur qui nomme `onPhone`. **Témoins** : `_addPhoneProp` d'aujourd'hui (téléphone sous `LeftHand`, aucune pose : vu rouge) ; le constructeur d'aujourd'hui, qui accepte `onPhone` sans rien dire (vu rouge).
  - Même fichier, le commanditaire tel que `mountLevel` le monte (options rendues par `optionsDeCible` sur la vraie mission de M6 et sa vraie carte : `telephone`, `assise`, `lockState: 'phone'`, `standUp`, `cap`) : 30 s d'`update(1 / 60)`, il reste à 0,3 m au plus de sa place, assis, téléphone à l'oreille ; puis `flee(point)` : il se lève **devant** l'assise (au bout du fondu, sa position a avancé de `standUp`, à 2 cm près), le téléphone est lâché (invisible, poids 0) et il court. **Témoins** : `lockState` retiré des options (il quitte sa place en marchant, vu rouge) ; `standUp` retiré (il se lève dans le canapé, vu rouge).
  - Mise à jour des tests qui passaient `onPhone` : `tests/npc.seated.test.js` (`commanditaire()` construit par `optionsDeCible`), `tests/gfx/npc.dispose.test.js:55-56` et `:244-245`, `tests/gfx/npc.shadows.test.js:36-37` (`telephone: true, assise: 0.2` au lieu d'`onPhone: true`), `tests/shot/hitzones.test.js:59-62` (l'aide `assis()` passe `assise: 0.2`). Le cas « commanditaire au téléphone » de `npc.dispose.test.js` vérifie de nouveau un téléphone créé puis libéré. **Témoin** : l'aide `assis()` de `hitzones.test.js` rejouée sans l'option (pose debout : tête plus haute de 0,4 m ou plus, vu rouge sur « tête bien sous 1,4 m »).
- [x] Lancer les fichiers : rouges.
- [x] **Implémentation**. Le point délicat est la pose à deux os (bras, avant-bras) vers une cible, avec un coude qui part vers le bas et l'extérieur, calculée dans le monde puis ramenée dans le repère de chaque os :
```js
const COUDE = new THREE.Vector3(-0.3, -1, 0.35)   // repère du modèle : vers le bas, en dehors (côté droit), devant
export function poserTelephone(os, poids = 1) {
  if (poids <= 0) return
  const racine = os.bras.parent; racine.updateWorldMatrix(true, true)
  const A = os.bras.getWorldPosition(new THREE.Vector3())
  const B = os.avantBras.getWorldPosition(new THREE.Vector3())
  const C = os.main.getWorldPosition(new THREE.Vector3())
  const qTete = os.tete.getWorldQuaternion(new THREE.Quaternion())
  const cible = os.tete.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(...MAIN_A_L_OREILLE).applyQuaternion(qTete))
  const a = A.distanceTo(B), b = B.distanceTo(C)
  const axe = cible.clone().sub(A)
  const d = THREE.MathUtils.clamp(axe.length(), Math.abs(a - b) + 1e-4, a + b - 1e-4)
  axe.normalize()
  const cosA = (a * a + d * d - b * b) / (2 * a * d)
  const qModele = os.bras.parent.getWorldQuaternion(new THREE.Quaternion())   // pour orienter COUDE comme le personnage
  const pole = COUDE.clone().applyQuaternion(qModele)
  const perp = pole.sub(axe.clone().multiplyScalar(pole.dot(axe))).normalize()
  const coude = A.clone().addScaledVector(axe, a * cosA).addScaledVector(perp, a * Math.sqrt(Math.max(0, 1 - cosA * cosA)))
  tourner(os.bras, B.clone().sub(A), coude.clone().sub(A), poids)
  os.bras.updateWorldMatrix(false, true)
  const B2 = os.avantBras.getWorldPosition(new THREE.Vector3()), C2 = os.main.getWorldPosition(new THREE.Vector3())
  tourner(os.avantBras, C2.sub(B2.clone()), cible.clone().sub(B2), poids)
  os.avantBras.updateWorldMatrix(false, true)
}
// L'os tourne pour que la direction monde `de` devienne `vers`, mêlé à `poids` près à la pose du clip.
function tourner(os, de, vers, poids) {
  const q = new THREE.Quaternion().setFromUnitVectors(de.normalize(), vers.normalize())
  const monde = os.getWorldQuaternion(new THREE.Quaternion())
  const parent = os.parent.getWorldQuaternion(new THREE.Quaternion()).invert()
  os.quaternion.slerp(parent.multiply(q.multiply(monde)), poids)
}
```
  Dans `NPC.update` (`src/npc.js:298-304`), juste après `this.mixer.update(dt)` et `_playClip` : si `this.telephone` est visible et `this._poidsTel > 0`, `poserTelephone(this._osTel, this._poidsTel)`. Clip : un PNJ `assise` (tant qu'il ne s'est pas levé) joue `Talk` ; un PNJ téléphone à l'oreille en état `PHONE` joue `Idle` (plus le `Wave` de `STATE_CLIPS.phone`) ; les autres, `STATE_CLIPS` comme aujourd'hui. `flee` : si `assise` et pas encore levé, le lever (`_rising`, comme pour `onPhone` aujourd'hui) ; le téléphone est lâché (`visible = false`, poids 0). `creerTelephone()` : coque `MeshStandardMaterial` 0x0a0a0a, écran `MeshBasicMaterial` 0x9fd0ff (4,5 × 9,5 cm), halo plan de 16 cm en `MeshBasicMaterial` additif, transparent (0,35), `depthWrite: false`, couleur 0x6fa8ff, côté avant seulement, sans texture, tourné vers la joue : la lueur de l'écran sur la joue sans aucune lumière de plus (pas de `PointLight` : elle recompilerait les shaders de la carte). Le téléphone ne tire aucun nombre au hasard. Hors modèle GLB (repli procédural), le téléphone reste près de l'oreille comme `_addPhoneProp:346-348`. `NPC.hitZones()` : `zonesFromSkeleton(this.character.model, { sansMainDroite: (this._poidsTel ?? 0) > 0.5 })`. Constructeur : `onPhone` reste dans la liste déstructurée, sans valeur par défaut, et `if (onPhone !== undefined) throw new Error(…)`. Dans `optionsDeCible`, la routine `'telephone'` donne `telephone: true` à la place d'`onPhone: true` ; `lockState: 'phone'` (le commanditaire reste à sa place : sans lui, l'état de départ serait `WALK`, `src/npc.js:236`), `standUp: place.debout`, `assise`, `cap` restent ceux de 3b.4.
  `scripts/capture-mission.mjs` : `VISER=quoi[:n]` (`__aimAt(quoi, n)`) vise aussi avant `lunette<n>` (puis le clic droit) ; `ZOOM=<z>` : après l'ouverture (15 images), `Math.round((ZOOM - __aim().zoom) / 0.5)` événements `wheel` (`deltaY` −100 pour monter, la molette de `src/main.js:1283-1289`), puis 20 images (zoom lissé) ; la sortie affiche `__aim().zoom`. Sans ces variables, rien ne change : les captures de référence restent identiques à l'octet. Outil de capture : vérifié par sa sortie, sans test de comportement (comme les cibles `lunette<n>` du lot 2), à dire au rapport.
- [x] Lancer les fichiers : verts ; `tests/npc.seated.test.js`, `tests/gfx/npc.dispose.test.js`, `tests/gfx/npc.shadows.test.js`, `tests/shot/hitzones.test.js` verts ; `git grep -n onPhone -- src tests` ne rend plus que la garde du constructeur et son test.
- [x] **Vérification réelle** : `BASE_URL=http://localhost:5173/ QUALITE=moyen VISER=cible ZOOM=6 bash …/verrou.sh chrome "reprise 3b.5" -- node scripts/capture-mission.mjs 3b-5 lunette6` : la sortie dit `zoom: 6` ; le commanditaire, assis, tient le téléphone à l'oreille droite, l'écran éclaire sa joue (à regarder) ; capture `6` : seule change la cible (et, par les identifiants three tirés du hasard, la place de la foule). `memtest --check --qualite=moyen --menu=<date>-memtest-depart-3b.json`, puis en Bas : verts (relances de M6 : Δ = 0).
- [x] Suite complète par le verrou : verte.
- [x] **Commit** : `feat(personnages): le téléphone à l'oreille droite, bras posé sur la main droite, écran qui éclaire la joue`

**Fait le 25 novembre 2026.** Témoins et décisions : spec §2 « 3b », « Précisions de la tâche 3b.5 ». Ce qui diffère du texte ci-dessus, ou le précise, pour les tâches qui suivent :
- **La pose porte sur trois os** (bras, avant-bras, puis la main). Le poignet va à la mâchoire, sous l'oreille : `MAIN_A_L_OREILLE = [-0.09, -0.07, 0.10]` (repère de la tête) ; la main est tournée, ses doigts vers `DOIGTS_VERS = [0, 1, -0.55]` (vers l'oreille et la tempe), sa paume (le +Z de l'os `RightHand`, mesuré sur les sept modèles : les doigts s'y replient) vers la tête. Réglé sur des images des sept modèles, debout et assis (rendu logiciel, `shots/3b/3b.5/planche-pose-sept-modeles.png`, hors dépôt). La valeur du plan, `[-0.11, 0.07, 0.04]` (le poignet à l'oreille, deux os seulement), laissait la main au-dessus de la tête, doigts écartés et sans la toucher, et le coude à hauteur d'épaule.
- **Le coude** se règle dans le repère du buste (os `Spine2`), `COUDE = [-0.2, -1, 0.6]`, et non dans celui de `os.bras.parent` que le code du plan prenait : l'os `RightShoulder`, tourné d'environ 90° sur les sept modèles (son +Y suit l'épaule vers l'extérieur).
- **`osDuTelephone`** rend aussi `buste`, `doigts` et `paume` (les axes de la main dans le repère de son os, tirés de l'os `RightHandMiddle1`) ; un os absent vaut `null`, et sans bras, avant-bras ou tête, la pose ne se fait pas : les faux modèles de `tests/gfx/fakeGltf.js` n'ont que `RightHand`, le téléphone y est tenu sans pose (`tests/npc.repli.test.js` de 3c s'en servira ainsi). **`tenirTelephone(telephone, os)`**, ajoutée au contrat : le téléphone dans la paume (8 cm le long des doigts, 2 cm vers la paume), l'écran vers la paume, l'échelle du modèle compensée.
- **Le halo** : un disque de 16 cm aux couleurs de sommet (clair au centre, noir au bord : la lueur sans texture), additif, sans brume (`fog: false` : en mélange additif, la couleur de la brume dessinerait le disque) ; au rendu (`onBeforeRender`), il fait face à la caméra et avance de 4 cm vers elle depuis l'écran. Tourné vers la joue comme le plan l'écrivait, il serait invisible du tireur (une seule face) ou vu par la tranche.
- **Test (2)** : le côté droit se lit aussi dans le repère de la tête (5 cm au moins) ; dans celui du modèle, 5 cm debout et 3 cm assis : à 1 s, la tête du clip Talk est tournée de 20° vers sa gauche, et le poignet, devant la mâchoire, revient vers l'axe (−4,0 cm sur les sept). Témoin « sans la pose » : debout, de 0,56 à 0,61 m ; assis, de 0,29 à 0,38 m seulement (le clip Talk gesticule, mains devant), d'où un seuil de 25 cm assis et 50 cm debout.
- **Test (4)** : le rayon du plan vers le milieu du crâne passe au-dessus de la main posée de la mâchoire à l'oreille (tête aussi sans l'option : pas de témoin possible). Le test porte donc sur une grille de tirs venus de la droite, 25° au-dessus de l'horizontale, vers chaque point de la moitié droite de la tête au-dessus de l'os Head (pas de 2 cm, gardés dans les zones de la tête) : ceux que la main arrête la première touchent la tête sans elle, sur les sept modèles, debout et assis, et il y en a sur chacun ; le tir du plan vers le crâne aussi. Sous l'os Head, le cou (compté torse) cache le dessous de la mâchoire d'un tir plongeant, main ou pas. L'avant-bras n'arrête aucun de ces tirs : l'option ne retire que la main.
- **`hitZones`** : sans la main droite tant que le téléphone est visible et que le poids de la pose dépasse 0,5 ; lâché (la fuite), la main redevient une zone quand la pose qui descend passe sous la moitié (relecture, ci-dessous).
- **NPC** : `assis` (vrai avec `assise`, faux une fois levé) donne le clip Talk ; `_clipDuMoment()`, `_prendreTelephone(mode)`, `_telephoneALOreille()`, `_lacherTelephone()` (appelé par `_commencerFuite`, donc par `flee` et `fuirVers`) et le getter `poidsTelephone` ; pour 3b.6, `this.telephone`, `this._poidsTel` et `this._osTel` tels que ce plan les nomme. Le personnage de secours tient le téléphone sous le pivot de sa tête, contre l'oreille droite.
- **Le hasard** : le téléphone ne tire rien lui-même, mais three tire l'identifiant de chaque objet qu'il crée (dix ici : le groupe, trois maillages, leurs géométries et leurs matériaux, contre trois pour l'ancien) ; le hasard à graine des PNJ montés après le commanditaire se décale, et en M6 la foule change de place et de modèles (captures, memtest). Sans l'option, aucun objet de plus : tirages du PvP inchangés (`tests/pvp/tirages.test.js` vert).
- **`capture-mission.mjs`** : `VISER=quoi[:n[:zone]]`, la zone (`tete`, `torse`, `membre`) en plus du contrat, pour viser la tête ; `ZOOM` vaut aussi pour `tir<n>`. Outil vérifié par sa sortie (« zoom : 6 »), sans test de comportement.
- **Relecture (25 novembre 2026)**, corrigée :
  - [x] **La mort** (importante) : `update` sortait avant la pose et `die()` ne touchait pas au téléphone, si bien qu'à l'image suivante le clip de mort réécrivait le bras : la main passait de l'oreille aux genoux en une image (0,63 m sur le faux modèle), dans la lunette, au début de la kill-cam, et le halo, sans joue à éclairer, flottait en bulle bleue autour du téléphone. Désormais `die()` éteint écran et lueur (`allumerEcran(telephone, false)`) et mène la pose à 0 en 0,35 s de jeu (`POSE_MORT_S`, 1,9 s vues au ralenti de la kill-cam), courbe accélérée puis freinée ; la branche du mort d'`update` pose le bras après `mixer.update`, comme le vivant ; le téléphone, éteint, reste dans la main. Mesuré sur le vrai `gangster_man_02` (clips Talk puis Death, pas de kill-cam) : main à 0,15 m de l'os Head vivante, 0,18 à 0,06 s, 0,23 à 0,12 s, 0,31 à 0,18 s, 0,51 à 0,24 s, 0,74 à 0,36 s.
  - [x] **La fuite** (mineure, que la relecture renvoyait à 3b.6 ; faite ici, le mécanisme étant le même) : `_lacherTelephone` éteint l'écran et mène la pose à 0 en `CLIP_FADE` (0,25 s, le fondu vers la course et le lever), le téléphone caché au bout de la descente et non au début ; la main redevient une zone touchée quand la pose passe sous la moitié (et non plus à l'image de la fuite). Hors pose (rangé), il reste caché sans descente. Écart au texte de la tâche (« `visible = false`, poids 0 » à la fuite) : l'état d'arrivée est le même au bout du fondu, ce qu'attendent 3b.10 (« au bout du fondu (0,25 s) … téléphone invisible (poids de la pose 0) ») et 3c.
  - [x] **Le mécanisme** : `npc._menerPoseTelephone(vise, dureeS, cacher = false)` et `_avancerPoseTelephone(dt)`, appelé à chaque image avant la pose (vivant, et mort tant que le clip de mort se joue) ; la menée finit quand la courbe atteint son but (arrondie à 0 une image avant `k = 1`, le téléphone restait sinon visible à poids nul). Pour 3b.6 : `decrocher` et `raccrocher` passent par lui (`_menerPoseTelephone(1, APPEL.poseS)` ; `_menerPoseTelephone(0, APPEL.poseS, true)`), sans second mécanisme.
  - [x] **Le halo** (mineure) : le bord du disque se devinait en rond bleuté sur le fond sombre, au-delà de la joue, parce qu'une lueur additive faible en lumière linéaire remonte beaucoup en sRGB (0,04 donne 0,22). Ses anneaux suivent maintenant une lueur perçue en courbe douce, `1 - smoothstep(r)`, élevée à la puissance 2,2 pour la lumière linéaire (r = 0, 0,2, 0,4, 0,6, 0,8, 1 : 1 ; 0,785 ; 0,385 ; 0,101 ; 0,007 ; 0) ; même rayon (8 cm), même centre, la joue éclairée comme avant, la lueur perçue à 80 % du rayon tombée de 0,35 à 0,05 de celle du centre. 180 triangles au lieu de 100, aucune ressource de plus.
  - [x] **Tests** : `tests/npc.telephone.test.js` : le faux modèle mène désormais le bras droit à chaque image dans chaque clip (un balancement de 3° : three ne réécrit un os que si la valeur du clip a changé, `PropertyMixer.apply` ; un bras immobile dans le clip cachait le saut) et gagne un clip `Death` ; quatre cas neufs (mort : une image après, la main à 3 cm au plus et la lueur éteinte ; kill-cam, 8 images à × 0,18, la main encore à l'oreille ; la descente sans saut, au plus 2,5 fois le pas moyen d'une descente à vitesse constante, poids 0 au bout, téléphone éteint gardé dans la main ; fuite : lueur éteinte au départ, sans saut, téléphone visible tant que dure la pose et caché au bout) et le cas des zones touchées en fuite réécrit (la main hors des zones au départ de la fuite, dans les zones une fois la pose sous la moitié) ; `tests/gfx/phonePose.test.js` : la lueur perçue à 80 % du rayon au dixième au plus de celle du centre. Témoins vus rouges : le code de `8df6fdc` (6 rouges : « la main ne saute pas : expected 0.627… to be less than or equal to 0.03 », « à l'oreille droite : expected 0.811… », « aucun saut (chemin de 0.58 m) : expected 0.576… », « l'appel coupé : lueur éteinte : expected true to be false », « au départ de la fuite … : expected 16 to be 15 », « à 80 % du rayon : expected 0.345… to be less than or equal to 0.1 ») ; rejoués : la pose coupée net à la mort, écran éteint (3 rouges, mêmes valeurs) ; aucune descente à la mort (« le bras a quitté l'oreille : expected 2.5e-16 to be greater than 0.3 ») ; le lâcher d'avant, écran éteint (« aucun saut : expected 0.576… ») ; la menée finie sur `k` seul (« caché quand la pose finit, pas avant »).
  - **Reste, hors tâche** : le clip `Death` des modèles commence debout ; le commanditaire tué assis se redresse (hanches de 0,62 à 0,91 m en 0,1 s de jeu, 0,55 s vues dans la kill-cam) avant de tomber. Déjà là avant 3b.5 (`onPhone` jouait Talk puis Death) ; à reprendre avec la kill-cam du lot 4 (une mort assise).
- Tests : `tests/gfx/phonePose.test.js` (19 cas), `tests/npc.telephone.test.js` (15) ; `tests/campaign/apparitions.test.js`, `tests/npc.seated.test.js` (commanditaire construit par `optionsDeCible`, mock `fakeModel`), `tests/gfx/npc.dispose.test.js`, `tests/gfx/npc.shadows.test.js` et `tests/shot/hitzones.test.js` (et son témoin de l'aide `assis()`) adaptés. Captures du menu et de M1 à M5 identiques à l'octet près au départ du sous-lot ; M6 change (le commanditaire au téléphone, la foule). memtest Moyen et Bas verts, seules les étapes de M6 bougent (géométries +2, textures +3, programmes +1, gardé pour la session : le matériau du halo ; appels +5, triangles +36 279 : la foule). Suite complète : 2 552 tests verts, 140 fichiers ; build sans erreur, bundle principal à 854,67 kB ; `poids.mjs --check` vert.

### Tâche 3b.6 : routines suiveur et appel, une seule accroche dans le NPC [M]

**Fichiers :** créer `src/campaign/routines.js`, `tests/campaign/routines.test.js`, `tests/npc.routines.test.js` ; modifier `src/npc.js:194-246` (option `routine` ; propriétés `routine`, `routineType`, `vitesseRoutine`, `evenements`), `:254-314` (`update` : accroche de routine en tête, après le véhicule ; le bloc d'animation `:298-311` sorti en méthode `_animerSelonEtat(dt)`, pose du téléphone comprise), `:364-388` (`_changeState` : une routine en cours met `IDLE` sans tirage), `:391-417` (`flee` : la routine est suspendue), méthodes neuves `suspendreRoutine`, `prendreEvenements`, `decrocher`, `raccrocher` ; `src/shot/tuning.js` (après `MARQUES`, `:167-170` : `APPEL`, `SUIVEUR`) ; `src/campaign/apparitions.js` (position `point0` sans tirage, cap de départ, `telephone: 'poche'` de la routine `appel`) ; `src/campaign/missions/index.js` (routine en objet, groupe `points`, en-tête) ; `src/campaign/missions/m6.js` (`routine: { type: 'telephone' }`) ; `src/main.js:640-703` (`mountLevel` : `creerRoutine` pour chaque cible et chaque garde qui en a une), `:1704-1709` (`__placer` suspend la routine), `:1689-1690` (`vitessePnj` de `__aimAt` : vitesse de la routine) ; `tests/campaign/apparitions.test.js`, `tests/campaign/missions.test.js` (`defautsDeForme`, mission inventée), `tests/campaign/main.apparitions.test.js` ; portée de `tests/campaign/main.casting.test.js` et `tests/campaign/main.identification.test.js` (le vrai `creerRoutine`, contraintes globales).

**Interfaces :**
```js
// consomme : optionsDeCible, optionsDeGarde, nombreDeGardes (3b.4) ; creerTelephone, allumerEcran, poserTelephone (3b.5)
// produit (src/campaign/routines.js, pur : ni three ni DOM ; un PNJ y est lu par ses champs : mesh.position, mesh.rotation.y,
//   alive, state ('walk', 'flee'…), speed, routine, vitesseRoutine)
export function pointDuSuiveur({ x, z, cap }, [droite, devant])   // la place dans le repère du meneur
export function placeLaPlusProche(meneur, decalage, pos)          // parmi les places de (±droite, ±devant), la plus proche
                                                                  //   de pos : le suiveur ne traverse jamais son meneur
export function creerAppel({ random, reglages, zone, point, vitesseMS })   // cycle de Markov (routine 'appel')
export function suiveur({ meneur, decalage, reglages, vitesseMS })        // routine 'suiveur'
export function creerRoutine(def, lieux, { random, meneur, vitesseMS, zone })   // fabrique ; null pour 'telephone'
//   routine : { type, point0: [x, z] | null, cap0(x, z) → rad,
//               pas(dt, pos) → null | { x, z, cap, etat: 'marche' | 'arret', clip, vitesse, telephone, evenement } }
//   pas rend null quand la routine s'arrête d'elle-même (suiveur dont le meneur est mort ou en fuite)
//   appel : la marche suit l'axe X de l'allée (x tiré, z gardé), cap π/2 ou −π/2 ; 'marche' vers un point de l'allée,
//   'versAppel', puis 'appel' (immobile, telephone vrai) ; evenement 'decroche' à la seule image où l'appel commence
// produit : données de mission (en-tête d'index.js)
//   casting.cibles[i].routine : { type: 'telephone' } | { type: 'appel', point } | { type: 'suiveur', meneur, decalage }
//     point : ancre du groupe points où elle téléphone ; meneur : indice d'une cible d'avant ; decalage : [à sa droite,
//     devant elle] (m) ; une routine 'appel' veut une zone (l'allée)
//   casting.gardes.entrees[i].routine : { type: 'suiveur', meneur, decalage } (meneur : une cible)
//   ancres : groupe points { nom: [x, y, z] } (facultatif), cité par routine.point ; lieux.points
// produit (src/campaign/apparitions.js) : optionsDeCible(c, i, lieux, commun, routine = null) et
//   optionsDeGarde(gardes, i, lieux, commun, routine = null) : routine.point0 → position sans tirage ; cap = routine.cap0(x, z) ;
//   la routine 'appel' donne telephone: 'poche'
// produit (src/npc.js)
//   option routine (l'objet de creerRoutine) ; npc.routine, npc.routineType, npc.vitesseRoutine, npc.suspendreRoutine()
//   npc.evenements, npc.prendreEvenements() → ['decroche', …], puis []
//   npc.decrocher()   téléphone visible, écran allumé, poids de la pose mené à 1 en APPEL.poseS
//   npc.raccrocher()  écran éteint, poids mené à 0 en APPEL.poseS, puis téléphone caché ; assis, il se lève (_rise) ;
//                     lockState remis à null (il peut marcher ensuite)
// produit (src/shot/tuning.js)
export const APPEL = { premierApresS: 6, dureeS: [15, 25], entreS: [10, 15], arriveeM: 0.25, poseS: 0.3 }
export const SUIVEUR = { arretM: 0.05, gain: 1.5, rattrapage: 1.5 }
```

- [ ] **Test d'abord** :
  - `tests/campaign/routines.test.js` : `pointDuSuiveur({ x: 0, z: 0, cap: 0 }, [1.2, 0])` = (−1,2 ; 0) (la droite d'un personnage qui regarde +Z est −X, comme Mixamo) ; `cap: Math.PI / 2`, `[0, -1.8]` = (−1,8 ; 0) ; `cap: Math.PI / 2`, `[1.2, 0]` = (0 ; 1,2). **Témoin** : la droite prise en +X (vu rouge). `placeLaPlusProche` : meneur en (0 ; 0) cap π/2, décalage `[0, -1.8]`, suiveur en (2 ; 0) : la place (1,8 ; 0) (devant le meneur) et non (−1,8 ; 0). **Témoin** : la place du décalage seul (vu rouge). `creerAppel` avec un hasard scripté (0,5 partout), zone (−1,6..8,4 ; −1,1..−0,9), point (2 ; −1), 0,4 m/s, pas de 1/60 s, depuis (−1 ; −1) en menant `pos` par le résultat de `pas` : `marche` vers (3,4 ; −1) (x = minX + 0,5 + 0,5 × (largeur − 1), z gardé) jusqu'à 6 s, `versAppel` ensuite, `appel` à l'arrivée à 0,25 m du point, à 6,9 s ± 0,05, `evenement` `'decroche'` à cette seule image et `telephone` vrai pendant l'appel, appel de 20 s (fin à 26,9 s), 12,5 s de `marche`, `versAppel` de nouveau à 39,4 s ± 0,05 ; le cap vaut toujours π/2 ou −π/2 et z ne change pas. **Témoin** : `evenement` rendu à chaque image de l'appel (vu rouge : le test en attend un par appel). `suiveur` : meneur mort, ou en état `flee` : `pas` rend null. `creerRoutine({ type: 'telephone' }, …)` rend null ; un type inconnu lève une erreur qui le nomme.
  - `tests/campaign/apparitions.test.js` : une cible 1 `{ routine: { type: 'suiveur', meneur: 0, decalage: [1.2, 0] } }` apparaît, sans tirage, à 1,2 m à droite de la cible 0 posée (cap 0 : en x − 1,2), avec le cap de son meneur ; une cible à routine `appel` posée en (−1 ; −1) avec son point en (2 ; −1) a le cap π/2 et `telephone: 'poche'` ; le garde 0 de `gardes: { nombre: 1, entrees: [{ routine: { type: 'suiveur', meneur: 0, decalage: [0, -1.8] } }] }` apparaît 1,8 m derrière la cible 0. **Témoin** : un suiveur posé par la zone de la mission (deux tirages, vu rouge sur la suite).
  - `tests/campaign/missions.test.js` : `defautsDeForme` accepte `routine` en objet (`telephone` ; `appel` avec `point` et une `zone` sur la cible ; `suiveur` avec `meneur` entier et `decalage` de deux nombres finis) et la refuse en chaîne ; la même routine sur une entrée de garde (`casting.gardes.entrees[i].routine`, `suiveur` seulement) ; un `meneur` qui ne désigne pas une cible d'avant (pour un garde : une cible) est refusé avec le champ (`casting.cibles[1].routine.meneur`, `casting.gardes.entrees[0].routine.meneur`) ; la mission inventée cite aussi un point (routine `appel`), que `ancresCitees` range avec `groupe: 'points'` et que `resoudreAncres` rend dans `lieux.points` ; témoins d'erreur : « un point absent » et « un point pris à la racine plutôt que dans points ». La copie des formes (`:57`) gagne `points: 'point'`. M6 passe à `routine: { type: 'telephone' }`. **Témoin** : l'`index.js` de 3b.5 (la routine en chaîne acceptée, le point non cité, vu rouge).
  - `tests/campaign/main.apparitions.test.js` : `mountLevel` crée la routine de chaque cible et de chaque garde qui en a une (`creerRoutine(…, lieux, { random: Math.random, meneur: targets[…], … })`) avant son `NPC`, la passe à `optionsDeCible` / `optionsDeGarde` et à l'option `routine` ; `__placer` appelle `suspendreRoutine()` avant de poser le PNJ ; `vitessePnj` lit `vitesseRoutine` pour un PNJ mené par une routine. **Témoin** : le `main.js` de 3b.5 (vu rouge).
  - `tests/npc.routines.test.js` (jsdom, `tests/shot/fakeMixamo.js`) : un meneur `NPC` dont le test pose la position, le cap et l'état à chaque image (le long de X à 0,4 m/s, état `walk`, demi-tour toutes les 8 s pendant 60 s), et un suiveur `routine: suiveur({ meneur, decalage: [0, -1.8], vitesseMS: 0.3 })` : la distance des deux reste entre 1,0 et 2,6 m à chaque image (jamais au travers du meneur au demi-tour) ; meneur arrêté 3 s (état `idle`), le suiveur s'arrête à 0,1 m au plus de sa place, tourné comme lui ; un `NPC` à routine `creerAppel(…)` avec `telephone: 'poche'` : téléphone visible et main à l'oreille (12 cm) seulement pendant l'appel, rangé (invisible) ailleurs ; `prendreEvenements()` rend `['decroche']` une fois par appel puis `[]` ; `raccrocher()` d'un PNJ assis à `lockState: 'phone'` : il se lève devant l'assise et `lockState` vaut null. Fuite (`flee`) : la routine est suspendue (`routine` null), le téléphone est lâché, la course part ; réaction (`react`, 3 s) : la routine reprend ensuite. **Témoins** : le suiveur sans le choix de la place la plus proche (la place derrière seulement : au demi-tour, il passe à moins de 1 m du meneur, vu rouge) ; un suiveur sans routine (marche au hasard d'aujourd'hui) s'éloigne à plus de 3 m (vu rouge) ; le téléphone toujours visible (l'ancien `onPhone`, vu rouge).
  - Non-régression des tirages : un `NPC` sans option neuve tire autant de nombres qu'avant (le test d'ordre des tirages du PvP d'A6 reste vert, à dire au rapport).
- [ ] Lancer les fichiers : rouges.
- [ ] **Implémentation** (points délicats) :
```js
// La place du suiveur : decalage [à droite du meneur, devant lui] (m), dans le repère du meneur. cap : rotation autour de
// Y (NPC.mesh.rotation.y) ; 0 regarde +Z ; la droite d'un personnage qui regarde +Z est −X (Mixamo).
export function pointDuSuiveur({ x, z, cap }, [droite, devant]) {
  const s = Math.sin(cap), c = Math.cos(cap)
  return { x: x + devant * s - droite * c, z: z + devant * c + droite * s }
}
// Parmi les places symétriques, la plus proche : au demi-tour du meneur, le suiveur garde son côté (il passe devant au
// lieu de traverser le meneur) ; à 90°, il fait au plus un quart de tour autour de lui.
export function placeLaPlusProche(meneur, [droite, devant], pos) {
  const m = { x: meneur.mesh.position.x, z: meneur.mesh.position.z, cap: meneur.mesh.rotation.y }
  let best = null, dBest = Infinity
  for (const sd of droite ? [1, -1] : [1]) for (const sv of devant ? [1, -1] : [1]) {
    const p = pointDuSuiveur(m, [sd * droite, sv * devant]), d = Math.hypot(p.x - pos.x, p.z - pos.z)
    if (d < dBest) { dBest = d; best = p }
  }
  return best
}
const vitesseDe = n => n.state === 'walk' ? (n.routine ? n.vitesseRoutine : n.speed) : 0
export function suiveur({ meneur, decalage, reglages = SUIVEUR, vitesseMS }) {
  const vMax = Math.max(vitesseMS, meneur.speed * reglages.rattrapage)
  const p0 = pointDuSuiveur({ x: meneur.mesh.position.x, z: meneur.mesh.position.z, cap: meneur.mesh.rotation.y }, decalage)
  return {
    type: 'suiveur', point0: [p0.x, p0.z], cap0: () => meneur.mesh.rotation.y,
    pas(dt, pos) {
      if (!meneur.alive || meneur.state === 'flee') return null
      const place = placeLaPlusProche(meneur, decalage, pos), vM = vitesseDe(meneur)
      const dx = place.x - pos.x, dz = place.z - pos.z, ecart = Math.hypot(dx, dz)
      if (ecart < reglages.arretM && vM === 0) {
        return { x: pos.x, z: pos.z, cap: meneur.mesh.rotation.y, etat: 'arret', clip: 'Idle', vitesse: 0, telephone: false, evenement: null }
      }
      const v = Math.min(vMax, vM + reglages.gain * ecart), pas = Math.min(ecart, v * dt)
      const cap = ecart > 1e-6 ? Math.atan2(dx, dz) : meneur.mesh.rotation.y
      return { x: pos.x + (ecart > 1e-6 ? dx / ecart * pas : 0), z: pos.z + (ecart > 1e-6 ? dz / ecart * pas : 0), cap,
        etat: 'marche', clip: 'Walk', vitesse: v, telephone: false, evenement: null }
    },
  }
}
```
  Accroche unique, en tête de `NPC.update` (après le véhicule, avant les transitions d'état) :
```js
    // Routine (suiveur, appel ; 3c y ajoute navette et poste fixe) : tant que le PNJ ne réagit ni ne fuit, elle mène sa
    // place, son cap, son clip et son téléphone ; ni changement d'état au hasard, ni marche libre (_move).
    if (this.routine && ![STATES.FLEE, STATES.REACT, STATES.ALERT].includes(this.state)) {
      const r = this.routine.pas(dt, this.mesh.position)
      if (r === null) this.suspendreRoutine()   // finie d'elle-même : le comportement d'aujourd'hui reprend à cette image
      else {
        this.mesh.position.x = r.x; this.mesh.position.z = r.z; this.mesh.rotation.y = r.cap
        this.state = r.etat === 'marche' ? STATES.WALK : r.clip === 'Look' ? STATES.SCRATCH : STATES.IDLE
        if (r.etat === 'marche') this.walkDir.set(Math.sin(r.cap), 0, Math.cos(r.cap))
        this.vitesseRoutine = r.vitesse; this.stateTimer = 0
        if (r.telephone && !this._auTelephone) this.decrocher()
        else if (!r.telephone && this._auTelephone) this.raccrocher()
        if (r.evenement) this.evenements.push(r.evenement)
        this._animerSelonEtat(dt)
        return
      }
    }
```
  `creerAppel` : à sa création, aucun tirage ; la phase `marche` tire son point (x seulement) à son début, `dureeS` et `entreS` à leurs débuts ; en `marche`, arrivé à son point avant la fin de la phase, il attend (`arret`, clip `Idle`). `creerRoutine` : `appel` → `creerAppel({ random, reglages: APPEL, zone, point: lieux.points[def.point], vitesseMS })` (`point0` null : la cible est tirée dans sa zone ; `cap0(x, z)` = π/2 si le point est à l'est de x, −π/2 sinon) ; `suiveur` → `suiveur({ meneur, decalage: def.decalage, vitesseMS })` ; `telephone` → null ; autre type : erreur qui le nomme. `_changeState` : `if (this.routine) { this.state = STATES.IDLE; return }` en tête (aucun tirage). `flee()` appelle `suspendreRoutine()` (routine null, `routineType` gardé pour `__mission`). `decrocher` et `raccrocher` mènent `this._poidsTel` vers sa cible en `APPEL.poseS` dans `_animerSelonEtat` (depuis la relecture de 3b.5 : par `_menerPoseTelephone(1, APPEL.poseS)` et `_menerPoseTelephone(0, APPEL.poseS, true)`, que `update` avance déjà avant la pose ; `_animerSelonEtat` doit garder cet appel avant `poserTelephone`, et la branche du mort le sien). Dans `mountLevel`, pour chaque cible : `const routine = c.routine && c.routine.type !== 'telephone' ? creerRoutine(c.routine, lieux, { random: Math.random, meneur: c.routine.type === 'suiveur' ? targets[c.routine.meneur] : null, vitesseMS: m.allure.cibles, zone: c.zone ? lieux.zones[c.zone] : null }) : null`, puis `new NPC({ ...optionsDeCible(c, i, lieux, commun, routine), routine })` ; de même pour chaque garde dont l'entrée `m.casting.gardes.entrees?.[i]` a une routine (meneur : une cible, `vitesseMS: m.allure.gardes`), puis `new NPC({ ...optionsDeGarde(m.casting.gardes, i, lieux, commun, routine), routine })`. `creerAppel` reçoit `random` (Math.random en jeu, à graine dans les captures) : seuls les PNJ à routine `appel` tirent. `vitessePnj` : `npc.state === STATES.WALK ? npc.walkDir.clone().multiplyScalar(npc.routine ? npc.vitesseRoutine : npc.speed)`.
- [ ] Lancer les fichiers : verts.
- [ ] **Vérification réelle** : aucune mission ne s'en sert encore (M6 garde son comportement, sa routine n'a changé que de forme) : captures `menu 1 2 3 4 5 6` identiques à celles de 3b.5.
- [ ] Suite complète par le verrou : verte.
- [ ] **Commit** : `feat(personnages): routines suiveur et appel au téléphone, une seule accroche dans le PNJ`

### Tâche 3b.7 : M1, le toit d'en face, la rue en travers, le marché de nuit [L]

**Fichiers :** réécrire `src/maps/m1-rue.js:9-82` ; modifier `src/campaign/missions/m1.js:4-35` ; créer `tests/maps.postes.test.js` (contrôle des postes, une entrée par mission réécrite) ; modifier `tests/maps.solid.test.js:62-66, :111-124, :183-203` (cas de M1), `tests/campaign/missions.test.js:379-416` (M1 sort des « valeurs d'aujourd'hui », entre dans un bloc « valeurs du sous-lot 3b »), `scripts/verif-mission.mjs:221-234, :318-337, :568-573` (commentaires des positions, voir plus bas). `src/maps/menu.js` n'est pas touché.

**Interfaces :**
```js
// consomme : immeuble, fenetres, lampe, blocs, plane placé (3b.3) ; zones (3b.4) ; points (3b.6) ; controle.js (3b.2) ;
//   casting de Markov par A6 (gangster_man_01 sans teinte ; civils sans mafia_woman_02) : après A5..A9, à revérifier
// produit : ancres de M1
//   oeil [10, 14.2, 26.1] ; regard [2, 1.2, -1] (point d'appel, à hauteur de poitrine) ; zone { -9..9 ; -5..4 } (le marché)
//   zones { marche: { minX: -9, maxX: 9, minZ: -5, maxZ: 4 }, allee: { minX: -1.6, maxX: 8.4, minZ: -1.1, maxZ: -0.9 } }
//   points { appel: [2, 0, -1] } (cité par la mission en 3b.8) ; places, sorties, abris vides ; acoustics 'rue' ; groundY 0
```

La carte (nuit, 22 h 47 ; spec §3 ligne M1, rapport M1 §3). Cotes en mètres ; « solide » au sens du lot 2 (`solide()`, matière entre parenthèses).

| Élément | Construction |
|---|---|
| Nuit | `setLighting({ ambientI: 0.85, sunI: 0.6, fillI: 0.4, sunColor: 0x9fb0dd, ambColor: 0x8fa0c8 })`, fond 0x0a0a18, `add(new THREE.AmbientLight(0x111133, 0.8))` (la recette de M2) |
| Sol, rue en travers, trottoirs | `plane(200, 200, 0x2b2f2a)` ; chaussée `plane(200, 8, 0x26262a, 0.01, 0, 13)` (z de 9 à 17) ; trottoirs `box(200, 0.15, 2, 0x3a3a3e, 0, 0.075, 8)` et `box(200, 0.15, 3, 0x3a3a3e, 0, 0.075, 18.5)` |
| Immeuble du poste | `box(16, 13, 10, 0x6a6058, 11, 6.5, 30.6)` (x de 3 à 19, z de 25,6 à 35,6, toit à 13,0) ; fenêtres `fenetres(16, 13, 10, 11, 30.6, { faces: [-1] })` (linteaux fusionnés jusqu'à 10,6 m : 3,6 m de l'œil) |
| Muret côté rue | `box(16.2, 0.8, 0.25, 0x5a524a, 11, 13.4, 25.725)` : y de 13,0 à 13,8, z de 25,6 à 25,85, à 0,47 m de l'œil (pierre) |
| Toit | trappe `box(0.9, 0.12, 0.9, 0x3a3a3a, 12.5, 13.06, 28.5)` (métal) ; édicule `box(3, 2.4, 3, 0x5e564e, 15.5, 14.2, 33)` ; antennes `cylinder(0.03, 0.03, 2.5, 0x777777, 17.5, 14.25, 34.5)` et en (6 ; 14,25 ; 34) ; bâche sur des caisses `box(1.6, 0.5, 1.0, 0x2f4f6f, 5.5, 13.25, 33.5)` (bois). Tout est derrière l'œil (z > 26,1) |
| Immeubles autour | `immeuble(12, 12, 8, 0x5a5048, -11, -13)`, `immeuble(14, 16, 8, 0x4e4a52, 4, -14)`, `immeuble(10, 12, 8, 0x544a44, 18, -13)` (au nord, derrière le marché) ; `immeuble(10, 10, 9, 0x5a5650, -4, 30.6)` (voisin du poste) ; `immeuble(8, 14, 10, 0x4a4e4a, 27, 2)` et `immeuble(8, 9, 10, 0x50504a, -27, 2)` |
| Étals : 8 en 2 rangées de 4 | comptoirs `blocs(…, 0x6b4a2e, { surface: 'bois', obstacles: true })` : 2,4 × 0,9 × 1,5 m, centres x ∈ {−0,8 ; 2,0 ; 4,8 ; 7,6}, z = 0,5 (rangée avant, côté rue) et z = −2,5 (rangée arrière) ; allée de 1,5 m entre les deux (z de −1,75 à −0,25) |
| Rangée avant bâchée (le marché ferme) | bâches `blocs(4 × { w: 2.5, h: 0.12, d: 1.6, y: 0.96, z: 0.5 }, 0x2f4a3a)` puis `traversable()` (toile) |
| Rangée arrière sous auvent rayé | bandes de 0,9 m alternées rouge 0x9a2a2a et blanc 0xd8d0c0 (deux `blocs` fusionnés), y de 2,6 à 2,7, z de −3,3 à −1,7, x de −2,1 à 8,9, `traversable()` ; poteaux `cylinder(0.05, 0.05, 2.6, 0x4a3420, x, 1.3, z)` aux bouts, x ∈ {−2,1 ; 8,9}, z ∈ {−1,75 ; −3,25} (bois) |
| Point d'appel | câble au-dessus de l'allée (x de −2,1 à 8,9, y 3,5, z −1, `MeshBasicMaterial` sombre, non solide) ; `lampe(2, 3.4, -1, { candelas: 8, portee: 12, couleur: 0xffd9a0 })` ; guirlande : 12 ampoules de 6 cm le long du câble, `MeshBasicMaterial` chaudes, fusionnées, non solides |
| Camionnette de livraison | caisse 3,4 × 2,2 × 2,0 en (−7,2 ; 1,3 ; 7,6), cabine 1,6 × 1,6 × 2,0 en (−4,7 ; 1,0 ; 7,6), roues (métal) ; pare-brise `traversable`, couleur 0x18222c (pas celle des vitres de voiture, 0x101720) ; obstacle `{ minX: -8.9, maxX: -3.9, minZ: 6.6, maxZ: 8.6 }` |
| Voitures | `car(-8, 21.5, 0x2a3a4a, Math.PI / 2)`, `car(14, 7.8, 0x4a2a2a, Math.PI / 2)` |
| Arbres fixes | `tree(-14, 7.8)`, `tree(-10.5, 7.8)`, `tree(-12, 18.6)`, `tree(16.5, 18.6)` |
| Lampadaires (4) | fût `cylinder(0.08, 0.1, 6.5, 0x555555, x, 3.25, z)` (métal) et `lampe(x, 6.6, z, { candelas: 6, portee: 18, couleur: 0xffcf8a })` en (−15 ; 8,2), (13 ; 8,2), (−3 ; 18,4), (17 ; 18,4) : 5 `PointLight` en tout |

Calcul fait pour ce plan (à refaire par le test) : de l'œil, la grille de l'allée (x de −1,6 à 8,4 par 0,5 m, z ∈ {−1,6 ; −1,0 ; −0,4}, hauteurs 1,0, 1,4 et 1,8 m) ne coupe aucun solide ; au point d'appel, le corps est visible au-dessus de 0,6 m (comptoirs avant de 0,9 m) ; le rayon le plus plongeant vers le marché passe 7,9 cm au-dessus du muret ; distances du marché de 25,7 à 38,7 m. Aucun objet haut sur le trottoir côté marché entre x = 2,2 et x = 9,0 (bande que traversent les lignes de tir). Les obstacles des étals élargis de 0,35 m laissent libre, dans l'allée, la bande z de −1,4 à −0,6 sur toute sa longueur.

- [ ] **Test d'abord** :
  - `tests/maps.postes.test.js`, entrée M1 (carte construite sous `vi.mock` de `src/scene.js`, `missionFor(1)`, `resoudreAncres`, `solidMeshes()`, `getObstacles()`, sur 20 graines `withSeed(1000 + k, …)`) : `oeilDegage(lieux.oeil, solides, m.profil.near)` vide ; `fusionnesPres(lieux.oeil, solides)` vide ; `lignesDeTir` vers la grille de l'allée ci-dessus et vers le point d'appel aux hauteurs 0,7, 1,2 et 1,7 m : vide ; `apparitionsLibres` des positions de 50 montages (cible, garde, civils, par `optionsDeCible`, `optionsDeGarde`, `optionsDeCivil` sur `getObstacles()`) : vide ; `Math.abs(ecartALAnnonce(lieux.oeil, lieux.regard, m.zero)) <= 0.10` (31,10 m pour 31). **Témoin** : la carte et la mission de `4b6e4e8` (vu rouge : pas de regard, lignes coupées par les voitures, le kiosque et les arbres tirés au hasard selon la graine, apparitions dans les voitures).
  - Même fichier, éclairement : `eclairement(lumières de la carte, [2, 1.2, -1]) >= 1.0` (8 cd à 2,2 m : 1,65). **Témoin** : la carte d'aujourd'hui (six lampadaires de 1,2 cd à 15 m de portée : 0,01, vu rouge). Plafond de 8 `PointLight` dans la carte.
  - `tests/campaign/missions.test.js`, bloc « valeurs du sous-lot 3b », M1 : `poste { oeil: 'oeil', regard: 'regard' }`, profil `{ near: 0.1, far: 200, brume: { type: 'lin', couleur: 0x0a0a18, debut: 40, fin: 110 }, soleil: { pos: [20, 45, 60], cible: [2, 0, -1] }, cadreOmbre: 60 }`, zoom `{ depart: 4, min: 3, max: 6 }`, `zero: 31`, marqueurs vrais ; les « valeurs du jeu d'aujourd'hui » (`:379-416`) ne portent plus que sur les missions que 3b n'a pas encore refaites. **Témoin** : `m1.js` de `4b6e4e8` (vu rouge).
  - `tests/maps.solid.test.js`, cas de M1 réécrits : muret du poste (pierre) touché par `v(10, 13.4, 27)` direction (0 ; 0 ; −1) en z = 25,85 ; comptoir de la rangée avant (bois) par `v(2, 0.5, 3)` direction (0 ; 0 ; −1) en z = 1,25 ; bâche et auvent jamais solides ; caisse de la camionnette (métal) par `v(-7.2, 1.3, 11)` direction (0 ; 0 ; −1) en z = 8,6 ; chaussée (sol) tirée de l'œil vers (3 ; 0 ; 12) ; troncs : 4 (et autant de feuillages, non solides) ; vitres des voitures (couleur 0x101720) : 2 ; un rayon de (−11 ; 5,47 ; 0) vers −Z traverse d'abord une fenêtre de l'immeuble du nord en (−11 ; −13) (`MeshBasicMaterial`, z = −8,95), puis s'arrête sur son mur (pierre, z = −9).
- [ ] Lancer : `npx vitest run tests/maps.postes.test.js tests/campaign/missions.test.js tests/maps.solid.test.js --maxWorkers=2` : rouge sur les témoins.
- [ ] **Implémentation** : la carte ci-dessus ; `m1.js` (nom inchangé) : `poste: { oeil: 'oeil', regard: 'regard' }`, le profil ci-dessus, `casting: { cibles: [{ …A6, prenom: 'Markov', zone: 'marche' }], gardes: { nombre: 1, entrees: [{ zone: 'marche' }] }, civils: { nombre: [3, 5], zone: 'marche', …A6 } }` (Markov et son garde marchent encore au hasard dans le marché : la routine arrive en 3b.8). En-tête de `m1-rue.js` : ce que la carte dit, et que le menu garde la rue d'avant (`src/maps/menu.js`).
- [ ] Lancer : verts ; `tests/maps.ground.test.js`, `tests/shot/pitch.test.js` (toute la zone atteignable), `tests/shot/occlusion.test.js:313-319` (point (3 ; 4) de M1 sur le sol), `tests/gfx/maps.dispose.test.js`, `tests/maps.menu.test.js` verts sans changement.
- [ ] **Vérification réelle** :
  - captures Moyen et Bas : `BASE_URL=http://localhost:5173/ QUALITE=moyen bash …/verrou.sh chrome "reprise 3b.7" -- node scripts/capture-mission.mjs 3b-7 menu 1 lunette1 retour1`, `VISER=cible ZOOM=6` pour `lunette1` et `tir1` ; `menu.png` identique à `shots/3b-depart/menu.png` ; `retour1` : `__decor()` vaut `{"fond":"87a0b0","horsCarte":[]}`. Regarder : la rue en travers sous le toit, le marché de nuit, la lampe du point d'appel, le muret au bas de l'image au départ ; en Bas, la cible encore lisible dans la lunette (risque 3).
  - `scripts/verif-mission.mjs` : les positions posées en M1 (`__placer('civil', n, 0, 2)`, `__placer('cible', 0, 0, 2)`) tombent devant la rangée avant des étals, à découvert : commentaires mis à jour (« devant les étals » au lieu de « au milieu de la rue »), coordonnées inchangées si les scénarios restent verts. `BASE_URL=http://localhost:5173/ bash …/verrou.sh chrome "reprise 3b.7 verif" -- node scripts/verif-mission.mjs aide-menu aide-relance aide-briefing aide-chargement aide-echec aide-reussite culasse son civil-echap` : verts deux fois de suite.
  - `BASE_URL=http://localhost:5173/ bash …/verrou.sh chrome "reprise 3b.7 memtest" -- node scripts/memtest.mjs --check --qualite=moyen --menu=<date>-memtest-depart-3b.json`, puis en Bas : seuils et budgets tenus (**M1 ≤ 650 appels**, 608 au départ, relevé au journal), menu identique. Si M1 dépasse : fenêtres de la face arrière des immeubles du nord retirées (`faces: [1]`), puis le voisin du poste en simple boîte.
- [ ] Suite complète et build par le verrou : verts.
- [ ] **Commit** : `feat(cartes): M1 de nuit, vue du toit d'en face, la rue en travers et le marché`

### Tâche 3b.8 : M1, Markov au téléphone, son garde, « Il décroche » et UNE BALLE [M]

**Fichiers :** modifier `src/campaign/missions/m1.js`, `src/campaign/missions/index.js` (en-tête : `rapport`, `enchainement`), `tests/campaign/missions.test.js` (`defautsDeForme`, bloc 3b de M1) ; `src/main.js:114` et `:545-546` (`lastTargetKillAt` remplacé par l'état du bilan, remis à zéro dans `startLevel`), `:1490-1514` (boucle : événements des PNJ, après leur mise à jour), `:874-907` (`triggerLevelClear` : mentions du rapport), `:1094-1110` (`killTarget` : morts au temps de la mission, `bonusEnchainement`), `:1670-1674` (`__mission()` : `routines`, `telephones`, `mentions`) ; `src/shot/tuning.js` (`ENCHAINEMENT`) ; créer `src/campaign/mentions.js`, `tests/campaign/mentions.test.js`, `tests/m1.appel.test.js`, `tests/campaign/main.m1.test.js` ; `tests/maps.postes.test.js` (entrée M1 : places du garde) ; portée de `tests/campaign/main.fiche.test.js` (A7, qui exécute `startLevel` et `killTarget` : `mortsDeCibles`, `enchaineFait`, `missionClock`, le vrai `bonusEnchainement`, contraintes globales) ; `scripts/verif-mission.mjs` (scénario `m1-appel`) ; `scripts/capture-mission.mjs` (`ATTENDRE`).

**Interfaces :**
```js
// consomme : creerRoutine, routines appel et suiveur, placeLaPlusProche (3b.6), telephone 'poche', decrocher (3b.5, 3b.6) ;
//   radio d'A8 : entrées { evenement, texte, fois } et signaler(evenement) (après A5..A9, à revérifier)
// produit (src/shot/tuning.js)
export const ENCHAINEMENT = { fenetreS: 4, points: 100 }   // règle par défaut : deux cibles abattues à moins de 4 s
// produit (src/campaign/mentions.js, pur ; seul point d'entrée des mentions, que 3c étend)
export function bonusEnchainement(ecartS, regle)   // → null | { points, fil, mention } ; regle : celle de la mission ou
                                                   //   { ...ENCHAINEMENT, fil: '⚡ DOUBLE ÉLIMINATION (+100 pts)', mention: null }
export function mentionsDuRapport(mission, bilan)  // bilan { tirs, morts: [{ cibleId, t }], enchaine } → ['UNE BALLE', …]
// produit (src/main.js, non exporté) : bilanDeMission() → { tirs: statShots, morts: mortsDeCibles.slice(), enchaine:
//   enchaineFait } ; mortsDeCibles ([{ cibleId, t: missionClock }]) et enchaineFait remis à zéro par startLevel
// produit : champs de mission rapport { uneBalle }, enchainement { fenetreS, points, fil, mention } (en-tête d'index.js)
// produit (scripts/capture-mission.mjs) : ATTENDRE=<expression JS> : après les IMAGES de départ, 30 images à la fois
//   jusqu'à ce que l'expression soit vraie (1 800 images au plus, sinon échec qui la nomme), puis 30 images
```

- [ ] **Test d'abord** :
  - `tests/campaign/mentions.test.js` : `bonusEnchainement(3.9)` (règle par défaut) → 100 points, « ⚡ DOUBLE ÉLIMINATION (+100 pts) » ; `bonusEnchainement(4.1)` → null ; `mentionsDuRapport(m1, { tirs: 1, morts: [{ cibleId: 0, t: 12 }], enchaine: false })` → `['UNE BALLE']`, `{ tirs: 2, … }` → `[]` ; une mission sans `rapport` ni `enchainement` → `[]`. **Témoin** : la règle de `main.js:1104-1110` extraite telle quelle (4 s sur `performance.now()`, sans mention) : le rapport de M1 sans UNE BALLE (vu rouge).
  - `tests/m1.appel.test.js` (spec, Tests 3b : « M1 : Markov tient le téléphone pendant l'appel, et le garde reste à 3 m ou moins de lui ») : la vraie carte de M1, les PNJ montés comme `mountLevel` (`creerRoutine`, `optionsDeCible`, `optionsDeGarde`) sur la vraie mission (`missionFor(1)`), puis 120 s d'`update(1 / 60)` sous `withSeed(1001, …)` : à chaque image, distance garde-Markov entre 1,0 et 3 m, et garde hors obstacles (`libre` sur `getObstacles()`) ; pendant chaque `appel` (au moins un dans les 120 s), téléphone visible et à 12 cm au plus de l'oreille droite ; hors appel, téléphone invisible ; `prendreEvenements()` donne `'decroche'` au premier appel. **Témoin** : la mission de 3b.7 (Markov et son garde au hasard dans le marché, sans téléphone : vu rouge sur les deux points).
  - `tests/campaign/main.m1.test.js` (lecture du source) : la boucle vide `prendreEvenements()` de chaque PNJ après leur mise à jour et passe ceux des cibles à `signaler` ; `triggerLevelClear` écrit `mentionsDuRapport(currentMission, bilanDeMission())` dans `#lc-score` ; `killTarget` pousse `{ cibleId, t: missionClock }` dans `mortsDeCibles` et appelle `bonusEnchainement(missionClock - …)`, sans `performance.now()` ; `startLevel` remet `mortsDeCibles` à `[]` et `enchaineFait` à faux à côté de `statShots`. **Témoin** : le `main.js` de 3b.7 (`lastTargetKillAt = -99999` en millisecondes, `performance.now()`, aucune mention : vu rouge).
  - L'entrée M1 de `tests/maps.postes.test.js` reste verte avec les données neuves et gagne la place du garde : pour Markov sur la grille de l'allée (x de −1,6 à 8,4 par 0,25 m, z ∈ {−1,1 ; −1,0 ; −0,9}) et ses deux caps (π/2, −π/2), les places du garde rendues par `pointDuSuiveur` avec (0 ; ±1,8) sont libres (`apparitionsLibres`) et les segments de Markov à chacune aussi (`cheminsLibres`). **Témoin** : le décalage `[1.8, 0]` (à côté de lui, dans les comptoirs : vu rouge).
- [ ] Lancer les fichiers : rouges.
- [ ] **Implémentation** : `m1.js` : `casting.cibles[0]` devient `{ …A6, prenom: 'Markov', zone: 'allee', routine: { type: 'appel', point: 'appel' } }` ; `gardes: { nombre: 1, entrees: [{ routine: { type: 'suiveur', meneur: 0, decalage: [0, -1.8] } }] }` (1,8 m derrière lui, ou devant quand il fait demi-tour : la place la plus proche) ; `radio: [{ evenement: 'decroche', texte: 'Il décroche.', fois: 1 }]` ; `rapport: { uneBalle: true }` ; fiche (A7) : MARKOV, signe « COSTUME BLEU NUIT · IL TÉLÉPHONE ». À l'apparition (règle de 3b.6), Markov est tourné vers le point d'appel, le long de l'allée de 20 cm de large ; son garde apparaît à sa place, sans tirage. Dans la boucle, après `for (const npc of npcs) npc.update(dt)` et avant le convoi : `for (const npc of npcs) for (const e of npc.prendreEvenements()) if (npc.isTarget) signaler(e)` (radio d'A8). `killTarget` : `const ecart = mortsDeCibles.length ? missionClock - mortsDeCibles.at(-1).t : Infinity ; mortsDeCibles.push({ cibleId: npc.cibleId, t: missionClock })` ; `const b = bonusEnchainement(ecart, currentMission.enchainement)` ; si `b` : `score += b.points`, `addKillFeed(b.fil)`, et `enchaineFait = true` si `b.mention` (la pause et le ralenti n'y comptent plus, M3 et M4 compris : écart 5). Rapport : sous le rang, une ligne par mention (`color:#ffd44e; letter-spacing:0.3em`). `__mission()` gagne `routines` (`[{ role, routine: routineType, etat }]` des PNJ qui ont eu une routine), `telephones` (téléphones visibles et posés) et `mentions` (`mentionsDuRapport(currentMission, bilanDeMission())`). `capture-mission.mjs` : `ATTENDRE` (interface ci-dessus ; en-tête). Aucun texte neuf avec tiret cadratin.
- [ ] Lancer les fichiers : verts ; `tests/texts.test.js` vert.
- [ ] **Vérification réelle** :
  - scénario neuf `m1-appel` dans `scripts/verif-mission.mjs` : `play(1)` ; attendre au plus 25 s `__mission().routines[0].etat === 'appel'` (calcul du pire cas : Markov né au bout est de l'allée, en x = 8,4, marche 6 s vers un point qu'il atteint en x = 7,9, puis rejoint le point d'appel à 0,4 m/s : 6 + (7,9 − 2 − 0,25) / 0,4 = 20,1 s) ; relever `__mem().programmes` juste avant le premier décroché et 1 s après : Δ = 0 (le téléphone, créé caché au montage, est compilé par `prepareLevel` ; un Δ non nul se traite par superpowers:systematic-debugging avant de continuer) ; vérifier `__mission().telephones === 1` et « Il décroche. » dans le fil (`.kill-entry`) ; relever 10 s la distance garde-Markov (`__mission().pnj`) : ≤ 3 m ; puis `aimAndShoot(c, 'cible', 0)` : réussite, et « UNE BALLE » dans `#lc-score`. Vu rouge sur le `main.js` de 3b.7 (aucun téléphone, pas de ligne dans le fil), remis le temps d'une passe. `BASE_URL=http://localhost:5173/ bash …/verrou.sh chrome "reprise 3b.8 verif" -- node scripts/verif-mission.mjs m1-appel aide-reussite culasse son` : verts deux fois de suite.
  - captures `1` et `lunette1` en Moyen et en Bas, pendant l'appel : `ATTENDRE="__mission().routines[0].etat === 'appel'"` (avec `VISER=cible ZOOM=6` pour `lunette1`) : Markov au téléphone sous la lampe, son garde à côté de lui dans l'allée.
  - `BASE_URL=http://localhost:5173/ bash …/verrou.sh chrome "reprise 3b.8 memtest" -- node scripts/memtest.mjs --check --qualite=moyen --menu=<date>-memtest-depart-3b.json`, puis en Bas (`--menu=<date>-memtest-depart-3b-bas.json`) : seuils et budgets tenus (le téléphone entre dans M1 : coque, écran, halo), menu identique, relances de M6 Δ = 0.
- [ ] Suite complète et build par le verrou : verts.
- [ ] **Commit** : `feat(campagne): Markov téléphone au point d'appel, son garde ne le quitte pas, « Il décroche » et mention UNE BALLE`

### Tâche 3b.9 : M2, le toit de 18 m, la boucherie, la ruelle [L]

**Fichiers :** réécrire `src/maps/m2-place.js:10-101` ; modifier `src/campaign/missions/m2.js:4-35`, `tests/maps.postes.test.js` (entrée M2), `tests/maps.solid.test.js:67-72` (cas de M2), `tests/shot/pitch.test.js:87-95` (témoin de l'ancienne borne, refait sur la nouvelle place), `tests/campaign/missions.test.js` (bloc 3b), `scripts/verif-mission.mjs:371-423, :470-540` (commentaires de `tete` et `difficulte`).

**Interfaces :**
```js
// produit : ancres de M2
//   oeil [0, 19.35, 22.15] ; regard [-2, 1.2, -19.5] (le milieu de l'encaissement, à hauteur de poitrine)
//   zone { minX: -14, maxX: 14, minZ: -21, maxZ: 14 } (la place, jusque devant la boucherie)
//   zones { place: { -14..14 ; -16..14 }, encaissement: { -3..-1 ; -20.5..-18.5 },
//           gardeOuest: { -8.5..-5.5 ; -15.5..-12.5 }, gardeEst: { 3.5..6.5 ; -15.5..-12.5 } }
//   sorties { ruelle: { x: 9.0, z: -22.92 } } (l'embouchure, 0,58 m devant le plan des façades ; citée par la mission en
//   3b.10) ; places, abris vides
```

| Élément | Construction |
|---|---|
| Nuit | `setLighting` et `AmbientLight(0x111133, 0.8)` d'aujourd'hui (`src/maps/m2-place.js:12, :87-88`), fond 0x0a0a18 |
| Sol de 200 m | `plane(200, 200, 0x3a3a3a)` ; lignes du dallage fusionnées en un maillage `MeshBasicMaterial` (non solide) |
| Fontaine, bancs | fontaine (`:33-34`) et bancs (`:37-41`) d'aujourd'hui, sans leurs lampadaires (`:42-49`), qui passent aux coins ; obstacle de la fontaine `addObstacle({ minX: -2.5, maxX: 2.5, minZ: -2.5, maxZ: 2.5 })` |
| Lampadaires aux coins | fûts `cylinder(0.08, 0.08, 5, 0x888888, x, 2.5, z)` (métal) et `lampe(x, 5.15, z, { candelas: 10, portee: 16, couleur: 0xffe0a0 })` en (±13,5 ; −20,5) et (±13,5 ; 12,5) |
| Immeuble du poste | `box(24, 18, 8, 0x4a4a6a, 0, 9, 26)` (z de 22 à 30, toit à 18,0) ; muret `box(22, 1.0, 0.3, 0x5a5a7a, 0, 18.5, 22.15)` (y de 18 à 19, z de 22,0 à 22,3 : 0,35 m sous l'œil) ; fenêtres retournées vers la place `fenetres(24, 18, 8, 0, 26, { faces: [-1] })` (linteaux fusionnés jusqu'à 15,1 m : 4,2 m de l'œil) ; édicule sur le toit, derrière l'œil |
| Immeubles de côté | `immeuble(10, 14, 6, 0x3a4a3a, -22, 0)` et `immeuble(10, 18, 6, 0x4a3a3a, 22, 0)` |
| Boucherie | `immeuble(14, 12, 6, 0x5a4a3e, 0, -26.5, { premierEtage: 4.6 })` (façade en z = −23,5 ; soubassement jusqu'à x = ±7,125 et z = −23,375) ; vitrine plan `MeshBasicMaterial` 0xffd9a0 de 5,5 × 2,0 m en (−1,5 ; 1,4 ; −23,45) ; porte (bois) 1,2 × 2,2 m en (3,2 ; 1,1 ; −23,45) ; enseigne `panneau('BOUCHERIE · SANCTECHAIR', { largeur: 7, hauteur: 0.8, x: 0, y: 3.9, z: -23.42, fond: 0x1a0e0a, encre: '#ffd9a0' })` ; auvent rayé de 7,2 m, bandes de 0,9 m rouge 0xa02828 et blanc 0xe0d8c8, y de 3,05 à 3,15, z de −23,5 à −22,0, `traversable()` |
| Étal bâché, balance | `blocs([{ w: 2.4, h: 0.9, d: 0.8, x: -3.2, y: 0.45, z: -22.8 }], 0x6b4a2e, { surface: 'bois', obstacles: true })` (z de −23,2 à −22,4), bâche `traversable`, balance (métal) 0,3 × 0,25 × 0,25 en (−2,6 ; 1,08 ; −22,8) |
| Lumière chaude de la vitrine | `lampe(-2, 3.0, -22.2, { candelas: 16, portee: 12, couleur: 0xfff0d0, ampoule: 0.08 })` (sous le bord de l'auvent) |
| Ruelle | entre la boucherie (x ≤ 7) et `immeuble(10, 14, 8, 0x40404a, 16, -27.5)` (x de 11 à 21, façade en z = −23,5) ; sol `plane(4, 24, 0x2a2a2c, 0.01, 9, -35.5)` ; murs `box(0.3, 8, 16, 0x3a3434, 7, 4, -39.5)` et en x = 11 ; mur du fond `box(4, 8, 0.3, 0x3a3434, 9, 4, -47.6)` ; `lampe(9, 4, -31, { candelas: 3, portee: 10 })` : 6 `PointLight` en tout |
| Voitures | `car(-15, 18, 0x883322)`, `car(15, 18, 0x225588)`, `car(-13, -16, 0x222222, Math.PI / 2)` (celle d'aujourd'hui en (0 ; −18), devant la boucherie, disparaît) |

Calcul fait pour ce plan (`node`, obstacles élargis de 0,35 m comme `blocked()` de `src/npc.js:23-28`) : distance au regard 45,48 m (41,70 à l'horizontale), plongée 23,5° ; les rayons vers l'encaissement passent 28 cm au-dessus du muret ; boucherie, étal et ruelle reculés d'un mètre par rapport au premier jet de ce plan (écart 14) : l'étal élargi s'arrête en z = −22,05 et le soubassement de la boucherie élargi en z = −23,025, si bien que (1) l'encaissement élargi de 1,2 m (x de −4,2 à 0,2, z de −21,7 à −17,3), où Marc se tient et rattrape Luc, ne touche aucun obstacle, et (2) la ligne droite de chaque point de l'encaissement (pas de 0,25 m) et de chacune de ses places de suiveur (24 caps) à l'embouchure (9,0 ; −22,92) passe devant l'étal et le soubassement (marge la plus faible entre 0,15 et 0,2 m, depuis la place de Marc en (−3 ; −21,7), contre l'étal) ; du milieu de l'encaissement à l'embouchure : 11,52 m, axe (11,0 ; −3,42) ; éclairement au regard : 16 cd à 3,24 m, 1,50.

- [ ] **Test d'abord** :
  - `tests/maps.postes.test.js`, entrée M2 : œil dégagé (le muret à 0,35 m, plus de near + 0,1) ; aucun solide fusionné près de l'œil (`fusionnesPres`) ; lignes de tir vers la grille de l'encaissement (x de −3 à −1 et z de −20,5 à −18,5 par 0,5 m, hauteurs 0,5, 1,0, 1,5, 1,8 m) : aucune coupée ; apparitions de 50 montages hors obstacles ; **places du suiveur** : pour Luc sur la grille de l'encaissement (pas de 0,25 m) et 24 caps (tous les 15°), les places `pointDuSuiveur` à (±1,2 ; 0) sont libres (`apparitionsLibres`) ; **rectangle de rattrapage** : aucun obstacle élargi de 0,35 m ne recoupe l'encaissement élargi de 1,2 m (recouvrement de deux rectangles, écrit dans le test), si bien que tout rattrapage de Marc en ligne droite y reste libre ; **chemin vers la ruelle** : de chaque point de la grille de l'encaissement et de chacune de leurs places de suiveur, la ligne droite vers l'ancre `ruelle` est libre (`cheminsLibres`, sans exception) ; écart à l'annonce +8,3 % (≤ 10 %) ; `eclairement` au regard ≥ 1,0 (1,50). **Témoins** : la carte de `4b6e4e8` (vu rouge : œil dans la dalle et le muret, 31,5 m pour 42, lampadaires de 1,2 cd : 0,004) ; la boucherie et l'étal au premier jet de ce plan (façade en z = −22,5, étal en z = −21,8 : places de Marc dans l'étal et chemins coupés par le soubassement, vus rouges, remis le temps d'une passe).
  - `tests/maps.solid.test.js` : les cas de M2 d'aujourd'hui restent vrais (immeuble de côté en x = −17, voiture en z = 15,8, banc en x = 9,1, vasque, dalles) ; cas neufs : muret du poste (pierre) en z = 22,0 par `v(0, 18.5, 10)` direction (0 ; 0 ; 1) ; étal (bois) par `v(-3.2, 0.5, -20)` direction (0 ; 0 ; −1) en z = −22,4 ; auvent et enseigne jamais solides.
  - `tests/shot/pitch.test.js:87-95` : sur la nouvelle place, l'ancienne borne (−1,1 rad) laisse hors d'atteinte une bande de pieds de z ≈ 12,3 à 14 : attendue entre 1,4 et 2,0 m (au lieu de 2,5 à 4 m sur l'ancienne place, à 22,5 m de haut). Le test d'atteinte de toute la zone reste vert avec la borne de −1,35 rad.
  - `tests/campaign/missions.test.js`, M2 : `nom: 'Niveau 2 : La place'`, profil `{ near: 0.1, far: 200, brume: { type: 'lin', couleur: 0x0a0a18, debut: 55, fin: 140 }, soleil: { pos: [-10, 45, 60], cible: [-2, 0, -19.5] }, cadreOmbre: 60 }`, `zero: 42`, zoom `{ depart: 4, min: 3, max: 6 }`. **Témoin** : `m2.js` de `4b6e4e8` (« Niveau 2 : Parking », vu rouge).
- [ ] Lancer : rouges sur les témoins.
- [ ] **Implémentation** : la carte (avant de l'écrire, les notes de 3b.3 « Pour 3b.9 » : la première rangée de la boucherie sous l'enseigne, la porte d'`immeuble` sous la vitrine, et rien qui flotte : la lampe de la ruelle prend une potence ou un câble) ; `m2.js` : `poste: { oeil: 'oeil', regard: 'regard' }`, le profil, `casting: { cibles: [{ …A6, prenom: 'Luc', zone: 'encaissement' }, { …A6, prenom: 'Marc', zone: 'encaissement' }], gardes: { nombre: 2, entrees: [{ zone: 'gardeOuest' }, { zone: 'gardeEst' }] }, civils: { nombre: [3, 5], zone: 'place', …A6 } }` (les frères marchent encore chacun de leur côté : la paire arrive en 3b.10).
- [ ] Lancer : verts ; `tests/shot/occlusion.test.js:313-319` (point (−7 ; −7) de M2 sur le sol) vert.
- [ ] **Vérification réelle** : captures `menu 2 lunette2 retour2` (`VISER=cible ZOOM=6` pour `lunette2` et `tir2`), Moyen et Bas : la boucherie éclairée, l'enseigne lisible à ×4, la ruelle à droite, les polos blanc et beige distincts sous la lumière chaude (rapport M2 §3), le muret au bas de l'image en baissant la lunette ; `menu.png` identique. `scripts/verif-mission.mjs` : `tete` (cible de M2 posée en (5 ; −5), à découvert, maintenant à 35 m) et `difficulte` (rapport sans seuil, à 45 m) : `BASE_URL=http://localhost:5173/ bash …/verrou.sh chrome "reprise 3b.9 verif" -- node scripts/verif-mission.mjs tete difficulte` ; `tete` vert deux fois de suite, chiffres de `difficulte` au journal. `memtest --check` Moyen et Bas (`--menu` de départ) : seuils et budgets tenus (**M2 ≤ 450 appels** en Moyen, 382 au départ), menu identique.
- [ ] Suite complète et build par le verrou : verts.
- [ ] **Commit** : `feat(cartes): M2 vue du toit de 18 m, la boucherie éclairée, son étal et la ruelle`

### Tâche 3b.10 : M2, les frères ne se quittent pas, le survivant file par la ruelle, le tir manqué, ENCHAÎNÉ [L]

**Fichiers :** modifier `src/campaign/missions/m2.js`, `src/campaign/missions/index.js` (en-tête : `fuiteMessages`, `apresTirManque`), `tests/campaign/missions.test.js` (`defautsDeForme`) ; `src/main.js:1059-1076` (tir manqué : `reactionsAuTirManque`), `:1120` (`killTarget` : `fleeNearby(shotPos, 18)` gagne `{ exclure: ciblesExclues(currentMission) }`), `:1169-1187` (`fleeNearby` et `reactNearby` deviennent des appels courts aux fonctions de `panique.js`, `fleeNearby` gagne l'option `exclure`), le message d'échec d'une sortie (point d'entrée d'A8), `:1689-1690` (`vitessePnj` : fuite vers un point) ; le module de réaction d'A8 (`src/campaign/alarm.js` d'après le plan de 3a : réaction d'une cible au tir manqué quand la mission a `apresTirManque`) ; `src/npc.js:287-295` (fin de la réaction : durée et suite), `:419-427` (`react`), `:508-535` (`_move` en fuite : vers un point, si A8 n'en a pas l'équivalent), méthode neuve `fuirVers` (qui passe par `flee()`, `:391-417`) ; créer `src/campaign/panique.js`, `tests/campaign/panique.test.js`, `tests/m2.ruelle.test.js`, `tests/campaign/main.m2.test.js` ; modifier `src/campaign/fiche.js` et `tests/campaign/fiche.test.js` (A7 : champ `commun` de la fiche, voir l'implémentation) ; compléter `tests/campaign/mentions.test.js`, `tests/npc.routines.test.js` ; portée des tests qui exécutent `resolveBullet`, `fleeNearby`, `reactNearby` ou `killTarget` (`tests/shot/main.ballePerdue.test.js` d'A4, la branche du cadenas de `tests/campaign/main.casting.test.js`, `tests/campaign/main.fiche.test.js` : les vrais `fuirAutour`, `reagirAutour`, `reactionsAuTirManque`, `ciblesExclues` ; leurs assertions inchangées, contraintes globales) ; `scripts/verif-mission.mjs` (scénarios `m2-ruelle`, `m2-enchaine` ; `difficulte`, `:513-533`) ; sacoche de Luc (décision 10, première lecture) : `src/npc.js` (option `accessoire`, table `ACCESSOIRES`, méthode neuve `_addAccessoire`, appelée après la pose du téléphone de 3b.5), `src/campaign/apparitions.js` et `tests/campaign/apparitions.test.js` (`accessoire` transmis par `optionsDeCible`), `src/campaign/missions/index.js` (en-tête : `accessoire` d'une cible) et `tests/campaign/missions.test.js` (`defautsDeForme`), le commentaire de la sacoche dans `m2.js` (A7), `tests/campaign/fiche.test.js` (`BRIEFINGS` : signe de Luc) ; créer `tests/npc.accessoires.test.js`.

**Interfaces :**
```js
// consomme : sorties et réaction d'A8 (reagir, stupeur, chute d'un collègue en vue, fuirVersLaSortie), atteinte d'une
//   sortie (notée atteintUneSortie(pnj, lieux.sorties) ici) : après A5..A9, à revérifier ; routine suiveur (3b.6) ;
//   mentions (3b.8)
// produit : champs de mission (en-tête d'index.js)
//   fuiteMessages { <sortie>: texte }   message d'échec quand une cible atteint cette sortie ({prenom} remplacé)
//   apresTirManque { accroupiS }        un coup qui ne tue aucune cible : les cibles, à leur instant de réaction d'A8 (le
//                                       son, d/343), se baissent accroupiS (sans stupeur), puis fuient vers la sortie
// produit (src/npc.js)
//   react(pos, { dureeS = 3, puis = null })   puis : fonction appelée une fois à la fin de la réaction (au lieu du retour
//     à l'état calme) ; une réaction à suite remplace toujours la réaction en cours ; une réaction sans suite ne remplace
//     pas une réaction à suite (le PNJ se tourne seulement vers pos)
//   fuirVers([x, z], vitesseMS)   appelle d'abord flee() : tout ce que fait une fuite (lever devant l'assise par _rise,
//     téléphone lâché, routine suspendue ; 'fuite' poussé à l'entrée en fuite dès 3b.15) ; remet lockState à null ; puis
//     fuite vers ce point (cibleFuite), à cette vitesse (vitesseFuite), visé à chaque image en ligne droite ; sans
//     vitesse, vitesseFuite ?? speed × 8 comme aujourd'hui (src/npc.js:513). flee() ne touche pas à cibleFuite (une fuite
//     vers un point le reste). Si A8 a déjà ce point d'entrée, il garde son nom (correspondance au journal), 3b ne crée
//     rien et vérifie qu'il passe par flee() (sinon l'y fait passer, avec le test ci-dessous)
// produit (src/campaign/panique.js, pur : PNJ lus par leurs champs et méthodes, rien d'importé)
export function ciblesExclues(mission)   // → npc => booléen : vrai pour une cible quand la mission a des sorties, des
                                         //   abris ou apresTirManque (elle ne fuit que par la réaction d'A8) ; sinon
                                         //   toujours faux (le cône d'aujourd'hui, spec §2 « 3a » f)
export function fuirAutour(npcs, pos, rayon, { exclure = () => false } = {})   // ex-fleeNearby ; rend le nombre de fuyards
export function reagirAutour(npcs, pos, rayon)                                 // ex-reactNearby
export function reactionsAuTirManque(npcs, point, mission)   // la branche du tir manqué de resolveBullet : fuite à 20 m
                                                             //   (sans les cibles que ciblesExclues(mission) écarte),
                                                             //   réaction à 28 m ; rend le nombre de fuyards
// produit (src/main.js) : killTarget appelle fleeNearby(shotPos, 18, { exclure: ciblesExclues(currentMission) })
// produit (src/npc.js) : accessoires tenus sur un os (la sacoche de Luc, décision 10, première lecture ; le mécanisme que
//   3c.8 étend de trois entrées et 3d.11 à un objet déjà construit, sans le refaire)
//   option accessoire : un nom de ACCESSOIRES (aucun tirage) ; ACCESSOIRES { nom: { os, decalage, repli, fabrique } } ;
//   _addAccessoire(nom) → l'objet posé
// produit : champ de mission accessoire d'une cible ('sacoche' ; en-tête d'index.js, relu par defautsDeForme)
```

- [ ] **Test d'abord** :
  - `tests/m2.ruelle.test.js` (spec, Tests 3b : « M2 : le survivant atteint l'embouchure de la ruelle en 2,8 ± 0,1 s, puis échec ») : vraie carte de M2, vraie mission, PNJ montés comme `mountLevel` (`creerRoutine`, `optionsDeCible`) ; Luc posé au milieu de l'encaissement (−2 ; −19,5), cap 0, Marc à sa place de suiveur (−3,2 ; −19,5) ; Marc abattu à t = 0 par le chemin de `killTarget` (`die()`, puis `fuirAutour(npcs, pos, 18, { exclure: ciblesExclues(m2) })`, `reagirAutour(npcs, pos, 30)` et la réaction d'A8 telle que `killTarget` la déclenche) ; Luc, survivant : stupéfait 0,4 s, puis court vers l'embouchure ; l'atteinte de la sortie arrive à **2,8 ± 0,1 s** et donne l'échec « Luc a filé par la ruelle. ». Même test, Luc abattu, Marc survivant depuis sa place : 3,04 ± 0,1 s. Luc aux quatre coins de l'encaissement : entre 2,5 et 3,1 s (calcul : 2,54 à 3,06 s). **Témoins** : la mission de 3b.9, sans sortie (fuite à l'opposé du tir, sans fin : jamais atteinte en 10 s, vu rouge) ; le chemin de `killTarget` sans exclusion (le `fleeNearby(shotPos, 18)` d'aujourd'hui, remis le temps d'une passe : Luc part dès le coup à l'opposé de Marc, vers +X ; soit la réaction d'A8 l'ignore, déjà en fuite, et il n'atteint jamais l'embouchure, soit elle le redirige après 1,9 m et il l'atteint vers 2,4 s : vu rouge dans les deux cas).
  - Même fichier, la paire : 60 s de jeu calme sous trois graines, Marc à 1,2 m de Luc à 0,5 m près (pendant un rattrapage, jamais plus de 2,5 m), jamais à moins de 0,8 m de lui (aucun passage au travers quand Luc fait demi-tour au bord de l'encaissement), et toujours hors obstacles (`libre` sur `getObstacles()`). **Témoin** : les frères indépendants de 3b.9 (vu rouge).
  - Même fichier, tir manqué à 3 m des frères (impact au sol, sans silencieux), passé par le chemin de `resolveBullet` : `reactionsAuTirManque(npcs, point, m2)`, puis le point d'entrée de réaction d'A8 (`reagir`, le coup du jeu) ; si la branche du tir manqué les appelle dans l'autre ordre (relevé en 3b.1), le test suit cet ordre (la réaction d'A8 est de toute façon jouée à son instant, d / 343) : les deux s'accroupissent (`STATES.REACT`, clip `Crouch`) de leur instant de réaction (d / 343 ≈ 0,13 s) à cet instant + 2,5 s, puis courent vers la ruelle. **Témoin** : la réaction d'A8 telle quelle (stupeur de 0,4 s puis fuite vers la ruelle vers 0,53 s, vu rouge).
  - `tests/campaign/panique.test.js` (jsdom, PNJ de `tests/shot/fakeMixamo.js`) : (1) deux cibles en `REACT` à suite (`react(p, { dureeS: 2.5, puis })`), puis `reactionsAuTirManque(npcs, point à 3 m, m2)` : elles restent accroupies, la suite est appelée une fois, à 2,5 s ; les civils à moins de 20 m fuient, comme aujourd'hui ; (2) l'ordre inverse (la réaction sans suite de `reagirAutour` d'abord, la réaction à suite ensuite) : même fin. **Témoins** : `react` qui remplace toujours la réaction en cours (`reagirAutour` efface la suite : aucune fuite à 2,5 s, vu rouge) ; `fuirAutour` sans exclusion (les cibles fuient dès l'impact, vu rouge). (3) `ciblesExclues` : sur M1 (ni sortie, ni abri, ni `apresTirManque`), faux pour une cible ; sur M2, vrai pour une cible, faux pour un civil et pour un garde ; sur une copie de M2 sans `apresTirManque` (des sorties seules, comme M6 dès 3b.13), vrai pour une cible ; sur une copie de M1 avec `abris: ['x']`, vrai. Puis `reactionsAuTirManque(npcs, point à 3 m de la cible, copie de M2 sans apresTirManque)` : la cible ne fuit pas (elle attend la réaction d'A8), les civils à moins de 20 m fuient. **Témoin** : l'exclusion de la révision précédente de ce plan, sur `apresTirManque` seul (la cible d'une mission à sorties fuit dès l'impact, à l'opposé du coup ou vers ±X, avant la réaction d'A8, vu rouge). (4) Non-régression : pour une mission sans sortie, sans abri et sans `apresTirManque` (M1 ; M3 à M6 tels qu'ils sont à cette tâche), `reactionsAuTirManque` fait exactement ce que fait la branche du tir manqué du `main.js` de la base, **celle d'après A8, relevée en 3b.1** (pas celle de `4b6e4e8`) : mêmes fuyards, mêmes réactions, sur une foule de 10 PNJ. Si A8 exclut déjà les cibles d'une mission à sorties, `ciblesExclues` reprend sa règle telle quelle et n'y ajoute que les abris et `apresTirManque`.
  - `tests/npc.routines.test.js`, complété : `fuirVers([10, 0], 2.5)` depuis (0 ; 0), PNJ debout : en 2 s, x = 5 ± 0,05, cap vers le point à chaque image ; sans vitesse, `speed × 8` ; arrivé au point, il s'y arrête. Un PNJ assis au téléphone (`assise: 0.2`, `telephone: true`, `standUp: [0, 1.2]`, `lockState: 'phone'`, `cap: 0`) en (0 ; 0), après 1 s d'`update` : `fuirVers([-6, 3], 2.5)` passe par `flee()` : au bout du fondu (0,25 s), `position.y` vaut le sol, le clip `Talk` a un poids nul, sa position moins les pas de course (2,5 × dt par image, vers le point depuis la position d'avant l'image, relevés par le test) a avancé de `standUp` à 2 cm près, le téléphone est invisible (poids de la pose 0) et `lockState` vaut null ; puis il court vers (−6 ; 3) à 2,5 m/s ± 0,05. Un suiveur (routine `suiveur` de 3b.6) qui reçoit `fuirVers` a sa routine suspendue (`routine` null). **Témoins** : la fuite d'aujourd'hui (direction fixe, opposée au tir, vu rouge sur le cap) ; un `fuirVers` qui pose seulement `state = FLEE`, `cibleFuite` et `vitesseFuite`, sans `flee()` (vu rouge : il glisse assis à 0,2 m du parquet, clip `Talk`, téléphone à l'oreille ; le suiveur garde sa routine).
  - `tests/campaign/mentions.test.js` : règle de M2 `{ fenetreS: 2, points: 100, fil: '⚡ ENCHAÎNÉ (+100 pts)', mention: 'ENCHAÎNÉ' }` : 1,9 s → bonus et mention ; 2,1 s → rien ; `mentionsDuRapport(m2, { tirs: 2, morts: [{ cibleId: 0, t: 5 }, { cibleId: 1, t: 6.9 }], enchaine: true })` → `['ENCHAÎNÉ']`. **Témoin** : la règle par défaut (4 s) appliquée à M2 donne le bonus à 2,1 s (vu rouge).
  - `tests/campaign/main.m2.test.js` (lecture du source) : dans `resolveBullet`, la branche du tir manqué appelle `reactionsAuTirManque(npcs, shotPos, currentMission)` au lieu de `fleeNearby` et `reactNearby` ; `killTarget` appelle `fleeNearby(shotPos, 18, { exclure: ciblesExclues(currentMission) })` ; l'échec d'une sortie prend le texte de `fuiteMessages` (prénom remplacé) ; `vitessePnj` mène un PNJ qui fuit vers un point à `vitesseFuite ?? speed * 8`. **Témoin** : le `main.js` de 3b.9 (vu rouge).
  - **La sacoche de Luc** (décision 10, première lecture : la fiche ne promet qu'un signe que le jeu montre). `tests/npc.accessoires.test.js` (`fakeCharacter({ armature: true })` de `tests/gfx/fakeGltf.js`, échelle 0,01 ; `vi.mock('../src/scene.js')`) : `new NPC({ …, accessoire: 'sacoche' })` porte un seul objet de plus, nommé `accessoire:sacoche`, fils de l'os dont `boneKey` vaut `Hips` ; sa boîte dans le monde fait 0,22 m de large (±10 %), son centre est devant l'os (de 0,10 à 0,22 m), à sa gauche (de 0,05 à 0,20 m) et de 0 à 0,12 m plus bas ; os déplacé de 10 cm, la sacoche le suit à 1 mm ; `castShadow` faux ; `dispose()` libère sa géométrie et sa matière (`trackDisposals`, sans fuite) ; autant de `Math.random` qu'un `NPC` sans accessoire ; sans modèle (personnage procédural), elle va sur le groupe du PNJ, son centre à 0,89 m du sol à 1 cm près (les hanches du repli, 0,95 m, moins les 0,06 m de son décalage vers le bas : `decalage[1] + repli.hauteur`), ses décalages de côté (0,12 m) et vers l'avant (0,16 m) repris tels quels (reste mineur du contrôle du 24 novembre 2026 : le test attendait 0,95 m sans tolérance, que le code ne donne pas) ; `accessoire: 'chapeau'` lève une erreur qui le nomme ; les noms d'`ACCESSOIRES` sont ceux que `defautsDeForme` accepte. Données : Luc a `accessoire: 'sacoche'`, Marc aucun ; `defautsDeForme` accepte `accessoire` parmi les noms connus et refuse `'chapeau'`, relevé seul sous `casting.cibles` (`tests/campaign/missions.test.js`) ; `optionsDeCible` transmet `accessoire` (`tests/campaign/apparitions.test.js`) ; le signe de Luc dans `BRIEFINGS` de `tests/campaign/fiche.test.js` devient « POLO BLANC · SACOCHE », et le commentaire de `BRIEFINGS` (« ce que dit chaque briefing ») note que la sacoche est un signe de la fiche seule (décision 10, première lecture), absent du briefing : `briefing-m2.html` dit « POLO BLANC » (reste mineur du contrôle du 24 novembre 2026) ; pour chaque mission, une entrée de fiche dont le signe nomme une SACOCHE a sa cible à `accessoire: 'sacoche'`. Montage (`tests/m2.ruelle.test.js`, PNJ montés comme `mountLevel`) : Luc porte la sacoche, Marc non. **Témoins**, chacun vu rouge : l'échelle de l'os non compensée (sacoche de 2,2 mm de large) ; la sacoche posée sur `this.mesh` (elle ne suit plus l'os) ; `optionsDeCible` qui ne transmet pas `accessoire` (Luc sans sacoche au montage) ; `m2.js` qui garde le signe « POLO BLANC · SACOCHE » sans `accessoire` (la fiche promettrait un signe que le jeu ne montre pas) ; la fiche d'A7 (« POLO BLANC »).
- [ ] Lancer : rouges.
- [ ] **Implémentation** : `m2.js` : Marc devient `{ …A6, prenom: 'Marc', routine: { type: 'suiveur', meneur: 0, decalage: [1.2, 0] } }` (à 1,2 m à droite de Luc, ou à sa gauche quand Luc a fait demi-tour : la place la plus proche ; plus de zone à lui) ; `sorties: ['ruelle']` ; `fuiteMessages: { ruelle: '{prenom} a filé par la ruelle.' }` (si A8 porte déjà un champ pour ce message, y mettre ce texte au lieu de créer `fuiteMessages`) ; réaction d'A8 : stupeur 0,4 s, chute d'un collègue vue jusqu'à 15 m (noms des champs d'A8 à revérifier) ; `apresTirManque: { accroupiS: 2.5 }` (question 2) ; `enchainement: { fenetreS: 2, points: 100, fil: '⚡ ENCHAÎNÉ (+100 pts)', mention: 'ENCHAÎNÉ' }` ; `allure: { cibles: 0.6, gardes: 0.4, imprevisibles: false }` gardée (fuite à 0,6 × 8 = 4,8 m/s) ; Luc porte la sacoche (`accessoire: 'sacoche'` sur son entrée de `casting.cibles`) ; fiche (A7) : LUC, « POLO BLANC · SACOCHE » ; MARC, « POLO BEIGE » ; ligne commune « DEVANT LA BOUCHERIE · TOUJOURS ENSEMBLE » (décision 10, première lecture : la sacoche portée par Luc et nommée par la fiche, recommandation appliquée le 24 novembre 2026 en attendant la réponse de Rayan, `decisions-rayan.md` ; relevée en 3b.1 ; écart 16) ; le commentaire de `m2.js` sur la sacoche (A7, qui laisse la lecture ouverte) dit désormais cette lecture et sa source. La forme d'A7 (`{ ordre, entrees }`) n'a pas de place pour une ligne commune : 3b.10 lui ajoute un champ `commun` (texte affiché sous les entrées par `afficherFiche` de `src/campaign/fiche.js`), décrit dans l'en-tête d'`index.js` et relu par `defautsDeForme`, avec son test dans `tests/campaign/fiche.test.js` (témoin : le rendu d'A7, qui l'ignore, vu rouge). Ce fichier exécute `fiche.js` tel quel dans une portée fermée (`ficheModifiee` : `executer(['titreDeFiche', 'div', 'afficherFiche', 'entreeDeFiche', 'barrerCible'], { portrait }, source)`, ligne 144 à `a2e3fca`) : tout nom neuf qu'appelle `afficherFiche` pour rendre `commun` (une fonction du module, un import) entre dans la liste des fonctions exécutées ou dans la portée, avec le vrai module, jamais une doublure ; ses témoins par mutation sont revus rouges une fois (reste mineur du contrôle du 24 novembre 2026). Point délicat, le temps de course, réglé par l'ancre et non par la vitesse :
```js
// t = délai + stupeur + (|sortie − départ| − r) / v : délai de la réaction d'A8 à la chute d'un collègue en vue (0 s : la
// chute est vue à l'instant du coup ; s'il vaut plus chez A8, il se retranche des 2,4 s), r le rayon d'atteinte d'une
// sortie chez A8. Pour t = 2,8 s depuis le milieu de l'encaissement (−2 ; −19,5), à 4,8 m/s après 0,4 s de stupeur :
// |sortie − départ| = 2,4 × 4,8 + r = 11,52 + r. Axe vers l'embouchure : (11,0 ; −3,42) / 11,52. r = 0 : ancre (9,0 ;
// −22,92). Si r > 0, reculer l'ancre de r le long de cet axe, puis relancer l'entrée M2 de tests/maps.postes.test.js
// (chemins vers la ruelle libres).
```
  Tir manqué : dans le module de réaction d'A8, quand la mission a `apresTirManque` et que le coup ne tue aucune cible, la réaction d'une cible n'est pas « stupeur, puis fuite » mais, à son instant de réaction (le son : d / 343), `npc.react(point, { dureeS: m.apresTirManque.accroupiS, puis: () => fuirVersLaSortie(npc) })` (la stupeur de la mission ne s'y ajoute pas) ; les civils et les gardes gardent la réaction d'A8. Dans `resolveBullet` (`:1059-1076`), `fuyards = reactionsAuTirManque(npcs, shotPos, currentMission)` remplace `fleeNearby(shotPos, 20)` et `reactNearby(shotPos, 28)` ; `checkGuardAlert` ne change pas. Dans `killTarget` (`:1120`), `fleeNearby(shotPos, 18, { exclure: ciblesExclues(currentMission) })` (`reactNearby(shotPos, 30)` et l'alerte des gardes ne changent pas) : en M2, le survivant ne fuit plus dès le coup à l'opposé de son frère, il attend la réaction d'A8 (stupeur, puis la ruelle). `NPC.update` : à la fin d'une réaction (`stateTimer > (this._dureeReaction ?? 3)`), la suite est appelée une fois (puis oubliée) au lieu de `_changeState`. `__aimAt` : `vitessePnj` d'un PNJ en fuite vers un point vise `cibleFuite` à `vitesseFuite ?? speed × 8`. Points délicats, l'exclusion et la fuite vers un point :
```js
// src/campaign/panique.js. Les cibles d'une mission à sorties, à abris ou à seconde chance ne fuient que par la
// réaction d'A8 (son, chute d'un collègue en vue, stupeur, puis la sortie) : ni le tir manqué ni la mort d'une autre
// cible ne les font fuir sur-le-champ, à l'opposé du coup. Sans aucun de ces champs, la règle d'aujourd'hui (spec §2
// « 3a » f : le cône reste la règle quand une mission ne déclare aucune sortie).
export function ciblesExclues(m) {
  const parA8 = (m.sorties?.length ?? 0) > 0 || (m.abris?.length ?? 0) > 0 || !!m.apresTirManque
  return parA8 ? npc => npc.isTarget : () => false
}
export function reactionsAuTirManque(npcs, point, m) {
  const fuyards = fuirAutour(npcs, point, 20, { exclure: ciblesExclues(m) })
  reagirAutour(npcs, point, 28)
  return fuyards
}

// src/npc.js. Fuite vers un point (sortie d'A8, porte de M6) : flee() d'abord, pour tout ce que fait une fuite (lever
// devant l'assise, téléphone lâché, routine suspendue ; 'fuite' poussé en 3b.15), puis le point et la vitesse.
fuirVers([x, z], vitesseMS) {
  this.flee(new THREE.Vector3(x, this.mesh.position.y, z))   // fleeDir n'y sert pas : _move vise cibleFuite
  if (this.state !== STATES.FLEE) return                      // à bord d'un véhicule, flee() ne fait rien
  this.lockState = null
  this.cibleFuite = [x, z]
  if (vitesseMS != null) this.vitesseFuite = vitesseMS
}
// _move, en tête de la branche FLEE : en ligne droite vers le point (les cartes le garantissent libre : cheminsLibres)
if (this.cibleFuite) {
  const dx = this.cibleFuite[0] - pos.x, dz = this.cibleFuite[1] - pos.z, d = Math.hypot(dx, dz)
  if (d > 1e-6) this.fleeDir.set(dx / d, 0, dz / d)
  const pas = Math.min(d, (this.vitesseFuite ?? this.speed * 8) * dt)
  pos.x += this.fleeDir.x * pas; pos.z += this.fleeDir.z * pas
  this.mesh.rotation.y = Math.atan2(this.fleeDir.x, this.fleeDir.z)
  return
}
```
  `flee()` ne touche pas à `cibleFuite` : relancée par un autre coup, une fuite vers un point le reste. Le lever (`_rise`, appelé avant `_move` dans `update`) ajoute le pas debout à la course, comme aujourd'hui. Sacoche de Luc, point délicat, l'os et son échelle (le mécanisme que 3c.8 étend sans le refaire) :
```js
// src/npc.js (3b.10). Accessoires tenus sur un os (décision 10, première lecture : la sacoche de Luc ; 3c.8 ajoute ses
// trois entrées, 3d.11 passe un objet déjà construit) : l'os par son nom Mixamo nu (boneKey, src/shot/hitzones.js : le
// préfixe change d'un modèle à l'autre), le décalage dans le repère de l'os (m), le repli du personnage procédural (un
// pivot de userData, sinon le groupe du PNJ à une hauteur), la fabrique (géométrie et matière propres au PNJ : dispose()
// les libère, rien n'est marqué partagé). Ni ombre, ni solide, ni zone touchée (les zones suivent les os), aucun tirage.
export const ACCESSOIRES = {
  // sacoche d'encaissement à la ceinture, devant la hanche gauche : cuir sombre sur le polo blanc, 12 triangles
  sacoche: { os: 'Hips', decalage: [0.12, -0.06, 0.16], repli: { hauteur: 0.95 },
    fabrique: () => new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x3b2618, roughness: 0.7 })) },
}
_addAccessoire(nom) {
  const def = ACCESSOIRES[nom]
  if (!def) throw new Error(`accessoire inconnu : ${nom}`)
  const objet = def.fabrique()
  objet.name = `accessoire:${nom}`
  objet.traverse(o => { o.castShadow = false })
  let os = null
  if (this.character) {
    this.character.model.updateWorldMatrix(true, true)
    this.character.model.traverse(o => { if (!os && o.isBone && boneKey(o.name) === def.os) os = o })
  }
  if (os) {
    const e = os.getWorldScale(new THREE.Vector3())   // 0,01 sous une armature exportée de FBX : compensée
    objet.scale.set(1 / e.x, 1 / e.y, 1 / e.z)
    objet.position.set(def.decalage[0] / e.x, def.decalage[1] / e.y, def.decalage[2] / e.z)
    os.add(objet)
  } else {
    const pivot = def.repli.pivot && this.mesh.userData[def.repli.pivot]
    objet.position.set(def.decalage[0], def.decalage[1] + (pivot ? 0 : def.repli.hauteur ?? 0), def.decalage[2])
    ;(pivot || this.mesh).add(objet)
  }
  return objet
}
// constructeur, option accessoire = null, après la pose du téléphone (3b.5) : if (accessoire) this._addAccessoire(accessoire)
```
  Le décalage est celui de `fakeCharacter` ; il se règle sur `gangster_man_02` à la vérification réelle (la sacoche hors du polo, devant la hanche gauche), nouvelle valeur notée au journal. `optionsDeCible` transmet `accessoire: c.accessoire ?? null` ; `defautsDeForme` lit `accessoire` dans une liste de noms écrite dans `index.js` (module pur : il n'importe pas `src/npc.js`), que le test compare aux clés d'`ACCESSOIRES`.
- [ ] Lancer : verts.
- [ ] **Vérification réelle** : scénarios neufs dans `scripts/verif-mission.mjs` : `m2-ruelle` (`play(2)`, Luc abattu au torse ; temps entre l'arrivée de la balle et l'échec lu sur `__aim().horloge` : entre 2,2 et 3,4 s, Marc partant de sa place ; raison de l'échec contenant « a filé par la ruelle ») et `m2-enchaine` (Luc puis Marc, menés du temps de vol réel, `AVANCE`, le second tiré dès la culasse revenue : « ENCHAÎNÉ » dans le fil et dans le rapport ; réussite). Vus rouges sur le `main.js` et la mission de 3b.9, remis le temps d'une passe. `difficulte` : après la balle passée au-dessus de la cible, attendre la fin de l'accroupissement (2,7 s à `__aim().horloge` : 0,13 s de son et 2,5 s accroupi, plus une image) avant de mesurer la fuite, et relever que la cible est en `react` à 1 s du tir (sinon la mesure « en fuite » n'est jamais concluante). `BASE_URL=http://localhost:5173/ bash …/verrou.sh chrome "reprise 3b.10 verif" -- node scripts/verif-mission.mjs m2-ruelle m2-enchaine tete difficulte` : les trois premiers verts deux fois de suite, `difficulte` une fois (rapport). Captures `2` et `tir2` (`VISER=cible`) : les frères côte à côte devant la boucherie ; Luc porte la sacoche, hors du polo, lisible à ×6 (0,22 m de large : environ 30 px à l'écran, au calcul du polo de 55 cm à 75 px de 3b.16). `memtest --check` en Moyen puis en Bas, par le verrou (`--menu=<date>-memtest-depart-3b.json`, puis `<date>-memtest-depart-3b-bas.json`) : `M2` sous ses 450 appels, menus identiques à la mesure de départ (la sacoche part avec Luc : Δ = 0).
- [ ] Suite complète et build par le verrou : verts.
- [ ] **Commit** : `feat(campagne): les frères ne se quittent pas, le survivant file par la ruelle, une seconde chance après un tir manqué, ENCHAÎNÉ sous 2 s, Luc et sa sacoche`

### Tâche 3b.11 : M6, l'atelier sous verrière, la rue, la baie vitrée, le salon [L]

**Fichiers :** réécrire `src/maps/m6-fete.js:10-192` ; modifier `src/campaign/missions/m6.js:4-39`, `tests/maps.postes.test.js` (entrée M6), `tests/maps.vitres.test.js:59-64` (« aucune carte n'en pose encore »), `tests/maps.solid.test.js:90-97, :213-219` (cas de M6), `tests/shot/occlusion.test.js:296-305` (cible assise touchée du nouveau poste), `tests/npc.seated.test.js:47-60` (nouveau canapé), `tests/campaign/missions.test.js` (bloc 3b).

**Interfaces :**
```js
// consomme : vitre(), vitres() (A4) ; zoom de la mission (A5 : après A5..A9, à revérifier)
// produit : ancres de M6
//   oeil [0, 17.6, 14.2] (atelier sous verrière, 0,7 m derrière la façade de l'immeuble reculé de 9 m)
//   regard [0, 1.65, -20] (le milieu de la piste, à hauteur de tête) ; zone { minX: -14, maxX: 14, minZ: -24.5, maxZ: -16.5 }
//   zones { salle: { minX: -14, maxX: 12, minZ: -22.4, maxZ: -16.6 } }
//   places { canape: { x: -9.5, z: -23.75, assise: 0.2, debout: [0, 1.2], cap: 0 } }   (3b.11 ; la fête les remplace en 3b.12)
//   sorties { porte: { x: -15.6, z: -20.5 } } (au milieu de la double porte, 0,6 m au-delà du mur ; citée en 3b.13) ;
//   abris vide ; acoustics 'interieur'
```

| Élément | Construction |
|---|---|
| Nuit, sol, rue de 29,5 m | `setLighting` d'aujourd'hui (`:13`), fond 0x0a0a14 ; `plane(200, 200, 0x1a1a1a, -0.05)` ; chaussée `plane(200, 18, 0x222226, -0.04, 0, -1.25)` ; trottoirs `box(200, 0.15, 5.75, 0x2e2e32, 0, 0.025, -13.125)` et en z = 10,625 |
| Salle (30 × 9 m) | parquet, plafond, mur du fond et mur droit d'aujourd'hui (`:23-30`) ; **mur gauche percé d'une double porte** de 2,2 × 2,4 m en son milieu (z de −21,6 à −19,4, écart 13) : `box(0.3, 8, 3.4, 0x231a2e, -15, 4, -23.3)` (z de −25 à −21,6), `box(0.3, 8, 3.4, 0x231a2e, -15, 4, -17.7)` (z de −19,4 à −16), linteau `box(0.3, 5.6, 2.2, 0x231a2e, -15, 5.2, -20.5)` (y de 2,4 à 8, pas un obstacle) ; couloir sombre derrière (sol et mur de fond en x = −18) |
| Baie vitrée | une vitre `vitre()` de 30 × 7,9 m en z = −16,05 (`MeshStandardMaterial` 0x9fb8d0, transparente à 0,16, `depthWrite: false`) ; montants (métal) `box(0.08, 8, 0.12, 0x0a0a12, x, 4, -16.05)` en x ∈ {−12,8 ; −5,5 ; 5,5 ; 12,8}, placés hors des lignes de tir des places ; obstacle des PNJ le long de la baie `{ minX: -15, maxX: 15, minZ: -16.15, maxZ: -15.95 }` ; la rambarde et les montants d'aujourd'hui (`:41-45`) disparaissent |
| Façade au-dessus | `box(34, 10, 0.5, 0x12121c, 0, 13, -16)` et ses fenêtres fusionnées ; plaque `panneau('VILLA MOREAU', { largeur: 2.4, hauteur: 0.5, x: -10, y: 8.7, z: -15.72, fond: 0x6a5420, encre: '#f0e0b0', lumineux: false })` |
| Porte d'entrée | `panneau('ENTRÉE', { largeur: 1.2, hauteur: 0.3, x: -14.83, y: 2.75, z: -20.5, rotY: Math.PI / 2, fond: 0x0a2a10, encre: '#7dffa0' })` |
| DJ (au fond, un peu à droite) | table `box(5, 1.1, 1.2, 0x1a1a1a, 3, 0.55, -24)` et plateau (bois) ; enceintes `box(1.0, 1.8, 0.8, 0x111111, x, 0.9, -24)` en x = 0,4 et 5,6 ; LED devant (z = −23,58) |
| Bar (le long du mur droit) | `box(1.2, 1.1, 7.4, 0x2a1a10, 13.2, 0.55, -20.5)`, comptoir `box(1.4, 0.1, 7.6, 0x3a2810, 13.2, 1.15, -20.5)`, étagère et bouteilles (`traversable`) contre le mur |
| Canapé du fond (à gauche) | assise `box(4, 0.55, 1.2, 0x3a1a2a, -9.5, 0.27, -23.75)`, dossier `box(4, 0.8, 0.5, 0x3a1a2a, -9.5, 0.6, -24.6)` (bois), obstacle `{ minX: -11.5, maxX: -7.5, minZ: -24.85, maxZ: -23.15 }` ; guéridon `box(0.5, 0.5, 0.5, 0x2a2a2a, -12.2, 0.25, -24.0)` et son obstacle |
| Canapé côté baie (à gauche, dos à la baie) | assise `box(4, 0.55, 1.2, 0x1a2a3a, -9.5, 0.27, -17.3)`, dossier `box(4, 0.8, 0.4, 0x1a2a3a, -9.5, 0.6, -16.5)` (y jusqu'à 1,0), obstacle `{ minX: -11.5, maxX: -7.5, minZ: -17.9, maxZ: -16.3 }` |
| Piste, boule, lumières | celles d'aujourd'hui (`:90-134`) ; néons de la façade ; deux lampadaires côté villa, `lampe(±14, 6.2, -14.5, { candelas: 4, portee: 12 })` : 14 `PointLight` en tout (15 aujourd'hui) |
| Immeuble du tireur, reculé de 9 m | `box(22, 16, 7, 0x111118, 0, 8, 17)` (z de 13,5 à 20,5), dalle du toit `box(22, 0.3, 7, 0x1a1a22, 0, 16.3, 17)` (dessus à 16,45), fenêtres `fenetres(22, 16, 7, 0, 17, { faces: [-1] })` (linteaux fusionnés jusqu'à 13,5 m : 4,2 m de l'œil) ; arbres fixes `tree(±12, 11)` ; une voiture `car(-3, -12.8, 0x2a2a35, Math.PI / 2)` côté villa |
| Atelier sous verrière | allège `box(6, 0.5, 0.2, 0x1a1a22, 0, 16.7, 13.6)` (y de 16,45 à 16,95) ; montants avant (métal, maillages séparés) `box(0.06, 1.25, 0.06, 0x0a0a0a, x, 17.575, 13.6)` en x ∈ {−3 ; −0,9 ; 0,9 ; 3} ; traverse `box(6, 0.06, 0.06, 0x0a0a0a, 0, 18.2, 13.6)` ; vitrages avant de x −3 à −0,9 et de 0,9 à 3 (`vitre()`), **ouverture sans verre de x −0,9 à 0,9** sous la traverse ; panneau relevé au-dessus de la traverse (vitre inclinée à 60°, hors du champ) ; verrière inclinée de (z 13,6 ; y 18,2) à (z 17 ; y 19,6), côtés et fond vitrés, chevrons en métal ; chevalet derrière l'œil |

Calcul fait pour ce plan : de l'œil, têtes de la salle de 35,6 à 42,7 m, plongée de 22,5° à 26,7° (écart 4), lacet jusqu'à 20° (le bar) ; au plan de la façade (0,6 m devant l'œil), les rayons vers la salle passent entre 17,28 et 17,34 m de haut, à moins de 0,25 m de l'axe : dans l'ouverture (allège à 16,95, traverse à 18,2, montants à ±0,9) ; à ×3, le champ entier tient dans l'ouverture ; solides les plus proches : traverse à 0,81 m, allège à 0,82 m, montants à 1,04 m, dalle du toit à 1,15 m. La lune (profil) monte à 34,5° : l'ombre de l'immeuble du tireur s'arrête dans la rue (z = −10,5), la salle reste éclairée. La double porte, élargie des obstacles de 0,35 m, laisse passer de z = −21,25 à −19,75 : la ligne droite de chacune des 14 places des non-danseurs de 3b.12 (point debout des places assises) à l'ancre `porte` passe, avec plus de 0,15 m de marge (calcul `node` ; avec la porte de 1,6 m en z = −22,6 du premier jet de ce plan, les lignes des places `assis4` à `assis6` buttaient sur le montant, 1,3 à 1,4 m avant l'ancre).

- [ ] **Test d'abord** :
  - `tests/maps.postes.test.js`, entrée M6 : œil dégagé ; aucun solide fusionné près de l'œil (`fusionnesPres`) ; lignes de tir vers les 14 places des non-danseurs de 3b.12 (écrites dès maintenant dans le test, d'après les places de 3b.12 ci-dessous ; debout aux hauteurs 1,0, 1,35, 1,7 m, assis 0,8, 1,05, 1,3 m) et vers le canapé : aucune coupée (la baie est une vitre, les montants sont hors des lignes) ; apparitions de 50 montages hors obstacles (cible au canapé : son point debout ; civils et gardes dans `salle`) ; écart à l'annonce −0,7 % (37,74 m pour 38). **Témoin** : la carte de `4b6e4e8` (vu rouge : œil dans le volume de l'immeuble, 25,7 m pour 38, cible née dans le canapé, `debout` à 0,5 m).
  - `tests/maps.vitres.test.js:59-64` devient : « M6 pose sa baie et les vitrages de l'atelier ; les autres cartes n'en posent pas encore (3c pour M3) » ; un rayon de l'œil vers le milieu de la piste traverse la baie : `impactSurSegment` relève une traversée en z = −16,05, puis le parquet. **Témoin** : la garde d'aujourd'hui (aucune vitre) est rouge sur la carte neuve, et la nouvelle garde rouge sur l'ancienne carte.
  - `tests/maps.solid.test.js`, M6 : mur du fond (pierre) en z = −24,85 inchangé ; canapé du fond (bois) par `v(-9.5, 0.4, -20)` direction (0 ; 0 ; −1) en z = −24,35 ; montant de la baie (métal) par `v(5.5, 4, -10)` direction (0 ; 0 ; −1) ; allège de l'atelier (pierre) ; bar (bois) par `v(10, 0.6, -20.5)` direction (1 ; 0 ; 0) en x = 12,6 ; mur gauche (pierre) par `v(-10, 1.2, -23)` direction (−1 ; 0 ; 0) en x = −14,85, alors que `v(-10, 1.2, -20.5)` dans la même direction passe la porte et ne s'arrête qu'au mur du fond du couloir (x ≤ −17,8) ; parquet tiré de l'œil vers (2 ; 0 ; −20) (sol) ; bouteilles jamais solides.
  - `tests/campaign/missions.test.js`, M6 : `zoom: { depart: 3, min: 3, max: 6 }` (spec §3 : zoom de départ ×3), profil `{ near: 0.1, far: 200, brume: { type: 'lin', couleur: 0x0a0a14, debut: 60, fin: 130 }, soleil: { pos: [5, 55, 60], cible: [0, 0, -20] }, cadreOmbre: 60 }` (la lune entre par la baie, au-dessus de l'immeuble du tireur), `zero: 38`. **Témoin** : `m6.js` de `4b6e4e8` (départ ×4, vu rouge).
  - `tests/shot/occlusion.test.js:296-305` : du nouvel œil, la cible assise sur `canape` est touchée (à travers la vitre, qui n'arrête pas la balle et dont la traversée est relevée) ; `tests/npc.seated.test.js` : nouveau canapé, `debout` de 1,2 m, sans table basse devant.
- [ ] Lancer : rouges sur les témoins.
- [ ] **Implémentation** : la carte (les deux lampadaires côté villa : fût jusqu'à l'ampoule, note de 3b.3 « Rien ne flotte ») ; `m6.js` : `poste: { oeil: 'oeil', regard: 'regard' }`, zoom, profil, `casting: { cibles: [{ …A6, place: 'canape', routine: { type: 'telephone' }, femme: false }], gardes: { nombre: 2, entrees: [{ zone: 'salle' }, { zone: 'salle' }] }, civils: { nombre: 24, danse: true, zone: 'salle' } }` (la fête arrive en 3b.12) ; `acoustics: 'interieur'` gardé (le tireur est dans l'atelier vitré).
- [ ] Lancer : verts.
- [ ] **Vérification réelle** : captures Moyen et Bas `6`, `lunette6` (`VISER=cible ZOOM=6`), `tir6` (`VISER=cible`), `retour6` : la salle vue de haut à travers la baie, l'allège et les montants de l'atelier au bord de l'image au départ (×3), la plaque VILLA MOREAU, la porte ENTRÉE ; dans `tir6`, `__mission().tirMortel.traversees === 1`. `memtest --check` Moyen et Bas (`--menu` de départ), menu identique ; seuils et budgets tenus : **M6 : appels ≤ 330**, triangles ≤ 1,5 M en Moyen et ≤ 1,4 M en Bas (ou les seuils du lot 5 s'il est fusionné). Si les appels dépassent : la voiture retirée d'abord, puis les fenêtres de l'immeuble du tireur. `verif-mission` : `tete` (M6, commanditaire assis) vert deux fois de suite.
- [ ] Suite complète et build par le verrou : verts.
- [ ] **Commit** : `feat(cartes): M6 vue de la verrière d'en face à 38 m, baie vitrée et salon réaménagé`

### Tâche 3b.12 : M6, la fête à rôles fixes [L]

**Fichiers :** créer `src/campaign/party.js` (le module de la foule de M6 que nomme la spec, §2 « 3b »), `tests/campaign/party.test.js`, `tests/m6.fete.test.js`, `tests/campaign/main.fete.test.js` ; modifier `src/maps/m6-fete.js` (ancres `places` de la fête), `src/campaign/missions/m6.js`, `src/campaign/missions/index.js` (champ `casting.fete`, citation des places de la fête dans `ancresCitees`, en-tête), `tests/campaign/missions.test.js` (`defautsDeForme`, mission inventée), `src/main.js:597-703` (`mountLevel` : la fête au lieu de la boucle des civils), `:1622-1660` (bloc des routes de développement : `?placeCible=`), `:1670-1674` (`__mission().fete`), `src/npc.js:194-246` et `:364-388` (option `immobile`), `tests/gfx/npc.dispose.test.js:235-265` (montage de M6 : 24 PNJ), `tests/npc.seated.test.js`, `tests/shot/occlusion.test.js:296-305` (place assise de la fête), `tests/maps.postes.test.js` (entrée M6 : les 24 places), `scripts/verif-mission.mjs:21-60` (`openChrome(save, requete = '')` : une route par scénario, consommée aussi par 3d.11) et `:383-423` (`tete`, M6) ; portée de `tests/campaign/main.casting.test.js` et `tests/campaign/main.identification.test.js` (les vrais `invitesDeLaFete`, `optionsDInvite`, et `placeCibleDev` à null ; leurs assertions sur M6 suivent la fête : 23 invités, aucun garde, cible au modèle et au polo de son casting, contraintes globales). Si D1 (lot 5) est fusionnée et que `modelesDeLaMission` ne lit pas `casting.fete.modeles` : `src/campaign/modeles.js` et `tests/campaign/modeles.test.js` (voir plus bas).

**Interfaces :**
```js
// consomme : options de modèle et de teinte d'A6 (après A5..A9, à revérifier) ; telephone, assise (3b.5) ;
//   optionsDeCible (3b.4) ; modelesDeLaMission (D1 du lot 5, si fusionnée)
// produit (src/campaign/party.js, pur)
export const ROLES = { danse: 10, bar: 4, dj: 2, baie: 2, assis: 6 }    // 24 places : 10 danseurs, 14 non-danseurs
export function roleDePlace(nom)                                         // 'danse3' → 'danse'
export function placeVoisine(nom, places, libres)                        // la place libre de même rôle la plus proche
export function invitesDeLaFete(places, { random, fete, cible, placeImposee = null })   // → { cible, invites }
//   fete : casting.fete ; cible : { modele, teinteMaillage } (le casting d'A6 de la cible)
//   cible rendue : la place (nom) de la cible, tirée parmi les 14 places des non-danseurs ; placeImposee (route de
//   développement) la remplace après ce même tirage (même suite de tirages)
//   invites : 23 entrées { place, role, modele, teinteMaillage? } ; leurres (fete.leurres, au modèle et à la teinte de la
//   cible) : le premier sur placeVoisine de la cible, le second sur une place de l'autre posture (debout si la cible est
//   assise, assise sinon), tirée ; les autres modèles de fete.modeles répartis sur les places restantes (mélange tiré)
export function optionsDInvite(invite, place, commun)                    // → options du NPC (danseur : lockState 'dance' ;
                                                                         //   assis : assise, standUp (= place.debout),
                                                                         //   immobile ; autres : immobile ; cap de la place)
// produit (src/npc.js)
//   immobile: true      états calmes sans marche (IDLE, SCRATCH, TALK, tirés comme aujourd'hui) : il reste à sa place
// produit : champ de mission casting.fete { places: [24 noms], modeles: { <modèle>: nombre }, leurres } (les places de la
//   fête, citées une à une : ancresCitees les range dans le groupe places, et le contrat des ancres vérifie que la carte
//   les a ; la somme des modèles vaut le nombre de places moins un) ; ancres places de M6
// produit (src/main.js, routes de développement) : ?placeCible=<place> pose la cible de M6 à cette place (non-danseur),
//   lue seulement dans le bloc import.meta.env.DEV ; ignorée, avec un avertissement, pour un nom qui n'en est pas une
```

Les 24 places (ancres `places` de `src/maps/m6-fete.js`, vérifiées pour ce plan : hors obstacles, aucune ligne de tir coupée par un montant, ligne droite vers la porte libre pour les 14 non-danseurs, contrôlée en 3b.13) :

| Places | Position (x ; z) | Assise, debout | Cap |
|---|---|---|---|
| `danse1` à `danse5` | x ∈ {−4 ; −2 ; 0 ; 2 ; 4}, z = −21,3 | | vers (0 ; −20) |
| `danse6` à `danse10` | x ∈ {−4 ; −2 ; 0 ; 2 ; 4}, z = −18,7 | | vers (0 ; −20) |
| `bar1` à `bar4` | x = 11,7, z ∈ {−22,5 ; −21 ; −19,5 ; −18} | | π/2 (vers le bar) |
| `dj1`, `dj2` | (1,5 ; −22,4), (4,5 ; −22,4) | | π/2 |
| `baie1`, `baie2` | (6,5 ; −17), (9 ; −17) | | π/2 |
| `assis1` à `assis3` | x ∈ {−10,7 ; −9,5 ; −8,3}, z = −23,75 (canapé du fond) | 0,2 ; debout [0 ; 1,2] | 0 |
| `assis4` à `assis6` | x ∈ {−10,7 ; −9,5 ; −8,3}, z = −17,3 (canapé côté baie) | 0,2 ; debout [0 ; −1,2] | π |

Les caps tournent le côté droit de chaque non-danseur vers le tireur, ou le lui montrent de face ou de dos : un téléphone à l'oreille droite ne se cache jamais derrière la tête (et la main qui le tient ne prend pas les tirs à la tête : règle de 3b.5).

- [ ] **Test d'abord** :
  - `tests/campaign/party.test.js` (pur) : pour 20 graines, `invitesDeLaFete` rend une cible parmi les 14 places des non-danseurs, 23 invités sur les 23 autres places, chaque place une fois, 10 danseurs, 8 `gangster_man_02`, 8 `mafia_woman_02`, 7 `mafia_woman_03` (pris dans `fete.modeles`), deux leurres au modèle et à la teinte de la cible, le premier sur la place voisine de la sienne, l'un assis et l'autre debout ; la place de la cible prend au moins 6 valeurs distinctes sur les 20 graines ; la fonction ne tire qu'avec le `random` qu'on lui passe (compteur posé sur `Math.random` : 0 tirage), toujours le même nombre de fois (22) ; avec `placeImposee: 'assis2'`, la cible est en `assis2`, le premier leurre en `assis1` ou `assis3`, et le nombre de tirages ne change pas. **Témoins** : une version qui garde la cible au canapé (la mission de 3b.11 : une seule valeur, vu rouge) ; des leurres placés au hasard (le premier loin de la cible, vu rouge).
  - `tests/m6.fete.test.js` (spec, Tests 3b : « M6 : exactement un téléphone à l'oreille parmi 24 invités, 10 danseurs fixes, place de la cible qui change selon la graine ») : vraie carte, vraie mission, PNJ montés comme `mountLevel` (`invitesDeLaFete`, `optionsDInvite`, `optionsDeCible`), `tests/shot/fakeMixamo.js` ; 24 PNJ, aucun garde (question 1) ; après 30 s d'`update`, exactement un téléphone visible et posé (main à 12 cm au plus de l'oreille), dix PNJ en `DANCE` à chaque image, les 14 autres (la cible comprise, gardée à sa place par `lockState: 'phone'` depuis 3b.5) à moins de 0,3 m de leur place ; sur 20 graines, au moins 6 places de cible distinctes ; tout modèle posé appartient à `modelesDeLaMission(m6)` si D1 est fusionnée, au pool civil de `src/characters.js` sinon ; du poste de M6, un tir visé au milieu du crâne de la cible posée en `bar2` (debout, côté droit vers le tireur) touche la partie `tete`. **Témoin** : la mission de 3b.11 (24 civils au hasard qui dansent 55 % du temps, 2 gardes, cible toujours au canapé : vu rouge sur les trois points).
  - Même fichier, les invités assis se lèvent devant leur place, comme la cible : cible imposée en `bar2` (`placeImposee`), après 2 s d'`update`, l'invité posé en `assis5` (debout [0 ; −1,2]) et celui posé en `assis2` (debout [0 ; 1,2]) mis en fuite par `fuirAutour(npcs, (0 ; 0 ; −20), 20)` (impact au milieu de la piste ; fuite latérale des civils de M6, le long de X) : au bout du fondu (0,25 s), le z de chacun a avancé de son debout à 2 cm près et `position.y` vaut le parquet. **Témoin** : `standUp` omis dans `optionsDInvite` (z inchangé : l'invité se lève dans le canapé, le défaut du lot 2 §3.7, vu rouge).
  - `tests/campaign/main.fete.test.js` (lecture du source) : `mountLevel` monte la fête par `invitesDeLaFete` et `optionsDInvite` quand `m.casting.fete`, sans lancer la boucle des civils (les 23 invités la remplacent) ; il passe `placeImposee` depuis la variable que seul le bloc `import.meta.env.DEV` pose. **Témoin** : le `main.js` de 3b.11 (vu rouge).
  - `tests/campaign/missions.test.js` : `defautsDeForme` accepte `casting.fete` (24 places, somme des modèles égale à 23, `leurres` au plus le nombre du modèle de la cible) et refuse une somme fausse ; la mission inventée cite deux places de fête, rangées dans le groupe `places`. **Témoin** : l'`index.js` de 3b.11 (aucune citation, vu rouge).
  - L'entrée M6 de `tests/maps.postes.test.js` passe sur les 24 places de la carte : apparitions hors obstacles (le point debout des places assises) et lignes de tir des 14 non-danseurs. **Témoin** : le canapé côté baie tourné face à la baie (debout en z = −16,1 : dans l'obstacle de la baie, vu rouge), remis le temps d'une passe.
- [ ] Lancer : rouges.
- [ ] **Implémentation** : `src/maps/m6-fete.js` : les 24 places ci-dessus dans `places` (la place `canape` de 3b.11 disparaît ; `tests/npc.seated.test.js` et `tests/shot/occlusion.test.js` passent sur `assis2`). `m6.js` : `casting: { cibles: [{ …A6 (gangster_man_02, polo sombre : décision 6), routine: { type: 'telephone' }, femme: false }], gardes: { nombre: 0 }, civils: { nombre: 23, …A6 }, fete: { places: ['danse1', …, 'danse10', 'bar1', …, 'bar4', 'dj1', 'dj2', 'baie1', 'baie2', 'assis1', …, 'assis6'], modeles: { gangster_man_02: 8, mafia_woman_02: 8, mafia_woman_03: 7 }, leurres: 2 } }` (les 24 noms écrits en entier ; `civils.nombre` garde le compte des invités pour le contrat et pour D1) ; `fuite: 'laterale'` et aucune sortie encore (la porte arrive en 3b.13 : le jeu reste jouable, la foule fuit vers les côtés comme aujourd'hui) ; fiche (A7) : COMMANDITAIRE, « NE DANSE PAS · TÉLÉPHONE À L'OREILLE · VISAGE INCONNU » (plus de « assis »). Dans `mountLevel`, si `m.casting.fete` : `const { cible, invites } = invitesDeLaFete(lieux.places, { random: Math.random, fete: m.casting.fete, cible: c0, placeImposee: placeCibleDev })` (`c0` : le casting d'A6 de la cible), la cible posée par `optionsDeCible({ ...c0, place: cible }, 0, lieux, commun)` (son `assise`, son `cap`, `telephone`, `lockState: 'phone'`, `standUp`), puis un `new NPC(optionsDInvite(…))` par invité, dans l'ordre des places, rangé avec les civils ; la boucle des civils ne tourne pas. `optionsDInvite` d'une place assise : `assise: place.assise`, `standUp: place.debout`, `immobile: true`, `cap: place.cap` (le pas debout, comme pour la cible : en fuite, l'invité se lève devant le canapé, jamais dedans). Ordre des tirages de `invitesDeLaFete` : la place de la cible (un tirage parmi les 14), le second leurre (un tirage parmi les places libres de l'autre posture), puis le mélange de Fisher-Yates des 21 autres modèles sur les 21 places restantes (20 tirages). `NPC` : `immobile` fait tirer à `_changeState` un état parmi `IDLE`, `SCRATCH`, `TALK` (jamais `WALK`) ; un PNJ `assise` et `immobile` garde le clip `Talk`. `__mission().fete = { placeCible, assise }` en M6, null ailleurs. Si D1 est fusionnée et que `modelesDeLaMission(m6)` ne contient pas les modèles de `casting.fete.modeles`, l'étendre (lecture de `casting.fete.modeles`, test : M6 rend les trois modèles ; témoin : la version de D1, vue rouge).
- [ ] Lancer : verts ; `tests/gfx/npc.dispose.test.js` (10 montages de la fête, 24 PNJ : Δ = 0) vert.
- [ ] **Vérification réelle** : `tete` en M6 sur la cible assise imposée (la partie M6 du scénario ouvre la page à `BASE + '?placeCible=assis2'` : `openChrome(save, requete = '')` de `scripts/verif-mission.mjs:21-60` prend une chaîne de requête facultative, ajoutée à `BASE` aux deux `Page.navigate` (`:51-54`), sans changer les scénarios qui ne la passent pas ; 3d.11 la reprend pour `?renseignements=` ; plus besoin de relancer la mission jusqu'à une place assise) : `BASE_URL=http://localhost:5173/ bash …/verrou.sh chrome "reprise 3b.12 verif" -- node scripts/verif-mission.mjs tete` : vert deux fois de suite. Captures `6` et `lunette6` (`VISER=cible`, `ZOOM=4` puis `ZOOM=6`) en Moyen et en Bas, avec `PARAMS='placeCible=assis2'` puis `PARAMS='placeCible=bar2'` : un seul téléphone dans la salle, la lueur sur la joue, les danseurs sur la piste, le premier leurre dans le même champ que la cible à ×6. `memtest --check` Moyen et Bas (`--menu` de départ), menu identique, seuils et budgets tenus (24 personnages au lieu de 27).
- [ ] Suite complète et build par le verrou : verts.
- [ ] **Commit** : `feat(campagne): la fête à rôles fixes, un seul téléphone parmi 24 invités, deux sosies au polo du commanditaire`

### Tâche 3b.13 : M6, la porte et la fuite dans la foule [M]

**Fichiers :** modifier `src/campaign/missions/m6.js` (`sorties`, `fuiteMessages`, stupeur, `allure.fuite`), `src/campaign/missions/index.js` (en-tête : `allure.fuite`), `tests/campaign/missions.test.js` (`defautsDeForme`) ; `src/npc.js:194-246` (`vitesseFuite` posée depuis `allure.fuite`), `:508-535` (`_move` en fuite : `vitesseFuite ?? speed × 8`) ; `tests/maps.postes.test.js` (entrée M6 : chemins vers la porte), `tests/m6.fete.test.js` (la fuite), `tests/npc.routines.test.js` ; `scripts/verif-mission.mjs` (scénario `m6-porte`).

**Interfaces :**
```js
// consomme : sorties, réaction et atteinte d'une sortie d'A8 (après A5..A9, à revérifier) ; fuirVers (qui passe par
//   flee()), vitesseFuite, ciblesExclues et reactionsAuTirManque (3b.10) ; cheminsLibres (3b.2) ; places de la fête (3b.12)
// produit : champ de mission allure.fuite (m/s) : vitesse de fuite des PNJ de la mission ; sans lui, speed × 8 comme
//   aujourd'hui (src/npc.js:513). Si A8 règle déjà la vitesse de fuite par mission, la valeur va dans son champ et
//   allure.fuite n'est pas créé (correspondance au journal)
// produit (src/npc.js) : npc.vitesseFuite vaut allure.fuite à la construction (null sans elle) ; fuirVers(point, v) la
//   remplace par v quand v est donné
```

- [ ] **Test d'abord** :
  - L'entrée M6 de `tests/maps.postes.test.js` gagne le **chemin droit vers la porte** : pour chacune des 14 places des non-danseurs, le segment de son point debout à l'ancre `porte` est libre d'obstacles élargis de 0,35 m (`cheminsLibres`, **sans aucune exception** : le passage dans la double porte est compris), sans quoi la fuite droite d'A8 et le départ de 3b.14 buteraient. **Témoins**, remis le temps d'une passe : la porte du premier jet de ce plan (1,6 m, centrée en z = −22,6, ancre en (−15,6 ; −22,6)) : les chemins d'`assis4` à `assis6` coupés par le montant (vu rouge) ; une table basse devant le canapé du fond (chemins d'`assis1` à `assis3` coupés, vu rouge).
  - `tests/m6.fete.test.js`, la fuite : cible imposée en `bar1` (la place la plus loin), tir manqué au parquet à 2 m d'elle, passé par le chemin de `resolveBullet` (`reactionsAuTirManque(npcs, impact, m6)`, que `ciblesExclues` empêche de faire fuir la cible puisque M6 a désormais une sortie, puis le point d'entrée de réaction d'A8, dans l'ordre relevé en 3b.1) : la cible reste à sa place (0,3 m près) jusqu'à son instant de réaction (le son, 0,11 s) plus 0,5 s de stupeur, puis court vers la porte (cap vers l'ancre `porte` à 5° près dès sa première image de course) à 2,5 m/s ; échec « Le commanditaire a quitté la fête. » au franchissement, en moins de 12 s (calcul : 11,45 s plus le son). **Témoins** : la fuite latérale de 3b.12 (`fuite: 'laterale'` vers ±X, aucune sortie : jamais à la porte, vu rouge) ; l'exclusion de la révision précédente de ce plan, sur `apresTirManque` seul, remise le temps d'une passe (la cible, à 2 m de l'impact, part dès le coup vers ±X par `reactionsAuTirManque`, avant la réaction d'A8 : vu rouge sur « reste à sa place », et jamais à la porte si A8 ignore un PNJ déjà en fuite).
  - Même fichier, la fuite d'une cible assise : cible imposée en `assis2` (assise, téléphone à l'oreille), même tir manqué à 2 m, même chemin : elle passe par `fuirVers`, donc par `flee()` ; au bout du fondu qui suit sa stupeur (0,25 s), `position.y` vaut le parquet, sa position moins les pas de course (2,5 × dt par image vers la porte, depuis la position d'avant l'image) a avancé de son `standUp` [0 ; 1,2] à 2 cm près, le téléphone est invisible ; puis elle court vers la porte et la franchit (échec) en moins de 4 s après le coup (calcul : 3,2 s, son et stupeur compris). **Témoin** : un `fuirVers` sans `flee()` (cibleFuite et état `FLEE` posés seuls, remis le temps d'une passe : elle glisse assise à 0,2 m du parquet, clip `Talk`, téléphone à l'oreille, vu rouge).
  - `tests/npc.routines.test.js`, complété : un `NPC({ allure: { cibles: 0.7, fuite: 2.5 } })` en fuite avance à 2,5 m/s ; sans `fuite`, à 0,7 × 8 = 5,6 m/s. **Témoin** : `allure.fuite` ignorée (5,6 m/s, vu rouge).
  - `tests/campaign/missions.test.js` : `allure.fuite` facultative, nombre positif ; `fuite: -1` refusé.
- [ ] Lancer : rouges.
- [ ] **Implémentation** : `m6.js` : `sorties: ['porte']` ; `fuiteMessages: { porte: 'Le commanditaire a quitté la fête.' }` ; réaction d'A8 : stupeur 0,5 s ; `allure: { cibles: 0.7, gardes: 0.5, imprevisibles: false, fuite: 2.5 }` (fuite à 2,5 m/s dans la foule, question 4) ; `fuite: 'laterale'` gardée pour les civils (la règle d'A8 ne vaut que pour les cibles qui ont une sortie). Dès que `sorties` est posé, `ciblesExclues(m6)` écarte la cible de la fuite immédiate (tir manqué et `killTarget`, 3b.10) : aucun code de plus ; sa fuite vers la porte passe par `fuirVersLaSortie` d'A8, donc par `fuirVers` et `flee()` (lever devant l'assise, téléphone lâché). Calcul fait pour ce plan (14 places, ligne droite, porte en (−15,6 ; −20,5)) : fuite de 2,6 s (canapés) à 11,5 s (bar) à 2,5 m/s, stupeur de 0,5 s comprise. `NPC` : `this.vitesseFuite = allure?.fuite ?? null` dans le constructeur ; `_move` en fuite prend `this.vitesseFuite ?? this.speed * 8`.
- [ ] Lancer : verts.
- [ ] **Vérification réelle** : scénario neuf `m6-porte` (route `?placeCible=bar1`, la place la plus loin ; tir dans le parquet à 2 m de la cible : échec « Le commanditaire a quitté la fête. » en moins de 12 s d'horloge ; vu rouge sur la mission de 3b.12). `BASE_URL=http://localhost:5173/ bash …/verrou.sh chrome "reprise 3b.13 verif" -- node scripts/verif-mission.mjs m6-porte tete` : verts deux fois de suite.
- [ ] Suite complète et build par le verrou : verts.
- [ ] **Commit** : `feat(campagne): le commanditaire fuit par la porte, à travers la foule`

### Tâche 3b.14 : M6, l'appel de 90 s [M]

**Fichiers :** modifier `src/campaign/missions/m6.js` (`fenetres`, `radio`), `src/campaign/party.js` (`raccrocherEtPartir`), `src/campaign/routines.js` (`allerVers`), `src/npc.js` (méthode `partirVers` ; l'accroche de routine lève d'abord un PNJ qui se lève), `src/shot/tuning.js` (`FETE`), `src/main.js` (la boucle : échéance de la fenêtre vers `signaler` et `raccrocherEtPartir`) ; si A8 n'a d'échéance qu'« échec » ou « pénalité », `src/campaign/window.js` et son test (sorte `evenement`) ; si l'atteinte d'une sortie d'A8 ne compte que les cibles en fuite, le module d'A8 qui la porte et son test ; `tests/campaign/party.test.js`, `tests/m6.fete.test.js`, `tests/campaign/main.fete.test.js`, `tests/campaign/routines.test.js`, `tests/npc.routines.test.js` ; `scripts/verif-mission.mjs` (scénario `m6-appel`).

**Interfaces :**
```js
// consomme : fenetres, radio et signaler(evenement) d'A8 (après A5..A9, à revérifier) ; raccrocher (3b.6) ; places et
//   chemins vers la porte (3b.12, 3b.13)
// produit (src/campaign/routines.js)
export function allerVers({ point, vitesseMS })   // marche droit vers [x, z], puis s'arrête là (etat 'arret') ; point0 null
// produit (src/npc.js)
//   npc.partirVers([x, z], vitesseMS)   lockState remis à null, routine = allerVers(…) : marche droit vers ce point (la porte)
// produit (src/campaign/party.js)
export function raccrocherEtPartir(cibles, porte, vitesseMS)   // l'appel fini : chaque cible vivante qui téléphone encore
                                                               //   raccroche (raccrocher), puis part vers la porte
// produit (src/shot/tuning.js)
export const FETE = { departVitesse: 1.3 }   // marche du commanditaire vers la porte, son appel fini (m/s)
```

- [ ] **Test d'abord** :
  - `tests/campaign/routines.test.js` : `allerVers({ point: [4, 0], vitesseMS: 1.3 })` depuis (0 ; 0) : en 2 s, x = 2,6 ± 0,02, cap π/2, `marche` ; arrivé, `arret` au point. **Témoin** : une marche qui dépasse le point (x > 4 à 4 s, vu rouge).
  - `tests/campaign/party.test.js` : `raccrocherEtPartir` sur deux cibles (l'une au téléphone, l'autre morte) : seule la vivante appelle `raccrocher()` puis `partirVers(porte, 1.3)` (faux PNJ espions). **Témoin** : la cible morte qui part aussi (vu rouge).
  - `tests/m6.fete.test.js`, la fenêtre de 90 s liée à l'appel (décision 8), menée par la fenêtre d'A8 et `raccrocherEtPartir` comme dans la boucle : à 89,9 s, la cible téléphone ; à 90 s, l'événement `raccroche` : écran éteint, elle se lève devant son assise (si elle était assise) et marche vers la porte à 1,3 m/s ; atteinte de la porte : échec « Le commanditaire a quitté la fête. » ; abattue avant la porte : réussite. **Témoin** : sans fenêtre (la mission de 3b.13 : à 120 s, elle téléphone encore, vu rouge).
  - `tests/npc.routines.test.js` : `partirVers` sur le commanditaire assis à `lockState: 'phone'`, après `raccrocher()` : il se lève (au bout du fondu, sa position a avancé de `standUp`) puis marche ; `lockState` vaut null. **Témoin** : un `partirVers` qui laisse `lockState` (il ne bouge pas, vu rouge).
  - `tests/campaign/main.fete.test.js` (lecture du source) : la boucle passe l'échéance `raccroche` à `signaler` et à `raccrocherEtPartir(targets, lieux.sorties.porte, FETE.departVitesse)`. **Témoin** : le `main.js` de 3b.13 (vu rouge).
  - Selon A8 : la sorte `evenement` de `window.js` (une échéance qui émet son événement ; témoin : l'échéance ignorée, vu rouge) ; l'atteinte d'une sortie par une cible qui marche (témoin : seules les cibles en fuite comptées, vu rouge).
- [ ] Lancer : rouges.
- [ ] **Implémentation** : `m6.js` : `fenetres: [{ nom: 'appel', depart: 'debut', dureeS: 90, echeance: { evenement: 'raccroche' } }]` ; `radio: [{ evenement: 'raccroche', texte: "Il raccroche. Il s'en va.", fois: 1 }]` (question 3). Sur `raccroche` : `raccrocherEtPartir(targets, lieux.sorties.porte, FETE.departVitesse)`. `partirVers` : `this.lockState = null ; this.routine = allerVers({ point, vitesseMS }) ; this.routineType = 'depart'`. Dans l'accroche de routine de `NPC.update`, un PNJ qui se lève (`_rising`) avance d'abord par `_rise(dt)`, puis `pas` part de sa position : le départ commence au lever. L'atteinte de la porte compte pour toute cible vivante qui y entre, qu'elle fuie ou qu'elle parte. Calcul fait pour ce plan : départ en marchant de 4,1 s (canapés) à 21,1 s (bar), lever compris à 0,25 s près.
- [ ] Lancer : verts.
- [ ] **Vérification réelle** : scénario neuf `m6-appel` (route `?placeCible=assis2` ; attendre `__aim().horloge >= 90` : `__mission().telephones === 0`, la cible marche vers la porte, « Il raccroche. Il s'en va. » dans le fil, échec à la porte avant 97 s d'horloge ; dure environ 100 s) ; vu rouge sur la mission de 3b.13. `BASE_URL=http://localhost:5173/ bash …/verrou.sh chrome "reprise 3b.14 verif" -- node scripts/verif-mission.mjs m6-appel m6-porte tete` : verts deux fois de suite.
- [ ] Suite complète et build par le verrou : verts.
- [ ] **Commit** : `feat(campagne): l'appel de 90 s, le commanditaire raccroche et s'en va par la porte`

### Tâche 3b.15 : M6, la fête qu'on entend [S]

**Fichiers :** modifier `src/audio.js:277-328` (`startMissionAmbience`, `stopMissionAmbience`), `:346-348` (`audioState`), `src/shot/tuning.js` (`FETE.musique`), `src/main.js:545-546` (`startLevel` : `feteCoupee` remis à faux), `:571`, `:827` (départ de la nappe avec `fete`, au lancement et au retour de REVOIR LE BRIEFING), la boucle (événement `'fuite'` des PNJ), `killTarget` (`:1094-1136`) ; `src/npc.js:391-417` (`flee` pousse `'fuite'` dans `evenements` à son entrée en fuite) ; `src/campaign/missions/index.js` (champ `musique`), `src/campaign/missions/m6.js`, `tests/campaign/missions.test.js` (`defautsDeForme`) ; compléter `tests/audio.test.js` (faux `AudioContext`, `:27-76`), `tests/campaign/main.fete.test.js`, `tests/npc.routines.test.js` ; portée de `tests/campaign/main.fiche.test.js` (`feteCoupee`, `couperLaFete`, contraintes globales).

**Interfaces :**
```js
// produit (src/audio.js)
export function startMissionAmbience({ rain = false, fete = false } = {})   // fete : la basse étouffée de la fête d'en face
export function couperFete()                                               // la foule panique : la musique s'arrête
// audioState() gagne fete: boolean
// produit (src/shot/tuning.js)
//   FETE.musique = { niveau: 0.05, tempoBpm: 118, passeBasHz: 220, coupureS: 0.6 }
// produit : champ de mission musique ('fete' en M6)
// produit (src/npc.js) : flee() pousse 'fuite' dans npc.evenements à la seule image où le PNJ entre en fuite (fuirVers,
//   qui passe par flee(), aussi)
// produit (src/main.js, non exporté) : feteCoupee (faux au lancement, vrai dès la panique ou la mort de la cible) ;
//   couperLaFete() = feteCoupee = true, puis couperFete()
```

- [ ] **Test d'abord** :
  - `tests/campaign/main.fete.test.js`, complété (lecture du source) : `startMissionAmbience` reçoit `fete: currentMission.musique === 'fete' && !feteCoupee` à ses deux appels (lancement et retour de REVOIR LE BRIEFING) ; la boucle appelle `couperLaFete()` pour tout événement `'fuite'` d'un PNJ (quelle qu'en soit la cause : cône, réaction d'A8, tir manqué) ; `killTarget` l'appelle aussi ; `startLevel` remet `feteCoupee` à faux. **Témoins** : le `main.js` de 3b.14 (vu rouge) ; puis, remise le temps d'une passe, une version qui n'appelle `couperFete()` que dans `fleeNearby` et passe `fete: currentMission.musique === 'fete'` sans `feteCoupee` (une panique par la réaction d'A8 laisse la musique, et elle revient après REVOIR LE BRIEFING : vu rouge).
  - `tests/npc.routines.test.js`, complété : `flee()` pousse `'fuite'` une seule fois, même appelé à chaque image ; `fuirVers(point)` d'un PNJ calme le pousse aussi une seule fois (par `flee()`), et rien de plus s'il fuyait déjà ; un PNJ qui ne fuit pas n'en pousse aucun. **Témoin** : aucun événement à la fuite (vu rouge).
  - `tests/m6.fete.test.js`, complété : un tir manqué dans la salle, passé par la réaction d'A8 : au moins un PNJ rend `'fuite'` par `prendreEvenements()` dans les 2 s, et la cible en fait partie. **Témoin** : le `flee()` de 3b.14, qui ne pousse rien (aucun `'fuite'` rendu, vu rouge).
  - `tests/audio.test.js`, describe « la fête de M6 » : `startMissionAmbience({ fete: true })` branche une basse au maître à travers un filtre passe-bas réglé sous 250 Hz, au niveau `FETE.musique.niveau` ; `couperFete()` la baisse en `coupureS` puis débranche ses nœuds (fin du fondu à l'horloge audio) ; `stopMissionAmbience()` la coupe aussi ; une seule fête à la fois ; aucun `Math.random` (compteur sur `Math.random` pendant 10 s d'horloge : 0) ; `audioState().fete` suit. **Témoin** : `startMissionAmbience` d'aujourd'hui ignore `fete` (vu rouge : aucune basse, `audioState().fete` absent).
- [ ] Lancer : rouges.
- [ ] **Implémentation** : un motif de basse à quatre temps (oscillateur sinus à 55 Hz, enveloppe de 0,18 s par temps à `tempoBpm`, plus un sous-rythme à 110 Hz un temps sur deux), relancé par mesure comme `playBar` (`:298-312`), tout entier à travers un `BiquadFilterNode` passe-bas à `passeBasHz` : on l'entend de l'autre côté de la rue, étouffée. `main.js` : `startMissionAmbience({ rain: !!currentMapInfo.rain, fete: currentMission.musique === 'fete' && !feteCoupee })` aux deux appels ; dans la boucle, `for (const npc of npcs) for (const e of npc.prendreEvenements()) { if (e === 'fuite') couperLaFete(); else if (npc.isTarget) signaler(e) }` (la boucle de 3b.8, complétée) ; `couperLaFete()` aussi à la mort de la cible (`killTarget`). `startMissionAmbience` garde sa signature à objet d'options (K6 et P6 y ajoutent les leurs).
- [ ] Lancer : verts ; `tests/audio.test.js` entier vert.
- [ ] **Vérification réelle** : `verif-mission` : dans `m6-porte`, `__son().fete` vrai au départ, faux après la panique ; dans un passage neuf de `m6-porte`, après la panique, pause, REVOIR LE BRIEFING passé, retour : `__son().fete` reste faux. À l'oreille : écoute par Rayan à la recette (noté dans REPRISE.md, réglages `FETE.musique`).
- [ ] Suite complète et build par le verrou : verts.
- [ ] **Commit** : `feat(son): la fête qu'on entend de la verrière, coupée par la panique`

### Tâche 3b.16 : vérification du sous-lot [M]

**Fichiers :** `docs/superpowers/specs/annexes/<date>-memtest-apres-3b.json` et `<date>-memtest-apres-3b-bas.json` ; `docs/superpowers/specs/annexes/README.md` (section « Lot 3 : sous-lot 3b », mode d'emploi de `--menu` et des budgets) ; `tests/gfx/memtest.test.js` (garde des annexes de 3b) ; `docs/superpowers/REPRISE.md` ; la spec du lot 3 (§2 « 3b » : valeurs mesurées dans « Précisions et écarts de l'exécution » ; §4 : décisions 12 à 17 mises à jour si Rayan a répondu autrement) ; le rapport de fin dans le journal.

**Interfaces :** aucune neuve ; tout ce qui précède est consommé tel quel.

- [ ] **Distances** (critère de fin 1), relevées sur les ancres par `tests/maps.postes.test.js` et écrites au README : M1 31,10 m (27,9 à 34,1) ; M2 45,48 m en oblique pour 42 (+8,3 %) ; M6 37,74 m (34,2 à 41,8) ; plongées et lacets.
- [ ] **Lisibilité** (critère 2) en 1080p, mesurée par la sonde sur les nouvelles cartes, au zoom maximum de base (×6) et aux zooms de la spec, en Moyen et en Bas : `BASE_URL=http://localhost:5173/ QUALITE=bas MISSION=1 PARAMS='sonde=1&carte=1&poste=10,14.2,26.1&regard=2,1.2,-1&zoom=6&modele=gangster_man_01' bash …/verrou.sh chrome "reprise 3b.16 sonde" -- node scripts/capture-mission.mjs 3b-lisibilite sonde-libre`, puis `zoom=4` ; M2 `carte=2&poste=0,19.35,22.15&regard=-2,1.2,-19.5&modele=gangster_man_02,gangster_man_02&ecart=1.2` à ×6 ; M6 `carte=6&poste=0,17.6,14.2&regard=0,1.65,-20&modele=gangster_man_02` à ×4 et ×6. Attendu (calcul à l'écran, sans plongée) : M1 ×6 357 px, téléphone à ×4 14,5 px ; M2 ×6 245 px, polo 75 px ; M6 ×4 196 px, téléphone 12,0 px, à ×6 295 px et 18 px. Silhouettes lues sur la sonde (pixels du tampon en Bas, × 4/3 pour l'écran), signes (téléphone de 11 cm, polo de 55 cm) par `pixelsAttendus` (`src/gfx/sonde.js:119-122`). Seuil : silhouette ≥ 80 px et signe ≥ 10 px à l'écran ; la lecture dans le tampon de Bas est donnée à côté (téléphone de M6 à ×4 : 9 px dans le tampon, 13,5 px à ×6). **Auto**, le préréglage d'un premier lancement (Moyen à résolution dynamique, échelle jusqu'à 0,7, `src/gfx/quality.js`, `createResolutionController`), descend sous Bas (0,75) : la lecture à son plancher est donnée à côté, par proportion des mesures de Bas (× 0,7 / 0,75 = × 0,933 : téléphone de M6 à ×4 vers 8,4 px dans le tampon, 12,6 px à ×6) ; écrite au README et dans REPRISE.md (restes connus) comme limite connue : à ×4 en Auto chargé, le téléphone de M6 passe sous 10 px du tampon, il se lit à ×6.
- [ ] **Budgets** (critère 3) : `BASE_URL=http://localhost:5173/ bash …/verrou.sh chrome "reprise 3b.16 memtest" -- node scripts/memtest.mjs --check --qualite=moyen --menu=<date>-memtest-depart-3b.json --annexe=<date>-memtest-apres-3b.json`, puis la même en Bas : cinq seuils tenus (ceux du lot 1, ou du lot 5 s'il est fusionné), trois budgets tenus (`checkBudgets` : **M1 ≤ 650 appels, M2 ≤ 450 appels, M6 ≤ 330 appels**), **M6 ≤ 1,5 M triangles en Moyen et ≤ 1,4 M en Bas** (ou les seuils du lot 5), menu identique à la mesure de départ. Garde neuve dans `tests/gfx/memtest.test.js`, « annexes : mesures versionnées du sous-lot 3b » : `checkMemtest` sans échec en Moyen et en Bas, `checkBudgets(etapes, { qualite }, { M1: BUDGETS_MISSIONS.M1, M2: BUDGETS_MISSIONS.M2, M6: BUDGETS_MISSIONS.M6 })` sans échec (les budgets de 3b seulement, passés en paramètre : ceux que 3c et 3d ajouteront n'ont pas d'étape dans cette annexe, et la garde resterait sinon rouge dès 3c.3), menu identique à l'annexe de départ (`compareMenu`) ; témoin : une copie de l'annexe d'après dont M1 vaut 651 appels sort rouge sur `budget de M1`.
- [ ] **Restes de la relecture de 3b.1** (tâche 3b.1, « Relecture de la tâche »), décidés ici avec l'intégrateur, selon les chantiers fusionnés d'ici là (N2, B16, K13 et P7 ajoutent leurs options et leurs étapes à `scripts/memtest.mjs`) : une option inconnue (« `--menus=…` ») reste ignorée en silence, là où `scripts/poids.mjs` la refuse ; « triangles de M6 » de `checkMemtest` laisserait passer un compteur `null` (`null <= 1.5e6` est vrai). Chacun, s'il est repris, avec son test vu rouge ; sinon, la raison au rapport.
- [ ] **Mémoire** : relances de M6 et arènes PvP Δ = 0 (dans `--check`) ; `retour1`, `retour2`, `retour6` : `__decor()` vaut `{"fond":"87a0b0","horsCarte":[]}`.
- [ ] **Parcours** : tous les scénarios de `scripts/verif-mission.mjs` (anciens et neufs : `m1-appel`, `m2-ruelle`, `m2-enchaine`, `m6-porte`, `m6-appel`), verts deux fois de suite, par le verrou ; `ESSAIS=64 node scripts/verif-mission.mjs difficulte` (M2 à 45 m) une fois, chiffres au README.
- [ ] **Captures refaites**, Moyen et Bas, dossiers `shots/3b-fin/` et `shots/3b-fin-bas/` : `menu` (identique à l'octet à `shots/3b-depart/menu.png`), `1 2 6`, `lunette1 lunette2 lunette6` (`VISER=cible ZOOM=6`), `tir1 tir2 tir6` (`VISER=cible`), `retour1 retour2 retour6`, M1 pendant l'appel (`ATTENDRE="__mission().routines[0].etat === 'appel'"`), et M6 cible imposée : `lunette6` à ×4 et ×6 avec `PARAMS='placeCible=assis2'` (assise, son premier sosie sur le canapé à côté d'elle) et `PARAMS='placeCible=bar2'` (debout, son premier sosie au bar à côté d'elle) ; empreintes au README. **Liste des captures à envoyer à Rayan** dans le rapport (chemins absolus), avec ce qu'il doit juger : nuit lisible en Bas (risque 3) ; signes visibles (téléphone, polos des frères, sacoche de Luc) ; muret et verrière au départ ; la fête ; et **le sosie du commanditaire** (décision 6 de la spec, décision H3 de Rayan, « à revoir sur les captures du bar et de M6 ») : sur les quatre captures de M6 à cible imposée, le commanditaire (`gangster_man_02` au polo sombre, au téléphone) se distingue-t-il de ses sosies, dont les deux leurres au même polo (écart 11) ? Sinon, modèle libre au lot 5 (décision 6 de la spec du lot 5, §11). L'intégrateur envoie les captures, Rayan les valide ; sa réponse sur le sosie va dans REPRISE.md, et l'intégrateur la reporte dans la spec du lot 5. Si le lot 5 (G3, N2) n'est pas encore fusionné, le noter : ses captures seront comparées à celles-ci par `scripts/comparer-captures.mjs`.
- [ ] **Coordination** dans le rapport : pour K14, ce que 3b laisse (section « Coordination » de ce plan : `bilanDeMission()` et `mentionsDuRapport`, la route `?placeCible=` pour la capture de l'affaissement sur le canapé, la baie en `vitre()`) ; pour C17, les coordonnées du poste de M1 et la capture `shots/3b-fin/m1.png`, à comparer après la fusion des scènes (étape 8) ; pour 3c et 3d, le « Contrat livré à 3c et à 3d » tel que le code de la branche le tient (noms réels, signatures, et tout écart au contrat, que l'intégrateur reporte dans `lot3c-plan.md` et `lot3d-plan.md` avant leur départ), les décisions inscrites au §4 (12 à 17 ; 3c et 3d numérotent les leurs à la suite), les tests qui exécutent des fonctions de `main.js` et leur portée à la fin de 3b ; pour le lot 5, la question du sosie (H3).
- [ ] `REPRISE.md` : sous-lot 3b dans « Où on en est » (cartes, briques, mesures), la ligne « 3b en cours sur la branche `lot3-proches` » de « Suite prévue » (posée à la relecture de 3b.1) retirée ; « Lot 2 : réglages à juger en jouant », ligne `difficulte` : M2 à 45 m en plongée de 23,5°, avec les chiffres de la passe de 64 essais ; réglages à juger en jouant (`APPEL`, `SUIVEUR`, `ENCHAINEMENT`, `FETE`, stupeurs de M2 et M6, fuite de M6 à 2,5 m/s, accroupissement de M2, lampes en candelas) ; restes connus (dont la lecture du téléphone de M6 au plancher d'Auto) ; les questions pour Rayan ci-dessous et leur réponse appliquée ; « Comment on travaille » : la route `?placeCible=<place>`, les accroches `__mission().routines`, `telephones`, `mentions`, `fete` et `__son().fete`, les scénarios neufs (`m1-appel`, `m2-ruelle`, `m2-enchaine`, `m6-porte`, `m6-appel`), les variables de `capture-mission.mjs` (`ZOOM`, `VISER=quoi[:n]`, `ATTENDRE`), `memtest --menu` et les budgets de `--check`, le nombre de tests attendu. README des annexes : le mode d'emploi de `--menu` et la règle « le menu se compare à la mesure de départ du sous-lot en cours » ; les budgets de `checkBudgets`. Spec, §2 « 3b » : les valeurs mesurées dans « Précisions et écarts de l'exécution » (distances, lisibilité, budgets, temps de la ruelle et de la porte).
- [ ] Suite complète et build par le verrou : verts ; nombre de tests au journal ; `bash …/verrou.sh tests "reprise 3b.16" -- node scripts/poids.mjs --check` vert s'il est dans `main` (et `--rapport` : taille du démarrage avant et après 3b) ; aucun tiret cadratin neuf (`git diff main -U0 | grep '^+' | grep -c $'\xe2\x80\x94'` vaut 0, lignes ajoutées seulement, comme 3c.15 et 3d.13).
- [ ] **Commit** : `docs: sous-lot 3b vérifié (distances, lisibilité, budgets, mémoire, parcours, captures) et REPRISE.md à jour`

## Critères de fin

Ceux de la spec pour 3b (§2, « Critères de fin 3b »), lus avec la section « Écarts à la spec, validés » : distances, lisibilité, budgets en Moyen, `memtest --check` vert en Moyen et en Bas, captures du menu identiques, captures de M1, M2 et M6 refaites et **validées par Rayan** ; chaque ligne de « Tests 3b » couverte par sa tâche et vue rouge sur son témoin (L'œil… : 3b.7, 3b.9, 3b.11 ; Rayons… : idem ; Aucune apparition… : idem et 3b.12 ; Distance… : idem ; M2 ruelle : 3b.10 ; M6 fête : 3b.12 ; M1 téléphone et garde : 3b.8 ; menu : 3b.1 et 3b.16) ; chaque tâche relue. Puis relecture finale de la branche `lot3-proches` (superpowers:requesting-code-review), **fusion en avance rapide dans `main` par l'intégrateur**, **push par l'intégrateur** ; K14, C17, 3c et 3d prévenus.

Si une autre étape est passée dans `main` entre-temps (ordre de fusion, « Dépendances et ordre »), `main` est d'abord fusionnée dans la branche (jamais au milieu d'une tâche), puis, avant l'avance rapide : suite complète et build par le verrou ; une mesure de départ reprise sur `main` (`memtest --check` Moyen et Bas, `--annexe=<date>-memtest-depart-3b-main*.json`) et la branche comparée à elle (`--menu=` cette annexe : menu identique ; seuils et budgets tenus) ; captures `menu 1 2 6 lunette1 lunette2 lunette6` refaites en Moyen et en Bas, comparées à celles envoyées à Rayan (par `scripts/comparer-captures.mjs` si G3 est fusionnée, à l'œil sinon) ; annexes d'après 3b et README mis à jour ; les captures qui ont changé repartent chez Rayan.

La fusion n'attend pas la validation des captures par Rayan (go du 31 octobre 2026 : l'intégrateur enchaîne). Un refus de Rayan après la fusion ouvre une tâche de reprise sur `main` (branche courte, même forme qu'une tâche de ce plan, captures refaites), notée dans REPRISE.md (« Suite prévue ») ; 3c n'attend pas cette reprise, sauf si elle touche une brique du « Contrat livré à 3c et à 3d ».

## Questions pour Rayan

Tranchées par le go du 31 octobre 2026 (« pour toute question ouverte d'un plan, la recommandation ») : chaque recommandation est **appliquée**, et inscrite comme décision au §4 de la spec dès 3b.1 (décisions 12 à 17, au premier numéro libre ; 3c et 3d numérotent les leurs à la suite : règle commune des contraintes globales). Rayan peut revenir dessus en jouant ou sur les captures : une réponse différente change la tâche indiquée, et la spec (§4) dans le même commit. Seuls les réglages (vitesses, durées, niveaux) restent « à juger en jouant » dans REPRISE.md.

1. **M6, les deux gardes.** Le briefing annonce 24 invités et aucun garde. Reco appliquée (3b.12) : aucun garde, comme le briefing (même règle que la décision 9 pour M3) ; sinon, deux videurs postés, l'un à la porte, l'autre côté baie, loin de la cible.
2. **M2, un tir manqué près des frères.** Reco appliquée (3b.10) : ils s'accroupissent sur place 2,5 s, puis courent vers la ruelle : une seconde chance existe ; sinon, ils courent tout de suite (la réaction d'A8 telle quelle), et un tir manqué perd presque toujours la mission.
3. **M6, l'appel de 90 s n'est annoncé nulle part.** Reco appliquée (3b.14) : aucun minuteur à l'écran ; Anton dit « Il raccroche. Il s'en va. » au raccroché ; sinon, une ligne d'avertissement à 60 s (« Il va raccrocher. »).
4. **M6, la fuite dans la foule.** Reco appliquée (3b.13) : 2,5 m/s vers la porte (de 2,6 à 3,5 s depuis un canapé, stupeur comprise ; 11,5 s depuis le bar) au lieu de 5,6 m/s ; à juger en jouant (`allure.fuite` de `m6.js`).
5. **La main qui tient le téléphone.** Posée à l'oreille droite, elle se trouvait devant le crâne pour un tir venu de la droite et comptait « membre » (×0,6). Reco appliquée (3b.5) : pendant la pose, elle n'est plus une zone touchée, la balle la traverse et touche la tête ; sinon, le tir dans la main compte « membre » et le tir au crâne se vise de face ou de gauche.
6. **M6, les sosies du commanditaire.** Reco appliquée (3b.12) : deux leurres au polo de la cible, le premier à côté d'elle, pour que seul son comportement (le téléphone, ne pas danser) la désigne ; le sosie est jugé par Rayan sur les captures de 3b.16 (H3) ; sinon, aucun leurre au même polo (le commanditaire garde alors le seul polo sombre de la salle).

Hors de ces six questions : la lecture de la décision 10 (sacoche de Luc) est la question de la tâche A9 du plan de 3a, pas une décision de ce plan (aucun numéro du §4). Sa recommandation, la première lecture, est appliquée depuis le 24 novembre 2026 en attendant la réponse de Rayan (`decisions-rayan.md`) : 3b.10 pose la sacoche sur Luc et la fiche la nomme (écart 16) ; 3b.1 relève la lecture que la spec note, et si Rayan choisit la fiche seulement, l'intégrateur retire l'objet de 3b.10 et rend le mécanisme d'accessoire à 3c.8.
