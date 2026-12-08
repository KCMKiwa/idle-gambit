// Types of version 4, the Board (SPEC §15). Pure data: every time is a timestamp in ms of the game
// clock (the `now` the UI passes in), every random draw comes from `state.rng`.
import type { RivalId, Settings } from "../game/types";
import type { NodeId } from "./tree";

export type { Settings };

/** The five white army kinds (and the five black kinds besides the king), in unlock order. */
export type PieceId = "pawn" | "knight" | "bishop" | "rook" | "queen";

/** A black piece's kind: an army kind or the king. */
export type BlackKind = PieceId | "king";

/** Boss ids are the character ids of `src/components/art/characters.ts` (the art is reused). */
export type BossId = RivalId;

export type AchievementId =
  | "captures-1000"
  | "mates-100"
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
  | "full-army"
  | "checks-blocked-25"
  | "flawless-boss"
  | "first-brilliancy"
  | "brilliancies-10"
  | "golden-knight"
  | "mates-1000"
  | "mates-100000"
  | "one-million"
  | "nodes-10"
  | "nodes-100"
  | "tempo-full"
  | "sweep-10"
  | "first-brilliant"
  | "brilliants-100"
  | "first-immortal"
  | "first-mastery"
  | "season-2"
  | "title-defended";

export type { NodeId };

// ----- the board -------------------------------------------------------------------------------

/** A black piece of the current position. `id` is stable for the whole game (unique per state). */
export interface BlackPiece {
  id: number;
  kind: BlackKind;
  /** 0..63, a1 = 0, h8 = 63. */
  square: number;
  /** Guard points left (0 < hp ≤ maxHp while on the board). */
  hp: number;
  maxHp: number;
  /** Ten times the gold when captured (Knight branch). */
  golden: boolean;
}

/** A white army piece. `id` is stable; `home` is its square on rank 1 or 2. */
export interface WhitePiece {
  id: number;
  kind: PieceId;
  square: number;
  home: number;
  /** Game clock of its next action (strike or move). */
  nextMoveAt: number;
  /** A pawn that reached the last rank with the Promotion node plays as a queen until the game ends. */
  promoted: boolean;
}

export type GamePhase = "play" | "won";

/** One game on the big board: one black position, then the rematch pause. */
export interface GameState {
  /** Games started in this season (1 = the first). */
  gameNo: number;
  phase: GamePhase;
  startedAt: number;
  black: BlackPiece[];
  /** Phase "won": the next game starts at `rematchAt`; `rematchMs` is the whole pause. */
  rematchAt: number;
  rematchMs: number;
  /** When the game was won (or a boss fight ended); 0 while it runs. */
  endedAt: number;
  /** Next Ghost Hand hit (0 = none planned). */
  ghostAt: number;
}

/** A coach's small board (SPEC §15.5): `progress` 0..1 to the next win, `wins` so far. */
export interface CoachBoard {
  progress: number;
  wins: number;
}

// ----- boss fights ------------------------------------------------------------------------------

/** What the boss is saying (ids of `BOSS_LINES` in the screen's `drama/lines.ts`). */
export type BossMoment = "start" | "check" | "hit" | "nearly" | "missed" | "blocked" | "victory" | "defeat";

/** An open CHECK!: the piece `pieceId` gives check until `deadline`. */
export interface BossCheck {
  pieceId: number;
  startedAt: number;
  deadline: number;
}

export interface BossFight {
  /** League of the boss (0 = Pete … 7 = the Champion). */
  league: number;
  startedAt: number;
  /** The chess clock: full length and when the flag falls. */
  totalMs: number;
  endsAt: number;
  /** Times of the CHECK!s still to come, ascending. */
  checks: number[];
  checksTotal: number;
  check: BossCheck | null;
  /** CHECK!s parried by a hit, parried by Castling, missed. */
  parried: number;
  castled: number;
  missed: number;
  /** CHECK!s Castling still parries for the player. */
  castles: number;
  /** Length of a CHECK! ring and the clock a miss burns, in this fight. */
  checkMs: number;
  missBurnMs: number;
  /** The Champion: armies still to come after this one. */
  wavesLeft: number;
  /** Professor Zugzwang: share of max guard points every black piece wins back per second. */
  regenPerS: number;
  /** The boss's current line and when it started (`momentN` counts the changes). */
  moment: BossMoment;
  momentAt: number;
  momentN: number;
}

