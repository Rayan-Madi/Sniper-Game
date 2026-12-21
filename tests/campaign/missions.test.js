import { describe, it, expect, vi } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { parseSync } from 'vite'

// Données de mission et ancres des cartes (spec du lot 3, §2 a, approche B ; plan du lot 3a, tâche A2). Chaque mission
// est décrite dans un module pur, src/campaign/missions/m1.js à m6.js (poste, zone, zoom, profil de caméra, casting,
// allure, marqueurs, fiche, fuite, sorties, abris, fenêtres, radio, fin ; le choix moral de M3, le convoi de M5),
// rempli avec les valeurs du jeu d'aujourd'hui. Sa carte (src/maps/) ne dit plus que son décor : son sol, son écho, sa
// pluie et ses ancres nommées (oeil, regard, zone, sorties, abris, places, cadenas, route). La mission cite les ancres
// de sa carte par leur nom : chaque ancre citée existe dans sa carte, de la bonne sorte.
//
// Témoin : avec les données de mission et les cartes d'avant la tâche (commit 71edf6a), qui ne rendent aucune ancre mais
// leurs champs épars (cameraPos, cameraTarget, spawnBounds, hiddenTarget, moralLock, convoy, sideExit, party,
// indoors), le contrat des ancres et la garde des cartes sont rouges pour les six missions (vus rouges). Les autres
// témoins sont plus bas, par mutation des données.

vi.mock('../../src/scene.js', async () => {
  const THREE = await import('three')
  return { scene: new THREE.Scene(), setLighting: () => {} }
})

const { scene } = await import('../../src/scene.js')
const { MAP_BUILDERS, clearMap } = await import('../../src/maps/index.js')
const { withSeed } = await import('../../src/gfx/memtest.js')
const { MAX_LEVEL } = await import('../../src/campaign/progress.js')
const { MISSIONS, EVENEMENTS, ACCESSOIRES_CONNUS, missionFor, ancresCitees, resoudreAncres, nombreDeCivils } = await import('../../src/campaign/missions/index.js')
const { CONDITIONS_DE_FIN } = await import('../../src/campaign/phase.js')
const { roleDePlace } = await import('../../src/campaign/party.js')

const ROOT = resolve(__dirname, '../..')
const DOSSIER = join(ROOT, 'src', 'campaign', 'missions')

// La carte de chaque mission, construite une fois (hasard à graine) sur une brume témoin, avec la brume et le ciel
// (fond) qu'elle laisse : depuis la tâche A3, la brume est celle du profil de sa mission, posée au montage (mountLevel),
// et la carte n'y touche plus.
const BRUME_TEMOIN = { temoin: 'la brume d\'avant la carte' }
const cartes = MAP_BUILDERS.map((build, i) => {
  scene.fog = BRUME_TEMOIN
  const info = withSeed(1000 + i, build)
  return { info, brume: scene.fog, fond: scene.background }
})
clearMap()
scene.fog = null

// Forme de chaque sorte d'ancre (voir l'en-tête de src/campaign/missions/index.js), relue ici sans le module. La garde
// « la copie des formes connaît chaque sorte que cite le module », plus bas, vérifie qu'elle n'en oublie aucune.
const fini = v => typeof v === 'number' && Number.isFinite(v)
const FORMES = {
  point: a => Array.isArray(a) && a.length === 3 && a.every(fini),
  zone: a => !!a && ['minX', 'maxX', 'minZ', 'maxZ'].every(k => fini(a[k])) && a.minX < a.maxX && a.minZ < a.maxZ,
  place: a => !!a && fini(a.x) && fini(a.z) && (a.assise === undefined || fini(a.assise)) &&
    (a.debout === undefined || (Array.isArray(a.debout) && a.debout.length === 2 && a.debout.every(fini))) &&
    (a.cap === undefined || fini(a.cap)),
  sortie: a => !!a && fini(a.x) && fini(a.z),
  abri: a => !!a && fini(a.x) && fini(a.z),
  route: a => !!a && fini(a.z) && fini(a.depart) && (a.sens === 1 || a.sens === -1),
}
// Les groupes d'ancres nommées d'une carte, et la sorte de leurs ancres. places, sorties et abris sont dans chaque carte
// (vides au besoin) ; zones (tâche 3b.4 du lot 3 : la zone d'une cible, d'un garde ou des civils) est facultatif, dans
// les seules cartes dont les missions en citent une ; points (tâche 3b.6 : le point d'appel d'une routine) aussi.
const GROUPES = { sorties: 'sortie', abris: 'abri', places: 'place', zones: 'zone', points: 'point' }
const GROUPES_OBLIGATOIRES = ['places', 'sorties', 'abris']
const AVEC_ARTICLE = { point: 'un point', zone: 'une zone', place: 'une place', sortie: 'une sortie', abri: 'un abri', route: 'une route' }

// Source d'index.js, en fins de ligne LF comme le dépôt le stocke (sous Windows, core.autocrlf peut l'extraire en CRLF).
const SOURCE_INDEX = readFileSync(join(DOSSIER, 'index.js'), 'utf8').replace(/\r\n/g, '\n')

// Les citations que range ancresCitees, lues dans son source : { sorte, groupe } pour chaque objet qui porte une sorte
// (groupe undefined : une ancre à la racine de la carte). Une sorte ou un groupe qui n'est pas un texte écrit en toutes
// lettres vaut null, pour que rien n'échappe à la lecture.
function citationsDuSource(source) {
  const { program, errors } = parseSync('index.js', source)
  if (errors.length) throw new Error(`index.js : analyse impossible (${errors[0].message})`)
  const fn = program.body.map(n => (n.type === 'ExportNamedDeclaration' ? n.declaration : n))
    .find(n => n && n.type === 'FunctionDeclaration' && n.id.name === 'ancresCitees')
  if (!fn) throw new Error('index.js : ancresCitees introuvable')
  const texte = v => (v.type === 'Literal' && typeof v.value === 'string' ? v.value : null)
  const out = []
  const walk = n => {
    if (Array.isArray(n)) return n.forEach(walk)
    if (!n || typeof n !== 'object') return
    if (n.type === 'ObjectExpression') {
      const p = new Map(n.properties.filter(x => x.type === 'Property' && !x.computed).map(x => [x.key.name ?? x.key.value, x.value]))
      if (p.has('sorte')) out.push({ sorte: texte(p.get('sorte')), groupe: p.has('groupe') ? texte(p.get('groupe')) : undefined })
    }
    for (const k in n) if (k !== 'parent') walk(n[k])
  }
  walk(fn.body)
  return out
}

// Ce que la copie ci-dessus ignore de ces citations : une sorte sans forme (FORMES) ou sans article (AVEC_ARTICLE), un
// groupe absent de GROUPES ou rangé ici sous une autre sorte.
function inconnuesDeLaCopie(citations) {
  const out = new Set()
  for (const { sorte, groupe } of citations) {
    if (sorte === null) { out.add('une sorte qui n\'est pas écrite en toutes lettres'); continue }
    if (!Object.hasOwn(FORMES, sorte)) out.add(`sorte ${sorte} : pas de forme ici (FORMES)`)
    if (!Object.hasOwn(AVEC_ARTICLE, sorte)) out.add(`sorte ${sorte} : pas d'article ici (AVEC_ARTICLE)`)
    if (groupe === null) out.add('un groupe qui n\'est pas écrit en toutes lettres')
    else if (groupe !== undefined && GROUPES[groupe] !== sorte) {
      out.add(`groupe ${groupe} : ${Object.hasOwn(GROUPES, groupe) ? `sorte ${GROUPES[groupe]} ici` : 'absent ici (GROUPES)'}, ${sorte} dans ancresCitees`)
    }
  }
  return [...out]
}

