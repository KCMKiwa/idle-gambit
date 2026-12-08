import { describe, expect, it } from "vitest";
import { BOARD_SIDE, dropDelayMs, RIGHT_COLUMN_WIDTH, RIGHT_COLUMN_X, SQUARE, squareAtPoint, squareName, STAGE_WIDTH } from "./layout";

describe("board layout", () => {
  it("the board is 8 squares of 72 px and the right column fits the stage", () => {
    expect(BOARD_SIDE).toBe(8 * SQUARE);
    expect(RIGHT_COLUMN_X + RIGHT_COLUMN_WIDTH).toBeLessThanOrEqual(STAGE_WIDTH);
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
