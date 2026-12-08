// View models of version 3.1 for the screen (SPEC §14): the Opening Tree, "Up next", Tempo,
// Trophies, seasons, the intro and the one-shot flashes. Pure functions of the state.
//
// ## UI contract (task 31 builds on these; nothing else is needed from the lib)
//
// Tree
// - `treeView(state): TreeView` — `nodes: TreeNodeView[]` (every node, hidden ones included so the
//   screen can fade newly revealed ones in; draw only `state !== "hidden"`), `edges: TreeEdgeView[]`
//   (only between two shown nodes; `lit` once the child is owned), `bounds` of the shown part in
//   grid cells and in node spacings, `gold`, `trophies`, `badge`.
//   A node's `state`:
//     "hidden"     level 0 and no parent owned: not shown at all;
//     "locked"     level 0, shown, the first level waits for a league ("Beat Bianca Bishop") or a
//                  workshop count ("Needs 10 Pawn Carvers"): `lockReason` says which;
//     "available"  level 0, buyable but the gold (or Trophies) is short;
//     "affordable" level 0, buyable now;
//     "owned"      level ≥ 1 and below the maximum (`canBuy` says whether the next level is
//                  buyable now; `lockReason` is set when the next level waits for a league);
//     "maxed"      every level owned (the root king is always "maxed").
//   Position: `x`/`y` are the hex grid cells of `tree.ts`; draw at (`cx`, `cy`) × the node spacing
//   (neighbours are one spacing apart). `cost`/`currency` are the next level's price ("gold" or
//   "trophies"; null when maxed). `effect` is { label, now, next } and `effectLine` the one-line
//   text: "Strokes per click: 2 → 3" ("Strokes per click: 50" when maxed).
// - `upNext(state): TreeNodeView[]` — at most 7 levels to buy without opening the tree: buyable
//   now first, then the ones only short of gold, cheapest first (Mastery only when affordable).
// - `treeBadge(state): number` — nodes whose next level can be bought right now.
// - Actions: `{ type: "buyNode", id, amount: 1 | "max" }` (`buyUpgrade { id }` still works).
//
// Tempo, Trophies, seasons, intro
// - `tempoView(state, now): TempoView` — `unlocked`, `value` 0..1 (cooled to `now`), `goldMult`
//   (×1 … `maxMult`), `onFire` at 100 %, `cooling` once the 3 s grace is over. Hand actions feed
//   it inside the reducer (`carve`, `attack`, `bossStrike`, `bossBlock`, `goldenKnightCatch`, a
//   solved `brilliancyResult`); nothing else to dispatch.
// - `trophyView(state): TrophyView`; `seasonView(state): SeasonView` with the "keeps" / "resets"
//   lines of the confirm dialog and the records; action `{ type: "startSeason", now }` (Hall of
//   Fame only; `canStart` says when).
// - `introView(state): IntroView` — show the three panels while `show`; dispatch
//   `{ type: "introDone" }` on Next past the last panel or Skip. A replay from the settings just
//   shows the panels again (no action needed). A loaded 3.0.0 save counts as having seen it.
//
// One-shot events (stamps, sparks)
// - `state.flashes: Flash[]` with a rising `id`, like `mateKey`: remember the last id shown and play
//   every newer one; `flashesSince(state, lastId)` returns them. Kinds: "brilliant" / "immortal"
//   { board, mates, gold }, "perfectCut" { piece, pieces, base }, "castled" (a CHECK! blocked by
//   Castling). The lib keeps the newest 12, holds no timers and never needs a dismiss.
// - `benchView` also gives `holdRate` (carves per second while held; 0 = no hold),
//   `apprenticeRate` (strokes per second) and `perfectCutChance`; `blitzView` gives `factor` and
//   `totalMs`; `bossView` gives `blockMs` and `missBurnMs`; `incidentView` gives `totalMs`.
import { formatMultiplier, formatNumber } from "../game/format";
import { BOSS_NAME, FINAL_LEAGUE, HALL_OF_FAME, LEAGUES, PIECE_UNLOCK_LEAGUE, PRIZE, SEASON_BONUS, SEASON_TROPHIES, WORKSHOP_NAME } from "./constants";
import {
  apprenticeStrokes,
  attackMsOf,
  clickPower,
  seasonMultiplier,
  tablesOf,
  tempoCoolPerS,
  tempoGoldMult,
  tempoMaxMult,
  tempoUnlocked,
  tempoValueAt,
} from "./rules";
import { BRANCH_NAME, EFFECTS, TREE, nodeById, nodeCentre, type Branch, type Currency, type NodeIcon, type NodeId } from "./tree";
import { canBuyNode, effectTotal, effectTotalAt, isRevealed, levelOf, masteryLevelsOwned, nodeNext, wallet, workshopPiece } from "./treeRules";
import type { BossId, FactoryState, Flash } from "./types";

