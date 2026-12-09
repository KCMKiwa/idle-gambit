import { describe, expect, it } from "vitest";
import { BOSS_NAME, HALL_OF_FAME, LEAGUES } from "./constants";
import { CHAPTER_LEAGUES, chapterView, newsOf } from "./chapterView";
import { LEAGUE_COLORS } from "./leagueColors";

describe("chapterView", () => {
  it("opens the Park Bench with the hand and the pawns", () => {
    const v = chapterView(0)!;
    expect(v.title).toBe("LEAGUE 1 OF 8");
    expect(v.name).toBe("Park Bench");
    expect(v.goal).toBe("Goal: 10 checkmates");
    expect(v.bossId).toBe("pete");
    expect(v.bossName).toBe(BOSS_NAME.pete);
    expect(v.newLine).toBe("New: your hand · pawns");
  });

  it("names league 3 as in the spec: gate, boss and the unlocks of the boss beaten before", () => {
    const v = chapterView(2)!;
    expect(v.title).toBe("LEAGUE 3 OF 8");
    expect(v.name).toBe("Local Club");
    expect(v.goal).toBe("Goal: 1,000 checkmates");
    expect(v.bossId).toBe("bianca");
    expect(v.news).toEqual(["bishops", "Simul", "Brilliant moves"]);
    expect(v.newLine).toBe("New: bishops · Simul · Brilliant moves");
  });

  it("has a card for every league of the road, each with its colours and a non-empty news line", () => {
    expect(CHAPTER_LEAGUES).toBe(8);
    for (let l = 0; l < LEAGUES.length; l++) {
      const v = chapterView(l)!;
      expect(v.league).toBe(l);
      expect(v.title).toBe(`LEAGUE ${l + 1} OF 8`);
      expect(v.felt).toEqual(LEAGUE_COLORS[l].felt);
      expect(v.accent).toMatch(/^#[0-9a-f]{6}$/);
      expect(v.newLine.startsWith("New: ")).toBe(true);
      expect(v.news.every((n) => n.length > 0 && !n.includes(","))).toBe(true);
    }
    expect(chapterView(1)!.news).toEqual(["knights"]);
    expect(chapterView(3)!.news).toEqual(["rooks", "your first coaches"]);
    expect(chapterView(4)!.news).toEqual(["the queen"]);
    expect(chapterView(7)!.goal).toBe("Goal: 1,000,000 checkmates");
  });

  it("has no chapter for the Hall of Fame or nonsense", () => {
    expect(chapterView(HALL_OF_FAME)).toBeNull();
    expect(chapterView(-1)).toBeNull();
    expect(chapterView(Number.NaN)).toBeNull();
    expect(chapterView(2.7)!.league).toBe(2);
  });

  it("splits unlock lines into items", () => {
    expect(newsOf("bishops, Simul and Brilliant moves")).toEqual(["bishops", "Simul", "Brilliant moves"]);
    expect(newsOf("the queen joins your army")).toEqual(["the queen"]);
    expect(newsOf("")).toEqual([]);
  });
});
