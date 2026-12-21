# LINE, sous-projet A : le renommage (plan d'exécution)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** que le jeu et le trailer s'appellent LINE partout où ça se voit, sans perdre une sauvegarde.

**Architecture:** le jeu change dans une copie à part, `C:\Users\shark\Sniper-Game-line`, sur la branche `line`. Elle part de `lot3-proches` (3ab1db0), avec des commits de renommage séparés de ceux du pilote des façades. Le trailer change dans le dépôt Motion-Design : texte, carton final et nouveaux rendus. Le prologue revient à la session « Reprise du Sniper Game », sur `cine-v2` (§3.4 de la conception). La fiche du portfolio revient à la session « Portfolio refonte 2026 » (§3.6).

**Tech Stack:** Three.js 0.185, Vite 8, vitest 5 et jsdom côté jeu ; Electron 42 et electron-builder ; HyperFrames 0.9.41, GSAP 3.15 et `node --test` côté trailer.

## Global Constraints

- Conception : `C:\Users\shark\Motion-Design\sniper-trailer\docs\2026-11-26-line-design.md` (149970e). Elle tranche en cas de doute.
- Graphie : **LINE** en capitales dans les titres, « Line » dans le texte courant.
- Restent : l'appId `com.sniper.game`, les clés `sniper-save` et `sniper-settings`, le dépôt et les dossiers, le rôle « sniper » et le mode « SNIPER VS CONTRE-TUEUR » du PvP, et « Alors trouvez-moi ce sniper. ».
- Jamais de tiret cadratin ni de flèche dans un texte, un commentaire ou un commit. Pour écrire un échappement unicode dans un fichier, passer par un script node avec `String.fromCharCode(92)` (l'outil Edit écrit le caractère).
- Commits en français, sans ligne Co-Authored-By ni attribution. Jamais de push, jamais de fusion dans le `main` du jeu.
- Machine partagée :
  - suite complète et build par `bash C:/Users/shark/Sniper-Game-reprise/.superpowers/sdd/verrou.sh tests "line <tâche>" -- <commande>` ;
  - tout Chrome par `verrou.sh chrome` ;
  - `npx vitest run --maxWorkers=2` ; pendant le TDD, fichiers de test ciblés seulement ;
  - port Vite 5183, `BASE_URL=http://localhost:5183/` ;
  - tout s'arrête si Rayan a besoin de son PC.
- Témoin rouge obligatoire pour chaque test de comportement : vu rouge sur le code d'avant, avec le message noté au commit.
- Ne toucher à aucune autre copie du jeu (`Sniper-Game-reprise`, `-cine`, `-poids`, `-trailer`, etc.), ni à `scripts/capture-mission.mjs`.

---

### Task 1 : la copie `line`

**Files:**
- Create: `C:\Users\shark\Sniper-Game-line` (git worktree, branche `line` partie de 3ab1db0)
- Create: `docs/superpowers/specs/2026-11-26-line-design.md` (copie de la conception)
- Create: `docs/superpowers/plans/2026-11-26-line-plan-a.md` (copie de ce plan)

- [ ] **Step 1 : créer la copie**

```bash
cd C:/Users/shark/Sniper-Game-reprise && git worktree add -b line C:/Users/shark/Sniper-Game-line 3ab1db0
cd C:/Users/shark/Sniper-Game-line && npm ci
```
Expected : `Preparing worktree (new branch 'line')`, puis `npm ci` sans erreur. Jamais de jonction `node_modules`.

- [ ] **Step 2 : point de départ vert**

```bash
cd C:/Users/shark/Sniper-Game-line
bash C:/Users/shark/Sniper-Game-reprise/.superpowers/sdd/verrou.sh tests "line depart" -- npx vitest run --maxWorkers=2
```
Expected : 3 214 verts, 4 ignorés, 165 fichiers (le chiffre de 3ab1db0 au journal de 3b). Noter le résultat réel.

- [ ] **Step 3 : copier la conception et ce plan, puis commiter**

```bash
cp C:/Users/shark/Motion-Design/sniper-trailer/docs/2026-11-26-line-design.md docs/superpowers/specs/
cp C:/Users/shark/Motion-Design/sniper-trailer/docs/2026-11-26-line-plan-a.md docs/superpowers/plans/
git add docs/superpowers/specs/2026-11-26-line-design.md docs/superpowers/plans/2026-11-26-line-plan-a.md
git commit -m "docs(line): conception LINE (nom et façades) et plan du renommage"
```

### Task 2 : le nom visible côté navigateur (index.html, README)

**Files:**
- Create: `tests/nom.test.js`
- Modify: `index.html` (`<title>`, premier `.menu-title`)
- Modify: `README.md` (ligne 1)

**Interfaces:**
- Produces : `tests/nom.test.js`, que la tâche 3 étend.

- [ ] **Step 1 : le test**

```js
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { JSDOM } from 'jsdom'

// Le jeu s'appelle LINE depuis le 26 nov. 2026 (conception docs/superpowers/specs/2026-11-26-line-design.md, décision
// D3) : tout ce qui se voit dit LINE (capitales dans les titres, « Line » dans le texte courant). Les noms techniques
// restent : dossiers, clés de sauvegarde, rôle « sniper » et mode « SNIPER VS CONTRE-TUEUR » du PvP.
const ROOT = resolve(__dirname, '..')
const lire = f => readFileSync(join(ROOT, f), 'utf8')
const MODE_PVP = 'SNIPER VS CONTRE-TUEUR'

describe('le nom du jeu : LINE', () => {
  const doc = new JSDOM(lire('index.html')).window.document

  it('titre de la page (onglet, barre de la fenêtre)', () => {
    expect(doc.title).toBe('Line')
  })

  it('titre du menu principal : LINE ; aucun autre titre de menu ne nomme le jeu SNIPER (le mode PvP garde son rôle)', () => {
    const titres = [...doc.querySelectorAll('.menu-title')].map(e => e.textContent.trim())
    expect(titres[0]).toBe('LINE')
    expect(titres.filter(t => /SNIPER/i.test(t) && t !== MODE_PVP)).toEqual([])
  })

  it('titre du README', () => {
    expect(lire('README.md').split(/\r?\n/)[0]).toMatch(/^# .*\bLINE$/)
  })
})
```

- [ ] **Step 2 : le voir rouge**

Run : `npx vitest run tests/nom.test.js --maxWorkers=2`
Expected : 3 rouges, `expected 'Sniper' to be 'Line'`, `expected 'SNIPER' to be 'LINE'`, et le README (`# 🎯 SNIPER`).

- [ ] **Step 3 : le changement**

- `index.html` : `<title>Sniper</title>` devient `<title>Line</title>` ; `<div class="menu-title">SNIPER</div>` devient `<div class="menu-title">LINE</div>`. Le titre « SNIPER VS CONTRE-TUEUR » ne bouge pas.
- `README.md`, ligne 1 : `# 🎯 SNIPER` devient `# 🎯 LINE`. Les autres « Sniper » du README sont le rôle ou le mode PvP : ils restent.

- [ ] **Step 4 : vert, puis les tests qui lisent le titre**

Run : `npx vitest run tests/nom.test.js tests/gfx/memtest.test.js tests/electron.test.js --maxWorkers=2`
Expected : tout vert. `memtest.test.js` ne lit qu'un exemple de page où « Sniper » est une donnée de test, sans lien avec index.html.

- [ ] **Step 5 : suite complète et build (verrou), puis commit**

```bash
bash C:/Users/shark/Sniper-Game-reprise/.superpowers/sdd/verrou.sh tests "line nom" -- npx vitest run --maxWorkers=2
bash C:/Users/shark/Sniper-Game-reprise/.superpowers/sdd/verrou.sh tests "line build" -- npx vite build
git add tests/nom.test.js index.html README.md
git commit -m "feat(nom): le jeu s'appelle LINE, page et menu (décision D3 de la conception LINE)"
```
Le message du commit cite les témoins rouges du step 2.

### Task 3 : Electron et le paquet (APRÈS la fusion du lot 5 dans `main`)

**Attente :** la session « Reprise du Sniper Game » préviendra quand le lot 5 (poids) sera dans `main`. Il touche `package.json`, la config d'electron-builder, `scripts/fumee.mjs` et `electron/`. Ne pas commencer avant.
1. `git merge main` dans `line`.
2. Suite verte.
3. Relire ces fichiers tels que le lot 5 les a laissés. Les ancres ci-dessous sont des textes à chercher, pas des numéros de ligne.

> **Correction du 21 déc. 2026** (relecture indépendante de `line-renommage`, vérifiée dans `node_modules`). La première version de cette tâche disait qu'Electron nomme le dossier des données d'après `build.productName`, et faisait poser par `electron/main.js` un `app.setPath('userData', %APPDATA%\Sniper)`. C'était faux :
> - Electron nomme `userData` d'après `app.getName()`, soit `productName` en tête du `package.json` de l'application, sinon `name` (`node_modules/electron/electron.d.ts`, doc de `getName()`) ;
> - electron-builder copie dans `app.asar` un `package.json` dont il retire le bloc `build` (`node_modules/app-builder-lib/out/fileTransformer.js`, `cleanupPackageJson` et `modifyMainPackageJson`), sans y remettre `build.productName`, qui ne sert qu'à ses propres noms (exécutable, raccourci, artefacts : `appInfo.js`, `this.productName = info.config.productName || ...`) ;
> - le `package.json` du jeu n'a pas de `productName` en tête, et son `name` vaut `sniper-game`. Le jeu installé avant le renommage, comme `electron . --dev`, range donc ses données dans **`%APPDATA%\sniper-game`** (les annexes du lot 5 vérifiaient déjà « aucun dossier `sniper-game` dans `%APPDATA%` » après chaque fumée).
>
> Passer `build.productName` à « Line » ne déplace rien. Le bloc `DOSSIER_DONNEES` du commit e99aea0 envoyait au contraire le jeu dans un dossier vide, `%APPDATA%\Sniper` : la perte de sauvegardes qu'il voulait éviter. Ses tests contrôlaient l'hypothèse sur un faux module d'Electron et mentaient. Le bloc et ces tests sont retirés. Il n'y a rien à faire dans `electron/main.js` pour le dossier : une garde dans `tests/nom.test.js` vérifie que `name` reste `sniper-game` et qu'aucun `productName` n'apparaît en tête du `package.json`. Les étapes ci-dessous sont écrites telles qu'elles valent après la correction.

**Files:**
- Modify: `package.json` (`build.productName`, `build.nsis.shortcutName` ; ni `name`, ni `productName` en tête)
- Modify: `electron/main.js` (`title` seulement)
- Modify: `scripts/fumee.mjs` (exemples `Sniper.exe`)
- Modify: `tests/electron.test.js`, `tests/electron.fumee.test.js`, `tests/nom.test.js`

- [x] **Step 1 : les tests**

Dans `tests/nom.test.js`, ajouter au `describe` :

```js
  it('paquet : l\'exécutable et le raccourci s\'appellent Line ; l\'identité de l\'installeur reste (sinon un second jeu s\'installerait à côté)', () => {
    const pkg = JSON.parse(lire('package.json'))
    expect(pkg.build.productName).toBe('Line')
    expect(pkg.build.nsis.shortcutName).toBe('Line')
    expect(pkg.build.appId).toBe('com.sniper.game')
  })

  // Dossier des données du jeu : Electron le nomme d'après productName en tête du package.json, sinon name ;
  // electron-builder n'y remet pas build.productName. Le jeu range donc ses données dans %APPDATA%\sniper-game.
  it('dossier des sauvegardes : name reste sniper-game et aucun productName en tête du package.json (%APPDATA%\\sniper-game)', () => {
    const pkg = JSON.parse(lire('package.json'))
    expect(pkg.name).toBe('sniper-game')
    expect(Object.hasOwn(pkg, 'productName')).toBe(false)
  })
```

Dans `tests/electron.test.js`, à la fin du `describe('Electron')` :

```js
  it('la fenêtre s\'intitule Line', () => {
    expect(runMain().windows[0].opts.title).toBe('Line')
  })
```

- [x] **Step 2 : les voir rouges**

Run : `npx vitest run tests/nom.test.js tests/electron.test.js --maxWorkers=2`
Expected rouges : le paquet (`expected 'Sniper' to be 'Line'`) et le titre de la fenêtre (`expected 'Sniper' to be 'Line'`). La garde du dossier est verte sur le code d'avant (elle garde l'existant) : ses témoins viennent au step 4.

