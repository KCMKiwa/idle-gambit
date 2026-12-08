// The Opening Tree of version 3.1 (SPEC §14.3): the data. The king (the root, owned from the
// start) sits at 0,0; six branches, one per chess piece, grow out of him, each in its own 60°
// sector, plus a small crown of Mastery nodes next to him. The rules that read this table are in
// `treeRules.ts`, the view models for the screen in `treeView.ts`.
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
// Trophies (`tr(n)`).
import {
  FINAL_LEAGUE,
  PIECE_UNLOCK_LEAGUE,
  PRIZE,
  TOOL_COST_FACTOR,
  TOOL_THRESHOLDS,
  WORKSHOP_BASE_MATES,
  WORKSHOP_COST_GROWTH,
} from "./constants";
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

/** What a branch is about (the table of SPEC §14.3). */
export const BRANCH_THEME: Readonly<Record<Branch, string>> = {
  pawn: "The hand",
  knight: "Tricks and luck",
  bishop: "Gold",
  rook: "The boards",
  queen: "Workshops and staff",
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
 * with it (`mult`). Per-piece kinds (`tools`, `overtime`) are totalled per piece.
 */
export type EffectKind =
  // Pawn: the hand
  | "clickPower"
  | "clickMult"
  | "holdRate"
  | "perfectCutChance"
  | "perfectCutPieces"
  | "apprentice"
  | "apprenticeMult"
  // Knight: tricks and luck
  | "brilliantChance"
  | "brilliantPower"
  | "immortalShare"
  | "goldenKnight"
  | "blitzTime"
  | "blitzPower"
  | "brilliancyReward"
  | "brilliancyTime"
  | "zugzwangThaw"
  // Bishop: gold
  | "prizeMult"
  | "sponsors"
  | "workshopDiscount"
  | "boardDiscount"
  | "coachDiscount"
  | "tempoPay"
  // Rook: the boards
  | "attackTime"
  | "tables"
  | "tablesMult"
  | "queue"
  | "tempo"
  | "tempoCap"
  | "tempoCool"
  | "fireBrilliant"
  // Queen: workshops and staff
  | "tools"
  | "overtime"
  | "production"
  | "coachSpeed"
  | "offlineRate"
  | "offlineCap"
  | "foremanBudget"
  // King: the fight
  | "strikeDiscount"
  | "fuseTime"
  | "blockWindow"
  | "missBurn"
  | "rematch"
  | "castling"
  // Crown
  | "seasonBonus"
  | "startGold";

/** How a total is shown: "Strokes per click: 2 → 3". */
export type EffectFormat = "number" | "times" | "percent" | "seconds" | "perSecond" | "hours" | "gold" | "onOff";

export interface EffectSpec {
  mode: "add" | "mult";
  /** The value without any node. */
  base: number;
  /** What the total means, for "label: now → next". */
  label: string;
  format: EffectFormat;
  /** Per piece (`tools`, `overtime`): the node's `effect.piece` says which. */
  perPiece?: boolean;
}

export const EFFECTS: Readonly<Record<EffectKind, EffectSpec>> = {
  clickPower: { mode: "add", base: 1, label: "Strokes per click", format: "number" },
  clickMult: { mode: "mult", base: 1, label: "Click strength", format: "times" },
  holdRate: { mode: "add", base: 0, label: "Carves per second while held", format: "perSecond" },
  perfectCutChance: { mode: "add", base: 0, label: "Perfect Cut chance", format: "percent" },
  perfectCutPieces: { mode: "add", base: 2, label: "Pieces per Perfect Cut", format: "number" },
  apprentice: { mode: "add", base: 0, label: "Apprentice swings per second", format: "perSecond" },
  apprenticeMult: { mode: "mult", base: 1, label: "Apprentice speed", format: "times" },
  brilliantChance: { mode: "add", base: 0, label: "Brilliant chance", format: "percent" },
  brilliantPower: { mode: "add", base: 2, label: "Brilliant checkmates", format: "times" },
  immortalShare: { mode: "add", base: 0.05, label: "Brilliants that are Immortal", format: "percent" },
  goldenKnight: { mode: "add", base: 0, label: "Golden Knight sightings", format: "percent" },
  blitzTime: { mode: "add", base: 0, label: "Extra Blitz time", format: "seconds" },
  blitzPower: { mode: "add", base: 0, label: "Extra Blitz power", format: "times" },
  brilliancyReward: { mode: "mult", base: 1, label: "Brilliancy reward", format: "times" },
  brilliancyTime: { mode: "add", base: 0, label: "Extra puzzle time", format: "seconds" },
  zugzwangThaw: { mode: "add", base: 0, label: "Zugzwang thaws faster", format: "percent" },
  prizeMult: { mode: "mult", base: 1, label: "Prize money", format: "times" },
  sponsors: { mode: "add", base: 0, label: "Sponsor money per board", format: "percent" },
  workshopDiscount: { mode: "add", base: 0, label: "Workshops cheaper", format: "percent" },
  boardDiscount: { mode: "add", base: 0, label: "Boards cheaper", format: "percent" },
  coachDiscount: { mode: "add", base: 0, label: "Coaches cheaper", format: "percent" },
  tempoPay: { mode: "add", base: 0, label: "Extra Tempo gold", format: "times" },
  attackTime: { mode: "mult", base: 4_000, label: "Attack time", format: "seconds" },
  tables: { mode: "add", base: 1, label: "Checkmates per attack", format: "number" },
  tablesMult: { mode: "mult", base: 1, label: "Checkmates per attack", format: "times" },
  queue: { mode: "add", base: 2, label: "Queued attacks per board", format: "number" },
  tempo: { mode: "add", base: 0, label: "Tempo meter", format: "onOff" },
  tempoCap: { mode: "add", base: 0, label: "Extra Tempo gold", format: "times" },
  tempoCool: { mode: "add", base: 0, label: "Tempo cools slower", format: "percent" },
  fireBrilliant: { mode: "add", base: 0.02, label: "Brilliant chance on fire", format: "percent" },
  tools: { mode: "mult", base: 1, label: "Output", format: "times", perPiece: true },
  overtime: { mode: "add", base: 0, label: "Double batches", format: "percent", perPiece: true },
  production: { mode: "mult", base: 1, label: "All workshop output", format: "times" },
  coachSpeed: { mode: "mult", base: 1, label: "Coached attack time", format: "percent" },
  offlineRate: { mode: "add", base: 0.5, label: "Production while away", format: "percent" },
  offlineCap: { mode: "add", base: 8 * 3_600_000, label: "Time away that counts", format: "hours" },
  foremanBudget: { mode: "add", base: 0.25, label: "Foreman's budget", format: "percent" },
  strikeDiscount: { mode: "add", base: 0, label: "Strikes cheaper", format: "percent" },
  fuseTime: { mode: "add", base: 0, label: "Longer boss fuse", format: "seconds" },
  blockWindow: { mode: "add", base: 0, label: "Longer block window", format: "seconds" },
  missBurn: { mode: "add", base: 0, label: "Missed checks burn less", format: "seconds" },
  rematch: { mode: "add", base: 0, label: "Shorter rematch wait", format: "percent" },
  castling: { mode: "add", base: 0, label: "Checks blocked for you", format: "number" },
  seasonBonus: { mode: "add", base: 0, label: "Season bonus per season", format: "percent" },
  startGold: { mode: "add", base: 0, label: "Gold at a season's start", format: "gold" },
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
  /** Tools: workshops of the node's piece needed for this level. */
  workshops?: number;
}

/** Price scale of gold levels per league (tuning knob, see SPEC §14.7). */
export const LEVEL_PRICE_SCALE: readonly number[] = [1, 1, 5, 8, 10, 25, 75, 180];

/** A gold level: `mates` checkmates' worth of the base prize of `league`, which it also needs. */
function lv(mates: number, league: number): NodeLevel {
  return { cost: mates * PRIZE[Math.min(league, FINAL_LEAGUE)] * LEVEL_PRICE_SCALE[Math.min(league, FINAL_LEAGUE)], currency: "gold", league };
}

/** A Mastery level: `n` Trophies. */
function tr(n: number): NodeLevel {
  return { cost: n, currency: "trophies", league: 0 };
}

/** Tool tiers (version 3.0 rules, factor tuned in 3.1): `TOOL_COST_FACTOR` × the workshop price at 10/25/50/100/150/200 workshops. */
function toolLevels(piece: PieceId): NodeLevel[] {
  const league = PIECE_UNLOCK_LEAGUE[piece];
  const base = WORKSHOP_BASE_MATES[piece] * PRIZE[league];
  return TOOL_THRESHOLDS.map((t) => ({
    cost: TOOL_COST_FACTOR * base * Math.pow(WORKSHOP_COST_GROWTH, t),
    currency: "gold" as const,
    league,
    workshops: t,
  }));
}

const pow = (f: number, n: number) => Array.from({ length: n }, (_, i) => Math.pow(f, i + 1));
const HOUR = 3_600_000;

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
    name: "Sharper Chisel",
    flavour: "A sharp chisel never blunders. Its owner sometimes does.",
    icon: "chisel",
    at: [2, 0],
    parents: ["king"],
    levels: [lv(1, 0), lv(12, 1), lv(40, 2), lv(100, 3), lv(200, 4), lv(220, 5), lv(850, 6), lv(1_100, 7)],
    effect: fx("clickPower", [1, 2, 3, 5, 8, 12, 18, 25]),
  },
  {
    id: "touchMove",
    name: "Touch-Move",
    flavour: "Hold the mouse to carve. You touched it, you carve it.",
    icon: "hand",
    at: [4, 0],
    parents: ["chisel"],
    levels: [lv(1.5, 0), lv(10, 1), lv(25, 2), lv(50, 3)],
    effect: fx("holdRate", [2, 2.5, 3, 4]),
  },
  {
    id: "doubledPawns",
    name: "Doubled Pawns",
    flavour: "A weakness on the board, a bargain at the bench.",
    icon: "spark",
    at: [6, 0],
    parents: ["touchMove"],
    levels: [lv(8, 1), lv(25, 2), lv(60, 3), lv(120, 4), lv(170, 5)],
    effect: fx("perfectCutChance", [0.03, 0.06, 0.09, 0.12, 0.15]),
  },
  {
    id: "second",
    name: "The Second",
    flavour: "Every grandmaster has one. Yours carves while you think.",
    icon: "apprentice",
    at: [5, 1],
    parents: ["touchMove"],
    levels: [lv(10, 1), lv(30, 2), lv(60, 3), lv(120, 4), lv(180, 5)],
    effect: fx("apprentice", [0.25, 0.5, 0.75, 1, 1.5]),
  },
  {
    id: "pawnStorm",
    name: "Pawn Storm",
    flavour: "Push everything forward and hope nobody asks about the plan.",
    icon: "hand",
    at: [5, -1],
    parents: ["touchMove"],
    levels: [lv(20, 1), lv(60, 2), lv(150, 4), lv(310, 6)],
    effect: fx("clickMult", [1.1, 1.2, 1.35, 1.5]),
  },
  {
    id: "tripledPawns",
    name: "Tripled Pawns",
    flavour: "Three on one file. Structurally awful, commercially excellent.",
    icon: "spark",
    at: [8, 0],
    parents: ["doubledPawns"],
    levels: [lv(40, 2), lv(150, 4), lv(340, 6)],
    effect: fx("perfectCutPieces", [1, 2, 3]),
  },
  {
    id: "bulletChess",
    name: "Bullet Chess",
    flavour: "One minute on the clock, sixty pieces on the bench.",
    icon: "apprentice",
    at: [7, 1],
    parents: ["second"],
    levels: [lv(40, 2), lv(80, 3), lv(150, 4), lv(230, 5), lv(540, 6)],
    effect: fx("apprenticeMult", [1.1, 1.2, 1.35, 1.5, 1.75]),
  },
  {
    id: "pawnMajority",
    name: "Pawn Majority",
    flavour: "More pawns on one side. Mathematically, that is a plan.",
    icon: "chisel",
    at: [7, -1],
    parents: ["pawnStorm"],
    levels: [lv(60, 2), lv(150, 3), lv(250, 5), lv(610, 7)],
    effect: fx("clickPower", [1, 2, 4, 6]),
  },
  {
    id: "passedPawn",
    name: "Passed Pawn",
    flavour: "Nothing stands in its way, least of all quality control.",
    icon: "spark",
    at: [10, 0],
    parents: ["tripledPawns"],
    levels: [lv(100, 3), lv(200, 4), lv(420, 5), lv(1_100, 6)],
    effect: fx("perfectCutChance", [0.02, 0.04, 0.06, 0.08]),
  },
  {
    id: "kibitzer",
    name: "Kibitzer",
    flavour: "Watches every move, comments on all of them, occasionally carves.",
    icon: "apprentice",
    at: [9, 1],
    parents: ["bulletChess"],
    levels: [lv(100, 3), lv(260, 5), lv(690, 7)],
    effect: fx("apprentice", [0.25, 0.5, 1]),
  },
  {
    id: "hangingPawns",
    name: "Hanging Pawns",
    flavour: "Attacked from every side and still producing.",
    icon: "hand",
    at: [8, 2],
    parents: ["bulletChess"],
    levels: [lv(150, 3), lv(440, 5), lv(1_300, 7)],
    effect: fx("clickMult", [1.1, 1.2, 1.3]),
  },
  {
    id: "isolani",
    name: "Isolani",
    flavour: "Alone on its file, and it works harder for it.",
    icon: "chisel",
    at: [9, -1],
    parents: ["pawnMajority"],
    levels: [lv(200, 4), lv(590, 6), lv(2_500, 7)],
    effect: fx("clickPower", [2, 4, 8]),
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
    id: "promotion",
    name: "Promotion",
    flavour: "Every pawn dreams of it. Yours carve like queens.",
    icon: "queen",
    at: [12, 0],
    parents: ["passedPawn"],
    levels: [tr(3), tr(6), tr(10)],
    effect: fx("clickMult", [1.25, 1.5, 2]),
  },
  {
    id: "prodigy",
    name: "Child Prodigy",
    flavour: "Carves at the level of a twelve-year-old grandmaster. Ask for ID.",
    icon: "apprentice",
    at: [11, 1],
    parents: ["kibitzer"],
    levels: [tr(3), tr(6), tr(10)],
    effect: fx("apprenticeMult", [1.25, 1.5, 2]),
  },
  {
    id: "underpromotion",
    name: "Underpromotion",
    flavour: "Choosing the knight over the queen. Showing off, mostly.",
    icon: "knight",
    at: [10, -2],
    parents: ["backwardPawn"],
    levels: [tr(2), tr(5), tr(8)],
    effect: fx("perfectCutChance", [0.05, 0.1, 0.15]),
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
    levels: [lv(1, 0), lv(15, 1), lv(40, 2), lv(100, 3), lv(200, 4)],
    effect: fx("brilliantChance", [0.02, 0.03, 0.04, 0.05, 0.06]),
  },
  {
    id: "sacrifice",
    name: "Sacrifice",
    flavour: "Give up a piece, get back a crowd.",
    icon: "star",
    at: [4, 0],
    parents: ["fork"],
    levels: [lv(12, 1), lv(40, 2), lv(100, 3), lv(1_100, 5), lv(3_300, 7)],
    effect: fx("brilliantPower", [0.25, 0.5, 0.75, 1, 1.5]),
  },
  {
    id: "immortalGame",
    name: "The Immortal Game",
    flavour: "Anderssen gave away both rooks and his queen. You only give away gold.",
    icon: "immortal",
    at: [6, 0],
    parents: ["sacrifice"],
    levels: [lv(40, 2), lv(100, 3), lv(200, 4), lv(2_600, 5), lv(6_100, 6)],
    effect: fx("immortalShare", [0.01, 0.02, 0.03, 0.04, 0.05]),
  },
  {
    id: "knightErrant",
    name: "Knight Errant",
    flavour: "Wanders the hall looking for someone to make rich.",
    icon: "horseshoe",
    at: [5, 1],
    parents: ["sacrifice"],
    levels: [lv(40, 2), lv(80, 3), lv(150, 4), lv(290, 5)],
    effect: fx("goldenKnight", [0.05, 0.1, 0.15, 0.2]),
  },
  {
    id: "doubleCheck",
    name: "Double Check",
    flavour: "Two checks in one move. The king has no good answer, and neither has his accountant.",
    icon: "fork",
    at: [5, -1],
    parents: ["sacrifice"],
    levels: [lv(20, 1), lv(60, 2), lv(150, 4)],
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
    effect: fx("brilliantPower", [0.25, 0.5, 0.75]),
  },
  {
    id: "timeScramble",
    name: "Time Scramble",
    flavour: "Both flags hanging, nobody blinking. Blitz lasts longer.",
    icon: "hourglass",
    at: [7, 1],
    parents: ["knightErrant"],
    levels: [lv(60, 2), lv(150, 3), lv(300, 4), lv(830, 5)],
    effect: fx("blitzTime", [2000, 4000, 6000, 8000]),
  },
  {
    id: "armageddon",
    name: "Armageddon",
    flavour: "Draw odds for Black, nerves of steel for everyone. Blitz hits harder.",
    icon: "clover",
    at: [9, 1],
    parents: ["timeScramble"],
    levels: [lv(100, 3), lv(310, 5), lv(1_200, 6)],
    effect: fx("blitzPower", [0.25, 0.5, 1]),
  },
  {
    id: "outpost",
    name: "Outpost",
    flavour: "A safe square deep in enemy land. Golden Knights love it.",
    icon: "horseshoe",
    at: [8, 2],
    parents: ["timeScramble"],
    levels: [lv(200, 4), lv(650, 6)],
    effect: fx("goldenKnight", [0.1, 0.2]),
  },
  {
    id: "brilliancyPrize",
    name: "Brilliancy Prize",
    flavour: "Awarded for the prettiest game, paid in the ugliest coins.",
    icon: "puzzle",
    at: [7, -1],
    parents: ["doubleCheck"],
    levels: [lv(40, 2), lv(100, 3), lv(200, 4), lv(470, 5)],
    effect: fx("brilliancyReward", [1.5, 2, 2.5, 3]),
  },
  {
    id: "adjournment",
    name: "Adjournment",
    flavour: "Seal your move and sleep on it. Or take ten more seconds.",
    icon: "puzzle",
    at: [9, -1],
    parents: ["brilliancyPrize"],
    levels: [lv(60, 2), lv(150, 4), lv(380, 6)],
    effect: fx("brilliancyTime", [10_000, 20_000, 30_000]),
  },
  {
    id: "zwischenzug",
    name: "Zwischenzug",
    flavour: "An in-between move that leaves the freeze behind.",
    icon: "thaw",
    at: [8, -2],
    parents: ["brilliancyPrize"],
    levels: [lv(60, 2), lv(150, 3), lv(320, 5)],
    effect: fx("zugzwangThaw", [0.2, 0.35, 0.5]),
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
    effect: fx("immortalShare", [0.02, 0.04, 0.06]),
  },
  {
    id: "knightsTour",
    name: "Knight's Tour",
    flavour: "Sixty-four squares, one visit each, not a second wasted.",
    icon: "knight",
    at: [11, 1],
    parents: ["armageddon"],
    levels: [tr(2), tr(5), tr(8)],
    effect: fx("blitzPower", [0.25, 0.5, 1]),
  },
  {
    id: "morphy",
    name: "Opera Box",
    flavour: "Morphy won it between two acts of an opera. You can manage between two coffees.",
    icon: "star",
    at: [11, -1],
    parents: ["adjournment"],
    levels: [tr(3), tr(6), tr(10)],
    effect: fx("brilliantChance", [0.01, 0.02, 0.03]),
  },
]);

