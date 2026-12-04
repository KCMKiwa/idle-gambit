// Balance constants and data tables for the economy (SPEC §7). Numbers here are tuned by the
// pacing simulation (`simulate.test.ts`); the structure follows the spec.
import type { BotId, ChapterId } from "../curriculumIds";
import { LESSON_IDS, type LessonId } from "../lessonIds";
import type { CrownUpgradeId, RivalId, TutorialStep, UpgradeId } from "./types";

/** 2 = version 2 "Road to 1000" (chapters, games, tutorial). Version 1 saves still load. */
export const SAVE_VERSION = 2;
export const SAVE_KEY = "idle-gambit-save";
export const SAVE_BACKUP_KEY = "idle-gambit-save-backup";
/** Desktop only: set once a `localStorage` save has been adopted onto disk. */
export const SAVE_ADOPTED_KEY = "idle-gambit-save-adopted";

/** Largest value any currency may hold; keeps every number finite. */
export const MAX_VALUE = 1e300;

// ---------------------------------------------------------------- Elo
/**
 * Elo = floor(ELO_BASE + ELO_SCALE · log10(1 + runInsight / ELO_DIVISOR)).
 * Version 2 (SPEC §12.1): the scale went from 150 to 37.5 (÷4) and every rival Elo moved from
 * 400 + d to 400 + d/4, so each rival keeps exactly its run Insight requirement: every 75 Elo step
 * needs ×100 run Insight (×470 for the Club Champion). 20 puts the first title at ~3 min.
 * Rival thresholds in run Insight: 410, 4.3e4, 4.3e6, 4.3e8, 4.3e10, 4.3e12, 4.3e14, 2e17.
 * The shown Elo is capped at the next unbeaten rival's Elo (`elo` in selectors.ts).
 */
export const ELO_BASE = 400;
export const ELO_SCALE = 37.5;
export const ELO_DIVISOR = 20;

// ---------------------------------------------------------------- manual solving
export const COMBO_STEP = 0.1;
export const COMBO_START = 1;
export const COMBO_BASE_CAP = 3;
export const HINT_FACTOR = 0.5;
/** Reward factor per speed grade (index = SolveGrade): none, Great (!), Brilliant (!!). */
export const GRADE_MULTIPLIERS: readonly number[] = [1, 1.5, 2];
/** A correct, un-hinted answer within this many ms earns the grade: [Great, Brilliant]. */
export const GRADE_WINDOWS_MS: readonly number[] = [5_000, 2_000];
/** Mastery level L needs MASTERY_STEP · L · (L + 1) / 2 manual solves. */
export const MASTERY_STEP = 5;
/** Additive production bonus per mastery level for that lesson's students. */
export const MASTERY_BONUS = 0.25;

// ---------------------------------------------------------------- students
export const STUDENT_COST_GROWTH = 1.15;
export const MILESTONES: readonly number[] = [10, 25, 50, 100, 150, 200];
export const MILESTONE_FACTOR = 2;

// ---------------------------------------------------------------- global multipliers
export const TITLE_MULTIPLIER = 2;
export const CROWN_BONUS = 0.05;
export const ACHIEVEMENT_BONUS = 0.01;

// ---------------------------------------------------------------- matches
export const MATCH_TIMER_S = 20;
export const MATCH_TIMER_RELAXED_S = 60;
export const MATCH_COOLDOWN_MS = 30_000;

// ---------------------------------------------------------------- analysis engine (run by the UI)
export const ENGINE_INTERVAL_MS = 4_000;
export const ENGINE_PAUSE_MS = 10_000;

// ---------------------------------------------------------------- offline / ticks
const HOUR = 3_600_000;
export const OFFLINE_CAP_MS = 8 * HOUR;
export const OFFLINE_EFFICIENCY = 0.5;
export const TABLEBASE_CAP_MS = 24 * HOUR;
export const TABLEBASE_EFFICIENCY = 1;
/** The offline modal is only worth showing above this elapsed time. */
export const OFFLINE_REPORT_MIN_MS = 60_000;
/**
 * A live tick whose gap is at most this long is credited at 100 % (a throttled background tab
 * loses nothing). Longer gaps (sleeping laptop, frozen tab) are treated exactly like offline time.
 */
