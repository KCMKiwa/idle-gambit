// Version 3.1 mechanics in the reducer (SPEC §14.4, §14.5): Brilliant and Immortal checkmates,
// Perfect Cut, the Apprentice, Tempo, Sponsors, the King branch in boss fights, seasons, Trophies.
import { describe, expect, it } from "vitest";
import { BOSSES, CHECK_BLOCK_MS, CHECK_MISS_FUSE_MS, IMMORTAL_POWER, LEAGUES, PRIZE, TEMPO_GAIN } from "./constants";
import { canStartSeason, nextSeasonMultiplier, reduce } from "./reducer";
import { bossRecipeOf, brilliantChance, luckExpectation, prizeOf, seasonMultiplier, sponsorRate, strikeCostOf, tempoGoldMult, tempoValueAt } from "./rules";
import { createInitialState } from "./state";
import { atLeague, makeState, stockOf } from "./testing";
import { nodeById, type NodeId } from "./tree";
import { levelOf } from "./treeRules";
import type { FactoryState } from "./types";

const withLevels = (s: FactoryState, levels: Partial<Record<NodeId, number>>): FactoryState => ({ ...s, upgrades: { ...s.upgrades, ...levels } });
const lots = stockOf({ pawn: 1e9, knight: 1e9, bishop: 1e9, rook: 1e9, queen: 1e9 });

/** Plays `n` single attacks on board 0 (each started by hand and finished by a tick). */
function attacks(s: FactoryState, n: number, from = 0): FactoryState {
  let t = from;
  for (let i = 0; i < n; i++) {
    s = reduce(s, { type: "attack", board: 0, now: t });
    t += 5_000;
    s = reduce(s, { type: "tick", now: t });
  }
  return s;
}

describe("Brilliant and Immortal checkmates", () => {
  const lucky = withLevels(atLeague(7, { stock: lots }), { fork: 5, doubleCheck: 3, swindle: 2, morphy: 3, immortalGame: 5, evergreen: 3 });

  it("no luck before the first Fork level", () => {
    expect(brilliantChance(makeState())).toBe(0);
    expect(luckExpectation(makeState())).toBe(1);
    const s = attacks(atLeague(7, { stock: lots }), 50);
    expect(s.stats.brilliants).toBe(0);
    expect(s.mates).toBe(LEAGUES[7].start + 50);
  });

  it("a live roll per finished attack: Brilliants multiply checkmates and gold, a share of them is Immortal", () => {
    const chance = brilliantChance(lucky);
    expect(chance).toBeGreaterThan(0.1);
    const s = attacks(lucky, 600);
    expect(s.stats.brilliants).toBeGreaterThan(600 * chance * 0.5);
    expect(s.stats.brilliants).toBeLessThan(600 * chance * 1.6);
    expect(s.stats.immortals).toBeGreaterThanOrEqual(1);
    const extra = s.mates - LEAGUES[7].start - 600;
    expect(extra).toBeGreaterThan(0);
    const flashes = s.flashes.filter((f) => f.kind === "brilliant" || f.kind === "immortal");
    expect(flashes.length).toBeGreaterThan(0);
    for (const f of flashes) {
      if (f.kind === "immortal") expect(f.mates).toBe(IMMORTAL_POWER);
      if (f.kind === "brilliant") expect(f.mates).toBe(2);
    }
    // Flash ids keep rising; only the newest few are kept.
    const ids = s.flashes.map((f) => f.id);
    expect([...ids].sort((a, b) => a - b)).toEqual(ids);
    expect(s.nextFlashId).toBeGreaterThan(ids[ids.length - 1]);
  });

  it("the gate still caps the counter, the gold is paid in full", () => {
    let s = withLevels(makeState({ mates: 9, stock: lots }), { fork: 1 });
    for (let i = 0; i < 40 && s.mates < 10; i++) s = attacks(s, 1, i * 10_000);
    expect(s.mates).toBe(10);
    expect(attacks(s, 3, 1e6).mates).toBe(10);
  });

  it("offline and coached boards use the expected value", () => {
    const ev = luckExpectation(lucky);
    expect(ev).toBeGreaterThan(1);
    const coached: FactoryState = { ...lucky, boards: lucky.boards.map((b) => ({ ...b, coach: true })), lastSeen: 0 };
    const back = reduce(coached, { type: "offline", now: 3_600_000 });
    expect(back.stats.brilliants).toBe(0);
    const scored = back.mates - coached.mates;
    expect(scored).toBeGreaterThan(0);
    expect(back.stats.attacks - coached.stats.attacks).toBeGreaterThan(0);
  });
});

