// The Opening Tree of version 4 (SPEC §15.8, rules of §14.3): the data. The king (the root, owned
// from the start) sits at 0,0; six branches, one per chess piece, grow out of him, each in its own
// 60° sector, plus a small crown of Mastery nodes next to him. The rules that read this table are
// in `treeRules.ts`, the view models for the screen in `treeView.ts`.
//
// Grid. `x`/`y` are integers on a hex grid in "doubled" coordinates: a cell's six neighbours are
// at (±2, 0) and (±1, ±1), so x + y is always even. On screen a node sits at
// (x / 2, y × √3 / 2) node spacings (`treeView` gives these as `cx`/`cy`): neighbours are one
// spacing apart and the six branch directions are exactly 60° apart. Every edge joins two
// neighbouring cells, except the crown's three edges (two cells, along the borders between
// branches), so no edge crosses another and no branch reaches into another one's sector.
//
// Each branch is written in its own frame (pointing right: `at` = [x, y] with |y| < x / 3) and
// rotated into place by 60° steps.
//
// Prices (task 35). Every gold level has a place on the planned clock of an active run
// (`PLAN_END_MIN`, written in "league units": 2.5 = halfway through league 2); the league of that
// place is the level's league lock and its price follows the price curve of that league
// (`PRICE_START` → `PRICE_END`, geometric in between), which tracks about 15–20 s of the active
// player's income there (measured with `simulate.ts`). `span(n, from, to)` spreads a node's levels
// evenly over the planned minutes, so every league offers about as many levels as it lasts
// minutes × 3.5. Mastery prices are in Trophies (`tr(n)`).
import { FINAL_LEAGUE, PIECE_NAME } from "./constants";
import type { PieceId } from "./types";

export type Branch = "pawn" | "knight" | "bishop" | "rook" | "queen" | "king";
export const BRANCHES: readonly Branch[] = ["pawn", "knight", "bishop", "rook", "queen", "king"];

export const BRANCH_NAME: Readonly<Record<Branch, string>> = {
  pawn: "Pawn",
  knight: "Knight",
  bishop: "Bishop",
  rook: "Rook",
  queen: "Queen",
  king: "King",
};

/** What a branch is about (the table of SPEC §15.8). */
export const BRANCH_THEME: Readonly<Record<Branch, string>> = {
  pawn: "The hand",
  knight: "Tricks and luck",
  bishop: "Gold",
  rook: "The boards",
  queen: "The army",
  king: "The fight",
};

/** The 16×16 node icons the art provides (SPEC §14.6); the tree uses only these. */
export const NODE_ICONS = [
  "king",
  "pawn",
  "knight",
  "bishop",
  "rook",
  "queen",
  "chisel",
  "hand",
  "spark",
  "apprentice",
  "fork",
  "star",
  "immortal",
  "horseshoe",
  "clover",
  "puzzle",
  "thaw",
  "coin",
  "coinStack",
  "sponsor",
  "discount",
  "flame",
  "clock",
  "tables",
  "queue",
  "tools",
  "overtime",
  "coach",
  "moon",
  "hourglass",
  "hardHat",
  "swords",
  "fuse",
  "shield",
  "heart",
  "castle",
  "trophy",
  "crown",
] as const;
export type NodeIcon = (typeof NODE_ICONS)[number];

// ----- effects -------------------------------------------------------------------------------

/**
 * The closed list of effect kinds. A node's `values[level - 1]` is its whole contribution at that
 * level; the contributions of all nodes of a kind are added to the base (`add`) or multiplied
 * with it (`mult`). Per-piece kinds (`recruit`, `armyPower`, `armySpeed`) are totalled per piece.
 * What each kind does is in `rules.ts` (one function per kind).
 */
export type EffectKind =
  // Pawn: the hand
  | "handPower"
  | "handMult"
  | "holdRate"
  | "reach"
  | "reachRadius"
  | "mastersHand"
  | "ghostHand"
  // Knight: tricks and luck
  | "fork"
  | "skewer"
  | "discovered"
  | "chain"
  | "zwischenzug"
  | "brilliantChance"
  | "brilliantPower"
  | "immortalChance"
  | "goldenChance"
  | "incidentRate"
  | "blitzTime"
  // Bishop: gold
  | "captureGold"
  | "prizeMult"
  | "sponsors"
  | "tempoCap"
  | "tempoCool"
  | "goldenValue"
  | "offlineRate"
  // Rook: the boards
  | "simul"
  | "simulMult"
  | "rematchTime"
  | "exposeAt"
  | "gambit"
  | "coaches"
  | "coachShare"
  // Queen: the army
  | "recruit"
  | "armyPower"
  | "armySpeed"
  | "armyHaste"
  | "promotion"
  | "teamwork"
  | "armyMult"
  // King: the fight
  | "clockTime"
  | "checkWindow"
  | "missBurn"
  | "castling"
  | "bossDamage"
  // Crown
  | "seasonBonus"
  | "startGold"
  | "allPower";

/** How a total is shown: "Hand power: 2 → 3". */
export type EffectFormat = "number" | "times" | "percent" | "seconds" | "perSecond" | "gold" | "onOff";

export interface EffectSpec {
  mode: "add" | "mult";
  /** The value without any node. */
  base: number;
  /** What the total means, for "label: now → next". */
  label: string;
  /**
   * At most `SHORT_LABEL_MAX` characters, for the Up next rows (SPEC §16.2): "Hand", "Rematch".
   * Per-piece kinds name the piece instead (`shortEffectLabel`).
   */
  short: string;
  format: EffectFormat;
  /** Per piece (`recruit`, `armyPower`, `armySpeed`): the node's `effect.piece` says which. */
  perPiece?: boolean;
}

