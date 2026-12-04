import { describe, expect, it } from "vitest";
import { parseFen, parseSquare, uciToMove } from "../chess";
import { checkAnswer, legalTargets } from "./answer";
import { fallbackExercise } from "./generate";
import { forkExercise } from "./generators/fork";
import { mateExercise } from "./generators/mate";
import { movementExercise } from "./generators/movement";
import { specialExercise } from "./generators/special";
import { captureExercise, checkExercise, escapeExercise, valuesExercise } from "./generators/tactics";
import type { Exercise } from "./types";

const sq = parseSquare;
const sqs = (s: string) => s.split(" ").map(sq);
const answer = (ex: Exercise, uci: string) => checkAnswer(ex, uciToMove(uci));
const expectWrong = (ex: Exercise, uci: string, message: string | RegExp) => {
  const r = answer(ex, uci);
  expect(r.correct).toBe(false);
  expect(r.message).toMatch(message);
};

describe("movement messages", () => {
  it("pawn", () => {
    const ex = movementExercise("pawn", parseFen("8/8/8/8/4p3/8/4P3/8 w - - 0 1"), sq("e2"), sqs("e3 d3 e5"));
    expect(answer(ex, "e2e3")).toEqual({ correct: true, message: ex.explain });
    expectWrong(ex, "e2d3", "Pawns move diagonally only when they capture a piece.");
    expectWrong(ex, "e2e4", "Pawns cannot capture straight ahead");
    expectWrong(ex, "e2e5", "A pawn moves only one square forward");
    expectWrong(ex, "e2e1", "Pawns never move backwards.");
    expectWrong(ex, "e2d2", "Pawns never move sideways");

    const blocked = movementExercise("pawn", parseFen("8/8/8/8/8/4n3/4P3/8 w - - 0 1"), sq("e2"), sqs("e4 d3 d4"));
    expectWrong(blocked, "e2e4", "The pawn cannot jump over the black knight on e3.");
    const high = movementExercise("pawn", parseFen("8/8/8/8/4P3/8/8/8 w - - 0 1"), sq("e4"), sqs("e5 e6 d5"));
    expectWrong(high, "e4e6", "A pawn may move two squares only from its starting square.");
  });

  it("rook, bishop, queen, knight", () => {
    const rook = movementExercise("rook", parseFen("8/8/8/3p4/8/8/3R4/8 w - - 0 1"), sq("d2"), sqs("d4 d7 e4"));
    expectWrong(rook, "d2d7", "The rook cannot jump over the black pawn on d5.");
    expectWrong(rook, "d2e4", "Rooks move in straight lines");
    expectWrong(rook, "d2d3", "That move is legal, but it does not land on a ★.");

    const bishop = movementExercise("bishop", parseFen("8/8/8/8/4p3/8/2B5/8 w - - 0 1"), sq("c2"), sqs("d3 f5 c4"));
    expectWrong(bishop, "c2c4", "Bishops stay on their diagonals.");
    expectWrong(bishop, "c2f5", "The bishop cannot jump over the black pawn on e4.");

    const queen = movementExercise("queen", parseFen("8/8/8/8/8/2p5/8/Q7 w - - 0 1"), sq("a1"), sqs("a5 d4 b3"));
    expectWrong(queen, "a1b3", "The queen cannot jump like a knight");
    expectWrong(queen, "a1d4", "The queen cannot jump over the black pawn on c3.");
    expectWrong(queen, "a1c4", "The queen moves along rows, columns and diagonals only.");

    const knight = movementExercise("knight", parseFen("8/8/8/3p4/2pN4/3p4/8/8 w - - 0 1"), sq("d4"), sqs("e6 b3 d6"));
    expect(answer(knight, "d4e6").correct).toBe(true);
    expect(answer(knight, "d4b3").correct).toBe(true);
    expectWrong(knight, "d4d6", "Knights jump in an L");
  });

  it("king: attacked squares and one step only", () => {
    const ex = fallbackExercise("king");
    expectWrong(ex, "e4d5", "The king may not step onto d5: the black rook on d8 attacks it.");
    expectWrong(ex, "e4e6", "The king moves only one square at a time.");
    expectWrong(ex, "e4f4", "That move is legal, but it does not land on a ★.");
    expect(answer(ex, "e4e5").correct).toBe(true);
  });

  it("legalTargets lists every reachable square once", () => {
    const ex = fallbackExercise("rook");
    expect(legalTargets(ex, sq("d2")).sort((a, b) => a - b)).toEqual(
      sqs("d1 a2 b2 c2 e2 f2 g2 h2 d3 d4 d5").sort((a, b) => a - b),
    );
    expect(legalTargets(ex, sq("d5"))).toEqual([]);
    const promo = specialExercise(parseFen("7k/2P5/8/8/8/8/8/4K3 w - - 0 1"), "promotion");
    expect(legalTargets(promo, sq("c7"))).toEqual([sq("c8")]);
  });
});

