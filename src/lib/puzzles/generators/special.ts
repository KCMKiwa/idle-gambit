// Special moves: castling, en passant and promotion.
import { fileOf, inCheck, isCastlingMove, isEnPassantMove, onBoard, rankOf, squareAt, squareDistance } from "../../chess";
import type { CastlingRights, Position } from "../../chess";
import {
  NO_CASTLING,
  acceptedMoves,
  black,
  emptyBoard,
  isSanePosition,
  makeExercise,
  placeRandom,
  white,
  whiteToMove,
} from "../build";
import type { Board } from "../build";
import { chance, pick, randInt } from "../rng";
import type { Rng } from "../rng";
import type { Exercise, SpecialKind } from "../types";

export const SPECIAL_KINDS: SpecialKind[] = ["castle", "enpassant", "promotion"];

export const SPECIAL_PROMPT: Record<SpecialKind, string> = {
  castle: "Castle your king",
  enpassant: "Black's pawn just moved two squares. Capture it en passant!",
  promotion: "Promote a pawn: move it to the last row",
};

export const SPECIAL_EXPLAIN: Record<SpecialKind, string> = {
  castle:
    "Castling: the king moves two squares toward a rook, and the rook jumps over to the king's other side.",
  enpassant:
    "En passant: a pawn that moved two squares can be captured as if it had moved only one, but only right away.",
  promotion: "A pawn that reaches the last row is promoted. A queen is almost always the best choice.",
};

/** Accepted moves for a special-move exercise of the given kind. */
export function specialExercise(position: Position, kind: SpecialKind): Exercise {
  const solutions = acceptedMoves(position, (m) => {
    if (kind === "castle") return isCastlingMove(position, m);
    if (kind === "enpassant") return isEnPassantMove(position, m);
    const p = position.board[m.from];
    return !!p && p.type === "p" && rankOf(m.to) === 7;
  });
  return makeExercise("special", position, SPECIAL_PROMPT[kind], [], solutions, SPECIAL_EXPLAIN[kind], kind);
}

function finish(board: Board, kind: SpecialKind, castling: CastlingRights, ep: number | null): Exercise | null {
  const position = whiteToMove(board, castling, ep);
  if (!isSanePosition(position) || inCheck(position, "w")) return null;
  const ex = specialExercise(position, kind);
  return ex.solutions.length ? ex : null;
}

function generateCastle(rng: Rng): Exercise | null {
  const board = emptyBoard();
  board[4] = white("k");
  const sides = pick(rng, ["K", "Q", "KQ", "KQ"] as const);
  const castling: CastlingRights = { ...NO_CASTLING };
  if (sides.includes("K")) {
    board[7] = white("r");
    castling.wK = true;
  }
  if (sides.includes("Q")) {
    board[0] = white("r");
    castling.wQ = true;
  }
  for (let f = 0; f < 8; f++) if (chance(rng, 0.6)) board[squareAt(f, 1)] = white("p");
  // Sometimes a minor piece still stands between king and rook on one side.
  if (chance(rng, 0.25)) {
    const s = pick(rng, [1, 2, 3, 5, 6]);
    board[s] = white(pick(rng, ["n", "b"] as const));
  }
  if (placeRandom(rng, board, black("k"), (s) => rankOf(s) >= 4) === null) return null;
  const extra = randInt(rng, 0, 2);
  for (let i = 0; i < extra; i++) {
    const t = pick(rng, ["b", "r", "n", "q", "p"] as const);
    if (placeRandom(rng, board, black(t), (s) => rankOf(s) >= 2) === null) return null;
  }
  return finish(board, "castle", castling, null);
}

function generateEnPassant(rng: Rng): Exercise | null {
  const board = emptyBoard();
  const f = randInt(rng, 0, 7);
  const bp = squareAt(f, 4);
  board[bp] = black("p");
  const sides = [f - 1, f + 1].filter((x) => onBoard(x, 4));
  const first = pick(rng, sides);
  board[squareAt(first, 4)] = white("p");
  for (const x of sides) if (x !== first && chance(rng, 0.25)) board[squareAt(x, 4)] = white("p");
  const ep = squareAt(f, 5);
  const keepFree = (s: number) => s !== ep && s !== squareAt(f, 6);

  if (placeRandom(rng, board, white("k"), (s) => rankOf(s) <= 2) === null) return null;
  if (placeRandom(rng, board, black("k"), (s) => rankOf(s) >= 5 && keepFree(s)) === null) return null;
  const extraWhite = randInt(rng, 0, 2);
  for (let i = 0; i < extraWhite; i++) {
    if (placeRandom(rng, board, white("p"), (s) => rankOf(s) <= 2 && keepFree(s)) === null) return null;
  }
  if (chance(rng, 0.5)) {
    const t = pick(rng, ["p", "n", "b"] as const);
    if (placeRandom(rng, board, black(t), (s) => rankOf(s) >= 3 && keepFree(s)) === null) return null;
  }
  return finish(board, "enpassant", NO_CASTLING, ep);
}

function generatePromotion(rng: Rng): Exercise | null {
  const board = emptyBoard();
  const f = randInt(rng, 0, 7);
  const from = squareAt(f, 6);
  board[from] = white("p");
  const ahead = squareAt(f, 7);
  const diagonals = [f - 1, f + 1].filter((x) => onBoard(x, 7)).map((x) => squareAt(x, 7));
  if (chance(rng, 0.4)) {
    // A capture onto the last row; sometimes the square straight ahead is blocked.
    board[pick(rng, diagonals)] = black(pick(rng, ["r", "n", "b", "q"] as const));
    if (chance(rng, 0.5)) board[ahead] = black(pick(rng, ["r", "n", "b"] as const));
  }
  if (placeRandom(rng, board, white("k"), (s) => rankOf(s) <= 3) === null) return null;
  if (placeRandom(rng, board, black("k"), (s) => squareDistance(s, from) >= 2 || chance(rng, 0.5)) === null) {
    return null;
  }
  if (chance(rng, 0.5)) {
    const t = pick(rng, ["p", "n", "b"] as const);
    if (placeRandom(rng, board, black(t), (s) => fileOf(s) !== f || rankOf(s) < 6) === null) return null;
  }
  return finish(board, "promotion", NO_CASTLING, null);
}

export function generateSpecial(rng: Rng, kind: SpecialKind = pick(rng, SPECIAL_KINDS)): Exercise | null {
  if (kind === "castle") return generateCastle(rng);
  if (kind === "enpassant") return generateEnPassant(rng);
  return generatePromotion(rng);
}
