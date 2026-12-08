import { describe, expect, it } from "vitest";
import { mulberry32 } from "../puzzles/rng";
import { ARMY_MAX, MAX_COACHES, PIECES, SAVE_VERSION, TUTORIAL_STEPS } from "./constants";
import { rankOf } from "./board";
import { reduce } from "./reducer";
import { armyCountOf, coachCountOf, gateOf } from "./rules";
import { isFactorySave, isLegacySave, isV3Save, sanitizeState } from "./sanitize";
import { serialize } from "./save";
import { createInitialState } from "./state";
import { TREE } from "./tree";
import { atLeague, withLevels } from "./testing";
import type { FactoryState } from "./types";

const NOW = 1_000_000;

/** Every field of the state holds up, and the reducer runs on it. */
function assertValid(s: FactoryState): void {
  expect(s.version).toBe(SAVE_VERSION);
  expect(Number.isInteger(s.league) && s.league >= 0 && s.league <= 8).toBe(true);
  expect(Number.isFinite(s.gold) && s.gold >= 0).toBe(true);
  expect(s.mates).toBeLessThanOrEqual(gateOf(s.league));
  for (const n of TREE) {
    expect(s.upgrades[n.id]).toBeGreaterThanOrEqual(0);
    expect(s.upgrades[n.id]).toBeLessThanOrEqual(n.levels.length);
    if (s.upgrades[n.id] > 0 && !n.mastery) expect(n.levels[s.upgrades[n.id] - 1].league).toBeLessThanOrEqual(s.league);
  }
  // The board: one king, pieces on ranks 3–8 on different squares, guard points in range.
  const black = s.game.black;
  expect(black.filter((b) => b.kind === "king")).toHaveLength(1);
  expect(new Set(black.map((b) => b.square)).size).toBe(black.length);
  for (const b of black) {
    expect(rankOf(b.square)).toBeGreaterThanOrEqual(2);
    expect(b.hp).toBeGreaterThan(0);
    expect(b.hp).toBeLessThanOrEqual(b.maxHp);
  }
  // The army matches the recruit levels, on squares of its own.
  for (const k of PIECES) expect(s.army.filter((w) => w.kind === k)).toHaveLength(Math.min(ARMY_MAX[k], armyCountOf(s, k)));
  expect(new Set(s.army.map((w) => w.square)).size).toBe(s.army.length);
  expect(s.coaches.length).toBe(coachCountOf(s));
  expect(s.coaches.length).toBeLessThanOrEqual(MAX_COACHES);
  // A fight from the save is only kept for the replay to call it off.
  if (s.boss.fight) expect(s.boss.fight.league).toBe(s.league);
  expect(s.incidents.active).toBeNull();
  expect(s.incidents.blitzUntil).toBeLessThanOrEqual(s.lastSeen + 60_000);
  expect(s.toasts).toEqual([]);
  expect(s.flashes).toEqual([]);
  expect(s.offline).toBeNull();
  expect(s.tutorial.step).toBeLessThan(TUTORIAL_STEPS.length);
  expect(Number.isInteger(s.rng) && s.rng >= 0).toBe(true);
  const t = reduce(reduce(s, { type: "offline", now: s.lastSeen + 120_000 }), { type: "tick", now: s.lastSeen + 125_000 });
  expect(Number.isFinite(t.gold)).toBe(true);
  expect(t.boss.fight).toBeNull();
}

