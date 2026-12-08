// The Board screen's geometry (SPEC §15.9): the 1280×720 stage, the board column and the right
// column, and the mapping from a pointer to a square. Pure numbers; the components place
// themselves with these so the tests and the screen agree.
import { ARENA_SQUARE } from "../art";

export const STAGE_WIDTH = 1280;
export const STAGE_HEIGHT = 720;
export const TOP_BAR_HEIGHT = 64;

/** Side of one square of the big board, px (576 px board). */
export const SQUARE = ARENA_SQUARE;
export const BOARD_SIDE = SQUARE * 8;

/**
 * Whole pixel scale of the piece sprites on the big board: 4 (64 px on the 72 px square). The art
 * default is 3 (48 px); task 36 compared both in screenshots and kept the bigger one.
 */
export const PIECE_SCALE = 4;

/**
 * Width of the wooden frame around the squares (the ink border comes on top). Narrower than the
 * art default (18 px for 72 px squares): the frame and the two lines above and below the board
 * must fit between the top bar and the bottom of the stage. No coordinates on a frame this narrow.
 */
export const BOARD_FRAME = 8;

/** The board column (x 0–624) and the right column (x 640–1264). */
export const BOARD_COLUMN_WIDTH = 624;
export const RIGHT_COLUMN_X = 640;
export const RIGHT_COLUMN_WIDTH = 624;

/** Left edge of the squares in the board column; the top is set by the two lines around it. */
export const SQUARES_X = 24;

/** Up next shows this many rows of 72 px. */
export const UP_NEXT_ROWS = 4;
export const UP_NEXT_ROW_HEIGHT = 72;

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
