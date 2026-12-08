import { describe, expect, it } from "vitest";
import { formatAmount, formatCompact, formatPerSecond, formatPrice, formatWhole } from "./view";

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

  it("formats rates", () => {
    expect(formatPerSecond(-1)).toBe("+0 /s");
    expect(formatPerSecond(12)).toBe("+12 /s");
  });

  it("compact counts for tight lines, floored", () => {
    expect(formatCompact(0)).toBe("0");
    expect(formatCompact(Number.NaN)).toBe("0");
    expect(formatCompact(950)).toBe("950");
    expect(formatCompact(9_999)).toBe("9,999");
    expect(formatCompact(12_345)).toBe("12.3K");
    expect(formatCompact(182_449)).toBe("182.4K");
    expect(formatCompact(250_000)).toBe("250K");
    expect(formatCompact(999_999)).toBe("999.9K");
    expect(formatCompact(1_000_000)).toBe("1M");
    expect(formatCompact(4_567_000_000)).toBe("4.56B");
    for (const v of [1_136, 52_345, 700_263, 1_000_197, 3.3e13]) expect(formatCompact(v).length).toBeLessThanOrEqual(7);
  });
});
