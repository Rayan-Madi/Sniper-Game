import { describe, it, expect } from 'vitest'
import { MAIN_SRC, analyse } from '../gfx/mainSource.js'

// Câblage de la fête à rôles fixes dans main.js (plan du sous-lot 3b, tâche 3b.12 ; src/campaign/party.js). Quand la
// mission a une fête (m.casting.fete : M6), mountLevel la tire par invitesDeLaFete (les places de la carte, le hasard du
// jeu, la fête et la cible de la mission, et la place imposée par la route de développement), pose la cible à sa place
// et crée un PNJ par invité, new NPC(optionsDInvite(…)), au lieu de la boucle des civils (les 23 invités la remplacent) ;
// sans fête, la boucle des civils comme avant. La place imposée est la variable de module placeCibleDev, que seul le bloc
// import.meta.env.DEV pose (la route ?placeCible=) : jamais en production. __mission().fete dit la fête montée
// (feteMontee : posée par mountLevel, remise à null par unmountLevel). Ce que fait la fête montée est vérifié en
// l'exécutant : tests/m6.fete.test.js.
//
// Témoin : le main.js de 3b.11 (c3e0fbb), vu rouge (aucune fête). Plus bas, trois mutations rejouées.

// Les nœuds de type `type` sous `racine`, dans l'ordre du source.
function noeuds(racine, type) {
  const out = []
  const walk = n => {
    if (Array.isArray(n)) return n.forEach(walk)
    if (!n || typeof n !== 'object') return
    if (n.type === type) out.push(n)
    for (const k in n) if (k !== 'parent') walk(n[k])
  }
  walk(racine)
  return out
}
const dans = (n, r) => n.start >= r.start && n.end <= r.end

