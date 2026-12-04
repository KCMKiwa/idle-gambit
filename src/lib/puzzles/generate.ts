import { inCheck, isLegalMove, parseFen, parseSquare } from "../chess";
import type { LessonId } from "../lessonIds";
import { isSanePosition } from "./build";
import { generateFork, forkExercise } from "./generators/fork";
import { generateMate, mateExercise } from "./generators/mate";
import { generateKing, generateLonePiece, movementExercise } from "./generators/movement";
import { SPECIAL_KINDS, generateSpecial, specialExercise } from "./generators/special";
import {
  captureExercise,
  checkExercise,
  escapeExercise,
  generateCapture,
  generateCheck,
  generateEscape,
  generateValues,
  valuesExercise,
} from "./generators/tactics";
import { pick } from "./rng";
import type { Rng } from "./rng";
import type { Exercise, SpecialKind } from "./types";

const sqs = (names: string) => names.split(" ").map(parseSquare);

/** Hand-written exercises used when the random generator gives up (never in practice). */
export function fallbackExercise(lessonId: LessonId, kind: SpecialKind = "castle"): Exercise {
  switch (lessonId) {
    case "pawn":
      return movementExercise("pawn", parseFen("8/8/8/8/4p3/8/4P3/8 w - - 0 1"), parseSquare("e2"), sqs("e3 d3 e5"));
    case "rook":
      return movementExercise("rook", parseFen("8/8/8/3p4/8/8/3R4/8 w - - 0 1"), parseSquare("d2"), sqs("d4 d7 e4"));
    case "bishop":
      return movementExercise("bishop", parseFen("8/8/8/8/4p3/8/2B5/8 w - - 0 1"), parseSquare("c2"), sqs("d3 f5 c4"));
    case "knight":
      return movementExercise(
        "knight",
        parseFen("8/8/8/3p4/2pN4/3p4/8/8 w - - 0 1"),
        parseSquare("d4"),
        sqs("e6 b3 d6"),
      );
    case "queen":
      return movementExercise("queen", parseFen("8/8/8/8/8/2p5/8/Q7 w - - 0 1"), parseSquare("a1"), sqs("a5 d4 b3"));
    case "king":
      return movementExercise("king", parseFen("3r4/8/8/8/4K3/8/8/7k w - - 0 1"), parseSquare("e4"), sqs("e5 d5 e6"));
    case "capture":
      return captureExercise(parseFen("8/8/3n4/2p1r3/3P4/8/8/8 w - - 0 1"), parseSquare("d4"));
    case "check":
      return checkExercise(parseFen("4k3/8/8/8/8/8/8/R5K1 w - - 0 1"));
    case "escape":
      return escapeExercise(parseFen("4r1k1/8/8/8/8/8/3B4/4K3 w - - 0 1"));
    case "values":
      return valuesExercise(parseFen("8/8/8/4p3/1r6/3N4/5n2/8 w - - 0 1"))!;
    case "mate1":
      return mateExercise(parseFen("6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1"));
    case "special":
      if (kind === "enpassant") return specialExercise(parseFen("4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1"), kind);
      if (kind === "promotion") return specialExercise(parseFen("7k/2P5/8/8/8/8/8/4K3 w - - 0 1"), kind);
      return specialExercise(parseFen("4k3/8/8/8/8/8/5PPP/4K2R w K - 0 1"), "castle");
    case "fork":
      return forkExercise(parseFen("r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1"));
  }
}

/** Checks the invariants every exercise must satisfy (used as a guard after each attempt). */
export function isValidExercise(ex: Exercise): boolean {
  const pos = ex.position;
  if (!isSanePosition(pos) || inCheck(pos, "b")) return false;
  if (!ex.solutions.length) return false;
  if (!ex.solutions.every((m) => isLegalMove(pos, m))) return false;
  if (ex.markers.length && !ex.solutions.some((m) => ex.markers.includes(m.to))) return false;
  return true;
}

const ATTEMPTS: Partial<Record<LessonId, number>> = { mate1: 1500, fork: 800, escape: 600, values: 800 };

function withRetries(
  attempts: number,
  attempt: (progress: number) => Exercise | null,
  fallback: () => Exercise,
): Exercise {
  for (let i = 0; i < attempts; i++) {
    const ex = attempt(i / attempts);
    if (ex && isValidExercise(ex)) return ex;
  }
  return fallback();
}

/** A new exercise for the lesson. Deterministic for a given RNG state; always terminates. */
export function generateExercise(lessonId: LessonId, rng: Rng): Exercise {
  const attempts = ATTEMPTS[lessonId] ?? 400;
  const fallback = () => fallbackExercise(lessonId);
  switch (lessonId) {
    case "pawn":
      return withRetries(attempts, () => generateLonePiece("pawn", "p", rng), fallback);
    case "rook":
      return withRetries(attempts, () => generateLonePiece("rook", "r", rng), fallback);
    case "bishop":
      return withRetries(attempts, () => generateLonePiece("bishop", "b", rng), fallback);
    case "knight":
      return withRetries(attempts, () => generateLonePiece("knight", "n", rng), fallback);
    case "queen":
      return withRetries(attempts, () => generateLonePiece("queen", "q", rng), fallback);
    case "king":
      return withRetries(attempts, () => generateKing(rng), fallback);
    case "capture":
      return withRetries(attempts, () => generateCapture(rng), fallback);
    case "check":
      return withRetries(attempts, () => generateCheck(rng), fallback);
    case "escape":
      return withRetries(attempts, (progress) => generateEscape(rng, progress), fallback);
    case "values":
      return withRetries(attempts, () => generateValues(rng), fallback);
    case "mate1":
      return withRetries(attempts, () => generateMate(rng), fallback);
    case "special": {
      const kind = pick(rng, SPECIAL_KINDS);
      return withRetries(attempts, () => generateSpecial(rng, kind), () => fallbackExercise("special", kind));
    }
    case "fork":
      return withRetries(attempts, () => generateFork(rng), fallback);
  }
}
