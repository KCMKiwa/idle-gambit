// Stars per chapter (SPEC §12.3).
import type { ChapterId } from "../curriculumIds";

export type Stars = 0 | 1 | 2 | 3;

const DRILL_GOALS = [5, 15, 30] as const;
const ROUND_GOALS = [1, 2, 3] as const;

/**
 * Progress needed for one, two and three stars. Drill chapters count correct, un-hinted drills;
 * line and endgame chapters count completed rounds (see `completedRounds`).
 */
export const CHAPTER_GOALS: Record<ChapterId, readonly [number, number, number]> = {
  safety: DRILL_GOALS,
  tactics: DRILL_GOALS,
  mates: DRILL_GOALS,
  principles: DRILL_GOALS,
  italian: ROUND_GOALS,
  e4e5: ROUND_GOALS,
  qgd: ROUND_GOALS,
  endgames: ROUND_GOALS,
};

export function starsFor(chapterId: ChapterId, progress: number): Stars {
  const goals = CHAPTER_GOALS[chapterId];
  let stars = 0;
  for (const g of goals) if (progress >= g) stars++;
  return stars as Stars;
}

/** The next goal to show as "3 of 5", or null when all three stars are earned. */
export function nextGoal(chapterId: ChapterId, progress: number): number | null {
  return CHAPTER_GOALS[chapterId].find((g) => progress < g) ?? null;
}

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
