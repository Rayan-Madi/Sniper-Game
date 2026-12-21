// @vitest-environment node
import { describe, it, expect, beforeAll, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { SEUIL_PX, HYSTERESIS, CHAMP_ERREURS, hauteurProjetee, niveauPour, preparerNiveaux, niveauxDe, geometriesDeNiveau }
  from '../../src/gfx/niveaux.js'
import { chargeurGltf } from '../../src/gfx/gltf.js'
import { isShared } from '../../src/gfx/dispose.js'
import { MODELS } from '../../src/characters.js'

// Niveaux de détail choisis au rendu (spec du lot 5 §3.4 ; plan, tâche N2). Chaque personnage garde son maillage animé
// et change de géométrie (LOD0, LOD1, LOD2 : mêmes sommets, autre index) selon l'erreur projetée en pixels du tampon de
// dessin : le niveau le plus grossier dont l'erreur, rapportée à la hauteur du personnage à l'écran, reste sous le seuil
// du préréglage ; pour devenir plus grossier, sous HYSTERESIS fois ce seuil (pas de clignotement). La caméra qui rend
// décide : son champ de vision compte (la lunette change fov, pas zoom : la règle de THREE.LOD, distance / camera.zoom,
// LOD.js:259, choisirait sous la lunette le niveau de l'œil nu).
//
// Témoins rouges (rapport de la tâche N2) : hauteurProjetee qui ignore le champ de vision (la règle de LOD.js:259) ;
// HYSTERESIS à 1.

const RACINE = resolve(__dirname, '../..')
const MANIFESTE = JSON.parse(readFileSync(join(RACINE, 'public', 'models', 'modeles.json'), 'utf8'))
// Erreurs relatives des sept modèles livrés : estimées par le simplificateur (erreurs) et mesurées (ecarts)
const MODELES = Object.entries(MANIFESTE.fichiers).filter(([, f]) => f.niveaux)
  .flatMap(([nom, f]) => [[`${nom} erreurs`, f.niveaux.erreurs], [`${nom} ecarts`, f.niveaux.ecarts]])
const REDUCTIBLES = MODELES.filter(([, e]) => e[2] > 0)

// Hauteur projetée calculée ici, sans le module : h / (2 d tan(fov / 2)) × hauteur du tampon
const projete = (h, d, fovDeg, H) => h / (2 * d * Math.tan(fovDeg * Math.PI / 360)) * H
const PLUS_GRAND = 1.85 * 1.035   // cible ou garde au plus haut de sa variation de taille (characters.js, heightVar)

describe('seuils et hystérésis de la spec (§3.4)', () => {
  it('seuil en pixels du tampon par préréglage : Bas 1, Moyen et Auto 0,5, Haut 0,25 ; hystérésis 0,8', () => {
    expect(SEUIL_PX).toEqual({ bas: 1, moyen: 0.5, auto: 0.5, haut: 0.25 })
    expect(HYSTERESIS).toBe(0.8)
  })
})

describe('hauteurProjetee : hauteur du personnage en pixels du tampon de dessin', () => {
  it('h / (2 d tan(fov / 2)) × hauteur du tampon', () => {
    expect(hauteurProjetee({ hauteur: 1.8, distance: 430, fovDeg: 3, hauteurTampon: 810 })).toBeCloseTo(projete(1.8, 430, 3, 810), 9)
    // Verne à 430 m, ×20, en Bas : environ 63 px mesurés par la sonde S0 (README des annexes, lot 3)
    expect(hauteurProjetee({ hauteur: 1.8, distance: 430, fovDeg: 3, hauteurTampon: 810 })).toBeGreaterThan(60)
    expect(hauteurProjetee({ hauteur: 1.8, distance: 430, fovDeg: 3, hauteurTampon: 810 })).toBeLessThan(66)
  })

  it('la lunette compte : à même distance, ×20 donne environ vingt fois plus de pixels que ×1', () => {
    const nu = hauteurProjetee({ hauteur: 1.8, distance: 100, fovDeg: 60, hauteurTampon: 1080 })
    const x20 = hauteurProjetee({ hauteur: 1.8, distance: 100, fovDeg: 3, hauteurTampon: 1080 })
    expect(x20 / nu).toBeCloseTo(Math.tan(Math.PI / 6) / Math.tan(1.5 * Math.PI / 180), 6)
    expect(x20 / nu).toBeGreaterThan(19)
  })

  it('le tampon compte : Bas (810 lignes) rend trois quarts des pixels de Moyen (1 080)', () => {
    const bas = hauteurProjetee({ hauteur: 1.8, distance: 26, fovDeg: 60, hauteurTampon: 810 })
    const moyen = hauteurProjetee({ hauteur: 1.8, distance: 26, fovDeg: 60, hauteurTampon: 1080 })
    expect(bas / moyen).toBeCloseTo(0.75, 9)
  })
})

describe('niveauPour : le niveau le plus grossier dont l\'erreur projetée reste sous le seuil', () => {
  // Vues du jeu : [nom, distance (m), champ vertical (°), hauteur du tampon, préréglage]
  const VUES = [
    ['M4 à 430 m, ×20, Bas', 430, 3, 810, 'bas'],
    ['M4 à 430 m, ×20, Moyen', 430, 3, 1080, 'moyen'],
    ['M6 vue de départ (26,8 m), Bas', 26.8, 60, 810, 'bas'],
    ['M6 ×4, Moyen', 26.8, 15, 1080, 'moyen'],
    ['M6 ×12, Haut', 26.8, 5, 1080, 'haut'],
    ['M6 ×12, Haut, écran à densité 2', 26.8, 5, 2160, 'haut'],
    ['kill-cam à 1,2 m, Haut', 1.2, 60, 2160, 'haut'],
  ]

  it('chaque vue garde, pour chaque modèle livré, une erreur projetée sous le seuil de son préréglage', () => {
    for (const [vue, d, fov, H, q] of VUES) {
      for (const [modele, e] of MODELES) {
        const px = projete(PLUS_GRAND, d, fov, H)
        const k = niveauPour(hauteurProjetee({ hauteur: PLUS_GRAND, distance: d, fovDeg: fov, hauteurTampon: H }), e, SEUIL_PX[q])
        expect(e[k] * px, `${vue}, ${modele} : niveau ${k}`).toBeLessThanOrEqual(SEUIL_PX[q])
      }
    }
  })

  it('la lunette compte : à 100 m, ×1 choisit le LOD2 et ×20 un niveau plus fin, chacun sous le seuil', () => {
    for (const [modele, e] of REDUCTIBLES) {
      const nu = niveauPour(hauteurProjetee({ hauteur: 1.8, distance: 100, fovDeg: 60, hauteurTampon: 1080 }), e, SEUIL_PX.moyen)
      const x20 = niveauPour(hauteurProjetee({ hauteur: 1.8, distance: 100, fovDeg: 3, hauteurTampon: 1080 }), e, SEUIL_PX.moyen)
      expect([modele, nu], modele).toEqual([modele, 2])
      expect(x20, modele).toBeLessThan(2)
      expect(e[x20] * projete(1.8, 100, 3, 1080), modele).toBeLessThanOrEqual(SEUIL_PX.moyen)
    }
  })

  it('une erreur nulle (mafia_boss, que le simplificateur ne réduit pas) donne le niveau le plus grossier, sa propre géométrie', () => {
    expect(niveauPour(5000, [0, 0, 0], 0.25)).toBe(2)
  })

  it('cas limites : hauteur inconnue, négative ou infinie, erreurs absentes : LOD0', () => {
    for (const px of [NaN, -1, Infinity]) expect(niveauPour(px, [0, 0.001, 0.004], 0.5), String(px)).toBe(0)
    expect(niveauPour(10, undefined, 0.5)).toBe(0)
    expect(niveauPour(10, [0], 0.5)).toBe(0)
  })

  it('hystérésis : plus grossier sous 0,8 × seuil, plus fin au-dessus du seuil, entre les deux le niveau d\'avant', () => {
    const e = [0, 0.001, 0.004]
    const px = r => r * 0.5 / 0.004   // erreur du LOD2 à r fois le seuil de Moyen
    expect(niveauPour(px(0.8), e, 0.5, 0)).toBe(2)
    expect(niveauPour(px(0.81), e, 0.5, 0)).toBe(1)    // trop près du seuil pour descendre d'un coup
    expect(niveauPour(px(0.81), e, 0.5, 2)).toBe(2)    // déjà au LOD2 : il y reste
    expect(niveauPour(px(1.0), e, 0.5, 2)).toBe(2)
    expect(niveauPour(px(1.01), e, 0.5, 2)).toBe(1)    // au-dessus du seuil : remonte
    expect(niveauPour(px(0.81), e, 0.5, 1)).toBe(1)
  })

  it('une hauteur qui oscille de ±5 % autour du seuil ne change pas de niveau à chaque image (100 images)', () => {
    for (const [modele, e] of REDUCTIBLES) {
      const limite = SEUIL_PX.bas / e[2]   // hauteur où l'erreur du LOD2 vaut le seuil
      let niveau = 0, changements = 0
      for (let i = 0; i < 100; i++) {
        const n = niveauPour(limite * (i % 2 ? 1.05 : 0.95), e, SEUIL_PX.bas, niveau)
        if (n !== niveau) changements++
        niveau = n
      }
      expect(changements, modele).toBeLessThanOrEqual(1)
    }
  })
})

// ── Niveaux lus dans les modèles livrés, par le chargeur du jeu (GLTFLoader et décodeur meshopt, src/gfx/gltf.js) ──
// preparerNiveaux lit, pour chaque maillage dessiné de la scène chargée, les index de « <maillage>#n1 » et « #n2 »
// (parser.json, parser.associations, accesseurs du parser) et en fait deux géométries qui partagent les objets
// d'attributs du LOD0 (aucune copie de sommet) : la géométrie du LOD0 elle-même quand le niveau reprend son index
// (plancher, mafia_boss). Rangées dans une Map du module, jamais dans un userData (Object3D.copy le recopie en JSON à
// chaque clonage, three/src/core/Object3D.js:1628), et marquées partagées : un PNJ libéré à son LOD2 ne libère jamais sa
// géométrie.
const SORTIES = join(RACINE, 'public', 'models')
const NOMS = Object.values(MODELS).flatMap(c => (c.variants || [c]).map(v => v.url.split('/').pop()))
const LONG = 300000
const tamponDe = b => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)
const charges = {}   // nom → { gltf, niveaux: Map g0 → [g0, g1, g2] }

