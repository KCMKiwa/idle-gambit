// Derived values for the UI. Every panel in SPEC §8 can be rendered from these alone.
import { BOT_ELO, BOT_IDS, CHAPTER_IDS, type BotId, type ChapterId } from "../curriculumIds";
import { LESSON_IDS, type LessonId } from "../lessonIds";
import {
  ACHIEVEMENT_BONUS,
  BLITZ_MS,
  BLITZ_MULTIPLIER,
  CHAPTER_KIND,
  CHAPTER_REQUIRES_TITLE,
  CHAPTER_REWARD_FACTOR,
  CHAPTER_ROUND_FACTOR,
  CHAPTER_STARS,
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
  GAME_REWARD_FLOOR_SOLVES_PER_MINUTE,
  GAME_REWARD_MINUTES,
  GOLDEN_LUMP_MIN_PAWN_SOLVES,
  GOLDEN_LUMP_SECONDS,
  GRADE_MULTIPLIERS,
  GRADE_WINDOWS_MS,
  HINT_FACTOR,
  INTUITION_COMBO_START,
  INTUITION_MANUAL_FACTOR,
  EXAM_CHECKMATES_PER_INDEX,
  GAME_CHECKMATES,
  LESSON_BY_ID,
  LESSONS,
  MASTERY_BONUS,
  MATCH_COOLDOWN_MS,
  MATCH_TIMER_RELAXED_S,
  MATCH_TIMER_S,
  MATE_BOT_FACTOR,
  MATE_LESSON,
  MATE_RATE,
  MATE_STAR_BONUS,
  MISSION_MILESTONE_BONUS,
  MISSION_MILESTONES,
  MISSION_TARGET,
  MOVEMENT_LESSONS,
  OFFLINE_CAP_MS,
  OFFLINE_EFFICIENCY,
  PROMOTION_MIN_TITLE,
  RIVALS,
  SIMUL_FACTOR,
  SPARRING_REQUIRES_LESSON,
  SPARRING_REQUIRES_TITLE,
  SPARRING_REWARD_COOLDOWN_MS,
  SPARRING_START_BOTS,
  TABLEBASE_CAP_MS,
  TABLEBASE_EFFICIENCY,
  TITLE_MULTIPLIER,
  TUTORIAL_STEPS,
  UPGRADE_BY_ID,
  UPGRADES,
  rivalById,
  rivalByIndex,
  rivalForBot,
  titleName,
  type ChapterKind,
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
  masteryThreshold,
  maxAffordable,
  milestoneMultiplier,
  nextMilestone,
  runInsightForElo,
  type MasteryProgress,
} from "./math";
import { formatNumber } from "./format";
import type {
  GameAction,
  GameMode,
  GameOutcome,
  GameState,
  GoldenReward,
  HireAmount,
  RivalId,
  SolveGrade,
  TutorialStep,
  UpgradeId,
} from "./types";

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

