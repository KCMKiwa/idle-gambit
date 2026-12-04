// Derived values for the UI. Every panel in SPEC §8 can be rendered from these alone.
import { LESSON_IDS, type LessonId } from "../lessonIds";
import {
  ACHIEVEMENT_BONUS,
  BLITZ_MS,
  BLITZ_MULTIPLIER,
  COACH_COST_FACTOR,
  COACH_REQUIRES_TITLE,
  COMBO_CAPS,
  COMBO_START,
  COMBO_STEP,
  CROWN_BONUS,
  CROWN_DIVISOR,
  CROWN_UPGRADES,
  DEEP_FOCUS_SECONDS,
  ELO_BASE,
  FINAL_TITLE,
  FOCUS_FACTOR,
  GOLDEN_LUMP_MIN_PAWN_SOLVES,
  GOLDEN_LUMP_SECONDS,
  GRADE_MULTIPLIERS,
  GRADE_WINDOWS_MS,
  HINT_FACTOR,
  INTUITION_COMBO_START,
  INTUITION_MANUAL_FACTOR,
  LESSON_BY_ID,
  LESSONS,
  MASTERY_BONUS,
  MATCH_COOLDOWN_MS,
  MATCH_TIMER_RELAXED_S,
  MATCH_TIMER_S,
  OFFLINE_CAP_MS,
  OFFLINE_EFFICIENCY,
  PROMOTION_MIN_TITLE,
  RIVALS,
  SIMUL_FACTOR,
  TABLEBASE_CAP_MS,
  TABLEBASE_EFFICIENCY,
  TITLE_MULTIPLIER,
  UPGRADE_BY_ID,
  UPGRADES,
  rivalById,
  rivalByIndex,
  titleName,
  type CrownUpgradeDef,
  type LessonDef,
  type RivalDef,
} from "./constants";
import {
  bulkCost,
  clampAmount,
  crownsFor,
  eloExact,
  eloFor,
  masteryLevelFor,
  masteryProgressFor,
  maxAffordable,
  milestoneMultiplier,
  nextMilestone,
  runInsightForElo,
  type MasteryProgress,
} from "./math";
import { formatNumber } from "./format";
import type { GameAction, GameState, GoldenReward, HireAmount, RivalId, SolveGrade, UpgradeId } from "./types";

const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];

export function lessonDef(id: LessonId): LessonDef {
  return LESSON_BY_ID[id];
}

// ================================================================ multipliers

export function titleMultiplier(state: GameState): number {
  return Math.pow(TITLE_MULTIPLIER, state.titles);
}

export function crownMultiplier(state: GameState): number {
  return 1 + CROWN_BONUS * state.crownsEarned;
}

export function achievementMultiplier(state: GameState): number {
  return 1 + ACHIEVEMENT_BONUS * state.achievements.length;
}

/** Applies to all production and to manual rewards: titles × Crowns × achievements. */
export function globalMultiplier(state: GameState): number {
  return titleMultiplier(state) * crownMultiplier(state) * achievementMultiplier(state);
}

/** Global multiplier × Simultaneous Exhibition; applies to student production. */
export function studentMultiplier(state: GameState): number {
  return globalMultiplier(state) * (state.crownUpgrades.simultaneousExhibition ? SIMUL_FACTOR : 1);
}

/** Sharper Focus × Grandmaster's Intuition; applies to manual (and engine) rewards. */
export function focusMultiplier(state: GameState): number {
  return (
    Math.pow(FOCUS_FACTOR, state.upgrades.sharperFocus) *
    (state.crownUpgrades.grandmastersIntuition ? INTUITION_MANUAL_FACTOR : 1)
  );
}

export interface MultiplierBreakdown {
  titles: { count: number; factor: number };
  crowns: { count: number; factor: number };
  achievements: { count: number; factor: number };
  /** titles × crowns × achievements */
  global: number;
  simultaneousExhibition: number;
  /** global × Simultaneous Exhibition */
  students: number;
  sharperFocus: number;
  intuition: number;
  /** sharperFocus × intuition */
  manual: number;
}