export const EFFECTS: Readonly<Record<EffectKind, EffectSpec>> = {
  handPower: { mode: "add", base: 1, label: "Hand power", short: "Hand", format: "number" },
  handMult: { mode: "mult", base: 1, label: "Hand strength", short: "Hand", format: "times" },
  holdRate: { mode: "add", base: 0, label: "Hits per second while held", short: "Held hits", format: "perSecond" },
  reach: { mode: "add", base: 0, label: "Neighbours take", short: "Reach", format: "percent" },
  reachRadius: { mode: "add", base: 1, label: "Reach in squares", short: "Reach", format: "number" },
  mastersHand: { mode: "add", base: 0, label: "Hand gets of army damage/s", short: "Hand", format: "percent" },
  ghostHand: { mode: "add", base: 0, label: "Ghost hits per second", short: "Ghost hits", format: "perSecond" },
  fork: { mode: "add", base: 0, label: "Fork: extra pieces hit", short: "Fork", format: "number" },
  skewer: { mode: "add", base: 0, label: "Skewer: the piece behind takes", short: "Skewer", format: "percent" },
  discovered: { mode: "add", base: 0, label: "Discovered Attack after a capture", short: "Discovered", format: "times" },
  chain: { mode: "add", base: 0, label: "Discovered Attacks in a row", short: "Chain", format: "number" },
  zwischenzug: { mode: "add", base: 0, label: "Hits that land twice", short: "Double hits", format: "percent" },
  brilliantChance: { mode: "add", base: 0.016, label: "Brilliant chance", short: "Brilliant", format: "percent" },
  brilliantPower: { mode: "add", base: 2, label: "Brilliant power", short: "Brilliant", format: "times" },
  immortalChance: { mode: "add", base: 0.011, label: "Immortal checkmate chance", short: "Immortal", format: "percent" },
  goldenChance: { mode: "add", base: 0, label: "Games with a golden piece", short: "Golden", format: "percent" },
  incidentRate: { mode: "add", base: 0, label: "Incidents come sooner", short: "Incidents", format: "percent" },
  blitzTime: { mode: "add", base: 0, label: "Extra Blitz time", short: "Blitz", format: "seconds" },
  captureGold: { mode: "mult", base: 1, label: "Capture gold", short: "Capture", format: "times" },
  prizeMult: { mode: "mult", base: 1, label: "Prize money", short: "Prize", format: "times" },
  sponsors: { mode: "add", base: 0, label: "Sponsor money per second", short: "Sponsors", format: "percent" },
  tempoCap: { mode: "add", base: 0, label: "Gold at full Tempo", short: "Tempo", format: "times" },
  tempoCool: { mode: "add", base: 0, label: "Tempo cools slower", short: "Cooling", format: "percent" },
  goldenValue: { mode: "add", base: 10, label: "Golden pieces pay", short: "Golden", format: "times" },
  offlineRate: { mode: "add", base: 0.5, label: "Play while away", short: "Offline", format: "percent" },
  simul: { mode: "add", base: 1, label: "Boards at once", short: "Simul", format: "number" },
  simulMult: { mode: "mult", base: 1, label: "Boards at once", short: "Simul", format: "times" },
  rematchTime: { mode: "mult", base: 900, label: "Rematch wait", short: "Rematch", format: "seconds" },
  exposeAt: { mode: "add", base: 0, label: "King exposed with pieces left", short: "Exposed at", format: "number" },
  gambit: { mode: "add", base: 0, label: "Black starts with less guard", short: "Gambit", format: "percent" },
  coaches: { mode: "add", base: 0, label: "Coaches", short: "Coaches", format: "number" },
  coachShare: { mode: "add", base: 0.15, label: "Coach share of your army", short: "Coach wins", format: "percent" },
  recruit: { mode: "add", base: 0, label: "Pieces in your army", short: "Pieces", format: "number", perPiece: true },
  armyPower: { mode: "mult", base: 1, label: "Strike power", short: "Strike", format: "times", perPiece: true },
  armySpeed: { mode: "mult", base: 1, label: "Move time", short: "Move time", format: "times", perPiece: true },
  armyHaste: { mode: "mult", base: 1, label: "Move time of every piece", short: "Army", format: "times" },
  promotion: { mode: "add", base: 0, label: "Pawns promote to queens", short: "Promotion", format: "onOff" },
  teamwork: { mode: "add", base: 0, label: "Army power per white piece", short: "Army", format: "percent" },
  armyMult: { mode: "mult", base: 1, label: "Army power", short: "Army", format: "times" },
  clockTime: { mode: "add", base: 0, label: "Extra clock time", short: "Clock", format: "seconds" },
  checkWindow: { mode: "add", base: 0, label: "Longer CHECK! ring", short: "Check ring", format: "seconds" },
  missBurn: { mode: "add", base: 0, label: "Missed checks burn less", short: "Miss burn", format: "seconds" },
  castling: { mode: "add", base: 0, label: "Checks parried for you", short: "Castling", format: "number" },
  bossDamage: { mode: "mult", base: 1, label: "Damage against bosses", short: "Boss damage", format: "times" },
  seasonBonus: { mode: "add", base: 0, label: "Season bonus per season", short: "Season", format: "percent" },
  startGold: { mode: "add", base: 0, label: "Gold at a season's start", short: "Start gold", format: "gold" },
  allPower: { mode: "mult", base: 1, label: "Hand and army power", short: "Hand", format: "times" },
};

export const EFFECT_KINDS = Object.keys(EFFECTS) as EffectKind[];

/** Characters a short effect label may take (SPEC §16.2). */
export const SHORT_LABEL_MAX = 12;

/**
 * The short label of an effect for the Up next rows: the table's `short`, and for the per-piece
 * kinds the piece itself ("Pawns", "Knight power", "Bishop move"), never over `SHORT_LABEL_MAX`.
 */
export function shortEffectLabel(kind: EffectKind, piece?: PieceId): string {
  if (!piece) return EFFECTS[kind].short;
  switch (kind) {
    case "recruit":
      return piece === "queen" ? "Queen" : `${PIECE_NAME[piece]}s`;
    case "armyPower":
      return `${PIECE_NAME[piece]} power`;
    case "armySpeed":
      return `${PIECE_NAME[piece]} move`;
    default:
      return EFFECTS[kind].short;
  }
}

export interface NodeEffect {
  kind: EffectKind;
  /** For per-piece kinds. */
  piece?: PieceId;
  /** Contribution at level 1, 2, …: one value per level. */
  values: readonly number[];
}

// ----- levels and prices ---------------------------------------------------------------------

export type Currency = "gold" | "trophies";

export interface NodeLevel {
  cost: number;
  currency: Currency;
  /** League needed to buy this level (0 = none). */
  league: number;
}

/** Planned end of each league in minutes of active play (SPEC §15.11): the clock levels are spread on. */
export const PLAN_END_MIN: readonly number[] = [0.9, 6.5, 14, 30, 55, 85, 120, 155];

/** Gold price of a level at the start and at the end of each league (geometric in between; tuned). */
export const PRICE_START: readonly number[] = [8, 310, 1_700, 7_500, 115_000, 1.7e6, 1.9e7, 1.2e9];
export const PRICE_END: readonly number[] = [60, 750, 13_300, 120_000, 1.15e6, 2.1e7, 1.3e9, 8e9];

/** Prices keep two significant digits (7.2 → 7, 1,474 → 1,500). */
export function roundPrice(cost: number): number {
  if (!(cost > 0)) return 0;
  const step = Math.pow(10, Math.max(0, Math.floor(Math.log10(cost)) - 1));
  return Math.max(1, Math.round(cost / step) * step);
}

/** The next price above `cost` that keeps two significant digits. */
function nextPrice(cost: number): number {
  const step = Math.pow(10, Math.max(0, Math.floor(Math.log10(cost)) - 1));
  return roundPrice(cost + step);
}

/** Minutes of the planned run at league units `u` (2.5 = halfway through league 2). */
function minutesAt(u: number): number {
  const l = Math.max(0, Math.min(FINAL_LEAGUE, Math.floor(u)));
  const w = Math.max(0, Math.min(1, u - l));
  const start = l > 0 ? PLAN_END_MIN[l - 1] : 0;
  return start + w * (PLAN_END_MIN[l] - start);
}

/** The last levels of a league cost up to this much more than the curve: a reserve for a long league. */
export const PRICE_RESERVE = 2;

/**
 * The gold price of a level at league `league`, `w` (0..1) of the way through it: the geometric
 * curve, and the last tenth or so of the league dearer (× 1 + PRICE_RESERVE·w⁸), so a player who
 * is ahead of the plan still finds something to save for before the gate.
 */
export function priceAt(league: number, w: number): number {
  const l = Math.max(0, Math.min(FINAL_LEAGUE, Math.floor(league)));
  const f = Math.max(0, Math.min(1, w));
  return roundPrice(PRICE_START[l] * Math.pow(PRICE_END[l] / PRICE_START[l], f) * (1 + PRICE_RESERVE * Math.pow(f, 8)));
}

/** A gold level at planned minute `m`: its league is its lock, its price that league's curve. */
function levelAtMinute(m: number): NodeLevel {
  let l = 0;
  while (l < FINAL_LEAGUE && m >= PLAN_END_MIN[l] - 1e-9) l++;
  const start = l > 0 ? PLAN_END_MIN[l - 1] : 0;
  const w = (m - start) / (PLAN_END_MIN[l] - start);
  return { cost: priceAt(l, w), currency: "gold", league: l };
}

