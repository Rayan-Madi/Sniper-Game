// @vitest-environment node
// Réglages de build de vite.config.js (tâche J1 du lot 5, spec docs/superpowers/specs/2026-10-28-lot5-poids-design.md
// §3.6, ligne 3, et §8, critère 2) : pas de polyfill de préchargement des modules (Electron et les navigateurs visés
// savent précharger, −0,9 kB au démarrage) ; avertissement de taille des morceaux au plafond du démarrage, 700 kB.
// Le vrai fichier de configuration du dépôt, sur un projet factice construit par le vrai Vite (build de production,
// sortie dans un dossier temporaire supprimé ensuite) : on lit ce que le build fait, pas les clés de la configuration.
import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, realpathSync } from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { tmpdir } from 'node:os'

const CONFIG = resolve(__dirname, '..', 'vite.config.js')
const dossiers = []
afterAll(() => { for (const d of dossiers) rmSync(d, { recursive: true, force: true }) })

// Projet factice : une page à un script module, une entrée qui charge un morceau à la demande, et un morceau de
// `octets` caractères ASCII (sa taille minifiée, à quelques octets près : une chaîne n'est pas compressée).
function projet(octets) {
  const racine = realpathSync(mkdtempSync(join(tmpdir(), 'vite-config-')))
  dossiers.push(racine)
  const ecrire = (chemin, texte) => { mkdirSync(dirname(join(racine, chemin)), { recursive: true }); writeFileSync(join(racine, chemin), texte) }
  ecrire('index.html', '<!doctype html><meta charset="utf-8"><title>t</title><script type="module" src="./src/main.js"></script>\n')
  ecrire('src/main.js', "console.log('entrée')\nimport('./gros.js').then(m => console.log(m.gros.length))\n")
  let texte = ''
  for (let i = 0; texte.length < octets; i++) texte += (i * 2654435761 >>> 0).toString(36)
  ecrire('src/gros.js', `export const gros = '${texte.slice(0, octets)}'\n`)
  return racine
}

// Build de production avec la configuration du dépôt ; avertissements de Vite (et de Rolldown) relevés.
async function construire(racine) {
  const { build, createLogger } = await import('vite')
  const avertissements = []
  const journal = createLogger('warn', { allowClearScreen: false })
  journal.warn = msg => avertissements.push(String(msg))
  journal.warnOnce = msg => avertissements.push(String(msg))
  const avant = process.env.NODE_ENV
  process.env.NODE_ENV = 'production'
  let sortie
  try {
    sortie = await build({ root: racine, configFile: CONFIG, mode: 'production', logLevel: 'warn', customLogger: journal,
      build: { outDir: join(racine, 'dist'), emptyOutDir: true } })
  } finally {
    if (avant === undefined) delete process.env.NODE_ENV
    else process.env.NODE_ENV = avant
  }
  const morceaux = (Array.isArray(sortie) ? sortie : [sortie]).flatMap(r => r.output).filter(o => o.type === 'chunk')
  return { morceaux, avertissements }
}
const tropGros = avertissements => avertissements.filter(a => /larger than|chunkSizeWarningLimit/i.test(a))

describe('vite.config.js : build de production', () => {
  let petit, moyen, gros
  beforeAll(async () => {
    petit = await construire(projet(1000))
    moyen = await construire(projet(600000))
    gros = await construire(projet(760000))
  }, 180000)

  it("pas de polyfill de préchargement des modules dans l'entrée (build.modulePreload.polyfill: false)", () => {
    const entree = petit.morceaux.find(m => m.isEntry)
    expect(entree.moduleIds.filter(id => /modulepreload-polyfill/.test(id))).toEqual([])
    expect(entree.code).not.toMatch(/MutationObserver/)   // le polyfill observe les <link rel="modulepreload"> ajoutés
  })

  it('le morceau à la demande est bien construit (le projet factice sert les deux tests suivants)', () => {
    const tailles = m => m.morceaux.filter(c => !c.isEntry).map(c => Buffer.byteLength(c.code))
    expect(tailles(moyen)).toEqual([expect.any(Number)])
    expect(tailles(moyen)[0]).toBeGreaterThan(590000)
    expect(tailles(moyen)[0]).toBeLessThan(620000)
    expect(tailles(gros)[0]).toBeGreaterThan(750000)
  })

  it('un morceau de 600 kB ne fait pas avertir (plafond à 700 kB, celui du démarrage ; 500 kB par défaut)', () => {
    expect(tropGros(moyen.avertissements)).toEqual([])
  })

  it('un morceau de 760 kB fait avertir', () => {
    expect(tropGros(gros.avertissements)).not.toEqual([])
  })
})
