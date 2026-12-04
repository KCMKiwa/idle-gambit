import { describe, expect, it } from "vitest";
import { applyMove, findKing, inCheck, isCheckmate, isStalemate, legalMoves, parseFen, squareDistance, toFen, uciToMove } from "../chess";
import { mulberry32 } from "../puzzles/rng";
import { ENDGAME_INFO, ENDGAME_KINDS, endgameOutcome, generateEndgame, isGoodEndgameStart } from "./endgames";

describe("endgames", () => {
  it("move limits and pieces follow the spec", () => {
    expect(ENDGAME_INFO.KRRvK.moveLimit).toBe(12);
    expect(ENDGAME_INFO.KQvK.moveLimit).toBe(15);
    expect(ENDGAME_INFO.KRvK.moveLimit).toBe(25);
    for (const k of ENDGAME_KINDS) {
      expect(ENDGAME_INFO[k].method.length).toBeGreaterThan(40);
      expect(ENDGAME_INFO[k].method).not.toMatch(/—/);
      expect(isGoodEndgameStart(parseFen(ENDGAME_INFO[k].fallback))).toBe(true);
    }
  });

  it("each endgame has its own short tip that fits its pieces", () => {
    for (const k of ENDGAME_KINDS) {
      expect(ENDGAME_INFO[k].tip.length).toBeGreaterThan(20);
      expect(ENDGAME_INFO[k].tip.length).toBeLessThanOrEqual(120);
      expect(ENDGAME_INFO[k].tip).not.toMatch(/—/);
    }
    expect(new Set(ENDGAME_KINDS.map((k) => ENDGAME_INFO[k].tip)).size).toBe(ENDGAME_KINDS.length);
    // The queen endgame says nothing about rooks; the rook endgames talk about their rooks.
    expect(ENDGAME_INFO.KQvK.tip).not.toMatch(/rook/i);
    expect(ENDGAME_INFO.KRRvK.tip).toMatch(/rooks/);
    expect(ENDGAME_INFO.KRvK.tip).toMatch(/rook/);
  });

  for (const kind of ENDGAME_KINDS) {
    it(`${kind}: 300 seeds give legal, fair starting positions`, () => {
      const fens = new Set<string>();
      const want = ENDGAME_INFO[kind].pieces.slice().sort().join("");
      for (let seed = 1; seed <= 300; seed++) {
        const e = generateEndgame(kind, mulberry32(seed));
        const pos = e.position;
        expect(e.kind).toBe(kind);
        expect(e.moveLimit).toBe(ENDGAME_INFO[kind].moveLimit);
        expect(pos.turn).toBe("w");
        expect(isGoodEndgameStart(pos)).toBe(true);
        expect(inCheck(pos, "b")).toBe(false);
        expect(isCheckmate(pos) || isStalemate(pos)).toBe(false);
        expect(legalMoves(pos).length).toBeGreaterThan(0);
        const bk = findKing(pos, "b")!;
        const white = pos.board.flatMap((p, s) => (p && p.color === "w" && p.type !== "k" ? [{ p, s }] : []));
        expect(white.map((w) => w.p.type).sort().join("")).toBe(want);
        expect(pos.board.filter((p) => p && p.color === "b")).toHaveLength(1);
        for (const w of white) expect(squareDistance(w.s, bk)).toBeGreaterThanOrEqual(2);
        fens.add(toFen(pos));
      }
      expect(fens.size).toBeGreaterThan(280);
    });
  }

  it("is deterministic for a seed", () => {
    for (const kind of ENDGAME_KINDS) {
      expect(toFen(generateEndgame(kind, mulberry32(7)).position)).toBe(toFen(generateEndgame(kind, mulberry32(7)).position));
    }
  });

  it("judges the outcome", () => {
    // Ladder mate just played: Black to move, mated.
    expect(endgameOutcome(parseFen("1R4k1/R7/8/8/8/8/8/6K1 b - - 0 1"), 5, 12)).toBe("won");
    // Mate on the last allowed move still counts.
    expect(endgameOutcome(parseFen("1R4k1/R7/8/8/8/8/8/6K1 b - - 0 1"), 12, 12)).toBe("won");
    // Queen stalemate.
    expect(endgameOutcome(parseFen("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1"), 3, 15)).toBe("stalemate");
    // The black king took the rook.
    const took = applyMove(parseFen("8/8/8/3k4/3R4/8/8/6K1 b - - 0 1"), uciToMove("d5d4"));
    expect(endgameOutcome(took, 3, 25)).toBe("material-lost");
    // Limit reached without mate.
    expect(endgameOutcome(parseFen("8/8/8/3k4/8/8/8/R3K3 b - - 0 1"), 25, 25)).toBe("out-of-moves");
    expect(endgameOutcome(parseFen("8/8/8/3k4/8/8/8/R3K3 b - - 0 1"), 3, 25)).toBe("ongoing");
  });
});
