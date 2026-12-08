import { describe, expect, it } from "vitest";
import {
  BLITZ_FACTOR,
  BOSS_COOLDOWN_MS,
  BOSSES,
  CHECK_BLOCK_MS,
  CHECK_MISS_FUSE_MS,
  MAX_TICK_MS,
  STRIKE_FLIGHT_MS,
  TUTORIAL_STEPS,
} from "./constants";
import { reduce } from "./reducer";
import { bulkCost, clickPower, coachCost, prizeOf, queueCap, recipeOf, tablesOf, workshopCost } from "./rules";
import { sanitizeState } from "./sanitize";
import { serialize } from "./save";
import { createInitialState } from "./state";
import { atLeague, deepFreeze, makeState, run, stockOf, tickTo } from "./testing";
import type { FactoryAction, FactoryState } from "./types";

describe("invalid actions return the same state object", () => {
  const s = deepFreeze(makeState());
  const invalid: FactoryAction[] = [
    { type: "selectBench", piece: "knight" },
    { type: "selectBench", piece: "pawn" },
    { type: "buyWorkshop", piece: "pawn", amount: 1 },
    { type: "buyWorkshop", piece: "queen", amount: 1 },
    { type: "buyBoard" },
    { type: "attack", board: 0, now: 0 },
    { type: "attack", board: 5, now: 0 },
    { type: "buyUpgrade", id: "clocks" },
    { type: "hireCoach", board: 0 },
    { type: "setCoachBenched", board: 0, benched: true },
    { type: "setForeman", on: true },
    { type: "bossStart", now: 0 },
    { type: "bossStrike", now: 0 },
    { type: "bossBlock", now: 0 },
    { type: "bossLeave", now: 0 },
    { type: "finalMove", correct: true, now: 0 },
    { type: "goldenKnightCatch", now: 0 },
    { type: "brilliancyOpen", now: 0 },
    { type: "brilliancyResult", solved: true, now: 0 },
    { type: "breakFreeze", now: 0 },
    { type: "offline", now: 0 },
    { type: "dismissOffline" },
    { type: "dismissToast", id: 99 },
    { type: "ceremonyDone" },
    { type: "tutorialSkip" },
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

describe("the workbench", () => {
  it("a click carves a pawn (one stroke)", () => {
    const s = reduce(makeState(), { type: "carve", now: 0 });
    expect(s.stock.pawn).toBe(1);
    expect(s.stats.clicks).toBe(1);
    expect(s.stats.made.pawn).toBe(1);
  });

  it("a knight takes three strokes, the stroke bar carries over", () => {
    let s = reduce(atLeague(1), { type: "selectBench", piece: "knight" });
    s = run(s, [{ type: "carve", now: 0 }, { type: "carve", now: 0 }]);
    expect(s.stock.knight).toBe(0);
    expect(s.bench.strokes).toBe(2);
    s = reduce(s, { type: "carve", now: 0 });
    expect(s.stock.knight).toBe(1);
    expect(s.bench.strokes).toBe(0);
  });

  it("switching the piece drops partial strokes; locked pieces cannot be chosen", () => {
    let s = reduce(atLeague(1), { type: "selectBench", piece: "knight" });
    s = reduce(s, { type: "carve", now: 0 });
    s = reduce(s, { type: "selectBench", piece: "pawn" });
    expect(s.bench).toEqual({ piece: "pawn", strokes: 0 });
    expect(reduce(s, { type: "selectBench", piece: "bishop" })).toBe(s);
  });

  it("Sharper Chisel adds strokes; Blitz multiplies them", () => {
    const s = makeState({ upgrades: { ...makeState().upgrades, chisel: 2 } });
    expect(reduce(s, { type: "carve", now: 0 }).stock.pawn).toBe(clickPower(s));
    expect(clickPower(s)).toBe(3);
    const blitz = { ...s, incidents: { ...s.incidents, blitzUntil: 1000 } };
    expect(reduce(blitz, { type: "carve", now: 500 }).stock.pawn).toBe(clickPower(s) * BLITZ_FACTOR);
  });
});

describe("workshops", () => {
  it("buys 1, 10 or the maximum at 1.15× per workshop", () => {
    const gold = bulkCost("pawn", 0, 10) + 1;
    const s = makeState({ gold });
    const one = reduce(s, { type: "buyWorkshop", piece: "pawn", amount: 1 });
    expect(one.workshops.pawn).toBe(1);
    expect(one.gold).toBeCloseTo(gold - workshopCost("pawn", 0));
    const ten = reduce(s, { type: "buyWorkshop", piece: "pawn", amount: 10 });
    expect(ten.workshops.pawn).toBe(10);
    expect(ten.gold).toBeCloseTo(1);
    const max = reduce(s, { type: "buyWorkshop", piece: "pawn", amount: "max" });
    expect(max.workshops.pawn).toBe(10);
    expect(reduce(makeState({ gold: 1 }), { type: "buyWorkshop", piece: "pawn", amount: "max" }).workshops.pawn).toBe(0);
  });

  it("produce on every tick", () => {
    const s = makeState({ workshops: { ...makeState().workshops, pawn: 4 } });
    const t = reduce(s, { type: "tick", now: 1000 });
    expect(t.stock.pawn).toBeGreaterThan(0);
    expect(t.stats.made.pawn).toBeCloseTo(t.stock.pawn);
  });
});

describe("boards and attacks", () => {
  it("an attack takes the recipe at the start and scores after the attack time", () => {
    const s = makeState({ stock: stockOf({ pawn: 3 }) });
    const a = reduce(s, { type: "attack", board: 0, now: 0 });
    expect(a.stock.pawn).toBe(1);
    expect(a.boards[0].attack).toMatchObject({ mates: 1, durationMs: 4000, endsAt: 4000 });
    expect(a.stats.attacks).toBe(1);
    const mid = reduce(a, { type: "tick", now: 3999 });
    expect(mid.mates).toBe(0);
    const done = reduce(mid, { type: "tick", now: 4000 });
    expect(done.mates).toBe(1);
    expect(done.gold).toBe(prizeOf(done));
    expect(done.boards[0].attack).toBeNull();
  });

  it("without the pieces an idle board does not start", () => {
    const s = makeState({ stock: stockOf({ pawn: 1 }) });
    expect(reduce(s, { type: "attack", board: 0, now: 0 })).toBe(s);
  });

  it("a busy board queues attacks up to the queue size; queued attacks take their pieces when they start", () => {
    let s = makeState({ stock: stockOf({ pawn: 2 }) });
    s = reduce(s, { type: "attack", board: 0, now: 0 });
    for (let i = 0; i < queueCap(s); i++) s = reduce(s, { type: "attack", board: 0, now: 0 });
    expect(s.boards[0].queue).toBe(queueCap(s));
    expect(reduce(s, { type: "attack", board: 0, now: 0 })).toBe(s);
    expect(s.stock.pawn).toBe(0);
    // No pieces when the first attack ends: the queued one waits.
    s = reduce(s, { type: "tick", now: 4000 });
    expect(s.mates).toBe(1);
    expect(s.boards[0].attack).toBeNull();
    expect(s.boards[0].queue).toBe(queueCap(s));
    s = run(s, [{ type: "carve", now: 4000 }, { type: "carve", now: 4000 }, { type: "tick", now: 4100 }]);
    expect(s.boards[0].attack).not.toBeNull();
    expect(s.boards[0].queue).toBe(queueCap(s) - 1);
    expect(s.stock.pawn).toBe(0);
  });

  it("Tables play several checkmates per attack, as many as the stock covers", () => {
    const base = makeState({ upgrades: { ...makeState().upgrades, tables: 2 }, stock: stockOf({ pawn: 5 }) });
    expect(tablesOf(base)).toBe(3);
    const s = reduce(base, { type: "attack", board: 0, now: 0 });
    expect(s.boards[0].attack!.mates).toBe(2);
    expect(s.stock.pawn).toBe(1);
  });

  it("buys boards up to the league's cap", () => {
    const s = atLeague(1, { gold: 1e9 });
    const two = reduce(s, { type: "buyBoard" });
    expect(two).toBe(s); // league 1 allows two boards and atLeague already has them
    const one = { ...s, boards: s.boards.slice(0, 1) };
    const bought = reduce(one, { type: "buyBoard" });
    expect(bought.boards).toHaveLength(2);
    expect(bought.gold).toBeLessThan(one.gold);
  });
});

describe("the gate", () => {
  it("the counter never passes the gate: attacks shrink, then stop; workshops keep producing", () => {
    let s = makeState({
      mates: 9,
      upgrades: { ...makeState().upgrades, tables: 3 },
      stock: stockOf({ pawn: 100 }),
      workshops: { ...makeState().workshops, pawn: 2 },
    });
    s = reduce(s, { type: "attack", board: 0, now: 0 });
    expect(s.boards[0].attack!.mates).toBe(1);
    expect(s.stock.pawn).toBe(98);
    s = reduce(s, { type: "attack", board: 0, now: 0 }); // queued
    s = tickTo(s, 20_000, 1000);
    expect(s.mates).toBe(10);
    expect(s.boards[0].attack).toBeNull();
    expect(s.boards[0].queue).toBe(1);
    expect(s.stock.pawn).toBeGreaterThan(98);
    const blocked = { ...s, boards: [{ ...s.boards[0], queue: 0 }] };
    expect(reduce(blocked, { type: "attack", board: 0, now: 20_000 })).toBe(blocked);
  });
});

/** A state at the gate of `league` with plenty of stock for the boss. */
function atGate(league: number, strikes = 40): FactoryState {
  const r = recipeOf(league);
  const f = BOSSES[league].factor * strikes;
  const s = atLeague(league, {
    stock: stockOf({ pawn: r.pawn * f, knight: r.knight * f, bishop: r.bishop * f, rook: r.rook * f, queen: r.queen * f }),
  });
  const gate = league === 7 ? 999_999 : [10, 100, 1_000, 5_000, 25_000, 100_000, 400_000][league];
  return { ...s, mates: gate };
}

describe("boss fights", () => {
  it("a quick fight still gives every CHECK! before the boss goes down", () => {
    // Pete: 5 hits and 2 CHECK!s; strikes back to back would end the fight before the first CHECK!.
    let s = reduce(atGate(0), { type: "bossStart", now: 0 });
    let t = 0;
    let checks = 0;
    for (let i = 0; i < 200 && s.boss.fight; i++) {
      t += 100;
      s = reduce(s, { type: "tick", now: t });
      if (s.boss.fight?.check) {
        checks += 1;
        s = reduce(s, { type: "bossBlock", now: t });
      }
      s = reduce(s, { type: "bossStrike", now: t });
    }
    expect(s.boss.fight).toBeNull();
    expect(s.league).toBe(1);
    expect(checks).toBe(2);
    expect(s.stats.checksBlocked).toBe(2);
  });

  it("can only be challenged at the gate", () => {
    const s = makeState();
    expect(reduce(s, { type: "bossStart", now: 0 })).toBe(s);
    const g = atGate(0);
    const f = reduce(g, { type: "bossStart", now: 0 });
    expect(f.boss.fight).toMatchObject({ league: 0, hitsLeft: 5, maxHits: 5, phase: "fight" });
    expect(f.boss.fight!.checks).toHaveLength(2);
    expect(reduce(f, { type: "bossStart", now: 0 })).toBe(f);
  });

  it("a strike costs the boss recipe, lands after 1.2 s, one at a time; all hits win the league", () => {
    let s = reduce(atGate(0), { type: "bossStart", now: 0 });
    const fight = s.boss.fight!;
    s = { ...s, boss: { ...s.boss, fight: { ...fight, checks: [] } } };
    const pawns = s.stock.pawn;
    s = reduce(s, { type: "bossStrike", now: 0 });
    expect(s.stock.pawn).toBe(pawns - 2 * BOSSES[0].factor);
    expect(reduce(s, { type: "bossStrike", now: 100 })).toBe(s);
    s = reduce(s, { type: "tick", now: STRIKE_FLIGHT_MS });
    expect(s.boss.fight!.hitsLeft).toBe(4);
    let t = STRIKE_FLIGHT_MS;
    for (let i = 0; i < 4; i++) {
      s = reduce(s, { type: "bossStrike", now: t });
      t += STRIKE_FLIGHT_MS;
      s = reduce(s, { type: "tick", now: t });
    }
    expect(s.boss.fight).toBeNull();
    expect(s.league).toBe(1);
    expect(s.stats.bossesWon).toBe(1);
    expect(s.stats.flawlessWins).toBe(1);
    expect(s.ceremonies.at(-1)).toMatchObject({ kind: "leagueUp", league: 1 });
    expect(s.achievements).toContain("beat-pete");
    // Unlocks: the knight and a second board.
    expect(reduce(s, { type: "selectBench", piece: "knight" }).bench.piece).toBe("knight");
    expect(reduce({ ...s, gold: 1e6 }, { type: "buyBoard" }).boards).toHaveLength(2);
  });

  it("CHECK! opens at its time; blocking in time works, a miss burns the fuse and heals", () => {
    let s = reduce(atGate(1), { type: "bossStart", now: 0 });
    const first = s.boss.fight!.checks[0];
    s = reduce(s, { type: "tick", now: first });
    expect(s.boss.fight!.check).toEqual({ deadline: first + CHECK_BLOCK_MS });
    // No strike while a check is open.
    expect(reduce(s, { type: "bossStrike", now: first })).toBe(s);
    const blocked = reduce(s, { type: "bossBlock", now: first + 100 });
    expect(blocked.boss.fight!.check).toBeNull();
    expect(blocked.stats.checksBlocked).toBe(1);
    // Missed: strike once first so the heal shows.
    let m = reduce(atGate(1), { type: "bossStart", now: 0 });
    m = reduce(m, { type: "bossStrike", now: 0 });
    m = reduce(m, { type: "tick", now: STRIKE_FLIGHT_MS });
    const hits = m.boss.fight!.hitsLeft;
    const fuse = m.boss.fight!.fuseEndsAt;
    const c = m.boss.fight!.checks[0];
    m = reduce(m, { type: "tick", now: c });
    expect(reduce(m, { type: "bossBlock", now: c + CHECK_BLOCK_MS + 1 })).toBe(m);
    m = reduce(m, { type: "tick", now: c + CHECK_BLOCK_MS });
    expect(m.boss.fight!.check).toBeNull();
    expect(m.boss.fight!.hitsLeft).toBe(hits + 1);
    expect(m.boss.fight!.fuseEndsAt).toBe(fuse - CHECK_MISS_FUSE_MS);
    expect(m.stats.checksMissed).toBe(1);
  });

  it("a burnt fuse loses the fight: pieces gone, 20 s cooldown", () => {
    let s = reduce(atGate(0), { type: "bossStart", now: 0 });
    s = reduce(s, { type: "bossStrike", now: 0 });
    const stock = s.stock.pawn;
    s = tickTo(s, BOSSES[0].fuseMs + 1000, 1000);
    expect(s.boss.fight).toBeNull();
    expect(s.league).toBe(0);
    expect(s.stats.bossesLost).toBe(1);
    expect(s.stock.pawn).toBe(stock);
    expect(s.boss.cooldownUntil).toBeGreaterThan(s.lastSeen);
    expect(reduce(s, { type: "bossStart", now: s.lastSeen })).toBe(s);
    const later = reduce(s, { type: "tick", now: s.boss.cooldownUntil });
    expect(reduce(later, { type: "bossStart", now: later.lastSeen }).boss.fight).not.toBeNull();
  });

  it("leaving counts as a loss", () => {
    let s = reduce(atGate(0), { type: "bossStart", now: 0 });
    s = reduce(s, { type: "bossLeave", now: 1000 });
    expect(s.boss.fight).toBeNull();
    expect(s.stats.bossesLost).toBe(1);
    expect(s.boss.cooldownUntil).toBe(1000 + BOSS_COOLDOWN_MS);
  });

  it("without stock for a strike the button does nothing", () => {
    let s = reduce(atGate(0, 0), { type: "bossStart", now: 0 });
    expect(reduce(s, { type: "bossStrike", now: 0 })).toBe(s);
    s = reduce(s, { type: "bossLeave", now: 0 });
    expect(s.boss.fight).toBeNull();
  });
});

describe("the last checkmate", () => {
  function toFinalMove(): FactoryState {
    let s = reduce(atGate(7), { type: "bossStart", now: 0 });
    s = { ...s, boss: { ...s.boss, fight: { ...s.boss.fight!, checks: [] } } };
    let t = 0;
    for (let i = 0; i < 19; i++) {
      s = reduce(s, { type: "bossStrike", now: t });
      t += STRIKE_FLIGHT_MS;
      s = reduce(s, { type: "tick", now: t });
    }
    return s;
  }

  it("the Champion's last hit is the final move: the fuse stops", () => {
    const s = toFinalMove();
    expect(s.boss.fight!.phase).toBe("finalMove");
    expect(s.boss.fight!.hitsLeft).toBe(1);
    expect(reduce(s, { type: "bossStrike", now: s.lastSeen })).toBe(s);
    const later = tickTo(s, s.lastSeen + 200_000, 1000);
    expect(later.boss.fight!.phase).toBe("finalMove");
  });

  it("a wrong move heals two hits and the fuse runs again", () => {
    const s = toFinalMove();
    const left = s.boss.fight!.fuseLeftMs;
    const w = reduce(s, { type: "finalMove", correct: false, now: s.lastSeen });
    expect(w.boss.fight).toMatchObject({ phase: "fight", hitsLeft: 3 });
    expect(w.boss.fight!.fuseEndsAt).toBe(s.lastSeen + left);
  });

  it("the right move is checkmate 1,000,000: the end, then the Hall of Fame without gates", () => {
    const s = toFinalMove();
    const w = reduce(s, { type: "finalMove", correct: true, now: s.lastSeen });
    expect(w.mates).toBe(1_000_000);
    expect(w.league).toBe(8);
    expect(w.wonAtMs).toBe(w.stats.timePlayedMs);
    expect(w.ceremonies.some((c) => c.kind === "million")).toBe(true);
    expect(w.achievements).toContain("one-million");
    expect(reduce(w, { type: "bossStart", now: w.lastSeen })).toBe(w);
    const r = recipeOf(8);
    let h = { ...w, stock: stockOf({ pawn: r.pawn * 3, knight: r.knight * 3, bishop: r.bishop * 3, rook: r.rook * 3, queen: r.queen * 3 }) };
    h = reduce(h, { type: "attack", board: 0, now: h.lastSeen });
    h = reduce(h, { type: "tick", now: h.lastSeen + 5000 });
    expect(h.mates).toBeGreaterThan(1_000_000);
  });
});

describe("coaches and the foreman", () => {
  it("coaches arrive in league 3; a coached board attacks by itself; a benched one does not", () => {
    const early = atLeague(2, { gold: 1e12 });
    expect(reduce(early, { type: "hireCoach", board: 0 })).toBe(early);
    const r = recipeOf(3);
    let s = atLeague(3, { gold: 1e12, stock: stockOf({ pawn: r.pawn * 2, knight: 2, bishop: 2, rook: 2 }) });
    const cost = coachCost(s);
    s = reduce(s, { type: "hireCoach", board: 0 });
    expect(s.boards[0].coach).toBe(true);
    expect(s.gold).toBe(1e12 - cost);
    expect(coachCost(s)).toBeGreaterThan(cost);
    expect(reduce(s, { type: "hireCoach", board: 0 })).toBe(s);
    const benched = reduce(s, { type: "setCoachBenched", board: 0, benched: true });
    expect(reduce(benched, { type: "tick", now: 100 }).boards[0].attack).toBeNull();
    const ticked = reduce(s, { type: "tick", now: 100 });
    expect(ticked.boards[0].attack).not.toBeNull();
    expect(ticked.stats.attacks).toBe(1);
  });

  it("the foreman (league 5) buys the workshop that limits the checkmate rate", () => {
    expect(reduce(atLeague(4), { type: "setForeman", on: true }).foreman).toBe(false);
    let s = atLeague(5, { gold: 1e15, workshops: { pawn: 50, knight: 50, bishop: 50, rook: 50, queen: 1 } });
    s = reduce(s, { type: "setForeman", on: true });
    expect(s.foreman).toBe(true);
    const t = reduce(s, { type: "tick", now: 100 });
    expect(t.workshops.queen).toBeGreaterThan(1);
    expect(t.workshops.pawn).toBe(50);
    // Not when the price is above a quarter of the gold.
    const poor = reduce({ ...s, gold: workshopCost("queen", 1) * 3 }, { type: "tick", now: 100 });
    expect(poor.workshops.queen).toBe(1);
  });
});

describe("incidents", () => {
  const base = () => atLeague(2, { incidents: { nextAt: 1000, active: null, blitzUntil: 0 }, workshops: { pawn: 10, knight: 5, bishop: 5, rook: 0, queen: 0 } });

  it("none before league 2 and none during a boss fight", () => {
    const early = atLeague(1, { incidents: { nextAt: 1000, active: null, blitzUntil: 0 } });
    expect(reduce(early, { type: "tick", now: 2000 }).incidents.active).toBeNull();
    let g = atGate(2);
    g = { ...g, incidents: { nextAt: 1000, active: null, blitzUntil: 0 } };
    g = reduce(g, { type: "bossStart", now: 0 });
    expect(reduce(g, { type: "tick", now: 2000 }).incidents.active).toBeNull();
  });

  it("one appears at its time and the next is 90–180 s later", () => {
    const s = reduce(base(), { type: "tick", now: 1000 });
    expect(s.incidents.active).not.toBeNull();
    expect(s.incidents.nextAt - 1000).toBeGreaterThanOrEqual(90_000);
    expect(s.incidents.nextAt - 1000).toBeLessThanOrEqual(180_000);
  });

  it("the Golden Knight starts Blitz: production and boards ×5 for 30 s", () => {
    const s = { ...base(), lastSeen: 1000, incidents: { nextAt: 1e9, active: { kind: "goldenKnight" as const, startedAt: 0, endsAt: 12_000 }, blitzUntil: 0 } };
    const c = reduce(s, { type: "goldenKnightCatch", now: 1000 });
    expect(c.incidents.active).toBeNull();
    expect(c.incidents.blitzUntil).toBe(31_000);
    expect(c.stats.goldenKnights).toBe(1);
    const normal = reduce({ ...s, incidents: { ...s.incidents, active: null } }, { type: "tick", now: 2000 });
    const fast = reduce(c, { type: "tick", now: 2000 });
    expect(fast.stock.pawn).toBeCloseTo(normal.stock.pawn * BLITZ_FACTOR);
    // A board started during Blitz runs five times faster.
    const r = recipeOf(2);
    const armed = { ...fast, stock: stockOf({ pawn: r.pawn, knight: r.knight, bishop: r.bishop }) };
    expect(reduce(armed, { type: "attack", board: 0, now: 2000 }).boards[0].attack!.durationMs).toBe(4000 / BLITZ_FACTOR);
    expect(reduce(s, { type: "goldenKnightCatch", now: 13_000 })).toBe(s);
  });

  it("a Brilliancy: open, then solved pays a burst of checkmates (never past the gate)", () => {
    const offered = { kind: "brilliancy" as const, board: 0, phase: "offered" as const, startedAt: 0, endsAt: 20_000, puzzleSeed: 7 };
    const s = { ...base(), incidents: { nextAt: 1e9, active: offered, blitzUntil: 0 } };
    expect(reduce(s, { type: "brilliancyResult", solved: true, now: 0 })).toBe(s);
    const open = reduce(s, { type: "brilliancyOpen", now: 1000 });
    expect(open.incidents.active).toMatchObject({ phase: "open", endsAt: 31_000 });
    const solved = reduce(open, { type: "brilliancyResult", solved: true, now: 5000 });
    expect(solved.mates - s.mates).toBeGreaterThanOrEqual(5);
    expect(solved.gold).toBeGreaterThan(s.gold);
    expect(solved.stats.brilliancySolved).toBe(1);
    const nearGate = { ...open, mates: 998 };
    expect(reduce(nearGate, { type: "brilliancyResult", solved: true, now: 5000 }).mates).toBe(1000);
    const wrong = reduce(open, { type: "brilliancyResult", solved: false, now: 5000 });
    expect(wrong.mates).toBe(s.mates);
    expect(wrong.stats.brilliancyFailed).toBe(1);
    // Ignored: gone after 20 s without a trace; an open puzzle that runs out counts as failed.
    expect(reduce(s, { type: "tick", now: 20_000 }).incidents.active).toBeNull();
    const timedOut = reduce(open, { type: "tick", now: 31_000 });
    expect(timedOut.incidents.active).toBeNull();
    expect(timedOut.stats.brilliancyFailed).toBe(1);
  });

  it("Zugzwang freezes one workshop for 45 s; five clicks break it", () => {
    const z = { kind: "zugzwang" as const, piece: "pawn" as const, boss: "bianca" as const, startedAt: 0, endsAt: 45_000, clicksLeft: 5 };
    const s = { ...base(), incidents: { nextAt: 1e9, active: z, blitzUntil: 0 } };
    const frozen = reduce(s, { type: "tick", now: 1000 });
    expect(frozen.stock.pawn).toBe(0);
    expect(frozen.stock.knight).toBeGreaterThan(0);
    let b = frozen;
    for (let i = 0; i < 4; i++) b = reduce(b, { type: "breakFreeze", now: 1000 });
    expect(b.incidents.active).toMatchObject({ clicksLeft: 1 });
    b = reduce(b, { type: "breakFreeze", now: 1000 });
    expect(b.incidents.active).toBeNull();
    expect(reduce(b, { type: "tick", now: 2000 }).stock.pawn).toBeGreaterThan(0);
    expect(reduce(s, { type: "tick", now: 45_000 }).incidents.active).toBeNull();
  });
});

describe("time", () => {
  it("a tick credits at most one capped step and never runs backwards", () => {
    const s = makeState({ workshops: { ...makeState().workshops, pawn: 1 } });
    const long = reduce(s, { type: "tick", now: 10 * MAX_TICK_MS });
    const capped = reduce(s, { type: "tick", now: MAX_TICK_MS });
    expect(long.stock.pawn).toBeCloseTo(capped.stock.pawn);
    expect(long.stats.timePlayedMs).toBe(MAX_TICK_MS);
    expect(long.lastSeen).toBe(10 * MAX_TICK_MS);
    const back = reduce(long, { type: "tick", now: 5 });
    expect(back.lastSeen).toBe(5);
    expect(back.stock.pawn).toBe(long.stock.pawn);
  });

  it("is the same in one tick or many small ones (within a sub-step)", () => {
    const s = makeState({ workshops: { ...makeState().workshops, pawn: 3 } });
    const one = reduce(s, { type: "tick", now: 5000 });
    const many = tickTo(s, 5000, 100);
    expect(many.stock.pawn).toBeCloseTo(one.stock.pawn);
  });

  it("within a tick, pieces made in the step feed a coached board", () => {
    const s = atLeague(3, { workshops: { pawn: 100, knight: 100, bishop: 100, rook: 100, queen: 0 } });
    const c = { ...s, boards: s.boards.map((b) => ({ ...b, coach: true })) };
    const t = reduce(c, { type: "tick", now: 1000 });
    expect(t.boards.some((b) => b.attack !== null)).toBe(true);
  });
});

describe("offline replay", () => {
  const coached = () =>
    atLeague(3, {
      workshops: { pawn: 40, knight: 10, bishop: 10, rook: 10, queen: 0 },
      boards: [
        { attack: null, queue: 0, coach: true, benched: false },
        { attack: null, queue: 3, coach: false, benched: false },
      ],
    });

  it("replays workshops and coached boards at 50 %, not the manual queue", () => {
    const s = coached();
    const o = reduce(s, { type: "offline", now: 3_600_000 });
    expect(o.offline).toMatchObject({ elapsedMs: 3_600_000, creditedMs: 1_800_000, efficiency: 0.5, capped: false });
    expect(o.mates).toBeGreaterThan(s.mates);
    expect(o.offline!.mates).toBe(o.mates - s.mates);
    expect(o.boards[1].queue).toBe(3);
    expect(o.lastSeen).toBe(3_600_000);
    expect(o.stats.timePlayedMs).toBe(0);
    // Live at full rate produces twice as many pawns in the same factory time.
    const live = tickTo(s, 1_800_000, 1000);
    expect(o.stats.made.pawn).toBeCloseTo(live.stats.made.pawn, -1);
  });

  it("Night Shift raises the rate; at most 8 h count", () => {
    const s = { ...coached(), upgrades: { ...coached().upgrades, nightShift: 5 } };
    const o = reduce(s, { type: "offline", now: 20 * 3_600_000 });
    expect(o.offline).toMatchObject({ efficiency: 1, creditedMs: 8 * 3_600_000, capped: true });
  });

  it("stops at the gate", () => {
    const s = { ...coached(), mates: 4_990 };
    const o = reduce(s, { type: "offline", now: 3_600_000 });
    expect(o.mates).toBe(5_000);
    expect(o.offline!.stoppedAtGate).toBe(true);
  });

  it("ends a fight, an incident and Blitz without a verdict", () => {
    let s = reduce(atGate(2), { type: "bossStart", now: 0 });
    s = { ...s, incidents: { ...s.incidents, blitzUntil: 10_000 } };
    const o = reduce(s, { type: "offline", now: 600_000 });
    expect(o.boss.fight).toBeNull();
    expect(o.stats.bossesLost).toBe(0);
    expect(o.incidents.blitzUntil).toBe(0);
    expect(o.boss.cooldownUntil).toBe(0);
    expect(o.offline!.fightCalledOff).toBe("Bianca Bishop");
    expect(o.toasts).toContainEqual(expect.objectContaining({ kind: "boss", text: "Boss fight called off" }));
  });

  it("gives back the pieces of the strikes of a fight called off", () => {
    let s = reduce(atGate(2), { type: "bossStart", now: 0 });
    const before = s.stock;
    s = reduce(s, { type: "bossStrike", now: 2_000 });
    expect(s.stock.pawn).toBeLessThan(before.pawn);
    // Reloaded a moment later (no report, the toast tells).
    const o = reduce(s, { type: "offline", now: 2_500 });
    expect(o.boss.fight).toBeNull();
    expect(o.stock.pawn).toBeGreaterThanOrEqual(before.pawn);
    expect(o.offline).toBeNull();
    expect(o.toasts.some((t) => t.text === "Boss fight called off")).toBe(true);
  });

  it("a fight saved mid-way and loaded again is called off with its pieces back (the real load path)", () => {
    let s = reduce(atGate(2), { type: "bossStart", now: 0 });
    const before = s.stock.pawn;
    s = reduce(s, { type: "bossStrike", now: 2_000 });
    s = reduce(s, { type: "tick", now: 5_000 });
    const loaded = sanitizeState(JSON.parse(serialize(s)), 5_000)!;
    expect(loaded.boss.fight).toMatchObject({ league: 2, strikes: 1 });
    // Reloaded at once (no time away) and after an hour.
    for (const now of [5_000, 3_600_000]) {
      const o = reduce(loaded, { type: "offline", now });
      expect(o.boss.fight).toBeNull();
      expect(o.stats.bossesLost).toBe(0);
      expect(o.boss.cooldownUntil).toBe(0);
      expect(o.stock.pawn).toBeGreaterThanOrEqual(before);
      expect(o.toasts.some((t) => t.text === "Boss fight called off")).toBe(true);
    }
  });

  it("Blitz caught before closing counts for its time left", () => {
    const s = coached();
    const withBlitz = { ...s, incidents: { ...s.incidents, blitzUntil: 60_000 } };
    const a = reduce(s, { type: "offline", now: 3_600_000 });
    const b = reduce(withBlitz, { type: "offline", now: 3_600_000 });
    expect(b.stats.made.pawn).toBeGreaterThan(a.stats.made.pawn);
    expect(b.incidents.blitzUntil).toBe(0);
  });

  it("the report says what ran on its own", () => {
    const o = reduce(coached(), { type: "offline", now: 3_600_000 });
    expect(o.offline).toMatchObject({ coachedBoards: 1, workshops: 70, fightCalledOff: null });
    const bare = reduce(makeState(), { type: "offline", now: 3_600_000 });
    expect(bare.offline).toMatchObject({ coachedBoards: 0, workshops: 0 });
  });

  it("a short absence is replayed without a report; dismissOffline clears the report", () => {
    const s = coached();
    expect(reduce(s, { type: "offline", now: 30_000 }).offline).toBeNull();
    const o = reduce(s, { type: "offline", now: 3_600_000 });
    expect(reduce(o, { type: "dismissOffline" }).offline).toBeNull();
  });

  it("running attacks keep their remaining time on the real clock", () => {
    const s = makeState({ boards: [{ attack: { endsAt: 3000, durationMs: 4000, mates: 1 }, queue: 0, coach: false, benched: false }] });
    const o = reduce(s, { type: "offline", now: 1000 });
    // 1 s away at 50 %: 0.5 s of factory time passed, 2.5 s of the attack are left.
    expect(o.boards[0].attack!.endsAt).toBe(3500);
  });
});

describe("ceremonies, tutorial, settings, reset", () => {
  it("milestones at 100 and 1,000 checkmates queue a ceremony", () => {
    const s = atLeague(1, { mates: 99, stock: stockOf({ pawn: 3, knight: 1 }) });
    let t = reduce(s, { type: "attack", board: 0, now: 0 });
    t = reduce(t, { type: "tick", now: 4000 });
    expect(t.ceremonies).toEqual([expect.objectContaining({ kind: "milestone", value: 100 })]);
    expect(reduce(t, { type: "ceremonyDone" }).ceremonies).toEqual([]);
  });

  it("the first-minutes coach follows the play: carve, carve, attack, checkmate, carver, ten checkmates", () => {
    let s = createInitialState(0, 1);
    const step = () => TUTORIAL_STEPS[s.tutorial.step];
    expect(step()).toBe("carve");
    s = reduce(s, { type: "carve", now: 0 });
    expect(step()).toBe("carveMore");
    s = reduce(s, { type: "carve", now: 0 });
    expect(step()).toBe("attack");
    s = reduce(s, { type: "attack", board: 0, now: 0 });
    expect(step()).toBe("checkmate");
    s = reduce(s, { type: "tick", now: 4000 });
    expect(step()).toBe("buyCarver");
    s = reduce({ ...s, gold: 100 }, { type: "buyWorkshop", piece: "pawn", amount: 1 });
    expect(step()).toBe("tenMates");
    s = reduce({ ...s, mates: 10 }, { type: "tick", now: 4100 });
    expect(step()).toBe("done");
    expect(reduce(s, { type: "tutorialSkip" })).toBe(s);
    const again = reduce(s, { type: "tutorialRestart" });
    expect(again.tutorial).toEqual({ step: 0, skipped: false });
    const skipped = reduce(again, { type: "tutorialSkip" });
    expect(skipped.tutorial.skipped).toBe(true);
    expect(reduce(skipped, { type: "carve", now: 0 }).tutorial.step).toBe(0);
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
  });

  it("achievements arrive with a toast; dismissToast removes it", () => {
    const s = reduce(makeState(), { type: "carve", now: 0 });
    expect(s.achievements).toContain("first-pawn");
    const toast = s.toasts.find((t) => t.refId === "first-pawn")!;
    expect(toast.kind).toBe("achievement");
    expect(reduce(s, { type: "dismissToast", id: toast.id }).toasts).toHaveLength(s.toasts.length - 1);
  });
});

describe("purity", () => {
  it("never mutates the input state", () => {
    let s = deepFreeze(atGate(3));
    const actions: FactoryAction[] = [
      { type: "tick", now: 1000 },
      { type: "carve", now: 1000 },
      { type: "buyWorkshop", piece: "pawn", amount: 1 },
      { type: "bossStart", now: 1000 },
      { type: "bossStrike", now: 1000 },
      { type: "tick", now: 30_000 },
      { type: "bossLeave", now: 30_000 },
      { type: "offline", now: 999_000 },
      { type: "hireCoach", board: 0 },
    ];
    for (const a of actions) {
      s = deepFreeze(reduce({ ...s, gold: 1e12 }, a));
    }
    expect(s.lastSeen).toBe(999_000);
  });
});
