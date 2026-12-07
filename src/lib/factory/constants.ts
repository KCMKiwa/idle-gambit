// Balance numbers and tables of the Checkmate Factory (SPEC §13.3). The league table (recipes,
// gates, bosses, unlock order) is fixed by the spec; everything marked "tuned" was set with the
// pacing simulation (`simulate.ts`) and is written back into SPEC §13.3.
import type { BossId, PieceId, Recipe, TutorialStep, UpgradeId } from "./types";

export const SAVE_VERSION = 3;
/** Same slot as version 2 (the desktop shell keeps one save file). */
export const SAVE_KEY = "idle-gambit-save";
/** Unreadable saves are kept here (browser). */
export const SAVE_BACKUP_KEY = "idle-gambit-save-backup";
/** A version 1 or 2 save, kept when version 3 starts a new game (browser). */
export const SAVE_V2_BACKUP_KEY = "idle-gambit-save-v2";
/** Upper bound for any stored amount (gold, stock, counters). */
export const MAX_VALUE = 1e300;

// ---------------------------------------------------------------------------------------------
// Pieces and workshops

export const PIECES: readonly PieceId[] = ["pawn", "knight", "bishop", "rook", "queen"];

/** Strokes per piece at the bench = the real piece value. */
export const PIECE_VALUE: Readonly<Record<PieceId, number>> = { pawn: 1, knight: 3, bishop: 3, rook: 5, queen: 9 };

export const PIECE_NAME: Readonly<Record<PieceId, string>> = {
  pawn: "Pawn",
  knight: "Knight",
  bishop: "Bishop",
  rook: "Rook",
  queen: "Queen",
};

export const PIECE_PLURAL: Readonly<Record<PieceId, string>> = {
  pawn: "pawns",
  knight: "knights",
  bishop: "bishops",
  rook: "rooks",
  queen: "queens",
};

/** League from which a piece is unlocked (knight after Pete, …, queen after Rosa). */
export const PIECE_UNLOCK_LEAGUE: Readonly<Record<PieceId, number>> = { pawn: 0, knight: 1, bishop: 2, rook: 3, queen: 4 };

export const WORKSHOP_NAME: Readonly<Record<PieceId, string>> = {
  pawn: "Pawn Carver",
  knight: "Knight Stable",
  bishop: "Bishop Chapel",
  rook: "Rook Masonry",
  queen: "Queen's Court",
};

/**
 * Price of the first workshop of each kind, in checkmates' worth of prize money of the league that
 * unlocks the piece (gold = this × PRIZE[unlock league]; tuned).
 */
export const WORKSHOP_BASE_MATES: Readonly<Record<PieceId, number>> = {
  pawn: 5,
  knight: 30,
  bishop: 300,
  rook: 640,
  queen: 400,
};

/** Pieces per second of one workshop before tools (tuned). */
export const WORKSHOP_BASE_RATE: Readonly<Record<PieceId, number>> = {
  pawn: 0.25,
  knight: 0.15,
  bishop: 0.15,
  rook: 0.12,
  queen: 0.1,
};

/**
 * The hall's fame per league 0..7 (the Hall of Fame keeps league 7's): every workshop produces
 * this much more. Together with Blitz it is the `globalMultiplier` of SPEC §13.3 (tuned).
 */
export const LEAGUE_FAME: readonly number[] = [1, 1, 1, 1, 1.3, 1.3, 2.2, 4.4];

/** Each workshop makes the next one of its kind this much dearer. */
export const WORKSHOP_COST_GROWTH = 1.15;

// ---------------------------------------------------------------------------------------------
// Leagues, recipes and bosses (the fixed table of SPEC §13.3)

function recipe(pawn: number, knight = 0, bishop = 0, rook = 0, queen = 0): Recipe {
  return { pawn, knight, bishop, rook, queen };
}

export interface LeagueDef {
  index: number;
  name: string;
  /** First checkmate of the league (the previous gate). */
  start: number;
  /** The gate: the counter stops here until the boss is beaten. */
  gate: number;
  recipe: Recipe;
  boss: BossId;
  /** What beating the boss unlocks, as shown in the ladder. */
  unlocks: string;
}

