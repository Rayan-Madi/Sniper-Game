import * as THREE from 'three'
import { chargeurGltf, outilsSquelette } from './gfx/gltf.js'
import { prefixeDe, composerClips } from './gfx/clips.js'
import { markShared, sharedResources } from './gfx/dispose.js'
import { preparerNiveaux, enregistrerPersonnage, geometriesDeNiveau, compterDessinees } from './gfx/niveaux.js'
import { progressOf } from './campaign/loading.js'

// ─── Chargement de personnages 3D (.glb) ────────────────────────────
// Chaque type de PNJ peut avoir un modèle (url) OU plusieurs (urls: [...])
// → un modèle est choisi aléatoirement à chaque apparition (variété).
// fitHeight : redimensionne automatiquement le modèle à cette hauteur (m).
// rotY      : corrige l'orientation si le modèle ne regarde pas vers +Z.
// anims     : mappe idle/walk aux noms des clips (si le modèle est animé).
//
// Pour ajouter les tiens : dépose le .glb d'origine dans modeles/sources/, déclare-le ici (son url : MODEL_DIR suivi du
// nom du fichier entre apostrophes, forme que relit scripts/modeles.mjs), puis lance « node scripts/modeles.mjs », qui
// écrit le modèle compressé dans public/models/. (Voir public/models/README.txt)
// Modèles 3D réalistes AVEC animations Idle/Walk intégrées (s'animent tout seuls).
// Trois pools, un par rôle (cibles, gardes, civils), et chaque modèle dans un seul. Sans casting, un PNJ tire son modèle
// dans le pool de son rôle (la foule du PvP). Les missions imposent à chaque cible le modèle de son portrait, quel que
// soit son pool, et écartent ses sosies du tirage des civils (spawnCharacter, options model et exclure ; spec du lot 3,
// §2 d, tâche A6) : la règle « aucun modèle partagé » vaut désormais par mission (src/campaign/missions/).

// Chemin RELATIF à la page (BASE_URL vaut '/' en dev, './' dans le build) :
// un chemin absolu, commençant par /models/, devient file:///C:/models/... sous Electron.
const MODEL_DIR = import.meta.env.BASE_URL + 'models/'

export const MODELS = {
  // CIBLES (criminels importants), hommes et femmes
  // mafia_boss.glb, malgré son nom, est un soldat en tenue « vanguard », pas le boss : le colonel Kessler (M5) et les
  // gardes de la base (M4).
  // tints = variations de teinte subtiles (multiplie la texture) + heightVar = tailles
  // variées → plus jamais deux ennemis strictement identiques côte à côte
  target: {
    fitHeight: 1.85, rotY: 0, heightVar: 0.07, anims: { idle: 'Idle', walk: 'Walk' },
    tints: [0xffffff, 0xe6ecff, 0xffe9df, 0xe2f2e2, 0xf2e2ee],
    variants: [
      { url: MODEL_DIR + 'gangster_man_01.glb' },
      { url: MODEL_DIR + 'mafia_boss.glb' },
      { url: MODEL_DIR + 'mafia_woman_01.glb' },
    ],
  },
  // GARDES : un modèle, aux teintes d'uniforme légèrement différentes (Halder, en M4, a ce modèle)
  guard: {
    url: MODEL_DIR + 'mafia_henchman.glb', fitHeight: 1.85, rotY: 0, heightVar: 0.06,
    tints: [0xffffff, 0xdde6f5, 0xf0e4d6, 0xd9ead9],
    anims: { idle: 'Idle', walk: 'Walk' },
  },
  // CIVILS (figurants), déclinés en couleurs et en tailles ; des cibles ont aussi ces modèles (les frères de M2, Mira,
  // Verne, le commanditaire de M6), et leur mission écarte leurs sosies, sauf la foule de M6 (seul son comportement
  // trahit le commanditaire)
  civilian: {
    fitHeight: 1.8, rotY: 0, heightVar: 0.12, anims: { idle: 'Idle', walk: 'Walk' },
    tints: [0xffffff, 0xccbbaa, 0xaabbcc, 0xbbaacc, 0xccaa99],
    variants: [
      { url: MODEL_DIR + 'gangster_man_02.glb' },
      { url: MODEL_DIR + 'mafia_woman_02.glb' },
      { url: MODEL_DIR + 'mafia_woman_03.glb' },
    ],
  },
}