/** One gold level at league units `u`. */
function at(u: number): NodeLevel {
  return levelAtMinute(minutesAt(u));
}

/** `n` gold levels spread evenly over the planned minutes from league units `from` to `to`. */
function span(n: number, from: number, to: number): NodeLevel[] {
  const a = minutesAt(from);
  const b = minutesAt(to);
  return Array.from({ length: n }, (_, i) => levelAtMinute(n === 1 ? a : a + ((b - a) * i) / (n - 1)));
}

/** A first-ring level with a fixed price (the Park Bench, 4–8 gold). */
function first(cost: number): NodeLevel {
  return { cost, currency: "gold", league: 0 };
}

/** The levels of a gold node in order; a price that rounds onto the one before moves up a step. */
function gold(...parts: (NodeLevel | NodeLevel[])[]): NodeLevel[] {
  const out: NodeLevel[] = [];
  for (const l of parts.flat()) {
    const prev = out[out.length - 1];
    out.push(prev && l.cost <= prev.cost ? { ...l, cost: nextPrice(prev.cost), league: Math.max(l.league, prev.league) } : l);
  }
  return out;
}

/** A Mastery level: `n` Trophies. */
function tr(n: number): NodeLevel {
  return { cost: n, currency: "trophies", league: 0 };
}

/** f, f², f³, … (multipliers per level). */
const pow = (f: number, n: number) => Array.from({ length: n }, (_, i) => Math.round(Math.pow(f, i + 1) * 1000) / 1000);
/** 1, 2, 3, … */
const count = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
/** step, 2 step, 3 step, … */
const steps = (step: number, n: number) => Array.from({ length: n }, (_, i) => Math.round(step * (i + 1) * 1e6) / 1e6);

// ----- the nodes -------------------------------------------------------------------------------

export interface NodeDef<I extends string = NodeId> {
  id: I;
  branch: Branch;
  name: string;
  /** One line of flavour (dry chess humour). */
  flavour: string;
  icon: NodeIcon;
  /** Doubled hex coordinates (see the top of this file). */
  x: number;
  y: number;
  parents: readonly NodeId[];
  levels: readonly NodeLevel[];
  /** League lock of the first level (0 = none). */
  league: number;
  /** Costs Trophies and survives a new season. */
  mastery: boolean;
  /** Null only for the root. */
  effect: NodeEffect | null;
}

interface Spec<I extends string> {
  id: I;
  name: string;
  flavour: string;
  icon: NodeIcon;
  /** Position in the branch frame (pointing right); `global` positions are used as they are. */
  at: readonly [number, number];
  global?: boolean;
  parents: readonly string[];
  levels: readonly NodeLevel[];
  effect: NodeEffect | null;
}

/** Direction of each branch: 0 = right, then 60° steps clockwise on screen (y grows downwards). */
export const BRANCH_DIRECTION: Readonly<Record<Branch, number>> = { rook: 0, queen: 1, pawn: 2, knight: 3, bishop: 4, king: 5 };

/** Rotates a doubled-coordinate cell by 60° clockwise around the root. */
export function rotate60(x: number, y: number): [number, number] {
  return [(x - 3 * y) / 2, (x + y) / 2];
}

function place(branch: Branch, at: readonly [number, number]): [number, number] {
  let [x, y] = at;
  for (let i = 0; i < BRANCH_DIRECTION[branch]; i++) [x, y] = rotate60(x, y);
  // Normalise -0 so equality and JSON stay plain.
  return [x + 0, y + 0];
}

/** A node as built from its spec (parents still plain strings, to keep `NodeId` non-circular). */
type Built<I extends string> = Omit<NodeDef<I>, "parents"> & { parents: readonly string[] };

function branch<const I extends string>(b: Branch, specs: readonly Spec<I>[]): Built<I>[] {
  return specs.map((s) => {
    const [x, y] = s.global ? [s.at[0], s.at[1]] : place(b, s.at);
    return {
      id: s.id,
      branch: b,
      name: s.name,
      flavour: s.flavour,
      icon: s.icon,
      x,
      y,
      parents: s.parents,
      levels: s.levels,
      league: s.levels[0]?.league ?? 0,
      mastery: s.levels.length > 0 && s.levels.every((l) => l.currency === "trophies"),
      effect: s.effect,
    };
  });
}

const fx = (kind: EffectKind, values: readonly number[], piece?: PieceId): NodeEffect => (piece ? { kind, piece, values } : { kind, values });

const ROOT = branch("king", [
  {
    id: "king",
    name: "The King",
    flavour: "Moves one square at a time and still runs the whole tree.",
    icon: "king",
    at: [0, 0],
    global: true,
    parents: [],
    levels: [{ cost: 0, currency: "gold", league: 0 }],
    effect: null,
  },
]);

