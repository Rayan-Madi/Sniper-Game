// Données de mission (spec du lot 3, §2 a, approche B ; plan du lot 3a, tâche A2). Une mission par fichier, m1.js à
// m6.js : des données pures (ni three ni DOM), que main.js lit au montage de la mission (mountLevel) et que les tâches
// du socle branchent une à une. Elles portent les valeurs du jeu d'aujourd'hui ; les sous-lots 3b à 3d y mettent les
// vraies, mission par mission.
//
// La carte d'une mission (MAP_BUILDERS[numero - 1], src/maps/) ne dit que son décor : son sol (groundY), son écho
// (acoustics), sa pluie (rain) et ses ancres nommées (ancres). La mission cite ces ancres par leur nom ; chaque ancre
// citée existe dans sa carte, de la bonne sorte (contrat gardé par tests/campaign/missions.test.js).
//
// Sortes d'ancres (ancres d'une carte) :
//   point     [x, y, z] (m) : oeil (l'œil du tireur), regard (le point regardé au départ), cadenas (M3)…
//   zone      { minX, maxX, minZ, maxZ } (m) : le rectangle où les PNJ apparaissent et marchent
//   route     { z, depart, sens } : une route le long de X, à z ; un véhicule y entre à x = depart, vers +X (sens 1) ou
//             vers -X (sens -1)
//   places    { nom: { x, z, assise, debout, cap } } : où une cible ou un invité de la fête est posé ; assise : la hauteur
//             du personnage assis (m), debout : [dx, dz], où il se tient une fois levé, depuis l'assise (m), cap : vers
//             où il regarde (rad, comme NPC : 0 regarde +Z) ; les trois sont facultatifs
//   sorties   { nom: { x, z } } et abris { nom: { x, z } } : sorties et abris nommés (spec §2 f) ; aucun aujourd'hui
//   zones     { nom: zone } : des zones nommées (tâche 3b.4 du lot 3), où apparaissent et marchent une cible, un garde
//             ou les civils qui en citent une, hors des obstacles de la carte (src/campaign/apparitions.js)
//   points    { nom: [x, y, z] } : des points nommés (tâche 3b.6), que citent les routines (le point d'appel de Markov)
// Chaque carte rend oeil, zone, places, sorties et abris (ces trois-là vides au besoin), plus les points, routes et
// zones nommées que ses missions citent (zones et points sont facultatifs).
//
// Champs d'une mission :
//   numero       1 à 6 : l'ordre de la campagne, et sa carte, MAP_BUILDERS[numero - 1]
//   nom          le titre du HUD
//   points       les points d'amélioration gagnés à la réussite
//   poste        { oeil, regard } : ancres de l'œil du tireur et du point regardé au départ ; regard null : la vue part
//                à l'horizontale, vers -Z
//   zone         ancre de la zone des PNJ
//   zoom         { depart, min, max } : zoom de la lunette au départ (posé par mountLevel), le plus petit et le plus grand
//                à la molette (au moins ×1) ; max est celui de base, que l'amélioration Lunette multiplie par
//                1 + 0,15 × niveau (décision 2 ; getStats().maxZoomScale, src/upgrades.js ; bornesDuZoom, src/aim.js)
//   zero         le réglage de la lunette (m) : la distance qu'annonce Anton au briefing (décision 1 de la spec du lot 3),
//                affichée « ZÉRO n m » ; la balle recroise la ligne de visée à cette distance (src/shot/ballistics.js).
//                Déjà la vraie valeur, même pour M3, M4 et M5, que leurs sous-lots (3c, 3d) n'ont pas encore mises à
//                leur distance : de 20 à 44 m de leur poste, la balle y passe au-dessus de la visée, de 2 à 4 cm en M3
//                et M5, de 6 à 13 cm en M4 (réglée à 430 m)
//   profil       profil de caméra (spec §2 b) : near et far (m) ; brume { type: 'lin', couleur, debut, fin } ou
//                { type: 'exp2', couleur, densite } ; soleil { pos, cible } ; cadreOmbre, le demi-côté du cadre d'ombre
//                du soleil (m). mountLevel l'applique après la carte (applyCameraProfile, src/gfx/cameraProfile.js),
//                qui ne pose plus de brume ; hors mission (menu, PvP, fin de l'enquête), le profil hors mission revient.
//                Le soleil d'une mission se règle ici seulement : la carte ne le déplace pas (le profil, posé après
//                elle, l'écraserait sans bruit).
//   casting      { cibles, gardes, civils, fete } (spec §2 d ; tâche A6 : chaque cible a son visage, sans tirage).
//                cibles : une entrée par cible, { modele, femme }, posée au hasard dans la zone. modele : le modèle de
//                son portrait, le fichier d'un modèle de src/characters.js (MODELS), cherché dans tous les pools ; une
//                erreur au montage s'il n'existe pas. femme : le sexe du personnage de secours (modèle absent), celui du
//                modèle. Facultatifs : teinte (celle du modèle entier ; sans elle, aucune : la texture du portrait),
//                teinteMaillage ({ maillage: teinte } : celle de ces maillages seulement, le polo de Marc), place (une
//                ancre de places, où la cible est posée au lieu du hasard), routine (ce qui la mène, un objet ; tâche
//                3b.6, src/campaign/routines.js), prenom (son prénom pour les messages d'échec et la radio, 'Luc' ; tâche
//                3b.4), zone (une ancre de zones : la cible y apparaît, hors des obstacles, et y marche, au lieu de la
//                zone de la mission ; tâche 3b.4), accessoire (un objet porté, tenu sur un os, un nom d'ACCESSOIRES_CONNUS :
//                'sacoche', la sacoche d'encaissement de Luc en M2, que sa fiche nomme ; tâche 3b.10, src/npc.js).
//                routine : { type: 'telephone' } (au téléphone à sa place, assise s'il y a lieu, tant qu'elle ne fuit
//                pas : le commanditaire de M6) ; { type: 'appel', point } (elle marche dans sa zone, qu'elle doit avoir,
//                le long de X, puis téléphone au point, une ancre du groupe points ; Markov en M1) ; { type: 'suiveur',
//                meneur, decalage } (elle se tient auprès de la cible meneur, l'indice d'une cible d'avant elle, à
//                decalage [à sa droite, devant elle] (m) dans son repère, ou à la plus proche des places symétriques ;
//                elle y apparaît ; la paire des frères de M2). Une routine mène sa place, son cap, son clip et son
//                téléphone tant qu'elle ne réagit ni ne fuit ; la fuite l'arrête.
//                gardes { nombre, modele, teinte, entrees } : leur nombre ; modele, le modèle de tous les gardes de la
//                mission (et leur teinte, aucune sans elle), sinon un modèle tiré dans le pool des gardes ; entrees,
//                facultatif (tâche 3b.4) : une entrée par garde, dans l'ordre, de longueur nombre, [{ zone, routine }] ;
//                zone, facultative, une ancre de zones où ce garde apparaît, hors des obstacles, et marche ; un garde sans
//                entrée ou sans zone apparaît dans la zone de la mission, comme avant ; routine, facultative (tâche
//                3b.6) : { type: 'suiveur', meneur, decalage }, le suiveur d'une cible (meneur : son indice ; le garde
//                du corps de M1). modele et teinte valent pour tous (src/campaign/apparitions.js, optionsDeGarde,
//                nombreDeGardes).
//                civils { nombre, danse, exclure, zone } : un nombre, ou [min, max] tiré au hasard (nombreDeCivils) ;
//                danse : la foule danse (la fête) ; exclure : les modèles écartés de leur tirage, les sosies des cibles
//                (la règle « aucun modèle partagé » vaut par mission ; la foule de M6 partage exprès celui du
//                commanditaire) ; zone, facultative (tâche 3b.4) : une ancre de zones où ils apparaissent, hors des
//                obstacles, et marchent
//                fete, facultative (tâche 3b.12 ; M6) : { places, modeles, leurres }, la fête à rôles fixes
//                (src/campaign/party.js). places : les places de la fête, des ancres de places, nommées par rôle
//                ('danse1' à 'danse10', 'bar1'…, 'dj1', 'baie1', 'assis1'… : ROLES de party.js) ; la cible 0, sans place
//                à elle, est posée à l'une des places qui ne dansent pas, tirée à chaque montage, et un invité à chacune
//                des autres, au lieu des civils (civils.nombre en garde le compte : le nombre de places moins un) ;
//                modeles : { modèle: nombre } des invités, dont la somme vaut ce compte ; leurres : 0 à 2 invités au
//                modèle et à la teinte de la cible, pris dans modeles (le premier à côté d'elle, le second dans l'autre
//                posture). Les danseurs dansent sans fin ; les autres restent à leur place, sans marcher
//   allure       { cibles, gardes, imprevisibles, fuite? } : le pas des PNJ (m/s), celui des cibles, que les civils
//                suivent aussi, et celui des gardes ; imprevisibles : les cibles changent d'activité plus souvent
//                (src/npc.js) ; fuite, facultative (tâche 3b.13), un nombre positif : la vitesse de fuite des PNJ de la
//                mission (m/s, NPC.vitesseFuite), vers une issue comme autour d'un impact ; sans elle, speed × 8 (M6 :
//                2,5 m/s dans la foule)
//   marqueurs    le marqueur rouge au-dessus des cibles : en M1 seulement, le tutoriel (tâche A7). Sans marqueur, les
//                cibles ont l'ombre des civils (mountLevel) : une ombre que les civils n'ont pas les désignerait
//   fiche        { ordre, entrees } : la fiche des cibles dans le HUD (#target-dossier, src/campaign/fiche.js ; tâche
//                A7). entrees : une par cible, { cibleId, nom, role, signe, portrait } : cibleId, l'indice de sa cible
//                dans casting.cibles (le HUD la barre à sa mort, le lot 4 la retrouve par lui) ; nom, role et signe,
//                ceux de son briefing ; portrait, le nom de l'image de son briefing (portrait(nom),
//                src/campaign/portraits.js), ou null sans photo. ordre : les entrées suivent l'ordre de tir du
//                briefing, numérotées dans le HUD (M3, M4). commun, facultatif (tâche 3b.10) : une ligne commune aux
//                cibles, écrite sous leurs entrées (M2 : « DEVANT LA BOUCHERIE · TOUJOURS ENSEMBLE »)
//   fuite        'opposee' : un PNJ fuit à l'opposé du tir ; 'laterale' : vers la sortie latérale la plus proche (±X) ;
//                la fuite immédiate autour d'un impact (main.js, fleeNearby), celle des civils et des gardes, et celle des
//                cibles d'une mission sans sortie ni abri
//   sorties, abris  noms d'ancres de la carte (spec §2 f et décision 4 ; tâche A8 ; src/campaign/escape.js). Une
//                mission qui en déclare : ses cibles réagissent au coup (reaction) puis fuient vers l'issue la plus
//                proche, et une cible en fuite qui en atteint une (à FUITE.rayonArriveeM, src/shot/tuning.js) fait
//                échouer la mission ; le cône ne compte plus. Sans elles (les six missions d'aujourd'hui), le cône de 80°
//                décide (main.js, checkFledTargets) et les cibles fuient tout de suite autour d'un impact, comme avant
//   reaction     null, ou { stupeurS, rayonChuteM } (src/campaign/alarm.js), obligatoire dans une mission à sorties ou
//                abris : une cible réagit au plus tôt du son du départ (d / 343 s, jamais au silencieux) et de la chute
//                d'un collègue (cible ou garde) tombé à moins de rayonChuteM (m) et en vue, se fige stupeurS (s), puis fuit
//   perteDeVueS  null, ou N (s) : dans une mission à sorties ou abris, une cible en fuite hors de la vue du tireur plus
//                de N s d'affilée fait aussi échouer la mission (un rayon contre le décor solide)
//   fuiteMessages  facultatif, { <nom d'une sortie ou d'un abri>: texte } : l'écran d'échec quand une cible l'atteint,
//                {prenom} remplacé par le prénom de la cible (« Luc a filé par la ruelle. ») ; sinon celui de sa sorte
//                (MESSAGES_DE_FUITE, src/campaign/escape.js)
//   apresTirManque facultatif (tâche 3b.10), { accroupiS }, dans une mission à sorties ou abris : la seconde chance. Un coup
//                qui n'a tué aucune cible quand son départ s'entend : ses cibles, à leur instant de réaction (le son, d /
//                343), s'accroupissent sur place accroupiS s (sans stupeur), puis fuient vers l'issue la plus proche
//                (src/campaign/alarm.js ; décision 13 : M2, 2,5 s). La chute d'un collègue vue garde la réaction d'A8
//   fenetres     fenêtres de tir (spec §2 g ; src/campaign/window.js) : [{ nom, depart, dureeS, echeance }] ; ouverte au
//                premier signal de son événement depart (EVENEMENTS), son échéance tombe dureeS s plus tard, une fois :
//                { echec: texte } (la mission échoue), { penalite: points, fil } (le score perd ces points, le fil le
//                dit) ou { evenement } (signalé à la mission) ; la mort de la dernière cible les arrête. M6 en a une :
//                l'appel de 90 s, ouvert au départ, dont l'échéance est raccroche (tâche 3b.14)
//   radio        lignes d'Anton dans le fil, avec ses bips (spec §2 g ; src/campaign/radio.js) : [{ evenement, texte,
//                apresS, fois }] ; dite apresS s (0 par défaut) après son événement (EVENEMENTS), au plus fois fois (1 par
//                défaut), une ligne à la fois. M1 en a une (« Il décroche. », au premier appel de Markov ; tâche 3b.8),
//                M6 aussi (« Il raccroche. Il s'en va. », au bout de l'appel de 90 s ; tâche 3b.14)
//   fin          { calmeS, tantQue } (spec §2 g ; src/campaign/phase.js, creerFin ; lancerFin de main.js) : calmeS, les
//                secondes de calme après la mort de la dernière cible, en jeu, avant le ralenti et la réussite ; 0 : la fin
//                d'aujourd'hui, le ralenti tout de suite. Avec un calme, les corps restent dès la première mort.
//                tantQue, facultatif : une condition de CONDITIONS_DE_FIN (phase.js) ; le calme finit dès qu'elle tombe
//                ('cadenas' : le cadenas du choix moral tiré ; une mission sans choixMoral ne peut pas la nommer)
//   rapport      facultatif (tâche 3b.8), { uneBalle } : les mentions que le rapport de fin promet (src/campaign/
//                mentions.js, mentionsDuRapport) ; uneBalle : UNE BALLE, quand un seul tir a abattu toutes les cibles (M1 :
//                « Une balle, et tu quittes ce toit »)
//   enchainement facultatif (tâche 3b.8), { fenetreS, points, fil, mention } : la règle de l'enchaînement de la mission
//                (bonusEnchainement, mentions.js) : deux cibles abattues à moins de fenetreS s l'une de l'autre, au temps
//                de la mission, rapportent points, que le fil dit (fil), et mention au rapport (un nom, ou null sans
//                mention ; ENCHAÎNÉ en M2). Sans elle, la règle par défaut (ENCHAINEMENT, src/shot/tuning.js : 4 s,
//                100 points, « ⚡ DOUBLE ÉLIMINATION », sans mention)
//   musique      facultatif (tâche 3b.15), 'fete' (M6 seulement) : la musique qu'on entend pendant la mission, la basse
//                étouffée de la fête d'en face (src/audio.js, startMissionAmbience({ fete })), coupée par la panique (un
//                PNJ qui entre en fuite) ou la mort de la cible, et jamais relancée avant le départ suivant (main.js)
//   choixMoral   (M3 seulement) { cadenas, indice { apresS, texte }, points, victimes } : l'ancre du cadenas, l'indice
//                que le fil donne apresS secondes après le départ, les points et les victimes libérées par un tir sur
//                le cadenas
//   convoi       (M5 seulement) { route, vitesse } : l'ancre de la route, la vitesse du convoi (m/s)
import m1 from './m1.js'
import m2 from './m2.js'
import m3 from './m3.js'
import m4 from './m4.js'
import m5 from './m5.js'
import m6 from './m6.js'

