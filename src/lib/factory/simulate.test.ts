import { describe, expect, it } from "vitest";
import { FINAL_LEAGUE, MILLION } from "./constants";
import { ACTIVE_PLAYER, IDLE_PLAYER, LAZY_PLAYER, formatTimeline, simulate, type SimResult } from "./simulate";

const MIN = 60;
const HOUR = 3600;

// Loose guard rails around the pacing of SPEC §15.11 (the numbers are provisional: task 35 tunes
// them). Print the timelines with
// `FACTORY_TIMELINE=1 npx vitest run src/lib/factory/simulate.test.ts --silent=false`.
function log(r: SimResult): void {
  if (process.env.FACTORY_TIMELINE) console.info(formatTimeline(r));
}

/** Seconds each league lasted (league 0..7). */
function leagueDurations(r: SimResult): number[] {
  return r.leagueEndAt.slice(0, FINAL_LEAGUE + 1).map((end, l) => (end ?? Infinity) - (l > 0 ? (r.leagueEndAt[l - 1] ?? 0) : 0));
}

const started = performance.now();
const active = simulate(ACTIVE_PLAYER, { maxHours: 8 });
const activeWallMs = performance.now() - started;
const lazy = simulate(LAZY_PLAYER, { maxHours: 10 });
const idle = simulate(IDLE_PLAYER, { maxHours: 12 });
for (const r of [active, lazy, idle]) log(r);

describe("pacing simulation: the active player (5 hits/s, holds the button)", () => {
  it("runs in under 20 seconds", () => {
    expect(activeWallMs).toBeLessThan(20_000);
  });

  it("the first capture at once, the first checkmate and purchase within a minute", () => {
    expect(active.firstCaptureAt!).toBeLessThanOrEqual(2);
    expect(active.firstMateAt!).toBeLessThanOrEqual(30);
    expect(active.firstPurchaseAt!).toBeLessThanOrEqual(MIN);
    expect(active.firstRecruitAt!).toBeLessThanOrEqual(2 * MIN);
  });

  it("reaches the million in 1.5–6 hours", () => {
    expect(active.millionAt).not.toBeNull();
    expect(active.millionAt!).toBeGreaterThanOrEqual(1.5 * HOUR);
    expect(active.millionAt!).toBeLessThanOrEqual(6 * HOUR);
    expect(active.final.mates).toBeGreaterThanOrEqual(MILLION);
  });

  it("no league stalls; every boss falls within 3 tries", () => {
    const d = leagueDurations(active);
    for (let l = 0; l <= FINAL_LEAGUE; l++) {
      expect(d[l], `league ${l}`).toBeLessThanOrEqual(1.5 * HOUR);
      expect(active.bossTries[l], `league ${l}`).toBeGreaterThanOrEqual(1);
      expect(active.bossTries[l], `league ${l}`).toBeLessThanOrEqual(3);
      expect(active.purchasesByLeague[l], `league ${l}`).toBeGreaterThanOrEqual(1);
    }
  });

  it("buys tree levels as it goes: recruits early, several purchases a minute in the Park Bench", () => {
    const earlyRecruits = active.nodeBuys.filter((b) => b.t <= active.leagueEndAt[1]! && b.id.startsWith("recruit-"));
    expect(earlyRecruits.length).toBeGreaterThanOrEqual(3);
    expect(active.purchasesPerMinute[0]).toBeGreaterThanOrEqual(3);
  });

  it("games stay short and the hand matters", () => {
    for (let l = 0; l <= FINAL_LEAGUE; l++) {
      expect(active.avgGameS[l]!, `league ${l}`).toBeLessThanOrEqual(30);
      expect(active.handShare[l]!, `league ${l}`).toBeGreaterThan(0.2);
    }
  });
});

describe("pacing simulation: the lazy player (1 hit/s) and the idle player (no hand after league 1)", () => {
  it("the lazy player beats every boss and reaches the million within 10 hours", () => {
    expect(lazy.millionAt).not.toBeNull();
    expect(lazy.millionAt!).toBeGreaterThan(active.millionAt!);
    for (let l = 0; l <= FINAL_LEAGUE; l++) expect(lazy.bossTries[l], `league ${l}`).toBeLessThanOrEqual(5);
  });

  it("the idle player beats every boss too: the army and the coaches carry the game", () => {
    expect(idle.millionAt).not.toBeNull();
    for (let l = 0; l <= FINAL_LEAGUE; l++) expect(idle.bossTries[l], `league ${l}`).toBeLessThanOrEqual(8);
    // After league 1 only the Ghost Hand clicks: the army does most of the damage.
    for (let l = 3; l <= FINAL_LEAGUE; l++) expect(idle.handShare[l]!, `league ${l}`).toBeLessThan(0.6);
  });
});

describe("simulate", () => {
  it("is deterministic for a profile and its seed", () => {
    const a = simulate(LAZY_PLAYER, { maxHours: 0.05 });
    const b = simulate(LAZY_PLAYER, { maxHours: 0.05 });
    expect(a.final).toEqual(b.final);
    expect(a.nodeBuys).toEqual(b.nodeBuys);
    expect(formatTimeline(a)).toContain("lazy:");
  });

  it("goes on from a given state", () => {
    const from = active.final;
    const more = simulate(ACTIVE_PLAYER, { from, maxHours: 0.02 });
    expect(more.final.stats.timePlayedMs).toBeGreaterThan(from.stats.timePlayedMs);
  });
});
