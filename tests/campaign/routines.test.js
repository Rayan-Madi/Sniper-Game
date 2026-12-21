import { describe, it, expect } from 'vitest'

// Routines des PNJ (plan du sous-lot 3b, tâche 3b.6 ; contrat livré à 3c et à 3d) : src/campaign/routines.js, module pur
// (ni three ni DOM ; un PNJ y est lu par ses champs : mesh.position, mesh.rotation.y, alive, state, speed, routine,
// vitesseRoutine). Une routine mène la place, le cap, l'état, le clip et le téléphone d'un PNJ à chaque image (l'accroche
// unique de NPC.update, src/npc.js) : { type, point0, cap0(x, z), pas(dt, pos) → null | { x, z, cap, etat, clip, vitesse,
// telephone, evenement } }, plus sa phase (lecture). Deux routines ici :
// - le suiveur (la paire des frères de M2, le garde du corps de M1, Mira en M3) : sa place est un décalage [à droite du
//   meneur, devant lui] dans le repère du meneur ; il prend, parmi les places symétriques (±droite, ±devant), la plus
//   proche, pour ne jamais traverser son meneur quand celui-ci fait demi-tour ; il s'arrête de lui-même (pas rend null)
//   quand son meneur meurt ou fuit ;
// - l'appel (Markov en M1) : il marche dans l'allée le long de X (x tiré, z gardé, cap ±π/2), puis va au point d'appel et
//   y téléphone ; l'événement 'decroche' à la seule image où l'appel commence. Aucun tirage à la création ; la marche
//   tire son point (x seulement) et sa durée (entreS, sauf la première, premierApresS) à son début, l'appel sa durée.
// creerRoutine est la fabrique, que 3c étend (navette, poste fixe) : null pour { type: 'telephone' } (le commanditaire
// de M6, assis à sa place, reste mené par son état verrouillé), une erreur qui nomme un type inconnu.
//
// Témoins (module neuf : vus rouges sur ses copies fautives, rejouées ici, exécutées telles quelles,
// tests/campaign/moduleModifie.js) : la droite prise en +X ; la place du décalage seul ; l'événement rendu à chaque
// image de l'appel ; le suiveur qui ne s'arrête pas à la mort de son meneur.
import * as ROUTINES from '../../src/campaign/routines.js'
import { APPEL, SUIVEUR } from '../../src/shot/tuning.js'
import { moduleModifie } from './moduleModifie.js'

const DT = 1 / 60

// Un hasard scripté : la même valeur à chaque tirage ; n, le nombre de tirages faits.
function hasard(v = 0.5) {
  const f = () => { f.n++; return v }
  f.n = 0
  return f
}
// Un PNJ meneur tel que la routine le lit.
const meneurEn = (x, z, cap, plus = {}) => ({ mesh: { position: { x, z }, rotation: { y: cap } }, alive: true, state: 'walk', speed: 0.4, ...plus })

// La routine menée image par image depuis (x, z), la position rendue par pas réinjectée : une entrée par image, { t, phase,
// ...sortie de pas }.
function mener(routine, [x, z], dureeS) {
  const pos = { x, z }, out = []
  for (let k = 1; k * DT <= dureeS + 1e-9; k++) {
    const r = routine.pas(DT, pos)
    if (r === null) { out.push({ t: k * DT, fini: true }); break }
    pos.x = r.x; pos.z = r.z
    out.push({ t: k * DT, phase: routine.phase, ...r })
  }
  return out
}
// L'instant de la première image où vrai(entrée) après t0.
const premier = (images, vrai, t0 = 0) => images.find(i => i.t > t0 && vrai(i))?.t

