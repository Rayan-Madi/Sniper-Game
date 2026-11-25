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

const OPTIONS = ['optionsDeCible', 'optionsDeGarde', 'optionsDeCivil']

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
  const par = crees.map(n => (n.arguments.length === 1 && n.arguments[0].type === 'CallExpression' ? texte(n.arguments[0].callee) : null))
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
    if (a.imports.get(f)?.from !== './campaign/apparitions.js') out.push(`${f} n'est pas importé de ./campaign/apparitions.js`)
  }
  if (a.imports.get('getObstacles')?.from !== './maps/index.js') out.push('getObstacles n\'est pas importé de ./maps/index.js')
  return out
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

  it('la hauteur d\'assise posée après coup, et les apparitions sans les obstacles de la carte', () => {
    const d = defauts(remplace('npc.cibleId = i', 'npc.cibleId = i\n    npc.mesh.position.y = 0.2')
      .replace('obstacles: getObstacles()', 'obstacles: []'))
    expect(d).toEqual(['une hauteur posée après coup (mesh.position.y = …)',
      'les apparitions ne reçoivent pas les obstacles de la carte (getObstacles())'])
  })
})
