export type Color = "w" | "b";
export type PieceType = "p" | "n" | "b" | "r" | "q" | "k";
export type PromotionType = "n" | "b" | "r" | "q";

export interface Piece {
  color: Color;
  type: PieceType;
}

export interface CastlingRights {
  wK: boolean;
  wQ: boolean;
  bK: boolean;
  bQ: boolean;
}

/** Squares are 0..63 with a1 = 0, b1 = 1, ..., h8 = 63. */
export interface Position {
  board: (Piece | null)[];
  turn: Color;
  castling: CastlingRights;
  /** Square a pawn may capture onto en passant (the square behind the pawn that just moved two). */
  epSquare: number | null;
}

/**
 * A move is just origin, destination and (for pawns reaching the last rank) the promotion piece.
 * Castling is the king moving two files; en passant is a pawn moving diagonally onto `epSquare`.
 */
export interface Move {
  from: number;
  to: number;
  promotion?: PromotionType;
}

export const opposite = (c: Color): Color => (c === "w" ? "b" : "w");