describe("sanitizeState", () => {
  it("rejects anything that is not a version 4 save", () => {
    for (const raw of [null, 1, "x", [], {}, { version: 2, lessons: {} }, { version: "4" }, { version: 3 }, { version: 5 }]) {
      expect(sanitizeState(raw, NOW)).toBeNull();
    }
    expect(isFactorySave({ version: 4 })).toBe(true);
    expect(isV3Save({ version: 3 })).toBe(true);
    expect(isV3Save({ version: 4 })).toBe(false);
    expect(isLegacySave({ version: 2, lessons: {} })).toBe(true);
    expect(isLegacySave({ version: 1, lessons: {} })).toBe(true);
    expect(isLegacySave({ version: 3 })).toBe(false);
  });

  it("a minimal save becomes a new game", () => {
    const s = sanitizeState({ version: 4 }, NOW)!;
    assertValid(s);
    expect(s.lastSeen).toBe(NOW);
    expect(s.mates).toBe(0);
    expect(s.game.black.length).toBeGreaterThan(1);
  });

  it("round-trips a real state (the army back home)", () => {
    const s = withLevels(atLeague(4, { gold: 1234.5, lastSeen: 500, achievements: ["captures-1000", "beat-pete"] }), {
      "recruit-pawn": 8,
      "recruit-knight": 2,
      clocks: 3,
      coaches: 2,
    });
    const back = sanitizeState(JSON.parse(serialize(s)), NOW)!;
    assertValid(back);
    expect(back.game).toEqual({ ...s.game, ghostAt: 0 });
    expect(back.upgrades).toEqual(s.upgrades);
    expect(back).toMatchObject({ gold: 1234.5, league: 4, mates: s.mates, lastSeen: 500, rng: s.rng, achievements: ["captures-1000", "beat-pete"] });
    expect(back.army.map((w) => [w.kind, w.square])).toEqual(s.army.map((w) => [w.kind, w.home]));
  });

  it("repairs wrong types, negatives and non-finite numbers", () => {
    const s = sanitizeState(
      {
        version: 4,
        gold: -5,
        mates: NaN,
        league: 1.9,
        upgrades: { clocks: 999, chisel: "2", "recruit-knight": 2, "recruit-queen": 1 },
        stats: { hits: -3, goldEarned: Infinity, handDamage: "x" },
        settings: { volume: 9, muted: "yes" },
        achievements: ["captures-1000", "captures-1000", "nope", 3],
        tutorial: { step: 99, skipped: 1 },
        tempo: { value: 7, lastHandAt: -1 },
        boss: { losses: -4 },
        rng: -1,
        lastSeen: NOW * 2,
      },
      NOW,
    )!;
    assertValid(s);
    expect(s.gold).toBe(0);
    expect(s.league).toBe(1);
    expect(s.mates).toBe(10);
    expect(s.upgrades.chisel).toBe(0);
    expect(s.upgrades["recruit-knight"]).toBe(2);
    expect(s.upgrades["recruit-queen"]).toBe(0); // league 4 levels in league 1
    expect(s.army.filter((w) => w.kind === "knight")).toHaveLength(2);
    expect(s.stats.hits).toBe(0);
    expect(s.stats.goldEarned).toBe(0);
    expect(s.settings.volume).toBe(1);
    expect(s.settings.muted).toBe(false);
    expect(s.achievements).toEqual(["captures-1000"]);
    expect(s.tutorial.step).toBe(TUTORIAL_STEPS.length - 1);
    expect(s.tempo.value).toBe(1);
    expect(s.boss.losses).toBe(0);
    expect(s.lastSeen).toBe(NOW);
    const worn = sanitizeState({ version: 4, mates: 10, boss: { losses: 3.7 } }, NOW)!;
    expect(worn.boss.losses).toBe(3);
  });

  it("a broken position is dealt again; a counter outside the league is clamped", () => {
    const broken = [
      [],
      [{ id: 1, kind: "pawn", square: 50, hp: 1, maxHp: 1 }],
      [
        { id: 1, kind: "king", square: 60, hp: 1, maxHp: 1 },
        { id: 2, kind: "king", square: 61, hp: 1, maxHp: 1 },
      ],
      [
        { id: 1, kind: "king", square: 60, hp: 1, maxHp: 1 },
        { id: 2, kind: "pawn", square: 60, hp: 1, maxHp: 1 },
      ],
      [{ id: 1, kind: "king", square: 3, hp: 1, maxHp: 1 }],
      [{ id: 1, kind: "king", square: 60, hp: 5, maxHp: 1 }],
      [{ id: 1, kind: "king", square: 60, hp: 0, maxHp: 1 }],
      [{ id: 1, kind: "dragon", square: 60, hp: 1, maxHp: 1 }],
    ];
    for (const black of broken) {
      const s = sanitizeState({ version: 4, league: 2, mates: 50_000, game: { gameNo: 7, phase: "play", black } }, NOW)!;
      assertValid(s);
      expect(s.mates).toBe(1_000);
      expect(s.game.gameNo).toBe(7);
    }
    expect(sanitizeState({ version: 4, league: 3, mates: 3 }, NOW)!.mates).toBe(1_000);
    expect(sanitizeState({ version: 4, league: 9 }, NOW)!.league).toBe(8);
  });

  it("an open fight is set up only to be called off; an incident ends; Blitz keeps at most its length", () => {
    const f = reduce(atLeague(1, { mates: 100 }), { type: "challengeBoss", now: 0 });
    const s = sanitizeState(
      { ...JSON.parse(serialize(f)), incidents: { nextAt: 5, active: { kind: "blunder", square: 30, startedAt: 0, endsAt: 4_000 }, blitzUntil: 1e12 } },
      NOW,
    )!;
    expect(s.boss.fight).toMatchObject({ league: 1 });
    expect(s.incidents.active).toBeNull();
    expect(s.incidents.blitzUntil).toBeLessThanOrEqual(s.lastSeen + 30_000);
    assertValid(s);
    // A fight of another league is dropped.
    const other = sanitizeState({ ...JSON.parse(serialize(f)), league: 2, mates: 100 }, NOW)!;
    expect(other.boss.fight).toBeNull();
  });

  it("coaches only from league 3, never more than the node gives", () => {
    const coaches = Array.from({ length: 12 }, () => ({ progress: 5, wins: -3 }));
    const early = sanitizeState({ version: 4, league: 2, mates: 100, coaches, upgrades: { coaches: 7 } }, NOW)!;
    expect(early.coaches).toEqual([]);
    const late = sanitizeState({ version: 4, league: 5, mates: 25_000, coaches, upgrades: { coaches: 3 } }, NOW)!;
    assertValid(late);
    expect(late.coaches).toHaveLength(3);
    for (const c of late.coaches) {
      expect(c.progress).toBeLessThan(1);
      expect(c.wins).toBe(0);
    }
  });

  it("fuzz: any junk with version 4 becomes a valid, playable state", () => {
    const rand = mulberry32(99);
    const junk = (depth: number): unknown => {
      const r = rand();
      if (depth > 2 || r < 0.2) return [NaN, -1, 1e308, "x", null, true, 3.5, 60, 1e15][Math.floor(rand() * 9)];
      if (r < 0.4) return Array.from({ length: Math.floor(rand() * 4) }, () => junk(depth + 1));
      const keys = ["gold", "mates", "league", "upgrades", "game", "black", "army", "coaches", "boss", "fight", "incidents", "stats", "season", "kind", "square", "hp", "maxHp", "id", "chisel", "queue", "coaches", "tempo", "income", "tutorial", "phase"];
      const o: Record<string, unknown> = {};
      for (let i = 0; i < 6; i++) o[keys[Math.floor(rand() * keys.length)]] = junk(depth + 1);
      return o;
    };
    for (let i = 0; i < 150; i++) {
      const raw = { ...(junk(0) as object), version: 4 };
      const s = sanitizeState(raw, NOW);
      expect(s).not.toBeNull();
      assertValid(s!);
    }
  });

  it("keeps a fresh state as it is (the army aside)", () => {
    const s = createInitialState(500, 3);
    const back = sanitizeState(JSON.parse(serialize(s)), NOW)!;
    expect(back.game).toEqual({ ...s.game, ghostAt: 0 });
    expect(back.rng).toBe(s.rng);
    expect(back.upgrades).toEqual(s.upgrades);
    expect(back.introDone).toBe(false);
    // A save without the field counts as having seen the intro.
    expect(sanitizeState({ version: 4 }, NOW)!.introDone).toBe(true);
  });
});
