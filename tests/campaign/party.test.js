import { describe, it, expect, vi, afterEach } from 'vitest'
import * as PARTY from '../../src/campaign/party.js'
import { moduleModifie } from './moduleModifie.js'
import { FETE as FETE_REGLAGES } from '../../src/shot/tuning.js'

// La fête à rôles fixes de M6 (plan du sous-lot 3b, tâche 3b.12 ; spec du lot 3, §2 « 3b » : « exactement un téléphone
// à l'oreille parmi 24 invités, 10 danseurs fixes, place de la cible qui change selon la graine ») : src/campaign/
// party.js, pur. Vingt-quatre places nommées par rôle (10 danseurs, 4 au bar, 2 au DJ, 2 à la baie, 6 assis) ; la cible
// tirée parmi les 14 places des non-danseurs ; ses deux leurres (au modèle et au polo de la cible) sur la place voisine
// de la sienne et sur une place de l'autre posture ; les autres modèles de la fête mélangés sur le reste.
//
// Les places sont celles du tableau du plan (les ancres de src/maps/m6-fete.js : tests/m6.fete.test.js les lit sur la
// vraie carte) ; la fête et la cible, celles de la mission M6 de la tâche.
//
// Témoins (module neuf : vus rouges sur ses copies fautives, rejouées plus bas) : la cible gardée à une seule place (la
// mission de 3b.11, toujours au canapé) ; le premier leurre placé au hasard (loin de la cible) ; la place imposée qui
// saute le tirage (la suite des tirages décalée) ; standUp omis pour une place assise.

const VERS_PISTE = (x, z) => Math.atan2(0 - x, -20 - z)
const PLACES = {}
for (const [k, x] of [-4, -2, 0, 2, 4].entries()) {
  PLACES[`danse${k + 1}`] = { x, z: -21.3, cap: VERS_PISTE(x, -21.3) }
  PLACES[`danse${k + 6}`] = { x, z: -18.7, cap: VERS_PISTE(x, -18.7) }
}
for (const [k, z] of [-22.5, -21, -19.5, -18].entries()) PLACES[`bar${k + 1}`] = { x: 11.7, z, cap: Math.PI / 2 }
PLACES.dj1 = { x: 1.5, z: -22.4, cap: Math.PI / 2 }
PLACES.dj2 = { x: 4.5, z: -22.4, cap: Math.PI / 2 }
PLACES.baie1 = { x: 6.5, z: -17, cap: Math.PI / 2 }
PLACES.baie2 = { x: 9, z: -17, cap: Math.PI / 2 }
for (const [k, x] of [-10.7, -9.5, -8.3].entries()) {
  PLACES[`assis${k + 1}`] = { x, z: -24.05, assise: 0, debout: [0, 1.2], cap: 0 }
  PLACES[`assis${k + 4}`] = { x, z: -17, assise: 0, debout: [0, -1.2], cap: Math.PI }
}
const NOMS = [...Array.from({ length: 10 }, (_, k) => `danse${k + 1}`), 'bar1', 'bar2', 'bar3', 'bar4', 'dj1', 'dj2',
  'baie1', 'baie2', 'assis1', 'assis2', 'assis3', 'assis4', 'assis5', 'assis6']
const FETE = { places: NOMS, modeles: { gangster_man_02: 8, mafia_woman_02: 8, mafia_woman_03: 7 }, leurres: 2 }
const CIBLE = { modele: 'gangster_man_02', teinteMaillage: { Ch01_Shirt: 0x3a3f4a } }
const NON_DANSEURS = NOMS.filter(n => !n.startsWith('danse'))
const assise = nom => PLACES[nom].assise != null
const dist = (a, b) => Math.hypot(PLACES[a].x - PLACES[b].x, PLACES[a].z - PLACES[b].z)

// Un hasard à graine (mulberry32) qui compte ses tirages.
function hasard(graine) {
  let a = graine >>> 0
  const f = () => {
    f.n++
    a |= 0; a = a + 0x6D2B79F5 | 0
    let t = Math.imul(a ^ a >>> 15, 1 | a)
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
    return ((t ^ t >>> 14) >>> 0) / 4294967296
  }
  f.n = 0
  return f
}

afterEach(() => vi.restoreAllMocks())

