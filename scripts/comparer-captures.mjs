// Comparateur de captures (spec du lot 5 §7 ; plan, tâche G3) : deux PNG décodés ici (zlib de Node, rien à installer),
// comparés pixel par pixel. L'écart d'un pixel est le plus grand des écarts de ses canaux (rouge, vert, bleu, alpha),
// sur 255 ; le relevé donne l'écart moyen sur l'image, l'écart le plus grand, le nombre de pixels qui diffèrent et la
// part des pixels dont l'écart reste sous le seuil. Tolérance de la spec (TOLERANCE) : écart moyen ≤ 1,0 sur 255 et
// 99,5 % des pixels à ≤ 8 ; deux images de tailles différentes ne sont jamais dans la tolérance. Une capture hors
// tolérance est montrée à Rayan (spec §7).
// Usage : node scripts/comparer-captures.mjs <avant> <après> [--hors-tolerance=<dossier>]
//   <avant> et <après> : deux PNG, ou deux dossiers (chaque PNG de l'un comparé à celui de même nom de l'autre ; une
//   capture sans sa jumelle est dite et compte comme un échec) ;
//   --hors-tolerance : chaque paire hors tolérance y est copiée, <nom>-avant.png et <nom>-apres.png.
// Code 0 : tout dans la tolérance ; 1 : au moins une capture hors tolérance, absente ou illisible ; 2 : arguments refusés.
// PNG lus : 8 bits par canal, non entrelacés, en gris, gris et alpha, RGB (les captures de Chrome) ou RGBA ; les autres
// sont refusés par une erreur qui dit pourquoi.
import { readFileSync, readdirSync, statSync, mkdirSync, copyFileSync, existsSync } from 'node:fs'
import { inflateSync } from 'node:zlib'
import { join, basename } from 'node:path'
import { pathToFileURL } from 'node:url'

export const TOLERANCE = { ecartMoyen: 1.0, seuil: 8, part: 0.995 }

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
const CANAUX = { 0: 1, 2: 3, 4: 2, 6: 4 }   // gris, RGB, gris et alpha, RGBA

function paeth(a, b, c) {
  const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c)
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c
}

// Un PNG décodé : { largeur, hauteur, rgba } (rgba : 4 octets par pixel, ligne par ligne depuis le haut).
export function lirePng(octets) {
  const b = Buffer.isBuffer(octets) ? octets : Buffer.from(octets)
  if (b.length < 33 || !b.subarray(0, 8).equals(SIGNATURE) || b.toString('latin1', 12, 16) !== 'IHDR') {
    throw new Error('pas un fichier PNG (signature ou IHDR absent)')
  }
  const largeur = b.readUInt32BE(16), hauteur = b.readUInt32BE(20)
  const profondeur = b[24], type = b[25], entrelace = b[28]
  if (profondeur !== 8) throw new Error(`PNG non pris en charge : profondeur ${profondeur} (seuls 8 bits par canal)`)
  if (!(type in CANAUX)) throw new Error(`PNG non pris en charge : type de couleur ${type} (gris, RGB, gris et alpha, RGBA seulement)`)
  if (entrelace) throw new Error('PNG non pris en charge : entrelacé')
  const idat = []
  for (let o = 8; o + 8 <= b.length;) {
    const n = b.readUInt32BE(o), t = b.toString('latin1', o + 4, o + 8)
    if (o + 12 + n > b.length) throw new Error(`PNG tronqué (morceau ${t})`)
    if (t === 'IDAT') idat.push(b.subarray(o + 8, o + 8 + n))
    if (t === 'IEND') break
    o += 12 + n
  }
  const canaux = CANAUX[type], ligne = largeur * canaux
  const brut = inflateSync(Buffer.concat(idat))
  if (brut.length < hauteur * (ligne + 1)) throw new Error('PNG tronqué (données des pixels)')
  const pixels = new Uint8Array(hauteur * ligne)
  for (let y = 0; y < hauteur; y++) {
    const f = brut[y * (ligne + 1)], src = y * (ligne + 1) + 1, dst = y * ligne
    if (f > 4) throw new Error(`PNG invalide : filtre ${f} à la ligne ${y}`)
    for (let x = 0; x < ligne; x++) {
      const a = x >= canaux ? pixels[dst + x - canaux] : 0
      const h = y > 0 ? pixels[dst - ligne + x] : 0
      const c = x >= canaux && y > 0 ? pixels[dst - ligne + x - canaux] : 0
      const prediction = f === 0 ? 0 : f === 1 ? a : f === 2 ? h : f === 3 ? (a + h) >> 1 : paeth(a, h, c)
      pixels[dst + x] = (brut[src + x] + prediction) & 255
    }
  }
  const rgba = new Uint8Array(largeur * hauteur * 4)
  for (let i = 0, n = largeur * hauteur; i < n; i++) {
    const p = i * canaux, q = i * 4
    if (canaux >= 3) { rgba[q] = pixels[p]; rgba[q + 1] = pixels[p + 1]; rgba[q + 2] = pixels[p + 2] }
    else rgba[q] = rgba[q + 1] = rgba[q + 2] = pixels[p]
    rgba[q + 3] = canaux === 4 ? pixels[p + 3] : canaux === 2 ? pixels[p + 1] : 255
  }
  return { largeur, hauteur, rgba }
}