describe("Perfect Cut and the Apprentice", () => {
  it("a piece finished by hand can come out as two", () => {
    let s = withLevels(makeState(), { doubledPawns: 5 });
    for (let i = 0; i < 200; i++) s = reduce(s, { type: "carve", now: i * 100 });
    expect(s.stats.perfectCuts).toBeGreaterThan(5);
    expect(s.stock.pawn).toBe(200 + s.stats.perfectCuts);
    expect(s.flashes.some((f) => f.kind === "perfectCut" && f.pieces === 2 && f.base === 1)).toBe(true);
  });

  it("the Apprentice carves the bench's piece on his own and obeys Zugzwang", () => {
    const s = withLevels(atLeague(2), { second: 4 });
    const after = reduce({ ...s, bench: { piece: "knight", strokes: 0 } }, { type: "tick", now: 3_000 });
    expect(after.stock.knight).toBe(1);
    const frozen: FactoryState = {
      ...s,
      bench: { piece: "knight", strokes: 0 },
      incidents: { ...s.incidents, active: { kind: "zugzwang", piece: "knight", boss: "bianca", startedAt: 0, endsAt: 60_000, clicksLeft: 5 } },
    };
    expect(reduce(frozen, { type: "tick", now: 3_000 }).stock.knight).toBe(0);
  });
});

describe("Tempo", () => {
  const tempo = withLevels(atLeague(7, { stock: lots }), { tempo: 1 });

  it("hand actions fill the meter; it cools after 3 s; full Tempo pays up to the cap", () => {
    let s = reduce(tempo, { type: "carve", now: 1_000 });
    expect(tempoValueAt(s, 1_000)).toBeCloseTo(TEMPO_GAIN.carve);
    s = reduce(s, { type: "attack", board: 0, now: 1_000 });
    expect(tempoValueAt(s, 1_000)).toBeCloseTo(TEMPO_GAIN.carve + TEMPO_GAIN.attack);
    expect(tempoValueAt(s, 3_900)).toBeCloseTo(TEMPO_GAIN.carve + TEMPO_GAIN.attack);
    expect(tempoValueAt(s, 30_000)).toBe(0);
    // Full meter, last hand action at 2 s: no cooling before the attack ends at 4 s.
    const full: FactoryState = { ...tempo, tempo: { value: 1, lastHandAt: 2_000 } };
    const paid = reduce(reduce(full, { type: "attack", board: 0, now: 0 }), { type: "tick", now: 4_000 });
    const before = reduce(reduce(tempo, { type: "attack", board: 0, now: 0 }), { type: "tick", now: 4_000 });
    expect(paid.mates).toBe(LEAGUES[7].start + 1);
    // The attack started by hand fed the meter of the empty one a little.
    expect(paid.gold / prizeOf(paid)).toBeCloseTo(tempoGoldMult(full, 1));
    expect(tempoGoldMult(full, 1)).toBe(1.5);
    expect(before.gold).toBeLessThan(paid.gold);
  });

  it("does nothing before the Tempo node and is empty after time away", () => {
    expect(reduce(atLeague(7), { type: "carve", now: 0 }).tempo.value).toBe(0);
    const hot: FactoryState = { ...tempo, tempo: { value: 1, lastHandAt: 0 }, lastSeen: 0 };
    expect(reduce(hot, { type: "offline", now: 60_000 }).tempo.value).toBe(0);
  });

  it("counts reaching 100 % once per fill", () => {
    let s = tempo;
    for (let i = 0; i < 60; i++) s = reduce(s, { type: "carve", now: 1_000 });
    expect(s.stats.tempoFull).toBe(1);
    expect(s.achievements).toContain("tempo-full");
  });
});

describe("Sponsors", () => {
  it("pay a share of the prize per board every second, at the gate too", () => {
    const s = withLevels(atLeague(1, { mates: LEAGUES[1].gate }), { sponsors: 1 });
    const rate = sponsorRate(s);
    expect(rate).toBeCloseTo(nodeById("sponsors").effect!.values[0] * prizeOf(s) * s.boards.length);
    const after = reduce(s, { type: "tick", now: 10_000 });
    expect(after.gold).toBeCloseTo(rate * 10);
  });
});

