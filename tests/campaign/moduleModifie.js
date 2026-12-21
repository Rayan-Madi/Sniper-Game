// Témoins rejoués dans les tests (pratique de la relecture de A7) : une copie d'un module pur de src/, modifiée par un
// remplacement exact, exécutée telle quelle. Ses imports sont retirés et remplacés par `deps` (les vrais modules, passés
// par le test) ; ses exports deviennent les champs de l'objet rendu. Le remplacement doit trouver son texte une fois
// exactement : sinon le témoin serait impossible, et le test le dit. Une classe exportée l'est aussi (src/npc.js et son NPC,
// relecture de 3b.13). Plusieurs remplacements se passent en liste de paires, appliqués dans l'ordre, chacun trouvé une
// fois exactement (une règle tenue en deux endroits : seconde relecture de 3b.13).
import { resolve } from 'node:path'
import { readSource } from '../gfx/mainSource.js'

export function moduleModifie(fichier, remplacements, deps = {}) {
  const paires = Array.isArray(remplacements[0]) ? remplacements : [remplacements]
  let src = readSource(resolve(__dirname, '../..', fichier))
  const noms = [...src.matchAll(/^export (?:function|const|let|class) (\w+)/gm)].map(m => m[1])
  for (const [avant, apres] of paires) {
    const n = src.split(avant).length - 1
    if (n !== 1) throw new Error(`${fichier} : « ${avant} » trouvé ${n} fois : témoin impossible`)
    src = src.replace(avant, () => apres)
  }
  const corps = src.replace(/^import [^\n]*$/gm, '').replace(/^export (function|const|let|class) /gm, '$1 ')
  return new Function(...Object.keys(deps), `'use strict'\n${corps}\nreturn { ${noms.join(', ')} }`)(...Object.values(deps))
}
