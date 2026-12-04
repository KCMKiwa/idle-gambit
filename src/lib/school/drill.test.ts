import { describe, expect, it } from "vitest";
import {
  applyMove,
  fileOf,
  findKing,
  inCheck,
  isCapture,
  isCheckmate,
  isLegalMove,
  legalMoves,
  legalMovesFrom,
  parseFen,
  parseSquare,
  rankOf,
  sameMove,
  squareAt,
  squareDistance,
  toFen,
  uciToMove,
} from "../chess";
import type { Move, Position } from "../chess";
import { mulberry32 } from "../puzzles/rng";
import { checkDrillAnswer, continueDrill, fallbackDrill, generateDrill, isValidDrill } from "./drill";
import { MATE_PATTERNS, PATTERN_NAME, fitsPattern, givesCheck } from "./drills/mates";
import { isFreeCapture, savesMaterial } from "./drills/safety";
import { isTacticSolution, tacticShape, winsMaterial } from "./drills/tactics";
import { bestCapture, see } from "./material";
import type { Drill, DrillChapterId, DrillKind } from "./types";

const SEEDS = 300;

const uiMoves = (pos: Position) => legalMoves(pos).filter((m) => !m.promotion || m.promotion === "q");
const has = (list: Move[], m: Move) => list.some((x) => sameMove(x, m));
const sameSet = (a: Move[], b: Move[]) => a.length === b.length && a.every((m) => has(b, m));

/** Every `step`-th non-solution legal move (a sample, always including the first). */
function nonSolutions(d: Drill, limit = 8): Move[] {
  const all = uiMoves(d.position).filter((m) => !has(d.solutions, m));
  const step = Math.max(1, Math.floor(all.length / limit));
  return all.filter((_m, i) => i % step === 0);
}

function checkPosition(d: Drill): void {
  const pos = d.position;
  expect(isValidDrill(d)).toBe(true);
  expect(pos.turn).toBe("w");
  expect(d.sideToMove).toBe("w");
  expect(findKing(pos, "w")).not.toBeNull();
  expect(findKing(pos, "b")).not.toBeNull();
  expect(inCheck(pos, "b")).toBe(false);
  expect(squareDistance(findKing(pos, "w")!, findKing(pos, "b")!)).toBeGreaterThanOrEqual(2);
  pos.board.forEach((p, sq) => {
    if (p && p.type === "p") expect(rankOf(sq) === 0 || rankOf(sq) === 7).toBe(false);
  });
  expect(d.prompt.length).toBeGreaterThan(0);
  expect(d.explain.length).toBeGreaterThan(0);
  expect(d.solutions.length).toBeGreaterThan(0);
  for (const m of d.solutions) {
    expect(isLegalMove(pos, m)).toBe(true);
    const r = checkDrillAnswer(d, m);
    expect(r.correct).toBe(true);
    expect(r.message.length).toBeGreaterThan(0);
  }
  for (const m of nonSolutions(d, 4)) {
    const r = checkDrillAnswer(d, m);
    expect(r.correct).toBe(false);
    expect(r.message.length).toBeGreaterThan(0);
    expect(r.message).not.toMatch(/—/);
  }
}

function forSeeds(chapter: DrillChapterId, kind: DrillKind, fn: (d: Drill, seed: number) => void): Set<string> {
  const fens = new Set<string>();
  for (let seed = 1; seed <= SEEDS; seed++) {
    const d = generateDrill(chapter, mulberry32(seed), kind);
    expect(d.kind).toBe(kind);
    expect(d.chapterId).toBe(chapter);
    checkPosition(d);
    fn(d, seed);
    fens.add(toFen(d.position));
  }
  return fens;
}

// ---------------------------------------------------------------------------
// Independent brute force (plain rules engine calls, no code from the generators)
// ---------------------------------------------------------------------------

function bruteMates(pos: Position): Move[] {
  return uiMoves(pos).filter((m) => isCheckmate(applyMove(pos, m)));
}

function bruteForcesMate2(pos: Position, m: Move): boolean {
  const after = applyMove(pos, m);
  const replies = legalMoves(after);
  if (!replies.length) return false;
  return replies.every((r) => bruteMates(applyMove(after, r)).length > 0);
}

