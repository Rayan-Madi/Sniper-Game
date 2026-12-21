import { describe, it, expect, vi, afterEach, afterAll } from 'vitest'
import * as THREE from 'three'

// Le passage d'un PNJ qui court droit vers un point (NPC.fuirVers : une cible vers une issue, qui ne contourne personne ;
// seconde relecture de la tâche 3b.13 du lot 3). Les PNJ calmes (ni en fuite, ni cibles, ni assis, ni menés par une
// routine) dont le corps est dans le couloir de sa course font un pas de côté, sans se tourner ni changer d'état, puis
// reviennent à leur place une fois le coureur passé, abattu, arrivé ou libéré : le coup dont la balle se perd ne fait fuir
// que la cible, qui court alors à travers une foule qui danse toujours. Le corps est celui des hanches (os Hips) : le
// clip de danse des modèles du jeu les porte jusqu'à 1,1 m devant l'ancre du personnage (mesh.position), puis les y
// ramène d'un coup à chaque boucle ; ce qui sort du couloir est toute l'empreinte, de l'ancre aux hanches. Troisième et
// quatrième relectures : le pas ne mène pas un PNJ à moins de 0,45 m d'un autre (casVoisin), et il ne glisse jamais à
// plus de 1,5 m/s (les pieds d'un danseur patinaient à 3 m/s).
//
// De vrais NPC sur de faux modèles au squelette Mixamo complet (tests/shot/fakeMixamo.js), un clip de course et un clip
// de danse de 20 s qui avance les hanches de 0,9 m en 1 s, puis les y garde jusqu'à sa boucle (le clip du jeu : 1 m en
// 5 s, 21,4 s). Le coureur est mis à jour avant les invités, comme la boucle du jeu (les cibles d'abord).
//
// Témoins : le code d'avant la relecture (aucun PNJ calme ne s'écarte : chaque cas rouge sur l'écart, vu avant le code),
// puis des copies de src/npc.js (tests/npcCopie.js), rejouées plus bas, une par règle.
const etat = vi.hoisted(() => ({ obstacles: [] }))
vi.mock('../src/scene.js', async () => {
  const THREE = await import('three')
  return { scene: new THREE.Scene(), setLighting: () => {}, camera: new THREE.PerspectiveCamera(), sun: new THREE.DirectionalLight() }
})
vi.mock('../src/maps/index.js', () => ({ getObstacles: () => etat.obstacles }))
vi.mock('three/examples/jsm/loaders/GLTFLoader.js', async () => {
  const THREE = await import('three')
  const { fakeMixamo } = await import('./shot/fakeMixamo.js')
  return {
    GLTFLoader: class {
      async loadAsync() {
        const g = fakeMixamo({ prefix: 'mixamorig' })
        const immobile = new THREE.QuaternionKeyframeTrack(`${g.bones.Spine.name}.quaternion`, [0, 20], [0, 0, 0, 1, 0, 0, 0, 1])
        g.animations.push(new THREE.AnimationClip('Run', 20, [immobile]))
        g.animations.push(new THREE.AnimationClip('Crouch', 20, [immobile]))
        g.animations.push(new THREE.AnimationClip('Dance', 20, [immobile,
          new THREE.VectorKeyframeTrack(`${g.bones.Hips.name}.position`, [0, 1, 20], [0, 1.03, 0, 0, 1.03, 0.9, 0, 1.03, 0.9])]))
        return g
      }
    },
  }
})

const { scene } = await import('../src/scene.js')
const characters = await import('../src/characters.js')
const reel = await import('../src/npc.js')
const { withSeed } = await import('../src/gfx/memtest.js')
const { boneKey } = await import('../src/shot/hitzones.js')
const { PASSAGE } = await import('../src/shot/tuning.js')
const { npcModifie } = await import('./npcCopie.js')

const journal = vi.spyOn(console, 'log').mockImplementation(() => {})
await characters.preloadCharacters()
afterAll(() => journal.mockRestore())

const DT = 1 / 60
// La fuite de M6 : 2,5 m/s (allure.fuite)
const ALLURE = { cibles: 0.7, gardes: 0.5, imprevisibles: false, fuite: 2.5 }
const BORNES = { minX: -50, maxX: 50, minZ: -50, maxZ: 50 }
let crees = []
// Les PNJ créés libérés, la scène vidée, les obstacles retirés : après chaque test, et au début de chaque cas (un test en
// joue plusieurs, sur le NPC du jeu ou sur une copie : les PNJ d'un cas, laissés dans la scène, seraient les voisins de
// ceux du suivant, dont le pas de côté se tient à l'écart)
function nettoyer() {
  for (const n of crees) n.dispose()
  crees = []
  scene.clear()
  etat.obstacles = []
}
afterEach(nettoyer)
const pnj = (N, o) => { const n = new N({ allure: ALLURE, bounds: BORNES, ...o }); crees.push(n); return n }
// Le coureur : une cible qui attend à sa place (verrouillée au repos) ; fuirVers lève le verrou
const coureur = (N, x, z) => pnj(N, { isTarget: true, x, z, lockState: 'idle' })
// Un invité immobile (un invité de la fête qui ne danse pas), debout
const invite = (N, x, z, o = {}) => pnj(N, { isCivilian: true, x, z, immobile: true, ...o })
const danseur = (N, x, z, cap) => pnj(N, { isCivilian: true, x, z, lockState: 'dance', cap })