// ─── Cas joués sur le module (le vrai, ou une copie fautive) ─────────
// La place dans le repère du meneur : un personnage qui regarde +Z (cap 0) a sa droite en -X (Mixamo).
function casPointDuSuiveur(R) {
  const p = (m, d) => { const { x, z } = R.pointDuSuiveur(m, d); return [+x.toFixed(9) + 0, +z.toFixed(9) + 0] }
  expect(p({ x: 0, z: 0, cap: 0 }, [1.2, 0]), 'cap 0, à sa droite').toEqual([-1.2, 0])
  expect(p({ x: 0, z: 0, cap: Math.PI / 2 }, [0, -1.8]), 'cap π/2, derrière').toEqual([-1.8, 0])
  expect(p({ x: 0, z: 0, cap: Math.PI / 2 }, [1.2, 0]), 'cap π/2, à sa droite').toEqual([0, 1.2])
  expect(p({ x: 2, z: -3, cap: 0 }, [1.2, 0.5]), 'à droite et devant, depuis sa position').toEqual([0.8, -2.5])
}

// Parmi les places symétriques, la plus proche de la position du suiveur : le meneur a fait demi-tour (cap π/2, il
// regarde +X), le suiveur en (2 ; 0) garde la place devant lui (1,8 ; 0), au lieu de passer au travers pour rejoindre
// la place derrière (-1,8 ; 0).
function casPlaceLaPlusProche(R) {
  const p = (meneur, d, pos) => { const { x, z } = R.placeLaPlusProche(meneur, d, pos); return [+x.toFixed(9) + 0, +z.toFixed(9) + 0] }
  expect(p(meneurEn(0, 0, Math.PI / 2), [0, -1.8], { x: 2, z: 0 })).toEqual([1.8, 0])
  expect(p(meneurEn(0, 0, Math.PI / 2), [0, -1.8], { x: -2, z: 0.3 })).toEqual([-1.8, 0])
  // à droite d'un meneur qui regarde +Z, ou à sa gauche quand le suiveur y est
  expect(p(meneurEn(0, 0, 0), [1.2, 0], { x: 1, z: 0 })).toEqual([1.2, 0])
  // quatre places quand le décalage a ses deux composantes
  expect(p(meneurEn(0, 0, 0), [0.9, -0.9], { x: 1, z: 1 })).toEqual([0.9, 0.9])
}

