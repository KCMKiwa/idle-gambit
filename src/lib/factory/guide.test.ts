import { describe, expect, it } from "vitest";
import { bossTauntsActive, nextGoal, tutorialView } from "./guide";
import { reduce } from "./reducer";
import { bossRecipeOf } from "./rules";
import { createInitialState } from "./state";
import { atLeague, makeState, stockOf } from "./testing";

describe("nextGoal", () => {
  it("counts down to the boss", () => {
    expect(nextGoal(makeState({ mates: 3 }))).toEqual({ kind: "mates", text: "7 checkmates until Pete the Pawn-Pusher" });
    expect(nextGoal(atLeague(6, { mates: 123_456, workshops: { pawn: 1, knight: 1, bishop: 1, rook: 1, queen: 1 } })).text).toBe(
      "276,544 checkmates until Professor Zugzwang",
    );
  });

  it("names a missing piece", () => {
    expect(nextGoal(atLeague(1)).kind).toBe("missing");
    expect(nextGoal(atLeague(1)).text).toBe("The Chess Café needs knights: carve them or buy a Knight Stable");
  });

  it("at the gate: challenge, cooldown, fight, final move", () => {
    const gate = makeState({ mates: 10, stock: stockOf({ pawn: bossRecipeOf(0).pawn * 2 }) });
    expect(nextGoal(gate)).toEqual({ kind: "challenge", text: "Stock up for Pete the Pawn-Pusher: 2 / 5 strikes ready" });
    const ready = { ...gate, stock: stockOf({ pawn: bossRecipeOf(0).pawn * 5 }) };
    expect(nextGoal(ready)).toEqual({ kind: "challenge", text: "Challenge Pete the Pawn-Pusher! 5 / 5 strikes in stock" });
    expect(nextGoal({ ...gate, boss: { fight: null, cooldownUntil: 4500 } }).text).toBe("Pete is catching breath: rematch in 5s");
    const fight = reduce(gate, { type: "bossStart", now: 0 });
    expect(nextGoal(fight)).toEqual({ kind: "fight", text: "Strike Pete the Pawn-Pusher: 5 hits to go" });
    const final = { ...fight, boss: { ...fight.boss, fight: { ...fight.boss.fight!, phase: "finalMove" as const, league: 7 } } };
    expect(nextGoal(final).kind).toBe("finalMove");
    expect(nextGoal(atLeague(8, { mates: 1_234_567 })).text).toBe("Hall of Fame: 1,234,567 checkmates and counting");
  });
});

describe("tutorialView", () => {
  it("one line at a time with an anchor; gone when done or skipped", () => {
    const s = createInitialState(0, 1);
    expect(tutorialView(s)).toMatchObject({ step: "carve", active: true, index: 1, total: 6, anchor: "bench" });
    const after = reduce(s, { type: "carve", now: 0 });
    expect(tutorialView(after)).toMatchObject({ step: "carveMore", index: 2 });
    expect(tutorialView(reduce(s, { type: "tutorialSkip" })).active).toBe(false);
    expect(tutorialView(makeState())).toMatchObject({ step: "done", active: false });
  });
});

describe("bossTauntsActive", () => {
  it("from 80 % of a league on, not in a fight or the Hall of Fame", () => {
    expect(bossTauntsActive(atLeague(2, { mates: 700 }))).toBe(false);
    expect(bossTauntsActive(atLeague(2, { mates: 820 }))).toBe(true);
    expect(bossTauntsActive(atLeague(8))).toBe(false);
  });
});
