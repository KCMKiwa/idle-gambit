// Balance numbers and tables of version 4, the Board (SPEC §15). The league table (gates, bosses,
// unlock order) and the piece values are fixed by the spec; the rest was tuned by the economy task
// (35) with `simulate.ts` against the targets of SPEC §15.11 (its "Measured" table).
import type { BlackKind, BossId, PieceId, TutorialStep } from "./types";

export const SAVE_VERSION = 4;
/** Same slot as versions 2 and 3 (the desktop shell keeps one save file). */
export const SAVE_KEY = "idle-gambit-save";
/** Unreadable saves are kept here (browser). */
export const SAVE_BACKUP_KEY = "idle-gambit-save-backup";
/** A version 1 or 2 save, kept when version 3 started a new game (browser). */
export const SAVE_V2_BACKUP_KEY = "idle-gambit-save-v2";
/** A version 3 save, kept when version 4 starts a new game (browser). */
export const SAVE_V3_BACKUP_KEY = "idle-gambit-save-v3";
/** The title screen's one-time line when an older save was kept as a backup. */
export const OLD_SAVE_NOTICE = "Version 4 is a new game. Your old save is kept as a backup.";
/** Upper bound for any stored amount (gold, counters). */
export const MAX_VALUE = 1e300;

// ---------------------------------------------------------------------------------------------
// Pieces

/** The army kinds in unlock order. */
export const PIECES: readonly PieceId[] = ["pawn", "knight", "bishop", "rook", "queen"];
export const BLACK_KINDS: readonly BlackKind[] = ["pawn", "knight", "bishop", "rook", "queen", "king"];

/** Real piece values; the king counts as 2 (SPEC §15.3). */
export const PIECE_VALUE: Readonly<Record<BlackKind, number>> = { pawn: 1, knight: 3, bishop: 3, rook: 5, queen: 9, king: 2 };

export const PIECE_NAME: Readonly<Record<BlackKind, string>> = {
  pawn: "Pawn",
  knight: "Knight",
  bishop: "Bishop",
  rook: "Rook",
  queen: "Queen",
  king: "King",
};

export const PIECE_PLURAL: Readonly<Record<BlackKind, string>> = {
  pawn: "pawns",
  knight: "knights",
  bishop: "bishops",
  rook: "rooks",
  queen: "queens",
  king: "kings",
};

/** One letter per kind (the placeholder board, logs). */
export const PIECE_LETTER: Readonly<Record<BlackKind, string>> = { pawn: "P", knight: "N", bishop: "B", rook: "R", queen: "Q", king: "K" };

/** League from which a kind can be recruited (knights after Pete, …, the queen after Rosa). */
export const PIECE_UNLOCK_LEAGUE: Readonly<Record<PieceId, number>> = { pawn: 0, knight: 1, bishop: 2, rook: 3, queen: 4 };

/** The real set: at most this many of each kind in the army (the recruit nodes' levels). */
export const ARMY_MAX: Readonly<Record<PieceId, number>> = { pawn: 8, knight: 2, bishop: 2, rook: 2, queen: 1 };

/** Home squares per kind, in recruiting order (pawns from the centre out). */
export const HOME_SQUARES: Readonly<Record<PieceId, readonly number[]>> = {
  pawn: [12, 11, 13, 10, 14, 9, 15, 8],
  knight: [6, 1],
  bishop: [5, 2],
  rook: [7, 0],
  queen: [3],
};

/** Time between two actions of a white piece without nodes (ms, SPEC §15.4). */
export const MOVE_MS: Readonly<Record<PieceId, number>> = { pawn: 2_000, knight: 1_600, bishop: 1_600, rook: 1_800, queen: 1_400 };
/** No white piece acts more often than this (before Blitz). */
export const MIN_MOVE_MS = 250;
/**
 * A quiet move (an approach, SPEC §15.4 steps 2 and 3) takes this share of the piece's move time,
 * never under QUIET_MOVE_MIN_MS (before Blitz); a strike takes the whole move time.
 */
export const QUIET_MOVE_SHARE = 0.3;
export const QUIET_MOVE_MIN_MS = 150;
/**
 * The army strikes this much harder against a boss (the hand does not): a boss fight is where the
 * army earns its keep, so a player who mostly watches can still beat the boss.
 */