function os(npc, bare) {
  let found = null
  npc.character.model.traverse(o => { if (!found && o.isBone && boneKey(o.name) === bare) found = o })
  return found
}
// Le corps d'un PNJ : ses hanches, dans le monde
const hanches = npc => { const h = os(npc, 'Hips'); h.updateWorldMatrix(true, false); return h.getWorldPosition(new THREE.Vector3()) }
const ecartDesCorps = (a, b) => { const p = hanches(a), q = hanches(b); return Math.hypot(p.x - q.x, p.z - q.z) }
const ancre = n => ({ x: n.mesh.position.x, z: n.mesh.position.z })
const loinDe = (n, p) => Math.hypot(n.mesh.position.x - p.x, n.mesh.position.z - p.z)
const ecartDAngle = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))
const bloque = ({ x, z }, r = 0.35) => etat.obstacles.some(o => x > o.minX - r && x < o.maxX + r && z > o.minZ - r && z < o.maxZ + r)
// Rouge sur l'assertion que vise le témoin (son message répond à attendu), et non sur une autre du cas : une autre
// assertion qui casse est relancée telle quelle
const rouge = (f, attendu) => {
  try { f() } catch (e) { if (e?.name === 'AssertionError' && attendu.test(e.message)) return true; throw e }
  return false
}
// Au sol, jamais moins de cet écart entre le coureur et un invité, de corps à corps (m) : le critère de la relecture
const ECART_MIN_M = 0.5
// Le pas de côté, au plus vite (m/s) : un pas de danse qui glisse, sans que les pieds patinent (quatrième relecture de
// 3b.13 : 1,2 m à 3 m/s, les pieds patinaient)
const PAS_MAX_MS = 1.5

// Le coureur part de (0 ; 0) vers (vers ; 0) à vitesse (m/s ; sans elle, celle de son allure, 2,5) ; les invités, déjà à
// leur place depuis calmeS secondes ; la course et apresS secondes de plus. parImage(t, c) à chaque image.
// → pour chaque invité : { min (l'écart des corps le plus petit), loin (l'écart le plus grand à sa place), retour (son
// écart à sa place à la fin), etats (ceux qu'il a eus), tourne (images où son cap a changé), dedans (images dans un
// obstacle), vitesse (la plus grande de son ancre d'une image à l'autre, m/s), place }
function mener(c, invites, { vers = 14, vitesse, calmeS = 1.5, apresS = 3, avantLaCourse, parImage, partir = false } = {}) {
  for (let k = 0; k < calmeS * 60; k++) for (const n of [c, ...invites]) n.update(DT)
  if (avantLaCourse) avantLaCourse()
  const r = invites.map(g => ({ g, place: { ...ancre(g), cap: g.mesh.rotation.y }, min: Infinity, loin: 0, etats: new Set(),
    tourne: 0, dedans: 0, vitesse: 0, avant: ancre(g) }))
  if (partir) c.partirVers([vers, 0], vitesse)   // le départ en marchant (tâche 3b.14)
  else c.fuirVers([vers, 0], vitesse)
  const images = Math.round((vers / (vitesse ?? ALLURE.fuite) + apresS) * 60)
  for (let k = 1; k <= images; k++) {
    if (!c.disposed) c.update(DT)
    for (const g of invites) g.update(DT)
    if (parImage) parImage(k * DT, c)
    for (const i of r) {
      if (c.alive && !c.disposed) i.min = Math.min(i.min, ecartDesCorps(c, i.g))
      i.loin = Math.max(i.loin, loinDe(i.g, i.place))
      i.etats.add(i.g.state)
      if (ecartDAngle(i.g.mesh.rotation.y, i.place.cap) > 1e-9) i.tourne++
      if (bloque(i.g.mesh.position)) i.dedans++
      i.vitesse = Math.max(i.vitesse, loinDe(i.g, i.avant) / DT)
      i.avant = ancre(i.g)
    }
  }
  for (const i of r) i.retour = loinDe(i.g, i.place)
  return r
}

// ─── Les cas, joués sur le NPC du jeu et sur ses copies ──────────────────────
// Un invité immobile presque sur la ligne du coureur (à 0,1 m) : le coureur ne passe jamais à moins de 0,5 m de lui ; il
// reste dans ses états calmes, sans se tourner, à moins d'un mètre de sa place, et y revient exactement.
function casSurLaLigne({ NPC, STATES }, { vitesse, lat = 0.1, partir = false } = {}) {
  nettoyer()
  withSeed(11, () => {
    const c = coureur(NPC, 0, 0)
    const [i] = mener(c, [invite(NPC, 6, lat)], { vitesse, partir })
    expect(i.min, `le coureur au plus près de l'invité : ${i.min.toFixed(3)} m`).toBeGreaterThanOrEqual(ECART_MIN_M)
    expect([...i.etats].filter(e => ![STATES.IDLE, STATES.SCRATCH, STATES.TALK].includes(e)), 'ses états calmes').toEqual([])
    expect(i.tourne, 'il ne se tourne pas').toBe(0)
    expect(i.loin, 'un pas de côté').toBeGreaterThan(0.3)
    expect(i.loin, 'à moins d\'un mètre de sa place').toBeLessThan(1)
    expect(i.vitesse, `son pas au plus vite : ${i.vitesse.toFixed(2)} m/s`).toBeLessThanOrEqual(PAS_MAX_MS + 1e-6)
    expect(i.retour, 'revenu à sa place').toBeLessThan(1e-9)
  })
}

// Un danseur dont l'ancre est hors du couloir (à 1,2 m de la ligne) et dont la danse porte le corps dedans (à 0,3 m
// environ) : c'est le corps qui s'écarte ; il danse toujours, sans se tourner, et son ancre revient à sa place.
function casCorpsDansLeCouloir({ NPC, STATES }) {
  nettoyer()
  withSeed(11, () => {
    const c = coureur(NPC, 0, 0), d = danseur(NPC, 6, -1.2, 0)
    let avance = null
    const [i] = mener(c, [d], { calmeS: 3, avantLaCourse: () => { avance = hanches(d).z - d.mesh.position.z } })
    expect(avance, 'la danse porte les hanches devant l\'ancre').toBeGreaterThan(0.7)
    expect(avance).toBeLessThan(1.1)
    expect(i.min, `le coureur au plus près du corps du danseur : ${i.min.toFixed(3)} m`).toBeGreaterThanOrEqual(ECART_MIN_M)
    expect([...i.etats], 'il danse à chaque image').toEqual([STATES.DANCE])
    expect(i.tourne, 'il ne se tourne pas').toBe(0)
    expect(i.vitesse, `son pas au plus vite : ${i.vitesse.toFixed(2)} m/s`).toBeLessThanOrEqual(PAS_MAX_MS + 1e-6)
    expect(i.retour, 'son ancre revenue à sa place').toBeLessThan(1e-9)
  })
}

