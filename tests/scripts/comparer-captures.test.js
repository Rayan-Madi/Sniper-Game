// @vitest-environment node
import { describe, it, expect, afterEach } from 'vitest'
import { deflateSync, crc32 } from 'node:zlib'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { TOLERANCE, lirePng, comparerImages, dansLaTolerance, main } from '../../scripts/comparer-captures.mjs'

// Comparateur de captures (spec du lot 5 §7 ; plan, tâche G3) : deux PNG décodés par zlib (Node), écart par pixel (le
// plus grand des écarts de ses canaux, sur 255), écart moyen et part des pixels dont l'écart reste sous le seuil.
// Tolérance de la spec : écart moyen ≤ 1,0 et 99,5 % des pixels à ≤ 8. Les PNG des tests sont fabriqués ici, sans
// compression (deflate niveau 0) : deux images de même taille font alors des fichiers de même taille, octet pour
// octet, quel que soit leur contenu.
//
// Témoin rouge : un comparateur qui ne lit que la taille des fichiers (il trouve identiques le pixel changé, l'image
// décalée d'un niveau, le pour cent de pixels changés).

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
const CANAUX = { 0: 1, 2: 3, 4: 2, 6: 4 }

function paeth(a, b, c) {
  const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c)
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c
}
function morceau(type, donnees) {
  const longueur = Buffer.alloc(4)
  longueur.writeUInt32BE(donnees.length)
  const corps = Buffer.concat([Buffer.from(type, 'latin1'), donnees])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(corps))
  return Buffer.concat([longueur, corps, crc])
}
// PNG 8 bits par canal, non entrelacé. pixels : les octets des canaux, ligne par ligne ; filtres : celui de chaque ligne,
// pris en boucle (0 aucun, 1 Sub, 2 Up, 3 Average, 4 Paeth) ; idat : taille des morceaux IDAT (Chrome en écrit de 4 096 o).
function png(largeur, hauteur, pixels, { type = 6, filtres = [0], idat = Infinity, profondeur = 8, entrelace = 0 } = {}) {
  const canaux = CANAUX[type] || 1, ligne = largeur * canaux
  const brut = Buffer.alloc(hauteur * (ligne + 1))
  for (let y = 0; y < hauteur; y++) {
    const f = filtres[y % filtres.length]
    brut[y * (ligne + 1)] = f
    for (let x = 0; x < ligne; x++) {
      const v = pixels[y * ligne + x]
      const a = x >= canaux ? pixels[y * ligne + x - canaux] : 0
      const b = y > 0 ? pixels[(y - 1) * ligne + x] : 0
      const c = x >= canaux && y > 0 ? pixels[(y - 1) * ligne + x - canaux] : 0
      const prediction = [0, a, b, (a + b) >> 1, paeth(a, b, c)][f]
      brut[y * (ligne + 1) + 1 + x] = (v - prediction) & 255
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(largeur, 0)
  ihdr.writeUInt32BE(hauteur, 4)
  ihdr[8] = profondeur; ihdr[9] = type; ihdr[12] = entrelace
  const z = deflateSync(brut, { level: 0 })
  const morceaux = []
  for (let i = 0; i < z.length; i += Math.min(idat, z.length)) morceaux.push(morceau('IDAT', z.subarray(i, i + Math.min(idat, z.length))))
  return Buffer.concat([SIGNATURE, morceau('IHDR', ihdr), ...morceaux, morceau('IEND', Buffer.alloc(0))])
}
// Image RGBA de 100 × 100 : un dégradé, opaque
function degrade(largeur = 100, hauteur = 100) {
  const p = new Uint8Array(largeur * hauteur * 4)
  for (let y = 0; y < hauteur; y++) for (let x = 0; x < largeur; x++) {
    const i = (y * largeur + x) * 4
    p[i] = (x * 2 + 10) & 255; p[i + 1] = (y * 2 + 20) & 255; p[i + 2] = (x + y + 30) & 255; p[i + 3] = 255
  }
  return p
}
const ecrire = (dossier, nom, octets) => { writeFileSync(join(dossier, nom), octets); return join(dossier, nom) }

describe('lirePng', () => {
  it('rend la taille et les pixels en RGBA, pour les cinq filtres de ligne et des IDAT en plusieurs morceaux', () => {
    const p = degrade(37, 23)
    const lu = lirePng(png(37, 23, p, { filtres: [0, 1, 2, 3, 4], idat: 500 }))
    expect({ largeur: lu.largeur, hauteur: lu.hauteur }).toEqual({ largeur: 37, hauteur: 23 })
    expect(Buffer.from(lu.rgba).equals(Buffer.from(p))).toBe(true)
  })

  it('RGB (les captures de Chrome), gris et gris avec alpha deviennent du RGBA opaque ou non', () => {
    const rgb = new Uint8Array([10, 20, 30, 40, 50, 60]), gris = new Uint8Array([7, 200]), grisAlpha = new Uint8Array([7, 128, 200, 255])
    expect([...lirePng(png(2, 1, rgb, { type: 2, filtres: [4] })).rgba]).toEqual([10, 20, 30, 255, 40, 50, 60, 255])
    expect([...lirePng(png(2, 1, gris, { type: 0, filtres: [1] })).rgba]).toEqual([7, 7, 7, 255, 200, 200, 200, 255])
    expect([...lirePng(png(2, 1, grisAlpha, { type: 4, filtres: [3] })).rgba]).toEqual([7, 7, 7, 128, 200, 200, 200, 255])
  })

  it('refuse ce qui n\'est pas un PNG, et les PNG qu\'il ne sait pas lire (16 bits, palette, entrelacés)', () => {
    expect(() => lirePng(Buffer.from('pas une image'))).toThrow(/PNG/)
    expect(() => lirePng(png(2, 1, new Uint16Array(6), { type: 2, profondeur: 16 }))).toThrow(/profondeur 16/)
    expect(() => lirePng(png(2, 1, new Uint8Array(2), { type: 3 }))).toThrow(/type de couleur 3/)
    expect(() => lirePng(png(2, 1, new Uint8Array(8), { entrelace: 1 }))).toThrow(/entrelac/)
  })

  it('lit un vrai PNG du dépôt à la taille de son en-tête', () => {
    const octets = readFileSync(resolve(__dirname, '../../docs/superpowers/maquettes/cinematiques/img/portrait-freres-a.png'))
    const lu = lirePng(octets)
    expect({ largeur: lu.largeur, hauteur: lu.hauteur }).toEqual({ largeur: octets.readUInt32BE(16), hauteur: octets.readUInt32BE(20) })
    expect(lu.rgba).toHaveLength(lu.largeur * lu.hauteur * 4)
  })
})

describe('comparerImages et dansLaTolerance', () => {
  const base = degrade()
  const varie = f => { const p = base.slice(); f(p); return lirePng(png(100, 100, p)) }
  const reference = () => lirePng(png(100, 100, base))

  it('la tolérance de la spec §7 : écart moyen ≤ 1,0 sur 255, 99,5 % des pixels à ≤ 8', () => {
    expect(TOLERANCE).toEqual({ ecartMoyen: 1.0, seuil: 8, part: 0.995 })
  })

  it('deux images identiques : aucun écart, dans la tolérance', () => {
    const r = comparerImages(reference(), reference())
    expect(r).toMatchObject({ memeTaille: true, pixels: 10000, differents: 0, ecartMax: 0, ecartMoyen: 0, part: 1 })
    expect(dansLaTolerance(r)).toBe(true)
  })

  it('un pixel changé : vu (écart 200 sur ce pixel), et dans la tolérance', () => {
    const r = comparerImages(reference(), varie(p => { p[(42 * 100 + 17) * 4] += 200 }))   // rouge : 44 → 244
    expect(r).toMatchObject({ differents: 1, ecartMax: 200, part: 0.9999 })
    expect(r.ecartMoyen).toBeCloseTo(0.02, 10)
    expect(dansLaTolerance(r)).toBe(true)
  })

  it('tout décalé d\'un niveau : écart moyen 1,0, encore dans la tolérance ; de deux niveaux, hors tolérance', () => {
    const un = comparerImages(reference(), varie(p => { for (let i = 0; i < p.length; i += 4) p[i + 2] = Math.min(255, p[i + 2] + 1) }))
    expect(un).toMatchObject({ differents: 10000, ecartMax: 1, ecartMoyen: 1, part: 1 })
    expect(dansLaTolerance(un)).toBe(true)
    const deux = comparerImages(reference(), varie(p => { for (let i = 0; i < p.length; i += 4) p[i + 2] = Math.min(255, p[i + 2] + 2) }))
    expect(deux.ecartMoyen).toBe(2)
    expect(dansLaTolerance(deux)).toBe(false)
  })

  it('1 % des pixels changés de 9 niveaux : écart moyen 0,09 mais 99 % sous le seuil, hors tolérance', () => {
    const r = comparerImages(reference(), varie(p => { for (let k = 0; k < 100; k++) p[k * 100 * 4] += 9 }))
    expect(r).toMatchObject({ differents: 100, ecartMax: 9, part: 0.99 })
    expect(r.ecartMoyen).toBeCloseTo(0.09, 10)
    expect(dansLaTolerance(r)).toBe(false)
  })

  it('l\'alpha compte comme un canal ; un écart de 8 reste sous le seuil', () => {
    const r = comparerImages(reference(), varie(p => { p[3] = 247 }))
    expect(r).toMatchObject({ differents: 1, ecartMax: 8, part: 1 })
  })

  it('deux tailles différentes : jamais dans la tolérance', () => {
    const r = comparerImages(reference(), lirePng(png(100, 99, base.subarray(0, 100 * 99 * 4))))
    expect(r.memeTaille).toBe(false)
    expect(dansLaTolerance(r)).toBe(false)
  })
})

describe('main (ligne de commande)', () => {
  const dossiers = []
  const temporaire = () => { const d = mkdtempSync(join(tmpdir(), 'comparer-captures-')); dossiers.push(d); return d }
  afterEach(() => { for (const d of dossiers.splice(0)) rmSync(d, { recursive: true, force: true }) })
  const base = degrade()
  const decale = n => { const p = base.slice(); for (let i = 0; i < p.length; i += 4) p[i] = Math.min(255, p[i] + n); return png(100, 100, p) }

  it('deux dossiers : une ligne par PNG commun ; ceux hors tolérance copiés (avant et après) ; code 1', async () => {
    const avant = temporaire(), apres = temporaire(), hors = join(temporaire(), 'hors-tolerance')
    ecrire(avant, 'm1.png', png(100, 100, base)); ecrire(apres, 'm1.png', decale(1))
    ecrire(avant, 'm2.png', png(100, 100, base)); ecrire(apres, 'm2.png', decale(3))
    ecrire(avant, 'notes.txt', 'pas une image')
    const lignes = []
    expect(await main([avant, apres, `--hors-tolerance=${hors}`], { journal: l => lignes.push(l) })).toBe(1)
    const texte = lignes.join('\n')
    expect(texte).toMatch(/m1\.png.*dans la tolérance/)
    expect(texte).toMatch(/m2\.png.*hors tolérance/)
    expect(texte).not.toMatch(/notes/)
    expect(readdirSync(hors).sort()).toEqual(['m2-apres.png', 'm2-avant.png'])
    expect(readFileSync(join(hors, 'm2-apres.png')).equals(decale(3))).toBe(true)
  })

  it('tout dans la tolérance : code 0, rien de copié', async () => {
    const avant = temporaire(), apres = temporaire(), hors = join(temporaire(), 'hors-tolerance')
    ecrire(avant, 'menu.png', png(100, 100, base)); ecrire(apres, 'menu.png', png(100, 100, base))
    expect(await main([avant, apres, `--hors-tolerance=${hors}`], { journal: () => {} })).toBe(0)
    expect(() => readdirSync(hors)).toThrow()
  })

  it('une capture sans sa jumelle de l\'autre côté est dite, et compte comme un échec', async () => {
    const avant = temporaire(), apres = temporaire()
    ecrire(avant, 'm1.png', png(100, 100, base)); ecrire(apres, 'm1.png', png(100, 100, base))
    ecrire(avant, 'm3.png', png(100, 100, base))
    const lignes = []
    expect(await main([avant, apres], { journal: l => lignes.push(l) })).toBe(1)
    expect(lignes.join('\n')).toMatch(/m3\.png.*absente/)
  })

  it('deux fichiers : comparés directement', async () => {
    const d = temporaire()
    const a = ecrire(d, 'a.png', png(100, 100, base)), b = ecrire(d, 'b.png', decale(2))
    const lignes = []
    expect(await main([a, b], { journal: l => lignes.push(l) })).toBe(1)
    expect(lignes.join('\n')).toMatch(/écart moyen 2\.00/)
  })

  it('arguments refusés : code 2, rien de lancé', async () => {
    const d = temporaire()
    for (const faux of [[], [d], [d, d, d], [d, d, '--hors=x'], [d, d, '--hors-tolerance=']]) {
      const lignes = []
      expect(await main(faux, { journal: l => lignes.push(l) }), faux.join(' ')).toBe(2)
      expect(lignes.join('\n')).toMatch(/usage/)
    }
  })
})