async function charger(nom) {
  const chargeur = await chargeurGltf()
  return chargeur.parseAsync(tamponDe(readFileSync(join(SORTIES, nom))), '')
}

beforeAll(async () => {
  vi.stubGlobal('self', globalThis)   // GLTFLoader lit URL sur self (textures : en échec sans bruit sous Node)
  const muets = [vi.spyOn(console, 'error').mockImplementation(() => {}), vi.spyOn(console, 'warn').mockImplementation(() => {})]
  try {
    for (const nom of NOMS) {
      const gltf = await charger(nom)
      charges[nom] = { gltf, niveaux: await preparerNiveaux(gltf) }
    }
  } finally {
    muets.forEach(s => s.mockRestore())
    vi.unstubAllGlobals()
  }
}, LONG)

const dessines = gltf => { const out = []; gltf.scene.traverse(o => { if (o.isMesh) out.push(o) }); return out }
const primitive = (gltf, m) => {
  const a = gltf.parser.associations.get(m)
  const def = gltf.parser.json.meshes[a.meshes]
  return { def, k: a.primitives, p: def.primitives[a.primitives] }
}

describe('preparerNiveaux : les niveaux des modèles livrés, lus par le chargeur du jeu', () => {
  it('chaque maillage dessiné : [g0, g1, g2], g0 sa géométrie ; chaque niveau partage les objets d\'attributs du LOD0 et prend l\'index de « #n1 » ou « #n2 »', () => {
    for (const nom of NOMS) {
      const { gltf, niveaux } = charges[nom], json = gltf.parser.json
      const maillages = dessines(gltf)
      expect(maillages.length, nom).toBeGreaterThan(0)
      expect([...niveaux.keys()], nom).toEqual(maillages.map(m => m.geometry))
      for (const m of maillages) {
        const g0 = m.geometry, liste = niveaux.get(g0), { def, k, p } = primitive(gltf, m)
        expect(liste, `${nom} ${def.name}`).toHaveLength(3)
        expect(liste[0], `${nom} ${def.name}`).toBe(g0)
        for (const n of [1, 2]) {
          const g = liste[n], q = json.meshes.find(x => x.name === `${def.name}#n${n}`).primitives[k], ou = `${nom} ${def.name}#n${n} ${k}`
          if (q.indices === p.indices) { expect(g, ou).toBe(g0); continue }
          expect(g, ou).not.toBe(g0)
          expect(Object.keys(g.attributes).sort(), ou).toEqual(Object.keys(g0.attributes).sort())
          for (const a of Object.keys(g0.attributes)) expect(g.attributes[a], `${ou} ${a}`).toBe(g0.attributes[a])
          expect(g.index.count, ou).toBe(json.accessors[q.indices].count)
          expect(g.index.count, ou).toBeLessThan(g0.index.count)
          let max = -1
          for (let i = 0; i < g.index.count; i++) max = Math.max(max, g.index.getX(i))
          expect(max, ou).toBeLessThan(g0.attributes.position.count)
        }
      }
    }
  })

  it('mafia_boss, que le simplificateur ne réduit pas : [g0, g0, g0] ; cils des cinq modèles qui en ont : index vide au LOD2', () => {
    for (const [g0, liste] of charges['mafia_boss.glb'].niveaux) expect(liste).toEqual([g0, g0, g0])
    let cils = 0
    for (const nom of NOMS) {
      for (const m of dessines(charges[nom].gltf)) {
        if (!/_Eyelashes$/.test(primitive(charges[nom].gltf, m).def.name)) continue
        cils++
        const g2 = charges[nom].niveaux.get(m.geometry)[2]
        expect(g2.index.count, nom).toBe(0)
        expect(g2.attributes.position, nom).toBe(m.geometry.attributes.position)
      }
    }
    expect(cils).toBe(5)
  })

  it('toutes les géométries de niveau marquées partagées, et aucune dans un userData', () => {
    for (const nom of NOMS) {
      const { gltf, niveaux } = charges[nom]
      for (const liste of niveaux.values()) for (const g of liste) expect(isShared(g), nom).toBe(true)
      const niveauxSeuls = new Set([...niveaux.values()].flatMap(l => l.slice(1)).filter(g => !niveaux.has(g)))
      gltf.scene.traverse(o => {
        for (const v of Object.values(o.userData).flat(2)) expect(niveauxSeuls.has(v), `${nom} ${o.name}`).toBe(false)
        if (o.geometry) expect(Object.keys(o.geometry.userData).filter(k => k !== 'shared'), `${nom} ${o.name}`).toEqual([])
      })
    }
  })

  // Erreurs suivies (relecture de N1, retouche 3 ; décision de N2, reportée dans la spec §3.4) : l'écart mesuré par le
  // pipeline (ecartsNiveaux), pas l'estimation du simplificateur (niveaux), qu'il dépasse jusqu'à 4,7 fois : seul
  // l'écart mesuré tient le seuil sous le pixel. Pour chaque modèle, il vaut au moins l'estimation.
  it('erreurs de chaque géométrie (niveauxDe) : celles d\'asset.extras.ecartsNiveaux, l\'écart mesuré, le même objet pour tout le modèle', () => {
    expect(CHAMP_ERREURS).toBe('ecartsNiveaux')
    for (const nom of NOMS) {
      const { gltf, niveaux } = charges[nom]
      const attendu = gltf.parser.json.asset.extras.ecartsNiveaux
      const estime = gltf.parser.json.asset.extras.niveaux
      for (const k of [1, 2]) expect(attendu[k], `${nom} niveau ${k}`).toBeGreaterThanOrEqual(estime[k])
      const vus = new Set()
      for (const liste of niveaux.values()) {
        for (const g of liste) {
          const d = niveauxDe(g)
          expect(d.erreurs, nom).toEqual(attendu)
          expect(d.niveaux, nom).toBe(liste)
          vus.add(d.erreurs)
        }
      }
      expect(vus.size, nom).toBe(1)
    }
  })

  it('geometriesDeNiveau(racines) : les géométries de tous les niveaux des maillages de ces racines, et d\'elles seules', () => {
    const scenes = ['gangster_man_01.glb', 'mafia_boss.glb'].map(n => charges[n].gltf.scene)
    const attendues = new Set(['gangster_man_01.glb', 'mafia_boss.glb'].flatMap(n => [...charges[n].niveaux.values()].flat()))
    expect(new Set(geometriesDeNiveau(scenes))).toEqual(attendues)
    expect(geometriesDeNiveau([])).toEqual([])
  })

  it('un modèle sans niveaux (sans parser, ou sans erreurs dans asset.extras) : rien, ses maillages restent au LOD0', async () => {
    const { fakeCharacter } = await import('./fakeGltf.js')
    const faux = fakeCharacter()
    expect((await preparerNiveaux(faux)).size).toBe(0)
    expect(niveauxDe(dessines(faux)[0].geometry)).toBe(null)
    const gltf = charges['gangster_man_01.glb'].gltf
    const sansErreurs = { scene: gltf.scene, parser: { ...gltf.parser, json: { ...gltf.parser.json, asset: { version: '2.0' } } } }
    expect((await preparerNiveaux(sansErreurs)).size).toBe(0)
  })
})

