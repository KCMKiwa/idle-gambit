import { describe, expect, it } from "vitest";
import { PIECES, SAVE_VERSION, UPGRADE_IDS } from "./constants";
import { cloneState, createInitialState } from "./state";

describe("createInitialState", () => {
  it("starts alone at the bench with one board and nothing else", () => {
    const s = createInitialState(1000, 9);
    expect(s.version).toBe(SAVE_VERSION);
    expect(s).toMatchObject({ gold: 0, mates: 0, league: 0, lastSeen: 1000, rng: 9, foreman: false, wonAtMs: null });
    expect(s.boards).toEqual([{ attack: null, queue: 0, coach: false, benched: false }]);
    for (const p of PIECES) expect(s.stock[p]).toBe(0);
    for (const id of UPGRADE_IDS) expect(s.upgrades[id]).toBe(0);
    expect(s.bench).toEqual({ piece: "pawn", strokes: 0 });
    expect(s.tutorial).toEqual({ step: 0, skipped: false });
    expect(createInitialState(NaN).lastSeen).toBe(0);
  });

  it("the same clock gives the same seed; cloneState copies deeply", () => {
    expect(createInitialState(77).rng).toBe(createInitialState(77).rng);
    const s = createInitialState(0);
    const c = cloneState(s);
    expect(c).toEqual(s);
    c.stock.pawn = 5;
    c.boards[0].queue = 2;
    c.stats.made.pawn = 3;
    expect(s.stock.pawn).toBe(0);
    expect(s.boards[0].queue).toBe(0);
    expect(s.stats.made.pawn).toBe(0);
  });
});
