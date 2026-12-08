import { describe, expect, it } from "vitest";
import {
  ARMY_MAX,
  ARMY_POWER_SCALE,
  BOSSES,
  CAPTURE_GOLD,
  CHECK_MS,
  HP_GROWTH,
  HP_SCALE,
  IMMORTAL_POWER,
  LEAGUES,
  MIN_MOVE_MS,
  MIN_REMATCH_MS,
  MISS_BURN_MS,
  MOVE_MS,
  OFFLINE_CAP_MS,
  PIECES,
  PIECE_UNLOCK_LEAGUE,
  PIECE_VALUE,
  PRIZE,
  REMATCH_MS,
  SEASON_BONUS,
  TEMPO_FIRE_BRILLIANT,
  TEMPO_MAX_MULT,
} from "./constants";
import { draw, drawInt, nextRandom, seedFrom } from "./rng";
import {
  approachMsOf,
  armyCountOf,
  armyDpsOf,
  armyPowerOf,
  armySizeOf,
  atGate,
  blitzActive,
  blitzGoldAt,
  blitzMsOf,
  blitzSpeedAt,
  bossDamageOf,
  bossHpOf,
  brilliantChanceOf,
  brilliantPowerOf,
  captureGoldOf,
  castlesOf,
  checkMsOf,
  clockMsOf,
  coachCountOf,
  coachShareOf,
  coachWinRateOf,
  discoveredOf,
  exposeAtOf,
  forkOf,
  gambitOf,
  gateOf,
  gateRoom,
  ghostRateOf,
  goldenChanceOf,
  goldenValueOf,
  handPowerOf,
  holdRateOf,
  hpScaleOf,
  immortalChanceOf,
  incidentGapFactor,
  isEnded,
  leagueProgress,
  luckExpectation,
  missBurnMsOf,
  moveMsOf,
  offlineCapMsOf,
  offlineEfficiencyOf,
  positionHpOf,
  prizeOf,
  promotionOn,
  reachOf,
  rematchMsOf,
  seasonMultiplier,
  simulOf,
  skewerOf,
  sponsorRateOf,
  tempoCoolPerS,
  tempoGoldMult,
  tempoMaxMult,
  tempoUnlocked,
  tempoValueAt,
  zwischenzugOf,
} from "./rules";
import { mulberry32 } from "../puzzles/rng";
import { atLeague, makeState } from "./testing";
import { nodeById } from "./tree";
import type { FactoryState } from "./types";

const withLevels = (levels: Record<string, number>, patch: Partial<FactoryState> = {}): FactoryState => {
  const s = makeState(patch);
  return { ...s, upgrades: { ...s.upgrades, ...levels } };
};

