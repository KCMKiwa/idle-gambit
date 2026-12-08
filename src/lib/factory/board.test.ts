import { describe, expect, it } from "vitest";
import { BOSSES, FINAL_LEAGUE, HOME_SQUARES, LEAGUE_ARMY, PIECES, squareName, squareOf } from "./constants";
import {
  LAST_RANK,
  attackedBlack,
  behindOnFile,
  bossPosition,
  bossWave,
  emptyBoard,
  fileOf,
  homeSquaresFor,
  isSquare,
  knightSquares,
  leagueArmy,
  neighbourSquares,
  occupancy,
  positionFor,
  quietMoves,
  rankOf,
  valueOf,
} from "./board";
import type { BlackPiece } from "./types";

const sq = squareOf;
const names = (squares: number[]) => squares.map(squareName).sort();
/** An occupancy map with black pieces on `black` and white ones on `white` (square names). */
function board(black: string[], white: string[] = []) {
  const occ = emptyBoard();
  for (const b of black) occ[sq(b)] = -1;
  for (const w of white) occ[sq(w)] = 1;
  return occ;
}

describe("geometry", () => {
  it("a1 = 0, h8 = 63; files and ranks", () => {
    expect(sq("a1")).toBe(0);
    expect(sq("h8")).toBe(63);
    expect(sq("e4")).toBe(28);
    expect(squareName(28)).toBe("e4");
    expect([fileOf(28), rankOf(28)]).toEqual([4, 3]);
    expect(isSquare(63)).toBe(true);
    expect(isSquare(64)).toBe(false);
    expect(isSquare(1.5)).toBe(false);
  });

  it("knight jumps and neighbours stay on the board", () => {
    expect(names(knightSquares(sq("a1")))).toEqual(["b3", "c2"]);
    expect(knightSquares(sq("e4"))).toHaveLength(8);
    expect(names(neighbourSquares(sq("a1")))).toEqual(["a2", "b1", "b2"]);
    expect(neighbourSquares(sq("d5"))).toHaveLength(8);
  });
});

describe("white moves (SPEC §15.4)", () => {
  it("a pawn takes one square diagonally forward and steps one (two from rank 2) to an empty square", () => {
    const occ = board(["d3", "f3", "e3"], ["e2"]);
    expect(names(attackedBlack("pawn", sq("e2"), occ))).toEqual(["d3", "f3"]);
    expect(quietMoves("pawn", sq("e2"), occ)).toEqual([]);
    expect(names(quietMoves("pawn", sq("e2"), board([], ["e2"])))).toEqual(["e3", "e4"]);
    expect(names(quietMoves("pawn", sq("e3"), board([], ["e3"])))).toEqual(["e4"]);
    // The a-pawn does not wrap round to the h-file.
    expect(attackedBlack("pawn", sq("a2"), board(["h2", "b3"]))).toEqual([sq("b3")]);
    expect(quietMoves("pawn", sq("e8"), board([]))).toEqual([]);
  });

  it("a knight jumps over pieces", () => {
    const occ = board(["f6", "d6"], ["e5", "d4", "e4", "f4", "f5", "d5"]);
    expect(names(attackedBlack("knight", sq("e4"), occ))).toEqual(["d6", "f6"]);
  });

  it("bishops, rooks and the queen slide until something is in the way", () => {
    const occ = board(["a8", "h7", "e8"], ["c6", "e6"]);
    // The bishop on e4: b7/a8 blocked by c6 (white), h7 free.
    expect(names(attackedBlack("bishop", sq("e4"), occ))).toEqual(["h7"]);
    // The rook on e4: e8 blocked by e6 (white).
    expect(attackedBlack("rook", sq("e4"), occ)).toEqual([]);
    expect(names(attackedBlack("rook", sq("e1"), board(["e5", "e8", "a1"])))).toEqual(["a1", "e5"]);
    expect(names(attackedBlack("queen", sq("e4"), board(["e7", "b7", "h4"])))).toEqual(["b7", "e7", "h4"]);
    const moves = quietMoves("rook", sq("a1"), board(["a3"], ["b1"]));
    expect(names(moves)).toEqual(["a2"]);
  });

  it("the Skewer finds the first black piece behind on the file", () => {
    expect(behindOnFile(sq("e5"), board(["e5", "e7"]))).toBe(sq("e7"));
    expect(behindOnFile(sq("e5"), board(["e5", "e8"], ["e6"]))).toBe(-1);
    expect(behindOnFile(sq("e8"), board(["e8"]))).toBe(-1);
    expect(LAST_RANK).toBe(7);
  });

  it("occupancy marks black negative and white positive", () => {
    const black = [{ id: 1, kind: "king", square: 60, hp: 1, maxHp: 1, golden: false }] as BlackPiece[];
    const occ = occupancy(black, [{ square: 12 }]);
    expect(occ[60]).toBeLessThan(0);
    expect(occ[12]).toBeGreaterThan(0);
    expect(occ[0]).toBe(0);
  });
});

