// Public API of the Checkmate Factory (version 3). The UI imports from "@/lib/factory" only.
export * from "./types";
export * from "./constants";
export { createInitialState, defaultSettings } from "./state";
export { reduce, canStartBoss } from "./reducer";
export * from "./selectors";
export { nextGoal, tutorialView, bossTauntsActive, type Goal, type GoalKind, type TutorialView } from "./guide";
export {
  ACHIEVEMENTS,
  ACHIEVEMENT_IDS,
  achievementById,
  achievementRows,
  isAchievementId,
  type AchievementDef,
  type AchievementRow,
} from "./achievements";
export {
  atGate,
  bulkCost,
  maxAffordable,
  workshopCost,
  boardCost,
  coachCost,
  prizeOf,
  clickPower,
  tablesOf,
  queueCap,
  strikesNeeded,
  setsInStock,
  offlineEfficiency,
  gateOf,
} from "./rules";
export { sanitizeState, isFactorySave, isLegacySave } from "./sanitize";
export {
  saveGame,
  loadGame,
  saveGameAsync,
  loadGameAsync,
  saveGameOnExit,
  clearSave,
  legacyBackup,
  exportSave,
  importSave,
  serialize,
  type LoadResult,
  type LoadStatus,
} from "./save";
export { formatNumber, formatRate, formatMultiplier, formatDuration } from "../game/format";
