import { describe, expect, it } from "vitest";
import { FINAL_LEAGUE } from "./constants";
import { reduce } from "./reducer";
import { ACTIVE_PLAYER, IDLE_PLAYER, LAZY_PLAYER, MASTERY_PICK, formatTimeline, simulate, simulateTwoSeasons, type SimResult } from "./simulate";
import { createInitialState } from "./state";
import { nodeById } from "./tree";

const MIN = 60;
const HOUR = 3600;

// Pacing targets of SPEC §14.7 (and what is left of §13.3), checked with the scripted players
// (coarse 1 s steps, 0.2 s in boss fights). Print the timelines with
// `FACTORY_TIMELINE=1 npx vitest run src/lib/factory/simulate.test.ts --silent=false`.
function log(r: SimResult | null): void {
  if (r && process.env.FACTORY_TIMELINE) console.info(formatTimeline(r));
}

/** League durations from the boss win times (league 0..7). */
function leagueDurations(r: SimResult): number[] {
  const out: number[] = [];
  for (let i = 0; i < 8; i++) out.push((r.bossWinAt[i] ?? Infinity) - (i > 0 ? (r.bossWinAt[i - 1] ?? 0) : 0));
  return out;
}

describe("pacing simulation (long run)", () => {
  const [active, season2] = simulateTwoSeasons(ACTIVE_PLAYER);
  log(active);
  log(season2);

  it("active player: first checkmate within 20 s, Pete after 1–3 min, the first tree nodes in the Park Bench", () => {
    expect(active.firstMateAt!).toBeLessThanOrEqual(20);
    expect(active.bossWinAt[0]!).toBeGreaterThanOrEqual(1 * MIN);
    expect(active.bossWinAt[0]!).toBeLessThanOrEqual(3 * MIN);
    const early = active.nodeBuys.filter((b) => b.t <= 2 * MIN && !nodeById(b.id).mastery);
    expect(early.length).toBeGreaterThanOrEqual(3);
  });

  it("active player: at least 4 purchases a minute in leagues 0 and 1, 4 tree levels before Pete and 10 before Sir Knightley", () => {
    const d = leagueDurations(active);
    expect(active.purchasesByLeague[0] / (d[0] / MIN)).toBeGreaterThanOrEqual(4);
    expect(active.purchasesByLeague[1] / (d[1] / MIN)).toBeGreaterThanOrEqual(4);
    const treeLevelsBy = (t: number) => active.nodeBuys.filter((b) => b.t <= t && !nodeById(b.id).mastery).length;
    expect(treeLevelsBy(active.bossWinAt[0]!)).toBeGreaterThanOrEqual(4);
    expect(treeLevelsBy(active.bossWinAt[1]!)).toBeGreaterThanOrEqual(10);
  });

  it("active player: guard rails around the measured stretches without a purchase (SPEC §14.7: 90 s and 3 min on this seed)", () => {
    for (let l = 0; l <= FINAL_LEAGUE; l++) {
      expect(active.longestNoBuyByLeague[l], `league ${l}`).toBeLessThanOrEqual(l < 2 ? 2 * MIN : 4 * MIN);
    }
    expect(active.longestNoBuyS).toBeLessThanOrEqual(4 * MIN);
  });

  it("active player: the first season's million within the guard rails 2 h 30 min – 3 h 45 min, the last league within 50 min", () => {
    expect(active.millionAt).not.toBeNull();
    expect(active.millionAt!).toBeGreaterThanOrEqual(2.5 * HOUR);
    expect(active.millionAt!).toBeLessThanOrEqual(3.75 * HOUR);
    expect(leagueDurations(active)[FINAL_LEAGUE]).toBeLessThanOrEqual(50 * MIN);
    expect(active.final.mates).toBe(1_000_000);
    expect(Number.isFinite(active.final.gold)).toBe(true);
    expect(active.bossLosses).toBe(0);
  });

  it("active player: a purchase at least once a minute on average in every league, never 2 min with nothing affordable before the last", () => {
    const d = leagueDurations(active);
    for (let l = 0; l <= FINAL_LEAGUE; l++) expect(active.purchasesByLeague[l] / (d[l] / MIN)).toBeGreaterThanOrEqual(1);
    expect(active.purchases / (active.millionAt! / MIN)).toBeGreaterThanOrEqual(1);
    expect(active.longestUnaffordableS).toBeLessThanOrEqual(2 * MIN);
  });

  it("active player: most of the tree gets bought, coaches come with Bianca", () => {
    expect(active.nodeBuys.length).toBeGreaterThanOrEqual(150);
    expect(active.firstCoachAt!).toBeGreaterThanOrEqual(active.coachesUnlockedAt!);
    expect(active.firstCoachAt!).toBeLessThanOrEqual(active.coachesUnlockedAt! + 5 * MIN);
  });

  it("season 2 with the Mastery pick takes at most 70 % of the first season", () => {
    expect(season2).not.toBeNull();
    expect(season2!.season).toBe(2);
    expect(season2!.millionAt).not.toBeNull();
    expect(season2!.millionAt!).toBeLessThanOrEqual(0.7 * active.millionAt!);
    expect(season2!.final.season.records.map((r) => r.season)).toEqual([1, 2]);
    expect(MASTERY_PICK.some((id) => (season2!.final.upgrades[id] ?? 0) > 0)).toBe(true);
  });

  it("lazy player (half the clicks, Tempo left to cool, no Brilliancies): slower, the million within 5 h", () => {
    const lazy = simulate(LAZY_PLAYER, { maxHours: 6 });
    log(lazy);
    expect(lazy.millionAt).not.toBeNull();
    expect(lazy.millionAt!).toBeGreaterThanOrEqual(active.millionAt!);
    expect(lazy.millionAt!).toBeLessThanOrEqual(5 * HOUR);
  });

  it("idle-heavy player (looks in every 5 min once coached) still beats every boss within 7 h", () => {
    const idle = simulate(IDLE_PLAYER, { maxHours: 7 });
    log(idle);
    expect(idle.allCoachedAt).not.toBeNull();
    expect(idle.bossWinAt.every((t) => t !== null)).toBe(true);
    expect(idle.millionAt!).toBeGreaterThanOrEqual(active.millionAt!);
  });
}, 120_000);

describe("simulate (short runs)", () => {
  it("is deterministic and stops after a boss when asked", () => {
    const a = simulate(ACTIVE_PLAYER, { stopAfterBoss: 0 });
    const b = simulate(ACTIVE_PLAYER, { stopAfterBoss: 0 });
    expect(a.bossWinAt[0]).not.toBeNull();
    expect(a.bossWinAt[1]).toBeNull();
    expect(b.final).toEqual(a.final);
    expect(formatTimeline(a)).toContain("boss 0 beaten");
  });

  it("plays on from a given state and counts its time from there", () => {
    const from = reduce(createInitialState(50_000, 9), { type: "introDone" });
    const r = simulate(ACTIVE_PLAYER, { from, stopAfterBoss: 0 });
    expect(r.bossWinAt[0]!).toBeLessThanOrEqual(3 * MIN);
    expect(r.final.lastSeen).toBeGreaterThan(50_000);
  });
});