/** Global multiplier × Simultaneous Exhibition × checkmate milestones; applies to student production. */
export function studentMultiplier(state: GameState): number {
  return (
    globalMultiplier(state) * (state.crownUpgrades.simultaneousExhibition ? SIMUL_FACTOR : 1) * missionMultiplier(state)
  );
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
  /** Checkmate milestones reached (SPEC §12.6): +10 % each. */
  mission: { count: number; factor: number };
  /** global × Simultaneous Exhibition × mission */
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
    mission: { count: missionMilestonesReached(state), factor: missionMultiplier(state) },
    students: global * simul * missionMultiplier(state),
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

/** Elo from the formula alone (no cap). Rival availability and Reputation use this one. */
export function eloUncapped(state: GameState): number {
  return eloFor(state.runInsight);
}

/**
 * The shown Elo: the formula, capped at the next unbeaten rival's Elo (SPEC §12.1). Nobody passes
 * a rival's rating without beating that rival; after the final rival there is no cap.
 */
export function elo(state: GameState): number {
  const uncapped = eloUncapped(state);
  const rival = rivalByIndex(state.titles + 1);
  return rival ? Math.min(uncapped, rival.elo) : uncapped;
}

export interface EloCap {
  /** The formula has reached the cap: the shown Elo is held at `cap` until `rival` is beaten. */
  active: boolean;
  /** The next unbeaten rival (who holds the cap), null after the final rival. */
  rival: RivalDef | null;
  /** That rival's Elo, null when there is no cap. */
  cap: number | null;
  /** Elo from the formula alone. */
  uncapped: number;
}

export function eloCap(state: GameState): EloCap {
  const uncapped = eloUncapped(state);
  const rival = rivalByIndex(state.titles + 1) ?? null;
  return { active: !!rival && uncapped >= rival.elo, rival, cap: rival?.elo ?? null, uncapped };
}

export interface TitleInfo {
  /** Titles won this run (0 = Novice). */
  index: number;
  name: string;
}

export function currentTitle(state: GameState): TitleInfo {
  return { index: state.titles, name: titleName(state.titles) };
}

/** The rival to beat next this run, or null after the Club Champion. */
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

// ---------------------------------------------------------------- match requirements

/** Turns a chapter id into its display name (the names live in `src/lib/school`; default: the id). */
export type ChapterNamer = (id: ChapterId) => string;

const chapterIdName: ChapterNamer = (id) => id;

/** One line of a rival's checklist (SPEC §12.1). */
export interface RequirementItem {
  /** "elo", "lesson:<lessonId>" or "chapter:<chapterId>". */
  id: string;
  kind: "elo" | "lesson" | "chapter";
  /** What is required, e.g. "Reach 450 Elo", "The Rook: mastery 1", "Hanging Pieces: one star". */
  label: string;
  met: boolean;
  /** What to do while it is not met; empty when met. */
  hint: string;
  lessonId?: LessonId;
  chapterId?: ChapterId;
}

/**
 * The checklist for starting a match against `rivalId`: its Elo (from the uncapped formula), mastery
 * ≥ 1 in every required lesson, one star in every required chapter. Pass `chapterName` to get
 * chapter names in the labels and hints (the UI maps them from `src/lib/school`).
 */
export function rivalRequirements(state: GameState, rivalId: RivalId, chapterName: ChapterNamer = chapterIdName): RequirementItem[] {
  const rival = rivalById(rivalId);
  if (!rival) return [];
  const items: RequirementItem[] = [];
  const uncapped = eloUncapped(state);
  const short = Math.max(0, rival.elo - uncapped);
  items.push({
    id: "elo",
    kind: "elo",
    label: `Reach ${rival.elo} Elo`,
    met: short === 0,
    hint: short === 0 ? "" : `${short} Elo to go: earn Insight by solving exercises and hiring students`,
  });
  const needed = masteryThreshold(1);
  for (const id of rival.requiredLessons) {
    const def = LESSON_BY_ID[id];
    const l = state.lessons[id];
    const met = masteryLevelFor(l.mastery) >= 1;
    let hint = "";
    if (!met) {
      if (!l.unlocked && state.titles < def.requiresTitle) hint = `Unlocks with the title ${titleName(def.requiresTitle)}`;
      else if (!l.unlocked)
        hint = `Unlock ${def.name} in the Academy (${formatNumber(def.unlockCost)} Insight), then solve it ${needed} times by hand`;
      else hint = `Solve ${def.name} by hand (${Math.min(needed, Math.floor(l.mastery))}/${needed})`;
    }
    items.push({ id: `lesson:${id}`, kind: "lesson", label: `${def.name}: mastery 1`, met, hint, lessonId: id });
  }
  for (const id of rival.requiredChapters) {
    const st = chapterStatus(state, id);
    const name = chapterName(id);
    const met = st.stars >= 1;
    const first = CHAPTER_STARS[st.kind][0];
    let hint = "";
    if (!met) {
      if (!st.unlocked) hint = `Opens with the title ${titleName(st.requiresTitle)}`;
      else if (st.kind === "drill") hint = `Practise ${name} in the Master Class (${Math.min(first, st.progress)}/${first} drills)`;
      else if (st.kind === "line") hint = `Play every line of ${name} without a mistake in the Master Class`;
      else hint = `Win the endgames of ${name} in the Master Class`;
    }
    items.push({ id: `chapter:${id}`, kind: "chapter", label: `${name}: one star`, met, hint, chapterId: id });
  }
  return items;
}

/** The match against `rivalId` can start now: it is the next rival, the checklist is met, no cooldown. */
export function canStartMatch(state: GameState, rivalId: RivalId, now: number): boolean {
  const rival = rivalById(rivalId);
  if (!rival || rival.index !== state.titles + 1) return false;
  if (matchCooldownRemaining(state, now) > 0) return false;
  return rivalRequirements(state, rivalId).every((r) => r.met);
}

export type MatchBlock = "allBeaten" | "elo" | "mastery" | "chapters" | "cooldown";

export interface MatchStatus {
  rival: RivalDef | null;
  canStart: boolean;
  /** Every reason that currently blocks the match (empty when it can start). */
  blocks: MatchBlock[];
  /** The shown (capped) Elo. */
  elo: number;
  /** Elo still missing (0 when reached). */
  eloShort: number;
  /** Required lessons with mastery level 0. */
  missingMastery: LessonId[];
  /** Subset of `missingMastery` that is not even unlocked yet. */
  lockedLessons: LessonId[];
  /** Required Master Class chapters without a star. */
  missingChapters: ChapterId[];
  cooldownMs: number;
  timerSeconds: number;
  /** One line for the Rivals tab, e.g. "Reach 525 Elo (12 to go)". Empty when it can start. */
  message: string;
}

export function matchStatus(state: GameState, now: number, chapterName: ChapterNamer = chapterIdName): MatchStatus {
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
      missingChapters: [],
      cooldownMs: 0,
      timerSeconds,
      message: "Every rival is beaten.",
    };
  }
  const blocks: MatchBlock[] = [];
  const eloShort = Math.max(0, rival.elo - eloUncapped(state));
  if (eloShort > 0) blocks.push("elo");
  const missingMastery = rival.requiredLessons.filter((id) => masteryLevel(state, id) < 1);
  const lockedLessons = missingMastery.filter((id) => !state.lessons[id].unlocked);
  if (missingMastery.length > 0) blocks.push("mastery");
  const missingChapters = rival.requiredChapters.filter((id) => chapterStars(state, id) < 1);
  if (missingChapters.length > 0) blocks.push("chapters");
  const cooldownMs = matchCooldownRemaining(state, now);
  if (cooldownMs > 0) blocks.push("cooldown");
  let message = "";
  if (eloShort > 0) message = `Reach ${rival.elo} Elo (${eloShort} to go)`;
  else if (missingMastery.length > 0)
    message = `Reach mastery 1 in: ${missingMastery.map((id) => LESSON_BY_ID[id].name).join(", ")}`;
  else if (missingChapters.length > 0)
    message = `Earn a star in: ${missingChapters.map(chapterName).join(", ")}`;
  else if (cooldownMs > 0) message = `Rematch in ${Math.ceil(cooldownMs / 1000)}s`;
  return {
    rival,
    canStart: blocks.length === 0,
    blocks,
    elo: currentElo,
    eloShort,
    missingMastery,
    lockedLessons,
    missingChapters,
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

// ---------------------------------------------------------------- Head Coach (SPEC §12.2)

/** Un-boosted production one more student of `id` would add, including a milestone it reaches. */
export function studentGain(state: GameState, id: LessonId): number {
  const l = state.lessons[id];
  if (!l.unlocked) return 0;
  const def = LESSON_BY_ID[id];
  const n = l.students;
  const factor = (n + 1) * milestoneMultiplier(n + 1) - n * milestoneMultiplier(n);
  return clampAmount(
    def.baseProduction * factor * (1 + MASTERY_BONUS * masteryLevelFor(l.mastery)) * studentMultiplier(state),
  );
}

export interface CoachCandidate {
  lessonId: LessonId;
  /** Cost of the next single student. */
  cost: number;
  /** Production that student adds (un-boosted, per second). */
  gain: number;
  /** cost ÷ gain in seconds (Infinity when it adds nothing). */
  payback: number;
}

/** The next single student of every lesson whose coach is owned and on (and hiring is allowed). */
export function coachCandidates(state: GameState): CoachCandidate[] {
  const out: CoachCandidate[] = [];
  for (const def of LESSONS) {
    const l = state.lessons[def.id];
    if (!l.coach || !l.coachEnabled || !canHireStudents(state, def.id)) continue;
    const cost = bulkCost(def.studentBaseCost, l.students, 1);
    if (!Number.isFinite(cost)) continue;
    const gain = studentGain(state, def.id);
    out.push({ lessonId: def.id, cost, gain, payback: gain > 0 ? cost / gain : Infinity });
  }
  return out;
}

/**
 * The Head Coach's choice: the candidate with the shortest payback time (ties: the cheaper one).
 * While nothing produces, the cheapest affordable candidate instead (or the cheapest one to save
 * for). Null when no coach is on. The reducer buys it when affordable, otherwise the coaches save.
 */
export function coachChoice(state: GameState): CoachCandidate | null {
  const candidates = coachCandidates(state);
  if (candidates.length === 0) return null;
  const cheapest = (list: CoachCandidate[]) =>
    list.reduce<CoachCandidate | null>((best, c) => (!best || c.cost < best.cost ? c : best), null);
  if (baseProduction(state) <= 0) {
    return cheapest(candidates.filter((c) => c.cost <= state.insight)) ?? cheapest(candidates);
  }
  let best: CoachCandidate | null = null;
  for (const c of candidates) {
    if (!best || c.payback < best.payback || (c.payback === best.payback && c.cost < best.cost)) best = c;
  }
  return best;
}

export interface CoachPlan {
  lessonId: LessonId;
  /** Cost of the student the coaches buy next. */
  cost: number;
  /** Insight still missing (0 when it is bought on the next tick). */
  missing: number;
  /** Seconds until affordable at the current production; 0 when affordable, null while nothing produces. */
  etaSeconds: number | null;
}

/** What the coaches buy next, for "Coaches are saving for: The Rook student (1.2K of 3.4K)". */
export function coachPlan(state: GameState): CoachPlan | null {
  const choice = coachChoice(state);
  if (!choice) return null;
  const missing = Math.max(0, choice.cost - state.insight);
  const production = totalProduction(state);
  return {
    lessonId: choice.lessonId,
    cost: choice.cost,
    missing,
    etaSeconds: missing === 0 ? 0 : production > 0 ? missing / production : null,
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
  /** e.g. "Requires Club Rookie"; null when met. */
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
      summary: `Hires ${def.name} students automatically, with the other coaches as one Head Coach`,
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

/** The final rival (the Club Champion) was beaten in some run. */
export function isWorldChampionBeaten(state: GameState): boolean {
  return state.won || state.bestTitle >= FINAL_TITLE;
}

/** Same as `isWorldChampionBeaten` (version 2 name). */
export const isClubChampionBeaten = isWorldChampionBeaten;

/** Upgrade definition helper for UIs that want the raw table. */
export function upgradeDef(id: UpgradeId) {
  return UPGRADE_BY_ID[id];
}

// ================================================================ Master Class (SPEC §12.3)

/** Open once its title was won in any run (`bestTitle`): a chapter stays open after Promotion. */
export function chapterUnlocked(state: GameState, id: ChapterId): boolean {
  return state.bestTitle >= CHAPTER_REQUIRES_TITLE[id];
}

/** Stars (0..3) for `progress` in a chapter of `kind`. */
export function starsFor(kind: ChapterKind, progress: number): number {
  return CHAPTER_STARS[kind].filter((t) => progress >= t).length;
}

export function chapterStars(state: GameState, id: ChapterId): number {
  return starsFor(CHAPTER_KIND[id], state.chapters[id].progress);
}

export interface ChapterStatus {
  id: ChapterId;
  kind: ChapterKind;
  unlocked: boolean;
  /** Title (won in any run) that opens the chapter. */
  requiresTitle: number;
  /** "Requires Hobby Player" while locked, else empty. */
  requirement: string;
  /** Correct un-hinted drills, or clean rounds for lines and endgames. */
  progress: number;
  /** 0..3 */
  stars: number;
  /** Progress at which the next star comes, null with three stars. */
  nextStarAt: number | null;
  /** Longest run of correct drills / clean rounds in this chapter. */
  best: number;
}

export function chapterStatus(state: GameState, id: ChapterId): ChapterStatus {
  const kind = CHAPTER_KIND[id];
  const c = state.chapters[id];
  const unlocked = chapterUnlocked(state, id);
  const requiresTitle = CHAPTER_REQUIRES_TITLE[id];
  return {
    id,
    kind,
    unlocked,
    requiresTitle,
    requirement: unlocked ? "" : `Requires ${titleName(requiresTitle)}`,
    progress: c.progress,
    stars: starsFor(kind, c.progress),
    nextStarAt: CHAPTER_STARS[kind].find((t) => c.progress < t) ?? null,
    best: c.best,
  };
}

/** The last unlocked lesson in the unlock order (the Pawn at least). */
export function highestUnlockedLesson(state: GameState): LessonId {
  let best: LessonId = "pawn";
  for (const def of LESSONS) if (state.lessons[def.id].unlocked) best = def.id;
  return best;
}

export interface ChapterRewardOptions {
  hinted?: boolean;
  grade?: SolveGrade;
  /** A clean line / endgame round: ten drill rewards (no grade, never hinted). */
  round?: boolean;
}

/**
 * Insight for a correct Master Class drill: twice the manual reward of the highest unlocked lesson
 * (combo, speed grade and Deep Focus as for a manual solve; a hint halves it). A round pays ten.
 */
export function chapterReward(state: GameState, opts: ChapterRewardOptions = {}): number {
  const lesson = highestUnlockedLesson(state);
  if (opts.round) {
    return clampAmount(CHAPTER_ROUND_FACTOR * CHAPTER_REWARD_FACTOR * manualReward(state, lesson));
  }
  return clampAmount(CHAPTER_REWARD_FACTOR * manualReward(state, lesson, { hinted: opts.hinted, grade: opts.grade }));
}

// ================================================================ Play: games against bots (SPEC §12.4)

export interface SparringStatus {
  unlocked: boolean;
  /** Title SPARRING_REQUIRES_TITLE won in some run. */
  titleMet: boolean;
  /** Special Moves at mastery ≥ 1. */
  lessonMet: boolean;
  /** What is still missing, one line each (empty when unlocked). */
  missing: string[];
}

export function sparringStatus(state: GameState): SparringStatus {
  const titleMet = state.bestTitle >= SPARRING_REQUIRES_TITLE;
  const lessonMet = masteryLevel(state, SPARRING_REQUIRES_LESSON) >= 1;
  const missing: string[] = [];
  if (!titleMet) missing.push(`Win the title ${titleName(SPARRING_REQUIRES_TITLE)}`);
  if (!lessonMet) missing.push(`Reach mastery 1 in ${LESSON_BY_ID[SPARRING_REQUIRES_LESSON].name}`);
  return { unlocked: titleMet && lessonMet, titleMet, lessonMet, missing };
}

/**
 * A bot is open for sparring once sparring is: `b400` and `b600` from the start, a rival's bot once
 * that rival has been reached in some run (`bestTitle` ≥ its index − 1).
 */
function botOpen(state: GameState, bot: BotId): boolean {
  if (SPARRING_START_BOTS.includes(bot)) return true;
  const rival = rivalForBot(bot);
  return !!rival && state.bestTitle >= rival.index - 1;
}

/** Bots the player can spar against now, weakest first (empty while sparring is locked). */
export function availableBots(state: GameState): BotId[] {
  if (!sparringStatus(state).unlocked) return [];
  return BOT_IDS.filter((bot) => botOpen(state, bot));
}

/** Time until a sparring win against `bot` pays its full reward again (0 = ready). */
export function sparringRewardCooldown(state: GameState, bot: BotId, now: number): number {
  const at = state.play.sparringRewardAt[bot];
  if (!(at > 0)) return 0;
  const left = at + SPARRING_REWARD_COOLDOWN_MS - now;
  if (!Number.isFinite(left) || left <= 0) return 0;
  return Math.min(left, SPARRING_REWARD_COOLDOWN_MS);
}

export interface BotRow {
  bot: BotId;
  /** Estimated playing strength. */
  elo: number;
  available: boolean;
  /** The rival this bot plays for (rival games), null for the practice bots. */
  rivalId: RivalId | null;
  /** Why it is not available yet, null when it is. */
  requirement: string | null;
  wins: number;
  /** Time until a sparring win pays the full reward again (0 = ready). */
  rewardCooldownMs: number;
}

export function botRows(state: GameState, now: number): BotRow[] {
  const sparring = sparringStatus(state);
  return BOT_IDS.map((bot) => {
    const rival = rivalForBot(bot) ?? null;
    const open = botOpen(state, bot);
    const available = sparring.unlocked && open;
    let requirement: string | null = null;
    if (!sparring.unlocked) requirement = sparring.missing.join(" and ");
    else if (!open && rival) requirement = `Reach ${rival.name} first`;
    return {
      bot,
      elo: BOT_ELO[bot],
      available,
      rivalId: rival?.id ?? null,
      requirement,
      wins: state.play.botWins[bot],
      rewardCooldownMs: sparringRewardCooldown(state, bot, now),
    };
  });
}

export interface GameRewardQuery {
  bot: BotId;
  mode: GameMode;
  result: GameOutcome;
  now: number;
}

export interface GameReward {
  amount: number;
  /** Minutes of un-boosted production paid. */
  minutes: number;
  kind: "rivalWin" | "sparringWin" | "other";
}

/**
 * The reward of a finished game: a rival win 10 minutes of un-boosted production, a sparring win
 * 5 minutes (once per bot per 10 minutes; else as a draw), draws and losses 1 minute. Floor: per
 * minute GAME_REWARD_FLOOR_SOLVES_PER_MINUTE plain manual rewards of the highest unlocked lesson.
 */
export function gameReward(state: GameState, q: GameRewardQuery): GameReward {
  let kind: GameReward["kind"] = "other";
  if (q.result === "win") {
    if (q.mode === "rival") kind = "rivalWin";
    else if (sparringRewardCooldown(state, q.bot, q.now) === 0) kind = "sparringWin";
  }
  const minutes = GAME_REWARD_MINUTES[kind];
  const production = baseProduction(state) * minutes * 60;
  const plain =
    LESSON_BY_ID[highestUnlockedLesson(state)].manualBase * focusMultiplier(state) * globalMultiplier(state);
  const floor = GAME_REWARD_FLOOR_SOLVES_PER_MINUTE * minutes * plain;
  return { amount: clampAmount(Math.max(production, floor)), minutes, kind };
}

// ================================================================ introduction (SPEC §12.5)

/** The step's goal is already reached in the game (so its bubble is not needed). */
function tutorialStepReached(state: GameState, step: TutorialStep): boolean {
  const solved = state.stats.manualSolves >= 1 || state.lessons.pawn.mastery >= 1;
  switch (step) {
    case "lessonCard":
      return solved || state.introSeen.includes("pawn");
    case "selectPiece":
    case "moveToStar":
      return solved;
    case "solveMore":
      return masteryLevel(state, "pawn") >= 1;
    case "hireStudent":
      return state.stats.studentsHired >= 1;
    case "unlockRook":
      return state.lessons.rook.unlocked;
    case "eloExplained":
      return state.bestTitle >= 1 || eloUncapped(state) >= RIVALS[0].elo;
    case "challengeRival":
      return state.bestTitle >= 1;
    case "finished":
      return false;
  }
}

export interface TutorialProgress {
  /** The step to show now, null when the tutorial is done (finished or skipped). */
  step: TutorialStep | null;
  /** Index of `step` in TUTORIAL_STEPS (TUTORIAL_STEPS.length when done). */
  index: number;
  total: number;
  done: boolean;
}

/**
 * The current tutorial step, derived from the game: the first step at or after the stored one whose
 * goal (or a later step's goal) is not reached yet ("finished" waits for the player to dismiss it). The UI only renders it
 * and dispatches `tutorialAdvance` when the player dismisses a bubble.
 */
export function tutorialProgress(state: GameState): TutorialProgress {
  const total = TUTORIAL_STEPS.length;
  if (state.tutorial.done) return { step: null, index: total, total, done: true };
  // A step counts as reached when its own goal or any later goal is (progress is monotone).
  let current = total - 1;
  for (let i = total - 2; i >= 0 && !tutorialStepReached(state, TUTORIAL_STEPS[i]); i--) current = i;
  const index = Math.max(current, Math.max(0, Math.min(state.tutorial.step, total - 1)));
  return { step: TUTORIAL_STEPS[index], index, total, done: false };
}

/** Learning mode: a movement lesson shows the selected piece's legal squares while its mastery level is 0. */
export function learningMode(state: GameState, id: LessonId): boolean {
  return MOVEMENT_LESSONS.includes(id) && masteryLevel(state, id) === 0;
}

// ================================================================ Road to 1000 (SPEC §12.5)

export type RoadStatus = "done" | "current" | "locked";

export interface RoadStage {
  rivalId: RivalId;
  index: number;
  elo: number;
  /** Title won at this stage. */
  title: string;
  /** Rival name. */
  name: string;
  kind: "exam" | "game";
  /** Lessons learned on the way to this rival (names): those that unlock with the previous title. */
  teaches: string[];
  /** Master Class chapters this stage adds to the requirements (ids; the UI maps the names). */
  chapters: ChapterId[];
  status: RoadStatus;
  /** The rival's checklist (see `rivalRequirements`). */
  requirements: RequirementItem[];
}

export function roadStages(state: GameState, chapterName: ChapterNamer = chapterIdName): RoadStage[] {
  return RIVALS.map((rival, i) => {
    const before = i > 0 ? RIVALS[i - 1].requiredChapters : [];
    return {
      rivalId: rival.id,
      index: rival.index,
      elo: rival.elo,
      title: rival.title,
      name: rival.name,
      kind: rival.kind,
      teaches: LESSONS.filter((l) => l.requiresTitle === rival.index - 1).map((l) => l.name),
      chapters: rival.requiredChapters.filter((id) => !before.includes(id)),
      status: rival.index <= state.titles ? "done" : rival.index === state.titles + 1 ? "current" : "locked",
      requirements: rivalRequirements(state, rival.id, chapterName),
    };
  });
}

// ================================================================ the mission: 100,000 checkmates (SPEC §12.6)

/** Checkmates delivered so far, whole ones (the state keeps the fraction). */
export function checkmateCount(state: GameState): number {
  return Math.floor(state.stats.checkmates + 1e-9);
}

/** Checkmate milestones reached (0..6). */
export function missionMilestonesReached(state: GameState): number {
  const n = checkmateCount(state);
  return MISSION_MILESTONES.filter((m) => n >= m).length;
}

/** +10 % to student production per checkmate milestone reached. */
export function missionMultiplier(state: GameState): number {
  return 1 + MISSION_MILESTONE_BONUS * missionMilestonesReached(state);
}

/** Bots beaten at least once (each multiplies the checkmate rate by 1.5). */
export function botsBeaten(state: GameState): number {
  return BOT_IDS.filter((id) => state.play.botWins[id] > 0).length;
}

/** Master Class stars over all chapters. */
export function totalStars(state: GameState): number {
  return CHAPTER_IDS.reduce((sum, id) => sum + chapterStars(state, id), 0);
}

/**
 * Checkmates per second from the `mate1` students without Blitz: students × MATE_RATE × that
 * lesson's milestones and mastery × Crowns bonus × (1 + 5 % per star) × 1.5 per bot beaten. No title
 * or other Insight multipliers. The tick and offline progress credit this like Insight.
 */
export function baseCheckmateRate(state: GameState): number {
  const l = state.lessons[MATE_LESSON];
  if (!l.unlocked || l.students <= 0) return 0;
  return clampAmount(
    l.students *
      MATE_RATE *
      milestoneMultiplier(l.students) *
      (1 + MASTERY_BONUS * masteryLevelFor(l.mastery)) *
      crownMultiplier(state) *
      (1 + MATE_STAR_BONUS * totalStars(state)) *
      Math.pow(MATE_BOT_FACTOR, botsBeaten(state)),
  );
}

/** Checkmates per second right now (Blitz included while it runs at the game clock). */
export function checkmateRate(state: GameState): number {
  return clampAmount(baseCheckmateRate(state) * blitzMultiplier(state));
}

/**
 * Checkmates a title won against this rival counts (SPEC §12.6): `EXAM_CHECKMATES_PER_INDEX ×
 * index` for an exam rival, 0 for a full-game rival (those count through `gameCheckmates`).
 */
export function examCheckmates(rivalId: string): number {
  const rival = rivalById(rivalId);
  return rival && rival.kind === "exam" ? EXAM_CHECKMATES_PER_INDEX * rival.index : 0;
}

/** Checkmates a won game by checkmate counts: max(min, minutes of the un-boosted rate). */
export function gameCheckmates(state: GameState, mode: GameMode): number {
  const rule = GAME_CHECKMATES[mode];
  return Math.max(rule.min, baseCheckmateRate(state) * rule.minutes * 60);
}

export interface MissionStatus {
  /** Whole checkmates delivered. */
  checkmates: number;
  target: number;
  /** Checkmates per second from the academy now (Blitz included). */
  ratePerSecond: number;
  /** Next milestone, null once the mission is done. */
  nextMilestone: number | null;
  /** Last milestone reached, 0 before the first. */
  previousMilestone: number;
  /** The academy can checkmate: Checkmate in One is learned by hand (mastery ≥ 1). */
  unlocked: boolean;
  /** What is missing for the academy to checkmate, empty when unlocked. */
  requirement: string;
  done: boolean;
}

export function missionStatus(state: GameState): MissionStatus {
  const checkmates = checkmateCount(state);
  const def = LESSON_BY_ID[MATE_LESSON];
  const lesson = state.lessons[MATE_LESSON];
  const unlocked = lesson.unlocked && masteryLevelFor(lesson.mastery) >= 1;
  let requirement = "";
  if (!unlocked) {
    requirement = lesson.unlocked
      ? `Learn ${def.name} to let your academy checkmate`
      : state.titles < def.requiresTitle
        ? `Win the title ${titleName(def.requiresTitle)} and learn ${def.name} to let your academy checkmate`
        : `Unlock and learn ${def.name} to let your academy checkmate`;
  }
  const reached = MISSION_MILESTONES.filter((m) => checkmates >= m);
  return {
    checkmates,
    target: MISSION_TARGET,
    ratePerSecond: checkmateRate(state),
    nextMilestone: MISSION_MILESTONES.find((m) => checkmates < m) ?? null,
    previousMilestone: reached.length > 0 ? reached[reached.length - 1] : 0,
    unlocked,
    requirement,
    done: checkmates >= MISSION_TARGET,
  };
}

export interface Endings {
  /** The Club Champion was beaten. */
  champion: boolean;
  /** 100,000 checkmates delivered. */
  mission: boolean;
  /** Both: the "Chess Legend" screen. */
  legend: boolean;
}

export function endings(state: GameState): Endings {
  const champion = isWorldChampionBeaten(state);
  const mission = checkmateCount(state) >= MISSION_TARGET;
  return { champion, mission, legend: champion && mission };
}
