// Routines des PNJ (plan du sous-lot 3b, tâche 3b.6 ; contrat livré à 3c et à 3d). Une routine mène un PNJ image par
// image : sa place, son cap, son état, son clip et son téléphone, par l'accroche unique de NPC.update (src/npc.js), tant
// qu'il ne réagit ni ne fuit. Module pur : ni three ni DOM ; un PNJ y est lu par ses champs (mesh.position,
// mesh.rotation.y, alive, state : 'walk', 'flee'…, speed, routine, vitesseRoutine).
//
// Forme d'une routine (celle que 3c reprend pour la navette et le poste fixe, et 3b.14 pour le départ vers la porte) :
//   { type, phase (lecture : sa phase du moment), point0: [x, z] | null (où le PNJ apparaît ; null : tiré dans sa zone),
//     cap0(x, z) → rad (son cap de départ, depuis là où il apparaît),
//     pas(dt, pos) → null | { x, z, cap, etat: 'marche' | 'arret', clip, vitesse, telephone, evenement } }
// pas rend null quand la routine s'arrête d'elle-même (un suiveur dont le meneur est mort ou en fuite) : le PNJ reprend
// alors son comportement d'avant. cap : rotation autour de Y (NPC.mesh.rotation.y), 0 regarde +Z. Un PNJ mené par une
// routine avance en ligne droite, sans contourner : chaque carte garantit ses chemins libres (cheminsLibres,
// src/maps/controle.js ; règle « Lignes droites » du plan).
import { APPEL, SUIVEUR } from '../shot/tuning.js'

// La place du suiveur : decalage [à droite du meneur, devant lui] (m), dans le repère du meneur. La droite d'un
// personnage qui regarde +Z (cap 0) est -X, comme les modèles Mixamo.
export function pointDuSuiveur({ x, z, cap }, [droite, devant]) {
  const s = Math.sin(cap), c = Math.cos(cap)
  return { x: x + devant * s - droite * c, z: z + devant * c + droite * s }
}

// Parmi les places symétriques (±droite, ±devant), la plus proche de pos : au demi-tour du meneur, le suiveur garde son
// côté (il passe devant lui au lieu de le traverser) ; à 90°, il fait au plus un quart de tour autour de lui.
export function placeLaPlusProche(meneur, [droite, devant], pos) {
  const m = { x: meneur.mesh.position.x, z: meneur.mesh.position.z, cap: meneur.mesh.rotation.y }
  let best = null, dBest = Infinity
  for (const sd of droite ? [1, -1] : [1]) for (const sv of devant ? [1, -1] : [1]) {
    const p = pointDuSuiveur(m, [sd * droite, sv * devant])
    const d = Math.hypot(p.x - pos.x, p.z - pos.z)
    if (d < dBest) { dBest = d; best = p }
  }
  return best
}

// Le pas d'un PNJ (m/s) : celui de sa routine s'il en a une, sinon le sien ; 0 hors de la marche.
const vitesseDe = n => (n.state === 'walk' ? (n.routine ? n.vitesseRoutine : n.speed) : 0)

