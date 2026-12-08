// Rules of the Opening Tree (SPEC §14.3) as pure functions of the state: node levels, effect
// totals, what reveals and locks a node, what the next level costs, buying it. The data is in
// `tree.ts`; the view models in `treeView.ts`.
import { PIECE_UNLOCK_LEAGUE } from "./constants";
import { EFFECTS, ROOT_ID, TREE, isNodeId, nodeById, type Currency, type EffectKind, type NodeDef, type NodeId } from "./tree";
import type { FactoryState, PieceId } from "./types";

// ----- levels ------------------------------------------------------------------------------

/** Level of a node (clamped to its levels; the root is always 1). */
export function levelOf(state: Pick<FactoryState, "upgrades">, id: NodeId): number {
  if (id === ROOT_ID) return 1;
  const node = nodeById(id);
  const raw = (state.upgrades as Partial<Record<NodeId, number>>)[id] ?? 0;
  if (!Number.isFinite(raw) || raw <= 0) return 0;
  return Math.min(Math.floor(raw), node.levels.length);
}

export function maxLevelOf(id: NodeId): number {
  return nodeById(id).levels.length;
}

/** All node levels of a new game: everything 0, the root 1. */
export function emptyLevels(): Record<NodeId, number> {
  const out = {} as Record<NodeId, number>;
  for (const n of TREE) out[n.id] = n.id === ROOT_ID ? 1 : 0;
  return out;
}

/** Gold levels owned (the root and Mastery nodes not counted). */
export function goldLevelsOwned(state: Pick<FactoryState, "upgrades">): number {
  let n = 0;
  for (const node of TREE) if (!node.mastery && node.id !== ROOT_ID) n += levelOf(state, node.id);
  return n;
}

/** Mastery levels owned. */
export function masteryLevelsOwned(state: Pick<FactoryState, "upgrades">): number {
  let n = 0;
  for (const node of TREE) if (node.mastery) n += levelOf(state, node.id);
  return n;
}

// ----- effect totals -----------------------------------------------------------------------

type Totals = Record<string, number>;

/** Totals per upgrades object: every level change replaces that object (see `FactoryState.upgrades`). */
const cache = new WeakMap<object, Totals>();

const totalKey = (kind: EffectKind, piece?: PieceId) => (piece ? `${kind}.${piece}` : kind);

function computeTotals(upgrades: Partial<Record<NodeId, number>>): Totals {
  const totals: Totals = {};
  for (const node of TREE) {
    const effect = node.effect;
    if (!effect) continue;
    const level = levelOf({ upgrades: upgrades as Record<NodeId, number> }, node.id);
    if (level <= 0) continue;
    const key = totalKey(effect.kind, effect.piece);
    const v = effect.values[level - 1];
    if (EFFECTS[effect.kind].mode === "add") totals[key] = (totals[key] ?? 0) + v;
    else totals[key] = (totals[key] ?? 1) * v;
  }
  return totals;
}

function totalsOf(upgrades: Partial<Record<NodeId, number>>): Totals {
  let t = cache.get(upgrades);
  if (!t) {
    t = computeTotals(upgrades);
    cache.set(upgrades, t);
  }
  return t;
}

function combine(kind: EffectKind, value: number | undefined): number {
  const spec = EFFECTS[kind];
  return spec.mode === "add" ? spec.base + (value ?? 0) : spec.base * (value ?? 1);
}

/** The total of an effect kind over all owned levels, base included ("Strokes per click" = 3). */
export function effectTotal(state: Pick<FactoryState, "upgrades">, kind: EffectKind, piece?: PieceId): number {
  return combine(kind, totalsOf(state.upgrades)[totalKey(kind, piece)]);
}