export const ARMY_BOSS_POWER = 4;
/** Quiet moves the army needs at the start of a game to reach the black pieces (the rate estimates). */
export const APPROACH_MOVES = 2;
/** Army strike power per point of piece value before nodes, per league 0..7. */
export const ARMY_POWER_SCALE: readonly number[] = [15, 43.7, 32.7, 4.9, 4.93, 4.0, 3.04, 3.32];

// ---------------------------------------------------------------------------------------------
// Leagues and bosses (the fixed ladder of SPEC §13.3)

export interface LeagueDef {
  index: number;
  name: string;
  /** First checkmate of the league (the previous gate). */
  start: number;
  /** The gate: the counter stops here until the boss is beaten. */
  gate: number;
  boss: BossId;
  /** What beating the boss unlocks, comma-separated (the LEAGUE UP ceremony, the ladder). */
  unlocks: string;
  /** The boss card's one line: "Beat Pete: knights join your army". */
  unlockLine: string;
}

export const LEAGUES: readonly LeagueDef[] = [
  { index: 0, name: "Park Bench", start: 0, gate: 10, boss: "pete", unlocks: "Knights", unlockLine: "knights join your army" },
  {
    index: 1,
    name: "Chess Café",
    start: 10,
    gate: 100,
    boss: "knightley",
    unlocks: "Bishops, Simul, Brilliant moves, incidents",
    unlockLine: "bishops, Simul and Brilliant moves",
  },
  {
    index: 2,
    name: "Local Club",
    start: 100,
    gate: 1_000,
    boss: "bianca",
    unlocks: "Rooks, coaches, Immortal checkmates",
    unlockLine: "rooks and your first coaches",
  },
  { index: 3, name: "City League", start: 1_000, gate: 5_000, boss: "rosa", unlocks: "The queen", unlockLine: "the queen joins your army" },
  { index: 4, name: "National Open", start: 5_000, gate: 25_000, boss: "queenie", unlocks: "The Head Coach", unlockLine: "the Head Coach" },
  { index: 5, name: "Grand Prix", start: 25_000, gate: 100_000, boss: "castellan", unlocks: "The Candidates", unlockLine: "a seat at the Candidates" },
  {
    index: 6,
    name: "Candidates",
    start: 100_000,
    gate: 400_000,
    boss: "zug",
    unlocks: "The World Championship",
    unlockLine: "the World Championship",
  },
  {
    index: 7,
    name: "World Championship",
    start: 400_000,
    gate: 1_000_000,
    boss: "champion",
    unlocks: "The end",
    unlockLine: "checkmate number one million",
  },
];

/** League index after the Champion: the Hall of Fame (no gates, numbers of league 7). */
export const HALL_OF_FAME = 8;
export const HALL_OF_FAME_NAME = "Hall of Fame";
export const FINAL_LEAGUE = 7;
export const MILLION = 1_000_000;

export const BOSS_NAME: Readonly<Record<BossId, string>> = {
  pete: "Pete the Pawn-Pusher",
  knightley: "Sir Knightley",
  bianca: "Bianca Bishop",
  rosa: "Rookmaster Rosa",
  queenie: "Queenie Gambit",
  castellan: "The Castellan",
  zug: "Professor Zugzwang",
  champion: "The Champion",
};

/** Short name for buttons ("CHALLENGE PETE"). */
export const BOSS_SHORT_NAME: Readonly<Record<BossId, string>> = {
  pete: "Pete",
  knightley: "Sir Knightley",
  bianca: "Bianca",
  rosa: "Rosa",
  queenie: "Queenie",
  castellan: "The Castellan",
  zug: "Professor Zugzwang",
  champion: "The Champion",
};

// ---------------------------------------------------------------------------------------------
// Positions (SPEC §15.3): what black fields per league, from the league's first game to its gate

export type ArmyCounts = Readonly<Record<PieceId, number>>;

const army = (pawn: number, knight = 0, bishop = 0, rook = 0, queen = 0): ArmyCounts => ({ pawn, knight, bishop, rook, queen });

/**
 * Black's army besides the king at the start of a league and at its gate: the board fills up
 * (three pawns in the first game, eight by the Park Bench's last games, nine or more pieces from
 * the Chess Café, the full set from the City League). Difficulty comes from guard points.
 */
