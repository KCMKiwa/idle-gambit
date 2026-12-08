// View models for the screen (SPEC §14, §15.8): the Opening Tree, "Up next", Tempo, Trophies,
// seasons, the intro and the one-shot flashes. Pure functions of the state. The Board's own view
// models are in `boardView.ts`.
//
// ## UI contract (unchanged since task 31; version 4 changed only the effects and their texts)
//
// Tree
// - `treeView(state): TreeView` — `nodes: TreeNodeView[]` (every node, hidden ones included so the
//   screen can fade newly revealed ones in; draw only `state !== "hidden"`), `edges: TreeEdgeView[]`
//   (only between two shown nodes; `lit` once the child is owned), `bounds` of the shown part in
//   grid cells and in node spacings, `gold`, `trophies`, `badge`.
//   A node's `state`:
//     "hidden"     level 0 and no parent owned: not shown at all;
//     "locked"     level 0, shown, the first level waits for a league ("Beat Bianca Bishop"):
//                  `lockReason` says which;
//     "available"  level 0, buyable but the gold (or Trophies) is short;
//     "affordable" level 0, buyable now;
//     "owned"      level ≥ 1 and below the maximum (`canBuy` says whether the next level is
//                  buyable now; `lockReason` is set when the next level waits for a league);
//     "maxed"      every level owned (the root king is always "maxed").
//   Position: `x`/`y` are the hex grid cells of `tree.ts`; draw at (`cx`, `cy`) × the node spacing
//   (neighbours are one spacing apart). `cost`/`currency` are the next level's price ("gold" or
//   "trophies"; null when maxed). `effect` is { label, now, next } and `effectLine` the one-line
//   text: "Hand power: 2 → 3" ("Hand power: 50" when maxed).
// - `upNext(state): TreeNodeView[]` — at most 7 levels to buy without opening the tree: buyable
//   now first, then the ones only short of gold, cheapest first (Mastery only when affordable).
// - `treeBadge(state): number` — nodes whose next level can be bought right now.
// - Actions: `{ type: "buyNode", id, amount: 1 | "max" }`. A recruit level puts the new white
//   piece on the board at once.
//
// Tempo, Trophies, seasons, intro
// - `tempoView(state, now): TempoView` — `unlocked`, `value` 0..1 (cooled to `now`), `goldMult`
//   (×1 … `maxMult`), `onFire` at 100 %, `cooling` once the 3 s grace is over. Hand actions feed
//   it inside the reducer (`hit`, `parry`, a solved `brilliancyResult`); nothing else to dispatch.
// - `trophyView(state): TrophyView`; `seasonView(state): SeasonView` with the "keeps" / "resets"
//   lines of the confirm dialog and the records; action `{ type: "startSeason", now }` (Hall of
//   Fame only; `canStart` says when).
// - `introView(state): IntroView` — show the three panels while `show`; dispatch
//   `{ type: "introDone" }` on Next past the last panel or Skip. A replay from the settings just
//   shows the panels again (no action needed). A loaded save without the flag counts as having seen it.
//
// One-shot events (stamps, sparks)
// - `state.flashes: Flash[]` with a rising `id`: remember the last id shown and play every newer
//   one; `flashesSince(state, lastId)` returns them (kinds: see `boardView.ts`). The lib keeps the
//   newest 32, holds no timers and never needs a dismiss.
import { formatMultiplier, formatNumber } from "../game/format";
import { BOSS_NAME, FINAL_LEAGUE, HALL_OF_FAME, LEAGUES, PIECE_NAME, PIECE_PLURAL, SEASON_BONUS, SEASON_TROPHIES, TEMPO_GRACE_MS } from "./constants";
import {
  armyCountOf,
  armyDpsOf,
  armyPowerOf,
  captureGoldOf,
  coachWinRateOf,
  ghostRateOf,
  handPowerOf,
  moveMsOf,
  prizeOf,
  rematchMsOf,
  seasonMultiplier,
  simulOf,
  tempoCoolPerS,
  tempoGoldMult,
  tempoMaxMult,
  tempoUnlocked,
  tempoValueAt,
} from "./rules";
import { BRANCH_NAME, EFFECTS, TREE, nodeById, nodeCentre, type Branch, type Currency, type NodeIcon, type NodeId } from "./tree";
import { canBuyNode, effectTotal, effectTotalAt, isRevealed, levelOf, masteryLevelsOwned, nodeNext, wallet } from "./treeRules";
import type { BossId, FactoryState, Flash } from "./types";

