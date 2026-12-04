import type { Color, Move, PieceType, Position } from "../chess";
import type { ChapterId } from "../curriculumIds";
import type { Exercise, LessonDemo } from "../puzzles";

/** How a chapter is trained. */
export type ChapterKind = "drill" | "line" | "endgame";

export interface ChapterContent {
  id: ChapterId;
  name: string;
  /** Piece type drawn as the chapter's sprite. */
  icon: PieceType;
  summary: string;
  /** 2-4 short bullets. */
  rules: string[];
  tip: string;
  kind: ChapterKind;
  demo: LessonDemo;
}

/** Chapters trained with generated or curated one-move drills. */
export type DrillChapterId = "safety" | "tactics" | "mates" | "principles";

/**
 * Sub-types of the drills:
 * - `free-piece`: take the piece that can be won for free (safety a)
 * - `save-piece`: a white piece is attacked, save it (safety b)
 * - `pin`, `skewer`: tactics
 * - `mate1`: mate in one by a named pattern; `mate2`: forced mate in two (two steps)
 * - `principle`: curated early position
 */
export type DrillKind = "free-piece" | "save-piece" | "pin" | "skewer" | "mate1" | "mate2" | "principle";

export type MatePattern = "back-rank" | "ladder" | "queen-support";

/**
 * One drill: the `Exercise` shape (position, prompt, markers, solutions, explain) without the
 * lesson id, so the existing board can show it. Answers go through `checkDrillAnswer`.
 */
export interface Drill extends Omit<Exercise, "lessonId" | "kind"> {
  chapterId: DrillChapterId;
  kind: DrillKind;
  /** Always White in the Master Class drills. */
  sideToMove: Color;
  /** `mate1` drills, and the second step of `mate2` when the final mate fits a pattern. */
  pattern?: MatePattern;
  /** `mate2` only: 1 for the first move, 2 for the mating move. */
  step?: 1 | 2;
  /** `mate2` step 1 only: Black's reply and the second step after each accepted first move. */
  continuations?: DrillContinuation[];
  /** `principle` only: id of the curated position. */
  principleId?: string;
  /** `principle` only: the moves played from the start (coordinate form, e.g. "e2e4"). */
  history?: string[];
}

export interface DrillContinuation {
  /** An accepted first move. */
  first: Move;
  /** Black's answer (the defence that leaves White the fewest mates). */
  reply: Move;
  /** Position after `reply`, White to move, with every mating move as a solution. */
  next: Drill;
}

export interface DrillAnswer {
  correct: boolean;
  message: string;
}

// ---------------------------------------------------------------------------
// Opening lines
// ---------------------------------------------------------------------------

export type OpeningId = "italian" | "e4e5" | "qgd";

export interface LinePly {
  /** Coordinate form, e.g. "e2e4"; castling is the king's move ("e1g1"). */
  move: string;
  /** True for the player's moves (the trained side). */
  player: boolean;
  /** Player moves: one sentence, why this move. */
  idea?: string;
  /** Opponent moves: a short note where useful. */
  note?: string;
}

export interface OpeningLine {
  name: string;
  plies: LinePly[];
}

export interface Opening {
  id: OpeningId;
  name: string;
  playerColor: Color;
  lines: OpeningLine[];
}

/** State of one pass through a line. Plain data, safe to keep in React state. */
export interface LineRun {
  openingId: OpeningId;
  lineIndex: number;
  /** Number of plies already played. */
  ply: number;
  position: Position;
  /** Wrong player moves so far in this pass. */
  mistakes: number;
}

export interface ExpectedMove {
  move: Move;
  idea: string;
}

export interface PlayerMoveResult {
  run: LineRun;
  correct: boolean;
  /** The idea of the expected move (shown after a right or a wrong move). */
  idea: string;
}

export interface AutoReply {
  run: LineRun;
  move: Move;
  note?: string;
}

// ---------------------------------------------------------------------------
// Endgames
// ---------------------------------------------------------------------------

export type EndgameKind = "KRRvK" | "KQvK" | "KRvK";

export interface EndgameSetup {
  kind: EndgameKind;
  /** White to move, legal, not stalemate, no white piece next to the black king. */
  position: Position;
  /** White must mate within this many of its own moves. */
  moveLimit: number;
  name: string;
  prompt: string;
  method: string;
}

export type EndgameOutcome = "won" | "stalemate" | "material-lost" | "out-of-moves" | "ongoing";