// ─── Les cas, joués sur le module et sur ses copies fautives ─────────────────
function casRoles({ ROLES, roleDePlace }) {
  expect(ROLES).toEqual({ danse: 10, bar: 4, dj: 2, baie: 2, assis: 6 })
  expect(Object.values(ROLES).reduce((s, n) => s + n, 0)).toBe(24)
  expect(roleDePlace('danse3')).toBe('danse')
  expect(roleDePlace('danse10')).toBe('danse')
  expect(roleDePlace('bar4')).toBe('bar')
  expect(roleDePlace('dj1')).toBe('dj')
  expect(roleDePlace('baie2')).toBe('baie')
  expect(roleDePlace('assis6')).toBe('assis')
  expect(roleDePlace('canape')).toBe(null)
  expect(roleDePlace('porte')).toBe(null)
}

function casVoisine({ placeVoisine }) {
  // À égalité de distance, l'ordre des places libres départage (assis1 et assis3 sont à 1,2 m d'assis2)
  expect(placeVoisine('assis2', PLACES, NOMS)).toBe('assis1')
  expect(placeVoisine('assis2', PLACES, NOMS.filter(n => n !== 'assis1'))).toBe('assis3')
  expect(placeVoisine('bar2', PLACES, NOMS)).toBe('bar1')
  expect(placeVoisine('bar4', PLACES, NOMS)).toBe('bar3')
  expect(placeVoisine('dj1', PLACES, NOMS)).toBe('dj2')
  expect(placeVoisine('baie2', PLACES, NOMS)).toBe('baie1')
  // assis4 : assis5 (1,2 m) avant assis1 (6,45 m), de même rôle mais sur l'autre canapé
  expect(placeVoisine('assis4', PLACES, NOMS)).toBe('assis5')
  expect(placeVoisine('dj1', PLACES, NOMS.filter(n => n !== 'dj2'))).toBe(null)
}

// Vingt graines : le compte des rôles, des modèles, des leurres, des tirages ; la place de la cible qui change.
function casVingtGraines({ invitesDeLaFete }) {
  const r0 = vi.spyOn(Math, 'random')
  const places = new Set()
  for (let g = 1; g <= 20; g++) {
    const random = hasard(g)
    const { cible, invites } = invitesDeLaFete(PLACES, { random, fete: FETE, cible: CIBLE })
    expect(NON_DANSEURS, `graine ${g} : la cible chez les non-danseurs`).toContain(cible)
    places.add(cible)
    expect(invites.map(i => i.place), `graine ${g} : les 23 autres places, dans l'ordre`).toEqual(NOMS.filter(n => n !== cible))
    for (const i of invites) expect(i.role).toBe(PARTY.roleDePlace(i.place))
    expect(invites.filter(i => i.role === 'danse').length).toBe(10)
    const compte = {}
    for (const i of invites) compte[i.modele] = (compte[i.modele] ?? 0) + 1
    expect(compte, `graine ${g} : les modèles de la fête`).toEqual(FETE.modeles)
    // Les leurres, numérotés : 1, le voisin de la cible ; 2, celui de l'autre posture
    const leurres = invites.filter(i => i.leurre).sort((a, b) => a.leurre - b.leurre)
    expect(leurres.map(l => l.leurre)).toEqual([1, 2])
    for (const l of leurres) {
      expect(l.modele).toBe(CIBLE.modele)
      expect(l.teinte).toBe(0xffffff)
      expect(l.teinteMaillage).toEqual(CIBLE.teinteMaillage)
      expect(l.role).not.toBe('danse')
    }
    // Le premier leurre : la place libre de même rôle la plus proche de la cible
    const memeRole = NOMS.filter(n => n !== cible && PARTY.roleDePlace(n) === PARTY.roleDePlace(cible))
    const plusPres = Math.min(...memeRole.map(n => dist(n, cible)))
    expect(PARTY.roleDePlace(leurres[0].place), `graine ${g} : le premier leurre au rôle de la cible`).toBe(PARTY.roleDePlace(cible))
    expect(dist(leurres[0].place, cible), `graine ${g} : le premier leurre à côté de la cible (${cible})`).toBeCloseTo(plusPres, 9)
    // L'un assis, l'autre debout
    expect(new Set(leurres.map(l => assise(l.place))).size, `graine ${g} : un leurre assis, un debout`).toBe(2)
    // Les autres invités gardent leur polo : ni teinte imposée, ni polo de la cible
    for (const i of invites.filter(i => !i.leurre)) {
      expect(i.leurre).toBe(0)
      expect(i.teinte).toBeUndefined()
      expect(i.teinteMaillage).toBeUndefined()
    }
    expect(random.n, `graine ${g} : 22 tirages`).toBe(22)
  }
  expect(r0, 'aucun tirage de Math.random').not.toHaveBeenCalled()
  expect(places.size, `places de la cible : ${[...places].join(', ')}`).toBeGreaterThanOrEqual(6)
}

