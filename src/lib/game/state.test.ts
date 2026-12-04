import { describe, expect, it } from "vitest";
import { LESSON_IDS } from "../lessonIds";
import { applyRunStartBonuses, createInitialState } from "./state";

describe("state", () => {
  it("createInitialState is serialisable and uses `now` as lastSeen", () => {
    const s = createInitialState(123);
    expect(s.lastSeen).toBe(123);
    expect(JSON.parse(JSON.stringify(s))).toEqual(s);
    expect(createInitialState(NaN).lastSeen).toBe(0);
  });

  it("run-start bonuses are idempotent and only apply when owned", () => {
    const plain = createInitialState(0);
    expect(applyRunStartBonuses(plain)).toBe(plain);
    const owned = {
      ...plain,
      crownUpgrades: { ...plain.crownUpgrades, openingPreparation: true, coachingTradition: true },
    };
    const once = applyRunStartBonuses(owned);
    expect(once.lessons.pawn.students).toBe(10);
    expect(once.lessons.rook.students).toBe(0); // rook still locked
    expect(LESSON_IDS.every((id) => once.lessons[id].coach && once.lessons[id].coachEnabled)).toBe(true);
    expect(applyRunStartBonuses(once)).toBe(once);
  });
});