// Relevé de deux images décodées : { memeTaille, pixels, differents, ecartMax, ecartMoyen, part, seuil } ; part : la part
// des pixels dont l'écart est ≤ seuil. Tailles différentes : memeTaille false, rien d'autre de comparé.
export function comparerImages(a, b, { seuil = TOLERANCE.seuil } = {}) {
  const memeTaille = a.largeur === b.largeur && a.hauteur === b.hauteur
  if (!memeTaille) return { memeTaille, pixels: 0, differents: null, ecartMax: null, ecartMoyen: null, part: 0, seuil }
  const pixels = a.largeur * a.hauteur
  let differents = 0, ecartMax = 0, somme = 0, sousSeuil = 0
  for (let i = 0; i < pixels; i++) {
    const q = i * 4
    const e = Math.max(Math.abs(a.rgba[q] - b.rgba[q]), Math.abs(a.rgba[q + 1] - b.rgba[q + 1]),
      Math.abs(a.rgba[q + 2] - b.rgba[q + 2]), Math.abs(a.rgba[q + 3] - b.rgba[q + 3]))
    if (e) differents++
    if (e > ecartMax) ecartMax = e
    if (e <= seuil) sousSeuil++
    somme += e
  }
  return { memeTaille, pixels, differents, ecartMax, ecartMoyen: somme / pixels, part: sousSeuil / pixels, seuil }
}

// Dans la tolérance de la spec §7 (ou celle donnée) : même taille, écart moyen et part sous le seuil tenus.
export function dansLaTolerance(r, t = TOLERANCE) {
  return r.memeTaille && r.ecartMoyen <= t.ecartMoyen && r.part >= t.part
}

const USAGE = 'usage : node scripts/comparer-captures.mjs <avant> <après> [--hors-tolerance=<dossier>] (deux PNG ou deux dossiers)'

export function lireArguments(argv) {
  const chemins = [], args = { horsTolerance: null }
  for (const a of argv) {
    let m
    if ((m = /^--hors-tolerance=(.+)$/.exec(a))) args.horsTolerance = m[1]
    else if (a.startsWith('--')) return { erreur: `argument refusé : « ${a} » (${USAGE})` }
    else chemins.push(a)
  }
  if (chemins.length !== 2) return { erreur: `deux chemins attendus, ${chemins.length} donnés (${USAGE})` }
  return { ...args, avant: chemins[0], apres: chemins[1] }
}

const pourcent = x => (100 * x).toFixed(2).replace(/\.?0+$/, '') + ' %'

// Ligne de commande (voir l'en-tête). journal : une ligne par capture, puis le bilan.
export async function main(argv, { journal = console.log } = {}) {
  const args = lireArguments(argv)
  if (args.erreur) { journal(args.erreur); return 2 }
  const dossiers = existsSync(args.avant) && statSync(args.avant).isDirectory()
  const noms = dossiers
    ? [...new Set([args.avant, args.apres].flatMap(d => existsSync(d) ? readdirSync(d).filter(f => f.toLowerCase().endsWith('.png')) : []))].sort()
    : [basename(args.apres)]
  const chemin = (cote, nom) => (dossiers ? join(cote, nom) : cote)
  let hors = 0
  for (const nom of noms) {
    const x = chemin(args.avant, nom), y = chemin(args.apres, nom)
    if (!existsSync(x) || !existsSync(y)) { journal(`${nom} : absente ${existsSync(x) ? 'après' : 'avant'}`); hors++; continue }
    let r
    try { r = comparerImages(lirePng(readFileSync(x)), lirePng(readFileSync(y))) } catch (e) { journal(`${nom} : illisible (${e.message})`); hors++; continue }
    const ok = dansLaTolerance(r)
    journal(r.memeTaille
      ? `${nom} : écart moyen ${r.ecartMoyen.toFixed(2)}, ${pourcent(r.part)} des pixels à ≤ ${r.seuil}, écart max ${r.ecartMax}, ` +
        `${r.differents} pixels différents sur ${r.pixels} : ${ok ? 'dans la tolérance' : 'hors tolérance'}`
      : `${nom} : tailles différentes : hors tolérance`)
    if (!ok) {
      hors++
      if (args.horsTolerance) {
        mkdirSync(args.horsTolerance, { recursive: true })
        const racine = nom.replace(/\.png$/i, '')
        copyFileSync(x, join(args.horsTolerance, `${racine}-avant.png`))
        copyFileSync(y, join(args.horsTolerance, `${racine}-apres.png`))
      }
    }
  }
  journal(hors ? `${hors} capture(s) hors tolérance sur ${noms.length}` : `${noms.length} capture(s), toutes dans la tolérance`)
  return hors ? 1 : 0
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).then(code => process.exit(code), err => { console.error(err.message || err); process.exit(1) })
}
