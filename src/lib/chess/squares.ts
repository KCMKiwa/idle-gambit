import type { Color, Piece, PieceType } from "./types";

export const FILES = "abcdefgh";

export const fileOf = (sq: number): number => sq & 7;
export const rankOf = (sq: number): number => sq >> 3;
/** file and rank are 0-based (file 0 = a, rank 0 = rank 1). */
export const squareAt = (file: number, rank: number): number => rank * 8 + file;
export const onBoard = (file: number, rank: number): boolean =>
  file >= 0 && file < 8 && rank >= 0 && rank < 8;

export function squareName(sq: number): string {
  return FILES[fileOf(sq)] + String(rankOf(sq) + 1);
}

export function isSquareName(name: string): boolean {
  return /^[a-h][1-8]$/.test(name);
}

/** "e4" -> 28. Throws on anything that is not a square name. */
export function parseSquare(name: string): number {
  if (!isSquareName(name)) throw new Error(`Invalid square name: ${name}`);
  return squareAt(FILES.indexOf(name[0]), Number(name[1]) - 1);
}

/** Chebyshev distance (king steps) between two squares. */
export function squareDistance(a: number, b: number): number {
  return Math.max(Math.abs(fileOf(a) - fileOf(b)), Math.abs(rankOf(a) - rankOf(b)));
}

export const isLightSquare = (sq: number): boolean => (fileOf(sq) + rankOf(sq)) % 2 === 1;

const PIECE_CACHE: Record<string, Piece> = {};
for (const color of ["w", "b"] as const) {
  for (const type of ["p", "n", "b", "r", "q", "k"] as const) {
    PIECE_CACHE[color + type] = Object.freeze({ color, type });
  }
}

/** Shared, frozen piece objects (positions never mutate pieces). */
export function makePiece(color: Color, type: PieceType): Piece {
  return PIECE_CACHE[color + type];
}

export const PIECE_NAMES: Record<PieceType, string> = {
  p: "pawn",
  n: "knight",
  b: "bishop",
  r: "rook",
  q: "queen",
  k: "king",
};
