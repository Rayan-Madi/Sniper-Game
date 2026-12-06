import { describe, it, expect } from 'vitest'
import { MAIN_SRC, analyse } from '../gfx/mainSource.js'

// Câblage des apparitions dans mountLevel (plan du sous-lot 3b, tâche 3b.4 ; contrat livré à 3c et à 3d). Les options de
// chaque PNJ sortent de src/campaign/apparitions.js : mountLevel crée ses cibles, ses gardes et ses civils par
// new NPC(optionsDeCible(…)), new NPC(optionsDeGarde(…)), new NPC(optionsDeCivil(…)), compte ses gardes par
// nombreDeGardes, donne aux apparitions les obstacles de la carte (getObstacles(), src/maps/index.js) et le hasard du jeu
// (Math.random, à graine dans les captures et le memtest), et ne calcule plus rien en ligne : ni position
// (b.minX + Math.random() * …), ni tirage, ni hauteur d'assise posée après coup (npc.mesh.position.y = place.assise :
// l'option assise de NPC). Ce que font ces options est vérifié dans tests/campaign/apparitions.test.js, et le montage
// exécuté tel quel dans tests/campaign/main.casting.test.js et main.identification.test.js.
//
// Témoin : le main.js d'avant la tâche (4eb437f), vu rouge (aucun PNJ créé par les options d'apparitions.js, trois
// positions et deux tirages en ligne, la hauteur d'assise après coup, les gardes comptés par gardes.nombre). Plus bas,
// trois mutations du main.js d'aujourd'hui, rejouées.
//
// Tâche 3b.6 : les routines (src/campaign/routines.js). mountLevel crée la routine de chaque cible et de chaque garde qui
// en a une (creerRoutine, avec le hasard du jeu, le meneur parmi les cibles déjà posées et l'allure de son rôle) avant son
// PNJ, la passe à ses options (cinquième paramètre d'optionsDeCible et d'optionsDeGarde, qui le posent à son point de
// départ) et à l'option routine du NPC : new NPC({ ...optionsDeCible(…, routine), routine }), seule forme admise en plus
// des options seules. Hors de mountLevel : __placer suspend la routine du PNJ avant de le poser (sinon elle le
// reprendrait à l'image suivante), et la vitesse d'un PNJ que __aimAt mène (vitessePnj) est celle de sa routine quand il
// en a une. Témoin : le main.js de 3b.5 (7837f2b), vu rouge ; plus bas, sept mutations rejouées.
//
// Tâche 3b.12 : la fête de M6. Les invités sont créés par new NPC(optionsDInvite(…)), une quatrième forme d'options
// admise, importée de ./campaign/party.js (le câblage de la fête : tests/campaign/main.fete.test.js). Témoin : le
// main.js de 3b.11 (c3e0fbb), vu rouge (aucun PNJ créé par optionsDInvite, qui n'est pas importé).

// Tâche 3b.12 : les invités de la fête de M6, new NPC(optionsDInvite(…)), dont les options viennent de
// src/campaign/party.js (tests/campaign/main.fete.test.js) ; les autres, d'apparitions.js.
const OPTIONS = ['optionsDeCible', 'optionsDeGarde', 'optionsDeCivil', 'optionsDInvite']
const MODULE_DES_OPTIONS = f => (f === 'optionsDInvite' ? './campaign/party.js' : './campaign/apparitions.js')
// Les options qui reçoivent la routine du PNJ (tâche 3b.6), et l'allure de son rôle
const AVEC_ROUTINE = { optionsDeCible: 'm.allure.cibles', optionsDeGarde: 'm.allure.gardes' }

