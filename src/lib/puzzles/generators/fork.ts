// Knight forks: one knight move that attacks two or more of Black's king, queen and rooks,
// landing on a square no black piece attacks.
import { KNIGHT_TARGETS, inCheck, isSquareAttacked, squareDistance } from "../../chess";
import type { Move, Position } from "../../chess";
import {
  acceptedMoves,
  black,
  emptyBoard,
  isSanePosition,
  makeExercise,
  placeRandom,
  white,
  whiteToMove,
} from "../build";
import { chance, pick, randInt, shuffle } from "../rng";
import type { Rng } from "../rng";
import type { Exercise } from "../types";

export const FORK_EXPLAIN = "A fork! Your knight attacks two big pieces at once, and Black can save only one of them.";

/** Black king, queen and rook squares a knight standing on `sq` attacks in `pos`. */
export function forkTargets(pos: Position, sq: number): number[] {
  return KNIGHT_TARGETS[sq].filter((s) => {
    const p = pos.board[s];
    return !!p && p.color === "b" && (p.type === "k" || p.type === "q" || p.type === "r");
  });
}

/** A knight move that forks two or more big pieces and lands on a square no black piece attacks. */
export function isForkMove(pos: Position, move: Move, after: Position): boolean {
  const p = pos.board[move.from];
  if (!p || p.type !== "n" || p.color !== "w") return false;
  return forkTargets(after, move.to).length >= 2 && !isSquareAttacked(after, move.to, "b");
}

export function forkExercise(position: Position): Exercise {
  const solutions = acceptedMoves(position, (m, after) => isForkMove(position, m, after));
  return makeExercise(
    "fork",
    position,
    "Fork! Move the knight so it attacks two big pieces at once",
    [],
    solutions,
    FORK_EXPLAIN,
  );
}

export function generateFork(rng: Rng): Exercise | null {
  const board = emptyBoard();
  const forkSq = randInt(rng, 0, 63);
  const jumps = shuffle(rng, KNIGHT_TARGETS[forkSq]);
  const nTargets = chance(rng, 0.25) ? 3 : 2;
  if (jumps.length < nTargets + 1) return null;
  const royal = chance(rng, 0.5);
  const types = shuffle(rng, royal ? ["k", "q", "r", "r"].slice(0, nTargets) : ["q", "r", "r"].slice(0, nTargets));
  if (royal && !types.includes("k")) types[0] = "k";
  types.forEach((t, i) => (board[jumps[i]] = black(t as "k" | "q" | "r")));

  const knightOptions = KNIGHT_TARGETS[forkSq].filter((s) => !board[s]);
  if (!knightOptions.length) return null;
  board[pick(rng, knightOptions)] = white("n");

  if (!types.includes("k")) {
    if (placeRandom(rng, board, black("k")) === null) return null;
  }
  const bk = board.findIndex((p) => !!p && p.color === "b" && p.type === "k");
  if (placeRandom(rng, board, white("k"), (s) => squareDistance(s, bk) >= 2 && s !== forkSq) === null) {
    return null;
  }
  const extra = randInt(rng, 0, 2);
  for (let i = 0; i < extra; i++) {
    const t = pick(rng, ["p", "p", "b", "n"] as const);
    if (placeRandom(rng, board, black(t), (s) => s !== forkSq) === null) return null;
  }

  const position = whiteToMove(board);
  if (!isSanePosition(position) || inCheck(position, "w")) return null;
  const ex = forkExercise(position);
  return ex.solutions.length ? ex : null;
}
