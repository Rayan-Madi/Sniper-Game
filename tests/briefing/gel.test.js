import { describe, it, expect } from 'vitest'
import { KITS, SCENES, lireCss, lireScene, pseudoElement } from './analyse-scenes.js'

// Le gel des captures (spec cinématiques v2 §1, « Gel des captures », et §3.9, critère 6 ; tâche C17) : au gel,
// `.k-frozen` ramène à 0 la durée des transitions et des animations, et tout saute à sa fin. Deux captures gelées du
// même instant doivent donc être identiques à l'octet. Elles ne l'étaient pas en m2 et en m3 (constats de C0 et de C5) :
// la règle du gel, `.st.k-frozen *`, ne désigne pas les pseudo-éléments, dont les animations (la pluie de m3, sur
// `.rain::before` et `::after`) et les transitions (le trait rouge de la fente de m2, `.half::after`, en fondu de 0,3 s)
// continuent sous le gel : la capture les prend où elles en sont. Le gel s'étend donc aux pseudo-éléments, même
// déclaration, dans le bloc commun `gel` des deux feuilles du kit (G7 les garde identiques).

const GEL = '.st.k-frozen *'
const PSEUDOS = ['::before', '::after']

// Déclarations de la règle de sélecteur exact `sel` dans une feuille lue (null si aucune règle ne le porte).
const declarationsDe = (feuille, sel) => {
  const regle = feuille.regles.find(r => r.selecteurs.includes(sel))
  return regle ? regle.declarations : null
}

// Les règles d'une scène qui animent ou font transiter un pseudo-élément : [{ selecteur, pseudo }].
const pseudoAnimes = css => lireCss(css).regles.flatMap(r => {
  const bouge = r.declarations.some(([p, v]) => /^(-webkit-)?(animation|transition)(-name|-duration)?$/.test(p) && !/^none$/i.test(v))
  return bouge ? r.selecteurs.filter(s => pseudoElement(s)).map(s => ({ selecteur: s, pseudo: pseudoElement(s) })) : []
})

describe('gel des captures : les pseudo-éléments sautent à leur fin comme les éléments', () => {
  for (const kit of KITS) {
    it(`${kit.nom} : ::before et ::after gelés, même déclaration que les éléments`, () => {
      const feuille = lireCss(kit.css)
      const elements = declarationsDe(feuille, GEL)
      expect(elements, `${kit.nom} : règle ${GEL}`).not.toBeNull()
      for (const p of PSEUDOS) expect(declarationsDe(feuille, GEL + p), `${kit.nom} : règle ${GEL}${p}`).toEqual(elements)
    })
  }

  it('chaque pseudo-élément qu\'une scène anime ou fait transiter est désigné par le gel (m2, m3 et m6 en ont)', () => {
    const feuille = lireCss(KITS[0].css)
    const geles = PSEUDOS.filter(p => declarationsDe(feuille, GEL + p))
    const vus = {}
    for (const id of Object.keys(SCENES)) {
      for (const { selecteur, pseudo } of pseudoAnimes(lireScene(id).css)) {
        vus[id] = true
        expect(geles, `${id} : ${selecteur}`).toContain(pseudo)
      }
    }
    // la garde ne garde rien si les scènes n'ont plus de pseudo-élément qui bouge : la fente de m2, la pluie de m3, le
    // disque de m6 (m6-spin)
    expect(Object.keys(vus).sort()).toEqual(expect.arrayContaining(['m2', 'm3', 'm6']))
  })
})