export const LIVE_TICK_MAX_MS = 5 * 60_000;

// ---------------------------------------------------------------- Promotion / Crowns
export const PROMOTION_MIN_TITLE = 5;
/** Crowns gained = floor(sqrt(runInsight / CROWN_DIVISOR)). Tuned from 1e8 (see simulate.test.ts). */
export const CROWN_DIVISOR = 5e10;
export const OPENING_PREP_STUDENTS = 10;
export const INTUITION_MANUAL_FACTOR = 3;
export const INTUITION_COMBO_START = 2;
export const SIMUL_FACTOR = 3;

// ---------------------------------------------------------------- Golden Knight (SPEC §9a)
// The knight itself (when it appears, which reward) is decided by the UI; these are its payouts.
/** Blitz: all production is multiplied by this while it runs. */
export const BLITZ_MULTIPLIER = 7;
/** Blitz length; catching another knight during Blitz restarts it at full length. */
export const BLITZ_MS = 30_000;
/** The Insight lump pays this many seconds of the current (un-boosted) production … */
export const GOLDEN_LUMP_SECONDS = 180;
/** … but at least this many plain manual pawn rewards (no combo), so the early game gets something. */
export const GOLDEN_LUMP_MIN_PAWN_SOLVES = 10;

// ---------------------------------------------------------------- coaches
export const COACH_REQUIRES_TITLE = 2;
/** Coach cost = COACH_COST_FACTOR · that lesson's student base cost. */
export const COACH_COST_FACTOR = 100;
/**
 * The Head Coach (all enabled coaches as one buyer, SPEC §12.2) buys one student at a time; at
 * most this many per live tick (10 ticks per second, so a big balance is spent within seconds) …
 */
export const COACH_MAX_BUYS_PER_TICK = 200;
/** … and at most this many after an offline catch-up or a long gap. */
export const COACH_MAX_BUYS_OFFLINE = 5_000;

// ---------------------------------------------------------------- Master Class (SPEC §12.3)
/** How a chapter is practised: single drills, opening lines, or endgames played out. */
export type ChapterKind = "drill" | "line" | "endgame";

export const CHAPTER_KIND: Readonly<Record<ChapterId, ChapterKind>> = {
  safety: "drill",
  tactics: "drill",
  mates: "drill",
  principles: "drill",
  italian: "line",
  e4e5: "line",
  qgd: "line",
  endgames: "endgame",
};

/**
 * Highest title ever won (`bestTitle`) that opens a chapter. Titles reset on Promotion, `bestTitle`
 * does not: once a chapter has opened it stays open, like its progress and stars.
 */
export const CHAPTER_REQUIRES_TITLE: Readonly<Record<ChapterId, number>> = {
  safety: 3,
  tactics: 4,
  mates: 4,
  principles: 5,
  italian: 5,
  e4e5: 5,
  qgd: 5,
  endgames: 5,
};

/** Progress needed for stars 1, 2, 3: drills counted, or clean rounds for lines and endgames. */
export const CHAPTER_STARS: Readonly<Record<ChapterKind, readonly number[]>> = {
  drill: [5, 15, 30],
  line: [1, 2, 3],
  endgame: [1, 2, 3],
};

/** A correct drill pays this many manual rewards of the highest unlocked lesson. */
export const CHAPTER_REWARD_FACTOR = 2;
/** A clean line or endgame round pays this many drill rewards. */
export const CHAPTER_ROUND_FACTOR = 10;