// L'inverse : l'ancre dans le couloir (à 0,3 m de la ligne), le corps dehors (à 1,2 m environ, du même côté) : il
// s'écarte aussi, l'ancre jusqu'au bord du couloir (0,4 m), du côté du corps, sans aller plus loin (la boucle de la danse
// ramènerait le corps à l'ancre, devant le coureur : casBoucle), puis revient.
function casAncreDansLeCouloir({ NPC }) {
  nettoyer()
  withSeed(11, () => {
    const c = coureur(NPC, 0, 0), d = danseur(NPC, 6, -0.3, Math.PI)
    let bas = Infinity
    const [i] = mener(c, [d], { calmeS: 3, parImage: () => { bas = Math.min(bas, d.mesh.position.z) } })
    expect(i.min, 'le corps loin du coureur').toBeGreaterThan(1)
    expect(bas, 'l\'ancre au bord du couloir, du côté du corps').toBeCloseTo(-PASSAGE.demiLargeurM, 2)
    expect(i.loin, 'pas plus loin').toBeLessThan(PASSAGE.demiLargeurM - 0.3 + 1e-3)
    expect(i.retour, 'son ancre revenue à sa place').toBeLessThan(1e-9)
  })
}

// La boucle de la danse : le clip du jeu porte les hanches jusqu'à 1,1 m devant l'ancre, puis les y ramène d'un coup en
// recommençant (Dance : 21,4 s ; le faux clip, à 20 s). Un danseur dont l'ancre est à 0,6 m de la ligne et dont la danse
// porte le corps de l'autre côté (à 0,3 m), le clip bouclé pendant la course, le coureur à avantM de lui : 0,8 m (le
// corps ramené juste devant lui), 2,4 m (dans le couloir depuis une image : la danse reporte le corps de l'autre côté de
// la ligne pendant que le coureur approche) ; son corps ne passe pas devant le coureur ; il danse toujours, sans se
// tourner, et son ancre revient à sa place.
function casBoucle({ NPC, STATES }, { avantM = 0.8 } = {}) {
  nettoyer()
  withSeed(11, () => {
    const X = 4, calmeS = 0.5, boucleS = (X - avantM) / ALLURE.fuite
    const c = coureur(NPC, 0, 0)
    const d = pnj(NPC, { isCivilian: true, x: X, z: -0.6, lockState: 'dance', cap: 0, phase: (20 - calmeS - boucleS) / 20 })
    let avance = null, ramene = null
    const [i] = mener(c, [d], { calmeS, avantLaCourse: () => { avance = hanches(d).z - d.mesh.position.z },
      parImage: t => { if (ramene === null && t > boucleS + DT) ramene = hanches(d).z - d.mesh.position.z } })
    expect(avance, 'la danse porte les hanches devant l\'ancre').toBeGreaterThan(0.7)
    expect(ramene, 'la boucle les ramène à l\'ancre').toBeLessThan(0.1)
    expect(i.min, `le coureur au plus près du corps du danseur : ${i.min.toFixed(3)} m`).toBeGreaterThanOrEqual(ECART_MIN_M)
    expect([...i.etats], 'il danse à chaque image').toEqual([STATES.DANCE])
    expect(i.tourne, 'il ne se tourne pas').toBe(0)
    expect(i.retour, 'son ancre revenue à sa place').toBeLessThan(1e-9)
  })
}

// Accroupi par un impact (REACT) sur la ligne : il s'écarte accroupi, sans se relever avant la fin de sa réaction.
function casAccroupi({ NPC, STATES }) {
  nettoyer()
  withSeed(11, () => {
    const c = coureur(NPC, 0, 0), g = invite(NPC, 6, 0.1)
    const [i] = mener(c, [g], { avantLaCourse: () => g.react(new THREE.Vector3(6, 0, 30)) })
    expect(i.min, `le coureur au plus près de l'invité accroupi : ${i.min.toFixed(3)} m`).toBeGreaterThanOrEqual(ECART_MIN_M)
    expect(i.etats.has(STATES.REACT), 'accroupi').toBe(true)
    expect(i.etats.has(STATES.FLEE), 'il ne fuit pas').toBe(false)
    expect(i.tourne, 'il ne se tourne pas').toBe(0)
    expect(i.retour, 'revenu à sa place').toBeLessThan(1e-9)
  })
}

// Un mur de son côté (l'invité à 0,2 m de la ligne, le mur à 0,75 m : la place où il s'écarterait est dans le mur) : il
// passe de l'autre côté, devant le coureur encore loin, sans jamais entrer dans le mur.
function casMur({ NPC }) {
  nettoyer()
  withSeed(11, () => {
    etat.obstacles = [{ minX: 4, maxX: 8, minZ: 0.75, maxZ: 3 }]
    const c = coureur(NPC, 0, 0)
    const [i] = mener(c, [invite(NPC, 6, 0.2)])
    expect(i.dedans, 'jamais dans le mur').toBe(0)
    expect(i.min, `le coureur au plus près de l'invité : ${i.min.toFixed(3)} m`).toBeGreaterThanOrEqual(ECART_MIN_M)
    expect(i.retour, 'revenu à sa place').toBeLessThan(1e-9)
  })
}

// Un danseur dont la danse porte le corps à travers la ligne, dès le départ du coureur (de 0,4 m d'un côté à 0,5 m de
// l'autre en 1 s), dans le couloir dès la première image (2,4 m devant le coureur) : il s'écarte du côté où était son
// corps quand le couloir l'a pris, et n'en change pas tant qu'il y est (sinon il repasserait devant le coureur), même
// quand le milieu de son empreinte, de l'ancre au corps, passe de l'autre côté.
function casCoteGarde({ NPC }) {
  nettoyer()
  withSeed(11, () => {
    const c = coureur(NPC, 0, 0), d = danseur(NPC, 2.4, -0.4, 0)
    const z0 = d.mesh.position.z
    let bas = Infinity, haut = -Infinity
    const [i] = mener(c, [d], { calmeS: 0, parImage: () => {
      const dz = d.mesh.position.z - z0
      bas = Math.min(bas, dz); haut = Math.max(haut, dz)
    } })
    expect(bas, 'un pas de côté, du côté de son corps (vers -z)').toBeLessThan(-0.3)
    expect(haut, 'jamais de l\'autre côté').toBeLessThanOrEqual(1e-9)
    expect(i.vitesse, `son pas au plus vite : ${i.vitesse.toFixed(2)} m/s`).toBeLessThanOrEqual(PAS_MAX_MS + 1e-6)
  })
}

