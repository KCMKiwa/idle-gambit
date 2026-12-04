import type { PieceType } from "@/lib/chess";
import type { LessonId } from "@/lib/game";
import { LESSONS as LESSON_CONTENT } from "@/lib/puzzles";

/** Piece type of each chess glyph the lessons use as their icon. */
const GLYPH_PIECE: Readonly<Record<string, PieceType>> = {
  "♔": "k",
  "♚": "k",
  "♕": "q",
  "♛": "q",
  "♖": "r",
  "♜": "r",
  "♗": "b",
  "♝": "b",
  "♘": "n",
  "♞": "n",
  "♙": "p",
  "♟": "p",
};

/** The piece sprite that stands for a lesson (its icon glyph as a pixel piece); pawn as fallback. */
export function lessonPiece(id: LessonId): PieceType {
  return GLYPH_PIECE[LESSON_CONTENT[id].icon] ?? "p";
}
