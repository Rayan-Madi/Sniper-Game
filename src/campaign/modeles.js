// Ensembles de modèles (spec du lot 5 §3.5 ; plan, tâche D1) : les modèles qu'une mission ou une manche du PvP peut
// tirer, lus dans ses données (casting du lot 3, src/campaign/missions/) et dans MODELS (src/characters.js), jamais
// écrits à la main ailleurs. Fonctions pures, sans chargement : chargerModeles (src/characters.js) charge l'ensemble
// rendu, et spawnCharacter ne tire jamais hors de lui (il tire parmi les modèles déclarés : un modèle qu'aucun ensemble
// n'a demandé est une erreur en mode strict). Les règles sont celles du montage (mountLevel, src/main.js) :
// - une cible a le modèle de son portrait (casting.cibles[i].modele), sinon un modèle du pool des cibles ;
// - les gardes, s'il y en a, ont le modèle de la mission (casting.gardes.modele), sinon un modèle du pool des gardes ;
// - les civils, s'il y en a, et les victimes que libère le cadenas de M3 (choixMoral.victimes, des civils de la mission)
//   ont un modèle du pool des civils, moins les sosies écartés (casting.civils.exclure ; castingDesCivils) ;
// - à la fête (casting.fete, M6 ; tâche 3b.12 du lot 3, src/campaign/party.js), les invités remplacent les civils : les
//   modèles de casting.fete.modeles, sans tirage dans le pool des civils.
// Le casting du bar de M5 (spec du bar §3.2 : mafia_boss, gangster_man_02, mafia_woman_03) n'est pas encore dans les
// données de M5 : l'étape 2 du bar (tâches B14 à B17) ou la tâche J4 du lot 5 l'y ajoute, et il entre ici, lu dans
// les données comme le reste (plan du lot 5, tâche D1).
import { MODELS, TOUS_LES_MODELES } from '../characters.js'

const fichierDe = v => String(v || '').split(/[?#]/)[0].split('/').pop().replace(/\.glb$/i, '')
const poolDe = type => { const cfg = MODELS[type]; return cfg.variants ? cfg.variants.map(v => v.url) : [cfg.url] }
const auPlus = nombre => (Array.isArray(nombre) ? nombre[1] : nombre)   // un nombre, ou [min, max] (nombreDeCivils)

// Adresses des modèles que la mission peut tirer, dans l'ordre de MODELS, sans doublon. Erreur, qui nomme la mission et
// le modèle, pour un modèle imposé ou exclu que MODELS ne déclare pas (comme spawnCharacter en mode strict).
export function modelesDeLaMission(mission) {
  const { cibles, gardes, civils } = mission.casting
  const voulus = new Set()
  const urlDe = nom => {
    const url = TOUS_LES_MODELES.find(u => fichierDe(u) === fichierDe(nom))
    if (!url) throw new Error(`M${mission.numero} : modèle inconnu « ${nom} »`)
    return url
  }
  const pool = (type, exclure = []) => {
    const exclus = new Set(exclure.map(nom => fichierDe(urlDe(nom))))
    for (const url of poolDe(type)) if (!exclus.has(fichierDe(url))) voulus.add(url)
  }
  for (const c of cibles) c.modele !== undefined ? voulus.add(urlDe(c.modele)) : pool('target')
  if (auPlus(gardes.nombre) > 0) gardes.modele ? voulus.add(urlDe(gardes.modele)) : pool('guard')
  const victimes = mission.choixMoral ? mission.choixMoral.victimes : 0
  const fete = mission.casting.fete
  if (fete) for (const nom of Object.keys(fete.modeles)) voulus.add(urlDe(nom))
  if ((!fete && auPlus(civils.nombre) > 0) || victimes > 0) pool('civilian', civils.exclure)
  return TOUS_LES_MODELES.filter(u => voulus.has(u))
}

// Le PvP : la foule et l'avatar du contre-tueur, tirés dans le pool des civils, sans casting (src/pvp/index.js,
// spawnCrowd et makeCivilianAvatar), dans l'ordre de MODELS.
export function modelesDuPvp() {
  return poolDe('civilian')
}
