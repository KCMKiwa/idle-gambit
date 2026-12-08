import { describe, expect, it } from "vitest";
import { BLITZ_MS, BLUNDER_INCOME_S, GOLDEN_KNIGHT_HOP_MS, HOME_SQUARES, PRIZE, TEMPO_GAIN, squareOf } from "./constants";
import { knightSquares } from "./board";
import { reduce } from "./reducer";
import {
  armyPowerOf,
  captureGoldOf,
  coachWinRateOf,
  handPowerOf,
  prizeOf,
  rematchMsOf,
  simulOf,
  tempoGoldMult,
} from "./rules";
import { cloneState } from "./state";
import { atLeague, makeState, tickTo, withBlack, withLevels } from "./testing";
import type { BlackKind, FactoryState, Incident, PieceId } from "./types";

const sq = squareOf;
const hit = (s: FactoryState, square: string, now = s.lastSeen) => reduce(s, { type: "hit", square: sq(square), now });
const on = (s: FactoryState, square: string) => s.game.black.find((b) => b.square === sq(square));
const black = (s: FactoryState, pieces: [BlackKind, string, number][]) => withBlack(s, pieces.map(([k, square, hp]) => [k, sq(square), hp] as const));

/** The army of `upgrades` moved to these squares, acting first at `at` (in order). */
function placeArmy(s: FactoryState, squares: string[], at = s.lastSeen + 100): FactoryState {
  const d = cloneState(s);
  d.army.forEach((w, i) => {
    if (i < squares.length) w.square = sq(squares[i]);
    w.nextMoveAt = i < squares.length ? at + i : Infinity;
  });
  return d;
}

function withIncident(s: FactoryState, incident: Incident): FactoryState {
  const d = cloneState(s);
  d.incidents.active = incident;
  return d;
}