// ----- effect text -------------------------------------------------------------------------

export interface EffectText {
  /** What changes ("Strokes per click"). */
  label: string;
  /** Value now ("2") and after the next level ("3"); `next` is null when maxed. */
  now: string;
  next: string | null;
}

const pct = (v: number) => `${Math.round(v * 1000) / 10} %`;
/** Seconds for an effect line; below one second two decimals, so "0.5 s → 0.45 s" does not read "0.5 s → 0.5 s". */
const secs = (ms: number) =>
  ms > 0 && ms < 1000 ? `${Math.round(ms / 10) / 100} s` : `${formatNumber(ms / 1000)} s`;

/** Effective value of a node's effect if the node had `level` levels (base and other nodes included). */
function effectiveAt(state: FactoryState, id: NodeId, level: number): number {
  const node = nodeById(id);
  const kind = node.effect!.kind;
  const s: FactoryState = level === levelOf(state, id) ? state : { ...state, upgrades: { ...state.upgrades, [id]: level } };
  switch (kind) {
    case "clickPower":
    case "clickMult":
      return clickPower(s);
    case "tables":
    case "tablesMult":
      return tablesOf(s);
    case "attackTime":
      return attackMsOf(s, { attack: null, queue: 0, coach: false, benched: false }, Infinity);
    case "apprentice":
    case "apprenticeMult":
      return apprenticeStrokes(s);
    case "prizeMult":
      return PRIZE[Math.min(s.league, FINAL_LEAGUE)] * effectTotal(s, "prizeMult") * seasonMultiplier(s);
    case "tempoCap":
    case "tempoPay":
      return tempoMaxMult(s);
    default:
      return level === levelOf(state, id) ? effectTotal(state, kind, node.effect!.piece) : effectTotalAt(state, id, level);
  }
}

function labelOf(id: NodeId): string {
  const effect = nodeById(id).effect!;
  switch (effect.kind) {
    case "clickPower":
    case "clickMult":
      return "Strokes per click";
    case "tables":
    case "tablesMult":
      return "Checkmates per attack";
    case "apprentice":
    case "apprenticeMult":
      return "Apprentice strokes per second";
    case "prizeMult":
      return "Prize per checkmate";
    case "tempoCap":
    case "tempoPay":
      return "Gold at full Tempo";
    case "tools":
      return `${WORKSHOP_NAME[effect.piece!]} output`;
    case "overtime":
      return `${WORKSHOP_NAME[effect.piece!]} double batches`;
    default:
      return EFFECTS[effect.kind].label;
  }
}

function formatValue(id: NodeId, value: number): string {
  const effect = nodeById(id).effect!;
  switch (effect.kind) {
    case "clickPower":
    case "clickMult":
    case "tables":
    case "tablesMult":
    case "castling":
    case "queue":
    case "perfectCutPieces":
      return formatNumber(value);
    case "prizeMult":
      return `${formatNumber(value)} gold`;
    case "tempoCap":
    case "tempoPay":
      return formatMultiplier(value);
    case "apprentice":
    case "apprenticeMult":
      return value > 0 ? `${formatNumber(value)} /s` : "none";
    case "blitzPower":
      return `+${formatNumber(value)}`;
    default:
      break;
  }
  switch (EFFECTS[effect.kind].format) {
    case "percent":
      return pct(value);
    case "times":
      return formatMultiplier(value);
    case "seconds":
      return EFFECTS[effect.kind].base === 0 ? `+${secs(value)}` : secs(value);
    case "perSecond":
      return value > 0 ? `${formatNumber(value)} /s` : "off";
    case "hours":
      return `${formatNumber(value / 3_600_000)} h`;
    case "gold":
      return `${formatNumber(value)} gold`;
    case "onOff":
      return value >= 1 ? "on" : "off";
    default:
      return formatNumber(value);
  }
}

/** What a node does now → after its next level ("Strokes per click: 2 → 3"). */
export function effectText(state: FactoryState, id: NodeId): EffectText {
  const node = nodeById(id);
  if (!node.effect) return { label: "", now: "", next: null };
  const level = levelOf(state, id);
  const maxed = level >= node.levels.length;
  return {
    label: labelOf(id),
    now: formatValue(id, effectiveAt(state, id, level)),
    next: maxed ? null : formatValue(id, effectiveAt(state, id, level + 1)),
  };
}

