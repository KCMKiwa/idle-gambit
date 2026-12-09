import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { IMMORTAL_POWER, type Flash } from "@/lib/factory";
import { MATE_STAMP_MS } from "../art";
import { COIN_FLY_MS } from "../art";
import {
  BoardFxStore,
  COMPACT_MATE_MS,
  DRAMA_CAPS,
  DRAMA_MS,
  FX_CAPS,
  POPS_PER_SQUARE,
  SHAKE_PX,
  SPARK_GAP_MS,
  isCompactMate,
  nudgeDirection,
  type IngestContext,
  type StagePort,
  type StageTarget,
} from "./boardFx";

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

  it("the splash of a wide hand and a hit too small to read flash the piece without a number", () => {
    const store = new BoardFxStore();
    store.ingest([hit(12, { trick: "reach", damage: 2 }), hit(12, { damage: 0.01 })], ctx());
    const fx = store.getSnapshot();
    expect(fx.pops).toHaveLength(0);
    expect(fx.hits[7]).toBe(2);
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

  it("at most three numbers on one square: the oldest goes first", () => {
    const store = new BoardFxStore();
    store.ingest([hit(12, { damage: 1 }), hit(12, { damage: 2 }), hit(12, { damage: 3 }), hit(20, { damage: 9 }), hit(12, { damage: 4 })], ctx());
    const pops = store.getSnapshot().pops;
    const here = pops.filter((p) => p.square === 12);
    expect(here).toHaveLength(POPS_PER_SQUARE);
    expect(here.map((p) => p.amount)).toEqual(["2", "3", "4"]);
    expect(pops.some((p) => p.square === 20)).toBe(true);
  });

  it("the CHECKMATE! stamp stays at least 350 ms, even when the next games come at once", () => {
    const store = new BoardFxStore();
    store.ingest([mate(false, 4)], ctx({ now: 10_000 }));
    const key = store.getSnapshot().mate!.key;
    // The next position and two quick mates (compact tags) do not take the stamp away.
    store.ingest([{ id: ++id, kind: "newGame", gameNo: 2, boss: false }, mate(false, 4)], ctx({ now: 10_100 }));
    vi.advanceTimersByTime(200);
    store.ingest([{ id: ++id, kind: "newGame", gameNo: 3, boss: false }, mate(false, 4)], ctx({ now: 10_300 }));
    vi.advanceTimersByTime(150);
    expect(store.getSnapshot().mate?.key).toBe(key);
    expect(MATE_STAMP_MS).toBeGreaterThanOrEqual(350);
    vi.advanceTimersByTime(MATE_STAMP_MS);
    expect(store.getSnapshot().mate).toBeNull();
  });
});

/** A fake stage: every target is there; records flights' targets and thumps. */
function fakeStage(missing: StageTarget[] = []) {
  const thumps: { target: StageTarget; delay: number }[] = [];
  const port: StagePort = {
    path: (_square, target) => (missing.includes(target) ? null : { from: { x: 1, y: 2 }, to: { x: 900, y: 40 } }),
    thump: (target, delay) => thumps.push({ target, delay }),
  };
  return { port, thumps };
}

const rook = (square: number): Flash => ({ id: ++id, kind: "capture", square, piece: "rook", gold: 5, golden: false, brilliant: false, by: "hand" });

