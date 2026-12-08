// Types of version 3, the Checkmate Factory (SPEC §13.3). Pure data: every time is a timestamp in
// ms of the game clock (the `now` the UI passes in), every random draw comes from `state.rng`.
import type { RivalId, Settings } from "../game/types";
import type { NodeId } from "./tree";

export type { Settings };

/** The five pieces a workshop can make, in unlock order. */
export type PieceId = "pawn" | "knight" | "bishop" | "rook" | "queen";

/** Pieces per checkmate (or per boss strike). Every piece is present, 0 when not needed. */
export type Recipe = Record<PieceId, number>;

/** Boss ids are the character ids of `src/components/art/characters.ts` (the art is reused). */
export type BossId = RivalId;

export type UpgradeId =
  | "chisel"
  | "clocks"
  | "tables"
  | "queue"
  | "prize"
  | "coachTraining"
  | "nightShift"
  | "tools-pawn"
  | "tools-knight"
  | "tools-bishop"
  | "tools-rook"
  | "tools-queen";

export type AchievementId =
  | "first-pawn"
  | "first-checkmate"
  | "first-knight"
  | "first-bishop"
  | "first-rook"
  | "first-queen"
  | "beat-pete"
  | "beat-knightley"
  | "beat-bianca"
  | "beat-rosa"
  | "beat-queenie"
  | "beat-castellan"
  | "beat-zug"
  | "boards-4"
  | "boards-8"
  | "first-coach"
  | "foreman"
  | "checks-blocked-25"
  | "flawless-boss"
  | "first-brilliancy"
  | "brilliancies-10"
  | "golden-knight"
  | "mates-1000"
  | "mates-100000"
  | "one-million"
  // Version 3.1: the Opening Tree, Tempo, luck and seasons.
  | "first-node"
  | "nodes-100"
  | "tempo-full"
  | "perfect-cut"
  | "first-brilliant"
  | "brilliants-100"
  | "first-immortal"
  | "first-mastery"
  | "season-2"
  | "title-defended";

export type { NodeId };

/** A running attack on a board: `mates` checkmates are scored at `endsAt`. */
export interface Attack {
  endsAt: number;
  /** Full length of this attack (for the progress bar). */
  durationMs: number;
  /** Checkmates this attack scores (its pieces were taken at the start). */
  mates: number;
}

export interface BoardState {
  attack: Attack | null;
  /** Attacks clicked while the board was busy; each takes its pieces when it starts. */
  queue: number;
  coach: boolean;
  /** A benched coach does not start attacks (the board can still be attacked by hand). */
  benched: boolean;
}

/** An open CHECK! of the boss: blocked before `deadline`, or missed. */
export interface OpenCheck {
  deadline: number;
}

export type BossPhase = "fight" | "finalMove";

export interface BossFight {
  /** League of the boss (0 = Pete … 7 = the Champion). */
  league: number;
  phase: BossPhase;
  startedAt: number;
  hitsLeft: number;
  maxHits: number;
  /** Full fuse length (for the bar). */
  fuseMs: number;
  /** When the fuse burns down (during the "fight" phase). */
  fuseEndsAt: number;
  /** Fuse left while it is stopped (the Champion's final move). */
  fuseLeftMs: number;
  /** Landing time of the strike in the air, null when none. */
  strikeLandsAt: number | null;
  /** Times of the CHECK!s still to come, ascending. */
  checks: number[];
  check: OpenCheck | null;
  strikes: number;
  blocked: number;
  missed: number;
  /** Seed for the mate-in-one of the final move (the UI builds the puzzle from it). */
  puzzleSeed: number;
  /** CHECK!s still blocked for the player by Castling (King branch). */
  castles: number;
  /** Length of a block window in this fight (ms; King branch nodes lengthen it). */
  blockMs: number;
  /** Fuse a missed CHECK! burns in this fight (ms). */
  missBurnMs: number;
}

export interface BossState {
  fight: BossFight | null;
  /** A lost fight blocks a new challenge until this time. */
  cooldownUntil: number;
}

export type Incident =
  /** The Golden Knight hops across the hall until `endsAt`; catching it starts Blitz. */
  | { kind: "goldenKnight"; startedAt: number; endsAt: number }
  /**
   * A board shows `!!` ("offered") until `endsAt`; opened, the puzzle runs ("open") until `endsAt`.
   * `puzzleSeed` seeds the mate in one.
   */
  | { kind: "brilliancy"; board: number; phase: "offered" | "open"; startedAt: number; endsAt: number; puzzleSeed: number }
  /** The next boss froze one kind of workshop until `endsAt` (or `clicksLeft` clicks break it). */
  | { kind: "zugzwang"; piece: PieceId; boss: BossId; startedAt: number; endsAt: number; clicksLeft: number };

