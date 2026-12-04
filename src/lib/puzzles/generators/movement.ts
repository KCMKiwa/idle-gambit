// Generators for the movement lessons: pawn, rook, bishop, knight, queen (lone piece, no kings) and king.
import {
  KING_TARGETS,
  PIECE_NAMES,
  RAYS,
  inCheck,
  legalMovesFrom,
  rankOf,
  squareAt,
  squareDistance,
} from "../../chess";
import type { Piece, PieceType, Position } from "../../chess";
import type { LessonId } from "../../lessonIds";
import {
  black,
  emptyBoard,
  isBackRank,
  isSanePosition,
  makeExercise,
  placeRandom,
  uniqueSquares,
  white,
  whiteToMove,
} from "../build";
import type { Board } from "../build";
import { chance, pick, randInt, shuffle } from "../rng";
import type { Rng } from "../rng";
import type { Exercise } from "../types";

export const MOVEMENT_EXPLAIN: Record<"p" | "r" | "b" | "n" | "q" | "k", string> = {
  p: "Pawns move straight forward one square, or two from their starting square, and can never jump over a piece.",
  r: "Rooks move any number of squares along a row or a column, but stop at the first piece in the way.",
  b: "Bishops move any number of squares along a diagonal, but stop at the first piece in the way.",
  n: "Knights jump in an L: two squares straight, then one to the side. Pieces in between do not matter.",
  q: "The queen moves any number of squares along rows, columns and diagonals, but she cannot jump.",
  k: "The king moves one square in any direction, but never onto a square an enemy piece attacks.",
};

export const movementPrompt = (type: PieceType): string => `Move the ${PIECE_NAMES[type]} to a ★`;

const SLIDER_DIRS: Partial<Record<PieceType, number[]>> = {
  r: [0, 1, 2, 3],
  b: [4, 5, 6, 7],
  q: [0, 1, 2, 3, 4, 5, 6, 7],
};

function blockerPiece(rng: Rng, sq: number): Piece {
  const t = pick(rng, ["p", "p", "n", "b", "r"] as const);
  return black(t === "p" && isBackRank(sq) ? "n" : t);
}

/** Empty squares on the piece's lines that lie behind the first piece in the way. */
function blockedSquares(board: Board, from: number, type: PieceType): number[] {
  const out: number[] = [];
  if (type === "p") {
    // The double step is blocked when the square right in front is taken.
    if (rankOf(from) === 1 && board[from + 8] && !board[from + 16]) out.push(from + 16);
    for (let s = from + 8; s < 64; s += 8) {
      if (board[s]) {
        for (let t = s + 8; t < 64 && t <= s + 16; t += 8) if (!board[t]) out.push(t);
        break;
      }
    }
    return out;
  }
  for (const d of SLIDER_DIRS[type] ?? []) {
    let hit = false;
    for (const s of RAYS[from][d]) {
      if (board[s]) hit = true;
      else if (hit) out.push(s);
    }
  }
  return out;
}

/**
 * Picks markers: 1-2 reachable targets plus unreachable squares (blocked ones preferred, then nearby
 * ones), 3-4 in total. Returns null when it is not possible.
 */
function chooseMarkers(
  rng: Rng,
  reach: number[],
  pools: number[][],
  weights: number[],
  minTotal = 3,
): number[] | null {
  if (reach.length === 0) return null;
  const nReach = Math.min(reach.length, chance(rng, 0.5) ? 2 : 1);
  const total = Math.max(minTotal, randInt(rng, 3, 4));
  const markers = shuffle(rng, reach).slice(0, nReach);
  const used = new Set<number>([...markers, ...reach]);
  const remaining = pools.map((p) => uniqueSquares(p).filter((s) => !used.has(s)));
  while (markers.length < total) {
    let chosen: number | null = null;
    for (let i = 0; i < remaining.length && chosen === null; i++) {
      const pool = remaining[i].filter((s) => !used.has(s));
      const last = i === remaining.length - 1;
      if (pool.length && (last || chance(rng, weights[i]))) chosen = pick(rng, pool);
    }
    if (chosen === null) {
      const any = remaining.flat().filter((s) => !used.has(s));
      if (!any.length) return null;
      chosen = pick(rng, any);
    }
    markers.push(chosen);
    used.add(chosen);
  }
  return shuffle(rng, markers);
}

function emptyWhere(board: Board, ok: (sq: number) => boolean): number[] {
  const out: number[] = [];
  for (let sq = 0; sq < 64; sq++) if (!board[sq] && ok(sq)) out.push(sq);
  return out;
}

/** Builds a movement exercise from a position with one white piece on `from` and given markers. */
export function movementExercise(
  lessonId: LessonId,
  position: Position,
  from: number,
  markers: number[],
): Exercise {
  const type = position.board[from]!.type;
  const solutions = legalMovesFrom(position, from).filter((m) => markers.includes(m.to));
  return makeExercise(lessonId, position, movementPrompt(type), markers, solutions, MOVEMENT_EXPLAIN[type as keyof typeof MOVEMENT_EXPLAIN]);
}