export const LEAGUE_ARMY: readonly { from: ArmyCounts; to: ArmyCounts }[] = [
  { from: army(3), to: army(8) },
  { from: army(8, 1), to: army(8, 2) },
  { from: army(8, 2, 1), to: army(8, 2, 2, 1) },
  { from: army(8, 2, 2, 2, 1), to: army(8, 2, 2, 2, 1) },
  { from: army(8, 2, 2, 2, 1), to: army(8, 2, 2, 2, 1) },
  { from: army(8, 2, 2, 2, 1), to: army(8, 2, 2, 2, 1) },
  { from: army(8, 2, 2, 2, 1), to: army(8, 2, 2, 2, 1) },
  { from: army(8, 2, 2, 2, 1), to: army(8, 2, 2, 2, 1) },
];

/** Guard points per point of piece value at a league's first game, per league 0..7. */
export const HP_SCALE: readonly number[] = [1, 2.8, 11.1, 36.2, 80.9, 379, 1580, 9000];
/** Guard points grow by this factor from a league's first game to its gate (and its boss). */
export const HP_GROWTH: readonly number[] = [18, 2.12, 2.07, 1.41, 2.99, 2.66, 3.41, 6.1];

/** Gold per point of piece value captured, per league 0..7. */
export const CAPTURE_GOLD: readonly number[] = [1, 3, 6, 15, 35, 70, 105, 160];

/** Gold per checkmate per league 0..7 (SPEC §14.7); the Hall of Fame pays league 7's. */
export const PRIZE: readonly number[] = [2, 5, 15, 40, 100, 200, 300, 450];

/** Pawns of a formation may stand up to this many ranks in front of rank 7 (never below rank 4). */
export const PAWN_ADVANCE_MAX = 2;

// ---------------------------------------------------------------------------------------------
// The game rhythm

/** The pause between a checkmate and the next game without nodes (ms), and its floor. */
export const REMATCH_MS = 900;
export const MIN_REMATCH_MS = 250;
/** A won or lost boss fight stays on the board this long before the next game. */
export const BOSS_RESULT_MS = 1_800;

// ---------------------------------------------------------------------------------------------
// Boss fights (SPEC §15.6)

export interface BossDef {
  /** The chess clock (ms). */
  clockMs: number;
  /** Guard points of his army × this. */
  factor: number;
  /** CHECK!s per fight (min, max). */
  checks: readonly [number, number];
  /** His army: [kind, square] (square names like "e8"). */
  layout: readonly (readonly [BlackKind, string])[];
  /** The Champion's second army (the king stays). */
  wave?: readonly (readonly [BlackKind, string])[];
  /** Professor Zugzwang: share of max guard points won back per second. */
  regenPerS?: number;
}

const rank7Pawns = (): [BlackKind, string][] => "abcdefgh".split("").map((f) => ["pawn", `${f}7`] as [BlackKind, string]);
const backRank = (): [BlackKind, string][] => [
  ["rook", "a8"],
  ["knight", "b8"],
  ["bishop", "c8"],
  ["queen", "d8"],
  ["bishop", "f8"],
  ["knight", "g8"],
  ["rook", "h8"],
];

