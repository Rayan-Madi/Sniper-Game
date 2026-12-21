// Une copie de src/npc.js modifiée par un remplacement exact (moduleModifie, tests/campaign/moduleModifie.js), ses imports
// rendus par les vrais modules, tels que le fichier de test les voit (ses vi.mock valent aussi pour ce module) : les
// témoins du PNJ gardés dans les tests au lieu d'une mutation passagère (relectures de la tâche 3b.13 du lot 3).
// remplacement : [avant, apres], avant trouvé une fois exactement, ou une liste de telles paires ; surcharges : des
// imports à la place des vrais (un PASSAGE aux valeurs changées : les témoins des réglages du couloir). → { NPC, STATES }
import * as THREE from 'three'
import { scene } from '../src/scene.js'
import { spawnCharacter, animateRig } from '../src/characters.js'
import { getObstacles } from '../src/maps/index.js'
import { disposeObject } from '../src/gfx/dispose.js'
import { npcCastsShadow } from '../src/gfx/quality.js'
import { zonesFromSkeleton, zonesFromProcedural, boneKey } from '../src/shot/hitzones.js'
import { osDuTelephone, poserTelephone, creerTelephone, tenirTelephone, allumerEcran } from '../src/gfx/phonePose.js'
import { APPEL, PASSAGE } from '../src/shot/tuning.js'
import { allerVers } from '../src/campaign/routines.js'
import { moduleModifie } from './campaign/moduleModifie.js'

export function npcModifie(remplacement, surcharges = {}) {
  const { NPC, STATES } = moduleModifie('src/npc.js', remplacement, {
    THREE, scene, spawnCharacter, animateRig, getObstacles, disposeObject, npcCastsShadow,
    zonesFromSkeleton, zonesFromProcedural, boneKey,
    osDuTelephone, poserTelephone, creerTelephone, tenirTelephone, allumerEcran, APPEL, PASSAGE, allerVers, ...surcharges,
  })
  return { NPC, STATES }
}
