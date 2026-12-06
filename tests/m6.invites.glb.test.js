// @vitest-environment node
import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest'
import * as THREE from 'three'

// Les invités de M6 sur les vrais modèles (relecture de la tâche 3b.12 du sous-lot 3b : « rien qui flotte ni ne se
// traverse »). Les GLB de la mission, ceux du dépôt, lus par le chargeur du jeu (src/gfx/gltf.js, décodeur meshopt
// compris), composés avec les clips communs et clonés par spawnCharacter comme en jeu ; la vraie carte de M6, la vraie
// mission.
// 1. Assis sur les canapés. Chaque invité assis monté comme mountLevel le monte (optionsDInvite à sa place ; la cible
//    par optionsDeCible), aux six places assises, sur les trois modèles de la fête, au plus petit et au plus grand de
//    leur variation de taille (src/characters.js, heightVar : 1,8 m ± 6 %), la pose assise (clip Talk) relevée huit
//    fois sur sa durée :
//    - aucun sommet de son corps n'est dans un solide de la carte : ni les jambes dans l'assise ou sous le parquet, ni
//      les bras ou le dos dans le dossier, ni les mains dans un accoudoir (seconde relecture : le contrôle ne lisait que
//      les jambes) ; seule la peau qui porte sur l'assise (hanches et cuisses) peut s'y enfoncer, de 4 cm au plus sous
//      son dessus (le coussin) ;
//    - ses pieds sont sur le parquet : leur plus bas sommet de 0 à 6 cm au-dessus ;
//    - le dessous de son bassin (la peau des hanches et des cuisses à 20 cm au plus de l'os des hanches, à
//      l'horizontale, comme le bar le mesure : src/bar/patrons.js, mesureAssise) est sur l'assise : enfoncé de 4 cm au
//      plus (le coussin), au-dessus de 4,5 cm au plus.
// 2. Debout et immobiles (le bar, le DJ, la baie) : les clips de leurs états calmes (IDLE, SCRATCH, TALK) gardent les
//    deux mains sous les épaules (seul le commanditaire porte une main à sa tête, son téléphone : c'est le geste qui le
//    désigne dans la salle), et le corps à sa place : les hanches à 10 cm au plus de la place, à l'horizontale, sur
//    toute la durée du clip (un invité immobile ne marche pas, même dans son clip).
//
// Témoins, vus rouges : la carte de la tâche 3b.12 (les invités assis à 0,2 m, sur une banquette de 1,2 m de profondeur
// centrée sur la place et haute de 0,55 m : les tibias et les chaussures dans la banquette, les pieds à 20 cm du parquet,
// le bassin 10 à 20 cm au-dessus de l'assise) ; la carte de la première relecture (le dossier à 0,85 m : le bras droit,
// que le geste du clip Talk porte en arrière, entre dans le dossier, le coude jusqu'à 13,5 cm sous son dessus, à toutes
// les places) ; le clip Wave de l'état TALK (la main 14 à 16 cm au-dessus de l'épaule, à 40 cm de la tête : de loin, le
// geste du téléphone) ; le clip Look, en SCRATCH comme en TALK (ses hanches reculent de 77 à 79 cm en 3,5 s, reviennent
// à 44 cm, puis sautent à la place quand il boucle : l'invité marche à reculons et revient d'un bond toutes les 6,5 s).
vi.mock('../src/scene.js', async () => {
  const THREE = await import('three')
  return { scene: new THREE.Scene(), setLighting: () => {}, camera: new THREE.PerspectiveCamera(), sun: new THREE.DirectionalLight() }
})
// Le vrai GLTFLoader, qui lit le fichier du dépôt au lieu de le demander au serveur (l'adresse des modèles du jeu,
// /models/…, est sous public/). Sous Node, les textures ne se chargent pas (sans bruit) : la géométrie, les os et les
// clips suffisent (comme tests/gfx/phonePose.test.js).
vi.mock('three/examples/jsm/loaders/GLTFLoader.js', async () => {
  const reel = await vi.importActual('three/examples/jsm/loaders/GLTFLoader.js')
  const { readFileSync } = await import('node:fs')
  const { resolve } = await import('node:path')
  return {
    GLTFLoader: class extends reel.GLTFLoader {
      loadAsync(url) {
        const buf = readFileSync(resolve(process.cwd(), 'public', url.replace(/^\.?\//, '')))
        return this.parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '')
      }
    },
  }
})

const { scene } = await import('../src/scene.js')
const characters = await import('../src/characters.js')
const { NPC, STATES } = await import('../src/npc.js')
const { MAP_BUILDERS, solidMeshes } = await import('../src/maps/index.js')
const { missionFor, resoudreAncres } = await import('../src/campaign/missions/index.js')
const { optionsDInvite, roleDePlace } = await import('../src/campaign/party.js')
const { optionsDeCible } = await import('../src/campaign/apparitions.js')
const { modelesDeLaMission } = await import('../src/campaign/modeles.js')
const { boneKey } = await import('../src/shot/hitzones.js')

const M6 = missionFor(6)
const MODELES = Object.keys(M6.casting.fete.modeles)
const ASSIS = M6.casting.fete.places.filter(n => roleDePlace(n) === 'assis')
const TAILLES = [['petit', 0], ['grand', 1 - 1e-9]]   // Math.random au montage : heightVar au plus bas, au plus haut
let carte, lieux, commun, solides
const silence = []
beforeAll(async () => {
  for (const f of ['log', 'warn', 'error']) silence.push(vi.spyOn(console, f).mockImplementation(() => {}))
  vi.stubGlobal('self', globalThis)   // GLTFLoader lit URL sur self, que Node n'a pas
  await characters.chargerModeles(modelesDeLaMission(M6))
  // La carte dessine le tableau et ses panneaux dans un canevas : sans contexte 2D, leurs textures restent unies
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => null }) })
  carte = MAP_BUILDERS[5]()
  vi.unstubAllGlobals()
  lieux = resoudreAncres(M6, carte.ancres)
  commun = { groundY: carte.groundY, allure: M6.allure, sideFlee: true, civilColors: [0x7a6aaa], obstacles: [],
    random: () => 0.5, marqueurs: false }
  scene.updateMatrixWorld(true)
  // Les solides fermés de la carte (un plan n'a pas d'intérieur), avec leur boîte
  solides = solidMeshes().map(m => ({ m, boite: new THREE.Box3().setFromObject(m) }))
    .filter(({ boite }) => ['x', 'y', 'z'].every(a => boite.max[a] - boite.min[a] > 0.01))
}, 60000)
afterAll(() => silence.forEach(s => s.mockRestore()))

