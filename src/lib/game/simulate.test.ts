import { describe, expect, it } from "vitest";
import { simulate } from "./simulate";

const MIN = 60;
const HOUR = 3600;

// Pacing targets of SPEC §7 and §12, checked with the scripted player (one exercise every 3 s,
// every 15th answer wrong, greedy buying, wins every exam once eligible, earns the needed chapter
// stars (a drill every 4 s, a clean line or endgame round per minute), plays 8-minute games
// (rivals 7 and 8 need two), promotes when stalled). It plays on after the Club Champion until
// the mission (100,000 checkmates) is complete.
describe("pacing simulation", () => {
  const result = simulate();
  const beforeWin = (r: typeof result) => r.promotionsAt.filter((t) => t <= (r.worldChampionAt ?? Infinity));

  it("first title in 2–6 min", () => {
    expect(result.firstTitleAt[1]).toBeGreaterThanOrEqual(2 * MIN);
    expect(result.firstTitleAt[1]).toBeLessThanOrEqual(6 * MIN);
  });

  it("title 3 in 15–45 min", () => {
    expect(result.firstTitleAt[3]).toBeGreaterThanOrEqual(15 * MIN);
    expect(result.firstTitleAt[3]).toBeLessThanOrEqual(45 * MIN);
  });

  it("first Promotion eligible in 45–120 min", () => {
    expect(result.promotionEligibleAt).not.toBeNull();
    expect(result.promotionEligibleAt!).toBeGreaterThanOrEqual(45 * MIN);
    expect(result.promotionEligibleAt!).toBeLessThanOrEqual(120 * MIN);
  });

  it("Club Champion in 4–12 h including 1–4 Promotions", () => {
    expect(result.worldChampionAt).not.toBeNull();
    expect(result.worldChampionAt!).toBeGreaterThanOrEqual(4 * HOUR);
    expect(result.worldChampionAt!).toBeLessThanOrEqual(12 * HOUR);
    expect(beforeWin(result).length).toBeGreaterThanOrEqual(1);
    expect(beforeWin(result).length).toBeLessThanOrEqual(4);
    expect(result.final.won).toBe(true);
  });

  it("the mission (100,000 checkmates) in 4–14 h and not before title 6", () => {
    expect(result.missionAt).not.toBeNull();
    expect(result.missionAt!).toBeGreaterThanOrEqual(4 * HOUR);
    expect(result.missionAt!).toBeLessThanOrEqual(14 * HOUR);
    expect(result.missionBestTitle!).toBeGreaterThanOrEqual(6);
    expect(result.missionAt!).toBeGreaterThan(result.firstTitleAt[6]);
    // Milestones arrive in order; the first one is the intro's guided checkmate.
    const times = [1, 10, 100, 1_000, 10_000, 100_000].map((m) => result.milestonesAt[m]);
    expect(times[0]).toBe(1);
    for (let i = 1; i < times.length; i++) expect(times[i]).toBeGreaterThanOrEqual(times[i - 1]);
  });

  it("rival games and chapters take time (8-minute games, two for rivals 7 and 8)", () => {
    expect(result.gameSeconds).toBeGreaterThanOrEqual(5 * 8 * 60);
    expect(result.chapterSeconds).toBeGreaterThan(0);
    for (const id of ["safety", "tactics", "mates", "principles", "italian", "e4e5", "qgd", "endgames"] as const) {
      expect(result.final.chapters[id].progress).toBeGreaterThan(0);
    }
  });

  it("titles arrive in order and every number stays finite", () => {
    const times = [1, 2, 3, 4, 5, 6, 7, 8].map((i) => result.firstTitleAt[i]);
    expect(times.every((t) => typeof t === "number")).toBe(true);
    for (let i = 1; i < times.length; i++) expect(times[i]).toBeGreaterThanOrEqual(times[i - 1]);
    expect(Number.isFinite(result.final.insight)).toBe(true);
    expect(Number.isFinite(result.final.stats.totalInsight)).toBe(true);
  });

  it.each([30, 60])("still meets the Club Champion and mission bounds when promoting after a %i min stall", (stall) => {
    const r = simulate({ promoteAfterStallMinutes: stall });
    expect(r.worldChampionAt!).toBeGreaterThanOrEqual(4 * HOUR);
    expect(r.worldChampionAt!).toBeLessThanOrEqual(12 * HOUR);
    expect(beforeWin(r).length).toBeGreaterThanOrEqual(1);
    expect(beforeWin(r).length).toBeLessThanOrEqual(4);
    expect(r.missionAt!).toBeGreaterThanOrEqual(4 * HOUR);
    expect(r.missionAt!).toBeLessThanOrEqual(14 * HOUR);
    expect(r.missionBestTitle!).toBeGreaterThanOrEqual(6);
  });
}, 60_000);