describe("gates and leagues", () => {
  it("gates follow the table; the World Championship stops at 999,999; no gate after the end", () => {
    expect(LEAGUES.map((l) => gateOf(l.index))).toEqual([10, 100, 1_000, 5_000, 25_000, 100_000, 400_000, 999_999]);
    expect(gateOf(8)).toBe(Infinity);
    expect(gateRoom(makeState({ mates: 7 }))).toBe(3);
    expect(atGate(makeState({ mates: 10 }))).toBe(true);
    expect(atGate(makeState({ mates: 9 }))).toBe(false);
    expect(isEnded({ league: 8 })).toBe(true);
    expect(isEnded({ league: 7 })).toBe(false);
  });

  it("league progress runs from 0 at the league's start to 1 at its gate", () => {
    expect(leagueProgress({ league: 0, mates: 0 })).toBe(0);
    expect(leagueProgress({ league: 0, mates: 5 })).toBeCloseTo(0.5);
    expect(leagueProgress({ league: 1, mates: 100 })).toBe(1);
    expect(leagueProgress({ league: 8, mates: 1_000_000 })).toBe(1);
  });

  it("the season multiplier grows by the season bonus per finished season", () => {
    expect(seasonMultiplier(makeState())).toBe(1);
    expect(seasonMultiplier({ ...makeState(), season: { number: 3, startedAtMs: 0, records: [] } })).toBe(1 + 2 * SEASON_BONUS);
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

describe("the hand (Pawn branch)", () => {
  it("hand power: 1 at first, Sharper Moves adds, Pawn Storm multiplies, Divine Right on top", () => {
    expect(handPowerOf(makeState())).toBe(1);
    expect(handPowerOf(withLevels({ chisel: 2 }))).toBe(1 + nodeById("chisel").effect!.values[1]);
    const storm = withLevels({ chisel: 1, pawnStorm: 1 });
    expect(handPowerOf(storm)).toBeCloseTo((1 + nodeById("chisel").effect!.values[0]) * nodeById("pawnStorm").effect!.values[0]);
    expect(handPowerOf(withLevels({ divineRight: 1 }))).toBeCloseTo(nodeById("divineRight").effect!.values[0]);
  });

  it("Master's Hand adds a share of the army's damage per second to every hit", () => {
    const s = atLeague(3, { upgrades: withLevels({ "recruit-pawn": 4, passedPawn: 1 }).upgrades });
    expect(handPowerOf(s)).toBeCloseTo(1 + nodeById("passedPawn").effect!.values[0] * armyDpsOf(s));
  });

  it("hold rate, reach and the Ghost Hand are 0 without their nodes", () => {
    const s = makeState();
    expect([holdRateOf(s), reachOf(s), ghostRateOf(s)]).toEqual([0, 0, 0]);
    expect(holdRateOf(withLevels({ touchMove: 1 }))).toBe(nodeById("touchMove").effect!.values[0]);
    expect(reachOf(withLevels({ doubledPawns: 2 }))).toBeCloseTo(nodeById("doubledPawns").effect!.values[1]);
    expect(ghostRateOf(withLevels({ second: 1 }))).toBe(nodeById("second").effect!.values[0]);
    // Reach never passes 100 %.
    expect(reachOf(withLevels({ doubledPawns: 5, tripledPawns: 3 }))).toBeLessThanOrEqual(1);
  });
});

describe("tricks and luck (Knight branch)", () => {
  it("Fork, Skewer, Discovered Attack and Zwischenzug read their nodes", () => {
    const s = makeState();
    expect([forkOf(s), skewerOf(s), discoveredOf(s), zwischenzugOf(s)]).toEqual([0, 0, 0, 0]);
    expect(forkOf(withLevels({ fork: 2, knightsTour: 1 }))).toBe(3);
    expect(skewerOf(withLevels({ skewer: 2 }))).toBe(nodeById("skewer").effect!.values[1]);
    expect(discoveredOf(withLevels({ discovered: 1 }))).toBe(nodeById("discovered").effect!.values[0]);
    expect(zwischenzugOf(withLevels({ zwischenzug: 3 }))).toBeCloseTo(nodeById("zwischenzug").effect!.values[2]);
  });

  it("Brilliant from league 2, Immortal from league 3; full Tempo adds a little", () => {
    expect(brilliantChanceOf(makeState())).toBe(0);
    const l2 = atLeague(2);
    const brilliant = brilliantChanceOf(l2);
    expect(brilliant).toBeGreaterThan(0.01);
    expect(brilliant).toBeLessThan(0.05);
    expect(brilliantChanceOf(l2, true)).toBeCloseTo(brilliant + TEMPO_FIRE_BRILLIANT);
    expect(brilliantPowerOf(l2)).toBe(2);
    expect(immortalChanceOf(l2)).toBe(0);
    const immortal = immortalChanceOf(atLeague(3));
    expect(immortal).toBeGreaterThan(0);
    expect(immortal).toBeLessThan(0.05);
    expect(luckExpectation(atLeague(3))).toBeCloseTo(1 + immortal * (IMMORTAL_POWER - 1));
    expect(luckExpectation(makeState())).toBe(1);
  });

  it("golden pieces, incident gaps and Blitz", () => {
    expect(goldenChanceOf(makeState())).toBe(0);
    expect(goldenChanceOf(withLevels({ goldenSet: 1 }))).toBeCloseTo(nodeById("goldenSet").effect!.values[0]);
    expect(goldenValueOf(makeState())).toBe(10);
    expect(goldenValueOf(withLevels({ goodBishop: 1 }))).toBe(15);
    expect(incidentGapFactor(makeState())).toBe(1);
    expect(incidentGapFactor(withLevels({ knightErrant: 4, outpost: 2 }))).toBeGreaterThanOrEqual(0.2);
    expect(blitzMsOf(withLevels({ timeScramble: 1 }))).toBeGreaterThan(blitzMsOf(makeState()));
    const s = { ...makeState(), incidents: { ...makeState().incidents, blitzUntil: 1_000 } };
    expect(blitzActive(s, 999)).toBe(true);
    expect(blitzActive(s, 1_000)).toBe(false);
    expect(blitzGoldAt(s, 0)).toBe(5);
    expect(blitzSpeedAt(s, 0)).toBe(2);
    expect(blitzGoldAt(s, 2_000)).toBe(1);
  });
});

describe("the army (Queen branch)", () => {
  it("recruits count per kind, capped by the real set, and wait for the kind's league", () => {
    const all = { "recruit-pawn": 8, "recruit-knight": 2, "recruit-bishop": 2, "recruit-rook": 2, "recruit-queen": 1 };
    const early = withLevels(all);
    expect(armyCountOf(early, "pawn")).toBe(8);
    expect(armyCountOf(early, "knight")).toBe(0);
    expect(armySizeOf(early)).toBe(8);
    const late = atLeague(4, { upgrades: withLevels(all).upgrades });
    for (const k of PIECES) expect(armyCountOf(late, k)).toBe(ARMY_MAX[k]);
    expect(armySizeOf(late)).toBe(15);
    for (const k of PIECES) expect(armyCountOf(atLeague(PIECE_UNLOCK_LEAGUE[k], { upgrades: withLevels(all).upgrades }), k)).toBe(ARMY_MAX[k]);
    expect(armyCountOf(withLevels({ "recruit-pawn": 99 }), "pawn")).toBe(8);
  });

  it("move time: the start values, speed and haste nodes, never under 250 ms", () => {
    const s = makeState();
    for (const k of PIECES) expect(moveMsOf(s, k)).toBe(MOVE_MS[k]);
    expect(moveMsOf(withLevels({ "speed-pawn": 1 }), "pawn")).toBeCloseTo(MOVE_MS.pawn * nodeById("speed-pawn").effect!.values[0]);
    expect(moveMsOf(withLevels({ haste: 4, deepBlue: 3, "speed-pawn": 5 }), "pawn")).toBeGreaterThanOrEqual(MIN_MOVE_MS);
  });

  it("strike power: value × the league's scale × nodes; Teamwork grows with the army", () => {
    const s = makeState();
    expect(armyPowerOf(s, "pawn")).toBe(PIECE_VALUE.pawn * ARMY_POWER_SCALE[0]);
    expect(armyPowerOf(atLeague(3), "rook")).toBe(PIECE_VALUE.rook * ARMY_POWER_SCALE[3]);
    expect(armyPowerOf(withLevels({ "power-pawn": 1 }), "pawn")).toBeCloseTo(ARMY_POWER_SCALE[0] * nodeById("power-pawn").effect!.values[0]);
    const team = withLevels({ teamwork: 1 });
    expect(armyPowerOf(team, "pawn", 10)).toBeCloseTo(ARMY_POWER_SCALE[0] * (1 + nodeById("teamwork").effect!.values[0] * 10));
  });

  it("armyDps sums power / move time over the army; 0 without one", () => {
    expect(armyDpsOf(makeState())).toBe(0);
    const s = withLevels({ "recruit-pawn": 2 });
    expect(armyDpsOf(s)).toBeCloseTo((2 * armyPowerOf(s, "pawn") * 1000) / MOVE_MS.pawn);
    expect(promotionOn(makeState())).toBe(false);
    expect(promotionOn(withLevels({ promotion: 1 }))).toBe(true);
  });
});

describe("the boards (Rook branch)", () => {
  it("Simul, rematch, Back-Rank Weakness and Gambit", () => {
    const s = makeState();
    expect(simulOf(s)).toBe(1);
    expect(simulOf(withLevels({ queue: 1 }))).toBe(1 + nodeById("queue").effect!.values[0]);
    expect(simulOf(withLevels({ queue: 1, simulMaster: 3 }))).toBe(Math.floor((1 + nodeById("queue").effect!.values[0]) * 2));
    expect(rematchMsOf(s)).toBe(REMATCH_MS);
    expect(rematchMsOf(withLevels({ clocks: 7, openFile: 5, increment: 5 }))).toBe(MIN_REMATCH_MS);
    expect(exposeAtOf(withLevels({ backRank: 1 }))).toBe(1);
    expect(gambitOf(withLevels({ tables: 5, initiative: 3, tablebase: 2 }))).toBeLessThanOrEqual(0.9);
    expect(gambitOf(withLevels({ tables: 1 }))).toBeCloseTo(nodeById("tables").effect!.values[0]);
  });

  it("coaches from league 3, at most seven; a coach board wins at most once a second", () => {
    const levels = { coaches: 7, "recruit-pawn": 8 };
    expect(coachCountOf(withLevels(levels))).toBe(0);
    const s = atLeague(3, { upgrades: withLevels(levels).upgrades });
    expect(coachCountOf(s)).toBe(7);
    const share = coachShareOf(s);
    expect(share).toBeGreaterThan(0);
    expect(coachWinRateOf(s)).toBeCloseTo(1000 / (approachMsOf(s) + (positionHpOf(s) / (armyDpsOf(s) * share)) * 1000));
    const huge = atLeague(3, { upgrades: withLevels({ ...levels, "power-pawn": 7, queensGambit: 4, divineRight: 5 }).upgrades });
    expect(coachWinRateOf(huge)).toBeLessThanOrEqual(1);
    expect(coachWinRateOf(atLeague(3))).toBe(0);
  });

  it("guard points: value × the league's scale, growing to the gate; Gambit takes a share", () => {
    expect(hpScaleOf(0, 0)).toBe(HP_SCALE[0]);
    expect(hpScaleOf(0, 1)).toBeCloseTo(HP_SCALE[0] * HP_GROWTH[0]);
    expect(hpScaleOf(3, 0.5)).toBeCloseTo(HP_SCALE[3] * Math.sqrt(HP_GROWTH[3]));
    expect(hpScaleOf(9, 0)).toBe(HP_SCALE[7]);
    // The first game of the Park Bench: a king (value 2) and three pawns.
    expect(positionHpOf(makeState())).toBe(5 * HP_SCALE[0]);
    expect(positionHpOf(withLevels({ tables: 1 }))).toBeCloseTo(5 * HP_SCALE[0] * (1 - nodeById("tables").effect!.values[0]));
  });
});

describe("money (Bishop branch)", () => {
  it("capture gold and prize money per league, with their nodes and the season bonus", () => {
    expect(captureGoldOf(makeState(), "rook")).toBe(PIECE_VALUE.rook * CAPTURE_GOLD[0]);
    expect(captureGoldOf(withLevels({ bounty: 1 }), "pawn")).toBeCloseTo(CAPTURE_GOLD[0] * nodeById("bounty").effect!.values[0]);
    expect(prizeOf(makeState())).toBe(PRIZE[0]);
    expect(prizeOf(atLeague(5))).toBe(PRIZE[5]);
    expect(prizeOf({ ...makeState(), season: { number: 2, startedAtMs: 0, records: [] } })).toBe(PRIZE[0] * (1 + SEASON_BONUS));
  });

  it("sponsors pay a share of the prize per second for every board you play", () => {
    expect(sponsorRateOf(makeState())).toBe(0);
    expect(sponsorRateOf(withLevels({ sponsors: 1 }))).toBeCloseTo(0.05 * PRIZE[0]);
    const coached = atLeague(3, { upgrades: withLevels({ sponsors: 1, coaches: 2 }).upgrades });
    expect(sponsorRateOf(coached)).toBeCloseTo(0.05 * PRIZE[3] * 3);
  });

  it("offline: 50 % at first, never over 100 %, at most eight hours", () => {
    expect(offlineEfficiencyOf(makeState())).toBe(0.5);
    expect(offlineEfficiencyOf(withLevels({ oppositeBishops: 2 }))).toBeCloseTo(0.5 + nodeById("oppositeBishops").effect!.values[1]);
    expect(offlineEfficiencyOf(withLevels({ oppositeBishops: 2, nonsense: 1 }))).toBeLessThanOrEqual(1);
    expect(offlineCapMsOf()).toBe(OFFLINE_CAP_MS);
  });

  it("Tempo: on from the start, ×1.5 at first, the Bishop nodes raise it, never past ×3", () => {
    expect(tempoUnlocked(makeState())).toBe(true);
    expect(tempoMaxMult(makeState())).toBe(1.5);
    expect(tempoGoldMult(makeState(), 0.5)).toBeCloseTo(1.25);
    expect(tempoGoldMult(makeState(), 0)).toBe(1);
    expect(tempoMaxMult(withLevels({ fianchetto: 4 }))).toBeCloseTo(Math.min(TEMPO_MAX_MULT, 1.5 + nodeById("fianchetto").effect!.values[3]));
    expect(tempoCoolPerS(withLevels({ pin: 1 }))).toBeLessThan(tempoCoolPerS(makeState()));
    const s = { ...makeState(), tempo: { value: 1, lastHandAt: 1_000 } };
    expect(tempoValueAt(s, 3_000)).toBe(1);
    expect(tempoValueAt(s, 6_000)).toBeCloseTo(1 - 2 * tempoCoolPerS(s));
    expect(tempoValueAt(s, 1e9)).toBe(0);
  });
});

describe("the fight (King branch)", () => {
  it("clock, check window, missed-check burn (never under 1 s), Castling, boss damage", () => {
    const s = makeState();
    expect(clockMsOf(s, 0)).toBe(BOSSES[0].clockMs);
    expect(clockMsOf(withLevels({ fortress: 1 }), 0)).toBe(BOSSES[0].clockMs + 3_000);
    expect(checkMsOf(s)).toBe(CHECK_MS);
    expect(checkMsOf(withLevels({ prophylaxis: 1 }))).toBe(CHECK_MS + nodeById("prophylaxis").effect!.values[0]);
    expect(missBurnMsOf(s)).toBe(MISS_BURN_MS);
    expect(missBurnMsOf(withLevels({ luft: 3, perpetual: 2 }))).toBeGreaterThanOrEqual(1_000);
    expect(castlesOf(withLevels({ castling: 2 }))).toBe(2);
    expect(bossDamageOf(s)).toBe(1);
    expect(bossDamageOf(withLevels({ sharpAttack: 1 }))).toBeCloseTo(nodeById("sharpAttack").effect!.values[0]);
  });

  it("a boss has his army's value × the gate's scale × his factor", () => {
    const pieces = [{ kind: "king" as const }, { kind: "pawn" as const }];
    expect(bossHpOf(0, pieces)).toBeCloseTo(3 * hpScaleOf(0, 1) * BOSSES[0].factor);
  });
});