// Le suiveur (la paire des frères de M2, le garde du corps de M1, Mira en M3) : il rejoint sa place, la plus proche des
// places symétriques, au pas de son meneur plus un rattrapage proportionnel à son retard (gain), sans dépasser
// rattrapage fois le pas du meneur, ni son propre pas s'il est plus grand ; le meneur arrêté, il s'arrête à sa place,
// tourné comme lui. Il apparaît à la place du décalage, avec le cap de son meneur. Il ne passe jamais à moins de
// reglages.ecartMinM de lui (tâche 3b.10) : quand le meneur se retourne vers son côté et vient sur lui, le pas qui l'en
// approcherait davantage est repoussé sur ce cercle (il s'écarte en rejoignant sa place), au lieu de le frôler sur la
// corde entre ses deux places ; il reste dans le cercle du décalage, que la carte garantit libre.
export function suiveur({ meneur, decalage, reglages = SUIVEUR, vitesseMS }) {
  const p0 = pointDuSuiveur({ x: meneur.mesh.position.x, z: meneur.mesh.position.z, cap: meneur.mesh.rotation.y }, decalage)
  return {
    type: 'suiveur', phase: 'suit', point0: [p0.x, p0.z], cap0: () => meneur.mesh.rotation.y,
    pas(dt, pos) {
      if (!meneur.alive || meneur.state === 'flee') return null
      const place = placeLaPlusProche(meneur, decalage, pos)
      const vM = vitesseDe(meneur)
      const dx = place.x - pos.x, dz = place.z - pos.z, ecart = Math.hypot(dx, dz)
      if (ecart < reglages.arretM && vM === 0) {
        return { x: pos.x, z: pos.z, cap: meneur.mesh.rotation.y, etat: 'arret', clip: 'Idle', vitesse: 0, telephone: false, evenement: null }
      }
      const vMax = Math.max(vitesseMS, Math.max(vM, meneur.speed) * reglages.rattrapage)
      const v = Math.min(vMax, vM + reglages.gain * ecart)
      const pas = Math.min(ecart, v * dt)
      const loin = ecart > 1e-6
      let x = pos.x + (loin ? dx / ecart * pas : 0), z = pos.z + (loin ? dz / ecart * pas : 0)
      // Jamais plus près de son meneur que l'écart minimum : repoussé sur ce cercle, du côté où il est
      const mx = meneur.mesh.position.x, mz = meneur.mesh.position.z, dm = Math.hypot(x - mx, z - mz)
      if (dm < reglages.ecartMinM && dm > 1e-6) { x = mx + (x - mx) / dm * reglages.ecartMinM; z = mz + (z - mz) / dm * reglages.ecartMinM }
      const fait = Math.hypot(x - pos.x, z - pos.z)
      return {
        x, z,
        cap: fait > 1e-6 ? Math.atan2(x - pos.x, z - pos.z) : loin ? Math.atan2(dx, dz) : meneur.mesh.rotation.y,
        // la vitesse vraie de l'image (la visée qui mène un PNJ, __aimAt, la lit), pas celle visée
        etat: 'marche', clip: 'Walk', vitesse: dt > 0 ? fait / dt : v, telephone: false, evenement: null,
      }
    },
  }
}

// L'appel au téléphone (Markov en M1) : il marche dans son allée, le long de l'axe X (x tiré, z gardé, cap ±π/2), vers un
// point tiré à 0,5 m au moins des bouts de la zone ; arrivé avant la fin de sa marche, il attend. Puis il va au point
// d'appel ; à reglages.arriveeM de lui (le long de l'allée), il décroche ('decroche', à la seule image où l'appel
// commence) et téléphone, immobile, de reglages.dureeS ; puis il remarche reglages.entreS, et ainsi de suite. La première
// marche dure reglages.premierApresS. Aucun tirage à la création ; la marche tire son point (x seulement), puis sa durée
// (sauf la première), à son début ; l'appel tire sa durée à son début. point : [x, z] ; zone : l'allée ; random :
// Math.random dans le jeu, à graine dans les captures.
export function creerAppel({ random, reglages = APPEL, zone, point: [px], vitesseMS }) {
  const tirer = ([a, b]) => a + random() * (b - a)
  const versLeX = (x, cible) => (cible > x ? Math.PI / 2 : -Math.PI / 2)
  let phase = null, reste = 0, cibleX = 0, cap = 0, z = 0
  const marcher = premiere => {
    phase = 'marche'
    cibleX = zone.minX + 0.5 + random() * (zone.maxX - zone.minX - 1)
    reste = premiere ? reglages.premierApresS : tirer(reglages.entreS)
  }
  // Un pas le long de X vers cible, arrêté à rayon d'elle : la nouvelle abscisse (le cap suit le pas)
  const avancer = (x, cible, dt, rayon = 0) => {
    const d = cible - x, pas = Math.min(Math.max(0, Math.abs(d) - rayon), vitesseMS * dt)
    if (pas > 0) cap = versLeX(x, cible)
    return x + Math.sign(d) * pas
  }
  const sortie = (x, etat, telephone = false, evenement = null) => ({
    x, z, cap, etat, clip: etat === 'marche' ? 'Walk' : 'Idle', vitesse: etat === 'marche' ? vitesseMS : 0, telephone, evenement,
  })
  return {
    type: 'appel', point0: null, cap0: x => versLeX(x, px),
    get phase() { return phase ?? 'marche' },
    pas(dt, pos) {
      z = pos.z
      if (phase === null) { cap = versLeX(pos.x, px); marcher(true) }
      if (phase === 'appel') {
        reste -= dt
        if (reste > 0) return sortie(pos.x, 'arret', true)
        marcher(false)
      }
      if (phase === 'marche') {
        reste -= dt
        if (reste > 0) {
          const x = avancer(pos.x, cibleX, dt)
          return sortie(x, x !== pos.x ? 'marche' : 'arret')
        }
        phase = 'versAppel'
      }
      // Vers le point d'appel ; il décroche à reglages.arriveeM de lui
      const x = avancer(pos.x, px, dt, reglages.arriveeM)
      if (Math.abs(px - x) > reglages.arriveeM + 1e-9) return sortie(x, 'marche')
      phase = 'appel'
      reste = tirer(reglages.dureeS)
      return sortie(x, 'arret', true, 'decroche')
    },
  }
}