describe('six missions, dans l\'ordre de la campagne', () => {
  it('une par mission de la campagne et par carte, numérotées de 1 à 6', () => {
    expect(MISSIONS).toHaveLength(MAX_LEVEL)
    expect(MAP_BUILDERS).toHaveLength(MAX_LEVEL)
    expect(MISSIONS.map(m => m.numero)).toEqual([1, 2, 3, 4, 5, 6])
  })

  it('missionFor(n) : la mission n, celle de la carte MAP_BUILDERS[n - 1]', () => {
    for (let n = 1; n <= 6; n++) expect(missionFor(n)).toBe(MISSIONS[n - 1])
  })

  // Au-delà de 6, où seule une sauvegarde corrompue mène (recordClear plafonne à MAX_LEVEL, raccourcis de 1 à 6),
  // mountLevel prend la carte MAP_BUILDERS[(n - 1) % 6] : la mission suit sa carte. getLevel (src/levels.js, avant la
  // tâche A2) bornait à la dernière, d'où la carte 1 avec les données de M6 (relecture de A2).
  it('missionFor(n) au-delà de 6 : la mission de sa carte, MAP_BUILDERS[(n - 1) % 6], pas la dernière', () => {
    for (let n = 7; n <= 12; n++) expect(missionFor(n), `n = ${n}`).toBe(MISSIONS[(n - 1) % MISSIONS.length])
  })

  it('modules purs : les fichiers de mission n\'importent rien, index.js n\'importe qu\'eux (ni three ni DOM)', () => {
    const fichiers = readdirSync(DOSSIER).filter(f => f.endsWith('.js')).sort()
    expect(fichiers).toEqual(['index.js', 'm1.js', 'm2.js', 'm3.js', 'm4.js', 'm5.js', 'm6.js'])
    for (const f of fichiers) {
      const src = readFileSync(join(DOSSIER, f), 'utf8')
      const { program, errors } = parseSync(f, src)
      expect(errors, f).toEqual([])
      const sources = program.body.filter(n => n.source && typeof n.source.value === 'string').map(n => n.source.value)
      expect(sources, f).toEqual(f === 'index.js' ? ['./m1.js', './m2.js', './m3.js', './m4.js', './m5.js', './m6.js'] : [])
      expect(src, `${f} : import dynamique`).not.toMatch(/\bimport\s*\(/)
    }
  })
})

// Ce qui manque à une mission, ou n'a pas la forme attendue (champs décrits en tête de src/campaign/missions/index.js).
function defautsDeForme(m) {
  const out = []
  const exige = (ok, quoi) => { if (!ok) out.push(quoi) }
  const nom = v => typeof v === 'string' && v.length > 0
  exige(Number.isInteger(m.numero), 'numero')
  exige(nom(m.nom), 'nom')
  exige(Number.isInteger(m.points) && m.points > 0, 'points')
  exige(!!m.poste && nom(m.poste.oeil) && (m.poste.regard === null || nom(m.poste.regard)), 'poste')
  exige(nom(m.zone), 'zone')
  // Zoom : départ entre les bornes de la molette, et jamais sous ×1 (60 / zoom au-delà de 60° : plus large que sans
  // lunette ; à ×0, aucun champ de vision)
  const z = m.zoom || {}
  exige([z.depart, z.min, z.max].every(fini) && z.min >= 1 && z.min <= z.depart && z.depart <= z.max, 'zoom')
  const p = m.profil || {}, b = p.brume || {}
  exige(fini(p.near) && fini(p.far) && p.near > 0 && p.near < p.far, 'profil.near, profil.far')
  exige(fini(b.couleur) && (b.type === 'lin' ? fini(b.debut) && fini(b.fin) && b.debut < b.fin
    : b.type === 'exp2' && fini(b.densite) && b.densite > 0), 'profil.brume')
  exige(!!p.soleil && FORMES.point(p.soleil.pos) && FORMES.point(p.soleil.cible), 'profil.soleil')
  exige(fini(p.cadreOmbre) && p.cadreOmbre > 0, 'profil.cadreOmbre')
  // Casting (tâche A6) : chaque cible a son modèle et le sexe de son personnage de secours ; une teinte, celle du modèle
  // entier ou de certains maillages, est facultative ; les gardes, un nombre et peut-être un modèle ; les civils, un
  // nombre et peut-être des modèles exclus. Les modèles cités existent : tests/campaign/casting.test.js.
  const c = m.casting || {}
  const teinte = v => v === undefined || fini(v)
  const parMaillage = v => v === undefined || (!!v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length > 0 &&
    Object.entries(v).every(([k, t]) => nom(k) && fini(t)))
  // Tâche 3b.4 : le prénom d'une cible et sa zone (une ancre du groupe zones), une entrée par garde (entrees, de la
  // longueur de nombre, chacune avec sa zone au besoin), la zone des civils ; tous facultatifs.
  const facultatif = v => v === undefined || nom(v)
  const objet = v => !!v && typeof v === 'object' && !Array.isArray(v)
  // Tâche 3b.6 : la routine, un objet. { type: 'telephone' } (rien d'autre) ; { type: 'appel', point } (une ancre du groupe
  // points), sur une cible qui a sa zone (l'allée où elle marche) ; { type: 'suiveur', meneur, decalage } (decalage : deux
  // nombres finis ; meneur, relu à part plus bas, sous son propre champ). Une entrée de garde : le suiveur seulement.
  const decalage = d => Array.isArray(d) && d.length === 2 && d.every(fini)
  const suiveur = r => r.type === 'suiveur' && Object.keys(r).sort().join() === 'decalage,meneur,type' && decalage(r.decalage)
  const routineDeCible = x => x.routine === undefined || (objet(x.routine) && (
    x.routine.type === 'telephone' ? Object.keys(x.routine).join() === 'type'
      : x.routine.type === 'appel' ? Object.keys(x.routine).sort().join() === 'point,type' && nom(x.routine.point) && nom(x.zone)
        : suiveur(x.routine)))
  // Tâche 3b.10 : l'accessoire d'une cible, facultatif, un nom de la liste d'index.js (ACCESSOIRES_CONNUS, les clés
  // d'ACCESSOIRES de src/npc.js : tests/npc.accessoires.test.js) : la sacoche de Luc
  const accessoire = v => v === undefined || ACCESSOIRES_CONNUS.includes(v)
  exige(Array.isArray(c.cibles) && c.cibles.length > 0 && c.cibles.every(x => !!x && typeof x === 'object' &&
    nom(x.modele) && typeof x.femme === 'boolean' && teinte(x.teinte) && parMaillage(x.teinteMaillage) &&
    facultatif(x.place) && routineDeCible(x) && facultatif(x.prenom) &&
    facultatif(x.zone) && accessoire(x.accessoire)), 'casting.cibles')
  const g = c.gardes || {}
  exige(Number.isInteger(g.nombre) && g.nombre >= 0 && (g.modele === undefined || nom(g.modele)) && teinte(g.teinte) &&
    (g.entrees === undefined || (Array.isArray(g.entrees) && g.entrees.length === g.nombre &&
      g.entrees.every(e => objet(e) && facultatif(e.zone) && (e.routine === undefined || (objet(e.routine) && suiveur(e.routine)))))),
  'casting.gardes')
  // Le meneur d'un suiveur : une cible posée avant lui (pour une cible : d'indice plus petit que le sien ; pour un garde :
  // une cible de la mission, toutes posées avant les gardes), relevé sous son champ
  const cibles = Array.isArray(c.cibles) ? c.cibles : []
  const meneurValide = (r, borne) => !(objet(r) && r.type === 'suiveur') || (Number.isInteger(r.meneur) && r.meneur >= 0 && r.meneur < borne)
  cibles.forEach((x, i) => { if (objet(x) && !meneurValide(x.routine, i)) out.push(`casting.cibles[${i}].routine.meneur`) })
  if (Array.isArray(g.entrees)) {
    g.entrees.forEach((e, i) => { if (objet(e) && !meneurValide(e.routine, cibles.length)) out.push(`casting.gardes.entrees[${i}].routine.meneur`) })
  }
  const civ = c.civils || {}, n = civ.nombre
  exige((Number.isInteger(n) ? n >= 0 : Array.isArray(n) && n.length === 2 && n.every(Number.isInteger) && n[0] >= 0 &&
    n[0] <= n[1]) && (civ.exclure === undefined || (Array.isArray(civ.exclure) && civ.exclure.every(nom))) &&
    facultatif(civ.zone), 'casting.civils')
  // Tâche 3b.12 : la fête à rôles fixes (M6), facultative. places : des noms de places (ancres du groupe places), sans
  // doublon, chacune d'un rôle que lit roleDePlace (src/campaign/party.js), une au moins qui ne danse pas (celle de la
  // cible) ; modeles : { modèle: nombre entier positif }, dont la somme vaut le nombre de places moins un (la cible prend
  // la dernière) et le nombre des civils (les invités) ; leurres : un entier de 0 à 2, au plus le nombre du modèle de la
  // cible dans la fête ; la cible 0 sans place à elle (la fête la tire).
  if (c.fete !== undefined) {
    const f = c.fete
    const places = objet(f) && Array.isArray(f.places) ? f.places : []
    const modeles = objet(f) && objet(f.modeles) ? Object.entries(f.modeles) : []
    const somme = modeles.reduce((s, [, k]) => s + k, 0)
    const c0 = objet(cibles[0]) ? cibles[0] : {}
    exige(objet(f) && Object.keys(f).sort().join() === 'leurres,modeles,places' && places.length > 0 && places.every(nom) &&
      new Set(places).size === places.length && places.every(x => roleDePlace(x) !== null) &&
      places.some(x => roleDePlace(x) !== 'danse') && modeles.length > 0 &&
      modeles.every(([k, v]) => nom(k) && Number.isInteger(v) && v > 0) && somme === places.length - 1 && n === somme &&
      Number.isInteger(f.leurres) && f.leurres >= 0 && f.leurres <= 2 && f.leurres <= (f.modeles[c0.modele] ?? 0) &&
      c0.place === undefined, 'casting.fete')
  }
  const a = m.allure || {}
  // fuite, facultative (tâche 3b.13) : la vitesse de fuite de la mission, un nombre positif (m/s)
  exige(fini(a.cibles) && fini(a.gardes) && typeof a.imprevisibles === 'boolean' &&
    (a.fuite === undefined || (fini(a.fuite) && a.fuite > 0)), 'allure')
  exige(typeof m.marqueurs === 'boolean', 'marqueurs')
  // Fiche du HUD (tâche A7) : un ordre de tir ou non, une entrée par cible ; le détail est dans tests/campaign/fiche.test.js.
  // Tâche 3b.10 : commun, facultatif, le texte d'une ligne commune aux cibles, sous leurs entrées (M2 : les frères)
  exige(!!m.fiche && typeof m.fiche.ordre === 'boolean' && Array.isArray(m.fiche.entrees) && m.fiche.entrees.length > 0 &&
    (m.fiche.commun === undefined || nom(m.fiche.commun)), 'fiche')
  exige(['opposee', 'laterale'].includes(m.fuite), 'fuite')
  for (const k of ['sorties', 'abris']) exige(Array.isArray(m[k]) && m[k].every(nom), k)
  // Réaction, fuite, fenêtres, radio et fin (tâche A8 ; en-tête de src/campaign/missions/index.js)
  const issues = Array.isArray(m.sorties) && Array.isArray(m.abris) ? [...m.sorties, ...m.abris] : []
  const r = m.reaction
  // une réaction dans une mission à sorties ou abris, et là seulement (sans elles, alarm.js ne la lit pas)
  exige(issues.length === 0 ? r === null : !!r && fini(r.stupeurS) && r.stupeurS >= 0 && fini(r.rayonChuteM) && r.rayonChuteM >= 0,
    'reaction')
  exige(m.perteDeVueS === null || (fini(m.perteDeVueS) && m.perteDeVueS > 0), 'perteDeVueS')
  exige(m.fuiteMessages === undefined || (!!m.fuiteMessages && typeof m.fuiteMessages === 'object' &&
    Object.entries(m.fuiteMessages).every(([k, t]) => issues.includes(k) && nom(t))), 'fuiteMessages')
  // Tâche 3b.10 : la seconde chance après un tir manqué, facultative, { accroupiS } (s, plus de 0), dans une mission à
  // sorties ou abris seulement (les cibles accroupies fuient ensuite vers l'issue la plus proche, alarm.js)
  const sc = m.apresTirManque
  exige(sc === undefined || (objet(sc) && Object.keys(sc).join() === 'accroupiS' && fini(sc.accroupiS) && sc.accroupiS > 0 &&
    issues.length > 0), 'apresTirManque')
  const evenement = e => EVENEMENTS.includes(e)
  const echeance = e => !!e && Object.keys(e).length > 0 && (Object.keys(e).join() === 'echec' ? nom(e.echec)
    : Object.keys(e).sort().join() === 'fil,penalite' ? Number.isInteger(e.penalite) && e.penalite > 0 && nom(e.fil)
      : Object.keys(e).join() === 'evenement' && evenement(e.evenement))
  exige(Array.isArray(m.fenetres) && m.fenetres.every(f => !!f && nom(f.nom) && evenement(f.depart) && fini(f.dureeS) &&
    f.dureeS > 0 && echeance(f.echeance)) && new Set(m.fenetres.map(f => f.nom)).size === m.fenetres.length, 'fenetres')
  exige(Array.isArray(m.radio) && m.radio.every(l => !!l && evenement(l.evenement) && nom(l.texte) &&
    (l.apresS === undefined || (fini(l.apresS) && l.apresS >= 0)) && (l.fois === undefined || (Number.isInteger(l.fois) && l.fois >= 1))), 'radio')
  // Tâche 3b.8 : les mentions du rapport (src/campaign/mentions.js), facultatives. rapport { uneBalle } (un booléen, rien
  // d'autre) ; enchainement { fenetreS, points, fil, mention } (fenêtre en secondes, points entiers, le texte du fil, et
  // la mention du rapport, un nom, ou null sans mention)
  exige(m.rapport === undefined || (objet(m.rapport) && Object.keys(m.rapport).join() === 'uneBalle' &&
    typeof m.rapport.uneBalle === 'boolean'), 'rapport')
  const en = m.enchainement
  exige(en === undefined || (objet(en) && Object.keys(en).sort().join() === 'fenetreS,fil,mention,points' && fini(en.fenetreS) &&
    en.fenetreS > 0 && Number.isInteger(en.points) && en.points >= 0 && nom(en.fil) && (en.mention === null || nom(en.mention))), 'enchainement')
  // Tâche 3b.15 : la musique qu'on entend pendant la mission, facultative ; 'fete' (M6 : la basse étouffée de la fête
  // d'en face, src/audio.js, startMissionAmbience), rien d'autre
  exige(m.musique === undefined || ['fete'].includes(m.musique), 'musique')
  // tantQue : une condition de CONDITIONS_DE_FIN que la mission peut tenir (le cadenas : son choix moral)
  exige(!!m.fin && fini(m.fin.calmeS) && m.fin.calmeS >= 0 && (m.fin.tantQue === undefined ||
    (CONDITIONS_DE_FIN.includes(m.fin.tantQue) && (m.fin.tantQue !== 'cadenas' || m.choixMoral !== undefined))), 'fin')
  exige(fini(m.zero) && m.zero > 0, 'zero')
  if (m.choixMoral !== undefined) {
    const x = m.choixMoral || {}
    exige(nom(x.cadenas) && !!x.indice && fini(x.indice.apresS) && nom(x.indice.texte) && Number.isInteger(x.points) &&
      Number.isInteger(x.victimes), 'choixMoral')
  }
  if (m.convoi !== undefined) exige(!!m.convoi && nom(m.convoi.route) && fini(m.convoi.vitesse) && m.convoi.vitesse > 0, 'convoi')
  return out
}

// La fête de M6 telle que la tâche 3b.12 la pose : ses 24 places, ses trois modèles, ses deux leurres.
const NOMS_FETE = [...Array.from({ length: 10 }, (_, k) => `danse${k + 1}`), 'bar1', 'bar2', 'bar3', 'bar4', 'dj1', 'dj2',
  'baie1', 'baie2', 'assis1', 'assis2', 'assis3', 'assis4', 'assis5', 'assis6']
const FETE = { places: NOMS_FETE, modeles: { gangster_man_02: 8, mafia_woman_02: 8, mafia_woman_03: 7 }, leurres: 2 }

describe('chaque mission a tous ses champs, de la forme attendue', () => {
  MISSIONS.forEach(m => {
    it(`M${m.numero} : ${m.nom}`, () => {
      expect(defautsDeForme(m)).toEqual([])
    })
  })

  it('témoins : une mission sans fin, au zoom de départ sous le minimum, ou au zoom minimum sous ×1, est relevée', () => {
    const { fin, ...sansFin } = MISSIONS[0]
    expect(fin).toBeDefined()
    expect(defautsDeForme(sansFin)).toEqual(['fin'])
    expect(defautsDeForme({ ...MISSIONS[2], zoom: { depart: 2, min: 3, max: 6 } })).toEqual(['zoom'])
    expect(defautsDeForme({ ...MISSIONS[2], zoom: { depart: 0.5, min: 0.5, max: 6 } })).toEqual(['zoom'])
    expect(defautsDeForme({ ...MISSIONS[5], casting: { ...MISSIONS[5].casting, cibles: [{ ...MISSIONS[5].casting.cibles[0], routine: 'danse' }] } }))
      .toEqual(['casting.cibles'])
  })

  // allure.fuite (tâche 3b.13) : facultative ; la vitesse de fuite des PNJ de la mission (m/s), un nombre positif et fini
  // (M6 : 2,5 m/s dans la foule) ; sans elle, speed × 8 (src/npc.js). Chaque valeur hors de sa forme est relevée, seule.
  it.each([['négative', -1], ['nulle', 0], ['en chaîne', '2.5'], ['infinie', Infinity], ['nulle par null', null]])(
    'témoin de l\'allure : une fuite %s : relevée', (_, fuite) => {
      expect(defautsDeForme({ ...MISSIONS[0], allure: { ...MISSIONS[0].allure, fuite } })).toEqual(['allure'])
    })
  it('allure.fuite facultative : sans elle (M1) ou à 2,5 m/s, la mission est acceptée', () => {
    expect(MISSIONS[0].allure.fuite).toBeUndefined()
    expect(defautsDeForme({ ...MISSIONS[0], allure: { ...MISSIONS[0].allure, fuite: 2.5 } })).toEqual([])
  })

  // musique (tâche 3b.15) : facultative, 'fete' seulement ; M6 seule l'a (la fête qu'on entend de la verrière). Chaque
  // valeur hors de sa forme est relevée, seule.
  it.each([['inconnue', 'jazz'], ['en booléen', true], ['nulle', null], ['en liste', ['fete']]])(
    'témoin de la musique : une musique %s : relevée', (_, musique) => {
      expect(defautsDeForme({ ...MISSIONS[0], musique })).toEqual(['musique'])
    })
  it('la musique : la fête en M6, aucune ailleurs', () => {
    expect(MISSIONS.map(m => m.musique)).toEqual([undefined, undefined, undefined, undefined, undefined, 'fete'])
    expect(defautsDeForme({ ...MISSIONS[0], musique: 'fete' })).toEqual([])
  })

  // Témoins des routines (tâche 3b.6) : chaque routine hors de sa forme est relevée, seule, sous son champ. Markov (M1)
  // est la cible 0 ; c0, son entrée.
  const C1 = MISSIONS[0].casting, c0 = C1.cibles[0]
  const SUIT = { type: 'suiveur', meneur: 0, decalage: [1.2, 0] }
  it.each([
    ['la routine en chaîne (la forme d\'avant la tâche)', { cibles: [{ ...c0, routine: 'telephone' }] }, 'casting.cibles'],
    ['une routine d\'un type inconnu', { cibles: [{ ...c0, routine: { type: 'danse' } }] }, 'casting.cibles'],
    ['un téléphone qui porte un point', { cibles: [{ ...c0, routine: { type: 'telephone', point: 'appel' } }] }, 'casting.cibles'],
    ['un appel sans point', { cibles: [{ ...c0, zone: 'allee', routine: { type: 'appel' } }] }, 'casting.cibles'],
    ['un appel sans zone sur sa cible', { cibles: [{ ...c0, zone: undefined, routine: { type: 'appel', point: 'appel' } }] }, 'casting.cibles'],
    ['un suiveur au décalage d\'un seul nombre', { cibles: [c0, { ...c0, routine: { ...SUIT, decalage: [1.2] } }] }, 'casting.cibles'],
    ['un suiveur au décalage non fini', { cibles: [c0, { ...c0, routine: { ...SUIT, decalage: [NaN, 0] } }] }, 'casting.cibles'],
    ['un suiveur sans décalage', { cibles: [c0, { ...c0, routine: { type: 'suiveur', meneur: 0 } }] }, 'casting.cibles'],
    ['un suiveur qui se suit lui-même', { cibles: [c0, { ...c0, routine: { ...SUIT, meneur: 1 } }] }, 'casting.cibles[1].routine.meneur'],
    ['un suiveur dont le meneur vient après lui', { cibles: [{ ...c0, routine: SUIT }, c0] }, 'casting.cibles[0].routine.meneur'],
    ['un meneur nommé au lieu de son indice', { cibles: [c0, { ...c0, routine: { ...SUIT, meneur: 'Luc' } }] }, 'casting.cibles[1].routine.meneur'],
    ['un meneur négatif', { cibles: [c0, { ...c0, routine: { ...SUIT, meneur: -1 } }] }, 'casting.cibles[1].routine.meneur'],
    ['un garde à l\'appel (une entrée : le suiveur seulement)', { gardes: { nombre: 1, entrees: [{ routine: { type: 'appel', point: 'appel' } }] } }, 'casting.gardes'],
    ['un garde suiveur au décalage faux', { gardes: { nombre: 1, entrees: [{ routine: { ...SUIT, decalage: 'derriere' } }] } }, 'casting.gardes'],
    ['une routine de garde qui n\'est pas un objet', { gardes: { nombre: 1, entrees: [{ routine: 'suiveur' }] } }, 'casting.gardes'],
    ['un garde dont le meneur n\'est pas une cible', { gardes: { nombre: 1, entrees: [{ routine: { ...SUIT, meneur: 1 } }] } },
      'casting.gardes.entrees[0].routine.meneur'],
  ])('témoin des routines : %s : relevé', (_, casting, attendu) => {
    expect(defautsDeForme({ ...MISSIONS[0], casting: { ...C1, ...casting } })).toEqual([attendu])
  })

  // Les routines telles que 3b.8 (M1 : Markov à l'appel, son garde suiveur) et 3b.10 (M2 : Marc suiveur de Luc) les
  // posent sont acceptées ; le téléphone du commanditaire de M6 aussi (ses données, plus haut).
  it('les routines de M1 et de M2, telles que 3b.8 et 3b.10 les poseront, sont acceptées', () => {
    expect(defautsDeForme({ ...MISSIONS[0], casting: { ...C1,
      cibles: [{ ...c0, prenom: 'Markov', zone: 'allee', routine: { type: 'appel', point: 'appel' } }],
      gardes: { nombre: 1, entrees: [{ routine: { type: 'suiveur', meneur: 0, decalage: [0, -1.8] } }] },
    } })).toEqual([])
    const c2 = MISSIONS[1].casting
    expect(defautsDeForme({ ...MISSIONS[1], casting: { ...c2,
      cibles: [{ ...c2.cibles[0], prenom: 'Luc' }, { ...c2.cibles[1], prenom: 'Marc', routine: { type: 'suiveur', meneur: 0, decalage: [1.2, 0] } }],
      gardes: { nombre: 2, entrees: [{ routine: { type: 'suiveur', meneur: 1, decalage: [0, -2] } }, { zone: 'trottoir' }] },
    } })).toEqual([])
    expect(MISSIONS[5].casting.cibles[0].routine).toEqual({ type: 'telephone' })
  })

  // La fête à rôles fixes (tâche 3b.12) : celle que la tâche pose en M6 (24 places, 23 invités en trois modèles, deux
  // leurres), sur une copie de M6, est acceptée ; chaque défaut est relevé, seul, sous casting.fete.
  const COMMANDITAIRE = { modele: 'gangster_man_02', teinteMaillage: { Ch01_Shirt: 0x3a3f4a }, routine: { type: 'telephone' }, femme: false }
  const avecFete = (fete, autres = {}) => ({ ...MISSIONS[5],
    casting: { cibles: [COMMANDITAIRE], gardes: { nombre: 0 }, civils: { nombre: 23 }, fete, ...autres } })
  it('la fête de M6 (24 places, 23 invités en trois modèles, deux leurres) est acceptée', () => {
    expect(defautsDeForme(avecFete(FETE))).toEqual([])
  })
  it.each([
    ['une somme des modèles fausse (24 invités pour 23 places)', { ...FETE, modeles: { ...FETE.modeles, gangster_man_02: 9 } }, {}],
    ['plus de leurres que d\'invités au modèle de la cible', { ...FETE, modeles: { gangster_man_02: 1, mafia_woman_02: 15, mafia_woman_03: 7 } }, {}],
    ['trois leurres', { ...FETE, leurres: 3 }, {}],
    ['une place au rôle inconnu (le canapé de 3b.11)', { ...FETE, places: ['canape', ...NOMS_FETE.slice(1)] }, {}],
    ['une place en double', { ...FETE, places: [...NOMS_FETE.slice(0, 23), 'danse1'] }, {}],
    ['aucune place pour la cible (que des danseurs)', { places: ['danse1', 'danse2'], modeles: { gangster_man_02: 1 }, leurres: 0 }, { civils: { nombre: 1 } }],
    ['des civils qui ne sont pas les invités', FETE, { civils: { nombre: 24 } }],
    ['la cible à une place à elle', FETE, { cibles: [{ ...COMMANDITAIRE, place: 'assis2' }] }],
    ['un champ de trop', { ...FETE, danse: true }, {}],
  ])('témoin de la fête : %s : relevé', (_, fete, autres) => {
    expect(defautsDeForme(avecFete(fete, autres))).toEqual(['casting.fete'])
  })

  // Témoins des règles (tâche A8) : chaque champ hors de sa forme est relevé, seul. Sur M1, qui n'a ni sortie ni abri : M2
  // en a depuis la tâche 3b.10 (la ruelle, sa réaction), et « une sortie sans réaction » y passerait sans la garde.
  const M = MISSIONS[0]
  it.each([
    ['une sortie sans réaction', { sorties: ['ruelle'] }, 'reaction'],
    ['une réaction sans sortie ni abri', { reaction: { stupeurS: 0.4, rayonChuteM: 15 } }, 'reaction'],
    ['une stupeur négative', { abris: ['igloo'], reaction: { stupeurS: -1, rayonChuteM: 15 } }, 'reaction'],
    ['une perte de vue nulle', { perteDeVueS: 0 }, 'perteDeVueS'],
    ['un message pour une issue que la mission n\'a pas', { sorties: ['ruelle'], reaction: { stupeurS: 0, rayonChuteM: 0 }, fuiteMessages: { porte: 'Parti.' } }, 'fuiteMessages'],
    ['un message vide', { sorties: ['ruelle'], reaction: { stupeurS: 0, rayonChuteM: 0 }, fuiteMessages: { ruelle: '' } }, 'fuiteMessages'],
    ['une fenêtre au départ inconnu', { fenetres: [{ nom: 'f', depart: 'premierTir', dureeS: 6, echeance: { echec: 'Raté.' } }] }, 'fenetres'],
    ['une fenêtre à l\'échec sans texte', { fenetres: [{ nom: 'f', depart: 'premier-tir', dureeS: 6, echeance: { echec: '' } }] }, 'fenetres'],
    ['une fenêtre à la pénalité sans fil', { fenetres: [{ nom: 'f', depart: 'tir', dureeS: 2, echeance: { penalite: 50 } }] }, 'fenetres'],
    ['une fenêtre à deux échéances', { fenetres: [{ nom: 'f', depart: 'tir', dureeS: 2, echeance: { echec: 'Raté.', evenement: 'alerte' } }] }, 'fenetres'],
    ['deux fenêtres du même nom', { fenetres: [1, 2].map(() => ({ nom: 'f', depart: 'tir', dureeS: 2, echeance: { evenement: 'alerte' } })) }, 'fenetres'],
    // (decroche, l'événement de cette ligne avant la tâche 3b.8, est désormais connu : Markov qui décroche)
    ['une ligne à l\'événement inconnu', { radio: [{ evenement: 'sonnerie', texte: 'Ça sonne.' }] }, 'radio'],
    ['une ligne sans texte', { radio: [{ evenement: 'calme', texte: '' }] }, 'radio'],
    ['une ligne dite zéro fois', { radio: [{ evenement: 'calme', texte: 'Calme.', fois: 0 }] }, 'radio'],
    ['une fin tant qu\'une condition inconnue', { fin: { calmeS: 12, tantQue: 'pluie' } }, 'fin'],
    // sans choix moral, aucun cadenas (moralLockMesh reste null) : le calme finirait dès sa première image (relecture de A8)
    ['une fin tant que le cadenas tient, sans choix moral', { fin: { calmeS: 12, tantQue: 'cadenas' } }, 'fin'],
    // Tâche 3b.8 : les mentions du rapport
    ['un rapport qui n\'est pas un objet', { rapport: true }, 'rapport'],
    ['UNE BALLE qui n\'est pas un booléen', { rapport: { uneBalle: 'oui' } }, 'rapport'],
    ['un rapport à la mention inconnue', { rapport: { uneBalle: true, triple: true } }, 'rapport'],
    ['un enchaînement à la fenêtre nulle', { enchainement: { fenetreS: 0, points: 100, fil: 'Enchaîné', mention: null } }, 'enchainement'],
    ['un enchaînement aux points non entiers', { enchainement: { fenetreS: 2, points: 1.5, fil: 'Enchaîné', mention: null } }, 'enchainement'],
    ['un enchaînement sans fil', { enchainement: { fenetreS: 2, points: 150, fil: '', mention: 'ENCHAÎNÉ' } }, 'enchainement'],
    ['une mention vide', { enchainement: { fenetreS: 2, points: 150, fil: 'Enchaîné', mention: '' } }, 'enchainement'],
    ['un enchaînement sans sa mention (ni un nom, ni null)', { enchainement: { fenetreS: 2, points: 150, fil: 'Enchaîné' } }, 'enchainement'],
    // Tâche 3b.10 : la seconde chance, la ligne commune de la fiche
    ['une seconde chance sans sortie ni abri', { apresTirManque: { accroupiS: 2.5 } }, 'apresTirManque'],
    ['une seconde chance de durée nulle', { sorties: ['ruelle'], reaction: { stupeurS: 0.4, rayonChuteM: 15 }, apresTirManque: { accroupiS: 0 } }, 'apresTirManque'],
    ['une seconde chance en secondes nues', { sorties: ['ruelle'], reaction: { stupeurS: 0.4, rayonChuteM: 15 }, apresTirManque: 2.5 }, 'apresTirManque'],
    ['une seconde chance au champ inconnu', { sorties: ['ruelle'], reaction: { stupeurS: 0.4, rayonChuteM: 15 }, apresTirManque: { accroupiS: 2.5, courseS: 1 } }, 'apresTirManque'],
    ['une ligne commune vide', { fiche: { ...MISSIONS[0].fiche, commun: '' } }, 'fiche'],
  ])('témoin des règles : %s : relevé', (_, champs, attendu) => {
    expect(defautsDeForme({ ...M, ...champs })).toEqual([attendu])
  })

  // Sur M3, qui a le cadenas que tantQue nomme
  it('la forme complète des règles, telle que les sous-lots la rempliront, est acceptée', () => {
    expect(defautsDeForme({ ...MISSIONS[2], sorties: ['ruelle'], abris: ['igloo'], reaction: { stupeurS: 0.4, rayonChuteM: 15 }, perteDeVueS: 3,
      fuiteMessages: { ruelle: '{prenom} a filé par la ruelle.' }, apresTirManque: { accroupiS: 2.5 },
      fenetres: [{ nom: 'triple', depart: 'premier-tir', dureeS: 6, echeance: { echec: 'Un officier a gagné un igloo.' } },
        { nom: 'lente', depart: 'tir', dureeS: 2, echeance: { penalite: 50, fil: 'Trop lent' } },
        { nom: 'appel', depart: 'depart', dureeS: 90, echeance: { evenement: 'alerte' } }],
      radio: [{ evenement: 'calme', texte: 'Eux deux, c\'est fait.', apresS: 1, fois: 2 }, { evenement: 'decroche', texte: 'Il décroche.' }],
      fin: { calmeS: 12, tantQue: 'cadenas' },
      rapport: { uneBalle: true }, enchainement: { fenetreS: 2, points: 150, fil: '⚡ ENCHAÎNÉ (+150 pts)', mention: 'ENCHAÎNÉ' } })).toEqual([])
    expect(defautsDeForme({ ...MISSIONS[2], enchainement: { fenetreS: 4, points: 100, fil: 'Double', mention: null } })).toEqual([])
  })

  // Témoins du casting (tâche A6) : chaque champ hors de sa forme est relevé, seul.
  it.each([
    ['une cible sans modèle (le tirage d\'avant la tâche)', c => ({ ...c, cibles: [{ femme: false }] }), 'casting.cibles'],
    ['une cible sans le sexe de son personnage de secours', c => ({ ...c, cibles: [{ modele: 'gangster_man_01' }] }), 'casting.cibles'],
    ['une teinte de maillage qui n\'est pas un nombre', c => ({ ...c, cibles: [{ ...c.cibles[0], teinteMaillage: { Ch01_Shirt: 'beige' } }] }), 'casting.cibles'],
    ['des gardes comptés par un nombre seul (la forme d\'avant la tâche)', c => ({ ...c, gardes: 2 }), 'casting.gardes'],
    ['un modèle de gardes vide', c => ({ ...c, gardes: { nombre: 2, modele: '' } }), 'casting.gardes'],
    ['des exclus qui ne sont pas une liste', c => ({ ...c, civils: { ...c.civils, exclure: 'mafia_woman_02' } }), 'casting.civils'],
    // Tâche 3b.4 : prénom, zones, entrées des gardes
    ['un prénom vide', c => ({ ...c, cibles: [{ ...c.cibles[0], prenom: '' }] }), 'casting.cibles'],
    ['une zone de cible qui n\'est pas un nom', c => ({ ...c, cibles: [{ ...c.cibles[0], zone: 3 }] }), 'casting.cibles'],
    ['des entrées de gardes qui ne sont pas des objets', c => ({ ...c, gardes: { nombre: 1, entrees: [3] } }), 'casting.gardes'],
    ['moins d\'entrées que de gardes', c => ({ ...c, gardes: { nombre: 2, entrees: [{}] } }), 'casting.gardes'],
    ['plus d\'entrées que de gardes', c => ({ ...c, gardes: { nombre: 1, entrees: [{}, {}] } }), 'casting.gardes'],
    ['des entrées qui ne sont pas une liste', c => ({ ...c, gardes: { nombre: 1, entrees: { zone: 'quai' } } }), 'casting.gardes'],
    ['une zone d\'entrée vide', c => ({ ...c, gardes: { nombre: 1, entrees: [{ zone: '' }] } }), 'casting.gardes'],
    ['une zone des civils vide', c => ({ ...c, civils: { ...c.civils, zone: '' } }), 'casting.civils'],
    // Tâche 3b.10 : l'accessoire d'une cible, un nom connu
    ['un accessoire inconnu', c => ({ ...c, cibles: [{ ...c.cibles[0], accessoire: 'chapeau' }] }), 'casting.cibles'],
    ['un accessoire qui n\'est pas un nom', c => ({ ...c, cibles: [{ ...c.cibles[0], accessoire: { os: 'Hips' } }] }), 'casting.cibles'],
  ])('témoin : %s : relevé', (_, casting, attendu) => {
    expect(defautsDeForme({ ...MISSIONS[0], casting: casting(MISSIONS[0].casting) })).toEqual([attendu])
  })

  // La forme d'A6 sans entrées reste acceptée (les six missions du socle) ; la forme complète de 3b.4 aussi.
  it('les champs de la tâche 3b.4, tels que les cartes réécrites les rempliront, sont acceptés', () => {
    const c = MISSIONS[1].casting
    expect(defautsDeForme({ ...MISSIONS[1], casting: { ...c,
      cibles: c.cibles.map((x, i) => ({ ...x, prenom: ['Luc', 'Marc'][i], zone: 'encaissement' })),
      gardes: { nombre: 2, modele: 'mafia_boss', entrees: [{}, { zone: 'trottoir' }] },
      civils: { ...c.civils, zone: 'place' },
    } })).toEqual([])
    expect(defautsDeForme({ ...MISSIONS[0], casting: { ...MISSIONS[0].casting, gardes: { nombre: 0, entrees: [] } } })).toEqual([])
  })
})

// Réglage de la lunette (spec du lot 3, décision 1 ; plan du lot 3a, tâche A4) : la distance qu'annonce Anton au
// briefing, affichée « ZÉRO n m » dans la lunette ; la balle recroise la ligne de visée à cette distance. Le compteur de
// distance de chaque briefing (docs/superpowers/maquettes/cinematiques/briefing-m<n>.html, K.counter) la dit, sauf
// celui de M5, qui n'annonce aucun chiffre : 138 m y est lu sur l'échelle de la carte (spec §3 ; REPRISE.md, décisions
// du 7 octobre 2026). Ce réglage est déjà le vrai, bien que M3, M4 et M5 se jouent encore de 20 à 44 m de leur poste
// jusqu'aux sous-lots 3c et 3d : la balle y passe au-dessus de la visée, de 2 à 4 cm en M3 et M5, de 6 à 13 cm en M4.
// Témoin : les missions d'avant la tâche n'ont pas de réglage (vu rouge).
describe('le réglage de la lunette : la distance qu\'annonce le briefing (décision 1)', () => {
  const ANNONCE = { 1: 31, 2: 42, 3: 155, 4: 430, 5: 138, 6: 38 }
  it('M1 31 m, M2 42 m, M3 155 m, M4 430 m, M5 138 m, M6 38 m', () => {
    expect(Object.fromEntries(MISSIONS.map(m => [m.numero, m.zero]))).toEqual(ANNONCE)
  })

  it.each([1, 2, 3, 4, 6])('M%i : le compteur de distance de son briefing va jusqu\'à ce réglage', n => {
    const maquette = readFileSync(join(ROOT, 'docs', 'superpowers', 'maquettes', 'cinematiques', `briefing-m${n}.html`), 'utf8')
    const comptes = [...maquette.matchAll(/counter\('[\w-]+', 0, (\d+), \d+, ' m'/g)].map(x => +x[1])
    expect(comptes).toContain(missionFor(n).zero)
  })
})

describe('les cartes ne disent que leur décor : sol, écho, pluie et ancres nommées', () => {
  cartes.forEach(({ info }, i) => {
    it(`M${i + 1} : ni poste, ni zone d'apparition, ni règle de jeu hors des ancres`, () => {
      expect(Object.keys(info).filter(k => !['groundY', 'acoustics', 'rain', 'ancres'].includes(k))).toEqual([])
      expect(info.ancres, 'la carte ne rend pas d\'ancres').toBeTruthy()
      for (const g of GROUPES_OBLIGATOIRES) expect(typeof info.ancres[g], g).toBe('object')
      // zones est facultatif (aucune carte du socle n'en a) : s'il est là, c'est un groupe
      if (info.ancres.zones !== undefined) expect(typeof info.ancres.zones, 'zones').toBe('object')
      if (info.ancres.points !== undefined) expect(typeof info.ancres.points, 'points').toBe('object')
    })

    it(`M${i + 1} : chaque ancre a la forme d'une sorte connue`, () => {
      expect(info.ancres, 'la carte ne rend pas d\'ancres').toBeTruthy()
      for (const [nom, a] of Object.entries(info.ancres)) {
        if (GROUPES[nom]) for (const [n, x] of Object.entries(a)) expect(FORMES[GROUPES[nom]](x), `${nom}.${n}`).toBe(true)
        else expect(FORMES.point(a) || FORMES.zone(a) || FORMES.route(a), nom).toBe(true)
      }
    })
  })
})

// La copie des formes (en tête de ce fichier) ne doit rien ignorer de ce que le module cite : sinon, une sorte d'ancre
// ajoutée à index.js, que nulle mission ne cite encore, passerait sans qu'aucun test ne la relise (relecture de A2).
// Témoin : index.js qui gagne une sorte « ligne » (forme, article, lieu et citation d'une patrouille), sans mission qui
// la cite, laisse vert tout le reste de ce fichier ; cette garde, et la mission inventée plus bas, rougissent.
describe('la copie des formes connaît chaque sorte que cite le module', () => {
  it('chaque sorte que range ancresCitees (lue dans index.js) a sa forme et son article ici, chaque groupe sa sorte', () => {
    const citations = citationsDuSource(SOURCE_INDEX)
    expect(citations.length, 'aucune citation lue dans ancresCitees').toBeGreaterThan(0)
    expect(inconnuesDeLaCopie(citations)).toEqual([])
  })

  // Témoins : chaque écart entre le source et la copie est relevé.
  it.each([
    ['une sorte nouvelle, à la racine des ancres', '  return out\n}',
      "  if (m.patrouille) out.push({ champ: 'patrouille', sorte: 'ligne', nom: m.patrouille })\n  return out\n}",
      ['sorte ligne : pas de forme ici (FORMES)', 'sorte ligne : pas d\'article ici (AVEC_ARTICLE)']],
    ['une sorte nouvelle, dans un groupe nouveau', '  return out\n}',
      "  m.portes.forEach((nom, i) => out.push({ champ: `portes[${i}]`, sorte: 'porte', groupe: 'portes', nom }))\n  return out\n}",
      ['sorte porte : pas de forme ici (FORMES)', 'sorte porte : pas d\'article ici (AVEC_ARTICLE)',
        'groupe portes : absent ici (GROUPES), porte dans ancresCitees']],
    ['un abri rangé dans le groupe des sorties', "groupe: 'abris'", "groupe: 'sorties'", ['groupe sorties : sorte sortie ici, abri dans ancresCitees']],
    ['une sorte qui n\'est pas écrite en toutes lettres', "sorte: 'route'", 'sorte: m.convoi.sorte', ['une sorte qui n\'est pas écrite en toutes lettres']],
    ['un groupe qui n\'est pas écrit en toutes lettres', "groupe: 'places', nom: c.place", 'groupe: c.groupe, nom: c.place', ['un groupe qui n\'est pas écrit en toutes lettres']],
  ])('témoin : %s : relevé', (_, avant, apres, attendu) => {
    expect(SOURCE_INDEX.split(avant), `« ${avant} » absent d'index.js, ou plusieurs fois : témoin impossible`).toHaveLength(2)
    expect(inconnuesDeLaCopie(citationsDuSource(SOURCE_INDEX.replace(avant, apres)))).toEqual(attendu)
  })
})

describe('contrat : chaque ancre citée par une mission existe dans sa carte, de la bonne sorte', () => {
  MISSIONS.forEach((m, i) => {
    it(`M${m.numero} : ${ancresCitees(m).map(c => c.nom).join(', ')}`, () => {
      const { ancres } = cartes[i].info
      expect(ancres, 'la carte ne rend pas d\'ancres').toBeTruthy()
      for (const c of ancresCitees(m)) {
        const a = c.groupe ? (ancres[c.groupe] || {})[c.nom] : ancres[c.nom]
        expect(a, `${c.champ} : l'ancre « ${c.nom} » manque à la carte`).toBeDefined()
        expect(FORMES[c.sorte](a), `${c.champ} : l'ancre « ${c.nom} » n'a pas la forme d'${AVEC_ARTICLE[c.sorte]}`).toBe(true)
      }
      expect(() => resoudreAncres(m, ancres)).not.toThrow()
    })
  })
})

describe('ancresCitees et resoudreAncres', () => {
  // Une carte et une mission inventées, qui citent chaque sorte d'ancre.
  const ancres = {
    oeil: [1, 2, 3], regard: [4, 5, 6], autreOeil: [7, 8, 9], cadenas: [0, 1, 2],
    zone: { minX: -1, maxX: 1, minZ: -2, maxZ: 2 },
    route: { z: -4, depart: -55, sens: 1 },
    places: { banc: { x: 1, z: 2, assise: 0.4, debout: [0, 0.5], cap: 1.5 }, chaise: { x: 3, z: 4 }, tabouret: { x: 5, z: 5, cap: NaN },
      danse1: { x: 0, z: 6, cap: 0 }, bar1: { x: 2, z: 6, cap: 1.5 } },
    sorties: { porte: { x: 9, z: 9 }, ruelle: { x: -9, z: 9 } },
    abris: { igloo: { x: 0, z: -9 } },
    zones: {
      etal: { minX: 0, maxX: 2, minZ: -1, maxZ: 1 }, trottoir: { minX: -3, maxX: -2, minZ: 0, maxZ: 4 },
      foule: { minX: 2, maxX: 6, minZ: 2, maxZ: 6 }, reserve: { minX: 8, maxX: 7, minZ: 7, maxZ: 8 },
    },
    points: { appel: [1, 0, 0.5], cabine: [3, 0, 3], boite: { x: 1, z: 2 } },
  }
  const mission = {
    numero: 7, poste: { oeil: 'oeil', regard: 'regard' }, zone: 'zone',
    casting: {
      cibles: [{ place: 'banc' }, { zone: 'etal', routine: { type: 'appel', point: 'appel' } }, { place: 'chaise' }],
      gardes: { nombre: 2, entrees: [{}, { zone: 'trottoir' }] },
      civils: { zone: 'foule' },
      fete: { places: ['danse1', 'bar1'] },
    },
    sorties: ['ruelle'], abris: ['igloo'],
    choixMoral: { cadenas: 'cadenas' }, convoi: { route: 'route' },
  }

  // Les tests qui suivent passent par chaque sorte et chaque groupe : la mission inventée n'en oublie aucun de ceux que
  // le source d'ancresCitees range, et la lecture du source n'en manque aucun de ceux qu'elle cite à l'exécution.
  it('la mission inventée cite chaque sorte et chaque groupe que range ancresCitees (lus dans index.js)', () => {
    const cle = c => `${c.sorte} ${c.groupe ?? '(racine)'}`
    expect([...new Set(ancresCitees(mission).map(cle))].sort()).toEqual([...new Set(citationsDuSource(SOURCE_INDEX).map(cle))].sort())
  })

  it('ancresCitees : chaque citation, son champ, sa sorte, et son groupe pour les places, sorties et abris', () => {
    expect(ancresCitees(mission)).toEqual([
      { champ: 'poste.oeil', sorte: 'point', nom: 'oeil' },
      { champ: 'poste.regard', sorte: 'point', nom: 'regard' },
      { champ: 'zone', sorte: 'zone', nom: 'zone' },
      { champ: 'casting.cibles[0].place', sorte: 'place', groupe: 'places', nom: 'banc' },
      { champ: 'casting.cibles[1].zone', sorte: 'zone', groupe: 'zones', nom: 'etal' },
      { champ: 'casting.cibles[1].routine.point', sorte: 'point', groupe: 'points', nom: 'appel' },
      { champ: 'casting.cibles[2].place', sorte: 'place', groupe: 'places', nom: 'chaise' },
      { champ: 'casting.gardes.entrees[1].zone', sorte: 'zone', groupe: 'zones', nom: 'trottoir' },
      { champ: 'casting.civils.zone', sorte: 'zone', groupe: 'zones', nom: 'foule' },
      { champ: 'casting.fete.places[0]', sorte: 'place', groupe: 'places', nom: 'danse1' },
      { champ: 'casting.fete.places[1]', sorte: 'place', groupe: 'places', nom: 'bar1' },
      { champ: 'sorties[0]', sorte: 'sortie', groupe: 'sorties', nom: 'ruelle' },
      { champ: 'abris[0]', sorte: 'abri', groupe: 'abris', nom: 'igloo' },
      { champ: 'choixMoral.cadenas', sorte: 'point', nom: 'cadenas' },
      { champ: 'convoi.route', sorte: 'route', nom: 'route' },
    ])
  })

  it('resoudreAncres : les ancres citées, prises telles quelles dans la carte, et celles-là seulement', () => {
    expect(resoudreAncres(mission, ancres)).toEqual({
      oeil: [1, 2, 3], regard: [4, 5, 6], zone: ancres.zone,
      places: { banc: ancres.places.banc, chaise: ancres.places.chaise, danse1: ancres.places.danse1, bar1: ancres.places.bar1 },
      sorties: { ruelle: ancres.sorties.ruelle }, abris: { igloo: ancres.abris.igloo },
      zones: { etal: ancres.zones.etal, trottoir: ancres.zones.trottoir, foule: ancres.zones.foule },
      points: { appel: ancres.points.appel },
      cadenas: [0, 1, 2], route: ancres.route,
    })
    const l = resoudreAncres({ ...mission, poste: { oeil: 'autreOeil', regard: 'regard' } }, ancres)
    expect(l.oeil).toBe(ancres.autreOeil)
  })

  it('sans regard, cadenas ni convoi : null ; ni place, sortie, abri ni zone cités : vides', () => {
    const simple = { numero: 7, poste: { oeil: 'oeil', regard: null }, zone: 'zone', casting: { cibles: [{}] }, sorties: [], abris: [] }
    expect(ancresCitees(simple).map(c => c.champ)).toEqual(['poste.oeil', 'zone'])
    expect(resoudreAncres(simple, ancres)).toEqual({ oeil: [1, 2, 3], regard: null, zone: ancres.zone, places: {}, sorties: {},
      abris: {}, zones: {}, points: {}, cadenas: null, route: null })
  })

  // Témoins du contrat : chaque défaut est refusé, avec la mission, le champ et l'ancre en cause.
  it.each([
    ['un regard absent de la carte (le point d\'appel de M1, avant le sous-lot 3b)', { poste: { oeil: 'oeil', regard: 'pointAppel' } },
      /M7 : poste\.regard : l'ancre « pointAppel » manque à la carte/],
    ['une place absente', { casting: { cibles: [{ place: 'fauteuil' }] } }, /M7 : casting\.cibles\[0\]\.place : l'ancre « fauteuil » manque/],
    ['une sortie absente', { sorties: ['porte', 'toit'] }, /M7 : sorties\[1\] : l'ancre « toit » manque/],
    ['un abri absent', { abris: ['hangar'] }, /M7 : abris\[0\] : l'ancre « hangar » manque/],
    ['la zone citée comme cadenas (mauvaise sorte)', { choixMoral: { cadenas: 'zone' } }, /M7 : choixMoral\.cadenas : l'ancre « zone » n'a pas la forme d'un point/],
    ['un point cité comme zone', { zone: 'oeil' }, /M7 : zone : l'ancre « oeil » n'a pas la forme d'une zone/],
    ['une route absente', { convoi: { route: 'piste' } }, /M7 : convoi\.route : l'ancre « piste » manque/],
    ['une place prise à la racine plutôt que dans places', { casting: { cibles: [{ place: 'cadenas' }] } }, /M7 : casting\.cibles\[0\]\.place : l'ancre « cadenas » manque/],
    // Tâche 3b.12 : les places de la fête, une à une, dans le groupe places
    ['une place de la fête absente', { casting: { cibles: [{}], fete: { places: ['danse1', 'estrade'] } } },
      /M7 : casting\.fete\.places\[1\] : l'ancre « estrade » manque/],
    ['une place de la fête prise à la racine plutôt que dans places', { casting: { cibles: [{}], fete: { places: ['cadenas'] } } },
      /M7 : casting\.fete\.places\[0\] : l'ancre « cadenas » manque/],
    // Tâche 3b.4 : les zones nommées (cible, entrée de garde, civils), et le cap d'une place
    ['une zone de cible absente', { casting: { cibles: [{ zone: 'quai' }] } }, /M7 : casting\.cibles\[0\]\.zone : l'ancre « quai » manque/],
    ['une zone d\'entrée de garde absente', { casting: { cibles: [{}], gardes: { nombre: 1, entrees: [{ zone: 'quai' }] } } },
      /M7 : casting\.gardes\.entrees\[0\]\.zone : l'ancre « quai » manque/],
    ['une zone des civils absente', { casting: { cibles: [{}], civils: { zone: 'quai' } } }, /M7 : casting\.civils\.zone : l'ancre « quai » manque/],
    ['une zone prise à la racine plutôt que dans zones', { casting: { cibles: [{ zone: 'zone' }] } }, /M7 : casting\.cibles\[0\]\.zone : l'ancre « zone » manque/],
    ['une zone nommée qui n\'a pas la forme d\'une zone (minX après maxX)', { casting: { cibles: [{ zone: 'reserve' }] } },
      /M7 : casting\.cibles\[0\]\.zone : l'ancre « reserve » n'a pas la forme d'une zone/],
    ['une place au cap qui n\'est pas un nombre fini', { casting: { cibles: [{ place: 'tabouret' }] } },
      /M7 : casting\.cibles\[0\]\.place : l'ancre « tabouret » n'a pas la forme d'une place/],
    // Tâche 3b.6 : le point d'appel d'une routine, dans le groupe points
    ['un point d\'appel absent', { casting: { cibles: [{ zone: 'etal', routine: { type: 'appel', point: 'kiosque' } }] } },
      /M7 : casting\.cibles\[0\]\.routine\.point : l'ancre « kiosque » manque/],
    ['un point pris à la racine plutôt que dans points', { casting: { cibles: [{ zone: 'etal', routine: { type: 'appel', point: 'regard' } }] } },
      /M7 : casting\.cibles\[0\]\.routine\.point : l'ancre « regard » manque/],
    ['un point d\'appel qui n\'a pas la forme d\'un point', { casting: { cibles: [{ zone: 'etal', routine: { type: 'appel', point: 'boite' } }] } },
      /M7 : casting\.cibles\[0\]\.routine\.point : l'ancre « boite » n'a pas la forme d'un point/],
  ])('%s : erreur', (_, mutation, message) => {
    expect(() => resoudreAncres({ ...mission, ...mutation }, ancres)).toThrow(message)
  })

  it('une carte sans ancres (les cartes d\'avant la tâche A2 rendaient cameraPos, spawnBounds…) : erreur', () => {
    expect(() => resoudreAncres(mission, undefined)).toThrow(/M7 : la carte ne rend pas d'ancres/)
  })
})

describe('nombreDeCivils', () => {
  it('un nombre fixé : lui, sans tirage', () => {
    let tirages = 0
    expect(nombreDeCivils({ nombre: 24 }, () => { tirages++; return 0.5 })).toBe(24)
    expect(nombreDeCivils({ nombre: 0 }, () => { tirages++; return 0.5 })).toBe(0)
    expect(tirages).toBe(0)
  })

  it('[min, max] : un seul tirage, min + ⌊r × (max - min + 1)⌋ ; de 3 à 5, le 3 + ⌊r × 3⌋ d\'avant la tâche', () => {
    for (const r of [0, 0.2, 0.34, 0.5, 0.67, 0.999]) {
      let tirages = 0
      expect(nombreDeCivils({ nombre: [3, 5] }, () => { tirages++; return r })).toBe(3 + Math.floor(r * 3))
      expect(tirages).toBe(1)
    }
  })
})

// Valeurs du jeu d'aujourd'hui pour les champs que les tâches du socle branchent (A3 : le profil de caméra, A5 : le
// zoom) : elles partent de ce que le jeu faisait déjà, pris là où il le faisait. Les sous-lots 3b à 3d y mettent les
// vraies, mission par mission : ils changent alors ces relevés, sciemment.
//
// Brume que posait chaque carte avant la tâche A3 (src/maps/, commit 69ab74a, scene.fog = new THREE.Fog(couleur, début,
// fin)), de M1 à M6 : la tâche l'a passée dans le profil de sa mission, et la carte garde un ciel (son fond) de la même
// couleur. Plans de la caméra (0,1 et 200 m), soleil (20, 40, 10) et cadre d'ombre (±60 m) : ceux d'initScene avant la
// tâche (src/scene.js), communs à toutes les cartes ; la cible du soleil, celle de three par défaut (l'origine).
// Les missions que le sous-lot 3b a refaites sortent de ces relevés et entrent dans le bloc « valeurs du sous-lot 3b »,
// plus bas : M1 à la tâche 3b.7 (puis M2 en 3b.9, M6 en 3b.11) ; les sous-lots 3c et 3d font de même pour les leurs.
const BRUMES_D_AVANT_A3 = [
  [0x87a0b0, 50, 140], [0x0a0a18, 40, 100], [0x0a1520, 35, 95], [0x9ab0c0, 70, 160], [0xb0a088, 80, 180], [0x0a0a14, 60, 130],
]
const REFAITES_3B = [1, 2, 6]
const D_AUJOURDHUI = MISSIONS.filter(m => !REFAITES_3B.includes(m.numero))
describe('valeurs du jeu d\'aujourd\'hui (missions que leur sous-lot n\'a pas encore refaites)', () => {
  it('profil : la brume que posait sa carte ; plans de la caméra, soleil et cadre d\'ombre d\'avant la tâche A3', () => {
    D_AUJOURDHUI.forEach(m => {
      const [couleur, debut, fin] = BRUMES_D_AVANT_A3[m.numero - 1]
      expect(m.profil, `M${m.numero}`).toEqual({
        near: 0.1, far: 200,
        brume: { type: 'lin', couleur, debut, fin },
        soleil: { pos: [20, 40, 10], cible: [0, 0, 0] },
        cadreOmbre: 60,
      })
    })
  })

  // Témoin : avant la tâche A3 (commit 69ab74a), chaque carte posait sa brume (vu rouge pour les six).
  it('la carte ne pose plus de brume (celle du profil de sa mission la remplace au montage), et garde son ciel', () => {
    const posent = cartes.flatMap((c, i) => (c.brume === BRUME_TEMOIN ? [] : [`M${i + 1}`]))
    expect(posent, 'cartes qui posent encore leur brume').toEqual([])
    expect(D_AUJOURDHUI.map(m => cartes[m.numero - 1].fond?.getHex())).toEqual(D_AUJOURDHUI.map(m => BRUMES_D_AVANT_A3[m.numero - 1][0]))
  })

  // Zoom que posait le jeu avant la tâche A5 (commit 4b6e4e8), le même dans les six missions : ×4 au départ
  // (setZoom(4, { instant: true }) dans mountLevel), et la molette de ×3 à 6 + 2 × niveau de Lunette (main.js, maxZoom
  // de getStats, src/upgrades.js), soit ×6 sans la Lunette. Depuis la tâche, le zoom de la mission en décide (et la
  // Lunette relève son maximum de 15 % par niveau, décision 2) : 3b à 3d y mettront ceux de leurs postes.
  it('zoom : ×4 au départ, de ×3 à ×6 sans la Lunette, celui d\'avant la tâche A5', () => {
    for (const m of D_AUJOURDHUI) expect(m.zoom, `M${m.numero}`).toEqual({ depart: 4, min: 3, max: 6 })
  })

  // Tâche A8 : les règles sont branchées, chaque mission garde le jeu d'aujourd'hui ; les sous-lots 3b à 3d les remplissent.
  it('ni sortie, ni abri, ni réaction, ni perte de vue, ni fenêtre, ni radio, fin immédiate : le cône de 80° décide de la fuite, la réussite suit le ralenti', () => {
    for (const m of D_AUJOURDHUI) {
      expect([m.sorties, m.abris, m.fenetres, m.radio], `M${m.numero}`).toEqual([[], [], [], []])
      expect([m.reaction, m.perteDeVueS, m.fuiteMessages], `M${m.numero}`).toEqual([null, null, undefined])
      expect(m.fin, `M${m.numero}`).toEqual({ calmeS: 0 })
    }
  })
})

// Valeurs du sous-lot 3b (plan du sous-lot, tâches 3b.7, 3b.9, 3b.11 ; spec du lot 3, §3), mission par mission refaite.
// M1 (tâche 3b.7) : le toit d'en face, de nuit (22 h 47). Le poste regarde le point d'appel à hauteur de poitrine ; la
// brume de nuit de 40 à 110 m, de la couleur du ciel de la carte, cache le bord du sol et laisse les silhouettes des
// immeubles entre 60 et 110 m ; la lune (le soleil du profil, jamais réglé par la carte : spec §2, précisions de A3)
// derrière le tireur, haute, visée vers le point d'appel ; zoom et réglage de la lunette inchangés (×4 au départ, de ×3
// à ×6 ; 31 m) ; le marqueur reste (le tutoriel). Témoin : le m1.js d'avant la tâche (sans regard, la brume et le ciel
// de jour du menu, le soleil d'initScene), vu rouge.
// M1 (tâche 3b.8) : Markov à l'appel dans l'allée, son garde du corps qui le suit à 1,8 m (derrière ou devant lui), Anton
// qui dit « Il décroche. » au premier appel, la mention UNE BALLE au rapport, « IL TÉLÉPHONE » dans la fiche. Témoin : le
// m1.js de 3b.7 (Markov et son garde au hasard dans le marché, ni radio ni rapport), vu rouge.
// M2 (tâche 3b.9) : « La place », de nuit (23 h), vue du toit de 18 m. Le poste regarde le milieu de l'encaissement, devant
// la boucherie, à hauteur de poitrine ; la brume de nuit de 55 à 140 m (10 % à 45 m avant la tâche : 0 désormais) ; la
// lune derrière le tireur, à sa gauche, visée vers l'encaissement ; zoom et réglage inchangés (×4 au départ, de ×3 à ×6 ;
// 42 m) ; sans marqueur. Luc et Marc dans l'encaissement, chacun de son côté (la paire arrive en 3b.10), les deux gardes
// de part et d'autre, côté poste, les civils sur la place ; la ruelle, sortie de la carte que la mission citera en 3b.10.
// Témoin : le m2.js d'avant la tâche (« Niveau 2 : Parking », le regard au centre de la place, la brume de 40 à 100 m, le
// soleil d'initScene, tous les PNJ au hasard sur la place), vu rouge.
// M2 (tâche 3b.10) : les frères ne se quittent pas (Marc suit Luc à 1,2 m, à sa droite ou à sa gauche : la place la plus
// proche) ; la ruelle est la sortie de la mission, « {prenom} a filé par la ruelle. » à l'échec ; le survivant se fige
// 0,4 s à la chute de son frère, vue jusqu'à 15 m, puis court ; un tir manqué : accroupis 2,5 s (décision 13), puis la
// ruelle ; ENCHAÎNÉ sous 2 s (« Enchaîne, < 2 s ») ; Luc porte la sacoche que nomme la fiche (décision 10, première
// lecture), la ligne commune « DEVANT LA BOUCHERIE · TOUJOURS ENSEMBLE ». Témoin : le m2.js de 3b.9 (chacun de son côté,
// ni sortie ni réaction, la fiche d'A7), vu rouge.
// M6 (tâche 3b.11) : la villa Moreau, de nuit (23 h), vue de l'atelier sous verrière d'en face. Le poste regarde le
// milieu de la piste à hauteur de tête ; la lunette part à ×3 (le zoom de départ de la spec, §3, M6 : sa lentille
// couvre une dizaine de mètres à 38 m, la piste et ses bords ; toute la salle se voit sans la lunette), de ×3 à ×6,
// réglée à 38 m ; la brume de nuit d'avant (de 60 à 130 m, de la couleur du ciel de la carte) ; la lune entre par la
// baie, au-dessus de l'immeuble du tireur (34,5° de haut : son ombre s'arrête dans la rue). Le commanditaire assis sur
// le canapé du fond, au téléphone ; les deux gardes et les 24 invités dans la salle, hors des meubles (la fête à rôles
// fixes et la porte arrivent en 3b.12 et 3b.13). Témoin : le m6.js d'avant la tâche (départ à ×4, le soleil
// d'initScene, gardes et civils dans la zone de toute la salle), vu rouge.
describe('valeurs du sous-lot 3b', () => {
  it('M1 : poste, profil de nuit, zoom, réglage, marqueur, et le ciel de la carte à la couleur de la brume', () => {
    const m = missionFor(1)
    expect(m.poste).toEqual({ oeil: 'oeil', regard: 'regard' })
    expect(m.profil).toEqual({
      near: 0.1, far: 200,
      brume: { type: 'lin', couleur: 0x0a0a18, debut: 40, fin: 110 },
      soleil: { pos: [20, 45, 60], cible: [2, 0, -1] },
      cadreOmbre: 60,
    })
    expect(m.zoom).toEqual({ depart: 4, min: 3, max: 6 })
    expect([m.zero, m.marqueurs]).toEqual([31, true])
    expect(cartes[0].fond?.getHex(), 'le ciel de la carte de M1').toBe(0x0a0a18)
    expect([m.sorties, m.abris, m.fenetres, m.reaction, m.fin]).toEqual([[], [], [], null, { calmeS: 0 }])
  })

  it('M1 : « Il décroche. » au premier appel de Markov, UNE BALLE au rapport, l\'enchaînement par défaut, « IL TÉLÉPHONE » dans la fiche', () => {
    const m = missionFor(1)
    expect(EVENEMENTS).toContain('decroche')
    expect(m.radio).toEqual([{ evenement: 'decroche', texte: 'Il décroche.', fois: 1 }])
    expect([m.rapport, m.enchainement]).toEqual([{ uneBalle: true }, undefined])
    expect(m.fiche.entrees.map(e => e.signe)).toEqual(['COSTUME BLEU NUIT · IL TÉLÉPHONE'])
  })

  // Markov marche dans l'allée entre les deux rangées d'étals, puis téléphone au point d'appel (routine appel, tâche
  // 3b.8) ; son garde du corps le suit à 1,8 m, derrière lui ou devant lui (le suiveur, la place la plus proche) ; les
  // civils marchent dans le marché, hors des étals (zone nommée de la carte, tâche 3b.4).
  it('M1 : Markov à l\'appel dans l\'allée, son garde du corps qui le suit, les civils dans la zone du marché', () => {
    const { casting } = missionFor(1)
    expect(casting.cibles).toEqual([{ modele: 'gangster_man_01', femme: false, prenom: 'Markov', zone: 'allee',
      routine: { type: 'appel', point: 'appel' } }])
    expect(casting.gardes).toEqual({ nombre: 1, entrees: [{ routine: { type: 'suiveur', meneur: 0, decalage: [0, -1.8] } }] })
    expect(casting.civils).toEqual({ nombre: [3, 5], zone: 'marche', exclure: ['mafia_woman_02'] })
    expect(cartes[0].info.ancres.zones).toEqual({
      marche: { minX: -9, maxX: 9, minZ: -5, maxZ: 4 }, allee: { minX: -1.6, maxX: 8.4, minZ: -1.1, maxZ: -0.9 },
    })
    expect(cartes[0].info.ancres.points).toEqual({ appel: [2, 0, -1] })
  })

  it('M2 : « La place », poste, profil de nuit, zoom, réglage, sans marqueur, et le ciel de la carte à la couleur de la brume', () => {
    const m = missionFor(2)
    expect(m.nom).toBe('Niveau 2 : La place')
    expect(m.poste).toEqual({ oeil: 'oeil', regard: 'regard' })
    expect(m.profil).toEqual({
      near: 0.1, far: 200,
      brume: { type: 'lin', couleur: 0x0a0a18, debut: 55, fin: 140 },
      soleil: { pos: [-10, 45, 60], cible: [-2, 0, -19.5] },
      cadreOmbre: 60,
    })
    expect(m.zoom).toEqual({ depart: 4, min: 3, max: 6 })
    expect([m.zero, m.marqueurs]).toEqual([42, false])
    expect(cartes[1].fond?.getHex(), 'le ciel de la carte de M2').toBe(0x0a0a18)
  })

  it('M2 : la ruelle et son message, la stupeur de 0,4 s, la seconde chance de 2,5 s, ENCHAÎNÉ sous 2 s, la fiche', () => {
    const m = missionFor(2)
    expect([m.sorties, m.abris, m.fenetres, m.radio, m.perteDeVueS, m.fin]).toEqual([['ruelle'], [], [], [], null, { calmeS: 0 }])
    expect(m.reaction).toEqual({ stupeurS: 0.4, rayonChuteM: 15 })
    expect(m.fuiteMessages).toEqual({ ruelle: '{prenom} a filé par la ruelle.' })
    expect(m.apresTirManque).toEqual({ accroupiS: 2.5 })
    expect(m.enchainement).toEqual({ fenetreS: 2, points: 100, fil: '⚡ ENCHAÎNÉ (+100 pts)', mention: 'ENCHAÎNÉ' })
    expect(m.allure, 'la fuite à 0,6 × 8 = 4,8 m/s').toEqual({ cibles: 0.6, gardes: 0.4, imprevisibles: false })
    expect(m.fiche.entrees.map(e => e.signe)).toEqual(['POLO BLANC · SACOCHE', 'POLO BEIGE'])
    expect(m.fiche.commun).toBe('DEVANT LA BOUCHERIE · TOUJOURS ENSEMBLE')
  })

  // Les frères dans l'encaissement, devant la boucherie, chacun de son côté (la paire arrive en 3b.10) ; les gardes de
  // part et d'autre, côté poste (rapport M2 : « postes fixes vers (−7 ; −14) et (5 ; −14) ») ; les civils sur la place,
  // jusqu'à 2,5 m de l'encaissement. Les visages et le polo de Marc sont ceux d'A6 ; la ruelle, à l'embouchure 0,58 m
  // devant les façades, est une sortie de la carte, citée par la mission en 3b.10.
  it('M2 : Luc dans l\'encaissement avec sa sacoche, Marc qui le suit, les gardes de part et d\'autre, les civils sur la place, la ruelle', () => {
    const { casting } = missionFor(2)
    expect(casting.cibles).toEqual([
      { modele: 'gangster_man_02', femme: false, prenom: 'Luc', zone: 'encaissement', accessoire: 'sacoche' },
      { modele: 'gangster_man_02', teinteMaillage: { Ch01_Shirt: 0xd9c19a }, femme: false, prenom: 'Marc',
        routine: { type: 'suiveur', meneur: 0, decalage: [1.2, 0] } },
    ])
    expect(casting.gardes).toEqual({ nombre: 2, entrees: [{ zone: 'gardeOuest' }, { zone: 'gardeEst' }] })
    expect(casting.civils).toEqual({ nombre: [3, 5], zone: 'place', exclure: ['gangster_man_02'] })
    expect(cartes[1].info.ancres.zone).toEqual({ minX: -14, maxX: 14, minZ: -21, maxZ: 14 })
    expect(cartes[1].info.ancres.zones).toEqual({
      place: { minX: -14, maxX: 14, minZ: -16, maxZ: 14 },
      encaissement: { minX: -3, maxX: -1, minZ: -20.5, maxZ: -18.5 },
      gardeOuest: { minX: -8.5, maxX: -5.5, minZ: -15.5, maxZ: -12.5 },
      gardeEst: { minX: 3.5, maxX: 6.5, minZ: -15.5, maxZ: -12.5 },
    })
    // l'embouchure de la ruelle, reculée du rayon d'atteinte (FUITE.rayonArriveeM, 0,5 m) le long de l'axe qui vient du
    // milieu de l'encaissement : la sortie est atteinte à 11,52 m de Luc, 2,8 s après la chute de Marc (tâche 3b.10)
    expect(cartes[1].info.ancres.sorties).toEqual({ ruelle: { x: 9.48, z: -23.07 } })
  })

  it('M6 : poste, lunette à ×3 au départ, réglage, profil de nuit (la lune par la baie), sans marqueur, ciel', () => {
    const m = missionFor(6)
    expect(m.nom).toBe('Niveau 6 : La Fête')
    expect(m.poste).toEqual({ oeil: 'oeil', regard: 'regard' })
    expect(m.zoom).toEqual({ depart: 3, min: 3, max: 6 })
    expect(m.profil).toEqual({
      near: 0.1, far: 200,
      brume: { type: 'lin', couleur: 0x0a0a14, debut: 60, fin: 130 },
      soleil: { pos: [5, 55, 60], cible: [0, 0, -20] },
      cadreOmbre: 60,
    })
    expect([m.zero, m.marqueurs]).toEqual([38, false])
    expect(cartes[5].fond?.getHex(), 'le ciel de la carte de M6').toBe(0x0a0a14)
    expect(cartes[5].info.acoustics, 'le tireur est dans l\'atelier vitré').toBe('interieur')
    // la porte, sortie de la mission (tâche 3b.13), son message, la stupeur de 0,5 s ; fin immédiate. L'appel de 90 s
    // (tâche 3b.14, décisions 8 et 14) : une fenêtre ouverte au départ, dont l'échéance est l'événement raccroche, et la
    // ligne d'Anton au raccroché ; aucun minuteur à l'écran
    expect(EVENEMENTS).toContain('raccroche')
    expect([m.sorties, m.abris, m.perteDeVueS, m.fin]).toEqual([['porte'], [], null, { calmeS: 0 }])
    expect(m.fenetres).toEqual([{ nom: 'appel', depart: 'depart', dureeS: 90, echeance: { evenement: 'raccroche' } }])
    expect(m.radio).toEqual([{ evenement: 'raccroche', texte: 'Il raccroche. Il s\'en va.', fois: 1 }])
    expect(m.reaction).toEqual({ stupeurS: 0.5, rayonChuteM: 15 })
    expect(m.fuiteMessages).toEqual({ porte: 'Le commanditaire a quitté la fête.' })
    expect(m.apresTirManque, 'aucune seconde chance : la cible fuit par la porte').toBeUndefined()
    // la fuite à 2,5 m/s dans la foule (question 4 du plan) ; la foule fuit vers les côtés (fuite latérale des civils)
    expect(m.allure).toEqual({ cibles: 0.7, gardes: 0.5, imprevisibles: true, fuite: 2.5 })
    expect(m.fuite).toBe('laterale')
  })

  // La fête à rôles fixes (tâche 3b.12) : le commanditaire (son visage et son polo sombre d'A6), au téléphone, sans place
  // à lui (la fête la tire parmi les 14 places des non-danseurs), aucun garde (le briefing n'en a aucun : question 1 du
  // plan), 23 invités, les places de la fête citées une à une, trois modèles, deux leurres. La fiche dit ce que sait
  // Anton (briefing : DANSE : NON, TÉLÉPHONE : OUI, VISAGE : ????). Les ancres de la carte : les 24 places (10 danseurs
  // tournés vers le milieu de la piste ; 4 au bar, 2 au DJ, 2 à la baie, tournés vers +X ; 6 assis sur les deux canapés,
  // à 0,2 m, debout 1,2 m devant), la porte d'entrée (la sortie que 3b.13 citera, 0,6 m au-delà du mur gauche) ; ni la
  // salle (la zone des gardes et des civils de 3b.11) ni le canapé de 3b.11 (assis2 est à sa place).
  it('M6 : la fête à rôles fixes, le commanditaire sans place à lui, aucun garde, 23 invités ; les ancres de la villa', () => {
    const { casting, zone, fiche } = missionFor(6)
    expect(casting.cibles).toEqual([{ modele: 'gangster_man_02', teinteMaillage: { Ch01_Shirt: 0x3a3f4a },
      routine: { type: 'telephone' }, femme: false }])
    expect(casting.gardes).toEqual({ nombre: 0 })
    expect(casting.civils).toEqual({ nombre: 23 })
    expect(casting.fete).toEqual(FETE)
    expect(fiche.entrees).toEqual([{ cibleId: 0, nom: '???', role: 'COMMANDITAIRE',
      signe: 'NE DANSE PAS · TÉLÉPHONE À\u00a0L\'OREILLE · VISAGE INCONNU', portrait: null }])
    expect(zone).toBe('zone')
    const a = cartes[5].info.ancres
    expect([a.oeil, a.regard]).toEqual([[0, 17.6, 14.2], [0, 1.65, -20]])
    expect(a.zone).toEqual({ minX: -14, maxX: 14, minZ: -24.5, maxZ: -16.5 })
    expect(a.zones).toBeUndefined()
    const places = {}
    for (const [k, x] of [-4, -2, 0, 2, 4].entries()) {
      places[`danse${k + 1}`] = { x, z: -21.3, cap: Math.atan2(0 - x, -20 - -21.3) }
      places[`danse${k + 6}`] = { x, z: -18.7, cap: Math.atan2(0 - x, -20 - -18.7) }
    }
    for (const [k, z] of [-22.5, -21, -19.5, -18].entries()) places[`bar${k + 1}`] = { x: 11.7, z, cap: Math.PI / 2 }
    Object.assign(places, { dj1: { x: 1.5, z: -22.4, cap: Math.PI / 2 }, dj2: { x: 4.5, z: -22.4, cap: Math.PI / 2 },
      baie1: { x: 6.5, z: -17, cap: Math.PI / 2 }, baie2: { x: 9, z: -17, cap: Math.PI / 2 } })
    // Assis : les hanches à 0,3 m du dossier, le personnage posé sur le parquet (relecture de 3b.12 ; avant, z = −23,75
    // et −17,3, assise 0,2 : les tibias dans la banquette)
    for (const [k, x] of [-10.7, -9.5, -8.3].entries()) {
      places[`assis${k + 1}`] = { x, z: -24.05, assise: 0, debout: [0, 1.2], cap: 0 }
      places[`assis${k + 4}`] = { x, z: -17, assise: 0, debout: [0, -1.2], cap: Math.PI }
    }
    expect(Object.keys(a.places).sort()).toEqual(NOMS_FETE.slice().sort())
    for (const [nom, p] of Object.entries(places)) {
      const q = a.places[nom]
      expect(Object.keys(q).sort(), nom).toEqual(Object.keys(p).sort())
      for (const [k, v] of Object.entries(p)) {
        if (Array.isArray(v)) expect(q[k], `${nom}.${k}`).toEqual(v)
        else expect(q[k], `${nom}.${k}`).toBeCloseTo(v, 12)
      }
    }
    expect(a.sorties).toEqual({ porte: { x: -15.6, z: -20.5 } })
    expect(a.abris).toEqual({})
  })
})