describe("the hand (SPEC §15.3)", () => {
  it("a hit deals hand power to the piece on the square; an empty square does nothing", () => {
    const s = black(makeState(), [
      ["king", "e8", 10],
      ["pawn", "e7", 5],
    ]);
    const t = hit(s, "e7");
    expect(on(t, "e7")!.hp).toBe(4);
    expect(t.stats.hits).toBe(1);
    expect(t.stats.handDamage).toBe(1);
    expect(t.flashes.at(-1)).toMatchObject({ kind: "hit", square: sq("e7"), damage: 1, blocked: false, by: "hand" });
    expect(hit(s, "e4")).toBe(s);
  });

  it("the guarded king takes no damage; Back-Rank Weakness exposes him earlier", () => {
    const s = black(makeState(), [
      ["king", "e8", 3],
      ["pawn", "e7", 5],
    ]);
    const t = hit(s, "e8");
    expect(on(t, "e8")!.hp).toBe(3);
    expect(t.flashes.at(-1)).toMatchObject({ kind: "hit", blocked: true });
    const exposed = hit(withLevels(s, { backRank: 1 }), "e8");
    expect(on(exposed, "e8")!.hp).toBe(2);
  });

  it("a capture pays the piece's gold (× Tempo) at once; the king's last guard point is checkmate", () => {
    const s = black(makeState({ gold: 0 }), [
      ["king", "e8", 1],
      ["pawn", "e7", 1],
    ]);
    const t = hit(s, "e7");
    expect(on(t, "e7")).toBeUndefined();
    expect(t.gold).toBeCloseTo(captureGoldOf(s, "pawn") * tempoGoldMult(s, TEMPO_GAIN.hit));
    expect(t.stats.handCaptures).toBe(1);
    expect(t.flashes.some((f) => f.kind === "capture" && f.piece === "pawn" && f.by === "hand")).toBe(true);
    const m = hit(t, "e8");
    expect(m.mates).toBe(1);
    expect(m.stats.games).toBe(1);
    expect(m.game.phase).toBe("won");
    expect(m.game.rematchAt).toBe(rematchMsOf(m));
    expect(m.gold - t.gold).toBeGreaterThan(captureGoldOf(s, "king") + prizeOf(s));
    expect(m.flashes.at(-1)).toMatchObject({ kind: "checkmate", mates: 1, by: "hand", boss: false });
  });

  it("a checkmate counts Simul times and pays Simul prizes; the counter stops at the gate", () => {
    const s = black(withLevels(atLeague(2, { mates: 998, gold: 0 }), { queue: 1 }), [["king", "e8", 1]]);
    expect(simulOf(s)).toBe(4);
    const t = hit(s, "e8");
    expect(t.mates).toBe(1_000);
    expect(t.gold).toBeGreaterThanOrEqual(4 * PRIZE[2]);
    // At the gate games go on and pay gold.
    const u = hit(black(t, [["king", "e8", 1]]), "e8");
    expect(u.mates).toBe(1_000);
    expect(u.gold).toBeGreaterThan(t.gold);
  });

  it("the next game comes after the rematch pause, a new position with the army back home", () => {
    const s = withLevels(black(makeState(), [["king", "e8", 1]]), { "recruit-pawn": 1 });
    const moved = placeArmy(s, ["e4"], 1e9);
    const m = hit(moved, "e8");
    const pause = rematchMsOf(m);
    expect(reduce(m, { type: "tick", now: pause - 1 }).game.phase).toBe("won");
    const n = reduce(m, { type: "tick", now: pause });
    expect(n.game.phase).toBe("play");
    expect(n.game.gameNo).toBe(m.game.gameNo + 1);
    expect(n.game.black.filter((b) => b.kind === "king")).toHaveLength(1);
    expect(n.army[0].square).toBe(HOME_SQUARES.pawn[0]);
  });

  it("Brilliant hits from league 2: about 3 % of hits deal (and pay) twice", () => {
    const run = (s: FactoryState) => {
      let t = black(s, [
        ["king", "e8", 1e12],
        ["pawn", "e7", 1e12],
      ]);
      for (let i = 0; i < 2_000; i++) t = hit(t, "e7");
      return t;
    };
    expect(run(makeState()).stats.brilliants).toBe(0);
    const t = run(atLeague(2));
    expect(t.stats.brilliants).toBeGreaterThan(20);
    expect(t.stats.brilliants).toBeLessThan(120);
    const lost = 1e12 - on(t, "e7")!.hp;
    expect(lost).toBeCloseTo((2_000 + t.stats.brilliants) * handPowerOf(t), 0);
  });

  it("Zwischenzug: some hits land twice", () => {
    let t = black(withLevels(makeState(), { zwischenzug: 3 }), [
      ["king", "e8", 1e12],
      ["pawn", "e7", 1e12],
    ]);
    for (let i = 0; i < 1_000; i++) t = hit(t, "e7");
    const twice = 1e12 - on(t, "e7")!.hp - 1_000;
    expect(twice).toBeGreaterThan(100);
    expect(twice).toBeLessThan(200);
  });

  it("Fork strikes the most valuable pieces a knight's move away", () => {
    const s = black(withLevels(makeState(), { fork: 1 }), [
      ["king", "e8", 99],
      ["pawn", "e4", 10],
      ["knight", "f6", 10],
      ["pawn", "d6", 10],
    ]);
    const t = hit(s, "e4");
    expect([on(t, "e4")!.hp, on(t, "f6")!.hp, on(t, "d6")!.hp]).toEqual([9, 9, 10]);
    expect(t.flashes.some((f) => f.kind === "hit" && f.trick === "fork")).toBe(true);
  });

  it("Skewer hits the piece behind on the file, Long Reach the neighbours", () => {
    const s = black(makeState(), [
      ["king", "e8", 99],
      ["pawn", "e4", 10],
      ["pawn", "e6", 10],
      ["pawn", "d5", 10],
      ["pawn", "a4", 10],
    ]);
    const skewer = hit(withLevels(s, { skewer: 2 }), "e4");
    expect(on(skewer, "e6")!.hp).toBeCloseTo(9.5);
    expect(on(skewer, "d5")!.hp).toBe(10);
    const reach = hit(withLevels(s, { doubledPawns: 2 }), "e4");
    expect(on(reach, "d5")!.hp).toBeCloseTo(9.9);
    expect(on(reach, "e6")!.hp).toBe(10);
    expect(on(reach, "a4")!.hp).toBe(10);
  });

  it("Discovered Attack: a hand capture also strikes another piece", () => {
    const s = black(withLevels(makeState(), { discovered: 1 }), [
      ["king", "e8", 99],
      ["pawn", "e4", 1],
      ["pawn", "a6", 10],
    ]);
    const t = hit(s, "e4");
    expect(on(t, "a6")!.hp).toBe(9);
  });

  it("a golden piece pays ten times the gold", () => {
    const s = cloneState(
      black(makeState({ gold: 0 }), [
        ["king", "e8", 9],
        ["rook", "e7", 1],
      ]),
    );
    s.game.black[1].golden = true;
    const t = hit(s, "e7");
    expect(t.gold).toBeCloseTo(captureGoldOf(s, "rook") * 10 * tempoGoldMult(s, TEMPO_GAIN.hit));
  });
});

