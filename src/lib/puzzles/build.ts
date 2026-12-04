// Shared helpers for the exercise generators.
import {
  applyMove,
  findKing,
  inCheck,
  legalMoves,
  makePiece,
  rankOf,
  squareDistance,
} from "../chess";
import type { CastlingRights, Move, Piece, PieceType, Position } from "../chess";
import type { LessonId } from "../lessonIds";
import { pick } from "./rng";
import type { Rng } from "./rng";
import type { Exercise, SpecialKind } from "./types";

export type Board = (Piece | null)[];

export const NO_CASTLING: CastlingRights = { wK: false, wQ: false, bK: false, bQ: false };

export const white = (t: PieceType): Piece => makePiece("w", t);
export const black = (t: PieceType): Piece => makePiece("b", t);

export const PIECE_VALUES: Record<PieceType, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

export function emptyBoard(): Board {
  return new Array<Piece | null>(64).fill(null);
}

export const isBackRank = (sq: number): boolean => rankOf(sq) === 0 || rankOf(sq) === 7;

/** A White-to-move position from a board. */
export function whiteToMove(
  board: Board,
  castling: CastlingRights = NO_CASTLING,
  epSquare: number | null = null,
): Position {
  return { board: board.slice(), turn: "w", castling: { ...castling }, epSquare };
}

/** Random empty square satisfying `ok`, or null if there is none. */
export function randomEmpty(rng: Rng, board: Board, ok: (sq: number) => boolean = () => true): number | null {
  const options: number[] = [];
  for (let sq = 0; sq < 64; sq++) if (!board[sq] && ok(sq)) options.push(sq);
  return options.length ? pick(rng, options) : null;
}

/** Places `piece` on a random empty square (pawns never on rank 1 or 8). Returns the square or null. */
export function placeRandom(
  rng: Rng,
  board: Board,
  piece: Piece,
  ok: (sq: number) => boolean = () => true,
): number | null {
  const sq = randomEmpty(rng, board, (s) => ok(s) && !(piece.type === "p" && isBackRank(s)));
  if (sq !== null) board[sq] = piece;
  return sq;
}

/**
 * Basic sanity for every generated position: White to move, no pawn on rank 1/8, at most one king
 * per side, kings not adjacent, Black (the side not to move) not in check, castling rights and
 * en-passant square consistent with the board.
 */
export function isSanePosition(pos: Position): boolean {
  if (pos.turn !== "w") return false;
  let wk = 0;
  let bk = 0;
  for (let sq = 0; sq < 64; sq++) {
    const p = pos.board[sq];
    if (!p) continue;
    if (p.type === "p" && isBackRank(sq)) return false;
    if (p.type === "k") {
      if (p.color === "w") wk++;
      else bk++;
    }
  }
  if (wk > 1 || bk > 1) return false;
  const wKing = findKing(pos, "w");
  const bKing = findKing(pos, "b");
  if (wKing !== null && bKing !== null && squareDistance(wKing, bKing) < 2) return false;
  if (inCheck(pos, "b")) return false;

  const is = (sq: number, color: "w" | "b", type: PieceType) => {
    const p = pos.board[sq];
    return !!p && p.color === color && p.type === type;
  };
  const c = pos.castling;
  if ((c.wK || c.wQ) && !is(4, "w", "k")) return false;
  if (c.wK && !is(7, "w", "r")) return false;
  if (c.wQ && !is(0, "w", "r")) return false;
  if ((c.bK || c.bQ) && !is(60, "b", "k")) return false;
  if (c.bK && !is(63, "b", "r")) return false;
  if (c.bQ && !is(56, "b", "r")) return false;

  if (pos.epSquare !== null) {
    const ep = pos.epSquare;
    if (rankOf(ep) !== 5 || pos.board[ep] || pos.board[ep + 8] || !is(ep - 8, "b", "p")) return false;
  }
  return true;
}

/** Moves the UI can play: promotions only to a queen. */
export function isQueenOrNoPromotion(m: Move): boolean {
  return m.promotion === undefined || m.promotion === "q";
}

/** Legal moves (queen promotions only) that satisfy `ok`. */
export function acceptedMoves(pos: Position, ok: (m: Move, after: Position) => boolean = () => true): Move[] {
  return legalMoves(pos).filter((m) => isQueenOrNoPromotion(m) && ok(m, applyMove(pos, m)));
}

export function makeExercise(
  lessonId: LessonId,
  position: Position,
  prompt: string,
  markers: number[],
  solutions: Move[],
  explain: string,
  kind?: SpecialKind,
): Exercise {
  const ex: Exercise = { lessonId, position, prompt, markers, solutions, explain };
  if (kind) ex.kind = kind;
  return ex;
}

export function uniqueSquares(squares: number[]): number[] {
  return [...new Set(squares)];
}