/** The last fight's end, shown on the board until the next game starts. */
export interface BossResult {
  league: number;
  won: boolean;
  at: number;
  /** Clock left at the end (0 when the flag fell). */
  clockLeftMs: number;
  totalMs: number;
}

export interface BossState {
  fight: BossFight | null;
  /** A lost fight blocks a new challenge until this time. */
  cooldownUntil: number;
  result: BossResult | null;
  /** Lost tries against the current boss since the last win (each wears him down, rules `bossWearOf`). */
  losses: number;
}

// ----- incidents --------------------------------------------------------------------------------

export type Incident =
  /** The Golden Knight hops in L-moves; a hit on its square starts Blitz. */
  | { kind: "goldenKnight"; square: number; startedAt: number; endsAt: number; nextHopAt: number }
  /** A black queen hangs with one guard point; a hit on its square takes the jackpot. */
  | { kind: "blunder"; square: number; startedAt: number; endsAt: number }
  /**
   * A "!!" marker ("offered") until `endsAt`; opened, the mate-in-one puzzle runs ("open") until
   * `endsAt`. `puzzleSeed` seeds the puzzle.
   */
  | { kind: "brilliancy"; square: number; phase: "offered" | "open"; startedAt: number; endsAt: number; puzzleSeed: number };

export type IncidentKind = Incident["kind"];

export interface IncidentState {
  /** When the next incident appears (live play only, from league 2 on, never in a fight). */
  nextAt: number;
  active: Incident | null;
  /** End of Blitz (gold ×5, the army twice as fast), 0 = none. */
  blitzUntil: number;
}

// ----- statistics, toasts, ceremonies ----------------------------------------------------------

export interface Stats {
  /** Time with the game open (live ticks; offline time excluded). */
  timePlayedMs: number;
  /** Hand hits that landed on a piece (a click on a guarded king does not count). */
  hits: number;
  handCaptures: number;
  armyCaptures: number;
  /** Games won on the big board (boss fights excluded) and on the coach boards. */
  games: number;
  coachGames: number;
  /** Damage dealt by the hand (tricks included), the army and the Ghost Hand. */
  handDamage: number;
  armyDamage: number;
  ghostDamage: number;
  goldEarned: number;
  bossesWon: number;
  bossesLost: number;
  /** CHECK!s parried (by a hit or by Castling) and missed. */
  checksBlocked: number;
  checksMissed: number;
  /** Boss fights won without a missed CHECK! / with half the clock or more left. */
  flawlessWins: number;
  fastWins: number;
  brilliancySolved: number;
  brilliancyFailed: number;
  goldenKnights: number;
  blunders: number;
  /** Brilliant hand hits and Immortal checkmates. */
  brilliants: number;
  immortals: number;
  /** Times the Tempo meter reached 100 %. */
  tempoFull: number;
  /** Most hand captures within one second. */
  bestSweep: number;
}

export type ToastKind = "achievement" | "unlock" | "incident" | "boss" | "tip";

/** One-time explanations (`hints.ts`): the coach's tree hint and tips shown as toasts. */
export type HintId = "tree" | "trophies" | "tempo" | "brilliant" | "ghost" | "hold";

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

/** The three-step tutorial (SPEC §15.9). */
export type TutorialStep = "hit" | "mate" | "buy" | "done";

export interface TutorialState {
  /** Index into TUTORIAL_STEPS. */
  step: number;
  /** Skipped by the player (no more bubbles until a restart). */
  skipped: boolean;
}

/** Who dealt a blow: the player's hand, the white army, the Ghost Hand, or a coach. */
export type Actor = "hand" | "army" | "ghost";

/** A trick that carried a hand hit to another piece (Knight and Pawn branches). */
export type Trick = "fork" | "skewer" | "reach" | "discovered";

/**
 * One-shot event for the screen (a pop, a bump, a stamp): delivered by a rising `id`. The UI
 * remembers the last id it showed and plays every newer one (`flashesSince`); the list keeps the
 * newest `MAX_FLASHES`. Not persisted (the id counter is).
 */
