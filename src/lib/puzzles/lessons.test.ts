import { describe, expect, it } from "vitest";
import { isCheckmate, legalMovesFrom, parseSquare, applyMove, uciToMove, inCheck } from "../chess";
import { LESSON_IDS } from "../lessonIds";
import { LESSONS } from "./lessons";

const GLYPHS = ["♚", "♛", "♜", "♝", "♞", "♟"];
const sorted = (xs: number[]) => [...xs].sort((a, b) => a - b);

describe("LESSONS", () => {
  it("has content for every lesson id", () => {
    expect(Object.keys(LESSONS).sort()).toEqual([...LESSON_IDS].sort());
    for (const id of LESSON_IDS) {
      const l = LESSONS[id];
      expect(l.id).toBe(id);
      expect(l.name.length).toBeGreaterThan(0);
      expect(GLYPHS).toContain(l.icon);
      expect(l.summary.length).toBeGreaterThan(0);
      expect(l.rules.length).toBeGreaterThanOrEqual(2);
      expect(l.rules.length).toBeLessThanOrEqual(4);
      for (const r of l.rules) expect(r.length).toBeGreaterThan(0);
      // One sentence.
      expect(l.tip).toMatch(/^[^.!?]+[.!?]$/);
      expect(l.demo.highlights.length).toBeGreaterThan(0);
      for (const s of l.demo.highlights) {
        expect(s).toBeGreaterThanOrEqual(0);
        expect(s).toBeLessThan(64);
      }
    }
  });

  it("movement demos highlight the piece and all its legal targets", () => {
    const pieceSquares = { pawn: "e2", rook: "d4", bishop: "d4", knight: "d4", queen: "d4", king: "e4" } as const;
    for (const [id, square] of Object.entries(pieceSquares)) {
      const demo = LESSONS[id as keyof typeof pieceSquares].demo;
      const from = parseSquare(square);
      const targets = legalMovesFrom(demo.position, from).map((m) => m.to);
      expect(sorted(demo.highlights)).toEqual(sorted([from, ...targets]));
    }
    expect(sorted(LESSONS.pawn.demo.highlights)).toEqual(sorted(["e2", "e3", "e4"].map(parseSquare)));
    // The king may not step onto the d-file the rook controls.
    expect(LESSONS.king.demo.highlights).not.toContain(parseSquare("d5"));
    expect(LESSONS.king.demo.highlights).toHaveLength(6);
    // The knight jumps over the pawns around it.
    expect(LESSONS.knight.demo.highlights).toHaveLength(9);
  });

  it("tactical demos show what they claim", () => {
    expect(inCheck(LESSONS.check.demo.position, "b")).toBe(true);
    expect(inCheck(LESSONS.escape.demo.position, "w")).toBe(true);
    expect(isCheckmate(applyMove(LESSONS.mate1.demo.position, uciToMove("a1a8")))).toBe(true);
  });

  it("states the piece values exactly", () => {
    expect(LESSONS.values.rules[0]).toBe("Pawn = 1, knight = 3, bishop = 3, rook = 5, queen = 9 points.");
  });
});
