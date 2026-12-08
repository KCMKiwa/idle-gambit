import { describe, expect, it } from "vitest";
import { bossTauntsActive, nextGoal, tutorialView } from "./guide";
import { reduce } from "./reducer";
import { createInitialState } from "./state";
import { atLeague, makeState, withBlack } from "./testing";

describe("nextGoal", () => {
  it("counts down to the boss", () => {
    expect(nextGoal(makeState({ mates: 3 }))).toEqual({ kind: "mates", text: "7 checkmates until Pete the Pawn-Pusher" });
    expect(nextGoal(makeState({ mates: 9 })).text).toBe("1 checkmate until Pete the Pawn-Pusher");
    expect(nextGoal(atLeague(6, { mates: 123_456 })).text).toBe("276,544 checkmates until Professor Zugzwang");
  });

  it("at the gate: challenge, cooldown, fight; the Hall of Fame", () => {
    const gate = makeState({ mates: 10 });
    expect(nextGoal(gate)).toEqual({ kind: "challenge", text: "Challenge Pete the Pawn-Pusher!" });
    expect(nextGoal({ ...gate, boss: { ...gate.boss, cooldownUntil: 4_500 } })).toEqual({ kind: "cooldown", text: "Pete is catching breath: rematch in 5 s" });
    const fight = reduce(gate, { type: "challengeBoss", now: 0 });
    expect(nextGoal(fight)).toEqual({ kind: "fight", text: "Mate Pete the Pawn-Pusher before the flag falls!" });
    expect(nextGoal(atLeague(8, { mates: 1_234_567 })).text).toBe("Hall of Fame: 1,234,567 checkmates and counting");
  });
});

describe("tutorialView", () => {
  it("three steps, one line at a time with an anchor; gone when done or skipped", () => {
    const s = withBlack(createInitialState(0, 1), [
      ["king", 60, 1],
      ["pawn", 52, 1],
    ]);
    expect(tutorialView(s)).toMatchObject({ step: "hit", active: true, index: 1, total: 3, anchor: "board", text: "Click a black piece to take it." });
    const after = reduce(s, { type: "hit", square: 52, now: 0 });
    expect(tutorialView(after)).toMatchObject({ step: "mate", index: 2, anchor: "king" });
    const mated = reduce(after, { type: "hit", square: 60, now: 0 });
    expect(tutorialView(mated)).toMatchObject({ step: "buy", index: 3, anchor: "up-next" });
    expect(tutorialView(reduce(s, { type: "tutorialSkip" })).active).toBe(false);
    expect(tutorialView(makeState())).toMatchObject({ step: "done", active: false, anchor: null });
  });
});

describe("bossTauntsActive", () => {
  it("from 80 % of a league on, not in a fight or the Hall of Fame", () => {
    expect(bossTauntsActive(atLeague(2, { mates: 700 }))).toBe(false);
    expect(bossTauntsActive(atLeague(2, { mates: 820 }))).toBe(true);
    expect(bossTauntsActive(atLeague(8))).toBe(false);
  });
});