/** Per league 0..7. */
export const BOSSES: readonly BossDef[] = [
  // Pete: a wall of pawns.
  {
    clockMs: 90_000,
    factor: 14.2,
    checks: [2, 2],
    layout: [["king", "e8"], ...rank7Pawns(), ["pawn", "c6"], ["pawn", "d6"], ["pawn", "e6"], ["pawn", "f6"]],
  },
  // Sir Knightley: knights.
  {
    clockMs: 50_000,
    factor: 400,
    checks: [2, 3],
    layout: [["king", "e8"], ...rank7Pawns(), ["knight", "b8"], ["knight", "g8"], ["knight", "c6"], ["knight", "f6"]],
  },
  // Bianca: bishops.
  {
    clockMs: 55_000,
    factor: 250,
    checks: [2, 3],
    layout: [["king", "e8"], ...rank7Pawns(), ["bishop", "c8"], ["bishop", "f8"], ["bishop", "b6"], ["bishop", "g6"], ["knight", "d6"], ["knight", "e6"]],
  },
  // Rookmaster Rosa: rooks.
  {
    clockMs: 60_000,
    factor: 88.8,
    checks: [3, 3],
    layout: [["king", "e8"], ...rank7Pawns(), ["rook", "a8"], ["rook", "h8"], ["rook", "d8"], ["rook", "f8"], ["bishop", "c8"], ["knight", "g8"]],
  },
  // Queenie Gambit: queens.
  {
    clockMs: 60_000,
    factor: 165,
    checks: [3, 4],
    layout: [["king", "e8"], ...rank7Pawns(), ["queen", "d8"], ["queen", "c8"], ["queen", "f8"], ["rook", "a8"], ["rook", "h8"]],
  },
  // The Castellan: a king behind a pawn wall and rooks.
  {
    clockMs: 65_000,
    factor: 500,
    checks: [3, 4],
    layout: [
      ["king", "g8"],
      ...rank7Pawns(),
      ["pawn", "c6"],
      ["pawn", "d6"],
      ["pawn", "e6"],
      ["pawn", "f6"],
      ["rook", "a8"],
      ["rook", "b8"],
      ["rook", "f8"],
      ["rook", "h8"],
      ["queen", "d8"],
    ],
  },
  // Professor Zugzwang: the full army, winning guard points back.
  { clockMs: 70_000, factor: 1000, checks: [3, 4], layout: [["king", "e8"], ...backRank(), ...rank7Pawns()], regenPerS: 0.01 },
  // The Champion: the full army in two waves.
  {
    clockMs: 75_000,
    factor: 1400,
    checks: [4, 4],
    layout: [["king", "e8"], ...backRank(), ...rank7Pawns()],
    wave: [...backRank(), ...rank7Pawns()],
  },
];

/** A CHECK! ring closes after this long (King nodes lengthen it). */
export const CHECK_MS = 2_500;
/** A missed CHECK! burns this much of the clock (King nodes lower it, never under one second). */
export const MISS_BURN_MS = 5_000;
/** CHECK!s fall between these fractions of the clock. */
export const CHECK_WINDOW: readonly [number, number] = [0.15, 0.8];
/** After a lost fight CHALLENGE is back after this long. */
export const BOSS_COOLDOWN_MS = 5_000;
/**
 * Every lost try wears the boss down: the next fight starts with this share fewer guard points,
 * down to BOSS_WEAR_MIN of the full amount (a win resets it). A player who mostly watches gets
 * through in a handful of tries instead of dozens; the first try is untouched.
 */
export const BOSS_WEAR_PER_LOSS = 0.1;
export const BOSS_WEAR_MIN = 0.25;
/** The boss's line moments last this long before he goes back to his idle line. */
export const BOSS_MOMENT_MS = 2_500;

// ---------------------------------------------------------------------------------------------
// Simul, coaches, money

/** League from which Simul nodes can be bought (after Sir Knightley). */
export const SIMUL_LEAGUE = 2;
/** League from which coaches can be hired (after Bianca), and how many at most. */
export const COACH_LEAGUE = 3;
export const MAX_COACHES = 7;
/** A coach board never wins more than once per this many ms. */
export const COACH_MIN_GAME_MS = 1_000;

/** League from which a hand hit can be Brilliant, and from which a checkmate can be Immortal. */
export const BRILLIANT_LEAGUE = 2;
export const IMMORTAL_LEAGUE = 3;
/** An Immortal checkmate counts and pays this many times. */
export const IMMORTAL_POWER = 15;

/** Every finished season adds this to the season multiplier (all gold). */
export const SEASON_BONUS = 1;
/** Trophies for every season finished (checkmate 1,000,000). */
export const SEASON_TROPHIES = 5;
/** The screen's one-shot events kept in the state. */
export const MAX_FLASHES = 32;
/** A capture counts for a sweep for this long. */
export const SWEEP_WINDOW_MS = 1_000;

// ---------------------------------------------------------------------------------------------
// Tempo (SPEC §14.4, §15.3)