/** Lone white piece (pawn, rook, bishop, knight or queen) plus black blockers, no kings. */
export function generateLonePiece(lessonId: LessonId, type: "p" | "r" | "b" | "n" | "q", rng: Rng): Exercise | null {
  const board = emptyBoard();
  let from: number;
  if (type === "p") {
    from = squareAt(randInt(rng, 0, 7), chance(rng, 0.5) ? 1 : randInt(rng, 2, 5));
  } else {
    from = randInt(rng, 0, 63);
  }
  board[from] = white(type);

  if (type === "p") {
    // Sometimes a piece stands two squares ahead (it blocks the double step from the start rank).
    if (chance(rng, rankOf(from) === 1 ? 0.45 : 0.25)) {
      const s = from + 16;
      board[s] = blockerPiece(rng, s);
    }
  } else if (type === "n") {
    // Pieces right around the knight show that it jumps.
    const around = shuffle(rng, KING_TARGETS[from]).slice(0, randInt(rng, 1, 3));
    for (const s of around) board[s] = blockerPiece(rng, s);
  } else {
    const count = randInt(rng, 1, 3);
    const dirs = shuffle(rng, (SLIDER_DIRS[type] ?? []).filter((d) => RAYS[from][d].length >= 2));
    for (let i = 0; i < count; i++) {
      if (i < dirs.length && (i === 0 || chance(rng, 0.8))) {
        const ray = RAYS[from][dirs[i]];
        const s = ray[randInt(rng, 0, Math.min(ray.length - 2, 3))];
        board[s] = blockerPiece(rng, s);
      } else {
        const s = placeRandom(rng, board, black("p"), (sq) => squareDistance(sq, from) <= 3);
        if (s === null) break;
      }
    }
  }

  const position = whiteToMove(board);
  const legal = legalMovesFrom(position, from);
  const reach = uniqueSquares(legal.filter((m) => !board[m.to]).map((m) => m.to));
  const reachSet = new Set(legal.map((m) => m.to));
  const notReach = (s: number) => !reachSet.has(s) && s !== from;
  const blocked = blockedSquares(board, from, type).filter(notReach);
  const near = emptyWhere(board, (s) => notReach(s) && squareDistance(s, from) <= 2);
  const far = emptyWhere(board, (s) => notReach(s) && squareDistance(s, from) <= 4);
  const markers = chooseMarkers(rng, reach, [blocked, near, far], [0.6, 0.7, 1]);
  if (!markers) return null;
  // Keep a legal move off the ★ squares (a pawn with a single move is the exception).
  if (type !== "p" && legal.every((m) => markers.includes(m.to))) return null;
  return movementExercise(lessonId, position, from, markers);
}

/** White king with Black's king and 1-2 black pieces; some neighbouring squares are attacked. */
export function generateKing(rng: Rng): Exercise | null {
  const board = emptyBoard();
  const wk = randInt(rng, 0, 63);
  board[wk] = white("k");
  const far = (sq: number) => squareDistance(sq, wk) >= 2;
  if (placeRandom(rng, board, black("k"), far) === null) return null;
  const n = randInt(rng, 1, 2);
  for (let i = 0; i < n; i++) {
    const t = pick(rng, ["r", "b", "n", "q", "r", "p"] as const);
    if (placeRandom(rng, board, black(t), far) === null) return null;
  }
  const position = whiteToMove(board);
  if (!isSanePosition(position) || inCheck(position, "w")) return null;

  const legal = legalMovesFrom(position, wk);
  const reach = uniqueSquares(legal.filter((m) => !board[m.to]).map((m) => m.to));
  const reachSet = new Set(legal.map((m) => m.to));
  const forbidden = KING_TARGETS[wk].filter((s) => !board[s] && !reachSet.has(s));
  if (!reach.length || !forbidden.length) return null;

  const markers = [
    ...shuffle(rng, reach).slice(0, randInt(rng, 1, 2)),
    ...shuffle(rng, forbidden).slice(0, randInt(rng, 1, 2)),
  ];
  const tooFar = emptyWhere(board, (s) => squareDistance(s, wk) === 2);
  if ((markers.length < 3 || (markers.length < 4 && chance(rng, 0.4))) && tooFar.length) {
    markers.push(pick(rng, tooFar));
  }
  while (markers.length < 3) {
    const extra = [...reach, ...forbidden].filter((s) => !markers.includes(s));
    if (!extra.length) return null;
    markers.push(pick(rng, extra));
  }
  if (legal.every((m) => markers.includes(m.to))) return null;
  return movementExercise("king", position, wk, shuffle(rng, markers));
}
