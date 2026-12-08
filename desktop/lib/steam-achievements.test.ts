// @vitest-environment node
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ACHIEVEMENT_IDS, ACHIEVEMENTS } from "../../src/lib/factory/achievements";
import { renderAchievementsTable } from "../../steam/scripts/achievements.cjs";
import { GAME_ACHIEVEMENT_IDS, STEAM_API_NAME, STEAM_API_NAMES, steamApiNameFor, toSteamApiName } from "./steam-achievements.cjs";

describe("toSteamApiName", () => {
  it("turns a game id into upper snake case", () => {
    expect(toSteamApiName("first-pawn")).toBe("FIRST_PAWN");
    expect(toSteamApiName("checks-blocked-25")).toBe("CHECKS_BLOCKED_25");
    expect(toSteamApiName("boards-8")).toBe("BOARDS_8");
  });

  it("rejects what cannot become a valid API name", () => {
    expect(toSteamApiName("")).toBeNull();
    expect(toSteamApiName("5-in-a-row")).toBeNull();
    expect(toSteamApiName("with space")).toBeNull();
    expect(toSteamApiName("ümlaut")).toBeNull();
    expect(toSteamApiName(42)).toBeNull();
  });
});

describe("STEAM_API_NAMES", () => {
  it("lists exactly the achievements of src/lib/factory/achievements.ts (version 3), in order", () => {
    expect([...GAME_ACHIEVEMENT_IDS]).toEqual([...ACHIEVEMENT_IDS]);
    expect(GAME_ACHIEVEMENT_IDS).toHaveLength(35);
  });

  it("maps every game id to a valid Steam API name", () => {
    for (const id of ACHIEVEMENT_IDS) {
      const name = steamApiNameFor(id);
      expect(name, id).not.toBeNull();
      expect(name, id).toMatch(STEAM_API_NAME);
      expect(name, id).toBe(id.replace(/-/g, "_").toUpperCase());
    }
  });

  it("has unique API names", () => {
    const names = Object.values(STEAM_API_NAMES);
    expect(new Set(names).size).toBe(names.length);
  });

  it("steam/achievements.md is up to date (regenerate: node steam/scripts/achievements.cjs)", async () => {
    const table = renderAchievementsTable(ACHIEVEMENTS, steamApiNameFor);
    await expect(table).toMatchFileSnapshot(path.join(__dirname, "..", "..", "steam", "achievements.md"));
  });

  it("ignores unknown ids", () => {
    expect(steamApiNameFor("not-an-achievement")).toBeNull();
    expect(steamApiNameFor("constructor")).toBeNull();
    expect(steamApiNameFor("__proto__")).toBeNull();
    expect(steamApiNameFor(undefined)).toBeNull();
  });
});
