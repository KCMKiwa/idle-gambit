import { describe, expect, it } from "vitest";
import { START_FEN, applyMove, inCheck, legalMoves, moveToUci, parseFen, perft, toFen } from "../chess";
import { mulberry32 } from "../puzzles/rng";
import { Board, perftBoard, toMove } from "./board";

const PERFT: [string, number[]][] = [
  [START_FEN, [20, 400, 8902, 197281]],
  ["r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1", [48, 2039, 97862]],
  ["8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1", [14, 191, 2812, 43238]],
  ["r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1", [6, 264, 9467]],
  ["rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8", [44, 1486, 62379]],
  ["r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10", [46, 2079, 89890]],
];

describe("fast board", () => {
  it("matches the published perft counts", () => {
    for (const [fen, counts] of PERFT) {
      const board = Board.fromPosition(parseFen(fen));
      counts.forEach((count, i) => expect(perftBoard(board, i + 1)).toBe(count));
      // make/unmake leaves the board as it was
      expect(toFen(board.toPosition())).toBe(toFen(parseFen(fen)));
    }
  });

  it("agrees with the rules engine's perft on the rules-engine positions", () => {
    for (const [fen] of PERFT.slice(0, 3)) {
      const pos = parseFen(fen);
      expect(perftBoard(Board.fromPosition(pos), 2)).toBe(perft(pos, 2));
    }
  });

  it("generates exactly the rules engine's legal moves along random games", () => {
    const rng = mulberry32(11);
    let positions = 0;
    for (let g = 0; g < 40; g++) {
      let pos = parseFen(START_FEN);
      const board = Board.fromPosition(pos);
      for (let ply = 0; ply < 120; ply++) {
        const expected = legalMoves(pos).map(moveToUci).sort();
        const fast = board.legalMoves();
        expect(fast.map((m) => moveToUci(toMove(m))).sort()).toEqual(expected);
        expect(board.inCheck()).toBe(inCheck(pos, pos.turn));
        positions += 1;
        if (fast.length === 0) break;
        const m = fast[Math.floor(rng() * fast.length)];
        board.make(m);
        pos = applyMove(pos, toMove(m));
        expect(toFen(board.toPosition())).toBe(toFen(pos));
        const pieces = [0, 0];
        for (const p of pos.board) if (p && p.type !== "p" && p.type !== "k") pieces[p.color === "w" ? 0 : 1] += 1;
        expect([board.pieces[0], board.pieces[1]]).toEqual(pieces);
      }
    }
    expect(positions).toBeGreaterThan(3000);
  });

  it("hashes positions independently of the move order and detects repetitions", () => {
    const a = Board.fromPosition(parseFen(START_FEN));
    const play = (b: Board, ucis: string[]) => {
      for (const u of ucis) {
        const m = b.legalMoves().find((x) => moveToUci(toMove(x)) === u);
        if (m === undefined) throw new Error(u);
        b.make(m);
      }
    };
    play(a, ["g1f3", "g8f6", "b1c3"]);
    const b = Board.fromPosition(parseFen(START_FEN));
    play(b, ["b1c3", "g8f6", "g1f3"]);
    expect([a.lo, a.hi]).toEqual([b.lo, b.hi]);
    expect(Board.fromPosition(a.toPosition()).lo).toBe(a.lo);

    const c = Board.fromPosition(parseFen(START_FEN));
    play(c, ["g1f3", "g8f6", "f3g1"]);
    expect(c.isRepetition()).toBe(false);
    play(c, ["f6g8"]);
    expect(c.isRepetition()).toBe(true);
    c.unmake();
    expect(c.isRepetition()).toBe(false);
    expect(c.hasLegalMove()).toBe(true);
    expect(Board.fromPosition(parseFen("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1")).hasLegalMove()).toBe(false);
  });
});