// Ce qui ne va pas dans le câblage de mountLevel (vide : conforme).
function defauts(source) {
  const a = analyse(source)
  const fn = a.fns.get('mountLevel')
  if (!fn) return ['main.js : aucune fonction mountLevel']
  const texte = n => a.source.slice(n.start, n.end)
  const corps = texte(fn)
  const out = []

  // Les PNJ créés dans mountLevel : chaque new NPC(…) reçoit, seules, les options d'une des trois fonctions
  const crees = []
  const walk = n => {
    if (Array.isArray(n)) return n.forEach(walk)
    if (!n || typeof n !== 'object') return
    if (n.type === 'NewExpression' && n.callee.type === 'Identifier' && n.callee.name === 'NPC') crees.push(n)
    for (const k in n) if (k !== 'parent') walk(n[k])
  }
  walk(fn.body)
  // Les options seules, ou (tâche 3b.6) { ...options(…), routine } : la routine passée en plus, rien d'autre
  const routines = []   // { f, appel } des PNJ créés avec leur routine
  const options = arg => {
    if (arg.type === 'CallExpression') return texte(arg.callee)
    if (arg.type !== 'ObjectExpression' || arg.properties.length !== 2) return null
    const [etale, prop] = arg.properties
    if (etale.type !== 'SpreadElement' || etale.argument.type !== 'CallExpression') return null
    if (prop.type !== 'Property' || !prop.shorthand || prop.key.name !== 'routine') return null
    const f = texte(etale.argument.callee)
    if (!Object.hasOwn(AVEC_ROUTINE, f)) return null
    routines.push({ f, appel: etale.argument })
    return f
  }
  const par = crees.map(n => (n.arguments.length === 1 ? options(n.arguments[0]) : null))
  for (const f of OPTIONS) if (!par.includes(f)) out.push(`aucun PNJ créé par ${f}`)
  crees.forEach((n, i) => { if (!OPTIONS.includes(par[i])) out.push(`un PNJ créé sans les options d'apparitions.js : ${texte(n).split('\n')[0]}`) })

  // Les gardes comptés par nombreDeGardes (casting.gardes entier)
  if (!/for \(let i = 0; i < nombreDeGardes\(\w+(?:\.\w+)*\); i\+\+\)/.test(corps)) out.push('les gardes ne sont pas comptés par nombreDeGardes')

  // Rien de calculé en ligne
  if (/\.min[XZ]\s*\+/.test(corps)) out.push('une position calculée en ligne (zone.minX + …)')
  if (/Math\.random\(\)/.test(corps)) out.push('un tirage en ligne (Math.random())')
  if (/\.position\.y\s*=/.test(corps)) out.push('une hauteur posée après coup (mesh.position.y = …)')

  // Ce que reçoivent les apparitions : les obstacles de la carte, le hasard du jeu
  if (!/\bobstacles:\s*getObstacles\(\)/.test(corps)) out.push('les apparitions ne reçoivent pas les obstacles de la carte (getObstacles())')
  if (!/\brandom:\s*Math\.random\b/.test(corps)) out.push('les apparitions ne reçoivent pas le hasard du jeu (Math.random)')

  // Les imports
  for (const f of [...OPTIONS, 'nombreDeGardes']) {
    if (a.imports.get(f)?.from !== MODULE_DES_OPTIONS(f)) out.push(`${f} n'est pas importé de ${MODULE_DES_OPTIONS(f)}`)
  }
  if (a.imports.get('getObstacles')?.from !== './maps/index.js') out.push('getObstacles n\'est pas importé de ./maps/index.js')

  // Les routines (tâche 3b.6) : chaque cible et chaque garde créé avec sa routine, passée aussi à ses options
  for (const f of Object.keys(AVEC_ROUTINE)) {
    const r = routines.find(x => x.f === f)
    if (!r) { out.push(`${f} : le PNJ ne reçoit pas sa routine (new NPC({ ...${f}(…, routine), routine }))`); continue }
    const dernier = r.appel.arguments[4]
    if (r.appel.arguments.length !== 5 || dernier.type !== 'Identifier' || dernier.name !== 'routine') {
      out.push(`${f} : la routine n'est pas passée à ses options (cinquième paramètre)`)
    }
  }
  // creerRoutine : une fois pour les cibles, une fois pour les gardes, avec le hasard du jeu, le meneur parmi les cibles
  // posées et l'allure du rôle
  const creations = []
  walkCalls(fn.body, n => { if (texte(n.callee) === 'creerRoutine') creations.push(n) })
  const champs = n => {
    const o = n.arguments[2]
    return o?.type === 'ObjectExpression'
      ? Object.fromEntries(o.properties.filter(x => x.type === 'Property').map(x => [x.key.name, texte(x.value)])) : {}
  }
  for (const [f, allure] of Object.entries(AVEC_ROUTINE)) {
    const n = creations.find(x => champs(x).vitesseMS === allure)
    const qui = f === 'optionsDeCible' ? 'des cibles' : 'des gardes'
    if (!n) { out.push(`aucune routine ${qui} créée par creerRoutine (vitesseMS: ${allure})`); continue }
    const c = champs(n)
    if (c.random !== 'Math.random') out.push(`la routine ${qui} sans le hasard du jeu (random: Math.random)`)
    if (!/\btargets\[/.test(c.meneur ?? '')) out.push(`la routine ${qui} sans son meneur parmi les cibles (meneur: targets[…])`)
    if (texte(n.arguments[1] ?? n) !== 'lieux') out.push(`la routine ${qui} sans les lieux de la mission`)
  }
  if (a.imports.get('creerRoutine')?.from !== './campaign/routines.js') out.push('creerRoutine n\'est pas importé de ./campaign/routines.js')

  // __placer suspend la routine avant de poser le PNJ ; vitessePnj lit la vitesse de la routine
  const placer = /window\.__placer = [\s\S]*?\n  \}\n/.exec(a.source)?.[0] ?? ''
  const suspend = placer.indexOf('npc.suspendreRoutine()'), pose = placer.indexOf('npc.mesh.position.set(')
  if (suspend < 0 || pose < 0 || suspend > pose) out.push('__placer ne suspend pas la routine avant de poser le PNJ')
  // (son corps entier, jusqu'à la déclaration qui le suit : depuis la tâche 3b.10, il mène aussi la fuite vers un point)
  const vitesse = /const vitessePnj = [\s\S]*?\n {2}const role =/.exec(a.source)?.[0] ?? ''
  if (!vitesse.includes('npc.routine ? npc.vitesseRoutine : npc.speed')) out.push('vitessePnj ne lit pas la vitesse de la routine')
  return out
}