// La place imposée (route de développement ?placeCible=) : la cible y est, la suite des tirages ne change pas.
function casPlaceImposee({ invitesDeLaFete }) {
  for (let g = 1; g <= 20; g++) {
    const random = hasard(g)
    const { cible, invites } = invitesDeLaFete(PLACES, { random, fete: FETE, cible: CIBLE, placeImposee: 'assis2' })
    expect(cible).toBe('assis2')
    expect(['assis1', 'assis3']).toContain(invites.find(i => i.leurre === 1).place)
    expect(assise(invites.find(i => i.leurre === 2).place)).toBe(false)
    expect(random.n, `graine ${g} : 22 tirages`).toBe(22)
    // Même suite de tirages qu'à la cible tirée : le second leurre et le mélange en sont les tirages 2 à 22
    const libre = invitesDeLaFete(PLACES, { random: hasard(g), fete: FETE, cible: CIBLE })
    if (libre.cible === 'assis2') expect(invites).toEqual(libre.invites)
  }
  const bar = invitesDeLaFete(PLACES, { random: hasard(3), fete: FETE, cible: CIBLE, placeImposee: 'bar2' })
  expect(bar.cible).toBe('bar2')
  expect(bar.invites.find(i => i.leurre === 1).place).toBe('bar1')
}

function casErreurs({ invitesDeLaFete }) {
  expect(() => invitesDeLaFete(PLACES, { random: hasard(1), fete: FETE, cible: CIBLE, placeImposee: 'danse3' })).toThrow(/danse3/)
  expect(() => invitesDeLaFete(PLACES, { random: hasard(1), fete: FETE, cible: CIBLE, placeImposee: 'canape' })).toThrow(/canape/)
  // Une place de la fête que les lieux n'ont pas : une erreur qui la nomme
  const { bar4, ...sansBar4 } = PLACES
  expect(() => invitesDeLaFete(sansBar4, { random: hasard(1), fete: FETE, cible: CIBLE })).toThrow(/bar4/)
}

const COMMUN = { random: () => 0.5, groundY: 0.05, allure: { cibles: 0.7 }, sideFlee: true, civilColors: [0x111111, 0x222222] }
function casOptions({ optionsDInvite }) {
  const danseur = optionsDInvite({ place: 'danse3', role: 'danse', modele: 'mafia_woman_02' }, PLACES.danse3, COMMUN, 1)
  expect(danseur).toMatchObject({ isTarget: false, isGuard: false, isCivilian: true, x: 0, z: -21.3, groundY: 0.05,
    allure: COMMUN.allure, fleeSideways: true, lockState: 'dance', immobile: false, assise: null, standUp: null,
    female: true, color: 0x222222, casting: { model: 'mafia_woman_02', strict: true } })
  expect(danseur.cap).toBeCloseTo(VERS_PISTE(0, -21.3), 12)
  expect(danseur.casting.teinte).toBeUndefined()
  const assis = optionsDInvite({ place: 'assis5', role: 'assis', modele: 'gangster_man_02' }, PLACES.assis5, COMMUN)
  // assise 0 (posé sur le parquet : relecture de 3b.12) : assis quand même, jamais null
  expect(assis).toMatchObject({ isCivilian: true, x: -9.5, z: -17, lockState: null, immobile: true, assise: 0,
    standUp: [0, -1.2], cap: Math.PI, female: false })
  const bar = optionsDInvite({ place: 'bar2', role: 'bar', modele: 'mafia_woman_03' }, PLACES.bar2, COMMUN)
  expect(bar).toMatchObject({ lockState: null, immobile: true, assise: null, standUp: null, cap: Math.PI / 2, female: true })
  const leurre = optionsDInvite({ place: 'bar1', role: 'bar', modele: 'gangster_man_02', leurre: 1, teinte: 0xffffff,
    teinteMaillage: { Ch01_Shirt: 0x3a3f4a } }, PLACES.bar1, COMMUN)
  expect(leurre.casting).toEqual({ model: 'gangster_man_02', strict: true, teinte: 0xffffff, teinteMaillage: { Ch01_Shirt: 0x3a3f4a } })
}

