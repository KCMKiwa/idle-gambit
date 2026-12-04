// Public API of the game economy. The UI imports from "@/lib/game" only.
export * from "./types";
export * from "./constants";
export {
  eloFor,
  runInsightForElo,
  masteryLevelFor,
  masteryProgressFor,
  masteryThreshold,
  milestoneMultiplier,
  nextMilestone,
  bulkCost,
  maxAffordable,
  type MasteryProgress,
} from "./math";
export { createInitialState, defaultSettings } from "./state";
export { reduce } from "./reducer";
export * from "./selectors";
export {
  ACHIEVEMENTS,
  ACHIEVEMENT_IDS,
  achievementRows,
  achievementById,
  isAchievementId,
  type AchievementDef,
  type AchievementRow,
} from "./achievements";
export { sanitizeState } from "./sanitize";
export {
  saveGame,
  loadGame,
  saveGameAsync,
  loadGameAsync,
  saveGameOnExit,
  clearSave,
  exportSave,
  importSave,
  serialize,
  type LoadResult,
  type LoadStatus,
} from "./save";
export { formatNumber, formatRate, formatMultiplier, formatDuration } from "./format";
export { nextGoal, tabAlerts, type Goal, type GoalStep, type TabAlerts } from "./guide";
