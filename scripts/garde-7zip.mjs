// Garde des commandes qui construisent le paquet Electron (npm run dist, npm run electron:build), lancée avant vite
// build (lot 5, tâche E2 ; README des annexes, « Lot 5 : paquet Electron » ; tests/paquet.test.js).
// electron-builder 26.15.3 télécharge son propre 7-Zip (7zip@1.0.0, electron-userland/electron-builder-binaries)
// quand ELECTRON_BUILDER_7ZIP_PATH n'est pas posée ou ne contient que des espaces (builder-util, envUtil.js) ; ce
// téléchargement n'est pas dans la liste acceptée par Rayan le 28 octobre. Sans la variable, la construction est donc
// refusée ici, code 1. Un chemin faux, lui, arrête electron-builder sans repli sur le téléchargement.

const VAR = 'ELECTRON_BUILDER_7ZIP_PATH'

if (!(process.env[VAR] ?? '').trim()) {
  console.error(`construction refusée : ${VAR} n'est pas posée, electron-builder téléchargerait son propre 7-Zip (7zip@1.0.0), hors de la liste acceptée par Rayan.`)
  console.error(`La poser vers un 7-Zip déjà installé, dans la commande : env ${VAR}='C:\\ProgramData\\chocolatey\\tools\\7z.exe' npm run dist`)
  console.error('Voir docs/superpowers/specs/annexes/README.md, « Lot 5 : paquet Electron ».')
  process.exit(1)
}