// Les phases des 23 invités (optionsDInvite, i de 0 à 22, dans l'ordre des places : les dix danseurs d'abord) : dans
// [0 ; 1), aucune pareille ; d'un danseur à l'autre, au moins 5 % de la danse (sur le cercle : 0,97 et 0,02 sont à 5 %) ;
// d'un invité à l'autre, au moins 2 %. Aucun tirage (la même phase à chaque appel).
function casPhases({ optionsDInvite, invitesDeLaFete }) {
  const { invites } = invitesDeLaFete(PLACES, { random: hasard(3), fete: FETE, cible: CIBLE })
  const phases = invites.map((inv, i) => optionsDInvite(inv, PLACES[inv.place], COMMUN, i).phase)
  for (const p of phases) expect(p >= 0 && p < 1, `phase ${p} dans [0 ; 1)`).toBe(true)
  const ecartMin = ps => Math.min(...ps.flatMap((a, i) => ps.slice(i + 1).map(b => { const d = Math.abs(a - b) % 1; return Math.min(d, 1 - d) })))
  expect(invites.slice(0, 10).every(inv => inv.role === 'danse'), 'les dix danseurs d\'abord').toBe(true)
  expect(ecartMin(phases.slice(0, 10)), 'd\'un danseur à l\'autre').toBeGreaterThanOrEqual(0.05)
  expect(ecartMin(phases), 'd\'un invité à l\'autre').toBeGreaterThanOrEqual(0.02)
  expect(invites.map((inv, i) => optionsDInvite(inv, PLACES[inv.place], COMMUN, i).phase), 'aucun tirage').toEqual(phases)
}

describe('src/campaign/party.js : la fête à rôles fixes', () => {
  it('ROLES et roleDePlace : 24 places, 10 danseurs, le rôle lu dans le nom', () => casRoles(PARTY))
  it('placeVoisine : la place libre de même rôle la plus proche, l\'ordre des places à égalité', () => casVoisine(PARTY))
  it('invitesDeLaFete, 20 graines : cible chez les non-danseurs, 23 invités, 10 danseurs, modèles de la fête, deux leurres voisin et d\'autre posture, 22 tirages du seul random passé, au moins 6 places de cible', () => casVingtGraines(PARTY))
  it('invitesDeLaFete, placeImposee : la cible à sa place, le premier leurre à côté, la même suite de tirages', () => casPlaceImposee(PARTY))
  it('invitesDeLaFete : une place imposée de danseur ou hors de la fête, une place absente des lieux, des erreurs qui les nomment', () => casErreurs(PARTY))
  it('optionsDInvite : danseur verrouillé sur la danse, les autres immobiles, assis avec son assise et son pas debout, cap de la place, leurre au polo de la cible', () => casOptions(PARTY))
  it('optionsDInvite : une phase par invité, les danses et les poses assises décalées d\'un invité à l\'autre', () => casPhases(PARTY))
  it('même graine, même fête', () => {
    const a = PARTY.invitesDeLaFete(PLACES, { random: hasard(7), fete: FETE, cible: CIBLE })
    const b = PARTY.invitesDeLaFete(PLACES, { random: hasard(7), fete: FETE, cible: CIBLE })
    expect(a).toEqual(b)
  })
})


// L'appel de 90 s fini (tâche 3b.14 ; décision 8 de la spec : « l'écran s'éteint et il se lève ») : raccrocherEtPartir(
// cibles, porte, vitesseMS), chaque cible vivante qui téléphone encore (auTelephone, hors fuite) raccroche (raccrocher :
// écran éteint, debout devant son assise), puis part vers la porte (partirVers([x, z], vitesseMS)) ; une cible morte, ou
// déjà en fuite (le téléphone lâché), ne fait rien. Faux PNJ espions. Témoin : la cible morte qui part aussi, rejoué
// plus bas (vu rouge).
function espion(o) {
  const appels = []
  return { alive: true, state: 'phone', auTelephone: true, appels,
    raccrocher() { appels.push(['raccrocher']) }, partirVers(p, v) { appels.push(['partirVers', p, v]) }, ...o }
}
function casRaccrocherEtPartir({ raccrocherEtPartir }) {
  const vivante = espion(), morte = espion({ alive: false }), enFuite = espion({ state: 'flee' })
  const porte = { x: -15.6, z: -20.5 }
  raccrocherEtPartir([vivante, morte, enFuite], porte, 1.3)
  expect(vivante.appels, 'la vivante raccroche, puis part vers la porte').toEqual([['raccrocher'], ['partirVers', [-15.6, -20.5], 1.3]])
  expect(morte.appels, 'la morte ne fait rien').toEqual([])
  expect(enFuite.appels, 'celle qui fuit déjà ne fait rien').toEqual([])
}

