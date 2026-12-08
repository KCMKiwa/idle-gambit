import { describe, expect, it } from "vitest";
import { BOSSES, PIECES, PRIZE } from "./constants";
import { reduce } from "./reducer";
import { bossRecipeOf, recipeOf, workshopCost } from "./rules";
import {
  benchView,
  blitzView,
  boardPurchase,
  boardViews,
  bossCard,
  bossRecipe,
  bossView,
  bottleneck,
  coachRows,
  ending,
  foremanView,
  gateStatus,
  goldRate,
  incidentView,
  leagueInfo,
  leagueUpView,
  mateRate,
  recipe,
  recipeList,
  recordsView,
  upgradeRows,
  workshopRows,
} from "./selectors";
import { atLeague, makeState, stockOf } from "./testing";

describe("league and recipes", () => {
  it("leagueInfo names the league, the gate and the boss", () => {
    const s = makeState({ mates: 4 });
    expect(leagueInfo(s)).toMatchObject({
      index: 0,
      name: "Park Bench",
      gate: 10,
      matesToGate: 6,
      atGate: false,
      bossId: "pete",
      bossName: "Pete the Pawn-Pusher",
      unlocks: "Knight, board 2",
      hallOfFame: false,
    });
    expect(leagueInfo(s).progress).toBeCloseTo(0.4);
    expect(leagueInfo(atLeague(7, { mates: 999_999 }))).toMatchObject({ gate: 1_000_000, matesToGate: 0, atGate: true, bossName: "The Champion" });
    expect(leagueInfo(atLeague(8))).toMatchObject({ name: "Hall of Fame", gate: null, hallOfFame: true, bossId: null });
  });

  it("recipe and bossRecipe follow the league table", () => {
    expect(recipe(atLeague(4))).toEqual({ pawn: 6, knight: 2, bishop: 1, rook: 1, queen: 1 });
    expect(recipe(atLeague(7))).toEqual({ pawn: 16, knight: 4, bishop: 4, rook: 4, queen: 2 });
    expect(recipe(atLeague(8))).toEqual(recipe(atLeague(7)));
    expect(bossRecipe(atLeague(0))).toEqual({ pawn: 2 * BOSSES[0].factor, knight: 0, bishop: 0, rook: 0, queen: 0 });
    expect(bossRecipe(atLeague(8))).toBeNull();
    expect(recipeList(recipe(atLeague(1)))).toEqual([
      { piece: "pawn", count: 3 },
      { piece: "knight", count: 1 },
    ]);
  });
});

describe("workshops and bench", () => {
  it("rows show locks, costs, affordability, freeze and the bottleneck", () => {
    const s = atLeague(1, {
      gold: workshopCost("pawn", 3) + 1,
      workshops: { pawn: 3, knight: 1, bishop: 0, rook: 0, queen: 0 },
      stock: stockOf({ pawn: 5.7 }),
    });
    const rows = workshopRows(s);
    expect(rows.map((r) => r.piece)).toEqual(PIECES);
    const [pawn, knight, bishop] = rows;
    expect(pawn).toMatchObject({ unlocked: true, stock: 5, count: 3, needed: 3, affordable1: true, affordable10: false, maxCount: 1 });
    expect(bishop).toMatchObject({ unlocked: false, lockReason: "Beat Sir Knightley", needed: 0 });
    // 3 pawn carvers × 0.5 / 3 needed vs 1 stable × 0.3 / 1: knights limit.
    expect(knight.isBottleneck).toBe(true);
    expect(pawn.isBottleneck).toBe(false);
    const frozen = {
      ...s,
      incidents: { nextAt: 0, blitzUntil: 0, active: { kind: "zugzwang" as const, piece: "pawn" as const, boss: "knightley" as const, startedAt: 0, endsAt: 45_000, clicksLeft: 3 } },
    };
    expect(workshopRows(frozen)[0]).toMatchObject({ frozen: true, clicksLeft: 3, rate: 0 });
  });

  it("benchView shows the piece, strokes and options", () => {
    const s = reduce(reduce(atLeague(1), { type: "selectBench", piece: "knight" }), { type: "carve", now: 0 });
    const b = benchView(s);
    expect(b).toMatchObject({ piece: "knight", value: 3, strokes: 1, clickPower: 1, strokesPerClick: 1 });
    expect(b.options.filter((o) => o.unlocked).map((o) => o.piece)).toEqual(["pawn", "knight"]);
  });
});

