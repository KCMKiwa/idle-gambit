// Validation of untrusted save data (localStorage, imports). Pure: no storage access here.
import { BOT_ELO, BOT_IDS, CHAPTER_IDS, isBotId, type ChapterId } from "../curriculumIds";
import { LESSON_IDS, type LessonId } from "../lessonIds";
import { isAchievementId } from "./achievements";
import {
  BLITZ_MS,
  CROWN_UPGRADE_IDS,
  FINAL_TITLE,
  MAX_VALUE,
  SAVE_VERSION,
  TUTORIAL_SKIP_SOLVES,
  TUTORIAL_STEPS,
  UPGRADE_BY_ID,
  UPGRADE_IDS,
  isLessonId,
} from "./constants";
import {
  createInitialState,
  defaultChapterState,
  defaultCrownUpgrades,
  defaultLessonState,
  defaultPlay,
  defaultSettings,
  defaultStats,
  defaultUpgrades,
} from "./state";
import type { AchievementId, ChapterState, GameState, LessonState, PlayState, Stats, TutorialState } from "./types";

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
    chapterSolves: int(raw.chapterSolves, 0),
    chapterRounds: int(raw.chapterRounds, 0),
    gamesPlayed: int(raw.gamesPlayed, 0),
    gamesWon: int(raw.gamesWon, 0),
    gamesDrawn: int(raw.gamesDrawn, 0),
    checkmates: num(raw.checkmates, 0, 1e15),
  };
}

function sanitizeChapter(raw: unknown): ChapterState {
  if (!isObj(raw)) return defaultChapterState();
  const progress = int(raw.progress, 0, 1e9);
  const streak = int(raw.streak, 0, 1e9);
  return { progress, streak, best: Math.max(streak, int(raw.best, 0, 1e9)) };
}

function sanitizePlay(raw: unknown): PlayState {
  const d = defaultPlay();
  if (!isObj(raw)) return d;
  const wins = isObj(raw.botWins) ? raw.botWins : {};
  const at = isObj(raw.sparringRewardAt) ? raw.sparringRewardAt : {};
  for (const id of BOT_IDS) {
    d.botWins[id] = int(wins[id], 0);
    d.sparringRewardAt[id] = time(at[id], 0);
  }
  let best = isBotId(raw.bestBotBeaten) ? raw.bestBotBeaten : null;
  // Never below a bot with recorded wins.
  for (const id of BOT_IDS) if (d.botWins[id] > 0 && (!best || BOT_ELO[id] > BOT_ELO[best])) best = id;
  d.bestBotBeaten = best;
  return d;
}

/**
 * The tutorial of a save. A version 1 save (no tutorial yet) that already has a title, a
 * Promotion or more than a little play starts with it finished and the intro seen.
 */
function sanitizeTutorial(raw: unknown, veteran: boolean, played: boolean): TutorialState {
  if (!isObj(raw)) return { step: 0, done: veteran, introSeen: veteran || played, introCheckmate: false };
  return {
    step: int(raw.step, 0, TUTORIAL_STEPS.length - 1),
    done: bool(raw.done, veteran),
    introSeen: bool(raw.introSeen, veteran || played),
    introCheckmate: bool(raw.introCheckmate, false),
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

  const rawChapters = isObj(raw.chapters) ? raw.chapters : {};
  const chapters = Object.fromEntries(
    CHAPTER_IDS.map((id) => [id, sanitizeChapter(rawChapters[id])]),
  ) as Record<ChapterId, ChapterState>;

  const titles = int(raw.titles, 0, FINAL_TITLE);
  const bestTitle = Math.max(titles, int(raw.bestTitle, 0, FINAL_TITLE));
  const crownsEarned = int(raw.crownsEarned, 0, 1e12);
  const lastSeen = time(raw.lastSeen, base.lastSeen);
  // Blitz: at most one full Blitz past `lastSeen` (a tampered or clock-skewed save cannot hold it
  // longer); an end already behind `lastSeen` is no Blitz at all.
  const rawBlitz = time(raw.blitzUntil, 0);
  const blitzUntil = rawBlitz > lastSeen ? Math.min(rawBlitz, lastSeen + BLITZ_MS) : 0;

  const stats = sanitizeStats(raw.stats);
  const veteran = bestTitle >= 1 || stats.promotions > 0 || stats.manualSolves >= TUTORIAL_SKIP_SOLVES;
  const played = stats.manualSolves > 0 || stats.totalInsight > 0;

  return {
    ...base,
    insight: num(raw.insight, 0),
    runInsight: num(raw.runInsight, 0),
    combo: int(raw.combo, 0),
    stats,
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
    chapters,
    play: sanitizePlay(raw.play),
    tutorial: sanitizeTutorial(raw.tutorial, veteran, played),
    toasts: [],
    nextToastId: 1,
    offline: null,
  };
}
