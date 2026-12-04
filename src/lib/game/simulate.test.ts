import { describe, expect, it } from "vitest";
import { simulate } from "./simulate";

const MIN = 60;
const HOUR = 3600;

// Pacing targets of SPEC §7, checked with the scripted player (one exercise every 3 s, every 15th
// answer wrong, greedy buying, wins every match once eligible, promotes when stalled).
describe("pacing simulation", () => {
  const result = simulate();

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

  it("World Champion in 4–12 h including 1–4 Promotions", () => {
    expect(result.worldChampionAt).not.toBeNull();
    expect(result.worldChampionAt!).toBeGreaterThanOrEqual(4 * HOUR);
    expect(result.worldChampionAt!).toBeLessThanOrEqual(12 * HOUR);
    expect(result.promotionsAt.length).toBeGreaterThanOrEqual(1);
    expect(result.promotionsAt.length).toBeLessThanOrEqual(4);
    expect(result.final.won).toBe(true);
  });

  it("titles arrive in order and every number stays finite", () => {
    const times = [1, 2, 3, 4, 5, 6, 7, 8].map((i) => result.firstTitleAt[i]);
    expect(times.every((t) => typeof t === "number")).toBe(true);
    for (let i = 1; i < times.length; i++) expect(times[i]).toBeGreaterThanOrEqual(times[i - 1]);
    expect(Number.isFinite(result.final.insight)).toBe(true);
    expect(Number.isFinite(result.final.stats.totalInsight)).toBe(true);
  });

  it.each([30, 60])("still meets the World Champion bounds when promoting after a %i min stall", (stall) => {
    const r = simulate({ promoteAfterStallMinutes: stall });
    expect(r.worldChampionAt!).toBeGreaterThanOrEqual(4 * HOUR);
    expect(r.worldChampionAt!).toBeLessThanOrEqual(12 * HOUR);
    expect(r.promotionsAt.length).toBeGreaterThanOrEqual(1);
    expect(r.promotionsAt.length).toBeLessThanOrEqual(4);
  });
}, 60_000);
