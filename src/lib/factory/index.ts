// Public API of the game (version 4, the Board). The UI imports from "@/lib/factory" only.
export * from "./types";
export * from "./constants";
export { createInitialState, defaultSettings } from "./state";
export { reduce, canStartBoss, canStartSeason, nextSeasonMultiplier } from "./reducer";
export * from "./selectors";
export * from "./boardView";
export * from "./runView";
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
  gateOf,
  prizeOf,
  handPowerOf,
  armyDpsOf,
  simulOf,
  coachCountOf,
  offlineEfficiencyOf,
  armyCountOf,
} from "./rules";
export { fileOf, rankOf, knightSquares, neighbourSquares } from "./board";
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
  SHORT_LABEL_MAX,
  shortEffectLabel,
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
export { sanitizeState, isFactorySave, isLegacySave, isV3Save } from "./sanitize";
export {
  saveGame,
  loadGame,
  saveGameAsync,
  loadGameAsync,
  saveGameOnExit,
  clearSave,
  legacyBackup,
  keptOldSave,
  exportSave,
  importSave,
  serialize,
  type LoadResult,
  type LoadStatus,
} from "./save";
export { formatNumber, formatRate, formatMultiplier, formatDuration } from "../game/format";
export { chapterView, newsOf, CHAPTER_LEAGUES, FIRST_CHAPTER_NEW, type ChapterView } from "./chapterView";
export { FIGHT_FELT, HALL_COLORS_INDEX, LEAGUE_COLORS, TITLE_COLORS, feltVars, leagueColors, type LeagueColors } from "./leagueColors";