// ---------------------------------------------------------------------------

describe("safety: take the free piece", () => {
  it("accepts exactly the captures that win material by SEE, with a losing capture as bait", () => {
    const fens = forSeeds("safety", "free-piece", (d) => {
      const pos = d.position;
      const captures = uiMoves(pos).filter((m) => isCapture(pos, m));
      expect(sameSet(d.solutions, captures.filter((m) => see(pos, m) > 0))).toBe(true);
      for (const m of d.solutions) expect(isFreeCapture(pos, m)).toBe(true);
      expect(captures.some((m) => see(pos, m) < 0)).toBe(true);
      for (const m of nonSolutions(d)) expect(isFreeCapture(pos, m)).toBe(false);
      // White has nothing hanging.
      expect(bestCapture(pos, "b")?.gain ?? 0).toBeLessThanOrEqual(0);
    });
    expect(fens.size).toBeGreaterThan(SEEDS * 0.9);
  });

  it("explains a losing capture and a quiet move", () => {
    const d = fallbackDrill("free-piece");
    expect(checkDrillAnswer(d, uciToMove("d1g4"))).toEqual({
      correct: true,
      message: "Free piece! Nothing guarded the knight on g4, so you won it for nothing.",
    });
    const lose = checkDrillAnswer(d, uciToMove("d1d4"));
    expect(lose.correct).toBe(false);
    expect(lose.message).toContain("pawn on e5");
    expect(checkDrillAnswer(d, uciToMove("d1d2")).message).toContain("does not capture");
  });
});

describe("safety: save the attacked piece", () => {
  it("accepts exactly the moves after which Black wins no material", () => {
    const fens = forSeeds("safety", "save-piece", (d) => {
      const pos = d.position;
      expect(bestCapture(pos, "b")!.gain).toBeGreaterThan(0);
      expect(sameSet(d.solutions, uiMoves(pos).filter((m) => savesMaterial(pos, m)))).toBe(true);
      // No White move gives check (SEE could not judge a hanging piece that survives a check).
      for (const m of uiMoves(pos)) expect(inCheck(applyMove(pos, m), "b")).toBe(false);
      for (const m of nonSolutions(d)) {
        expect(savesMaterial(pos, m)).toBe(false);
        expect(checkDrillAnswer(d, m).message).toMatch(/^After that move, Black can take your (pawn|knight|bishop|rook|queen) on [a-h][1-8]/);
      }
      expect(d.prompt).toMatch(/^Your (knight|bishop|rook|queen) on [a-h][1-8] is attacked/);
    });
    expect(fens.size).toBeGreaterThan(SEEDS * 0.9);
  });

  it("the fallback: the knight must leave e4", () => {
    const d = fallbackDrill("save-piece");
    expect(d.solutions.every((m) => m.from === uciToMove("e4c3").from)).toBe(true);
    expect(checkDrillAnswer(d, uciToMove("e1d1")).message).toBe(
      "After that move, Black can take your knight on e4 with the pawn on d5 and win material.",
    );
  });
});

