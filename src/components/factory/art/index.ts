// The art and presentational pieces of version 3, the Checkmate Factory (SPEC §13.4). Every
// component is props in, CSS motion out: no game state, no timers that change game data. Sprite
// data lives in the shared kit (`src/components/art`: `factory.ts`, `crests.ts`, the new icons).
export { Workbench, RAW_WOOD_PALETTE, WORKBENCH_HEIGHT, WORKBENCH_WIDTH, carvedRows, type WorkbenchProps } from "./Workbench";
export { WorkshopSprite, workshopScale, type WorkshopSpriteProps } from "./WorkshopSprite";
export {
  MAX_ATTACKERS,
  MINI_BOARD_SIZES,
  MiniBoard,
  NET_SQUARES,
  attackersFor,
  litNetSquares,
  walkFraction,
  type MiniBoardProps,
  type MiniBoardSize,
  type RecipeCounts,
} from "./MiniBoard";
export { RecipeRow, recipeText, type RecipeRowProps } from "./RecipeRow";
export { HitPips, type HitPipsProps } from "./HitPips";
export { Fuse, type FuseProps } from "./Fuse";
export { CheckAlarm, type CheckAlarmProps } from "./CheckAlarm";
export { IceOverlay, type IceOverlayProps } from "./IceOverlay";
export { ChainOverlay, type ChainOverlayProps } from "./ChainOverlay";
export { SpriteStrip, type SpriteStripProps } from "./SpriteStrip";
export { ChipBurst, WOOD_CHIP_COLORS, chipsFor, type ChipBurstProps } from "./ChipBurst";
export { BoardCoach, FOREMAN_CHARACTER, type BoardCoachKind, type BoardCoachProps } from "./BoardCoach";
export {
  CeremonyLeagueUp,
  CeremonyMilestone,
  CeremonyMillion,
  formatCount,
  type CeremonyLeagueUpProps,
  type CeremonyMilestoneProps,
  type CeremonyMillionProps,
} from "./Ceremonies";
export {
  FACTORY_CEREMONY_MS,
  GOLD_COUNTER,
  burstWoodChips,
  celebrateFactory,
  flyGold,
  type FactoryCeremonyKind,
} from "./fx";
export { hashString, usePlayed, useReducedMotion, type ReplayKey } from "./motion";