const BISHOP = branch("bishop", [
  {
    id: "prize",
    name: "Prize Money",
    flavour: "The tournament pays more if you keep winning. Shocking.",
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
    effect: fx("prizeMult", pow(1.4, 15)),
  },
  {
    id: "sponsors",
    name: "Sponsors",
    flavour: "Your name on a chessboard-patterned shirt. They pay per board, even at the gate.",
    icon: "sponsor",
    at: [4, 0],
    parents: ["prize"],
    levels: [lv(1.5, 0), lv(20, 1), lv(60, 2), lv(150, 3), lv(1_400, 5)],
    effect: fx("sponsors", [0.05, 0.1, 0.15, 0.2, 0.3]),
  },
  {
    id: "bishopPair",
    name: "Bishop Pair",
    flavour: "Two bishops, twice the blessing, slightly more gold.",
    icon: "coinStack",
    at: [6, 0],
    parents: ["sponsors"],
    levels: [lv(50, 2), lv(150, 3), lv(300, 4), lv(4_000, 6), lv(8_500, 7), lv(20_000, 7)],
    effect: fx("prizeMult", [1.1, 1.2, 1.3, 1.4, 1.55, 1.7]),
  },
  {
    id: "exchange",
    name: "The Exchange",
    flavour: "Give a little, take a little, pay a little less for workshops.",
    icon: "discount",
    at: [5, 1],
    parents: ["sponsors"],
    levels: [lv(15, 1), lv(50, 2), lv(150, 3), lv(300, 4)],
    effect: fx("workshopDiscount", [0.05, 0.1, 0.15, 0.2]),
  },
  {
    id: "fianchetto",
    name: "Fianchetto",
    flavour: "Bishop on the long diagonal, Tempo on the long payroll.",
    icon: "flame",
    at: [5, -1],
    parents: ["sponsors"],
    levels: [lv(80, 2), lv(200, 4), lv(3_000, 6)],
    effect: fx("tempoPay", [0.25, 0.5, 0.75]),
  },
  {
    id: "goodBishop",
    name: "Good Bishop",
    flavour: "Unblocked, unbothered, and it haggles over board prices.",
    icon: "discount",
    at: [7, 1],
    parents: ["exchange"],
    levels: [lv(40, 2), lv(150, 4), lv(710, 6)],
    effect: fx("boardDiscount", [0.1, 0.2, 0.3]),
  },
  {
    id: "badBishop",
    name: "Bad Bishop",
    flavour: "Blocked by its own pawns, but a terror when hiring coaches.",
    icon: "discount",
    at: [8, 0],
    parents: ["bishopPair"],
    levels: [lv(150, 3), lv(300, 4), lv(880, 5)],
    effect: fx("coachDiscount", [0.1, 0.2, 0.3]),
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
    flavour: "Drawish on the board, generous at the counter.",
    icon: "discount",
    at: [9, 1],
    parents: ["goodBishop"],
    levels: [lv(340, 5), lv(780, 7)],
    effect: fx("workshopDiscount", [0.05, 0.1]),
  },
  {
    id: "colourComplex",
    name: "Colour Complex",
    flavour: "Every dark square is a gold square if you squint.",
    icon: "coin",
    at: [8, 2],
    parents: ["goodBishop"],
    levels: [lv(200, 4), lv(5_000, 5), lv(11_000, 6), lv(7_300, 7), lv(17_000, 7)],
    effect: fx("prizeMult", [1.1, 1.2, 1.3, 1.45, 1.6]),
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
    flavour: "Pinned to the board and paid by the hour.",
    icon: "coin",
    at: [9, -1],
    parents: ["longDiagonal"],
    levels: [lv(1_800, 5), lv(5_300, 6), lv(12_000, 6), lv(9_200, 7), lv(24_000, 7)],
    effect: fx("prizeMult", [1.1, 1.2, 1.3, 1.45, 1.6]),
  },
  {
    id: "skewer",
    name: "Skewer",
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
    flavour: "Built by bishops, for bishops, below budget. A miracle.",
    icon: "bishop",
    at: [11, 1],
    parents: ["oppositeBishops"],
    levels: [tr(2), tr(5), tr(8)],
    effect: fx("workshopDiscount", [0.05, 0.1, 0.15]),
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
    name: "Faster Clocks",
    flavour: "Same game, smaller dial, faster hands.",
    icon: "clock",
    at: [2, 0],
    parents: ["king"],
    levels: [
      lv(1, 0),
      lv(12, 1),
      lv(30, 2),
      lv(100, 3),
      lv(150, 4),
      lv(250, 4),
      lv(190, 5),
      lv(410, 6),
      lv(890, 7),
    ],
    effect: fx("attackTime", [0.8, 0.625, 0.5, 0.4, 0.3125, 0.25, 0.2, 0.1625, 0.125]),
  },
  {
    id: "tables",
    name: "More Tables",
    flavour: "Two boards, one opponent. He will not notice.",
    icon: "tables",
    at: [4, 0],
    parents: ["clocks"],
    levels: [
      lv(15, 1),
      lv(40, 2),
      lv(100, 3),
      lv(150, 4),
      lv(200, 5),
      lv(490, 5),
      lv(450, 6),
      lv(1_300, 6),
      lv(530, 7),
      lv(2_800, 7),
      lv(4_100, 7),
    ],
    effect: fx("tables", [1, 2, 4, 7, 11, 19, 29, 49, 79, 119, 199]),
  },
  {
    id: "queue",
    name: "Longer Queue",
    flavour: "Next! The line for checkmates goes out the door.",
    icon: "queue",
    at: [6, 0],
    parents: ["tables"],
    levels: [lv(10, 1), lv(40, 2), lv(100, 3), lv(200, 4), lv(520, 5)],
    effect: fx("queue", [1, 2, 3, 4, 6]),
  },
  {
    id: "tempo",
    name: "Tempo",
    flavour: "A move gained is a move earned. Keep your hands busy and the gold flows.",
    icon: "flame",
    at: [5, 1],
    parents: ["tables"],
    levels: [lv(20, 1)],
    effect: fx("tempo", [1]),
  },
  {
    id: "openFile",
    name: "Open File",
    flavour: "Nothing in the way. Rooks love that, and so do clocks.",
    icon: "rook",
    at: [5, -1],
    parents: ["tables"],
    levels: [lv(50, 2), lv(200, 4), lv(1_500, 6)],
    effect: fx("attackTime", [0.95, 0.9, 0.85]),
  },
  {
    id: "initiative",
    name: "Initiative",
    flavour: "Keep attacking and the gold keeps coming. Stop and so does it.",
    icon: "flame",
    at: [7, 1],
    parents: ["tempo"],
    levels: [lv(60, 2), lv(200, 4), lv(4_600, 6)],
    effect: fx("tempoCap", [0.25, 0.5, 0.75]),
  },
  {
    id: "increment",
    name: "Increment",
    flavour: "Two seconds per move. Your Tempo cools more slowly.",
    icon: "hourglass",
    at: [9, 1],
    parents: ["initiative"],
    levels: [lv(80, 2), lv(250, 4), lv(1_000, 6)],
    effect: fx("tempoCool", [0.2, 0.4, 0.6]),
  },
  {
    id: "zeitnot",
    name: "Zeitnot",
    flavour: "Time trouble makes everyone brilliant or bankrupt. Usually both.",
    icon: "flame",
    at: [8, 2],
    parents: ["initiative"],
    levels: [lv(100, 3), lv(2_000, 5), lv(4_200, 7)],
    effect: fx("fireBrilliant", [0.01, 0.02, 0.03]),
  },
  {
    id: "seventhRank",
    name: "Seventh Rank",
    flavour: "A rook on the seventh eats the whole row.",
    icon: "tables",
    at: [8, 0],
    parents: ["queue"],
    levels: [lv(360, 5), lv(1_600, 6), lv(3_600, 7)],
    effect: fx("tables", [2, 5, 10]),
  },
  {
    id: "battery",
    name: "Battery",
    flavour: "Two rooks lined up. Twice the pressure, half the wait.",
    icon: "rook",
    at: [7, -1],
    parents: ["openFile"],
    levels: [lv(380, 5), lv(1_500, 7)],
    effect: fx("attackTime", [0.95, 0.9]),
  },
  {
    id: "rookLift",
    name: "Rook Lift",
    flavour: "Up the board and straight into the waiting line.",
    icon: "queue",
    at: [9, -1],
    parents: ["battery"],
    levels: [lv(400, 5), lv(1_000, 7)],
    effect: fx("queue", [1, 2]),
  },
  {
    id: "connectedRooks",
    name: "Connected Rooks",
    flavour: "They protect each other and split the work. Unlike most colleagues.",
    icon: "tables",
    at: [10, 0],
    parents: ["seventhRank"],
    levels: [lv(2_300, 6), lv(4_700, 7)],
    effect: fx("tables", [10, 20]),
  },
  {
    id: "simulMaster",
    name: "Simul Master",
    flavour: "Forty boards, one walk around the room, no sweat.",
    icon: "tables",
    at: [12, 0],
    parents: ["connectedRooks"],
    levels: [tr(3), tr(6), tr(10)],
    effect: fx("tablesMult", [1.25, 1.5, 2]),
  },
  {
    id: "blindfold",
    name: "Blindfold Chess",
    flavour: "He cannot see the boards. He still beats them faster.",
    icon: "clock",
    at: [11, 1],
    parents: ["increment"],
    levels: [tr(2), tr(5), tr(8)],
    effect: fx("attackTime", [0.9, 0.8, 0.7]),
  },
  {
    id: "tablebase",
    name: "Tablebase",
    flavour: "Every position solved in advance. Your Tempo barely cools.",
    icon: "rook",
    at: [11, -1],
    parents: ["rookLift"],
    levels: [tr(2), tr(5)],
    effect: fx("tempoCool", [0.15, 0.3]),
  },
]);

