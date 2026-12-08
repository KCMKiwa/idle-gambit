import { describe, expect, it } from "vitest";
import {
  BOSS_COOLDOWN_MS,
  BOSS_WEAR_MIN,
  BOSS_WEAR_PER_LOSS,
  BOSSES,
  BOSS_NAME,
  CHECK_MS,
  CHECK_WINDOW,
  HALL_OF_FAME,
  INCIDENT_AFTER_FIGHT_MS,
  MISS_BURN_MS,
  OFFLINE_CAP_MS,
  PRIZE,
  SEASON_BONUS,
  SEASON_TROPHIES,
  TEMPO_GAIN,
  TUTORIAL_STEPS,
  squareOf,
} from "./constants";
import { bossPosition, valueOf } from "./board";
import { canStartBoss, canStartSeason, nextSeasonMultiplier, reduce } from "./reducer";
import { armyDpsOf, gateRoom, hpScaleOf, prizeOf, simulOf } from "./rules";
import { sanitizeState } from "./sanitize";
import { serialize } from "./save";
import { cloneState, createInitialState } from "./state";
import { nodeById } from "./tree";
import { levelOf } from "./treeRules";
import { atLeague, deepFreeze, makeState, run, tickTo, withBlack, withLevels } from "./testing";
import type { FactoryAction, FactoryState } from "./types";

const sq = squareOf;
const challenge = (s: FactoryState, now = s.lastSeen) => reduce(s, { type: "challengeBoss", now });
/** The fight's position replaced by these pieces (hp each). */
function fightBlack(s: FactoryState, pieces: [Parameters<typeof withBlack>[1][number][0], string, number][]): FactoryState {
  return withBlack(
    s,
    pieces.map(([k, square, hp]) => [k, sq(square), hp] as const),
  );
}

describe("invalid actions return the same state object", () => {
  const s = deepFreeze(makeState());
  const invalid: FactoryAction[] = [
    { type: "hit", square: 64, now: 0 },
    { type: "hit", square: -1, now: 0 },
    { type: "hit", square: 1.5, now: 0 },
    { type: "hit", square: sq("e4"), now: 0 },
    { type: "parry", now: 0 },
    { type: "challengeBoss", now: 0 },
    { type: "buyNode", id: "tables", amount: 1 },
    { type: "buyNode", id: "nope" as never, amount: 1 },
    { type: "brilliancyOpen", now: 0 },
    { type: "brilliancyResult", solved: true, now: 0 },
    { type: "offline", now: 0 },
    { type: "dismissOffline" },
    { type: "dismissToast", id: 99 },
    { type: "ceremonyDone" },
    { type: "tutorialSkip" },
    { type: "introDone" },
    { type: "startSeason", now: 0 },
    { type: "tick", now: 0 },
    { type: "tick", now: NaN },
    { type: "setSetting", key: "muted", value: false },
    { type: "setSetting", key: "volume", value: NaN },
    { type: "nonsense" } as unknown as FactoryAction,
  ];
  it.each(invalid.map((a) => [a.type, a] as const))("%s", (_, action) => {
    expect(reduce(s, action)).toBe(s);
  });
});