export type IncidentKind = Incident["kind"];

export interface IncidentState {
  /** When the next incident appears (live play only, from league 2 on, outside boss fights). */
  nextAt: number;
  active: Incident | null;
  /** End of Blitz (production and board speed ×5), 0 = none. */
  blitzUntil: number;
}

export interface Stats {
  /** Time with the game open (live ticks; offline time excluded). */
  timePlayedMs: number;
  /** Clicks on the workbench. */
  clicks: number;
  /** Pieces made per kind (bench and workshops, offline included). */
  made: Record<PieceId, number>;
  /** Attacks started (by hand, from the queue or by a coach). */
  attacks: number;
  goldEarned: number;
  bossesWon: number;
  bossesLost: number;
  checksBlocked: number;
  checksMissed: number;
  /** Boss fights won without a missed CHECK!. */
  flawlessWins: number;
  brilliancySolved: number;
  brilliancyFailed: number;
  goldenKnights: number;
  /** Workshops bought, by hand and by the foreman. */
  workshopsBought: number;
  /** Brilliant checkmate attacks (Immortals included) and Immortal ones. */
  brilliants: number;
  immortals: number;
  /** Perfect Cuts at the bench (clicks that made extra pieces). */
  perfectCuts: number;
  /** Times the Tempo meter reached 100 %. */
  tempoFull: number;
}

export type ToastKind = "achievement" | "unlock" | "incident" | "boss" | "tip";

/**
 * One-time explanations (`hints.ts`): the coach's Opening Tree hint and the tips shown as toasts
 * when Trophies, Tempo, a Brilliant checkmate, the Apprentice and hold-to-carve first happen.
 */
export type HintId = "tree" | "trophies" | "tempo" | "brilliant" | "apprentice" | "hold";

/** Notification for the UI; `dismissToast` removes it. Not persisted. */
export interface Toast {
  id: number;
  kind: ToastKind;
  /** Achievement id, boss id, incident kind or unlock key. */
  refId: string;
  text: string;
  detail?: string;
}

export type Ceremony =
  | { id: number; kind: "leagueUp"; league: number }
  | { id: number; kind: "milestone"; value: number }
  | { id: number; kind: "million" };

/** The first-minutes coach (SPEC §13.4), one line at a time. */
export type TutorialStep = "carve" | "carveMore" | "attack" | "checkmate" | "buyCarver" | "tenMates" | "done";

export interface TutorialState {
  /** Index into TUTORIAL_STEPS. */
  step: number;
  /** Skipped by the player (no more bubbles until a restart). */
  skipped: boolean;
}

/**
 * One-shot event for the screen (a stamp, a spark): delivered like `mateKey`, by a rising `id`.
 * The UI remembers the last id it showed and plays every newer one; the list keeps the last
 * `MAX_FLASHES`. Not persisted (the id counter is).
 */
export type Flash =
  /** An attack on `board` ended Brilliant (or Immortal): `mates` scored, `gold` paid. */
  | { id: number; kind: "brilliant" | "immortal"; board: number; mates: number; gold: number }
  /** A click at the bench made `pieces` pieces of `piece` instead of `base` (a Perfect Cut). */
  | { id: number; kind: "perfectCut"; piece: PieceId; pieces: number; base: number }
  /** Castling blocked a CHECK! of the boss for the player. */
  | { id: number; kind: "castled" };

export type FlashKind = Flash["kind"];

/** The Tempo meter (SPEC §14.4): 0..1, fed by hand actions, cools after a pause. */
export interface TempoState {
  value: number;
  /** Game clock of the last hand action. */
  lastHandAt: number;
}

export interface SeasonRecord {
  season: number;
  /** Time played in that season until checkmate 1,000,000. */
  timeMs: number;
}

export interface SeasonState {
  /** 1 for the first season. */
  number: number;
  /** `stats.timePlayedMs` when this season started. */
  startedAtMs: number;
  /** One entry per finished season (reached the million), oldest first. */
  records: SeasonRecord[];
}

/** What the offline replay did; shown by the "while you were away" modal. Not persisted. */
export interface OfflineReport {
  /** Real time since `lastSeen`. */
  elapsedMs: number;
  /** Factory time replayed: min(elapsed, cap) × efficiency. */
  creditedMs: number;
  efficiency: number;
  /** Elapsed time was longer than the cap. */
  capped: boolean;
  mates: number;
  gold: number;
  made: Record<PieceId, number>;
  /** The checkmate counter reached the gate (the boards stopped there). */
  stoppedAtGate: boolean;
  /** Boards whose coach played on while away (0: the boards waited for the player). */
  coachedBoards: number;
  /** Workshops working while away (0: nothing was made). */
  workshops: number;
  /** A boss fight was open when the game closed: called off (boss name), else null. */
  fightCalledOff: string | null;
}