- [x] **Step 3 : le changement**

`package.json` : `build.productName` et `build.nsis.shortcutName` valent « Line » ; `appId`, `name` inchangés, aucun `productName` en tête.

`electron/main.js` : `title: 'Sniper'` devient `title: 'Line'`. Rien d'autre : le dossier des données reste celui qu'Electron choisit d'après `name`.

`scripts/fumee.mjs` et `tests/electron.fumee.test.js` : chaque `Sniper.exe` devient `Line.exe`.

```bash
sed -i 's/Sniper\.exe/Line.exe/g' scripts/fumee.mjs tests/electron.fumee.test.js
grep -c "Sniper\.exe" scripts/fumee.mjs tests/electron.fumee.test.js
```
Expected : `0` pour les deux.

- [x] **Step 4 : vert, et les deux témoins de la garde**

Run : `npx vitest run tests/nom.test.js tests/electron.test.js tests/electron.fumee.test.js --maxWorkers=2` : tout vert.

Témoins, chacun le temps d'une passe puis `package.json` remis :
1. `"name": "line"` : `expected 'line' to be 'sniper-game'`.
2. `"productName": "Line"` ajouté en tête : `expected true to be false`.

- [x] **Step 5 : suite complète, build, commit**

```bash
bash C:/Users/shark/Sniper-Game-reprise/.superpowers/sdd/verrou.sh tests "line electron" -- npx vitest run --maxWorkers=2
bash C:/Users/shark/Sniper-Game-reprise/.superpowers/sdd/verrou.sh tests "line build" -- npx vite build
```

