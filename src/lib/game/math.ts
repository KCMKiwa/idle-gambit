// Low-level economy formulas. Pure functions of numbers only (no GameState), shared by selectors,
// reducer and achievements.
import {
  ELO_BASE,
  ELO_DIVISOR,
  ELO_SCALE,
  MASTERY_STEP,
  MAX_VALUE,
  MILESTONE_FACTOR,
  MILESTONES,
  STUDENT_COST_GROWTH,
} from "./constants";

/** Clamp to a finite, non-negative number not above MAX_VALUE. NaN → 0, +Infinity → MAX_VALUE. */
export function clampAmount(value: number): number {
  if (Number.isNaN(value) || value <= 0) return 0;
  if (value > MAX_VALUE) return MAX_VALUE;
  return value;
}

/** Elo before flooring. */
export function eloExact(runInsight: number): number {
  return ELO_BASE + ELO_SCALE * Math.log10(1 + clampAmount(runInsight) / ELO_DIVISOR);
}

/** Elo = floor(400 + 200 · log10(1 + runInsight / 10)). */
export function eloFor(runInsight: number): number {
  // The epsilon makes exact thresholds (e.g. runInsight = 90 → 600) floor to the right value.
  return Math.floor(eloExact(runInsight) + 1e-9);
}

/** Smallest runInsight that reaches `elo`. */
export function runInsightForElo(elo: number): number {
  return Math.max(0, ELO_DIVISOR * (Math.pow(10, (elo - ELO_BASE) / ELO_SCALE) - 1));
}

/** Manual solves needed to reach mastery `level`: 5 · L · (L + 1) / 2. */
export function masteryThreshold(level: number): number {
  return (MASTERY_STEP * level * (level + 1)) / 2;
}

export function masteryLevelFor(points: number): number {
  if (!(points > 0) || !Number.isFinite(points)) return 0;
  let level = Math.floor((-1 + Math.sqrt(1 + (8 * points) / MASTERY_STEP)) / 2);
  // Correct possible floating-point drift by at most one step either way.
  if (masteryThreshold(level + 1) <= points) level += 1;
  if (level > 0 && masteryThreshold(level) > points) level -= 1;
  return Math.max(0, level);
}

export interface MasteryProgress {
  level: number;
  points: number;
  /** Points at which the current level was reached. */
  levelStart: number;
  /** Points needed for the next level. */
  nextAt: number;
  /** 0..1 progress from `levelStart` to `nextAt`. */
  fraction: number;
}

export function masteryProgressFor(points: number): MasteryProgress {
  const p = clampAmount(points);
  const level = masteryLevelFor(p);
  const levelStart = masteryThreshold(level);
  const nextAt = masteryThreshold(level + 1);
  const fraction = Math.min(1, Math.max(0, (p - levelStart) / (nextAt - levelStart)));
  return { level, points: p, levelStart, nextAt, fraction };
}

/** Production multiplier from owned-student milestones (×2 at 10, 25, 50, 100, 150, 200). */
export function milestoneMultiplier(owned: number): number {
  let m = 1;
  for (const threshold of MILESTONES) if (owned >= threshold) m *= MILESTONE_FACTOR;
  return m;
}

/** Next milestone above `owned`, or null when all are reached. */
export function nextMilestone(owned: number): number | null {
  for (const threshold of MILESTONES) if (owned < threshold) return threshold;
  return null;
}

/** Cost of buying `count` students when `owned` are owned: geometric sum, finite or Infinity. */
export function bulkCost(base: number, owned: number, count: number): number {
  if (!(count > 0)) return 0;
  const r = STUDENT_COST_GROWTH;
  const cost = (base * Math.pow(r, owned) * (Math.pow(r, count) - 1)) / (r - 1);
  return Number.isNaN(cost) ? Infinity : cost;
}

/** How many students `budget` buys (closed form, never loops unboundedly). */
export function maxAffordable(base: number, owned: number, budget: number): number {
  const r = STUDENT_COST_GROWTH;
  const first = base * Math.pow(r, owned);
  if (!Number.isFinite(first) || !(budget >= first)) return 0;
  let n = Math.floor(Math.log(1 + (budget * (r - 1)) / first) / Math.log(r));
  if (!Number.isFinite(n) || n < 0) return 0;
  // Floating-point correction, bounded.
  for (let i = 0; i < 3 && n > 0 && !(bulkCost(base, owned, n) <= budget); i++) n -= 1;
  for (let i = 0; i < 3 && bulkCost(base, owned, n + 1) <= budget; i++) n += 1;
  return n;
}

/** Crowns gained from `runInsight`: floor(sqrt(runInsight / divisor)). */
export function crownsFor(runInsight: number, divisor: number): number {
  return Math.floor(Math.sqrt(clampAmount(runInsight) / divisor) + 1e-9);
}
