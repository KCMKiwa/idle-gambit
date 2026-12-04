import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FxApi } from "@/components/fx";
import { parseFen, parseSquare } from "@/lib/chess";
import { playSfx } from "@/lib/sfx";
import { createBeats } from "./beats";
import { LAND_MS, describeMove } from "./motion";
import { LIGHT_VOLUME, TOPPLE_MS, hasMoveStamp, landingMs, showMove, stampSpot } from "./moveShow";

vi.mock("@/lib/sfx", () => ({ playSfx: vi.fn() }));

const sq = parseSquare;
const settings = { volume: 0.5, muted: false };

function eventOf(fen: string, from: string, to: string, markers: number[] = []) {
  const event = describeMove(parseFen(fen), { from: sq(from), to: sq(to) }, markers);
  if (!event) throw new Error("no event");
  return event;
}

/** A board 400 px wide at (100, 200) inside a frame 20 px wider on every side. */
function fakeBoard(): HTMLElement {
  const root = document.createElement("div");
  root.innerHTML = '<div class="ig-board-frame"><div data-board-field></div></div>';
  const rect = (left: number, top: number, size: number) =>
    ({ left, top, width: size, height: size, right: left + size, bottom: top + size, x: left, y: top, toJSON: () => ({}) }) as DOMRect;
  (root.querySelector(".ig-board-frame") as HTMLElement).getBoundingClientRect = () => rect(80, 180, 440);
  (root.querySelector("[data-board-field]") as HTMLElement).getBoundingClientRect = () => rect(100, 200, 400);
  return root;
}

function makeFx() {
  return {
    burst: vi.fn(),
    shatter: vi.fn(),
    coins: vi.fn(),
    floatText: vi.fn(),
    stamp: vi.fn(),
    clearStamps: vi.fn(),
    banner: vi.fn(),
    shake: vi.fn(),
    flash: vi.fn(),
  } satisfies FxApi;
}

const sounds = () => vi.mocked(playSfx).mock.calls.map((c) => c[0]);
const stamps = (fx: ReturnType<typeof makeFx>) => fx.stamp.mock.calls.map((c) => c[1]);
const bursts = (fx: ReturnType<typeof makeFx>) => fx.burst.mock.calls.map((c) => c[1]);

const MATE = ["6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1", "a1", "a8"] as const;
const CHECK = ["4k3/8/8/8/8/8/8/R3K3 w - - 0 1", "a1", "a8"] as const;
const CAPTURE = ["4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1", "e4", "d5"] as const;
const EN_PASSANT = ["4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1", "e5", "d6"] as const;
const CASTLE = ["4k3/8/8/8/8/8/8/4K2R w K - 0 1", "e1", "g1"] as const;
const PROMOTION = ["8/4P3/8/8/8/8/k7/4K3 w - - 0 1", "e7", "e8"] as const;
const FORK = ["r7/8/4q3/1N6/8/8/k7/6K1 w - - 0 1", "b5", "c7"] as const;
const QUIET = ["4k3/8/8/8/8/8/8/2B1K3 w - - 0 1", "c1", "f4"] as const;

