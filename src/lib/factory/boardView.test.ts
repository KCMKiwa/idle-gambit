import { describe, expect, it } from "vitest";
import { BLITZ_MS, BOSS_COOLDOWN_MS, BOSS_NAME, BOSSES, CHECK_MS, MILLION, squareOf } from "./constants";
import { boardView, bossCardView, coachBoardsView, toastView, topBarView } from "./boardView";
import { reduce } from "./reducer";
import { armyDpsOf, handPowerOf, holdRateOf, reachOf } from "./rules";
import { cloneState } from "./state";
import { atLeague, makeState, withBlack, withLevels } from "./testing";
import type { FactoryState } from "./types";

const sq = squareOf;
const challenge = (s: FactoryState, now = s.lastSeen) => reduce(s, { type: "challengeBoss", now });

describe("boardView", () => {
  it("a normal game: black with guard flags, white with ids, the hand and the army", () => {
    const s = withBlack(withLevels(makeState(), { "recruit-pawn": 2 }), [
      ["king", sq("e8")],
      ["pawn", sq("d7")],
    ]);
    const v = boardView(s);
    expect(v).toMatchObject({ phase: "play", league: 0, leagueName: "Park Bench", simul: 1, rematch: null, marker: null, blitz: null });
    expect(v.black).toEqual([
      { id: 1000, kind: "king", square: sq("e8"), hp: 1, maxHp: 1, golden: false, guarded: true, exposed: false, check: null },
      { id: 1001, kind: "pawn", square: sq("d7"), hp: 1, maxHp: 1, golden: false, guarded: false, exposed: false, check: null },
    ]);
    expect(v.white).toHaveLength(2);
    for (const w of v.white) expect(w).toMatchObject({ kind: "pawn", promoted: false });
    expect(v.handPower).toBe(handPowerOf(s));
    expect(v.armyDps).toBe(armyDpsOf(s));
    expect(v.holdRate).toBe(holdRateOf(s));
    expect(v.reach).toBe(reachOf(s));
  });

  it("the lone king is exposed; after the mate the rematch counts down", () => {
    const s = withBlack(makeState(), [["king", sq("e8")]]);
    expect(boardView(s).black[0]).toMatchObject({ guarded: false, exposed: true });
    const won = reduce(s, { type: "hit", square: sq("e8"), now: 100 });
    const v = boardView(won, 300);
    expect(v.phase).toBe("won");
    expect(v.rematch!.totalMs).toBe(won.game.rematchMs);
    expect(v.rematch!.msLeft).toBe(won.game.rematchAt - 300);
  });

  it("a boss fight: phase boss, the CHECK! ring on the checking piece", () => {
    const f = challenge(makeState({ mates: 10 }));
    expect(boardView(f).phase).toBe("boss");
    const at = f.boss.fight!.checks[0];
    const c = reduce(f, { type: "tick", now: at });
    const v = boardView(c, at + 1_000);
    const checking = v.black.filter((b) => b.check);
    expect(checking).toHaveLength(1);
    expect(checking[0].check).toEqual({ msLeft: CHECK_MS - 1_000, totalMs: CHECK_MS });
    expect(checking[0].id).toBe(c.boss.fight!.check!.pieceId);
  });

  it("after a fight: bossWon or bossLost until the next game", () => {
    const f = withBlack(challenge(makeState({ mates: 10 })), [["king", sq("e8"), 1]]);
    const won = reduce(f, { type: "hit", square: sq("e8"), now: 1_000 });
    expect(boardView(won).phase).toBe("bossWon");
    let lost = challenge(makeState({ mates: 10 }));
    for (let now = 500; lost.boss.fight && now < 200_000; now += 500) lost = reduce(lost, { type: "tick", now });
    expect(boardView(lost).phase).toBe("bossLost");
  });

  it("incident markers and Blitz", () => {
    const s = cloneState(atLeague(2, { lastSeen: 0 }));
    s.incidents = { nextAt: 1e9, blitzUntil: 10_000, active: { kind: "brilliancy", square: 44, phase: "offered", startedAt: 0, endsAt: 8_000, puzzleSeed: 1 } };
    const v = boardView(s, 2_000);
    expect(v.marker).toEqual({ kind: "brilliancy", square: 44, msLeft: 6_000, totalMs: 8_000, phase: "offered" });
    expect(v.blitz).toEqual({ msLeft: 8_000, totalMs: BLITZ_MS });
    s.incidents = { ...s.incidents, active: { kind: "blunder", square: 40, startedAt: 0, endsAt: 4_000 } };
    expect(boardView(s, 1_000).marker).toMatchObject({ kind: "blunder", phase: null, msLeft: 3_000 });
    expect(boardView(s, 11_000).blitz).toBeNull();
  });

  it("Simul shows the boards at once", () => {
    expect(boardView(withLevels(atLeague(2), { queue: 2 })).simul).toBeGreaterThan(1);
  });
});