describe("the army (SPEC §15.4)", () => {
  const pawns = (s: FactoryState, n = 1) => withLevels(s, { "recruit-pawn": n });

  it("a pawn takes diagonally forward; a capture moves it onto the square", () => {
    const s = placeArmy(
      black(pawns(makeState()), [
        ["king", "e8", 99],
        ["pawn", "d3", 1],
      ]),
      ["e2"],
    );
    const t = reduce(s, { type: "tick", now: 100 });
    expect(on(t, "d3")).toBeUndefined();
    expect(t.army[0].square).toBe(sq("d3"));
    expect(t.stats.armyCaptures).toBe(1);
    expect(t.stats.armyDamage).toBe(1);
    expect(t.flashes.some((f) => f.kind === "strike" && f.captured && f.to === sq("d3"))).toBe(true);
  });

  it("target order: a capture first, then the exposed king, then the most valuable", () => {
    const base = placeArmy(pawns(makeState()), ["e4"]);
    const power = armyPowerOf(base, "pawn");
    const tick = (s: FactoryState) => reduce(s, { type: "tick", now: 100 });
    const valuable = tick(
      black(base, [
        ["king", "a8", 99],
        ["pawn", "d5", 100],
        ["knight", "f5", 100],
      ]),
    );
    expect([on(valuable, "d5")!.hp, on(valuable, "f5")!.hp]).toEqual([100, 100 - power]);
    const capture = tick(
      black(base, [
        ["king", "a8", 99],
        ["pawn", "d5", power],
        ["knight", "f5", 100],
      ]),
    );
    expect(on(capture, "d5")).toBeUndefined();
    const king = tick(
      black(withLevels(base, { backRank: 1 }), [
        ["king", "f5", 100],
        ["queen", "d5", 100],
      ]),
    );
    expect(on(king, "f5")!.hp).toBe(100 - power);
  });

  it("with nothing to strike a piece moves where it attacks; a pawn steps forward", () => {
    const s = placeArmy(
      black(pawns(makeState()), [
        ["king", "a8", 99],
        ["pawn", "d4", 99],
      ]),
      ["e2"],
    );
    expect(reduce(s, { type: "tick", now: 100 }).army[0].square).toBe(sq("e3"));
    const lonely = placeArmy(black(pawns(makeState()), [["king", "a8", 99], ["pawn", "h6", 99]]), ["e2"]);
    expect(reduce(lonely, { type: "tick", now: 100 }).army[0].square).toBe(sq("e3"));
    const knight = placeArmy(
      black(withLevels(atLeague(1), { "recruit-knight": 1 }), [
        ["king", "a8", 99],
        ["pawn", "e5", 99],
      ]),
      [],
    );
    const k = cloneState(knight);
    const w = k.army.find((p) => p.kind === "knight")!;
    w.square = sq("g1");
    w.nextMoveAt = 100;
    expect(reduce(k, { type: "tick", now: 100 }).army.find((p) => p.kind === "knight")!.square).toBe(sq("f3"));
  });

  it("a pawn on the last rank goes home; with Promotion it plays as a queen", () => {
    const s = placeArmy(
      black(pawns(makeState()), [
        ["king", "a8", 99],
        ["pawn", "h3", 99],
      ]),
      ["e7"],
    );
    const up = reduce(s, { type: "tick", now: 100 });
    expect(up.army[0].square).toBe(sq("e8"));
    const home = reduce(up, { type: "tick", now: 2_200 });
    expect(home.army[0].square).toBe(HOME_SQUARES.pawn[0]);
    const queen = reduce(withLevels(s, { promotion: 1 }), { type: "tick", now: 100 });
    expect(queen.army[0]).toMatchObject({ square: sq("e8"), promoted: true });
    expect(queen.flashes.some((f) => f.kind === "move" && f.promoted)).toBe(true);
  });

  it("the army mates an exposed king by itself", () => {
    const s = placeArmy(black(pawns(makeState({ gold: 0 })), [["king", "e8", 1]]), ["d7"]);
    const t = reduce(s, { type: "tick", now: 100 });
    expect(t.mates).toBe(1);
    expect(t.flashes.find((f) => f.kind === "checkmate")).toMatchObject({ by: "army" });
  });

  it("the Ghost Hand hits by itself once bought", () => {
    const s = black(withLevels(atLeague(1, { gold: 1e9 }), { chisel: 1, touchMove: 1 }), [
      ["king", "e8", 1e6],
      ["pawn", "e7", 1e6],
    ]);
    const bought = reduce(s, { type: "buyNode", id: "second", amount: 1 });
    expect(bought.game.ghostAt).toBe(2_000);
    const t = tickTo(bought, 4_100, 1_000);
    expect(t.stats.ghostDamage).toBeCloseTo(2 * handPowerOf(t));
    expect(t.flashes.some((f) => f.kind === "hit" && f.by === "ghost")).toBe(true);
  });
});

