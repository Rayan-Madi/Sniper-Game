import { describe, it, expect, vi, afterAll } from 'vitest'
import { lireScene } from './analyse-scenes.js'

// Les briefings contre les cartes du sous-lot 3b (plan des cinématiques v2, tâche C17, vérifications contre le lot 3,
// groupe G3 des dépendances : « poste de M1 contre la carte de 3b » ; spec cinématiques v2 §3.4, M1, « Poste » et D6).
// - M1 : le plan du briefing (T6) dessine le poste au muret côté rue du toit d'en face, le tracé droit jusqu'à la
//   punaise ; à son échelle vraie (« ÉCHELLE 10 m »), la distance au sol du poste au point d'appel est celle de la carte
//   (src/maps/m1-rue.js : l'œil et le regard que la mission cite), et le poste est du même côté du point d'appel, la rue
//   entre les deux.
// - M1, M2, M6 : la distance que le briefing compte (« 31 m », « 42 m », « 38 m ») est le réglage de la lunette de la
//   mission (zero, la distance qu'annonce Anton), que les cartes de 3b tiennent à ±10 % (tests/maps.postes.test.js).
// Témoins : la scène M1 d'avant C10 (87266d8 : poste au fond du toit, tracé coudé, 46 m au sol), rouge sur les trois
// essais du poste ; une scène générée retouchée pour l'essai, puis remise (compteur de M2 à 40 m), rouge sur le sien.

// Les cartes posent leurs objets dans la scène du jeu : une vraie THREE.Scene ici, sans rendu (comme maps.postes.test).
vi.mock('../../src/scene.js', async () => {
  const THREE = await import('three')
  return { scene: new THREE.Scene(), setLighting: () => {}, camera: new THREE.PerspectiveCamera(), sun: new THREE.DirectionalLight() }
})

const { MAP_BUILDERS, clearMap } = await import('../../src/maps/index.js')
const { MISSIONS, resoudreAncres } = await import('../../src/campaign/missions/index.js')
const { withSeed } = await import('../../src/gfx/memtest.js')

afterAll(() => clearMap())

const nombre = s => Number(s)

// Le plan de M1 lu dans le HTML de la scène générée : le poste (départ du tracé #route), la punaise (#pin, posée par le
// translate de son groupe), le cadre du toit (premier rect de #post) et l'échelle (premier trait de #m1-echelle).
function planDeM1() {
  const { html } = lireScene('m1')
  const route = html.match(/<path[^>]*id="route"[^>]*>/)[0]
  const [, px, py] = route.match(/d="M\s*([\d.]+)[\s,]+([\d.]+)/)
  const [, ix, iy] = html.match(/translate\(([\d.]+)[\s,]+([\d.]+)\)"><g class="pop" id="pin"/)
  const post = html.slice(html.indexOf('id="post"'))
  const [, rx, ry, rw, rh] = post.match(/<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/)
  const ech = html.match(/id="m1-echelle"><path d="M([\d.]+) [\d.]+ L([\d.]+)/)
  return {
    poste: [nombre(px), nombre(py)], pin: [nombre(ix), nombre(iy)],
    toit: { x: nombre(rx), y: nombre(ry), w: nombre(rw), h: nombre(rh) },
    // l'échelle du plan (13,79 unités pour 10 m, spec §3.4, M1, T6) ; la v1 n'en dessinait pas : la même, pour la lire
    echelle: ech ? nombre(ech[2]) - nombre(ech[1]) : null,
    metresParUnite: 10 / (ech ? nombre(ech[2]) - nombre(ech[1]) : 13.79),
  }
}

// Les lieux de M1 sur la vraie carte de 3b.
function carteDeM1() {
  const m = MISSIONS[0]
  const info = withSeed(1000, MAP_BUILDERS[0])
  return resoudreAncres(m, info.ancres)
}

describe('M1 : le poste du plan contre la carte de 3b', () => {
  const plan = planDeM1()
  const lieux = carteDeM1()
  const [ox, , oz] = lieux.oeil, [rx, , rz] = lieux.regard

  it('le plan porte son échelle vraie : 10 m pour 13,79 unités', () => {
    expect(plan.echelle).toBeCloseTo(13.79, 2)
  })

  it('à l\'échelle vraie du plan, la distance au sol du poste au point d\'appel est celle de la carte (±5 %)', () => {
    const auSolPlan = Math.hypot(plan.poste[0] - plan.pin[0], plan.poste[1] - plan.pin[1]) * plan.metresParUnite
    const auSolCarte = Math.hypot(ox - rx, oz - rz)
    expect(auSolCarte).toBeGreaterThan(27)   // garde de la lecture : 28,3 m sur la carte de 3b
    expect(Math.abs(auSolPlan - auSolCarte) / auSolCarte).toBeLessThan(0.05)
  })

  it('le poste est au muret côté rue : au bord du toit qui fait face au marché', () => {
    const { toit, poste, pin } = plan
    expect(pin[1]).toBeLessThan(toit.y)   // le marché est au-delà du bord haut du toit
    expect(poste[1] - toit.y).toBeGreaterThanOrEqual(0)
    expect(poste[1] - toit.y).toBeLessThan(0.15 * toit.h)
    expect(poste[0]).toBeGreaterThan(toit.x)
    expect(poste[0]).toBeLessThan(toit.x + toit.w)
  })

  it('le poste est du même côté du point d\'appel que sur la carte, la rue entre les deux', () => {
    // plan : x vers la droite, y vers le bas (le marché en haut) ; carte : x, et z qui croît du marché vers le poste
    expect(Math.sign(plan.poste[0] - plan.pin[0])).toBe(Math.sign(ox - rx))
    expect(Math.sign(plan.poste[1] - plan.pin[1])).toBe(Math.sign(oz - rz))
  })
})

describe('distances comptées par les briefings : le réglage de la lunette de la mission', () => {
  const compteur = (id, cible) => {
    const { source } = lireScene(id)
    const m = source.match(new RegExp(`K\\.counter\\(\\\\?['"]${cible}\\\\?['"],\\s*0,\\s*(\\d+),`))
    return m ? Number(m[1]) : null
  }
  for (const [id, n] of [['m1', 1], ['m2', 2], ['m6', 6]]) {
    it(`${id} : le compteur #dist finit sur le zéro de la mission ${n}`, () => {
      expect(compteur(id, 'dist')).toBe(MISSIONS[n - 1].zero)
    })
  }
  it('m6 : la fiche dit la même distance', () => {
    const { html } = lireScene('m6')
    expect(html).toContain(`data-v="${MISSIONS[5].zero} m"`)
  })
})