// Ceux qui ne s'écartent pas : un invité assis (son canapé est sa place), une cible (elle ne quitte sa place que par sa
// réaction), un PNJ mené par une routine (elle mène sa place), même accroupi par un impact (REACT, que l'accroche de
// routine laisse au PNJ : la routine reprend à sa place à la fin de la réaction).
function casExclus({ NPC }) {
  nettoyer()
  withSeed(11, () => {
    const c = coureur(NPC, 0, 0)
    const poste = { type: 'poste', phase: 'poste', point0: null, cap0: () => 0,
      pas: (dt, pos) => ({ x: pos.x, z: pos.z, cap: 0, etat: 'arret', clip: 'Idle', vitesse: 0, telephone: false, evenement: null }) }
    const mene = pnj(NPC, { isCivilian: true, x: 9, z: 0.1, routine: poste })
    const r = mener(c, [
      invite(NPC, 5, 0.1, { assise: 0, standUp: [0, 1.2] }),
      pnj(NPC, { isTarget: true, x: 7, z: 0.1, lockState: 'idle' }),
      mene,
    ], { avantLaCourse: () => mene.react(new THREE.Vector3(9, 0, 30), { dureeS: 10 }) })
    expect(r.map(i => +i.loin.toFixed(6)), 'assis, cible, mené par une routine : à leur place').toEqual([0, 0, 0])
  })
}

// Seul compte qui court dans la même scène : le coureur posé dans une autre scène (un autre monteur de mission), l'invité
// sur sa ligne dans celle du jeu reste à sa place.
function casAutreScene({ NPC }) {
  nettoyer()
  withSeed(11, () => {
    const c = coureur(NPC, 0, 0)
    new THREE.Scene().add(c.mesh)
    const [i] = mener(c, [invite(NPC, 6, 0.1)])
    expect(i.loin, 'à sa place').toBe(0)
  })
}

// Aucun tirage : la même course, le danseur dans le couloir (il s'écarte) ou loin d'elle (il reste à sa place), tire le
// même nombre de fois au hasard (les seuls tirages sont ceux de son minuteur d'état).
function casSansTirage({ NPC }) {
  nettoyer()
  const tirages = z => withSeed(11, () => {
    const c = coureur(NPC, 0, 0), d = danseur(NPC, 6, z, 0)
    for (let k = 0; k < 90; k++) for (const n of [c, d]) n.update(DT)
    const hasard = vi.spyOn(Math, 'random')
    try {
      const [i] = mener(c, [d], { calmeS: 0 })
      return { loin: i.loin, n: hasard.mock.calls.length }
    } finally { hasard.mockRestore(); for (const n of crees) n.dispose(); crees = [] }
  })
  const dedans = tirages(-0.8), dehors = tirages(-20)   // son corps à 0,1 m de la ligne, ou à 19 m
  expect(dedans.loin, 'dans le couloir : un pas de côté').toBeGreaterThan(0.3)
  expect(dehors.loin, 'loin de la course : à sa place').toBe(0)
  expect(dedans.n, 'autant de tirages dans le couloir que loin de lui').toBe(dehors.n)
}

// La course finie à 3 s (le coureur en (7,5 ; 0)) : un invité écarté, 1,5 m devant lui, revient à sa place ; un fuyard
// parti alors de (9,5 ; -1,5), à l'opposé d'un tir venu de (9,5 ; -10), traverse tout droit ce qui était le couloir.
// finir(coureur) : ce qui finit la course (la mort, flee(), la libération) ; arrivee : la course finit à son point.
function casFinDeCourse({ NPC, STATES }, finir, { arrivee = false } = {}) {
  nettoyer()
  withSeed(11, () => {
    const c = coureur(NPC, 0, 0), g = invite(NPC, 9, 0.1)
    const f = pnj(NPC, { isCivilian: true, x: 9.5, z: -1.5, lockState: 'idle' })
    let place = null, ecarte = 0, fini = false
    const [i] = mener(c, [g, f], { vers: arrivee ? 7.5 : 14, apresS: arrivee ? 3 : 0, avantLaCourse: () => { place = ancre(g) },
      parImage: t => {
        if (fini || t < 3 - 1e-9) return
        fini = true
        ecarte = loinDe(g, place)
        if (finir) finir(c)
        f.flee(new THREE.Vector3(9.5, 0, -10))
      } })
    expect(ecarte, 'écarté avant la fin de la course').toBeGreaterThan(0.3)
    expect(i.retour, 'la course finie, revenu à sa place').toBeLessThan(1e-9)
    expect(f.state).toBe(STATES.FLEE)
    expect(f.mesh.position.z, 'le fuyard a traversé').toBeGreaterThan(2)
    expect(Math.abs(f.mesh.position.x - 9.5), 'le fuyard tout droit').toBeLessThan(1e-9)
  })
}