export const LEAGUES: readonly LeagueDef[] = [
  { index: 0, name: "Park Bench", start: 0, gate: 10, recipe: recipe(2), boss: "pete", unlocks: "Knight, board 2" },
  {
    index: 1,
    name: "Chess Café",
    start: 10,
    gate: 100,
    recipe: recipe(3, 1),
    boss: "knightley",
    unlocks: "Bishop, board 3, incidents",
  },
  {
    index: 2,
    name: "Local Club",
    start: 100,
    gate: 1_000,
    recipe: recipe(4, 1, 1),
    boss: "bianca",
    unlocks: "Rook, board 4, coaches",
  },
  { index: 3, name: "City League", start: 1_000, gate: 5_000, recipe: recipe(5, 1, 1, 1), boss: "rosa", unlocks: "Queen, board 5" },
  {
    index: 4,
    name: "National Open",
    start: 5_000,
    gate: 25_000,
    recipe: recipe(6, 2, 1, 1, 1),
    boss: "queenie",
    unlocks: "Board 6, foreman",
  },
  { index: 5, name: "Grand Prix", start: 25_000, gate: 100_000, recipe: recipe(7, 2, 2, 1, 1), boss: "castellan", unlocks: "Board 7" },
  {
    index: 6,
    name: "Candidates",
    start: 100_000,
    gate: 400_000,
    recipe: recipe(8, 2, 2, 2, 1),
    boss: "zug",
    unlocks: "Board 8",
  },
  {
    index: 7,
    name: "World Championship",
    start: 400_000,
    gate: 1_000_000,
    recipe: recipe(16, 4, 4, 4, 2),
    boss: "champion",
    unlocks: "The end",
  },
];

/** League index after the Champion: the Hall of Fame (no gates, recipe and prize of league 7). */
export const HALL_OF_FAME = 8;
export const HALL_OF_FAME_NAME = "Hall of Fame";
export const FINAL_LEAGUE = 7;
export const MILLION = 1_000_000;

/** Display names of the bosses in version 3 (the last one is "The Champion"). */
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

export interface BossDef {
  hits: number;
  fuseMs: number;
  /** A strike costs the league recipe × this factor (tuned). */
  factor: number;
  /** CHECK!s per fight (min, max). */
  checks: readonly [number, number];
}

/** Per league 0..7 (tuned: factor). */
export const BOSSES: readonly BossDef[] = [
  { hits: 5, fuseMs: 45_000, factor: 25, checks: [2, 2] },
  { hits: 7, fuseMs: 50_000, factor: 17, checks: [2, 3] },
  { hits: 9, fuseMs: 55_000, factor: 18, checks: [2, 3] },
  { hits: 11, fuseMs: 60_000, factor: 30, checks: [3, 3] },
  { hits: 13, fuseMs: 60_000, factor: 140, checks: [3, 4] },
  { hits: 15, fuseMs: 65_000, factor: 430, checks: [3, 4] },
  { hits: 17, fuseMs: 70_000, factor: 670, checks: [3, 4] },
  { hits: 20, fuseMs: 75_000, factor: 1_500, checks: [4, 4] },
];

export const STRIKE_FLIGHT_MS = 1_200;
export const CHECK_BLOCK_MS = 2_500;
/** A missed CHECK! burns this much of the fuse (and heals one hit). */
export const CHECK_MISS_FUSE_MS = 5_000;
/** CHECK!s fall between these fractions of the fuse. */
export const CHECK_WINDOW: readonly [number, number] = [0.15, 0.8];
/**
 * A boss never goes down without giving all his CHECK!s: once the hits left (before the final
 * move) are no more than the CHECK!s still to come, the next one comes this soon after a hit lands.
 */
export const CHECK_AFTER_HIT_MS = 400;
export const BOSS_COOLDOWN_MS = 20_000;
/** A wrong final move heals the Champion by this many hits. */
export const FINAL_MOVE_HEAL = 2;

// ---------------------------------------------------------------------------------------------
// Prize money, boards, coaches, foreman

/** Gold per checkmate per league 0..7 (tuned, about ×4 per league); the Hall of Fame pays league 7's. */
export const PRIZE: readonly number[] = [1, 4, 16, 64, 256, 1_024, 4_096, 16_384];
/** Each Prize Money level multiplies prize money by this. */
export const PRIZE_UPGRADE_FACTOR = 1.5;

export const MAX_BOARDS = 8;
/**
 * Price of board 2..8 (index 0 = the second board) in checkmates' worth of prize money of the
 * league that allows it (board n needs league n − 1; tuned).
 */