const PAWN = branch("pawn", [
  {
    id: "chisel",
    name: "Sharper Moves",
    flavour: "A sharp move never blunders. Its owner sometimes does.",
    icon: "chisel",
    at: [2, 0],
    parents: ["king"],
    levels: gold(first(4), at(0.63), at(1.1), at(1.35), at(1.6), at(1.85), span(14, 2.1, 7.9)),
    effect: fx("handPower", [0.5, 2, 3, 4, 5, 7, 9, 12, 15, 19, 24, 30, 38, 48, 60, 75, 95, 120, 150, 190]),
  },
  {
    id: "touchMove",
    name: "Touch-Move",
    flavour: "Hold the button on a piece and keep hitting. You touched it, you take it.",
    icon: "hand",
    at: [4, 0],
    parents: ["chisel"],
    levels: gold(span(5, 1.15, 5.4)),
    effect: fx("holdRate", [1, 1.15, 1.3, 1.45, 1.6]),
  },
  {
    id: "second",
    name: "Ghost Hand",
    flavour: "Every grandmaster has a second. Yours takes pieces while you think.",
    icon: "apprentice",
    at: [5, 1],
    parents: ["touchMove"],
    levels: gold(span(6, 1.3, 7.2)),
    effect: fx("ghostHand", [0.2, 0.4, 0.6, 0.8, 1, 1.2]),
  },
  {
    id: "pawnStorm",
    name: "Pawn Storm",
    flavour: "Push everything forward and hope nobody asks about the plan.",
    icon: "hand",
    at: [5, -1],
    parents: ["touchMove"],
    levels: gold(at(1.2), at(1.5), at(1.8), span(11, 2.3, 7.8)),
    effect: fx("handMult", pow(1.12, 14)),
  },
  {
    id: "doubledPawns",
    name: "Long Reach",
    flavour: "Your sleeve knocks over the neighbours too. Entirely by accident.",
    icon: "spark",
    at: [6, 0],
    parents: ["touchMove"],
    levels: gold(span(9, 1.1, 7.7)),
    effect: fx("reach", steps(0.008, 9)),
  },
  {
    id: "bulletChess",
    name: "Bullet Chess",
    flavour: "One minute on the clock, sixty hits on the board.",
    icon: "apprentice",
    at: [7, 1],
    parents: ["second"],
    levels: gold(span(5, 3.2, 7.6)),
    effect: fx("ghostHand", [0.1, 0.2, 0.3, 0.4, 0.5]),
  },
  {
    id: "pawnMajority",
    name: "Pawn Majority",
    flavour: "More pawns on one side. Mathematically, that is a plan.",
    icon: "chisel",
    at: [7, -1],
    parents: ["pawnStorm"],
    levels: gold(span(15, 2.2, 7.9)),
    effect: fx("handPower", [2, 3, 4, 6, 8, 11, 15, 20, 27, 36, 48, 64, 85, 110, 150]),
  },
  {
    id: "tripledPawns",
    name: "Wide Reach",
    flavour: "Three on one file. Structurally awful, and it hits everything around it.",
    icon: "spark",
    at: [10, 0],
    parents: ["passedPawn"],
    levels: gold(at(4.3), at(6.5)),
    effect: fx("reachRadius", [1, 2]),
  },
  {
    id: "hangingPawns",
    name: "Hanging Pawns",
    flavour: "Attacked from every side and still hitting back.",
    icon: "hand",
    at: [8, 2],
    parents: ["bulletChess"],
    levels: gold(span(13, 3.3, 7.9)),
    effect: fx("handMult", pow(1.12, 13)),
  },
  {
    id: "backwardPawn",
    name: "Backward Pawn",
    flavour: "Falls behind, then simply refuses to let go.",
    icon: "hand",
    at: [8, -2],
    parents: ["pawnMajority"],
    levels: gold(span(6, 4.2, 7.5)),
    effect: fx("holdRate", steps(0.04, 6)),
  },
  {
    id: "kibitzer",
    name: "Kibitzer",
    flavour: "Watches every move, comments on all of them, occasionally takes one.",
    icon: "apprentice",
    at: [9, 1],
    parents: ["bulletChess"],
    levels: gold(span(6, 5.0, 7.7)),
    effect: fx("ghostHand", [0.1, 0.2, 0.3, 0.4, 0.5, 0.6]),
  },
  {
    id: "isolani",
    name: "Isolani",
    flavour: "Alone on its file, and it works harder for it.",
    icon: "chisel",
    at: [9, -1],
    parents: ["pawnMajority"],
    levels: gold(span(11, 4.1, 7.9)),
    effect: fx("handPower", [10, 15, 20, 25, 32, 40, 50, 65, 80, 100, 125]),
  },
  {
    id: "passedPawn",
    name: "Master's Hand",
    flavour: "Watch your army long enough and your hand learns its moves.",
    icon: "spark",
    at: [8, 0],
    parents: ["doubledPawns"],
    levels: gold(span(15, 3.1, 7.9)),
    effect: fx("mastersHand", steps(0.0003, 15)),
  },
  {
    id: "pawnChain",
    name: "Pawn Chain",
    flavour: "Each pawn guards the next. Together they hit like a rook.",
    icon: "pawn",
    at: [10, 2],
    parents: ["hangingPawns"],
    levels: gold(span(10, 7.0, 7.9)),
    effect: fx("handMult", pow(1.1, 10)),
  },
  {
    id: "outsidePassed",
    name: "Outside Passed Pawn",
    flavour: "Far from the action and impossible to stop. Your hand copies the whole army.",
    icon: "spark",
    at: [11, -1],
    parents: ["tripledPawns"],
    levels: gold(span(11, 6.05, 7.9)),
    effect: fx("mastersHand", steps(0.0002, 11)),
  },
  {
    id: "masterTouch",
    name: "Grandmaster's Touch",
    flavour: "Every pawn dreams of promotion. Your hand already plays like a queen.",
    icon: "queen",
    at: [12, 0],
    parents: ["tripledPawns"],
    levels: [tr(3), tr(6), tr(10)],
    effect: fx("mastersHand", [0.0001, 0.0002, 0.0003]),
  },
  {
    id: "prodigy",
    name: "Child Prodigy",
    flavour: "Hits at the level of a twelve-year-old grandmaster. Ask for ID.",
    icon: "apprentice",
    at: [11, 1],
    parents: ["kibitzer"],
    levels: [tr(3), tr(6), tr(10)],
    effect: fx("ghostHand", [0.03, 0.06, 0.09]),
  },
  {
    id: "underpromotion",
    name: "Underpromotion",
    flavour: "Choosing the knight over the queen. Showing off, mostly.",
    icon: "knight",
    at: [10, -2],
    parents: ["backwardPawn"],
    levels: [tr(2), tr(5), tr(8)],
    effect: fx("handMult", [1.25, 1.27, 1.3]),
  },
]);

const KNIGHT = branch("knight", [
  {
    id: "fork",
    name: "Fork",
    flavour: "Attack two things at once. Win one, brag about both.",
    icon: "fork",
    at: [2, 0],
    parents: ["king"],
    levels: gold(first(6), at(2.2), at(4.4), at(6.4)),
    effect: fx("fork", count(4)),
  },
  {
    id: "goldenSet",
    name: "Golden Set",
    flavour: "Some of their pieces are gilded. Take those first.",
    icon: "star",
    at: [4, 0],
    parents: ["fork"],
    levels: gold(span(5, 1.05, 4.5)),
    effect: fx("goldenChance", [0.12, 0.13, 0.14, 0.15, 0.16]),
  },
  {
    id: "immortalGame",
    name: "The Immortal Game",
    flavour: "Anderssen gave away both rooks and his queen. You only give away gold.",
    icon: "immortal",
    at: [6, 0],
    parents: ["goldenSet"],
    levels: gold(span(10, 3.1, 7.8)),
    effect: fx("immortalChance", steps(0.0001, 10)),
  },
  {
    id: "knightErrant",
    name: "Knight Errant",
    flavour: "Wanders the board looking for trouble, and finds it sooner.",
    icon: "horseshoe",
    at: [5, 1],
    parents: ["goldenSet"],
    levels: gold(span(3, 2.1, 6.2)),
    effect: fx("incidentRate", [0.08, 0.16, 0.24]),
  },
  {
    id: "doubleCheck",
    name: "Double Check",
    flavour: "Two checks in one move. The king has no good answer, and neither has his accountant.",
    icon: "fork",
    at: [5, -1],
    parents: ["goldenSet"],
    levels: gold(span(4, 2.15, 5.5)),
    effect: fx("brilliantChance", steps(0.004, 4)),
  },
  {
    id: "windmill",
    name: "Sacrifice",
    flavour: "Give up a pawn, get back a queen. Brilliant moves hit harder.",
    icon: "star",
    at: [8, 0],
    parents: ["immortalGame"],
    levels: gold(span(12, 3.2, 7.9)),
    effect: fx("brilliantPower", steps(0.4, 12)),
  },
  {
    id: "timeScramble",
    name: "Time Scramble",
    flavour: "Both flags hanging, nobody blinking. Blitz lasts longer.",
    icon: "hourglass",
    at: [7, 1],
    parents: ["knightErrant"],
    levels: gold(span(5, 2.3, 7.3)),
    effect: fx("blitzTime", [5_000, 10_000, 15_000, 20_000, 30_000]),
  },
  {
    id: "armageddon",
    name: "Armageddon",
    flavour: "Draw odds for Black, gold leaf for everyone.",
    icon: "clover",
    at: [9, 1],
    parents: ["timeScramble"],
    levels: gold(span(4, 4.2, 7.6)),
    effect: fx("goldenValue", steps(5, 4)),
  },
  {
    id: "outpost",
    name: "Outpost",
    flavour: "A safe square deep in enemy land. Trouble likes to visit.",
    icon: "horseshoe",
    at: [8, 2],
    parents: ["timeScramble"],
    levels: gold(at(4.5), at(5.5), at(6.8)),
    effect: fx("incidentRate", [0.05, 0.1, 0.15]),
  },
  {
    id: "skewer",
    name: "Skewer",
    flavour: "Hit the big piece, then the one hiding behind it on the file.",
    icon: "puzzle",
    at: [7, -1],
    parents: ["doubleCheck"],
    levels: gold(span(10, 2.2, 7.8)),
    effect: fx("skewer", [0.15, 0.2, 0.25, 0.28, 0.31, 0.34, 0.37, 0.4, 0.45, 0.5]),
  },
  {
    id: "discovered",
    name: "Discovered Attack",
    flavour: "Take one piece and the line behind it opens on another.",
    icon: "puzzle",
    at: [9, -1],
    parents: ["skewer"],
    levels: gold(span(9, 3.2, 7.9)),
    effect: fx("discovered", [0.2, 0.24, 0.28, 0.32, 0.36, 0.4, 0.45, 0.5, 0.55]),
  },
  {
    id: "zwischenzug",
    name: "Zwischenzug",
    flavour: "An in-between move nobody saw coming. Twice.",
    icon: "thaw",
    at: [8, -2],
    parents: ["skewer"],
    levels: gold(span(10, 3.3, 7.8)),
    effect: fx("zwischenzug", steps(0.015, 10)),
  },
  {
    id: "swindle",
    name: "Swindle",
    flavour: "Lost position, won game. Nobody needs to know how.",
    icon: "clover",
    at: [10, 0],
    parents: ["windmill"],
    levels: gold(span(8, 7.0, 7.9)),
    effect: fx("brilliantPower", steps(0.5, 8)),
  },
  {
    id: "windmillChain",
    name: "Windmill",
    flavour: "Discovered check, capture, discovered check, capture. Repeat until the board is empty.",
    icon: "fork",
    at: [10, -2],
    parents: ["discovered"],
    levels: gold(span(3, 6.05, 7.8)),
    effect: fx("chain", count(3)),
  },
  {
    id: "evergreen",
    name: "The Evergreen Game",
    flavour: "Anderssen again. Some players never stop showing off.",
    icon: "immortal",
    at: [12, 0],
    parents: ["swindle"],
    levels: [tr(3), tr(6), tr(10)],
    effect: fx("immortalChance", [0.003, 0.006, 0.01]),
  },
  {
    id: "knightsTour",
    name: "Knight's Tour",
    flavour: "Sixty-four squares, one visit each, a fork on every one.",
    icon: "knight",
    at: [11, 1],
    parents: ["armageddon"],
    levels: [tr(2), tr(5)],
    effect: fx("fork", [1, 2]),
  },
  {
    id: "morphy",
    name: "Opera Box",
    flavour: "Morphy won it between two acts of an opera. You can manage between two coffees.",
    icon: "star",
    at: [11, -1],
    parents: ["discovered"],
    levels: [tr(3), tr(6), tr(10)],
    effect: fx("brilliantPower", [0.5, 1, 1.5]),
  },
]);

