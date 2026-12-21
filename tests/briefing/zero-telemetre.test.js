import { describe, it, expect } from 'vitest'
import { SCENES, lireScene, chainesDe, textesDuHtml } from './analyse-scenes.js'
import { MISSIONS } from '../../src/campaign/missions/index.js'
import { texteZero } from '../../src/shot/telemetre.js'

// « ZÉRO n m » des briefings contre le télémètre de la lunette (spec cinématiques v2 §3.5 : « à comparer au texte réel
// du HUD une fois la tâche A4 fusionnée » ; plan, tâche C17, vérifications contre le lot 3, groupe G3). La lunette
// affiche le réglage de la mission, texteZero(mission.zero) (src/shot/telemetre.js, décision 1 du lot 3) ; une
// étiquette de briefing qui le reprend doit être le même texte, au caractère près (espaces comprises), pour la même
// mission. M3 (« ZÉRO 155 m », C13) et M4 (« ZÉRO 430 m », C14) en portent une ; « ZÉRO 42 m » de M2, optionnel, n'est
// pas posé (C11).

const ZERO = /ZÉRO[\s\u00a0\u202f]*[\d\s\u00a0\u202f]+[\s\u00a0\u202f]*m\b/g

// Les « ZÉRO n m » visibles d'une scène : texte du HTML de #st et chaînes du script (les étiquettes tapées ou posées).
function zerosDe(id) {
  const scene = lireScene(id)
  const textes = [...textesDuHtml(scene.html), ...chainesDe(scene.corps, scene.source).map(s => s.texte)]
  return textes.flatMap(t => t.match(ZERO) || [])
}

describe('« ZÉRO n m » des briefings : le texte du télémètre de la même mission', () => {
  const briefings = Object.keys(SCENES).filter(id => /^m[1-6]$/.test(id))

  for (const id of briefings) {
    it(`${id} : chaque « ZÉRO n m » vaut celui de la lunette`, () => {
      const attendu = texteZero(MISSIONS[Number(id[1]) - 1].zero)
      for (const z of zerosDe(id)) expect(z, `${id}`).toBe(attendu)
    })
  }

  it('la garde voit les étiquettes de M3 et de M4', () => {
    expect(zerosDe('m3')).toEqual(['ZÉRO 155 m'])
    expect(zerosDe('m4')).toEqual(['ZÉRO 430 m'])
  })
})
