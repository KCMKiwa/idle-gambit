import { describe, expect, it } from "vitest";
import {
  createGame,
  gameStatus,
  inCheck,
  isLegalMove,
  legalMovesOf,
  makePiece,
  parseSquare,
  playMove,
  squareDistance,
  toFen,
} from "../chess";
import type { Game, Move, Position } from "../chess";
import { mulberry32 } from "../puzzles/rng";
import type { Rng } from "../puzzles/rng";
import { defendEndgame } from "./defend";
import { centreDistance } from "./evaluate";
import { searchBest } from "./search";

/** Random legal start of a drill: White king and pieces against the black king, Black to move. */
function drill(rng: Rng, pieces: ("q" | "r")[]): Game {
  for (;;) {
    const squares = new Set<number>();
    const take = () => {
      for (;;) {
        const s = Math.floor(rng() * 64);
        if (!squares.has(s)) {
          squares.add(s);
          return s;
        }
      }
    };
    const board: Position["board"] = new Array(64).fill(null);
    const wk = take();
    const bk = take();
    if (squareDistance(wk, bk) < 2) continue;
    board[wk] = makePiece("w", "k");
    board[bk] = makePiece("b", "k");
    for (const p of pieces) board[take()] = makePiece("w", p);
    const pos: Position = { board, turn: "b", castling: { wK: false, wQ: false, bK: false, bQ: false }, epSquare: null };
    if (inCheck({ ...pos, turn: "w" }, "w")) continue;
    const game = createGame(toFen(pos));
    if (gameStatus(game).state === "playing") return game;
  }
}

describe("defendEndgame", () => {
  it("takes an undefended piece, not a defended one", () => {
    const free = defendEndgame(createGame("8/8/8/3k4/3R4/8/8/K7 b - - 0 1"), mulberry32(1));
    expect(free).toEqual({ from: parseSquare("d5"), to: parseSquare("d4") });
    const guarded = defendEndgame(createGame("8/8/8/3k4/3R4/4K3/8/8 b - - 0 1"), mulberry32(1));
    expect(guarded?.to).not.toBe(parseSquare("d4"));
    // Of two loose pieces the more valuable one.
    const two = defendEndgame(createGame("8/8/4Q3/2Rk4/8/8/8/K7 b - - 0 1"), mulberry32(1));
    expect(two).toEqual({ from: parseSquare("d5"), to: parseSquare("e6") });
  });

  it("returns null without a legal move", () => {
    expect(defendEndgame(createGame("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1"), mulberry32(1))).toBeNull();
  });

  it("steps away from a mate in one and keeps to the centre", () => {
    // Kd8: Ke8 walks into Rh8#, Kc8 and Kc7 do not.
    const move = defendEndgame(createGame("3k4/8/4K3/8/8/8/8/7R b - - 0 1"), mulberry32(1));
    expect(move?.to).not.toBe(parseSquare("e8"));
    const centre = defendEndgame(createGame("R7/8/8/8/3k4/8/8/7K b - - 0 1"), mulberry32(1));
    expect(centreDistance(centre!.to)).toBe(0);
  });

  it("plays only legal moves and survives longer than a careless king", () => {
    const rng = mulberry32(99);
    const playout = (start: Game, defend: (game: Game) => Move) => {
      let game = start;
      while (gameStatus(game).state === "playing" && game.moves.length < 40) {
        if (game.position.turn === "b") {
          const move = defend(game);
          expect(isLegalMove(game.position, move)).toBe(true);
          game = playMove(game, move);
        } else {
          game = playMove(game, searchBest(game, { maxNodes: 4_000 }).move!);
        }
      }
      return game.moves.length;
    };
    let careful = 0;
    let careless = 0;
    for (const set of [["q"], ["r"], ["r", "r"]] as ("q" | "r")[][]) {
      for (let g = 0; g < 2; g++) {
        const start = drill(rng, set);
        careful += playout(start, (game) => defendEndgame(game, rng)!);
        careless += playout(start, (game) => {
          const moves = legalMovesOf(game);
          return moves[Math.floor(rng() * moves.length)];
        });
      }
    }
    expect(careful).toBeGreaterThan(careless);
  }, 60_000);
});
