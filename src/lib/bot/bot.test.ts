import { describe, expect, it } from "vitest";
import { BOT_IDS } from "../curriculumIds";
import type { BotId } from "../curriculumIds";
import { createGame, fileOf, gameStatus, isLegalMove, legalMovesOf, playMove, rankOf } from "../chess";
import type { Game } from "../chess";
import { mulberry32 } from "../puzzles/rng";
import { Board, F_CAPTURE, F_EP, KING, PAWN } from "./board";
import { BOTS, chooseMove, createBotMove } from "./index";
import { VALUE } from "./evaluate";
import { freeCaptures, matingMoves } from "./choose";
import { searchBest } from "./search";
import { see } from "./see";

/** Positions from seeded games of random legal moves (wild, full of hanging pieces). */
function randomPositions(seed: number, games: number, plies: number): Game[] {
  const rng = mulberry32(seed);
  const out: Game[] = [];
  for (let g = 0; g < games; g++) {
    let game = createGame();
    for (let p = 0; p < plies; p++) {
      if (gameStatus(game).state !== "playing") break;
      out.push(game);
      const moves = legalMovesOf(game);
      game = playMove(game, moves[Math.floor(rng() * moves.length)]);
    }
  }
  return out;
}

/** Positions from seeded games between two bots (realistic positions). */
function botPositions(seed: number, games: number, white: BotId, black: BotId): Game[] {
  const rng = mulberry32(seed);
  const out: Game[] = [];
  for (let g = 0; g < games; g++) {
    let game = createGame();
    while (gameStatus(game).state === "playing" && game.moves.length < 160) {
      out.push(game);
      game = playMove(game, chooseMove(game, game.position.turn === "w" ? white : black, rng).move);
    }
  }
  return out;
}

/** Most material the side to move can win with one capture of a piece (not a pawn). */
function bestWin(board: Board): number {
  let best = 0;
  for (const m of board.legalMoves()) {
    if (!(m & F_CAPTURE)) continue;
    const victim = m & F_EP ? PAWN : board.sq[(m >> 6) & 63] & 7;
    if (victim === KING || VALUE[victim] < 300) continue;
    best = Math.max(best, see(board, m));
  }
  return best;
}

describe("bot profiles", () => {
  it("has a profile for every bot id, weaker levels with more weaknesses", () => {
    expect(Object.keys(BOTS).sort()).toEqual([...BOT_IDS].sort());
    for (let i = 1; i < BOT_IDS.length; i++) {
      const weak = BOTS[BOT_IDS[i - 1]];
      const strong = BOTS[BOT_IDS[i]];
      expect(strong.depth).toBeGreaterThanOrEqual(weak.depth);
      expect(strong.random).toBeLessThanOrEqual(weak.random);
      expect(strong.hang).toBeLessThanOrEqual(weak.hang);
      expect(strong.takeFree).toBeGreaterThanOrEqual(weak.takeFree);
      expect(strong.seeMate).toBeGreaterThanOrEqual(weak.seeMate);
      expect(strong.leaveBook).toBeLessThanOrEqual(weak.leaveBook);
    }
  });
});

