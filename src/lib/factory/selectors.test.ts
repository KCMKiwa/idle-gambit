import { describe, expect, it } from "vitest";
import { ACHIEVEMENTS } from "./achievements";
import { BLITZ_GOLD, BLITZ_MS, BLITZ_SPEED, BOSS_NAME, MILLION, PRIZE } from "./constants";
import { autoGoldRate, autoMateRate } from "./engine";
import {
  beatText,
  blitzView,
  counterView,
  ending,
  goldRate,
  incidentView,
  leagueInfo,
  leagueName,
  leagueUpView,
  mateRate,
  recordsView,
} from "./selectors";
import { atLeague, makeState, withLevels } from "./testing";
import type { FactoryState } from "./types";

const army = (s: FactoryState) => withLevels(s, { "recruit-pawn": 8, "recruit-knight": 2 });

describe("league", () => {
  it("leagueInfo names the league, the gate and the boss", () => {
    expect(leagueInfo(makeState({ mates: 4 }))).toEqual({
      index: 0,
      name: "Park Bench",
      gate: 10,
      matesToGate: 6,
      atGate: false,
      progress: 0.4,
      bossId: "pete",
      bossName: BOSS_NAME.pete,
      unlocks: "Knights",
      hallOfFame: false,
    });
    expect(leagueInfo(makeState({ mates: 10 }))).toMatchObject({ matesToGate: 0, atGate: true, progress: 1 });
    // The World Championship stops at 999,999.
    expect(leagueInfo(atLeague(7, { mates: 999_998.5 }))).toMatchObject({ matesToGate: 1, atGate: false, gate: MILLION, bossId: "champion" });
    expect(leagueInfo(atLeague(7, { mates: 999_999 }))).toMatchObject({ matesToGate: 0, atGate: true });
    // Whole checkmates: 9.5 shows as 9, one to go.
    expect(leagueInfo(makeState({ mates: 9.5 }))).toMatchObject({ matesToGate: 1, atGate: false });
    expect(leagueInfo(atLeague(7, { mates: 999_990 }))).toMatchObject({ matesToGate: 9, atGate: false });
  });

  it("the Hall of Fame has no gate and no boss", () => {
    expect(leagueInfo(atLeague(8))).toMatchObject({ name: "Hall of Fame", gate: null, bossId: null, atGate: false, hallOfFame: true, progress: 1 });
    expect(leagueName(8)).toBe("Hall of Fame");
    expect(leagueName(3)).toBe("City League");
  });

  it("leagueUpView lists what the win unlocked, capitalised", () => {
    expect(leagueUpView(0)).toEqual({ league: 0, name: "Park Bench", bossId: null, unlocks: [] });
    expect(leagueUpView(1)).toEqual({ league: 1, name: "Chess Café", bossId: "pete", unlocks: ["Knights"] });
    expect(leagueUpView(2).unlocks).toEqual(["Bishops", "Simul", "Brilliant moves", "Incidents"]);
    expect(leagueUpView(8)).toMatchObject({ name: "Hall of Fame", bossId: "champion" });
    expect(leagueUpView(-3).league).toBe(0);
    expect(leagueUpView(99).league).toBe(8);
  });

  it("beatText names the boss whose defeat reaches a league", () => {
    expect(beatText(1)).toBe(`Beat ${BOSS_NAME.pete}`);
    expect(beatText(0)).toBe(`Beat ${BOSS_NAME.pete}`);
    expect(beatText(8)).toMatch(/^Beat /);
  });
});

describe("incidents and Blitz", () => {
  it("no incident, no view", () => {
    expect(incidentView(makeState())).toBeNull();
  });

  it("the Golden Knight and the Blunder count down", () => {
    const s = atLeague(2, { lastSeen: 1_000 });
    s.incidents = { ...s.incidents, active: { kind: "goldenKnight", square: 36, startedAt: 1_000, endsAt: 9_000, nextHopAt: 1_700 } };
    expect(incidentView(s, 3_000)).toEqual({ kind: "goldenKnight", square: 36, startedAt: 1_000, totalMs: 8_000, msLeft: 6_000 });
    s.incidents = { ...s.incidents, active: { kind: "blunder", square: 40, startedAt: 1_000, endsAt: 5_000 } };
    expect(incidentView(s, 6_000)).toMatchObject({ kind: "blunder", msLeft: 0, totalMs: 4_000 });
  });

  it("the Brilliancy shows its reward before the solve", () => {
    const s = atLeague(2, { lastSeen: 0 });
    s.incidents = { ...s.incidents, active: { kind: "brilliancy", square: 44, phase: "offered", startedAt: 0, endsAt: 10_000, puzzleSeed: 77 } };
    const v = incidentView(s, 2_500);
    expect(v).toMatchObject({ kind: "brilliancy", phase: "offered", puzzleSeed: 77, msLeft: 7_500, totalMs: 10_000 });
    if (v?.kind !== "brilliancy") throw new Error("brilliancy expected");
    expect(v.rewardMates).toBeGreaterThan(0);
    expect(v.rewardGold).toBeGreaterThanOrEqual(5 * PRIZE[2]);
  });

  it("blitzView counts down and gives the factors", () => {
    const s = makeState({ lastSeen: 0 });
    expect(blitzView(s)).toEqual({ active: false, msLeft: 0, goldFactor: BLITZ_GOLD, speedFactor: BLITZ_SPEED, totalMs: BLITZ_MS });
    s.incidents = { ...s.incidents, blitzUntil: 20_000 };
    expect(blitzView(s, 5_000)).toMatchObject({ active: true, msLeft: 15_000 });
    expect(blitzView(s, 25_000)).toMatchObject({ active: false, msLeft: 0 });
  });
});