const BISHOP = branch("bishop", [
  {
    id: "bounty",
    name: "Bounty",
    flavour: "Every captured piece is worth something to somebody.",
    icon: "coin",
    at: [2, 0],
    parents: ["king"],
    levels: gold(first(5), span(19, 1.2, 7.9)),
    effect: fx("captureGold", pow(1.2, 20)),
  },
  {
    id: "sponsors",
    name: "Sponsors",
    flavour: "Your name on a chessboard-patterned shirt. They pay by the second, even at the gate.",
    icon: "sponsor",
    at: [4, 0],
    parents: ["bounty"],
    levels: gold(span(7, 1.05, 6.5)),
    effect: fx("sponsors", [0.05, 0.1, 0.15, 0.2, 0.3, 0.4, 0.5]),
  },
  {
    id: "bishopPair",
    name: "Prize Money",
    flavour: "The tournament pays more if you keep winning. Shocking.",
    icon: "coinStack",
    at: [6, 0],
    parents: ["sponsors"],
    levels: gold(span(20, 1.1, 7.95)),
    effect: fx("prizeMult", pow(1.2, 20)),
  },
  {
    id: "exchange",
    name: "The Exchange",
    flavour: "Give a little, take a little, keep a little more.",
    icon: "discount",
    at: [5, 1],
    parents: ["sponsors"],
    levels: gold(span(6, 2.3, 6.2)),
    effect: fx("captureGold", pow(1.2, 6)),
  },
  {
    id: "fianchetto",
    name: "Fianchetto",
    flavour: "Bishop on the long diagonal, Tempo on the long payroll.",
    icon: "flame",
    at: [5, -1],
    parents: ["sponsors"],
    levels: gold(span(7, 2.2, 5.9)),
    effect: fx("tempoCap", steps(0.04, 7)),
  },
  {
    id: "goodBishop",
    name: "Good Bishop",
    flavour: "Unblocked, unbothered, and it knows a gilded piece when it sees one.",
    icon: "discount",
    at: [7, 1],
    parents: ["exchange"],
    levels: gold(span(6, 3.2, 7.7)),
    effect: fx("goldenValue", [5, 10, 15, 20, 30, 40]),
  },
  {
    id: "badBishop",
    name: "Bad Bishop",
    flavour: "Blocked by its own pawns, but a terror at the prize-giving.",
    icon: "discount",
    at: [8, 0],
    parents: ["bishopPair"],
    levels: gold(span(12, 3.1, 7.8)),
    effect: fx("prizeMult", pow(1.2, 12)),
  },
  {
    id: "longDiagonal",
    name: "Long Diagonal",
    flavour: "From a1 to h8, sponsors queue all the way.",
    icon: "sponsor",
    at: [7, -1],
    parents: ["fianchetto"],
    levels: gold(span(5, 3.2, 7.6)),
    effect: fx("sponsors", steps(0.1, 5)),
  },
  {
    id: "oppositeBishops",
    name: "Opposite Bishops",
    flavour: "Drawish on the board, busy while you are away.",
    icon: "discount",
    at: [9, 1],
    parents: ["goodBishop"],
    levels: gold(span(5, 3.4, 7.2)),
    effect: fx("offlineRate", [0.1, 0.2, 0.3, 0.4, 0.5]),
  },
  {
    id: "colourComplex",
    name: "Colour Complex",
    flavour: "Every dark square is a gold square if you squint.",
    icon: "coin",
    at: [8, 2],
    parents: ["goodBishop"],
    levels: gold(span(12, 4.1, 7.9)),
    effect: fx("captureGold", pow(1.2, 12)),
  },
  {
    id: "xray",
    name: "X-Ray",
    flavour: "Sees through the pieces, straight into the prize fund.",
    icon: "coinStack",
    at: [10, 0],
    parents: ["badBishop"],
    levels: gold(span(13, 6.0, 7.9)),
    effect: fx("prizeMult", pow(1.2, 13)),
  },
  {
    id: "pin",
    name: "Pin",
    flavour: "Pinned to the board, and your Tempo stays pinned too.",
    icon: "coin",
    at: [9, -1],
    parents: ["longDiagonal"],
    levels: gold(span(5, 4.3, 6.6)),
    effect: fx("tempoCool", [0.15, 0.3, 0.45, 0.6, 0.75]),
  },
  {
    id: "patron",
    name: "The Patron",
    flavour: "Hit the big sponsor, then the small one standing behind him.",
    icon: "sponsor",
    at: [8, -2],
    parents: ["longDiagonal"],
    levels: gold(span(9, 7.0, 7.9)),
    effect: fx("sponsors", steps(0.07, 9)),
  },
  {
    id: "patronage",
    name: "Patronage",
    flavour: "A rich uncle who loves chess. Everyone should have one.",
    icon: "trophy",
    at: [12, 0],
    parents: ["xray"],
    levels: [tr(3), tr(6), tr(10)],
    effect: fx("prizeMult", [1.25, 1.5, 2]),
  },
  {
    id: "cathedral",
    name: "Cathedral",
    flavour: "Built by bishops, for bishops, in gold leaf. A miracle.",
    icon: "bishop",
    at: [11, 1],
    parents: ["oppositeBishops"],
    levels: [tr(2), tr(5), tr(8)],
    effect: fx("goldenValue", [10, 20, 30]),
  },
  {
    id: "bishopsOpening",
    name: "Bishop's Opening",
    flavour: "An old opening with old money behind it.",
    icon: "sponsor",
    at: [11, -1],
    parents: ["pin"],
    levels: [tr(2), tr(5), tr(8)],
    effect: fx("sponsors", [0.2, 0.4, 0.6]),
  },
]);