export const MISSIONS = [m1, m2, m3, m4, m5, m6]

// Les événements que le jeu signale à la mission (main.js, signaler), que citent ses fenêtres de tir (depart, echeance
// evenement) et ses lignes de radio (evenement) :
//   depart        le départ de la mission (startLevel), à 0 s
//   premier-tir   le premier coup de feu de la mission ; tir : chaque coup de feu
//   cible         une cible abattue
//   fuite         une cible part vers une sortie ou un abri (au bout de sa réaction)
//   alerte        l'alerte des gardes
//   calme         la mort de la dernière cible, quand la fin est différée : le calme commence
//   cadenas       le cadenas du choix moral tiré
//   decroche      une cible décroche son téléphone (sa routine d'appel, src/campaign/routines.js : Markov en M1 ; tâche
//                 3b.8), signalé par la boucle (main.js, signalerEvenementsDesPnj)
//   raccroche     l'appel de la cible fini (l'échéance de la fenêtre appel de M6, au bout de 90 s ; tâche 3b.14) : elle
//                 raccroche et part vers la porte (echeanceDeFenetre de main.js, raccrocherEtPartir)
export const EVENEMENTS = ['depart', 'premier-tir', 'tir', 'cible', 'fuite', 'alerte', 'calme', 'cadenas', 'decroche', 'raccroche']