describe("positions (SPEC §15.3)", () => {
  it("the Park Bench starts with a king and three pawns; the World Championship fields all sixteen", () => {
    expect(leagueArmy(0, 0)).toEqual(LEAGUE_ARMY[0].from);
    expect(leagueArmy(0, 0).pawn).toBe(3);
    expect(leagueArmy(0, 1)).toEqual(LEAGUE_ARMY[0].to);
    const full = leagueArmy(7, 0.5);
    expect(full).toEqual({ pawn: 8, knight: 2, bishop: 2, rook: 2, queen: 1 });
    expect(leagueArmy(99, NaN)).toEqual(LEAGUE_ARMY[FINAL_LEAGUE].from);
  });

  it("is seeded, has one king, unique squares, the counts of the league, never below rank 4", () => {
    for (let league = 0; league <= FINAL_LEAGUE; league++) {
      for (const progress of [0, 0.5, 1]) {
        for (let seed = 1; seed < 30; seed++) {
          const a = positionFor(league, progress, { seed });
          const b = positionFor(league, progress, { seed });
          expect(a).toEqual(b);
          expect(a.filter((p) => p.kind === "king")).toHaveLength(1);
          expect(new Set(a.map((p) => p.square)).size).toBe(a.length);
          for (const p of a) expect(rankOf(p.square)).toBeGreaterThanOrEqual(3);
          const counts = leagueArmy(league, progress);
          for (const k of PIECES) expect(a.filter((p) => p.kind === k).length).toBe(counts[k]);
        }
      }
    }
  });

  it("the king stands on e8 most of the time, sometimes castled", () => {
    const kings = new Set<number>();
    for (let seed = 1; seed < 200; seed++) kings.add(positionFor(0, 0, { seed }).find((p) => p.kind === "king")!.square);
    expect(kings).toEqual(new Set([sq("e8"), sq("g8"), sq("c8")]));
  });

  it("every boss has one king and unique squares; only the Champion has a second wave", () => {
    for (let league = 0; league <= FINAL_LEAGUE; league++) {
      const p = bossPosition(league);
      expect(p.filter((x) => x.kind === "king")).toHaveLength(1);
      expect(new Set(p.map((x) => x.square)).size).toBe(p.length);
      expect(p.length).toBe(BOSSES[league].layout.length);
      const wave = bossWave(league);
      if (league === FINAL_LEAGUE) {
        expect(wave.length).toBeGreaterThan(0);
        expect(wave.some((x) => x.kind === "king")).toBe(false);
      } else expect(wave).toEqual([]);
    }
  });

  it("values: pawn 1, knight 3, bishop 3, rook 5, queen 9, king 2; home squares in recruiting order", () => {
    expect(valueOf([{ kind: "pawn" }, { kind: "knight" }, { kind: "bishop" }, { kind: "rook" }, { kind: "queen" }, { kind: "king" }])).toBe(23);
    expect(homeSquaresFor("pawn", 3)).toEqual(HOME_SQUARES.pawn.slice(0, 3));
    expect(homeSquaresFor("queen", 5)).toEqual(HOME_SQUARES.queen);
    for (const k of PIECES) for (const s of HOME_SQUARES[k]) expect(rankOf(s)).toBeLessThanOrEqual(1);
  });
});