// ── Le crochet : scene.onBeforeRender choisit le niveau de chaque personnage pour la caméra qui rend ──────────────
// three l'appelle avant la projection des objets et la passe d'ombre (WebGLRenderer.js:1650, :1681, :1708) : la
// géométrie posée là vaut pour l'image et pour son ombre. Le jeu, la lunette, le PvP, le memtest, la sonde, la kill-cam du
// lot 4 : la caméra qui rend décide. Les personnages viennent du registre (enregistrerPersonnage : spawnCharacter et la
// sonde y inscrivent chacun des leurs) ; seuls ceux de la scène rendue sont touchés.
describe('poserCrochetNiveaux : le niveau de chaque personnage, choisi au rendu', () => {
  let THREE, cloner, niveaux
  beforeAll(async () => {
    THREE = await import('three')
    ;({ clone: cloner } = await import('three/examples/jsm/utils/SkeletonUtils.js'))
    niveaux = await import('../../src/gfx/niveaux.js')
  })

  // Faux renderer : seule la taille du tampon de dessin sert au crochet
  const renderer = (H = 1080) => ({ getDrawingBufferSize: v => v.set(Math.round(H * 16 / 9), H) })
  // Une image : matrices à jour (ce que fait WebGLRenderer.render avant onBeforeRender), puis le crochet
  const rendre = (scene, camera, { H = 1080, cible = null } = {}) => {
    scene.updateMatrixWorld()
    camera.updateMatrixWorld()
    scene.onBeforeRender(renderer(H), scene, camera, cible)
  }
  // Un personnage du modèle `nom` (cloné comme spawnCharacter), inscrit au registre, dans un groupe, à z = -distance
  const personnage = (nom, distance, { inscrire = true, hauteur = 1.8 } = {}) => {
    const racine = cloner(charges[nom].gltf.scene)
    const groupe = new THREE.Group()
    groupe.add(racine)
    groupe.position.set(0, 0, -distance)
    if (inscrire) expect(niveaux.enregistrerPersonnage(racine, { hauteur })).toBe(true)
    return { racine, groupe }
  }
  const camera = (fov = 60) => { const c = new THREE.PerspectiveCamera(fov, 16 / 9, 0.1, 2000); c.position.set(0, 0.9, 0); return c }
  // Niveau de chaque maillage d'un personnage, dans la liste de ses niveaux
  const niveauxDes = racine => {
    const out = []
    racine.traverse(o => { if (o.isMesh) out.push(niveaux.niveauxDe(o.geometry).niveaux.indexOf(o.geometry)) })
    return out
  }
  // Le niveau commun aux maillages qui en ont trois distincts (un maillage repris au LOD0 vaut pour tout niveau), ou une
  // erreur s'ils divergent
  const niveauDe = racine => {
    const n = new Set()
    racine.traverse(o => {
      if (!o.isMesh) return
      const liste = niveaux.niveauxDe(o.geometry).niveaux
      if (liste[1] !== liste[0] && liste[2] !== liste[0] && liste[2] !== liste[1]) n.add(liste.indexOf(o.geometry))
    })
    if (n.size !== 1) throw new Error(`niveaux divergents : ${[...n]}`)
    return [...n][0]
  }

  it('loin, le LOD2 ; près, le LOD0 : chaque maillage prend la géométrie de son niveau, à l\'image suivante', () => {
    const scene = new THREE.Scene()
    const retirer = niveaux.poserCrochetNiveaux(scene, renderer(), { preReglage: 'moyen' })
    const p = personnage('gangster_man_01.glb', 200)
    scene.add(p.groupe)
    expect(niveauxDes(p.racine).every(n => n === 0)).toBe(true)   // pas encore rendu
    const c = camera()
    rendre(scene, c)
    expect(niveauDe(p.racine)).toBe(2)
    p.groupe.position.set(0, 0, -2)
    rendre(scene, c)
    expect(niveauDe(p.racine)).toBe(0)
    expect(niveauxDes(p.racine).every(n => n === 0)).toBe(true)
    retirer()
  })

  it('la caméra qui rend décide : à 100 m, la lunette (fov 3°) et camera.zoom (×20) donnent un niveau plus fin que l\'œil nu', () => {
    const scene = new THREE.Scene()
    niveaux.poserCrochetNiveaux(scene, renderer(), { preReglage: () => 'moyen' })
    const p = personnage('gangster_man_02.glb', 100)
    scene.add(p.groupe)
    const nu = camera(60), lunette = camera(3), zoom = camera(60)
    zoom.zoom = 20; zoom.updateProjectionMatrix()
    rendre(scene, nu)
    expect(niveauDe(p.racine)).toBe(2)
    rendre(scene, lunette)
    const sousLaLunette = niveauDe(p.racine)
    expect(sousLaLunette).toBeLessThan(2)
    rendre(scene, nu)
    rendre(scene, zoom)
    expect(niveauDe(p.racine)).toBe(sousLaLunette)
  })

  it('préréglage et tampon : à même vue, Bas (1 px sur 810 lignes) plus grossier que Haut (0,25 px sur 2 160) ; un préréglage inconnu vaut Auto', () => {
    const vue = (preReglage, H, d = 30) => {
      const scene = new THREE.Scene()
      niveaux.poserCrochetNiveaux(scene, renderer(), { preReglage })
      const p = personnage('mafia_woman_03.glb', d)
      scene.add(p.groupe)
      rendre(scene, camera(15), { H })
      return niveauDe(p.racine)
    }
    expect(vue('bas', 810)).toBeGreaterThan(vue('haut', 2160))
    // Préréglage inconnu (sauvegarde abîmée) : celui d'Auto, comme presetFor (src/gfx/quality.js)
    expect(vue(() => 'inconnu', 1080, 50)).toBe(vue('auto', 1080, 50))
    expect(vue(() => 'toString', 1080, 50)).toBe(vue('auto', 1080, 50))   // jamais une méthode d'Object pour seuil
    expect(vue('auto', 1080, 50)).toBeGreaterThan(vue('haut', 1080, 50))
  })

  it('rendu dans une cible (sonde, kill-cam) : la hauteur de la cible fait le tampon', () => {
    const scene = new THREE.Scene()
    niveaux.poserCrochetNiveaux(scene, renderer(4320), { preReglage: 'moyen' })
    const p = personnage('mafia_henchman.glb', 40)
    scene.add(p.groupe)
    rendre(scene, camera(15), { H: 4320 })
    const grand = niveauDe(p.racine)
    rendre(scene, camera(15), { H: 4320, cible: { width: 160, height: 90 } })
    expect(niveauDe(p.racine)).toBeGreaterThan(grand)
  })

  it('seuls les personnages inscrits et de la scène rendue changent de niveau', () => {
    const scene = new THREE.Scene(), ailleurs = new THREE.Scene()
    niveaux.poserCrochetNiveaux(scene, renderer(), { preReglage: 'moyen' })
    const dedans = personnage('mafia_woman_01.glb', 200)
    const nonInscrit = personnage('mafia_woman_01.glb', 200, { inscrire: false })
    const dehors = personnage('mafia_woman_01.glb', 200)
    const seul = personnage('mafia_woman_01.glb', 200)   // hors de toute scène (PNJ libéré)
    scene.add(dedans.groupe, nonInscrit.groupe)
    ailleurs.add(dehors.groupe)
    // Leurs matrices à jour aussi (une autre scène rendue juste avant) : sans elles, ils seraient vus à l'œil de la caméra
    ailleurs.updateMatrixWorld()
    seul.groupe.updateMatrixWorld()
    rendre(scene, camera())
    expect(niveauDe(dedans.racine)).toBe(2)
    for (const p of [nonInscrit, dehors, seul]) expect(niveauxDes(p.racine).every(n => n === 0)).toBe(true)
  })

  it('un personnage sans niveaux (faux modèle) ou sans hauteur n\'est pas inscrit', async () => {
    const { fakeCharacter } = await import('./fakeGltf.js')
    expect(niveaux.enregistrerPersonnage(fakeCharacter().scene, { hauteur: 1.8 })).toBe(false)
    const racine = cloner(charges['gangster_man_01.glb'].gltf.scene)
    expect(niveaux.enregistrerPersonnage(racine, { hauteur: 0 })).toBe(false)
    expect(niveaux.enregistrerPersonnage(racine, {})).toBe(false)
  })

  it('le retrait rend le crochet d\'avant, qui reste appelé tant que celui des niveaux est posé', () => {
    const scene = new THREE.Scene()
    const appels = []
    const avant = (...a) => appels.push(a.length)
    scene.onBeforeRender = avant
    const retirer = niveaux.poserCrochetNiveaux(scene, renderer(), { preReglage: 'moyen' })
    const p = personnage('mafia_woman_02.glb', 200)
    scene.add(p.groupe)
    rendre(scene, camera())
    expect(appels).toEqual([4])
    expect(niveauDe(p.racine)).toBe(2)
    retirer()
    expect(scene.onBeforeRender).toBe(avant)
    p.groupe.position.set(0, 0, -2)
    rendre(scene, camera())
    expect(niveauDe(p.racine)).toBe(2)   // plus de choix : la géométrie d'avant reste
  })

  it('hystérésis par personnage : là où l\'erreur du LOD2 vaut 0,9 fois le seuil, chacun garde le niveau d\'où il vient', () => {
    const e = niveaux.niveauxDe(charges['gangster_man_01.glb'].niveaux.keys().next().value).erreurs
    // Distance où e2 × hauteur projetée vaut 0,9 fois le seuil de Moyen (0,5 px), à fov 60 et 1 080 lignes
    const d = 1.8 / (2 * Math.tan(Math.PI / 6)) * 1080 * e[2] / (0.9 * 0.5)
    const scene = new THREE.Scene()
    niveaux.poserCrochetNiveaux(scene, renderer(), { preReglage: 'moyen' })
    const depuisLoin = personnage('gangster_man_01.glb', 3 * d), depuisPres = personnage('gangster_man_01.glb', 3)
    scene.add(depuisLoin.groupe, depuisPres.groupe)
    rendre(scene, camera())
    expect([niveauDe(depuisLoin.racine), niveauDe(depuisPres.racine)]).toEqual([2, 0])
    depuisLoin.groupe.position.z = -d; depuisPres.groupe.position.z = -d
    for (let i = 0; i < 5; i++) rendre(scene, camera())
    expect(niveauDe(depuisLoin.racine)).toBe(2)
    expect(niveauDe(depuisPres.racine)).toBe(1)
  })

  // Un niveau vide (cils au LOD2 : index de 0 élément) ne doit coûter aucun appel. three r185 dessine encore un index vide :
  // drawElements de 0 sommet, compté comme un appel (WebGLRenderer.js:1236-1238, ne s'arrête que sous zéro ;
  // WebGLIndexedBufferRenderer.js:20-24). Le maillage est donc caché à ce niveau (ni projeté, ni dessiné, ni dans la passe
  // d'ombre), montré aux autres.
  it('un maillage dont le niveau est vide (cils au LOD2) est caché, et montré de nouveau aux autres niveaux', () => {
    const scene = new THREE.Scene()
    niveaux.poserCrochetNiveaux(scene, renderer(), { preReglage: 'moyen' })
    const p = personnage('gangster_man_01.glb', 300)
    scene.add(p.groupe)
    const cils = p.racine.getObjectByName('Ch33_Eyelashes'), corps = p.racine.getObjectByName('Ch33_Body')
    rendre(scene, camera())
    expect(niveauDe(p.racine)).toBe(2)
    expect(cils.geometry.index.count).toBe(0)
    expect([cils.visible, corps.visible]).toEqual([false, true])
    p.groupe.position.z = -2
    rendre(scene, camera())
    expect(niveauDe(p.racine)).toBe(0)
    expect([cils.visible, corps.visible]).toEqual([true, true])
  })

  // Le memtest compte les géométries que le renderer garde (critère « partie complète », scripts/memtest.mjs) : avec les
  // niveaux, celles des modèles qu'il a dessinées dépendent des vues (une arène vue de près dessine un LOD0 que les
  // missions, vues de loin, n'ont jamais dessiné). Chaque géométrie de modèle est notée à son premier dessin, par les
  // rappels publics de three (onAfterRender, onAfterShadow pour la passe d'ombre), posés par le crochet sur un maillage
  // tant que sa géométrie n'a jamais été dessinée, puis retirés.
  it('chaque géométrie de modèle est notée à son premier dessin (passe principale ou d\'ombre), puis l\'écoute est retirée', () => {
    const scene = new THREE.Scene()
    niveaux.poserCrochetNiveaux(scene, renderer(), { preReglage: 'moyen' })
    const p = personnage('mafia_woman_01.glb', 300)
    scene.add(p.groupe)
    const corps = p.racine.getObjectByName('Ch41_Body'), cheveux = p.racine.getObjectByName('Ch41_Hair')
    rendre(scene, camera())
    const g2 = corps.geometry, h2 = cheveux.geometry
    expect(niveaux.geometriesDessinees().has(g2)).toBe(false)
    expect(Object.hasOwn(corps, 'onAfterRender') && Object.hasOwn(corps, 'onAfterShadow')).toBe(true)
    corps.onAfterRender(null, scene, null, g2, corps.material, null)      // ce que fait WebGLRenderer.renderObject
    cheveux.onAfterShadow(null, cheveux, null, null, h2, null, null)       // ce que fait WebGLShadowMap.renderObject
    expect(niveaux.geometriesDessinees().has(g2) && niveaux.geometriesDessinees().has(h2)).toBe(true)
    expect([Object.hasOwn(corps, 'onAfterRender'), Object.hasOwn(corps, 'onAfterShadow'), Object.hasOwn(cheveux, 'onAfterRender')])
      .toEqual([false, false, false])
    rendre(scene, camera())
    expect(Object.hasOwn(corps, 'onAfterRender')).toBe(false)   // déjà dessinée : rien à écouter
    p.groupe.position.z = -2
    rendre(scene, camera())
    expect(corps.geometry).not.toBe(g2)
    expect(niveaux.geometriesDessinees().has(corps.geometry)).toBe(false)   // son LOD0, jamais dessiné : écouté
    expect(Object.hasOwn(corps, 'onAfterRender')).toBe(true)
    expect(niveaux.compterDessinees([g2, h2, corps.geometry, new THREE.BufferGeometry()])).toBe(2)
  })
})

