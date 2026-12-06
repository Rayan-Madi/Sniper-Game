// ─── Performances : calculs purs du panneau ──────────────────────────────────────────────────────────────────────
// Sortis de stats.js (spec du lot 5 §3.6, ligne 6 ; plan du lot 5, tâche J2) : la résolution dynamique (quality.js) et
// main.js les lisent dès le démarrage, alors que le panneau (stats.js) n'est chargé qu'une fois demandé. stats.js les
// réexporte : tests/gfx/stats.test.js et tests/scripts/cine-perf.test.js les y importent.

// Durées d'image (ms) → images par seconde (1000 / moyenne), p50 et p95 au rang le plus proche : la valeur réellement
// observée au rang ⌈p × n⌉ de la liste triée, jamais interpolée. Tableau vide : tout à zéro.
export function frameStats(samplesMs) {
  const n = samplesMs ? samplesMs.length : 0
  if (!n) return { fps: 0, p50: 0, p95: 0 }
  let sum = 0
  for (const v of samplesMs) sum += v
  const mean = sum / n
  const sorted = Array.from(samplesMs).sort((a, b) => a - b)
  const rank = p => sorted[Math.min(n - 1, Math.max(0, Math.ceil(p * n) - 1))]
  return { fps: mean > 0 ? 1000 / mean : 0, p50: rank(0.5), p95: rank(0.95) }
}

// Paramètre d'adresse du panneau (location.search) : ?stats=1 seulement, comme dev/enquete-decor.js. ?stats=0, un
// paramètre vide ou une autre valeur le laissent masqué.
export function statsRequested(search) {
  return new URLSearchParams(search).get('stats') === '1'
}
