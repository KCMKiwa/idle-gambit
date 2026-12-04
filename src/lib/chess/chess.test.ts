import { describe, expect, it } from "vitest";
import {
  START_FEN,
  applyMove,
  attackersOf,
  castlingProblem,
  inCheck,
  isCheckmate,
  isLegalMove,
  isSquareAttacked,
  isStalemate,
  legalMoves,
  legalMovesFrom,
  moveToUci,
  parseFen,
  parseSquare,
  perft,
  pseudoLegalMoves,
  squareName,
  toFen,
  uciToMove,
} from "./index";
import type { Position } from "./index";

const sq = parseSquare;
const uciList = (pos: Position, from?: string) =>
  (from ? legalMovesFrom(pos, sq(from)) : legalMoves(pos)).map(moveToUci).sort();

describe("squares", () => {
  it("maps a1 = 0 and h8 = 63", () => {
    expect(sq("a1")).toBe(0);
    expect(sq("h1")).toBe(7);
    expect(sq("a2")).toBe(8);
    expect(sq("h8")).toBe(63);
    expect(squareName(28)).toBe("e4");
    expect(() => sq("i9")).toThrow();
  });
});

describe("FEN", () => {
  it("round-trips", () => {
    const fens = [
      START_FEN,
      "r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1",
      "8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1",
      "4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1",
      "8/8/8/3B4/8/8/8/8 w - - 0 1",
    ];
    for (const fen of fens) expect(toFen(parseFen(fen))).toBe(fen);
  });

  it("accepts FEN without counters and rejects garbage", () => {
    expect(toFen(parseFen("8/8/8/8/8/8/8/K6k b - -"))).toBe("8/8/8/8/8/8/8/K6k b - - 0 1");
    expect(() => parseFen("8/8/8 w - - 0 1")).toThrow();
    expect(() => parseFen("8/8/8/8/8/8/8/9 w - - 0 1")).toThrow();
    expect(() => parseFen("8/8/8/8/8/8/8/8 x - - 0 1")).toThrow();
    expect(() => parseFen("8/8/8/8/8/8/8/8 w X - 0 1")).toThrow();
  });
});

describe("perft", () => {
  it("start position depth 1-3", () => {
    const pos = parseFen(START_FEN);
    expect(perft(pos, 1)).toBe(20);
    expect(perft(pos, 2)).toBe(400);
    expect(perft(pos, 3)).toBe(8902);
  });

  it("start position depth 4", () => {
    expect(perft(parseFen(START_FEN), 4)).toBe(197281);
  });

  it("Kiwipete depth 1-3", () => {
    const pos = parseFen("r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1");
    expect(perft(pos, 1)).toBe(48);
    expect(perft(pos, 2)).toBe(2039);
    expect(perft(pos, 3)).toBe(97862);
  });

  it("position 3 depth 1-4", () => {
    const pos = parseFen("8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1");
    expect(perft(pos, 1)).toBe(14);
    expect(perft(pos, 2)).toBe(191);
    expect(perft(pos, 3)).toBe(2812);
    expect(perft(pos, 4)).toBe(43238);
  });
});

