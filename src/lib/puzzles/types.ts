import type { Move, Position } from "../chess";
import type { LessonId } from "../lessonIds";

/** Sub-types of the `special` lesson. */
export type SpecialKind = "castle" | "enpassant" | "promotion";

/** One "make one move as White" exercise. Field names are a contract with the UI. */
export interface Exercise {
  lessonId: LessonId;
  /** White to move. */
  position: Position;
  /** e.g. "Move the bishop to a ★". */
  prompt: string;
  /** ★ squares drawn on the board (may be empty). */
  markers: number[];
  /** Every accepted move: never empty, all legal in `position`. Promotions are queen promotions. */
  solutions: Move[];
  /** One or two sentences shown after a correct answer. */
  explain: string;
  /** Only for the `special` lesson: which special move the exercise is about. */
  kind?: SpecialKind;
}

export interface AnswerResult {
  correct: boolean;
  message: string;
}

export interface LessonDemo {
  position: Position;
  /** Squares to highlight in the intro diagram. */
  highlights: number[];
}

export interface LessonContent {
  id: LessonId;
  name: string;
  /** A filled chess piece glyph (U+265A-U+265F). */
  icon: string;
  summary: string;
  rules: string[];
  demo: LessonDemo;
  tip: string;
}
