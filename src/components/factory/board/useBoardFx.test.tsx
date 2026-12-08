import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { reduce, squareOf, type FactoryState } from "@/lib/factory";
import { makeState, withBlack } from "@/lib/factory/testing";
import { FX_CAPS, POPS_PER_SQUARE } from "./boardFx";
import { useBoardFx } from "./useBoardFx";

const sfx = vi.hoisted(() => ({ played: [] as string[] }));
vi.mock("@/lib/sfx", async (orig) => ({
  ...(await orig<typeof import("@/lib/sfx")>()),
  playSfx: (name: string) => {
    sfx.played.push(name);
  },
}));

const sq = squareOf;

function hook(state: FactoryState, epoch = 0, floor = 0) {
  return renderHook(({ s, e, f }) => useBoardFx(s, { epoch: e, floor: f }), { initialProps: { s: state, e: epoch, f: floor } });
}

const hit = (s: FactoryState, square: number, now = s.lastSeen) => reduce(s, { type: "hit", square, now });

describe("useBoardFx", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    sfx.played = [];
  });
  afterEach(() => vi.useRealTimers());

  it("turns the flashes of a hit into a damage number, a piece shake and the hit sound, once", () => {
    const s0 = withBlack(makeState(), [
      ["king", sq("e8")],
      ["pawn", sq("d7"), 50],
    ]);
    const { result, rerender } = hook(s0);
    expect(result.current.getSnapshot().pops).toHaveLength(0);
    const s1 = hit(s0, sq("d7"));
    rerender({ s: s1, e: 0, f: 0 });
    const fx = result.current.getSnapshot();
    expect(fx.pops).toHaveLength(1);
    expect(fx.pops[0].square).toBe(sq("d7"));
    expect(fx.hits[1001]).toBe(1);
    expect(sfx.played).toContain("hit");
    // The same state again plays nothing new.
    rerender({ s: { ...s1 }, e: 0, f: 0 });
    expect(result.current.getSnapshot().pops).toHaveLength(1);
  });

  it("a capture bursts and pays a gold pop; the mate of the last piece stamps CHECKMATE!", () => {
    const s0 = withBlack(makeState(), [
      ["king", sq("e8")],
      ["pawn", sq("d7")],
    ]);
    const { result, rerender } = hook(s0);
    const s1 = hit(s0, sq("d7"));
    rerender({ s: s1, e: 0, f: 0 });
    expect(result.current.getSnapshot().bursts).toHaveLength(1);
    expect(result.current.getSnapshot().pops.some((p) => p.variant === "gold")).toBe(true);
    const s2 = hit(s1, sq("e8"));
    rerender({ s: s2, e: 0, f: 0 });
    const fx = result.current.getSnapshot();
    expect(fx.mate).not.toBeNull();
    expect(fx.topple?.square).toBe(sq("e8"));
    expect(fx.flashKey).toBe(1);
  });

  it("caps the effects: at most 12 numbers, 3 on one square", () => {
    let s = withBlack(makeState(), [
      ["king", sq("e8")],
      ["pawn", sq("a7"), 1e9],
      ["pawn", sq("b7"), 1e9],
      ["pawn", sq("c7"), 1e9],
      ["pawn", sq("d7"), 1e9],
      ["pawn", sq("e7"), 1e9],
    ]);
    const { result, rerender } = hook(s);
    for (let i = 0; i < 40; i++) {
      s = hit(s, sq("a7") + (i % 5));
      rerender({ s, e: 0, f: 0 });
    }
    const pops = result.current.getSnapshot().pops;
    expect(pops.length).toBeLessThanOrEqual(FX_CAPS.pops);
    for (let k = 0; k < 5; k++) expect(pops.filter((p) => p.square === sq("a7") + k).length).toBeLessThanOrEqual(POPS_PER_SQUARE);
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(result.current.getSnapshot().pops).toHaveLength(0);
  });

  it("a new epoch (a load, a new game) starts over and replays nothing at or below the floor", () => {
    const s0 = withBlack(makeState(), [
      ["king", sq("e8")],
      ["pawn", sq("d7"), 50],
    ]);
    const s1 = hit(s0, sq("d7"));
    const newest = s1.flashes[s1.flashes.length - 1].id;
    const { result, rerender } = hook(s0);
    rerender({ s: s1, e: 1, f: newest });
    expect(result.current.getSnapshot().pops).toHaveLength(0);
    const s2 = hit(s1, sq("d7"));
    rerender({ s: s2, e: 1, f: newest });
    expect(result.current.getSnapshot().pops).toHaveLength(1);
  });
});