// Les appels faits dans un nœud, fonctions imbriquées comprises.
function walkCalls(n, f) {
  if (Array.isArray(n)) return n.forEach(x => walkCalls(x, f))
  if (!n || typeof n !== 'object') return
  if (n.type === 'CallExpression') f(n)
  for (const k in n) if (k !== 'parent') walkCalls(n[k], f)
}

describe('mountLevel crée ses PNJ par les options d\'apparitions.js', () => {
  it('cibles, gardes et civils par optionsDeCible, optionsDeGarde, optionsDeCivil ; gardes comptés par nombreDeGardes ; rien en ligne', () => {
    expect(defauts(MAIN_SRC)).toEqual([])
  })
})

// Témoins rejoués : chaque mutation du main.js d'aujourd'hui est relevée.
describe('témoins rejoués', () => {
  const remplace = (avant, apres) => {
    expect(MAIN_SRC.split(avant), `« ${avant} » absent de main.js, ou plusieurs fois : témoin impossible`).toHaveLength(2)
    return MAIN_SRC.replace(avant, () => apres)
  }

  it('les gardes comptés par gardes.nombre', () => {
    expect(defauts(remplace('i < nombreDeGardes(gardes)', 'i < gardes.nombre'))).toEqual(['les gardes ne sont pas comptés par nombreDeGardes'])
  })

  it('un civil posé en ligne par-dessus ses options', () => {
    const d = defauts(remplace('new NPC(optionsDeCivil(m, i, lieux, commun))',
      'new NPC({ ...optionsDeCivil(m, i, lieux, commun), x: lieux.zone.minX + Math.random() * 2 })'))
    expect(d).toEqual(['aucun PNJ créé par optionsDeCivil',
      'un PNJ créé sans les options d\'apparitions.js : new NPC({ ...optionsDeCivil(m, i, lieux, commun), x: lieux.zone.minX + Math.random() * 2 })',
      'une position calculée en ligne (zone.minX + …)', 'un tirage en ligne (Math.random())'])
  })

  // Tâche 3b.6
  const CIBLE = 'new NPC({ ...optionsDeCible(c, i, lieux, commun, routine), routine })'
  it('la routine des cibles pas passée au PNJ', () => {
    expect(defauts(remplace(CIBLE, 'new NPC(optionsDeCible(c, i, lieux, commun, routine))')))
      .toEqual(['optionsDeCible : le PNJ ne reçoit pas sa routine (new NPC({ ...optionsDeCible(…, routine), routine }))'])
  })
  it('la routine des gardes pas passée à leurs options', () => {
    expect(defauts(remplace('optionsDeGarde(gardes, i, lieux, commun, routine)', 'optionsDeGarde(gardes, i, lieux, commun)')))
      .toEqual(['optionsDeGarde : la routine n\'est pas passée à ses options (cinquième paramètre)'])
  })
  it('une option de plus à côté de la routine', () => {
    const autre = 'new NPC({ ...optionsDeCible(c, i, lieux, commun, routine), routine, casting: null })'
    expect(defauts(remplace(CIBLE, autre))).toEqual(['aucun PNJ créé par optionsDeCible',
      `un PNJ créé sans les options d'apparitions.js : ${autre}`,
      'optionsDeCible : le PNJ ne reçoit pas sa routine (new NPC({ ...optionsDeCible(…, routine), routine }))'])
  })
  it('la routine des gardes à l\'allure des cibles', () => {
    expect(defauts(remplace('vitesseMS: m.allure.gardes', 'vitesseMS: m.allure.cibles')))
      .toEqual(['aucune routine des gardes créée par creerRoutine (vitesseMS: m.allure.gardes)'])
  })
  it('la routine des gardes sans le hasard du jeu', () => {
    expect(defauts(remplace('random: Math.random, meneur: entree', 'random: () => 0.5, meneur: entree')))
      .toEqual(['la routine des gardes sans le hasard du jeu (random: Math.random)'])
  })
  it('__placer sans suspendre la routine', () => {
    expect(defauts(remplace('    npc.suspendreRoutine()\n', ''))).toEqual(['__placer ne suspend pas la routine avant de poser le PNJ'])
  })
  it('vitessePnj sans la vitesse de la routine', () => {
    expect(defauts(remplace('npc.routine ? npc.vitesseRoutine : npc.speed', 'npc.speed')))
      .toEqual(['vitessePnj ne lit pas la vitesse de la routine'])
  })

  it('la hauteur d\'assise posée après coup, et les apparitions sans les obstacles de la carte', () => {
    const d = defauts(remplace('npc.cibleId = i', 'npc.cibleId = i\n    npc.mesh.position.y = 0.2')
      .replace('obstacles: getObstacles()', 'obstacles: []'))
    expect(d).toEqual(['une hauteur posée après coup (mesh.position.y = …)',
      'les apparitions ne reçoivent pas les obstacles de la carte (getObstacles())'])
  })
})