// Un voisin du côté où il s'écarterait (troisième relecture de 3b.13 : dans la fête de M6, le pas de côté poussait un
// danseur dans son voisin, de 0,61 m au calme à 0,06 m). L'invité à 0,3 m de la ligne s'écarterait de 0,4 m, jusqu'au
// bord du couloir (0,7 m) ; un autre invité, immobile, hors du couloir, de ce côté, à voisinZ. À 1,1 m (0,8 m de lui),
// le pas s'arrête à 0,45 m de lui (PASSAGE.voisinM) : il laisse 0,05 m de l'invité dans le couloir, moins que
// PASSAGE.retenueM, et le coureur passe encore à plus de 0,5 m ; il ne passe pas de l'autre côté. À 0,85 m (0,55 m de
// lui), le pas qui le tient à l'écart en laisserait 0,3 m dans le couloir : il passe de l'autre côté, devant le coureur
// encore loin. Jamais les deux invités à moins de 0,45 m l'un de l'autre, hanches contre hanches ; tous deux reviennent
// à leur place. approche : le voisin, d'abord à 1,5 m, s'approche à 1,1 m (comme la danse porte un corps) de 1,6 à
// 2,2 s de course, l'invité déjà écarté (de 1 à 1,5 s ; le coureur passe à 2,4 s) : son pas recule d'autant (ce que la
// danse rapproche ne se cumule pas au pas : dans la fête de M6, mesuré dans Chrome, deux danseurs à 0,52 m au calme
// étaient à 0,36 m, le pas resté où il était pendant que la danse les rapprochait).
function casVoisin({ NPC }, { voisinZ = 1.1, approche = false } = {}) {
  nettoyer()
  withSeed(11, () => {
    const c = coureur(NPC, 0, 0), g = invite(NPC, 6, 0.3), v = invite(NPC, 6, approche ? 1.5 : voisinZ)
    let paire = Infinity, bas = Infinity
    const [i, j] = mener(c, [g, v], { parImage: t => {
      // L'écart de l'image, puis le voisin avancé pour la suivante (l'invité le voit à sa prochaine mise à jour)
      paire = Math.min(paire, ecartDesCorps(g, v))
      if (approche) v.mesh.position.z = 1.5 - 0.4 * Math.min(1, Math.max(0, (t - 1.6) / 0.6))
      bas = Math.min(bas, g.mesh.position.z)
    } })
    expect(paire, `les deux invités au plus proche : ${paire.toFixed(3)} m`).toBeGreaterThanOrEqual(PASSAGE.voisinM - 1e-3)
    expect(i.min, `le coureur au plus près de l'invité : ${i.min.toFixed(3)} m`).toBeGreaterThanOrEqual(ECART_MIN_M)
    if (voisinZ > 1) expect(bas, 'jamais de l\'autre côté de la ligne').toBeGreaterThan(0.3 - 1e-9)
    else expect(bas, 'passé de l\'autre côté, au bord du couloir').toBeLessThan(-PASSAGE.demiLargeurM + 0.05)
    if (!approche) expect(j.loin, 'le voisin reste à sa place').toBe(0)
    expect(i.retour, 'revenu à sa place').toBeLessThan(1e-9)
  })
}

// Un voisin plus près que PASSAGE.voisinM, tous deux à leur place (quatrième relecture de 3b.13 : la règle « ni plus
// près que la danse seule ne les met » sans cas qui la tienne). L'invité à 0,35 m de la ligne ; son voisin à 0,40 m de
// lui, immobile. pas : du côté du pas, hors du couloir (z = 0,75 m) ; le pas qui s'en rapprocherait est retenu, il passe
// de l'autre côté, devant le coureur encore loin. derriere : derrière lui le long de la course (x = 5,6 m), dans le
// couloir : tous deux s'écartent du même côté, côte à côte. Dans les deux, le pas sort toute l'empreinte du couloir
// (le coureur passe à 0,5 m au moins) sans saut (amorti : jamais plus de SAUT_MAX_MS2 d'une image à l'autre), et les deux
// invités ne passent jamais sous leur écart du calme, 0,40 m.
const SAUT_MAX_MS2 = 40   // m/s² : l'amorti du pas (PASSAGE.pasS) part à 18 m/s² au plus ; un pas pris sans lui, 90
function casVoisinSerre({ NPC }, { ou = 'pas' } = {}) {
  nettoyer()
  withSeed(11, () => {
    const c = coureur(NPC, 0, 0), g = invite(NPC, 6, 0.35)
    const v = ou === 'pas' ? invite(NPC, 6, 0.75) : invite(NPC, 5.6, 0.35)
    const calme = Math.hypot(v.mesh.position.x - 6, v.mesh.position.z - 0.35)
    let paire = Infinity, saut = 0, avant = null, vit = null, auPassage = null
    const [i] = mener(c, [g, v], { parImage: (t, cc) => {
      paire = Math.min(paire, ecartDesCorps(g, v))
      const p = ancre(g)
      if (avant) {
        const w = { x: (p.x - avant.x) / DT, z: (p.z - avant.z) / DT }
        if (vit) saut = Math.max(saut, Math.hypot(w.x - vit.x, w.z - vit.z) / DT)
        vit = w
      }
      avant = p
      if (auPassage === null && cc.mesh.position.x >= 6) auPassage = Math.abs(p.z)
    } })
    expect(calme, 'le voisin plus près que PASSAGE.voisinM, au calme').toBeLessThan(PASSAGE.voisinM - 0.04)
    expect(i.min, `le coureur au plus près de l'invité : ${i.min.toFixed(3)} m`).toBeGreaterThanOrEqual(ECART_MIN_M)
    expect(auPassage, 'l\'empreinte hors du couloir quand le coureur passe').toBeGreaterThanOrEqual(PASSAGE.demiLargeurM - 0.01)
    expect(saut, `le pas sans saut : ${saut.toFixed(1)} m/s²`).toBeLessThan(SAUT_MAX_MS2)
    expect(paire, `les deux invités jamais sous leur écart du calme : ${paire.toFixed(3)} m`).toBeGreaterThanOrEqual(calme - 1e-3)
    expect(i.retour, 'revenu à sa place').toBeLessThan(1e-9)
  })
}

