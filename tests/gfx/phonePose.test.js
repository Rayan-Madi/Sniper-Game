// @vitest-environment node
import { describe, it, expect, beforeAll, vi } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import * as THREE from 'three'
import { chargeurGltf } from '../../src/gfx/gltf.js'
import { prefixeDe, composerClips } from '../../src/gfx/clips.js'
import { boneKey, zonesFromSkeleton, rayVsZones } from '../../src/shot/hitzones.js'
import { ZONES } from '../../src/shot/tuning.js'
import * as TELEPHONE from '../../src/gfx/phonePose.js'
import { moduleModifie } from '../campaign/moduleModifie.js'

// Le téléphone à l'oreille droite (plan du sous-lot 3b, tâche 3b.5 ; spec du lot 3, §2 « 3b », choix « Téléphone à
// l'oreille » : pose procédurale des os du bras droit après mixer.update, objet sur RightHand ; décision 16). Module
// src/gfx/phonePose.js, partagé par le commanditaire de M6, Markov (M1, 3b.6 et 3b.8) et Mira (M3, 3c) :
// 1. la main droite se trouve par son nom Mixamo nu (boneKey), sur les sept modèles du dépôt ; le filtre d'avant la tâche
//    (_addPhoneProp : « hand » et la lettre « r », que « mixamorig » contient déjà) prenait la main gauche ;
// 2. sur chaque modèle chargé, debout (Idle) et assis (Talk), poserTelephone mène le poignet à sa place près de l'oreille
//    droite (MAIN_A_L_OREILLE, dans le repère de la tête), du côté droit ; le poids mêle la pose au clip ;
// 3. la main du téléphone ne prend pas les tirs à la tête : un rayon venu de la droite, 25° au-dessus de l'horizontale
//    (le poste de M6 sur une cible qui lui montre son côté droit), traverse la main posée contre l'oreille et touche la
//    tête quand les zones sont prises sans la main droite (zonesFromSkeleton, option sansMainDroite) ;
// 4. le téléphone (creerTelephone, tenirTelephone, allumerEcran) : une coque de 5 × 11 × 1,2 cm, un écran lumineux tourné
//    vers la joue, un halo additif qui fait la lueur de l'écran sur la joue, sans lumière ni texture.
//
// Témoins, chacun rejoué ici et vu rouge : le filtre d'avant la tâche (la main gauche sur les sept) ; la pose omise (le
// poignet à plus de 40 cm de sa place) ; le poids ignoré (copie de phonePose.js : la pose pleine à 0,5) ; les zones avec la
// main droite (le rayon touche la main, « membre ») ; le téléphone retourné (copie : l'écran vers l'extérieur) ; le halo
// sans le recul vers la caméra (copie : il reste dans la joue).

const DIR = resolve(__dirname, '../../public/models')
const FILES = readdirSync(DIR).filter(f => f.endsWith('.glb')).sort()
// Taille de jeu (characters.js, MODELS) : cibles et gardes 1,85 m, civils 1,8 m.
const FIT = { 'gangster_man_01.glb': 1.85, 'mafia_boss.glb': 1.85, 'mafia_woman_01.glb': 1.85, 'mafia_henchman.glb': 1.85,
  'gangster_man_02.glb': 1.8, 'mafia_woman_02.glb': 1.8, 'mafia_woman_03.glb': 1.8 }
const POSES = [['Idle', 0.5, 'debout'], ['Talk', 1, 'assis']]
// L'oreille droite dans le repère de la tête (os Head : x vers la gauche du personnage, y vers le sommet, z vers le
// visage) : 7,5 cm à droite et 5 cm au-dessus de l'os, dans la sphère du crâne.
const OREILLE_DROITE = [-0.075, 0.05, 0]