describe("boss fights (SPEC §15.6)", () => {
  const gate = () => makeState({ mates: 10 });

  it("CHALLENGE only at the gate, never during a fight or the cooldown", () => {
    expect(canStartBoss(makeState({ mates: 9 }))).toBe(false);
    expect(canStartBoss(gate())).toBe(true);
    const f = challenge(gate());
    expect(f.boss.fight).not.toBeNull();
    expect(canStartBoss(f)).toBe(false);
    expect(challenge(f)).toBe(f);
    expect(canStartBoss({ ...gate(), boss: { ...gate().boss, cooldownUntil: 5_000 } }, 4_999)).toBe(false);
    expect(canStartBoss(atLeague(HALL_OF_FAME))).toBe(false);
  });

  it("the boss's army stands on the board with guard × his factor; the clock runs", () => {
    const f = challenge(gate());
    const fight = f.boss.fight!;
    expect(fight).toMatchObject({ league: 0, startedAt: 0, totalMs: BOSSES[0].clockMs, endsAt: BOSSES[0].clockMs, checksTotal: 2 });
    expect(f.game.black).toHaveLength(bossPosition(0).length);
    const king = f.game.black.find((b) => b.kind === "king")!;
    expect(king.maxHp).toBeCloseTo(2 * hpScaleOf(0, 1) * BOSSES[0].factor);
    expect(valueOf(f.game.black)).toBe(valueOf(bossPosition(0)));
    for (const t of fight.checks) {
      expect(t).toBeGreaterThanOrEqual(BOSSES[0].clockMs * CHECK_WINDOW[0]);
      expect(t).toBeLessThanOrEqual(BOSSES[0].clockMs * CHECK_WINDOW[1]);
    }
    expect(f.flashes.at(-1)).toMatchObject({ kind: "newGame", boss: true });
  });

  it("CHECK!: hitting the checking piece before the ring closes parries it with a Brilliant hit", () => {
    const f = challenge(gate());
    const at = f.boss.fight!.checks[0];
    const c = reduce(f, { type: "tick", now: at });
    const check = c.boss.fight!.check!;
    expect(check).toMatchObject({ startedAt: at, deadline: at + CHECK_MS });
    const p = c.game.black.find((b) => b.id === check.pieceId)!;
    const t = reduce(c, { type: "hit", square: p.square, now: at + 500 });
    expect(t.boss.fight!.check).toBeNull();
    expect(t.boss.fight!.parried).toBe(1);
    expect(t.stats.checksBlocked).toBe(1);
    expect(t.stats.brilliants).toBe(1);
    expect(t.flashes.some((x) => x.kind === "parried" && x.byHand)).toBe(true);
    // Space parries too.
    const space = reduce(c, { type: "parry", now: at + 500 });
    expect(space.boss.fight!.parried).toBe(1);
  });

  it("a missed CHECK! burns clock; one ring at a time", () => {
    const f = challenge(gate());
    const at = f.boss.fight!.checks[0];
    const c = reduce(f, { type: "tick", now: at });
    const m = reduce(c, { type: "tick", now: at + CHECK_MS });
    expect(m.boss.fight!.missed).toBe(1);
    expect(m.boss.fight!.endsAt).toBe(BOSSES[0].clockMs - MISS_BURN_MS);
    expect(m.stats.checksMissed).toBe(1);
    expect(m.flashes.some((x) => x.kind === "missed" && x.burnedMs === MISS_BURN_MS)).toBe(true);
  });

  it("Castling parries the first CHECK! by itself", () => {
    const f = challenge(withLevels(gate(), { castling: 1 }));
    expect(f.boss.fight!.castles).toBe(1);
    const t = reduce(f, { type: "tick", now: f.boss.fight!.checks[0] });
    expect(t.boss.fight!.check).toBeNull();
    expect(t.boss.fight!.castled).toBe(1);
    expect(t.flashes.some((x) => x.kind === "castled")).toBe(true);
  });

  it("the King branch: a longer clock and ring, less burn, more damage", () => {
    const f = challenge(withLevels(gate(), { fortress: 1, prophylaxis: 1, luft: 1, sharpAttack: 1 }));
    expect(f.boss.fight!).toMatchObject({
      totalMs: BOSSES[0].clockMs + nodeById("fortress").effect!.values[0],
      checkMs: CHECK_MS + nodeById("prophylaxis").effect!.values[0],
      missBurnMs: MISS_BURN_MS - nodeById("luft").effect!.values[0],
    });
    const p = f.game.black.find((b) => b.kind === "pawn")!;
    const t = reduce(f, { type: "hit", square: p.square, now: 0 });
    expect(p.hp - t.game.black.find((b) => b.id === p.id)!.hp).toBeCloseTo(nodeById("sharpAttack").effect!.values[0]);
  });

  it("mating the boss king: league up, the prize, a toast and the ceremony; no checkmates", () => {
    const f = fightBlack(challenge(gate()), [["king", "e8", 1]]);
    const gold = f.gold;
    const t = reduce(f, { type: "hit", square: sq("e8"), now: 1_000 });
    expect(t.league).toBe(1);
    expect(t.mates).toBe(10);
    expect(t.boss.fight).toBeNull();
    expect(t.boss.result).toMatchObject({ league: 0, won: true, clockLeftMs: BOSSES[0].clockMs - 1_000 });
    expect(t.gold - gold).toBeGreaterThanOrEqual(prizeOf(f));
    expect(t.ceremonies.some((c) => c.kind === "leagueUp" && c.league === 1)).toBe(true);
    expect(t.toasts.some((x) => x.text === `${BOSS_NAME.pete} beaten!`)).toBe(true);
    expect(t.stats.bossesWon).toBe(1);
    expect(t.game.phase).toBe("won");
    // The next game is a game of the new league.
    const n = tickTo(t, 5_000, 500);
    expect(n.game.phase).toBe("play");
    expect(n.boss.result).toBeNull();
  });

  it("the flag falls: nothing is lost, CHALLENGE is back after 5 s", () => {
    let t = challenge(gate());
    for (let now = 500; t.boss.fight && now < 200_000; now += 500) t = reduce(t, { type: "tick", now });
    expect(t.boss.fight).toBeNull();
    expect(t.boss.result).toMatchObject({ won: false });
    expect(t.stats.bossesLost).toBe(1);
    expect(t.mates).toBe(10);
    expect(t.league).toBe(0);
    expect(t.flashes.some((x) => x.kind === "flag")).toBe(true);
    const lostAt = t.boss.result!.at;
    expect(t.boss.cooldownUntil).toBe(lostAt + BOSS_COOLDOWN_MS);
    expect(canStartBoss(t, lostAt + BOSS_COOLDOWN_MS - 1)).toBe(false);
    expect(canStartBoss(t, lostAt + BOSS_COOLDOWN_MS)).toBe(true);
  });

  it("every lost try wears the boss down, to a quarter at most; a win resets it", () => {
    const full = challenge(gate());
    const fullHp = full.game.black.reduce((a, b) => a + b.maxHp, 0);
    let t = full;
    for (let i = 0; i < 9; i++) {
      for (let now = t.lastSeen + 500; t.boss.fight && now < t.lastSeen + 200_000; now += 500) t = reduce(t, { type: "tick", now });
      expect(t.boss.losses).toBe(i + 1);
      t = challenge(t, t.boss.cooldownUntil);
      const hp = t.game.black.reduce((a, b) => a + b.maxHp, 0);
      expect(hp / fullHp).toBeCloseTo(Math.max(BOSS_WEAR_MIN, 1 - BOSS_WEAR_PER_LOSS * (i + 1)));
    }
    const won = reduce(fightBlack(t, [["king", "e8", 1]]), { type: "hit", square: sq("e8"), now: t.lastSeen + 1_000 });
    expect(won.boss.losses).toBe(0);
    expect(won.league).toBe(1);
  });

  it("Professor Zugzwang's pieces win guard points back", () => {
    const f = cloneState(challenge(atLeague(6, { mates: 400_000 })));
    expect(f.boss.fight!.regenPerS).toBeGreaterThan(0);
    const p = f.game.black.find((b) => b.kind === "pawn")!;
    p.hp = p.maxHp / 2;
    const t = reduce(f, { type: "tick", now: 1_000 });
    expect(t.game.black.find((b) => b.id === p.id)!.hp).toBeCloseTo(p.maxHp * (0.5 + f.boss.fight!.regenPerS));
  });

  it("the Champion: his king is guarded until the second wave falls; his mate is checkmate 1,000,000", () => {
    const f = challenge(atLeague(7, { mates: 999_999 }));
    expect(f.boss.fight!.wavesLeft).toBe(1);
    const one = fightBlack(f, [
      ["king", "e8", 1],
      ["pawn", "a7", 1],
    ]);
    const guarded = reduce(one, { type: "hit", square: sq("e8"), now: 100 });
    expect(guarded.game.black.find((b) => b.kind === "king")!.hp).toBe(1);
    const wave = reduce(one, { type: "hit", square: sq("a7"), now: 100 });
    expect(wave.boss.fight!.wavesLeft).toBe(0);
    expect(wave.game.black.length).toBeGreaterThan(10);
    expect(wave.flashes.some((x) => x.kind === "wave")).toBe(true);
    const last = fightBlack(wave, [["king", "e8", 1]]);
    const won = reduce(last, { type: "hit", square: sq("e8"), now: 200 });
    expect(won.mates).toBe(1_000_000);
    expect(won.league).toBe(HALL_OF_FAME);
    expect(won.ceremonies.some((c) => c.kind === "million")).toBe(true);
    expect(won.trophies).toBeGreaterThanOrEqual(f.trophies + SEASON_TROPHIES);
    expect(won.season.records).toHaveLength(1);
    expect(canStartSeason(won)).toBe(true);
  });

  it("no incident during a fight; the next waits 20 s after it", () => {
    const s = cloneState(atLeague(2, { mates: 1_000 }));
    s.incidents.nextAt = 1_000;
    const f = challenge(s);
    expect(f.incidents.active).toBeNull();
    const won = reduce(fightBlack(f, [["king", "e8", 1]]), { type: "hit", square: sq("e8"), now: 2_000 });
    expect(won.incidents.nextAt).toBeGreaterThanOrEqual(2_000 + INCIDENT_AFTER_FIGHT_MS);
  });
});

