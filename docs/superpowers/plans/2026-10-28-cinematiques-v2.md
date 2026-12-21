# Cinématiques v2 : plus riches, même montage (plan d'exécution)

> Rangé dans le dépôt le 28 octobre 2026. Les autres documents de conception cités par leur seul nom (`feuille-de-route.md`, `kill-cams-design.md`, `poids-design.md`, etc.) sont dans `C:/Users/shark/Sniper-Game-reprise/.superpowers/sdd/2026-10-28-conceptions/` (hors dépôt), comme le journal `.superpowers/sdd/2026-10-07-reprise/progress.md`.

> **Pour les agents :** exécuter tâche par tâche, en TDD (superpowers:test-driven-development), chaque tâche relue (conformité, puis qualité) avant la suivante. Cases `- [ ]` pour le suivi.

**Spec :** `docs/superpowers/specs/2026-10-28-cinematiques-v2-design.md` (elle fait foi : la lire en entier avant toute tâche ; §4 = décisions de Rayan, à relire au début de chaque tâche : une décision tranchée autrement change la tâche). Numéros de ligne de l'instantané `main` 3cd328d : revérifier chaque ligne avant de toucher un fichier. Les tâches faites ont décalé ceux des fichiers qu'elles ont touchés (C2 : `kit.js`, `kit.css`, `MQ/kit.js`, `MQ/kit.css`, `src/briefing/index.js`, `tests/briefing/scenes.test.js` ; C4 : les deux `kit.css` et les maquettes PA, PB, EP, M2, M3, M4, M6, par leurs règles jumelles atténuées, et les deux `kit.js`, par l'onde de l'écoute en effets atténués ; C5 : les deux `kit.css` et les maquettes PA, PB, M3 et EP, par la pluie, les bandes et les rayons passés en `transform` ou sur un conteneur ; C5 bis : les deux `kit.js`, par les courbes de `K.anim` dans le bloc commun `anim`, et les deux `kit.css`, par `k-frappe` à la fin du bloc commun `matières` ; C6 : la maquette PA, par ses ajouts v2 ; C7 : la maquette PB, par ses ajouts v2 de B1 à B13 ; C8 : la maquette PB, par ses ajouts v2 de B14 à B20, et `tests/briefing/attenue.test.js`, par deux familles de sa garde dynamique ; C9 : la maquette EP, par ses ajouts v2, et `tests/briefing/attenue.test.js`, par deux animations de plus dans ses familles ; C10 : la maquette M1, par ses ajouts v2 et son poste au muret côté rue, et `tests/briefing/attenue.test.js`, par une famille de plus ; C11 : la maquette M2, par ses ajouts v2 et les svg superposés au plan et à la coupe, et `tests/briefing/attenue.test.js`, par une famille de plus ; C14 : la maquette M4, par ses ajouts v2 et la caméra de CAM 2 ; C12 : la maquette M3, par ses ajouts v2 de T1 à T5 et son quatrième portique retiré ; C15 : la maquette M6, par ses ajouts v2, et `tests/briefing/attenue.test.js`, par une famille de plus) : y chercher par sélecteur, par nom de test ou par bloc commun (`anim`, `matières`, `atténué`, `gel`).

**But :** chaque cinématique gagne une audace et une couche de détails (lumière, matière, cartes, documents), avec la même durée au ms, les mêmes répliques et les mêmes repères ; rien de payant, aucune image neuve, effets atténués complets, coût mesuré.

**Architecture :** on édite les maquettes `docs/superpowers/maquettes/cinematiques/*.html`, puis `node scripts/port-maquette.mjs` régénère `src/briefing/scenes/*.js`. Le moteur ne change que par des outils communs ajoutés à l'identique dans `src/briefing/kit.js`/`kit.css` et `docs/superpowers/maquettes/cinematiques/kit.js`/`kit.css` (blocs `// ── commun : … ──`). Gardes en tests sous jsdom ; rendu mesuré dans Chrome. **Aucune modification de `src/main.js`** (lot 3 en cours dessus).

## Contraintes globales