export function multiplierBreakdown(state: GameState): MultiplierBreakdown {
  const global = globalMultiplier(state);
  const simul = state.crownUpgrades.simultaneousExhibition ? SIMUL_FACTOR : 1;
  const sharperFocus = Math.pow(FOCUS_FACTOR, state.upgrades.sharperFocus);
  const intuition = state.crownUpgrades.grandmastersIntuition ? INTUITION_MANUAL_FACTOR : 1;
  return {
    titles: { count: state.titles, factor: titleMultiplier(state) },
    crowns: { count: state.crownsEarned, factor: crownMultiplier(state) },
    achievements: { count: state.achievements.length, factor: achievementMultiplier(state) },
    global,
    simultaneousExhibition: simul,
    students: global * simul,
    sharperFocus,
    intuition,
    manual: sharperFocus * intuition,
  };
}

// ================================================================ mastery

export function masteryLevel(state: GameState, id: LessonId): number {
  return masteryLevelFor(state.lessons[id].mastery);
}

export function masteryProgress(state: GameState, id: LessonId): MasteryProgress {
  return masteryProgressFor(state.lessons[id].mastery);
}

/** 1 + 0.25 per mastery level. */
export function masteryMultiplier(state: GameState, id: LessonId): number {
  return 1 + MASTERY_BONUS * masteryLevel(state, id);
}

// ================================================================ production

function lessonProductionWith(state: GameState, id: LessonId, mult: number): number {
  const l = state.lessons[id];
  if (!l.unlocked || l.students <= 0) return 0;
  const def = LESSON_BY_ID[id];
  return clampAmount(
    def.baseProduction *
      l.students *
      milestoneMultiplier(l.students) *
      (1 + MASTERY_BONUS * masteryLevelFor(l.mastery)) *
      mult,
  );
}

// ---------------------------------------------------------------- Blitz (Golden Knight)

/** Blitz runs at `now`. */
export function blitzActive(state: GameState, now: number): boolean {
  return blitzRemainingMs(state, now) > 0;
}

/** Blitz time left at `now`, 0..BLITZ_MS (never more, whatever the clock does). */
export function blitzRemainingMs(state: GameState, now: number): number {
  const left = state.blitzUntil - now;
  if (!Number.isFinite(left) || left <= 0) return 0;
  return Math.min(left, BLITZ_MS);
}

/**
 * The Blitz factor on production at `now` (default: the game clock `lastSeen`, which the live tick
 * keeps within 100 ms of real time): BLITZ_MULTIPLIER while Blitz runs, else 1.
 */
export function blitzMultiplier(state: GameState, now: number = state.lastSeen): number {
  return blitzActive(state, now) ? BLITZ_MULTIPLIER : 1;
}

/** Insight per second from one lesson's students (Blitz included while it runs). */
export function lessonProduction(state: GameState, id: LessonId): number {
  return lessonProductionWith(state, id, studentMultiplier(state) * blitzMultiplier(state));
}

/** Insight per second from all students without Blitz (the Golden Knight lump and the tick use it). */
export function baseProduction(state: GameState): number {
  const mult = studentMultiplier(state);
  let sum = 0;
  for (const id of LESSON_IDS) sum += lessonProductionWith(state, id, mult);
  return clampAmount(sum);
}

/**
 * Insight per second from all students right now: Blitz included while it runs at the game clock
 * (`lastSeen`), so the top bar, the Academy and Deep Focus all show and pay the boosted rate.
 */
export function totalProduction(state: GameState): number {
  return clampAmount(baseProduction(state) * blitzMultiplier(state));
}

/**
 * Insight paid by a Golden Knight's lump: GOLDEN_LUMP_SECONDS of the un-boosted production, at
 * least GOLDEN_LUMP_MIN_PAWN_SOLVES plain manual pawn rewards (focus × global, no combo).
 */
export function goldenLumpAmount(state: GameState): number {
  const production = baseProduction(state) * GOLDEN_LUMP_SECONDS;
  const floor =
    GOLDEN_LUMP_MIN_PAWN_SOLVES * LESSON_BY_ID.pawn.manualBase * focusMultiplier(state) * globalMultiplier(state);
  return clampAmount(Math.max(production, floor));
}