const W = o => o.getWorldPosition(new THREE.Vector3())
const os = (npc, nom) => { let b = null; npc.character.model.traverse(o => { if (!b && o.isBone && boneKey(o.name) === nom) b = o }); return b }

// Le solide de la carte qui contient p, ou null : un rayon vers le haut traverse ses faces un nombre impair de fois (les
// deux côtés de ses faces comptés le temps du rayon)
const HAUT = new THREE.Vector3(0, 1, 0)
const rayon = new THREE.Raycaster()
function solideQuiContient(p) {
  for (const { m, boite } of solides) {
    if (!boite.containsPoint(p)) continue
    const cote = m.material.side
    m.material.side = THREE.DoubleSide
    rayon.set(p, HAUT)
    const n = rayon.intersectObject(m, false).length
    m.material.side = cote
    if (n % 2 === 1) return m
  }
  return null
}
// Le dessus de l'assise sous la place : le premier solide sous (x ; 1,5 ; z), le personnage n'en étant pas un
function dessusDeLAssise({ x, z }) {
  const hit = new THREE.Raycaster(new THREE.Vector3(x, 1.5, z), new THREE.Vector3(0, -1, 0))
    .intersectObjects(solides.map(s => s.m), false)[0]
  return hit ? hit.point.y : -Infinity
}

// Le PNJ construit sous un Math.random fixe (sa taille : heightVar), puis 0,5 s de soirée (la pose assise à pleine force)
function monter(options, r) {
  const fixe = vi.spyOn(Math, 'random').mockReturnValue(r)
  let npc
  try { npc = new NPC(options) } finally { fixe.mockRestore() }
  for (let k = 0; k < 30; k++) npc.update(1 / 60)
  return npc
}
const invite = (place, modele, r) =>
  monter(optionsDInvite({ place, role: roleDePlace(place), modele, leurre: 0 }, lieux.places[place], commun, 0), r)