// ----- effect text -------------------------------------------------------------------------

export interface EffectText {
  /** What changes ("Strokes per click"). */
  label: string;
  /** Value now ("2") and after the next level ("3"); `next` is null when maxed. */
  now: string;
  next: string | null;
}

/** Percent for an effect line; below 10 % two decimals, so "2 % → 2.25 %" does not read "2 % → 2 %". */
const pct = (v: number) => `${Math.abs(v) < 0.1 ? Math.round(v * 10000) / 100 : Math.round(v * 1000) / 10} %`;
/** Seconds for an effect line; below one second two decimals, so "0.5 s → 0.45 s" does not read "0.5 s → 0.5 s". */
const secs = (ms: number) =>
  ms > 0 && ms < 1000 ? `${Math.round(ms / 10) / 100} s` : `${formatNumber(ms / 1000)} s`;

/** Effective value of a node's effect if the node had `level` levels (base and other nodes included). */
function effectiveAt(state: FactoryState, id: NodeId, level: number): number {
  const node = nodeById(id);
  const effect = node.effect!;
  const s: FactoryState = level === levelOf(state, id) ? state : { ...state, upgrades: { ...state.upgrades, [id]: level } };
  switch (effect.kind) {
    case "handPower":
    case "handMult":
    case "mastersHand":
    case "allPower":
      return handPowerOf(s);
    case "ghostHand":
      return ghostRateOf(s);
    case "simul":
    case "simulMult":
      return simulOf(s);
    case "rematchTime":
      return rematchMsOf(s);
    case "prizeMult":
      return prizeOf(s);
    case "captureGold":
      return captureGoldOf(s, "pawn");
    case "tempoCap":
      return tempoMaxMult(s);
    case "recruit":
      return armyCountOf({ ...s, league: Math.max(s.league, node.levels[Math.max(0, level - 1)]?.league ?? 0) }, effect.piece!);
    case "armyPower":
      return armyPowerOf(s, effect.piece!);
    case "armySpeed":
      return moveMsOf(s, effect.piece!);
    case "armyHaste":
    case "teamwork":
    case "armyMult":
      return armyDpsOf(s);
    case "coachShare":
      return coachWinRateOf(s) * 60;
    default:
      return level === levelOf(state, id) ? effectTotal(state, effect.kind, effect.piece) : effectTotalAt(state, id, level);
  }
}

function labelOf(id: NodeId): string {
  const effect = nodeById(id).effect!;
  switch (effect.kind) {
    case "handPower":
    case "handMult":
    case "mastersHand":
    case "allPower":
      return "Hand power";
    case "simul":
    case "simulMult":
      return "Boards at once";
    case "prizeMult":
      return "Prize per checkmate";
    case "captureGold":
      return "Gold per pawn taken";
    case "tempoCap":
      return "Gold at full Tempo";
    case "recruit":
      return `${PIECE_PLURAL[effect.piece!][0].toUpperCase()}${PIECE_PLURAL[effect.piece!].slice(1)} in your army`;
    case "armyPower":
      return `${PIECE_NAME[effect.piece!]} strike`;
    case "armySpeed":
      return `${PIECE_NAME[effect.piece!]} move time`;
    case "armyHaste":
    case "teamwork":
    case "armyMult":
      return "Army damage per second";
    case "coachShare":
      return "Wins per coach per minute";
    default:
      return EFFECTS[effect.kind].label;
  }
}