const GOLDEN_ALL: readonly GoldenReward[] = ["blitz", "lump"];
const GOLDEN_LUMP_ONLY: readonly GoldenReward[] = ["lump"];

/**
 * The Golden Knight rewards worth something now, to pick from with equal odds. Blitz multiplies
 * student production, so it is only offered while students produce: a new player with nothing
 * producing (0/s) always gets the lump, which has a floor.
 */
export function goldenRewards(state: GameState): readonly GoldenReward[] {
  return baseProduction(state) > 0 ? GOLDEN_ALL : GOLDEN_LUMP_ONLY;
}

export function totalStudents(state: GameState): number {
  let n = 0;
  for (const id of LESSON_IDS) n += state.lessons[id].students;
  return n;
}

// ================================================================ combo and manual rewards

export function comboStart(state: GameState): number {
  return state.crownUpgrades.grandmastersIntuition ? INTUITION_COMBO_START : COMBO_START;
}

export function comboCap(state: GameState): number {
  return COMBO_CAPS[Math.min(state.upgrades.comboTraining, COMBO_CAPS.length - 1)];
}

/** Combo multiplier for a streak (defaults to the current one), rounded to 0.1. */
export function comboMultiplier(state: GameState, streak: number = state.combo): number {
  const raw = comboStart(state) + COMBO_STEP * Math.max(0, streak);
  return Math.min(comboCap(state), Math.round(raw * 10) / 10);
}

export interface ComboInfo {
  streak: number;
  multiplier: number;
  start: number;
  cap: number;
  atCap: boolean;
  /** 0..1 for a meter from start to cap. */
  fraction: number;
  best: number;
}

export function comboInfo(state: GameState): ComboInfo {
  const multiplier = comboMultiplier(state);
  const start = comboStart(state);
  const cap = comboCap(state);
  return {
    streak: state.combo,
    multiplier,
    start,
    cap,
    atCap: multiplier >= cap,
    fraction: cap > start ? Math.min(1, (multiplier - start) / (cap - start)) : 1,
    best: state.stats.bestCombo,
  };
}

export function deepFocusSeconds(state: GameState): number {
  return DEEP_FOCUS_SECONDS[Math.min(state.upgrades.deepFocus, DEEP_FOCUS_SECONDS.length - 1)];
}

export interface RewardOptions {
  hinted?: boolean;
  source?: "manual" | "engine";
  /** Speed grade; ignored for hinted and engine solves. */
  grade?: SolveGrade;
}

/** Reward factor of a speed grade (1 for none, hinted or engine solves). */
export function gradeMultiplier(grade: SolveGrade | undefined): number {
  return GRADE_MULTIPLIERS[grade ?? 0] ?? 1;
}

/** The grade earned by a correct, un-hinted answer after `elapsedMs`. */
export function gradeFor(elapsedMs: number): SolveGrade {
  if (!(elapsedMs >= 0)) return 0;
  if (elapsedMs <= GRADE_WINDOWS_MS[1]) return 2;
  if (elapsedMs <= GRADE_WINDOWS_MS[0]) return 1;
  return 0;
}

/**
 * Insight for solving one exercise of `id` right now: manual base × focus × combo × global
 * + Deep Focus seconds × total production. Hinted: half. Engine: no combo.
 */
export function manualReward(state: GameState, id: LessonId, opts: RewardOptions = {}): number {
  const engine = opts.source === "engine";
  const combo = engine ? 1 : comboMultiplier(state);
  const base =
    LESSON_BY_ID[id].manualBase * focusMultiplier(state) * combo * globalMultiplier(state) +
    deepFocusSeconds(state) * totalProduction(state);
  const hinted = !engine && opts.hinted === true;
  if (hinted) return clampAmount(base * HINT_FACTOR);
  return clampAmount(engine ? base : base * gradeMultiplier(opts.grade));
}

export interface RewardPreview {
  normal: number;
  hinted: number;
  engine: number;
  /** The Deep Focus part included in `normal`. */
  deepFocus: number;
}