export const BOARD_COST_MATES: readonly number[] = [15, 200, 150, 600, 2_000, 5_000, 15_000];

/** The first coach costs this many league-3 checkmates' worth; each further one ×growth (tuned). */
export const COACH_BASE_MATES = 700;
export const COACH_COST_GROWTH = 2;
export const COACH_LEAGUE = 3;

export const FOREMAN_LEAGUE = 5;
/** The foreman buys only while the workshop costs at most this share of the gold on hand. */
export const FOREMAN_SHARE = 0.25;
/** At most this many workshops per foreman round (one round per step). */
export const FOREMAN_MAX_BUYS = 10;

/** League from which incidents happen (after Sir Knightley). */
export const INCIDENT_LEAGUE = 2;

// ---------------------------------------------------------------------------------------------
// Attacks

/** Attack length per Faster Clocks level (ms); 0.5 s is the floor of every attack. */
export const ATTACK_MS: readonly number[] = [4_000, 3_200, 2_500, 2_000, 1_600, 1_250, 1_000, 800, 650, 500];
export const MIN_ATTACK_MS = 500;
/** Checkmates per attack per Tables level. */
export const TABLES: readonly number[] = [1, 2, 3, 5, 8, 12, 20, 30, 50, 80, 120, 200];
/** Queue size per Longer Queue level. */
export const QUEUE: readonly number[] = [2, 3, 4, 5, 6, 8];
/** Attack-time factor of coached boards per Coach Training level (floor MIN_ATTACK_MS still holds). */
export const COACH_TRAINING: readonly number[] = [1, 0.8, 0.64, 0.5, 0.4];
/** Click power per Sharper Chisel level. */
export const CLICK_POWER: readonly number[] = [1, 2, 3, 5, 8, 12, 20];
/** Offline efficiency per Night Shift level. */
export const NIGHT_SHIFT: readonly number[] = [0.5, 0.6, 0.7, 0.8, 0.9, 1];
/** Tool tiers: offered at this many workshops of the kind; each ×2 production of that kind. */
export const TOOL_THRESHOLDS: readonly number[] = [10, 25, 50, 100, 150, 200];
/** A tool costs this many times the price of the workshop at its threshold (tuned). */
export const TOOL_COST_FACTOR = 3;

// ---------------------------------------------------------------------------------------------
// Upgrades

export interface UpgradeLevel {
  cost: number;
  /** League needed to buy this level. */
  league: number;
}

export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  /** What one level does, for the list. */
  effect: string;
  /** Tools: the piece whose workshops it improves. */
  piece?: PieceId;
}

/**
 * Levels of the upgrades without tools: [price in checkmates' worth of the level's league prize,
 * league needed]. Tool tiers are priced from the workshop price at their threshold (tuned).
 */
export const UPGRADE_SPEC: Readonly<Record<Exclude<UpgradeId, `tools-${PieceId}`>, readonly (readonly [number, number])[]>> = {
  chisel: [
    [40, 2],
    [100, 3],
    [200, 4],
    [300, 5],
    [600, 6],
    [1_000, 7],
  ],
  clocks: [
    [8, 3],
    [40, 3],
    [100, 3],
    [150, 4],
    [250, 4],
    [250, 5],
    [400, 6],
    [800, 7],
    [1_500, 7],
  ],
  tables: [
    [60, 3],
    [100, 3],
    [150, 4],
    [250, 5],
    [400, 5],
    [400, 6],
    [800, 6],
    [600, 7],
    [1_500, 7],
    [4_000, 7],
    [8_000, 7],
  ],
  queue: [
    [10, 1],
    [40, 2],
    [100, 3],
    [200, 4],
    [400, 5],
  ],
  prize: [
    [25, 1],
    [60, 2],
    [100, 2],
    [100, 3],
    [200, 3],
    [150, 4],
    [300, 4],
    [250, 5],
    [500, 5],
    [400, 6],
    [800, 6],
    [600, 7],
    [1_200, 7],
    [2_500, 7],
    [5_000, 7],
  ],
  coachTraining: [
    [150, 3],
    [300, 4],
    [500, 5],
    [800, 6],
  ],
  nightShift: [
    [50, 2],
    [100, 3],
    [200, 4],
    [400, 5],
    [800, 6],
  ],
};

