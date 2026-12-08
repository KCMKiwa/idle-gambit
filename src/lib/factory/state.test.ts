import { describe, expect, it } from "vitest";
import { LEAGUE_ARMY, SAVE_VERSION } from "./constants";
import { cloneState, createInitialState } from "./state";
import { TREE } from "./tree";

describe("createInitialState", () => {
  it("starts on the park bench: the first position, no army, nothing bought", () => {
    const s = createInitialState(1000, 9);
    expect(s.version).toBe(SAVE_VERSION);
    expect(s).toMatchObject({ gold: 0, mates: 0, league: 0, lastSeen: 1000, wonAtMs: null, introDone: false });
    expect(s.army).toEqual([]);
    expect(s.coaches).toEqual([]);
    expect(s.boss).toMatchObject({ fight: null, cooldownUntil: 0, result: null });
    expect(s.game).toMatchObject({ gameNo: 1, phase: "play", startedAt: 1000 });
    expect(s.game.black.filter((b) => b.kind === "king")).toHaveLength(1);
    expect(s.game.black.filter((b) => b.kind === "pawn")).toHaveLength(LEAGUE_ARMY[0].from.pawn);
    for (const b of s.game.black) expect(b.hp).toBe(b.maxHp);
    for (const n of TREE) expect(s.upgrades[n.id]).toBe(n.id === "king" ? 1 : 0);
    expect(s.tutorial).toEqual({ step: 0, skipped: false });
    expect(s.flashes).toEqual([]);
    expect(createInitialState(NaN).lastSeen).toBe(0);
  });

  it("the same clock gives the same seed and the same position; cloneState copies deeply", () => {
    expect(createInitialState(77).rng).toBe(createInitialState(77).rng);
    expect(createInitialState(77).game.black).toEqual(createInitialState(77).game.black);
    const s = createInitialState(0);
    const c = cloneState(s);
    expect(c).toEqual(s);
    c.game.black[0].hp = -5;
    c.stats.hits = 3;
    c.army.push({ id: 1, kind: "pawn", square: 12, home: 12, nextMoveAt: 0, promoted: false });
    c.incidents.active = null;
    expect(s.game.black[0].hp).toBeGreaterThan(0);
    expect(s.stats.hits).toBe(0);
    expect(s.army).toEqual([]);
  });
});
