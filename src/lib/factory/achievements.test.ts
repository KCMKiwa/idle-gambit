import { describe, expect, it } from "vitest";
import { ACHIEVEMENTS, ACHIEVEMENT_IDS, achievementById, achievementRows, isAchievementId, pendingAchievements } from "./achievements";
import { reduce } from "./reducer";
import { atLeague, makeState, withBlack, withLevels } from "./testing";
import type { FactoryState } from "./types";

describe("achievements", () => {
  it("35 achievements, unique stable kebab-case ids, all with text", () => {
    expect(ACHIEVEMENTS).toHaveLength(35);
    expect(ACHIEVEMENT_IDS).toContain("one-million");
    expect(new Set(ACHIEVEMENT_IDS).size).toBe(ACHIEVEMENT_IDS.length);
    for (const a of ACHIEVEMENTS) {
      expect(a.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(a.name.length).toBeGreaterThan(0);
      expect(a.description.length).toBeGreaterThan(0);
      expect(a.description).not.toMatch(/\p{Extended_Pictographic}/u);
      expect(achievementById(a.id)).toBe(a);
    }
    expect(ACHIEVEMENTS.map((a) => a.id)).toEqual(ACHIEVEMENT_IDS);
    expect(isAchievementId("first-capture")).toBe(true);
    expect(isAchievementId("first-pawn")).toBe(false);
  });

  it("a new game has none; conditions spread over the whole game", () => {
    expect(pendingAchievements(makeState())).toEqual([]);
    const ids = (s: FactoryState) => pendingAchievements(s).map((a) => a.id);
    expect(ids(atLeague(1))).toEqual(expect.arrayContaining(["first-checkmate", "beat-pete"]));
    expect(ids(atLeague(3))).toEqual(expect.arrayContaining(["beat-bianca", "mates-1000"]));
    expect(ids(atLeague(7))).toEqual(expect.arrayContaining(["beat-zug", "mates-100000"]));
    expect(ids(atLeague(7))).not.toContain("one-million");
    expect(ids(atLeague(8, { wonAtMs: 1 }))).toContain("one-million");
    const stats = { ...makeState().stats, checksBlocked: 25, flawlessWins: 1, brilliancySolved: 10, goldenKnights: 1, handCaptures: 1, bestSweep: 5 };
    expect(ids(makeState({ stats }))).toEqual(
      expect.arrayContaining(["first-capture", "checks-blocked-25", "flawless-boss", "first-brilliancy", "brilliancies-10", "golden-knight", "sweep-5"]),
    );
    const tree = withLevels(makeState({ stats: { ...makeState().stats, tempoFull: 1, brilliants: 100, immortals: 1 } }), { chisel: 1, divineRight: 1 });
    expect(ids(tree)).toEqual(expect.arrayContaining(["first-node", "tempo-full", "first-brilliant", "brilliants-100", "first-immortal", "first-mastery"]));
    expect(ids(tree)).not.toContain("nodes-100");
    const seasons = { ...makeState().season, number: 2, records: [{ season: 1, timeMs: 1 }] };
    expect(ids(makeState({ season: seasons }))).toContain("season-2");
    expect(ids(makeState({ season: seasons }))).not.toContain("title-defended");
    expect(ids(makeState({ season: { ...seasons, number: 3, records: [...seasons.records, { season: 2, timeMs: 1 }] } }))).toContain("title-defended");
  });

  it("the army, Simul and the coaches", () => {
    const ids = (s: FactoryState) => pendingAchievements(s).map((a) => a.id);
    const all = { "recruit-pawn": 8, "recruit-knight": 2, "recruit-bishop": 2, "recruit-rook": 2, "recruit-queen": 1 } as const;
    expect(ids(withLevels(makeState(), all))).not.toContain("first-knight");
    const army = ids(withLevels(atLeague(4), all));
    expect(army).toEqual(expect.arrayContaining(["first-knight", "first-bishop", "first-rook", "first-queen", "full-army"]));
    expect(ids(withLevels(atLeague(2), { queue: 1 }))).toContain("boards-4");
    expect(ids(withLevels(atLeague(2), { queue: 3 }))).toContain("boards-8");
    expect(ids(withLevels(atLeague(3), { coaches: 1 }))).toContain("first-coach");
  });

  it("the reducer awards each once, in table order, with a toast and a Trophy", () => {
    const board = withBlack(makeState(), [
      ["king", 60, 9],
      ["pawn", 52, 1],
      ["pawn", 51, 1],
    ]);
    let s = reduce(board, { type: "hit", square: 52, now: 0 });
    expect(s.achievements).toEqual(["first-capture"]);
    expect(s.trophies).toBe(1);
    s = reduce(s, { type: "hit", square: 51, now: 0 });
    expect(s.achievements).toEqual(["first-capture"]);
    expect(s.toasts.filter((t) => t.kind === "achievement")).toHaveLength(1);
    const rows = achievementRows(s);
    expect(rows.find((r) => r.id === "first-capture")!.earned).toBe(true);
    expect(rows.filter((r) => r.earned)).toHaveLength(1);
    const more = reduce(withBlack(makeState({ stats: { ...makeState().stats, tempoFull: 1, immortals: 1 } }), [["king", 60, 9], ["pawn", 52, 1]]), {
      type: "hit",
      square: 52,
      now: 0,
    });
    expect(more.achievements).toEqual(["first-capture", "tempo-full", "first-immortal"]);
    expect(more.trophies).toBe(3);
  });
});
