import { describe, expect, it } from "vitest";
import {
  KING_TARGETS,
  applyMove,
  findKing,
  inCheck,
  isCapture,
  isCastlingMove,
  isCheckmate,
  isEnPassantMove,
  isLegalMove,
  isSquareAttacked,
  legalMoves,
  legalMovesFrom,
  rankOf,
  sameMove,
  squareDistance,
  toFen,
} from "../chess";
import type { Move, Piece, Position } from "../chess";
import { LESSON_IDS } from "../lessonIds";
import type { LessonId } from "../lessonIds";
import { checkAnswer } from "./answer";
import { PIECE_VALUES } from "./build";
import { fallbackExercise, generateExercise, isValidExercise } from "./generate";
import { forkTargets } from "./generators/fork";
import { SPECIAL_KINDS } from "./generators/special";
import { mulberry32 } from "./rng";
import type { Exercise } from "./types";

const SEEDS = 300;
const MOVEMENT: LessonId[] = ["pawn", "rook", "bishop", "knight", "queen"];

const pieces = (pos: Position, color: "w" | "b") =>
  pos.board.flatMap((p, sq) => (p && p.color === color ? [{ sq, p }] : [])) as { sq: number; p: Piece }[];

const uiMoves = (pos: Position) => legalMoves(pos).filter((m) => !m.promotion || m.promotion === "q");
const sameSet = (a: Move[], b: Move[]) =>
  a.length === b.length && a.every((m) => b.some((x) => sameMove(m, x)));

/** A move from a white piece to a square it cannot legally reach. */
function someIllegalMove(pos: Position): Move | null {
  for (const { sq } of pieces(pos, "w")) {
    const targets = new Set(legalMovesFrom(pos, sq).map((m) => m.to));
    for (let to = 0; to < 64; to++) {
      if (to !== sq && !targets.has(to)) return { from: sq, to };
    }
  }
  return null;
}

function checkCommon(ex: Exercise, lessonId: LessonId): void {
  const pos = ex.position;
  expect(ex.lessonId).toBe(lessonId);
  expect(pos.turn).toBe("w");
  expect(inCheck(pos, "b")).toBe(false);
  expect(isValidExercise(ex)).toBe(true);
  expect(ex.prompt.length).toBeGreaterThan(0);
  expect(ex.explain.length).toBeGreaterThan(0);
  expect(ex.solutions.length).toBeGreaterThan(0);
  for (const m of ex.solutions) {
    expect(isLegalMove(pos, m)).toBe(true);
    if (m.promotion) expect(m.promotion).toBe("q");
    expect(checkAnswer(ex, m).correct).toBe(true);
    expect(checkAnswer(ex, m).message.length).toBeGreaterThan(0);
  }
  for (const s of pos.board.keys()) {
    const p = pos.board[s];
    if (p && p.type === "p") expect(rankOf(s) === 0 || rankOf(s) === 7).toBe(false);
  }
  const wk = findKing(pos, "w");
  const bk = findKing(pos, "b");
  if (wk !== null && bk !== null) expect(squareDistance(wk, bk)).toBeGreaterThanOrEqual(2);

  const nonSolution = uiMoves(pos).find((m) => !ex.solutions.some((s) => sameMove(s, m)));
  // Every legal move is a solution in `escape`; a pawn may have a single move that is the ★.
  if (lessonId !== "escape" && lessonId !== "pawn") expect(nonSolution).toBeDefined();
  if (nonSolution) {
    const r = checkAnswer(ex, nonSolution);
    expect(r.correct).toBe(false);
    expect(r.message.length).toBeGreaterThan(0);
  }
  const illegal = someIllegalMove(pos);
  expect(illegal).not.toBeNull();
  const r = checkAnswer(ex, illegal!);
  expect(r.correct).toBe(false);
  expect(r.message.length).toBeGreaterThan(0);
}

function checkMarkers(ex: Exercise, from: number): void {
  const pos = ex.position;
  expect(ex.markers.length).toBeGreaterThanOrEqual(3);
  expect(ex.markers.length).toBeLessThanOrEqual(4);
  expect(new Set(ex.markers).size).toBe(ex.markers.length);
  for (const s of ex.markers) expect(pos.board[s]).toBeNull();
  const legal = legalMovesFrom(pos, from);
  const reachable = new Set(legal.map((m) => m.to));
  expect(ex.markers.some((s) => reachable.has(s))).toBe(true);
  expect(ex.markers.some((s) => !reachable.has(s))).toBe(true);
  expect(sameSet(ex.solutions, legal.filter((m) => ex.markers.includes(m.to)))).toBe(true);
}

