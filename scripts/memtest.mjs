// Mesure mémoire du jeu dans Chrome sans interface (spec du lot 1 §4.1 et §6) : ouvre la route de développement
// ?memtest=1, attend la fin de la partie scriptée, lit le JSON du <pre id="memtest"> dans la sortie de --dump-dom,
// l'écrit dans shots/memtest-<horodatage>.json et, sur demande, l'inscrit dans les annexes ou applique les seuils.
// Prérequis : npm run dev (port 5173, réutilisé tel quel).
// Usage : node scripts/memtest.mjs [--reference] [--annexe=<nom>.json] [--check] [--comparer=<nom>.json]
//                                  [--menu=<nom>.json] [--images=3] [--qualite=bas] [--temps-reel] [--gpu]
//                                  [--sans-precompilation]
//   --reference   copie le résultat dans docs/superpowers/specs/annexes/2026-10-07-memtest-reference.json
//   --annexe=nom  copie le résultat dans docs/superpowers/specs/annexes/<nom>
//   --check       applique les seuils du §6, puis les budgets des missions du lot 3 à la vue de départ (BUDGETS_MISSIONS :
//                 appels de dessin de M1, M2 et M6 ; aucun en Haut) ; code de sortie 1 si l'un d'eux est dépassé
//   --comparer=nom  triangles et appels de M6 à ±3 % de ceux de l'annexe <nom> (critère du lot 2, spec §5) ; code de
//                 sortie 1 sinon
//   --menu=nom    le menu figé : ses quatre étapes (menu, menu-campagne, menu-m6, menu-final) à l'unité près de celles
//                 de l'annexe <nom>, les programmes des retours au menu mis à part (spec du lot 3, §2 « 3b ») ; code de
//                 sortie 1 si une étape du menu diffère
//   --annexe, --comparer ou --menu sans son nom d'annexe (« --menu », « --menu= ») : refusé avant toute mesure, code
//                 de sortie 2 (optionsSansNom) ; jamais ignoré en silence
//   --temps-reel  sans temps virtuel, page pilotée par le protocole DevTools : seule façon d'avoir les durées de
//                 l'étape premiere-image (sous le temps virtuel de --dump-dom, performance.now ne bouge pas pendant
//                 une tâche : elles y valent 0)
//   --gpu         rendu sur la carte graphique au lieu de SwiftShader
//   --sans-precompilation  l'étape premiere-image monte la mission sans compiler ses shaders, comme avant la tâche
//                 L7 (mesure « avant » de la spec du lot 1 §4.6)
//   --lignes=1080 fenêtre de Chrome en 16:9 à cette hauteur (360 à 2 160) au lieu de 1 280 × 720 : les triangles des
//                 niveaux de détail en dépendent (lot 5, tailleFenetre) ; valeur illisible : code de sortie 2, rien de mesuré
// Variables : CHROME (chemin de Chrome), BASE_URL (défaut http://localhost:5173/), BUDGET_MS (temps virtuel,
// défaut 1 200 000).
// Rendu SwiftShader par défaut : les durées n'y valent rien, seuls les compteurs (géométries, textures, programmes,
// appels, triangles) servent de critère. Sur un serveur Vite fraîchement lancé, la première mesure peut s'arrêter avant
// toute étape (titre « memtest:modeles ») : elle est alors relancée une fois, et la sortie le dit (measureWithRetry).
// Profil jetable ; aucun port de débogage avec --dump-dom, et en temps réel un port choisi par Chrome
// (--remote-debugging-port=0, relu dans DevToolsActivePort), jamais un port fixe.
import { spawn, execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, copyFileSync, existsSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve, dirname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

export const REFERENCE = '2026-10-07-memtest-reference.json'

const unescape = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
  .replace(/&nbsp;/g, '\u00a0').replace(/&amp;/g, '&')

// Sortie de --dump-dom → { title, qualite, etapes }. Sans <pre id="memtest"> : aucune étape.
export function parseDump(html) {
  const title = unescape((html.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '').trim()
  const pre = html.match(/<pre id="memtest"([^>]*)>([\s\S]*?)<\/pre>/)
  if (!pre) return { title, qualite: '', etapes: [] }
  const qualite = unescape((pre[1].match(/data-qualite="([^"]*)"/) || [])[1] || '')
  const text = unescape(pre[2]).trim()
  return { title, qualite, etapes: text ? JSON.parse(text) : [] }
}

// Adresse de la route. precompilation: false : l'étape premiere-image monte la mission sans compiler ses shaders,
// comme avant la tâche L7 (mesure « avant »).
export function memtestUrl(base, { images = 3, qualite = '', precompilation = true } = {}) {
  return `${base}?memtest=1&images=${images}${qualite ? '&qualite=' + encodeURIComponent(qualite) : ''}${precompilation ? '' : '&precompilation=0'}`
}

// Seuils du §6 de la spec (Chrome réel), avec les reformulations actées le 9 octobre 2026 (§8). Chaque critère :
// { critere, ok, detail }. Une étape absente ou en erreur fait échouer les critères qui en dépendent : jamais de succès
// par défaut.
const KEYS = ['geometries', 'textures', 'programmes']
// Seuil des triangles de M6 à la vue de départ, par préréglage : Auto rend comme Moyen (sans la résolution dynamique,
// qui ne tourne pas dans la route) ; Bas à 1,4 M pour le lot 1, 0,8 M étant reporté au lot poids (niveaux de détail
// des foules) ; aucun seuil en Haut.
const TRIANGLES_M6 = { bas: 1.4e6, moyen: 1.5e6, auto: 1.5e6, haut: Infinity }
export function checkMemtest(entries, { qualite } = {}) {
  const get = name => entries.find(e => e.etape === name && !e.erreur)
  const same = (a, b) => KEYS.every(k => a[k] === b[k])
  const show = e => e ? `${e.etape} : ${KEYS.map(k => `${k} ${e[k]}`).join(', ')}` : 'absente'
  const out = []

  const erreur = entries.find(e => e.erreur)
  out.push({ critere: 'mesure complète', ok: !erreur, detail: erreur ? `${erreur.etape} : ${erreur.erreur}` : `${entries.length} étapes` })

  // Partie complète (§6 reformulé, §8) : au retour de campagne, le renderer garde en plus les ressources des modèles
  // GLB, partagées et gardées pour la session (le menu de départ n'a dessiné aucun personnage). Leurs nombres sont ceux
  // que la route publie avec chaque relevé (geometriesModeles, texturesModeles), jamais écrits ici : un modèle ajouté
  // ou compressé ne fausse pas le seuil. Les retours suivants au menu ne gardent rien de plus (Δ = 0).
  const menu = get('menu'), retour = get('menu-campagne'), apresM6 = get('menu-m6'), final = get('menu-final')
  const g = retour?.geometriesModeles, t = retour?.texturesModeles
  const modeles = Number.isFinite(g) && Number.isFinite(t)
  // Lot 5 (tâche N2) : avec les niveaux de détail, les géométries de modèle que le renderer garde dépendent des vues (une
  // arène vue de près dessine un LOD0 que les missions, vues de loin, n'avaient pas dessiné). Quand les deux relevés disent
  // combien il en a déjà dessiné (geometriesModelesDessinees), on compare les autres ; sinon, toutes.
  const dessinees = e => Number.isFinite(e.geometriesModelesDessinees) && Number.isFinite(retour.geometriesModelesDessinees)
  const horsModeles = (e, ref) => dessinees(e) ? e.geometries - e.geometriesModelesDessinees === ref.geometries - ref.geometriesModelesDessinees
    : e.geometries === ref.geometries
  const identique = e => !!e && horsModeles(e, retour) && e.textures === retour.textures
  out.push({
    critere: 'partie complète',
    ok: !!(menu && retour && modeles && retour.geometries * 100 <= menu.geometries * 102 + g * 100 &&
      retour.textures <= menu.textures + 2 + t && identique(apresM6) && identique(final)),
    detail: `géométries ≤ menu × 1,02 + modèles (${modeles ? g : 'absent'}), textures ≤ menu + 2 + modèles (${modeles ? t : 'absent'}), ` +
      `menu-m6 et menu-final identiques à menu-campagne ; ${show(menu)} ; ${show(retour)} ; ${show(apresM6)} ; ${show(final)}`,
  })

  const m6 = entries.filter(e => /^M\d+-\d+$/.test(e.etape))
  const m6ref = get(m6[1]?.etape)
  const m6rest = m6.slice(1).map(e => get(e.etape))
  out.push({
    critere: '10 montages de M6',
    ok: m6.length >= 10 && !!m6ref && m6rest.every(e => e && same(e, m6ref)),
    detail: `Δ = 0 du 2e au dernier ; ${show(m6ref)} ; ${show(m6rest.at(-1))}`,
  })

  const pvp = entries.filter(e => /^pvp-\d+$/.test(e.etape))
  const pvp1 = get('pvp-1')
  out.push({
    critere: 'PvP',
    ok: pvp.length >= 5 && !!pvp1 && pvp.every(e => get(e.etape) && same(get(e.etape), pvp1)),
    detail: `Δ = 0 après la 1re arène ; ${show(pvp1)} ; ${show(pvp.at(-1))}`,
  })

  const q = qualite || 'moyen'
  const limit = TRIANGLES_M6[q] ?? TRIANGLES_M6.moyen
  const tri = get('M6')
  out.push({
    critere: 'triangles de M6',
    // Un compteur absent, null ou non numérique échoue (reste de la relecture de 3b.1 : null <= 1.5e6 est vrai).
    ok: !!tri && Number.isFinite(tri.triangles) && tri.triangles <= limit,
    detail: `${tri ? tri.triangles : 'absente'} ≤ ${limit === Infinity ? 'sans seuil en Haut' : limit} (qualité ${q})`,
  })
  return out
}

// ─── Niveaux de détail des foules (spec du lot 5 §5 et §8, critères 5 à 7 ; plan du lot 5, tâche N2) ──────────────
// À part de checkMemtest, dont les cinq critères gardent les annexes des lots 1 à 3, mesurées avant les niveaux.
// Triangles au plus, par étape et par préréglage ; un préréglage absent d'une ligne n'y a pas de seuil (Haut partout,
// Bas pour M6-x4 : la spec ne fixe que Moyen). M6 : la vue de départ ; M6-x4 : la même, lunette ×4 sur la piste
// (src/gfx/memtest.js) ; pvp-1 : l'arène vue du nid du sniper (les cinq arènes sont identiques : critère PvP).
export const TRIANGLES_NIVEAUX = {
  M6: { bas: 0.8e6, moyen: 1.0e6, auto: 1.0e6 },
  'M6-x4': { moyen: 1.0e6, auto: 1.0e6 },
  'pvp-1': { bas: 1.2e6, moyen: 1.2e6, auto: 1.2e6 },
}
const NOMS_NIVEAUX = { M6: 'M6', 'M6-x4': 'M6-x4', 'pvp-1': 'l\'arène PvP' }
// Chaque critère : { critere, ok, detail } ; une étape absente, en erreur ou sans triangles est un échec. Qualité
// inconnue ou absente : Moyen, comme checkMemtest.
export function checkNiveaux(entries, { qualite } = {}) {
  const q = ['bas', 'moyen', 'auto', 'haut'].includes(qualite) ? qualite : 'moyen'
  const out = []
  for (const [etape, seuils] of Object.entries(TRIANGLES_NIVEAUX)) {
    const max = seuils[q]
    if (max === undefined) continue
    const e = entries.find(x => x.etape === etape && !x.erreur)
    const t = e && Number.isFinite(e.triangles) ? e.triangles : null
    out.push({
      critere: `triangles de ${NOMS_NIVEAUX[etape]} (niveaux de détail)`,
      ok: t !== null && t <= max,
      detail: `${e ? (t ?? 'triangles absents') : `${etape} absente`} ≤ ${max} (qualité ${q})`,
    })
  }
  return out
}

// Fenêtre de Chrome (relecture de N2) : avec les niveaux de détail, les triangles dépendent de la hauteur du tampon. Par
// défaut 1 280 × 720, celle des annexes (720 lignes en Moyen, 540 en Bas) ; --lignes=1080 mesure à 1 920 × 1 080, la
// résolution des budgets du lot 5 (spec §3.4, tableau « Effet attendu » : 1 080 lignes en Moyen, 810 en Bas), où M6-x4
// passe 1,0 M avec les écarts mesurés : relevé pour information, le plafond se lit à 720 lignes (spec §8, critère 6, et
// §11, décision 7). lignes : la valeur de l'option (absente : null), un entier de 360 à 2 160 → 'largeur,hauteur' en
// 16:9 ; toute autre valeur → null (optionsFenetre en fait une erreur, que main imprime avant la mesure).
export function tailleFenetre(lignes = null) {
  if (lignes === null) return '1280,720'
  const h = typeof lignes === 'string' && /^\d+$/.test(lignes) ? +lignes : NaN
  return h >= 360 && h <= 2160 ? `${Math.round(h * 16 / 9)},${h}` : null
}

// Lecture de --lignes dans argv (seconde relecture de N2 : hors de main, pour s'essayer par son comportement), selon la
// règle des options de main (la première forme, « --lignes » ou « --lignes=<valeur> ») → { fenetre, mention } : la
// fenêtre de Chrome et ce que le relevé en dit (rien sans --lignes, comme les mesures d'avant) ; une valeur absente ou
// illisible → { erreur }, que main imprime avant de rendre 2, sans rien mesurer.
export function optionsFenetre(argv) {
  const a = argv.find(x => x === '--lignes' || x.startsWith('--lignes='))
  const lignes = a === undefined ? null : a.includes('=') ? a.slice(a.indexOf('=') + 1) : true
  const fenetre = tailleFenetre(lignes)
  if (!fenetre) return { erreur: 'memtest : --lignes illisible (attendu : --lignes=<entier de 360 à 2160>, par exemple --lignes=1080) ; rien n\'est mesuré' }
  return { fenetre, mention: lignes === null ? '' : `, fenêtre ${fenetre.replace(',', ' × ')}` }
}

// Critère de performance du lot 2 (spec du lot 2, §5) : triangles et appels de dessin de M6 à la vue de départ, à
// ±tolerance de la même étape d'une mesure de référence (celle du lot 1). Chaque critère : { critere, ok, detail } ;
// une étape M6 absente ou en erreur, d'un côté ou de l'autre, fait échouer les deux.
export function compareM6(entries, reference, { tolerance = 0.03 } = {}) {
  const m6 = list => list.find(e => e.etape === 'M6' && !e.erreur)
  const now = m6(entries), ref = m6(reference)
  return [['triangles', 'triangles de M6'], ['appels', 'appels de M6']].map(([k, critere]) => {
    const ecart = now && ref && Number.isFinite(now[k]) && ref[k] > 0 ? now[k] / ref[k] - 1 : null
    return {
      critere,
      ok: ecart !== null && Math.abs(ecart) <= tolerance + 1e-12,
      detail: `${now ? now[k] : 'absente'} contre ${ref ? ref[k] : 'absente'} (référence)` +
        (ecart === null ? '' : `, écart ${(ecart * 100).toFixed(2).replace('.', ',')} % (±${tolerance * 100} % au plus)`),
    }
  })
}

// Le menu figé (spec du lot 3, §2 « 3b », tests : « le menu garde ses compteurs », et son écart 2) : le décor du menu
// (src/maps/menu.js) ne change pas quand les cartes des missions changent. Étape menu : les cinq compteurs ; retours au
// menu : géométries, textures, appels et triangles. Les programmes d'un retour ne sont pas comparés : ils comptent aussi
// les shaders des matériaux partagés des modèles, compilés pendant les missions sous l'éclairage de chaque carte, que le
// sous-lot 3b change exprès. Seules ces quatre étapes : une étape neuve d'un autre chantier n'est jamais comparée ici.
// Chaque critère : { critere, ok, detail } ; une étape absente ou en erreur d'un côté ou de l'autre, ou un compteur
// absent, est un échec, jamais un succès par défaut.
// Les niveaux de détail des foules (lot 5, tâche N2) : au retour au menu, le renderer garde les géométries de modèle
// déjà dessinées, qui dépendent des vues des missions. Quand un des deux relevés d'un retour publie les siennes
// (geometriesModelesDessinees), ses géométries sont comparées hors modèles gardés : celles-là, ou, pour un relevé d'avant
// les niveaux, toutes ses géométries de modèle (geometriesModeles : gardées dès le premier personnage dessiné), comme le
// critère « partie complète » de checkMemtest ; un relevé sans aucun des deux comptes est un échec (tâche 3b.12 du lot 3 :
// 442 dont 33 contre 447 dont 38, le même menu). Sans géométries dessinées des deux côtés, à l'unité près, comme avant.
export const ETAPES_MENU = ['menu', 'menu-campagne', 'menu-m6', 'menu-final']
const COLONNES_MENU = ['geometries', 'textures', 'appels', 'triangles']
export function compareMenu(entries, reference) {
  const get = (list, n) => list.find(e => e.etape === n && !e.erreur)
  const lu = (e, k) => Number.isFinite(e[k]) ? e[k] : 'absent'
  const fini = v => Number.isFinite(v)
  const gardees = e => fini(e.geometriesModelesDessinees) ? e.geometriesModelesDessinees : fini(e.geometriesModeles) ? e.geometriesModeles : null
  const horsModeles = e => fini(e.geometries) && gardees(e) !== null ? e.geometries - gardees(e) : null
  const lu2 = v => v === null ? 'absent' : v
  return ETAPES_MENU.map(n => {
    const now = get(entries, n), ref = get(reference, n)
    const cols = n === 'menu' ? [...COLONNES_MENU, 'programmes'] : COLONNES_MENU
    const niveaux = n !== 'menu' && !!now && !!ref && (fini(now.geometriesModelesDessinees) || fini(ref.geometriesModelesDessinees))
    const egal = k => niveaux && k === 'geometries'
      ? horsModeles(now) !== null && horsModeles(now) === horsModeles(ref)
      : Number.isFinite(now[k]) && now[k] === ref[k]
    const ecarts = now && ref ? cols.filter(k => !egal(k)) : cols
    const ecart = k => niveaux && k === 'geometries'
      ? `geometries hors modèles ${lu2(horsModeles(now))} contre ${lu2(horsModeles(ref))} (geometries ${lu(now, k)} contre ` +
        `${lu(ref, k)}, modèles gardés ${lu2(gardees(now))} contre ${lu2(gardees(ref))})`
      : `${k} ${lu(now, k)} contre ${lu(ref, k)}`
    const tenu = k => niveaux && k === 'geometries' ? `geometries ${now[k]} (${horsModeles(now)} hors modèles)` : `${k} ${now[k]}`
    return {
      critere: `menu figé (${n})`,
      ok: !!now && !!ref && ecarts.length === 0,
      detail: !now || !ref ? 'étape absente ou en erreur'
        : ecarts.length ? ecarts.map(ecart).join(', ') : cols.map(tenu).join(', '),
    }
  })
}

// Budgets des missions à la vue de départ (spec du lot 3, critères de fin de 3b, 3c et 3d), en Moyen ; appliqués aussi
// en Bas et en Auto (qui rendent moins), aucun en Haut. À part de checkMemtest : ses cinq critères gardent les annexes
// des lots 1 et 2. Par étape de mission : appels, et triangles s'il est donné ; une clé dont la valeur est un objet
// { appels, triangles? } est une étape de plus, `${m}-${clé}` : 3c y ajoute M3 et M4 avec leur decor (étapes M3-decor,
// M4-decor), 3d M5 avec virage et ligne (M5-virage, M5-ligne), par affectation (BUDGETS_MISSIONS.M3 = …), jamais par
// une nouvelle déclaration. Les triangles de M6 restent dans checkMemtest.
export const BUDGETS_MISSIONS = { M1: { appels: 650 }, M2: { appels: 450 }, M6: { appels: 330 } }
// budgets : une partie de la table, pour une annexe d'avant un ajout (ses étapes neuves y manqueraient). Chaque critère :
// { critere, ok, detail } ; une étape absente, en erreur ou sans compteur est un échec. Un compteur absent ou qui n'est
// pas un nombre (null compris : JSON écrit ainsi un NaN, et null <= 650 est vrai) n'est jamais sous son budget ; le
// détail le dit « absents », comme compareMenu.
export function checkBudgets(entries, { qualite } = {}, budgets = BUDGETS_MISSIONS) {
  if (qualite === 'haut') return []
  const get = name => entries.find(e => e.etape === name && !e.erreur)
  const tenu = (e, k, max) => Number.isFinite(e[k]) && e[k] <= max
  const dit = (e, k, max) => `${Number.isFinite(e[k]) ? `${e[k]} ${k}` : `${k} absents`} (${max} au plus)`
  const out = []
  for (const [m, b] of Object.entries(budgets)) {
    const sous = Object.entries(b).filter(([, v]) => v && typeof v === 'object').map(([k, v]) => [`${m}-${k}`, v])
    for (const [etape, s] of [[m, b], ...sous]) {
      const e = get(etape)
      const cols = s.triangles === undefined ? ['appels'] : ['appels', 'triangles']
      out.push({
        critere: `budget de ${etape}`,
        ok: !!e && cols.every(k => tenu(e, k, s[k])),
        detail: !e ? 'absente' : cols.map(k => dit(e, k, s[k])).join(', '),
      })
    }
  }
  return out
}

// Mesure arrêtée avant toute étape, la page attendant encore les modèles (titre « memtest:modeles ») : sur un serveur
// Vite fraîchement lancé, les modules se compilent à la première visite pendant que le temps virtuel de Chrome
// s'écoule, et le budget s'épuise avant la fin du chargement. Une seconde visite trouve les modules prêts.
const arretServeurFroid = dump => dump.title === 'memtest:modeles' && dump.etapes.length === 0

// Une mesure : measure(essai) → { html, code, secondes } (sortie de Chrome). Arrêtée sur un serveur froid, elle est
// relancée une fois, et log le dit ; toute autre fin (finie, en erreur, arrêtée en cours d'étapes, page sans mesure)
// est rendue telle quelle. Rend le résultat de la dernière mesure, sa sortie lue (dump) et le nombre de mesures faites
// (essais).
export async function measureWithRetry(measure, { log = console.log } = {}) {
  for (let essai = 1; ; essai++) {
    const r = await measure(essai)
    const dump = parseDump(r.html)
    if (essai >= 2 || !arretServeurFroid(dump)) return { ...r, dump, essais: essai }
    log(`memtest : mesure arrêtée à « memtest:modeles » sans aucune étape (serveur Vite froid : modules compilés à la ` +
      `première visite) ; nouvel essai (${essai + 1}/2)`)
  }
}

// ─── Ligne de commande ────────────────────────────────────────────────────────────────────────────────────────────
const sleep = ms => new Promise(r => setTimeout(r, ms))
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const SWIFTSHADER = ['--enable-unsafe-swiftshader', '--use-angle=swiftshader']
const GPU = ['--use-angle=d3d11', '--enable-gpu']

// Chrome sans interface, profil jetable, rendu logiciel (ou carte graphique), --dump-dom : la page est sérialisée quand
// le budget de temps virtuel est épuisé (les téléchargements le suspendent, la mesure elle-même n'en consomme presque
// pas).
async function dumpMemtest(url, gl, fenetre = tailleFenetre()) {
  const profile = mkdtempSync(join(tmpdir(), 'memtest-'))
  const args = ['--headless=new', ...gl, '--hide-scrollbars', '--mute-audio',
    '--js-flags=--expose-gc', '--enable-precise-memory-info', `--user-data-dir=${profile}`, `--window-size=${fenetre}`,
    `--virtual-time-budget=${+process.env.BUDGET_MS || 1200000}`, '--dump-dom', url]
  const proc = spawn(CHROME, args, { stdio: ['ignore', 'pipe', 'ignore'] })
  let out = ''
  proc.stdout.setEncoding('utf8')
  proc.stdout.on('data', d => { out += d })
  const t0 = Date.now()
  // Garde-fou en temps réel : Chrome et ses processus fils sont arrêtés au bout de 20 minutes.
  const guard = setTimeout(() => spawn('taskkill', ['/F', '/T', '/PID', String(proc.pid)], { stdio: 'ignore' }), 20 * 60 * 1000)
  const code = await new Promise(r => proc.once('exit', r))
  clearTimeout(guard)
  for (let i = 0; i < 20; i++) {
    try { rmSync(profile, { recursive: true, force: true }); break } catch { await sleep(300) }
  }
  return { html: out, code, secondes: Math.round((Date.now() - t0) / 1000) }
}

// Connexion DevTools minimale (comme scripts/verif-mission.mjs) : send(méthode, paramètres) → résultat.
function connect(url) {
  const ws = new WebSocket(url)
  let id = 0
  const pending = new Map()
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data)
    if (!m.id || !pending.has(m.id)) return
    const { ok, ko } = pending.get(m.id)
    pending.delete(m.id)
    m.error ? ko(new Error(m.error.message)) : ok(m.result)
  }
  return {
    ws,
    ready: new Promise((ok, ko) => { ws.onopen = ok; ws.onerror = ko }),
    send: (method, params = {}) => new Promise((ok, ko) => {
      const i = ++id
      pending.set(i, { ok, ko })
      ws.send(JSON.stringify({ id: i, method, params }))
    }),
  }
}

// Même mesure en temps réel (--temps-reel) : Chrome sans interface sans temps virtuel, page pilotée par le protocole
// DevTools, lue quand son titre dit la mesure finie ou en erreur (20 minutes au plus). Port choisi par Chrome
// (--remote-debugging-port=0, relu dans DevToolsActivePort) : jamais un port fixe, qui pourrait désigner le navigateur
// d'une autre session. Chrome est fermé et son profil supprimé dans tous les cas.
async function dumpMemtestTempsReel(url, gl, fenetre = tailleFenetre()) {
  const profile = mkdtempSync(join(tmpdir(), 'memtest-'))
  const proc = spawn(CHROME, ['--headless=new', ...gl, '--hide-scrollbars', '--mute-audio', '--js-flags=--expose-gc',
    '--enable-precise-memory-info', `--user-data-dir=${profile}`, `--window-size=${fenetre}`, '--remote-debugging-port=0',
    'about:blank'], { stdio: 'ignore' })
  const t0 = Date.now()
  let c = null, html = ''
  try {
    const portFile = join(profile, 'DevToolsActivePort')
    let port = ''
    for (let i = 0; i < 150 && !port; i++) {
      await sleep(100)
      if (existsSync(portFile)) port = readFileSync(portFile, 'utf8').split('\n')[0].trim()
    }
    if (!port) throw new Error('Chrome sans interface : DevToolsActivePort introuvable')
    const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()
    c = connect(targets.find(t => t.type === 'page').webSocketDebuggerUrl)
    await c.ready
    const evaluate = async expression => (await c.send('Runtime.evaluate', { expression, returnByValue: true })).result.value
    await c.send('Page.navigate', { url })
    while (Date.now() - t0 < 20 * 60 * 1000) {
      await sleep(1000)
      const title = await evaluate('document.title').catch(() => '')   // page en cours de chargement
      if (title === 'memtest:fini' || title === 'memtest:erreur') break
    }
    html = await evaluate('document.documentElement.outerHTML')
  } finally {
    if (c) { try { await Promise.race([c.send('Browser.close'), sleep(2000)]) } catch { /* déjà fermé */ } c.ws.close() }
    await new Promise(r => { if (proc.exitCode !== null) r(); else { proc.once('exit', r); setTimeout(r, 3000) } })
    if (proc.exitCode === null) spawn('taskkill', ['/F', '/T', '/PID', String(proc.pid)], { stdio: 'ignore' })
    for (let i = 0; i < 20; i++) {
      try { rmSync(profile, { recursive: true, force: true }); break } catch { await sleep(300) }
    }
  }
  return { html, code: proc.exitCode, secondes: Math.round((Date.now() - t0) / 1000) }
}

function gitState(repo) {
  try {
    const head = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: repo, encoding: 'utf8' }).trim()
    const dirty = execFileSync('git', ['status', '--porcelain', '--untracked-files=no'], { cwd: repo, encoding: 'utf8' }).trim()
    return dirty ? head + ' (modifié)' : head
  } catch { return null }
}

