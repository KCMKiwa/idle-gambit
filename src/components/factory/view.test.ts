import { describe, expect, it } from "vitest";
import { BOSS_TAUNTS, TAUNT_EVERY_MS, TAUNT_SHOW_MS, cardVariant, unlockList, formatAmount, formatPerSecond, formatPrice, formatSeconds, formatWhole, gridCells, tauntAt } from "./view";

describe("view helpers", () => {
  it("formats the counters with separators up to the billions", () => {
    expect(formatWhole(0)).toBe("0");
    expect(formatWhole(12_345.9)).toBe("12,345");
    expect(formatWhole(1_000_000)).toBe("1,000,000");
    expect(formatWhole(-3)).toBe("0");
    expect(formatWhole(2e12)).not.toContain(",");
  });

  it("shortens prices for the small buttons, rounded up to what is shown", () => {
    expect(formatPrice(950)).toBe("950");
    expect(formatPrice(5.75)).toBe("5.8");
    expect(formatPrice(5)).toBe("5");
    expect(formatPrice(100.2)).toBe("101");
    expect(formatPrice(45_678)).toBe("45.7K");
    expect(formatPrice(45_600)).toBe("45.6K");
    expect(formatPrice(123_456)).toBe("124K");
    expect(formatPrice(999_999)).toBe("1.00M");
    expect(formatPrice(1_234_001)).toBe("1.24M");
    expect(formatPrice(2_040_000)).toBe("2.04M");
    expect(formatPrice(245e6)).toBe("245M");
    expect(formatPrice(Infinity)).toBe("–");
  });

  it("formats amounts on one scale, floored: 1,234 → 12.3K → 4.56M", () => {
    expect(formatAmount(0)).toBe("0");
    expect(formatAmount(-0)).toBe("0");
    expect(formatAmount(-5)).toBe("0");
    expect(formatAmount(Number.NaN)).toBe("0");
    expect(formatAmount(0.25)).toBe("0.2");
    expect(formatAmount(1_234.9)).toBe("1,234");
    expect(formatAmount(12_345)).toBe("12.3K");
    expect(formatAmount(456_789)).toBe("456K");
    expect(formatAmount(4_567_890)).toBe("4.56M");
    expect(formatAmount(7.89e9)).toBe("7.89B");
  });

  it("never shows NaN, Infinity or a negative zero in a rate", () => {
    for (const v of [Number.NaN, Infinity, -Infinity, -0, -3]) expect(formatPerSecond(v)).toBe("+0 /s");
    expect(formatPerSecond(0.04)).toBe("+0.04 /s");
    expect(formatPerSecond(0.004)).toBe("+<0.01 /s");
    expect(formatPerSecond(0.25)).toBe("+0.2 /s");
    expect(formatPerSecond(12_345)).toBe("+12.3K /s");
  });

  it("formats rates and durations", () => {
    expect(formatPerSecond(-1)).toBe("+0 /s");
    expect(formatPerSecond(12)).toBe("+12 /s");
    expect(formatSeconds(45_000)).toBe("45 s");
    expect(formatSeconds(90_000)).toBe("1 min 30 s");
    expect(formatSeconds(120_000)).toBe("2 min");
  });

  it("lays the hall out: 1 large, 2 tall, 3–4 wide in 2×2, 5–8 small in 4×2", () => {
    expect([1, 2, 3, 4, 5, 8].map(cardVariant)).toEqual(["large", "tall", "wide", "wide", "small", "small"]);
    expect([1, 2, 3, 4, 5, 8].map(gridCells)).toEqual([1, 2, 4, 4, 8, 8]);
  });

  it("taunts for a few seconds of every cycle, in turn", () => {
    expect(tauntAt("pete", 0)).toBe(BOSS_TAUNTS.pete[0]);
    expect(tauntAt("pete", TAUNT_SHOW_MS)).toBeNull();
    expect(tauntAt("pete", TAUNT_EVERY_MS + 10)).toBe(BOSS_TAUNTS.pete[1]);
    expect(tauntAt("pete", -1)).toBeNull();
    for (const lines of Object.values(BOSS_TAUNTS)) expect(lines.length).toBeGreaterThanOrEqual(2);
  });

  it("lists unlocks with capitals and dots", () => {
    expect(unlockList("Knight, board 2")).toBe("Knight · Board 2");
    expect(unlockList("Rook, board 4, coaches")).toBe("Rook · Board 4 · Coaches");
    expect(unlockList("Board 7")).toBe("Board 7");
  });
});
