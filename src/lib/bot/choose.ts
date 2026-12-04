// How a bot level picks its move: book, then the human-like weaknesses of its profile, then the
// search. All random draws happen up front, so the same seed gives the same move however the
// search is sliced.

import { fileOf, inCheck, isCastlingMove, legalMovesOf, rankOf } from "../chess";
import type { Game, Move } from "../chess";
import type { BotId } from "../curriculumIds";
import type { Rng } from "../puzzles/rng";
import { Board, F_CAPTURE, F_EP, PAWN, toMove } from "./board";
import { bookMoves } from "./book";
import { VALUE, evaluate } from "./evaluate";
import { BOTS } from "./profiles";
import { boardForGame, createBoardSearch, runToEnd } from "./search";
import type { Search } from "./search";
import { see } from "./see";

/** Which rule produced a bot move. */
export type MoveReason = "book" | "best" | "topN" | "blunder" | "random";

export interface BotMove {
  move: Move;
  reason: MoveReason;
}

/** A bot move being thought about, in slices (see `createSearch`). */
export interface BotThinking {
  step(maxNodes: number): boolean;
  readonly done: boolean;
  /** The chosen move once `done`, else null. */
  result(): BotMove | null;
}

const ROLLS = 10;

/** Enough pieces on the board that the king belongs in safety (no king walks). */
function kingShouldHide(game: Game): boolean {
  let material = 0;
  for (const p of game.position.board) if (p && p.type !== "p" && p.type !== "k") material += VALUE[" pnbrqk".indexOf(p.type)];
  return material >= 3000;
}

/**
 * Small human preferences added to the score of the bot's candidate moves: castle and develop in
 * the opening, keep the queen home early, do not walk the king, do not undo the last move.
 */
export function humanBias(game: Game): (move: Move) => number {
  const pos = game.position;
  const color = pos.turn;
  const checked = inCheck(pos, color);
  const hide = kingShouldHide(game);
  const opening = game.moves.length < 24;
  const mine = game.moves.filter((m) => m.color === color);
  const last = mine.length ? mine[mine.length - 1].move : null;
  const homeRank = color === "w" ? 0 : 7;
  const homeMinors = (color === "w" ? [1, 2, 5, 6] : [57, 58, 61, 62]).filter((s) => {
    const p = pos.board[s];
    return !!p && p.color === color && (p.type === "n" || p.type === "b");
  }).length;
  return (move: Move) => {
    const piece = pos.board[move.from];
    if (!piece) return 0;
    let bias = 0;
    const capture = pos.board[move.to] !== null;
    if (piece.type === "k" && !checked) {
      if (isCastlingMove(pos, move)) bias += 30;
      else if (hide) bias -= 60;
    }
    if (last && move.from === last.to && move.to === last.from) bias -= 40;
    if (opening) {
      if ((piece.type === "n" || piece.type === "b") && rankOf(move.from) === homeRank) bias += 15;
      if (piece.type === "q" && homeMinors >= 2) bias -= 20;
      if (piece.type === "p" && (fileOf(move.from) === 0 || fileOf(move.from) === 7)) bias -= 10;
      if (last && move.from === last.to && piece.type !== "p" && homeMinors >= 2 && !capture) bias -= 10;
    }
    return bias;
  };
}

/** A random move, weighted towards what a beginner would plausibly play. */
function plausibleRandom(game: Game, moves: Move[], roll: number): Move {
  const pos = game.position;
  const checked = inCheck(pos, pos.turn);
  const hide = kingShouldHide(game);
  const opening = game.moves.length < 24;
  const mine = game.moves.filter((m) => m.color === pos.turn);
  const last = mine.length ? mine[mine.length - 1].move : null;
  const weights = moves.map((move) => {
    const piece = pos.board[move.from];
    if (!piece) return 0;
    let w = 1;
    if (piece.type === "k" && !checked) w = isCastlingMove(pos, move) ? 4 : hide ? 0.05 : 0.7;
    if (last && move.from === last.to && move.to === last.from) w *= 0.1;
    if (pos.board[move.to]) w *= 2;
    if (opening) {
      if ((piece.type === "n" || piece.type === "b") && rankOf(move.from) === (pos.turn === "w" ? 0 : 7)) w *= 3;
      if (piece.type === "q") w *= 0.3;
      if (piece.type === "p" && (fileOf(move.from) === 0 || fileOf(move.from) === 7)) w *= 0.4;
    }
    if (move.promotion && move.promotion !== "q") w *= 0.05;
    return w;
  });
  const total = weights.reduce((a, b) => a + b, 0);
  let x = roll * total;
  for (let i = 0; i < moves.length; i++) {
    x -= weights[i];
    if (x < 0) return moves[i];
  }
  return moves[moves.length - 1];
}

/** Captures that win material outright (a hanging piece or a cheap attacker on a dear piece). */
export function freeCaptures(board: Board, legal: readonly number[]): number[] {
  return legal.filter((m) => {
    if (!(m & F_CAPTURE)) return false;
    const victim = m & F_EP ? PAWN : board.sq[(m >> 6) & 63] & 7;
    return see(board, m) >= Math.min(VALUE[victim], 200);
  });
}