// L'appel de Markov, au hasard scripté (0,5 partout) : allée de -1,6 à 8,4 le long de X, point d'appel en (2 ; -1), 0,4 m/s,
// départ en (-1 ; -1). La marche va vers x = -1,6 + 0,5 + 0,5 × (10 - 1) = 3,4 pendant 6 s (premierApresS), puis vers le
// point : arrivée à 0,25 m, en x = 1,75, à 6 + 0,35 / 0,4 = 6,875 s ; appel de 20 s (de 15 à 25), fin à 26,875 s ; marche
// de 12,5 s (de 10 à 15) vers x = 3,4, atteint en 4,125 s, puis arrêt ; vers le point de nouveau à 39,375 s, arrivée à
// 39,375 + 1,15 / 0,4 = 42,25 s.
const ALLEE = { minX: -1.6, maxX: 8.4, minZ: -1.1, maxZ: -0.9 }
function appelScripte(R, random = hasard(0.5)) {
  return R.creerAppel({ random, reglages: APPEL, zone: ALLEE, point: [2, -1], vitesseMS: 0.4 })
}
function casAppel(R) {
  const random = hasard(0.5)
  const routine = appelScripte(R, random)
  expect(random.n, 'aucun tirage à la création').toBe(0)
  expect(routine.type).toBe('appel')
  expect(routine.point0, 'tirée dans sa zone : pas de point de départ').toBe(null)
  expect([routine.cap0(-1, -1), routine.cap0(5, -1)], 'tournée vers le point d\'appel').toEqual([Math.PI / 2, -Math.PI / 2])
  const images = mener(routine, [-1, -1], 45)
  // la première marche, vers (3,4 ; -1), à 0,4 m/s
  const a3s = images.find(i => Math.abs(i.t - 3) < 1e-9)
  expect([a3s.phase, a3s.etat, a3s.clip, a3s.vitesse, a3s.telephone]).toEqual(['marche', 'marche', 'Walk', 0.4, false])
  expect(a3s.x).toBeCloseTo(0.2, 2)
  // vers le point d'appel à 6 s, l'appel à l'arrivée à 0,25 m du point, à 6,875 s
  expect(premier(images, i => i.phase === 'versAppel')).toBeCloseTo(6, 1)
  const debut1 = premier(images, i => i.phase === 'appel')
  expect(Math.abs(debut1 - 6.875), `appel à ${debut1} s`).toBeLessThanOrEqual(0.05)
  const arrivee = images.find(i => i.t === debut1)
  expect(Math.abs(arrivee.x - 2), 'à 0,25 m du point').toBeLessThanOrEqual(0.25 + 1e-9)
  // un appel de 20 s, immobile, téléphone à l'oreille
  const fin1 = premier(images, i => i.phase !== 'appel', debut1)
  expect(Math.abs(fin1 - debut1 - 20), 'appel de 20 s').toBeLessThanOrEqual(0.05)
  const pendant = images.filter(i => i.t >= debut1 && i.t < fin1)
  expect(pendant.every(i => i.etat === 'arret' && i.clip === 'Idle' && i.vitesse === 0 && i.telephone && i.x === arrivee.x)).toBe(true)
  // la marche de 12,5 s vers (3,4 ; -1), qu'il atteint puis où il attend
  const marche2 = images.filter(i => i.t >= fin1 && i.phase === 'marche')
  expect(Math.max(...marche2.map(i => i.x))).toBeCloseTo(3.4, 6)
  expect(marche2.at(-1).etat, 'arrivé avant la fin de sa marche : il attend').toBe('arret')
  expect(marche2.at(-1).clip).toBe('Idle')
  const versAppel2 = premier(images, i => i.phase === 'versAppel', fin1)
  expect(Math.abs(versAppel2 - 39.375), `vers le point à ${versAppel2} s`).toBeLessThanOrEqual(0.05)
  const debut2 = premier(images, i => i.phase === 'appel', fin1)
  expect(Math.abs(debut2 - 42.25), `second appel à ${debut2} s`).toBeLessThanOrEqual(0.05)
  // téléphone à l'oreille pendant l'appel seulement ; 'decroche' à la seule première image de chaque appel
  expect(images.every(i => i.telephone === (i.phase === 'appel'))).toBe(true)
  expect(images.filter(i => i.evenement).map(i => [i.evenement, i.t])).toEqual([['decroche', debut1], ['decroche', debut2]])
  // toujours le long de l'allée : cap ±π/2, z gardé
  expect(images.every(i => Math.abs(Math.abs(i.cap) - Math.PI / 2) < 1e-12 && i.z === -1)).toBe(true)
  // tirages : le point de la première marche ; la durée de l'appel ; le point et la durée de la seconde marche ; la durée
  // du second appel
  expect(random.n).toBe(5)
}

// Le suiveur s'arrête de lui-même quand son meneur meurt ou fuit : le comportement d'avant reprend.
function casSuiveurFini(R) {
  const meneur = meneurEn(0, 0, 0)
  const s = R.suiveur({ meneur, decalage: [0, -1.8], reglages: SUIVEUR, vitesseMS: 0.3 })
  expect(s.pas(DT, { x: 0, z: -1.8 }), 'le meneur marche : il le suit').not.toBe(null)
  meneur.state = 'flee'
  expect(s.pas(DT, { x: 0, z: -1.8 }), 'le meneur fuit').toBe(null)
  meneur.state = 'walk'; meneur.alive = false
  expect(s.pas(DT, { x: 0, z: -1.8 }), 'le meneur est mort').toBe(null)
}

describe('routines.js : la place du suiveur', () => {
  it('pointDuSuiveur : le décalage [à droite, devant] dans le repère du meneur (sa droite en -X quand il regarde +Z)', () => casPointDuSuiveur(ROUTINES))
  it('placeLaPlusProche : parmi les places symétriques, la plus proche du suiveur (il ne traverse jamais son meneur)', () => casPlaceLaPlusProche(ROUTINES))
})

