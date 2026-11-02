import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve, join } from 'node:path'

// Paquet Electron (spec du lot 5 §3.2 et §8 critère 13 ; plan, tâche E2), lu dans package.json : ce qu'electron-builder
// copie dans app.asar et ce qu'il construit. Le contenu réel du paquet (asar list, tailles, fumée sur win-unpacked) se
// vérifie au paquet construit : README des annexes, « Lot 5 : paquet Electron ».

const ROOT = resolve(__dirname, '..')
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
const build = pkg.build ?? {}

// Seule dépendance de production permise : ws, le relais embarqué du lot 6 (tâche R2), permise sans être exigée.
const PERMISES_EN_PRODUCTION = ['ws']

describe('paquet Electron (package.json)', () => {
  it('aucune dépendance de production hors ws : three est embarqué par Vite dans dist/, jamais copié dans app.asar', () => {
    const enTrop = Object.keys(pkg.dependencies ?? {}).filter(nom => !PERMISES_EN_PRODUCTION.includes(nom))
    expect(enTrop).toEqual([])
    // Vite en a toujours besoin pour construire dist/
    expect(pkg.devDependencies?.three).toBeDefined()
  })

  // electron-builder ajoute lui-même package.json et les node_modules de production (aucun, ws mis à part) : un motif de
  // build.files qui nomme node_modules, ou qui part d'un joker (« ** », « *.glb »), y ferait entrer three ou les sources
  // des modèles (modeles/sources, tâche G1 du lot 5). Chaque motif nomme donc son dossier ou son fichier de tête.
  it('build.files : chaque motif nomme son dossier ou son fichier de tête, jamais node_modules ni modeles', () => {
    const motifs = (build.files ?? []).map(m => (typeof m === 'string' ? m : m.from ?? ''))
    const positifs = motifs.filter(m => !m.startsWith('!'))
    expect(positifs.length).toBeGreaterThan(0)
    const tete = m => m.replace(/^\.\//, '').split('/')[0]
    const fautifs = positifs.filter(m => !tete(m) || /[*?{[]/.test(tete(m)) || ['node_modules', 'modeles'].includes(tete(m)) || /(^|\/)node_modules(\/|$)/.test(m))
    expect(fautifs).toEqual([])
    expect(positifs.map(tete)).toEqual(expect.arrayContaining(['dist', 'electron']))
  })

  it('tout le code reste dans app.asar : asar actif, rien de décompressé à côté (asarUnpack vide)', () => {
    expect(build.asar).not.toBe(false)
    expect([].concat(build.asarUnpack ?? [])).toEqual([])
  })

  // Décision 5 de la spec (T5 de decisions-rayan.md, recommandation c) : l'installeur pour jouer, le dossier portable
  // zippé pour tester et prêter ; aucun des deux n'est signé (payant).
  it('livrable Windows : installeur NSIS et dossier portable zippé, les deux', () => {
    const cibles = [].concat(build.win?.target ?? []).map(c => (typeof c === 'string' ? c : c.target))
    expect([...cibles].sort()).toEqual(['nsis', 'zip'])
  })

  // L'Electron empaqueté est celui de node_modules (42.5.0, celui de la fumée E1, vérifié à son installation par les
  // sommes de contrôle du paquet npm electron) : sans electronDist, electron-builder 26 repasse par @electron/get, qui
  // retélécharge SHASUMS256.txt à chaque construction pour contrôler le zip du cache, voire le zip (environ 148 Mo).
  it('l\'Electron du paquet est celui de node_modules : aucun téléchargement d\'Electron à la construction', () => {
    expect(build.electronDist).toBe('node_modules/electron/dist')
  })
})