**Fait le 21 déc. 2026** (branche `line-renommage`, partie de `main` 32ebb4f, le lot 5 déjà dedans : pas de `git merge main`). La tâche 2 y est arrivée par cherry-pick, verte sur `main`. Deux temps :
- e99aea0 a suivi la première version de cette tâche, bloc `DOSSIER_DONNEES` compris : faux (voir la correction en tête de tâche). La note d'écart de d12d678 sur le test du développement (« reçoit aussi `getPath` ») portait sur ce bloc : sans objet, le test est retiré ;
- la correction retire le bloc et ses tests (deux dans `tests/electron.test.js`, un dans `tests/electron.fumee.test.js`, avec les réglages `isPackaged` et `getPath` ajoutés aux faux modules) et pose la garde de `tests/nom.test.js`.

Autres écarts, toujours valables :
- `Sniper.exe` devient aussi `Line.exe` dans le commentaire de la fumée (`electron/main.js`) et dans celui de `tests/paquet.test.js` ; les comptes rendus datés du lot 5 restent tels quels, une note datée signale `Line.exe` près des commandes à relancer des annexes ;
- la fumée réelle (`scripts/fumee.mjs`) n'a pas été lancée : le plan ne la demande pas, et aucun paquet n'a été construit.

### Task 4 : le carton final LINE du trailer