/** "Strokes per click: 2 → 3"; maxed: "Strokes per click: 50". */
/** A value with its unit glued on (no-break space), so a narrow row never wraps "9 %" or "4.5 /s". */
const glued = (v: string) => v.replace(/ (?=%|\/s|s$|h$|gold$)/g, "\u00a0");

export function effectLine(e: EffectText): string {
  if (!e.label) return "";
  // "now → next" stays on one line; a narrow row wraps after the label.
  return e.next === null ? `${e.label}: ${glued(e.now)}` : `${e.label}: ${glued(e.now)}\u00a0→\u00a0${glued(e.next)}`;
}

// ----- the tree ----------------------------------------------------------------------------

export type TreeNodeState = "hidden" | "locked" | "available" | "affordable" | "owned" | "maxed";

export interface TreeNodeView {
  id: NodeId;
  branch: Branch;
  branchName: string;
  name: string;
  flavour: string;
  icon: NodeIcon;
  /** Hex grid cell (`tree.ts`). */
  x: number;
  y: number;
  /** Screen position in node spacings. */
  cx: number;
  cy: number;
  parents: readonly NodeId[];
  mastery: boolean;
  state: TreeNodeState;
  /** The next level can be bought right now. */
  canBuy: boolean;
  level: number;
  maxLevel: number;
  /** Price of the next level, null when maxed. */
  cost: number | null;
  currency: Currency;
  effect: EffectText;
  effectLine: string;
  /** Why the next level waits ("Beat Bianca Bishop", "Needs 25 Pawn Carvers"), null when it does not. */
  lockReason: string | null;
  /** A league lock: the league the next level needs (1–8) and the boss to beat for it; null otherwise. */
  lockLeague: number | null;
  lockBoss: BossId | null;
}

export interface TreeEdgeView {
  from: NodeId;
  to: NodeId;
  branch: Branch;
  /** The child is owned: the edge lights up in the branch colour. */
  lit: boolean;
}

export interface TreeBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minCx: number;
  maxCx: number;
  minCy: number;
  maxCy: number;
}

export interface TreeView {
  nodes: TreeNodeView[];
  edges: TreeEdgeView[];
  /** Of the shown nodes (never empty: the king is always shown). */
  bounds: TreeBounds;
  gold: number;
  trophies: number;
  /** Same as `treeBadge`. */
  badge: number;
}

/** The boss whose defeat opens `league` (1–8). */
function bossFor(league: number): BossId {
  return LEAGUES[Math.max(0, Math.min(FINAL_LEAGUE, league - 1))].boss;
}

function beat(league: number): string {
  return `Beat ${BOSS_NAME[bossFor(league)]}`;
}

/** One node for the tree screen and the "Up next" list. */
export function treeNodeView(state: FactoryState, id: NodeId): TreeNodeView {
  const node = nodeById(id);
  const level = levelOf(state, id);
  const maxLevel = node.levels.length;
  const next = nodeNext(state, id);
  const canBuy = canBuyNode(state, id);
  let lockReason: string | null = null;
  let lockLeague: number | null = null;
  if (next?.block === "league") {
    // A tool or overtime level also waits for its piece's workshops to unlock.
    const piece = workshopPiece(node);
    lockLeague = Math.max(next.league, piece !== null ? PIECE_UNLOCK_LEAGUE[piece] : 0);
    lockReason = beat(lockLeague);
  }
  else if (next?.block === "workshops" && node.effect?.piece) lockReason = `Needs ${next.workshops} ${WORKSHOP_NAME[node.effect.piece]}s`;
  let st: TreeNodeState;
  if (level >= maxLevel) st = "maxed";
  else if (level >= 1) st = "owned";
  else if (!isRevealed(state, id)) st = "hidden";
  else if (next?.block === "league" || next?.block === "workshops") st = "locked";
  else st = canBuy ? "affordable" : "available";
  const effect = effectText(state, id);
  const { cx, cy } = nodeCentre(node);
  return {
    id,
    branch: node.branch,
    branchName: BRANCH_NAME[node.branch],
    name: node.name,
    flavour: node.flavour,
    icon: node.icon,
    x: node.x,
    y: node.y,
    cx,
    cy,
    parents: node.parents,
    mastery: node.mastery,
    state: st,
    canBuy,
    level,
    maxLevel,
    cost: next ? next.cost : null,
    currency: next ? next.currency : node.levels[0]?.currency ?? "gold",
    effect,
    effectLine: effectLine(effect),
    lockReason: st === "hidden" ? null : lockReason,
    lockLeague: st === "hidden" ? null : lockLeague,
    lockBoss: st === "hidden" || lockLeague === null ? null : bossFor(lockLeague),
  };
}