// Les sommets de la peau du PNJ, dans le monde, rangés par l'os qui les porte le plus : le corps entier, pieds seuls,
// bassin (hanches et cuisses à 20 cm au plus de l'os des hanches, à l'horizontale)
const PIED = /^(Left|Right)(Foot|ToeBase|Toe_End)$/
const BASSIN = /^(Hips|LeftUpLeg|RightUpLeg|Spine)$/
// La peau qui porte sur l'assise (le coussin) : la seule qui peut entrer dans un solide, dans l'assise, de 4 cm au plus
const SUR_L_ASSISE = /^(Hips|LeftUpLeg|RightUpLeg)$/
function peau(npc) {
  npc.mesh.updateMatrixWorld(true)
  const hanches = W(os(npc, 'Hips'))
  const corps = [], v = new THREE.Vector3()
  let pieds = Infinity, bassin = Infinity
  npc.character.model.traverse(m => {
    if (!m.isSkinnedMesh) return
    const si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight, n = m.geometry.attributes.position.count
    const noms = m.skeleton.bones.map(b => boneKey(b.name))
    for (let i = 0; i < n; i++) {
      let j = 0
      for (let k = 1; k < 4; k++) if (sw.getComponent(i, k) > sw.getComponent(i, j)) j = k
      const nom = noms[si.getComponent(i, j)]
      m.getVertexPosition(i, v)
      v.applyMatrix4(m.matrixWorld)
      corps.push({ p: v.clone(), nom })
      if (PIED.test(nom)) pieds = Math.min(pieds, v.y)
      if (BASSIN.test(nom) && Math.hypot(v.x - hanches.x, v.z - hanches.z) <= 0.2) bassin = Math.min(bassin, v.y)
    }
  })
  return { corps, pieds, bassin }
}

// Le dessus du solide m au-dessus de p (le premier point où le traverse un rayon tombé de 3 m), ou null
const BAS = new THREE.Vector3(0, -1, 0)
function dessusDe(m, p) {
  const cote = m.material.side
  m.material.side = THREE.DoubleSide
  rayon.set(new THREE.Vector3(p.x, 3, p.z), BAS)
  const hit = rayon.intersectObject(m, false)[0]
  m.material.side = cote
  return hit ? hit.point.y : null
}
// Un sommet dans un solide est un défaut, sauf la peau qui porte sur l'assise, sous son dessus de 4 cm au plus (le
// coussin) : le solide au-dessus d'elle a son dessus à celui de l'assise de la place
function dansLeCoussin({ p, nom }, m, dessus) {
  if (!SUR_L_ASSISE.test(nom) || p.y < dessus - 0.04) return false
  const d = dessusDe(m, p)
  return d !== null && Math.abs(d - dessus) < 1e-3
}

// Les défauts d'un PNJ assis à sa place, sur huit instants de sa pose assise (le huitième de la durée du clip Talk)
function defautsAssis(npc, place, quoi) {
  const out = []
  const dessus = dessusDeLAssise(place), pas = npc.character.actions.Talk.getClip().duration / 8
  for (let k = 0; k < 8; k++) {
    if (k) npc.update(pas)
    const { corps, pieds, bassin } = peau(npc)
    const dedans = []
    for (const s of corps) {
      const m = solideQuiContient(s.p)
      if (m && !dansLeCoussin(s, m, dessus)) dedans.push({ ...s, m })
    }
    if (dedans.length) {
      // Par os, le plus enfoncé sous le dessus de son solide
      const parOs = {}
      for (const s of dedans) {
        s.sous = (dessusDe(s.m, s.p) ?? s.p.y) - s.p.y
        if (!parOs[s.nom] || s.sous > parOs[s.nom].sous) parOs[s.nom] = { ...s, n: 0 }
      }
      for (const s of dedans) parOs[s.nom].n++
      const pire = Object.values(parOs).sort((a, b) => b.sous - a.sous)
      const { p, nom, m, sous } = pire[0]
      const parNom = pire.map(s => `${s.nom} ${s.n}`).join(', ')
      const ou = `(${p.x.toFixed(2)} ; ${p.y.toFixed(2)} ; ${p.z.toFixed(2)})`
      out.push(`${quoi}, t${k} : ${dedans.length} sommets dans un solide (${parNom}), dont ${ou} de ${nom} dans ` +
        `${m.userData.surface}, ${(sous * 100).toFixed(1)} cm sous son dessus`)
    }
    const auSol = pieds - carte.groundY
    if (!(auSol >= 0 && auSol <= 0.06)) out.push(`${quoi}, t${k} : les pieds à ${(auSol * 100).toFixed(1)} cm du parquet`)
    const surAssise = bassin - dessus
    if (!(surAssise >= -0.04 && surAssise <= 0.045)) {
      out.push(`${quoi}, t${k} : le dessous du bassin à ${(surAssise * 100).toFixed(1)} cm du dessus de l'assise (${dessus.toFixed(2)} m)`)
    }
  }
  return out
}

