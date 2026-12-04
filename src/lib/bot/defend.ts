// The defending lone king of the endgame drills (two rooks, queen, or rook against king): a
// full-width search to a modest depth that keeps the king as far from mate as it can see, prefers
// the centre and the opposition's distance, takes any undefended piece and scores stalemate and the
// other draws as the defender's best result.

import type { Game, Move } from "../chess";
import type { Rng } from "../puzzles/rng";
import { Board, F_CAPTURE, toMove } from "./board";
import { VALUE, centreDistance } from "./evaluate";
import { boardForGame } from "./search";

/** Plies the defender looks ahead (its move, the attacker's, its move, the attacker's). */
export const DEFEND_DEPTH = 4;
const MATE = 30000;
const DRAW = 5000;
const INF = 32000;

function leaf(board: Board, defender: number): number {
  const dk = board.king[defender];
  const ak = board.king[defender ^ 1];
  let v = -centreDistance(dk) * 10;
  if (ak >= 0) v += (Math.abs((dk & 7) - (ak & 7)) + Math.abs((dk >> 3) - (ak >> 3))) * 3;
  return board.side === defender ? v : -v;
}

function negamax(board: Board, defender: number, depth: number, alpha: number, beta: number, ply: number): number {
  const draw = board.side === defender ? DRAW : -DRAW;
  if (board.half >= 100 || board.isRepetition() || board.insufficientMaterial()) return draw;
  const moves = board.legalMoves();
  if (moves.length === 0) return board.inCheck() ? -MATE + ply : draw;
  if (depth === 0) return leaf(board, defender);
  let best = -INF;
  for (const m of moves) {
    board.make(m);
    const score = -negamax(board, defender, depth - 1, -beta, -alpha, ply + 1);
    board.unmake();
    if (score > best) best = score;
    if (score > alpha) alpha = score;
    if (alpha >= beta) break;
  }
  return best;
}

/**
 * The defending side's move in an endgame drill, or null when it has no legal move. Takes the most
 * valuable undefended piece it can; otherwise the move that a `depth`-ply full-width search rates
 * best (later mate, stalemate and other draws best of all), ties broken towards the centre and
 * then by `rng`.
 */
export function defendEndgame(game: Game, rng: Rng, depth: number = DEFEND_DEPTH): Move | null {
  const board = boardForGame(game);
  const legal = board.legalMoves();
  if (legal.length === 0) return null;
  const defender = board.side;

  let capture = 0;
  let captureValue = 0;
  for (const m of legal) {
    if (!(m & F_CAPTURE)) continue;
    const to = (m >> 6) & 63;
    const value = VALUE[board.sq[to] & 7];
    board.make(m);
    const defended = board.isAttacked(to, board.side);
    board.unmake();
    if (!defended && value > captureValue) {
      capture = m;
      captureValue = value;
    }
  }
  if (capture) return toMove(capture);

  const scored = legal.map((m) => {
    board.make(m);
    const score = -negamax(board, defender, Math.max(0, depth - 1), -INF, INF, 1);
    board.unmake();
    return { m, score, centre: centreDistance((m >> 6) & 63) };
  });
  scored.sort((a, b) => b.score - a.score || a.centre - b.centre);
  const top = scored.filter((s) => s.score === scored[0].score && s.centre === scored[0].centre);
  return toMove(top[Math.floor(rng() * top.length)].m);
}
