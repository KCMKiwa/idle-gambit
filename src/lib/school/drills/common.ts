// Shared helpers for the Master Class drill generators.
import { attackersOf, findKing, inCheck, isLegalMove, rankOf, squareDistance } from "../../chess";
import type { Move, Piece, Position } from "../../chess";
import { black, isSanePosition, placeRandom, white } from "../../puzzles/build";
import type { Board } from "../../puzzles/build";
import { pick } from "../../puzzles/rng";
import type { Rng } from "../../puzzles/rng";
import type { Drill, DrillChapterId, DrillKind } from "../types";

export function makeDrill(
  chapterId: DrillChapterId,
  kind: DrillKind,
  position: Position,
  prompt: string,
  solutions: Move[],
  explain: string,
  extra: Partial<Drill> = {},
): Drill {
  return { chapterId, kind, position, prompt, markers: [], solutions, explain, sideToMove: "w", ...extra };
}

/**
 * Invariants of every drill position: White to move, both kings, Black not in check, no pawn on
 * the first or last rank, kings apart, and every solution legal.
 */
export function isValidDrill(d: Drill): boolean {
  const pos = d.position;
  if (pos.turn !== "w" || d.sideToMove !== "w") return false;
  if (!isSanePosition(pos) || inCheck(pos, "b")) return false;
  if (findKing(pos, "w") === null || findKing(pos, "b") === null) return false;
  if (!d.solutions.length || !d.solutions.every((m) => isLegalMove(pos, m))) return false;
  return true;
}

const NO_RIGHTS = { wK: false, wQ: false, bK: false, bQ: false };

/** Empty squares from which `piece` would attack `target` (pawns never on rank 1 or 8). */
export function squaresAttacking(board: Board, piece: Piece, target: number): number[] {
  const out: number[] = [];
  for (let sq = 0; sq < 64; sq++) {
    if (board[sq] || sq === target) continue;
    if (piece.type === "p" && (rankOf(sq) === 0 || rankOf(sq) === 7)) continue;
    board[sq] = piece;
    const hits = attackersOf({ board, turn: piece.color, castling: NO_RIGHTS, epSquare: null }, target, piece.color);
    board[sq] = null;
    if (hits.includes(sq)) out.push(sq);
  }
  return out;
}

/** Puts `piece` on a random empty square from which it attacks `target`. */
export function placeAttacker(
  rng: Rng,
  board: Board,
  piece: Piece,
  target: number,
  ok: (sq: number) => boolean = () => true,
): number | null {
  const options = squaresAttacking(board, piece, target).filter(ok);
  if (!options.length) return null;
  const sq = pick(rng, options);
  board[sq] = piece;
  return sq;
}

/** White king low, black king high, at least `gap` king steps apart. */
export function placeKings(rng: Rng, board: Board, gap = 3): { wk: number; bk: number } | null {
  const wk = placeRandom(rng, board, white("k"), (s) => rankOf(s) <= 1);
  if (wk === null) return null;
  const bk = placeRandom(rng, board, black("k"), (s) => rankOf(s) >= 6 && squareDistance(s, wk) >= gap);
  if (bk === null) return null;
  return { wk, bk };
}

export const includesMove = (list: Move[], m: Move): boolean =>
  list.some((x) => x.from === m.from && x.to === m.to && (x.promotion ?? null) === (m.promotion ?? null));