// Les accessoires qu'une cible peut porter (casting.cibles[i].accessoire) : les clés d'ACCESSOIRES de src/npc.js, que ce
// module pur n'importe pas (tests/npc.accessoires.test.js les compare). 3c y ajoute casque, registre et planchette.
export const ACCESSOIRES_CONNUS = ['sacoche']

// La mission n (1 à 6), celle de la carte MAP_BUILDERS[(n - 1) % 6].
export function missionFor(n) {
  return MISSIONS[(n - 1) % MISSIONS.length]
}

// Nombre de civils : le nombre fixé, sans tirage ; ou [min, max], un seul tirage (random, Math.random par défaut, à
// graine dans les captures).
export function nombreDeCivils({ nombre }, random = Math.random) {
  return Array.isArray(nombre) ? nombre[0] + Math.floor(random() * (nombre[1] - nombre[0] + 1)) : nombre
}

// Casting des civils d'une mission (options de spawnCharacter, src/characters.js) : les sosies de ses cibles écartés de
// leur tirage, en mode strict (un exclu que le jeu n'a pas est une erreur) ; null sans exclusion (un modèle tiré dans le
// pool des civils, comme avant). Pour les civils du montage et les victimes que libère le cadenas de M3, des civils de
// la mission elles aussi.
export function castingDesCivils(mission) {
  const { exclure } = mission.casting.civils
  return exclure ? { exclure, strict: true } : null
}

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
const AVEC_ARTICLE = { point: 'un point', zone: 'une zone', place: 'une place', sortie: 'une sortie', abri: 'un abri', route: 'une route' }

