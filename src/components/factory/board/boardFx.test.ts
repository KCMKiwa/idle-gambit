import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Flash } from "@/lib/factory";
import { BoardFxStore, COMPACT_MATE_MS, FX_CAPS, type IngestContext } from "./boardFx";

let id = 0;
const hit = (square: number, patch: Partial<Extract<Flash, { kind: "hit" }>> = {}): Flash => ({
  id: ++id,
  kind: "hit",
  square,
  damage: 3,
  brilliant: false,
  blocked: false,
  by: "hand",
  trick: null,
  twice: false,
  ...patch,
});
const capture = (square: number, piece: "pawn" | "king" = "pawn"): Flash => ({ id: ++id, kind: "capture", square, piece, gold: 5, golden: false, brilliant: false, by: "hand" });
const mate = (boss = false, mates = 1): Flash => ({ id: ++id, kind: "checkmate", mates, gold: 10, immortal: false, by: "hand", boss });

const ctx = (patch: Partial<IngestContext> = {}): IngestContext => ({
  now: 0,
  black: [
    { id: 7, square: 12, kind: "pawn" },
    { id: 9, square: 60, kind: "king" },
  ],
  tempo: 0.5,
  coinPath: () => ({ from: { x: 0, y: 0 }, to: { x: 10, y: 10 } }),
  ...patch,
});

describe("BoardFxStore", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("a hit pops its damage, bumps its piece and plays the hit sound", () => {
    const store = new BoardFxStore();
    const out = store.ingest([hit(12)], ctx());
    const fx = store.getSnapshot();
    expect(fx.pops).toHaveLength(1);
    expect(fx.pops[0]).toMatchObject({ square: 12, amount: "3", variant: "normal" });
    expect(fx.hits[7]).toBe(1);
    expect(out.sounds.map((s) => s.name)).toEqual(["hit"]);
  });

  it("a hit on the guarded king shows the shield and the wrong sound", () => {
    const store = new BoardFxStore();
    const out = store.ingest([hit(60, { blocked: true, damage: 0 })], ctx());
    expect(store.getSnapshot().pops[0].variant).toBe("blocked");
    expect(out.sounds.map((s) => s.name)).toEqual(["wrong"]);
  });

  it("keeps at most 12 pops, 8 bursts and 6 coins, dropping the oldest", () => {
    const store = new BoardFxStore();
    const many: Flash[] = [];
    for (let i = 0; i < 20; i++) many.push(hit(12), capture(i));
    store.ingest(many, ctx());
    const fx = store.getSnapshot();
    expect(fx.pops.length).toBe(FX_CAPS.pops);
    expect(fx.bursts.length).toBe(FX_CAPS.bursts);
    expect(fx.coins.length).toBe(FX_CAPS.coins);
    // The newest are kept.
    expect(fx.bursts[fx.bursts.length - 1].square).toBe(19);
  });

  it("effects expire on their own", () => {
    const store = new BoardFxStore();
    store.ingest([hit(12), capture(12)], ctx());
    vi.advanceTimersByTime(5000);
    const fx = store.getSnapshot();
    expect(fx.pops).toHaveLength(0);
    expect(fx.bursts).toHaveLength(0);
    expect(fx.coins).toHaveLength(0);
  });

  it("a capture rises in pitch with Tempo", () => {
    const store = new BoardFxStore();
    const cold = store.ingest([capture(12)], ctx({ tempo: 0 })).sounds.find((s) => s.name === "capture");
    const hot = store.ingest([capture(13)], ctx({ tempo: 1 })).sounds.find((s) => s.name === "capture");
    expect(hot!.step!).toBeGreaterThan(cold!.step ?? 0);
  });

  it("a checkmate topples the king and stamps CHECKMATE!; mates within 3 s show the compact +N #", () => {
    const store = new BoardFxStore();
    store.ingest([capture(60, "king"), mate(false, 4)], ctx({ now: 1000 }));
    let fx = store.getSnapshot();
    expect(fx.topple?.square).toBe(60);
    expect(fx.mate).toMatchObject({ gain: "+4" });
    expect(fx.flashKey).toBe(1);
    store.ingest([capture(60, "king"), mate(false, 4)], ctx({ now: 1000 + COMPACT_MATE_MS - 1 }));
    fx = store.getSnapshot();
    expect(fx.flashKey).toBe(1);
    expect(fx.marks.map((m) => m.text)).toContain("+4 #");
  });

  it("a boss checkmate always gets the big stamp, without +0", () => {
    const store = new BoardFxStore();
    store.ingest([mate(false)], ctx({ now: 0 }));
    store.ingest([capture(60, "king"), mate(true, 0)], ctx({ now: 100 }));
    const fx = store.getSnapshot();
    expect(fx.flashKey).toBe(2);
    expect(fx.mate?.gain).toBe("");
  });

  it("a missed CHECK! burns the clock and shakes; a flag shows FLAG FELL", () => {
    const store = new BoardFxStore();
    const out = store.ingest([{ id: ++id, kind: "missed", pieceId: 7, square: 12, burnedMs: 5000 }], ctx());
    expect(store.getSnapshot().burnKey).toBe(1);
    expect(store.getSnapshot().burnText).toBe("−5 s");
    expect(out.shake).toBeGreaterThan(0);
    store.ingest([{ id: ++id, kind: "flag" }], ctx());
    expect(store.getSnapshot().flag).not.toBeNull();
  });

  it("a parried CHECK! tags PARRIED!; a new game clears the toppled king", () => {
    const store = new BoardFxStore();
    store.ingest([{ id: ++id, kind: "parried", pieceId: 7, square: 12, byHand: true }, capture(60, "king")], ctx());
    expect(store.getSnapshot().marks.map((m) => m.text)).toContain("PARRIED!");
    expect(store.getSnapshot().topple).not.toBeNull();
    store.ingest([{ id: ++id, kind: "newGame", gameNo: 2, boss: false }], ctx());
    expect(store.getSnapshot().topple).toBeNull();
  });

  it("notifies subscribers and resets to nothing", () => {
    const store = new BoardFxStore();
    const listener = vi.fn();
    const off = store.subscribe(listener);
    store.ingest([hit(12)], ctx());
    expect(listener).toHaveBeenCalled();
    store.reset();
    expect(store.getSnapshot().pops).toHaveLength(0);
    off();
  });
});