/** Tempo cools only after this long without a hand hit. */
export const TEMPO_GRACE_MS = 3_000;
/** Then it loses this much per second (Bishop nodes slow it). */
export const TEMPO_COOL_PER_S = 0.1;
/** Gold multiplier of a full meter without nodes: ×(1 + this). */
export const TEMPO_BASE_BONUS = 0.5;
/** The full-meter multiplier never goes above this. */
export const TEMPO_MAX_MULT = 3;
/** At 100 % ("on fire") the Brilliant chance gets this much more. */
export const TEMPO_FIRE_BRILLIANT = 0.002;
/** What one hand action adds to the meter. */
export const TEMPO_GAIN = {
  hit: 0.006,
  capture: 0.012,
  parry: 0.15,
  goldenKnight: 0.3,
  blunder: 0.3,
  brilliancy: 0.5,
} as const;
export type TempoAction = keyof typeof TEMPO_GAIN;

// ---------------------------------------------------------------------------------------------
// Incidents (SPEC §15.7)

/** League from which incidents happen (after Sir Knightley). */
export const INCIDENT_LEAGUE = 2;
/** Time between incidents (seeded, uniform; Knight nodes shorten it). */
export const INCIDENT_GAP_MS: readonly [number, number] = [70_000, 130_000];
/** The first incident after a boss fight comes at least this late. */
export const INCIDENT_AFTER_FIGHT_MS = 20_000;
/** Relative weights of the incidents. */
export const INCIDENT_WEIGHTS = { goldenKnight: 4, blunder: 3, brilliancy: 3 } as const;
export const GOLDEN_KNIGHT_MS = 8_000;
export const GOLDEN_KNIGHT_HOP_MS = 700;
/** Blitz: gold × BLITZ_GOLD and the army BLITZ_SPEED times as fast, for BLITZ_MS (Knight nodes lengthen it). */
export const BLITZ_MS = 30_000;
export const BLITZ_GOLD = 5;
export const BLITZ_SPEED = 2;
export const BLUNDER_MS = 4_000;
/** Taking the Blunder queen pays this many seconds of income. */
export const BLUNDER_INCOME_S = 30;
export const BRILLIANCY_OFFER_MS = 20_000;
export const BRILLIANCY_PUZZLE_MS = 30_000;
/** A solved Brilliancy pays max(this × Simul, BRILLIANCY_RATE_S × the checkmate rate) checkmates. */
export const BRILLIANCY_MATES = 5;
export const BRILLIANCY_RATE_S = 30;

// ---------------------------------------------------------------------------------------------
// Time

/** A live tick credits at most this much time (a longer gap belongs to `offline`). */
export const MAX_TICK_MS = 60_000;
/** A tick processes at most this many board events; the rest of its time is credited by rate. */
export const MAX_TICK_EVENTS = 20_000;
/** Measured income: the average reaches about 63 % of a new level after this long. */
export const INCOME_TAU_MS = 10_000;
/** Offline efficiency without nodes (never above 1) and the time away that counts. */
export const BASE_OFFLINE_EFFICIENCY = 0.5;
export const OFFLINE_CAP_MS = 8 * 3_600_000;
/** Shorter absences produce no report (they are still credited). */
export const OFFLINE_REPORT_MIN_MS = 60_000;

// ---------------------------------------------------------------------------------------------
// Ceremonies, toasts, tutorial

/** Checkmate milestones with a short ceremony (the million has its own). */
export const MILESTONES: readonly number[] = [100, 1_000, 10_000, 100_000];
/** Toasts queued at most (the screen shows one at a time, `toastView`). */
export const MAX_TOASTS = 12;

export const TUTORIAL_STEPS: readonly TutorialStep[] = ["hit", "mate", "buy", "done"];

export function isPieceId(value: unknown): value is PieceId {
  return typeof value === "string" && (PIECES as readonly string[]).includes(value);
}

export function isBlackKind(value: unknown): value is BlackKind {
  return typeof value === "string" && (BLACK_KINDS as readonly string[]).includes(value);
}

/** "e8" → 60. Throws on a bad name (tables only). */
export function squareOf(name: string): number {
  const file = name.charCodeAt(0) - 97;
  const rank = Number(name.slice(1)) - 1;
  if (!(file >= 0 && file < 8 && rank >= 0 && rank < 8)) throw new Error(`bad square ${name}`);
  return rank * 8 + file;
}

/** 60 → "e8". */
export function squareName(square: number): string {
  return `${String.fromCharCode(97 + (square & 7))}${(square >> 3) + 1}`;
}