const ROOK = branch("rook", [
  {
    id: "clocks",
    name: "Quick Rematch",
    flavour: "Same game, smaller dial, faster handshake.",
    icon: "clock",
    at: [2, 0],
    parents: ["king"],
    levels: gold(first(5), span(6, 0.5, 4.5)),
    effect: fx("rematchTime", [0.65, 0.55, 0.5, 0.46, 0.42, 0.38, 0.35]),
  },
  {
    id: "tables",
    name: "Gambit",
    flavour: "They give up a little guard to open the game. You accept.",
    icon: "tables",
    at: [4, 0],
    parents: ["clocks"],
    levels: gold(span(9, 1.1, 7.5)),
    effect: fx("gambit", [0.03, 0.06, 0.09, 0.12, 0.15, 0.18, 0.21, 0.25, 0.3]),
  },
  {
    id: "queue",
    name: "Simul",
    flavour: "Two boards, one opponent each. Nobody notices you only watch one.",
    icon: "queue",
    at: [6, 0],
    parents: ["tables"],
    levels: gold(at(1.3), at(2.1), at(2.25), at(2.4), at(2.55), span(14, 3.5, 7.9)),
    effect: fx("simul", [1, 2, 4, 6, 8, 10, 14, 19, 24, 34, 42, 50, 60, 67, 74, 79, 84, 89, 94]),
  },
  {
    id: "backRank",
    name: "Back-Rank Weakness",
    flavour: "The king never made luft. His guards leave him alone sooner.",
    icon: "flame",
    at: [5, 1],
    parents: ["tables"],
    levels: gold(at(2.2)),
    effect: fx("exposeAt", count(1)),
  },
  {
    id: "openFile",
    name: "Open File",
    flavour: "Nothing in the way. Rooks love that, and so do clocks.",
    icon: "rook",
    at: [5, -1],
    parents: ["tables"],
    levels: gold(span(5, 2.4, 5.8)),
    effect: fx("rematchTime", [0.9, 0.82, 0.75, 0.69, 0.64]),
  },
  {
    id: "initiative",
    name: "Initiative",
    flavour: "Keep attacking and they never get set up properly.",
    icon: "flame",
    at: [7, 1],
    parents: ["backRank"],
    levels: gold(span(7, 3.2, 7.7)),
    effect: fx("gambit", steps(0.025, 7)),
  },
  {
    id: "coaches",
    name: "Coaches",
    flavour: "Each one plays his own small board beside yours. They also want coffee.",
    icon: "coach",
    at: [8, 0],
    parents: ["queue"],
    levels: gold(span(7, 3.25, 7.4)),
    effect: fx("coaches", count(7)),
  },
  {
    id: "battery",
    name: "Home Preparation",
    flavour: "The coaches arrive with every line already analysed. Their boards fall faster.",
    icon: "tables",
    at: [7, -1],
    parents: ["openFile"],
    levels: gold(span(10, 3.2, 7.8)),
    effect: fx("coachShare", steps(0.04, 10)),
  },
  {
    id: "headCoach",
    name: "Head Coach",
    flavour: "He used to run the club canteen. Now he runs the coaches.",
    icon: "queue",
    at: [9, -1],
    parents: ["battery"],
    levels: gold(span(7, 5.0, 7.8)),
    effect: fx("coachShare", steps(0.05, 7)),
  },
  {
    id: "increment",
    name: "Increment",
    flavour: "Two seconds per move, none of them spent shaking hands.",
    icon: "hourglass",
    at: [9, 1],
    parents: ["initiative"],
    levels: gold(span(5, 3.3, 6.4)),
    effect: fx("rematchTime", [0.92, 0.85, 0.8, 0.75, 0.7]),
  },
  {
    id: "zeitnot",
    name: "Zeitnot",
    flavour: "In time trouble even guards forget their king.",
    icon: "flame",
    at: [8, 2],
    parents: ["initiative"],
    levels: gold(at(7.7)),
    effect: fx("exposeAt", count(1)),
  },
  {
    id: "connectedRooks",
    name: "Clock Simul",
    flavour: "Every board gets a clock and a stronger opponent. Every win counts double.",
    icon: "tables",
    at: [10, 0],
    parents: ["coaches"],
    levels: gold(span(13, 6.0, 7.9)),
    effect: fx("simulMult", [1.05, 1.1, 1.15, 1.2, 1.25, 1.3, 1.35, 1.4, 1.45, 1.5, 1.55, 1.6, 1.65]),
  },
  {
    id: "olympiad",
    name: "Olympiad",
    flavour: "A whole team on a whole row of boards. The coaches bring their own sandwiches.",
    icon: "queue",
    at: [8, -2],
    parents: ["battery"],
    levels: gold(span(7, 7.0, 7.9)),
    effect: fx("simul", [1, 2, 3, 4, 5, 6, 8]),
  },
  {
    id: "simulMaster",
    name: "Simul Master",
    flavour: "Forty boards, one walk around the room, no sweat.",
    icon: "tables",
    at: [12, 0],
    parents: ["connectedRooks"],
    levels: [tr(3), tr(6), tr(10)],
    effect: fx("simulMult", [1.25, 1.5, 2]),
  },
  {
    id: "blindfold",
    name: "Blindfold Chess",
    flavour: "The coaches cannot see their boards. They still win them.",
    icon: "clock",
    at: [11, 1],
    parents: ["increment"],
    levels: [tr(2), tr(5), tr(8)],
    effect: fx("coachShare", [0.1, 0.2, 0.3]),
  },
  {
    id: "tablebase",
    name: "Tablebase",
    flavour: "Every position solved in advance. Black starts half-lost.",
    icon: "rook",
    at: [11, -1],
    parents: ["headCoach"],
    levels: [tr(2), tr(5)],
    effect: fx("gambit", [0.05, 0.1]),
  },
]);

