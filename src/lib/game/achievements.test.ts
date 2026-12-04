import { describe, expect, it } from "vitest";
import { LESSON_IDS } from "../lessonIds";
import { ACHIEVEMENTS, achievementRows, isAchievementId, pendingAchievements } from "./achievements";
import { createInitialState } from "./state";
import type { AchievementId, GameState } from "./types";

function make(edit: (s: GameState) => void): GameState {
  const s = JSON.parse(JSON.stringify(createInitialState(0))) as GameState;
  edit(s);
  return s;
}

describe("achievements", () => {
  it("has ~20 stable, unique ids", () => {
    expect(ACHIEVEMENTS.length).toBe(24);
    expect(ACHIEVEMENTS.map((a) => a.id)).toEqual([
      "first-solve",
      "solves-10",
      "solves-100",
      "solves-1000",
      "combo-10",
      "combo-25",
      "first-student",
      "students-100",
      "students-1000",
      "title-1",
      "title-2",
      "title-3",
      "title-4",
      "title-5",
      "title-6",
      "title-7",
      "perfect-match",
      "first-promotion",
      "crowns-10",
      "mastery-all-5",
      "world-champion",
      "first-checkmate",
      "checkmates-1000",
      "checkmates-100000",
    ]);
    expect(isAchievementId("title-3")).toBe(true);
    expect(isAchievementId("title-8")).toBe(false);
  });

  it.each<[AchievementId, (s: GameState) => void]>([
    ["first-solve", (s) => (s.stats.manualSolves = 1)],
    ["solves-1000", (s) => (s.stats.manualSolves = 1000)],
    ["combo-25", (s) => (s.stats.bestCombo = 25)],
    ["first-student", (s) => (s.stats.studentsHired = 1)],
    ["students-100", (s) => {
      s.lessons.pawn.students = 60;
      s.lessons.rook.students = 40;
    }],
    ["title-4", (s) => (s.bestTitle = 4)],
    ["perfect-match", (s) => (s.stats.perfectMatches = 1)],
    ["first-promotion", (s) => (s.stats.promotions = 1)],
    ["crowns-10", (s) => (s.crownsEarned = 10)],
    ["mastery-all-5", (s) => LESSON_IDS.forEach((id) => (s.lessons[id].mastery = 75))],
    ["world-champion", (s) => (s.won = true)],
    ["first-checkmate", (s) => (s.stats.checkmates = 1)],
    ["checkmates-1000", (s) => (s.stats.checkmates = 1000.2)],
    ["checkmates-100000", (s) => (s.stats.checkmates = 100_000)],
  ])("%s unlocks on its condition", (id, edit) => {
    expect(pendingAchievements(make(() => {}))).not.toContain(id);
    expect(pendingAchievements(make(edit))).toContain(id);
  });

  it("names follow the version 2 titles; checkmate achievements count whole checkmates", () => {
    const name = (id: string) => ACHIEVEMENTS.find((a) => a.id === id)!.name;
    expect(name("world-champion")).toBe("Club Champion");
    expect(name("title-1")).toBe("Beginner");
    expect(name("title-7")).toBe("Tournament Player");
    expect(pendingAchievements(make((s) => (s.stats.checkmates = 0.99)))).not.toContain("first-checkmate");
    expect(pendingAchievements(make((s) => (s.stats.checkmates = 999.9)))).not.toContain("checkmates-1000");
  });

  it("mastery-all-5 needs every lesson", () => {
    const s = make((s) => LESSON_IDS.slice(1).forEach((id) => (s.lessons[id].mastery = 75)));
    expect(pendingAchievements(s)).not.toContain("mastery-all-5");
  });

  it("already recorded achievements are not pending again", () => {
    const s = make((s) => {
      s.stats.manualSolves = 1;
      s.achievements = ["first-solve"];
    });
    expect(pendingAchievements(s)).toEqual([]);
    expect(achievementRows(s).filter((r) => r.unlocked).map((r) => r.def.id)).toEqual(["first-solve"]);
  });
});