describe('routines.js : le suiveur', () => {
  it('point0 à sa place, cap0 celui de son meneur', () => {
    const meneur = meneurEn(2, -3, Math.PI / 2)
    const s = ROUTINES.suiveur({ meneur, decalage: [0, -1.8], vitesseMS: 0.3 })
    expect(s.type).toBe('suiveur')
    expect(s.point0.map(v => +v.toFixed(9) + 0)).toEqual([0.2, -3])
    expect(s.cap0(0.2, -3)).toBe(Math.PI / 2)
  })
  it('le meneur en marche : il va vers sa place, en ligne droite, au pas du meneur plus le rattrapage', () => {
    const meneur = meneurEn(0, 0, Math.PI / 2)
    const s = ROUTINES.suiveur({ meneur, decalage: [0, -1.8], vitesseMS: 0.3 })
    const r = s.pas(DT, { x: -2.8, z: 0 })
    // 1 m de retard : 0,4 + 1,5 × 1 = 1,9 m/s, borné à 1,5 × 0,4 = 0,6 m/s
    expect([r.etat, r.clip, r.telephone, r.evenement]).toEqual(['marche', 'Walk', false, null])
    expect(r.vitesse).toBeCloseTo(0.6, 9)
    expect(r.x).toBeCloseTo(-2.8 + 0.6 * DT, 9)
    expect(r.cap).toBeCloseTo(Math.PI / 2, 9)
  })
  it('le meneur arrêté : il s\'arrête à sa place, tourné comme lui', () => {
    const meneur = meneurEn(0, 0, 0.7, { state: 'idle' })
    const s = ROUTINES.suiveur({ meneur, decalage: [1.2, 0], vitesseMS: 0.3 })
    const place = ROUTINES.pointDuSuiveur({ x: 0, z: 0, cap: 0.7 }, [1.2, 0])
    const r = s.pas(DT, { x: place.x + 0.01, z: place.z })
    expect([r.etat, r.clip, r.vitesse, r.cap]).toEqual(['arret', 'Idle', 0, 0.7])
  })
  it('le meneur mort ou en fuite : pas rend null, la routine s\'arrête d\'elle-même', () => casSuiveurFini(ROUTINES))
})

describe('routines.js : l\'appel de Markov', () => {
  it('marche dans l\'allée, va au point, appel de 15 à 25 s, \'decroche\' une fois par appel, cap ±π/2 et z gardé', () => casAppel(ROUTINES))
})

describe('routines.js : creerRoutine, la fabrique', () => {
  const LIEUX = { zone: ALLEE, zones: { allee: ALLEE }, points: { appel: [2, 0, -1] }, places: {} }
  it('{ type: \'telephone\' } : null (le commanditaire de M6 reste mené par son état verrouillé)', () => {
    expect(ROUTINES.creerRoutine({ type: 'telephone' }, LIEUX, { random: hasard() })).toBe(null)
  })
  it('appel : le point pris dans les lieux (son x et son z), la zone donnée, la vitesse et les réglages APPEL', () => {
    const random = hasard(0.5)
    const r = ROUTINES.creerRoutine({ type: 'appel', point: 'appel' }, LIEUX, { random, zone: ALLEE, vitesseMS: 0.4 })
    expect([r.type, r.point0, random.n]).toEqual(['appel', null, 0])
    const images = mener(r, [-1, -1], 8)
    expect(Math.abs(premier(images, i => i.phase === 'appel') - 6.875)).toBeLessThanOrEqual(0.05)
  })
  it('suiveur : son meneur et son décalage', () => {
    const meneur = meneurEn(1, 1, 0)
    const r = ROUTINES.creerRoutine({ type: 'suiveur', meneur: 0, decalage: [1.2, 0] }, LIEUX, { meneur, vitesseMS: 0.5 })
    expect(r.type).toBe('suiveur')
    expect(r.point0.map(v => +v.toFixed(9) + 0)).toEqual([-0.2, 1])
  })
  it.each([
    ['un type inconnu', { type: 'danse' }, {}, /danse/],
    ['la forme d\'avant la tâche, une chaîne', 'telephone', {}, /routine/],
    ['un point d\'appel absent des lieux', { type: 'appel', point: 'cabine' }, { zone: ALLEE }, /cabine/],
    ['un appel sans zone', { type: 'appel', point: 'appel' }, {}, /zone/],
    ['un suiveur sans meneur', { type: 'suiveur', meneur: 3, decalage: [0, -1] }, {}, /meneur/],
  ])('%s : une erreur qui le nomme', (_, def, opts, message) => {
    expect(() => ROUTINES.creerRoutine(def, LIEUX, { random: hasard(), vitesseMS: 0.4, ...opts })).toThrow(message)
  })
})