describe("castling", () => {
  const base = "r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1";

  it("allows both sides when all conditions hold", () => {
    const pos = parseFen(base);
    expect(uciList(pos, "e1")).toEqual(expect.arrayContaining(["e1g1", "e1c1"]));
    const after = applyMove(pos, uciToMove("e1g1"));
    expect(toFen(after)).toBe("r3k2r/8/8/8/8/8/8/R4RK1 b kq - 0 1");
    const afterQ = applyMove(pos, uciToMove("e1c1"));
    expect(toFen(afterQ)).toBe("r3k2r/8/8/8/8/8/8/2KR3R b kq - 0 1");
  });

  it("needs the castling right", () => {
    const pos = parseFen("r3k2r/8/8/8/8/8/8/R3K2R w Qkq - 0 1");
    expect(castlingProblem(pos, "K")).toBe("no-right");
    expect(uciList(pos, "e1")).not.toContain("e1g1");
    expect(uciList(pos, "e1")).toContain("e1c1");
  });

  it("needs empty squares between king and rook (b1 included for the long side)", () => {
    const pos = parseFen("r3k2r/8/8/8/8/8/8/RN2K1NR w KQkq - 0 1");
    expect(castlingProblem(pos, "K")).toBe("path-blocked");
    expect(castlingProblem(pos, "Q")).toBe("path-blocked");
  });

  it("not out of, through or into check", () => {
    expect(castlingProblem(parseFen("4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1"), "K")).toBeNull();
    expect(castlingProblem(parseFen("4k3/8/8/8/8/8/4r3/R3K2R w KQ - 0 1"), "K")).toBe("in-check");
    expect(castlingProblem(parseFen("4k3/8/8/8/8/8/5r2/R3K2R w KQ - 0 1"), "K")).toBe("through-check");
    expect(castlingProblem(parseFen("4k3/8/8/8/8/8/6r1/R3K2R w KQ - 0 1"), "K")).toBe("into-check");
    // b1 attacked does not matter for queenside castling.
    const pos = parseFen("4k3/8/8/8/8/8/1r6/R3K2R w KQ - 0 1");
    expect(castlingProblem(pos, "Q")).toBeNull();
    expect(uciList(pos, "e1")).toContain("e1c1");
  });

  it("loses rights when king or rook moves or a rook is captured", () => {
    const pos = parseFen(base);
    expect(toFen(applyMove(pos, uciToMove("h1h5")))).toBe("r3k2r/8/8/7R/8/8/8/R3K3 b Qkq - 0 1");
    expect(toFen(applyMove(pos, uciToMove("e1e2")))).toBe("r3k2r/8/8/8/8/8/4K3/R6R b kq - 0 1");
    expect(toFen(applyMove(pos, uciToMove("a1a8")))).toBe("R3k2r/8/8/8/8/8/8/4K2R b Kk - 0 1");
  });
});

describe("en passant", () => {
  it("is generated and removes the passed pawn", () => {
    const pos = parseFen("4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1");
    expect(uciList(pos, "e5")).toEqual(["e5d6", "e5e6"]);
    const after = applyMove(pos, uciToMove("e5d6"));
    expect(toFen(after)).toBe("4k3/8/3P4/8/8/8/8/4K3 b - - 0 1");
  });

  it("is only possible right after the double step", () => {
    const pos = parseFen("4k3/8/8/3pP3/8/8/8/4K3 w - - 0 1");
    expect(uciList(pos, "e5")).toEqual(["e5e6"]);
  });

  it("sets the en passant square after a double push", () => {
    const after = applyMove(parseFen(START_FEN), uciToMove("e2e4"));
    expect(after.epSquare).toBe(sq("e3"));
  });

  it("is illegal when it exposes the king along the rank", () => {
    const pos = parseFen("8/8/8/K2pP2r/8/8/8/7k w - d6 0 1");
    expect(uciList(pos, "e5")).toEqual(["e5e6"]);
  });
});

describe("promotion", () => {
  it("offers all four pieces for pushes and captures", () => {
    const pos = parseFen("3r3k/4P3/8/8/8/8/8/K7 w - - 0 1");
    expect(uciList(pos, "e7")).toEqual(
      ["e7d8b", "e7d8n", "e7d8q", "e7d8r", "e7e8b", "e7e8n", "e7e8q", "e7e8r"].sort(),
    );
    expect(toFen(applyMove(pos, uciToMove("e7e8n")))).toBe("3rN2k/8/8/8/8/8/8/K7 b - - 0 1");
    expect(toFen(applyMove(pos, uciToMove("e7d8q")))).toBe("3Q3k/8/8/8/8/8/8/K7 b - - 0 1");
  });

  it("defaults to a queen when no piece is given", () => {
    const pos = parseFen("7k/4P3/8/8/8/8/8/K7 w - - 0 1");
    expect(toFen(applyMove(pos, { from: sq("e7"), to: sq("e8") }))).toBe("4Q2k/8/8/8/8/8/8/K7 b - - 0 1");
  });
});