describe("coaches and sponsors (SPEC §15.5)", () => {
  it("a coach board wins at its rate and scores like a checkmate", () => {
    const s = withLevels(atLeague(3), { coaches: 1, "recruit-pawn": 8, "power-pawn": 7 });
    const rate = coachWinRateOf(s);
    expect(rate).toBeGreaterThan(0.05);
    const t = tickTo(s, 60_000, 1_000);
    expect(t.coaches).toHaveLength(1);
    expect(t.coaches[0].wins).toBeGreaterThanOrEqual(Math.floor(60 * rate) - 2);
    expect(t.coaches[0].wins).toBeLessThanOrEqual(Math.ceil(60 * rate) + 1);
    expect(t.stats.coachGames).toBe(t.coaches[0].wins);
    expect(t.mates - s.mates).toBeGreaterThanOrEqual(t.coaches[0].wins);
  });

  it("sponsors pay a share of the prize every second, at the gate too", () => {
    const s = black(withLevels(makeState({ mates: 10, gold: 0 }), { sponsors: 1 }), [["king", "e8", 1]]);
    const t = tickTo(s, 10_000, 1_000);
    expect(t.gold).toBeCloseTo(0.05 * PRIZE[0] * 10);
  });
});

describe("incidents (SPEC §15.7)", () => {
  it("none before league 2; from league 2 one appears on a free square of ranks 3–6", () => {
    expect(tickTo(atLeague(1), 300_000, 1_000).incidents.active).toBeNull();
    let s = atLeague(2);
    let found: Incident | null = null;
    for (let t = 1_000; t <= 300_000 && !found; t += 1_000) {
      s = reduce(s, { type: "tick", now: t });
      found = s.incidents.active;
    }
    expect(found).not.toBeNull();
    expect(found!.square).toBeGreaterThanOrEqual(16);
    expect(found!.square).toBeLessThan(48);
    expect(s.game.black.some((b) => b.square === found!.square)).toBe(false);
  });

  it("the Golden Knight hops in L-moves; a hit on it starts Blitz (gold ×5, army ×2)", () => {
    const s = withIncident(black(makeState({ gold: 0 }), [["king", "e8", 9], ["pawn", "e7", 1]]), {
      kind: "goldenKnight",
      square: sq("e4"),
      startedAt: 0,
      endsAt: 8_000,
      nextHopAt: GOLDEN_KNIGHT_HOP_MS,
    });
    const hopped = reduce(s, { type: "tick", now: GOLDEN_KNIGHT_HOP_MS });
    expect(knightSquares(sq("e4"))).toContain(hopped.incidents.active!.square);
    const caught = hit(s, "e4", 100);
    expect(caught.incidents.active).toBeNull();
    expect(caught.incidents.blitzUntil).toBe(100 + BLITZ_MS);
    expect(caught.stats.goldenKnights).toBe(1);
    const paid = hit(caught, "e7", 200);
    expect(paid.gold).toBeCloseTo(captureGoldOf(s, "pawn") * 5 * tempoGoldMult(s, paid.tempo.value - TEMPO_GAIN.capture));
    const ended = tickTo(s, 8_000, 500);
    expect(ended.incidents.active).toBeNull();
  });

  it("Blunder!: taking the hanging queen pays 30 s of income", () => {
    const s = withIncident(makeState({ gold: 0, income: { rate: 10, mark: 0 } }), { kind: "blunder", square: sq("e4"), startedAt: 0, endsAt: 4_000 });
    const t = hit(s, "e4", 0);
    expect(t.gold).toBeCloseTo(BLUNDER_INCOME_S * 10);
    expect(t.stats.blunders).toBe(1);
    expect(t.incidents.active).toBeNull();
  });

  it("a Brilliancy: the marker opens the puzzle; solved pays checkmates, never past the gate", () => {
    const s = withIncident(atLeague(2), { kind: "brilliancy", square: sq("e4"), phase: "offered", startedAt: 0, endsAt: 20_000, puzzleSeed: 7 });
    const open = hit(s, "e4", 100);
    expect(open.incidents.active).toMatchObject({ kind: "brilliancy", phase: "open" });
    expect(reduce(s, { type: "brilliancyOpen", now: 100 }).incidents.active).toMatchObject({ phase: "open" });
    const solved = reduce(open, { type: "brilliancyResult", solved: true, now: 5_000 });
    expect(solved.mates - open.mates).toBe(5);
    expect(solved.stats.brilliancySolved).toBe(1);
    expect(solved.incidents.active).toBeNull();
    const failed = reduce(open, { type: "brilliancyResult", solved: false, now: 5_000 });
    expect(failed.stats.brilliancyFailed).toBe(1);
    expect(failed.mates).toBe(open.mates);
    const nearGate = { ...open, mates: 998 };
    expect(reduce(nearGate, { type: "brilliancyResult", solved: true, now: 5_000 }).mates).toBe(1_000);
  });
});