describe("rates", () => {
  it("gold per second is the measured rate or the estimate, whichever is higher", () => {
    const s = army(atLeague(1));
    expect(autoGoldRate(s)).toBeGreaterThan(0);
    expect(goldRate(s)).toBe(autoGoldRate(s));
    expect(goldRate({ ...s, income: { ...s.income, rate: 1e9 } })).toBe(1e9);
    expect(goldRate(makeState())).toBe(0);
  });

  it("checkmates per second stop at the gate (gold does not)", () => {
    const s = army(atLeague(1, { mates: 50 }));
    expect(mateRate(s)).toBe(autoMateRate(s));
    expect(mateRate(s)).toBeGreaterThan(0);
    const gate = { ...s, mates: 100 };
    expect(mateRate(gate)).toBe(0);
    expect(goldRate(gate)).toBeGreaterThan(0);
  });
});

describe("counterView", () => {
  it("counts whole checkmates towards the million", () => {
    const v = counterView(atLeague(5, { mates: 32_345.7 }));
    expect(v.mates).toBe(32_345);
    expect(v.target).toBe(MILLION);
    expect(v.fraction).toBeCloseTo(32_345 / MILLION);
  });

  it("caps the bar at 1 in the Hall of Fame and makes no checkmates at the gate", () => {
    expect(counterView(atLeague(8, { mates: 2 * MILLION })).fraction).toBe(1);
    const gate = army(makeState({ mates: 10 }));
    expect(counterView(gate).rate).toBe(0);
    expect(counterView(gate).goldRate).toBeGreaterThan(0);
  });
});

describe("records and the end", () => {
  it("recordsView sums the statistics and the hand's share", () => {
    const s = makeState();
    s.stats = { ...s.stats, handDamage: 30, ghostDamage: 10, armyDamage: 60, handCaptures: 4, armyCaptures: 6, hits: 99 };
    const r = recordsView(s);
    expect(r).toMatchObject({ hits: 99, captures: 10, handCaptures: 4, armyCaptures: 6, handShare: 0.4, armySize: 0, simul: 1, coaches: 0 });
    expect(recordsView(makeState()).handShare).toBe(0);
    expect(r.achievements).toHaveLength(ACHIEVEMENTS.length);
    expect(r.achievementsEarned).toBe(0);
    const earned = recordsView(makeState({ achievements: ["captures-1000"] }));
    expect(earned.achievementsEarned).toBe(1);
    expect(earned.achievements.find((a) => a.id === "captures-1000")?.earned).toBe(true);
  });

  it("the ladder gives each league its checkmate range, beaten and current", () => {
    const ladder = recordsView(atLeague(2)).ladder;
    expect(ladder).toHaveLength(8);
    expect(ladder[0]).toMatchObject({ start: 0, gate: 10, bossId: "pete", beaten: true, current: false });
    expect(ladder[1]).toMatchObject({ start: 10, gate: 100, beaten: true });
    expect(ladder[2]).toMatchObject({ beaten: false, current: true });
    expect(ladder[7]).toMatchObject({ start: 400_000, gate: 1_000_000, bossId: "champion", current: false });
    expect(recordsView(atLeague(8)).ladder.every((l) => l.beaten)).toBe(true);
  });

  it("ending: won only once the million was played", () => {
    expect(ending(makeState())).toMatchObject({ won: false, wonAtMs: null, target: MILLION });
    const won = atLeague(8, { wonAtMs: 3_600_000, mates: MILLION + 0.5 });
    expect(ending(won)).toMatchObject({ won: true, wonAtMs: 3_600_000, mates: MILLION });
  });
});