// Rotations des 18 clips communs, une seule copie pour les sept modèles (pipeline des modèles, scripts/modeles.mjs ;
// spec du lot 5 §3.3) : chargées avec les modèles et composées avec les clips de chacun (src/gfx/clips.js).
export const CLIPS_COMMUNS = MODEL_DIR + 'animations/clips_mixamo.glb'

const cache = {}   // type -> [ {scene, animations, cfg, rang} ], les modèles chargés, rangés dans l'ordre de MODELS
// SkeletonUtils.clone, importé à la demande avec le chargeur (src/gfx/gltf.js) : posé avant qu'un modèle entre dans
// cache, donc avant tout spawnCharacter qui trouve un modèle à cloner.
let cloneSkinned = null

// URL des modèles chargés pour un type, dans l'ordre du pool (relecture, tests).
export function poolUrls(type) { return (cache[type] || []).map(p => p.cfg.url) }

// Modèle chargé désigné par son fichier (« mafia_woman_02 », « mafia_woman_02.glb » ou son adresse), cherché dans
// tous les pools, sans tirage au hasard : { scene, animations, cfg, type } (la scène reste partagée : à cloner), ou
// null s'il n'est pas chargé. Pour la sonde de lisibilité (route ?sonde=1 de main.js), qui pose les modèles imposés de
// la spec du lot 3, dont deux hors du pool de leur rôle : Verne chez les civils, Halder chez les gardes ; et pour le
// casting des missions (spawnCharacter, option model).
const fichierDe = v => String(v || '').split(/[?#]/)[0].split('/').pop().replace(/\.glb$/i, '')
export function loadedModel(nom) {
  const fichier = fichierDe(nom)
  if (!fichier) return null
  for (const [type, pool] of Object.entries(cache)) {
    const p = pool.find(x => fichierDe(x.cfg.url) === fichier)
    if (p) return { scene: p.scene, animations: p.animations, cfg: p.cfg, type }
  }
  return null
}

// L'adresse du modèle du jeu désigné par son fichier (déclaré dans MODELS, chargé ou non), sinon undefined.
function urlDeclaree(nom) {
  const fichier = fichierDe(nom)
  return fichier ? TOUS_LES_MODELES.find(u => fichierDe(u) === fichier) : undefined
}
const modeleDeclare = nom => urlDeclaree(nom) !== undefined

// Ressources des modèles chargés (géométries et textures distinctes, marquées partagées) : le renderer les garde pour
// la session dès qu'un personnage les a dessinées. Relevées par la route ?memtest=1 et publiées avec chaque relevé :
// le critère « partie complète » les ajoute au menu de départ (spec du lot 1, §6 reformulé le 9 octobre 2026, §8), sans
// nombre écrit en dur qu'un modèle ajouté ou compressé fausserait. Les géométries des niveaux de détail
// (src/gfx/niveaux.js) n'ont pas de place dans les scènes des modèles : elles sont comptées à part, partagées et gardées
// comme celles du LOD0 dès qu'un personnage les a dessinées (plan du lot 5, tâche N2). dessinees : combien de ces
// géométries le renderer a déjà dessinées (celles qu'il garde) ; avec les niveaux, cela dépend des vues.
export function modelResources() {
  const scenes = Object.values(cache).flat().map(p => p.scene)
  const geometries = geometriesDeNiveau(scenes)
  for (const s of scenes) s.traverse(o => { if (o.geometry) geometries.push(o.geometry) })
  const niveaux = { traverse: f => { for (const geometry of geometries) f({ geometry }) } }
  return { ...sharedResources([...scenes, niveaux]), dessinees: compterDessinees(geometries) }
}

// Liste des variantes d'un type, chacune avec sa config (héritée du type)
function variantsFor(type, cfg) {
  const base = { ...cfg }; delete base.variants
  if (cfg.variants) return cfg.variants.map(v => ({ ...base, ...v }))
  return cfg.url ? [{ ...base }] : []
}

// ─── Chargement par ensembles (spec du lot 1 §4.4 ; spec du lot 5 §3.5, plan, tâche D1) ─────────────────────────────
// Un ensemble : les modèles qu'une mission ou une manche peut tirer (modelesDeLaMission, modelesDuPvp :
// src/campaign/modeles.js), plus le fichier des clips communs, dont chacun a besoin. Une mission ou une manche lancée
// avant la fin du sien attend derrière l'écran PRÉPARATION DU DOSSIER (campaign/loading.js), sinon ses PNJ seraient
// procéduraux.

// Chaque modèle déclaré, par son adresse : son type (son pool), sa configuration (héritée du type) et son rang dans
// MODELS, qui range chaque pool quel que soit l'ordre d'arrivée (en PvP, les deux machines tirent avec la même graine).
const DECLARES = new Map()
for (const [type, cfg] of Object.entries(MODELS)) {
  for (const vcfg of variantsFor(type, cfg)) DECLARES.set(vcfg.url, { type, cfg: vcfg, rang: DECLARES.size })
}

// Les sept modèles, dans l'ordre de MODELS (preloadCharacters ; la route ?memtest=1 et les captures de référence).
export const TOUS_LES_MODELES = [...DECLARES.keys()]

// Fichiers demandés (les modèles et celui des clips communs), par adresse : { suivi, promesse, etat }. suivi :
// { loaded, total, done } pour l'avancement (progressOf ; total vaut 0 quand la réponse ne donne pas sa taille) ;
// promesse : tenue à la fin, jamais rejetée (sa valeur, null en échec) ; etat : 'route', 'charge' ou 'echec'. Un
// fichier en route ou chargé n'est jamais redemandé ; un fichier en échec l'est par l'ensemble suivant qui le contient.
const fichiers = new Map()
const PAS_DEMANDE = { suivi: { loaded: 0, total: 0, done: false } }

// Le fichier url, demandé par charger(progres) s'il n'est ni en route ni chargé. La valeur de charger devient celle du
// fichier ; un rejet en fait un échec, écrit « [characters] échec » (que la fumée du livrable compte).
function demander(url, charger) {
  const deja = fichiers.get(url)
  if (deja && deja.etat !== 'echec') return deja
  const f = { suivi: { loaded: 0, total: 0, done: false }, etat: 'route', promesse: null }
  fichiers.set(url, f)
  const progres = e => { f.suivi.loaded = e.loaded; f.suivi.total = e.lengthComputable ? e.total : 0 }
  f.promesse = charger(progres).then(
    valeur => { f.etat = 'charge'; return valeur },
    e => { console.warn('[characters] échec', url, e); f.etat = 'echec'; return null },
  ).finally(() => { f.suivi.done = true })
  return f
}

// Le fichier des clips communs : ses clips, null en échec.
function clipsCommuns(chargeur) {
  return demander(CLIPS_COMMUNS, progres => chargeur.then(c => c.loadAsync(CLIPS_COMMUNS, progres)).then(gltf => gltf.animations))
}

// Un modèle, composé avec les clips communs (src/gfx/clips.js) avant d'entrer dans son pool, à son rang, et d'être
// annoncé chargé (« [characters] chargé », que scripts/capture-mission.mjs compte avant de cliquer). Échecs :
// - le modèle (fichier, ou import du chargeur ou de SkeletonUtils) : hors de son pool, personnage de secours à sa place ;
// - le fichier des clips communs : le modèle reste, ses clips réduits aux hanches écartés (Idle partout, chute
//   procédurale à la mort) ; ce n'est pas un modèle en échec (data-modeles, publishLoaded) ;
// - ses niveaux de détail (src/gfx/niveaux.js, prêts avant qu'un personnage soit cloné) : le modèle reste, au LOD0.
function chargerModele(url, chargeur, communs, outils) {
  const { type, cfg, rang } = DECLARES.get(url)
  return demander(url, async progres => {
    const gltf = await (await chargeur).loadAsync(url, progres)
    const animations = composerClips(gltf.animations, (await communs.promesse) || [], prefixeDe(gltf.scene))
    cloneSkinned = (await outils).clone
    await preparerNiveaux(gltf).catch(e => console.warn('[characters] échec', url, '(niveaux de détail)', e))
    console.log('[characters] chargé:', type, url)
    const pool = cache[type] || (cache[type] = [])
    pool.push({ scene: prepareModel(gltf.scene), animations, cfg, rang })
    pool.sort((a, b) => a.rang - b.rang)
    return true
  })
}

// Charge un ensemble de modèles (leurs adresses, celles de MODELS), par le chargeur importé à la demande
// (src/gfx/gltf.js : GLTFLoader et décodeur meshopt hors du JS de démarrage), avec le fichier des clips communs, une
// fois pour la session. Dédoublonne les fichiers en route ou chargés ; une adresse que MODELS ne déclare pas n'est
// jamais demandée et compte comme un échec. Promesse tenue quand chacun est chargé ou en échec, jamais rejetée ; à sa
// fin, l'ensemble est publié sur <html> (publishLoaded). L'ensemble vide : rien à faire, rien de publié.
export function chargerModeles(urls) {
  const ensemble = [...new Set(urls)]
  if (!ensemble.length) return Promise.resolve()
  const aCharger = ensemble.filter(u => { const f = fichiers.get(u); return !f || f.etat === 'echec' })
  const modeles = aCharger.filter(u => DECLARES.has(u))
  for (const u of aCharger) if (!DECLARES.has(u)) demander(u, () => Promise.reject(new Error('modèle que MODELS ne déclare pas')))
  if (modeles.length) {
    const chargeur = chargeurGltf()
    const outils = outilsSquelette()
    outils.catch(() => {})   // un échec est dit par chaque modèle qui l'attend, jamais en rejet non traité
    const communs = clipsCommuns(chargeur)
    for (const u of modeles) chargerModele(u, chargeur, communs, outils)
  }
  const commun = fichiers.get(CLIPS_COMMUNS)
  return Promise.all([commun && commun.promesse, ...ensemble.map(u => fichiers.get(u).promesse)])
    .then(([, ...valeurs]) => publishLoaded(ensemble.filter((u, i) => valeurs[i]).length, ensemble.filter((u, i) => !valeurs[i])))
}

// Les sept modèles (TOUS_LES_MODELES) : tout ce que le jeu chargeait au démarrage avant le chargement à la demande.
export function preloadCharacters() { return chargerModeles(TOUS_LES_MODELES) }

// Fichiers d'un ensemble pour son attente et son avancement : celui des clips communs (une fois demandé) et ses
// modèles ; un modèle jamais demandé compte comme un fichier pas commencé. L'ensemble vide n'en a aucun.
function fichiersDe(urls) {
  const ensemble = [...new Set(urls)]
  if (!ensemble.length) return []
  const commun = fichiers.get(CLIPS_COMMUNS)
  return [...(commun ? [commun] : []), ...ensemble.map(u => fichiers.get(u) || PAS_DEMANDE)]
}

// Vrai quand chaque fichier de l'ensemble est chargé ou en échec : départ immédiat, sans écran ni attente. Un modèle
// jamais demandé ne l'est pas ; l'ensemble vide l'est.
export function modelesPrets(urls) { return fichiersDe(urls).every(f => f.suivi.done) }

// Avancement de l'ensemble, de 0 à 1 : par octets reçus si chaque réponse donne sa taille, sinon par fichiers
// (progressOf). 1 seulement quand tout est fini ; 1 aussi pour l'ensemble vide.
export function avancementModeles(urls) { return progressOf(fichiersDe(urls).map(f => f.suivi)) }

// Adaptateurs de waitForCharacters et startWhenReady (campaign/loading.js), qui les appellent sans argument : un
// ensemble, par défaut tout ce qui a été demandé jusque-là (rien : prêt, à 1, promesse tenue). Une adresse que MODELS
// ne déclare pas, gardée en échec par chargerModeles, n'est pas un modèle demandé : elle ne compte pas.
const demandes = () => [...fichiers.keys()].filter(u => DECLARES.has(u))
// Promesse tenue quand chaque fichier demandé de l'ensemble, et celui des clips communs, est chargé ou en échec, jamais
// rejetée. Elle attend sans rien demander ni redemander (relecture de D1) : un fichier en échec n'est redemandé que par
// chargerModeles (D2 : au repos du menu et au clic), jamais par l'attente d'une mission ou d'une manche, dont le
// rechargement pourrait finir après ses 20 s, en pleine phase de jeu (spec du lot 5 §3.5). Un fichier jamais demandé
// n'a rien à attendre.
export function charactersReady(urls = demandes()) {
  return Promise.all(fichiersDe(urls).map(f => f.promesse)).then(() => {})
}
export function charactersSettled(urls = demandes()) { return modelesPrets(urls) }
export function charactersProgress(urls = demandes()) { return avancementModeles(urls) }

// Fin du chargement d'un ensemble, publiée sur <html> pour la fumée du livrable Electron (spec du lot 5 §3.2,
// scripts/fumee.mjs) : un build n'a pas les accroches de développement (__mission). data-modeles : nombre de modèles de
// l'ensemble chargés ; data-modeles-echecs : ses URL en échec, séparées par des espaces (vide : aucun PNJ procédural
// faute de modèle). Le dernier ensemble fini l'emporte.
function publishLoaded(charges, echecs) {
  if (typeof document === 'undefined') return
  const html = document.documentElement
  html.dataset.modeles = String(charges)
  html.dataset.modelesEchecs = echecs.join(' ')
}

// Modèle chargé, une fois pour toutes. Certains .glb (ex : gangster_man_02) exportent le matériau du CORPS en
// « transparent » alors qu'il est 100 % opaque : il rendrait en alpha-blending et le cou, le torse paraîtraient
// fantomatiques. On force l'opacité de tout matériau marqué transparent dont l'opacité vaut 1 (les cheveux, eux, sont
// à opacity 0, réellement transparents : on n'y touche pas). Puis tout est marqué partagé (spec du lot 1 §4.2) :
// géométries, matériaux et textures servent à toutes les instances (SkeletonUtils.clone les reprend par référence) et
// ne sont jamais libérés avec un PNJ.
function prepareModel(root) {
  root.traverse(o => {
    if (!o.isMesh) return
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (m && m.transparent && m.opacity >= 0.99) {
        m.transparent = false; m.depthWrite = true; m.needsUpdate = true
      }
    }
  })
  return markShared(root)
}

// Personnages écartés hors champ (spec du lot 1 §4.3). three calcule la sphère englobante d'un maillage animé une
// seule fois, sur sa première pose : un bras ou une jambe qui en sort faisait disparaître le personnage en bord
// d'écran, d'où frustumCulled = false jusqu'ici (tous dessinés, même derrière la caméra). Chaque instance reçoit une
// sphère généreuse, calculée une fois : centre à mi-hauteur (au-dessus du centre de la boîte de repos), rayon de 1,25
// fois la hauteur d'ajustement. Elle est posée dans le repère du parent du modèle (pieds à y = 0), puis ramenée dans
// celui de chaque maillage animé : elle suit ensuite le PNJ, qui ne déplace que son groupe.
// Pourquoi 1,25 et non 0,75 (spec) : mesuré sommet par sommet sur les sept modèles, 25 images par clip joué, la marche
// tient dans 0,75, mais Dance (la foule de M6 et du PvP) en sort de 43 cm, Death (le corps reste 8 s) de 78 cm et Look
// de quelques millimètres. À 1,25, tous les clips joués tiennent avec au moins 11 cm de marge.
const CULL_RADIUS = 1.25
function setCullSpheres(model, height, cx, cz) {
  model.updateMatrixWorld(true)   // le modèle n'a pas encore de parent : matrixWorld mène au repère de son futur parent
  const center = new THREE.Vector3(cx, height / 2, cz)
  model.traverse(o => {
    if (!o.isSkinnedMesh) return
    const toLocal = o.matrixWorld.clone().invert()
    o.boundingSphere = new THREE.Sphere(center.clone().applyMatrix4(toLocal),
      height * CULL_RADIUS / o.matrixWorld.getMaxScaleOnAxis())
    o.frustumCulled = true
  })
}

// Instance clonée d'un modèle chargé + mixer : un modèle tiré au hasard dans le pool de type, puis sa taille et sa
// teinte. null sans modèle à cloner : le PNJ prend le personnage de secours (makePerson, npc.js).
// Casting (spec du lot 3, §2 d, approche B ; plan du lot 3a, tâche A6), options :
//   model           le modèle imposé, par son fichier (« mafia_woman_02 », « mafia_woman_02.glb » ou son adresse),
//                   cherché dans tous les pools (Verne est dans celui des civils, Halder dans celui des gardes), sans
//                   tirage ; il garde la configuration de son pool (hauteur, variation de taille, teintes, animations)
//   strict          une erreur plutôt qu'une retombée en silence : un modèle imposé ou exclu que MODELS ne déclare pas, un
//                   maillage de teinteMaillage que le modèle n'a pas. Sans strict, un modèle imposé inconnu retombe sur un
//                   modèle tiré dans le pool de type (la règle de l'ancienne option match), et un maillage inconnu est
//                   ignoré.
//   teinte          la teinte du modèle entier, sans tirage ; 0xffffff : sa texture telle quelle (matériaux du modèle)
//   teinteMaillage  { nom du maillage: teinte } : la teinte de ces maillages seulement (le polo de Marc, Ch01_Shirt), sur
//                   une copie de leur matériau, à l'instance ; elle remplace, pour eux, la teinte du modèle entier
//   exclure         les modèles écartés du tirage (les sosies des cibles parmi les civils d'une mission) : un seul tirage,
//                   parmi les autres modèles du pool
// Tirage parmi les modèles déclarés, jamais parmi ceux chargés (spec du lot 5 §3.5 ; plan, tâche D1) : le pool que
// MODELS déclare pour le rôle, moins les exclus, comme le lit modelesDeLaMission (src/campaign/modeles.js). Le modèle
// tiré, ou imposé, est pris s'il est chargé ; sinon null (le personnage de secours, jamais le visage d'un autre) :
// fichier en échec ou chargement inachevé (attente de 20 s au plus, campaign/loading.js), une mission ne plante pas sur
// un fichier manquant. Le tirage ne dépend donc pas de ce que la session a chargé (captures, PvP). Une fois un ensemble
// demandé (chargerModeles), un modèle qu'aucun ensemble n'a demandé est, en mode strict, une erreur qui le nomme :
// l'ensemble de la mission l'a oublié ; sans strict, null. Avant tout chargement, le jeu n'a aucun modèle : null partout
// (le personnage de secours, comme un jeu sans fichier GLB).
// Sans option, rien ne change, au tirage près : le PvP tire sa foule et l'avatar du contre-tueur avec une graine que
// partagent les deux machines (pvp.js), et un tirage de plus, ou un objet three de plus (three tire au hasard
// l'identifiant de chaque objet, matériau ou squelette qu'il crée), les ferait diverger (tests/pvp/tirages.test.js).
export function spawnCharacter(type, opts = {}) {
  const { strict = false, teinte, teinteMaillage, exclure } = opts
  if (strict) {
    for (const nom of [opts.model, ...(exclure || [])]) {
      if (nom !== undefined && !modeleDeclare(nom)) throw new Error(`[characters] modèle inconnu : « ${nom} »`)
    }
  }
  let url
  if (opts.model !== undefined && modeleDeclare(opts.model)) {
    url = urlDeclaree(opts.model)
  } else {
    const exclus = new Set((exclure || []).map(fichierDe))
    const candidats = variantsFor(type, MODELS[type] || {}).map(v => v.url).filter(u => !exclus.has(fichierDe(u)))
    if (!candidats.length) return null
    url = candidats[Math.floor(Math.random() * candidats.length)]
  }
  const pick = (cache[DECLARES.get(url).type] || []).find(p => p.cfg.url === url)
  if (!pick) {
    if (strict && fichiers.size && !fichiers.has(url)) {
      throw new Error(`[characters] modèle jamais demandé : « ${fichierDe(url)} » (absent des ensembles chargés)`)
    }
    return null
  }
  const cfg = pick.cfg
  // Maillages à teinter à part : chacun doit exister dans le modèle (cherché sur sa scène partagée, avant le clone)
  if (teinteMaillage && strict) {
    const noms = new Set()
    pick.scene.traverse(o => { if (o.isMesh) noms.add(o.name) })
    for (const nom of Object.keys(teinteMaillage)) {
      if (!noms.has(nom)) throw new Error(`[characters] maillage inconnu : « ${nom} » dans ${fichierDe(cfg.url)}`)
    }
  }
  const model = cloneSkinned(pick.scene)
  if (cfg.rotY) model.rotation.y = cfg.rotY

  // Variation de taille aléatoire (foule moins uniforme)
  const fit = (cfg.fitHeight || 0) * (1 + (cfg.heightVar ? (Math.random() - 0.5) * cfg.heightVar : 0))

  // Auto-fit : redimensionne à fitHeight et pose les pieds au sol (y=0)
  let culled = false
  if (fit) {
    model.updateMatrixWorld(true)
    const box = new THREE.Box3().setFromObject(model)
    const size = new THREE.Vector3(); box.getSize(size)
    const h = size.y || 1
    const s = fit / h
    model.scale.multiplyScalar(s)
    model.updateMatrixWorld(true)
    const box2 = new THREE.Box3().setFromObject(model)
    model.position.y -= box2.min.y                     // pieds au sol
    const c = box2.getCenter(new THREE.Vector3())
    setCullSpheres(model, fit, c.x, c.z)
    culled = true
  } else if (cfg.scale) {
    model.scale.setScalar(cfg.scale)
  }

  // Teinte de vêtements, imposée ou tirée au hasard (variété de la foule à partir d'un seul modèle). La teinte blanche
  // laisse la texture telle quelle : l'instance garde alors les matériaux du modèle (partagés). Une autre teinte, celle
  // du modèle entier ou celle d'un maillage (teinteMaillage), copie le matériau du maillage, qui est à l'instance et sera
  // libéré avec elle (NPC.dispose) ; la copie garde les textures du modèle (Material.copy les reprend par référence),
  // mais pas la marque « partagé » que Material.clone recopie avec userData.
  let tint = null
  if (teinte !== undefined) tint = teinte
  else if (cfg.tints && cfg.tints.length) tint = cfg.tints[Math.floor(Math.random() * cfg.tints.length)]
  const recolor = tint != null && tint !== 0xffffff
  model.traverse(o => {
    if (o.isMesh) {
      o.castShadow = true
      if (!culled) o.frustumCulled = false   // sans sphère d'instance (modèle sans fitHeight) : toujours dessiné
      const couleur = teinteMaillage && Object.hasOwn(teinteMaillage, o.name) ? teinteMaillage[o.name] : recolor ? tint : null
      if (couleur != null) {
        o.material = o.material.clone()
        delete o.material.userData.shared
        o.material.color = new THREE.Color(couleur)
      }
    }
  })

  const mixer = new THREE.AnimationMixer(model)
  const actions = {}
  for (const clip of pick.animations) actions[clip.name] = mixer.clipAction(clip)
  const firstAction = pick.animations.length ? mixer.clipAction(pick.animations[0]) : null

  // Pas d'animation fournie ET pas noRig ? On articule le squelette nous-mêmes.
  // (noRig = modèle réaliste laissé en pose statique propre)
  const rig = (!firstAction && !cfg.noRig) ? findBones(model) : null
  // Inscrit au choix des niveaux de détail (src/gfx/niveaux.js), quel que soit son rôle : PNJ des missions, foule et
  // avatar du PvP, tous par ici. Sans hauteur d'ajustement, il reste au LOD0.
  enregistrerPersonnage(model, { hauteur: fit })
  return { model, mixer, actions, firstAction, rig, cfg }
}

// ─── Animation procédurale du squelette (si le .glb n'a pas de clips) ──
const BONE_EXCLUDE = /twist|hand|finger|thumb|index|middle|pinky|ring\d|vol|socket|fx|_ik|ik_|toe|ball|_end|end_|eye|jaw|ribbon|helper|ctrl|prop|weapon|root/i

// Repère les os jambe/bras (gère Unreal, Valve Biped, Mixamo)
function findBones(model) {
  const rig = {}
  model.traverse(o => {
    const raw = o.name || ''
    if (!raw) return
    const n = raw.toLowerCase()
    if (BONE_EXCLUDE.test(n)) return
    const left  = n.includes('left')  || n.includes('_l_') || n.endsWith('_l')
    const right = n.includes('right') || n.includes('_r_') || n.endsWith('_r')
    const side = left ? 'L' : right ? 'R' : null
    if (!side) return
    let part = null
    if (n.includes('upperarm')) part = 'upperArm'
    else if (n.includes('forearm') || n.includes('lowerarm')) part = 'lowerArm'
    else if (n.includes('thigh') || n.includes('upleg') || n.includes('upperleg')) part = 'upperLeg'
    else if (n.includes('calf') || n.includes('shin') || n.includes('lowerleg') ||
             (n.includes('leg') && !n.includes('upleg') && !n.includes('upperleg'))) part = 'lowerLeg'
    else if (n.includes('arm') && !n.includes('forearm')) part = 'upperArm'
    if (!part) return
    const key = part + side
    if (!rig[key]) { rig[key] = o; o.userData._restQ = o.quaternion.clone() }
  })
  return rig
}

function setBone(bone, ang, axis) {
  if (!bone) return
  bone.quaternion.copy(bone.userData._restQ)
  if (axis === 'z') bone.rotateZ(ang)
  else if (axis === 'y') bone.rotateY(ang)
  else bone.rotateX(ang)
}

// Anime un rig détecté. moving = marche/course, sinon idle léger.
export function animateRig(rig, moving, t, axis = 'x') {
  if (!rig) return
  const spd = moving ? 9 : 1.4
  const amp = moving ? 0.55 : 0.06
  const s = Math.sin(t * spd) * amp
  setBone(rig.upperLegL,  s, axis); setBone(rig.upperLegR, -s, axis)
  setBone(rig.upperArmL, -s * 0.6, axis); setBone(rig.upperArmR, s * 0.6, axis)
  // genoux : légère flexion sur le retour de jambe
  if (rig.lowerLegL) setBone(rig.lowerLegL, moving ? Math.max(0, -s) * 0.8 : 0, axis)
  if (rig.lowerLegR) setBone(rig.lowerLegR, moving ? Math.max(0, s) * 0.8 : 0, axis)
}