**Files (dépôt `C:\Users\shark\Motion-Design\sniper-trailer`):**
- Modify: `montage.mjs` (texte et instant du titre, en-tête)
- Modify: `composer.mjs` (réticule réduit à la ligne et au point, animation, CSS du titre)
- Modify: `tests/montage.test.mjs`, `tests/composer.test.mjs`

**Interfaces:**
- Produces : `export const LIGNE = { depart: 0.15, duree: 0.6 }` dans `composer.mjs` ; `REPERES.titre` vaut 23.0.

- [ ] **Step 1 : les tests**

`tests/montage.test.mjs` :
- dans « les textes deviennent nets aux instants de la spec », `'fin-titre': 22.6` devient `'fin-titre': 23` ;
- dans le test des repères, `REPERES.titre` attendu à `23` (au lieu de `22.6`) ;
- puis ajouter :

```js
test('le jeu s\'appelle LINE (conception LINE, D3) : le titre, et aucun texte ne dit SNIPER', () => {
  assert.equal(texte('fin-titre').texte, 'LINE')
  assert.deepEqual(TEXTES.filter(x => /sniper/i.test(x.texte)).map(x => x.cle), [])
})
```

`tests/composer.test.mjs`, dans « le réticule du titre et le filet gradué du dialogue » :
- les deux lignes sur `.trait.h` et `.point` sont remplacées par les trois lignes ci-dessous ;
- le commentaire sur la ligne verticale, qui n'existe plus, est retiré ;
- l'assertion de `.dessous .mot` reste ;
- ajouter `LIGNE` à l'import de `../composer.mjs`.