describe("bossCardView", () => {
  it("before the gate: the progress, the unlock line, no CHALLENGE", () => {
    const v = bossCardView(makeState({ mates: 8 }))!;
    expect(v).toMatchObject({
      league: 0,
      bossId: "pete",
      name: BOSS_NAME.pete,
      mates: 8,
      gate: 10,
      progress: 0.8,
      atGate: false,
      canChallenge: false,
      cooldownMs: 0,
      fight: null,
      result: null,
      line: { moment: "start", n: 0 },
    });
    expect(v.unlockLine).toMatch(/^Beat .+: knights join your army$/);
  });

  it("at the gate: CHALLENGE; during the fight: the clock and the CHECK! counts", () => {
    const s = makeState({ mates: 10 });
    expect(bossCardView(s)).toMatchObject({ atGate: true, canChallenge: true });
    const f = challenge(s);
    const v = bossCardView(f, 4_000)!;
    expect(v.canChallenge).toBe(false);
    expect(v.fight).toEqual({
      msLeft: BOSSES[0].clockMs - 4_000,
      totalMs: BOSSES[0].clockMs,
      checksParried: 0,
      checksMissed: 0,
      checksTotal: 2,
      kingHpShare: 1,
      wavesLeft: 0,
    });
  });

  it("the result after a win shows the old boss until the next game; a loss shows the cooldown", () => {
    const f = withBlack(challenge(makeState({ mates: 10 })), [["king", sq("e8"), 1]]);
    const won = reduce(f, { type: "hit", square: sq("e8"), now: 1_000 });
    expect(bossCardView(won)).toMatchObject({
      league: 0,
      bossId: "pete",
      mates: 10,
      gate: 10,
      progress: 1,
      atGate: false,
      result: { won: true, clockLeftMs: BOSSES[0].clockMs - 1_000, totalMs: BOSSES[0].clockMs },
      line: { moment: "defeat" },
    });
    let lost = challenge(makeState({ mates: 10 }));
    for (let now = 500; lost.boss.fight && now < 200_000; now += 500) lost = reduce(lost, { type: "tick", now });
    const at = lost.boss.result!.at;
    expect(bossCardView(lost, at + 1_000)).toMatchObject({ result: { won: false }, cooldownMs: BOSS_COOLDOWN_MS - 1_000, canChallenge: false, line: { moment: "victory" } });
  });

  it("none in the Hall of Fame; the Champion's card counts to the million", () => {
    expect(bossCardView(atLeague(8))).toBeNull();
    expect(bossCardView(atLeague(7, { mates: 999_999 }))).toMatchObject({ bossId: "champion", gate: MILLION, atGate: true });
  });
});

describe("coachBoardsView", () => {
  it("a quiet line before league 3", () => {
    const v = coachBoardsView(atLeague(2));
    expect(v).toMatchObject({ unlocked: false, coaches: [], winsPerMinute: 0 });
    expect(v.quietLine).toBe(`Coaches join after you beat ${BOSS_NAME.bianca}`);
  });

  it("one board per coach with its progress", () => {
    expect(coachBoardsView(atLeague(3)).quietLine).toMatch(/Hire a coach/);
    const s = withLevels(atLeague(3, { coaches: [] }), { "recruit-pawn": 8, coaches: 2 });
    const d = cloneState(s);
    d.coaches = [
      { progress: 0.25, wins: 3 },
      { progress: 1.5, wins: 0 },
    ];
    const v = coachBoardsView(d);
    expect(v).toMatchObject({ unlocked: true, quietLine: null });
    expect(v.coaches).toEqual([
      { index: 0, progress: 0.25, wins: 3 },
      { index: 1, progress: 1, wins: 0 },
    ]);
    expect(v.share).toBeGreaterThan(0);
    expect(v.winsPerMinute).toBeGreaterThan(0);
  });
});

describe("topBarView and toastView", () => {
  it("gold, Trophies, the counter and Boss in N", () => {
    const v = topBarView(makeState({ gold: 12.5, mates: 7.9, trophies: 3 }));
    expect(v).toMatchObject({ gold: 12.5, trophies: 3, mates: 7, target: MILLION, league: 0, leagueName: "Park Bench", bossIn: 3 });
    expect(v.goal.length).toBeGreaterThan(0);
    expect(topBarView(makeState({ mates: 10 })).bossIn).toBe(0);
    expect(topBarView(atLeague(8)).bossIn).toBeNull();
  });

  it("one toast at a time, oldest first", () => {
    expect(toastView(makeState())).toBeNull();
    const s = makeState({
      toasts: [
        { id: 1, kind: "achievement", refId: "captures-1000", text: "One" },
        { id: 2, kind: "achievement", refId: "first-mate", text: "Two" },
      ],
    });
    expect(toastView(s)!.text).toBe("One");
    expect(toastView(reduce(s, { type: "dismissToast", id: 1 }))!.text).toBe("Two");
  });
});