// ---------------------------------------------------------------- Play: games against bots (SPEC §12.4)
/** Sparring opens once this title was won in any run … */
export const SPARRING_REQUIRES_TITLE = 5;
/** … and this lesson has mastery ≥ 1. */
export const SPARRING_REQUIRES_LESSON: LessonId = "special";
/** Bots open for sparring from the start; the others open with their rival. */
export const SPARRING_START_BOTS: readonly BotId[] = ["b400", "b600"];
/** Game rewards in minutes of un-boosted production. */
export const GAME_REWARD_MINUTES = { rivalWin: 10, sparringWin: 5, other: 1 } as const;
/** A sparring win pays its full reward at most once per bot in this time (else the draw reward). */
export const SPARRING_REWARD_COOLDOWN_MS = 10 * 60_000;
/**
 * Floor of a game reward: per minute, this many plain manual rewards (no combo) of the highest
 * unlocked lesson, so a game is worth something while students produce little.
 */
export const GAME_REWARD_FLOOR_SOLVES_PER_MINUTE = 5;

// ---------------------------------------------------------------- the mission: 100,000 checkmates (SPEC §12.6)
export const MISSION_TARGET = 100_000;
/** Each one reached gives +MISSION_MILESTONE_BONUS to student production, permanently. */
export const MISSION_MILESTONES: readonly number[] = [1, 10, 100, 1_000, 10_000, MISSION_TARGET];
export const MISSION_MILESTONE_BONUS = 0.1;
/** The lesson whose students deliver checkmates. */
export const MATE_LESSON: LessonId = "mate1";
/**
 * Checkmates per second per `mate1` student before multipliers. Tuned with the pacing simulation:
 * the scripted player reaches 100,000 after title 6, between 4 and 14 hours.
 */
export const MATE_RATE = 2e-5;
/** Checkmate rate +5 % per Master Class star. */
export const MATE_STAR_BONUS = 0.05;
/** Checkmate rate ×1.5 per bot beaten at least once. */
export const MATE_BOT_FACTOR = 1.5;
/** Checkmates by hand: a mate-in-two drill counts 2 through `chapterSolve.mates`. */
export const MATES_PER_ENDGAME_ROUND = 3;
/**
 * Checkmates by hand: winning a title against an exam rival (rivals 1–5) counts this many
 * checkmates × the rival's index (5, 10, 15, 20, 25), also when the rival concedes through
 * Reputation and in every run.
 */
export const EXAM_CHECKMATES_PER_INDEX = 5;
/** A game won by checkmate: at least `min` checkmates, or `minutes` of the (un-boosted) checkmate rate. */
export const GAME_CHECKMATES = {
  rival: { min: 25, minutes: 5 },
  sparring: { min: 10, minutes: 2 },
} as const;

// ---------------------------------------------------------------- introduction (SPEC §12.5)
export const TUTORIAL_STEPS: readonly TutorialStep[] = [
  "lessonCard",
  "selectPiece",
  "moveToStar",
  "solveMore",
  "hireStudent",
  "unlockRook",
  "eloExplained",
  "challengeRival",
  "finished",
];
/** A version 1 save with at least this many manual solves skips the tutorial (as one with a title). */
export const TUTORIAL_SKIP_SOLVES = 25;
/** Learning mode (free legal-square display) is for these lessons while their mastery level is 0. */
export const MOVEMENT_LESSONS: readonly LessonId[] = ["pawn", "rook", "bishop", "knight", "queen", "king"];

// ---------------------------------------------------------------- toasts
export const MAX_TOASTS = 20;

// ---------------------------------------------------------------- lessons
// Costs follow the spec table. Production and manual base were lowered from the spec's ~×6 per
// lesson to ~×4.5 per lesson: with ×6 the run grows faster than the Elo thresholds and the whole
// game finishes in ~20 minutes.
export interface LessonDef {
  id: LessonId;
  /** 1-based position in the unlock order. */
  index: number;
  name: string;
  /** Title (number of rivals beaten in this run) needed to unlock. 0 = none. */
  requiresTitle: number;
  unlockCost: number;
  studentBaseCost: number;
  /** Production per student per second, before multipliers. */
  baseProduction: number;
  manualBase: number;
}