export function manualRewardPreview(state: GameState, id: LessonId): RewardPreview {
  return {
    normal: manualReward(state, id),
    hinted: manualReward(state, id, { hinted: true }),
    engine: manualReward(state, id, { source: "engine" }),
    deepFocus: clampAmount(deepFocusSeconds(state) * totalProduction(state)),
  };
}

/**
 * Whether the save holds any progress worth continuing (title screen: "Continue" vs "Start").
 * Time alone does not count: a fresh game keeps ticking under the title screen.
 */
export function hasProgress(state: GameState): boolean {
  const { stats } = state;
  return (
    state.insight > 0 ||
    stats.totalInsight > 0 ||
    stats.manualSolves > 0 ||
    stats.mistakes > 0 ||
    stats.studentsHired > 0 ||
    stats.promotions > 0 ||
    state.crownsEarned > 0
  );
}

// ================================================================ Elo, titles, rivals

export function elo(state: GameState): number {
  return eloFor(state.runInsight);
}

export interface TitleInfo {
  /** Titles won this run (0 = Novice). */
  index: number;
  name: string;
}

export function currentTitle(state: GameState): TitleInfo {
  return { index: state.titles, name: titleName(state.titles) };
}

/** The rival to beat next this run, or null after the World Champion. */
export function nextRival(state: GameState): RivalDef | null {
  return rivalByIndex(state.titles + 1) ?? null;
}

export interface EloProgress {
  elo: number;
  title: TitleInfo;
  nextRival: RivalDef | null;
  /** Elo of the last beaten rival (or the base 400). */
  fromElo: number;
  /** Elo of the next rival (null when none left). */
  toElo: number | null;
  /** 0..1 progress towards `toElo` (1 when none left). */
  fraction: number;
  /** Run Insight still needed for the next rival's Elo (0 when reached or none left). */
  insightToNext: number;
}

export function eloProgress(state: GameState): EloProgress {
  const rival = nextRival(state);
  const fromElo = rivalByIndex(state.titles)?.elo ?? ELO_BASE;
  const exact = eloExact(state.runInsight);
  if (!rival) {
    return { elo: elo(state), title: currentTitle(state), nextRival: null, fromElo, toElo: null, fraction: 1, insightToNext: 0 };
  }
  const span = rival.elo - fromElo;
  const fraction = span > 0 ? Math.min(1, Math.max(0, (exact - fromElo) / span)) : 1;
  return {
    elo: elo(state),
    title: currentTitle(state),
    nextRival: rival,
    fromElo,
    toElo: rival.elo,
    fraction: elo(state) >= rival.elo ? 1 : fraction,
    insightToNext: Math.max(0, runInsightForElo(rival.elo) - state.runInsight),
  };
}

export function matchTimerSeconds(state: GameState): number {
  return state.settings.relaxedTimers ? MATCH_TIMER_RELAXED_S : MATCH_TIMER_S;
}

/** Remaining cooldown, never negative and never above the cooldown length (clock changes). */
export function matchCooldownRemaining(state: GameState, now: number): number {
  const left = state.matchCooldownUntil - now;
  if (!Number.isFinite(left) || left <= 0) return 0;
  return Math.min(left, MATCH_COOLDOWN_MS);
}

export type MatchBlock = "allBeaten" | "elo" | "mastery" | "cooldown";

export interface MatchStatus {
  rival: RivalDef | null;
  canStart: boolean;
  /** Every reason that currently blocks the match (empty when it can start). */
  blocks: MatchBlock[];
  elo: number;
  /** Elo still missing (0 when reached). */
  eloShort: number;
  /** Pool lessons with mastery level 0. */
  missingMastery: LessonId[];
  /** Subset of `missingMastery` that is not even unlocked yet. */
  lockedLessons: LessonId[];
  cooldownMs: number;
  timerSeconds: number;
  /** One line for the Rivals tab, e.g. "Reach 900 Elo (120 to go)". Empty when it can start. */
  message: string;
}

