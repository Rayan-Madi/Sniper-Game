import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { JSDOM } from 'jsdom'

// Le jeu s'appelle LINE depuis le 26 nov. 2026 (conception docs/superpowers/specs/2026-11-26-line-design.md, décision
// D3) : tout ce qui se voit dit LINE (capitales dans les titres, « Line » dans le texte courant). Les noms techniques
// restent : dossiers, clés de sauvegarde, rôle « sniper » et mode « SNIPER VS CONTRE-TUEUR » du PvP.
const ROOT = resolve(__dirname, '..')
const lire = f => readFileSync(join(ROOT, f), 'utf8')
const MODE_PVP = 'SNIPER VS CONTRE-TUEUR'

describe('le nom du jeu : LINE', () => {
  const doc = new JSDOM(lire('index.html')).window.document

  it('titre de la page (onglet, barre de la fenêtre)', () => {
    expect(doc.title).toBe('Line')
  })

  it('titre du menu principal : LINE ; aucun autre titre de menu ne nomme le jeu SNIPER (le mode PvP garde son rôle)', () => {
    const titres = [...doc.querySelectorAll('.menu-title')].map(e => e.textContent.trim())
    expect(titres[0]).toBe('LINE')
    expect(titres.filter(t => /SNIPER/i.test(t) && t !== MODE_PVP)).toEqual([])
  })

  it('titre du README', () => {
    expect(lire('README.md').split(/\r?\n/)[0]).toMatch(/^# .*\bLINE$/)
  })

  it('paquet : l\'exécutable et le raccourci s\'appellent Line ; l\'identité de l\'installeur reste (sinon un second jeu s\'installerait à côté)', () => {
    const pkg = JSON.parse(lire('package.json'))
    expect(pkg.build.productName).toBe('Line')
    expect(pkg.build.nsis.shortcutName).toBe('Line')
    expect(pkg.build.appId).toBe('com.sniper.game')
  })

  // Dossier des données du jeu (localStorage : sauvegarde sniper-save, réglages sniper-settings). Electron le nomme
  // d'après app.getName() : productName en tête du package.json, sinon name. electron-builder retire le bloc build du
  // package.json qu'il range dans app.asar et n'y remet pas build.productName : le jeu installé, comme electron . --dev,
  // range donc ses données dans %APPDATA%\\sniper-game, et le renommage en Line n'y change rien. Changer name, ou
  // ajouter un productName en tête, déplacerait ce dossier : les joueurs repartiraient de zéro.
  it('dossier des sauvegardes : name reste sniper-game et aucun productName en tête du package.json (%APPDATA%\\sniper-game)', () => {
    const pkg = JSON.parse(lire('package.json'))
    expect(pkg.name).toBe('sniper-game')
    expect(Object.hasOwn(pkg, 'productName')).toBe(false)
  })
})