function header(file) {
  const buf = readFileSync(resolve(DIR, file))
  return JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString('utf8'))
}
// Les os du modèle dans l'ordre où three les parcourt (Object3D.traverse : le nœud, puis ses enfants dans l'ordre), sous
// le nom que GLTFLoader leur donne (deux-points retirés).
function osParcourus(file) {
  const json = header(file)
  const joints = new Set((json.skins || []).flatMap(s => s.joints))
  const out = []
  const visite = i => {
    if (joints.has(i)) out.push(THREE.PropertyBinding.sanitizeNodeName(json.nodes[i].name || ''))
    for (const c of json.nodes[i].children || []) visite(c)
  }
  for (const r of json.scenes[json.scene ?? 0].nodes) visite(r)
  return out
}
// Le filtre de _addPhoneProp d'avant la tâche (src/npc.js) : le premier os dont le nom contient « hand » et un « r ».
const filtreDAvant = noms => noms.find(n => { const l = n.toLowerCase(); return l.includes('hand') && (l.includes('r') || l.includes('right')) }) ?? null

// Depuis la tâche G2 du lot 5, les modèles sont compressés (EXT_meshopt_compression) et leurs 18 clips communs sont
// dans public/models/animations/clips_mixamo.glb : ils sont lus comme le jeu les lit, par chargeurGltf() et
// composerClips (src/gfx/gltf.js, src/gfx/clips.js), comme tests/shot/glb-bones.test.js. Témoin : l'ancien GLTFLoader
// sans décodeur lève « setMeshoptDecoder must be called before loading compressed files » (vu rouge à la fusion de
// main avant 3b.12).
// ── Modèles chargés (GLTFLoader sous Node, comme tests/shot/glb-bones.test.js : les textures échouent sans bruit, la
// géométrie et les os suffisent), ajustés à leur taille de jeu comme spawnCharacter ──
const lire = (chargeur, file) => {
  const buf = readFileSync(resolve(DIR, file))
  return chargeur.parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '')
}
async function loadModel(chargeur, communs, file) {
  const gltf = await lire(chargeur, file)
  const model = gltf.scene
  model.updateMatrixWorld(true)
  model.scale.multiplyScalar(FIT[file] / new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3()).y)
  model.updateMatrixWorld(true)
  model.position.y -= new THREE.Box3().setFromObject(model).min.y
  model.updateMatrixWorld(true)
  return { model, animations: composerClips(gltf.animations, communs, prefixeDe(model)), mixer: new THREE.AnimationMixer(model) }
}
function pose(m, clip, t) {
  m.mixer.stopAllAction()
  m.mixer.clipAction(m.animations.find(a => a.name === clip)).reset().play()
  m.mixer.setTime(t)
  m.model.updateMatrixWorld(true)
}
const bones = model => { const b = {}; model.traverse(o => { if (o.isBone) { const k = boneKey(o.name); if (!b[k]) b[k] = o } }); return b }
const W = o => o.getWorldPosition(new THREE.Vector3())
const dansLaTete = (b, [x, y, z]) => W(b.Head).add(new THREE.Vector3(x, y, z).applyQuaternion(b.Head.getWorldQuaternion(new THREE.Quaternion())))
const placeDuPoignet = (A, b) => dansLaTete(b, A.MAIN_A_L_OREILLE)
const crane = b => W(b.Head).lerp(W(b.HeadTop_End), 0.5)
// Rayon de 40 m vers p, venu de la droite du personnage et 25° au-dessus de l'horizontale (sa droite : de la hanche
// gauche vers la droite, à l'horizontale).
function rayonDeDroite(b, p) {
  const droite = W(b.RightUpLeg).sub(W(b.LeftUpLeg)).setY(0).normalize()
  const vers = droite.multiplyScalar(Math.cos(THREE.MathUtils.degToRad(25))).add(new THREE.Vector3(0, Math.sin(THREE.MathUtils.degToRad(25)), 0))
  return new THREE.Ray(p.clone().addScaledVector(vers, 40), vers.clone().negate())
}