describe("showMove", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.mocked(playSfx).mockClear();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  function run(spec: readonly [string, string, string], opts: { light?: boolean; reduced?: boolean; markers?: number[] } = {}) {
    const fx = makeFx();
    const beats = createBeats();
    const event = eventOf(spec[0], spec[1], spec[2], opts.markers);
    showMove({ fx, beats, root: fakeBoard(), event, settings, light: opts.light, reduced: opts.reduced });
    return { fx, beats, event };
  }

  it("does nothing before the piece lands, then plays the move sound", () => {
    const { fx } = run(QUIET);
    vi.advanceTimersByTime(LAND_MS - 1);
    expect(playSfx).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(sounds()).toEqual(["move"]);
    expect(fx.stamp).not.toHaveBeenCalled();
    expect(fx.shatter).not.toHaveBeenCalled();
    expect(fx.shake).not.toHaveBeenCalled();
  });

  it("shatters the captured piece on its square with the capture sound", () => {
    const { fx } = run(CAPTURE);
    vi.advanceTimersByTime(LAND_MS);
    expect(sounds()).toEqual(["capture"]);
    expect(fx.shatter).toHaveBeenCalledTimes(1);
    const [at, pixels, scale] = fx.shatter.mock.calls[0];
    // d5 on the fake board; 50 px squares give 3 px per sprite pixel.
    expect(at).toEqual({ x: 275, y: 375 });
    expect(pixels.length).toBeGreaterThan(20);
    expect(scale).toBe(3);
  });

  it("does not shatter a pawn taken en passant (it fades on the board)", () => {
    const { fx } = run(EN_PASSANT);
    vi.advanceTimersByTime(LAND_MS);
    expect(sounds()).toEqual(["capture"]);
    expect(fx.shatter).not.toHaveBeenCalled();
  });

  it("stamps CHECK! with the check sound and a red puff at the king", () => {
    const { fx } = run(CHECK);
    vi.advanceTimersByTime(LAND_MS + 60);
    expect(sounds()).toEqual(["move", "check"]);
    expect(fx.stamp).toHaveBeenCalledWith(expect.anything(), "CHECK!", "bad");
    expect(fx.burst).toHaveBeenCalledWith({ x: 325, y: 225 }, "puffRed", expect.anything());
    expect(fx.shake).not.toHaveBeenCalled();
  });

  it("checkmate: stamp and sound, then confetti and a small shake when the king has fallen", () => {
    const { fx } = run(MATE);
    vi.advanceTimersByTime(LAND_MS + 80);
    expect(sounds()).toEqual(["move", "mate"]);
    expect(stamps(fx)).toEqual(["CHECKMATE!"]);
    expect(fx.shake).not.toHaveBeenCalled();
    vi.advanceTimersByTime(TOPPLE_MS - 80);
    expect(bursts(fx)).toEqual(["confetti"]);
    expect(fx.burst.mock.calls[0][0]).toEqual({ x: 425, y: 225 });
    expect(fx.shake).toHaveBeenCalledWith(2);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("stamps CASTLED and PROMOTED!", () => {
    const castle = run(CASTLE);
    vi.advanceTimersByTime(LAND_MS);
    expect(castle.fx.stamp).toHaveBeenCalledWith(expect.anything(), "CASTLED", "info");
    const promo = run(PROMOTION);
    vi.advanceTimersByTime(LAND_MS);
    expect(promo.fx.stamp).toHaveBeenCalledWith(expect.anything(), "PROMOTED!", "crown");
    expect(bursts(promo.fx)).toContain("sparkle");
  });

  it("stamps FORK! and puffs on every forked piece", () => {
    const { fx, event } = run(FORK);
    expect(event.forks).toHaveLength(2);
    vi.advanceTimersByTime(LAND_MS + 260);
    expect(stamps(fx)).toEqual(["FORK!"]);
    expect(bursts(fx).filter((b) => b === "puffRed")).toHaveLength(2);
  });

  it("sparkles on a collected ★", () => {
    const { fx } = run(QUIET, { markers: [sq("f4")] });
    vi.advanceTimersByTime(LAND_MS);
    expect(bursts(fx)).toEqual(["sparkle"]);
  });

  it("light form: a soft move sound, a small burst, no stamps and no shake", () => {
    const { fx } = run(MATE, { light: true });
    vi.advanceTimersByTime(2000);
    expect(vi.mocked(playSfx).mock.calls).toEqual([["move", { ...settings, volume: settings.volume * LIGHT_VOLUME }]]);
    expect(fx.stamp).not.toHaveBeenCalled();
    expect(fx.shake).not.toHaveBeenCalled();
    expect(fx.shatter).not.toHaveBeenCalled();

    const capture = run(CAPTURE, { light: true });
    vi.advanceTimersByTime(LAND_MS);
    expect(capture.fx.shatter).not.toHaveBeenCalled();
    expect(capture.fx.burst).toHaveBeenCalledWith(expect.anything(), "capture", expect.objectContaining({ count: 10 }));
  });

  it("reduced motion: everything at once and no stamps", () => {
    expect(landingMs(true)).toBe(0);
    expect(landingMs(false)).toBe(LAND_MS);
    const { fx } = run(CHECK, { reduced: true });
    expect(sounds()).toEqual(["move"]);
    vi.advanceTimersByTime(60);
    expect(sounds()).toEqual(["move", "check"]);
    expect(fx.stamp).not.toHaveBeenCalled();
  });

  it("a skipped sequence drops the board effects", () => {
    const { fx, beats } = run(MATE);
    beats.skip();
    vi.advanceTimersByTime(2000);
    expect(playSfx).not.toHaveBeenCalled();
    expect(fx.stamp).not.toHaveBeenCalled();
    expect(fx.shake).not.toHaveBeenCalled();
  });
});

describe("stampSpot", () => {
  it("puts stamps on the edge far from the action", () => {
    const root = fakeBoard();
    // The mated king stands on g8: the stamp goes to the bottom rim.
    expect(stampSpot(root, eventOf(...MATE), "move", false)).toEqual({ x: 300, y: 620 });
    // Castling happens on the first rank: the stamp goes to the top rim.
    expect(stampSpot(root, eventOf(...CASTLE), "move", false)).toEqual({ x: 300, y: 180 });
    // A quiet move to f4 (lower half): the grade stamp goes to the top.
    expect(stampSpot(root, eventOf(...QUIET), "grade", false)).toEqual({ x: 300, y: 180 });
  });

  it("shares the edge: the grade left, the move stamp right", () => {
    const root = fakeBoard();
    const event = eventOf(...MATE);
    const grade = stampSpot(root, event, "grade", true);
    const move = stampSpot(root, event, "move", true);
    expect(grade?.y).toBe(move?.y);
    expect(grade!.x).toBeLessThan(300);
    expect(move!.x).toBeGreaterThan(300);
  });

  it("knows which moves get a stamp", () => {
    expect(hasMoveStamp(eventOf(...MATE))).toBe(true);
    expect(hasMoveStamp(eventOf(...CASTLE))).toBe(true);
    expect(hasMoveStamp(eventOf(...QUIET))).toBe(false);
    expect(hasMoveStamp(null)).toBe(false);
    expect(stampSpot(null, null, "grade", false)).toBeNull();
  });
});