describe("boards", () => {
  it("board states: idle, running with progress, queued, blocked at the gate", () => {
    let s = makeState({ stock: stockOf({ pawn: 2 }) });
    expect(boardViews(s)[0]).toMatchObject({ status: "idle", canAttack: true, key: "1" });
    s = reduce(s, { type: "attack", board: 0, now: 0 });
    s = reduce(s, { type: "tick", now: 1000 });
    const running = boardViews(s)[0];
    expect(running).toMatchObject({ status: "running", attackMates: 1, canAttack: true });
    expect(running.progress).toBeCloseTo(0.25);
    expect(running.missing).toEqual({ pawn: 2, knight: 0, bishop: 0, rook: 0, queen: 0 });
    s = reduce(s, { type: "attack", board: 0, now: 1000 });
    s = reduce(s, { type: "tick", now: 4000 });
    expect(boardViews(s)[0]).toMatchObject({ status: "queued", queue: 1, canAttack: false });
    const gate = { ...makeState({ mates: 10, stock: stockOf({ pawn: 50 }) }) };
    expect(boardViews(gate)[0]).toMatchObject({ status: "blocked", canAttack: false });
  });

  it("boardPurchase explains the cap", () => {
    expect(boardPurchase(makeState())).toMatchObject({ owned: 1, cap: 1, reason: "league", reasonText: "Beat Pete the Pawn-Pusher to unlock board 2" });
    const l1 = { ...atLeague(1), boards: atLeague(1).boards.slice(0, 1) };
    expect(boardPurchase(l1)).toMatchObject({ reason: "gold", canBuy: false });
    expect(boardPurchase({ ...l1, gold: 1e9 })).toMatchObject({ reason: null, canBuy: true });
    expect(boardPurchase(atLeague(8))).toMatchObject({ owned: 8, reason: "max", nextCost: null });
  });
});

describe("upgrades, coaches, foreman", () => {
  it("upgradeRows lists the affordable first and names requirements", () => {
    const rows = upgradeRows(atLeague(1, { gold: 1e9 }));
    expect(rows[0].affordable).toBe(true);
    const firstLocked = rows.findIndex((r) => !r.available);
    expect(rows.slice(0, firstLocked).every((r) => r.available)).toBe(true);
    // The Opening Tree: Sharper Chisel is cheap from the Park Bench on; More Tables waits for the
    // Faster Clocks (its parent node), then for the Chess Café.
    expect(rows.find((r) => r.id === "chisel")!.requirement).toBeNull();
    const park = makeState({ gold: 1e9 });
    expect(upgradeRows(park).find((r) => r.id === "tables")!.requirement).toBe("Needs Faster Clocks");
    const clocked = makeState({ gold: 1e9, upgrades: { ...park.upgrades, clocks: 1 } });
    expect(upgradeRows(clocked).find((r) => r.id === "tables")!.requirement).toBe("Needs Chess Café");
    expect(rows.some((r) => r.id === "tools-bishop")).toBe(false);
    expect(rows.some((r) => r.id === "tools-knight")).toBe(true);
    expect(upgradeRows(atLeague(1)).find((r) => r.id === "tools-pawn")!.requirement).toBe("Needs Overtime: Pawns");
    const tools = upgradeRows(atLeague(1, { upgrades: { ...park.upgrades, "overtime-pawn": 1 } })).find((r) => r.id === "tools-pawn")!;
    expect(tools.requirement).toBe("Needs 10 Pawn Carvers");
  });

  it("coachRows and foremanView are locked until their league", () => {
    expect(coachRows(makeState())).toMatchObject({ unlocked: false, lockText: "Beat Bianca Bishop" });
    const c = coachRows(atLeague(3, { gold: 1e12 }));
    expect(c.unlocked).toBe(true);
    expect(c.rows.every((r) => r.canHire)).toBe(true);
    expect(foremanView(atLeague(4))).toMatchObject({ unlocked: false, lockText: "Beat Queenie Gambit" });
    expect(foremanView(atLeague(5, { workshops: { pawn: 9, knight: 9, bishop: 9, rook: 9, queen: 0 } }))).toMatchObject({ unlocked: true, target: "queen" });
  });
});

