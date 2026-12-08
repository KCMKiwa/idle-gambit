import { describe, expect, it } from "vitest";
import { ACHIEVEMENTS, ACHIEVEMENT_IDS, achievementById, achievementRows, isAchievementId, pendingAchievements } from "./achievements";
import { reduce } from "./reducer";
import { atLeague, makeState } from "./testing";

describe("achievements", () => {
  it("the 25 of version 3.0 plus 10 for the Opening Tree, unique stable kebab-case ids, all with text", () => {
    expect(ACHIEVEMENTS).toHaveLength(35);
    expect(ACHIEVEMENT_IDS.slice(0, 25)).toContain("one-million");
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
    const tree = makeState({
      upgrades: { ...makeState().upgrades, chisel: 1, promotion: 1 },
      stats: { ...makeState().stats, tempoFull: 1, perfectCuts: 1, brilliants: 100, immortals: 1 },
    });
    expect(ids(tree)).toEqual(
      expect.arrayContaining(["first-node", "tempo-full", "perfect-cut", "first-brilliant", "brilliants-100", "first-immortal", "first-mastery"]),
    );
    expect(ids(tree)).not.toContain("nodes-100");
    const seasons = { ...makeState().season, number: 2, records: [{ season: 1, timeMs: 1 }] };
    expect(ids(makeState({ season: seasons }))).toContain("season-2");
    expect(ids(makeState({ season: seasons }))).not.toContain("title-defended");
    expect(ids(makeState({ season: { ...seasons, number: 3, records: [...seasons.records, { season: 2, timeMs: 1 }] } }))).toContain("title-defended");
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

  it("every achievement pays one Trophy", () => {
    const s = reduce(makeState(), { type: "carve", now: 0 });
    expect(s.trophies).toBe(1);
    const more = reduce(makeState({ stats: { ...makeState().stats, tempoFull: 1, perfectCuts: 1 } }), { type: "carve", now: 0 });
    expect(more.achievements).toEqual(expect.arrayContaining(["first-pawn", "tempo-full", "perfect-cut"]));
    expect(more.trophies).toBe(more.achievements.length);
  });
});