describe("general messages", () => {
  it("rejects moving a black piece, an empty square, or onto an own piece", () => {
    const ex = fallbackExercise("check");
    expectWrong(ex, "e8e7", "That is a black piece. You play White.");
    expectWrong(ex, "d4d5", "There is no piece on d4.");
    const castle = specialExercise(parseFen("4k3/8/8/8/8/8/5PPP/4K2R w K - 0 1"), "castle");
    expectWrong(castle, "g2h2", "You cannot capture your own piece.");
  });

  it("pinned pieces and staying in check", () => {
    const pinned = checkExercise(parseFen("4r2k/8/8/8/8/8/4B3/4K2R w - - 0 1"));
    expectWrong(pinned, "e2d3", "it would leave your king open to the black rook on e8");
    const ex = fallbackExercise("escape");
    expectWrong(ex, "d2c3", "Your king is in check, and after that move it would still be in check.");
    expectWrong(ex, "e1e2", "Your king would still be in check on e2: the black rook on e8 attacks it.");
  });
});

describe("lesson messages", () => {
  it("capture", () => {
    const ex = captureExercise(parseFen("8/8/3n4/2p1r3/3P4/8/8/8 w - - 0 1"), sq("d4"));
    expect(answer(ex, "d4c5").correct).toBe(true);
    expect(answer(ex, "d4e5").correct).toBe(true);
    expectWrong(ex, "d4d5", "That move is legal, but it does not capture anything.");
    expectWrong(ex, "d4d6", "A pawn may move two squares only from its starting square.");
  });

  it("check", () => {
    const ex = fallbackExercise("check");
    expect(answer(ex, "a1a8").correct).toBe(true);
    expect(answer(ex, "a1e1").correct).toBe(true);
    expectWrong(ex, "a1a2", "That move is legal, but it does not give check.");
  });

  it("escape names the way out of check", () => {
    const ex = escapeExercise(parseFen("4r1k1/8/8/8/8/8/3B3R/4K3 w - - 0 1"));
    expect(answer(ex, "e1f1").message).toMatch(/^You moved the king to a safe square\./);
    expect(answer(ex, "d2e3").message).toMatch(/^You blocked the check/);
    const capture = escapeExercise(parseFen("4r1k1/8/8/8/8/8/8/R3K3 w - - 0 1"));
    expect(capture.solutions.length).toBeGreaterThan(0);
    const take = escapeExercise(parseFen("6k1/8/8/8/8/8/4r3/4K3 w - - 0 1"));
    expect(answer(take, "e1e2").message).toMatch(/^You captured the piece that gave check\./);
    expect(answer(take, "e1e2").message).toContain(take.explain);
  });

  it("values", () => {
    const ex = valuesExercise(parseFen("8/8/8/4p3/1r6/3N4/5n2/8 w - - 0 1"))!;
    expect(answer(ex, "d3b4").correct).toBe(true);
    expectWrong(ex, "d3e5", "You took the pawn (worth 1), but the rook is worth 5.");
    expectWrong(ex, "d3f4", "That move does not capture anything.");
    expect(valuesExercise(parseFen("8/8/8/4b3/1n6/3N4/8/8 w - - 0 1"))).toBeNull();
  });

  it("mate in one", () => {
    const ex = mateExercise(parseFen("6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1"));
    expect(ex.solutions).toHaveLength(1);
    expect(answer(ex, "a1a8").correct).toBe(true);
    expectWrong(ex, "a1a2", "That move does not give check, so it cannot be checkmate.");
    const open = mateExercise(parseFen("6k1/5pp1/8/8/8/8/8/R5K1 w - - 0 1"));
    expect(open.solutions).toHaveLength(0);
    const escape = mateExercise(parseFen("6k1/5ppp/8/8/8/8/1Q6/R5K1 w - - 0 1"));
    expectWrong(escape, "b2g7", "Black can capture your queen on g7.");
    const run = mateExercise(parseFen("6k1/6pp/8/8/8/8/8/R5K1 w - - 0 1"));
    expectWrong(run, "a1a8", "the black king can escape to f7.");
  });

  it("special: castling", () => {
    const ex = specialExercise(parseFen("4k3/8/8/8/8/8/5PPP/R3K2R w KQ - 0 1"), "castle");
    expect(answer(ex, "e1g1").correct).toBe(true);
    expect(answer(ex, "e1c1").correct).toBe(true);
    expectWrong(ex, "e1f1", "That is an ordinary king move, not castling.");
    expectWrong(ex, "e1h1", "To castle, move the king two squares toward the rook.");

    const noRight = specialExercise(parseFen("4k3/8/8/8/8/8/5PPP/R3K2R w K - 0 1"), "castle");
    expectWrong(noRight, "e1c1", "the king or that rook has already moved");
    const through = specialExercise(parseFen("3rk3/8/8/8/8/8/5PPP/R3K2R w KQ - 0 1"), "castle");
    expect(through.solutions.map((m) => m.to)).toEqual([sq("g1")]);
    expectWrong(through, "e1c1", "You cannot castle through check");
    const blocked = specialExercise(parseFen("4k3/8/8/8/8/8/5PPP/RN2K2R w KQ - 0 1"), "castle");
    expectWrong(blocked, "e1c1", "pieces stand between the king and the rook");
    const into = specialExercise(parseFen("4k1r1/8/8/8/8/8/5P1P/R3K2R w KQ - 0 1"), "castle");
    expectWrong(into, "e1g1", "You cannot castle into check");
    const inCheckPos = specialExercise(parseFen("4k3/8/8/8/8/8/5P1P/R3K1rR w KQ - 0 1"), "castle");
    expect(inCheckPos.solutions).toHaveLength(0);
  });

  it("special: en passant and promotion", () => {
    const ep = fallbackExercise("special", "enpassant");
    expect(answer(ep, "e5d6").correct).toBe(true);
    expectWrong(ep, "e5e6", "it is not the en passant capture");

    const promo = specialExercise(parseFen("3n3k/4P3/8/8/8/8/8/4K3 w - - 0 1"), "promotion");
    expect(promo.solutions.map((m) => m.promotion)).toEqual(["q", "q"]);
    // The UI sends no promotion piece; it is treated as a queen.
    expect(checkAnswer(promo, { from: sq("e7"), to: sq("e8") }).correct).toBe(true);
    expect(answer(promo, "e7d8q").correct).toBe(true);
    expectWrong(promo, "e1e2", "it does not promote");
  });

  it("fork", () => {
    const ex = forkExercise(parseFen("r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1"));
    expect(ex.solutions.map((m) => m.to)).toEqual([sq("c7")]);
    expect(answer(ex, "b5c7").correct).toBe(true);
    expectWrong(ex, "b5d6", "attacks only one big piece");
    expectWrong(ex, "b5c3", "attacks none of the king, queen or rooks");
    expectWrong(ex, "e1e2", "Use your knight");
    const guarded = forkExercise(parseFen("r3k3/8/8/1N2b3/8/8/8/4K3 w - - 0 1"));
    expect(guarded.solutions).toHaveLength(0);
    expectWrong(guarded, "b5c7", "On c7 the knight would be captured by the black bishop on e5.");
  });
});
