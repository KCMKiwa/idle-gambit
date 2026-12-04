// Rounds of a line or endgame chapter (SPEC §12.3). Stars and their thresholds live in
// `src/lib/game` (`chapterStatus`, `CHAPTER_STARS`): one source of truth.

/**
 * A round is complete when every line (or every endgame) has been done cleanly once more: the
 * number of rounds is the smallest count over all of them. Missing entries count as 0.
 */
export function completedRounds(counts: readonly number[], expected: number): number {
  if (expected <= 0) return 0;
  let min = Infinity;
  for (let i = 0; i < expected; i++) min = Math.min(min, Math.max(0, Math.floor(counts[i] ?? 0)));
  return min;
}