// Options qui nomment un fichier des annexes. Écrite sans son nom (« --menu », ou « --menu x.json » avec une espace),
// une telle option n'était pas lue par main : rien n'était comparé ni copié, et le code de sortie restait 0, un succès
// par défaut ; avec un nom vide (« --menu= »), l'erreur ne venait qu'une fois la mesure faite, et --annexe= n'écrivait
// rien. → celles d'argv à qui le nom manque, telles qu'écrites ; main les refuse avant toute mesure.
const OPTIONS_A_ANNEXE = ['annexe', 'comparer', 'menu']
export function optionsSansNom(argv) {
  return argv.filter(a => OPTIONS_A_ANNEXE.some(n => a === `--${n}` || a === `--${n}=`))
}

async function main(argv) {
  const sansNom = optionsSansNom(argv)
  if (sansNom.length) {
    console.error(`memtest : ${sansNom.join(', ')} sans nom d'annexe (attendu : ` +
      `${sansNom.map(a => `${a.replace(/=$/, '')}=<nom>.json`).join(', ')}, un fichier de docs/superpowers/specs/annexes) ; rien n'est mesuré`)
    return 2
  }
  const repo = join(dirname(fileURLToPath(import.meta.url)), '..')
  const opt = name => { const a = argv.find(x => x === '--' + name || x.startsWith(`--${name}=`)); return a === undefined ? null : a.includes('=') ? a.slice(a.indexOf('=') + 1) : true }
  const images = +opt('images') || 3
  const qualite = typeof opt('qualite') === 'string' ? opt('qualite') : ''
  const base = process.env.BASE_URL || 'http://localhost:5173/'
  const url = memtestUrl(base, { images, qualite, precompilation: !opt('sans-precompilation') })
  const tempsReel = !!opt('temps-reel')
  const gl = opt('gpu') ? GPU : SWIFTSHADER
  // --lignes=<hauteur> : fenêtre de Chrome en 16:9 à cette hauteur (optionsFenetre ; relecture de N2), dite dans le relevé
  const { fenetre, mention, erreur: lignesIllisibles } = optionsFenetre(argv)
  if (lignesIllisibles) { console.error(lignesIllisibles); return 2 }
  const rendu = `${opt('gpu') ? 'carte graphique' : 'SwiftShader'} (Chrome sans interface, ${tempsReel ? 'temps réel' : 'temps virtuel'})` + mention

  console.log(`memtest : ${url} (${rendu})`)
  // Sur un serveur froid, un nouvel essai (measureWithRetry) : la durée est celle de la dernière mesure, essais leur nombre
  const { code, secondes, dump, essais } = await measureWithRetry(() => (tempsReel ? dumpMemtestTempsReel : dumpMemtest)(url, gl, fenetre))
  const result = {
    date: new Date().toISOString(), commit: gitState(repo), url, rendu,
    images, qualite: dump.qualite || qualite || null, duree_s: secondes, essais, etat: dump.title, etapes: dump.etapes,
  }
  mkdirSync(join(repo, 'shots'), { recursive: true })
  const stamp = result.date.replace(/[:.]/g, '-').slice(0, 19)
  const file = resolve(repo, 'shots', `memtest-${stamp}.json`)
  writeFileSync(file, JSON.stringify(result, null, 2) + '\n')

  console.log('étape'.padEnd(15), 'géom.'.padStart(7), 'text.'.padStart(7), 'prog.'.padStart(6), 'appels'.padStart(7), 'triangles'.padStart(10), 'tas Mo'.padStart(7))
  for (const e of dump.etapes) {
    if (e.erreur) { console.log(e.etape.padEnd(15), 'ERREUR :', e.erreur); continue }
    console.log(e.etape.padEnd(15), String(e.geometries).padStart(7), String(e.textures).padStart(7), String(e.programmes).padStart(6),
      String(e.appels).padStart(7), String(e.triangles).padStart(10), String(e.tasMo).padStart(7))
  }
  const mod = dump.etapes.find(e => Number.isFinite(e.geometriesModeles))
  if (mod) console.log(`modèles chargés (gardés pour la session une fois dessinés) : ${mod.geometriesModeles} géométries, ${mod.texturesModeles} textures`)
  const p = dump.etapes.find(e => e.etape === 'premiere-image' && !e.erreur)
  if (p) {
    console.log(`première image (${p.precompilation ? 'mission préparée et shaders compilés pendant le briefing' : 'sans précompilation, comme avant L7'}) : ` +
      `préparation ${p.preparationMs} ms (${p.programmesPreparation} programmes)` +
      (p.precompilation ? `, attente des shaders ${p.attenteShadersMs} ms` : '') +
      `, première image ${p.premiereImageMs} ms (${p.programmesPremiereImage} programmes), image suivante ${p.imageSuivanteMs} ms` +
      `, programmes des images suivantes ${p.programmesImagesSuivantes}` +
      (tempsReel ? '' : ' (temps virtuel : durées sans valeur, voir --temps-reel)'))
  }
  console.log(`résultat : ${file} (${secondes} s, Chrome sorti en ${code}${essais > 1 ? `, ${essais}e essai` : ''})`)
  if (dump.title !== 'memtest:fini') {
    console.error(`mesure inachevée : titre « ${dump.title || 'absent'} », ${dump.etapes.length} étape(s)${essais > 1 ? `, au ${essais}e essai` : ''}. Le serveur de dev tourne-t-il ? Sinon augmenter BUDGET_MS.`)
    return 1
  }

  const annexe = opt('reference') ? REFERENCE : typeof opt('annexe') === 'string' ? opt('annexe') : null
  if (annexe) {
    const dest = join(repo, 'docs', 'superpowers', 'specs', 'annexes', annexe)
    mkdirSync(dirname(dest), { recursive: true })
    copyFileSync(file, dest)
    console.log(`annexe : ${dest}`)
  }

  let ko = 0
  // --check : les seuils du §6 du lot 1 (checkMemtest), puis les budgets des missions du lot 3 (checkBudgets)
  if (opt('check')) {
    const crit = [...checkMemtest(dump.etapes, { qualite: result.qualite }),
      ...checkBudgets(dump.etapes, { qualite: result.qualite })]
    for (const c of crit) console.log(`${c.ok ? 'TENU  ' : 'ÉCHEC '} ${c.critere} : ${c.detail}`)
    const n = crit.filter(c => !c.ok).length
    console.log(n ? `${n} seuil(s) ou budget(s) dépassé(s) sur ${crit.length}` : `${crit.length} seuils et budgets tenus`)
    ko += n
  }

  // --check : puis les seuils des niveaux de détail du lot 5 (checkNiveaux ; plan du lot 5, tâche N2)
  if (opt('check')) {
    const crit = checkNiveaux(dump.etapes, { qualite: result.qualite })
    for (const c of crit) console.log(`${c.ok ? 'TENU  ' : 'ÉCHEC '} ${c.critere} : ${c.detail}`)
    const n = crit.filter(c => !c.ok).length
    console.log(n ? `${n} seuil(s) des niveaux dépassé(s) sur ${crit.length}` : `${crit.length} seuils des niveaux tenus`)
    ko += n
  }
  // --comparer=<annexe>.json : M6 (triangles, appels) à ±3 % de cette mesure des annexes (critère du lot 2, §5)
  if (typeof opt('comparer') === 'string') {
    const ref = JSON.parse(readFileSync(join(repo, 'docs', 'superpowers', 'specs', 'annexes', opt('comparer')), 'utf8'))
    if (ref.qualite !== result.qualite) console.log(`attention : référence en ${ref.qualite}, mesure en ${result.qualite}`)
    const crit = compareM6(dump.etapes, ref.etapes)
    for (const c of crit) console.log(`${c.ok ? 'TENU  ' : 'ÉCHEC '} ${c.critere} : ${c.detail}, contre ${opt('comparer')}`)
    ko += crit.filter(c => !c.ok).length
  }
  // --menu=<annexe>.json : le menu, à l'unité près, celui de cette mesure des annexes (compareMenu ; lot 3, sous-lot 3b)
  if (typeof opt('menu') === 'string') {
    const ref = JSON.parse(readFileSync(join(repo, 'docs', 'superpowers', 'specs', 'annexes', opt('menu')), 'utf8'))
    if (ref.qualite !== result.qualite) console.log(`attention : référence en ${ref.qualite}, mesure en ${result.qualite}`)
    const crit = compareMenu(dump.etapes, ref.etapes)
    for (const c of crit) console.log(`${c.ok ? 'TENU  ' : 'ÉCHEC '} ${c.critere} : ${c.detail}, contre ${opt('menu')}`)
    ko += crit.filter(c => !c.ok).length
  }
  return ko ? 1 : 0
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).then(code => process.exit(code), err => { console.error(err); process.exit(2) })
}