// Les réglages de la musique de la fête (tâche 3b.15 ; src/audio.js), ceux du plan du sous-lot
describe('FETE.musique : la fête qu\'on entend (tâche 3b.15)', () => {
  it('niveau 0,05, 118 bpm, passe-bas à 220 Hz, coupure en 0,6 s', () => {
    expect(FETE_REGLAGES.musique).toEqual({ niveau: 0.05, tempoBpm: 118, passeBasHz: 220, coupureS: 0.6 })
  })
})

describe('src/campaign/party.js : raccrocherEtPartir, l\'appel fini (tâche 3b.14)', () => {
  it('seule la cible vivante au téléphone raccroche puis part vers la porte, à 1,3 m/s (FETE.departVitesse)', () => {
    expect(FETE_REGLAGES.departVitesse).toBe(1.3)
    casRaccrocherEtPartir(PARTY)
  })
  it('témoin : la cible morte qui part aussi : rouge ; la copie neutre passe', () => {
    const garde = "if (!c.alive || c.state === 'flee' || !c.auTelephone) continue"
    let rougi = false
    try { casRaccrocherEtPartir(moduleModifie('src/campaign/party.js', [garde, "if (c.state === 'flee' || !c.auTelephone) continue"])) }
    catch (e) { if (e?.name !== 'AssertionError') throw e; rougi = true }
    expect(rougi).toBe(true)
    casRaccrocherEtPartir(moduleModifie('src/campaign/party.js', [garde, garde]))
  })
})

// ─── Témoins rejoués ─────────────────────────────────────────────────
// Chaque copie fautive de src/campaign/party.js, exécutée telle quelle, fait rougir le cas qu'elle vise ; la copie
// neutre (le texte remplacé par lui-même) passe chaque cas.
describe('témoins rejoués', () => {
  const copie = remplacement => moduleModifie('src/campaign/party.js', remplacement)
  const temoin = (nom, remplacement, cas) => [nom, () => cas(copie(remplacement)), () => cas(copie([remplacement[0], remplacement[0]]))]
  const TEMOINS = [
    temoin('la cible gardée à une seule place (la mission de 3b.11, toujours au canapé)',
      ['const placeCible = placeImposee ?? tiree', "const placeCible = placeImposee ?? 'assis2'"], casVingtGraines),
    temoin('le premier leurre placé au hasard (loin de la cible)', ['const voisine = placeVoisine(placeCible, places, libres)',
      "const voisine = libres.filter(n => roleDePlace(n) !== 'danse')[Math.floor(random() * 13)]"], casVingtGraines),
    temoin('le mélange tiré avec Math.random', ['const j = Math.floor(random() * (i + 1))', 'const j = Math.floor(Math.random() * (i + 1))'], casVingtGraines),
    temoin('la place imposée qui saute le tirage (la suite décalée)', ['const tiree = nonDanseurs[Math.floor(random() * nonDanseurs.length)]',
      'const tiree = placeImposee ?? nonDanseurs[Math.floor(random() * nonDanseurs.length)]'], casPlaceImposee),
    temoin('standUp omis', ['standUp: place.debout ?? null,', ''], casOptions),
    temoin('les danseurs sans verrou', ["lockState: danse ? 'dance' : null,", 'lockState: null,'], casOptions),
    temoin('le leurre sans le polo de la cible', ['if (invite.leurre) {', 'if (false) {'], casOptions),
    temoin('une seule phase pour tous (la danse à l\'unisson)', ['phase: (i * PHI) % 1,', 'phase: 0.5,'], casPhases),
    temoin('des phases qui reviennent toutes les dix places (deux invités du même geste)',
      ['phase: (i * PHI) % 1,', 'phase: ((i % 10) * 0.1) % 1,'], casPhases),
  ]
  // Vrai quand une assertion du cas échoue sur la copie fautive. Une copie qui plante (TypeError, ReferenceError) n'est
  // pas un rouge : son erreur remonte telle quelle.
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
