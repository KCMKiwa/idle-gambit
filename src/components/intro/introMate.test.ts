import { describe, expect, it } from "vitest";
import { applyMove, isCheckmate, legalMoves, sameMove, squareName } from "@/lib/chess";
import { INTRO_MATE_MOVE, INTRO_MATE_POSITION } from "./introMate";

describe("intro mate position", () => {
  it("is White to move with rook a1 to a8 as a legal mating move", () => {
    expect(INTRO_MATE_POSITION.turn).toBe("w");
    expect(INTRO_MATE_POSITION.board[INTRO_MATE_MOVE.from]).toMatchObject({ type: "r", color: "w" });
    expect(squareName(INTRO_MATE_MOVE.to)).toBe("a8");
    expect(legalMoves(INTRO_MATE_POSITION).some((m) => sameMove(m, INTRO_MATE_MOVE))).toBe(true);
    expect(isCheckmate(applyMove(INTRO_MATE_POSITION, INTRO_MATE_MOVE))).toBe(true);
  });

  it("has exactly one mate in one", () => {
    const mates = legalMoves(INTRO_MATE_POSITION).filter((m) => isCheckmate(applyMove(INTRO_MATE_POSITION, m)));
    expect(mates).toHaveLength(1);
    expect(sameMove(mates[0], INTRO_MATE_MOVE)).toBe(true);
  });
});