// Vrai quand une assertion du cas échoue (la copie fautive est vue rouge) ; une erreur d'un autre type remonte.
const rouge = f => {
  try { f() } catch (e) { if (e?.name === 'AssertionError') return true; throw e }
  return false
}
const copie = remplacement => moduleModifie('src/gfx/phonePose.js', remplacement, { THREE, boneKey })

// ─── 1. La main droite, par son nom ─────────────────────────────────
function casMainDroite(nomDe) {
  for (const file of FILES) expect(boneKey(nomDe(osParcourus(file))), file).toBe('RightHand')
}

describe('la main droite, par son nom Mixamo nu (en-têtes des sept modèles)', () => {
  it('sept modèles', () => expect(FILES).toEqual(Object.keys(FIT).sort()))
  it('nomDeLaMainDroite rend l\'os dont boneKey vaut RightHand, sur les sept', () => casMainDroite(TELEPHONE.nomDeLaMainDroite))
  it('nomDeLaMainDroite : rien sans main droite', () => {
    expect(TELEPHONE.nomDeLaMainDroite(['mixamorig7Hips', 'mixamorig7LeftHand'])).toBe(null)
  })
  it('témoin : le filtre d\'avant la tâche prend la main gauche, sur les sept', () => {
    for (const file of FILES) expect(boneKey(filtreDAvant(osParcourus(file))), file).toBe('LeftHand')
    expect(rouge(() => casMainDroite(filtreDAvant))).toBe(true)
  })
})

