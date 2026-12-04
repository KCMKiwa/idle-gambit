// After-game review: for each of the player's moves, the evaluation after the move against the best
// alternative at a fixed, modest depth. Up to three mistakes with a swing of three pawns or more,
// each named where it can be named with certainty.

import { toSan } from "../chess";
import type { Color, Game, Move } from "../chess";
import { F_CAPTURE, F_EP, KING, fromMove } from "./board";
import { VALUE } from "./evaluate";
import { MATE, MATE_BOUND, boardForGame, createBoardSearch } from "./search";
import type { Search, SearchResult } from "./search";
import { see } from "./see";

export type MistakeKind = "hungPiece" | "missedCapture" | "missedMate" | "allowedMate" | "other";

export interface Mistake {
  /** Index into `game.moves`; the position before the move is `game.positions[ply]`. */
  ply: number;
  /** The move played. */
  san: string;
  /** The better move the analysis found. */
  bestSan: string;
  bestMove: Move;
  /** How much the move lost, in centipawns (scores are clamped to ±1500, a mate counts as 1500). */
  swing: number;
  kind: MistakeKind;
  /**
   * "hungPiece": the square of the player's piece that could then be taken for free;
   * "missedCapture": the square of the piece that could have been taken.
   */
  square?: number;
}

export interface AnalysisOptions {
  /** Search depth for the best move (the played move is searched one ply less). Default 3. */
  depth?: number;
  /** Node budget per search. Default 6000. */
  nodes?: number;
  /** Smallest swing reported. Default 300. */
  threshold?: number;
  /** Most mistakes reported. Default 3. */
  max?: number;
}

export interface Analysis {
  step(maxNodes: number): boolean;
  readonly done: boolean;
  /** Mistakes in game order (the biggest `max` of them); final once `done`. */
  result(): Mistake[];
}

const CLAMP = 1500;
const clampScore = (s: number) => (s >= MATE_BOUND ? CLAMP : s <= -MATE_BOUND ? -CLAMP : Math.max(-CLAMP, Math.min(CLAMP, s)));
const MIN_GAIN = 200;

/** Starts a time-sliced review of `playerColor`'s moves. */
export function createAnalysis(game: Game, playerColor: Color, options: AnalysisOptions = {}): Analysis {
  const depth = Math.max(2, options.depth ?? 3);
  const nodes = options.nodes ?? 6000;
  const threshold = options.threshold ?? 300;
  const max = options.max ?? 3;
  const found: Mistake[] = [];
  let budget = 0;
  let done = false;

  function* runSearch(search: Search): Generator<void, SearchResult, void> {
    for (;;) {
      const before = search.nodes;
      const finished = search.step(Math.max(1, budget));
      budget -= search.nodes - before;
      if (finished) return search.result();
      yield;
    }
  }

  function* run(): Generator<void, void, void> {
    for (let ply = 0; ply < game.moves.length; ply++) {
      const played = game.moves[ply];
      if (played.color !== playerColor) continue;
      const before = boardForGame(game, ply);
      const best = yield* runSearch(createBoardSearch(before, { maxDepth: depth, maxNodes: nodes }));
      if (!best.move) continue;
      if (best.move.from === played.move.from && best.move.to === played.move.to && best.move.promotion === played.move.promotion) {
        continue;
      }
      const after = boardForGame(game, ply + 1);
      let playedScore: number;
      if (after.legalMoves().length === 0) playedScore = after.inCheck() ? MATE - 1 : 0;
      else {
        const reply = yield* runSearch(createBoardSearch(after, { maxDepth: depth - 1, maxNodes: nodes }));
        playedScore = -reply.score;
      }
      const swing = clampScore(best.score) - clampScore(playedScore);
      if (swing < threshold) continue;

      const mistake: Mistake = {
        ply,
        san: played.san,
        bestSan: toSan(game.positions[ply], best.move),
        bestMove: best.move,
        swing,
        kind: "other",
      };
      if (playedScore <= -MATE_BOUND && best.score > -MATE_BOUND) mistake.kind = "allowedMate";
      else if (best.score >= MATE_BOUND && playedScore < MATE_BOUND) mistake.kind = "missedMate";
      else {
        // A piece of the player's (not a pawn) that the opponent can now win outright. A piece that
        // just captured counts only if the exchange loses more than it took.
        const took = game.positions[ply].board[played.move.to];
        const tookValue = took ? VALUE[" pnbrqk".indexOf(took.type)] : 0;
        let worst = 0;
        let square = -1;
        for (const m of after.legalMoves()) {
          if (!(m & F_CAPTURE) || m & F_EP) continue;
          const to = (m >> 6) & 63;
          const victim = after.sq[to] & 7;
          if (victim === KING || VALUE[victim] < 300) continue;
          const net = see(after, m) - (to === played.move.to ? tookValue : 0);
          if (net >= MIN_GAIN && net > worst) {
            worst = net;
            square = to;
          }
        }
        if (square >= 0) {
          mistake.kind = "hungPiece";
          mistake.square = square;
        } else {
          const bm = fromMove(before, best.move);
          if (bm && bm & F_CAPTURE && see(before, bm) >= MIN_GAIN) {
            mistake.kind = "missedCapture";
            mistake.square = bm & F_EP ? ((bm >> 6) & 63) + (before.side === 0 ? -8 : 8) : (bm >> 6) & 63;
          }
        }
      }
      found.push(mistake);
    }
  }

  const gen = run();
  const result = () =>
    [...found]
      .sort((a, b) => b.swing - a.swing || a.ply - b.ply)
      .slice(0, max)
      .sort((a, b) => a.ply - b.ply)
      .map((m) => ({ ...m, bestMove: { ...m.bestMove } }));
  return {
    step(maxNodes: number): boolean {
      if (done) return true;
      budget = Math.max(1, maxNodes);
      while (budget > 0 && !done) if (gen.next().done) done = true;
      return done;
    },
    get done() {
      return done;
    },
    result,
  };
}

/** The review in one go. */
export function analyseGame(game: Game, playerColor: Color, options: AnalysisOptions = {}): Mistake[] {
  const analysis = createAnalysis(game, playerColor, options);
  while (!analysis.step(1_000_000)) {
    // keep analysing
  }
  return analysis.result();
}