describe("offline (SPEC §15.5)", () => {
  const army = () => withLevels(atLeague(3), { "recruit-pawn": 4, coaches: 1 });

  it("credits the army and the coaches at the offline efficiency, with a report", () => {
    const s = army();
    const t = reduce(s, { type: "offline", now: 2 * 3_600_000 });
    expect(t.offline).toMatchObject({ elapsedMs: 7_200_000, creditedMs: 3_600_000, efficiency: 0.5, coaches: 1, fightCalledOff: null });
    expect(t.offline!.armyDps).toBeCloseTo(armyDpsOf(s));
    expect(t.mates).toBeGreaterThan(s.mates);
    expect(t.offline!.mates).toBe(t.mates - s.mates);
    expect(t.offline!.gold).toBeGreaterThan(0);
    expect(t.lastSeen).toBe(7_200_000);
    // The board's timers moved with the clock.
    expect(t.army[0].nextMoveAt).toBe(s.army[0].nextMoveAt + 7_200_000);
    const better = reduce(withLevels(s, { oppositeBishops: 2 }), { type: "offline", now: 7_200_000 });
    expect(better.mates).toBeGreaterThan(t.mates);
    expect(reduce(t, { type: "dismissOffline" }).offline).toBeNull();
  });

  it("at most eight hours count; it stops at the gate", () => {
    const s = army();
    const t = reduce(s, { type: "offline", now: 20 * 3_600_000 });
    expect(t.offline).toMatchObject({ creditedMs: OFFLINE_CAP_MS * 0.5, capped: true });
    const strong = withLevels(atLeague(3, { mates: 4_990 }), { "recruit-pawn": 8, "power-pawn": 7, coaches: 7 });
    const g = reduce(strong, { type: "offline", now: 8 * 3_600_000 });
    expect(g.mates).toBe(5_000);
    expect(g.offline!.stoppedAtGate).toBe(true);
  });

  it("a short absence is credited without a report", () => {
    const t = reduce(army(), { type: "offline", now: 30_000 });
    expect(t.offline).toBeNull();
    expect(t.lastSeen).toBe(30_000);
  });

  it("a fight open in a save is called off on load: a toast, no loss, no cooldown", () => {
    const f = challenge(makeState({ mates: 10 }));
    const loaded = sanitizeState(JSON.parse(serialize(f)), 0)!;
    expect(loaded).not.toBeNull();
    const t = reduce(loaded, { type: "offline", now: 120_000 });
    expect(t.boss.fight).toBeNull();
    expect(t.stats.bossesLost).toBe(0);
    expect(t.boss.cooldownUntil).toBe(0);
    expect(t.toasts.some((x) => x.text === "Boss fight called off")).toBe(true);
    expect(t.offline!.fightCalledOff).toBe(BOSS_NAME.pete);
    expect(t.game.black.length).toBeLessThan(bossPosition(0).length);
    expect(canStartBoss(t)).toBe(true);
  });

  it("ends an incident and Blitz; the Tempo meter is empty", () => {
    const s = cloneState(atLeague(2));
    s.incidents.active = { kind: "blunder", square: sq("e4"), startedAt: 0, endsAt: 4_000 };
    s.incidents.blitzUntil = 10_000;
    s.tempo = { value: 1, lastHandAt: 0 };
    const t = reduce(s, { type: "offline", now: 3_600_000 });
    expect(t.incidents.active).toBeNull();
    expect(t.incidents.blitzUntil).toBe(0);
    expect(t.tempo.value).toBe(0);
  });
});

