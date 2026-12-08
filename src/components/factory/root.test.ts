import { describe, expect, it } from "vitest";
import { reduce } from "@/lib/factory";
import { atLeague, makeState, stockOf } from "@/lib/factory/testing";
import { initRoot, rootReduce } from "./root";

describe("rootReduce", () => {
  it("boot takes the save, replays the time away and marks the root loaded", () => {
    const save = makeState({ lastSeen: 0 });
    const root = rootReduce(initRoot(makeState()), { type: "boot", save, status: "legacy", now: 5000 });
    expect(root.loaded).toBe(true);
    expect(root.loadStatus).toBe("legacy");
    expect(root.game.lastSeen).toBe(5000);
  });

  it("counts chisel strikes and finished pieces", () => {
    let root = initRoot(makeState());
    root = rootReduce(root, { type: "carve", now: 100 });
    expect(root.events.benchHits).toBe(1);
    expect(root.events.benchFinished).toBe(1);
    expect(root.events.finishedText).toBe("+1");
  });

  it("counts a finished attack on its board with its checkmates", () => {
    let root = initRoot(makeState({ stock: stockOf({ pawn: 2 }) }));
    root = rootReduce(root, { type: "attack", board: 0, now: 0 });
    const endsAt = root.game.boards[0].attack!.endsAt;
    root = rootReduce(root, { type: "tick", now: endsAt - 100 });
    expect(root.events.boardMates[0] ?? 0).toBe(0);
    root = rootReduce(root, { type: "tick", now: endsAt });
    expect(root.game.mates).toBe(1);
    expect(root.events.boardMates[0]).toBe(1);
    expect(root.events.boardLastMates[0]).toBe(1);
  });

  it("notes what the foreman bought on a tick", () => {
    const start = atLeague(5, { gold: 1e9, foreman: true, lastSeen: 0 });
    const next = reduce(start, { type: "tick", now: 100 });
    const root = rootReduce(initRoot(start), { type: "tick", now: 100 });
    const total = (w: Record<string, number>) => Object.values(w).reduce((a, b) => a + b, 0);
    expect(total(next.workshops)).toBeGreaterThan(total(start.workshops));
    expect(root.events.foreman).toMatchObject({ at: 100 });
    expect(root.events.foreman!.count).toBeGreaterThan(0);
  });

  it("turns new flashes into counters once, and a boot never replays old ones", () => {
    const flashes = [
      { id: 1, kind: "brilliant" as const, board: 1, mates: 2, gold: 10 },
      { id: 2, kind: "immortal" as const, board: 0, mates: 25, gold: 100 },
      { id: 3, kind: "perfectCut" as const, piece: "pawn" as const, pieces: 3, base: 1 },
      { id: 4, kind: "castled" as const },
    ];
    let root = initRoot(makeState({ flashes, nextFlashId: 5 }));
    root = rootReduce(root, { type: "carve", now: 100 });
    expect(root.events.boardBrilliant[1]).toBe(1);
    expect(root.events.boardImmortal[0]).toBe(1);
    expect(root.events.immortal).toBe(1);
    expect(root.events.perfectCut).toBe(1);
    expect(root.events.perfectCutText).toBe("+3");
    expect(root.events.flashSeen).toBe(4);
    root = rootReduce(root, { type: "carve", now: 200 });
    expect(root.events.immortal).toBe(1);
    expect(root.events.perfectCut).toBe(1);

    const booted = rootReduce(initRoot(makeState()), { type: "boot", save: makeState({ flashes, nextFlashId: 5 }), status: "loaded", now: 0 });
    expect(booted.events.flashSeen).toBe(4);
    const after = rootReduce(booted, { type: "carve", now: 100 });
    expect(after.events.immortal).toBe(0);
    expect(after.events.boardBrilliant).toEqual([]);
  });

  it("an action that changes nothing keeps the root", () => {
    const root = initRoot(makeState());
    expect(rootReduce(root, { type: "dismissToast", id: 999 })).toBe(root);
  });
});
