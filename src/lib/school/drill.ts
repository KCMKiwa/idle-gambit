// Master Class drills: generation (bounded retries, hand-written fallbacks) and answer checking.
import { isLegalMove, parseFen, sameMove } from "../chess";
import type { Move } from "../chess";
import { illegalReason, normalizeMove } from "../puzzles/answer";
import { pick } from "../puzzles/rng";
import type { Rng } from "../puzzles/rng";
import { isValidDrill } from "./drills/common";
import {
  MATE_PATTERNS,
  generateMateInOne,
  generateMateInTwo,
  mateInOneDrill,
  mateInTwoDrill,
  mateTwoWrong,
  mateWrong,
} from "./drills/mates";
import { PRINCIPLES, findPrinciple, principleCorrect, principleDrill, principleWrong } from "./drills/principles";
import {
  attackedPiece,
  freePieceCorrect,
  freePieceDrill,
  freePieceWrong,
  generateFreePiece,
  generateSavePiece,
  savePieceCorrect,
  savePieceDrill,
  savePieceWrong,
} from "./drills/safety";
import { generatePin, generateSkewer, tacticCorrect, tacticDrill, tacticWrong } from "./drills/tactics";
import type { Drill, DrillAnswer, DrillChapterId, DrillContinuation, DrillKind, MatePattern } from "./types";

export const DRILL_CHAPTERS: readonly DrillChapterId[] = ["safety", "tactics", "mates", "principles"];

export const DRILL_KINDS: Record<DrillChapterId, readonly DrillKind[]> = {
  safety: ["free-piece", "save-piece"],
  tactics: ["pin", "skewer"],
  mates: ["mate1", "mate2"],
  principles: ["principle"],
};

export function isDrillChapter(id: string): id is DrillChapterId {
  return (DRILL_CHAPTERS as readonly string[]).includes(id);
}

/** Retries per drill kind before the hand-written fallback. */
const ATTEMPTS: Record<DrillKind, number> = {
  "free-piece": 400,
  "save-piece": 400,
  pin: 600,
  skewer: 600,
  mate1: 400,
  mate2: 400,
  principle: 1,
};

/** Hand-written drills used when the generator gives up. Each passes the same checks. */
export function fallbackDrill(kind: DrillKind, pattern: MatePattern = "back-rank"): Drill {
  switch (kind) {
    case "free-piece":
      // Qxg4 wins a knight for free; Qxd4 takes a pawn defended by the e5 pawn and loses the queen.
      return freePieceDrill(parseFen("4k3/8/3p4/4p3/3p2n1/8/8/3QK3 w - - 0 1"));
    case "save-piece": {
      // The knight on e4 is attacked by the d5 pawn.
      const pos = parseFen("4k3/8/8/3p4/4N3/8/8/4K3 w - - 0 1");
      return savePieceDrill(pos, attackedPiece(pos)!);
    }
    case "pin":
      // Bb5 pins the rook on c6 to the king on e8.
      return tacticDrill(parseFen("4k3/8/2r5/8/8/8/4B3/4K3 w - - 0 1"), "pin")!;
    case "skewer":
      // Ra5+ skewers the king on c5 and the rook on g5.
      return tacticDrill(parseFen("8/8/8/2k3r1/8/8/8/R3K3 w - - 0 1"), "skewer")!;
    case "mate1":
      if (pattern === "ladder") return mateInOneDrill(parseFen("7k/1R6/8/8/8/8/8/R5K1 w - - 0 1"), "ladder")!;
      if (pattern === "queen-support") return mateInOneDrill(parseFen("7k/8/7K/8/8/8/8/6Q1 w - - 0 1"), "queen-support")!;
      return mateInOneDrill(parseFen("6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1"), "back-rank")!;
    case "mate2":
      // Rb7+ drives the king to the back rank, then Ra8 mates.
      return mateInTwoDrill(parseFen("8/4k3/R7/8/8/8/8/1R4K1 w - - 0 1"))!;
    case "principle":
      return principleDrill(PRINCIPLES[0]);
  }
}

