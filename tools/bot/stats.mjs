// Shared helpers of the bot tools.

/** Elo difference implied by a score fraction, and a 95 % interval from the game results. */
export function eloFromResults(wins, draws, losses) {
  const n = wins + draws + losses;
  const s = (wins + draws / 2) / n;
  const variance = (wins * (1 - s) ** 2 + draws * (0.5 - s) ** 2 + losses * s ** 2) / n;
  const se = Math.sqrt(variance / n);
  const elo = (x) => {
    const c = Math.min(1 - 0.5 / n, Math.max(0.5 / n, x));
    return -400 * Math.log10(1 / c - 1);
  };
  return { score: s, elo: elo(s), low: elo(s - 1.96 * se), high: elo(s + 1.96 * se) };
}

/** Applies "b1000.depth=3,b900.hang=0.1" to the profiles (tuning without editing the source). */
export function applyOverrides(bots, spec) {
  if (!spec) return;
  for (const part of spec.split(",")) {
    const [key, value] = part.split("=");
    const [id, field] = key.split(".");
    if (!bots[id] || !(field in bots[id])) throw new Error(`Unknown profile field ${key}`);
    bots[id][field] = Number(value);
  }
}