const QUEEN = branch("queen", [
  {
    id: "overtime-pawn",
    name: "Overtime: Pawns",
    flavour: "The Pawn Carvers stay late. Some batches come out double.",
    icon: "overtime",
    at: [2, 0],
    parents: ["king"],
    levels: [lv(1.5, 0), lv(15, 1), lv(50, 2), lv(150, 4)],
    effect: fx("overtime", [0.05, 0.1, 0.15, 0.2], "pawn"),
  },
  {
    id: "tools-pawn",
    name: "Carving Tools",
    flavour: "Better gouges for the Pawn Carvers. Twice the pawns, same complaints.",
    icon: "tools",
    at: [4, 0],
    parents: ["overtime-pawn"],
    levels: toolLevels("pawn"),
    effect: fx("tools", pow(2, 6), "pawn"),
  },
  {
    id: "tools-knight",
    name: "Horseshoes",
    flavour: "Shod knights gallop twice as fast out of the stable.",
    icon: "tools",
    at: [6, 0],
    parents: ["tools-pawn"],
    levels: toolLevels("knight"),
    effect: fx("tools", pow(2, 6), "knight"),
  },
  {
    id: "tools-bishop",
    name: "Hymn Books",
    flavour: "The Bishop Chapels sing in tempo now. Output doubles.",
    icon: "tools",
    at: [8, 0],
    parents: ["tools-knight"],
    levels: toolLevels("bishop"),
    effect: fx("tools", pow(2, 6), "bishop"),
  },
  {
    id: "tools-rook",
    name: "Cranes",
    flavour: "Rooks are heavy. Cranes are not impressed.",
    icon: "tools",
    at: [10, 0],
    parents: ["tools-bishop"],
    levels: toolLevels("rook"),
    effect: fx("tools", pow(2, 6), "rook"),
  },
  {
    id: "tools-queen",
    name: "Royal Charters",
    flavour: "By royal decree, the Queen's Courts work twice as hard.",
    icon: "tools",
    at: [12, 0],
    parents: ["tools-rook"],
    levels: toolLevels("queen"),
    effect: fx("tools", pow(2, 6), "queen"),
  },
  {
    id: "overtime-knight",
    name: "Overtime: Knights",
    flavour: "Late shifts at the stable. Some batches come out double.",
    icon: "overtime",
    at: [5, 1],
    parents: ["tools-pawn"],
    levels: [lv(20, 1), lv(60, 2), lv(200, 4), lv(3_500, 6), lv(10_000, 7)],
    effect: fx("overtime", [0.05, 0.1, 0.15, 0.2, 0.3], "knight"),
  },
  {
    id: "overtime-bishop",
    name: "Overtime: Bishops",
    flavour: "Evening mass at the chapel. Some batches come out double.",
    icon: "overtime",
    at: [7, 1],
    parents: ["overtime-knight"],
    levels: [lv(40, 2), lv(100, 3), lv(2_300, 5), lv(4_500, 7), lv(13_000, 7)],
    effect: fx("overtime", [0.05, 0.1, 0.15, 0.2, 0.3], "bishop"),
  },
  {
    id: "overtime-rook",
    name: "Overtime: Rooks",
    flavour: "Night work at the masonry. Some batches come out double.",
    icon: "overtime",
    at: [9, 1],
    parents: ["overtime-bishop"],
    levels: [lv(60, 3), lv(150, 4), lv(2_300, 6), lv(5_700, 7), lv(11_000, 7), lv(14_000, 7), lv(26_000, 7)],
    effect: fx("overtime", [0.05, 0.1, 0.15, 0.2, 0.3, 0.4, 0.5], "rook"),
  },
  {
    id: "overtime-queen",
    name: "Overtime: Queens",
    flavour: "The court sits late. Some batches come out double.",
    icon: "overtime",
    at: [11, 1],
    parents: ["overtime-rook"],
    levels: [lv(60, 4), lv(940, 5), lv(2_600, 6), lv(6_200, 7), lv(15_000, 7), lv(28_000, 7)],
    effect: fx("overtime", [0.05, 0.1, 0.15, 0.2, 0.3, 0.4], "queen"),
  },
  {
    id: "nightShift",
    name: "Night Shift",
    flavour: "The workshops hum while you sleep. The neighbours have opinions.",
    icon: "moon",
    at: [5, -1],
    parents: ["tools-pawn"],
    levels: [lv(50, 2), lv(100, 3), lv(200, 4), lv(550, 5), lv(1_700, 6)],
    effect: fx("offlineRate", [0.1, 0.2, 0.3, 0.4, 0.5]),
  },
  {
    id: "coachTraining",
    name: "Coach Training",
    flavour: "Weekend seminars on blitz. The coaches come back faster and smugger.",
    icon: "coach",
    at: [7, -1],
    parents: ["nightShift"],
    levels: [lv(150, 3), lv(300, 4), lv(710, 5), lv(1_900, 6)],
    effect: fx("coachSpeed", [0.8, 0.64, 0.5, 0.4]),
  },
  {
    id: "foremanBudget",
    name: "Zugzwang Budget",
    flavour: "The foreman must spend. Every option is worse than the last.",
    icon: "hardHat",
    at: [9, -1],
    parents: ["coachTraining"],
    levels: [lv(150, 5), lv(780, 6), lv(1_700, 7)],
    effect: fx("foremanBudget", [0.1, 0.2, 0.35]),
  },
  {
    id: "offlineCap",
    name: "Correspondence Chess",
    flavour: "One move a week by post. Your factory can be patient too.",
    icon: "hourglass",
    at: [8, -2],
    parents: ["coachTraining"],
    levels: [lv(100, 3), lv(200, 4), lv(580, 5), lv(2_100, 6)],
    effect: fx("offlineCap", [2 * HOUR, 4 * HOUR, 8 * HOUR, 16 * HOUR]),
  },
  {
    id: "queensGambit",
    name: "Queen's Gambit",
    flavour: "Offered on move two, accepted by every workshop in the land.",
    icon: "queen",
    at: [14, 0],
    parents: ["tools-queen"],
    levels: [tr(3), tr(6), tr(10), tr(15)],
    effect: fx("production", [1.2, 1.4, 1.6, 2]),
  },
  {
    id: "alekhinesGun",
    name: "Alekhine's Gun",
    flavour: "Queen behind two rooks, coaches behind schedule no more.",
    icon: "coach",
    at: [13, 1],
    parents: ["overtime-queen"],
    levels: [tr(2), tr(5), tr(8)],
    effect: fx("coachSpeed", [0.9, 0.8, 0.7]),
  },
  {
    id: "deepBlue",
    name: "Deep Blue",
    flavour: "Never sleeps, never blunders, never asks for overtime pay.",
    icon: "moon",
    at: [10, -2],
    parents: ["offlineCap"],
    levels: [tr(2), tr(4), tr(6)],
    effect: fx("offlineCap", [4 * HOUR, 8 * HOUR, 16 * HOUR]),
  },
]);

