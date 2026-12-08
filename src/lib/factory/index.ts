// Public API of the Checkmate Factory (version 3). The UI imports from "@/lib/factory" only.
export * from "./types";
export * from "./constants";
export { createInitialState, defaultSettings } from "./state";
export { reduce, canStartBoss, canStartSeason, nextSeasonMultiplier } from "./reducer";
export * from "./selectors";
export { HINT_IDS, hintDue, hintsFromProgress, isHintId, pendingTips, tipToast } from "./hints";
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
export {
  TREE,
  NODE_IDS,
  ROOT_ID,
  BRANCHES,
  BRANCH_NAME,
  BRANCH_THEME,
  NODE_ICONS,
  EFFECTS,
  EFFECT_KINDS,
  isNodeId,
  nodeById,
  childrenOf,
  nodeCentre,
  type Branch,
  type NodeIcon,
  type NodeDef,
  type NodeLevel,
  type NodeEffect,
  type EffectKind,
  type Currency,
} from "./tree";
export { levelOf, maxLevelOf, isRevealed, nodeNext, canBuyNode, type NodeBlock, type NodeNext } from "./treeRules";
export {
  effectText,
  effectLine,
  treeView,
  treeNodeView,
  upNext,
  UP_NEXT_MAX,
  lockedNext,
  LOCKED_NEXT_MAX,
  trophiesSpent,
  treeBadge,
  tempoView,
  trophyView,
  seasonView,
  introView,
  INTRO_PANELS,
  flashesSince,
  type TreeNodeState,
  type TreeNodeView,
  type TreeEdgeView,
  type TreeBounds,
  type EffectText,
  type TreeView,
  type TempoView,
  type TrophyView,
  type SeasonRecordRow,
  type SeasonView,
  type IntroView,
} from "./treeView";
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
