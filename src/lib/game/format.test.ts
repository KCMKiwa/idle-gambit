import { describe, expect, it } from "vitest";
import { formatDuration, formatMultiplier, formatNumber, formatRate } from "./format";

describe("formatNumber", () => {
  it.each([
    [0, "0"],
    [0.2, "0.2"],
    [0.25, "0.2"],
    [1, "1"],
    [9.99, "9.9"],
    [5.0, "5"],
    [10, "10"],
    [14.99, "14"],
    [999, "999"],
    [1234, "1,234"],
    [12345.6, "12,345"],
    [999_999.9, "999,999"],
    [1e6, "1.00M"],
    [1_234_567, "1.23M"],
    [1_150_000, "1.15M"],
    [12_345_678, "12.3M"],
    [123_456_789, "123M"],
    [999_999_999, "999M"],
    [1e9, "1.00B"],
    [4.56e10, "45.6B"],
    [7.891e14, "789T"],
    [1e15, "1.00Qa"],
    [2.5e18, "2.50Qi"],
    [9.999e20, "999Qi"],
    [1e21, "1.00e21"],
    [1.234e21, "1.23e21"],
    [5.6789e100, "5.67e100"],
    [-1234, "-1,234"],
    [-0.01, "0"],
    [NaN, "0"],
    [Infinity, "∞"],
  ])("%s → %s", (value, expected) => {
    expect(formatNumber(value)).toBe(expected);
  });
});

describe("formatRate / formatMultiplier", () => {
  it("formats rates and multipliers", () => {
    expect(formatRate(0.2)).toBe("0.2 /s");
    expect(formatRate(1.5e6)).toBe("1.50M /s");
    expect(formatMultiplier(2)).toBe("×2");
    expect(formatMultiplier(1.25)).toBe("×1.25");
    expect(formatMultiplier(1.5e6)).toBe("×1.50M");
  });
});

describe("formatDuration", () => {
  it.each([
    [0, "0s"],
    [-5000, "0s"],
    [NaN, "0s"],
    [999, "0s"],
    [45_000, "45s"],
    [60_000, "1m"],
    [725_000, "12m 5s"],
    [3_600_000, "1h"],
    [4_980_000, "1h 23m"],
    [86_400_000, "1d"],
    [100_800_000, "1d 4h"],
  ])("%s ms → %s", (ms, expected) => {
    expect(formatDuration(ms)).toBe(expected);
  });
});