describe("the King branch in boss fights", () => {
  it("cheaper strikes, a longer fuse and block window, less burn per missed CHECK!", () => {
    const s = withLevels(makeState({ mates: 10, stock: stockOf({ pawn: 1e6 }) }), { gambit: 1, prophylaxis: 1, fortress: 1, luft: 1 });
    expect(strikeCostOf(s, 0).pawn).toBeCloseTo(bossRecipeOf(0).pawn * (1 - nodeById("gambit").effect!.values[0]));
    const f = reduce(s, { type: "bossStart", now: 0 }).boss.fight!;
    expect(f.fuseMs).toBe(BOSSES[0].fuseMs + nodeById("fortress").effect!.values[0]);
    expect(f.blockMs).toBe(CHECK_BLOCK_MS + nodeById("prophylaxis").effect!.values[0]);
    expect(f.missBurnMs).toBe(CHECK_MISS_FUSE_MS - nodeById("luft").effect!.values[0]);
    const struck = reduce(reduce(s, { type: "bossStart", now: 0 }), { type: "bossStrike", now: 10 });
    expect(1e6 - struck.stock.pawn).toBeCloseTo(strikeCostOf(s, 0).pawn);
  });

  it("Castling blocks the first CHECK! for the player", () => {
    const s = withLevels(atLeague(2, { mates: LEAGUES[2].gate, stock: lots }), { gambit: 1, prophylaxis: 1, castling: 1 });
    let d = reduce(s, { type: "bossStart", now: 0 });
    expect(d.boss.fight!.castles).toBe(1);
    const firstCheck = d.boss.fight!.checks[0];
    d = reduce(d, { type: "tick", now: firstCheck + 10 });
    expect(d.boss.fight!.castles).toBe(0);
    expect(d.boss.fight!.check).toBeNull();
    expect(d.boss.fight!.blocked).toBe(1);
    expect(d.flashes.some((f) => f.kind === "castled")).toBe(true);
    const second = d.boss.fight!.checks[0];
    d = reduce(d, { type: "tick", now: second + 10 });
    expect(d.boss.fight!.check).not.toBeNull();
  });
});

describe("seasons and Trophies", () => {
  const champion = withLevels(atLeague(8, { gold: 1e12, trophies: 20, wonAtMs: 9_000, stats: { ...makeState().stats, timePlayedMs: 9_000 } }), {
    chisel: 3,
    divineRight: 2,
    coronation: 1,
    royalTreasury: 2,
  });
  const done: FactoryState = { ...champion, season: { number: 1, startedAtMs: 0, records: [{ season: 1, timeMs: 9_000 }] }, achievements: ["first-pawn", "one-million"] };

  it("starts only in the Hall of Fame", () => {
    expect(canStartSeason(makeState())).toBe(false);
    expect(reduce(makeState(), { type: "startSeason", now: 1 })).toEqual(makeState());
    expect(canStartSeason(done)).toBe(true);
  });

  it("resets the board and the gold nodes, keeps Trophies, Mastery, achievements and records", () => {
    const next = reduce(done, { type: "startSeason", now: 20_000 });
    expect(next.season).toEqual({ number: 2, startedAtMs: 9_000, records: [{ season: 1, timeMs: 9_000 }] });
    expect(next).toMatchObject({ league: 0, mates: 0, wonAtMs: null, introDone: true });
    // The Trophies stay; the achievements the new season brings at once pay one each.
    expect(next.achievements).toEqual(expect.arrayContaining(["first-pawn", "one-million", "season-2", "first-mastery"]));
    expect(next.trophies).toBe(20 + next.achievements.length - 2);
    expect(next.boards).toHaveLength(1);
    expect(levelOf(next, "chisel")).toBe(0);
    expect(levelOf(next, "divineRight")).toBe(2);
    expect(levelOf(next, "coronation")).toBe(1);
    expect(next.gold).toBe(nodeById("royalTreasury").effect!.values[1]);
    expect(next.stats.timePlayedMs).toBe(9_000);
    // Season 2: workshops and prize × (1 + 0.5 + Coronation).
    const bonus = 0.5 + nodeById("coronation").effect!.values[0];
    expect(seasonMultiplier(next)).toBeCloseTo(1 + bonus);
    expect(nextSeasonMultiplier(done)).toBeCloseTo(1 + bonus);
    expect(prizeOf(next)).toBeCloseTo(PRIZE[0] * (1 + bonus));
    expect(next.toasts.some((t) => t.text === "Season 2 begins")).toBe(true);
  });

  it("the million of a season records its time and pays five Trophies", () => {
    const s: FactoryState = {
      ...atLeague(7, { mates: 999_999, stock: lots, trophies: 0, stats: { ...makeState().stats, timePlayedMs: 50_000 } }),
      season: { number: 2, startedAtMs: 20_000, records: [{ season: 1, timeMs: 60_000 }] },
    };
    let d = reduce(s, { type: "bossStart", now: 0 });
    const fight = d.boss.fight!;
    d = { ...d, boss: { ...d.boss, fight: { ...fight, phase: "finalMove", hitsLeft: 1, checks: [], check: null } } };
    d = reduce(d, { type: "finalMove", correct: true, now: 100 });
    expect(d.league).toBe(8);
    expect(d.season.records).toEqual([
      { season: 1, timeMs: 60_000 },
      { season: 2, timeMs: d.stats.timePlayedMs - 20_000 },
    ]);
    // Five for the season, one for each new achievement.
    expect(d.trophies).toBe(5 + d.achievements.length);
    expect(d.achievements).toContain("title-defended");
  });

  it("introDone: false in a new game, set once", () => {
    const s = createInitialState(0, 1);
    expect(s.introDone).toBe(false);
    const seen = reduce(s, { type: "introDone" });
    expect(seen.introDone).toBe(true);
    expect(reduce(seen, { type: "introDone" })).toBe(seen);
  });
});
