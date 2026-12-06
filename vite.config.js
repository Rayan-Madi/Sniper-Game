import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    // Lot 5, tâche J1 (spec docs/superpowers/specs/2026-10-28-lot5-poids-design.md §3.6 et §8) : Electron et les
    // navigateurs visés préchargent les modules eux-mêmes, le polyfill ne pèse que sur le démarrage ; l'avertissement
    // de taille vaut le plafond du JS de démarrage (700 000 o, scripts/budgets.mjs).
    modulePreload: { polyfill: false },
    chunkSizeWarningLimit: 700,
  },
  server: {
    port: 5173,
    host: true,   // expose sur le réseau local → une 2ᵉ machine peut rejoindre via l'IP LAN
  },
  test: {
    environment: 'jsdom',
    include: ['tests/**/*.test.js'],
    setupFiles: ['tests/setup.js'],
    testTimeout: 20000,   // tests/briefing/ids.test.js et tests/scripts/port-maquette.test.js dépassent 5 s sur machine chargée
  },
})