type LessonRow = Omit<LessonDef, "id" | "index">;

const LESSON_ROWS: Record<LessonId, LessonRow> = {
  pawn: { name: "The Pawn", requiresTitle: 0, unlockCost: 0, studentBaseCost: 15, baseProduction: 0.2, manualBase: 1 },
  rook: { name: "The Rook", requiresTitle: 0, unlockCost: 60, studentBaseCost: 100, baseProduction: 1, manualBase: 3 },
  bishop: { name: "The Bishop", requiresTitle: 1, unlockCost: 500, studentBaseCost: 1.1e3, baseProduction: 4.5, manualBase: 8 },
  knight: { name: "The Knight", requiresTitle: 1, unlockCost: 2.5e3, studentBaseCost: 1.2e4, baseProduction: 20, manualBase: 30 },
  queen: { name: "The Queen", requiresTitle: 2, unlockCost: 2e4, studentBaseCost: 1.3e5, baseProduction: 90, manualBase: 130 },
  king: { name: "The King", requiresTitle: 2, unlockCost: 1e5, studentBaseCost: 1.4e6, baseProduction: 400, manualBase: 600 },
  capture: { name: "Captures", requiresTitle: 2, unlockCost: 6e5, studentBaseCost: 2e7, baseProduction: 1.8e3, manualBase: 2.7e3 },
  check: { name: "Check", requiresTitle: 3, unlockCost: 5e6, studentBaseCost: 3.3e8, baseProduction: 8e3, manualBase: 1.2e4 },
  escape: { name: "Out of Check", requiresTitle: 3, unlockCost: 4e7, studentBaseCost: 5.1e9, baseProduction: 3.6e4, manualBase: 5.4e4 },
  values: { name: "Piece Values", requiresTitle: 4, unlockCost: 5e8, studentBaseCost: 7.5e10, baseProduction: 1.6e5, manualBase: 2.4e5 },
  mate1: { name: "Checkmate in One", requiresTitle: 4, unlockCost: 6e9, studentBaseCost: 1e12, baseProduction: 7.4e5, manualBase: 1.1e6 },
  special: { name: "Special Moves", requiresTitle: 5, unlockCost: 8e10, studentBaseCost: 1.4e13, baseProduction: 3.3e6, manualBase: 5e6 },
  fork: { name: "Forks", requiresTitle: 6, unlockCost: 1e12, studentBaseCost: 2e14, baseProduction: 1.5e7, manualBase: 2.2e7 },
};

export const LESSONS: readonly LessonDef[] = LESSON_IDS.map((id, i) => ({
  id,
  index: i + 1,
  ...LESSON_ROWS[id],
}));

export const LESSON_BY_ID: Readonly<Record<LessonId, LessonDef>> = Object.fromEntries(
  LESSONS.map((l) => [l.id, l]),
) as Record<LessonId, LessonDef>;

export function isLessonId(value: unknown): value is LessonId {
  return typeof value === "string" && (LESSON_IDS as readonly string[]).includes(value);
}

// ---------------------------------------------------------------- rivals / titles
/** The player's side in a rival game. */
export type PlayerColor = "white" | "black";

export interface RivalDef {
  id: RivalId;
  /** 1..8; beating rival N grants title N. */
  index: number;
  name: string;
  elo: number;
  /** Title won by beating this rival. */
  title: string;
  /** "exam": timed exercises from `pool` (rivals 1–5); "game": a full game against `bot` (6–8). */
  kind: "exam" | "game";
  /** Game rivals: the bot that plays the rival's moves. */
  bot?: BotId;
  /** Game rivals: the colour the player has. */
  playerColor?: PlayerColor;
  /** Exam questions (0 for game rivals). */
  questions: number;
  /** Lessons the exam draws from (empty for game rivals). */
  pool: readonly LessonId[];
  /** A match is won with at most this many wrong answers (exams). */
  allowedMistakes: number;
  /** Draw questions weighted towards later lessons. */
  weighted: boolean;
  /** Lessons that need mastery ≥ 1 before the match can start (the pool for exams). */
  requiredLessons: readonly LessonId[];
  /** Master Class chapters that need one star before the match can start (cumulative). */
  requiredChapters: readonly ChapterId[];
}

