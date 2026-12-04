// Generators for capture, check, escape and values.
import {
  KNIGHT_TARGETS,
  PIECE_NAMES,
  RAYS,
  applyMove,
  attackersOf,
  capturedSquare,
  fileOf,
  findKing,
  inCheck,
  isCapture,
  isCheckmate,
  isSquareAttacked,
  legalMovesFrom,
  onBoard,
  pseudoLegalMovesFrom,
  rankOf,
  squareAt,
  squareDistance,
} from "../../chess";
import type { Move, PieceType, Position } from "../../chess";
import {
  PIECE_VALUES,
  acceptedMoves,
  black,
  emptyBoard,
  isBackRank,
  isSanePosition,
  makeExercise,
  placeRandom,
  white,
  whiteToMove,
} from "../build";
import type { Board } from "../build";
import { chance, pick, randInt, shuffle } from "../rng";
import type { Rng } from "../rng";
import type { Exercise } from "../types";

// ---------------------------------------------------------------------------
// capture
// ---------------------------------------------------------------------------

export function captureExplain(type: PieceType): string {
  if (type === "p") return "Pawns move straight ahead, but they capture one square diagonally forward.";
  return `The ${PIECE_NAMES[type]} captures the same way it moves: it lands on the enemy piece's square and removes it.`;
}

export const capturePrompt = (type: PieceType): string => `Capture a black piece with your ${PIECE_NAMES[type]}`;

export function captureExercise(position: Position, from: number): Exercise {
  const type = position.board[from]!.type;
  const solutions = acceptedMoves(position, (m) => isCapture(position, m));
  return makeExercise("capture", position, capturePrompt(type), [], solutions, captureExplain(type));
}

/** Squares the white piece on `from` attacks on a board where only it stands. */
function attackSquares(board: Board, from: number): number[] {
  const piece = board[from]!;
  if (piece.type === "p") {
    const r = rankOf(from) + 1;
    return [fileOf(from) - 1, fileOf(from) + 1].filter((f) => onBoard(f, r)).map((f) => squareAt(f, r));
  }
  return pseudoLegalMovesFrom(whiteToMove(board), from).map((m) => m.to);
}

export function generateCapture(rng: Rng): Exercise | null {
  const board = emptyBoard();
  const type = pick(rng, ["p", "p", "n", "b", "r", "q"] as const);
  const from = type === "p" ? squareAt(randInt(rng, 0, 7), randInt(rng, 1, 5)) : randInt(rng, 0, 63);
  board[from] = white(type);

  const first = pick(rng, attackSquares(board, from));
  const firstType = pick(rng, ["p", "n", "b", "r", "q"] as const);
  board[first] = black(firstType === "p" && isBackRank(first) ? "n" : firstType);
  const extra = randInt(rng, 2, 4);
  for (let i = 0; i < extra; i++) {
    const t = pick(rng, ["p", "p", "n", "b", "r", "q"] as const);
    if (placeRandom(rng, board, black(t), (s) => squareDistance(s, from) <= 4) === null) return null;
  }

  const position = whiteToMove(board);
  const legal = legalMovesFrom(position, from);
  const captured = new Set(legal.filter((m) => isCapture(position, m)).map((m) => m.to));
  const blackSquares = board.flatMap((p, s) => (p && p.color === "b" ? [s] : []));
  const safe = blackSquares.filter((s) => !captured.has(s));
  const quiet = legal.filter((m) => !isCapture(position, m));
  if (!captured.size || !safe.length || !quiet.length) return null;
  return captureExercise(position, from);
}

// ---------------------------------------------------------------------------
// check
// ---------------------------------------------------------------------------

export const CHECK_EXPLAIN =
  "That is check: your piece now attacks the black king, and Black must get out of check right away.";

export function checkExercise(position: Position): Exercise {
  const solutions = acceptedMoves(position, (_m, after) => inCheck(after, "b"));
  return makeExercise("check", position, "Give check to the black king", [], solutions, CHECK_EXPLAIN);
}

export function generateCheck(rng: Rng): Exercise | null {
  const board = emptyBoard();
  const wk = randInt(rng, 0, 63);
  board[wk] = white("k");
  if (placeRandom(rng, board, black("k"), (s) => squareDistance(s, wk) >= 2) === null) return null;
  const nWhite = randInt(rng, 1, 2);
  for (let i = 0; i < nWhite; i++) {
    const t = pick(rng, ["q", "r", "r", "b", "n", "n", "p"] as const);
    if (placeRandom(rng, board, white(t), (s) => t !== "p" || rankOf(s) <= 5) === null) return null;
  }
  const nBlack = randInt(rng, 0, 2);
  for (let i = 0; i < nBlack; i++) {
    const t = pick(rng, ["p", "p", "n", "b", "r"] as const);
    if (placeRandom(rng, board, black(t)) === null) return null;
  }
  const position = whiteToMove(board);
  if (!isSanePosition(position) || inCheck(position, "w")) return null;
  const ex = checkExercise(position);
  if (!ex.solutions.length) return null;
  const all = acceptedMoves(position);
  if (all.length <= ex.solutions.length) return null;
  return ex;
}

// ---------------------------------------------------------------------------
// escape
// ---------------------------------------------------------------------------

export type EscapeWay = "move" | "block" | "capture";

/** Which of the three ways out of check a (legal) move uses. */
export function escapeWay(pos: Position, move: Move): EscapeWay {
  const king = findKing(pos, "w");
  const checkers = king === null ? [] : attackersOf(pos, king, "b");
  const taken = capturedSquare(pos, move);
  if (taken !== null && checkers.includes(taken)) return "capture";
  return move.from === king ? "move" : "block";
}

export const ESCAPE_EXPLAIN =
  "There are three ways out of check: move the king to a safe square, block the attack, or capture the attacker.";