```js
    assert.match(html, /<div class="reticule"><div class="trait h"><\/div><div class="point"><\/div><\/div>/)
    assert.ok(js.includes(`tl.fromTo("#fin .point", { opacity: 0, scale: 0.4 }, { opacity: 1, scale: 1, duration: 0.2, ease: "power3.out" }, ${REPERES.final})`))
    assert.ok(js.includes(`tl.fromTo("#fin .trait.h", { scaleX: 0 }, { scaleX: 1, duration: ${LIGNE.duree}, ease: "expo.out" }, ${+(REPERES.final + LIGNE.depart).toFixed(3)})`))
```
et, dans le même fichier :

```js
test('carton LINE : le point, puis la ligne qui file aux deux bords (seul mouvement), puis LINE net au-dessus', () => {
  // la ligne finie avant que le titre soit net
  assert.ok(REPERES.titre >= REPERES.final + LIGNE.depart + LIGNE.duree, `${REPERES.titre}`)
  for (const format of FORMATS) {
    const html = composer(format)
    assert.doesNotMatch(html, /trait v|class="tic"/)
    assert.match(regle(html, '.trait.h'), /height: 2px/)
    assert.match(regle(html, '.ton-titre'), /font-weight: 300/)
    // le titre au-dessus de la ligne (ancré par le bas), plus barré par elle
    assert.match(regle(html, '.titre-bloc'), /bottom: calc\(50% \+ \d+px\)/)
  }
})
```

- [ ] **Step 2 : les voir rouges**

Run : `cd C:/Users/shark/Motion-Design/sniper-trailer && node --test "tests/*.test.mjs"`
Expected rouges :
- les instants (`fin-titre` 22,6 au lieu de 23) ;
- le titre (`'SNIPER'` au lieu de `'LINE'`) ;
- le réticule (trait vertical et graduations encore là) ;
- l'import `LIGNE`, `undefined` : ce rouge-là ne compte pas comme témoin.

- [ ] **Step 3 : le changement**

`montage.mjs`, segment `fin` : `{ id: 'titre', texte: 'SNIPER', ton: 'titre', net: 0.5 }` devient `{ id: 'titre', texte: 'LINE', ton: 'titre', net: 0.9 }`. Dans l'en-tête, « titre (le logotype SNIPER) » devient « titre (le logotype LINE : la ligne de visée, la ligne de non-retour) ».

`composer.mjs`, HTML du type `final` :
- `const tics = …` est retiré ;
- le réticule devient `<div class="reticule"><div class="trait h"></div><div class="point"></div></div>` ;
- le commentaire au-dessus devient : « final : le point ambre et la ligne qui en part (la ligne de visée, conception LINE §3.5), LINE au-dessus, la question et le crédit dessous ».

Sous `DEREGLE`, ajouter :

```js
// Carton final (conception LINE §3.5) : la ligne part du point ambre `depart` s après le début du carton et file
// jusqu'aux deux bords en `duree` s ; c'est le seul mouvement du carton, LINE devient net quand elle est tracée.
export const LIGNE = { depart: 0.15, duree: 0.6 }
```

Dans `animations`, le bloc `if (s.type === 'final')` devient :

```js
  if (s.type === 'final') {
    // le point ambre s'allume au centre ; la ligne en part et file jusqu'aux deux bords (origine au centre) ; LINE
    // devient net au-dessus, la ligne tracée, sur le coup grave
    a.push(`tl.fromTo("#${s.id} .point", { opacity: 0, scale: 0.4 }, { opacity: 1, scale: 1, duration: 0.2, ease: "power3.out" }, ${s.debut})`)
    a.push(`tl.fromTo("#${s.id} .trait.h", { scaleX: 0 }, { scaleX: 1, duration: ${LIGNE.duree}, ease: "expo.out" }, ${arrondi(s.debut + LIGNE.depart)})`)
    a.push(`tl.to("#${s.id}", { opacity: 0, duration: 0.6, ease: "power2.in" }, ${arrondi(DUREE - 0.6)})`)
  }
```

