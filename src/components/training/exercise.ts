// Small view helpers shared by the training board and the match (no game maths).
import { applyMove, legalMovesFrom, type Move, type PieceType, type Position } from "@/lib/chess";
import type { LessonId } from "@/lib/lessonIds";
import { LESSONS, legalTargets, type Exercise } from "@/lib/puzzles";
import type { BoardMove, BoardRing, RingTone } from "./Board";
import { describeMove, type BoardMotion } from "./motion";

/** Delay before the next exercise after a correct answer (training); a click or key skips it. */
export const NEXT_EXERCISE_MS = 900;
/** Clicks this soon after an answer are the second half of a double click, not a "skip". */
export const SKIP_GUARD_MS = 150;
/** Delay before the next question after a correct answer (match). */
export const NEXT_QUESTION_MS = 1200;
/**
 * How long the small "+reward" of an Analysis Engine solve stays in the DOM: the length of the
 * `ig-float-up` animation in globals.css. Removed by timer so it never lingers.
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
  /** The move for the board to animate (what it captures, whether it checks, ...). */
  motion: BoardMotion | null;
}

/**
 * The board after `move`: last-move tint, a ring on the target, the piece's other targets and
 * the animation of the move. `motionId` must differ from the previous reveal's.
 */
export function revealMove(ex: Exercise, move: Move, tone: RingTone, withDots: boolean, motionId = 1): Reveal {
  const event = describeMove(ex.position, move, ex.markers);
  return {
    position: event ? event.after : applyMove(ex.position, move),
    lastMove: { from: move.from, to: move.to },
    ring: { square: move.to, tone },
    dots: withDots ? legalTargets(ex, move.from).filter((t) => t !== move.to) : NO_SQUARES,
    motion: event ? { id: motionId, event } : null,
  };
}

/** True when a key event comes from a text field (shortcuts must not fire there). */
export function isTypingTarget(target: EventTarget | null): boolean {
  if (!target || !(target instanceof HTMLElement)) return false;
  return target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName);
}

const GLYPH_PIECES: Readonly<Record<string, PieceType>> = { "♚": "k", "♛": "q", "♜": "r", "♝": "b", "♞": "n", "♟": "p" };

/** The piece sprite that stands for a lesson: its icon glyph as a piece type (pawn as fallback). */
export function lessonPieceType(id: LessonId): PieceType {
  return GLYPH_PIECES[LESSONS[id].icon] ?? "p";
}