describe("BoardFxStore: the drama of SPEC §16.4", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("1. a hand hit throws four sparks and nudges the board 2 px away from the hit", () => {
    const store = new BoardFxStore();
    const out = store.ingest([hit(12)], ctx({ now: 100 }));
    expect(store.getSnapshot().sparks).toHaveLength(1);
    expect(store.getSnapshot().sparks[0]).toMatchObject({ square: 12, gold: false });
    expect(out.impacts).toEqual([{ kind: "nudge", ...nudgeDirection(12) }]);
    expect(out.shake).toBe(0);
    expect(store.getSnapshot().frameFlash).toBeNull();
    const f = store.impact.sample(100);
    expect(Math.hypot(f.x, f.y)).toBeGreaterThan(0);
    expect(Math.abs(f.x)).toBeLessThanOrEqual(2);
    // a2 (square 8) is left of and below the centre: the push goes right and up, towards the centre.
    expect(nudgeDirection(8).dx).toBeGreaterThan(0);
    expect(nudgeDirection(8).dy).toBeLessThan(0);
    // An army strike or a Ghost hit throws no sparks.
    store.ingest([hit(13, { by: "ghost" })], ctx({ now: 200 }));
    expect(store.getSnapshot().sparks).toHaveLength(1);
    vi.advanceTimersByTime(DRAMA_MS.spark + 10);
    expect(store.getSnapshot().sparks).toHaveLength(0);
  });

  it("1. a Brilliant or a double hit shakes 4 px and flashes the frame; a Brilliant strikes the gold bolt", () => {
    const store = new BoardFxStore();
    const twice = store.ingest([hit(12, { twice: true })], ctx({ now: 0 }));
    expect(twice.shake).toBe(SHAKE_PX.brilliant);
    expect(store.getSnapshot().frameFlash).not.toBeNull();
    expect(store.getSnapshot().bolt).toBeNull();
    const brill = store.ingest([hit(20, { brilliant: true })], ctx({ now: 5000 }));
    expect(brill.impacts.some((i) => i.kind === "shake" && i.px === 4)).toBe(true);
    expect(store.getSnapshot().bolt).toMatchObject({ square: 20 });
    expect(store.getSnapshot().sparks.at(-1)?.gold).toBe(true);
    vi.advanceTimersByTime(DRAMA_MS.bolt + 10);
    expect(store.getSnapshot().bolt).toBeNull();
    expect(store.getSnapshot().frameFlash).toBeNull();
  });

  it("2. a rook or queen capture adds a hit-stop and a punch; a pawn does not; coins thump the gold card on landing", () => {
    const store = new BoardFxStore();
    const stage = fakeStage();
    const pawn = store.ingest([capture(12)], ctx({ stage: stage.port }));
    expect(pawn.impacts).toEqual([]);
    const heavy = store.ingest([rook(20)], ctx({ stage: stage.port }));
    expect(heavy.impacts.map((i) => i.kind).sort()).toEqual(["hitStop", "punch"]);
    expect(store.impact.sample(0)).toMatchObject({ frozen: true });
    expect(store.impact.sample(0).scale).toBeCloseTo(1.02);
    expect(stage.thumps.filter((t) => t.target === "gold")).toEqual([
      { target: "gold", delay: COIN_FLY_MS },
      { target: "gold", delay: COIN_FLY_MS },
    ]);
  });

  it("3. a checkmate: accent flash, twelve rays, a 5 px shake, the slam, and +N flying to the checkmates card", () => {
    const store = new BoardFxStore();
    const stage = fakeStage();
    const out = store.ingest([capture(60, "king"), mate(false, 4)], ctx({ now: 10_000, stage: stage.port }));
    const fx = store.getSnapshot();
    expect(fx.mate).toMatchObject({ gain: "+4" });
    expect(fx.boardFlash).toMatchObject({ tone: "accent" });
    expect(fx.rays).toMatchObject({ square: 60, compact: false });
    expect(out.shake).toBe(SHAKE_PX.mate);
    expect(fx.flights).toHaveLength(1);
    expect(fx.flights[0]).toMatchObject({ text: "+4", tone: "mate" });
    expect(stage.thumps).toContainEqual({ target: "mates", delay: DRAMA_MS.flight });
    vi.advanceTimersByTime(DRAMA_MS.flight + 100);
    expect(store.getSnapshot().flights).toHaveLength(0);
  });

  it("3. the compact checkmate rule: games less than 3 s apart get only the rays and +N", () => {
    expect(isCompactMate({ boss: false }, 5000, 5000 - COMPACT_MATE_MS + 1)).toBe(true);
    expect(isCompactMate({ boss: false }, 5000, 5000 - COMPACT_MATE_MS)).toBe(false);
    expect(isCompactMate({ boss: true }, 5000, 4999)).toBe(false);
    const store = new BoardFxStore();
    const stage = fakeStage();
    store.ingest([mate(false, 4)], ctx({ now: 10_000, stage: stage.port }));
    const key = store.getSnapshot().mate!.key;
    const out = store.ingest([capture(60, "king"), mate(false, 4)], ctx({ now: 11_000, stage: stage.port }));
    const fx = store.getSnapshot();
    expect(fx.mate!.key).toBe(key);
    expect(fx.rays).toMatchObject({ compact: true });
    expect(fx.flights.at(-1)).toMatchObject({ text: "+4" });
    expect(fx.marks).toHaveLength(0);
    expect(out.impacts).toEqual([]);
    // Without the checkmates card on screen the compact form falls back to the tag at the king.
    const bare = new BoardFxStore();
    bare.ingest([mate(false, 2)], ctx({ now: 0, stage: fakeStage(["mates"]).port }));
    bare.ingest([capture(60, "king"), mate(false, 2)], ctx({ now: 500, stage: fakeStage(["mates"]).port }));
    expect(bare.getSnapshot().marks.map((m) => m.text)).toEqual(["+2 #"]);
    expect(bare.getSnapshot().flights).toHaveLength(0);
  });

  it("4. an Immortal checkmate: turning rays, the banner with the rules' factor, the coin rain", () => {
    const store = new BoardFxStore();
    store.ingest([{ id: ++id, kind: "checkmate", mates: 60, gold: 10, immortal: true, by: "hand", boss: false }], ctx({ now: 0 }));
    expect(store.getSnapshot().immortal).toMatchObject({ factor: IMMORTAL_POWER });
    expect(store.getSnapshot().mate?.immortal).toBe(true);
    vi.advanceTimersByTime(DRAMA_MS.immortal + 10);
    expect(store.getSnapshot().immortal).toBeNull();
  });

  it("6–8. a boss game starts with VS; CHECK! flashes the edge; PARRIED! is blue; a miss flies −5 s to the clock and shakes 6 px", () => {
    const store = new BoardFxStore();
    const stage = fakeStage();
    store.ingest([{ id: ++id, kind: "newGame", gameNo: 3, boss: true }], ctx());
    expect(store.getSnapshot().vs).not.toBeNull();
    store.ingest([{ id: ++id, kind: "newGame", gameNo: 4, boss: false }], ctx());
    vi.advanceTimersByTime(DRAMA_MS.vs + 10);
    expect(store.getSnapshot().vs).toBeNull();
    store.ingest([{ id: ++id, kind: "check", pieceId: 7, square: 12, ms: 2500 }], ctx());
    expect(store.getSnapshot().edge).not.toBeNull();
    store.ingest([{ id: ++id, kind: "parried", pieceId: 7, square: 12, byHand: true }], ctx());
    expect(store.getSnapshot().marks.at(-1)).toMatchObject({ text: "PARRIED!", tone: "info" });
    expect(store.getSnapshot().boardFlash).toMatchObject({ tone: "info" });
    const out = store.ingest([{ id: ++id, kind: "missed", pieceId: 7, square: 12, burnedMs: 5000 }], ctx({ stage: stage.port }));
    expect(out.shake).toBe(6);
    expect(store.getSnapshot().flights.at(-1)).toMatchObject({ text: "−5 s", tone: "bad" });
    expect(stage.thumps).toContainEqual({ target: "clock", delay: DRAMA_MS.flight });
  });

  it("7. a hit on the boss's king in a fight makes his portrait flinch; outside a fight it does not", () => {
    const store = new BoardFxStore();
    const stage = fakeStage();
    store.ingest([hit(60)], ctx({ stage: stage.port, fight: false }));
    expect(stage.thumps.filter((t) => t.target === "portrait")).toHaveLength(0);
    store.ingest([hit(60)], ctx({ stage: stage.port, fight: true }));
    expect(stage.thumps.filter((t) => t.target === "portrait")).toEqual([{ target: "portrait", delay: 0 }]);
  });

  it("8. the boss falls: the board whites out, DEFEATED, a 6 px shake; the flag fell: the board greys for 0.9 s", () => {
    const store = new BoardFxStore();
    const out = store.ingest([capture(60, "king"), mate(true, 0)], ctx());
    expect(store.getSnapshot().boardFlash).toMatchObject({ tone: "white" });
    expect(store.getSnapshot().defeat).not.toBeNull();
    expect(out.shake).toBe(SHAKE_PX.defeat);
    store.ingest([{ id: ++id, kind: "flag" }], ctx());
    expect(store.getSnapshot().grey).not.toBeNull();
    vi.advanceTimersByTime(DRAMA_MS.grey + 10);
    expect(store.getSnapshot().grey).toBeNull();
    expect(store.getSnapshot().flag).not.toBeNull();
  });

  it("10. a recruited piece drops in with dust (at most four at once), then settles", () => {
    const store = new BoardFxStore();
    store.recruit([{ id: 501, square: 8 }]);
    expect(store.getSnapshot().recruits[501]).toBeDefined();
    expect(store.getSnapshot().dust).toEqual([expect.objectContaining({ square: 8 })]);
    store.recruit(Array.from({ length: 9 }, (_, i) => ({ id: 600 + i, square: i })));
    expect(store.getSnapshot().dust.length).toBeLessThanOrEqual(DRAMA_CAPS.dust);
    vi.advanceTimersByTime(DRAMA_MS.dust + DRAMA_MS.recruit);
    expect(store.getSnapshot().dust).toHaveLength(0);
    expect(store.getSnapshot().recruits).toEqual({});
  });

  it("keeps the caps: at most 8 spark bursts and 4 flights", () => {
    const store = new BoardFxStore();
    const stage = fakeStage();
    for (let i = 0; i < 30; i++) store.ingest([hit(i % 8), { id: ++id, kind: "missed", pieceId: 7, square: 12, burnedMs: 5000 }], ctx({ now: i * SPARK_GAP_MS, stage: stage.port }));
    expect(store.getSnapshot().sparks).toHaveLength(DRAMA_CAPS.sparks);
    expect(store.getSnapshot().flights).toHaveLength(DRAMA_CAPS.flights);
  });

  it("thins plain hand hits for the frame budget: one burst and one nudge per 100 ms; the splash of a wide hand throws none", () => {
    const store = new BoardFxStore();
    const a = store.ingest([hit(12), hit(13)], ctx({ now: 1000 }));
    expect(store.getSnapshot().sparks).toHaveLength(1);
    expect(a.impacts.filter((i) => i.kind === "nudge")).toHaveLength(1);
    store.ingest([hit(14)], ctx({ now: 1000 + SPARK_GAP_MS - 1 }));
    expect(store.getSnapshot().sparks).toHaveLength(1);
    store.ingest([hit(15, { brilliant: true })], ctx({ now: 1000 + SPARK_GAP_MS - 1 }));
    expect(store.getSnapshot().sparks).toHaveLength(2);
    store.ingest([hit(16, { trick: "reach" })], ctx({ now: 5000 }));
    expect(store.getSnapshot().sparks).toHaveLength(2);
    store.ingest([hit(16)], ctx({ now: 5000 }));
    expect(store.getSnapshot().sparks).toHaveLength(3);
  });

  it("reduced motion: no shake, no nudge, no punch and no hit-stop; the effects that tell something stay", () => {
    const store = new BoardFxStore();
    const out = store.ingest([hit(12, { brilliant: true }), rook(20), capture(60, "king"), mate(false, 4), { id: ++id, kind: "missed", pieceId: 7, square: 12, burnedMs: 5000 }], ctx({ reduced: true }));
    expect(out.shake).toBe(0);
    expect(out.impacts).toEqual([]);
    expect(store.impact.sample(0)).toEqual({ x: 0, y: 0, scale: 1, frozen: false, active: false });
    expect(store.getSnapshot().mate).not.toBeNull();
    expect(store.getSnapshot().burnKey).toBe(1);
  });
});
