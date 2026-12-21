import { describe, it, expect } from 'vitest'
import { MAIN_SRC, analyse, executer } from '../gfx/mainSource.js'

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

// L'appel de 90 s (tâche 3b.14) : l'échéance raccroche de la fenêtre appel (echeanceDeFenetre, menée par la boucle :
// avancerRegles) est signalée à la mission (signaler('raccroche') : la ligne d'Anton) et passée à raccrocherEtPartir(
// targets, currentAnchors.sorties.porte, FETE.departVitesse) (src/campaign/party.js) : le commanditaire raccroche et part
// vers la porte. Ce que cela fait est vérifié en l'exécutant (tests/m6.fete.test.js). Témoin : le main.js de 3b.13
// (5ee0206), vu rouge.
function defautsDeLAppel(source) {
  const a = analyse(source)
  const out = []
  if (a.imports.get('raccrocherEtPartir')?.from !== './campaign/party.js') out.push('raccrocherEtPartir n\'est pas importé de ./campaign/party.js')
  if (a.imports.get('FETE')?.from !== './shot/tuning.js') out.push('FETE n\'est pas importé de ./shot/tuning.js')
  const fn = a.fns.get('echeanceDeFenetre')
  if (!fn) return [...out, 'main.js : aucune fonction echeanceDeFenetre']
  const texte = a.source.slice(fn.start, fn.end)
  const branche = /if \(echeance\.evenement === 'raccroche'\) \{([\s\S]*?)\n {2}\}/.exec(texte)?.[1] ?? ''
  if (!branche) out.push('echeanceDeFenetre n\'a pas de branche pour l\'échéance raccroche')
  if (!/\bsignaler\('raccroche'\)/.test(branche)) out.push('l\'échéance raccroche n\'est pas signalée à la mission')
  if (!/\braccrocherEtPartir\(targets, currentAnchors\.sorties\.porte, FETE\.departVitesse\)/.test(branche)) {
    out.push('l\'échéance raccroche ne passe pas à raccrocherEtPartir(targets, currentAnchors.sorties.porte, FETE.departVitesse)')
  }
  if (!/\bechec\b[\s\S]*\bpenalite\b[\s\S]*\bevenement\b/.test(texte)) out.push('echeanceDeFenetre perd une sorte d\'échéance')
  return out
}

describe('main.js : l\'appel de 90 s de M6 (tâche 3b.14)', () => {
  it('l\'échéance raccroche signalée à la mission et passée à raccrocherEtPartir, vers la porte, à FETE.departVitesse', () => {
    expect(defautsDeLAppel(MAIN_SRC)).toEqual([])
  })
})

