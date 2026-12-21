import { describe, it, expect } from 'vitest'
import { resolve } from 'node:path'
import { MAIN_SRC, analyse, callsIn, callsInNode, readSource } from '../gfx/mainSource.js'

// Câblage de l'occlusion dans main.js (spec du lot 2, §3.3 et §3.4 ; plan, tâche T5). Les pièces ont leurs tests
// (occlusion, maps.solid, impacts, trail) ; main.js ne s'importe pas sous jsdom, cette garde lit son source :
// - ce que la balle touche : les zones des PNJ (npcHit), le décor solide de la carte (solidMeshes), les jeeps du
//   convoi et le cadenas du port (solidHit), le premier sur le rayon (resolveImpact), au coup comme à la résolution ;
//   plus de plan du sol ni de point à 40 m (missImpact) ;
// - le sillage finit au point d'impact du coup, et la résolution le recale si elle trouve autre chose ;
// - un impact sur le décor laisse une marque orientée et une gerbe de sa matière, et les PNJ proches réagissent comme
//   à un tir manqué ;
// - développement : ?solides=1 teinte les solides ; __placer pose un PNJ, debout ou accroupi (parcours réel de
//   verif-mission.mjs) ; __mission() dit ce que la dernière balle a touché.
// Depuis la tâche A4 du lot 3 (spec du lot 3, §2 c), la balle vole sur une trajectoire en segments : la recherche se
// fait segment par segment, à chaque image (toucherSegment, qui passe la mission à impactSurSegment de
// src/shot/occlusion.js : npcHit, solidHit, resolveImpact), et le sillage part sur la trajectoire jusqu'à l'impact
// prévu, recalé à l'arrivée sur l'instant de l'impact.
//
// Témoins : au commit ac004b6, aucune de ces gardes ne tient (vu rouge avant le branchement). Les sept gardes réécrites
// à la tâche A4 rougissent sur le main.js d'avant elle (97336ed : firstHit sur le rayon du coup, sillage vers le point
// d'impact du coup ; vu rouge).

const OCCLUSION_SRC = readSource(resolve(__dirname, '../../src/shot/occlusion.js'))
const a = analyse(MAIN_SRC)
const texte = n => a.source.slice(n.start, n.end)
const appels = nom => (callsIn(a, nom) || []).map(c => c.callee)
const texteAppel = (nom, callee) => {
  const c = (callsIn(a, nom) || []).find(x => x.callee === callee)
  return c ? a.source.slice(c.start, c.end) : null
}
const texteFn = nom => (a.fns.get(nom) ? texte(a.fns.get(nom)) : '')
// Bloc de développement : if (import.meta.env.DEV) { … } au niveau du module.
const dev = a.program.body.find(n => n.type === 'IfStatement' && texte(n.test) === 'import.meta.env.DEV')
const texteDev = dev ? texte(dev) : ''