function withRetries(attempts: number, attempt: () => Drill | null, fallback: () => Drill): Drill {
  for (let i = 0; i < attempts; i++) {
    const d = attempt();
    if (d && isValidDrill(d)) return d;
  }
  return fallback();
}

/**
 * A new drill for a drill chapter. `kind` forces a sub-type (it must belong to the chapter);
 * otherwise the RNG chooses. Deterministic for a given RNG state; always terminates.
 */
export function generateDrill(chapterId: DrillChapterId, rng: Rng, kind?: DrillKind): Drill {
  const kinds = DRILL_KINDS[chapterId];
  if (kind !== undefined && !kinds.includes(kind)) throw new Error(`Drill kind ${kind} is not part of ${chapterId}`);
  const k = kind ?? (chapterId === "mates" ? (rng() < 0.6 ? "mate1" : "mate2") : pick(rng, kinds));
  switch (k) {
    case "free-piece":
      return withRetries(ATTEMPTS[k], () => generateFreePiece(rng), () => fallbackDrill(k));
    case "save-piece":
      return withRetries(ATTEMPTS[k], () => generateSavePiece(rng), () => fallbackDrill(k));
    case "pin":
      return withRetries(ATTEMPTS[k], () => generatePin(rng), () => fallbackDrill(k));
    case "skewer":
      return withRetries(ATTEMPTS[k], () => generateSkewer(rng), () => fallbackDrill(k));
    case "mate1": {
      const pattern = pick(rng, MATE_PATTERNS);
      return withRetries(ATTEMPTS[k], () => generateMateInOne(rng, pattern), () => fallbackDrill(k, pattern));
    }
    case "mate2":
      return withRetries(ATTEMPTS[k], () => generateMateInTwo(rng), () => fallbackDrill(k));
    case "principle":
      return principleDrill(pick(rng, PRINCIPLES));
  }
}

function correctMessage(drill: Drill, move: Move): string {
  const pos = drill.position;
  switch (drill.kind) {
    case "free-piece":
      return freePieceCorrect(pos, move);
    case "save-piece": {
      const victim = attackedPiece(pos);
      return victim === null ? drill.explain : savePieceCorrect(pos, move, victim);
    }
    case "pin":
    case "skewer":
      return tacticCorrect(pos, move) || drill.explain;
    case "principle": {
      const entry = findPrinciple(drill.principleId);
      return entry ? principleCorrect(entry, move) : drill.explain;
    }
    default:
      return drill.explain;
  }
}

function wrongMessage(drill: Drill, move: Move): string {
  const pos = drill.position;
  switch (drill.kind) {
    case "free-piece":
      return freePieceWrong(pos, move);
    case "save-piece":
      return savePieceWrong(pos, move);
    case "pin":
    case "skewer":
      return tacticWrong(pos, move, drill.kind);
    case "mate1":
      return mateWrong(pos, move);
    case "mate2":
      return drill.step === 2 ? mateWrong(pos, move) : mateTwoWrong(pos, move);
    case "principle": {
      const entry = findPrinciple(drill.principleId);
      return entry ? principleWrong(entry, pos, move) : "That move does not follow the opening principles here.";
    }
  }
}

/** Checks a move against the drill. The message explains the idea when the move is wrong. */
export function checkDrillAnswer(drill: Drill, rawMove: Move): DrillAnswer {
  const pos = drill.position;
  const move = normalizeMove(pos, rawMove);
  if (drill.solutions.some((s) => sameMove(s, move))) return { correct: true, message: correctMessage(drill, move) };
  if (!isLegalMove(pos, move)) return { correct: false, message: illegalReason(pos, move) };
  return { correct: false, message: wrongMessage(drill, move) };
}

/**
 * For a two-step drill (mate in two): Black's reply and the next step after an accepted first
 * move. Null for one-step drills and for moves that are not accepted.
 */
export function continueDrill(drill: Drill, rawMove: Move): DrillContinuation | null {
  if (!drill.continuations) return null;
  const move = normalizeMove(drill.position, rawMove);
  return drill.continuations.find((c) => sameMove(c.first, move)) ?? null;
}

export { isValidDrill };