describe("rates", () => {
  it("mateRate is the lower of workshops and boards; goldRate is 0 at the gate", () => {
    const s = makeState({ workshops: { ...makeState().workshops, pawn: 4 } });
    // 4 carvers × 0.5/s = 2 pawns/s = 1 checkmate/s, but one board plays 0.25/s.
    expect(mateRate(s)).toBeCloseTo(0.25);
    expect(bottleneck(s)).toEqual({ kind: "boards" });
    const slow = makeState({ workshops: { ...makeState().workshops, pawn: 0 } });
    expect(mateRate(slow)).toBe(0);
    expect(bottleneck(slow)).toEqual({ kind: "piece", piece: "pawn" });
    expect(goldRate(s)).toBeCloseTo(0.25 * PRIZE[0]);
    expect(goldRate({ ...s, mates: 10 })).toBe(0);
  });
});

describe("boss", () => {
  it("gateStatus and bossCard before the fight", () => {
    const f = BOSSES[0].factor;
    const s = makeState({ mates: 10, stock: stockOf({ pawn: 2 * f * 3 + 1 }) });
    expect(gateStatus(s)).toMatchObject({ atGate: true, canChallenge: true, bossShortName: "Pete" });
    expect(bossCard(s)).toMatchObject({ bossId: "pete", hits: 5, strikesInStock: 3, strikesNeeded: 5, canChallenge: true, finalMove: false });
    expect(bossCard(atLeague(7))).toMatchObject({ strikesNeeded: 19, finalMove: true, name: "The Champion" });
    const cooling = { ...s, boss: { fight: null, cooldownUntil: 5000 } };
    expect(gateStatus(cooling)).toMatchObject({ canChallenge: false, cooldownMs: 5000 });
  });

  it("bossView during the fight", () => {
    let s = makeState({ mates: 10, stock: stockOf({ pawn: bossRecipeOf(0).pawn * 10 }) });
    s = reduce(s, { type: "bossStart", now: 0 });
    s = reduce(s, { type: "bossStrike", now: 0 });
    s = reduce(s, { type: "tick", now: 600 });
    const v = bossView(s)!;
    expect(v).toMatchObject({ bossId: "pete", phase: "fight", hitsLeft: 5, strikeInAir: true, canStrike: false, strikesInStock: 9 });
    expect(v.strikeProgress).toBeCloseTo(0.5);
    expect(v.fuseLeftMs).toBe(BOSSES[0].fuseMs - 600);
    expect(bossView(makeState())).toBeNull();
  });
});

describe("incidents", () => {
  it("incidentView for each incident and blitzView", () => {
    const base = atLeague(2, { lastSeen: 5000 });
    expect(incidentView(base)).toBeNull();
    const gk = { ...base, incidents: { nextAt: 0, blitzUntil: 9000, active: { kind: "goldenKnight" as const, startedAt: 0, endsAt: 10_000 } } };
    expect(incidentView(gk)).toMatchObject({ kind: "goldenKnight", totalMs: 10_000, msLeft: 5000, progress: 0.5 });
    expect(blitzView(gk)).toEqual({ active: true, msLeft: 4000, factor: 5, totalMs: 30_000 });
    const br = { ...base, incidents: { nextAt: 0, blitzUntil: 0, active: { kind: "brilliancy" as const, board: 1, phase: "offered" as const, startedAt: 0, endsAt: 20_000, puzzleSeed: 3 } } };
    const v = incidentView(br);
    expect(v).toMatchObject({ kind: "brilliancy", board: 1, rewardMates: 5, puzzleSeed: 3 });
    expect(boardViews(br)[1].brilliancy).toBe(true);
    const z = { ...base, incidents: { nextAt: 0, blitzUntil: 0, active: { kind: "zugzwang" as const, piece: "knight" as const, boss: "bianca" as const, startedAt: 0, endsAt: 45_000, clicksLeft: 5 } } };
    expect(incidentView(z)).toMatchObject({ kind: "zugzwang", line: "Your knights are going nowhere.", bossName: "Bianca Bishop", clicksLeft: 5 });
  });
});

