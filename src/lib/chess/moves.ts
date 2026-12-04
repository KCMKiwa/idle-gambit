import { fileOf, makePiece, onBoard, parseSquare, rankOf, squareAt, squareName } from "./squares";
import { opposite } from "./types";
import type { Color, Move, Piece, Position, PromotionType } from "./types";

// ---------------------------------------------------------------------------
// Precomputed geometry
// ---------------------------------------------------------------------------

function jumpTable(deltas: [number, number][]): number[][] {
  const table: number[][] = [];
  for (let sq = 0; sq < 64; sq++) {
    const list: number[] = [];
    for (const [df, dr] of deltas) {
      const f = fileOf(sq) + df;
      const r = rankOf(sq) + dr;
      if (onBoard(f, r)) list.push(squareAt(f, r));
    }
    table.push(list);
  }
  return table;
}

export const KNIGHT_TARGETS: readonly number[][] = jumpTable([
  [1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2],
]);
export const KING_TARGETS: readonly number[][] = jumpTable([
  [0, 1], [1, 1], [1, 0], [1, -1], [0, -1], [-1, -1], [-1, 0], [-1, 1],
]);

/** Direction order: 0-3 orthogonal (N, S, E, W), 4-7 diagonal (NE, NW, SE, SW). */
const DIRECTIONS: [number, number][] = [
  [0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, 1], [1, -1], [-1, -1],
];

/** RAYS[sq][dir] = squares from sq outward in that direction, nearest first. */
export const RAYS: readonly number[][][] = (() => {
  const all: number[][][] = [];
  for (let sq = 0; sq < 64; sq++) {
    const perDir: number[][] = [];
    for (const [df, dr] of DIRECTIONS) {
      const ray: number[] = [];
      let f = fileOf(sq) + df;
      let r = rankOf(sq) + dr;
      while (onBoard(f, r)) {
        ray.push(squareAt(f, r));
        f += df;
        r += dr;
      }
      perDir.push(ray);
    }
    all.push(perDir);
  }
  return all;
})();

const ORTHO_DIRS = [0, 1, 2, 3];
const DIAG_DIRS = [4, 5, 6, 7];
const PROMOTIONS: PromotionType[] = ["q", "r", "b", "n"];

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

export function findKing(pos: Position, color: Color): number | null {
  for (let sq = 0; sq < 64; sq++) {
    const p = pos.board[sq];
    if (p && p.type === "k" && p.color === color) return sq;
  }
  return null;
}

export function sameMove(a: Move, b: Move): boolean {
  return a.from === b.from && a.to === b.to && (a.promotion ?? null) === (b.promotion ?? null);
}

export function moveToUci(m: Move): string {
  return squareName(m.from) + squareName(m.to) + (m.promotion ?? "");
}

/** "e7e8q" -> { from: e7, to: e8, promotion: "q" }. */
export function uciToMove(uci: string): Move {
  const m = /^([a-h][1-8])([a-h][1-8])([qrbn])?$/.exec(uci);
  if (!m) throw new Error(`Invalid UCI move: ${uci}`);
  const move: Move = { from: parseSquare(m[1]), to: parseSquare(m[2]) };
  if (m[3]) move.promotion = m[3] as PromotionType;
  return move;
}

export function isCastlingMove(pos: Position, move: Move): boolean {
  const p = pos.board[move.from];
  return !!p && p.type === "k" && Math.abs(fileOf(move.to) - fileOf(move.from)) === 2;
}

export function isEnPassantMove(pos: Position, move: Move): boolean {
  const p = pos.board[move.from];
  return (
    !!p &&
    p.type === "p" &&
    move.to === pos.epSquare &&
    fileOf(move.from) !== fileOf(move.to) &&
    pos.board[move.to] === null
  );
}

/** True when the move takes an enemy piece (including en passant). */
export function isCapture(pos: Position, move: Move): boolean {
  const mover = pos.board[move.from];
  const target = pos.board[move.to];
  if (!mover) return false;
  if (target && target.color !== mover.color) return true;
  return isEnPassantMove(pos, move);
}