export function matchStatus(state: GameState, now: number): MatchStatus {
  const rival = nextRival(state);
  const currentElo = elo(state);
  const timerSeconds = matchTimerSeconds(state);
  if (!rival) {
    return {
      rival: null,
      canStart: false,
      blocks: ["allBeaten"],
      elo: currentElo,
      eloShort: 0,
      missingMastery: [],
      lockedLessons: [],
      cooldownMs: 0,
      timerSeconds,
      message: "Every rival is beaten.",
    };
  }
  const blocks: MatchBlock[] = [];
  const eloShort = Math.max(0, rival.elo - currentElo);
  if (eloShort > 0) blocks.push("elo");
  const missingMastery = rival.pool.filter((id) => masteryLevel(state, id) < 1);
  const lockedLessons = missingMastery.filter((id) => !state.lessons[id].unlocked);
  if (missingMastery.length > 0) blocks.push("mastery");
  const cooldownMs = matchCooldownRemaining(state, now);
  if (cooldownMs > 0) blocks.push("cooldown");
  let message = "";
  if (eloShort > 0) message = `Reach ${rival.elo} Elo (${eloShort} to go)`;
  else if (missingMastery.length > 0)
    message = `Reach mastery 1 in: ${missingMastery.map((id) => LESSON_BY_ID[id].name).join(", ")}`;
  else if (cooldownMs > 0) message = `Rematch in ${Math.ceil(cooldownMs / 1000)}s`;
  return {
    rival,
    canStart: blocks.length === 0,
    blocks,
    elo: currentElo,
    eloShort,
    missingMastery,
    lockedLessons,
    cooldownMs,
    timerSeconds,
    message,
  };
}

export type RivalRowStatus = "beaten" | "current" | "upcoming";

export interface RivalRow {
  rival: RivalDef;
  status: RivalRowStatus;
  /** Beaten in this or any earlier run. */
  everBeaten: boolean;
  /** Will concede automatically on reaching its Elo (Reputation owned and beaten before). */
  concedes: boolean;
}

/** The Rivals ladder; pair with `matchStatus` for the current row. */
export function rivalLadder(state: GameState): RivalRow[] {
  return RIVALS.map((rival) => {
    const status: RivalRowStatus =
      rival.index <= state.titles ? "beaten" : rival.index === state.titles + 1 ? "current" : "upcoming";
    const everBeaten = rival.index <= state.bestTitle;
    return {
      rival,
      status,
      everBeaten,
      concedes: status !== "beaten" && everBeaten && state.crownUpgrades.reputation,
    };
  });
}

/** Rivals beaten in this or any earlier run. */
export function rivalsEverBeaten(state: GameState): RivalId[] {
  return RIVALS.filter((r) => r.index <= state.bestTitle).map((r) => r.id);
}

/**
 * Lessons for a match, drawn with the given RNG (returns floats in [0, 1)). The final draws
 * with weights proportional to the lesson's position, so later lessons appear more often.
 */
export function matchLessons(rivalId: RivalId, rand: () => number): LessonId[] {
  const rival = rivalById(rivalId);
  if (!rival) return [];
  const weights = rival.pool.map((id) => (rival.weighted ? LESSON_BY_ID[id].index : 1));
  const total = weights.reduce((a, b) => a + b, 0);
  const out: LessonId[] = [];
  for (let q = 0; q < rival.questions; q++) {
    let x = Math.min(0.999999, Math.max(0, rand())) * total;
    let pick = rival.pool[rival.pool.length - 1];
    for (let i = 0; i < rival.pool.length; i++) {
      x -= weights[i];
      if (x < 0) {
        pick = rival.pool[i];
        break;
      }
    }
    out.push(pick);
  }
  return out;
}

// ================================================================ lessons and students

export function canHireStudents(state: GameState, id: LessonId): boolean {
  return state.lessons[id].unlocked && masteryLevel(state, id) >= 1;
}

