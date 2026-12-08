import { describe, expect, it } from "vitest";
import {
  BRILLIANT_POWER,
  DISCOUNT_CAP,
  IMMORTAL_POWER,
  IMMORTAL_SHARE,
  LEAGUES,
  PIECES,
  TEMPO_FIRE_BRILLIANT,
  TEMPO_MAX_MULT,
  UPGRADE_IDS,
  WORKSHOP_COST_GROWTH,
} from "./constants";
import { draw, drawInt, nextRandom, seedFrom } from "./rng";
import {
  apprenticeStrokes,
  attackMsOf,
  blitzFactorOf,
  blitzMsOf,
  boardCost,
  bossCooldownMsOf,
  bossRecipeOf,
  brilliancyMates,
  brilliancyPuzzleMsOf,
  brilliantChance,
  brilliantPower,
  bulkCost,
  castlesOf,
  coachCost,
  foremanShare,
  gateOf,
  gateRoom,
  goldenKnightWeight,
  holdRate,
  immortalShare,
  luckExpectation,
  maxAffordable,
  missBurnMsOf,
  nextBoardCost,
  offlineCapMs,
  offlineEfficiency,
  perfectCutChance,
  perfectCutPieces,
  pieceRate,
  seasonMultiplier,
  strikeCostOf,
  strikesNeeded,
  tempoCoolPerS,
  tempoGoldMult,
  tempoMaxMult,
  tempoUnlocked,
  upgradeLevels,
  workshopCost,
  workshopPriceFactor,
  zugzwangClicksOf,
  zugzwangMsOf,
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

  it("attack time: clocks, coach training, the 0.25 s floor, Blitz ÷5", () => {
    const s = makeState();
    const board = s.boards[0];
    expect(attackMsOf(s, board)).toBe(4000);
    const fast = { ...s, upgrades: { ...s.upgrades, clocks: 99, coachTraining: 4 } };
    expect(attackMsOf(fast, { ...board, coach: true })).toBe(250);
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

describe("Opening Tree effects (SPEC §14.4)", () => {
  const withLevels = (levels: Record<string, number>, patch = {}) => {
    const s = makeState(patch);
    return { ...s, upgrades: { ...s.upgrades, ...levels } };
  };

  it("luck: chance, power and the Immortal share give the expected value", () => {
    const s = withLevels({ fork: 1 });
    const c = brilliantChance(s);
    expect(c).toBeGreaterThan(0);
    expect(luckExpectation(s)).toBeCloseTo(1 - c + c * ((1 - IMMORTAL_SHARE) * BRILLIANT_POWER + IMMORTAL_SHARE * IMMORTAL_POWER));
    expect(brilliantPower(withLevels({ fork: 1, sacrifice: 1 }))).toBeGreaterThan(BRILLIANT_POWER);
    expect(immortalShare(withLevels({ fork: 1, immortalGame: 1 }))).toBeGreaterThan(IMMORTAL_SHARE);
    // On fire (full Tempo) the chance is a little higher.
    expect(brilliantChance(s, true)).toBeCloseTo(c + TEMPO_FIRE_BRILLIANT);
  });

  it("Tempo: off until unlocked, ×1.5 at first, Rook and Bishop nodes raise it, never past ×3", () => {
    expect(tempoUnlocked(makeState())).toBe(false);
    expect(tempoGoldMult(makeState(), 1)).toBe(1);
    const s = withLevels({ tempo: 1 });
    expect(tempoMaxMult(s)).toBe(1.5);
    expect(tempoGoldMult(s, 0.5)).toBeCloseTo(1.25);
    expect(tempoMaxMult(withLevels({ tempo: 1, initiative: 3, fianchetto: 3 }))).toBe(TEMPO_MAX_MULT);
    expect(tempoCoolPerS(withLevels({ tempo: 1, increment: 1 }))).toBeLessThan(tempoCoolPerS(s));
  });

  it("discounts make workshops, boards, coaches and strikes cheaper, at most 60 %", () => {
    const s = withLevels({ exchange: 2 });
    expect(workshopPriceFactor(s)).toBeCloseTo(1 - 0.1);
    expect(workshopPriceFactor(makeState())).toBe(1);
    expect(workshopCost("pawn", 3, workshopPriceFactor(s))).toBeCloseTo(workshopCost("pawn", 3) * 0.9);
    expect(nextBoardCost(withLevels({ goodBishop: 1 }))!).toBeCloseTo(nextBoardCost(makeState())! * 0.9);
    expect(coachCost(atLeague(3, { upgrades: withLevels({ badBishop: 1 }).upgrades }))).toBeCloseTo(coachCost(atLeague(3)) * 0.9);
    const strikes = withLevels({ gambit: 5, opposition: 3, breakthrough: 2, kingHunt: 3 });
    expect(strikeCostOf(strikes, 0).pawn).toBeGreaterThanOrEqual(bossRecipeOf(0).pawn * (1 - DISCOUNT_CAP) - 1e-9);
  });

  it("the fight, incidents, offline, the foreman and seasons read their nodes", () => {
    expect(missBurnMsOf(withLevels({ luft: 3, perpetual: 2 }))).toBeGreaterThanOrEqual(1_000);
    expect(bossCooldownMsOf(withLevels({ rematch: 3 }))).toBeLessThan(bossCooldownMsOf(makeState()));
    expect(castlesOf(withLevels({ castling: 2 }))).toBe(2);
    expect(goldenKnightWeight(withLevels({ knightErrant: 1 }))).toBeGreaterThan(goldenKnightWeight(makeState()));
    expect(blitzFactorOf(withLevels({ armageddon: 1 }))).toBeGreaterThan(blitzFactorOf(makeState()));
    expect(blitzMsOf(withLevels({ timeScramble: 1 }))).toBeGreaterThan(blitzMsOf(makeState()));
    expect(zugzwangMsOf(withLevels({ zwischenzug: 3 }))).toBeLessThan(zugzwangMsOf(makeState()));
    expect(zugzwangClicksOf(withLevels({ zwischenzug: 3 }))).toBeLessThan(zugzwangClicksOf(makeState()));
    expect(brilliancyPuzzleMsOf(withLevels({ adjournment: 1 }))).toBeGreaterThan(brilliancyPuzzleMsOf(makeState()));
    expect(offlineEfficiency(withLevels({ nightShift: 5 }))).toBe(1);
    expect(offlineCapMs(withLevels({ offlineCap: 1 }))).toBeGreaterThan(offlineCapMs(makeState()));
    expect(foremanShare(withLevels({ foremanBudget: 1 }))).toBeGreaterThan(foremanShare(makeState()));
    expect(seasonMultiplier(makeState())).toBe(1);
    expect(seasonMultiplier({ ...makeState(), season: { number: 3, startedAtMs: 0, records: [] } })).toBe(2);
    expect(perfectCutChance(withLevels({ doubledPawns: 1 }))).toBeGreaterThan(0);
    expect(perfectCutPieces(withLevels({ tripledPawns: 1 }))).toBe(3);
    expect(apprenticeStrokes(makeState())).toBe(0);
    expect(apprenticeStrokes(withLevels({ second: 1, chisel: 1 }))).toBeCloseTo(0.25 * 2);
    expect(holdRate(withLevels({ touchMove: 1 }))).toBeGreaterThan(0);
  });
});