// Contrat avec le lot 4 (spec §3.4) : la kill-cam force le LOD0 sur la cible suivie pendant le ralenti, puis rend la main.
describe('forcerNiveau : un niveau imposé, quelle que soit la taille projetée, puis rendu à la règle', () => {
  let THREE, cloner, niveaux
  beforeAll(async () => {
    THREE = await import('three')
    ;({ clone: cloner } = await import('three/examples/jsm/utils/SkeletonUtils.js'))
    niveaux = await import('../../src/gfx/niveaux.js')
  })
  const renderer = { getDrawingBufferSize: v => v.set(1920, 1080) }
  const monter = distance => {
    const scene = new THREE.Scene()
    niveaux.poserCrochetNiveaux(scene, renderer, { preReglage: 'bas' })
    const racine = cloner(charges['mafia_woman_02.glb'].gltf.scene)
    niveaux.enregistrerPersonnage(racine, { hauteur: 1.8 })
    const npc = { mesh: new THREE.Group() }   // un PNJ : son groupe porte le modèle (src/npc.js)
    npc.mesh.add(racine)
    npc.mesh.position.z = -distance
    scene.add(npc.mesh)
    const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 2000)
    const rendre = () => { scene.updateMatrixWorld(); camera.updateMatrixWorld(); scene.onBeforeRender(renderer, scene, camera, null) }
    // Niveau du premier maillage aux trois niveaux distincts
    const niveau = () => {
      let n = -1
      racine.traverse(o => {
        if (!o.isMesh || n >= 0) return
        const l = niveaux.niveauxDe(o.geometry).niveaux
        if (l[1] !== l[0] && l[2] !== l[0]) n = l.indexOf(o.geometry)
      })
      return n
    }
    return { npc, racine, rendre, niveau }
  }

  it('forcerNiveau(pnj, 0) tient à 500 m ; null rend la main : la règle reprend', () => {
    const { npc, rendre, niveau } = monter(500)
    expect(niveaux.forcerNiveau(npc, 0)).toBe(1)
    for (let i = 0; i < 3; i++) { rendre(); expect(niveau()).toBe(0) }
    expect(niveaux.forcerNiveau(npc, null)).toBe(1)
    rendre()
    expect(niveau()).toBe(2)
  })

  it('accepte le PNJ, son groupe ou la racine du modèle ; force aussi 1 et 2 ; refuse un autre niveau', () => {
    const a = monter(1)
    niveaux.forcerNiveau(a.npc.mesh, 2)
    a.rendre()
    expect(a.niveau()).toBe(2)
    niveaux.forcerNiveau(a.racine, 1)
    a.rendre()
    expect(a.niveau()).toBe(1)
    niveaux.forcerNiveau(a.racine, null)
    a.rendre()
    expect(a.niveau()).toBe(0)
    for (const n of [3, -1, 0.5, '0', undefined]) expect(() => niveaux.forcerNiveau(a.npc, n), String(n)).toThrow(RangeError)
    expect(() => niveaux.forcerNiveau(null, 0)).toThrow(TypeError)
    expect(niveaux.forcerNiveau(new THREE.Group(), 0)).toBe(0)   // aucun personnage inscrit dessous
  })
})