/** The square of the piece a move captures (differs from `to` only for en passant), or null. */
export function capturedSquare(pos: Position, move: Move): number | null {
  if (isEnPassantMove(pos, move)) {
    const mover = pos.board[move.from] as Piece;
    return move.to + (mover.color === "w" ? -8 : 8);
  }
  const mover = pos.board[move.from];
  const target = pos.board[move.to];
  return mover && target && target.color !== mover.color ? move.to : null;
}

// ---------------------------------------------------------------------------
// Attacks
// ---------------------------------------------------------------------------

/** Squares (with pieces of `byColor`) that attack `sq`. Pawns attack diagonally forward only. */
export function attackersOf(pos: Position, sq: number, byColor: Color): number[] {
  const board = pos.board;
  const result: number[] = [];
  const f = fileOf(sq);
  const r = rankOf(sq);
  // Pawns: a white pawn attacks up-left / up-right, so it sits one rank below the target.
  const pr = byColor === "w" ? r - 1 : r + 1;
  for (const pf of [f - 1, f + 1]) {
    if (!onBoard(pf, pr)) continue;
    const s = squareAt(pf, pr);
    const p = board[s];
    if (p && p.color === byColor && p.type === "p") result.push(s);
  }
  for (const s of KNIGHT_TARGETS[sq]) {
    const p = board[s];
    if (p && p.color === byColor && p.type === "n") result.push(s);
  }
  for (const s of KING_TARGETS[sq]) {
    const p = board[s];
    if (p && p.color === byColor && p.type === "k") result.push(s);
  }
  for (let d = 0; d < 8; d++) {
    for (const s of RAYS[sq][d]) {
      const p = board[s];
      if (!p) continue;
      if (p.color === byColor) {
        const slides = d < 4 ? p.type === "r" || p.type === "q" : p.type === "b" || p.type === "q";
        if (slides) result.push(s);
      }
      break;
    }
  }
  return result;
}

export function isSquareAttacked(pos: Position, sq: number, byColor: Color): boolean {
  const board = pos.board;
  const f = fileOf(sq);
  const r = rankOf(sq);
  const pr = byColor === "w" ? r - 1 : r + 1;
  if (pr >= 0 && pr < 8) {
    if (f > 0) {
      const p = board[squareAt(f - 1, pr)];
      if (p && p.color === byColor && p.type === "p") return true;
    }
    if (f < 7) {
      const p = board[squareAt(f + 1, pr)];
      if (p && p.color === byColor && p.type === "p") return true;
    }
  }
  for (const s of KNIGHT_TARGETS[sq]) {
    const p = board[s];
    if (p && p.color === byColor && p.type === "n") return true;
  }
  for (const s of KING_TARGETS[sq]) {
    const p = board[s];
    if (p && p.color === byColor && p.type === "k") return true;
  }
  for (let d = 0; d < 8; d++) {
    const ray = RAYS[sq][d];
    for (let i = 0; i < ray.length; i++) {
      const p = board[ray[i]];
      if (!p) continue;
      if (p.color === byColor) {
        if (p.type === "q") return true;
        if (d < 4 ? p.type === "r" : p.type === "b") return true;
      }
      break;
    }
  }
  return false;
}

/** False for a side without a king. */
export function inCheck(pos: Position, color: Color): boolean {
  const k = findKing(pos, color);
  return k !== null && isSquareAttacked(pos, k, opposite(color));
}

// ---------------------------------------------------------------------------
// Move generation
// ---------------------------------------------------------------------------

const CASTLES = {
  w: [
    { right: "wK", king: 4, rook: 7, to: 6, empty: [5, 6], safe: [4, 5, 6] },
    { right: "wQ", king: 4, rook: 0, to: 2, empty: [1, 2, 3], safe: [4, 3, 2] },
  ],
  b: [
    { right: "bK", king: 60, rook: 63, to: 62, empty: [61, 62], safe: [60, 61, 62] },
    { right: "bQ", king: 60, rook: 56, to: 58, empty: [57, 58, 59], safe: [60, 59, 58] },
  ],
} as const;

