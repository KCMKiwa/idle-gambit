import { describe, expect, it } from "vitest";
import { ACHIEVEMENTS, ACHIEVEMENT_IDS, achievementById, achievementRows, isAchievementId, pendingAchievements } from "./achievements";
import { reduce } from "./reducer";
import { atLeague, makeState } from "./testing";

describe("achievements", () => {
  it("about 20, unique stable kebab-case ids, all with text", () => {
    expect(ACHIEVEMENTS.length).toBeGreaterThanOrEqual(18);
    expect(ACHIEVEMENTS.length).toBeLessThanOrEqual(26);
    expect(new Set(ACHIEVEMENT_IDS).size).toBe(ACHIEVEMENT_IDS.length);
    for (const a of ACHIEVEMENTS) {
      expect(a.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(a.name.length).toBeGreaterThan(0);
      expect(a.description.length).toBeGreaterThan(0);
      expect(achievementById(a.id)).toBe(a);
    }
    expect(isAchievementId("first-pawn")).toBe(true);
    expect(isAchievementId("first-solve")).toBe(false);
  });

  it("a new game has none; conditions spread over the whole game", () => {
    expect(pendingAchievements(makeState())).toEqual([]);
    const ids = (s: ReturnType<typeof makeState>) => pendingAchievements(s).map((a) => a.id);
    expect(ids(atLeague(1))).toEqual(expect.arrayContaining(["first-checkmate", "beat-pete"]));
    expect(ids(atLeague(3))).toEqual(expect.arrayContaining(["beat-bianca", "boards-4", "mates-1000"]));
    expect(ids(atLeague(7))).toEqual(expect.arrayContaining(["beat-zug", "boards-8", "mates-100000"]));
    expect(ids(atLeague(7))).not.toContain("one-million");
    expect(ids(atLeague(8, { wonAtMs: 1 }))).toContain("one-million");
    const stats = { ...makeState().stats, checksBlocked: 25, flawlessWins: 1, brilliancySolved: 10, goldenKnights: 1 };
    expect(ids(makeState({ stats }))).toEqual(
      expect.arrayContaining(["checks-blocked-25", "flawless-boss", "first-brilliancy", "brilliancies-10", "golden-knight"]),
    );
    const coach = atLeague(3);
    expect(ids({ ...coach, boards: coach.boards.map((b, i) => ({ ...b, coach: i === 0 })) })).toContain("first-coach");
    expect(ids({ ...atLeague(5), foreman: true })).toContain("foreman");
  });

  it("the reducer awards each once, in table order, with a toast", () => {
    let s = reduce(makeState(), { type: "carve", now: 0 });
    expect(s.achievements).toEqual(["first-pawn"]);
    s = reduce(s, { type: "carve", now: 0 });
    expect(s.achievements).toEqual(["first-pawn"]);
    expect(s.toasts.filter((t) => t.kind === "achievement")).toHaveLength(1);
    const rows = achievementRows(s);
    expect(rows.find((r) => r.id === "first-pawn")!.earned).toBe(true);
    expect(rows.filter((r) => r.earned)).toHaveLength(1);
  });
});
