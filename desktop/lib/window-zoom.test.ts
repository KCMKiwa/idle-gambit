// @vitest-environment node
import { describe, expect, it } from "vitest";
import { MAX_ZOOM, VIRTUAL_SIZE, zoomForContentSize } from "./window-zoom.cjs";

describe("zoomForContentSize", () => {
  it("is 1 at the designed 1280×720 stage", () => {
    expect(VIRTUAL_SIZE).toEqual({ width: 1280, height: 720 });
    expect(zoomForContentSize(1280, 720)).toBe(1);
  });

  it("grows the stage with the window on the common displays", () => {
    expect(zoomForContentSize(1920, 1080)).toBe(1.5);
    expect(zoomForContentSize(2560, 1440)).toBe(2);
    expect(zoomForContentSize(3840, 2160)).toBe(3);
  });

  it("follows the tighter side, so the 1280×720 stage always fits", () => {
    // Steam Deck: 1280×800 is taller than 16:9, so the width decides.
    expect(zoomForContentSize(1280, 800)).toBe(1);
    // Ultrawide: the height decides.
    expect(zoomForContentSize(3440, 1440)).toBe(2);
    // Portrait-ish: the width decides.
    expect(zoomForContentSize(1920, 1600)).toBe(1.5);
    // A window with a taskbar or title bar eating some height.
    expect(zoomForContentSize(1920, 1009)).toBeCloseTo(1009 / 720, 10);
  });

  it("never goes below 1: small windows keep CSS pixels and reflow", () => {
    expect(zoomForContentSize(1024, 640)).toBe(1);
    expect(zoomForContentSize(800, 600)).toBe(1);
    expect(zoomForContentSize(2560, 600)).toBe(1);
  });

  it("is capped for huge windows", () => {
    expect(MAX_ZOOM).toBe(4);
    expect(zoomForContentSize(7680, 4320)).toBe(4);
    expect(zoomForContentSize(16384, 16384)).toBe(4);
  });

  it("gives 1 for bad sizes", () => {
    for (const [w, h] of [
      [0, 0],
      [-1280, 720],
      [Number.NaN, 720],
      [1920, Number.POSITIVE_INFINITY],
      [undefined, undefined],
      ["1920", "1080"],
    ] as const) {
      expect(zoomForContentSize(w as never, h as never)).toBe(1);
    }
  });
});