const QUEEN = branch("queen", [
  {
    id: "recruit-pawn",
    name: "Recruit Pawns",
    flavour: "Eight volunteers, small but brave. They only ever go forward.",
    icon: "pawn",
    at: [2, 0],
    parents: ["king"],
    levels: gold(first(6), at(0.35), at(1.05), at(1.3), at(1.55), at(1.8), at(2.05), at(2.3)),
    effect: fx("recruit", count(8), "pawn"),
  },
  {
    id: "recruit-knight",
    name: "Recruit Knights",
    flavour: "They jump over everyone in the queue. Nobody minds, they are horses.",
    icon: "knight",
    at: [4, 0],
    parents: ["recruit-pawn"],
    levels: gold(at(1.02), at(1.25)),
    effect: fx("recruit", count(2), "knight"),
  },
  {
    id: "recruit-bishop",
    name: "Recruit Bishops",
    flavour: "One for the light squares, one for the dark. Neither talks to the other.",
    icon: "bishop",
    at: [6, 0],
    parents: ["recruit-knight"],
    levels: gold(at(2.02), at(2.15)),
    effect: fx("recruit", count(2), "bishop"),
  },
  {
    id: "recruit-rook",
    name: "Recruit Rooks",
    flavour: "Heavy pieces, heavy fees, straight lines only.",
    icon: "rook",
    at: [8, 0],
    parents: ["recruit-bishop"],
    levels: gold(at(3.02), at(3.1)),
    effect: fx("recruit", count(2), "rook"),
  },
  {
    id: "recruit-queen",
    name: "Recruit the Queen",
    flavour: "She moves like everything at once and expects to be thanked for it.",
    icon: "queen",
    at: [10, 0],
    parents: ["recruit-rook"],
    levels: gold(at(4.02)),
    effect: fx("recruit", [1], "queen"),
  },
  {
    id: "promotion",
    name: "Promotion",
    flavour: "A pawn that reaches the last rank stays a queen for the rest of the game.",
    icon: "queen",
    at: [12, 0],
    parents: ["recruit-queen"],
    levels: gold(at(5.05)),
    effect: fx("promotion", [1]),
  },
  {
    id: "power-pawn",
    name: "Pawn Drill",
    flavour: "Push-ups on the second rank. Every morning.",
    icon: "overtime",
    at: [5, 1],
    parents: ["recruit-knight"],
    levels: gold(span(18, 1.1, 7.9)),
    effect: fx("armyPower", pow(1.4, 18), "pawn"),
  },
  {
    id: "power-knight",
    name: "Horseshoes",
    flavour: "Shod knights land harder.",
    icon: "horseshoe",
    at: [7, 1],
    parents: ["power-pawn"],
    levels: gold(span(17, 1.3, 7.9)),
    effect: fx("armyPower", pow(1.4, 17), "knight"),
  },
  {
    id: "power-bishop",
    name: "Hymn Books",
    flavour: "The bishops sing while they strike. It is unsettling.",
    icon: "overtime",
    at: [9, 1],
    parents: ["power-knight"],
    levels: gold(span(16, 2.2, 7.9)),
    effect: fx("armyPower", pow(1.4, 16), "bishop"),
  },
  {
    id: "power-rook",
    name: "Battery",
    flavour: "Two rooks stacked on one file. They hit like a falling wall.",
    icon: "rook",
    at: [11, 1],
    parents: ["power-bishop"],
    levels: gold(span(15, 3.2, 7.9)),
    effect: fx("armyPower", pow(1.4, 15), "rook"),
  },
  {
    id: "power-queen",
    name: "Queen Sacrifice",
    flavour: "She throws herself at the enemy. The enemy regrets it every time.",
    icon: "queen",
    at: [12, 2],
    parents: ["power-rook"],
    levels: gold(span(14, 4.2, 7.9)),
    effect: fx("armyPower", pow(1.4, 14), "queen"),
  },
  {
    id: "teamwork",
    name: "Teamwork",
    flavour: "Every piece on the board makes the others braver.",
    icon: "hardHat",
    at: [8, 2],
    parents: ["power-knight"],
    levels: gold(span(11, 3.2, 7.8)),
    effect: fx("teamwork", steps(0.015, 11)),
  },
  {
    id: "speed-pawn",
    name: "Night Shift",
    flavour: "The pawns train while you sleep. The neighbours have opinions.",
    icon: "moon",
    at: [5, -1],
    parents: ["recruit-knight"],
    levels: gold(span(6, 1.2, 6.8)),
    effect: fx("armySpeed", [0.88, 0.77, 0.68, 0.6, 0.53, 0.47], "pawn"),
  },
  {
    id: "speed-knight",
    name: "Cavalry Charge",
    flavour: "Weekend seminars on blitz. The knights come back faster and smugger.",
    icon: "knight",
    at: [7, -1],
    parents: ["speed-pawn"],
    levels: gold(span(5, 2.4, 6.8)),
    effect: fx("armySpeed", [0.88, 0.77, 0.68, 0.6, 0.53], "knight"),
  },
  {
    id: "speed-bishop",
    name: "Long Diagonals",
    flavour: "A bishop crosses the whole board in one move. Now it does it before lunch.",
    icon: "bishop",
    at: [9, -1],
    parents: ["speed-knight"],
    levels: gold(span(5, 2.3, 7.3)),
    effect: fx("armySpeed", [0.88, 0.77, 0.68, 0.6, 0.53], "bishop"),
  },
  {
    id: "speed-rook",
    name: "Rook Lift",
    flavour: "Up the file, across the rank, and back before anyone noticed.",
    icon: "rook",
    at: [11, -1],
    parents: ["speed-bishop"],
    levels: gold(span(4, 3.4, 7.4)),
    effect: fx("armySpeed", [0.88, 0.77, 0.68, 0.6], "rook"),
  },
  {
    id: "speed-queen",
    name: "Queen Raid",
    flavour: "In, out, three pieces down. She is home before the tea gets cold.",
    icon: "queen",
    at: [12, -2],
    parents: ["speed-rook"],
    levels: gold(at(6.0), at(6.6), at(6.95), at(7.6)),
    effect: fx("armySpeed", [0.85, 0.75, 0.66, 0.58], "queen"),
  },
  {
    id: "haste",
    name: "Time Pressure",
    flavour: "Every piece moves as if the flag were about to fall.",
    icon: "hourglass",
    at: [8, -2],
    parents: ["speed-knight"],
    levels: gold(span(10, 3.4, 7.9)),
    effect: fx("armyHaste", [0.93, 0.87, 0.81, 0.76, 0.71, 0.66, 0.62, 0.58, 0.55, 0.52]),
  },
  {
    id: "queensGambit",
    name: "Queen's Gambit",
    flavour: "Offered on move two, accepted by every piece in your army.",
    icon: "queen",
    at: [14, 0],
    parents: ["promotion"],
    levels: [tr(3), tr(6), tr(10), tr(15)],
    effect: fx("armyMult", [1.25, 1.5, 1.75, 2]),
  },
  {
    id: "alekhinesGun",
    name: "Alekhine's Gun",
    flavour: "Queen behind two rooks. The queen does the shooting.",
    icon: "coach",
    at: [13, 1],
    parents: ["power-rook"],
    levels: [tr(2), tr(5), tr(8)],
    effect: fx("armyPower", [1.5, 2, 3], "queen"),
  },
  {
    id: "deepBlue",
    name: "Deep Blue",
    flavour: "Never sleeps, never blunders, never asks for overtime pay.",
    icon: "moon",
    at: [10, -2],
    parents: ["haste"],
    levels: [tr(2), tr(4), tr(6)],
    effect: fx("armyHaste", [0.9, 0.8, 0.7]),
  },
]);

