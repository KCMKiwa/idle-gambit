import { describe, expect, it } from "vitest";
import { LEAGUES, PIECES, UPGRADE_IDS, WORKSHOP_COST_GROWTH } from "./constants";
import { draw, drawInt, nextRandom, seedFrom } from "./rng";
import {
  attackMsOf,
  boardCost,
  brilliancyMates,
  bulkCost,
  gateOf,
  gateRoom,
  maxAffordable,
  pieceRate,
  strikesNeeded,
  upgradeLevels,
  workshopCost,
} from "./rules";
import { mulberry32 } from "../puzzles/rng";
import { atLeague, makeState } from "./testing";

describe("prices", () => {
  it("workshops cost base × 1.15^count; bulk and max agree", () => {
    for (const p of PIECES) {
      expect(workshopCost(p, 3) / workshopCost(p, 2)).toBeCloseTo(WORKSHOP_COST_GROWTH);
      const sum = workshopCost(p, 5) + workshopCost(p, 6) + workshopCost(p, 7);
      expect(bulkCost(p, 5, 3)).toBeCloseTo(sum);
      const budget = bulkCost(p, 5, 12) + 1;
      expect(maxAffordable(p, 5, budget)).toBe(12);
      expect(maxAffordable(p, 5, bulkCost(p, 5, 12) - 1)).toBe(11);
    }
    expect(bulkCost("pawn", 0, 0)).toBe(0);
    expect(maxAffordable("pawn", 0, 0)).toBe(0);
    expect(maxAffordable("pawn", 0, Infinity)).toBe(0);
    expect(bulkCost("queen", 5000, 10)).toBe(Infinity);
  });

  it("boards get dearer; every upgrade has levels with rising league needs", () => {
    for (let n = 3; n <= 8; n++) expect(boardCost(n)).toBeGreaterThan(boardCost(n - 1));
    for (const id of UPGRADE_IDS) {
      const levels = upgradeLevels(id);
      expect(levels.length).toBeGreaterThan(0);
      for (let i = 1; i < levels.length; i++) {
        expect(levels[i].league).toBeGreaterThanOrEqual(levels[i - 1].league);
        expect(levels[i].cost).toBeGreaterThan(0);
      }
    }
  });
});

describe("gates and rates", () => {
  it("gates follow the table; the World Championship stops at 999,999; no gate after the end", () => {
    expect(LEAGUES.map((l) => gateOf(l.index))).toEqual([10, 100, 1_000, 5_000, 25_000, 100_000, 400_000, 999_999]);
    expect(gateOf(8)).toBe(Infinity);
    expect(strikesNeeded(0)).toBe(5);
    expect(strikesNeeded(7)).toBe(19);
    const s = makeState({ mates: 7, boards: [{ attack: { endsAt: 1, durationMs: 1, mates: 2 }, queue: 0, coach: false, benched: false }] });
    expect(gateRoom(s)).toBe(1);
  });

  it("tools double a workshop kind; locked pieces make nothing", () => {
    const s = atLeague(1, { workshops: { pawn: 10, knight: 0, bishop: 0, rook: 0, queen: 0 } });
    const t = { ...s, upgrades: { ...s.upgrades, "tools-pawn": 2 } };
    expect(pieceRate(t, "pawn")).toBeCloseTo(pieceRate(s, "pawn") * 4);
    expect(pieceRate({ ...s, workshops: { ...s.workshops, queen: 5 } }, "queen")).toBe(0);
  });

  it("attack time: clocks, coach training, the 0.5 s floor, Blitz ÷5", () => {
    const s = makeState();
    const board = s.boards[0];
    expect(attackMsOf(s, board)).toBe(4000);
    const fast = { ...s, upgrades: { ...s.upgrades, clocks: 99, coachTraining: 4 } };
    expect(attackMsOf(fast, { ...board, coach: true })).toBe(500);
    const blitz = { ...fast, incidents: { ...fast.incidents, blitzUntil: 10 } };
    expect(attackMsOf(blitz, board, 0)).toBe(100);
  });

  it("a Brilliancy pays at least 5 × tables, never past the gate", () => {
    expect(brilliancyMates(makeState())).toBe(5);
    expect(brilliancyMates(makeState({ mates: 8 }))).toBe(2);
  });
});

describe("rng", () => {
  it("matches mulberry32 and is deterministic", () => {
    const seed = 12345;
    const ref = mulberry32(seed);
    let s = seed;
    for (let i = 0; i < 5; i++) {
      const [v, next] = nextRandom(s);
      expect(v).toBe(ref());
      s = next;
    }
    const c = { seed: 7 };
    const a = [draw(c), draw(c), drawInt(c, 1, 3)];
    const d = { seed: 7 };
    expect([draw(d), draw(d), drawInt(d, 1, 3)]).toEqual(a);
    expect(seedFrom(1)).not.toBe(seedFrom(2));
    expect(seedFrom(NaN)).toBeGreaterThanOrEqual(0);
  });
});
