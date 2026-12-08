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
// rotated into place by 60° steps. Prices are written in checkmates' worth of a league's base
// prize money (`lv(mates, league)`; the league is also that level's lock), Mastery prices in
// Trophies (`tr(n)`). Version 4 kept every cell, edge and icon of version 3.1 and re-pointed the
// effects; names, effects and prices are provisional (the economy task tunes them).
import { FINAL_LEAGUE, PRIZE } from "./constants";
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
  | "mastersHand"
  | "ghostHand"
  // Knight: tricks and luck
  | "fork"
  | "skewer"
  | "discovered"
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
  format: EffectFormat;
  /** Per piece (`recruit`, `armyPower`, `armySpeed`): the node's `effect.piece` says which. */
  perPiece?: boolean;
}

export const EFFECTS: Readonly<Record<EffectKind, EffectSpec>> = {
  handPower: { mode: "add", base: 1, label: "Hand power", format: "number" },
  handMult: { mode: "mult", base: 1, label: "Hand strength", format: "times" },
  holdRate: { mode: "add", base: 0, label: "Hits per second while held", format: "perSecond" },
  reach: { mode: "add", base: 0, label: "Neighbours take", format: "percent" },
  mastersHand: { mode: "add", base: 0, label: "Hand gets of army damage/s", format: "percent" },
  ghostHand: { mode: "add", base: 0, label: "Ghost hits per second", format: "perSecond" },
  fork: { mode: "add", base: 0, label: "Fork: extra pieces hit", format: "number" },
  skewer: { mode: "add", base: 0, label: "Skewer: the piece behind takes", format: "percent" },
  discovered: { mode: "add", base: 0, label: "Discovered Attack after a capture", format: "times" },
  zwischenzug: { mode: "add", base: 0, label: "Hits that land twice", format: "percent" },
  brilliantChance: { mode: "add", base: 0.03, label: "Brilliant chance", format: "percent" },
  brilliantPower: { mode: "add", base: 2, label: "Brilliant power", format: "times" },
  immortalChance: { mode: "add", base: 0.01, label: "Immortal checkmate chance", format: "percent" },
  goldenChance: { mode: "add", base: 0, label: "Golden piece chance", format: "percent" },
  incidentRate: { mode: "add", base: 0, label: "Incidents come sooner", format: "percent" },
  blitzTime: { mode: "add", base: 0, label: "Extra Blitz time", format: "seconds" },
  captureGold: { mode: "mult", base: 1, label: "Capture gold", format: "times" },
  prizeMult: { mode: "mult", base: 1, label: "Prize money", format: "times" },
  sponsors: { mode: "add", base: 0, label: "Sponsor money per second", format: "percent" },
  tempoCap: { mode: "add", base: 0, label: "Gold at full Tempo", format: "times" },
  tempoCool: { mode: "add", base: 0, label: "Tempo cools slower", format: "percent" },
  goldenValue: { mode: "add", base: 10, label: "Golden pieces pay", format: "times" },
  offlineRate: { mode: "add", base: 0.5, label: "Play while away", format: "percent" },
  simul: { mode: "add", base: 1, label: "Boards at once", format: "number" },
  simulMult: { mode: "mult", base: 1, label: "Boards at once", format: "times" },
  rematchTime: { mode: "mult", base: 900, label: "Rematch wait", format: "seconds" },
  exposeAt: { mode: "add", base: 0, label: "King exposed with pieces left", format: "number" },
  gambit: { mode: "add", base: 0, label: "Black starts with less guard", format: "percent" },
  coaches: { mode: "add", base: 0, label: "Coaches", format: "number" },
  coachShare: { mode: "add", base: 0.25, label: "Coach share of your army", format: "percent" },
  recruit: { mode: "add", base: 0, label: "Pieces in your army", format: "number", perPiece: true },
  armyPower: { mode: "mult", base: 1, label: "Strike power", format: "times", perPiece: true },
  armySpeed: { mode: "mult", base: 1, label: "Move time", format: "times", perPiece: true },
  armyHaste: { mode: "mult", base: 1, label: "Move time of every piece", format: "times" },
  promotion: { mode: "add", base: 0, label: "Pawns promote to queens", format: "onOff" },
  teamwork: { mode: "add", base: 0, label: "Army power per white piece", format: "percent" },
  armyMult: { mode: "mult", base: 1, label: "Army power", format: "times" },
  clockTime: { mode: "add", base: 0, label: "Extra clock time", format: "seconds" },
  checkWindow: { mode: "add", base: 0, label: "Longer CHECK! ring", format: "seconds" },
  missBurn: { mode: "add", base: 0, label: "Missed checks burn less", format: "seconds" },
  castling: { mode: "add", base: 0, label: "Checks parried for you", format: "number" },
  bossDamage: { mode: "mult", base: 1, label: "Damage against bosses", format: "times" },
  seasonBonus: { mode: "add", base: 0, label: "Season bonus per season", format: "percent" },
  startGold: { mode: "add", base: 0, label: "Gold at a season's start", format: "gold" },
  allPower: { mode: "mult", base: 1, label: "Hand and army power", format: "times" },
};

