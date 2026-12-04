// Master Class (SPEC §12.3): public API. Import only from "@/lib/school".
export type {
  AutoReply,
  ChapterContent,
  ChapterKind,
  Drill,
  DrillAnswer,
  DrillChapterId,
  DrillContinuation,
  DrillKind,
  EndgameKind,
  EndgameOutcome,
  EndgameSetup,
  ExpectedMove,
  LinePly,
  LineRun,
  MatePattern,
  Opening,
  OpeningId,
  OpeningLine,
  PlayerMoveResult,
} from "./types";
export { CHAPTERS } from "./chapters";
export {
  DRILL_CHAPTERS,
  DRILL_KINDS,
  checkDrillAnswer,
  continueDrill,
  fallbackDrill,
  generateDrill,
  isDrillChapter,
  isValidDrill,
} from "./drill";
export { PATTERN_NAME } from "./drills/mates";
export { PRINCIPLES } from "./drills/principles";
export type { PrinciplePosition, PrincipleMove } from "./drills/principles";
export {
  OPENINGS,
  OPENING_IDS,
  applyPlayerMove,
  autoReply,
  currentPly,
  expectedMove,
  isLineDone,
  isPlayerTurn,
  lineMoves,
  linePositions,
  startLine,
} from "./openings";
export { ENDGAME_INFO, ENDGAME_KINDS, endgameOutcome, generateEndgame } from "./endgames";
export { CHAPTER_GOALS, completedRounds, nextGoal, starsFor } from "./stars";
export type { Stars } from "./stars";