describe('les PNJ calmes font un pas de côté devant qui court vers un point, puis reviennent à leur place', () => {
  // Le départ en marchant (tâche 3b.14 : le commanditaire de M6, son appel fini, marche vers la porte, partirVers) : il
  // entre parmi les coureurs, et sa ligne de marche est une course tant qu'il marche. Témoin : le _course de 3b.13, nul
  // hors de la fuite (rejoué plus bas)
  it('la cible qui part en marchant à 1,3 m/s (partirVers) : l\'invité sur sa ligne s\'écarte, jamais à moins de 0,5 m', () => {
    casSurLaLigne(reel, { vitesse: 1.3, partir: true })
  })
  it('un invité immobile sur la ligne : jamais à moins de 0,5 m du coureur, sans se tourner ni changer d\'état, puis revenu', () => {
    casSurLaLigne(reel)
  })

  it('un danseur dont le corps avance dans le couloir, l\'ancre dehors : le corps s\'écarte, il danse toujours', () => {
    casCorpsDansLeCouloir(reel)
  })

  it('l\'ancre dans le couloir, le corps dehors : l\'ancre s\'écarte jusqu\'au bord du couloir, du côté du corps', () => {
    casAncreDansLeCouloir(reel)
  })

  it.each([0.8, 2.4])('la danse qui boucle, le coureur à %s m : le corps ramené à l\'ancre, jamais à moins de 0,5 m', avantM => {
    casBoucle(reel, { avantM })
  })

  it('accroupi par un impact sur la ligne : il s\'écarte accroupi', () => casAccroupi(reel))

  it('un mur de son côté : il passe de l\'autre côté, jamais dans le mur', () => casMur(reel))

  it('un danseur dont le corps traverse la ligne : il s\'écarte d\'un seul côté', () => casCoteGarde(reel))

  it('un invité assis, une cible, un PNJ mené par une routine ne s\'écartent pas', () => casExclus(reel))

  it('un coureur dans une autre scène : personne ne s\'en écarte', () => casAutreScene(reel))

  it('aucun tirage', () => casSansTirage(reel))

  it.each([1.1, 0.85])('un voisin de son côté, à z = %s m : jamais à moins de 0,45 m de lui, le coureur loin', voisinZ => {
    casVoisin(reel, { voisinZ })
  })

  it('un voisin qui s\'approche pendant le pas : le pas recule, jamais à moins de 0,45 m de lui', () => {
    casVoisin(reel, { approche: true })
  })

  it.each(['pas', 'derriere'])('un voisin à 0,40 m au calme (%s) : le pas sort l\'empreinte du couloir, sans saut ni le serrer', ou => {
    casVoisinSerre(reel, { ou })
  })
})

// Les fins d'une course : la mort, flee() (une fuite loin d'un tir), la libération, l'arrivée au point, le coureur sorti
// de la scène (une scène vidée sans libérer ses PNJ, comme le font des tests)
const FINS = {
  abattu: c => c.die(),
  flee: c => c.flee(new THREE.Vector3(7.5, 0, 30)),
  libere: c => c.dispose(),
  horsScene: c => scene.remove(c.mesh),
}
describe('la course finie, plus de couloir : l\'invité écarté revient, un fuyard traverse tout droit', () => {
  it('le coureur abattu', () => casFinDeCourse(reel, FINS.abattu))

  it('le coureur repassé par flee() (une fuite loin d\'un tir)', () => casFinDeCourse(reel, FINS.flee))

  it('le coureur libéré', () => casFinDeCourse(reel, FINS.libere))

  it('le coureur arrivé à son point (un abri de 3c : il s\'y arrête, toujours en fuite)', () => casFinDeCourse(reel, null, { arrivee: true }))

  it('le coureur sorti de la scène sans être libéré', () => casFinDeCourse(reel, FINS.horsScene))
})

// Les réglages du couloir (PASSAGE, src/shot/tuning.js), chacun tenu par une mesure : l'invité immobile à 0,1 m de la
// ligne (casSurLaLigne), le coureur aux allures du jeu : 1 m/s (une course au pas), 1,3 m/s (le départ en marchant de
// 3b.14), 2,5 m/s (la fuite de M6), 4,8 m/s (les frères de M2), 5,6 m/s (speed × 8 à l'allure 0,7, sans fuite donnée).
// Chaque réglage changé seul, à l'allure où il casse : l'invité passe sous 0,5 m du coureur (mesures écrites à côté des
// valeurs, dans tuning.js).
const ALLURES = [1, 1.3, 2.5, 4.8, 5.6]
// La copie neutre de src/npc.js : un remplacement qui ne change rien
const NEUTRE = ['    const [bx, bz] = this.corps()', '    const [bx, bz] = this.corps()']
const REGLAGES_FAUX = [
  ['devantM à 1,5 m, à 4,8 m/s', { devantM: 1.5 }, 4.8],
  ['derriereM à 0, à 1 m/s', { derriereM: 0 }, 1],
  ['demiLargeurM à 0,45 m, à 2,5 m/s', { demiLargeurM: 0.45 }, 2.5],
  ['pasS à 1 s, à 4,8 m/s', { pasS: 1 }, 4.8],
]
// Rouge sur l'écart au coureur (et non sur une autre assertion du cas)
const rougeSurLEcart = f => {
  try { f() } catch (e) { if (e?.name === 'AssertionError' && /au plus près/.test(e.message)) return true; throw e }
  return false
}
describe('les réglages du couloir (PASSAGE), chacun tenu par une mesure', () => {
  it('aux allures du jeu, de 1 à 5,6 m/s : jamais à moins de 0,5 m du coureur', () => {
    for (const vitesse of ALLURES) casSurLaLigne(reel, { vitesse })
  })

  it.each(REGLAGES_FAUX)('%s : rouge sur l\'écart', (_, reglage, vitesse) => {
    const copie = npcModifie(NEUTRE, { PASSAGE: { ...PASSAGE, ...reglage } })
    expect(rougeSurLEcart(() => casSurLaLigne(copie, { vitesse }))).toBe(true)
  })
})

