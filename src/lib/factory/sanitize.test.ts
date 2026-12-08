import { describe, expect, it } from "vitest";
import { mulberry32 } from "../puzzles/rng";
import { MAX_BOARDS, PIECES, TOOL_THRESHOLDS, TUTORIAL_STEPS, UPGRADE_IDS } from "./constants";
import { reduce } from "./reducer";
import { boardCap, gateOf, upgradeLevels } from "./rules";
import { isFactorySave, isLegacySave, sanitizeState } from "./sanitize";
import { serialize } from "./save";
import { createInitialState } from "./state";
import { atLeague } from "./testing";
import type { FactoryState } from "./types";

const NOW = 1_000_000;

/** Every number in the state is finite and not negative (timestamps aside). */
function assertValid(s: FactoryState): void {
  expect(s.version).toBe(3);
  expect(Number.isInteger(s.league) && s.league >= 0 && s.league <= 8).toBe(true);
  expect(Number.isFinite(s.gold) && s.gold >= 0).toBe(true);
  expect(s.mates).toBeLessThanOrEqual(gateOf(s.league));
  expect(s.boards.length).toBeGreaterThanOrEqual(1);
  expect(s.boards.length).toBeLessThanOrEqual(Math.min(MAX_BOARDS, boardCap(s.league)));
  for (const p of PIECES) {
    expect(Number.isFinite(s.stock[p]) && s.stock[p] >= 0).toBe(true);
    expect(Number.isInteger(s.workshops[p]) && s.workshops[p] >= 0).toBe(true);
  }
  for (const id of UPGRADE_IDS) {
    expect(s.upgrades[id]).toBeGreaterThanOrEqual(0);
    expect(s.upgrades[id]).toBeLessThanOrEqual(upgradeLevels(id).length);
  }
  let inFlight = 0;
  for (const b of s.boards) {
    expect(b.queue).toBeGreaterThanOrEqual(0);
    if (b.benched) expect(b.coach).toBe(true);
    if (b.coach) expect(s.league).toBeGreaterThanOrEqual(3);
    if (b.attack) inFlight += b.attack.mates;
  }
  expect(s.mates + inFlight).toBeLessThanOrEqual(gateOf(s.league));
  // A fight from the save is only kept for the replay to call it off (its league, its strikes).
  if (s.boss.fight) {
    expect(s.boss.fight.league).toBe(s.league);
    expect(s.boss.fight.strikes).toBeGreaterThanOrEqual(0);
  }
  expect(s.incidents.active).toBeNull();
  expect(s.incidents.blitzUntil).toBeLessThanOrEqual(s.lastSeen + 30_000);
  expect(s.toasts).toEqual([]);
  expect(s.offline).toBeNull();
  expect(s.tutorial.step).toBeLessThan(TUTORIAL_STEPS.length);
  expect(Number.isInteger(s.rng) && s.rng >= 0).toBe(true);
  // And the reducer runs on it.
  const t = reduce(s, { type: "tick", now: s.lastSeen + 1000 });
  expect(Number.isFinite(t.gold)).toBe(true);
}