export interface LessonStatus {
  id: LessonId;
  def: LessonDef;
  unlocked: boolean;
  /** Title missing for unlocking (false when unlocked or title reached). */
  titleMissing: boolean;
  /** Name of the required title, null when none is needed. */
  requiredTitle: string | null;
  unlockCost: number;
  /** Title reached and not yet unlocked (may still be unaffordable). */
  unlockable: boolean;
  /** `unlockable` and enough Insight. */
  affordable: boolean;
  /** One line for a locked lesson chip / Academy row, e.g. "Requires Club Rookie". Empty when unlocked. */
  requirement: string;
}

export function lessonStatus(state: GameState, id: LessonId): LessonStatus {
  const def = LESSON_BY_ID[id];
  const unlocked = state.lessons[id].unlocked;
  const titleMissing = !unlocked && state.titles < def.requiresTitle;
  const unlockable = !unlocked && !titleMissing;
  const requiredTitle = def.requiresTitle > 0 ? titleName(def.requiresTitle) : null;
  return {
    id,
    def,
    unlocked,
    titleMissing,
    requiredTitle,
    unlockCost: def.unlockCost,
    unlockable,
    affordable: unlockable && state.insight >= def.unlockCost,
    requirement: unlocked ? "" : titleMissing ? `Requires ${requiredTitle}` : `Unlock for ${formatNumber(def.unlockCost)} Insight`,
  };
}

export interface HireQuote {
  amount: HireAmount;
  /** Students this button buys (for "max": how many are affordable now; may be 0). */
  count: number;
  /** Total cost of `count` students (0 when count is 0). */
  cost: number;
  /** Hiring allowed (unlocked, mastery ≥ 1) and enough Insight for `count` ≥ 1. */
  affordable: boolean;
  /** Cost of the next single student. */
  nextCost: number;
}

export function studentCost(state: GameState, id: LessonId, count: number): number {
  return bulkCost(LESSON_BY_ID[id].studentBaseCost, state.lessons[id].students, count);
}

export function hireQuote(state: GameState, id: LessonId, amount: HireAmount): HireQuote {
  const def = LESSON_BY_ID[id];
  const owned = state.lessons[id].students;
  const nextCost = bulkCost(def.studentBaseCost, owned, 1);
  const count = amount === "max" ? maxAffordable(def.studentBaseCost, owned, state.insight) : amount;
  const cost = bulkCost(def.studentBaseCost, owned, count);
  const affordable = count >= 1 && canHireStudents(state, id) && Number.isFinite(cost) && state.insight >= cost;
  return { amount, count, cost, affordable, nextCost };
}

export interface CoachInfo {
  owned: boolean;
  enabled: boolean;
  cost: number;
  /** Title requirement met this run. */
  available: boolean;
  /** Can be bought right now. */
  affordable: boolean;
}

export function coachCost(id: LessonId): number {
  return LESSON_BY_ID[id].studentBaseCost * COACH_COST_FACTOR;
}

export function coachInfo(state: GameState, id: LessonId): CoachInfo {
  const l = state.lessons[id];
  const cost = coachCost(id);
  const available = l.unlocked && state.titles >= COACH_REQUIRES_TITLE;
  return {
    owned: l.coach,
    enabled: l.coach && l.coachEnabled,
    cost,
    available,
    affordable: !l.coach && available && state.insight >= cost,
  };
}

export interface AcademyRow {
  id: LessonId;
  name: string;
  status: LessonStatus;
  mastery: MasteryProgress;
  /** 1 + 0.25 per mastery level. */
  masteryMultiplier: number;
  students: number;
  /** Insight /s of this lesson. */
  production: number;
  /** Share of total production, 0..1. */
  share: number;
  milestoneMultiplier: number;
  nextMilestone: number | null;
  canHire: boolean;
  /** Why hiring is blocked: "locked", "mastery" (solve it by hand first) or null. */
  hireBlocked: "locked" | "mastery" | null;
  hire: { one: HireQuote; ten: HireQuote; max: HireQuote };
  coach: CoachInfo;
}