CSS :
- `.trait { position: absolute; background: ${papier(0.55)}; }` ;
- `.trait.h { left: 0; right: 0; top: calc(50% - 1px); height: 2px; transform-origin: 50% 50%; }` ;
- `.trait.v` et `.tic` sont retirés ;
- `.ton-titre { font-weight: 300; font-size: ${T.titre}px; letter-spacing: 0.5em; padding-left: 0.5em; line-height: 1; white-space: nowrap; }` ;
- `.titre-bloc { position: absolute; left: 0; right: 0; bottom: calc(50% + ${Math.round(T.titre * 0.08)}px); text-align: center; }` ;
- `.dessous` : `top: calc(50% + ${Math.round(T.titre * 0.3)}px)`.

- [ ] **Step 4 : vert**

Run : `node --test "tests/*.test.mjs"` : tout vert. Puis la partition, dont le coup du titre suit `REPERES.titre` : `npm run score`.

- [ ] **Step 5 : regarder le carton avant de rendre**

Écrire `video/index.html` en 16:9 (`node composer.mjs 16x9`) et contrôler HyperFrames :

```bash
cd video && bash C:/Users/shark/Sniper-Game-reprise/.superpowers/sdd/verrou.sh chrome "line check" -- npm run check
```

Le cadre est jugé sur le rendu de la tâche 5, aux instants 22.3, 22.6, 23.0 et 24.7. Si l'écart entre LINE et la ligne (coefficient 0.08) ou la place du dessous (0.3) gênent, les régler, puis revenir au step 4.

- [ ] **Step 6 : commit**

```bash
git add montage.mjs composer.mjs tests/montage.test.mjs tests/composer.test.mjs
git commit -m "Trailer : carton final LINE, la ligne de visée part du point ambre et file aux deux bords"
```

### Task 5 : les rendus LINE

- [ ] **Step 1 : archiver la v2**

```bash
cd C:/Users/shark/Motion-Design/sniper-trailer/renders && mkdir -p v2 && mv sniper-trailer-16x9.mp4 sniper-trailer-9x16.mp4 v2/
```

- [ ] **Step 2 : rendre (procédure du journal, étape 5, noms changés)**

```bash
cd C:/Users/shark/Motion-Design/sniper-trailer && node composer.mjs 9x16 && cd video
bash C:/Users/shark/Sniper-Game-reprise/.superpowers/sdd/verrou.sh chrome "line rendu 9x16" -- npm run render -- -o ../renders/line-trailer-9x16.mp4 -f 30 -q delivery --video-frame-format png --resolution portrait
cd .. && node composer.mjs 16x9 && cd video
bash C:/Users/shark/Sniper-Game-reprise/.superpowers/sdd/verrou.sh chrome "line rendu 16x9" -- npm run render -- -o ../renders/line-trailer-16x9.mp4 -f 30 -q delivery --video-frame-format png
```

- [ ] **Step 3 : vérifier**

Avec `FF` le ffmpeg d'imageio (`C:/Users/shark/AppData/Roaming/Python/Python313/site-packages/imageio_ffmpeg/binaries/ffmpeg-win-x86_64-v7.1.exe`) :
- durée 27,10 s (lire `Duration` dans `$FF -i <fichier>`) ;
- images à 22.3, 22.6, 23.0 et 24.7 dans les deux formats, en `scale=960:-2` : point puis ligne en cours, ligne entière, LINE net au-dessus, question et crédit lisibles ;
- RMS sur 0,3 s à 16.3 (le tir) et à 23.0 (le titre) : le tir reste le plus fort.

Images dans `captures/line-<f>-<t>.png`.

- [ ] **Step 4 : journal, commit, envoi**

- `docs/journal.md` : une entrée « LINE (26 nov. 2026) ». Elle dit quoi et pourquoi, donne les instants, et remplace `sniper-trailer-<f>` par `line-trailer-<f>` dans la procédure « Refaire la vidéo de bout en bout ».
- Commit : `Trailer LINE : rendus 16:9 et 9:16, la v2 archivée dans renders/v2`. Les rendus restent hors de git, comme avant.
- Envoyer les deux MP4 à Rayan (SendUserFile, 30 Mo au plus chacun).