describe("records and the end", () => {
  it("recordsView counts and lists the ladder", () => {
    const s = atLeague(3, { stats: { ...makeState().stats, made: { pawn: 10.5, knight: 2, bishop: 0, rook: 0, queen: 0 } } });
    const r = recordsView(s);
    expect(r.piecesMade).toBe(12);
    expect(r.ladder).toHaveLength(8);
    expect(r.ladder.filter((l) => l.beaten)).toHaveLength(3);
    expect(r.ladder[3].current).toBe(true);
    expect(r.achievements.length).toBeGreaterThanOrEqual(20);
  });

  it("ending reports the victory", () => {
    expect(ending(makeState()).won).toBe(false);
    const won = atLeague(8, { wonAtMs: 12_345 });
    expect(ending(won)).toMatchObject({ won: true, wonAtMs: 12_345, mates: 1_000_000, target: 1_000_000 });
  });

  it("every selector copes with a Hall of Fame state", () => {
    const s = atLeague(8, { stock: stockOf({ pawn: 100, knight: 30, bishop: 30, rook: 30, queen: 10 }) });
    expect(boardViews(s)).toHaveLength(8);
    expect(gateStatus(s).atGate).toBe(false);
    expect(bossCard(s)).toBeNull();
    expect(recipe(s)).toEqual(recipeOf(7));
  });
});

describe("drama view models (boss arena, incidents, ceremonies)", () => {
  it("bossView lists the stock one strike uses and what is short", () => {
    const cost = bossRecipeOf(1);
    let s = atLeague(1, { mates: 100, stock: stockOf({ pawn: cost.pawn * 3 + 0.5, knight: cost.knight - 1 }) });
    s = reduce(s, { type: "bossStart", now: 0 });
    const v = bossView(s)!;
    expect(v.strikeStock).toEqual([
      { piece: "pawn", stock: cost.pawn * 3, cost: cost.pawn, short: false },
      { piece: "knight", stock: cost.knight - 1, cost: cost.knight, short: true },
    ]);
    expect(v.strikeMissing).toEqual(["knight"]);
    expect(v.canStrike).toBe(false);
  });

  it("incidentView carries the start time", () => {
    const base = atLeague(2, { lastSeen: 5000 });
    const gk = { ...base, incidents: { nextAt: 0, blitzUntil: 0, active: { kind: "goldenKnight" as const, startedAt: 1200, endsAt: 13_200 } } };
    expect(incidentView(gk)).toMatchObject({ startedAt: 1200 });
    const z = { ...base, incidents: { nextAt: 0, blitzUntil: 0, active: { kind: "zugzwang" as const, piece: "rook" as const, boss: "zug" as const, startedAt: 4000, endsAt: 49_000, clicksLeft: 5 } } };
    expect(incidentView(z)).toMatchObject({ startedAt: 4000, msLeft: 44_000 });
  });

  it("leagueUpView names the league, the beaten boss and the unlocks with the fame", () => {
    expect(leagueUpView(1)).toEqual({ league: 1, name: "Chess Café", bossId: "pete", unlocks: ["Knight", "Board 2"] });
    expect(leagueUpView(2).unlocks).toEqual(["Bishop", "Board 3", "Incidents"]);
    expect(leagueUpView(4)).toMatchObject({ name: "National Open", bossId: "rosa", unlocks: ["Queen", "Board 5", "Fame: all production ×1.1"] });
    expect(leagueUpView(7).unlocks).toEqual(["Board 8", "Fame: all production ×1.5"]);
    expect(leagueUpView(8)).toMatchObject({ name: "Hall of Fame", bossId: "champion" });
    expect(leagueUpView(0)).toMatchObject({ bossId: null, unlocks: [] });
  });

  it("ending counts the blocked checks", () => {
    const s = atLeague(8, { wonAtMs: 1000, stats: { ...makeState().stats, checksBlocked: 31 } });
    expect(ending(s).checksBlocked).toBe(31);
  });
});
