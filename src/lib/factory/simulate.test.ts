import { describe, expect, it } from "vitest";
import { ACTIVE_PLAYER, IDLE_PLAYER, LAZY_PLAYER, formatTimeline, simulate, type SimResult } from "./simulate";

const MIN = 60;
const HOUR = 3600;

// Pacing targets of SPEC §13.3, checked with the scripted players (coarse 1 s steps, 0.2 s in
// boss fights). Print the timelines with `FACTORY_TIMELINE=1 npx vitest run src/lib/factory/simulate.test.ts --silent=false`.
function log(r: SimResult): void {
  if (process.env.FACTORY_TIMELINE) console.info(formatTimeline(r));
}

/** League durations from the boss win times (league 1..7). */
function leagueDurations(r: SimResult): number[] {
  const out: number[] = [];
  for (let i = 1; i < 8; i++) out.push((r.bossWinAt[i] ?? Infinity) - (r.bossWinAt[i - 1] ?? 0));
  return out;
}

describe("pacing simulation (long run)", () => {
  const active = simulate(ACTIVE_PLAYER);
  log(active);

  it("active player: first checkmate within 20 s, Pete after 2–4 min", () => {
    expect(active.firstMateAt).not.toBeNull();
    expect(active.firstMateAt!).toBeLessThanOrEqual(20);
    expect(active.bossWinAt[0]!).toBeGreaterThanOrEqual(2 * MIN);
    expect(active.bossWinAt[0]!).toBeLessThanOrEqual(4 * MIN);
  });

  it("active player: first coach hired after 30–45 min (unlocked a little earlier, with the National League)", () => {
    expect(active.coachesUnlockedAt!).toBeLessThanOrEqual(active.firstCoachAt!);
    expect(active.firstCoachAt!).toBeGreaterThanOrEqual(30 * MIN);
    expect(active.firstCoachAt!).toBeLessThanOrEqual(45 * MIN);
  });

  it("active player: every league from the Local Club on takes 15–45 min (the Chess Café at least 5)", () => {
    const d = leagueDurations(active);
    expect(d[0]).toBeGreaterThanOrEqual(5 * MIN);
    expect(d[0]).toBeLessThanOrEqual(45 * MIN);
    for (const x of d.slice(1)) {
      expect(x).toBeGreaterThanOrEqual(15 * MIN);
      expect(x).toBeLessThanOrEqual(45 * MIN);
    }
  });

  it("active player: never more than 5 min without something useful to buy; the million after 3.5–5 h", () => {
    expect(active.longestNoBuyS).toBeLessThanOrEqual(5 * MIN);
    expect(active.millionAt).not.toBeNull();
    expect(active.millionAt!).toBeGreaterThanOrEqual(3.5 * HOUR);
    expect(active.millionAt!).toBeLessThanOrEqual(5 * HOUR);
    expect(active.final.mates).toBe(1_000_000);
    expect(Number.isFinite(active.final.gold)).toBe(true);
  });

  it("lazy player (half the clicks, no Brilliancies): the million within 7 h", () => {
    const lazy = simulate(LAZY_PLAYER, { maxHours: 8 });
    log(lazy);
    expect(lazy.millionAt).not.toBeNull();
    expect(lazy.millionAt!).toBeLessThanOrEqual(7 * HOUR);
    expect(lazy.millionAt!).toBeGreaterThanOrEqual(active.millionAt!);
  });

  it("idle-heavy player (buys every 5 min once coached) still progresses", () => {
    const idle = simulate(IDLE_PLAYER, { maxHours: 8 });
    log(idle);
    expect(idle.allCoachedAt).not.toBeNull();
    // Every boss falls, just later than for the active player.
    expect(idle.bossWinAt).toHaveLength(8);
    expect(idle.bossWinAt.every((t) => t !== null)).toBe(true);
    expect(idle.millionAt!).toBeGreaterThanOrEqual(active.millionAt!);
    expect(idle.millionAt!).toBeLessThanOrEqual(8 * HOUR);
  });
}, 60_000);
