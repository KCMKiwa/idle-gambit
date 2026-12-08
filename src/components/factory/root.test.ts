import { describe, expect, it } from "vitest";
import { squareOf } from "@/lib/factory";
import { makeState, withBlack } from "@/lib/factory/testing";
import { initRoot, rootReduce } from "./root";

describe("rootReduce", () => {
  it("boot takes the save, replays the time away and marks the root loaded", () => {
    const save = makeState({ lastSeen: 0 });
    const root = rootReduce(initRoot(makeState()), { type: "boot", save, status: "v3", now: 5000 });
    expect(root.loaded).toBe(true);
    expect(root.loadStatus).toBe("v3");
    expect(root.game.lastSeen).toBe(5000);
    // An imported save keeps the boot's status.
    const loaded = rootReduce(root, { type: "load", save: makeState({ lastSeen: 0 }), now: 6000 });
    expect(loaded.loadStatus).toBe("v3");
  });

  it("counts captures and checkmates from the flashes", () => {
    let root = initRoot(
      withBlack(makeState(), [
        ["king", squareOf("e8")],
        ["pawn", squareOf("d7")],
      ]),
    );
    root = rootReduce(root, { type: "hit", square: squareOf("d7"), now: 100 });
    expect(root.events.captures).toBe(1);
    expect(root.events.checkmates).toBe(0);
    root = rootReduce(root, { type: "hit", square: squareOf("e8"), now: 200 });
    expect(root.game.mates).toBe(1);
    expect(root.events.checkmates).toBe(1);
    expect(root.events.lastMates).toBe(1);
    expect(root.events.immortal).toBe(0);
  });

  it("turns new flashes into counters once, and a boot never replays old ones", () => {
    const flashes = [
      { id: 1, kind: "capture" as const, square: 51, piece: "pawn" as const, gold: 1, golden: false, brilliant: false, by: "hand" as const },
      { id: 2, kind: "checkmate" as const, mates: 25, gold: 100, immortal: true, by: "army" as const, boss: false },
      { id: 3, kind: "castled" as const },
    ];
    const start = withBlack(makeState({ flashes, nextFlashId: 4 }), [
      ["king", squareOf("e8")],
      ["pawn", squareOf("d7"), 5],
    ]);
    let root = initRoot(start);
    root = rootReduce(root, { type: "hit", square: squareOf("d7"), now: 100 });
    expect(root.events).toMatchObject({ captures: 1, checkmates: 1, lastMates: 25, immortal: 1 });
    expect(root.events.flashSeen).toBeGreaterThanOrEqual(3);
    root = rootReduce(root, { type: "hit", square: squareOf("d7"), now: 200 });
    expect(root.events.immortal).toBe(1);
    expect(root.events.captures).toBe(1);

    const booted = rootReduce(initRoot(makeState()), { type: "boot", save: start, status: "loaded", now: 0 });
    expect(booted.events.flashSeen).toBeGreaterThanOrEqual(3);
    const after = rootReduce(booted, { type: "hit", square: squareOf("d7"), now: 100 });
    expect(after.events.immortal).toBe(0);
    expect(after.events.checkmates).toBe(0);
  });

  it("a boot or a new game sets the board effects' floor to the newest flash and starts a new epoch", () => {
    const flashes = [{ id: 7, kind: "castled" as const }];
    const root = initRoot(makeState());
    const booted = rootReduce(root, { type: "boot", save: makeState({ flashes, nextFlashId: 8 }), status: "loaded", now: 0 });
    expect(booted.events.floor).toBe(7);
    expect(booted.events.epoch).toBe(root.events.epoch + 1);
    // Play keeps the floor and the epoch.
    const played = rootReduce(booted, { type: "hit", square: squareOf("e8"), now: 100 });
    expect(played.events.floor).toBe(7);
    expect(played.events.epoch).toBe(booted.events.epoch);
  });

  it("an action that changes nothing keeps the root", () => {
    const root = initRoot(makeState());
    expect(rootReduce(root, { type: "dismissToast", id: 999 })).toBe(root);
  });
});