function checkLesson(ex: Exercise, lessonId: LessonId): void {
  checkCommon(ex, lessonId);
  const pos = ex.position;
  const whites = pieces(pos, "w");
  const blacks = pieces(pos, "b");
  switch (lessonId) {
    case "pawn":
    case "rook":
    case "bishop":
    case "knight":
    case "queen": {
      const type = { pawn: "p", rook: "r", bishop: "b", knight: "n", queen: "q" }[lessonId];
      expect(whites).toHaveLength(1);
      expect(whites[0].p.type).toBe(type);
      expect(blacks.every((b) => b.p.type !== "k")).toBe(true);
      expect(blacks.length).toBeLessThanOrEqual(3);
      checkMarkers(ex, whites[0].sq);
      break;
    }
    case "king": {
      const wk = findKing(pos, "w")!;
      expect(findKing(pos, "b")).not.toBeNull();
      expect(whites).toHaveLength(1);
      expect(inCheck(pos, "w")).toBe(false);
      checkMarkers(ex, wk);
      const legalTo = new Set(legalMovesFrom(pos, wk).map((m) => m.to));
      // At least one ★ next to the king that it may not enter because it is attacked.
      const forbidden = ex.markers.filter((s) => KING_TARGETS[wk].includes(s) && !legalTo.has(s));
      expect(forbidden.length).toBeGreaterThan(0);
      for (const s of forbidden) {
        expect(isSquareAttacked(applyMove(pos, { from: wk, to: s }), s, "b")).toBe(true);
      }
      break;
    }
    case "capture": {
      expect(whites).toHaveLength(1);
      expect(blacks.length).toBeGreaterThanOrEqual(3);
      expect(blacks.length).toBeLessThanOrEqual(5);
      expect(sameSet(ex.solutions, uiMoves(pos).filter((m) => isCapture(pos, m)))).toBe(true);
      const taken = new Set(ex.solutions.map((m) => m.to));
      expect(blacks.some((b) => !taken.has(b.sq))).toBe(true);
      break;
    }
    case "check": {
      expect(findKing(pos, "w")).not.toBeNull();
      expect(findKing(pos, "b")).not.toBeNull();
      expect(whites.length).toBeGreaterThanOrEqual(2);
      expect(whites.length).toBeLessThanOrEqual(3);
      expect(inCheck(pos, "w")).toBe(false);
      const checking = uiMoves(pos).filter((m) => inCheck(applyMove(pos, m), "b"));
      expect(sameSet(ex.solutions, checking)).toBe(true);
      break;
    }
    case "escape": {
      expect(inCheck(pos, "w")).toBe(true);
      expect(isCheckmate(pos)).toBe(false);
      expect(sameSet(ex.solutions, uiMoves(pos))).toBe(true);
      break;
    }
    case "values": {
      expect(whites).toHaveLength(1);
      expect(blacks.length).toBeGreaterThanOrEqual(2);
      expect(blacks.length).toBeLessThanOrEqual(4);
      const captures = uiMoves(pos).filter((m) => isCapture(pos, m));
      // Every black piece is attacked and undefended.
      expect(new Set(captures.map((m) => m.to)).size).toBe(blacks.length);
      for (const m of captures) expect(isSquareAttacked(applyMove(pos, m), m.to, "b")).toBe(false);
      const values = blacks.map((b) => PIECE_VALUES[b.p.type]);
      const max = Math.max(...values);
      expect(values.filter((v) => v === max)).toHaveLength(1);
      for (const m of ex.solutions) expect(PIECE_VALUES[pos.board[m.to]!.type]).toBe(max);
      break;
    }
    case "mate1": {
      const material = whites
        .map((w) => w.p.type)
        .filter((t) => t !== "k")
        .sort()
        .join("");
      expect(["q", "r", "rr", "qr"]).toContain(material);
      expect(findKing(pos, "w")).not.toBeNull();
      expect(blacks.every((b) => b.p.type === "k" || b.p.type === "p")).toBe(true);
      expect(inCheck(pos, "w")).toBe(false);
      const mates = uiMoves(pos).filter((m) => isCheckmate(applyMove(pos, m)));
      expect(sameSet(ex.solutions, mates)).toBe(true);
      break;
    }
    case "special": {
      expect(ex.kind).toBeDefined();
      expect(inCheck(pos, "w")).toBe(false);
      for (const m of ex.solutions) {
        if (ex.kind === "castle") {
          expect(isCastlingMove(pos, m)).toBe(true);
          expect(m.to === 6 ? pos.castling.wK : pos.castling.wQ).toBe(true);
        } else if (ex.kind === "enpassant") {
          expect(pos.epSquare).not.toBeNull();
          expect(isEnPassantMove(pos, m)).toBe(true);
        } else {
          expect(pos.board[m.from]!.type).toBe("p");
          expect(rankOf(m.to)).toBe(7);
          expect(m.promotion).toBe("q");
        }
      }
      break;
    }
    case "fork": {
      expect(whites.filter((w) => w.p.type === "n")).toHaveLength(1);
      expect(findKing(pos, "w")).not.toBeNull();
      expect(findKing(pos, "b")).not.toBeNull();
      expect(inCheck(pos, "w")).toBe(false);
      const forks = uiMoves(pos).filter((m) => {
        if (pos.board[m.from]!.type !== "n") return false;
        const after = applyMove(pos, m);
        return !isSquareAttacked(after, m.to, "b") && forkTargets(after, m.to).length >= 2;
      });
      expect(sameSet(ex.solutions, forks)).toBe(true);
      for (const m of ex.solutions) {
        const after = applyMove(pos, m);
        expect(isSquareAttacked(after, m.to, "b")).toBe(false);
        expect(forkTargets(after, m.to).length).toBeGreaterThanOrEqual(2);
      }
      break;
    }
  }
}