// La fête qu'on entend (tâche 3b.15) : la musique de la fête part avec la nappe (startMissionAmbience, option fete) à ses
// deux départs, le lancement (startLevel) et le retour de REVOIR LE BRIEFING (rebriefFromPause), tant que la fête n'a pas
// été coupée : fete: currentMission.musique === 'fete' && !feteCoupee. feteCoupee (variable du module, faux au
// lancement : startLevel la remet à faux) passe à vrai par couperLaFete(), qui appelle couperFete() (src/audio.js) :
// pour tout événement 'fuite' d'un PNJ (signalerEvenementsDesPnj, juste après la mise à jour des PNJ dans la boucle :
// quelle qu'en soit la cause, le cône, la réaction d'A8, un tir manqué) et à la mort de la cible (killTarget). Les autres
// événements des cibles vont à la mission (signaler), 'fuite' jamais (fuirVersLaSortie le signale déjà).
// Témoins : le main.js de 3b.14 (de2ff37), vu rouge ; puis, rejouée plus bas, la version qui ne coupe la fête que dans
// fleeNearby et la relance sans feteCoupee (une panique par la réaction d'A8 laisse la musique, et elle revient après
// REVOIR LE BRIEFING).
const FETE_ARG = "startMissionAmbience({ rain: !!currentMapInfo.rain, fete: currentMission.musique === 'fete' && !feteCoupee })"
function defautsDuSon(source) {
  const a = analyse(source)
  const texte = n => a.source.slice(n.start, n.end)
  const out = []
  if (a.imports.get('couperFete')?.from !== './audio.js') out.push('couperFete n\'est pas importé de ./audio.js')
  const decl = a.program.body.find(n => n.type === 'VariableDeclaration' && n.declarations.some(d => d.id.name === 'feteCoupee'))
  if (!decl || decl.kind !== 'let' || texte(decl.declarations.find(d => d.id.name === 'feteCoupee').init ?? decl) !== 'false') {
    out.push('feteCoupee n\'est pas une variable du module, fausse au départ (let feteCoupee = false)')
  }
  const corps = nom => (a.fns.get(nom) ? texte(a.fns.get(nom)) : '')
  const couper = corps('couperLaFete')
  if (!couper) out.push('main.js : aucune fonction couperLaFete')
  else if (!/\bfeteCoupee = true\b/.test(couper) || !/\bcouperFete\(\)/.test(couper)) out.push('couperLaFete ne pose pas feteCoupee et n\'appelle pas couperFete()')
  // Les départs de la nappe : tous avec la fête tant qu'elle n'est pas coupée, au lancement et au retour du briefing
  const appels = [...a.source.matchAll(/\bstartMissionAmbience\(/g)].length
  const bons = a.source.split(FETE_ARG).length - 1
  if (bons !== appels) out.push(`startMissionAmbience appelée ${appels} fois, ${bons} avec la fête non coupée`)
  for (const f of ['startLevel', 'rebriefFromPause']) if (!corps(f).includes(FETE_ARG)) out.push(`${f} ne lance pas la fête non coupée`)
  if (!/\bfeteCoupee = false\b/.test(corps('startLevel'))) out.push('startLevel ne remet pas feteCoupee à faux')
  // La panique, quelle qu'en soit la cause : les 'fuite' des PNJ ; la mort de la cible
  const ev = corps('signalerEvenementsDesPnj')
  if (!/if \(e === 'fuite'\) couperLaFete\(\)\s*else if \(npc\.isTarget\) signaler\(e\)/.test(ev)) {
    out.push('signalerEvenementsDesPnj ne coupe pas la fête à chaque \'fuite\' d\'un PNJ')
  }
  if (!/\bcouperLaFete\(\)/.test(corps('killTarget'))) out.push('killTarget ne coupe pas la fête')
  if (!/\bsignalerEvenementsDesPnj\(\)/.test(corps('loop'))) out.push('la boucle ne prend plus les événements des PNJ')
  return out
}

describe('main.js : la fête qu\'on entend, coupée par la panique (tâche 3b.15)', () => {
  it('la fête lancée tant qu\'elle n\'est pas coupée ; coupée à toute \'fuite\' d\'un PNJ et à la mort de la cible', () => {
    expect(defautsDuSon(MAIN_SRC)).toEqual([])
  })

  // signalerEvenementsDesPnj et couperLaFete exécutées telles quelles : une 'fuite' d'un invité ou de la cible coupe la
  // fête (une fois par appel de couperLaFete, feteCoupee vraie) et n'est jamais signalée ; 'decroche' d'une cible l'est.
  it('exécutée : chaque \'fuite\' coupe la fête, sans être signalée ; les autres événements des cibles vont à la mission', () => {
    const journal = []
    const pnj = (isTarget, evts) => ({ isTarget, prendreEvenements: () => evts.splice(0) })
    const npcs = [pnj(false, ['fuite']), pnj(true, ['decroche', 'fuite']), pnj(false, ['decroche'])]
    const s = executer(['signalerEvenementsDesPnj', 'couperLaFete'], {
      npcs, feteCoupee: false, signaler: e => journal.push(`signaler ${e}`), couperFete: () => journal.push('couperFete'),
    })
    s.fns.signalerEvenementsDesPnj()
    expect(journal).toEqual(['couperFete', 'signaler decroche', 'couperFete'])
    expect(s.etat().feteCoupee).toBe(true)
  })
})

describe('témoins rejoués de la fête qu\'on entend', () => {
  const muter = (src, avant, apres) => {
    const n = src.split(avant).length - 1
    if (n < 1) throw new Error(`main.js : « ${avant} » absent : témoin impossible`)
    return src.split(avant).join(apres)
  }
  it('la fête coupée dans fleeNearby seulement, relancée sans feteCoupee : rouge', () => {
    let src = muter(MAIN_SRC, "if (e === 'fuite') couperLaFete()\n    else if (npc.isTarget) signaler(e)", 'if (npc.isTarget) signaler(e)')
    src = muter(src, '  couperLaFete()   // la cible abattue : la fête s\'arrête\n', '')
    src = muter(src, 'function fleeNearby(pos, radius, { exclure = ciblesExclues(currentMission) } = {}) {\n',
      'function fleeNearby(pos, radius, { exclure = ciblesExclues(currentMission) } = {}) {\n  couperFete()\n')
    src = muter(src, " && !feteCoupee })", ' })')
    const d = defautsDuSon(src)
    expect(d).toContain('signalerEvenementsDesPnj ne coupe pas la fête à chaque \'fuite\' d\'un PNJ')
    expect(d).toContain('killTarget ne coupe pas la fête')
    expect(d).toContain('startLevel ne lance pas la fête non coupée')
    expect(d).toContain('rebriefFromPause ne lance pas la fête non coupée')
  })
})
