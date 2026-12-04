import type { BotId, ChapterId } from "../curriculumIds";
import type { LessonId } from "../lessonIds";

export type { BotId, ChapterId, LessonId };

export type RivalId =
  | "pete"
  | "bianca"
  | "knightley"
  | "rosa"
  | "queenie"
  | "castellan"
  | "zug"
  | "champion";

/** Tiered Insight upgrades (coaches are per lesson and live in `LessonState`). */
export type UpgradeId =
  | "sharperFocus"
  | "deepFocus"
  | "comboTraining"
  | "academyManager"
  | "analysisEngine";

export type CrownUpgradeId =
  | "openingPreparation"
  | "reputation"
  | "endgameTablebase"
  | "coachingTradition"
  | "grandmastersIntuition"
  | "simultaneousExhibition"
  | "autoPromotion";

export type AchievementId =
  | "first-solve"
  | "solves-10"
  | "solves-100"
  | "solves-1000"
  | "combo-10"
  | "combo-25"
  | "first-student"
  | "students-100"
  | "students-1000"
  | "title-1"
  | "title-2"
  | "title-3"
  | "title-4"
  | "title-5"
  | "title-6"
  | "title-7"
  | "perfect-match"
  | "first-checkmate"
  | "checkmates-1000"
  | "checkmates-100000"
  | "first-promotion"
  | "crowns-10"
  | "mastery-all-5"
  | "world-champion";

export interface LessonState {
  unlocked: boolean;
  /** Students owned this run. */
  students: number;
  /** Mastery points = manual solves of this lesson, ever (survives Promotion). */
  mastery: number;
  /** Coach bought this run. */
  coach: boolean;
  /** Coach switched on (only meaningful when `coach`). */
  coachEnabled: boolean;
}

export interface Stats {
  /** Insight earned over the whole save (all runs, offline included). */
  totalInsight: number;
  /** Manual solves, hinted ones included (engine solves excluded). */
  manualSolves: number;
  hintedSolves: number;
  engineSolves: number;
  mistakes: number;
  /** Longest streak of consecutive un-hinted correct answers. */
  bestCombo: number;
  matchesWon: number;
  matchesLost: number;
  perfectMatches: number;
  promotions: number;
  /** Students ever hired (bought or granted). */
  studentsHired: number;
  /** Time with the game open (live ticks only, offline time excluded). */
  timePlayedMs: number;
  /** Golden Knights caught (clicked), over the whole save. */
  goldenKnights: number;
  /** Correct Master Class drills (hinted ones included) and clean line / endgame rounds. */
  chapterSolves: number;
  chapterRounds: number;
  /** Full games against a bot (sparring and rival games). */
  gamesPlayed: number;
  gamesWon: number;
  gamesDrawn: number;
  /**
   * Checkmates delivered, by hand and by the academy (the mission, SPEC §12.6). Lifetime, kept
   * through Promotion. Stored with its fraction (students deliver fractions per tick); shown floored.
   */
  checkmates: number;
}

/** Master Class progress of one chapter (permanent: kept through Promotion). */
export interface ChapterState {
  /** Correct un-hinted drills (drill chapters) or clean rounds (line and endgame chapters). */
  progress: number;
  /** Current run of correct un-hinted drills / clean rounds in this chapter (a mistake resets it). */
  streak: number;
  /** Longest `streak` ever. */
  best: number;
}

/** Full games against the bots (SPEC §12.4). Permanent. */
export interface PlayState {
  /** Wins per bot, sparring and rival games together. */
  botWins: Record<BotId, number>;
  /** Timestamp (ms) of the last paid sparring win per bot (0 = never); the 5-minute reward waits 10 min. */
  sparringRewardAt: Record<BotId, number>;
  /** Strongest bot ever beaten, null before the first win. */
  bestBotBeaten: BotId | null;
}