describe('réglages (src/shot/tuning.js)', () => {
  it('APPEL et SUIVEUR : ceux du plan du sous-lot', () => {
    expect(APPEL).toEqual({ premierApresS: 6, dureeS: [15, 25], entreS: [10, 15], arriveeM: 0.25, poseS: 0.3 })
    expect(SUIVEUR).toEqual({ arretM: 0.05, gain: 1.5, rattrapage: 1.5, ecartMinM: 0.9 })
  })
})

// ─── Témoins rejoués ─────────────────────────────────────────────────
// Chaque copie fautive de src/campaign/routines.js, exécutée telle quelle, fait rougir le cas qu'elle vise ; la copie
// neutre (le texte remplacé par lui-même) passe chaque cas.
describe('témoins rejoués', () => {
  const copie = remplacement => moduleModifie('src/campaign/routines.js', remplacement, { APPEL, SUIVEUR })
  const temoin = (nom, remplacement, cas) => [nom, () => cas(copie(remplacement)), () => cas(copie([remplacement[0], remplacement[0]]))]
  const TEMOINS = [
    temoin('la droite prise en +X', ['return { x: x + devant * s - droite * c, z: z + devant * c + droite * s }',
      'return { x: x + devant * s + droite * c, z: z + devant * c - droite * s }'], casPointDuSuiveur),
    temoin('la place du décalage seul', ['const p = pointDuSuiveur(m, [sd * droite, sv * devant])',
      'const p = pointDuSuiveur(m, [droite, devant])'], casPlaceLaPlusProche),
    temoin('l\'événement rendu à chaque image de l\'appel', ["return sortie(pos.x, 'arret', true)",
      "return sortie(pos.x, 'arret', true, 'decroche')"], casAppel),
    temoin('le suiveur qui suit un meneur mort', ['if (!meneur.alive || meneur.state === \'flee\') return null',
      'if (meneur.state === \'flee\') return null'], casSuiveurFini),
  ]
  // Vrai quand une assertion du cas échoue sur la copie fautive. Une copie qui plante n'est pas un rouge : son erreur
  // remonte telle quelle, et le test le dit.
  const rouge = f => {
    try { f() } catch (e) { if (e?.name === 'AssertionError') return true; throw e }
    return false
  }
  it.each(TEMOINS)('%s : rouge', (_, fautive) => {
    expect(rouge(fautive)).toBe(true)
  })
  it.each(TEMOINS)('%s : la copie neutre passe le cas', (_, __, neutre) => {
    neutre()
  })
})

// Le suiveur ne passe jamais à moins de SUIVEUR.ecartMinM (0,9 m) de son meneur (tâche 3b.10 : la paire des frères de
// M2, « aucun passage au travers ») : le meneur qui se retourne de 90° vers lui et marche droit sur lui (Luc qui repart
// vers le côté où se tient Marc), le suiveur rejoint sa nouvelle place en s'écartant, au lieu de le frôler (0,55 m avant
// la tâche, sur la corde entre ses deux places). Témoin : le routines.js de 3b.6, rejoué plus bas (vu rouge).
function casEcartMin(R) {
  const meneur = meneurEn(0, 0, -Math.PI / 2, { speed: 0.6 })   // il regarde -X, vers le suiveur, et marche à 0,6 m/s
  const s = R.suiveur({ meneur, decalage: [1.2, 0], vitesseMS: 0.6 })
  const pos = { x: -1.2, z: 0 }   // le suiveur, à sa place d'avant le quart de tour (à sa droite quand il regardait +Z)
  let min = Infinity
  for (let k = 1; k <= 3 * 60; k++) {
    meneur.mesh.position.x -= 0.6 * DT
    const r = s.pas(DT, pos)
    pos.x = r.x; pos.z = r.z
    min = Math.min(min, Math.hypot(pos.x - meneur.mesh.position.x, pos.z - meneur.mesh.position.z))
  }
  expect(min, 'au plus près de son meneur').toBeGreaterThanOrEqual(SUIVEUR.ecartMinM - 1e-9)
  // et il a rejoint sa nouvelle place, à 1,2 m sur le côté
  const place = R.placeLaPlusProche(meneur, [1.2, 0], pos)
  expect(Math.hypot(place.x - pos.x, place.z - pos.z)).toBeLessThanOrEqual(0.05)
}