// ─── 2 à 4. Sur les modèles chargés ─────────────────────────────────
describe('les sept modèles chargés', () => {
  const models = {}
  beforeAll(async () => {
    vi.stubGlobal('self', globalThis)
    const quiet = [vi.spyOn(console, 'error').mockImplementation(() => {}), vi.spyOn(console, 'warn').mockImplementation(() => {})]
    const chargeur = await chargeurGltf()
    const communs = (await lire(chargeur, 'animations/clips_mixamo.glb')).animations
    for (const f of FILES) models[f] = await loadModel(chargeur, communs, f)
    quiet.forEach(s => s.mockRestore())
    vi.unstubAllGlobals()
  }, 60000)

  // (2) Le poignet à sa place, près de l'oreille droite, du côté droit, debout et assis.
  function casPose(A, poser) {
    for (const file of FILES) for (const [clip, t, nom] of POSES) {
      const m = models[file]
      pose(m, clip, t)
      const os = A.osDuTelephone(m.model)
      poser(A, os)
      m.model.updateMatrixWorld(true)
      const b = bones(m.model)
      const main = W(b.RightHand), tete = W(b.Head)
      const ici = `${file}, ${nom}`
      expect(main.distanceTo(placeDuPoignet(A, b)), `${ici} : poignet à sa place`).toBeLessThanOrEqual(0.06)
      expect(main.distanceTo(tete), `${ici} : poignet près de l'os Head`).toBeLessThanOrEqual(0.2)
      // Du côté droit de la tête, dans son repère (5 cm au moins) et dans celui du modèle : 5 cm debout, 3 cm assis, la
      // tête du clip Talk tournée de 20° vers sa gauche à 1 s (le poignet, devant la mâchoire, revient vers l'axe).
      const [mx, tx] = [main, tete].map(p => m.model.worldToLocal(p.clone()).x)
      expect(mx - tx, `${ici} : du côté droit (x du modèle)`).toBeLessThanOrEqual(clip === 'Idle' ? -0.05 : -0.03)
      expect(b.Head.worldToLocal(main.clone()).x * b.Head.getWorldScale(new THREE.Vector3()).x, `${ici} : du côté droit (x de la tête)`)
        .toBeLessThanOrEqual(-0.05)
    }
  }
  it('poserTelephone : le poignet à sa place près de l\'oreille droite, à 20 cm au plus de l\'os Head, du côté droit, debout et assis', () => {
    casPose(TELEPHONE, (A, os) => A.poserTelephone(os, 1))
  })
  it('témoin : sans la pose, le poignet est à plus de 25 cm de sa place sur les sept (plus de 50 cm debout)', () => {
    for (const file of FILES) for (const [clip, t] of POSES) {
      pose(models[file], clip, t)
      const b = bones(models[file].model)
      expect(W(b.RightHand).distanceTo(placeDuPoignet(TELEPHONE, b)), `${file}, ${clip}`).toBeGreaterThan(clip === 'Idle' ? 0.5 : 0.25)
    }
    expect(rouge(() => casPose(TELEPHONE, () => {}))).toBe(true)
  })

  // (2 bis) La main contre l'oreille : ses doigts montent le long de la tête, sa paume tournée vers elle.
  it('la main posée : doigts vers le haut de la tête, paume vers elle', () => {
    for (const file of FILES) for (const [clip, t, nom] of POSES) {
      const m = models[file]
      pose(m, clip, t)
      TELEPHONE.poserTelephone(TELEPHONE.osDuTelephone(m.model), 1)
      m.model.updateMatrixWorld(true)
      const b = bones(m.model)
      const main = W(b.RightHand)
      const doigts = W(b.RightHandMiddle1).sub(main).normalize()
      const haut = W(b.HeadTop_End).sub(W(b.Head)).normalize()
      expect(doigts.dot(haut), `${file}, ${nom} : doigts vers le haut de la tête`).toBeGreaterThan(0.6)
      const paume = new THREE.Vector3(0, 0, 1).applyQuaternion(b.RightHand.getWorldQuaternion(new THREE.Quaternion()))
      expect(paume.dot(crane(b).sub(main).normalize()), `${file}, ${nom} : paume vers la tête`).toBeGreaterThan(0.3)
    }
  })

  // (3) Le poids mêle la pose au clip : à 0,5, le poignet est strictement entre le clip seul et la pose pleine.
  function casPoids(A) {
    for (const file of FILES) {
      const m = models[file]
      const distance = poids => {
        pose(m, 'Idle', 0.5)
        if (poids > 0) A.poserTelephone(A.osDuTelephone(m.model), poids)
        m.model.updateMatrixWorld(true)
        const b = bones(m.model)
        return W(b.RightHand).distanceTo(placeDuPoignet(A, b))
      }
      const [d0, d05, d1] = [0, 0.5, 1].map(distance)
      expect(d05, `${file} : poids 0,5 plus loin que la pose pleine`).toBeGreaterThan(d1 + 0.01)
      expect(d05, `${file} : poids 0,5 plus près que le clip seul`).toBeLessThan(d0 - 0.01)
    }
  }
  it('poserTelephone : le poids mêle la pose au clip', () => casPoids(TELEPHONE))
  it('témoin : le poids ignoré (la pose pleine à 0,5)', () => {
    expect(rouge(() => casPoids(copie(['os.quaternion.slerp(local, poids)', 'os.quaternion.slerp(local, 1)'])))).toBe(true)
    casPoids(copie(['os.quaternion.slerp(local, poids)', 'os.quaternion.slerp(local, poids)']))   // la copie neutre passe
  })

  // (4) La main du téléphone ne prend pas les tirs à la tête. Des tirs venus de la droite, 25° au-dessus de l'horizontale,
  // vers chaque point de la moitié droite de la tête au-dessus de l'os Head (grille de 2 cm dans le repère de la tête,
  // gardée dans ses zones : le crâne, le bas du visage ; sous l'os Head, le cou, compté torse, cache le dessous de la
  // mâchoire d'un tir plongeant, main ou pas) : ceux que la main posée arrête la première (sa capsule, de RightHand à
  // RightHandMiddle1, touchée avant toute autre zone) touchent la tête quand les zones sont prises sans la main droite. La
  // main, posée de la mâchoire à l'oreille, arrête une partie de ces tirs sur chaque modèle, debout comme assis. Vers le
  // milieu du crâne (le tir du plan), la tête aussi.
  function tirsArretesParLaMain(m) {
    const b = bones(m.model)
    const zones = zonesFromSkeleton(m.model)
    const tete = zones.filter(z => z.part === 'tete')
    const main = [{ part: 'membre', a: W(b.RightHand), b: W(b.RightHandMiddle1), r: ZONES.bras }]
    const tirs = []
    for (let x = -8; x <= -2; x += 2) for (let y = 0; y <= 16; y += 2) for (let z = -6; z <= 12; z += 2) {
      const p = dansLaTete(b, [x / 100, y / 100, z / 100])
      if (!tete.some(t => p.distanceTo(t.a) < t.r)) continue
      const rayon = rayonDeDroite(b, p), premier = rayVsZones(rayon, zones), parLaMain = rayVsZones(rayon, main)
      if (premier && parLaMain && Math.abs(premier.distance - parLaMain.distance) < 1e-9) tirs.push({ rayon, vers: [x, y, z] })
    }
    return tirs
  }
  function casTete(zonesDe) {
    for (const file of FILES) for (const [clip, t, nom] of POSES) {
      const m = models[file]
      pose(m, clip, t)
      TELEPHONE.poserTelephone(TELEPHONE.osDuTelephone(m.model), 1)
      m.model.updateMatrixWorld(true)
      const tirs = tirsArretesParLaMain(m)
      expect(tirs.length, `${file}, ${nom} : des tirs à la tête que la main arrête`).toBeGreaterThan(0)
      const vus = tirs.map(({ rayon, vers }) => `${vers} : ${rayVsZones(rayon, zonesDe(m.model))?.part}`)
      expect(vus.filter(v => !v.endsWith(': tete')), `${file}, ${nom}`).toEqual([])
      expect(rayVsZones(rayonDeDroite(bones(m.model), crane(bones(m.model))), zonesDe(m.model))?.part, `${file}, ${nom}, vers le crâne`).toBe('tete')
    }
  }
  it('zonesFromSkeleton sansMainDroite : les tirs venus de la droite que la main posée arrêtait touchent la tête', () => {
    casTete(model => zonesFromSkeleton(model, { sansMainDroite: true }))
  })
  it('témoin : avec la main droite, ces tirs touchent la main (membre)', () => {
    expect(rouge(() => casTete(model => zonesFromSkeleton(model)))).toBe(true)
  })
  it('sansMainDroite ne retire que la capsule de la main droite (RightHand vers RightHandMiddle1)', () => {
    const m = models['gangster_man_02.glb']
    pose(m, 'Idle', 0.5)
    const b = bones(m.model)
    const cle = z => [z.a, z.b].map(p => p.toArray().map(v => v.toFixed(5)).join(',')).join(' ; ')
    const toutes = zonesFromSkeleton(m.model), sans = zonesFromSkeleton(m.model, { sansMainDroite: true })
    const main = cle({ a: W(b.RightHand), b: W(b.RightHandMiddle1) })
    expect(toutes.map(cle).filter(k => !sans.map(cle).includes(k))).toEqual([main])
    expect(sans).toHaveLength(toutes.length - 1)
  })

  // (4 bis) Le téléphone tenu : dans la main droite, à l'oreille, l'écran tourné vers la joue.
  function casTenu(A) {
    for (const file of FILES) for (const [clip, t, nom] of POSES) {
      const m = models[file]
      const os = A.osDuTelephone(m.model)
      const tel = A.creerTelephone()
      A.tenirTelephone(tel, os)
      pose(m, clip, t)
      A.poserTelephone(os, 1)
      m.model.updateMatrixWorld(true)
      const b = bones(m.model)
      const centre = W(tel)
      const ici = `${file}, ${nom}`
      expect(tel.parent, `${ici} : sous l'os RightHand`).toBe(b.RightHand)
      expect(centre.distanceTo(dansLaTete(b, OREILLE_DROITE)), `${ici} : à l'oreille droite`).toBeLessThanOrEqual(0.12)
      expect(m.model.worldToLocal(centre.clone()).x - m.model.worldToLocal(W(b.Head)).x, `${ici} : côté droit`).toBeLessThan(-0.03)
      const ecran = new THREE.Vector3(0, 0, 1).applyQuaternion(tel.getWorldQuaternion(new THREE.Quaternion()))
      expect(ecran.dot(crane(b).sub(centre).normalize()), `${ici} : l'écran vers la joue`).toBeGreaterThan(0.3)
      const taille = tel.getWorldScale(new THREE.Vector3())
      expect(taille.x, `${ici} : taille du monde compensée`).toBeCloseTo(1, 3)
      tel.removeFromParent()
    }
  }
  it('tenirTelephone : sous la main droite, à l\'oreille, l\'écran vers la joue, à sa taille', () => casTenu(TELEPHONE))
  it('témoin : le téléphone retourné, l\'écran vers l\'extérieur', () => {
    const tenu = 'makeBasis(doigts.clone().cross(paume), doigts, paume)'
    expect(rouge(() => casTenu(copie([tenu, 'makeBasis(paume.clone().cross(doigts), doigts, paume.clone().negate())'])))).toBe(true)
    casTenu(copie([tenu, tenu]))   // la copie neutre passe
  })
})

