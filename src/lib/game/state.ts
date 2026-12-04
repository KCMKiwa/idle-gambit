import { LESSON_IDS, type LessonId } from "../lessonIds";
import {
  CROWN_UPGRADE_IDS,
  OPENING_PREP_STUDENTS,
  SAVE_VERSION,
  UPGRADE_IDS,
} from "./constants";
import type {
  CrownUpgradeId,
  GameState,
  LessonState,
  Settings,
  Stats,
  UpgradeId,
} from "./types";

export function defaultSettings(): Settings {
  return { volume: 0.6, muted: false, relaxedTimers: false, reducedMotion: false, crt: true };
}

export function defaultStats(): Stats {
  return {
    totalInsight: 0,
    manualSolves: 0,
    hintedSolves: 0,
    engineSolves: 0,
    mistakes: 0,
    bestCombo: 0,
    matchesWon: 0,
    matchesLost: 0,
    perfectMatches: 0,
    promotions: 0,
    studentsHired: 0,
    timePlayedMs: 0,
    goldenKnights: 0,
  };
}

export function defaultLessonState(id: LessonId): LessonState {
  return { unlocked: id === "pawn", students: 0, mastery: 0, coach: false, coachEnabled: false };
}

export function defaultLessons(): Record<LessonId, LessonState> {
  return Object.fromEntries(LESSON_IDS.map((id) => [id, defaultLessonState(id)])) as Record<
    LessonId,
    LessonState
  >;
}

export function defaultUpgrades(): Record<UpgradeId, number> {
  return Object.fromEntries(UPGRADE_IDS.map((id) => [id, 0])) as Record<UpgradeId, number>;
}

export function defaultCrownUpgrades(): Record<CrownUpgradeId, boolean> {
  return Object.fromEntries(CROWN_UPGRADE_IDS.map((id) => [id, false])) as Record<
    CrownUpgradeId,
    boolean
  >;
}

/** A brand-new save. `now` becomes `lastSeen`. */
export function createInitialState(now: number): GameState {
  return {
    version: SAVE_VERSION,
    insight: 0,
    runInsight: 0,
    combo: 0,
    stats: defaultStats(),
    lessons: defaultLessons(),
    titles: 0,
    bestTitle: 0,
    matchCooldownUntil: 0,
    upgrades: defaultUpgrades(),
    crowns: 0,
    crownsEarned: 0,
    crownUpgrades: defaultCrownUpgrades(),
    autoPromote: true,
    achievements: [],
    settings: defaultSettings(),
    introSeen: [],
    lastSeen: Number.isFinite(now) ? now : 0,
    blitzUntil: 0,
    won: false,
    toasts: [],
    nextToastId: 1,
    offline: null,
  };
}

/**
 * Applies the start-of-run Crown upgrade bonuses that are not yet in effect: Opening Preparation
 * tops pawn and rook students up to 10, Coaching Tradition owns and enables every coach.
 * Idempotent, so it runs after Promotion and right after buying either upgrade.
 */
export function applyRunStartBonuses(state: GameState): GameState {
  let lessons = state.lessons;
  let granted = 0;
  if (state.crownUpgrades.openingPreparation) {
    for (const id of ["pawn", "rook"] as const) {
      const l = lessons[id];
      if (l.unlocked && l.students < OPENING_PREP_STUDENTS) {
        granted += OPENING_PREP_STUDENTS - l.students;
        lessons = { ...lessons, [id]: { ...l, students: OPENING_PREP_STUDENTS } };
      }
    }
  }
  if (state.crownUpgrades.coachingTradition) {
    for (const id of LESSON_IDS) {
      const l = lessons[id];
      if (!l.coach) lessons = { ...lessons, [id]: { ...l, coach: true, coachEnabled: true } };
    }
  }
  if (lessons === state.lessons) return state;
  return {
    ...state,
    lessons,
    stats: granted > 0 ? { ...state.stats, studentsHired: state.stats.studentsHired + granted } : state.stats,
  };
}
