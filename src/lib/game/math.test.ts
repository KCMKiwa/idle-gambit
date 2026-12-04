import { describe, expect, it } from "vitest";
import { MAX_VALUE } from "./constants";
import {
  bulkCost,
  clampAmount,
  crownsFor,
  eloFor,
  masteryLevelFor,
  masteryProgressFor,
  masteryThreshold,
  maxAffordable,
  milestoneMultiplier,
  nextMilestone,
  runInsightForElo,
} from "./math";
import { RIVALS } from "./constants";

describe("Elo", () => {
  it("starts at 400 and follows floor(400 + 37.5·log10(1 + r/20))", () => {
    expect(eloFor(0)).toBe(400);
    expect(eloFor(20 * (Math.pow(10, 50 / 37.5) - 1))).toBe(450);
    expect(eloFor(1e6)).toBe(Math.floor(400 + 37.5 * Math.log10(1 + 1e6 / 20)));
  });

  it("round-trips with runInsightForElo at every rival threshold", () => {
    for (const elo of [450, 525, 600, 675, 750, 825, 900, 1000]) {
      const r = runInsightForElo(elo);
      expect(eloFor(r)).toBe(elo);
      expect(eloFor(r * 0.99)).toBe(elo - 1);
    }
  });

  it("keeps every rival's run Insight requirement of version 1 (pacing does not move)", () => {
    // Version 1: Elo 600 … 2800 with scale 150; version 2: 450 … 1000 with scale 37.5.
    const v1 = (elo: number) => 20 * (Math.pow(10, (elo - 400) / 150) - 1);
    const pairs: [number, number][] = [[450, 600], [525, 900], [600, 1200], [675, 1500], [750, 1800], [825, 2100], [900, 2400], [1000, 2800]];
    for (const [now, before] of pairs) expect(runInsightForElo(now)).toBe(v1(before));
    expect(RIVALS.map((r) => r.elo)).toEqual(pairs.map(([now]) => now));
  });

  it("is safe for bad input", () => {
    expect(eloFor(-5)).toBe(400);
    expect(eloFor(NaN)).toBe(400);
    expect(Number.isFinite(eloFor(Infinity))).toBe(true);
  });
});

describe("mastery", () => {
  it("level L needs 5·L·(L+1)/2 solves", () => {
    expect([1, 2, 3, 4, 5].map(masteryThreshold)).toEqual([5, 15, 30, 50, 75]);
    expect(masteryLevelFor(0)).toBe(0);
    expect(masteryLevelFor(4)).toBe(0);
    expect(masteryLevelFor(5)).toBe(1);
    expect(masteryLevelFor(14)).toBe(1);
    expect(masteryLevelFor(15)).toBe(2);
    expect(masteryLevelFor(75)).toBe(5);
    for (let L = 0; L < 300; L++) {
      expect(masteryLevelFor(masteryThreshold(L))).toBe(L);
      if (L > 0) expect(masteryLevelFor(masteryThreshold(L) - 1)).toBe(L - 1);
    }
  });

  it("reports progress to the next level", () => {
    expect(masteryProgressFor(10)).toEqual({ level: 1, points: 10, levelStart: 5, nextAt: 15, fraction: 0.5 });
    expect(masteryProgressFor(-3).level).toBe(0);
  });
});

describe("students", () => {
  it("milestones double at 10, 25, 50, 100, 150, 200", () => {
    expect(milestoneMultiplier(9)).toBe(1);
    expect(milestoneMultiplier(10)).toBe(2);
    expect(milestoneMultiplier(25)).toBe(4);
    expect(milestoneMultiplier(199)).toBe(32);
    expect(milestoneMultiplier(200)).toBe(64);
    expect(milestoneMultiplier(5000)).toBe(64);
    expect(nextMilestone(0)).toBe(10);
    expect(nextMilestone(100)).toBe(150);
    expect(nextMilestone(200)).toBeNull();
  });

  it("bulk cost is the geometric sum of base·1.15^owned", () => {
    expect(bulkCost(15, 0, 1)).toBeCloseTo(15);
    expect(bulkCost(15, 1, 1)).toBeCloseTo(17.25);
    let sum = 0;
    for (let i = 0; i < 10; i++) sum += 15 * Math.pow(1.15, 3 + i);
    expect(bulkCost(15, 3, 10)).toBeCloseTo(sum, 6);
    expect(bulkCost(15, 3, 0)).toBe(0);
  });

  it("max affordable is exact and finite", () => {
    for (const budget of [0, 14.99, 15, 32.25, 33, 1000, 1e9, 1e50]) {
      const n = maxAffordable(15, 0, budget);
      expect(bulkCost(15, 0, n)).toBeLessThanOrEqual(budget);
      expect(bulkCost(15, 0, n + 1)).toBeGreaterThan(budget);
    }
    expect(maxAffordable(15, 0, 15)).toBe(1);
    expect(maxAffordable(15, 0, 32.25)).toBe(2);
    const huge = maxAffordable(15, 0, MAX_VALUE);
    expect(Number.isFinite(huge)).toBe(true);
    expect(huge).toBeGreaterThan(4000);
  });

  it("never returns NaN/Infinity counts for absurd inputs", () => {
    expect(maxAffordable(15, 1e6, 1e300)).toBe(0);
    expect(maxAffordable(15, 0, NaN)).toBe(0);
    expect(maxAffordable(15, 0, Infinity)).toBe(0);
    expect(bulkCost(15, 1e6, 1)).toBe(Infinity);
  });
});

describe("crowns and clamping", () => {
  it("crowns = floor(sqrt(r / divisor))", () => {
    expect(crownsFor(0, 1e8)).toBe(0);
    expect(crownsFor(1e8, 1e8)).toBe(1);
    expect(crownsFor(4e8 - 1, 1e8)).toBe(1);
    expect(crownsFor(4e8, 1e8)).toBe(2);
    expect(crownsFor(1e10, 1e8)).toBe(10);
  });

  it("clampAmount keeps numbers finite and non-negative", () => {
    expect(clampAmount(NaN)).toBe(0);
    expect(clampAmount(-1)).toBe(0);
    expect(clampAmount(Infinity)).toBe(MAX_VALUE);
    expect(clampAmount(5)).toBe(5);
  });
});
