import { describe, expect, it } from "vitest";
import {
  BOARD_COLUMN,
  BOARD_OUTER,
  BOARD_SIDE,
  BOARD_TOP,
  COLUMN_GAP,
  dropDelayMs,
  RUN_COLUMN,
  SHOP_COLUMN,
  SQUARE,
  squareAtPoint,
  squareName,
  STAGE_HEIGHT,
  STAGE_MARGIN,
  STAGE_WIDTH,
  STRIP_HEIGHT,
  STRIP_TOP,
} from "./layout";

describe("stage layout", () => {
  it("three columns with 16 px margins and gaps: the run at 16 (256), the board at 288 (592), the shop at 896 (368)", () => {
    expect(RUN_COLUMN).toEqual({ x: 16, width: 256 });
    expect(BOARD_COLUMN).toEqual({ x: 288, width: 592 });
    expect(SHOP_COLUMN).toEqual({ x: 896, width: 368 });
    expect(SHOP_COLUMN.x + SHOP_COLUMN.width + STAGE_MARGIN).toBe(STAGE_WIDTH);
    expect(BOARD_COLUMN.x - (RUN_COLUMN.x + RUN_COLUMN.width)).toBe(COLUMN_GAP);
  });

  it("the caption line, the board and the 56 px message strip fit the 720 px stage", () => {
    expect(BOARD_SIDE).toBe(8 * SQUARE);
    expect(STRIP_HEIGHT).toBe(56);
    expect(STRIP_TOP + STRIP_HEIGHT).toBe(STAGE_HEIGHT - STAGE_MARGIN);
    // The frame's 6 px drop shadow ends where the strip begins.
    expect(BOARD_TOP + BOARD_OUTER + 6).toBeLessThanOrEqual(STRIP_TOP);
  });

  it("finds squares by point, a1 bottom left, and names them", () => {
    expect(squareAtPoint(1, BOARD_SIDE - 1)).toBe(0);
    expect(squareAtPoint(BOARD_SIDE - 1, 1)).toBe(63);
    expect(squareAtPoint(36 + 72 * 4, 36)).toBe(60);
    expect(squareAtPoint(BOARD_SIDE, 10)).toBeNull();
    expect(squareAtPoint(144, 144, 288)).toBe(squareAtPoint(288, 288));
    expect(squareName(0)).toBe("a1");
    expect(squareName(60)).toBe("e8");
  });

  it("the drop-in stagger is 25 ms per piece and stays under 300 ms in all", () => {
    expect(dropDelayMs(0, 16)).toBe(0);
    expect(dropDelayMs(1, 4)).toBe(25);
    expect(dropDelayMs(15, 16)).toBeLessThan(300);
    expect(dropDelayMs(40, 16)).toBe(dropDelayMs(15, 16));
  });
});