/** Moves that mate at once. */
export function matingMoves(board: Board, legal: readonly number[]): number[] {
  return legal.filter((m) => {
    board.make(m);
    const mate = board.inCheck() && board.legalMoves().length === 0;
    board.unmake();
    return mate;
  });
}

/** The move that looks best without looking at any reply (material and squares only). */
function naiveBest(board: Board, legal: readonly number[], bias: (m: Move) => number): number {
  let best = legal[0];
  let bestScore = -Infinity;
  for (const m of legal) {
    board.make(m);
    const score = -evaluate(board, true) + bias(toMove(m));
    board.unmake();
    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
  }
  return best;
}

const sameAs = (a: Move, b: Move) => a.from === b.from && a.to === b.to && (a.promotion ?? null) === (b.promotion ?? null);

/**
 * Starts thinking about the bot's move. Throws when the side to move has no legal move.
 * Order of the rules: a single legal move; the opening book; a mate in one (if noticed); a random
 * move; then the search, whose result a blunder may replace (a move judged without the opponent's
 * reply, or with only the captures after it) or from whose best moves within the profile's window
 * a weaker one may be chosen. The reason is "best" whenever the move equals the search's best.
 */
export function createBotMove(game: Game, botId: BotId, rng: Rng): BotThinking {
  const p = BOTS[botId];
  const rolls = Array.from({ length: ROLLS }, () => rng());
  const legalMoves = legalMovesOf(game);
  if (legalMoves.length === 0) throw new Error("The bot has no legal move");

  const finished = (choice: BotMove): BotThinking => ({
    step: () => true,
    done: true,
    result: () => choice,
  });

  if (legalMoves.length === 1) return finished({ move: legalMoves[0], reason: "best" });

  const book = bookMoves(game);
  if (book.length > 0 && game.moves.length < p.bookPlies && rolls[0] >= p.leaveBook) {
    return finished({ move: book[Math.floor(rolls[1] * book.length)].move, reason: "book" });
  }

  const board = boardForGame(game);
  const legal = board.legalMoves();
  const bias = humanBias(game);
  const mates = matingMoves(board, legal);
  if (mates.length > 0 && rolls[2] < p.seeMate) return finished({ move: toMove(mates[0]), reason: "best" });

  // Moves the bot does not notice this time: unseen mates and, unless it notices, free captures
  // (a recapture on the square of the last capture is always seen).
  const lastMove = game.moves[game.moves.length - 1];
  const lastWasCapture = !!lastMove && lastMove.san.includes("x");
  const unseen: Move[] = mates.map(toMove);
  if (rolls[3] >= p.takeFree) {
    for (const m of freeCaptures(board, legal)) {
      if (lastWasCapture && ((m >> 6) & 63) === lastMove.move.to) continue;
      unseen.push(toMove(m));
    }
  }
  const visible = legal.filter((m) => !unseen.some((u) => sameAs(u, toMove(m))));
  const candidates = visible.length > 0 ? visible : legal;

  if (rolls[4] < p.random) {
    return finished({ move: plausibleRandom(game, candidates.map(toMove), rolls[9]), reason: "random" });
  }
  // The search always runs (its best move names the reason); a blunder replaces its result by the
  // move a careless look prefers: no reply at all ("hang"), or only the captures after the own move
  // ("missThreat").
  const hang = rolls[5] < p.hang;
  const missThreat = !hang && rolls[6] < p.missThreat;
  const wantTop = !hang && !missThreat && rolls[7] < p.topN;
  const search: Search = createBoardSearch(board, {
    maxDepth: p.depth,
    maxNodes: p.nodes,
    margin: wantTop ? p.topWindow : 0,
    exclude: unseen,
    rootBias: bias,
  });
  let choice: BotMove | null = null;
  const conclude = () => {
    const res = search.result();
    const best = res.move ?? toMove(candidates[0]);
    let careless: Move | null = null;
    if (hang) careless = toMove(naiveBest(board, candidates, bias));
    else if (missThreat && p.depth > 1) {
      const shallow = createBoardSearch(board, { maxDepth: 1, maxNodes: p.nodes, exclude: unseen, rootBias: bias });
      careless = runToEnd(shallow).move;
    }
    if (careless) {
      choice = { move: careless, reason: sameAs(careless, best) ? "best" : "blunder" };
      return;
    }
    const top = res.lines.slice(0, Math.max(1, p.topCount));
    if (wantTop && top.length > 1) {
      const i = Math.floor(rolls[8] * top.length);
      choice = { move: top[i].move, reason: i === 0 ? "best" : "topN" };
      return;
    }
    choice = { move: best, reason: "best" };
  };
  return {
    step(maxNodes: number): boolean {
      if (choice) return true;
      if (search.step(maxNodes)) conclude();
      return choice !== null;
    },
    get done() {
      return choice !== null;
    },
    result: () => choice,
  };
}

/** The bot's move, computed in one go (tests, tools and the synchronous path). */
export function chooseMove(game: Game, botId: BotId, rng: Rng): BotMove {
  const thinking = createBotMove(game, botId, rng);
  while (!thinking.step(1_000_000)) {
    // keep thinking
  }
  const result = thinking.result();
  if (!result) throw new Error("The bot found no move");
  return result;
}
