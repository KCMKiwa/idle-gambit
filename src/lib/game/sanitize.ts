// Validation of untrusted save data (localStorage, imports). Pure: no storage access here.
import { LESSON_IDS, type LessonId } from "../lessonIds";
import { isAchievementId } from "./achievements";
import {
  BLITZ_MS,
  CROWN_UPGRADE_IDS,
  FINAL_TITLE,
  MAX_VALUE,
  SAVE_VERSION,
  UPGRADE_BY_ID,
  UPGRADE_IDS,
  isLessonId,
} from "./constants";
import {
  createInitialState,
  defaultCrownUpgrades,
  defaultLessonState,
  defaultSettings,
  defaultStats,
  defaultUpgrades,
} from "./state";
import type { AchievementId, GameState, LessonState, Stats } from "./types";

type Obj = Record<string, unknown>;

function isObj(v: unknown): v is Obj {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Finite number in [0, max], otherwise the fallback. */
function num(v: unknown, fallback: number, max = MAX_VALUE): number {
  if (typeof v !== "number" || !Number.isFinite(v) || v < 0) return fallback;
  return Math.min(v, max);
}

function int(v: unknown, fallback: number, max = Number.MAX_SAFE_INTEGER): number {
  return Math.floor(num(v, fallback, max));
}

function bool(v: unknown, fallback: boolean): boolean {
  return typeof v === "boolean" ? v : fallback;
}

/** Timestamps: any finite number (may legitimately be large); otherwise the fallback. */
function time(v: unknown, fallback: number): number {
  return typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : fallback;
}

/** Looks like an Idle Gambit save (not foreign JSON)? */
export function looksLikeSave(raw: unknown): raw is Obj {
  return (
    isObj(raw) &&
    typeof raw.version === "number" &&
    Number.isInteger(raw.version) &&
    raw.version >= 1 &&
    raw.version <= SAVE_VERSION &&
    isObj(raw.lessons)
  );
}

function sanitizeLesson(id: LessonId, raw: unknown): LessonState {
  const d = defaultLessonState(id);
  if (!isObj(raw)) return d;
  const coach = bool(raw.coach, false);
  return {
    unlocked: id === "pawn" ? true : bool(raw.unlocked, false),
    students: int(raw.students, 0, 100_000),
    mastery: int(raw.mastery, 0, 1e12),
    coach,
    coachEnabled: coach && bool(raw.coachEnabled, true),
  };
}

function sanitizeStats(raw: unknown): Stats {
  const d = defaultStats();
  if (!isObj(raw)) return d;
  return {
    totalInsight: num(raw.totalInsight, 0),
    manualSolves: int(raw.manualSolves, 0),
    hintedSolves: int(raw.hintedSolves, 0),
    engineSolves: int(raw.engineSolves, 0),
    mistakes: int(raw.mistakes, 0),
    bestCombo: int(raw.bestCombo, 0),
    matchesWon: int(raw.matchesWon, 0),
    matchesLost: int(raw.matchesLost, 0),
    perfectMatches: int(raw.perfectMatches, 0),
    promotions: int(raw.promotions, 0),
    studentsHired: int(raw.studentsHired, 0),
    timePlayedMs: num(raw.timePlayedMs, 0),
    goldenKnights: int(raw.goldenKnights, 0),
  };
}

/**
 * Turns untrusted data into a valid GameState, filling defaults for every missing or invalid
 * field and dropping unknown ids. Returns null for data that is not an Idle Gambit save at all
 * (or comes from a newer version). `now` is used when `lastSeen` is missing or invalid, so a
 * broken timestamp never grants offline progress.
 */
export function sanitizeState(raw: unknown, now: number): GameState | null {
  if (!looksLikeSave(raw)) return null;
  const base = createInitialState(now);

  const rawLessons = raw.lessons as Obj;
  const lessons = Object.fromEntries(
    LESSON_IDS.map((id) => [id, sanitizeLesson(id, rawLessons[id])]),
  ) as Record<LessonId, LessonState>;

  const upgrades = defaultUpgrades();
  if (isObj(raw.upgrades)) {
    for (const id of UPGRADE_IDS) {
      upgrades[id] = int(raw.upgrades[id], 0, UPGRADE_BY_ID[id].levels.length);
    }
  }

  const crownUpgrades = defaultCrownUpgrades();
  if (isObj(raw.crownUpgrades)) {
    for (const id of CROWN_UPGRADE_IDS) crownUpgrades[id] = bool(raw.crownUpgrades[id], false);
  }

  const settingsDefault = defaultSettings();
  const rs = isObj(raw.settings) ? raw.settings : {};
  const settings = {
    volume: num(rs.volume, settingsDefault.volume, 1),
    muted: bool(rs.muted, settingsDefault.muted),
    relaxedTimers: bool(rs.relaxedTimers, settingsDefault.relaxedTimers),
    reducedMotion: bool(rs.reducedMotion, settingsDefault.reducedMotion),
    crt: bool(rs.crt, settingsDefault.crt),
  };

  const achievements: AchievementId[] = Array.isArray(raw.achievements)
    ? [...new Set(raw.achievements.filter(isAchievementId))]
    : [];
  const introSeen: LessonId[] = Array.isArray(raw.introSeen) ? [...new Set(raw.introSeen.filter(isLessonId))] : [];

  const titles = int(raw.titles, 0, FINAL_TITLE);
  const bestTitle = Math.max(titles, int(raw.bestTitle, 0, FINAL_TITLE));
  const crownsEarned = int(raw.crownsEarned, 0, 1e12);
  const lastSeen = time(raw.lastSeen, base.lastSeen);
  // Blitz: at most one full Blitz past `lastSeen` (a tampered or clock-skewed save cannot hold it
  // longer); an end already behind `lastSeen` is no Blitz at all.
  const rawBlitz = time(raw.blitzUntil, 0);
  const blitzUntil = rawBlitz > lastSeen ? Math.min(rawBlitz, lastSeen + BLITZ_MS) : 0;

  return {
    ...base,
    insight: num(raw.insight, 0),
    runInsight: num(raw.runInsight, 0),
    combo: int(raw.combo, 0),
    stats: sanitizeStats(raw.stats),
    lessons,
    titles,
    bestTitle,
    matchCooldownUntil: time(raw.matchCooldownUntil, 0),
    upgrades,
    crowns: int(raw.crowns, 0, 1e12),
    crownsEarned,
    crownUpgrades,
    autoPromote: bool(raw.autoPromote, base.autoPromote),
    achievements,
    settings,
    introSeen,
    lastSeen,
    blitzUntil,
    won: bool(raw.won, false) || bestTitle >= FINAL_TITLE,
    toasts: [],
    nextToastId: 1,
    offline: null,
  };
}