// ─── Témoins rejoués : des copies de src/npc.js (tests/npcCopie.js) ──────────────
// Chacune retire ou change une règle ; un cas au moins qui la tient y est rouge. La copie neutre passe tous les cas (la
// copie elle-même ne rend rien rouge).
const TEMOINS = {
  // Aucun pas de côté : le code de la première relecture de 3b.13 (seuls les fuyards laissaient passer la course)
  sansPasDeCote: ['    if (this._pasDeCote || COUREURS.size) this._laisserPasser(dt)\n', ''],
  // Le pas de côté sans regarder les autres PNJ (le code de la seconde relecture de 3b.13)
  sansVoisins: ['        const k = pasLibre(s, d)\n', '        const k = s * d\n'],
  // L'écart au voisin pris depuis où il en est (le pas fait) et non depuis sa place : ce que la danse rapproche s'y cumule
  cliquet: ['Math.min(PASSAGE.voisinM, calme)', 'Math.min(PASSAGE.voisinM, ecart(e.x, e.z))'],
  // Le seuil à PASSAGE.voisinM seul, sans l'écart du calme : un voisin plus près au calme, le pas recule d'un coup
  seuilSeul: ['Math.min(PASSAGE.voisinM, calme)', 'PASSAGE.voisinM'],
  // L'écart du calme pris jusqu'à l'autre là où il est, son propre pas compris (le code de la quatrième relecture)
  calmeDepuisLeurPas: ['const calme = ecart(0, 0, places)', 'const calme = ecart(0, 0)'],
  // Serré contre un voisin qui s'approche, le pas recule à l'amorti, sans se presser
  sansRecul: ['      serre = ecart(e.x, e.z) < seuil\n', '      serre = false\n'],
  // Le voisin qui retient le pas, sans qu'il passe jamais de l'autre côté : le pas raccourci, si court soit-il, lui suffit
  sansRetenue: ['        if (k < s * d - PASSAGE.retenueM) {', '        if (false) {'],
  // Le voisin qui le fait toujours passer de l'autre côté, même pour quelques centimètres retenus
  retenueNulle: ['        if (k < s * d - PASSAGE.retenueM) {', '        if (k < s * d - 1e-9) {'],
  // Le corps lu à l'ancre (mesh.position) au lieu des hanches
  ancre: ['    const [bx, bz] = this.corps()', '    const bx = pos.x, bz = pos.z'],
  // L'empreinte sans l'ancre, le corps seul (le code de la première version de cette relecture : vu rouge dans Chrome)
  sansAncre: [['    const m = couloirAutour(hx, hz, this) || couloirAutour(ax, az, this)\n', '    const m = couloirAutour(hx, hz, this)\n'],
    ['      const bas = Math.min(la, lh), haut = Math.max(la, lh)\n', '      const bas = lh, haut = lh\n']],
  // Le pas voulu qui raccourcit quand la boucle ramène le corps à l'ancre
  sansGarde: ['        if (s === e.cote) d = s * Math.max(s * d, s * e.d)\n', ''],
  // Le pas de côté sans regarder les murs
  sansMurs: ['if (blocked(ax + x, az + z) || blocked(hx + x, hz + z) || couloirAutour(ax + x', 'if (couloirAutour(ax + x'],
  // Le côté repris à chaque image, sans le garder
  coteRepris: ['      const cote = e.cote || (bas + haut >= 0 ? 1 : -1)', '      const cote = bas + haut >= 0 ? 1 : -1'],
  // Revenu, jamais posé à sa place : le ressort l'en approche sans fin
  jamaisPose: ['{ nx = 0; nz = 0; this._pasDeCote = null }', '{ this._pasDeCote = null }'],
  // Le côté tiré au hasard
  coteAuHasard: ['      const cote = e.cote || (bas + haut >= 0 ? 1 : -1)', '      const cote = e.cote || (Math.random() < 0.5 ? 1 : -1)'],
  // Les exclus qui s'écartent : la cible, l'invité assis, le PNJ mené par une routine
  cibleSEcarte: ['this.state === STATES.FLEE || this.isTarget || this.assis', 'this.state === STATES.FLEE || this.assis'],
  assisSEcarte: ['this.isTarget || this.assis || this.routine', 'this.isTarget || this.routine'],
  routineSEcarte: ['this.assis || this.routine) { this._pasDeCote', 'this.assis) { this._pasDeCote'],
  // Les fins d'une course oubliées : la mort, flee() qui garde le point de la course, la libération, l'arrivée, la scène
  mortOubliee: ['    if (!this.alive || !but || !this.mesh.parent) return null', '    if (!but || !this.mesh.parent) return null'],
  fleeGardeLePoint: ['    this._commencerFuite()\n    this.cibleFuite = null\n', '    this._commencerFuite()\n'],
  // (la libération sort le PNJ des coureurs et, par disposeObject, de la scène : tout ce qui le tient oublié, comme
  // pour la sortie de la scène, qui finit sa course et l'écarte de la scène des autres)
  liberationOubliee: [['    this.disposed = true\n    COUREURS.delete(this)\n', '    this.disposed = true\n'],
    ['    if (!this.alive || !but || !this.mesh.parent) return null', '    if (!this.alive || !but) return null'],
    [' || c.mesh.parent !== sauf.mesh.parent) continue', ') continue']],
  arriveeOubliee: ['pos.z = this.cibleFuite[1]; COUREURS.delete(this) }', 'pos.z = this.cibleFuite[1] }'],
  sceneOubliee: [['    if (!this.alive || !but || !this.mesh.parent) return null', '    if (!this.alive || !but) return null'],
    [' || c.mesh.parent !== sauf.mesh.parent) continue', ') continue']],
  // Le coureur d'une autre scène compté
  autreScene: [' || c.mesh.parent !== sauf.mesh.parent) continue', ') continue'],
}
const copie = nom => npcModifie(TEMOINS[nom])