describe('M6, les invités assis sur les vrais modèles : rien qui flotte ni ne se traverse', () => {
  it('six places assises, trois modèles, deux tailles : le corps hors des meubles, pieds au parquet, bassin sur l\'assise', () => {
    expect(ASSIS, 'les six places assises de la fête').toHaveLength(6)
    const defauts = []
    for (const place of ASSIS) for (const modele of MODELES) for (const [taille, r] of TAILLES) {
      const npc = invite(place, modele, r)
      expect(npc.character, `${place} ${modele} : le vrai modèle`).toBeTruthy()
      expect(npc.assis, `${place} ${modele} : assis`).toBe(true)
      defauts.push(...defautsAssis(npc, lieux.places[place], `${place} ${modele} ${taille}`))
      npc.dispose()
    }
    expect(defauts).toEqual([])
  }, 120000)   // toute la peau, 36 invités, huit instants : de 12 à 25 s selon la charge de la machine

  it('la cible assise (optionsDeCible, au téléphone) sur chacun des deux canapés, de même', () => {
    const defauts = []
    for (const place of ['assis2', 'assis5']) for (const [taille, r] of TAILLES) {
      const npc = monter(optionsDeCible({ ...M6.casting.cibles[0], place }, 0, lieux, commun), r)
      expect(npc.isTarget && npc.assis, `${place} : la cible, assise`).toBe(true)
      defauts.push(...defautsAssis(npc, lieux.places[place], `cible en ${place} ${taille}`))
      npc.dispose()
    }
    expect(defauts).toEqual([])
  })
})

describe('M6, les invités debout et immobiles : les mains sous les épaules, le corps à sa place', () => {
  it('au bar, aux trois modèles, dans chacun des états calmes (IDLE, SCRATCH, TALK) : jamais une main au-dessus d\'une épaule, les hanches à 10 cm au plus de la place', () => {
    const defauts = []
    for (const modele of MODELES) for (const etat of [STATES.IDLE, STATES.SCRATCH, STATES.TALK]) {
      const npc = invite('bar1', modele, 0.5)
      npc.state = etat
      npc.stateTimer = 0
      npc.stateInterval = Infinity   // il garde cet état
      for (let k = 0; k < 30; k++) npc.update(1 / 60)   // le fondu vers le clip de l'état
      const place = npc.mesh.position.clone()
      let pire = -Infinity, loin = 0, clip = null
      for (let k = 0; k < 40; k++) {   // 10 s : le plus long des clips calmes (Idle, 8,3 s) en entier
        npc.update(0.25)
        npc.mesh.updateMatrixWorld(true)
        for (const cote of ['Left', 'Right']) pire = Math.max(pire, W(os(npc, `${cote}Hand`)).y - W(os(npc, `${cote}Arm`)).y)
        const h = W(os(npc, 'Hips'))
        loin = Math.max(loin, Math.hypot(h.x - place.x, h.z - place.z))
        clip = Object.entries(npc.character.actions).find(([, a]) => a.isRunning() && a.getEffectiveWeight() === 1)?.[0] ?? clip
      }
      if (pire >= 0) defauts.push(`${modele} en ${etat} (clip ${clip}) : une main ${(pire * 100).toFixed(1)} cm au-dessus de l'épaule`)
      if (loin > 0.1) defauts.push(`${modele} en ${etat} (clip ${clip}) : les hanches à ${(loin * 100).toFixed(1)} cm de la place`)
      npc.dispose()
    }
    expect(defauts).toEqual([])
  })
})