// Les ancres que cite la mission, dans l'ordre de ses champs : { champ, sorte, nom }, plus groupe (places, sorties,
// abris, zones ou points) pour une ancre rangée dans un groupe de la carte ; les autres sont à la racine de ses ancres.
export function ancresCitees(m) {
  const out = [{ champ: 'poste.oeil', sorte: 'point', nom: m.poste.oeil }]
  if (m.poste.regard) out.push({ champ: 'poste.regard', sorte: 'point', nom: m.poste.regard })
  out.push({ champ: 'zone', sorte: 'zone', nom: m.zone })
  m.casting.cibles.forEach((c, i) => {
    if (c.place) out.push({ champ: `casting.cibles[${i}].place`, sorte: 'place', groupe: 'places', nom: c.place })
    if (c.zone) out.push({ champ: `casting.cibles[${i}].zone`, sorte: 'zone', groupe: 'zones', nom: c.zone })
    if (c.routine?.point) {
      out.push({ champ: `casting.cibles[${i}].routine.point`, sorte: 'point', groupe: 'points', nom: c.routine.point })
    }
  })
  m.casting.gardes?.entrees?.forEach((e, i) => {
    if (e?.zone) out.push({ champ: `casting.gardes.entrees[${i}].zone`, sorte: 'zone', groupe: 'zones', nom: e.zone })
  })
  if (m.casting.civils?.zone) out.push({ champ: 'casting.civils.zone', sorte: 'zone', groupe: 'zones', nom: m.casting.civils.zone })
  m.casting.fete?.places.forEach((nom, i) => out.push({ champ: `casting.fete.places[${i}]`, sorte: 'place', groupe: 'places', nom }))
  m.sorties.forEach((nom, i) => out.push({ champ: `sorties[${i}]`, sorte: 'sortie', groupe: 'sorties', nom }))
  m.abris.forEach((nom, i) => out.push({ champ: `abris[${i}]`, sorte: 'abri', groupe: 'abris', nom }))
  if (m.choixMoral) out.push({ champ: 'choixMoral.cadenas', sorte: 'point', nom: m.choixMoral.cadenas })
  if (m.convoi) out.push({ champ: 'convoi.route', sorte: 'route', nom: m.convoi.route })
  return out
}

