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

  it("an action that changes nothing keeps the root", () => {
    const root = initRoot(makeState());
    expect(rootReduce(root, { type: "dismissToast", id: 999 })).toBe(root);
  });
});