export type CastlingSide = "K" | "Q";

export type CastlingProblem =
  | "no-right"
  | "pieces-missing"
  | "path-blocked"
  | "in-check"
  | "through-check"
  | "into-check";

/**
 * Why castling to `side` is not allowed for the side to move, or null if it is allowed.
 * "no-right": king or that rook has moved before (no castling right in the position).
 */
export function castlingProblem(pos: Position, side: CastlingSide): CastlingProblem | null {
  const color = pos.turn;
  const c = CASTLES[color][side === "K" ? 0 : 1];
  if (!pos.castling[c.right]) return "no-right";
  const king = pos.board[c.king];
  const rook = pos.board[c.rook];
  if (!king || king.type !== "k" || king.color !== color) return "pieces-missing";
  if (!rook || rook.type !== "r" || rook.color !== color) return "pieces-missing";
  if (c.empty.some((s) => pos.board[s] !== null)) return "path-blocked";
  const enemy = opposite(color);
  if (isSquareAttacked(pos, c.safe[0], enemy)) return "in-check";
  if (isSquareAttacked(pos, c.safe[1], enemy)) return "through-check";
  if (isSquareAttacked(pos, c.safe[2], enemy)) return "into-check";
  return null;
}

function pushPawnMove(moves: Move[], from: number, to: number, promoRank: number): void {
  if (rankOf(to) === promoRank) {
    for (const promotion of PROMOTIONS) moves.push({ from, to, promotion });
  } else {
    moves.push({ from, to });
  }
}

/** Moves of the piece on `from` for the side to move, ignoring whether the own king is left in check. */
export function pseudoLegalMovesFrom(pos: Position, from: number): Move[] {
  const moves: Move[] = [];
  const board = pos.board;
  const piece = board[from];
  const color = pos.turn;
  if (!piece || piece.color !== color) return moves;

  switch (piece.type) {
    case "p": {
      const dir = color === "w" ? 8 : -8;
      const startRank = color === "w" ? 1 : 6;
      const promoRank = color === "w" ? 7 : 0;
      const one = from + dir;
      if (one >= 0 && one < 64 && !board[one]) {
        pushPawnMove(moves, from, one, promoRank);
        const two = one + dir;
        if (rankOf(from) === startRank && !board[two]) moves.push({ from, to: two });
      }
      const f = fileOf(from);
      const r = rankOf(from) + (color === "w" ? 1 : -1);
      if (r >= 0 && r < 8) {
        for (const tf of [f - 1, f + 1]) {
          if (tf < 0 || tf > 7) continue;
          const to = squareAt(tf, r);
          const target = board[to];
          if (target && target.color !== color) pushPawnMove(moves, from, to, promoRank);
          else if (!target && to === pos.epSquare) moves.push({ from, to });
        }
      }
      break;
    }
    case "n":
    case "k": {
      const table = piece.type === "n" ? KNIGHT_TARGETS : KING_TARGETS;
      for (const to of table[from]) {
        const target = board[to];
        if (!target || target.color !== color) moves.push({ from, to });
      }
      if (piece.type === "k") {
        for (const side of ["K", "Q"] as const) {
          const c = CASTLES[color][side === "K" ? 0 : 1];
          if (from === c.king && castlingProblem(pos, side) === null) moves.push({ from, to: c.to });
        }
      }
      break;
    }
    default: {
      const dirs = piece.type === "r" ? ORTHO_DIRS : piece.type === "b" ? DIAG_DIRS : [...ORTHO_DIRS, ...DIAG_DIRS];
      for (const d of dirs) {
        for (const to of RAYS[from][d]) {
          const target = board[to];
          if (!target) {
            moves.push({ from, to });
            continue;
          }
          if (target.color !== color) moves.push({ from, to });
          break;
        }
      }
    }
  }
  return moves;
}