/** The whole tree for the tree screen. */
export function treeView(state: FactoryState): TreeView {
  const nodes = TREE.map((n) => treeNodeView(state, n.id));
  const shown = new Set(nodes.filter((n) => n.state !== "hidden").map((n) => n.id));
  const edges: TreeEdgeView[] = [];
  for (const n of nodes) {
    if (!shown.has(n.id)) continue;
    for (const p of n.parents) if (shown.has(p)) edges.push({ from: p, to: n.id, branch: n.branch, lit: n.level >= 1 });
  }
  const visible = nodes.filter((n) => shown.has(n.id));
  const bounds: TreeBounds = {
    minX: Math.min(...visible.map((n) => n.x)),
    maxX: Math.max(...visible.map((n) => n.x)),
    minY: Math.min(...visible.map((n) => n.y)),
    maxY: Math.max(...visible.map((n) => n.y)),
    minCx: Math.min(...visible.map((n) => n.cx)),
    maxCx: Math.max(...visible.map((n) => n.cx)),
    minCy: Math.min(...visible.map((n) => n.cy)),
    maxCy: Math.max(...visible.map((n) => n.cy)),
  };
  return { nodes, edges, bounds, gold: state.gold, trophies: state.trophies, badge: nodes.filter((n) => n.canBuy).length };
}

export const UP_NEXT_MAX = 7;

/** At most seven levels to buy from the side panel: buyable now first, then the cheapest to save for. */
export function upNext(state: FactoryState): TreeNodeView[] {
  const rows: TreeNodeView[] = [];
  for (const n of TREE) {
    const next = nodeNext(state, n.id);
    if (!next || next.block !== null) continue;
    const can = canBuyNode(state, n.id);
    if (next.currency === "trophies" && !can) continue;
    rows.push(treeNodeView(state, n.id));
  }
  const rank = (r: TreeNodeView) => (r.canBuy ? 0 : 1) * 2 + (r.currency === "gold" ? 0 : 1);
  rows.sort((a, b) => rank(a) - rank(b) || (a.cost ?? Infinity) - (b.cost ?? Infinity));
  return rows.slice(0, UP_NEXT_MAX);
}

export const LOCKED_NEXT_MAX = 4;

/**
 * The next levels that wait for something (for the Tree tab when "Up next" is empty): shown nodes
 * whose next gold level needs a workshop count or a boss beaten, the nearest first (workshop
 * counts, then by the league they need), cheapest first within; at most `max`.
 */
export function lockedNext(state: FactoryState, max = LOCKED_NEXT_MAX): TreeNodeView[] {
  const rows: TreeNodeView[] = [];
  for (const n of TREE) {
    const next = nodeNext(state, n.id);
    if (!next || next.currency !== "gold" || (next.block !== "league" && next.block !== "workshops")) continue;
    rows.push(treeNodeView(state, n.id));
  }
  const rank = (r: TreeNodeView) => r.lockLeague ?? state.league;
  rows.sort((a, b) => rank(a) - rank(b) || (a.cost ?? Infinity) - (b.cost ?? Infinity));
  return rows.slice(0, Math.max(0, max));
}

/** Number on the Opening Tree button: nodes whose next level can be bought now. */
export function treeBadge(state: FactoryState): number {
  let n = 0;
  for (const node of TREE) if (canBuyNode(state, node.id)) n += 1;
  return n;
}

// ----- Tempo -------------------------------------------------------------------------------

export interface TempoView {
  unlocked: boolean;
  /** Meter 0..1 at `now`. */
  value: number;
  /** Gold multiplier of checkmates now (×1 … maxMult). */
  goldMult: number;
  maxMult: number;
  /** The meter is full: bench and boards "on fire", Brilliant chance a little higher. */
  onFire: boolean;
  /** More than 3 s since the last hand action: the meter is going down. */
  cooling: boolean;
  /** Share of the meter lost per second while cooling. */
  coolPerS: number;
}