// Ce qui ne va pas dans le câblage de la fête (vide : conforme).
function defauts(source) {
  const a = analyse(source)
  const texte = n => a.source.slice(n.start, n.end)
  const out = []
  const fn = a.fns.get('mountLevel')
  if (!fn) return ['main.js : aucune fonction mountLevel']

  // Les imports
  for (const f of ['invitesDeLaFete', 'optionsDInvite']) {
    if (a.imports.get(f)?.from !== './campaign/party.js') out.push(`${f} n'est pas importé de ./campaign/party.js`)
  }

  // La fête tirée par invitesDeLaFete, seulement quand la mission en a une
  const appels = noeuds(fn.body, 'CallExpression')
  const tirage = appels.find(c => texte(c.callee) === 'invitesDeLaFete')
  if (!tirage) out.push('mountLevel ne tire pas la fête (invitesDeLaFete)')
  else {
    if (texte(tirage.arguments[0] ?? tirage) !== 'lieux.places') out.push('la fête n\'est pas tirée sur les places de la carte (lieux.places)')
    const o = tirage.arguments[1]
    const champs = o?.type === 'ObjectExpression'
      ? Object.fromEntries(o.properties.filter(x => x.type === 'Property').map(x => [x.key.name, texte(x.value)])) : {}
    if (champs.random !== 'Math.random') out.push('la fête sans le hasard du jeu (random: Math.random)')
    if (champs.fete !== 'm.casting.fete') out.push('la fête sans celle de la mission (fete: m.casting.fete)')
    if (!/^m\.casting\.cibles\[0\]$|^c0$/.test(champs.cible ?? '')) out.push('la fête sans la cible de la mission (cible: m.casting.cibles[0])')
    if (champs.placeImposee !== 'placeCibleDev') out.push('la place imposée ne vient pas de placeCibleDev')
    const garde = [...noeuds(fn.body, 'ConditionalExpression'), ...noeuds(fn.body, 'IfStatement')]
      .find(n => /\bm\.casting\.fete\b/.test(texte(n.test)) && dans(tirage, n.consequent))
    if (!garde) out.push('la fête est tirée même sans m.casting.fete')
  }

  // Les invités au lieu de la boucle des civils : un if dont la branche crée les invités, l'autre les civils
  const ifs = noeuds(fn.body, 'IfStatement')
  const choix = ifs.find(n => n.alternate && /\bfete\b/.test(texte(n.test)) &&
    /new NPC\(optionsDInvite\(/.test(texte(n.consequent)) && /\boptionsDeCivil\(/.test(texte(n.alternate)))
  if (!choix) out.push('les invités ne remplacent pas la boucle des civils (if (fete) { …optionsDInvite… } else { …optionsDeCivil… })')
  const civils = appels.filter(c => texte(c.callee) === 'optionsDeCivil')
  if (choix && civils.some(c => !dans(c, choix.alternate))) out.push('des civils créés hors de la branche sans fête')
  const invites = appels.filter(c => texte(c.callee) === 'optionsDInvite')
  if (choix && invites.some(c => !dans(c, choix.consequent))) out.push('des invités créés hors de la branche de la fête')

  // placeCibleDev : déclarée au niveau du module, posée seulement dans le bloc import.meta.env.DEV, depuis ?placeCible=
  const decl = a.program.body.find(n => n.type === 'VariableDeclaration' && n.declarations.some(d => d.id.name === 'placeCibleDev'))
  if (!decl) out.push('placeCibleDev n\'est pas une variable du module')
  else if (decl.kind !== 'let' || texte(decl.declarations.find(d => d.id.name === 'placeCibleDev').init ?? decl) !== 'null') {
    out.push('placeCibleDev ne part pas de null (let placeCibleDev = null)')
  }
  const dev = a.program.body.find(n => n.type === 'IfStatement' && texte(n.test) === 'import.meta.env.DEV')
  const poses = noeuds(a.program, 'AssignmentExpression').filter(n => n.left.type === 'Identifier' && n.left.name === 'placeCibleDev')
  if (!poses.length) out.push('placeCibleDev n\'est jamais posée')
  if (poses.some(n => !dev || !dans(n, dev.consequent))) out.push('placeCibleDev posée hors du bloc import.meta.env.DEV')
  if (!dev || !/\bq\.get\('placeCible'\)/.test(texte(dev.consequent))) out.push('le bloc de développement ne lit pas ?placeCible=')

  // __mission().fete : la fête montée, posée par mountLevel, remise à null par unmountLevel
  const mission = dev && /window\.__mission = [\s\S]*?\n {2}\/\//.exec(texte(dev.consequent))?.[0]
  if (!mission || !/\bfete: feteMontee\b/.test(mission)) out.push('__mission() ne dit pas la fête montée (fete: feteMontee)')
  if (!/\bfeteMontee = \{/.test(texte(fn))) out.push('mountLevel ne pose pas feteMontee')
  const demonte = a.fns.get('unmountLevel')
  if (!demonte || !/\bfeteMontee = null\b/.test(texte(demonte))) out.push('unmountLevel ne remet pas feteMontee à null')
  return out
}

describe('main.js : la fête de M6 montée par mountLevel', () => {
  it('invitesDeLaFete et optionsDInvite au lieu de la boucle des civils, la place imposée par le seul bloc de développement', () => {
    expect(defauts(MAIN_SRC)).toEqual([])
  })
})

// ─── Témoins rejoués ─────────────────────────────────────────────────
// Trois mutations du main.js d'aujourd'hui, chacune vue rouge ; le témoin du main.js de 3b.11 (aucune fête : chaque
// point rouge) a été vu à l'écriture du test.
describe('témoins rejoués', () => {
  const muter = (avant, apres) => {
    const n = MAIN_SRC.split(avant).length - 1
    if (n !== 1) throw new Error(`main.js : « ${avant} » trouvé ${n} fois : témoin impossible`)
    return MAIN_SRC.replace(avant, () => apres)
  }
  it('la place imposée posée hors du bloc de développement : rouge', () => {
    const src = muter('let placeCibleDev = null', "let placeCibleDev = null\nplaceCibleDev = new URLSearchParams(location.search).get('placeCible')")
    expect(defauts(src)).toContain('placeCibleDev posée hors du bloc import.meta.env.DEV')
  })
  it('la fête tirée sans place imposée : rouge', () => {
    const src = muter('placeImposee: placeCibleDev', 'placeImposee: null')
    expect(defauts(src)).toContain('la place imposée ne vient pas de placeCibleDev')
  })
  it('__mission() sans la fête : rouge', () => {
    const src = muter('fete: feteMontee', 'feteMontee')
    expect(defauts(src)).toContain('__mission() ne dit pas la fête montée (fete: feteMontee)')
  })
})