export const NOVICE_TITLE = "Novice";

const POOL_1: LessonId[] = ["pawn", "rook"];
const POOL_2: LessonId[] = [...POOL_1, "bishop", "knight"];
const POOL_3: LessonId[] = [...POOL_2, "queen", "king", "capture"];
const POOL_4: LessonId[] = [...POOL_3, "check", "escape"];
const POOL_5: LessonId[] = [...POOL_4, "values", "mate1"];
const POOL_6: LessonId[] = [...POOL_5, "special"];
const POOL_7: LessonId[] = [...POOL_6, "fork"];

const CHAPTERS_6: ChapterId[] = ["safety", "tactics", "mates"];
const CHAPTERS_7: ChapterId[] = [...CHAPTERS_6, "principles", "italian", "e4e5", "qgd"];
const CHAPTERS_8: ChapterId[] = [...CHAPTERS_7, "endgames"];

function exam(
  id: RivalId,
  index: number,
  name: string,
  elo: number,
  title: string,
  questions: number,
  pool: LessonId[],
): RivalDef {
  return {
    id, index, name, elo, title, kind: "exam", questions, pool, allowedMistakes: 1, weighted: false,
    requiredLessons: pool, requiredChapters: [],
  };
}

function game(
  id: RivalId,
  index: number,
  name: string,
  elo: number,
  title: string,
  bot: BotId,
  playerColor: PlayerColor,
  requiredLessons: LessonId[],
  requiredChapters: ChapterId[],
): RivalDef {
  return {
    id, index, name, elo, title, kind: "game", bot, playerColor, questions: 0, pool: [], allowedMistakes: 0,
    weighted: false, requiredLessons, requiredChapters,
  };
}

export const RIVALS: readonly RivalDef[] = [
  exam("pete", 1, "Pete the Pawn-Pusher", 450, "Beginner", 5, POOL_1),
  exam("bianca", 2, "Bianca Bishop", 525, "Casual Player", 5, POOL_2),
  exam("knightley", 3, "Sir Knightley", 600, "Hobby Player", 5, POOL_3),
  exam("rosa", 4, "Rookmaster Rosa", 675, "Club Rookie", 6, POOL_4),
  exam("queenie", 5, "Queenie Gambit", 750, "Club Player", 6, POOL_5),
  game("castellan", 6, "The Castellan", 825, "Tournament Rookie", "b800", "white", POOL_6, CHAPTERS_6),
  game("zug", 7, "Professor Zugzwang", 900, "Tournament Player", "b900", "black", POOL_7, CHAPTERS_7),
  game("champion", 8, "The Club Champion", 1000, "Club Champion", "b1000", "white", POOL_7, CHAPTERS_8),
];

/** The rival a bot plays for, if any. */
export function rivalForBot(bot: BotId): RivalDef | undefined {
  return RIVALS.find((r) => r.bot === bot);
}

export const FINAL_TITLE = RIVALS.length;

export function rivalByIndex(index: number): RivalDef | undefined {
  return RIVALS[index - 1];
}

export function rivalById(id: string): RivalDef | undefined {
  return RIVALS.find((r) => r.id === id);
}

/** "Novice" for 0, otherwise the title won from rival N. */
export function titleName(titles: number): string {
  return rivalByIndex(titles)?.title ?? NOVICE_TITLE;
}

// ---------------------------------------------------------------- Insight upgrades
export interface UpgradeLevel {
  cost: number;
  /** Title needed this run before this level can be bought. */
  requiresTitle: number;
}