/** The guided introduction (SPEC §12.5). `tutorialProgress` derives the current step. */
export interface TutorialState {
  /** Index into TUTORIAL_STEPS: steps before it were dismissed by the player. */
  step: number;
  /** Finished or skipped: no more bubbles. */
  done: boolean;
  /** The three-page intro was shown (or skipped). */
  introSeen: boolean;
  /** The guided checkmate of the intro was played (it counts once). */
  introCheckmate: boolean;
}

/** What a caught Golden Knight gives: Blitz (production ×7 for 30 s) or a lump of Insight. */
export type GoldenReward = "blitz" | "lump";

export interface Settings {
  /** 0..1 */
  volume: number;
  muted: boolean;
  relaxedTimers: boolean;
  reducedMotion: boolean;
  /** CRT filter (scanlines and vignette) over the whole window. */
  crt: boolean;
}

/** "mission": a checkmate milestone (refId = the milestone, e.g. "1000"; "100000" completes the mission). */
export type ToastKind = "achievement" | "title" | "promotion" | "victory" | "mission";

/**
 * A notification queued by the reducer for the UI. The UI renders `state.toasts` and dispatches
 * `dismissToasts` once shown. Not persisted: loading a save clears the queue.
 */
export interface Toast {
  id: number;
  kind: ToastKind;
  /** Achievement id, rival id (title / victory) or "promotion". */
  refId: string;
  /** Short headline, e.g. "Title won: Club Rookie". */
  text: string;
  /** Optional second line. */
  detail?: string;
}

/** Result of an offline catch-up, shown by the "while you were away" modal. Not persisted. */
export interface OfflineReport {
  /** Real time that passed since `lastSeen`. */
  elapsedMs: number;
  /** Time actually credited (elapsed, capped). */
  creditedMs: number;
  /** Insight gained (after efficiency). */
  gain: number;
  /** 0.5 or 1 */
  efficiency: number;
  /** True when `elapsedMs` exceeded the cap. */
  capped: boolean;
}

export interface GameState {
  version: number;
  insight: number;
  /** Insight earned in the current run (drives Elo and Crowns). */
  runInsight: number;
  /** Current streak of consecutive un-hinted correct manual answers. */
  combo: number;
  stats: Stats;
  lessons: Record<LessonId, LessonState>;
  /** Titles won this run, 0..8. Titles are sequential, so title N means rivals 1..N are beaten. */
  titles: number;
  /** Highest title ever won (rivals 1..bestTitle are "ever beaten"; used by Reputation). */
  bestTitle: number;
  /** Timestamp (ms) until which rival matches are blocked after a loss. */
  matchCooldownUntil: number;
  /** Owned level of each tiered Insight upgrade (0 = not owned). */
  upgrades: Record<UpgradeId, number>;
  /** Spendable Crowns. */
  crowns: number;
  /** Crowns ever earned (each gives +5 % production). */
  crownsEarned: number;
  crownUpgrades: Record<CrownUpgradeId, boolean>;
  autoPromote: boolean;
  achievements: AchievementId[];
  settings: Settings;
  introSeen: LessonId[];
  /** Timestamp (ms) of the last tick / offline catch-up. */
  lastSeen: number;
  /**
   * End of the Blitz buff (ms timestamp, 0 = none): all production ×BLITZ_MULTIPLIER while the
   * clock (`lastSeen` for the production selectors) is before it. Cleared by Promotion and reset.
   */
  blitzUntil: number;
  /** Club Champion (the final rival) beaten at least once. */
  won: boolean;
  /** Master Class progress per chapter (permanent). */
  chapters: Record<ChapterId, ChapterState>;
  /** Games against the bots (permanent). */
  play: PlayState;
  tutorial: TutorialState;
  toasts: Toast[];
  nextToastId: number;
  offline: OfflineReport | null;
}

/** The guided steps of the introduction, in order (SPEC §12.5). */
export type TutorialStep =
  | "lessonCard"
  | "selectPiece"
  | "moveToStar"
  | "solveMore"
  | "hireStudent"
  | "unlockRook"
  | "eloExplained"
  | "challengeRival"
  | "finished";