describe("sanitizeState", () => {
  it("rejects anything that is not a version 3 save", () => {
    for (const raw of [null, 1, "x", [], {}, { version: 2, lessons: {} }, { version: "3" }, { version: 4 }]) {
      expect(sanitizeState(raw, NOW)).toBeNull();
    }
    expect(isFactorySave({ version: 3 })).toBe(true);
    expect(isLegacySave({ version: 2, lessons: {} })).toBe(true);
    expect(isLegacySave({ version: 1, lessons: {} })).toBe(true);
    expect(isLegacySave({ version: 3 })).toBe(false);
  });

  it("a minimal save becomes a new game", () => {
    const s = sanitizeState({ version: 3 }, NOW)!;
    assertValid(s);
    expect(s.lastSeen).toBe(NOW);
    expect(s.boards).toHaveLength(1);
  });

  it("round-trips a real state", () => {
    let s = atLeague(4, { gold: 1234.5, workshops: { pawn: 30, knight: 12, bishop: 10, rook: 5, queen: 2 }, lastSeen: 500 });
    s = { ...s, upgrades: { ...s.upgrades, "tools-pawn": 2, clocks: 3 }, achievements: ["first-pawn", "beat-pete"] };
    const back = sanitizeState(JSON.parse(JSON.stringify(s)), NOW)!;
    expect(back).toEqual(s);
  });

  it("repairs wrong types, negatives and non-finite numbers", () => {
    const s = sanitizeState(
      {
        version: 3,
        gold: -5,
        stock: { pawn: Infinity, knight: "9", queen: 50 },
        workshops: { pawn: 3.7, knight: -1 },
        mates: NaN,
        league: 1.9,
        upgrades: { clocks: 999, chisel: "2", "tools-pawn": 3 },
        stats: { clicks: -3, made: { pawn: "x" } },
        settings: { volume: 9, muted: "yes" },
        achievements: ["first-pawn", "first-pawn", "nope", 3],
        tutorial: { step: 99, skipped: 1 },
        rng: -1,
        lastSeen: NOW * 2,
      },
      NOW,
    )!;
    assertValid(s);
    expect(s.gold).toBe(0);
    expect(s.league).toBe(1);
    expect(s.mates).toBe(10);
    expect(s.stock.pawn).toBe(0);
    expect(s.stock.queen).toBe(0); // locked in league 1
    expect(s.workshops.pawn).toBe(3);
    expect(s.upgrades["tools-pawn"]).toBe(0); // 3 carvers are below the first tier
    expect(s.upgrades.clocks).toBeLessThanOrEqual(upgradeLevels("clocks").filter((l) => l.league <= 1).length);
    expect(s.settings.volume).toBe(1);
    expect(s.settings.muted).toBe(false);
    expect(s.achievements).toEqual(["first-pawn"]);
    expect(s.tutorial.step).toBe(TUTORIAL_STEPS.length - 1);
    expect(s.lastSeen).toBe(NOW);
  });

  it("fixes impossible league combinations: too many boards, coaches too early, counter outside the league", () => {
    const boards = Array.from({ length: 12 }, () => ({ attack: null, queue: 1, coach: true, benched: true }));
    const s = sanitizeState({ version: 3, league: 2, mates: 50_000, boards, foreman: true, workshops: { rook: 5, pawn: 200 }, upgrades: { "tools-pawn": 6 } }, NOW)!;
    assertValid(s);
    expect(s.boards).toHaveLength(3);
    expect(s.boards.every((b) => !b.coach && !b.benched)).toBe(true);
    expect(s.mates).toBe(1_000);
    expect(s.foreman).toBe(false);
    expect(s.workshops.rook).toBe(0);
    expect(s.upgrades["tools-pawn"]).toBe(TOOL_THRESHOLDS.length);
    const low = sanitizeState({ version: 3, league: 5, mates: 3 }, NOW)!;
    expect(low.mates).toBe(25_000);
    const end = sanitizeState({ version: 3, league: 8, mates: 5 }, NOW)!;
    expect(end.mates).toBe(1_000_000);
    expect(end.wonAtMs).toBe(0);
    expect(sanitizeState({ version: 3, league: 7, mates: 1_000_000 }, NOW)!.mates).toBe(999_999);
  });

  it("ends an incident; keeps a fight (league, strikes) and Blitz for the replay; drops attacks past the gate", () => {
    const s = sanitizeState(
      {
        version: 3,
        league: 0,
        mates: 9,
        boss: { fight: { league: 0, hitsLeft: 2 }, cooldownUntil: NOW * 10 },
        incidents: { nextAt: 5, active: { kind: "goldenKnight", startedAt: 0, endsAt: 9e15 }, blitzUntil: 9e15 },
        boards: [{ attack: { endsAt: NOW + 1e9, durationMs: 4000, mates: 5 }, queue: 0 }],
      },
      NOW,
    )!;
    assertValid(s);
    expect(s.boss.cooldownUntil).toBeLessThanOrEqual(NOW + 20_000);
    expect(s.boss.fight).toMatchObject({ league: 0, strikes: 0, phase: "fight" });
    expect(s.incidents).toEqual({ nextAt: 5, active: null, blitzUntil: NOW + 30_000 });
    // A fight of another league than the save's is dropped.
    expect(sanitizeState({ version: 3, league: 1, mates: 100, boss: { fight: { league: 0 } } }, NOW)!.boss.fight).toBeNull();
    expect(s.boards[0].attack).toBeNull();
    const ok = sanitizeState({ version: 3, boards: [{ attack: { endsAt: NOW + 1e9, durationMs: 4000, mates: 1 } }] }, NOW)!;
    expect(ok.boards[0].attack).toEqual({ endsAt: NOW + 4000, durationMs: 4000, mates: 1 });
  });

  it("fuzz: any junk with version 3 becomes a valid, playable state", () => {
    const rng = mulberry32(99);
    const junk = (depth: number): unknown => {
      const r = rng();
      if (depth > 2 || r < 0.15) return [null, -1, 0, 1e308, -Infinity, NaN, "x", true, 3.5, 1e12][Math.floor(rng() * 10)];
      if (r < 0.3) return Array.from({ length: Math.floor(rng() * 12) }, () => junk(depth + 1));
      const keys = ["attack", "queue", "coach", "benched", "pawn", "knight", "queen", "endsAt", "durationMs", "mates", "piece", "strokes", "fight", "active", "made"];
      const o: Record<string, unknown> = {};
      for (const k of keys) if (rng() < 0.4) o[k] = junk(depth + 1);
      return o;
    };
    const fields = ["gold", "stock", "bench", "workshops", "mates", "league", "boards", "upgrades", "foreman", "boss", "incidents", "stats", "achievements", "tutorial", "settings", "wonAtMs", "lastSeen", "rng"];
    for (let i = 0; i < 300; i++) {
      const raw: Record<string, unknown> = { version: 3 };
      for (const f of fields) if (rng() < 0.7) raw[f] = f === "league" ? Math.floor(rng() * 12) - 2 : junk(0);
      const s = sanitizeState(raw, NOW);
      expect(s).not.toBeNull();
      assertValid(s!);
    }
  });

  it("loads a 3.0.0 save: new fields at their defaults, upgrade levels kept (clamped), Trophies for its achievements", () => {
    // A save as version 3.0.0 wrote it: the twelve upgrades only, no Trophies, Tempo, seasons,
    // intro, flashes; stats and boss fights without the 3.1 fields.
    const v30: Record<string, unknown> = JSON.parse(JSON.stringify(atLeague(3, { gold: 5_000, workshops: { pawn: 30, knight: 12, bishop: 10, rook: 0, queen: 0 } })));
    for (const key of ["trophies", "tempo", "season", "introDone", "hints", "flashes", "nextFlashId"]) delete v30[key];
    v30.upgrades = { chisel: 3, "tools-pawn": 2, "tools-knight": 9, tables: 3, clocks: 4, queue: 1, prize: 6, coachTraining: 1, nightShift: 0, "tools-bishop": 0, "tools-rook": 0, "tools-queen": 0 };
    const stats = v30.stats as Record<string, unknown>;
    for (const key of ["brilliants", "immortals", "perfectCuts", "tempoFull"]) delete stats[key];
    v30.achievements = ["first-pawn", "first-checkmate", "beat-pete", "beat-knightley", "beat-bianca"];
    const s = sanitizeState(v30, NOW)!;
    assertValid(s);
    expect(s.upgrades).toMatchObject({ chisel: 3, "tools-pawn": 2, tables: 3, clocks: 4, queue: 1, prize: 6, coachTraining: 1 });
    // Tools need their workshops: 12 Knight Stables pay for one level only.
    expect(s.upgrades["tools-knight"]).toBe(1);
    expect(s.upgrades.fork).toBe(0);
    expect(s.trophies).toBe(5);
    expect(s.introDone).toBe(true);
    expect(s.season).toEqual({ number: 1, startedAtMs: 0, records: [] });
    expect(s.tempo.value).toBe(0);
    expect(s.flashes).toEqual([]);
    expect(s.stats).toMatchObject({ brilliants: 0, immortals: 0, perfectCuts: 0, tempoFull: 0 });
    // No hints field: the ones its progress passed count as shown (the tree hint, the Trophy tip).
    expect(s.hints).toEqual(["tree", "trophies"]);
    // A level the league does not allow yet is dropped (More Tables 5 needs the National Open).
    const early = sanitizeState({ ...v30, upgrades: { tables: 5 } }, NOW)!;
    expect(early.upgrades.tables).toBeLessThan(5);
  });

  it("keeps the 3.1 fields of a 3.1 save", () => {
    let s = atLeague(8, { trophies: 17, introDone: true, nextFlashId: 40, wonAtMs: 9_000, lastSeen: 500, hints: ["tempo"] });
    s = { ...s, stats: { ...s.stats, timePlayedMs: 10_000 } };
    s = {
      ...s,
      upgrades: { ...s.upgrades, divineRight: 2, fork: 3 },
      tempo: { value: 0.5, lastHandAt: 400 },
      season: { number: 3, startedAtMs: 100, records: [{ season: 1, timeMs: 9_000 }, { season: 2, timeMs: 7_000 }] },
    };
    const back = sanitizeState(JSON.parse(serialize(s)), NOW)!;
    expect(back).toMatchObject({ trophies: 17, introDone: true, nextFlashId: 40, season: s.season, tempo: s.tempo, hints: ["tempo"] });
    // Unknown and repeated hint ids are dropped.
    expect(sanitizeState({ ...JSON.parse(serialize(s)), hints: ["hold", "nope", "hold", 3] }, NOW)!.hints).toEqual(["hold"]);
    expect(back.upgrades).toMatchObject({ divineRight: 2, fork: 3 });
  });

  it("keeps a fresh state as it is", () => {
    const s = createInitialState(NOW, 5);
    expect(sanitizeState(JSON.parse(JSON.stringify(s)), NOW)).toEqual(s);
  });
});
