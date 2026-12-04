import { describe, expect, it } from "vitest";
import { LESSON_IDS } from "../lessonIds";
import { LESSONS, SPECIAL_KINDS, checkAnswer, generateExercise, legalTargets, mulberry32 } from "./index";

describe("puzzles public API", () => {
  it("generates, checks and reveals for every lesson", () => {
    const rng = mulberry32(2024);
    for (const id of LESSON_IDS) {
      expect(LESSONS[id].name.length).toBeGreaterThan(0);
      const ex = generateExercise(id, rng);
      const sol = ex.solutions[0];
      expect(checkAnswer(ex, sol)).toEqual({ correct: true, message: expect.any(String) });
      expect(legalTargets(ex, sol.from)).toContain(sol.to);
    }
    expect(SPECIAL_KINDS).toEqual(["castle", "enpassant", "promotion"]);
  });

  it("ignores a promotion piece sent with an ordinary move", () => {
    const ex = generateExercise("rook", mulberry32(3));
    const sol = ex.solutions[0];
    expect(checkAnswer(ex, { ...sol, promotion: "q" }).correct).toBe(true);
  });
});
