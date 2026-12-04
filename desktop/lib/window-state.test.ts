// @vitest-environment node
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { readWindowState, sanitizeWindowState, writeWindowState } from "./window-state.cjs";

const FULL_HD = [{ x: 0, y: 0, width: 1920, height: 1040 }];
const TWO_SCREENS = [...FULL_HD, { x: 1920, y: 0, width: 2560, height: 1400 }];
const DEFAULTS = { width: 1280, height: 720, fullscreen: false, maximized: false };

describe("sanitizeWindowState", () => {
  it("defaults for missing or broken data", () => {
    for (const raw of [null, undefined, 42, "x", [], {}, { width: "1280", height: 720 }, { width: 1.5, height: 720 }]) {
      expect(sanitizeWindowState(raw, FULL_HD)).toEqual(DEFAULTS);
    }
  });

  it("keeps a visible window as it was", () => {
    const saved = { x: 100, y: 50, width: 1400, height: 800, fullscreen: true, maximized: false };
    expect(sanitizeWindowState(saved, FULL_HD)).toEqual(saved);
    expect(sanitizeWindowState({ ...saved, x: 2000 }, TWO_SCREENS)).toEqual({ ...saved, x: 2000 });
  });

  it("falls back to the defaults when the window would be off-screen", () => {
    const saved = { x: 2000, y: 100, width: 1280, height: 720, fullscreen: true };
    // The second monitor is gone.
    expect(sanitizeWindowState(saved, FULL_HD)).toEqual({ ...DEFAULTS, fullscreen: true });
    expect(sanitizeWindowState({ ...saved, x: -1270 }, FULL_HD)).toEqual({ ...DEFAULTS, fullscreen: true });
    expect(sanitizeWindowState({ ...saved, x: 0, y: 5000 }, FULL_HD)).toEqual({ ...DEFAULTS, fullscreen: true });
    expect(sanitizeWindowState({ ...saved, x: 0 }, [])).toEqual({ ...DEFAULTS, fullscreen: true });
    expect(sanitizeWindowState({ ...saved, x: 0, y: "top" }, FULL_HD)).toEqual({ ...DEFAULTS, fullscreen: true });
  });

  it("accepts a window that is only partly visible", () => {
    const state = sanitizeWindowState({ x: 1700, y: 900, width: 1280, height: 720 }, FULL_HD);
    expect(state).toMatchObject({ x: 1700, y: 900 });
  });

  it("clamps the size to the minimum and to the display", () => {
    expect(sanitizeWindowState({ width: 800, height: 400 }, FULL_HD)).toEqual({ ...DEFAULTS, width: 1024, height: 640 });
    expect(sanitizeWindowState({ x: 0, y: 0, width: 4000, height: 3000 }, FULL_HD)).toEqual({
      ...DEFAULTS,
      x: 0,
      y: 0,
      width: 1920,
      height: 1040,
    });
  });

  it("keeps size without a position (centred window)", () => {
    expect(sanitizeWindowState({ width: 1600, height: 900, maximized: true }, FULL_HD)).toEqual({
      width: 1600,
      height: 900,
      fullscreen: false,
      maximized: true,
    });
  });

  it("only accepts real booleans for the flags", () => {
    expect(sanitizeWindowState({ fullscreen: "yes", maximized: 1 }, FULL_HD)).toEqual(DEFAULTS);
  });

  it("ignores malformed work areas", () => {
    const saved = { x: 10, y: 10, width: 1280, height: 720 };
    expect(sanitizeWindowState(saved, [null, { x: 0 }, ...FULL_HD] as never)).toMatchObject({ x: 10, y: 10 });
    expect(sanitizeWindowState(saved, "screens" as never)).toEqual(DEFAULTS);
  });
});

describe("readWindowState / writeWindowState", () => {
  let tmp = "";
  beforeEach(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), "idle-gambit-window-"));
  });
  afterEach(() => fs.rmSync(tmp, { recursive: true, force: true }));

  it("round-trips through window.json", () => {
    const file = path.join(tmp, "window.json");
    const state = { x: 20, y: 30, width: 1500, height: 900, fullscreen: true, maximized: false };
    expect(writeWindowState(file, state)).toBe(true);
    expect(readWindowState(file, FULL_HD)).toEqual(state);
  });

  it("defaults for a missing or corrupt file", () => {
    const file = path.join(tmp, "window.json");
    expect(readWindowState(file, FULL_HD)).toEqual(DEFAULTS);
    fs.writeFileSync(file, "{oops");
    expect(readWindowState(file, FULL_HD)).toEqual(DEFAULTS);
  });

  it("returns false when the file cannot be written", () => {
    fs.writeFileSync(path.join(tmp, "blocker"), "");
    expect(writeWindowState(path.join(tmp, "blocker", "window.json"), { ...DEFAULTS, x: 0, y: 0 })).toBe(false);
  });
});