/** All moves for the side to move, ignoring whether the own king is left in check. */
export function pseudoLegalMoves(pos: Position): Move[] {
  const moves: Move[] = [];
  for (let sq = 0; sq < 64; sq++) {
    const p = pos.board[sq];
    if (p && p.color === pos.turn) {
      const list = pseudoLegalMovesFrom(pos, sq);
      for (let i = 0; i < list.length; i++) moves.push(list[i]);
    }
  }
  return moves;
}

/**
 * Plays a move and returns the new position (the input is not modified). The move is assumed to be
 * at least pseudo-legal. A pawn reaching the last rank without `promotion` becomes a queen.
 */
export function applyMove(pos: Position, move: Move): Position {
  const board = pos.board.slice();
  const piece = board[move.from];
  if (!piece) throw new Error(`No piece on ${squareName(move.from)}`);
  const castling = { ...pos.castling };
  let epSquare: number | null = null;

  if (piece.type === "p") {
    if (move.to === pos.epSquare && fileOf(move.from) !== fileOf(move.to) && !board[move.to]) {
      board[move.to + (piece.color === "w" ? -8 : 8)] = null;
    }
    if (Math.abs(move.to - move.from) === 16) epSquare = (move.from + move.to) / 2;
  }

  board[move.to] = piece;
  board[move.from] = null;

  if (piece.type === "p" && (rankOf(move.to) === 7 || rankOf(move.to) === 0)) {
    board[move.to] = makePiece(piece.color, move.promotion ?? "q");
  }

  if (piece.type === "k") {
    if (piece.color === "w") {
      castling.wK = false;
      castling.wQ = false;
    } else {
      castling.bK = false;
      castling.bQ = false;
    }
    const df = fileOf(move.to) - fileOf(move.from);
    if (Math.abs(df) === 2) {
      const rank = rankOf(move.from);
      const rookFrom = squareAt(df > 0 ? 7 : 0, rank);
      const rookTo = squareAt(df > 0 ? 5 : 3, rank);
      board[rookTo] = board[rookFrom];
      board[rookFrom] = null;
    }
  }

  for (const sq of [move.from, move.to]) {
    if (sq === 0) castling.wQ = false;
    else if (sq === 7) castling.wK = false;
    else if (sq === 56) castling.bQ = false;
    else if (sq === 63) castling.bK = false;
  }

  return { board, turn: opposite(pos.turn), castling, epSquare };
}

/** True if the move (pseudo-legal for the side to move) does not leave the mover's king attacked. */
export function keepsKingSafe(pos: Position, move: Move): boolean {
  const color = pos.turn;
  const next = applyMove(pos, move);
  const k = findKing(next, color);
  return k === null || !isSquareAttacked(next, k, opposite(color));
}

/**
 * Legal moves for the side to move. A side without a king has no king to protect, so for it every
 * pseudo-legal move is legal (used by the lone-piece lessons).
 */
export function legalMoves(pos: Position): Move[] {
  const pseudo = pseudoLegalMoves(pos);
  if (findKing(pos, pos.turn) === null) return pseudo;
  return pseudo.filter((m) => keepsKingSafe(pos, m));
}

export function legalMovesFrom(pos: Position, from: number): Move[] {
  const pseudo = pseudoLegalMovesFrom(pos, from);
  if (findKing(pos, pos.turn) === null) return pseudo;
  return pseudo.filter((m) => keepsKingSafe(pos, m));
}

export function isLegalMove(pos: Position, move: Move): boolean {
  return legalMovesFrom(pos, move.from).some((m) => sameMove(m, move));
}

export function isCheckmate(pos: Position): boolean {
  return inCheck(pos, pos.turn) && legalMoves(pos).length === 0;
}

/** Not in check and no legal move (a side without a king and without moves also counts). */
export function isStalemate(pos: Position): boolean {
  return !inCheck(pos, pos.turn) && legalMoves(pos).length === 0;
}

/** Counts leaf nodes of the legal move tree to `depth` plies. */
export function perft(pos: Position, depth: number): number {
  if (depth === 0) return 1;
  const moves = legalMoves(pos);
  if (depth === 1) return moves.length;
  let total = 0;
  for (const m of moves) total += perft(applyMove(pos, m), depth - 1);
  return total;
}