describe("tactics: pins and skewers", () => {
  for (const kind of ["pin", "skewer"] as const) {
    it(`${kind}: every solution has the shape, a safe square and wins material`, () => {
      const fens = forSeeds("tactics", kind, (d) => {
        const pos = d.position;
        expect(d.prompt.startsWith(kind === "pin" ? "Pin:" : "Skewer:")).toBe(true);
        for (const m of d.solutions) {
          expect(isTacticSolution(pos, m, kind)).toBe(true);
          const shape = tacticShape(pos, m)!;
          const after = applyMove(pos, m);
          expect(["b", "r", "q"]).toContain(pos.board[m.from]!.type);
          if (kind === "pin") {
            // The pinned piece cannot leave the line: each legal move of it stays between the
            // pinning piece and the king (or takes the pinning piece).
            expect(after.board[shape.behind]!.type).toBe("k");
            expect(inCheck(after, "b")).toBe(false);
            for (const r of legalMovesFrom(after, shape.front)) expect(onSegment(shape.behind, m.to, r.to)).toBe(true);
          } else {
            expect(inCheck(after, "b")).toBe(true);
            expect(after.board[shape.front]!.type).toBe("k");
            expect(after.board[shape.behind]!.color).toBe("b");
          }
          // Independent look-ahead: every reply allows a capture that leaves White ahead.
          const start = pos.board.reduce((s, p) => s + (p ? (p.color === "w" ? 1 : -1) * VAL[p.type] : 0), 0);
          for (const r of legalMoves(after)) {
            const next = applyMove(after, r);
            const now = next.board.reduce((s, p) => s + (p ? (p.color === "w" ? 1 : -1) * VAL[p.type] : 0), 0);
            const ok = legalMoves(next).some((c) => isCapture(next, c) && now + see(next, c) > start);
            expect(ok).toBe(true);
          }
        }
        // Nothing else wins material, and sampled other moves are not the tactic.
        for (const m of nonSolutions(d)) {
          expect(isTacticSolution(pos, m, kind)).toBe(false);
          expect(winsMaterial(pos, m)).toBe(false);
        }
      });
      expect(fens.size).toBeGreaterThan(SEEDS * 0.9);
    });
  }

  it("pinned pieces really are pinned", () => {
    const d = fallbackDrill("pin");
    const after = applyMove(d.position, d.solutions[0]);
    expect(legalMovesFrom(after, parseSquare("c6"))).toHaveLength(0);
  });
});

/** True when `sq` lies on the straight line from `king` to `end` (end included, king excluded). */
function onSegment(king: number, end: number, sq: number): boolean {
  const df = Math.sign(fileOf(end) - fileOf(king));
  const dr = Math.sign(rankOf(end) - rankOf(king));
  let f = fileOf(king) + df;
  let r = rankOf(king) + dr;
  for (;;) {
    const s = squareAt(f, r);
    if (s === sq) return true;
    if (s === end) return false;
    f += df;
    r += dr;
  }
}

const VAL: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

describe("mates: mate in one by pattern", () => {
  it("every mating move is accepted, all of them fit the named pattern", () => {
    const patterns = new Set<string>();
    const fens = forSeeds("mates", "mate1", (d) => {
      const pos = d.position;
      expect(d.pattern).toBeDefined();
      patterns.add(d.pattern!);
      expect(sameSet(d.solutions, bruteMates(pos))).toBe(true);
      for (const m of d.solutions) expect(fitsPattern(pos, m, d.pattern!)).toBe(true);
      expect(d.explain.startsWith(PATTERN_NAME[d.pattern!])).toBe(true);
      for (const m of nonSolutions(d)) expect(isCheckmate(applyMove(pos, m))).toBe(false);
    });
    expect(patterns.size).toBe(3);
    expect(fens.size).toBeGreaterThan(SEEDS * 0.9);
  });

  it("the fallbacks fit their patterns", () => {
    for (const p of MATE_PATTERNS) {
      const d = fallbackDrill("mate1", p);
      expect(isValidDrill(d)).toBe(true);
      expect(d.pattern).toBe(p);
      expect(sameSet(d.solutions, bruteMates(d.position))).toBe(true);
    }
  });
});

describe("mates: forced mate in two", () => {
  it("first moves force mate against every reply (brute force); the reply and every mate follow", () => {
    const fens = forSeeds("mates", "mate2", (d) => {
      const pos = d.position;
      expect(d.step).toBe(1);
      expect(bruteMates(pos)).toHaveLength(0);
      const forcing = uiMoves(pos).filter((m) => bruteForcesMate2(pos, m));
      expect(sameSet(d.solutions, forcing)).toBe(true);
      expect(d.continuations).toHaveLength(d.solutions.length);
      for (const m of d.solutions) {
        const c = continueDrill(d, m)!;
        expect(c).not.toBeNull();
        const after = applyMove(pos, m);
        expect(isLegalMove(after, c.reply)).toBe(true);
        const next = applyMove(after, c.reply);
        expect(toFen(c.next.position)).toBe(toFen(next));
        expect(c.next.step).toBe(2);
        checkPosition(c.next);
        expect(sameSet(c.next.solutions, bruteMates(next))).toBe(true);
        for (const s of c.next.solutions) expect(checkDrillAnswer(c.next, s).correct).toBe(true);
      }
    });
    expect(fens.size).toBeGreaterThan(SEEDS * 0.9);
  }, 60_000);

  it("the fallback is a ladder: Rb7+ then Ra8 mate", () => {
    const d = fallbackDrill("mate2");
    expect(has(d.solutions, uciToMove("b1b7"))).toBe(true);
    const c = continueDrill(d, uciToMove("b1b7"))!;
    expect(has(c.next.solutions, uciToMove("a6a8"))).toBe(true);
    expect(checkDrillAnswer(d, uciToMove("a6a7")).correct).toBe(false);
    expect(continueDrill(d, uciToMove("a6a7"))).toBeNull();
  });
});