describe("chooseMove", () => {
  it("never returns an illegal move (thousands of seeded positions, every level)", () => {
    const positions = randomPositions(3, 40, 60);
    expect(positions.length).toBeGreaterThan(2000);
    const rng = mulberry32(5);
    const reasons = new Set<string>();
    positions.forEach((game, i) => {
      const botId = BOT_IDS[i % BOT_IDS.length];
      const { move, reason } = chooseMove(game, botId, rng);
      expect(isLegalMove(game.position, move)).toBe(true);
      reasons.add(reason);
    });
    for (const r of reasons) expect(["book", "best", "topN", "blunder", "random"]).toContain(r);
    expect(reasons.size).toBeGreaterThanOrEqual(4);
  }, 60_000);

  it("same seed, same move; slicing does not change it", () => {
    const positions = randomPositions(9, 6, 30).filter((_, i) => i % 5 === 0);
    for (const game of positions) {
      for (const botId of BOT_IDS) {
        const a = chooseMove(game, botId, mulberry32(42));
        const b = chooseMove(game, botId, mulberry32(42));
        expect(b).toEqual(a);
        const thinking = createBotMove(game, botId, mulberry32(42));
        while (!thinking.step(200)) {
          expect(thinking.result()).toBeNull();
        }
        expect(thinking.result()).toEqual(a);
      }
    }
  });

  it("throws when there is no legal move", () => {
    expect(() => chooseMove(createGame("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1"), "b400", mulberry32(1))).toThrow();
  });

  it("b1000 finds every mate in one", () => {
    const mates: Game[] = [];
    for (const game of randomPositions(21, 300, 80)) {
      const board = Board.fromPosition(game.position);
      if (matingMoves(board, board.legalMoves()).length) mates.push(game);
      if (mates.length >= 40) break;
    }
    expect(mates.length).toBeGreaterThanOrEqual(30);
    const rng = mulberry32(8);
    for (const game of mates) {
      const { move } = chooseMove(game, "b1000", rng);
      expect(gameStatus(playMove(game, move)).state).toBe("checkmate");
    }
  });

  it("b1000 takes a free queen almost always, b400 much less often", () => {
    // Positions where a queen can be taken for free and taking it is clearly right: searches of
    // depth 1, 2 and 3 all take it.
    const offers: Game[] = [];
    for (const game of randomPositions(33, 400, 60)) {
      const board = Board.fromPosition(game.position);
      const legal = board.legalMoves();
      if (matingMoves(board, legal).length) continue;
      const queenTakes = freeCaptures(board, legal).filter((m) => (board.sq[(m >> 6) & 63] & 7) === 5 && see(board, m) >= 600);
      if (!queenTakes.length) continue;
      const clear = [1, 2, 3].every((maxDepth) => {
        const best = searchBest(game, { maxDepth, maxNodes: 20_000 }).move!;
        return game.position.board[best.to]?.type === "q";
      });
      if (!clear) continue;
      offers.push(game);
      if (offers.length >= 120) break;
    }
    expect(offers.length).toBe(120);
    const takes = (botId: BotId, seed: number) => {
      const rng = mulberry32(seed);
      let n = 0;
      for (const game of offers) {
        const { move } = chooseMove(game, botId, rng);
        if (game.position.board[move.to]?.type === "q") n += 1;
      }
      return n / offers.length;
    };
    const strong = takes("b1000", 1);
    const weak = takes("b400", 1);
    expect(strong).toBeGreaterThanOrEqual(0.95);
    expect(weak).toBeLessThan(strong - 0.25);
  }, 60_000);

  it("b400 hangs pieces far more often than b1000", () => {
    // A move "hangs" a piece when the opponent can then win at least two pawns with one capture
    // and the reference move (a full search) would not have allowed that.
    const positions = botPositions(77, 6, "b800", "b800").filter((g) => g.moves.length >= 12);
    const reference = positions.map((game) => {
      const ref = searchBest(game, { maxDepth: 3, maxNodes: 20_000 }).move!;
      return { ref, safe: bestWin(Board.fromPosition(playMove(game, ref).position)) < 200 };
    });
    const hangs = (botId: BotId) => {
      const rng = mulberry32(13);
      let n = 0;
      positions.forEach((game, i) => {
        const { move } = chooseMove(game, botId, rng);
        const after = Board.fromPosition(playMove(game, move).position);
        if (reference[i].safe && bestWin(after) >= 200) n += 1;
      });
      return n / positions.length;
    };
    const weak = hangs("b400");
    const strong = hangs("b1000");
    expect(positions.length).toBeGreaterThan(200);
    expect(weak).toBeGreaterThan(strong * 2);
  }, 60_000);

  it("weak levels still play like people: develop, keep the king home, no rook shuffling", () => {
    let kingWalks = 0;
    let undo = 0;
    let moves = 0;
    let developed = 0;
    const games = 24;
    for (let g = 0; g < games; g++) {
      const rng = mulberry32(300 + g);
      let game = createGame();
      while (gameStatus(game).state === "playing" && game.moves.length < 60) {
        const botId: BotId = game.position.turn === "w" ? "b400" : "b600";
        const { move } = chooseMove(game, botId, rng);
        const piece = game.position.board[move.from]!;
        const mine = game.moves.filter((m) => m.color === game.position.turn);
        const last = mine[mine.length - 1]?.move;
        moves += 1;
        if (piece.type === "k" && Math.abs(fileOf(move.to) - fileOf(move.from)) !== 2 && game.moves.length < 30) {
          const checked = gameStatus(game).inCheck;
          if (!checked) kingWalks += 1;
        }
        if (last && last.from === move.to && last.to === move.from && piece.type !== "p") undo += 1;
        game = playMove(game, move);
      }
      // Minor pieces White (b400) moved off the back rank in its first ten moves.
      const firstTen = game.moves.filter((m, i) => m.color === "w" && i < 20);
      const minors = new Set(
        firstTen
          .filter((m) => /^[NB]/.test(m.san) && rankOf(m.move.from) === 0)
          .map((m) => m.move.from),
      );
      if (minors.size >= 2) developed += 1;
    }
    expect(kingWalks / moves).toBeLessThan(0.02);
    expect(undo / moves).toBeLessThan(0.04);
    expect(developed / games).toBeGreaterThan(0.6);
  });

  it("uses the profile weaknesses: weak levels blunder and play random moves, b1000 mostly best", () => {
    const positions = botPositions(5, 4, "b900", "b900");
    const count = (botId: BotId) => {
      const rng = mulberry32(17);
      const c: Record<string, number> = {};
      for (const game of positions) {
        const { reason } = chooseMove(game, botId, rng);
        c[reason] = (c[reason] ?? 0) + 1;
      }
      return c;
    };
    const weak = count("b400");
    const strong = count("b1000");
    expect(weak.random ?? 0).toBeGreaterThan(positions.length * 0.05);
    expect(strong.random ?? 0).toBe(0);
    expect(strong.best).toBeGreaterThan(positions.length * 0.5);
  });
});