describe("time", () => {
  const busy = () => withLevels(atLeague(3), { coaches: 2, sponsors: 1, "recruit-pawn": 8, "recruit-knight": 2, "power-pawn": 3, second: 2, chisel: 3 });

  it("one big tick plays the same events as many small ones", () => {
    const s = busy();
    const small = tickTo(s, 30_000, 100);
    const big = reduce(s, { type: "tick", now: 30_000 });
    expect(big.mates).toBe(small.mates);
    expect(big.stats.games).toBe(small.stats.games);
    expect(big.stats.armyDamage).toBeCloseTo(small.stats.armyDamage, 3);
    expect(big.gold).toBeCloseTo(small.gold, 3);
  });

  it("a gap over a minute is not played: the board's timers move on", () => {
    const s = busy();
    const t = reduce(s, { type: "tick", now: 10 * 60_000 });
    expect(t.stats.timePlayedMs).toBe(60_000);
    expect(t.lastSeen).toBe(10 * 60_000);
  });

  it("a clock going backwards re-anchors without crediting anything", () => {
    const s = tickTo(busy(), 5_000, 1_000);
    const t = reduce(s, { type: "tick", now: 1_000 });
    expect(t.lastSeen).toBe(1_000);
    expect(t.mates).toBe(s.mates);
    expect(t.gold).toBe(s.gold);
    expect(t.army.map((w) => w.nextMoveAt)).toEqual(s.army.map((w) => w.nextMoveAt - 4_000));
  });
});

describe("pieces of every kind act (one run per kind)", () => {
  const kinds: [PieceId, number, string][] = [
    ["knight", 1, "recruit-knight"],
    ["bishop", 2, "recruit-bishop"],
    ["rook", 3, "recruit-rook"],
    ["queen", 4, "recruit-queen"],
  ];
  it.each(kinds)("a %s strikes what it attacks", (kind, league, node) => {
    const s = withLevels(atLeague(league), { [node]: 1 });
    const d = cloneState(
      black(s, [
        ["king", "a8", 99],
        ["rook", "d5", 1e6],
      ]),
    );
    const w = d.army.find((p) => p.kind === kind)!;
    // A square from which the piece attacks d5.
    w.square = kind === "knight" ? sq("c3") : kind === "bishop" ? sq("b3") : sq("d1");
    w.nextMoveAt = 100;
    const t = reduce(d, { type: "tick", now: 100 });
    expect(on(t, "d5")!.hp).toBeCloseTo(1e6 - armyPowerOf(t, kind));
  });
});