export const EFFECT_KINDS = Object.keys(EFFECTS) as EffectKind[];

export interface NodeEffect {
  kind: EffectKind;
  /** For per-piece kinds. */
  piece?: PieceId;
  /** Contribution at level 1, 2, …: one value per level. */
  values: readonly number[];
}

// ----- levels --------------------------------------------------------------------------------

export type Currency = "gold" | "trophies";

export interface NodeLevel {
  cost: number;
  currency: Currency;
  /** League needed to buy this level (0 = none). */
  league: number;
}

/** Price scale of gold levels per league (tuning knob, provisional). */
export const LEVEL_PRICE_SCALE: readonly number[] = [1.8, 1.8, 3.9, 9.4, 42, 58, 170, 207];

/** A gold level: `mates` checkmates' worth of the base prize of `league`, which it also needs. */
function lv(mates: number, league: number): NodeLevel {
  const l = Math.min(league, FINAL_LEAGUE);
  return { cost: roundPrice(mates * PRIZE[l] * LEVEL_PRICE_SCALE[l]), currency: "gold", league };
}

/** Prices keep two significant digits (7.2 → 7, 1,474 → 1,500). */
export function roundPrice(cost: number): number {
  if (!(cost > 0)) return 0;
  const step = Math.pow(10, Math.max(0, Math.floor(Math.log10(cost)) - 1));
  return Math.max(1, Math.round(cost / step) * step);
}

/** A Mastery level: `n` Trophies. */
function tr(n: number): NodeLevel {
  return { cost: n, currency: "trophies", league: 0 };
}