describe("seasons and Trophies (SPEC §14.5)", () => {
  const champion = () => withLevels(atLeague(HALL_OF_FAME, { trophies: 20, gold: 1e9 }), { chisel: 5, "recruit-pawn": 8, coronation: 2, royalTreasury: 1 });

  it("starts only in the Hall of Fame", () => {
    const early = makeState();
    expect(canStartSeason(early)).toBe(false);
    expect(reduce(early, { type: "startSeason", now: 0 })).toBe(early);
    expect(canStartSeason(champion())).toBe(true);
    expect(nextSeasonMultiplier(champion())).toBeCloseTo(1 + SEASON_BONUS + 0.2);
  });

  it("resets the board and the gold nodes, keeps Trophies, Mastery, achievements and records", () => {
    const s = { ...champion(), achievements: ["captures-1000" as const], season: { number: 1, startedAtMs: 0, records: [{ season: 1, timeMs: 9_000 }] } };
    const t = reduce(s, { type: "startSeason", now: 50_000 });
    expect(t).toMatchObject({ league: 0, mates: 0 });
    // Trophies stay (new achievements may add some).
    expect(t.trophies).toBeGreaterThanOrEqual(20);
    expect(t.gold).toBe(500);
    expect(levelOf(t, "chisel")).toBe(0);
    expect(levelOf(t, "recruit-pawn")).toBe(0);
    expect(t.army).toEqual([]);
    expect(levelOf(t, "coronation")).toBe(2);
    expect(t.achievements).toContain("captures-1000");
    expect(t.season).toMatchObject({ number: 2, records: [{ season: 1, timeMs: 9_000 }] });
    expect(t.game).toMatchObject({ gameNo: 1, phase: "play" });
    expect(t.toasts.some((x) => x.text === "Season 2 begins")).toBe(true);
    expect(prizeOf(t)).toBeCloseTo(PRIZE[0] * (1 + SEASON_BONUS + 0.2));
  });
});

