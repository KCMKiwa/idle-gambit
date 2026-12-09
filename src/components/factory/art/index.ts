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
  brilliantFountain,
  burstWoodChips,
  celebrateFactory,
  flyGold,
  immortalFx,
  perfectCutFx,
  type FactoryCeremonyKind,
} from "./fx";
export { hashString, usePlayCount, usePlayed, useReducedMotion, type ReplayKey } from "./motion";

// Version 3.1, the Opening Tree and its flair (SPEC §14.6).
export {
  NODE_ICON_KEYS,
  NODE_ICON_PALETTE,
  NODE_ICON_SIZE,
  NODE_ICONS,
  isNodeIconKey,
  type NodeIconKey,
} from "@/components/art";
export { NodeIcon, type NodeIconProps } from "./NodeIcon";
export {
  HEX_DIRECTIONS,
  MASTERY_NODE_SIZE,
  NODE_SIZE,
  TREE_CELL,
  TREE_UNIT,
  cellToPx,
  hexDistance,
  nodeBox,
} from "./treeGeometry";
export {
  BOSS_LEAGUE,
  MAX_PIPS,
  TREE_BRANCHES,
  TREE_NODE_STATES,
  TreeNode,
  type BossId,
  type TreeBranch,
  type TreeNodeProps,
  type TreeNodeState,
} from "./TreeNode";
export { TREE_GROUND_TILE, TreeEdge, TreeGround, type TreeCell, type TreeEdgeProps, type TreeGroundProps } from "./TreeEdge";
export { BRANCH_LABELS, NODE_CARD_WIDTH, NodeCard, type NodeCardProps } from "./NodeCard";
export {
  TEMPO_BAR_HEIGHT,
  TEMPO_BAR_WIDTH,
  TempoMeter,
  TrophyChip,
  tempoLabel,
  type TempoMeterProps,
  type TrophyChipProps,
} from "./Tempo";
export {
  BRILLIANT_MS,
  BrilliantStamp,
  CardShake,
  IMMORTAL_MS,
  ImmortalStamp,
  OnFireOverlay,
  PerfectCutSpark,
  RAINBOW,
  type BrilliantStampProps,
  type CardShakeProps,
  type ImmortalStampProps,
  type OnFireOverlayProps,
  type PerfectCutSparkProps,
} from "./Flair";
export { DAILY_GAMBIT_WIDTH, DailyGambit, type DailyGambitProps } from "./DailyGambit";
export { LeagueBackdrop, SceneLayers, type LeagueBackdropProps } from "./LeagueBackdrop";
export {
  INTRO_PANEL_COUNT,
  INTRO_PANEL_HEIGHT,
  INTRO_PANEL_WIDTH,
  IntroPanel,
  YOU_CHARACTER,
  type IntroPanelProps,
} from "./IntroPanel";
export { spriteSvg, spriteUrl } from "./pixelUri";

// Version 4, the board screen (SPEC §15.3–§15.7, §15.9; CSS in the "Board screen art" block of
// globals.css, `ig-bd4-*`). Props only; squares 0..63 with a1 = 0 and White at the bottom.
export {
  ARENA_PIECE_KINDS,
  ARENA_SQUARE,
  COACH_SQUARE,
  KIND_LETTER,
  formatClock,
  frameWidth,
  guardTone,
  lungeVector,
  pieceScale,
  squareCenter,
  squareFileRank,
  squareOrigin,
  type ArenaColor,
  type ArenaPieceKind,
  type ArenaPoint,
  type PieceLetter,
} from "./boardArt";
export { ArenaBoard, MAX_STACKED_BOARDS, type ArenaBoardProps } from "./ArenaBoard";
export { ArenaPiece, GUARD_BAR_WIDTH, type ArenaPieceProps } from "./ArenaPiece";
export {
  BRILLIANT_MOVE_TEXT,
  BrilliantMoveStamp,
  CAPTURE_BURST_MS,
  COIN_FLY_MS,
  CaptureBurst,
  CheckRing,
  CoinFly,
  DAMAGE_POP_MS,
  DamagePop,
  KING_TOPPLE_MS,
  KingTopple,
  MATE_STAMP_MS,
  MAX_CAPTURE_CHIPS,
  MateStamp,
  immortalBanner,
  type BrilliantMoveStampProps,
  type CaptureBurstProps,
  type CheckRingProps,
  type CoinFlyProps,
  type DamagePopProps,
  type DamagePopVariant,
  type KingToppleProps,
  type MateStampProps,
} from "./BoardEffects";
export { CLOCK_LOW_MS, ChessClock, clockState, type ChessClockProps, type ChessClockState } from "./ChessClock";
export { COACH_TILE, CoachBoard, type CoachBoardPiece, type CoachBoardProps, type CoachBoardState } from "./CoachBoard";
export {
  HAND_CURSOR_OPEN,
  HAND_CURSOR_STRIKE,
  MAX_TRAIL_POINTS,
  SweepTrail,
  handCursor,
  type SweepTrailProps,
  type TrailPoint,
} from "./HandCursor";
export { BlunderTag, GoldenKnightSprite, type BlunderTagProps, type GoldenKnightSpriteProps } from "./BoardIncidents";
export {
  BoardFlash,
  BrilliantBolt,
  COIN_RAIN,
  CoinRain,
  FlightText,
  FrameFlames,
  FrameFlash,
  HIT_SPARKS,
  HitSparks,
  ImmortalRays,
  MATE_RAYS,
  MateRays,
  RecruitDust,
  WhiteKing,
} from "./DramaEffects";

// Version 4.1, the Stage (SPEC §16.3; CSS in the `ig-st-` block of globals.css).
export { FELT_LOOP_MS, StageFelt, type StageFeltProps } from "./StageFelt";