/** The same total if node `id` had `level` levels (for "now → next" texts; not cached). */
export function effectTotalAt(state: Pick<FactoryState, "upgrades">, id: NodeId, level: number): number {
  const node = nodeById(id);
  if (!node.effect) return 0;
  const upgrades = { ...state.upgrades, [id]: level };
  return combine(node.effect.kind, computeTotals(upgrades)[totalKey(node.effect.kind, node.effect.piece)]);
}

// ----- reveal, locks, prices ---------------------------------------------------------------

const revealedCache = new WeakMap<object, Set<NodeId>>();

function computeRevealed(state: Pick<FactoryState, "upgrades">): Set<NodeId> {
  const owned = (id: NodeId) => levelOf(state, id) >= 1;
  const out = new Set<NodeId>();
  // Owned nodes and their ancestors (a version 3.0 save may own a node whose parent it never
  // bought: the path to it is shown), then the children of owned nodes.
  const addPath = (id: NodeId) => {
    if (out.has(id)) return;
    out.add(id);
    for (const p of nodeById(id).parents) addPath(p);
  };
  for (const n of TREE) if (owned(n.id)) addPath(n.id);
  for (const n of TREE) if (n.parents.some(owned)) out.add(n.id);
  out.add(ROOT_ID);
  return out;
}

/**
 * A node is shown (and can be bought, money and locks permitting) once one of its parents has a
 * level; the root always; owned nodes and the path to them always.
 */
export function isRevealed(state: Pick<FactoryState, "upgrades">, id: NodeId): boolean {
  let set = revealedCache.get(state.upgrades);
  if (!set) {
    set = computeRevealed(state);
    revealedCache.set(state.upgrades, set);
  }
  return set.has(id);
}

/** Why the next level cannot be bought, money aside (null: only the price matters). */
export type NodeBlock = "hidden" | "league" | "workshops" | null;

export interface NodeNext {
  /** Level that buying gives (1-based). */
  level: number;
  cost: number;
  currency: Currency;
  /** League this level needs. */
  league: number;
  /** Tools: workshops of the node's piece this level needs, else null. */
  workshops: number | null;
  block: NodeBlock;
}

/** The piece whose workshop count a node's levels need (the tools nodes), else null. */
export function workshopPiece(node: NodeDef): PieceId | null {
  return node.levels.some((l) => l.workshops !== undefined) ? (node.effect?.piece ?? null) : null;
}

/** The next level of a node, or null when it is maxed. */
export function nodeNext(state: FactoryState, id: NodeId): NodeNext | null {
  const node = nodeById(id);
  const level = levelOf(state, id);
  if (level >= node.levels.length) return null;
  const lvl = node.levels[level];
  const piece = workshopPiece(node);
  let block: NodeBlock = null;
  if (!isRevealed(state, id)) block = "hidden";
  else if (state.league < lvl.league || (piece !== null && state.league < PIECE_UNLOCK_LEAGUE[piece])) block = "league";
  else if (piece !== null && state.workshops[piece] < (lvl.workshops ?? 0)) block = "workshops";
  return { level: level + 1, cost: lvl.cost, currency: lvl.currency, league: lvl.league, workshops: lvl.workshops ?? null, block };
}

/** Gold or Trophies on hand. */
export function wallet(state: FactoryState, currency: Currency): number {
  return currency === "trophies" ? state.trophies : state.gold;
}

export function canBuyNode(state: FactoryState, id: NodeId): boolean {
  if (!isNodeId(id)) return false;
  const next = nodeNext(state, id);
  return next !== null && next.block === null && wallet(state, next.currency) >= next.cost;
}

/**
 * Buys one level on a draft (call only when `canBuyNode` holds): pays and replaces the upgrades
 * object (the effect cache is keyed by it).
 */
export function buyNodeLevel(d: FactoryState, id: NodeId): void {
  const next = nodeNext(d, id)!;
  if (next.currency === "trophies") d.trophies = Math.max(0, d.trophies - next.cost);
  else d.gold = Math.max(0, d.gold - next.cost);
  d.upgrades = { ...d.upgrades, [id]: next.level };
}