describe("Tempo (SPEC §15.3)", () => {
  it("hand hits fill the meter from the first game; it cools after 3 s; a full meter counts once", () => {
    let s = withBlack(makeState(), [
      ["king", sq("e8"), 1e9],
      ["pawn", sq("e7"), 1e9],
    ]);
    const n = Math.ceil(1 / TEMPO_GAIN.hit) + 5;
    for (let i = 0; i < n; i++) s = reduce(s, { type: "hit", square: sq("e7"), now: i * 10 });
    expect(s.tempo.value).toBe(1);
    expect(s.stats.tempoFull).toBe(1);
    s = reduce(s, { type: "hit", square: sq("e7"), now: n * 10 });
    expect(s.stats.tempoFull).toBe(1);
  });
});

describe("ceremonies, tutorial, settings, reset", () => {
  it("milestones at 100 and 1,000 checkmates queue a ceremony", () => {
    const s = withBlack(atLeague(1, { mates: 99 }), [["king", sq("e8"), 1]]);
    const t = reduce(s, { type: "hit", square: sq("e8"), now: 0 });
    expect(t.ceremonies).toEqual([expect.objectContaining({ kind: "milestone", value: 100 })]);
    expect(reduce(t, { type: "ceremonyDone" }).ceremonies).toEqual([]);
  });

  it("the tutorial follows the play: take a piece, mate the king, buy a level", () => {
    let s = createInitialState(0, 1);
    const step = () => TUTORIAL_STEPS[s.tutorial.step];
    expect(step()).toBe("hit");
    const hitAll = (kind: "pawn" | "king") => {
      for (const p of s.game.black.filter((b) => b.kind === kind)) {
        for (let i = 0; i < 20 && s.game.black.some((b) => b.id === p.id); i++) s = reduce(s, { type: "hit", square: p.square, now: 0 });
      }
    };
    const pawn = s.game.black.find((b) => b.kind === "pawn")!;
    s = reduce(s, { type: "hit", square: pawn.square, now: 0 });
    expect(step()).toBe("mate");
    hitAll("pawn");
    hitAll("king");
    expect(s.mates).toBe(1);
    expect(step()).toBe("buy");
    s = reduce({ ...s, gold: 1_000 }, { type: "buyNode", id: "chisel", amount: 1 });
    expect(step()).toBe("done");
    expect(reduce(s, { type: "tutorialSkip" })).toBe(s);
    const again = reduce(s, { type: "tutorialRestart" });
    expect(again.tutorial).toEqual({ step: 0, skipped: false });
    expect(reduce(again, { type: "tutorialSkip" }).tutorial.skipped).toBe(true);
  });

  it("a first hit that mates also completes the mate step", () => {
    const s = withBlack(createInitialState(0, 1), [["king", sq("e8"), 1]]);
    const t = reduce(s, { type: "hit", square: sq("e8"), now: 0 });
    expect(TUTORIAL_STEPS[t.tutorial.step]).toBe("buy");
  });

  it("settings validate their values; reset keeps them", () => {
    let s = makeState();
    s = reduce(s, { type: "setSetting", key: "volume", value: 2 });
    expect(s.settings.volume).toBe(1);
    s = reduce(s, { type: "setSetting", key: "muted", value: true });
    expect(s.settings.muted).toBe(true);
    const r = reduce({ ...s, gold: 500, mates: 5 }, { type: "reset", now: 1234 });
    expect(r.gold).toBe(0);
    expect(r.mates).toBe(0);
    expect(r.lastSeen).toBe(1234);
    expect(r.settings.muted).toBe(true);
    expect(r.introDone).toBe(false);
  });

  it("achievements arrive with a toast and a Trophy; dismissToast removes it", () => {
    const base = makeState();
    const s = withBlack({ ...base, stats: { ...base.stats, handCaptures: 999 } }, [
      ["king", sq("e8"), 9],
      ["pawn", sq("e7"), 1],
    ]);
    const t = reduce(s, { type: "hit", square: sq("e7"), now: 0 });
    expect(t.achievements).toContain("captures-1000");
    expect(t.trophies).toBe(s.trophies + 1);
    const toast = t.toasts.find((x) => x.refId === "captures-1000")!;
    expect(toast.kind).toBe("achievement");
    expect(reduce(t, { type: "dismissToast", id: toast.id }).toasts).toHaveLength(t.toasts.length - 1);
  });

  it("buying a level pays and recruits at once", () => {
    const s = makeState({ gold: 100 });
    const t = reduce(s, { type: "buyNode", id: "recruit-pawn", amount: 1 });
    expect(t.army).toHaveLength(1);
    expect(t.gold).toBeLessThan(100);
    expect(t.hints).toContain("tree");
  });
});

describe("purity", () => {
  it("never mutates the input state", () => {
    let s = deepFreeze(withLevels(atLeague(2, { mates: 1_000, gold: 1e12 }), { "recruit-pawn": 4, second: 1, fork: 1 }));
    const actions: FactoryAction[] = [
      { type: "tick", now: 1_000 },
      { type: "hit", square: sq("e7"), now: 1_000 },
      { type: "buyNode", id: "chisel", amount: "max" },
      { type: "challengeBoss", now: 1_000 },
      { type: "tick", now: 20_000 },
      { type: "parry", now: 20_000 },
      { type: "tick", now: 80_000 },
      { type: "offline", now: 999_000 },
      { type: "buyNode", id: "queue", amount: 1 },
    ];
    for (const a of actions) s = deepFreeze(reduce({ ...s, gold: 1e12 }, a));
    expect(s.lastSeen).toBe(999_000);
    expect(run(s, [{ type: "tick", now: 1_000_000 }]).lastSeen).toBe(1_000_000);
  });

  it("the gate room never goes negative and Simul is at least 1", () => {
    const s = atLeague(2, { mates: 1_000 });
    expect(gateRoom(s)).toBe(0);
    expect(simulOf(s)).toBeGreaterThanOrEqual(1);
  });
});