describe('routines.js : le suiveur ne frôle jamais son meneur', () => {
  it(`le meneur qui marche droit sur lui : jamais à moins de ${SUIVEUR.ecartMinM} m, puis à sa place`, () => casEcartMin(ROUTINES))

  it('témoin : le suiveur de 3b.6, sans l\'écart minimum, frôle son meneur : rouge', () => {
    const avant = moduleModifie('src/campaign/routines.js', ['if (dm < reglages.ecartMinM', 'if (false && dm < reglages.ecartMinM'], { APPEL, SUIVEUR })
    let rougi = false
    try { casEcartMin(avant) } catch (e) { if (e?.name !== 'AssertionError') throw e; rougi = true }
    expect(rougi).toBe(true)
  })
})

// Le départ vers un point (tâche 3b.14 : le commanditaire de M6, son appel fini, marche vers la porte) : allerVers({ point,
// vitesseMS }) marche droit vers [x, z] à vitesseMS, le cap vers le point, l'état 'marche' et le clip Walk ; arrivé, il
// s'y arrête (état 'arret', au point exactement), sans le dépasser. Aucun téléphone, aucun événement, aucun tirage ;
// point0 null (le PNJ part d'où il est) ; sa phase : 'marche', puis 'arret'. Témoin : une marche qui dépasse le point (x
// > 4 à 4 s), rejouée plus bas (vue rouge).
function casAllerVers(R) {
  const r = R.allerVers({ point: [4, 0], vitesseMS: 1.3 })
  expect([r.type, r.point0, r.phase]).toEqual(['depart', null, 'marche'])
  expect(r.cap0(0, 0), 'tourné vers le point dès le départ').toBeCloseTo(Math.PI / 2, 9)
  const images = mener(r, [0, 0], 4)
  const a2 = images.find(i => Math.abs(i.t - 2) < 1e-6)
  expect(Math.abs(a2.x - 2.6), `x = ${a2.x.toFixed(3)} à 2 s`).toBeLessThanOrEqual(0.02)
  expect([a2.z, a2.etat, a2.clip, a2.telephone, a2.evenement]).toEqual([0, 'marche', 'Walk', false, null])
  expect(a2.cap).toBeCloseTo(Math.PI / 2, 9)
  expect(a2.vitesse).toBeCloseTo(1.3, 9)
  const fin = images.at(-1)
  expect([fin.x, fin.z, fin.etat, fin.phase, fin.vitesse], 'arrivé : arrêté au point').toEqual([4, 0, 'arret', 'arret', 0])
  expect(images.filter(i => i.x > 4).length, 'jamais au-delà du point').toBe(0)
}

describe('routines.js : allerVers, le départ droit vers un point (tâche 3b.14)', () => {
  it('vers (4 ; 0) à 1,3 m/s depuis (0 ; 0) : x = 2,6 en 2 s, cap π/2, marche ; arrivé, arrêté au point', () => casAllerVers(ROUTINES))

  it('témoin : une marche qui dépasse le point : rouge ; la copie neutre passe', () => {
    const clamp = 'const pas = Math.min(d, vitesseMS * dt)'
    const copie = r => moduleModifie('src/campaign/routines.js', r, { APPEL, SUIVEUR })
    let rougi = false
    try { casAllerVers(copie([clamp, 'const pas = vitesseMS * dt'])) } catch (e) { if (e?.name !== 'AssertionError') throw e; rougi = true }
    expect(rougi).toBe(true)
    casAllerVers(copie([clamp, clamp]))
  })
})
