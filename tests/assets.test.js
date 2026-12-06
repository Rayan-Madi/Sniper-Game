import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { createHash } from 'node:crypto'

// Le build Electron ouvre dist/index.html en file:// : un chemin absolu
// « /models/x.glb » y devient file:///C:/models/x.glb, introuvable.
// Tout ce qui part de public/ doit donc être chargé en chemin relatif
// (import.meta.env.BASE_URL), et public/ ne doit livrer que ce qui sert.

const ROOT = resolve(__dirname, '..')
const SRC = join(ROOT, 'src')
const MODELS_DIR = join(ROOT, 'public', 'models')

const jsFiles = readdirSync(SRC, { recursive: true })
  .filter(f => f.endsWith('.js'))
  .map(f => join(SRC, f))

describe('assets livrés avec le jeu', () => {
  it('aucun chemin absolu vers public/ dans src/ (cassé sous file://)', () => {
    const found = []
    for (const file of jsFiles) {
      readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
        if (/['"`]\/(models|briefing)\//.test(line)) found.push(`${file.slice(ROOT.length + 1)}:${i + 1}`)
      })
    }
    expect(found).toEqual([])
  })

  // Depuis la tâche G2 du lot 5 : public/models/ reçoit les sorties du pipeline (scripts/modeles.mjs), les sept modèles
  // et animations/clips_mixamo.glb, tous cités par src/characters.js sous la forme MODEL_DIR + '<chemin>' ; les sources
  // sont dans modeles/sources/, hors de public/ (Vite ne copie que public/ dans dist/) : elles ne sont jamais livrées.
  const glbDe = dossier => readdirSync(dossier, { recursive: true }).map(f => f.replace(/\\/g, '/')).filter(f => f.endsWith('.glb'))

  it('chaque fichier .glb de public/models/ (animations/ compris) est cité par src/characters.js', () => {
    const characters = readFileSync(join(SRC, 'characters.js'), 'utf8')
    const fichiers = glbDe(MODELS_DIR)
    expect(fichiers).toContain('animations/clips_mixamo.glb')
    expect(fichiers.filter(f => !characters.includes(`MODEL_DIR + '${f}'`))).toEqual([])
  })

  it('chaque .glb cité par src/characters.js est un MODEL_DIR + \'<chemin>\' qui existe dans public/models/ (aucun ailleurs)', () => {
    const characters = readFileSync(join(SRC, 'characters.js'), 'utf8')
    const cites = [...characters.matchAll(/['"`]([^'"`\s]*\.glb)['"`]/g)].map(m => ({ chemin: m[1], index: m.index }))
    const present = new Set(glbDe(MODELS_DIR))
    expect(cites.length).toBeGreaterThan(0)
    expect(cites.filter(c => !characters.slice(0, c.index).endsWith('MODEL_DIR + ')).map(c => c.chemin)).toEqual([])
    expect(cites.map(c => c.chemin).filter(f => !present.has(f))).toEqual([])
  })

  it('les sources des modèles (modeles/sources/) ne sont pas livrées : hors de public/, aucune copie dans public/', () => {
    const SOURCES = join(ROOT, 'modeles', 'sources')
    const empreinte = f => createHash('sha256').update(readFileSync(f)).digest('hex')
    const sources = new Set(glbDe(SOURCES).map(f => empreinte(join(SOURCES, f))))
    expect(sources.size).toBe(7)
    const livres = readdirSync(join(ROOT, 'public'), { recursive: true, withFileTypes: true }).filter(d => d.isFile())
    expect(livres.filter(d => sources.has(empreinte(join(d.parentPath, d.name)))).map(d => d.name)).toEqual([])
  })

  it('public/ ne livre aucune page qui charge du code depuis internet', () => {
    const pages = readdirSync(join(ROOT, 'public'), { recursive: true }).filter(f => f.endsWith('.html'))
    const online = pages.filter(f => /https?:\/\//.test(readFileSync(join(ROOT, 'public', f), 'utf8')))
    expect(online).toEqual([])
  })
})