export function academyRows(state: GameState): AcademyRow[] {
  const total = totalProduction(state);
  return LESSONS.map((def) => {
    const id = def.id;
    const l = state.lessons[id];
    const production = lessonProduction(state, id);
    const canHire = canHireStudents(state, id);
    return {
      id,
      name: def.name,
      status: lessonStatus(state, id),
      mastery: masteryProgress(state, id),
      masteryMultiplier: masteryMultiplier(state, id),
      students: l.students,
      production,
      share: total > 0 ? production / total : 0,
      milestoneMultiplier: milestoneMultiplier(l.students),
      nextMilestone: nextMilestone(l.students),
      canHire,
      hireBlocked: !l.unlocked ? "locked" : canHire ? null : "mastery",
      hire: { one: hireQuote(state, id, 1), ten: hireQuote(state, id, 10), max: hireQuote(state, id, "max") },
      coach: coachInfo(state, id),
    };
  });
}

// ================================================================ Insight upgrades

export interface UpgradeRow {
  /** Stable React key: the upgrade id or "coach:<lessonId>". */
  key: string;
  kind: "upgrade" | "coach";
  id: UpgradeId | null;
  lessonId: LessonId | null;
  /** Name of the next level ("Sharper Focus III") or of the owned item when maxed. */
  name: string;
  summary: string;
  /** Current effect, e.g. "Manual rewards ×4". */
  current: string;
  /** Effect after buying, null when maxed. */
  next: string | null;
  level: number;
  maxLevel: number;
  maxed: boolean;
  /** Cost of the next level (0 when maxed). */
  cost: number;
  /** Requirements met (title, lesson unlocked). */
  available: boolean;
  affordable: boolean;
  /** e.g. "Requires Expert"; null when met. */
  requirement: string | null;
  /** Dispatch this to buy; null when maxed. */
  action: GameAction | null;
}

function upgradeEffect(state: GameState, id: UpgradeId, level: number): string {
  switch (id) {
    case "sharperFocus":
      return `Manual rewards ×${Math.pow(FOCUS_FACTOR, level)}`;
    case "deepFocus":
      return level === 0 ? "No bonus" : `+${DEEP_FOCUS_SECONDS[level]} s of production per manual solve`;
    case "comboTraining":
      return `Combo cap ×${COMBO_CAPS[level]}`;
    case "academyManager":
      return level === 0 ? "Not hired" : "Auto-buys upgrades and lesson unlocks";
    case "analysisEngine":
      return level === 0 ? "Not installed" : "Solves the board every 4 s while idle";
  }
}

export function upgradeRows(state: GameState): UpgradeRow[] {
  const rows: UpgradeRow[] = [];
  for (const def of UPGRADES) {
    const level = state.upgrades[def.id];
    const maxLevel = def.levels.length;
    const maxed = level >= maxLevel;
    const next = maxed ? null : def.levels[level];
    const available = !!next && state.titles >= next.requiresTitle;
    const roman = maxLevel > 1 ? ` ${ROMAN[Math.min(maxed ? level - 1 : level, ROMAN.length - 1)]}` : "";
    rows.push({
      key: def.id,
      kind: "upgrade",
      id: def.id,
      lessonId: null,
      name: `${def.name}${roman}`,
      summary: def.summary,
      current: upgradeEffect(state, def.id, level),
      next: maxed ? null : upgradeEffect(state, def.id, level + 1),
      level,
      maxLevel,
      maxed,
      cost: next?.cost ?? 0,
      available,
      affordable: available && !!next && state.insight >= next.cost,
      requirement: next && !available ? `Requires ${titleName(next.requiresTitle)}` : null,
      action: maxed ? null : { type: "buyUpgrade", id: def.id },
    });
  }
  for (const def of LESSONS) {
    const info = coachInfo(state, def.id);
    const unlocked = state.lessons[def.id].unlocked;
    rows.push({
      key: `coach:${def.id}`,
      kind: "coach",
      id: null,
      lessonId: def.id,
      name: `Coach: ${def.name}`,
      summary: `Hires ${def.name} students automatically when affordable`,
      current: info.owned ? (info.enabled ? "Hiring" : "Paused") : "Not hired",
      next: info.owned ? null : "Hires students automatically",
      level: info.owned ? 1 : 0,
      maxLevel: 1,
      maxed: info.owned,
      cost: info.owned ? 0 : info.cost,
      available: info.available,
      affordable: info.affordable,
      requirement: info.available
        ? null
        : !unlocked
          ? `Unlock ${def.name} first`
          : `Requires ${titleName(COACH_REQUIRES_TITLE)}`,
      action: info.owned ? null : { type: "buyCoach", lessonId: def.id },
    });
  }
  return rows;
}