describe("givesCheck pre-test agrees with the rules engine", () => {
  it("never misses a check in generated mate positions", () => {
    for (let seed = 1; seed <= 100; seed++) {
      for (const kind of ["mate1", "mate2"] as const) {
        const pos = generateDrill("mates", mulberry32(seed), kind).position;
        const bk = findKing(pos, "b")!;
        for (const m of legalMoves(pos)) {
          const fast = givesCheck(pos, m, bk);
          if (fast !== null) expect(fast).toBe(inCheck(applyMove(pos, m), "b"));
        }
      }
    }
  });

  it("finds discovered checks and promotions", () => {
    const pos = parseFen("4k3/8/8/8/4N3/8/1P6/4R1K1 w - - 0 1");
    const bk = findKing(pos, "b")!;
    expect(givesCheck(pos, uciToMove("e4c5"), bk)).toBe(true);
    expect(givesCheck(pos, uciToMove("b2b3"), bk)).toBe(false);
    const promo = parseFen("8/3P4/8/8/8/8/8/k5K1 w - - 0 1");
    expect(givesCheck(promo, { from: 51, to: 59, promotion: "q" }, findKing(promo, "b")!)).toBe(false);
    const promo2 = parseFen("7k/3P4/8/8/8/8/8/6K1 w - - 0 1");
    expect(givesCheck(promo2, { from: 51, to: 59, promotion: "q" }, findKing(promo2, "b")!)).toBe(true);
  });
});

describe("generateDrill", () => {
  it("is deterministic for a seed", () => {
    for (const chapter of ["safety", "tactics", "mates", "principles"] as const) {
      for (let seed = 1; seed <= 20; seed++) {
        const a = generateDrill(chapter, mulberry32(seed));
        const b = generateDrill(chapter, mulberry32(seed));
        expect(toFen(a.position)).toBe(toFen(b.position));
        expect(a.solutions).toEqual(b.solutions);
        expect(a.kind).toBe(b.kind);
      }
    }
  });

  it("mixes the sub-types of a chapter", () => {
    const kinds = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      for (const chapter of ["safety", "tactics", "mates"] as const) kinds.add(generateDrill(chapter, mulberry32(seed)).kind);
    }
    expect([...kinds].sort()).toEqual(["free-piece", "mate1", "mate2", "pin", "save-piece", "skewer"]);
  });

  it("rejects a kind from another chapter", () => {
    expect(() => generateDrill("safety", mulberry32(1), "pin")).toThrow();
  });

  it("every fallback is a valid drill", () => {
    for (const kind of ["free-piece", "save-piece", "pin", "skewer", "mate1", "mate2", "principle"] as const) {
      const d = fallbackDrill(kind);
      checkPosition(d);
    }
  });

  it("explains illegal moves with the rules", () => {
    const d = fallbackDrill("pin");
    const r = checkDrillAnswer(d, uciToMove("e2e5"));
    expect(r.correct).toBe(false);
    expect(r.message).toBe("Bishops stay on their diagonals.");
  });

  it("is fast: a few milliseconds per drill on average", () => {
    const t0 = performance.now();
    let n = 0;
    for (let seed = 1000; seed < 1040; seed++) {
      for (const chapter of ["safety", "tactics", "mates", "principles"] as const) {
        generateDrill(chapter, mulberry32(seed));
        n++;
      }
    }
    const avg = (performance.now() - t0) / n;
    // Generous bound for slow CI machines; typical is about 2 ms.
    expect(avg).toBeLessThan(25);
  });
});