export const UPGRADES: readonly UpgradeDef[] = [
  { id: "chisel", name: "Sharper Chisel", effect: "More strokes per click at the bench" },
  { id: "clocks", name: "Faster Clocks", effect: "Shorter attacks" },
  { id: "tables", name: "Tables", effect: "More checkmates per attack" },
  { id: "queue", name: "Longer Queue", effect: "Queue more attacks per board" },
  { id: "prize", name: "Prize Money", effect: "Prize money ×1.5" },
  { id: "coachTraining", name: "Coach Training", effect: "Coached boards attack faster" },
  { id: "nightShift", name: "Night Shift", effect: "More production while away" },
  { id: "tools-pawn", name: "Carving Tools", effect: "Pawn Carvers ×2", piece: "pawn" },
  { id: "tools-knight", name: "Horseshoes", effect: "Knight Stables ×2", piece: "knight" },
  { id: "tools-bishop", name: "Hymn Books", effect: "Bishop Chapels ×2", piece: "bishop" },
  { id: "tools-rook", name: "Cranes", effect: "Rook Masonries ×2", piece: "rook" },
  { id: "tools-queen", name: "Royal Charters", effect: "Queen's Courts ×2", piece: "queen" },
];

export const UPGRADE_IDS: readonly UpgradeId[] = UPGRADES.map((u) => u.id);

export const TOOL_UPGRADE: Readonly<Record<PieceId, UpgradeId>> = {
  pawn: "tools-pawn",
  knight: "tools-knight",
  bishop: "tools-bishop",
  rook: "tools-rook",
  queen: "tools-queen",
};

// ---------------------------------------------------------------------------------------------
// Incidents

/** Time between incidents (seeded, uniform). */
export const INCIDENT_GAP_MS: readonly [number, number] = [90_000, 180_000];
/** The first incident after reaching league 2 / after a boss fight comes at least this late. */
export const INCIDENT_AFTER_FIGHT_MS = 30_000;
/** Relative weights of the incidents (Zugzwang only while a next boss exists). */
export const INCIDENT_WEIGHTS = { goldenKnight: 4, brilliancy: 4, zugzwang: 2 } as const;
export const GOLDEN_KNIGHT_MS = 12_000;
export const BLITZ_MS = 30_000;
export const BLITZ_FACTOR = 5;
export const BRILLIANCY_OFFER_MS = 20_000;
export const BRILLIANCY_PUZZLE_MS = 30_000;
/** A solved Brilliancy pays max(this × tables, BRILLIANCY_RATE_S × checkmate rate) checkmates. */
export const BRILLIANCY_TABLES = 5;
export const BRILLIANCY_RATE_S = 30;
export const ZUGZWANG_MS = 45_000;
export const ZUGZWANG_CLICKS = 5;

// ---------------------------------------------------------------------------------------------
// Time

/** A live tick credits at most this much time (a longer gap belongs to `offline`). */
export const MAX_TICK_MS = 60_000;
/** Live ticks are cut into sub-steps of at most this length. */
export const TICK_STEP_MS = 1_000;
/** Offline: at most this much time away counts. */
export const OFFLINE_CAP_MS = 8 * 3_600_000;
/** Offline replay steps (coarse): at most this many, each at least OFFLINE_MIN_STEP_MS. */
export const OFFLINE_MAX_STEPS = 2_000;
export const OFFLINE_MIN_STEP_MS = 1_000;
/** Shorter absences produce no report (they are still replayed). */
export const OFFLINE_REPORT_MIN_MS = 60_000;
/** An attack loop finishes at most this many attacks per board per step. */
export const MAX_ATTACKS_PER_STEP = 64;

// ---------------------------------------------------------------------------------------------
// Ceremonies, toasts, tutorial

/** Checkmate milestones with a short ceremony (the million has its own). */
export const MILESTONES: readonly number[] = [100, 1_000, 10_000, 100_000];
export const MAX_TOASTS = 6;

export const TUTORIAL_STEPS: readonly TutorialStep[] = ["carve", "carveMore", "attack", "checkmate", "buyCarver", "tenMates", "done"];

export function isPieceId(value: unknown): value is PieceId {
  return typeof value === "string" && (PIECES as readonly string[]).includes(value);
}

export function isUpgradeId(value: unknown): value is UpgradeId {
  return typeof value === "string" && (UPGRADE_IDS as readonly string[]).includes(value);
}