export const ESCAPE_WAY_TEXT: Record<EscapeWay, string> = {
  move: "You moved the king to a safe square.",
  block: "You blocked the check by putting a piece in the way.",
  capture: "You captured the piece that gave check.",
};

export function escapeExercise(position: Position): Exercise {
  return makeExercise(
    "escape",
    position,
    "Your king is in check. Get out of check!",
    [],
    acceptedMoves(position),
    ESCAPE_EXPLAIN,
  );
}

export function generateEscape(rng: Rng, progress: number): Exercise | null {
  const board = emptyBoard();
  const wk = randInt(rng, 0, 63);
  board[wk] = white("k");

  const checkerType = pick(rng, ["q", "r", "r", "b", "b", "n", "p"] as const);
  let checker: number | null = null;
  if (checkerType === "n") {
    checker = pick(rng, KNIGHT_TARGETS[wk]);
  } else if (checkerType === "p") {
    const r = rankOf(wk) + 1;
    const options = [fileOf(wk) - 1, fileOf(wk) + 1]
      .filter((f) => onBoard(f, r) && r <= 6)
      .map((f) => squareAt(f, r));
    if (!options.length) return null;
    checker = pick(rng, options);
  } else {
    const dirs = checkerType === "r" ? [0, 1, 2, 3] : checkerType === "b" ? [4, 5, 6, 7] : [0, 1, 2, 3, 4, 5, 6, 7];
    const usable = dirs.filter((d) => RAYS[wk][d].length > 0);
    const ray = RAYS[wk][pick(rng, usable)];
    checker = ray[randInt(rng, 0, Math.min(ray.length, 5) - 1)];
  }
  board[checker] = black(checkerType);

  if (placeRandom(rng, board, black("k"), (s) => squareDistance(s, wk) >= 2) === null) return null;
  const nWhite = randInt(rng, 1, 2);
  for (let i = 0; i < nWhite; i++) {
    const t = pick(rng, ["q", "r", "b", "n", "p"] as const);
    if (placeRandom(rng, board, white(t), (s) => t !== "p" || rankOf(s) <= 5) === null) return null;
  }
  if (chance(rng, 0.5) && placeRandom(rng, board, black(pick(rng, ["p", "n", "b"] as const))) === null) return null;

  const position = whiteToMove(board);
  if (!isSanePosition(position)) return null;
  if (attackersOf(position, wk, "b").length !== 1 || isCheckmate(position)) return null;
  const ex = escapeExercise(position);
  if (!ex.solutions.length) return null;
  const ways = new Set(ex.solutions.map((m) => escapeWay(position, m)));
  // Prefer positions where more than one way out works; accept anything late in the retries.
  if (ways.size < 2 && progress < 0.5) return null;
  return ex;
}

// ---------------------------------------------------------------------------
// values
// ---------------------------------------------------------------------------

export const valuesPrompt = "Capture the most valuable black piece";

export function valuesExplain(type: PieceType): string {
  return `The ${PIECE_NAMES[type]} is worth ${PIECE_VALUES[type]}, more than any other piece you could take.`;
}

/** Captures of the single most valuable black piece. Returns null if the maximum is not unique. */
export function valuesExercise(position: Position): Exercise | null {
  const captures = acceptedMoves(position, (m) => isCapture(position, m));
  if (!captures.length) return null;
  const valueOf = (m: Move) => PIECE_VALUES[position.board[m.to]!.type];
  const best = Math.max(...captures.map(valueOf));
  const bestSquares = new Set(captures.filter((m) => valueOf(m) === best).map((m) => m.to));
  if (bestSquares.size !== 1) return null;
  const solutions = captures.filter((m) => valueOf(m) === best);
  const type = position.board[solutions[0].to]!.type;
  return makeExercise("values", position, valuesPrompt, [], solutions, valuesExplain(type));
}

/** True if no black piece attacks the capture square after the capture. */
export function isUndefendedCapture(position: Position, move: Move): boolean {
  return !isSquareAttacked(applyMove(position, move), move.to, "b");
}

export function generateValues(rng: Rng): Exercise | null {
  const board = emptyBoard();
  const type = pick(rng, ["q", "q", "r", "r", "b", "b", "n", "n", "p"] as const);
  const from = type === "p" ? squareAt(randInt(rng, 1, 6), randInt(rng, 1, 5)) : randInt(rng, 0, 63);
  board[from] = white(type);

  let targets: number[];
  if (type === "p" || type === "n") {
    targets = shuffle(rng, attackSquares(board, from));
  } else {
    const dirs = type === "r" ? [0, 1, 2, 3] : type === "b" ? [4, 5, 6, 7] : [0, 1, 2, 3, 4, 5, 6, 7];
    targets = shuffle(rng, dirs.filter((d) => RAYS[from][d].length > 0)).map((d) => {
      const ray = RAYS[from][d];
      return ray[randInt(rng, 0, Math.min(ray.length, 4) - 1)];
    });
  }
  const n = Math.min(targets.length, type === "p" ? 2 : randInt(rng, 2, 4));
  if (n < 2) return null;
  const chosen = targets.slice(0, n);
  const types: PieceType[] = chosen.map((s) => {
    const t = pick(rng, ["p", "p", "n", "b", "r", "q"] as const);
    return t === "p" && isBackRank(s) ? pick(rng, ["n", "b", "r"] as const) : t;
  });
  chosen.forEach((s, i) => (board[s] = black(types[i])));

  const position = whiteToMove(board);
  const captures = acceptedMoves(position, (m) => isCapture(position, m));
  if (captures.length !== n) return null;
  if (!captures.every((m) => isUndefendedCapture(position, m))) return null;
  return valuesExercise(position);
}