/** 0 = no grade, 1 = Great (!), 2 = Brilliant (!!). */
export type SolveGrade = 0 | 1 | 2;

export type HireAmount = 1 | 10 | "max";

/** End of a full game from the player's side. */
export type GameOutcome = "win" | "draw" | "loss";

/** Sparring (free practice) or a rival match (rivals 6–8). */
export type GameMode = "sparring" | "rival";

export type SetSettingAction = {
  [K in keyof Settings]: { type: "setSetting"; key: K; value: Settings[K] };
}[keyof Settings];

export type GameAction =
  | { type: "tick"; now: number }
  | {
      type: "solve";
      lessonId: LessonId;
      hinted?: boolean;
      /** Default "manual". */
      source?: "manual" | "engine";
      /** Speed grade of a manual, un-hinted answer: 0 none, 1 "Great !", 2 "Brilliant !!". */
      grade?: SolveGrade;
    }
  | { type: "mistake" }
  | { type: "unlockLesson"; lessonId: LessonId }
  | { type: "hire"; lessonId: LessonId; amount: HireAmount }
  | { type: "buyUpgrade"; id: UpgradeId }
  | { type: "buyCoach"; lessonId: LessonId }
  | { type: "toggleCoach"; lessonId: LessonId; enabled?: boolean }
  | {
      type: "matchResult";
      rivalId: RivalId;
      won: boolean;
      /** Exam rivals: wrong answers (missing = lost). Ignored for game rivals. */
      mistakes?: number;
      /** Game rivals: how the game ended; a draw or a loss is a lost match. */
      result?: GameOutcome;
      now: number;
    }
  | { type: "promote" }
  /** A Golden Knight was clicked; the UI picks the reward. `now` starts Blitz. */
  | { type: "goldenKnight"; reward: GoldenReward; now: number }
  | { type: "buyCrownUpgrade"; id: CrownUpgradeId }
  | { type: "setAutoPromote"; enabled: boolean }
  | SetSettingAction
  | { type: "markIntroSeen"; lessonId: LessonId }
  /** A correct Master Class drill. Hinted: half pay, no progress, no combo. */
  | {
      type: "chapterSolve";
      chapterId: ChapterId;
      hinted?: boolean;
      grade?: SolveGrade;
      /** Chapter `mates`: checkmates delivered by this drill (a completed mate in two: 2). Default 1. */
      mates?: 1 | 2;
    }
  /** A wrong move in the Master Class: resets the combo (and the chapter streak when given). */
  | { type: "chapterMistake"; chapterId?: ChapterId }
  /** A line or endgame completed without a mistake: one progress point, ten drill rewards. */
  | { type: "chapterRound"; chapterId: ChapterId }
  /**
   * A full game ended. Pays the game reward and counts the stats. For a rival game dispatch this
   * first and then `matchResult` (which awards the title or starts the cooldown).
   */
  | {
      type: "gameResult";
      bot: BotId;
      mode: GameMode;
      result: GameOutcome;
      now: number;
      /** A win by checkmate (not by resignation) also counts checkmates for the mission. */
      byCheckmate?: boolean;
    }
  /** The guided checkmate on the last intro page: checkmate number 1 (counts once). */
  | { type: "introCheckmate" }
  /** The player dismissed the current tutorial bubble (only acts when `step` is current, if given). */
  | { type: "tutorialAdvance"; step?: TutorialStep }
  | { type: "tutorialSkip" }
  | { type: "tutorialRestart" }
  /** The three-page intro was shown or skipped. */
  | { type: "introSeen" }
  | { type: "applyOffline"; now: number }
  | { type: "dismissOffline" }
  | { type: "dismissToasts"; ids?: number[] }
  | { type: "hardReset"; now: number }
  | { type: "load"; state: unknown };
