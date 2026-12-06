import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { portMaquette } from '../../scripts/port-maquette.mjs'
import { RACINE, lireModule, chainesDe, textesDuHtml, contenusCss } from './analyse-scenes.js'

// Tâche LINE (plan des cinématiques v2 ; décision de Rayan du 3 décembre 2026, conception LINE §3.4) : le jeu ne
// s'appelle plus SNIPER mais LINE. Aucune cinématique n'affiche plus SNIPER comme nom du jeu : ni les maquettes
// jouées, ni l'ancienne version longue du prologue (prologue.html), gardée comme référence et jamais convertie, ni donc
// les scènes générées depuis elles (tests/scripts/port-maquette.test.js garde qu'elles suivent leur maquette). Le
// métier, lui, reste (conception LINE §3.3) : « Alors trouvez-moi ce sniper. » (M6). La garde lit ce que le joueur voit
// de chaque maquette, comme G6 (texte et attributs du HTML de #st, chaînes du script, valeurs `content:`), à travers
// le convertisseur ; commentaires et titre de la page n'y sont pas.

const MQ = join(RACINE, 'docs/superpowers/maquettes/cinematiques')
const MAQUETTES = readdirSync(MQ).filter(f => f.endsWith('.html')).sort()

// Le métier de Viktor, dit dans une réplique : seul emploi permis, au texte près.
const METIER = { 'briefing-m6.html': ['« Alors trouvez-moi ce sniper. CE SOIR. »'] }

// Texte de chaque élément du HTML de #st, ses descendants compris : un mot tapé lettre par lettre (une lettre par
// span, comme le titre du prologue B) n'est entier dans aucun nœud texte.
function textesDesElements(html) {
  const doc = new DOMParser().parseFromString(`<!DOCTYPE html><html><body>${html}</body></html>`, 'text/html')
  doc.body.querySelectorAll('script, style, template').forEach(e => e.remove())
  return [...doc.body.querySelectorAll('*')].map(e => e.textContent.trim()).filter(Boolean)
}

function textesVus(fichier) {
  const html = readFileSync(join(MQ, fichier), 'utf8')
  const source = portMaquette(html, { name: fichier.replace(/\.html$/, '') })
  const module = lireModule(source, fichier + '.js')
  return [
    ...textesDuHtml(module.html).map(texte => ({ ou: 'html', texte })),
    ...textesDesElements(module.html).map(texte => ({ ou: 'html, texte d\'un élément', texte })),
    ...chainesDe(module.corps, source).map(s => ({ ou: `script, ligne ${s.ligne} du module`, texte: s.texte })),
    ...contenusCss(module.css).map(c => ({ ou: `content, ligne ${c.ligne} du CSS`, texte: c.texte })),
  ]
}

describe('LINE : le nom du jeu dans les cinématiques', () => {
  it('les maquettes sont toutes lues (dont prologue.html, la référence jamais convertie)', () => {
    expect(MAQUETTES).toContain('prologue.html')
    expect(MAQUETTES).toContain('prologue-b.html')
    expect(MAQUETTES.length).toBeGreaterThanOrEqual(10)
  })

  it.each(MAQUETTES)('%s : aucun SNIPER à l\'écran, sauf le métier de Viktor dans une réplique', fichier => {
    // témoin : les deux cartons-titres d'avant LINE (prologue.html et prologue-b.html, .t2 : SNIPER)
    const permis = METIER[fichier] || []
    const vus = textesVus(fichier).filter(t => /sniper/i.test(t.texte) && !permis.includes(t.texte))
    expect(vus).toEqual([])
  })

  it('le métier reste : « Alors trouvez-moi ce sniper. » est toujours dit en M6', () => {
    expect(textesVus('briefing-m6.html').map(t => t.texte)).toContain(METIER['briefing-m6.html'][0])
  })

  it.each(['prologue.html', 'prologue-b.html'])('%s : le carton-titre dit PROLOGUE, puis LINE', fichier => {
    const doc = new DOMParser().parseFromString(readFileSync(join(MQ, fichier), 'utf8'), 'text/html')
    expect(doc.querySelector('#st #title .t1')?.textContent).toBe('PROLOGUE')
    expect(doc.querySelector('#st #title .t2')?.textContent).toBe('LINE')
  })
})