export interface FactoryState {
  version: 3;
  gold: number;
  stock: Record<PieceId, number>;
  bench: { piece: PieceId; strokes: number };
  workshops: Record<PieceId, number>;
  /** Total checkmates (the counter to 1,000,000). */
  mates: number;
  /** Bosses beaten, 0..7; 8 after the Champion (Hall of Fame, no gates). */
  league: number;
  boards: BoardState[];
  /**
   * Level of every node of the Opening Tree (SPEC §14.3); the root `king` is always 1. The name
   * is the one of version 3.0 (its twelve upgrade ids are tree nodes), so old saves keep it.
   * Replace the object when a level changes (effect totals are cached per object).
   */
  upgrades: Record<NodeId, number>;
  /** Trophies to spend on Mastery nodes. */
  trophies: number;
  tempo: TempoState;
  season: SeasonState;
  /** The three-panel intro has been shown (or skipped) for this game. */
  introDone: boolean;
  /** One-time hints already shown in this game (kept by a new season). */
  hints: HintId[];
  /** One-shot screen events (Brilliant, Immortal, Perfect Cut, Castling); not persisted. */
  flashes: Flash[];
  nextFlashId: number;
  foreman: boolean;
  boss: BossState;
  incidents: IncidentState;
  stats: Stats;
  achievements: AchievementId[];
  toasts: Toast[];
  nextToastId: number;
  ceremonies: Ceremony[];
  nextCeremonyId: number;
  tutorial: TutorialState;
  settings: Settings;
  /** Time played when checkmate 1,000,000 was made; null before. */
  wonAtMs: number | null;
  /** Game clock of the last tick / offline replay. */
  lastSeen: number;
  /** State of the seeded RNG (uint32). */
  rng: number;
  offline: OfflineReport | null;
}

export type BuyAmount = 1 | 10 | "max";

export type SetSettingAction = {
  [K in keyof Settings]: { type: "setSetting"; key: K; value: Settings[K] };
}[keyof Settings];

export type FactoryAction =
  /** Advance the game clock to `now` (live play; long gaps are capped, use `offline`). */
  | { type: "tick"; now: number }
  /** Choose what the workbench carves (unlocked pieces only); partial strokes are dropped. */
  | { type: "selectBench"; piece: PieceId }
  /** One click on the workbench. */
  | { type: "carve"; now: number }
  | { type: "buyWorkshop"; piece: PieceId; amount: BuyAmount }
  | { type: "buyBoard" }
  /** Start an attack on an idle board, or queue one on a busy board (board index from 0). */
  | { type: "attack"; board: number; now: number }
  /** Buys one level (or as many as the money pays) of a tree node. */
  | { type: "buyNode"; id: NodeId; amount: 1 | "max" }
  /** Version 3.0 name of `buyNode` with amount 1 (any node id works). */
  | { type: "buyUpgrade"; id: UpgradeId | NodeId }
  | { type: "hireCoach"; board: number }
  | { type: "setCoachBenched"; board: number; benched: boolean }
  | { type: "setForeman"; on: boolean }
  | { type: "bossStart"; now: number }
  | { type: "bossStrike"; now: number }
  | { type: "bossBlock"; now: number }
  | { type: "bossLeave"; now: number }
  /** The Champion's final mate in one: right (checkmate 1,000,000) or wrong (heals two hits). */
  | { type: "finalMove"; correct: boolean; now: number }
  | { type: "goldenKnightCatch"; now: number }
  | { type: "brilliancyOpen"; now: number }
  | { type: "brilliancyResult"; solved: boolean; now: number }
  /** One click on the frozen workshop. */
  | { type: "breakFreeze"; now: number }
  /** Replays the time since `lastSeen` (after loading) and fills `state.offline`. */
  | { type: "offline"; now: number }
  | { type: "dismissOffline" }
  | { type: "dismissToast"; id: number }
  /** The first ceremony in the queue has been shown. */
  | { type: "ceremonyDone" }
  | { type: "tutorialSkip" }
  | { type: "tutorialRestart" }
  /** The three-panel intro was shown or skipped. */
  | { type: "introDone" }
  /** A one-time hint was shown (the coach's tree hint: dismissed, or the tree was opened). */
  | { type: "hintSeen"; id: HintId }
  /** Hall of Fame only: a new season (SPEC §14.5). */
  | { type: "startSeason"; now: number }
  | SetSettingAction
  /** New game (keeps the settings). */
  | { type: "reset"; now: number };