const pow = (f: number, n: number) => Array.from({ length: n }, (_, i) => Math.pow(f, i + 1));
const count = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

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
    levels: [lv(1, 0), lv(3, 0), lv(12, 1), lv(40, 2), lv(100, 3), lv(200, 4), lv(220, 5), lv(850, 6), lv(1_100, 7)],
    effect: fx("handPower", [1, 2, 3, 5, 8, 12, 18, 25, 35]),
  },
  {
    id: "touchMove",
    name: "Touch-Move",
    flavour: "Hold the button on a piece and keep hitting. You touched it, you take it.",
    icon: "hand",
    at: [4, 0],
    parents: ["chisel"],
    levels: [lv(1.5, 0), lv(10, 1), lv(25, 2), lv(50, 3)],
    effect: fx("holdRate", [2, 2.5, 3, 4]),
  },
  {
    id: "doubledPawns",
    name: "Long Reach",
    flavour: "Your sleeve knocks over the neighbours too. Entirely by accident.",
    icon: "spark",
    at: [6, 0],
    parents: ["touchMove"],
    levels: [lv(8, 1), lv(25, 2), lv(60, 3), lv(120, 4), lv(170, 5)],
    effect: fx("reach", [0.05, 0.1, 0.15, 0.2, 0.25]),
  },
  {
    id: "second",
    name: "Ghost Hand",
    flavour: "Every grandmaster has a second. Yours takes pieces while you think.",
    icon: "apprentice",
    at: [5, 1],
    parents: ["touchMove"],
    levels: [lv(10, 1), lv(30, 2), lv(60, 3), lv(120, 4), lv(180, 5)],
    effect: fx("ghostHand", [0.5, 1, 1.5, 2, 3]),
  },
  {
    id: "pawnStorm",
    name: "Pawn Storm",
    flavour: "Push everything forward and hope nobody asks about the plan.",
    icon: "hand",
    at: [5, -1],
    parents: ["touchMove"],
    levels: [lv(20, 1), lv(60, 2), lv(150, 4), lv(310, 6)],
    effect: fx("handMult", [1.25, 1.5, 1.75, 2]),
  },
  {
    id: "tripledPawns",
    name: "Wide Reach",
    flavour: "Three on one file. Structurally awful, tactically excellent.",
    icon: "spark",
    at: [8, 0],
    parents: ["doubledPawns"],
    levels: [lv(40, 2), lv(150, 4), lv(340, 6)],
    effect: fx("reach", [0.05, 0.1, 0.15]),
  },
  {
    id: "bulletChess",
    name: "Bullet Chess",
    flavour: "One minute on the clock, sixty hits on the board.",
    icon: "apprentice",
    at: [7, 1],
    parents: ["second"],
    levels: [lv(40, 2), lv(80, 3), lv(150, 4), lv(230, 5), lv(540, 6)],
    effect: fx("ghostHand", [0.5, 1, 1.5, 2, 3]),
  },
  {
    id: "pawnMajority",
    name: "Pawn Majority",
    flavour: "More pawns on one side. Mathematically, that is a plan.",
    icon: "chisel",
    at: [7, -1],
    parents: ["pawnStorm"],
    levels: [lv(60, 2), lv(150, 3), lv(250, 5), lv(610, 7)],
    effect: fx("handPower", [2, 4, 8, 12]),
  },
  {
    id: "passedPawn",
    name: "Master's Hand",
    flavour: "Watch your army long enough and your hand learns its moves.",
    icon: "spark",
    at: [10, 0],
    parents: ["tripledPawns"],
    levels: [lv(100, 3), lv(200, 4), lv(420, 5), lv(1_100, 6)],
    effect: fx("mastersHand", [0.005, 0.01, 0.015, 0.025]),
  },
  {
    id: "kibitzer",
    name: "Kibitzer",
    flavour: "Watches every move, comments on all of them, occasionally takes one.",
    icon: "apprentice",
    at: [9, 1],
    parents: ["bulletChess"],
    levels: [lv(100, 3), lv(260, 5), lv(690, 7)],
    effect: fx("ghostHand", [1, 2, 3]),
  },
  {
    id: "hangingPawns",
    name: "Hanging Pawns",
    flavour: "Attacked from every side and still hitting back.",
    icon: "hand",
    at: [8, 2],
    parents: ["bulletChess"],
    levels: [lv(150, 3), lv(440, 5), lv(1_300, 7)],
    effect: fx("handMult", [1.25, 1.5, 2]),
  },
  {
    id: "isolani",
    name: "Isolani",
    flavour: "Alone on its file, and it works harder for it.",
    icon: "chisel",
    at: [9, -1],
    parents: ["pawnMajority"],
    levels: [lv(200, 4), lv(590, 6), lv(2_500, 7)],
    effect: fx("handPower", [10, 20, 40]),
  },
  {
    id: "backwardPawn",
    name: "Backward Pawn",
    flavour: "Falls behind, then simply refuses to let go.",
    icon: "hand",
    at: [8, -2],
    parents: ["pawnMajority"],
    levels: [lv(100, 3), lv(270, 5)],
    effect: fx("holdRate", [0.5, 1]),
  },
  {
    id: "masterTouch",
    name: "Grandmaster's Touch",
    flavour: "Every pawn dreams of promotion. Your hand already plays like a queen.",
    icon: "queen",
    at: [12, 0],
    parents: ["passedPawn"],
    levels: [tr(3), tr(6), tr(10)],
    effect: fx("mastersHand", [0.005, 0.01, 0.02]),
  },
  {
    id: "prodigy",
    name: "Child Prodigy",
    flavour: "Hits at the level of a twelve-year-old grandmaster. Ask for ID.",
    icon: "apprentice",
    at: [11, 1],
    parents: ["kibitzer"],
    levels: [tr(3), tr(6), tr(10)],
    effect: fx("ghostHand", [1, 2, 4]),
  },
  {
    id: "underpromotion",
    name: "Underpromotion",
    flavour: "Choosing the knight over the queen. Showing off, mostly.",
    icon: "knight",
    at: [10, -2],
    parents: ["backwardPawn"],
    levels: [tr(2), tr(5), tr(8)],
    effect: fx("handMult", [1.25, 1.5, 2]),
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
    levels: [lv(1, 0), lv(15, 1), lv(100, 3)],
    effect: fx("fork", [1, 2, 3]),
  },
  {
    id: "goldenSet",
    name: "Golden Set",
    flavour: "Some of their pieces are gilded. Take those first.",
    icon: "star",
    at: [4, 0],
    parents: ["fork"],
    levels: [lv(12, 1), lv(40, 2), lv(100, 3), lv(1_100, 5), lv(3_300, 7)],
    effect: fx("goldenChance", [0.02, 0.04, 0.06, 0.08, 0.1]),
  },
  {
    id: "immortalGame",
    name: "The Immortal Game",
    flavour: "Anderssen gave away both rooks and his queen. You only give away gold.",
    icon: "immortal",
    at: [6, 0],
    parents: ["goldenSet"],
    levels: [lv(100, 3), lv(200, 4), lv(2_600, 5), lv(6_100, 6)],
    effect: fx("immortalChance", [0.01, 0.02, 0.03, 0.04]),
  },
  {
    id: "knightErrant",
    name: "Knight Errant",
    flavour: "Wanders the board looking for trouble, and finds it sooner.",
    icon: "horseshoe",
    at: [5, 1],
    parents: ["goldenSet"],
    levels: [lv(40, 2), lv(80, 3), lv(150, 4), lv(290, 5)],
    effect: fx("incidentRate", [0.1, 0.2, 0.3, 0.4]),
  },
  {
    id: "doubleCheck",
    name: "Double Check",
    flavour: "Two checks in one move. The king has no good answer, and neither has his accountant.",
    icon: "fork",
    at: [5, -1],
    parents: ["goldenSet"],
    levels: [lv(20, 2), lv(60, 3), lv(150, 4)],
    effect: fx("brilliantChance", [0.01, 0.02, 0.03]),
  },
  {
    id: "windmill",
    name: "Windmill",
    flavour: "Check, capture, check, capture. Repeat until rich.",
    icon: "star",
    at: [8, 0],
    parents: ["immortalGame"],
    levels: [lv(150, 3), lv(3_000, 5), lv(4_900, 7)],
    effect: fx("brilliantPower", [0.5, 1, 1.5]),
  },
  {
    id: "timeScramble",
    name: "Time Scramble",
    flavour: "Both flags hanging, nobody blinking. Blitz lasts longer.",
    icon: "hourglass",
    at: [7, 1],
    parents: ["knightErrant"],
    levels: [lv(60, 2), lv(150, 3), lv(300, 4), lv(830, 5)],
    effect: fx("blitzTime", [5_000, 10_000, 15_000, 20_000]),
  },
  {
    id: "armageddon",
    name: "Armageddon",
    flavour: "Draw odds for Black, gold leaf for everyone.",
    icon: "clover",
    at: [9, 1],
    parents: ["timeScramble"],
    levels: [lv(100, 3), lv(310, 5), lv(1_200, 6)],
    effect: fx("goldenChance", [0.02, 0.04, 0.06]),
  },
  {
    id: "outpost",
    name: "Outpost",
    flavour: "A safe square deep in enemy land. Trouble likes to visit.",
    icon: "horseshoe",
    at: [8, 2],
    parents: ["timeScramble"],
    levels: [lv(200, 4), lv(650, 6)],
    effect: fx("incidentRate", [0.1, 0.2]),
  },
  {
    id: "skewer",
    name: "Skewer",
    flavour: "Hit the big piece, then the one hiding behind it on the file.",
    icon: "puzzle",
    at: [7, -1],
    parents: ["doubleCheck"],
    levels: [lv(40, 2), lv(100, 3), lv(200, 4), lv(470, 5)],
    effect: fx("skewer", [0.25, 0.5, 0.75, 1]),
  },
  {
    id: "discovered",
    name: "Discovered Attack",
    flavour: "Take one piece and the line behind it opens on another.",
    icon: "puzzle",
    at: [9, -1],
    parents: ["skewer"],
    levels: [lv(60, 3), lv(150, 4), lv(380, 6)],
    effect: fx("discovered", [1, 2, 3]),
  },
  {
    id: "zwischenzug",
    name: "Zwischenzug",
    flavour: "An in-between move nobody saw coming. Twice.",
    icon: "thaw",
    at: [8, -2],
    parents: ["skewer"],
    levels: [lv(60, 3), lv(150, 4), lv(320, 5)],
    effect: fx("zwischenzug", [0.05, 0.1, 0.15]),
  },
  {
    id: "swindle",
    name: "Swindle",
    flavour: "Lost position, won game. Nobody needs to know how.",
    icon: "clover",
    at: [10, 0],
    parents: ["windmill"],
    levels: [lv(3_800, 5), lv(7_800, 7)],
    effect: fx("brilliantChance", [0.01, 0.02]),
  },
  {
    id: "evergreen",
    name: "The Evergreen Game",
    flavour: "Anderssen again. Some players never stop showing off.",
    icon: "immortal",
    at: [12, 0],
    parents: ["swindle"],
    levels: [tr(3), tr(6), tr(10)],
    effect: fx("immortalChance", [0.01, 0.02, 0.03]),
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
    effect: fx("brilliantChance", [0.01, 0.02, 0.03]),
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
    levels: [
      lv(1, 0),
      lv(25, 1),
      lv(60, 2),
      lv(100, 2),
      lv(100, 3),
      lv(200, 3),
      lv(150, 4),
      lv(300, 4),
      lv(1_200, 5),
      lv(4_400, 5),
      lv(2_000, 6),
      lv(7_000, 6),
      lv(3_500, 7),
      lv(6_700, 7),
      lv(16_000, 7),
    ],
    effect: fx("captureGold", pow(1.4, 15)),
  },
  {
    id: "sponsors",
    name: "Sponsors",
    flavour: "Your name on a chessboard-patterned shirt. They pay by the second, even at the gate.",
    icon: "sponsor",
    at: [4, 0],
    parents: ["bounty"],
    levels: [lv(1.5, 0), lv(20, 1), lv(60, 2), lv(150, 3), lv(1_400, 5)],
    effect: fx("sponsors", [0.05, 0.1, 0.15, 0.2, 0.3]),
  },
  {
    id: "bishopPair",
    name: "Prize Money",
    flavour: "The tournament pays more if you keep winning. Shocking.",
    icon: "coinStack",
    at: [6, 0],
    parents: ["sponsors"],
    levels: [lv(30, 1), lv(50, 2), lv(150, 3), lv(300, 4), lv(4_000, 6), lv(8_500, 7), lv(20_000, 7)],
    effect: fx("prizeMult", pow(1.4, 7)),
  },
  {
    id: "exchange",
    name: "The Exchange",
    flavour: "Give a little, take a little, keep a little more.",
    icon: "discount",
    at: [5, 1],
    parents: ["sponsors"],
    levels: [lv(15, 1), lv(50, 2), lv(150, 3), lv(300, 4)],
    effect: fx("captureGold", [1.1, 1.2, 1.35, 1.5]),
  },
  {
    id: "fianchetto",
    name: "Fianchetto",
    flavour: "Bishop on the long diagonal, Tempo on the long payroll.",
    icon: "flame",
    at: [5, -1],
    parents: ["sponsors"],
    levels: [lv(20, 1), lv(80, 2), lv(200, 4), lv(3_000, 6)],
    effect: fx("tempoCap", [0.25, 0.5, 0.75, 1]),
  },
  {
    id: "goodBishop",
    name: "Good Bishop",
    flavour: "Unblocked, unbothered, and it knows a gilded piece when it sees one.",
    icon: "discount",
    at: [7, 1],
    parents: ["exchange"],
    levels: [lv(40, 2), lv(150, 4), lv(710, 6)],
    effect: fx("goldenValue", [5, 10, 20]),
  },
  {
    id: "badBishop",
    name: "Bad Bishop",
    flavour: "Blocked by its own pawns, but a terror at the prize-giving.",
    icon: "discount",
    at: [8, 0],
    parents: ["bishopPair"],
    levels: [lv(150, 3), lv(300, 4), lv(880, 5)],
    effect: fx("prizeMult", [1.2, 1.4, 1.6]),
  },
  {
    id: "longDiagonal",
    name: "Long Diagonal",
    flavour: "From a1 to h8, sponsors queue all the way.",
    icon: "sponsor",
    at: [7, -1],
    parents: ["fianchetto"],
    levels: [lv(100, 3), lv(1_600, 5), lv(3_800, 7)],
    effect: fx("sponsors", [0.1, 0.2, 0.3]),
  },
  {
    id: "oppositeBishops",
    name: "Opposite Bishops",
    flavour: "Drawish on the board, busy while you are away.",
    icon: "discount",
    at: [9, 1],
    parents: ["goodBishop"],
    levels: [lv(340, 5), lv(780, 7)],
    effect: fx("offlineRate", [0.15, 0.3]),
  },
  {
    id: "colourComplex",
    name: "Colour Complex",
    flavour: "Every dark square is a gold square if you squint.",
    icon: "coin",
    at: [8, 2],
    parents: ["goodBishop"],
    levels: [lv(200, 4), lv(5_000, 5), lv(11_000, 6), lv(7_300, 7), lv(17_000, 7)],
    effect: fx("captureGold", [1.1, 1.2, 1.3, 1.45, 1.6]),
  },
  {
    id: "xray",
    name: "X-Ray",
    flavour: "Sees through the pieces, straight into the prize fund.",
    icon: "coinStack",
    at: [10, 0],
    parents: ["badBishop"],
    levels: [lv(8_000, 6), lv(14_000, 6), lv(12_000, 7), lv(22_000, 7), lv(30_000, 7)],
    effect: fx("prizeMult", [1.1, 1.2, 1.3, 1.45, 1.6]),
  },
  {
    id: "pin",
    name: "Pin",
    flavour: "Pinned to the board, and your Tempo stays pinned too.",
    icon: "coin",
    at: [9, -1],
    parents: ["longDiagonal"],
    levels: [lv(1_800, 5), lv(5_300, 6), lv(12_000, 6)],
    effect: fx("tempoCool", [0.2, 0.4, 0.6]),
  },
  {
    id: "patron",
    name: "The Patron",
    flavour: "Hit the big sponsor, then the small one standing behind him.",
    icon: "sponsor",
    at: [8, -2],
    parents: ["longDiagonal"],
    levels: [lv(3_400, 5), lv(9_200, 6), lv(5_300, 7), lv(19_000, 7)],
    effect: fx("sponsors", [0.1, 0.2, 0.3, 0.4]),
  },
  {
    id: "patronage",
    name: "Patronage",
    flavour: "A rich uncle who loves chess. Everyone should have one.",
    icon: "trophy",
    at: [12, 0],
    parents: ["xray"],
    levels: [tr(3), tr(6), tr(10)],
    effect: fx("prizeMult", [1.2, 1.4, 1.6]),
  },
  {
    id: "cathedral",
    name: "Cathedral",
    flavour: "Built by bishops, for bishops, in gold leaf. A miracle.",
    icon: "bishop",
    at: [11, 1],
    parents: ["oppositeBishops"],
    levels: [tr(2), tr(5), tr(8)],
    effect: fx("goldenValue", [5, 10, 15]),
  },
  {
    id: "bishopsOpening",
    name: "Bishop's Opening",
    flavour: "An old opening with old money behind it.",
    icon: "sponsor",
    at: [11, -1],
    parents: ["pin"],
    levels: [tr(2), tr(5), tr(8)],
    effect: fx("sponsors", [0.1, 0.2, 0.3]),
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
    levels: [lv(1, 0), lv(12, 1), lv(30, 2), lv(100, 3), lv(150, 4), lv(250, 4)],
    effect: fx("rematchTime", [0.85, 0.72, 0.6, 0.5, 0.42, 0.35]),
  },
  {
    id: "tables",
    name: "Gambit",
    flavour: "They give up a little guard to open the game. You accept.",
    icon: "tables",
    at: [4, 0],
    parents: ["clocks"],
    levels: [lv(15, 1), lv(40, 2), lv(100, 3), lv(150, 4), lv(490, 5)],
    effect: fx("gambit", [0.05, 0.1, 0.15, 0.2, 0.25]),
  },
  {
    id: "queue",
    name: "Simul",
    flavour: "Two boards, one opponent each. Nobody notices you only watch one.",
    icon: "queue",
    at: [6, 0],
    parents: ["tables"],
    levels: [lv(10, 2), lv(25, 2), lv(60, 3), lv(120, 3), lv(150, 4), lv(300, 4), lv(400, 5), lv(800, 5), lv(1_000, 6), lv(2_000, 6), lv(1_500, 7), lv(3_000, 7)],
    effect: fx("simul", [3, 6, 10, 15, 22, 32, 48, 72, 110, 160, 230, 320]),
  },
  {
    id: "backRank",
    name: "Back-Rank Weakness",
    flavour: "The king never made luft. His guards leave him alone sooner.",
    icon: "flame",
    at: [5, 1],
    parents: ["tables"],
    levels: [lv(20, 1), lv(60, 2), lv(150, 3)],
    effect: fx("exposeAt", [1, 2, 3]),
  },
  {
    id: "openFile",
    name: "Open File",
    flavour: "Nothing in the way. Rooks love that, and so do clocks.",
    icon: "rook",
    at: [5, -1],
    parents: ["tables"],
    levels: [lv(25, 1), lv(200, 4), lv(1_500, 6)],
    effect: fx("rematchTime", [0.9, 0.8, 0.7]),
  },
  {
    id: "initiative",
    name: "Initiative",
    flavour: "Keep attacking and they never get set up properly.",
    icon: "flame",
    at: [7, 1],
    parents: ["backRank"],
    levels: [lv(60, 2), lv(200, 4), lv(4_600, 6)],
    effect: fx("gambit", [0.05, 0.1, 0.15]),
  },
  {
    id: "increment",
    name: "Increment",
    flavour: "Two seconds per move, none of them spent shaking hands.",
    icon: "hourglass",
    at: [9, 1],
    parents: ["initiative"],
    levels: [lv(80, 3), lv(250, 4), lv(1_000, 6)],
    effect: fx("rematchTime", [0.9, 0.8, 0.7]),
  },
  {
    id: "zeitnot",
    name: "Zeitnot",
    flavour: "In time trouble even guards forget their king.",
    icon: "flame",
    at: [8, 2],
    parents: ["initiative"],
    levels: [lv(100, 3), lv(2_000, 5)],
    effect: fx("exposeAt", [1, 2]),
  },
  {
    id: "coaches",
    name: "Coaches",
    flavour: "Each one plays his own small board beside yours. They also want coffee.",
    icon: "tables",
    at: [8, 0],
    parents: ["queue"],
    levels: [lv(40, 3), lv(100, 3), lv(100, 4), lv(250, 4), lv(300, 5), lv(1_000, 6), lv(800, 7)],
    effect: fx("coaches", count(7)),
  },
  {
    id: "battery",
    name: "Battery",
    flavour: "Two rooks lined up. The coaches copy the trick.",
    icon: "rook",
    at: [7, -1],
    parents: ["openFile"],
    levels: [lv(80, 4), lv(380, 5), lv(1_500, 7)],
    effect: fx("coachShare", [0.05, 0.1, 0.15]),
  },
  {
    id: "headCoach",
    name: "Head Coach",
    flavour: "He used to run the factory floor. Now he runs the coaches.",
    icon: "queue",
    at: [9, -1],
    parents: ["battery"],
    levels: [lv(400, 5), lv(1_000, 6), lv(1_000, 7)],
    effect: fx("coachShare", [0.1, 0.2, 0.3]),
  },
  {
    id: "connectedRooks",
    name: "Connected Rooks",
    flavour: "They protect each other and split the boards. Unlike most colleagues.",
    icon: "tables",
    at: [10, 0],
    parents: ["coaches"],
    levels: [lv(200, 4), lv(2_300, 6), lv(4_700, 7)],
    effect: fx("simul", [2, 5, 10]),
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
    effect: fx("coachShare", [0.05, 0.1, 0.2]),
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
    icon: "overtime",
    at: [2, 0],
    parents: ["king"],
    levels: [lv(1.5, 0), lv(3, 0), lv(6, 0), lv(12, 1), lv(25, 1), lv(25, 2), lv(50, 2), lv(100, 2)],
    effect: fx("recruit", count(8), "pawn"),
  },
  {
    id: "recruit-knight",
    name: "Recruit Knights",
    flavour: "They jump over everyone in the queue. Nobody minds, they are horses.",
    icon: "tools",
    at: [4, 0],
    parents: ["recruit-pawn"],
    levels: [lv(10, 1), lv(30, 1)],
    effect: fx("recruit", count(2), "knight"),
  },
  {
    id: "recruit-bishop",
    name: "Recruit Bishops",
    flavour: "One for the light squares, one for the dark. Neither talks to the other.",
    icon: "tools",
    at: [6, 0],
    parents: ["recruit-knight"],
    levels: [lv(8, 2), lv(25, 2)],
    effect: fx("recruit", count(2), "bishop"),
  },
  {
    id: "recruit-rook",
    name: "Recruit Rooks",
    flavour: "Heavy pieces, heavy fees, straight lines only.",
    icon: "tools",
    at: [8, 0],
    parents: ["recruit-bishop"],
    levels: [lv(10, 3), lv(30, 3)],
    effect: fx("recruit", count(2), "rook"),
  },
  {
    id: "recruit-queen",
    name: "Recruit the Queen",
    flavour: "She moves like everything at once and expects to be thanked for it.",
    icon: "tools",
    at: [10, 0],
    parents: ["recruit-rook"],
    levels: [lv(15, 4)],
    effect: fx("recruit", [1], "queen"),
  },
  {
    id: "promotion",
    name: "Promotion",
    flavour: "A pawn that reaches the last rank stays a queen for the rest of the game.",
    icon: "tools",
    at: [12, 0],
    parents: ["recruit-queen"],
    levels: [lv(60, 4)],
    effect: fx("promotion", [1]),
  },
  {
    id: "power-pawn",
    name: "Pawn Drill",
    flavour: "Push-ups on the second rank. Every morning.",
    icon: "overtime",
    at: [5, 1],
    parents: ["recruit-knight"],
    levels: [lv(15, 1), lv(40, 2), lv(100, 3), lv(200, 4), lv(1_000, 5), lv(3_500, 6), lv(10_000, 7)],
    effect: fx("armyPower", pow(1.6, 7), "pawn"),
  },
  {
    id: "power-knight",
    name: "Horseshoes",
    flavour: "Shod knights land harder.",
    icon: "overtime",
    at: [7, 1],
    parents: ["power-pawn"],
    levels: [lv(20, 1), lv(60, 2), lv(150, 3), lv(2_300, 5), lv(4_500, 7), lv(13_000, 7)],
    effect: fx("armyPower", pow(1.6, 6), "knight"),
  },
  {
    id: "power-bishop",
    name: "Hymn Books",
    flavour: "The bishops sing while they strike. It is unsettling.",
    icon: "overtime",
    at: [9, 1],
    parents: ["power-knight"],
    levels: [lv(40, 2), lv(150, 4), lv(2_300, 6), lv(5_700, 7), lv(11_000, 7), lv(26_000, 7)],
    effect: fx("armyPower", pow(1.6, 6), "bishop"),
  },
  {
    id: "power-rook",
    name: "Cranes",
    flavour: "Rooks are heavy. Cranes make them heavier on impact.",
    icon: "overtime",
    at: [11, 1],
    parents: ["power-bishop"],
    levels: [lv(60, 3), lv(940, 5), lv(2_600, 6), lv(6_200, 7), lv(15_000, 7), lv(28_000, 7)],
    effect: fx("armyPower", pow(1.6, 6), "rook"),
  },
  {
    id: "speed-pawn",
    name: "Night Shift",
    flavour: "The pawns train while you sleep. The neighbours have opinions.",
    icon: "moon",
    at: [5, -1],
    parents: ["recruit-knight"],
    levels: [lv(15, 1), lv(50, 2), lv(100, 3), lv(200, 4), lv(550, 5)],
    effect: fx("armySpeed", [0.9, 0.8, 0.7, 0.6, 0.5], "pawn"),
  },
  {
    id: "speed-knight",
    name: "Cavalry Charge",
    flavour: "Weekend seminars on blitz. The knights come back faster and smugger.",
    icon: "coach",
    at: [7, -1],
    parents: ["speed-pawn"],
    levels: [lv(30, 2), lv(100, 3), lv(300, 4), lv(710, 5)],
    effect: fx("armySpeed", [0.85, 0.7, 0.6, 0.5], "knight"),
  },
  {
    id: "teamwork",
    name: "Teamwork",
    flavour: "Every piece on the board makes the others braver.",
    icon: "hardHat",
    at: [9, -1],
    parents: ["speed-knight"],
    levels: [lv(100, 3), lv(780, 5), lv(1_700, 6), lv(2_500, 7)],
    effect: fx("teamwork", [0.02, 0.04, 0.06, 0.08]),
  },
  {
    id: "haste",
    name: "Time Pressure",
    flavour: "Every piece moves as if the flag were about to fall.",
    icon: "hourglass",
    at: [8, -2],
    parents: ["speed-knight"],
    levels: [lv(100, 3), lv(200, 4), lv(580, 5), lv(2_100, 6)],
    effect: fx("armyHaste", [0.9, 0.8, 0.7, 0.6]),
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
    levels: [lv(1, 0), lv(15, 1), lv(50, 2), lv(150, 3), lv(300, 4)],
    effect: fx("bossDamage", [1.1, 1.2, 1.35, 1.5, 1.7]),
  },
  {
    id: "prophylaxis",
    name: "Prophylaxis",
    flavour: "Stop the threat before it exists. Or at least a little later.",
    icon: "shield",
    at: [4, 0],
    parents: ["sharpAttack"],
    levels: [lv(10, 1), lv(40, 2), lv(100, 3), lv(210, 5)],
    effect: fx("checkWindow", [250, 500, 750, 1_000]),
  },
  {
    id: "fortress",
    name: "Fortress",
    flavour: "Hold the walls and the clock runs slower for you.",
    icon: "fuse",
    at: [6, 0],
    parents: ["prophylaxis"],
    levels: [lv(10, 1), lv(40, 2), lv(150, 4), lv(490, 6)],
    effect: fx("clockTime", [3_000, 6_000, 9_000, 12_000]),
  },
  {
    id: "luft",
    name: "Luft",
    flavour: "Give the king some air. A missed check stings less.",
    icon: "heart",
    at: [5, 1],
    parents: ["prophylaxis"],
    levels: [lv(15, 1), lv(60, 3), lv(160, 5)],
    effect: fx("missBurn", [1_000, 2_000, 3_000]),
  },
  {
    id: "castling",
    name: "Castling",
    flavour: "Tuck the king away. The first check bounces off the rook.",
    icon: "castle",
    at: [5, -1],
    parents: ["prophylaxis"],
    levels: [lv(50, 2), lv(750, 5)],
    effect: fx("castling", [1, 2]),
  },
  {
    id: "opposition",
    name: "Opposition",
    flavour: "Kings face to face, one square apart. Whoever blinks loses more guard.",
    icon: "swords",
    at: [8, 0],
    parents: ["fortress"],
    levels: [lv(150, 3), lv(610, 5), lv(1_900, 7)],
    effect: fx("bossDamage", [1.15, 1.3, 1.5]),
  },
  {
    id: "timeControl",
    name: "Time Control",
    flavour: "Forty moves in two hours. Or, today, a few more seconds.",
    icon: "hourglass",
    at: [7, 1],
    parents: ["luft"],
    levels: [lv(40, 2), lv(100, 3), lv(200, 4)],
    effect: fx("clockTime", [2_000, 4_000, 6_000]),
  },
  {
    id: "kingWalk",
    name: "King Walk",
    flavour: "A stroll across the board in the middle of a fight. The clock waits.",
    icon: "fuse",
    at: [7, -1],
    parents: ["castling"],
    levels: [lv(200, 4), lv(930, 6)],
    effect: fx("clockTime", [4_000, 8_000]),
  },
  {
    id: "triangulation",
    name: "Triangulation",
    flavour: "Three squares to lose a tempo and win half a second.",
    icon: "shield",
    at: [9, 1],
    parents: ["timeControl"],
    levels: [lv(150, 3), lv(640, 5)],
    effect: fx("checkWindow", [250, 500]),
  },
  {
    id: "breakthrough",
    name: "Breakthrough",
    flavour: "Sacrifice two pawns so the third one gets through. Bosses hate it.",
    icon: "swords",
    at: [10, 0],
    parents: ["opposition"],
    levels: [lv(790, 5), lv(3_200, 7)],
    effect: fx("bossDamage", [1.25, 1.5]),
  },
  {
    id: "perpetual",
    name: "Perpetual Check",
    flavour: "Check, check, check. Eventually even the boss gets bored.",
    icon: "shield",
    at: [9, -1],
    parents: ["kingWalk"],
    levels: [lv(670, 5), lv(2_200, 7)],
    effect: fx("missBurn", [500, 1_000]),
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
    effect: fx("allPower", [1.1, 1.2, 1.3, 1.45, 1.6]),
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