export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  /** Short effect of one level, e.g. "Manual rewards ×2". */
  summary: string;
  levels: readonly UpgradeLevel[];
}

export const FOCUS_FACTOR = 2;
export const DEEP_FOCUS_SECONDS: readonly number[] = [0, 5, 10, 20];
export const COMBO_CAPS: readonly number[] = [COMBO_BASE_CAP, 4, 5];

export const UPGRADES: readonly UpgradeDef[] = [
  {
    id: "sharperFocus",
    name: "Sharper Focus",
    summary: "Manual rewards ×2",
    levels: [
      { cost: 100, requiresTitle: 0 },
      { cost: 1e4, requiresTitle: 0 },
      { cost: 1e6, requiresTitle: 0 },
      { cost: 1e8, requiresTitle: 0 },
      { cost: 1e10, requiresTitle: 0 },
      { cost: 1e12, requiresTitle: 0 },
    ],
  },
  {
    id: "deepFocus",
    name: "Deep Focus",
    summary: "Manual solves also grant seconds of total production",
    levels: [
      { cost: 1e5, requiresTitle: 0 },
      { cost: 1e8, requiresTitle: 0 },
      { cost: 1e11, requiresTitle: 0 },
    ],
  },
  {
    id: "comboTraining",
    name: "Combo Training",
    summary: "Raises the combo cap",
    levels: [
      { cost: 1e4, requiresTitle: 0 },
      { cost: 1e7, requiresTitle: 0 },
    ],
  },
  {
    id: "academyManager",
    name: "Academy Manager",
    summary: "Auto-buys affordable upgrades and lesson unlocks",
    levels: [{ cost: 2e9, requiresTitle: 4 }],
  },
  {
    id: "analysisEngine",
    name: "Analysis Engine",
    summary: "Solves the training exercise every 4 s while you are idle",
    levels: [{ cost: 1e11, requiresTitle: 5 }],
  },
];

export const UPGRADE_BY_ID: Readonly<Record<UpgradeId, UpgradeDef>> = Object.fromEntries(
  UPGRADES.map((u) => [u.id, u]),
) as Record<UpgradeId, UpgradeDef>;

export const UPGRADE_IDS: readonly UpgradeId[] = UPGRADES.map((u) => u.id);

// ---------------------------------------------------------------- Crown upgrades
export interface CrownUpgradeDef {
  id: CrownUpgradeId;
  name: string;
  cost: number;
  description: string;
}

export const CROWN_UPGRADES: readonly CrownUpgradeDef[] = [
  { id: "openingPreparation", name: "Opening Preparation", cost: 1, description: "Start each run with 10 pawn students and 10 rook students." },
  { id: "reputation", name: "Reputation", cost: 2, description: "Rivals beaten in an earlier run concede automatically when you reach their Elo." },
  { id: "endgameTablebase", name: "Endgame Tablebase", cost: 3, description: "Offline progress 50 % for 8 h becomes 100 % for 24 h." },
  { id: "coachingTradition", name: "Coaching Tradition", cost: 5, description: "All coaches are free, owned and switched on at the start of each run." },
  { id: "grandmastersIntuition", name: "Grandmaster's Intuition", cost: 8, description: "Manual rewards ×3, combo starts at ×2." },
  { id: "simultaneousExhibition", name: "Simultaneous Exhibition", cost: 15, description: "All students ×3." },
  { id: "autoPromotion", name: "Auto-Promotion", cost: 25, description: "Promotes automatically when the run would at least double your total Crowns (toggle)." },
];

export const CROWN_UPGRADE_BY_ID: Readonly<Record<CrownUpgradeId, CrownUpgradeDef>> = Object.fromEntries(
  CROWN_UPGRADES.map((u) => [u.id, u]),
) as Record<CrownUpgradeId, CrownUpgradeDef>;

export const CROWN_UPGRADE_IDS: readonly CrownUpgradeId[] = CROWN_UPGRADES.map((u) => u.id);