describe("check, mate, stalemate", () => {
  it("detects check and attackers", () => {
    const pos = parseFen("4k3/8/8/8/8/8/8/4KR2 b - - 0 1");
    expect(inCheck(pos, "b")).toBe(false);
    const checked = parseFen("4k3/8/8/8/8/8/8/4R1K1 b - - 0 1");
    expect(inCheck(checked, "b")).toBe(true);
    expect(attackersOf(checked, sq("e8"), "w")).toEqual([sq("e1")]);
    expect(isSquareAttacked(checked, sq("d7"), "w")).toBe(false);
  });

  it("pawns attack diagonally forward only", () => {
    const pos = parseFen("8/8/8/8/4P3/8/8/8 w - - 0 1");
    expect(isSquareAttacked(pos, sq("d5"), "w")).toBe(true);
    expect(isSquareAttacked(pos, sq("f5"), "w")).toBe(true);
    expect(isSquareAttacked(pos, sq("e5"), "w")).toBe(false);
    expect(isSquareAttacked(pos, sq("d3"), "w")).toBe(false);
  });

  it("detects checkmate (back rank and fool's mate)", () => {
    expect(isCheckmate(parseFen("R5k1/5ppp/8/8/8/8/8/6K1 b - - 0 1"))).toBe(true);
    expect(isCheckmate(parseFen("rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 0 1"))).toBe(true);
    expect(isCheckmate(parseFen("R5k1/5pp1/8/8/8/8/8/6K1 b - - 0 1"))).toBe(false);
  });

  it("detects stalemate", () => {
    const pos = parseFen("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1");
    expect(isStalemate(pos)).toBe(true);
    expect(isCheckmate(pos)).toBe(false);
    expect(isStalemate(parseFen(START_FEN))).toBe(false);
  });

  it("filters moves that leave the king in check (pins)", () => {
    const pos = parseFen("4r2k/8/8/8/8/8/4B3/4K3 w - - 0 1");
    expect(uciList(pos, "e2")).toEqual([]);
    expect(isLegalMove(pos, uciToMove("e2d3"))).toBe(false);
    expect(pseudoLegalMoves(pos).some((m) => moveToUci(m) === "e2d3")).toBe(true);
  });
});

describe("positions without kings", () => {
  it("generates moves for a lone piece", () => {
    const pos = parseFen("8/8/8/8/3B4/8/8/8 w - - 0 1");
    expect(legalMoves(pos)).toHaveLength(13);
    expect(inCheck(pos, "w")).toBe(false);
    expect(inCheck(pos, "b")).toBe(false);
    expect(isCheckmate(pos)).toBe(false);
  });

  it("blockers stop sliders and knights jump", () => {
    const rook = parseFen("8/8/8/3p4/1p1R2p1/8/8/8 w - - 0 1");
    expect(uciList(rook, "d4")).toEqual(
      ["d4b4", "d4c4", "d4d1", "d4d2", "d4d3", "d4d5", "d4e4", "d4f4", "d4g4"].sort(),
    );
    const knight = parseFen("8/8/8/2ppp3/2pNp3/2ppp3/8/8 w - - 0 1");
    expect(legalMoves(knight)).toHaveLength(8);
  });

  it("skips legality only for the side without a king", () => {
    // White has no king; black has one and must respect check.
    const pos = parseFen("4k3/8/8/8/8/8/8/4R3 b - - 0 1");
    expect(uciList(pos).every((m) => !m.startsWith("e8e"))).toBe(true);
    expect(uciList(pos)).toEqual(["e8d7", "e8d8", "e8f7", "e8f8"]);
  });
});
