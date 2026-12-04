import { describe, expect, it } from "vitest";
import { createGame, gameFromSan, isLegalMove, parseFen, playSan, toSan } from "../chess";
import { Board } from "./board";
import { evaluate } from "./evaluate";
import { MATE, createSearch, mateDistance, searchBest } from "./search";
import { see } from "./see";

const san = (fen: string, opts = {}) => {
  const game = createGame(fen);
  const r = searchBest(game, opts);
  return { ...r, san: r.move ? toSan(game.position, r.move) : null };
};

describe("search", () => {
  it("finds mates in one and two and prefers the faster mate", () => {
    const one = san("6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1", { maxDepth: 3 });
    expect(one.san).toBe("Ra8#");
    expect(one.mate).toBe(1);
    expect(one.score).toBe(MATE - 1);
    // Mate in two with the rook ladder: 1.Ra7 and 2.Rb8#.
    const two = san("6k1/8/8/8/8/8/R7/1R4K1 w - - 0 1", { maxDepth: 5 });
    expect(two.mate).toBe(2);
    // A queen that can mate at once or later takes the mate in one.
    const fast = san("k7/8/1K6/8/8/8/8/6Q1 w - - 0 1", { maxDepth: 5 });
    expect(fast.san).toBe("Qg8#");
    // The side that gets mated sees a negative mate score.
    const mated = san("k7/8/1K6/8/8/8/8/6Q1 w - - 0 1", { maxDepth: 5 });
    expect(mated.mate).toBe(1);
    const defending = searchBest(playSan(createGame("k7/8/1K6/8/8/8/8/5Q2 w - - 0 1"), "Qf7"), { maxDepth: 4 });
    expect(defending.mate).toBeLessThan(0);
  });

  it("takes a hanging queen and keeps its own pieces", () => {
    expect(san("4k3/8/8/3q4/8/8/3R4/4K3 w - - 0 1", { maxDepth: 3 }).san).toBe("Rxd5");
    // The queen on d5 is defended by the e6 pawn: Rxd5 exd5 is still good (R for Q), Qxd5 is not.
    const res = san("4k3/8/4p3/3q4/8/8/3R4/3QK3 w - - 0 1", { maxDepth: 3 });
    expect(res.san).toBe("Rxd5");
  });

  it("detects draws by repetition through the game history", () => {
    // White is a queen down; the knight's shuffle repeats the position after 4.Ng1, a draw.
    let game = createGame("2k5/8/q7/8/8/8/8/6NK w - - 0 1");
    for (const m of ["Nf3", "Qa5", "Ng1", "Qa6", "Nf3", "Qa5"]) game = playSan(game, m);
    const r = searchBest(game, { maxDepth: 4 });
    expect(r.move && toSan(game.position, r.move)).toBe("Ng1");
    expect(r.score).toBe(0);
  });

  it("is the same however it is sliced", () => {
    const game = gameFromSan(["e4", "e5", "Nf3", "Nc6", "Bc4", "Nf6", "Ng5"]);
    const whole = searchBest(game, { maxNodes: 20_000 });
    const sliced = createSearch(game, { maxNodes: 20_000 });
    let steps = 0;
    while (!sliced.step(300)) steps += 1;
    expect(steps).toBeGreaterThan(10);
    expect(sliced.result()).toEqual(whole);
    expect(sliced.done).toBe(true);
    expect(sliced.step(300)).toBe(true);
    expect(isLegalMove(game.position, whole.move!)).toBe(true);
    expect(whole.nodes).toBeLessThanOrEqual(20_001);
  });

  it("reports exact scores for every root move within the margin", () => {
    const game = createGame();
    const r = searchBest(game, { maxDepth: 3, margin: 60 });
    expect(r.lines.length).toBeGreaterThan(2);
    expect(r.lines[0].move).toEqual(r.move);
    for (let i = 1; i < r.lines.length; i++) {
      expect(r.lines[i].score).toBeLessThanOrEqual(r.lines[i - 1].score);
      expect(r.lines[i].score).toBeGreaterThanOrEqual(r.lines[0].score - 60);
    }
  });

  it("excludes moves and handles positions without moves", () => {
    const game = createGame("4k3/8/8/3q4/8/8/3R4/4K3 w - - 0 1");
    const r = searchBest(game, { maxDepth: 2, exclude: [{ from: 11, to: 35 }] });
    expect(r.move).not.toEqual({ from: 11, to: 35 });
    expect(searchBest(createGame("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1")).move).toBeNull();
    expect(mateDistance(MATE - 3)).toBe(2);
    expect(mateDistance(-MATE + 2)).toBe(-1);
    expect(mateDistance(150)).toBeNull();
  });
});

describe("evaluation and exchange", () => {
  it("is symmetric and sees material", () => {
    const start = Board.fromPosition(parseFen("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"));
    const black = Board.fromPosition(parseFen("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR b KQkq - 0 1"));
    expect(evaluate(start)).toBe(evaluate(black));
    const upQueen = Board.fromPosition(parseFen("rnb1kbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"));
    expect(evaluate(upQueen)).toBeGreaterThan(700);
  });

  it("computes static exchanges with x-rays", () => {
    const b = Board.fromPosition(parseFen("4k3/8/2p5/3p4/8/8/3R4/3RK3 w - - 0 1"));
    const rxd5 = b.legalMoves().find((m) => (m & 63) === 11 && ((m >> 6) & 63) === 35)!;
    // R takes pawn (100), pawn retakes (500), R takes pawn (100): 100 - 500 + 100 = -300.
    expect(see(b, rxd5)).toBe(-300);
    const free = Board.fromPosition(parseFen("4k3/8/8/3n4/8/8/3R4/4K3 w - - 0 1"));
    const rxn = free.legalMoves().find((m) => ((m >> 6) & 63) === 35)!;
    expect(see(free, rxn)).toBe(320);
    // Knight takes a bishop defended by a pawn: 330 - 320.
    const nb = Board.fromPosition(parseFen("4k3/2p5/3b4/8/4N3/8/8/4K3 w - - 0 1"));
    const nxb = nb.legalMoves().find((m) => ((m >> 6) & 63) === 43)!;
    expect(see(nb, nxb)).toBe(10);
  });
});
