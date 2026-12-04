// @vitest-environment node
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CHANNELS, MAX_ACHIEVEMENT_IDS, bridgePlatform, parseAchievementIds } from "./ipc.cjs";

describe("CHANNELS", () => {
  it("are repeated exactly in the sandboxed preload", () => {
    const preload = fs.readFileSync(path.join(__dirname, "..", "preload.cjs"), "utf8");
    for (const [key, channel] of Object.entries(CHANNELS)) {
      expect(preload, key).toContain(`${key}: "${channel}",`);
    }
    const declared = preload.match(/"idle-gambit:[a-z-]+"/g) ?? [];
    expect(new Set(declared)).toEqual(new Set(Object.values(CHANNELS).map((c) => `"${c}"`)));
  });

  it("are unique", () => {
    const values = Object.values(CHANNELS);
    expect(new Set(values).size).toBe(values.length);
  });
});

describe("parseAchievementIds", () => {
  it("keeps well-formed game ids once", () => {
    expect(parseAchievementIds(["first-solve", "titles-3", "first-solve"])).toEqual(["first-solve", "titles-3"]);
    expect(parseAchievementIds([])).toEqual([]);
  });

  it("drops entries that are not ids", () => {
    expect(parseAchievementIds(["ok", 5, null, "", "UPPER", "with space", "-dash", "a".repeat(65), { id: "x" }])).toEqual(["ok"]);
  });

  it("rejects anything that is not a small array", () => {
    expect(parseAchievementIds("first-solve")).toBeNull();
    expect(parseAchievementIds(undefined)).toBeNull();
    expect(parseAchievementIds({ 0: "a", length: 1 })).toBeNull();
    expect(parseAchievementIds(Array.from({ length: MAX_ACHIEVEMENT_IDS + 1 }, (_, i) => `a${i}`))).toBeNull();
  });
});

describe("bridgePlatform", () => {
  it("narrows process.platform", () => {
    expect(bridgePlatform("win32")).toBe("win32");
    expect(bridgePlatform("darwin")).toBe("darwin");
    expect(bridgePlatform("linux")).toBe("linux");
    expect(bridgePlatform("freebsd")).toBe("linux");
  });
});
