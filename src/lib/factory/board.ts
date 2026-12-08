// The chessboard of version 4 (SPEC §15.3, §15.4): square geometry, the white pieces' moves (a
// small move generator: no checks, no castling, no en passant; sliders stop at the first piece of
// either colour) and the black positions per league and per boss. Pure and seeded.
import {
  BOSSES,
  FINAL_LEAGUE,
  HOME_SQUARES,
  LEAGUE_ARMY,
  PAWN_ADVANCE_MAX,
  PIECES,
  PIECE_VALUE,
  squareOf,
  type ArmyCounts,
} from "./constants";
import { draw, drawInt, type RngCursor } from "./rng";
import type { BlackKind, BlackPiece, PieceId } from "./types";

export const fileOf = (square: number): number => square & 7;
export const rankOf = (square: number): number => square >> 3;
export const isSquare = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) < 64;

const at = (file: number, rank: number): number => (file >= 0 && file < 8 && rank >= 0 && rank < 8 ? rank * 8 + file : -1);

const KNIGHT_JUMPS: readonly (readonly [number, number])[] = [
  [1, 2],
  [2, 1],
  [2, -1],
  [1, -2],
  [-1, -2],
  [-2, -1],
  [-2, 1],
  [-1, 2],
];
const ROOK_DIRS: readonly (readonly [number, number])[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];
const BISHOP_DIRS: readonly (readonly [number, number])[] = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];
const QUEEN_DIRS = [...ROOK_DIRS, ...BISHOP_DIRS];

/** The squares a knight's move away from `square`. */
export function knightSquares(square: number): number[] {
  const f = fileOf(square);
  const r = rankOf(square);
  const out: number[] = [];
  for (const [df, dr] of KNIGHT_JUMPS) {
    const s = at(f + df, r + dr);
    if (s >= 0) out.push(s);
  }
  return out;
}

/** The (up to) eight squares around `square`. */
export function neighbourSquares(square: number): number[] {
  const f = fileOf(square);
  const r = rankOf(square);
  const out: number[] = [];
  for (const [df, dr] of QUEEN_DIRS) {
    const s = at(f + df, r + dr);
    if (s >= 0) out.push(s);
  }
  return out;
}

/** The squares up to `radius` squares away from `square` in every direction (Long Reach, Wide Reach), nearest first. */
export function reachSquares(square: number, radius: number): number[] {
  const r = Math.max(1, Math.floor(radius));
  if (r === 1) return neighbourSquares(square);
  const f = fileOf(square);
  const rk = rankOf(square);
  const out: number[] = [];
  for (let d = 1; d <= r; d++) {
    for (let dr = -d; dr <= d; dr++) {
      for (let df = -d; df <= d; df++) {
        if (Math.max(Math.abs(df), Math.abs(dr)) !== d) continue;
        const s = at(f + df, rk + dr);
        if (s >= 0) out.push(s);
      }
    }
  }
  return out;
}

/** What stands on a square: 0 empty, > 0 a white piece, < 0 a black piece. */
export type Occupancy = Int8Array;

export function emptyBoard(): Occupancy {
  return new Int8Array(64);
}

function slide(square: number, dirs: readonly (readonly [number, number])[], occ: Occupancy, attacksOnly: boolean): number[] {
  const out: number[] = [];
  const f0 = fileOf(square);
  const r0 = rankOf(square);
  for (const [df, dr] of dirs) {
    for (let k = 1; k < 8; k++) {
      const s = at(f0 + df * k, r0 + dr * k);
      if (s < 0) break;
      if (occ[s] !== 0) {
        if (!attacksOnly || occ[s] < 0) out.push(s);
        break;
      }
      if (!attacksOnly) out.push(s);
    }
  }
  return out;
}

/**
 * Squares with a black piece that a white `kind` on `square` attacks (a pawn: one square
 * diagonally forward; sliders stop at the first piece of either colour).
 */
export function attackedBlack(kind: PieceId, square: number, occ: Occupancy): number[] {
  const f = fileOf(square);
  const r = rankOf(square);
  switch (kind) {
    case "pawn": {
      const out: number[] = [];
      for (const df of [-1, 1]) {
        const s = at(f + df, r + 1);
        if (s >= 0 && occ[s] < 0) out.push(s);
      }
      return out;
    }
    case "knight":
      return knightSquares(square).filter((s) => occ[s] < 0);
    case "bishop":
      return slide(square, BISHOP_DIRS, occ, true);
    case "rook":
      return slide(square, ROOK_DIRS, occ, true);
    case "queen":
      return slide(square, QUEEN_DIRS, occ, true);
  }
}

/** Empty squares a white `kind` on `square` can move to (a pawn: one step forward, two from rank 2). */
export function quietMoves(kind: PieceId, square: number, occ: Occupancy): number[] {
  const f = fileOf(square);
  const r = rankOf(square);
  switch (kind) {
    case "pawn": {
      const one = at(f, r + 1);
      if (one < 0 || occ[one] !== 0) return [];
      const two = r === 1 ? at(f, r + 2) : -1;
      return two >= 0 && occ[two] === 0 ? [one, two] : [one];
    }
    case "knight":
      return knightSquares(square).filter((s) => occ[s] === 0);
    case "bishop":
      return slide(square, BISHOP_DIRS, occ, false).filter((s) => occ[s] === 0);
    case "rook":
      return slide(square, ROOK_DIRS, occ, false).filter((s) => occ[s] === 0);
    case "queen":
      return slide(square, QUEEN_DIRS, occ, false).filter((s) => occ[s] === 0);
  }
}