// ─── Le téléphone lui-même ──────────────────────────────────────────
describe('creerTelephone, allumerEcran : la coque, l\'écran, sa lueur', () => {
  const pieces = t => { const out = []; t.traverse(o => { if (o.isMesh) out.push(o) }); return out }

  it('un groupe de 5 × 11 × 1,2 cm : coque sombre, écran lumineux, halo additif ; ni lumière, ni texture, ni ombre', () => {
    const t = TELEPHONE.creerTelephone()
    expect(t.isGroup).toBe(true)
    const coque = t.userData.coque
    const taille = new THREE.Box3().setFromObject(coque).getSize(new THREE.Vector3())
    expect(taille.toArray().map(v => +v.toFixed(3))).toEqual([0.05, 0.11, 0.012])
    expect(coque.material.color.getHex()).toBe(0x0a0a0a)
    const { ecran, halo } = t.userData
    expect(ecran.material.type).toBe('MeshBasicMaterial')
    expect(ecran.position.z, 'l\'écran sur la face avant (+Z)').toBeGreaterThan(0.006)
    expect(halo.material.blending).toBe(THREE.AdditiveBlending)
    expect([halo.material.transparent, halo.material.depthWrite, halo.material.fog]).toEqual([true, false, false])
    expect(halo.material.side).toBe(THREE.FrontSide)
    const lumieres = [], textures = []
    t.traverse(o => { if (o.isLight) lumieres.push(o) })
    for (const p of pieces(t)) for (const k in p.material) if (p.material[k]?.isTexture) textures.push(k)
    expect([lumieres, textures]).toEqual([[], []])
    expect(pieces(t).filter(p => p.castShadow)).toEqual([])
  })

  it('le halo s\'éteint du centre vers le bord (couleurs aux sommets)', () => {
    const { halo } = TELEPHONE.creerTelephone().userData
    const pos = halo.geometry.attributes.position, col = halo.geometry.attributes.color
    let centre = null, bord = 0
    for (let i = 0; i < pos.count; i++) {
      const r = Math.hypot(pos.getX(i), pos.getY(i))
      if (r < 1e-6) centre = col.getX(i)
      if (r > 0.079) bord = Math.max(bord, col.getX(i), col.getY(i), col.getZ(i))
    }
    expect(centre).toBeGreaterThan(0.5)
    expect(bord).toBe(0)
    expect(new THREE.Box3().setFromBufferAttribute(pos).getSize(new THREE.Vector3()).x).toBeCloseTo(0.16, 3)
  })

  // Relecture de 3b.5 : sur le fond sombre, au-delà de la joue, le bord du disque se devinait en rond bleuté. L'écran
  // affiche en sRGB : une lueur additive faible en lumière linéaire y remonte beaucoup (0,04 donne déjà 0,22). Le bord
  // ne se voit plus quand la lueur perçue à 80 % du rayon tombe au dixième de celle du centre.
  it('le bord du halo ne se dessine pas sur le noir : à 80 % du rayon, la lueur perçue (sRGB) au dixième au plus de celle du centre', () => {
    const { halo } = TELEPHONE.creerTelephone().userData
    const pos = halo.geometry.attributes.position, col = halo.geometry.attributes.color
    const rayon = []   // [r relatif, intensité] le long de l'axe +X du disque
    for (let i = 0; i < pos.count; i++) {
      if (Math.abs(pos.getY(i)) < 1e-6 && pos.getX(i) >= 0) rayon.push([pos.getX(i) / TELEPHONE.HALO.rayonM, col.getX(i)])
    }
    rayon.sort((a, b) => a[0] - b[0])
    const a = rayon.findLast(([r]) => r <= 0.8), b = rayon.find(([r]) => r >= 0.8)
    const i08 = b[0] === a[0] ? a[1] : a[1] + (b[1] - a[1]) * (0.8 - a[0]) / (b[0] - a[0])
    const percue = i => new THREE.Color(i * halo.material.opacity, 0, 0).convertLinearToSRGB().r
    expect(percue(i08) / percue(rayon[0][1]), 'à 80 % du rayon').toBeLessThanOrEqual(0.1)
  })

  it('allumerEcran : écran et halo éteints, puis rallumés', () => {
    const t = TELEPHONE.creerTelephone()
    const { ecran, halo } = t.userData
    const allume = ecran.material.color.getHex()
    TELEPHONE.allumerEcran(t, false)
    expect(halo.visible).toBe(false)
    expect(ecran.material.color.getHex()).not.toBe(allume)
    expect(new THREE.Color(ecran.material.color).getHSL({}).l).toBeLessThan(0.1)
    TELEPHONE.allumerEcran(t, true)
    expect([halo.visible, ecran.material.color.getHex()]).toEqual([true, allume])
  })

  // La lueur se voit de partout : au rendu, le halo fait face à la caméra, avancé vers elle de quelques centimètres
  // depuis l'écran (sinon la joue, plus près de la caméra, le cacherait presque tout entier).
  function casHalo(A) {
    const t = A.creerTelephone()
    const scene = new THREE.Scene()
    scene.add(t)
    t.position.set(1, 1.6, 0); t.rotation.y = -Math.PI / 2
    scene.updateMatrixWorld(true)
    const { halo } = t.userData
    const ecran = new THREE.Vector3().setFromMatrixPosition(halo.matrixWorld)
    const camera = new THREE.PerspectiveCamera()
    camera.position.set(4, 3, 10); camera.lookAt(1, 1.6, 0); camera.updateMatrixWorld(true)
    halo.onBeforeRender(null, scene, camera, halo.geometry, halo.material, null)
    const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3()
    halo.matrixWorld.decompose(p, q, s)
    const versCamera = camera.position.clone().sub(ecran).normalize()
    expect(new THREE.Vector3(0, 0, 1).applyQuaternion(q).dot(versCamera), 'face à la caméra').toBeGreaterThan(0.999)
    expect(p.clone().sub(ecran).dot(versCamera), 'avancé vers la caméra').toBeCloseTo(A.HALO.avanceM, 6)
    expect(p.clone().sub(ecran).cross(versCamera).length(), 'sur la ligne de l\'écran à la caméra').toBeLessThan(1e-6)
    expect(s.x).toBeCloseTo(1, 6)
  }
  it('le halo, au rendu : face à la caméra, avancé vers elle', () => casHalo(TELEPHONE))
  it('témoin : le halo sans le recul vers la caméra', () => {
    expect(rouge(() => casHalo(copie(['p.addScaledVector(d, HALO.avanceM)', 'p.addScaledVector(d, 0)'])))).toBe(true)
    casHalo(copie(['p.addScaledVector(d, HALO.avanceM)', 'p.addScaledVector(d, HALO.avanceM)']))   // la copie neutre passe
  })
})