/** A number for an effect line: whole numbers plain, small ones with up to two decimals. */
const amount = (v: number) => (v > 0 && v < 100 && Math.abs(v - Math.round(v)) > 1e-9 ? `${Math.round(v * 100) / 100}` : formatNumber(v));

function formatValue(id: NodeId, value: number): string {
  const effect = nodeById(id).effect!;
  switch (effect.kind) {
    case "handPower":
    case "handMult":
    case "mastersHand":
    case "allPower":
    case "armyPower":
    case "simul":
    case "simulMult":
    case "recruit":
    case "fork":
    case "castling":
    case "coaches":
    case "exposeAt":
      return amount(value);
    case "prizeMult":
    case "captureGold":
      return `${amount(value)} gold`;
    case "armyHaste":
    case "teamwork":
    case "armyMult":
      return `${amount(value)} /s`;
    case "coachShare":
      return amount(value);
    case "armySpeed":
    case "rematchTime":
      return secs(value);
    case "ghostHand":
      return value > 0 ? `${formatNumber(value)} /s` : "none";
    case "discovered":
      return `${amount(value)}× hand`;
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

/** A value with its unit glued on (no-break space), so a narrow row never wraps "9 %" or "4.5 /s". */
const glued = (v: string) => v.replace(/ (?=%|\/s|s$|h$|gold$)/g, "\u00a0");

/** "Hand power: 2 → 3"; maxed: "Hand power: 50". */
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
  /** Why the next level waits ("Beat Bianca Bishop"), null when it does not. */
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
    lockLeague = next.league;
    lockReason = beat(lockLeague);
  }
  let st: TreeNodeState;
  if (level >= maxLevel) st = "maxed";
  else if (level >= 1) st = "owned";
  else if (!isRevealed(state, id)) st = "hidden";
  else if (next?.block === "league") st = "locked";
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
 * The next levels that wait for a boss (for the Tree tab when "Up next" is empty): shown nodes whose
 * next gold level needs a boss beaten, the nearest league first, cheapest first within; at most
 * `max`.
 */
export function lockedNext(state: FactoryState, max = LOCKED_NEXT_MAX): TreeNodeView[] {
  const rows: TreeNodeView[] = [];
  for (const n of TREE) {
    const next = nodeNext(state, n.id);
    if (!next || next.currency !== "gold" || next.block !== "league") continue;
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
  /** Gold multiplier on the board now (×1 … maxMult). */
  goldMult: number;
  maxMult: number;
  /** The meter is full: the board is "on fire", Brilliant chance a little higher. */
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
    cooling: unlocked && value > 0 && now > state.tempo.lastHandAt + TEMPO_GRACE_MS,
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
  /** All gold × this season. */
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
      "Gold, your army, Simul and the coaches",
      "The checkmate counter and the league: back to the Park Bench",
      "Every node of the Opening Tree bought with gold",
      `In return: all gold ${formatMultiplier(nextMultiplier)} all season`,
    ],
    currentTimeMs: Math.max(0, state.stats.timePlayedMs - state.season.startedAtMs),
    records: records.map((r) => ({ season: r.season, timeMs: r.timeMs, best: r.timeMs === best })),
  };
}

// ----- intro and flashes -------------------------------------------------------------------

export interface IntroView {
  /** Show the three panels now (a new game that has not seen them). */
  show: boolean;
  /** One sentence per panel (SPEC §15.9). */
  panels: readonly string[];
}

export const INTRO_PANELS: readonly string[] = [
  "A cheap plastic chess set on a park bench. It is all you have.",
  "Pete the Pawn-Pusher laughs at you and your plastic pieces.",
  "So you take on all comers, climb eight leagues and win one million checkmates to take the Champion's crown.",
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
