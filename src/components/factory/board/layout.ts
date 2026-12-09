// The Stage's geometry (SPEC §16.2): the 1280×720 stage in three columns (the run, the board, the
// shop), the board column's lines, and the mapping from a pointer to a square. Pure numbers; the
// components place themselves with these (the CSS of the `ig-st-` block repeats them) so the tests
// and the screen agree.
import { ARENA_SQUARE } from "../art";

export const STAGE_WIDTH = 1280;
export const STAGE_HEIGHT = 720;
/** Outer margin of the stage and the gap between the columns. */
export const STAGE_MARGIN = 16;
export const COLUMN_GAP = 16;

/** Side of one square of the big board, px (576 px board). */
export const SQUARE = ARENA_SQUARE;
export const BOARD_SIDE = SQUARE * 8;

/**
 * Whole pixel scale of the piece sprites on the big board: 4 (64 px on the 72 px square). The art
 * default is 3 (48 px); task 36 compared both in screenshots and kept the bigger one.
 */
export const PIECE_SCALE = 4;

/**
 * Width of the wooden frame around the squares (the 3 px ink border comes on top). Narrower than
 * the art default (18 px for 72 px squares), so the board with its frame fits the board column. No
 * coordinates on a frame this narrow.
 */
export const BOARD_FRAME = 8;

export interface ColumnBox {
  x: number;
  width: number;
}

/** "The run": where am I, what is my goal. */
export const RUN_COLUMN: ColumnBox = { x: STAGE_MARGIN, width: 256 };
/** "The board": play. 576 px of squares and the frame. */
export const BOARD_COLUMN: ColumnBox = { x: RUN_COLUMN.x + RUN_COLUMN.width + COLUMN_GAP, width: BOARD_SIDE + 2 * BOARD_FRAME };
/** "The shop": what can I buy. */
export const SHOP_COLUMN: ColumnBox = { x: BOARD_COLUMN.x + BOARD_COLUMN.width + COLUMN_GAP, width: 368 };

/** The line above the board ("Game 93 · Simul ×2"), its height. */
export const CAPTION_HEIGHT = 28;
/** Top of the board's frame (its ink border included) on the stage. */
export const BOARD_TOP = STAGE_MARGIN + CAPTION_HEIGHT;
/** Outer side of the board: the squares, the frame and the 3 px ink border on each side. */
export const BOARD_OUTER = BOARD_SIDE + 2 * BOARD_FRAME + 2 * 3;
/** The message strip under the board: the one place for words. */
export const STRIP_HEIGHT = 56;
export const STRIP_TOP = STAGE_HEIGHT - STAGE_MARGIN - STRIP_HEIGHT;

/** Up next shows this many rows of 76 px. */
export const UP_NEXT_ROWS = 4;
export const UP_NEXT_ROW_HEIGHT = 76;

/**
 * The square under a point given relative to the top-left corner of the squares, or null outside
 * them. `side` is the drawn side of the squares (the board's own 576 px unless it is scaled).
 */
export function squareAtPoint(x: number, y: number, side: number = BOARD_SIDE): number | null {
  if (!Number.isFinite(x) || !Number.isFinite(y) || !(side > 0)) return null;
  if (x < 0 || y < 0 || x >= side || y >= side) return null;
  const file = Math.floor((x / side) * 8);
  const rankFromTop = Math.floor((y / side) * 8);
  return (7 - rankFromTop) * 8 + file;
}

/** "e4" for a square (a1 = 0). */
export function squareName(square: number): string {
  return `${"abcdefgh"[square & 7]}${(square >> 3) + 1}`;
}

/** Delay of a dropping black piece of a new position: 25 ms apart, the last one by 120 ms (the whole drop stays under 300 ms). */
export function dropDelayMs(index: number, count: number): number {
  if (count <= 1 || index <= 0) return 0;
  const step = Math.min(25, 120 / (count - 1));
  return Math.round(Math.min(index, count - 1) * step);
}
