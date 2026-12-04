// Checkmate in one: K+Q, K+R, K+R+R or K+Q+R against a lone king (sometimes with black pawns).
import { fileOf, inCheck, isCheckmate, rankOf, squareDistance } from "../../chess";
import type { PieceType, Position } from "../../chess";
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
import { chance, pick, randInt } from "../rng";
import type { Rng } from "../rng";
import type { Exercise } from "../types";

export const MATE_MATERIAL: PieceType[][] = [["q"], ["r"], ["r", "r"], ["q", "r"]];

export const MATE_EXPLAIN =
  "Checkmate! The black king is in check and cannot escape: no safe square, no block and no capture.";

export function mateExercise(position: Position): Exercise {
  const solutions = acceptedMoves(position, (_m, after) => isCheckmate(after));
  return makeExercise("mate1", position, "Checkmate in one move", [], solutions, MATE_EXPLAIN);
}

const isEdge = (sq: number) => fileOf(sq) === 0 || fileOf(sq) === 7 || rankOf(sq) === 0 || rankOf(sq) === 7;

export function generateMate(rng: Rng): Exercise | null {
  const board = emptyBoard();
  const material = pick(rng, MATE_MATERIAL);
  const onEdge = chance(rng, 0.85);
  const bk = placeRandom(rng, board, black("k"), (s) => !onEdge || isEdge(s));
  if (bk === null) return null;
  // The white king often helps from two squares away.
  const wkNear = chance(rng, 0.5);
  const wk = placeRandom(rng, board, white("k"), (s) =>
    wkNear ? squareDistance(s, bk) === 2 : squareDistance(s, bk) >= 2,
  );
  if (wk === null) return null;
  for (const t of material) {
    if (placeRandom(rng, board, white(t), (s) => squareDistance(s, bk) >= 2 || chance(rng, 0.3)) === null) {
      return null;
    }
  }
  if (chance(rng, 0.4)) {
    const pawns = randInt(rng, 1, 2);
    for (let i = 0; i < pawns; i++) {
      if (placeRandom(rng, board, black("p"), (s) => rankOf(s) >= 2 && squareDistance(s, bk) <= 2) === null) break;
    }
  }
  const position = whiteToMove(board);
  if (!isSanePosition(position) || inCheck(position, "w")) return null;
  const ex = mateExercise(position);
  return ex.solutions.length ? ex : null;
}