/** The first black piece behind `square` up the file (towards rank 8), or -1 (the Skewer). */
export function behindOnFile(square: number, occ: Occupancy): number {
  for (let s = square + 8; s < 64; s += 8) {
    if (occ[s] < 0) return s;
    if (occ[s] > 0) return -1;
  }
  return -1;
}

export const LAST_RANK = 7;

// ----- positions ---------------------------------------------------------------------------

/** A black piece before it gets an id and guard points. */
export interface PlacedPiece {
  kind: BlackKind;
  square: number;
}

/** The army of a league at a share `progress` (0..1) of the way from its start to its gate. */
export function leagueArmy(league: number, progress: number): ArmyCounts {
  const row = LEAGUE_ARMY[Math.max(0, Math.min(FINAL_LEAGUE, Math.floor(league)))];
  const p = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  const out = {} as Record<PieceId, number>;
  for (const k of PIECES) out[k] = Math.round(row.from[k] + (row.to[k] - row.from[k]) * p);
  return out;
}

/** Back-rank squares per kind in the order they fill (the standard set-up). */
const BACK_SQUARES: Readonly<Record<Exclude<PieceId, "pawn">, readonly number[]>> = {
  knight: [squareOf("g8"), squareOf("b8")],
  bishop: [squareOf("f8"), squareOf("c8")],
  rook: [squareOf("h8"), squareOf("a8")],
  queen: [squareOf("d8")],
};

/** Pawn files in the order they fill (centre first). */
const PAWN_FILES = [4, 3, 5, 2, 6, 1, 7, 0];

/**
 * A normal game's black position (SPEC §15.3): the king on e8 (sometimes castled on g8 or c8),
 * the pieces on their home squares, the pawns on rank 7 with some pushed up to two ranks forward
 * (never below rank 5). Seeded and deterministic.
 */
export function positionFor(league: number, progress: number, rng: RngCursor): PlacedPiece[] {
  const counts = leagueArmy(league, progress);
  const out: PlacedPiece[] = [];
  const roll = draw(rng);
  const kingSquare = roll < 0.7 ? squareOf("e8") : roll < 0.9 ? squareOf("g8") : squareOf("c8");
  out.push({ kind: "king", square: kingSquare });
  const taken = new Set<number>([kingSquare]);
  for (const kind of ["queen", "rook", "bishop", "knight"] as const) {
    const squares = BACK_SQUARES[kind];
    // Which of the two home squares the first piece of a pair takes is seeded.
    const order = squares.length > 1 && draw(rng) < 0.5 ? [squares[1], squares[0]] : squares;
    for (let i = 0; i < counts[kind] && i < order.length; i++) {
      let sq = order[i];
      if (taken.has(sq)) sq = freeBackSquare(taken);
      if (sq < 0) continue;
      out.push({ kind, square: sq });
      taken.add(sq);
    }
  }
  // Pawns: the first files from the centre, a seeded few of them skipped for variety.
  const files = PAWN_FILES.slice();
  for (let i = files.length - 1; i > 0; i--) {
    // A light shuffle: swap neighbours in the fill order now and then.
    if (draw(rng) < 0.35) [files[i], files[i - 1]] = [files[i - 1], files[i]];
  }
  for (let i = 0; i < Math.min(8, counts.pawn); i++) {
    const file = files[i];
    const advance = drawInt(rng, 0, PAWN_ADVANCE_MAX);
    let sq = at(file, 6 - advance);
    if (taken.has(sq)) sq = at(file, 6);
    if (taken.has(sq)) continue;
    out.push({ kind: "pawn", square: sq });
    taken.add(sq);
  }
  return out;
}

function freeBackSquare(taken: Set<number>): number {
  for (let s = 56; s < 64; s++) if (!taken.has(s)) return s;
  for (let s = 48; s < 56; s++) if (!taken.has(s)) return s;
  return -1;
}

/** A boss's army (his first wave; the Champion's second wave is `bossWave`). */
export function bossPosition(league: number): PlacedPiece[] {
  const def = BOSSES[Math.max(0, Math.min(FINAL_LEAGUE, Math.floor(league)))];
  return def.layout.map(([kind, name]) => ({ kind, square: squareOf(name) }));
}

export function bossWave(league: number): PlacedPiece[] {
  const def = BOSSES[Math.max(0, Math.min(FINAL_LEAGUE, Math.floor(league)))];
  return (def.wave ?? []).map(([kind, name]) => ({ kind, square: squareOf(name) }));
}

/** Piece value points of a placed army (the king counts 2). */
export function valueOf(pieces: readonly { kind: BlackKind }[]): number {
  let v = 0;
  for (const p of pieces) v += PIECE_VALUE[p.kind];
  return v;
}

/** Builds the occupancy map of a position and an army. */
export function occupancy(black: readonly BlackPiece[], white: readonly { square: number }[]): Occupancy {
  const occ = emptyBoard();
  for (const b of black) occ[b.square] = -1;
  for (const w of white) occ[w.square] = 1;
  return occ;
}

/** The home squares of an army with these counts, in recruiting order. */
export function homeSquaresFor(kind: PieceId, count: number): number[] {
  return HOME_SQUARES[kind].slice(0, Math.max(0, Math.min(HOME_SQUARES[kind].length, Math.floor(count))));
}
