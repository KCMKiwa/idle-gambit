// Small view helpers shared by the training board and the match (no game maths).
import { applyMove, legalMovesFrom, type Move, type Position } from "@/lib/chess";
import { legalTargets, type Exercise } from "@/lib/puzzles";
import type { BoardMove, BoardRing, RingTone } from "./Board";

/** Delay before the next exercise after a correct answer (training). */
export const NEXT_EXERCISE_MS = 900;
/** Delay before the next question after a correct answer (match). */
export const NEXT_QUESTION_MS = 1200;
/**
 * How long the floating "+reward" stays in the DOM: the length of the `ig-float-up` animation in
 * globals.css. Removed by timer so it never lingers when the animation does not run.
 */
export const FLOAT_MS = 900;

export const NO_SQUARES: readonly number[] = [];

/** A position without pieces, shown before the first exercise exists. */
export const EMPTY_POSITION: Position = {
  board: Array.from({ length: 64 }, () => null),
  turn: "w",
  castling: { wK: false, wQ: false, bK: false, bQ: false },
  epSquare: null,
};

/** The square of the only white piece that can move, or null when there are several (or none). */
export function autoSelect(ex: Exercise): number | null {
  let found: number | null = null;
  for (let sq = 0; sq < 64; sq++) {
    const p = ex.position.board[sq];
    if (!p || p.color !== "w" || legalMovesFrom(ex.position, sq).length === 0) continue;
    if (found !== null) return null;
    found = sq;
  }
  return found;
}

/** The accepted move matching a correct answer (promotions are queen promotions). */
export function solutionFor(ex: Exercise, from: number, to: number): Move {
  return ex.solutions.find((s) => s.from === from && s.to === to) ?? ex.solutions[0];
}

export interface Reveal {
  position: Position;
  lastMove: BoardMove;
  ring: BoardRing;
  /** Other squares the moved piece could have gone to. */
  dots: readonly number[];
}

/** The board after `move`: last-move tint, a ring on the target and the piece's other targets. */
export function revealMove(ex: Exercise, move: Move, tone: RingTone, withDots: boolean): Reveal {
  return {
    position: applyMove(ex.position, move),
    lastMove: { from: move.from, to: move.to },
    ring: { square: move.to, tone },
    dots: withDots ? legalTargets(ex, move.from).filter((t) => t !== move.to) : NO_SQUARES,
  };
}

/** True when a key event comes from a text field (shortcuts must not fire there). */
export function isTypingTarget(target: EventTarget | null): boolean {
  if (!target || !(target instanceof HTMLElement)) return false;
  return target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName);
}