// ── main.js : le crochet posé sur la scène du jeu ──────────────────────────────────────────────────────────────────
// Une seule scène pour la campagne, le menu, le PvP, le memtest et la sonde (src/scene.js) : le crochet y est posé au
// chargement du module, après initScene, avec le renderer du jeu et le préréglage lu à chaque image (settings.graphics :
// le réglage change en pause, la route ?memtest=1 et la sonde le posent). main.js ne s'importe pas sous Node : la garde
// lit le source (tests/gfx/mainSource.js).
describe('main.js : le crochet des niveaux posé sur la scène du jeu', () => {
  let mainSource
  beforeAll(async () => { mainSource = await import('./mainSource.js') })
  const fautes = source => {
    const { analyse, topLevelCalls } = mainSource
    const a = analyse(source)
    const out = []
    if (a.imports.get('poserCrochetNiveaux')?.from !== './gfx/niveaux.js') out.push('poserCrochetNiveaux importé de ./gfx/niveaux.js')
    for (const n of ['scene', 'renderer', 'initScene']) if (a.imports.get(n)?.from !== './scene.js') out.push(`${n} importé de ./scene.js`)
    if (a.imports.get('settings')?.from !== './settings.js') out.push('settings importé de ./settings.js')
    const haut = topLevelCalls(a)
    const poses = haut.filter(c => c.callee === 'poserCrochetNiveaux'), init = haut.find(c => c.callee === 'initScene')
    if (poses.length !== 1) return [...out, `un appel au chargement du module (${poses.length})`]
    const texte = source.slice(poses[0].start, poses[0].end)
    if (!/^poserCrochetNiveaux\(scene, renderer, \{/.test(texte)) out.push('poserCrochetNiveaux(scene, renderer, { … })')
    if (!/preReglage: \(\) => settings\.graphics\b/.test(texte)) out.push('préréglage lu à chaque image : preReglage: () => settings.graphics')
    if (!init || poses[0].start < init.end) out.push('après initScene()')
    return out
  }

  it('importé de src/gfx/niveaux.js, appelé une fois au chargement, après initScene, sur la scène et le renderer du jeu', () => {
    expect(fautes(mainSource.MAIN_SRC)).toEqual([])
  })
})

// ── La sonde de lisibilité (route ?sonde=1, src/gfx/sondeScene.js) mesure ce que le jeu dessine ───────────────────
// Ses personnages sont clonés à part (personnageSonde, pas spawnCharacter) : ils s'inscrivent aussi, sinon la sonde
// mesurerait le LOD0 quand le jeu dessine le LOD2 (critère 10 de la spec §8 : 63 px pour Verne à 430 m, ×20, en Bas, à
// ±1 px, niveaux actifs). Témoin : sondeScene.js d'avant N2 (personnage jamais inscrit, toujours au LOD0).
describe('sonde de lisibilité : ses personnages suivent la règle du jeu', () => {
  it('Verne (mafia_woman_02) à 430 m, ×20, en Bas : LOD2 ; à 2 m : LOD0', async () => {
    const THREE = await import('three')
    const niveaux = await import('../../src/gfx/niveaux.js')
    const { personnageSonde } = await import('../../src/gfx/sondeScene.js')
    const { gltf } = charges['mafia_woman_02.glb']
    const modele = { scene: gltf.scene, animations: gltf.animations, cfg: MODELS.civilian }
    const perso = personnageSonde(modele, { couche: 1 })
    const scene = new THREE.Scene()
    scene.add(perso.groupe)
    niveaux.poserCrochetNiveaux(scene, { getDrawingBufferSize: v => v.set(1440, 810) }, { preReglage: 'bas' })
    const camera = new THREE.PerspectiveCamera(3, 16 / 9, 1, 1700)
    const niveau = () => {
      let n = -1
      perso.model.traverse(o => {
        if (!o.isMesh || n >= 0) return
        const l = niveaux.niveauxDe(o.geometry)?.niveaux
        if (l && l[1] !== l[0] && l[2] !== l[0]) n = l.indexOf(o.geometry)
      })
      return n
    }
    for (const [poste, attendu] of [[[0, 37.5, 428.5], 2], [[0, 1, 2], 0]]) {
      camera.position.set(...poste); camera.lookAt(0, 0.9, 0)
      scene.updateMatrixWorld(); camera.updateMatrixWorld()
      scene.onBeforeRender(null, scene, camera, null)
      expect(niveau(), `poste ${poste}`).toBe(attendu)
    }
  })
})

// ── Zones de tir : les os, jamais la géométrie (src/shot/hitzones.js) ─────────────────────────────────────────────
// Non-régression (spec §7 : aucun témoin rouge, vert des deux côtés) : les zones d'un personnage sont les mêmes à son LOD0
// et à son LOD2, dans la même pose.
describe('zones de tir identiques au LOD0 et au LOD2', () => {
  it('chaque modèle livré, en pose Talk à 0,3 s : mêmes zones, au bit près', async () => {
    const THREE = await import('three')
    const { clone: cloner } = await import('three/examples/jsm/utils/SkeletonUtils.js')
    const niveaux = await import('../../src/gfx/niveaux.js')
    const { zonesFromSkeleton } = await import('../../src/shot/hitzones.js')
    const renderer = { getDrawingBufferSize: v => v.set(1920, 1080) }
    let comparees = 0
    for (const nom of NOMS) {
      const { gltf } = charges[nom]
      const racine = cloner(gltf.scene)
      expect(niveaux.enregistrerPersonnage(racine, { hauteur: 1.8 }), nom).toBe(true)
      const scene = new THREE.Scene()
      scene.add(racine)
      niveaux.poserCrochetNiveaux(scene, renderer, { preReglage: 'moyen' })
      const mixer = new THREE.AnimationMixer(racine)
      const clip = gltf.animations.find(c => c.name === 'Talk') || gltf.animations[0]
      mixer.clipAction(clip).play()
      mixer.update(0.3)
      const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 2000)
      const zonesA = n => {
        niveaux.forcerNiveau(racine, n)
        scene.updateMatrixWorld(); camera.updateMatrixWorld()
        scene.onBeforeRender(renderer, scene, camera, null)
        let au = 0
        racine.traverse(o => { if (o.isMesh && niveaux.niveauxDe(o.geometry).niveaux[n] === o.geometry) au++ })
        expect(au, `${nom} niveau ${n}`).toBeGreaterThan(0)
        return zonesFromSkeleton(racine).map(z => ({ part: z.part, a: z.a.toArray(), b: z.b.toArray(), r: z.r }))
      }
      const lod0 = zonesA(0), lod2 = zonesA(2)
      expect(lod0.length, nom).toBeGreaterThan(3)
      expect(lod2, nom).toEqual(lod0)
      comparees++
    }
    expect(comparees).toBe(7)
  })
})
