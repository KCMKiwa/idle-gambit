// Balance constants and data tables for the economy (SPEC §7). Numbers here are tuned by the
// pacing simulation (`simulate.test.ts`); the structure follows the spec.
import { LESSON_IDS, type LessonId } from "../lessonIds";
import type { CrownUpgradeId, RivalId, UpgradeId } from "./types";

export const SAVE_VERSION = 1;
export const SAVE_KEY = "idle-gambit-save";
export const SAVE_BACKUP_KEY = "idle-gambit-save-backup";
/** Desktop only: set once a `localStorage` save has been adopted onto disk. */
export const SAVE_ADOPTED_KEY = "idle-gambit-save-adopted";

/** Largest value any currency may hold; keeps every number finite. */
export const MAX_VALUE = 1e300;

// ---------------------------------------------------------------- Elo
/**
 * Elo = floor(ELO_BASE + ELO_SCALE · log10(1 + runInsight / ELO_DIVISOR)).
 * Tuned from the spec's 200 / 10: with 150 every 300 Elo step needs ×100 run Insight (×470 for
 * the World Champion), which matches the lesson cost table; 20 puts the first title at ~3 min.
 * Rival thresholds in run Insight: 410, 4.3e4, 4.3e6, 4.3e8, 4.3e10, 4.3e12, 4.3e14, 2e17.
 */
export const ELO_BASE = 400;
export const ELO_SCALE = 150;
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
export interface RivalDef {
  id: RivalId;
  /** 1..8; beating rival N grants title N. */
  index: number;
  name: string;
  elo: number;
  /** Title won by beating this rival. */
  title: string;
  questions: number;
  pool: readonly LessonId[];
  /** A match is won with at most this many wrong answers. */
  allowedMistakes: number;
  /** Draw questions weighted towards later lessons (the final). */
  weighted: boolean;
}

export const NOVICE_TITLE = "Novice";

const POOL_1: LessonId[] = ["pawn", "rook"];
const POOL_2: LessonId[] = [...POOL_1, "bishop", "knight"];
const POOL_3: LessonId[] = [...POOL_2, "queen", "king", "capture"];
const POOL_4: LessonId[] = [...POOL_3, "check", "escape"];
const POOL_5: LessonId[] = [...POOL_4, "values", "mate1"];
const POOL_6: LessonId[] = [...POOL_5, "special"];
const POOL_7: LessonId[] = [...POOL_6, "fork"];

export const RIVALS: readonly RivalDef[] = [
  { id: "pete", index: 1, name: "Pete the Pawn-Pusher", elo: 600, title: "Club Rookie", questions: 5, pool: POOL_1, allowedMistakes: 1, weighted: false },
  { id: "bianca", index: 2, name: "Bianca Bishop", elo: 900, title: "Club Player", questions: 5, pool: POOL_2, allowedMistakes: 1, weighted: false },
  { id: "knightley", index: 3, name: "Sir Knightley", elo: 1200, title: "Tournament Player", questions: 5, pool: POOL_3, allowedMistakes: 1, weighted: false },
  { id: "rosa", index: 4, name: "Rookmaster Rosa", elo: 1500, title: "Expert", questions: 6, pool: POOL_4, allowedMistakes: 1, weighted: false },
  { id: "queenie", index: 5, name: "Queenie Gambit", elo: 1800, title: "Candidate Master", questions: 6, pool: POOL_5, allowedMistakes: 1, weighted: false },
  { id: "castellan", index: 6, name: "The Castellan", elo: 2100, title: "Master", questions: 6, pool: POOL_6, allowedMistakes: 1, weighted: false },
  { id: "zug", index: 7, name: "Grandmaster Zug", elo: 2400, title: "Grandmaster", questions: 8, pool: POOL_7, allowedMistakes: 1, weighted: false },
  { id: "champion", index: 8, name: "The World Champion", elo: 2800, title: "World Champion", questions: 10, pool: [...LESSON_IDS], allowedMistakes: 2, weighted: true },
];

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