export type Flash =
  /** A hand (or Ghost Hand) hit on `square`. `blocked`: the king was guarded, nothing happened. */
  | { id: number; kind: "hit"; square: number; damage: number; brilliant: boolean; blocked: boolean; by: "hand" | "ghost"; trick: Trick | null; twice: boolean }
  /** A white piece struck from `from` at `to` (it moved there when `captured`). */
  | { id: number; kind: "strike"; whiteId: number; from: number; to: number; damage: number; captured: boolean }
  /** A white piece made a quiet move (or a stuck pawn went back to the second rank, or promoted). */
  | { id: number; kind: "move"; whiteId: number; from: number; to: number; promoted: boolean }
  | { id: number; kind: "capture"; square: number; piece: BlackKind; gold: number; golden: boolean; brilliant: boolean; by: Actor }
  | { id: number; kind: "checkmate"; mates: number; gold: number; immortal: boolean; by: Actor; boss: boolean }
  /** CHECK! announced by the piece on `square` (`ms` until the ring closes). */
  | { id: number; kind: "check"; pieceId: number; square: number; ms: number }
  | { id: number; kind: "parried"; pieceId: number; square: number; byHand: boolean }
  /** The ring closed: the clock lost `burnedMs`. */
  | { id: number; kind: "missed"; pieceId: number; square: number; burnedMs: number }
  | { id: number; kind: "castled" }
  /** The Champion's second army comes in. */
  | { id: number; kind: "wave" }
  | { id: number; kind: "goldenKnight"; square: number; blitzMs: number }
  | { id: number; kind: "blunder"; square: number; gold: number }
  | { id: number; kind: "flag" }
  /** A new game began (the position slides in). */
  | { id: number; kind: "newGame"; gameNo: number; boss: boolean };

export type FlashKind = Flash["kind"];

/** The Tempo meter (SPEC §14.4): 0..1, fed by hand hits and captures, cools after a pause. */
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
  /** Time credited: min(elapsed, cap) × efficiency. */
  creditedMs: number;
  efficiency: number;
  /** Elapsed time was longer than the cap. */
  capped: boolean;
  mates: number;
  gold: number;
  /** Games won by the army and the coaches while away. */
  games: number;
  /** The checkmate counter reached the gate. */
  stoppedAtGate: boolean;
  /** Army damage per second while away (0: nothing played on its own). */
  armyDps: number;
  coaches: number;
  /** A boss fight was open when the game closed: called off (boss name), else null. */
  fightCalledOff: string | null;
}

/** Measured income (for "gold per second" and the Blunder jackpot): an average over ~10 s. */
export interface IncomeState {
  rate: number;
  /** `stats.goldEarned` at the last tick. */
  mark: number;
}

export interface FactoryState {
  version: 4;
  gold: number;
  /** Total checkmates (the counter to 1,000,000). */
  mates: number;
  /** Bosses beaten, 0..7; 8 after the Champion (Hall of Fame, no gates). */
  league: number;
  /**
   * Level of every node of the Opening Tree; the root `king` is always 1. Replace the object when
   * a level changes (effect totals are cached per object).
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
  /** The game on the big board (a boss fight is played on it too). */
  game: GameState;
  /** The white army: one piece per level of the recruit nodes. */
  army: WhitePiece[];
  /** Next id for a black or white piece. */
  nextPieceId: number;
  /** One board per coach (Rook branch). */
  coaches: CoachBoard[];
  /** One-shot screen events; not persisted. */
  flashes: Flash[];
  nextFlashId: number;
  boss: BossState;
  incidents: IncidentState;
  stats: Stats;
  /** Times of the hand captures in the last second (for sweeps). */
  recentCaptures: number[];
  income: IncomeState;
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

export type SetSettingAction = {
  [K in keyof Settings]: { type: "setSetting"; key: K; value: Settings[K] };
}[keyof Settings];

export type FactoryAction =
  /** Advance the game clock to `now` (live play; gaps over MAX_TICK_MS are capped, use `offline`). */
  | { type: "tick"; now: number }
  /**
   * A hand hit on `square` (0..63): damages the black piece there, catches the Golden Knight,
   * takes the Blunder queen, opens an offered Brilliancy, parries a CHECK! on the checking piece.
   * The lib does not rate-limit hits.
   */
  | { type: "hit"; square: number; now: number }
  /** The keyboard parry (Space): a hit on the piece that gives CHECK!. */
  | { type: "parry"; now: number }
  /** Starts the boss fight (at the gate, cooldown over). */
  | { type: "challengeBoss"; now: number }
  /** Buys one level (or as many as the money pays) of a tree node. */
  | { type: "buyNode"; id: NodeId; amount: 1 | "max" }
  | { type: "brilliancyOpen"; now: number }
  | { type: "brilliancyResult"; solved: boolean; now: number }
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