describe('ce que la balle touche', () => {
  it('impactSurSegment vient de src/shot/occlusion.js (solidHit puis resolveImpact sur le segment), solidMeshes de src/maps/', () => {
    expect(a.imports.get('impactSurSegment')?.from).toBe('./shot/occlusion.js')
    expect(OCCLUSION_SRC).toMatch(/export function impactSurSegment\([\s\S]*?solidHit\([\s\S]*?resolveImpact\(/)
    expect(a.imports.get('solidMeshes')?.from).toBe('./maps/index.js')
  })

  it('toucherSegment cherche les PNJ, le décor et les vitres sur le segment ; impactSurSegment garde le premier', () => {
    expect(appels('toucherSegment')).toContain('impactSurSegment')
    const t = texteAppel('toucherSegment', 'impactSurSegment')
    for (const champ of [/\.\.\.seg\b/, /\bnpcs\b/, /objets\s*:/, /boites\s*:/, /vitres\s*:/]) expect(t).toMatch(champ)
  })

  it('le décor de la mission : la carte, les jeeps du convoi et la boîte du cadenas', () => {
    const t = texteAppel('toucherSegment', 'impactSurSegment')
    expect(t).toBeTruthy()
    // Directement ou par une fonction de main.js : on suit les appels de premier niveau dans l'appel d'impactSurSegment
    const suivi = [t, ...[...t.matchAll(/\b(\w+)\(/g)].map(m => m[1]).filter(n => n !== 'impactSurSegment').map(texteDeclare)].join('\n')
    expect(suivi).toMatch(/solidMeshes\(\)/)
    expect(suivi).toMatch(/convoyCar[\s\S]*vehicles/)
    expect(suivi).toMatch(/moralLockBox/)
    expect(suivi).toMatch(/cadenas:\s*true/)
  })

  it('plus de plan du sol ni de point à 40 m : missImpact n\'est plus ni importé ni appelé', () => {
    expect(a.imports.has('missImpact')).toBe(false)
    expect(MAIN_SRC).not.toMatch(/\bmissImpact\s*\(/)
  })

  it('chaque image, la balle cherche son segment par toucherSegment (la pose et les jeeps du moment), puis arrive', () => {
    expect(texteAppel('loop', 'avancerBalle')).toMatch(/\btoucherSegment\b/)
    expect(appels('loop')).toContain('resolveBullet')
  })
})

// Texte de la déclaration de premier niveau d'un nom de main.js (fonction ou constante), vide sinon.
function texteDeclare(nom) {
  if (a.fns.has(nom)) return texte(a.fns.get(nom))
  for (const n of a.program.body) {
    if (n.type !== 'VariableDeclaration') continue
    for (const d of n.declarations) if (d.id.name === nom) return texte(d)
  }
  return ''
}

describe('sillage', () => {
  it('le coup lance le sillage sur la trajectoire, jusqu\'à l\'impact prévu (le monde au coup), et la balle le garde', () => {
    expect(texteFn('shoot')).toMatch(/balle\.sillage\s*=\s*spawnTrail\(/)
    expect(texteAppel('shoot', 'spawnTrail')).toMatch(/balle\.traj\b[\s\S]*predireImpact\(balle,\s*toucherSegment\)/)
  })

  it('l\'arrivée recale le bout du sillage sur l\'instant de l\'impact', () => {
    expect(a.imports.get('retargetTrail')?.from).toBe('./effects.js')
    expect(appels('resolveBullet')).toContain('retargetTrail')
    expect(texteAppel('resolveBullet', 'retargetTrail')).toMatch(/\.sillage,\s*arrivee\.t\s*-\s*\w+\.tTir\)$/)
  })

  it('chaque mission repart sans balle en vol, ni son sillage', () => {
    expect(texteFn('startLevel')).toMatch(/\bballe\s*=\s*null\b/)
  })
})

describe('impact sur le décor', () => {
  it('une gerbe de sa matière et une marque orientée par la normale', () => {
    expect(a.imports.get('spawnSpray')?.from).toBe('./effects.js')
    expect(texteAppel('resolveBullet', 'spawnSpray')).toMatch(/\.normal\b[\s\S]*\.surface\b/)
    expect(texteAppel('resolveBullet', 'spawnBulletHole')).toMatch(/\.normal\b/)
  })

  // Depuis la tâche 3b.10 du lot 3, la fuite et la réaction passent par reactionsAuTirManque (src/campaign/panique.js :
  // fuirAutour à 20 m, reagirAutour à 28 m, sans les cibles d'une mission à issues)
  it('les PNJ proches réagissent comme à un tir manqué (fuite, réaction, gardes), au point d\'impact', () => {
    const c = appels('resolveBullet')
    for (const f of ['reactionsAuTirManque', 'checkGuardAlert']) expect(c, f).toContain(f)
  })

  // Relecture de T5 : une balle partie au loin (point à 1 km) ne fait fuir personne, le fil disait pourtant « cibles en
  // fuite ». Témoin : au commit bd5f820, le texte est écrit en dur dans resolveBullet et fleeNearby ne rend rien (vu
  // rouge).
  it('le fil d\'un tir manqué ne parle de fuite que si des PNJ fuient (missFeed, du nombre rendu par fleeNearby)', () => {
    expect(a.imports.get('missFeed')?.from).toBe('./shot/score.js')
    expect(texteFn('fleeNearby')).toMatch(/\breturn\s+\w+/)
    const rb = texteFn('resolveBullet')
    const fuyards = rb.match(/(\w+)\s*=[^\n;]*\breactionsAuTirManque\(/)?.[1]
    expect(fuyards, 'le nombre de fuyards, rendu par reactionsAuTirManque').toBeTruthy()
    const fils = (callsIn(a, 'resolveBullet') || []).filter(c => c.callee === 'addKillFeed').map(c => a.source.slice(c.start, c.end))
    expect(fils.some(t => new RegExp(`missFeed\\(\\s*${fuyards}\\s*\\)`).test(t)), fils.join('\n')).toBe(true)
    expect(MAIN_SRC).not.toMatch(/cibles en fuite/)
  })

  it('une marque sur une jeep la suit (rattachée à la jeep touchée)', () => {
    const t = texteAppel('resolveBullet', 'spawnBulletHole')
    expect(t.split(',').length, 'spawnBulletHole(point, normale, support)').toBeGreaterThanOrEqual(3)
  })

  it('la poussière à plat des tirs manqués (spawnDust) a disparu', () => {
    expect(a.imports.has('spawnDust')).toBe(false)
  })
})

describe('développement', () => {
  it('?solides=1 teinte les solides (setSolidTint, src/maps/)', () => {
    expect(a.imports.get('setSolidTint')?.from).toBe('./maps/index.js')
    expect(texteDev).toMatch(/q\.has\('solides'\)[\s\S]{0,80}setSolidTint\(true\)/)
  })

  it('__placer pose un PNJ et le fige ; __mission() dit ce que la dernière balle a touché', () => {
    expect(texteDev).toMatch(/window\.__placer\s*=/)
    expect(texteDev).toMatch(/dernierImpact/)
    const calls = callsInNode(a, dev).map(c => c.callee)
    expect(calls).toContain('npc.mesh.position.set')
  })

  // Relecture de T8 (scripts/verif-mission.mjs) : la cible de M2 accroupie du scénario tete, la culasse mesurée à
  // l'horloge de la mission (scénario culasse). Témoin vu rouge sur le main.js d'avant (__placer sans état, __aimAt
  // qui rend true, __aim() sans horloge).
  it('__placer peut accroupir un PNJ, __aimAt rend le point visé, __aim() lit l\'horloge de la mission', () => {
    expect(texteDev).toMatch(/window\.__placer\s*=\s*\([^)]*etat\s*=\s*STATES\.IDLE\)/)
    expect(texteDev).toMatch(/\[STATES\.IDLE,\s*STATES\.REACT\]\.includes\(etat\)/)
    expect(texteDev).toMatch(/npc\.lockState\s*=\s*etat;\s*npc\.state\s*=\s*etat/)
    expect(texteDev).toMatch(/window\.__aimAt\s*=[\s\S]{0,900}return p\.toArray\(\)/)
    expect(texteDev).toMatch(/window\.__aim\s*=[\s\S]{0,400}horloge:\s*missionClock/)
  })
})