const KING = branch("king", [
  {
    id: "sharpAttack",
    name: "Sharp Attack",
    flavour: "Against a boss every hit counts a little more.",
    icon: "swords",
    at: [2, 0],
    parents: ["king"],
    levels: gold(first(8), span(12, 1.2, 7.6)),
    effect: fx("bossDamage", pow(1.06, 13)),
  },
  {
    id: "prophylaxis",
    name: "Prophylaxis",
    flavour: "Stop the threat before it exists. Or at least a little later.",
    icon: "shield",
    at: [4, 0],
    parents: ["sharpAttack"],
    levels: gold(span(5, 1.1, 5.6)),
    effect: fx("checkWindow", [200, 400, 600, 800, 1_000]),
  },
  {
    id: "fortress",
    name: "Fortress",
    flavour: "Hold the walls and the clock runs slower for you.",
    icon: "fuse",
    at: [6, 0],
    parents: ["prophylaxis"],
    levels: gold(span(5, 1.2, 7.3)),
    effect: fx("clockTime", [3_000, 6_000, 9_000, 12_000, 15_000]),
  },
  {
    id: "luft",
    name: "Luft",
    flavour: "Give the king some air. A missed check stings less.",
    icon: "heart",
    at: [5, 1],
    parents: ["prophylaxis"],
    levels: gold(span(4, 3.4, 5.8)),
    effect: fx("missBurn", [750, 1_250, 1_750, 2_250]),
  },
  {
    id: "castling",
    name: "Castling",
    flavour: "Tuck the king away. The first check bounces off the rook.",
    icon: "castle",
    at: [5, -1],
    parents: ["prophylaxis"],
    levels: gold(at(3.3), at(5.4)),
    effect: fx("castling", [1, 2]),
  },
  {
    id: "opposition",
    name: "Opposition",
    flavour: "Kings face to face, one square apart. Whoever blinks loses more guard.",
    icon: "swords",
    at: [8, 0],
    parents: ["fortress"],
    levels: gold(span(10, 2.3, 7.6)),
    effect: fx("bossDamage", pow(1.05, 10)),
  },
  {
    id: "timeControl",
    name: "Time Control",
    flavour: "Forty moves in two hours. Or, today, a few more seconds.",
    icon: "hourglass",
    at: [7, 1],
    parents: ["luft"],
    levels: gold(span(5, 3.3, 5.8)),
    effect: fx("clockTime", [2_000, 3_000, 4_000, 5_000, 6_000]),
  },
  {
    id: "kingWalk",
    name: "King Walk",
    flavour: "A stroll across the board in the middle of a fight. The clock waits.",
    icon: "fuse",
    at: [7, -1],
    parents: ["castling"],
    levels: gold(span(3, 4.3, 7.4)),
    effect: fx("clockTime", [3_000, 6_000, 9_000]),
  },
  {
    id: "triangulation",
    name: "Triangulation",
    flavour: "Three squares to lose a tempo and win half a second.",
    icon: "shield",
    at: [9, 1],
    parents: ["timeControl"],
    levels: gold(at(3.4), at(6.4)),
    effect: fx("checkWindow", [250, 500]),
  },
  {
    id: "breakthrough",
    name: "Breakthrough",
    flavour: "Sacrifice two pawns so the third one gets through. Bosses hate it.",
    icon: "swords",
    at: [10, 0],
    parents: ["opposition"],
    levels: gold(span(4, 4.4, 7.5)),
    effect: fx("bossDamage", pow(1.06, 4)),
  },
  {
    id: "perpetual",
    name: "Perpetual Check",
    flavour: "Check, check, check. Eventually even the boss gets bored.",
    icon: "shield",
    at: [9, -1],
    parents: ["kingWalk"],
    levels: gold(at(6.2), at(6.9), at(6.97), at(7.4)),
    effect: fx("missBurn", [500, 700, 850, 1_000]),
  },
  {
    id: "kingHunt",
    name: "King Hunt",
    flavour: "Drag the enemy king across the board. Bring snacks.",
    icon: "trophy",
    at: [12, 0],
    parents: ["breakthrough"],
    levels: [tr(3), tr(6), tr(10)],
    effect: fx("bossDamage", [1.2, 1.4, 1.6]),
  },
  {
    id: "laskerDefence",
    name: "Lasker Defence",
    flavour: "Twenty-seven years as champion. He knew how to make a clock last.",
    icon: "fuse",
    at: [11, 1],
    parents: ["triangulation"],
    levels: [tr(2), tr(5), tr(8)],
    effect: fx("clockTime", [5_000, 10_000, 15_000]),
  },
  {
    id: "berlinWall",
    name: "Berlin Wall",
    flavour: "So solid it ended a world title reign. One more check bounces off.",
    icon: "castle",
    at: [11, -1],
    parents: ["perpetual"],
    levels: [tr(6)],
    effect: fx("castling", [1]),
  },
]);

/** The crown: Mastery nodes on the three borders above the king (two cells from him). */
const CROWN = branch("king", [
  {
    id: "coronation",
    name: "Coronation",
    flavour: "Long live the king, a little richer every season.",
    icon: "crown",
    at: [0, -2],
    global: true,
    parents: ["king"],
    levels: [tr(3), tr(5), tr(8), tr(12), tr(16)],
    effect: fx("seasonBonus", [0.1, 0.2, 0.3, 0.4, 0.5]),
  },
  {
    id: "royalTreasury",
    name: "Royal Treasury",
    flavour: "The crown jewels, pawned for a head start.",
    icon: "coinStack",
    at: [-3, -1],
    global: true,
    parents: ["king"],
    levels: [tr(2), tr(4), tr(8), tr(12)],
    effect: fx("startGold", [500, 5_000, 50_000, 500_000]),
  },
  {
    id: "divineRight",
    name: "Divine Right",
    flavour: "Your hand and your army hit harder. Nobody dares to ask why.",
    icon: "crown",
    at: [3, -1],
    global: true,
    parents: ["king"],
    levels: [tr(2), tr(4), tr(6), tr(9), tr(12)],
    effect: fx("allPower", [1.1, 1.2, 1.21, 1.22, 1.23]),
  },
]);

const ALL = [...ROOT, ...PAWN, ...KNIGHT, ...BISHOP, ...ROOK, ...QUEEN, ...KING, ...CROWN];

/** Every node id of the tree. */
export type NodeId = (typeof ALL)[number]["id"];

/** The whole tree, root first, then the branches in table order and the crown. */
export const TREE: readonly NodeDef[] = ALL as unknown as NodeDef[];

export const NODE_IDS: readonly NodeId[] = TREE.map((n) => n.id);
export const ROOT_ID: NodeId = "king";

/** The recruit node of each army kind (its level is the number of pieces of that kind). */
export const RECRUIT_NODE: Readonly<Record<PieceId, NodeId>> = {
  pawn: "recruit-pawn",
  knight: "recruit-knight",
  bishop: "recruit-bishop",
  rook: "recruit-rook",
  queen: "recruit-queen",
};

const BY_ID = new Map<string, NodeDef>(TREE.map((n) => [n.id, n]));
const CHILDREN = new Map<string, NodeDef[]>();
for (const n of TREE) for (const p of n.parents) CHILDREN.set(p, [...(CHILDREN.get(p) ?? []), n]);

export function isNodeId(value: unknown): value is NodeId {
  return typeof value === "string" && BY_ID.has(value);
}

export function nodeById(id: NodeId): NodeDef {
  return BY_ID.get(id)!;
}

/** Nodes that have `id` among their parents. */
export function childrenOf(id: NodeId): readonly NodeDef[] {
  return CHILDREN.get(id) ?? [];
}

/** Screen position in node spacings (neighbours are 1 apart, 60° geometry exact). */
export function nodeCentre(node: Pick<NodeDef, "x" | "y">): { cx: number; cy: number } {
  return { cx: node.x / 2, cy: (node.y * Math.sqrt(3)) / 2 };
}

/** Hex distance between two cells of the doubled grid. */
export function hexDistance(a: Pick<NodeDef, "x" | "y">, b: Pick<NodeDef, "x" | "y">): number {
  const dx = Math.abs(a.x - b.x);
  const dy = Math.abs(a.y - b.y);
  return dy + Math.max(0, (dx - dy) / 2);
}