// Où va, dans les lieux de la mission, une ancre citée hors des groupes.
const LIEU = { 'poste.oeil': 'oeil', 'poste.regard': 'regard', zone: 'zone', 'choixMoral.cadenas': 'cadenas', 'convoi.route': 'route' }

// Les lieux de la mission : les ancres qu'elle cite, prises telles quelles dans celles de sa carte (ancres).
// { oeil, regard, zone, places, sorties, abris, zones, points, cadenas, route } : places, sorties, abris, zones et points
// ne gardent que les ancres citées ; regard, cadenas et route valent null quand la mission n'en cite pas. Erreur, qui
// nomme la mission, le champ et l'ancre, si une ancre citée manque à la carte ou n'a pas la forme de sa sorte.
export function resoudreAncres(m, ancres) {
  const qui = `M${m.numero}`
  if (!ancres) throw new Error(`${qui} : la carte ne rend pas d'ancres`)
  const lieux = { oeil: null, regard: null, zone: null, places: {}, sorties: {}, abris: {}, zones: {}, points: {}, cadenas: null, route: null }
  const propre = (o, k) => (o && Object.hasOwn(o, k) ? o[k] : undefined)
  for (const c of ancresCitees(m)) {
    const a = propre(c.groupe ? propre(ancres, c.groupe) : ancres, c.nom)
    if (a === undefined) throw new Error(`${qui} : ${c.champ} : l'ancre « ${c.nom} » manque à la carte`)
    if (!FORMES[c.sorte](a)) throw new Error(`${qui} : ${c.champ} : l'ancre « ${c.nom} » n'a pas la forme d'${AVEC_ARTICLE[c.sorte]}`)
    if (c.groupe) lieux[c.groupe][c.nom] = a
    else lieux[LIEU[c.champ]] = a
  }
  return lieux
}