const KING = branch("king", [
  {
    id: "gambit",
    name: "Gambit",
    flavour: "Give a pawn, take a boss. Strikes cost fewer pieces.",
    icon: "swords",
    at: [2, 0],
    parents: ["king"],
    levels: [lv(1, 0), lv(15, 1), lv(50, 2), lv(150, 3), lv(300, 4)],
    effect: fx("strikeDiscount", [0.04, 0.08, 0.12, 0.16, 0.2]),
  },
  {
    id: "prophylaxis",
    name: "Prophylaxis",
    flavour: "Stop the threat before it exists. Or at least a little later.",
    icon: "shield",
    at: [4, 0],
    parents: ["gambit"],
    levels: [lv(10, 1), lv(40, 2), lv(100, 3), lv(210, 5)],
    effect: fx("blockWindow", [250, 500, 750, 1_000]),
  },
  {
    id: "fortress",
    name: "Fortress",
    flavour: "Hold the walls and the fuse burns longer.",
    icon: "fuse",
    at: [6, 0],
    parents: ["prophylaxis"],
    levels: [lv(10, 1), lv(40, 2), lv(150, 4), lv(490, 6)],
    effect: fx("fuseTime", [3_000, 6_000, 9_000, 12_000]),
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
    flavour: "Kings face to face, one square apart. Whoever blinks pays more.",
    icon: "swords",
    at: [8, 0],
    parents: ["fortress"],
    levels: [lv(150, 3), lv(610, 5), lv(1_900, 7)],
    effect: fx("strikeDiscount", [0.04, 0.08, 0.12]),
  },
  {
    id: "rematch",
    name: "Return Match",
    flavour: "Shake hands, reset the clocks, lose more quickly next time. Or win.",
    icon: "hourglass",
    at: [7, 1],
    parents: ["luft"],
    levels: [lv(40, 2), lv(100, 3), lv(200, 4)],
    effect: fx("rematch", [0.25, 0.5, 0.75]),
  },
  {
    id: "kingWalk",
    name: "King Walk",
    flavour: "A stroll across the board in the middle of a fight. The fuse waits.",
    icon: "fuse",
    at: [7, -1],
    parents: ["castling"],
    levels: [lv(200, 4), lv(930, 6)],
    effect: fx("fuseTime", [4_000, 8_000]),
  },
  {
    id: "triangulation",
    name: "Triangulation",
    flavour: "Three squares to lose a tempo and win half a second.",
    icon: "shield",
    at: [9, 1],
    parents: ["rematch"],
    levels: [lv(150, 3), lv(640, 5)],
    effect: fx("blockWindow", [250, 500]),
  },
  {
    id: "breakthrough",
    name: "Breakthrough",
    flavour: "Sacrifice two pawns so the third one gets through. Accounting approves.",
    icon: "swords",
    at: [10, 0],
    parents: ["opposition"],
    levels: [lv(790, 5), lv(3_200, 7)],
    effect: fx("strikeDiscount", [0.04, 0.08]),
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
    effect: fx("strikeDiscount", [0.04, 0.08, 0.12]),
  },
  {
    id: "laskerDefence",
    name: "Lasker Defence",
    flavour: "Twenty-seven years as champion. He knew how to make a fuse last.",
    icon: "fuse",
    at: [11, 1],
    parents: ["triangulation"],
    levels: [tr(2), tr(5), tr(8)],
    effect: fx("fuseTime", [5_000, 10_000, 15_000]),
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
    flavour: "Long live the king, a little faster every season.",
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
    flavour: "The workshops produce more. Nobody dares to ask why.",
    icon: "crown",
    at: [3, -1],
    global: true,
    parents: ["king"],
    levels: [tr(2), tr(4), tr(6), tr(9), tr(12)],
    effect: fx("production", [1.1, 1.2, 1.3, 1.45, 1.6]),
  },
]);

const ALL = [...ROOT, ...PAWN, ...KNIGHT, ...BISHOP, ...ROOK, ...QUEEN, ...KING, ...CROWN];

/** Every node id of the tree. */
export type NodeId = (typeof ALL)[number]["id"];

/** The whole tree, root first, then the branches in table order and the crown. */
export const TREE: readonly NodeDef[] = ALL as unknown as NodeDef[];

export const NODE_IDS: readonly NodeId[] = TREE.map((n) => n.id);
export const ROOT_ID: NodeId = "king";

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