describe('témoins rejoués : des copies de src/npc.js', () => {
  it('la copie neutre passe tous les cas', () => {
    const n = npcModifie(NEUTRE)
    casSurLaLigne(n); casSurLaLigne(n, { vitesse: 1.3, partir: true }); casCorpsDansLeCouloir(n); casAncreDansLeCouloir(n); casAccroupi(n); casMur(n); casCoteGarde(n)
    casBoucle(n, { avantM: 0.8 }); casBoucle(n, { avantM: 2.4 })
    casExclus(n); casAutreScene(n); casSansTirage(n); casVoisin(n, { voisinZ: 1.1 }); casVoisin(n, { voisinZ: 0.85 })
    casVoisin(n, { approche: true }); casVoisinSerre(n, { ou: 'pas' }); casVoisinSerre(n, { ou: 'derriere' })
    for (const f of Object.values(FINS)) casFinDeCourse(n, f)
    casFinDeCourse(n, null, { arrivee: true })
  })

  it('le _course de 3b.13, nul hors de la fuite : la cible qui part en marchant frôle l\'invité ; rouge', () => {
    const n = npcModifie(["const but = this.state === STATES.FLEE ? this.cibleFuite : depart ? this.routine.point : null",
      'const but = this.state === STATES.FLEE ? this.cibleFuite : null'])
    expect(rouge(() => casSurLaLigne(n, { vitesse: 1.3, partir: true }), /au plus près/)).toBe(true)
  })

  it('aucun pas de côté (la première relecture) : chaque cas du couloir rouge', () => {
    const n = copie('sansPasDeCote')
    for (const [cas, attendu] of [[casSurLaLigne, /au plus près/], [casCorpsDansLeCouloir, /au plus près/],
      [casAncreDansLeCouloir, /l'ancre au bord du couloir/], [casAccroupi, /au plus près/], [casMur, /au plus près/],
      [casCoteGarde, /un pas de côté/], [casBoucle, /au plus près/], [casSansTirage, /dans le couloir : un pas de côté/]]) {
      expect(rouge(() => cas(n), attendu), cas.name).toBe(true)
    }
    expect(rouge(() => casFinDeCourse(n, FINS.abattu), /écarté avant la fin de la course/), 'casFinDeCourse').toBe(true)
  })

  it('le pas de côté sans regarder les autres PNJ (la seconde relecture) : il entre dans son voisin ; rouge', () => {
    for (const voisinZ of [1.1, 0.85]) {
      const r = rouge(() => casVoisin(copie('sansVoisins'), { voisinZ }), /les deux invités au plus proche/)
      expect(r, `${voisinZ}`).toBe(true)
    }
  })

  it('l\'écart au voisin pris depuis le pas fait : le voisin qui s\'approche le serre ; rouge', () => {
    expect(rouge(() => casVoisin(copie('cliquet'), { approche: true }), /les deux invités au plus proche/)).toBe(true)
  })

  it('le seuil à PASSAGE.voisinM seul : le voisin plus près au calme, le pas part d\'un coup ; rouge', () => {
    // (le voisin du côté du pas : l'invité serré dès l'entrée dans le couloir part à 1,5 m/s en une image)
    expect(rouge(() => casVoisinSerre(copie('seuilSeul'), { ou: 'pas' }), /le pas sans saut/)).toBe(true)
  })

  it('l\'écart du calme pris jusqu\'au voisin déjà écarté : l\'invité derrière lui fait demi-tour d\'un coup ; rouge', () => {
    expect(rouge(() => casVoisinSerre(copie('calmeDepuisLeurPas'), { ou: 'derriere' }), /le pas sans saut/)).toBe(true)
  })

  it('serré contre le voisin qui s\'approche, le pas qui recule à l\'amorti : il le laisse venir trop près ; rouge', () => {
    expect(rouge(() => casVoisin(copie('sansRecul'), { approche: true }), /les deux invités au plus proche/)).toBe(true)
  })

  it('le voisin retient le pas sans limite : il reste dans le couloir, le coureur le frôle ; rouge', () => {
    expect(rouge(() => casVoisin(copie('sansRetenue'), { voisinZ: 0.85 }), /au plus près|passé de l'autre côté/)).toBe(true)
  })

  it('le voisin qui retient quelques centimètres le fait passer de l\'autre côté ; rouge', () => {
    expect(rouge(() => casVoisin(copie('retenueNulle'), { voisinZ: 1.1 }), /jamais de l'autre côté/)).toBe(true)
  })

  it('le corps lu à l\'ancre : le danseur au corps dans le couloir reste ; rouge', () => {
    const n = copie('ancre')
    expect(rouge(() => casCorpsDansLeCouloir(n), /au plus près/), 'le corps dans le couloir').toBe(true)
    expect(rouge(() => casBoucle(n), /au plus près/), 'la danse qui boucle').toBe(true)
  })

  it('l\'empreinte sans l\'ancre : le corps ramené par la boucle passe devant le coureur ; l\'ancre dedans reste ; rouge', () => {
    const n = copie('sansAncre')
    expect(rouge(() => casBoucle(n, { avantM: 0.8 }), /au plus près/), 'la danse qui boucle').toBe(true)
    expect(rouge(() => casAncreDansLeCouloir(n), /l'ancre au bord du couloir/), 'l\'ancre dans le couloir').toBe(true)
  })

  it('le pas voulu qui raccourcit quand la boucle ramène le corps : rouge', () => {
    expect(rouge(() => casBoucle(copie('sansGarde'), { avantM: 2.4 }), /au plus près/)).toBe(true)
  })

  it('le pas de côté sans regarder les murs : il entre dans le mur ; rouge', () => expect(rouge(() => casMur(copie('sansMurs')), /jamais dans le mur/)).toBe(true))

  it('le côté repris à chaque image : le danseur repasse de l\'autre côté ; rouge', () => {
    // Le pas sans plafond de vitesse (PASSAGE.pasMaxMS) : plafonné à 1,5 m/s, le danseur du cas, repris de l'autre côté,
    // n'a pas le temps d'y passer ; la règle tient le côté quel que soit le réglage
    const n = npcModifie(TEMOINS.coteRepris, { PASSAGE: { ...PASSAGE, pasMaxMS: Infinity } })
    expect(rouge(() => casCoteGarde(n), /jamais de l'autre côté/)).toBe(true)
  })

  it('jamais posé à sa place : rouge sur le retour', () => expect(rouge(() => casSurLaLigne(copie('jamaisPose')), /revenu à sa place/)).toBe(true))

  it('le côté tiré au hasard : rouge sur les tirages', () => expect(rouge(() => casSansTirage(copie('coteAuHasard')), /autant de tirages/)).toBe(true))

  it('la cible, l\'invité assis, le PNJ mené par une routine qui s\'écartent : rouge, chacun', () => {
    for (const nom of ['cibleSEcarte', 'assisSEcarte', 'routineSEcarte']) expect(rouge(() => casExclus(copie(nom)), /à leur place/), nom).toBe(true)
  })

  it('le coureur d\'une autre scène compté : l\'invité s\'en écarte ; rouge', () => {
    expect(rouge(() => casAutreScene(copie('autreScene')), /à sa place/)).toBe(true)
  })

  it.each([
    ['la mort', 'mortOubliee', FINS.abattu, {}, /la course finie, revenu à sa place/],
    ['flee()', 'fleeGardeLePoint', FINS.flee, {}, /le fuyard a traversé/],
    ['la libération', 'liberationOubliee', FINS.libere, {}, /la course finie, revenu à sa place/],
    ['l\'arrivée', 'arriveeOubliee', null, { arrivee: true }, /la course finie, revenu à sa place/],
    ['la sortie de la scène', 'sceneOubliee', FINS.horsScene, {}, /le fuyard a traversé/],
  ])('la course qui ne finit pas à %s : rouge', (_, nom, finir, o, attendu) => {
    expect(rouge(() => casFinDeCourse(copie(nom), finir, o), attendu)).toBe(true)
  })
})
