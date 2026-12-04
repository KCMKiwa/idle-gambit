// Shared contract between the puzzle generators and the economy. Order = unlock order.
export const LESSON_IDS = [
  "pawn",
  "rook",
  "bishop",
  "knight",
  "queen",
  "king",
  "capture",
  "check",
  "escape",
  "values",
  "mate1",
  "special",
  "fork",
] as const;

export type LessonId = (typeof LESSON_IDS)[number];
