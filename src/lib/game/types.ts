import type { LessonId } from "../lessonIds";

export type { LessonId };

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

export type ToastKind = "achievement" | "title" | "promotion" | "victory";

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
  /** World Champion beaten at least once. */
  won: boolean;
  toasts: Toast[];
  nextToastId: number;
  offline: OfflineReport | null;
}

/** 0 = no grade, 1 = Great (!), 2 = Brilliant (!!). */
export type SolveGrade = 0 | 1 | 2;

export type HireAmount = 1 | 10 | "max";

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
  | { type: "matchResult"; rivalId: RivalId; won: boolean; mistakes: number; now: number }
  | { type: "promote" }
  /** A Golden Knight was clicked; the UI picks the reward. `now` starts Blitz. */
  | { type: "goldenKnight"; reward: GoldenReward; now: number }
  | { type: "buyCrownUpgrade"; id: CrownUpgradeId }
  | { type: "setAutoPromote"; enabled: boolean }
  | SetSettingAction
  | { type: "markIntroSeen"; lessonId: LessonId }
  | { type: "applyOffline"; now: number }
  | { type: "dismissOffline" }
  | { type: "dismissToasts"; ids?: number[] }
  | { type: "hardReset"; now: number }
  | { type: "load"; state: unknown };