// Le départ vers un point (tâche 3b.14 : le commanditaire de M6, son appel de 90 s fini, marche vers la porte) : droit
// vers point ([x, z]) à vitesseMS, le cap vers lui à chaque image, sans contourner (la carte garantit le chemin libre :
// cheminsLibres) ; arrivé, il s'y arrête (état 'arret', au point exactement), sans jamais le dépasser. Ni téléphone ni
// événement, aucun tirage. point0 null : le PNJ part d'où il est (NPC.partirVers ; s'il se lève d'un canapé, du point où
// son lever le porte). phase : 'marche', puis 'arret'. point : où il va (la course que les autres laissent passer,
// NPC._course).
export function allerVers({ point: [px, pz], vitesseMS }) {
  let phase = 'marche', cap = null
  const sortie = (x, z, etat, vitesse) => ({ x, z, cap, etat, clip: etat === 'marche' ? 'Walk' : 'Idle', vitesse, telephone: false, evenement: null })
  return {
    type: 'depart', point: [px, pz], point0: null, cap0: (x, z) => Math.atan2(px - x, pz - z),
    get phase() { return phase },
    pas(dt, pos) {
      const dx = px - pos.x, dz = pz - pos.z, d = Math.hypot(dx, dz)
      if (cap === null) cap = d > 1e-9 ? Math.atan2(dx, dz) : 0
      if (phase === 'arret' || d < 1e-9) { phase = 'arret'; return sortie(px, pz, 'arret', 0) }
      cap = Math.atan2(dx, dz)
      const pas = Math.min(d, vitesseMS * dt)
      if (pas === d) { phase = 'arret'; return sortie(px, pz, 'arret', 0) }
      return sortie(pos.x + dx / d * pas, pos.z + dz / d * pas, 'marche', dt > 0 ? pas / dt : vitesseMS)
    },
  }
}

// La fabrique : la routine d'une cible ou d'une entrée de garde, d'après sa définition dans la mission
// (casting.cibles[i].routine, casting.gardes.entrees[i].routine ; en-tête de src/campaign/missions/index.js) et les
// lieux de la mission. meneur : le PNJ que suit un suiveur (une cible déjà posée) ; vitesseMS : l'allure de son rôle ;
// zone : celle où marche une cible à l'appel (son allée). null pour { type: 'telephone' } : le commanditaire de M6, assis
// à sa place, reste mené par son état verrouillé. Un type inconnu, un point d'appel que les lieux n'ont pas, un appel sans
// zone ou un suiveur sans meneur est une erreur qui le nomme.
export function creerRoutine(def, lieux, { random, meneur, vitesseMS, zone } = {}) {
  switch (def?.type) {
    case 'telephone': return null
    case 'appel': {
      const p = lieux.points?.[def.point]
      if (!p) throw new Error(`routine appel : le point « ${def.point} » manque aux lieux de la mission`)
      if (!zone) throw new Error('routine appel : il lui faut une zone (l\'allée où marche sa cible)')
      return creerAppel({ random, reglages: APPEL, zone, point: [p[0], p[2]], vitesseMS })
    }
    case 'suiveur':
      if (!meneur) throw new Error(`routine suiveur : son meneur (la cible ${def.meneur}) manque`)
      return suiveur({ meneur, decalage: def.decalage, reglages: SUIVEUR, vitesseMS })
    default:
      throw new Error(`routine : type inconnu « ${def?.type ?? def} »`)
  }
}