export function hasManager(state: GameState): boolean {
  return state.upgrades.academyManager > 0;
}

export function hasEngine(state: GameState): boolean {
  return state.upgrades.analysisEngine > 0;
}

// ================================================================ Promotion and Crowns

export function crownsOnPromote(state: GameState): number {
  return crownsFor(state.runInsight, CROWN_DIVISOR);
}

export interface PromotionStatus {
  /** Show the Promotion tab content (title 5 reached in any run); before that a teaser. */
  unlocked: boolean;
  /** Can promote now (title 5 this run and at least one Crown to gain). */
  available: boolean;
  /** Why not, when not available. */
  reason: string | null;
  crownsGain: number;
  crowns: number;
  crownsEarned: number;
  /** Production bonus from Crowns now and after promoting (e.g. 1.25 = +25 %). */
  bonusNow: number;
  bonusAfter: number;
  /** runInsight at which one more Crown would be gained. */
  nextCrownAt: number;
  autoPromote: { owned: boolean; enabled: boolean };
  /** Would Auto-Promotion fire now (gain ≥ Crowns earned so far). */
  doublesCrowns: boolean;
}

export function promotionStatus(state: GameState): PromotionStatus {
  const gain = crownsOnPromote(state);
  const titleOk = state.titles >= PROMOTION_MIN_TITLE;
  const available = titleOk && gain >= 1;
  return {
    unlocked: state.bestTitle >= PROMOTION_MIN_TITLE || state.stats.promotions > 0,
    available,
    reason: available
      ? null
      : !titleOk
        ? `Requires ${titleName(PROMOTION_MIN_TITLE)}`
        : "Earn more Insight this run for your first Crown",
    crownsGain: gain,
    crowns: state.crowns,
    crownsEarned: state.crownsEarned,
    bonusNow: 1 + CROWN_BONUS * state.crownsEarned,
    bonusAfter: 1 + CROWN_BONUS * (state.crownsEarned + gain),
    nextCrownAt: CROWN_DIVISOR * (gain + 1) * (gain + 1),
    autoPromote: { owned: state.crownUpgrades.autoPromotion, enabled: state.autoPromote },
    doublesCrowns: available && gain >= Math.max(1, state.crownsEarned),
  };
}

/** Show the Crowns counter in the top bar. */
export function showCrowns(state: GameState): boolean {
  return state.crownsEarned > 0 || promotionStatus(state).unlocked;
}

export interface CrownUpgradeRow {
  def: CrownUpgradeDef;
  owned: boolean;
  affordable: boolean;
  action: GameAction | null;
}

export function crownUpgradeRows(state: GameState): CrownUpgradeRow[] {
  return CROWN_UPGRADES.map((def) => {
    const owned = state.crownUpgrades[def.id];
    return {
      def,
      owned,
      affordable: !owned && state.crowns >= def.cost,
      action: owned ? null : { type: "buyCrownUpgrade", id: def.id },
    };
  });
}

// ================================================================ offline

export interface OfflineRules {
  capMs: number;
  efficiency: number;
}

export function offlineRules(state: GameState): OfflineRules {
  return state.crownUpgrades.endgameTablebase
    ? { capMs: TABLEBASE_CAP_MS, efficiency: TABLEBASE_EFFICIENCY }
    : { capMs: OFFLINE_CAP_MS, efficiency: OFFLINE_EFFICIENCY };
}

// ================================================================ misc

export function isWorldChampionBeaten(state: GameState): boolean {
  return state.won || state.bestTitle >= FINAL_TITLE;
}

/** Upgrade definition helper for UIs that want the raw table. */
export function upgradeDef(id: UpgradeId) {
  return UPGRADE_BY_ID[id];
}