- Celles des lots 0 à 2 (plans `2026-10-07-lot0-corrections.md`, `2026-10-07-lot1-socle-technique.md`, `2026-10-09-lot2-le-tir.md`) : témoin rouge pour tout test de comportement (une fonction absente ne compte pas), `e.code` seulement, scènes `src/briefing/scenes/*.js` jamais éditées à la main, commits en français sans trailer ni attribution, auteur `Rayan Madi <madirayan75015@gmail.com>`, **aucun tiret cadratin** (maquettes, textes, specs, commits), effets atténués respectés, rien de payant, voix en bips.
- **Copie de travail** `C:\Users\shark\Sniper-Game-cine`, branche `cine-v2` (créée depuis `main` 3cd328d, `progress.md:107`). Serveurs propres à la copie : jeu `npx vite --port 5186 --strictPort`, maquettes `npx vite docs/superpowers/maquettes/cinematiques --port 5196 --strictPort` (vérifier d'abord que les ports sont libres ; jamais 5173, 5175, 5180, 5193). `BASE_URL=http://localhost:5186/` pour `scripts/shots.mjs`, `BASE_URL=http://localhost:5196/` avec `MAQUETTE=1`.
- **Machine partagée** : `npx vitest run --maxWorkers=2` ; un seul Chrome sans interface à la fois **sur toute la machine** (verrou `C:\Users\shark\Sniper-Game-reprise\.superpowers\sdd\chrome.verrou`, créé avant, retiré après, même en échec ; attendre s'il existe : `feuille-de-route.md` §2.1), jamais de port de débogage fixe (`--remote-debugging-port=0`, port relu dans `DevToolsActivePort`), `--user-data-dir` jetable ; aucune mesure de rendu pendant un memtest, une autre capture ou une partie de Rayan.
- **Captures v1 contre v2** (C6 et suivantes, C17) : les deux versions capturées dans la même séance, comme en C5 ; jamais une capture stockée d'une autre date prise pour référence (une mise à jour de Chrome décale toute l'image d'une fraction de pixel : spec §1, « Gel des captures », relecture de C5).
- Règles de fabrication de la spec §3.3 (transform et opacité seulement, aucun `setInterval`, aucun `element.animate`, aucune SMIL, `K.graine` pour tout tirage neuf, préfixes, `stateClasses`, aucune classe `fc`, aucune image ni son neuf).
- **Fichiers interdits** : `src/main.js`, `src/shot/**`, `src/campaign/**`, `src/maps*`, `package.json` et son verrou ; `MQ/briefing-m5.html` et `MQ/briefing-m5b.html` jusqu'à la fusion du chantier du bar (`m5-bar-design.md:621`). `docs/superpowers/REPRISE.md` touché une seule fois, en C17.
- Après toute retouche d'une maquette : `node scripts/port-maquette.mjs`, puis `tests/scripts/port-maquette.test.js` vert.
- **Budget de la source des maquettes** (spec §3.6) : dépassé à la relecture de C10 (+114,5 ko sur 130 depuis 3cd328d), à trancher par l'intégrateur ou par Rayan avant C11 (relever ce budget, ou ne garder que le poids servi, `scripts/poids.mjs`). En attendant, chaque tâche de C11 à C16 relève l'octet de sa maquette avant et après, fins de ligne en LF (`git show <commit>:<maquette> | tr -d '\r' | wc -c`), et le reporte au §3.6.
- **Faux « M » des scènes** : la copie est en `core.autocrlf=true`, le port écrit les scènes en LF et git les sort en CRLF. Une scène régénérée identique au commit peut donc rester marquée « M » dans `git status` alors que `git diff` est vide (vu à la relecture du socle sur `epilogue.js`, `m3.js` et `prologue-a.js`, après une sortie git, et à la relecture de C10 sur `m2.js` à `m6.js`, après un port). Ce n'est pas une scène périmée, et rien à commiter : si `git diff --quiet -- src/briefing/scenes/` rend 0, `git checkout --` de ces fichiers rend la copie propre. Une ligne `src/briefing/scenes/*.js text eol=lf` dans `.gitattributes` réglerait la cause : à décider en C17.

## Dépendances et copies de travail

| Groupe | Tâches | Où | Peut commencer |
|---|---|---|---|
| **G1, tout de suite** | C0 à C5 bis (socle), puis C6 à C15 (scènes, sauf M5) | `Sniper-Game-cine`, branche `cine-v2` | maintenant : aucune ne touche un fichier du lot 3 (le socle 3a, `2026-10-15-lot3a-socle.md`, ne touche ni maquettes, ni kit, ni `src/briefing/`) |
| G2, après la fusion du bar de M5 dans `main` | C16 (M5 : briefing I et briefing II) | `cine-v2` rebasée sur `main` | quand `m5-bar` est fusionnée ; c'est elle qui possède `briefing-m5.html` et `briefing-m5b.html` |
| G3, vérification contre le lot 3 | dans C17 : libellés « ZÉRO n m » contre le télémètre (tâche A4 du lot 3), poste de M1 (3b), portiques et coupe de M3, frise et cercles de M4 (3c) | `cine-v2` rebasée sur `main` | après la fusion de A4 pour les libellés ; après 3b et 3c pour les dessins. Si C17 arrive avant, ces points restent notés dans `REPRISE.md` et se vérifient à la fusion de 3b et 3c |
| G4 | relecture finale, fusion | `cine-v2` | après C17 |
| **Fusion intermédiaire (intégrateur)** | C0 à C5 bis | `cine-v2`, relue puis fusionnée en avance rapide dans `main` | dès C5 bis relue et `node scripts/poids.mjs --check --avec-enquete` vert (D1 = A, spec §3.9 critère 5) : la kill-cam (K7, K8) et le bar (B14, B15) écrivent ensuite leurs maquettes sous G4 à G6 (dont, depuis la relecture de C5 bis, la courbe nommée à chaque appel de `K.anim` et la jumelle `k-frappe-attenue` de toute frappe) et avec `K.anim` (et ses courbes), `K.graine`, `.k-encre`, `k-frappe` ; E0 du lot 5 étend `poids.mjs`. `REPRISE.md` n'est pas touché à cette fusion (seulement en C17) |

- **Ordre dans G1** : C0, C1 et C2 d'abord (C0 indépendante ; C1 avant toute retouche de maquette) ; C3 avant C5 (mesure v1 avant hygiène) ; C4 avant les scènes ; C5 bis après C5 (audit de design du 24 novembre 2026) et avant la fusion intermédiaire, pour que les kill-cams et le bar héritent de ses outils. Puis C6 à C15 dans l'ordre de la décision D5 (reco : prologue A, prologue B, épilogue, M1, M4, M3, M2, M6 : d'abord la campagne de bout en bout que Rayan revoit en premier).
- **Pistes parallèles possibles** une fois C0 à C5 bis faits (sous-agents distincts, maquettes disjointes, une seule régénération à la fois : le port réécrit les 9 scènes) : piste 1, prologues et épilogue ; piste 2, M1 à M3 ; piste 3, M4 et M6. Les captures et mesures restent en série (un seul Chrome).
- **Fusion intermédiaire, état au 24 novembre 2026** (relecture du socle) : `main` a reçu la fumée E1 du lot 5 (6caa4c8) depuis 3cd328d ; l'avance rapide demande donc d'abord un rebase de `cine-v2` sur `main`, ou `main` fusionnée dans `cine-v2` (feuille-de-route §3). Seul conflit (`git merge-tree --write-tree main cine-v2`) : `docs/superpowers/specs/annexes/README.md`, où les deux branches ajoutent une section à la fin. On garde les deux : « Lot 5 : fumée du livrable Electron (tâche E1) » d'abord (ordre de `main`), puis « Cinématiques v2 : coût de rendu », sous-section « Hygiène de rendu, tâche C5 » comprise. Ensuite, par le verrou des tests : suite complète, `npx vite build`, `node scripts/poids.mjs --check --avec-enquete`. Le lot 3 (`lot3-socle`, « Lot 3 : sonde de lisibilité ») ajoute lui aussi une section à la fin de ce README : même résolution le moment venu.
- **Le lot 3 n'attend rien de ce chantier.** Le lot 4 (kill-cams) peut reprendre les outils communs (`K.anim`, encre, papier) après la fusion.
- **WebP** : un seul propriétaire, **C0** (intégrateur : la tâche K9 du lot 4 est retirée, le lot 5 ne convertit aucune image). `scripts/poids.mjs` : **C0 le crée**, la tâche E0 du lot 5 l'étendra sans changer ses options.

---

### Tâche C0 : poids, WebP des portraits (selon D1)

**Fichiers :** créer `scripts/webp.mjs`, `scripts/poids.mjs`, `tests/scripts/poids.test.js` ; modifier `scripts/port-maquette.mjs` (choix de l'extension), `tests/scripts/port-maquette.test.js` ; remplacer les six `public/briefing/img/portrait-*.png` de 360 × 450 par des `.webp`.
- [ ] `port-maquette.mjs:52` : l'extension servie est `webp` si `public/briefing/img/<nom>.webp` existe, sinon `jpg`, sinon `png` ; les maquettes gardent leurs `img/<nom>.png` (serveur des maquettes). Test (témoin rouge : aujourd'hui `png` pour un nom qui a un `.webp`).
- [ ] `scripts/webp.mjs` : conversion par Chrome sans interface (page temporaire qui dessine le PNG dans un canevas, `toBlob('image/webp', q)`, base64 lu par `--dump-dom`), aucune dépendance neuve. Transparence gardée (vérifiée : un pixel du fond détouré a un alpha de 0). Qualité `q` réglée pour **≤ 350 ko les six** (objectif du lot 4, `kill-cams-design.md` §5), en partant de 0,82.
- [ ] `scripts/poids.mjs [--check] [--avec-enquete]` après `npx vite build` : somme de `public/briefing/img`, des chunks des scènes (et de l'enquête selon D1) dans `dist/assets` ; seuil 1 500 000 octets ; partie pure testée (sommes et seuil sur une liste de fichiers factice ; témoin : un seuil franchi d'un octet rend un échec). **Options et seuil gelés** : la tâche E0 du lot 5 étendra ce script (build en mémoire, JS de démarrage, `scripts/budgets.js`) sans les changer ; la partie pure s'exporte (`export function sommePoids(fichiers, { seuil })`) pour qu'E0 la reprenne.
- [ ] Coordination A7 (lot 3) : avant le commit, regarder si `main` contient déjà la fiche HUD d'A7. Si oui, mettre à jour sa fonction unique de portrait vers `.webp` ; sinon, noter dans `progress.md` qu'A7 devra le faire au rebase (son test d'existence du fichier rougira). **État à la relecture du socle (24 novembre 2026)** : `main` (6caa4c8) n'a pas la fiche d'A7, en cours dans `lot3-socle`, où `src/campaign/portraits.js` déclare encore `'png'` pour six portraits. Au rebase d'A7 sur `main` après la fusion du socle, `FORMATS` de ce fichier passe à `'webp'` pour `gangster-man-01`, `freres-a`, `freres-b`, `mafia-woman-02`, `mafia-henchman` et `mafia-woman-01` ; `passeur-cam` et `seconde-cam` restent en `'jpg'` ; rien d'autre ne change (témoin : « chaque portrait existe dans public/ » de `tests/campaign/fiche.test.js`, rouge au rebase). La note de `progress.md`, hors de cette copie, revient à l'intégrateur.
- [ ] Tests : `scenes.test.js`, `ids.test.js`, `port-maquette.test.js` verts ; scènes régénérées (seuls les chemins d'images changent).
- [ ] Vérification réelle : `npx vite build`, puis `node scripts/poids.mjs --check` (chiffre noté avant et après la conversion) ; captures du jeu `?cine=m2&freeze=5200`, `?cine=m4&freeze=13500` et `?cine=m3&freeze=6500` avant et après, regardées : portraits identiques à l'œil, bords détourés propres.
- [ ] Commit : `perf(cinematiques): portraits en WebP, poids des cinématiques mesuré par un script`

### Tâche C1 : gardes du montage (durées, répliques, chronologie)

**Fichiers :** créer `tests/briefing/montage.test.js`, `tests/briefing/references/repliques-v1.json`, `tests/briefing/references/chronologie-v1.json`.
- [ ] Lecture de `cfg.beats` : la scène est montée comme dans `playCinematic` (style, `#st`, vrai `createKit`), `K.run` intercepté avant `mod.start(K, { search })`. Durée calculée par la formule du séquenceur (`kit.js:198-207`) ; G1 compare au tableau de la spec §1 (**9 cas : m5 exclu** jusqu'à C16, comme l'exception `m5` de G6, parce que le bar réécrit sa maquette ; variantes de l'épilogue comprises) au ms ; puis lecture réelle sous faux minuteurs (ceux de `scenes.test.js:6`) : `onDone` à cette durée ± 16 ms.
- [ ] G2 : `[who, say]` par scène et variante contre `repliques-v1.json`.
- [ ] G3 : lecture complète, `MutationObserver` sur l'attribut `class` des éléments à `id` ; événements `[t, id, ±classe]`, habillage du kit ignoré (ids `k-*`, classes `gl`, `shake`) ; la v2 contient chaque événement de la v1 au même `t`. Les deux références s'écrivent depuis la v1 par `ECRIRE_REFERENCES=1 npx vitest run tests/briefing/montage.test.js` (une seule fois, ici ; ensuite, toute réécriture demande une décision écrite dans la spec).
- [ ] Témoins rouges, vus puis annulés (sans commit) : un `min` modifié dans `MQ/briefing-m1.html` (G1 rouge), une réplique retouchée d'un caractère (G2), un repère de `MQ/briefing-m4.html` décalé de 100 ms (G3).
- [ ] Durée de la suite notée (G3 joue les 10 cas : rester sous 30 s ; sinon pas de 50 ms au lieu de chaque mutation).
- [ ] Commit : `test(cinematiques): durées, répliques et repères de la v1 gardés avant tout enrichissement`

### Tâche C2 : outils communs (atténué des maquettes, `K.anim`, `K.graine`, matières, sonde)

**Fichiers :** modifier `src/briefing/kit.js`, `src/briefing/kit.css`, `src/briefing/index.js`, `docs/superpowers/maquettes/cinematiques/kit.js`, `docs/superpowers/maquettes/cinematiques/kit.css` ; créer `tests/briefing/kit-commun.test.js` ; étendre `tests/briefing/kit.test.js`, `tests/briefing/scenes.test.js`.
- [ ] `?attenue=1` dans les maquettes : `k-reduced` sur `#st`, glitch au tiers, aucun glitch d'ambiance, aucune secousse (recopie de `kit.js:67, 91, 108, 113`) ; règles `kit.css:26-27, 41-42` recopiées dans `MQ/kit.css`.
- [ ] Jeu : `playCinematic` force `reducedMotion` quand `params.attenue === '1'` (`src/briefing/index.js:35, 95`). Test (témoin : aujourd'hui `#st` n'a pas `k-reduced` avec ce paramètre).
- [ ] `K.anim(dessin, duree, { attenue })` et `K.graine(n)` dans un bloc `// ── commun : anim ──` identique dans les deux kits (spec §3.2). Tests : au gel à mi-course `dessin` reçoit 0,5 ± 0,02 (témoin : un tracé en `transition` est entier au gel, `kit.css:149`) ; plus aucun appel après `destroy` ni après « rejouer » ; 0 minuteur à la fin ; en atténué, `dessin(1)` d'emblée (`'fin'`) ou fondu (`'fondu'`) ; `K.graine(7)` rend la suite de `MQ/prologue-a.html:220-221` (témoin : autre graine).
- [ ] Matières dans un bloc `/* ── commun : matières ── */` des deux `kit.css` : `--k-encre`, `--k-papier`, `.k-encre`, `.k-papier` (spec §3.2, point 4) ; aucune règle existante modifiée.
- [ ] G7 (`kit-commun.test.js`) : blocs communs identiques au caractère entre les deux kits (témoin : une copie retouchée seule).
- [ ] Sonde d'images des maquettes : `#k-lbl` affiche la p95 des 120 dernières images (`MQ/kit.js:332`).
- [ ] Essai `.k-vrai` (spec §3.2, point 6) : `kit.css:149` exclut `.k-vrai`, qui est mis en pause au gel. Vérification réelle obligatoire avant de le garder : page de contrôle dans les maquettes (barre qui va de 0 à 100 % en `@keyframes` linéaire de 2 000 ms), `MAQUETTE=1 node scripts/shots.mjs` à 1 000 ms : la barre doit être à 50 % ± 2 %. Sinon, retirer l'essai et le noter dans la spec (tout mouvement long passe alors par `K.anim`). La page de contrôle n'est pas une scène (absente de `SCENES`).
- [ ] Tests existants verts (`kit.test.js`, `scenes.test.js`, `montage.test.js` : les scènes ne changent pas).
- [ ] Vérification réelle : une maquette ouverte avec `?attenue=1` et `?freeze=` (capture), sonde lue dans l'étiquette.
- [ ] Commit : `feat(cinematiques): effets atténués visibles dans les maquettes, dessins au temps exact, encre et papier communs aux deux kits`

### Tâche C3 : mesure du rendu, référence de la v1

**Fichiers :** créer `scripts/cine-perf.mjs`, `docs/superpowers/specs/annexes/2026-10-28-cine-v1.json` ; modifier `docs/superpowers/specs/annexes/README.md` (section « Cinématiques v2 »).
- [ ] `node scripts/cine-perf.mjs <id> [--ralenti=4] [--params=port=libres] [--annexe=<nom>.json]` : Chrome sans interface en temps réel, rendu GPU si disponible (comme `memtest --temps-reel --gpu`), 1280 × 720, `?cine=<id>` sur le serveur de la copie ; ralenti processeur par `Emulation.setCPUThrottlingRate` (même connexion que `RALENTI` de `scripts/verif-mission.mjs`) ; sonde injectée : durées d'image par `requestAnimationFrame` (p50, p95, max) et `document.getAnimations()` en cours, relevé toutes les 250 ms (maximum) ; arrêt à la fin de la cinématique.
- [ ] Partie pure testée (`p95` sur une liste, maximum des animations) ; témoin : une liste où la p95 diffère de la moyenne.
- [ ] Vérification réelle : les 10 cas de la v1, avec et sans `--ralenti=4` ; deux passes pour estimer le bruit ; tableau dans le README des annexes (scène, p50, p95, max, animations au plus).
- [ ] Commit : `feat(mesure): coût de rendu des cinématiques mesuré, référence de la v1`

### Tâche C4 : atténués complets, rendu et textes gardés

**Fichiers :** créer `tests/briefing/attenue.test.js`, `tests/briefing/rendu.test.js`, `tests/briefing/textes-scenes.test.js` ; modifier `src/briefing/kit.css`, `MQ/kit.css`, `MQ/prologue-a.html`, `MQ/prologue-b.html`, `MQ/epilogue.html`, `MQ/briefing-m1.html`, `MQ/briefing-m2.html`, `MQ/briefing-m3.html`, `MQ/briefing-m4.html`, `MQ/briefing-m6.html` ; scènes régénérées.
- [ ] G4 (spec §3.1) : analyse statique du CSS (`css` exporté par chaque scène, plus `kit.css`) ; règle jumelle `.k-reduced` exigée pour chaque animation `infinite`, liste blanche nommée et justifiée. Témoin rouge : `epi-buzz` (`EP:121`), puis la liste du §1 de la spec.
- [ ] Règles jumelles : `epi-buzz` et l'appel de l'épilogue (`EP:121, 143`), avatar « ? » (`PB:98`), épaule `.hh` et `.rig` (`PA:13, 56`, `PB:14, 47`, `EP:16, 108`), pluie à sa pose de repos (`PA:35, 38`, `PB:26, 29`, `M3:30, 32`), clignotements allumés fixes (`M2:143`, `M3:36, 48`, `M4:133`, `EP:23`, et `.rec`, `.photo .cam b`, `.radio .dot` du kit), `.pulse` du kit en anneau fixe, M6 entier (`M6:32-36, 65-67, 74, 80, 135, 156, 164`), flashs des pièces à conviction plafonnés à 0,3 (`MQ/kit.css` et `kit.css`, `.evp`). Dans les deux `kit.css`, chercher ces règles par sélecteur : C2 en a décalé les lignes (en-tête allongé, blocs communs `matières`, `atténué` et `gel` regroupés vers la fin). Une garde dynamique par famille, vue rouge sans la règle, sur le modèle de « prologue B, effets atténués » (`scenes.test.js`, décalé lui aussi par C2).
- [ ] G5 (spec §3.1) : `@keyframes` neufs limités à `transform`, `opacity`, `stroke-dashoffset` ; liste figée de la v1 ; aucun `setInterval` ; `Math.random` par maquette ≤ v1. Témoin : un `@keyframes` neuf sur `top`.
- [ ] G6 (spec §3.1) : aucun U+2014 visible dans les scènes, exception nommée `m5`. Corrections (selon D2) : `M1:29`, `M1:51` en « · », `M4:173` en « · DÉFENSE · », `EP:647` en « N/D » ; si D2 = B, la réplique de `M6:345` en deux lignes (`white-space: pre-line` sur `#trans` de M6), `post` de 250 à 374 ms, `repliques-v1.json` mis à jour pour cette seule ligne par décision écrite dans la spec ; G1 reste vert au ms.
- [ ] Vérification réelle : captures du jeu avec `attenue=1` (prologue B pendant l'appel, épilogue pendant la sonnerie, M6 à la fête, M3 sous la pluie) et sans, regardées ; G1 à G3 verts.
- [ ] Commit : `fix(cinematiques): toutes les animations suivent les effets atténués, plus de tiret cadratin à l'écran, rendu et textes gardés par des tests`

### Tâche C5 : hygiène de rendu (même image, moins de repeints)

**Fichiers :** `src/briefing/kit.css`, `MQ/kit.css` (`.track`), `MQ/prologue-a.html`, `MQ/prologue-b.html`, `MQ/briefing-m3.html` (pluie, `m3-roll`, `m3-sb`), `MQ/epilogue.html` (respiration des rayons, `EP:271`) ; scènes régénérées ; liste figée de G5 raccourcie d'autant.
- [ ] Pluie : même motif sur un calque surdimensionné, déplacé d'une tuile en `transform` au lieu de `background-position` ; `.track` en `translateY` au lieu de `top` (`.st .track` et `@keyframes k-track` des deux `kit.css`, à chercher par sélecteur : C2 en a décalé les lignes) ; `m3-roll` et `m3-sb` de même ; respiration des rayons sur l'opacité d'un conteneur, plus sur le `g` filtré.
- [ ] Tests : G5 voit ces `@keyframes` sortir de la liste figée (témoin : la liste de la v1 les contient) ; G1 à G4 verts.
- [ ] Vérification réelle : captures gelées v1 contre v2 aux mêmes instants (prologue A 6 000, prologue B 4 000, M3 2 000 et 23 000, épilogue 40 000) : identiques à l'octet, ou écart regardé et décrit (constat de C0 : sur la v1, deux captures de m2 ou de m3 au même instant diffèrent déjà, spec §1, « Gel des captures » ; mesurer ce bruit avant de lire un écart v1 contre v2) ; `cine-perf` des quatre scènes, avant contre après, à `--ralenti=4`, ajouté à l'annexe.
- [ ] Commit : `perf(cinematiques): pluie, balayage et rayons animés sans repeindre l'image`

### Tâche C5 bis : courbes, frappe et contrastes du socle (audit de design)

> Ajoutée le 24 novembre 2026, d'après l'audit de design du même jour (`audit-base-design.md`, section 1 « Cinématiques v2 », dans le dossier des conceptions, hors dépôt). CIN-1, CIN-6 et CIN-7 touchent les outils communs : ils passent avant la fusion intermédiaire du socle, pour que les kill-cams (K8) et le bar (B14, B15) en héritent. Les autres points de la section 1 vont aux tâches qu'ils nomment (dernier point ci-dessous).

**Fichiers :** `src/briefing/kit.js` et `MQ/kit.js` (bloc commun `anim`) ; `src/briefing/kit.css` et `MQ/kit.css` (bloc commun `matières`, `.who`, `.fl .k`, et `#briefing-root .k-skip` du jeu) ; `MQ/controle-outils.html` ; `tests/briefing/kit.test.js`, `tests/briefing/kit-commun.test.js`, `tests/briefing/contrastes.test.js` (créé), et à la relecture `tests/briefing/rendu.test.js`, `tests/briefing/attenue.test.js`, `tests/briefing/analyse-scenes.js` ; scènes régénérées ; la spec (§3.2, §3.3, §3.8) et ce plan (C6 à C17).
- [ ] CIN-1 (à corriger) : `K.anim` reçoit une option `{ courbe }` dans le bloc commun `anim` des deux `kit.js` (G7 vert, bloc identique). `'douce'` par défaut : k² (3 − 2k) ; `'sortie'` pour une arrivée : 1 − (1 − k)³ ; `'lineaire'` seulement pour ce qui mesure un temps vrai (REC, durée d'appel, tête de lecture, compte à rebours, chariot d'impression). L'opacité du fondu atténué suit la même courbe. Test : au gel au quart de la durée, `dessin` reçoit 0,156 ± 0,02 avec `'douce'` (témoin rouge : 0,25, l'avancement linéaire d'avant) ; le test de C2 au gel à mi-course reste vert (0,5 est un point fixe de la courbe).
- [ ] Tous les appels de `K.anim` des maquettes passés en revue : ce qui mesure un temps vrai reçoit `'lineaire'` explicitement (sinon un REC ou un compteur mentirait), le reste prend la courbe par défaut ; scènes régénérées par le port, `tests/scripts/port-maquette.test.js` vert ; G1 à G3 verts au ms (les repères ne bougent pas, seule la forme du mouvement change). Spec §3.3 : « chaque dessin de K.anim nomme sa courbe », et la liste des trois courbes.
- [ ] CIN-7 : un `@keyframes k-frappe` dans le bloc commun `matières` des deux `kit.css` (G7). L'état final est le style de base, l'animation est jouée en `backwards`, la rotation est lue dans `--k-rot`. Étapes : 0 %, opacité 0 et échelle 2,4 ; 80 %, opacité 0,95 et échelle 0,97 (le contact, courbe `cubic-bezier(.6,0,.9,.4)`) ; 100 %, échelle 1 (60 ms de retour). En atténué : un fondu de 150 ms, sans changement d'échelle. Le `.stamp` de la v1 ne change pas (invariant, prouvé par un test). Personne ne l'emploie encore dans le socle : test de présence et d'identité dans les deux kits ; la spec §3.3 dit qui l'emploiera (tampons neufs de C6 à C16, DOSSIER CLOS de K8, LEURRE de B15 ; `bar.css` recopie la courbe pour B12).
- [ ] CIN-6, dans un commit à part : `.st .who` et `.st .fl .k` passent de 0,5 à 0,62 (5,7:1) dans les deux `kit.css` ; `#briefing-root .k-skip` passe de 0,35 à 0,6 (7,4:1) dans `src/briefing/kit.css`. Test des valeurs (témoin rouge sur les anciennes). Captures avant et après d'un dossier (M1 : `.who` à l'écoute, `.fl .k` au dossier) et de l'aide PASSER, regardées (`shots/c5bis/`).
- [ ] Spec §3.3, recopiés de l'audit : le code couleur de CIN-2 (rouge `#e04848` : cible, danger, encre du fixeur ; jaune `#f0c040` : camp de Viktor ; jamais de troisième couleur d'accent) et la règle de CIN-6 (toute étiquette neuve tient 4,5:1 au moins sur son fond, qu'elle serve à jouer ou non ; sous 1,3 cqw, `text-shadow: none`). Dans ce plan, les lignes `- [ ]` de la section 1 de l'audit qui nomment C6 à C17 (CIN-2, CIN-3, CIN-4, CIN-5, CIN-6, CIN-8, CIN-9), recopiées telles quelles dans chaque tâche qu'elles nomment, sous un intertitre « Audit de design (24 novembre 2026) » ; seul écart au texte (relecture de C5 bis) : `<title>` y est mis en code, qu'un rendu Markdown qui assainit le HTML retirerait sinon (dans l'audit, toute la ligne était en code). B14 et B15 sont dans le plan du bar (autre copie) : rien ici.
- [ ] Relecture de C5 bis : les deux règles neuves gardées avant la fusion intermédiaire, pour que la kill-cam et le bar écrivent dessous (spec §3.1). G5 : chaque appel de `K.anim` d'une scène écrit `{ courbe: '…' }` en chaîne littérale (`'douce'`, `'sortie'` ou `'lineaire'`), et `K.anim` ne se lit pas hors d'un appel ; le kit garde `'douce'` par défaut, la garde empêche qu'un REC ou un compte à rebours s'y fie en silence. G4 : toute règle qui pose `k-frappe` a sa jumelle `.k-reduced` qui pose `k-frappe-attenue` (pas `animation: none`), aucune règle atténuée ne pose `k-frappe`. Témoins : sources et feuilles d'essai que les gardes laissaient passer, puis M1 retouchée pour l'essai (rouge), remise à l'octet (`tests/briefing/rendu.test.js`, `tests/briefing/attenue.test.js`, lecteur `kAnimSansCourbe` de `tests/briefing/analyse-scenes.js`).
- [ ] Vérification : suite complète et `npx vite build` par le verrou des tests ; memtest vert (verrou Chrome, `BASE_URL=http://localhost:5186/`).
- [ ] Commits, un par point au moins : `docs(plan): …` (cette tâche), `feat(cinematiques): …` (CIN-1, puis CIN-7), `fix(cinematiques): …` (CIN-6, à part), `docs(spec, plan): …` (code couleur, contraste, lignes de l'audit).

### Tâche C6 : prologue A

**Fichiers :** `MQ/prologue-a.html` ; scène régénérée ; `tests/briefing/scenes.test.js` (ou `tests/briefing/prologue-a.test.js`).
- [ ] Spec §3.4 « Prologue A » : ★ la photo sous le pouce (classe `veille`, déclarée dans `stateClasses`) ; horodatage de caméscope (`K.anim` pour le roulement) ; rigoles, lumière de l'écran sur le gant, reflet dans la vitre, feu d'avion ; porte entrebâillée d'A4 ; extinction de tube et rémanence en A5. Tirages par `K.graine` avec des graines neuves (la ville garde la sienne).
- [ ] Tests rouges puis verts : l'écran porte `veille` 1,4 s après APPEL TERMINÉ et avant la fin d'A3 (témoin : jamais aujourd'hui) ; horodatage gelé à 15 000 ms : « 14 03 » (témoin : absent) ; une garde atténuée dynamique pour les rigoles et le tube ; G1 à G7 verts.
- [ ] Vérification réelle : `MAQUETTE=1 node scripts/shots.mjs prologue-a 2000 6000 11500 17000 20300` puis la même chose sur le jeu, et avec `PARAMS=attenue=1` ; v1 contre v2 côte à côte, regardées ; `cine-perf prologue-a --ralenti=4` dans les plafonds (spec §3.6) ; captures envoyées à Rayan.
- [ ] Commit : `feat(cinematiques): prologue A, la photo sous le pouce, la bande du souvenir, la pluie qui coule`

#### Audit de design (24 novembre 2026)

Lignes recopiées telles quelles de l'audit (`audit-base-design.md`, section 1, dans le dossier des conceptions, hors dépôt) : elles se font dans la tâche, avant son commit, et se relisent avec elle.
- [ ] Code couleur tenu. Rouge #e04848 : la cible, le danger et l'encre du fixeur (tampons, croix, fils). Jaune #f0c040 : le camp de Viktor (poste, ligne de tir, distances, radio d'Anton). Tout autre ajout prend l'encre du papier ou l'une des quatre lumières nommées, jamais une troisième couleur d'accent.
- [ ] Toute étiquette neuve tient 4,5:1 au moins sur son fond, qu'elle serve à jouer ou non. Sous 1,3 cqw, elle prend text-shadow: none (comme .stamp, .dtab et les textes SVG du prologue B) : à cette taille, l'aberration de .scene double le trait.
- [ ] Le `<title>` et les commentaires de la maquette perdent leur tiret cadratin (modèle : « Prologue B · L'appel »).

### Tâche C7 : prologue B, le téléphone (B1 à B13)

**Fichiers :** `MQ/prologue-b.html` ; scène régénérée ; tests du prologue B.
- [ ] Spec §3.4 « Prologue B », B1 à B13 : onde écrite et piste par `K.anim` ; ★ silence habité (photo en veille à 22:40, buée sur les respirations) ; lumière qui vibre en B5 ; trace de la voix ; vignette rouge ; canal refermé (classe `cut` au moment où `on` est retirée) ; accolade à l'encre ; raccord écran vers mur dans `#scene`.
- [ ] Tests rouges puis verts : piste gelée à 5 000 ms avec exactement 13 barres allumées (témoin : `transition` de `PB:165`, entière au gel) ; hauteurs des barres 15 à 17 au-dessus de toutes les autres (témoin : tirage au hasard) ; buée visible au gel à 11 500 ms (témoin : absente) ; `scenes.test.js:157-172` toujours verts (8 / 8, ANTON, radio éteinte) ; gardes atténuées (lumière qui vibre gardée et lente, oscilloscope plat).
- [ ] Vérification réelle : captures maquette et jeu à 4 000, 12 500, 16 000, 25 000, 34 500, 37 500, normal et `attenue=1`, regardées ; `cine-perf prologue-b --ralenti=4` ; envoyées à Rayan.
- [ ] Commit : `feat(cinematiques): prologue B, l'onde qui raconte le message, le silence habité, l'écran qui devient la lampe`

#### Audit de design (24 novembre 2026)

Lignes recopiées telles quelles de l'audit (`audit-base-design.md`, section 1, dans le dossier des conceptions, hors dépôt) : elles se font dans la tâche, avant son commit, et se relisent avec elle.
- [ ] Code couleur tenu. Rouge #e04848 : la cible, le danger et l'encre du fixeur (tampons, croix, fils). Jaune #f0c040 : le camp de Viktor (poste, ligne de tir, distances, radio d'Anton). Tout autre ajout prend l'encre du papier ou l'une des quatre lumières nommées, jamais une troisième couleur d'accent.
- [ ] Toute étiquette neuve tient 4,5:1 au moins sur son fond, qu'elle serve à jouer ou non. Sous 1,3 cqw, elle prend text-shadow: none (comme .stamp, .dtab et les textes SVG du prologue B) : à cette taille, l'aberration de .scene double le trait.
- [ ] Le `<title>` et les commentaires de la maquette perdent leur tiret cadratin (modèle : « Prologue B · L'appel »).

### Tâche C8 : prologue B, le mur (B14 à B20)

**Fichiers :** `MQ/prologue-b.html` ; scène régénérée ; tests du prologue B.
- [ ] Spec §3.4, B14 à B20 : poussière dans la lampe et faisceau ; ombre collée au liège ; papier vrai et encre ; fils qui se tendent (`K.anim`) et mur qui encaisse ; deux lumières ; trois points ; ★ tournée du réticule en `@keyframes` de `transform` (même départ, même arrivée, 2,6 s) ; titre (réticule qui se contracte, SNIPER révélé). Selon D4 = B : le coin du dessin de la petite sous le plan.
- [ ] Tests rouges puis verts : réticule gelé à mi-tournée sur le 3e dossier (témoin : diagonale `left`/`top` de `PB:252-255`) ; fils tendus à la fin de B16 et mous au gel juste après leur départ (témoin : tracé droit d'emblée) ; aucun élément neuf ne porte `fc` (compteur toujours « 8 / 8 ») ; G1 à G7.
- [ ] Vérification réelle : captures à 42 000, 47 500, 52 500, 60 500, 64 000, normal et `attenue=1` ; `cine-perf` ; envoyées à Rayan.
- [ ] Commit : `feat(cinematiques): prologue B, la lampe vit, les fils se tendent, le réticule fait la tournée des dossiers`

#### Audit de design (24 novembre 2026)

Lignes recopiées telles quelles de l'audit (`audit-base-design.md`, section 1, dans le dossier des conceptions, hors dépôt) : elles se font dans la tâche, avant son commit, et se relisent avec elle.
- [ ] Code couleur tenu. Rouge #e04848 : la cible, le danger et l'encre du fixeur (tampons, croix, fils). Jaune #f0c040 : le camp de Viktor (poste, ligne de tir, distances, radio d'Anton). Tout autre ajout prend l'encre du papier ou l'une des quatre lumières nommées, jamais une troisième couleur d'accent.
- [ ] Toute étiquette neuve tient 4,5:1 au moins sur son fond, qu'elle serve à jouer ou non. Sous 1,3 cqw, elle prend text-shadow: none (comme .stamp, .dtab et les textes SVG du prologue B) : à cette taille, l'aberration de .scene double le trait.
- [ ] Tournée du réticule : chaque étape suit un arc (point de contrôle décalé de 2 à 4 cqw, pas un segment droit), avec accélération et décélération. Un petit recul avant le départ, un seul dépassement, à l'arrivée finale. Même départ, même arrivée, 2,6 s.
- [ ] Le `<title>` et les commentaires de la maquette perdent leur tiret cadratin (modèle : « Prologue B · L'appel »).

### Tâche C9 : épilogue

**Fichiers :** `MQ/epilogue.html` ; scène régénérée ; tests de l'épilogue.
- [ ] Spec §3.4 « Épilogue » : ★ le signal se tait (`calm1` à `calm3` sur `#st`, déclarées dans `stateClasses`) ; le mur a vécu, fils détendus en courbes ; encre fraîche ; punaises en bokeh ; Ken Burns ; variante libres (ciel qui se réchauffe) et enfermés (chariot d'impression, brume) ; compte à rebours à chiffres qui roulent (`K.anim`) ; « ANTON » qui se dissout ; verre qui attrape le soleil, ombres du matin.
- [ ] Tests rouges puis verts : `#st` porte `calm3` à la fin des deux variantes (témoin : jamais) ; opacité calculée de `.grain` sous `.calm3` < celle de la v1 (témoin : identique) ; « NUMÉRO MASQUÉ » jamais et premier écran d'appel inchangé (`scenes.test.js:46-62`) ; croix sur chaque `.epi .fc` comme avant ; G1 à G7.
- [ ] Vérification réelle : captures maquette et jeu à 2 500, 8 000, 13 000, 19 500, 24 000, 29 000, 34 200, 40 000, 45 500, avec `PARAMS=port=libres` puis `port=enfermes`, et une passe `attenue=1` ; `cine-perf epilogue` dans les deux variantes ; envoyées à Rayan.
- [ ] Commit : `feat(cinematiques): épilogue, le signal se tait jusqu'à la fin la plus nette, un mur qui a vécu`

#### Audit de design (24 novembre 2026)

Lignes recopiées telles quelles de l'audit (`audit-base-design.md`, section 1, dans le dossier des conceptions, hors dépôt) : elles se font dans la tâche, avant son commit, et se relisent avec elle.
- [ ] Code couleur tenu. Rouge #e04848 : la cible, le danger et l'encre du fixeur (tampons, croix, fils). Jaune #f0c040 : le camp de Viktor (poste, ligne de tir, distances, radio d'Anton). Tout autre ajout prend l'encre du papier ou l'une des quatre lumières nommées, jamais une troisième couleur d'accent.
- [ ] Toute étiquette neuve tient 4,5:1 au moins sur son fond, qu'elle serve à jouer ou non. Sous 1,3 cqw, elle prend text-shadow: none (comme .stamp, .dtab et les textes SVG du prologue B) : à cette taille, l'aberration de .scene double le trait.
- [ ] Le `<title>` et les commentaires de la maquette perdent leur tiret cadratin (modèle : « Prologue B · L'appel »).

### Tâche C10 : M1

**Fichiers :** `MQ/briefing-m1.html` (ajouter `stateClasses`) ; scène régénérée ; `tests/briefing/m1.test.js`.
- [ ] Spec §3.4 « M1 » : ★ T7 à T9 calés sur la réplique (ligne de visée, crochets sur le costume, téléphone, itinéraire, passants, cartouche, trappe, note d'honoraires et OFFERT) ; incrustation REC (`K.anim`), cascade, mots soulignés, triangulation, télex ; matières, arrêt sur image, caviardage tracé, réglette, reflet glacé, fils rouges ; plan habillé ; poste au muret côté rue et tracé droit (selon D6) ; titre. Étiquettes selon D3.
- [ ] Tests rouges puis verts : au moins un repère neuf dans chacun des temps 7, 8 et 9 (témoin : 0, `M1:121-123`) ; incrustation gelée à 38 700 ms sur « 22:47:00 » (témoin : absente) ; le plan baisse à 60 % en T8 sauf la punaise, la visée et le poste ; G1 à G7 (G3 : aucun repère existant décalé).
- [ ] Vérification réelle : captures à 2 500, 7 500, 12 000, 17 500, 22 500, 27 000, 32 000, 36 500, 40 000, normal et `attenue=1` ; `cine-perf m1` ; envoyées à Rayan.
- [ ] Commit : `feat(cinematiques): M1, le plan parle pendant la consigne, l'écoute et le dossier prennent matière`

#### Audit de design (24 novembre 2026)

Lignes recopiées telles quelles de l'audit (`audit-base-design.md`, section 1, dans le dossier des conceptions, hors dépôt) : elles se font dans la tâche, avant son commit, et se relisent avec elle.
- [ ] Code couleur tenu. Rouge #e04848 : la cible, le danger et l'encre du fixeur (tampons, croix, fils). Jaune #f0c040 : le camp de Viktor (poste, ligne de tir, distances, radio d'Anton). Tout autre ajout prend l'encre du papier ou l'une des quatre lumières nommées, jamais une troisième couleur d'accent.
- [ ] Un seul « 31 m » sur le plan. Soit l'encadré de T7 reprend #dist, déplacé par transform sur la ligne de visée. Soit #dist s'éteint au repère où l'encadré paraît : c'est un repère ajouté, G3 reste vert et aucun repère de la v1 ne bouge. Test : au gel à 27 000 ms, un seul nœud visible porte le texte « 31 m » (témoin rouge : #dist et l'encadré visibles tous les deux).
- [ ] Pendant la frappe de la réplique du téléphone (T2), seuls l'onde, la cascade sous elle et le soulignement des mots-clés bougent. Le télex et la triangulation s'écrivent pendant T1 (muet) ou après la réplique, puis restent fixes.
- [ ] Le bokeh du carton-titre ne reprend que des lumières vraies du marché : positions des lampadaires et de la guirlande dessinés en T6, même graine. Jamais de disques semés pour l'ambiance. S'il ne se lit pas comme le marché sur la capture à 40 000 ms, on le retire.
- [ ] Toute étiquette neuve tient 4,5:1 au moins sur son fond, qu'elle serve à jouer ou non. Sous 1,3 cqw, elle prend text-shadow: none (comme .stamp, .dtab et les textes SVG du prologue B) : à cette taille, l'aberration de .scene double le trait.
- [ ] Le `<title>` et les commentaires de la maquette perdent leur tiret cadratin (modèle : « Prologue B · L'appel »).

### Tâche C11 : M2

**Fichiers :** `MQ/briefing-m2.html` (ajouter `stateClasses`) ; scène régénérée ; `tests/briefing/m2.test.js`.
- [x] Spec §3.4 « M2 » : ★ un seul visage (surimpression de l'autre frère à 30 % pendant 600 ms) et échantillons de polo ; acier, carrelage ; fibres, néon, laser de caisse ; lumière de la vitrine et néon BOUCHERIE ; balle fantôme ; paire qui glisse et revient ; anneau de 2 s ; auréole du verre ; fermeture.
- [x] Tests rouges puis verts : surimpression présente au gel à 7 700 ms et absente à 8 500 ms (témoin : absente) ; en atténué, aucune surimpression et anneau plein ; la paire revenue à sa place avant le temps 7 (positions au gel à 25 400 ms égales à celles de la v1) ; G1 à G7.
- [x] Vérification réelle : captures à 1 000, 4 000, 8 000, 13 000, 19 000, 24 000, 28 000, 31 500, 35 000, normal et `attenue=1` ; `cine-perf m2` ; envoyées à Rayan.
- [x] Commit : `feat(cinematiques): M2, un seul visage pour deux frères, la vitrine éclaire la place`

#### Audit de design (24 novembre 2026)

Lignes recopiées telles quelles de l'audit (`audit-base-design.md`, section 1, dans le dossier des conceptions, hors dépôt) : elles se font dans la tâche, avant son commit, et se relisent avec elle.
- [x] Code couleur tenu. Rouge #e04848 : la cible, le danger et l'encre du fixeur (tampons, croix, fils). Jaune #f0c040 : le camp de Viktor (poste, ligne de tir, distances, radio d'Anton). Tout autre ajout prend l'encre du papier ou l'une des quatre lumières nommées, jamais une troisième couleur d'accent.
- [x] Toute étiquette neuve tient 4,5:1 au moins sur son fond, qu'elle serve à jouer ou non. Sous 1,3 cqw, elle prend text-shadow: none (comme .stamp, .dtab et les textes SVG du prologue B) : à cette taille, l'aberration de .scene double le trait.
- [x] Le `<title>` et les commentaires de la maquette perdent leur tiret cadratin (modèle : « Prologue B · L'appel »).

### Tâche C12 : M3, le panorama (T1 à T5)

**Fichiers :** `MQ/briefing-m3.html` ; scène régénérée ; `tests/briefing/m3.test.js`.
- [ ] Spec §3.4 « M3 », T1 à T5 : parallaxe en trois plans (plan du milieu aux facteurs actuels) ; troisième pluie ; gouttes sur l'objectif ; Kalina ; projecteur au sodium fixe ; quai mouillé ; ronds de pluie (graine `M3:607`) ; trois portiques (selon D6) ; caméras A et B (gouttes, macroblocs, parasites, points de flux, cadran, traits tracés, « 0 ERREUR » entouré).
- [ ] Tests rouges puis verts : FRET et 2 CIBLES gardent leur position au gel à 4 000 ms (égale à la v1 à 0,1 cqw près) ; trois portiques au panorama (témoin : quatre, `M3:624`) ; en atténué, un seul facteur de poussée pour les trois plans ; G1 à G7.
- [ ] Vérification réelle : captures à 500, 2 000, 4 000, 7 000, 12 000, 17 500, normal et `attenue=1` ; `cine-perf m3` (scène la plus chargée : surveiller le plafond de 40 animations) ; envoyées à Rayan.
- [ ] Commit : `feat(cinematiques): M3, le port en trois plans sous trois pluies, la Kalina à quai`

#### Audit de design (24 novembre 2026)

Lignes recopiées telles quelles de l'audit (`audit-base-design.md`, section 1, dans le dossier des conceptions, hors dépôt) : elles se font dans la tâche, avant son commit, et se relisent avec elle.
- [ ] Code couleur tenu. Rouge #e04848 : la cible, le danger et l'encre du fixeur (tampons, croix, fils). Jaune #f0c040 : le camp de Viktor (poste, ligne de tir, distances, radio d'Anton). Tout autre ajout prend l'encre du papier ou l'une des quatre lumières nommées, jamais une troisième couleur d'accent.
- [ ] Toute étiquette neuve tient 4,5:1 au moins sur son fond, qu'elle serve à jouer ou non. Sous 1,3 cqw, elle prend text-shadow: none (comme .stamp, .dtab et les textes SVG du prologue B) : à cette taille, l'aberration de .scene double le trait.
- [ ] Le `<title>` et les commentaires de la maquette perdent leur tiret cadratin (modèle : « Prologue B · L'appel »).

### Tâche C13 : M3, le duo, le conteneur, la grue (T6 à T10)

**Fichiers :** `MQ/briefing-m3.html` ; scène régénérée ; `tests/briefing/m3.test.js`.
- [ ] Spec §3.4, T6 à T10 : onde du coup de feu (0,45 s) et téléphone de Mira ; ★ caméra thermique aux 14 taches ; listing réel et barré ondulé ; coupe à l'échelle à 15° avec arc et « ZÉRO 155 m » ; navette sur le plan ; cadenas, 14 traits, pluie qui redouble ; reflet du titre, feux des grues.
- [ ] Tests rouges puis verts : 14 taches allumées au gel à 29 400 ms, aucune à 28 100 ms (témoin : absentes) ; front de l'onde chez Mira 450 ± 20 ms après TIR 1 ; pente de la visée de la coupe 15 ± 1° (témoin : 38°, `M3:582`) ; G1 à G7.
- [ ] Vérification réelle : captures à 23 500, 26 500, 29 500, 34 000, 38 500, 43 000, normal et `attenue=1` ; `cine-perf m3` ; envoyées à Rayan.
- [ ] Rendu, d'après la relecture de C12 (spec §3.4, M3, « Mesuré ») : M3 est au plafond de la lecture A de D8 (47 animations en cours au plan du port, le maximum de la v1), sans marge pour T6 à T10. `cine-perf m3 --ralenti=4` sur une machine calme, v1 et v2 alternées, avant et après T6 à T10 ; si la p95 de la v2 passe 22 ms sur deux passes (vu en C12 sous une carte graphique occupée : 22,2 et 27,7 ms, contre 17,1 pour la v1), réduire d'abord la tuile de `m3-rainC` (2,15 fois l'aire de l'image) ou le nombre de ronds, mesure alternée à l'appui ; aucun ajout de T6 à T10 ne porte le maximum au-delà de 47.
- [ ] Commit : `feat(cinematiques): M3, quatorze taches de chaleur dans le conteneur, l'onde du premier tir, la coupe à l'échelle`

#### Audit de design (24 novembre 2026)

Lignes recopiées telles quelles de l'audit (`audit-base-design.md`, section 1, dans le dossier des conceptions, hors dépôt) : elles se font dans la tâche, avant son commit, et se relisent avec elle.
- [ ] Code couleur tenu. Rouge #e04848 : la cible, le danger et l'encre du fixeur (tampons, croix, fils). Jaune #f0c040 : le camp de Viktor (poste, ligne de tir, distances, radio d'Anton). Tout autre ajout prend l'encre du papier ou l'une des quatre lumières nommées, jamais une troisième couleur d'accent.
- [ ] Toute étiquette neuve tient 4,5:1 au moins sur son fond, qu'elle serve à jouer ou non. Sous 1,3 cqw, elle prend text-shadow: none (comme .stamp, .dtab et les textes SVG du prologue B) : à cette taille, l'aberration de .scene double le trait.
- [ ] Le `<title>` et les commentaires de la maquette perdent leur tiret cadratin (modèle : « Prologue B · L'appel »).

### Tâche C14 : M4 (430 m)

**Fichiers :** `MQ/briefing-m4.html` ; scène régénérée ; `tests/briefing/m4.test.js`.
- [ ] Spec §3.4 « M4 » : ★ frise des 6 s et fuites vers les abris ; nuancier d'identification ; carte de tir (cercles tracés par `K.anim` au passage du compteur), « ZÉRO 430 m », coupe à 5° ; itinéraires, parallaxe du travelling, horloge ; CAM 2 vivante, post-it, encre, billets, douille ; désaveu qui éteint la lampe. Toutes les valeurs à 430 m (décision de Rayan, `progress.md:106`).
- [ ] Tests rouges puis verts : frise (spec §3.8) ; cercle de 430 m tracé au gel à 26 000 ms et pas à 24 800 ms (le compteur franchit 430 à 4 000 ms du temps, qui commence à 21 900 ms) ; nuancier : trois pastilles aux couleurs bleu nuit, noir, blanc au gel à 16 000 ms (témoin : absentes) ; G1 à G7.
- [ ] Vérification réelle : captures à 3 000, 10 500, 15 500, 20 500, 25 000, 29 500, 33 500, 37 500, normal et `attenue=1` ; `cine-perf m4` ; envoyées à Rayan.
- [ ] Commit : `feat(cinematiques): M4, trois tirs en six secondes dessinés pour de vrai, les officiers reconnaissables à leur tenue`

#### Audit de design (24 novembre 2026)

Lignes recopiées telles quelles de l'audit (`audit-base-design.md`, section 1, dans le dossier des conceptions, hors dépôt) : elles se font dans la tâche, avant son commit, et se relisent avec elle.
- [ ] Code couleur tenu. Rouge #e04848 : la cible, le danger et l'encre du fixeur (tampons, croix, fils). Jaune #f0c040 : le camp de Viktor (poste, ligne de tir, distances, radio d'Anton). Tout autre ajout prend l'encre du papier ou l'une des quatre lumières nommées, jamais une troisième couleur d'accent.
- [ ] Les fuites vers les abris partent après l'igloo de la frise (2 750 ms du temps « trois tirs »), jamais pendant les pastilles 1, 2 et 3 : la frise d'abord, la carte ensuite.
- [ ] Toute étiquette neuve tient 4,5:1 au moins sur son fond, qu'elle serve à jouer ou non. Sous 1,3 cqw, elle prend text-shadow: none (comme .stamp, .dtab et les textes SVG du prologue B) : à cette taille, l'aberration de .scene double le trait.
- [ ] Le `<title>` et les commentaires de la maquette perdent leur tiret cadratin (modèle : « Prologue B · L'appel »).

### Tâche LINE : le jeu s'appelle LINE

Décision de Rayan du 3 décembre 2026 (« le jeu ne se nommera plus Sniper Mais Line genre ligne de visé mais en meme temps ligne de non retour », confirmée le même jour), portée dans les cinématiques selon le §3.4 de la conception LINE (`Motion-Design/sniper-trailer/docs/2026-11-26-line-design.md`, hors dépôt). Tâche insérée après C14 ; hors de son champ : `index.html`, Electron, `package.json`, README.

**Fichiers :** `MQ/prologue-b.html`, `MQ/prologue.html` (référence jamais convertie) ; scènes régénérées ; `tests/briefing/prologue-b.test.js`, `tests/briefing/titre-line.test.js` (neuf), `tests/briefing/scenes.test.js`, `tests/briefing/references/repliques-v1.json` ; spec §0, §3.4, §3.6, §3.8, §3.9 et §4.
- [x] Spec : la décision de Rayan au §4 (point 9, ses D1 à D4 distinctes de celles de la spec), l'exception au §0 (invariant 2), le critère 1 du §3.9, « Fait en LINE » au §3.4 (prologue B), la ligne de tests au §3.8, le budget de source au §3.6.
- [x] Carton-titre (B20) : `.t2` de SNIPER à LINE dans `prologue-b.html` et `prologue.html` ; espacement revu pour quatre lettres (6,4 cqw, 0,8 em rendu à gauche : 30,7 cqw, la largeur du trait). Il reste le temps fort du prologue, en trois mouvements et un seul style (demande de Rayan du 3 décembre 2026, plus de motion design) : entrée, LINE s'ouvre depuis le réticule, L et E d'abord, I et N dans leur sillage, en arc, sans qu'aucune lettre ne repasse sur une autre ; tenue, le carton pousse de 1 à 1,03 (`'douce'`) ; sortie, la ligne file des bouts du trait jusqu'aux bords quand le noir part (`'sortie'`). Atténué : fondu seul, sans poussée, ligne en fondu aux bords. `prologue.html` ne reçoit que le mot et l'espacement.
- [x] Réplique d'Anton (B8) : `label: 'la ligne'`, `say: 'Ils ont franchi la ligne.'`, même durée ; `pre` de 400 à 524 ms, `post` à 450 ms : radio ouverte à 400 ms et voix tue à 2 424 ms comme dans la v1 (`post` à 574 ms décalerait la fin de la voix, G3 rouge) ; la vignette rouge part sur « ligne » ; ses commentaires suivent.
- [x] Scènes régénérées par `node scripts/port-maquette.mjs`, jamais éditées à la main. Garde des répliques de la v1 (`repliques-v1.json`, liste de `scenes.test.js`) retouchée par décision écrite (D4 de la conception LINE), citée dans le commit. Constantes `BORNES` de `prologue-b.test.js` renommées (`LA_LIGNE`).
- [x] Autres SNIPER à l'écran : `titre-line.test.js` lit toutes les maquettes à travers le convertisseur (dont `prologue.html`) ; aucun nom du jeu ailleurs ; le métier reste (« Alors trouvez-moi ce sniper. CE SOIR. », M6), gardé au texte près.
- [x] Tests rouges puis verts (spec §3.8) : la scène de 2d060d1 (10 rouges dans `prologue-b.test.js`, plus G2 et `scenes.test.js`) ; `post` à 574 ms (G3) ; le mot seul sur l'entrée de C8 (6 rouges) ; la première entrée de LINE, aux lettres croisées ; 14 retouches de la scène générée, chacune rouge ; les deux cartons d'avant LINE et le titre lettre par lettre de 2d060d1 pour la garde du nom ; G1 à G7.
- [x] Vérification réelle : captures au temps virtuel (`shots/line/`, non versionné), v1 (2d060d1) et v2 aux mêmes instants, B8 à 25 508 et 26 108 ms, B20 de 63 490 à 64 640 ms, v2 en `attenue=1` ; planche `planche-v1-v2.png`, bandes `bande-B20.png`, `bande-B20-v1.png`, `bande-B20-attenue.png` ; regardées (un écart corrigé : les lettres qui se croisaient) ; `cine-perf prologue-b --ralenti=4`, une passe v1 et une passe v2, dans les plafonds ; envoyées à Rayan.
- [x] Commit : `feat(cinematiques): LINE, le carton-titre du prologue et la réplique d'Anton (« Ils ont franchi la ligne. », décision D4 de la conception LINE)`
- [x] Relecture de LINE : la ligne arrivée dépasse vraiment les deux bords, géométrie gardée dans `prologue-b.test.js` (témoins : carton aligné à gauche, trait de 20 cqw, trait décalé par une marge, verts sur le test d'avant, rouges sur le neuf) ; l'écart de pause de B8 et le budget de source renvoyés à C17.

### Tâche C15 : M6

**Fichiers :** `MQ/briefing-m6.html` ; scène régénérée ; `tests/briefing/m6.test.js`.
- [x] Spec §3.4 « M6 » : ★ trou noir vivant ; deux voix (si D2 = B, fait en C4) et durée d'appel ; onglets barrés et fils ; recherche faciale ; télex NÉANT ; dorure, liste des invités ; salle vivante ; réticule qui cherche sans verrouiller ; pictogramme de téléphone ; porte ENTRÉE ; chaîne du traçage.
- [x] Tests rouges puis verts : le réticule ne porte jamais `lock` et visite 7 non-danseurs distincts (graine fixe ; témoin : absent) ; « NUMÉRO MASQUÉ » toujours dans l'écoute (`scenes.test.js:38-43`) ; 24 lignes noircies au gel à la fin du compteur ; grains figés en atténué ; G1 à G7.
- [x] Vérification réelle : captures à 3 000, 7 000, 13 500, 17 500, 22 500, 27 500, 32 000, 36 500, 40 000, 43 500, normal et `attenue=1` ; `cine-perf m6` ; envoyées à Rayan.
- [x] Commit : `feat(cinematiques): M6, le trou noir avale la lumière, le réticule cherche sans trouver`

#### Audit de design (24 novembre 2026)

Lignes recopiées telles quelles de l'audit (`audit-base-design.md`, section 1, dans le dossier des conceptions, hors dépôt) : elles se font dans la tâche, avant son commit, et se relisent avec elle.
- [x] Code couleur tenu. Rouge #e04848 : la cible, le danger et l'encre du fixeur (tampons, croix, fils). Jaune #f0c040 : le camp de Viktor (poste, ligne de tir, distances, radio d'Anton). Tout autre ajout prend l'encre du papier ou l'une des quatre lumières nommées, jamais une troisième couleur d'accent.
- [x] Toute étiquette neuve tient 4,5:1 au moins sur son fond, qu'elle serve à jouer ou non. Sous 1,3 cqw, elle prend text-shadow: none (comme .stamp, .dtab et les textes SVG du prologue B) : à cette taille, l'aberration de .scene double le trait.
- [x] Réticule qui cherche : sauts en arc, décélération à chaque non-danseur (K.anim, courbe 'sortie'), sans dépassement : il cherche, il ne verrouille pas.
- [x] Le `<title>` et les commentaires de la maquette perdent leur tiret cadratin (modèle : « Prologue B · L'appel »).

### Tâche C16 : M5, briefing I et briefing II (après la fusion du bar)

**Fichiers :** `MQ/briefing-m5.html`, `MQ/briefing-m5b.html` (tels que le bar les a livrés) ; scènes régénérées ; `tests/briefing/m5.test.js` ; références G1 et G2 de `m5` et `m5b` (écrites depuis la version fusionnée du bar, pas depuis la v1 : le bar a changé le texte).
- [ ] Rebaser `cine-v2` sur `main` ; relire `m5-bar-design.md` §4 et ce que le bar a réellement livré ; écrire les références G1 à G3 de `m5` et `m5b` (toutes variantes de `params`) **avant** toute retouche.
- [ ] Spec §3.4 « M5 » : cascade du scanner, code-barres sous les vendus (sans toucher `.sold` ni `#soldn`), ★ fragment de photo brûlée avec la casquette, poussière derrière la voiture 3, feux stop, traçante, fuites de lumière. Retirer l'exception `m5` de G6, et vider l'attente de m5 de G4 (`EN_ATTENTE`, `tests/briefing/attenue.test.js`) : chaque animation répétée de m5 a sa jumelle (dont `m5-sm`, environ 4 Hz, au-delà de 3 flashs par seconde), que le bar l'ait posée en B14 ou non.
- [ ] Tests rouges puis verts : `scenes.test.js:200-227` (12 silhouettes, `#soldn`) toujours vert ; fragment de photo présent au gel au tampon (témoin : absent) ; braises figées en atténué ; G1 à G7 sur `m5` et `m5b`.
- [ ] Vérification réelle : captures des deux scènes aux instants clés, `m5b` avec au moins deux jeux de renseignements (tout appris, rien appris), normal et `attenue=1` ; `cine-perf` ; envoyées à Rayan.
- [ ] Commit : `feat(cinematiques): M5, la casquette dans une photo brûlée, le convoi qui freine et la poussière du couchant`

### Tâche C17 : vérification finale

**Fichiers :** `docs/superpowers/REPRISE.md`, `docs/superpowers/specs/annexes/README.md`, l'annexe `2026-10-28-cine-v2.json` ; la spec du chantier rangée dans `docs/superpowers/specs/2026-10-28-cinematiques-v2-design.md` et ce plan dans `docs/superpowers/plans/`.
- [x] (C17 : 4 101 tests verts et 9 ignorés, build sans erreur, 773 491 o) `npx vitest run --maxWorkers=2` vert ; `npx vite build` ; `node scripts/poids.mjs --check --avec-enquete` vert (D1 = A, spec §3.9 critère 5 ; `--check` seul si D1 = B).
- [x] `cine-perf` des 10 cas à `--ralenti=4`, deux passes : chaque scène sous les plafonds de la spec §3.6 (p95 ≤ 22 ms et ≤ 1,15 × la v1, ≤ 40 animations) ; tableau v1 contre v2 dans le README des annexes.
- [ ] Captures de déterminisme, **partiel** (C17, 21 décembre 2026 : gel étendu aux pseudo-éléments, commit 08536d3 ; sept cas sur onze identiques à l'octet, les quatre autres sur quelques pixels, spec §1, « Gel des captures », « Fait en C17 » ; case rouverte à la relecture finale : le critère 6 du §3.9 n'est pas tenu, m3 à 23 000 ms à diagnostiquer à part) : deux captures du même instant de chaque scène identiques à l'octet (constat de C0 : sur la v1, m2 et m3 ne l'étaient pas, spec §1, « Gel des captures »). Pour m3, étendre d'abord le gel aux pseudo-éléments, où tourne sa pluie (`.st.k-frozen *::before, .st.k-frozen *::after`, même déclaration, dans le bloc commun `gel` des deux `kit.css` : constat et piste de C5) ; m2 reste à diagnostiquer.
- [x] Vérifications contre le lot 3 (groupe G3 des dépendances), selon ce qui est fusionné (C17 : 3b fait, `tests/briefing/zero-telemetre.test.js` et `postes-lot3.test.js`, spec §3.4, M1 ; 3c non commencé, noté dans `REPRISE.md`, « Cinématiques v2 : à revérifier à la fusion de 3c ») : « ZÉRO n m » égal au texte du télémètre ; poste de M1 contre la carte de 3b ; portiques et coupe de M3, frise et cercles de M4 contre 3c. Ce qui n'est pas encore fusionné est noté dans `REPRISE.md` (« à revérifier à la fusion de 3b et 3c »).
- [ ] Planche de toutes les captures v1 contre v2 envoyée à Rayan (C17 : faite, `shots/c17/planche-v1-v2-1.png` à `-4.png`, non versionnées, M5 en v1 des deux côtés ; points à juger dans `REPRISE.md`, « Cinématiques v2 : à dire à Rayan » ; l'envoi revient à l'intégrateur) (SendUserFile), avec les points qu'il doit juger. Parmi eux, de LINE (relecture) : en B8, le silence entre l'ouverture de la radio et le premier signe de « Ils ont franchi la ligne. » dure 124 ms de plus que dans la v1 (`pre` de 524 ms, pour garder la durée, la radio ouverte à 400 ms et la voix tue à 2 424 ms ; spec §3.4, « Fait en LINE »), s'il ne l'a pas déjà validé.
- [x] Budget de la source des maquettes (C17 : +235,7 ko ; recommandation appliquée, garder la v2 et ne garder que le poids servi, à confirmer par Rayan, spec §3.6, « Relevé en C17 ») (spec §3.6, relecture de C14) : +152,1 ko depuis 3cd328d à C14 (+156,5 ko après LINE), pour +130 ko prévus. S'il n'est pas tranché d'ici là (contraintes globales), le trancher ici ou le soumettre à Rayan avec la planche, puis reporter la décision et le total à jour au §3.6.
- [ ] En-tête des scènes générées (C17 partiel : laissé pour après C16, comme cette case le demande ; noté dans `REPRISE.md`, « Bugs et restes connus ») (relecture de C6) : la ligne « Généré par scripts/port-maquette.mjs depuis … » que `scripts/port-maquette.mjs` écrit en tête de chaque `src/briefing/scenes/*.js` porte un tiret cadratin, antérieur à la v2 ; G6 ne lit pas les commentaires et la recherche de l'audit ci-dessous ne regarde que les maquettes. Le remplacer par un deux-points dans le script, régénérer les 9 scènes, `tests/scripts/port-maquette.test.js` vert. Ici, après C16, et pas avant : la ligne change dans les 9 scènes, que le bar et les kill-cams régénèrent dans leurs copies.
- [x] `REPRISE.md` : cinématiques v2 décrites (outils communs, gardes, mesure, nombre de tests attendu) ; le reste connu des tirets cadratins mis à jour.
- [x] `REPRISE.md`, ligne 19 (tâche LINE) : « ils ont dépassé les bornes » devient « ils ont franchi la ligne », comme la réplique d'Anton ; le nom du jeu y suit la décision LINE de Rayan.
- [x] Commit : `docs: cinématiques v2 vérifiées, mesures et captures`
- [ ] Relecture finale de la branche (superpowers:requesting-code-review), puis fusion en avance rapide dans `main` après rebase, push.

#### Audit de design (24 novembre 2026)

Lignes recopiées telles quelles de l'audit (`audit-base-design.md`, section 1, dans le dossier des conceptions, hors dépôt) : elles se font dans la tâche, avant son commit, et se relisent avec elle.
- [ ] Aucun U+2014 dans docs/superpowers/maquettes/cinematiques (grep). C17 : ôtés de `kit.css`, `kit.js` et `prologue.html` ; il en reste quatre dans `briefing-m5.html`, que le bar possède : C16.

## Critères de fin

Ceux de la spec §3.9, chaque tâche vue rouge puis verte et relue, captures regardées et envoyées à Rayan, relecture finale de la branche, fusion dans `main`, push.