export function tempoView(state: FactoryState, now: number = state.lastSeen): TempoView {
  const unlocked = tempoUnlocked(state);
  const value = unlocked ? tempoValueAt(state, now) : 0;
  return {
    unlocked,
    value,
    goldMult: tempoGoldMult(state, value),
    maxMult: unlocked ? tempoMaxMult(state) : 1,
    onFire: unlocked && value >= 1,
    cooling: unlocked && value > 0 && now > state.tempo.lastHandAt + 3_000,
    coolPerS: tempoCoolPerS(state),
  };
}

// ----- Trophies and seasons ----------------------------------------------------------------

export interface TrophyView {
  trophies: number;
  /** Earned so far: one per achievement, five per finished season. */
  fromAchievements: number;
  fromSeasons: number;
  /** Mastery levels owned. */
  masteryLevels: number;
  /** Earned in all (achievements and seasons) and spent on the Mastery levels owned. */
  earned: number;
  spent: number;
}

export function trophyView(state: FactoryState): TrophyView {
  return {
    trophies: state.trophies,
    fromAchievements: state.achievements.length,
    fromSeasons: SEASON_TROPHIES * state.season.records.length,
    masteryLevels: masteryLevelsOwned(state),
    earned: state.achievements.length + SEASON_TROPHIES * state.season.records.length,
    spent: trophiesSpent(state),
  };
}

/** Trophies paid for the Mastery levels owned (the price of each level, as `tree.ts` lists them). */
export function trophiesSpent(state: FactoryState): number {
  let spent = 0;
  for (const node of TREE) {
    if (!node.mastery) continue;
    const level = levelOf(state, node.id);
    for (let i = 0; i < level && i < node.levels.length; i++) if (node.levels[i].currency === "trophies") spent += node.levels[i].cost;
  }
  return spent;
}

export interface SeasonRecordRow {
  season: number;
  timeMs: number;
  /** The fastest season so far. */
  best: boolean;
}

export interface SeasonView {
  /** The season being played (1 = the first). */
  season: number;
  seasonsFinished: number;
  /** Workshop output and prize money × this season. */
  multiplier: number;
  /** "Start season N" works now (Hall of Fame, no fight). */
  canStart: boolean;
  nextSeason: number;
  nextMultiplier: number;
  /** Lines of the confirm dialog. */
  keeps: string[];
  resets: string[];
  /** Time played in this season so far. */
  currentTimeMs: number;
  records: SeasonRecordRow[];
}

export function seasonView(state: FactoryState): SeasonView {
  const records = state.season.records;
  const best = records.length > 0 ? Math.min(...records.map((r) => r.timeMs)) : null;
  const nextMultiplier = 1 + (SEASON_BONUS + effectTotal(state, "seasonBonus")) * state.season.number;
  return {
    season: state.season.number,
    seasonsFinished: records.length,
    multiplier: seasonMultiplier(state),
    canStart: state.league >= HALL_OF_FAME && !state.boss.fight,
    nextSeason: state.season.number + 1,
    nextMultiplier,
    keeps: [
      `Trophies (${formatNumber(state.trophies)}) and every Mastery node`,
      "Achievements and statistics",
      "Settings and the season records",
    ],
    resets: [
      "Gold, pieces, workshops, boards and coaches",
      "The checkmate counter and the league: back to the Park Bench",
      "Every node of the Opening Tree bought with gold",
      `In return: workshops and prize money ${formatMultiplier(nextMultiplier)} all season`,
    ],
    currentTimeMs: Math.max(0, state.stats.timePlayedMs - state.season.startedAtMs),
    records: records.map((r) => ({ season: r.season, timeMs: r.timeMs, best: r.timeMs === best })),
  };
}

// ----- intro and flashes -------------------------------------------------------------------

export interface IntroView {
  /** Show the three panels now (a new game that has not seen them). */
  show: boolean;
  /** One sentence per panel (SPEC §14.2). */
  panels: readonly string[];
}

export const INTRO_PANELS: readonly string[] = [
  "You carve chess pieces on a park bench.",
  "Pete the Pawn-Pusher laughs at your wooden toys.",
  "So you carve an army, climb eight leagues and deliver one million checkmates to take the Champion's crown.",
];

export function introView(state: FactoryState): IntroView {
  return { show: !state.introDone, panels: INTRO_PANELS };
}

/** The flashes newer than `lastId` (oldest first). */
export function flashesSince(state: FactoryState, lastId: number): Flash[] {
  return state.flashes.filter((f) => f.id > lastId);
}

/** Wallet of a currency (gold or Trophies). */
export function walletOf(state: FactoryState, currency: Currency): number {
  return wallet(state, currency);
}