describe.each(LESSON_IDS)("lesson %s", (lessonId) => {
  it(`generates valid exercises for ${SEEDS} seeds`, () => {
    const fens = new Set<string>();
    for (let seed = 0; seed < SEEDS; seed++) {
      const ex = generateExercise(lessonId, mulberry32(seed));
      checkLesson(ex, lessonId);
      fens.add(toFen(ex.position) + ex.markers.join(","));
    }
    // Generators produce real variety, not the fallback over and over.
    expect(fens.size).toBeGreaterThan(SEEDS * 0.8);
  });

  it("is deterministic per seed", () => {
    for (const seed of [1, 99, 12345]) {
      expect(generateExercise(lessonId, mulberry32(seed))).toEqual(generateExercise(lessonId, mulberry32(seed)));
    }
  });

  it("has a valid hand-written fallback", () => {
    const kinds = lessonId === "special" ? SPECIAL_KINDS : [undefined];
    for (const kind of kinds) checkLesson(fallbackExercise(lessonId, kind), lessonId);
  });
});

describe("variety", () => {
  it("movement lessons have no kings", () => {
    for (const id of MOVEMENT) {
      const ex = generateExercise(id, mulberry32(5));
      expect(findKing(ex.position, "w")).toBeNull();
      expect(findKing(ex.position, "b")).toBeNull();
    }
  });

  it("pawn exercises include start-rank pawns and pawns blocked two squares ahead", () => {
    let start = 0;
    let blocked = 0;
    for (let seed = 0; seed < SEEDS; seed++) {
      const pos = generateExercise("pawn", mulberry32(seed)).position;
      const from = pos.board.findIndex((p) => !!p && p.color === "w");
      if (rankOf(from) === 1) start++;
      if (rankOf(from) === 1 && pos.board[from + 16]) blocked++;
    }
    expect(start).toBeGreaterThan(50);
    expect(blocked).toBeGreaterThan(20);
  });

  it("capture exercises include pawn captures", () => {
    const pawnCaptures = Array.from({ length: 100 }, (_, s) => generateExercise("capture", mulberry32(s))).filter(
      (ex) => ex.position.board[ex.solutions[0].from]!.type === "p",
    );
    expect(pawnCaptures.length).toBeGreaterThan(10);
  });

  it("escape exercises use all three ways out of check", () => {
    const ways = { move: 0, block: 0, capture: 0 };
    for (let seed = 0; seed < 100; seed++) {
      const ex = generateExercise("escape", mulberry32(seed));
      for (const m of ex.solutions) {
        const msg = checkAnswer(ex, m).message;
        if (msg.startsWith("You moved the king")) ways.move++;
        if (msg.startsWith("You blocked")) ways.block++;
        if (msg.startsWith("You captured")) ways.capture++;
      }
    }
    expect(ways.move).toBeGreaterThan(0);
    expect(ways.block).toBeGreaterThan(0);
    expect(ways.capture).toBeGreaterThan(0);
  });

  it("mate1 uses all four kinds of material and sometimes black pawns", () => {
    const seen = new Set<string>();
    let withPawns = 0;
    for (let seed = 0; seed < 200; seed++) {
      const pos = generateExercise("mate1", mulberry32(seed)).position;
      seen.add(
        pieces(pos, "w")
          .map((w) => w.p.type)
          .filter((t) => t !== "k")
          .sort()
          .join(""),
      );
      if (pieces(pos, "b").some((b) => b.p.type === "p")) withPawns++;
    }
    expect([...seen].sort()).toEqual(["q", "qr", "r", "rr"]);
    expect(withPawns).toBeGreaterThan(10);
  });

  it("special rotates castling (both sides), en passant and promotion (push and capture)", () => {
    const seen = new Set<string>();
    for (let seed = 0; seed < SEEDS; seed++) {
      const ex = generateExercise("special", mulberry32(seed));
      for (const m of ex.solutions) {
        if (ex.kind === "castle") seen.add(m.to === 6 ? "O-O" : "O-O-O");
        else if (ex.kind === "promotion") seen.add(isCapture(ex.position, m) ? "promo-capture" : "promo-push");
        else seen.add("ep");
      }
    }
    expect([...seen].sort()).toEqual(["O-O", "O-O-O", "ep", "promo-capture", "promo-push"]);
  });

  it("fork exercises include royal forks", () => {
    let royal = 0;
    for (let seed = 0; seed < 100; seed++) {
      const ex = generateExercise("fork", mulberry32(seed));
      if (ex.solutions.some((m) => inCheck(applyMove(ex.position, m), "b"))) royal++;
    }
    expect(royal).toBeGreaterThan(10);
  });
});
