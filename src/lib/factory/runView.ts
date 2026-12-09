// View models of the Stage (version 4.1, SPEC §16.2): what the run column and the shop column
// need beyond `boardView.ts` and `treeView.ts`. Pure functions of the state.
//
// ## UI contract
//
// - `ladderView(state): LadderView` — the league ladder of the run column: eight `rungs` (index,
//   name, boss id and name, `status` "done" | "current" | "later"), the `crown` (the Hall of Fame:
//   "current" once every league is won, else "later") and the `line` under it ("League 2 of 8 ·
//   Chess Café"; "Hall of Fame · 8 of 8 won").
// - `shownLeague(state)` — the league the felt and the ladder show: the one before a league change
//   until its LEAGUE UP (newspaper and chapter card) is done.
// - `stageLeagueKey(state)` — "0".."7" or "hall": the stage root's `data-league` (the felt colours).
// - `upNextEffect(state, id): UpNextEffect` — line 2 of an Up next row: "Hand 6 → 7" with the
//   short label of the effect kind (`shortEffectLabel`), the label dropped when the whole line would
//   pass `UP_NEXT_EFFECT_MAX` characters ("1.25K gold → 1.5K gold").
import { BOSS_NAME, HALL_OF_FAME, HALL_OF_FAME_NAME, LEAGUES } from "./constants";
import { nodeById, shortEffectLabel, type NodeId } from "./tree";
import { effectText } from "./treeView";
import type { BossId, FactoryState } from "./types";

// ----- the league ladder --------------------------------------------------------------------

export type LadderStatus = "done" | "current" | "later";

export interface LadderRung {
  index: number;
  name: string;
  bossId: BossId;
  bossName: string;
  status: LadderStatus;
}

export interface LadderView {
  rungs: LadderRung[];
  /** The crown at the end of the ladder: the Hall of Fame. */
  crown: { name: string; status: "current" | "later" };
  /** "League 2 of 8 · Chess Café". */
  line: string;
}

export function ladderView(state: FactoryState): LadderView {
  const total = LEAGUES.length;
  const league = shownLeague(state);
  const hall = league >= HALL_OF_FAME;
  const rungs = LEAGUES.map(
    (l): LadderRung => ({
      index: l.index,
      name: l.name,
      bossId: l.boss,
      bossName: BOSS_NAME[l.boss],
      status: league > l.index ? "done" : league === l.index ? "current" : "later",
    }),
  );
  const line = hall ? `${HALL_OF_FAME_NAME} · ${total} of ${total} won` : `League ${league + 1} of ${total} · ${LEAGUES[league].name}`;
  return { rungs, crown: { name: HALL_OF_FAME_NAME, status: hall ? "current" : "later" }, line };
}

/**
 * The league the felt and the ladder show (SPEC §16.4 item 9): the state's league, except while
 * the LEAGUE UP of a league change waits or plays (newspaper, chapter card): then the league before
 * it, so the felt changes and the crest pops when the chapter card leaves. The same for the ONE
 * MILLION ceremony that opens the Hall of Fame (until "Keep playing").
 */
export function shownLeague(state: FactoryState): number {
  let league = state.league;
  for (const c of state.ceremonies) {
    if (c.kind === "leagueUp") league = Math.min(league, c.league - 1);
    // The million opens the Hall of Fame: the World Championship stays until its ceremony is done.
    if (c.kind === "million" && state.league >= HALL_OF_FAME) league = Math.min(league, HALL_OF_FAME - 1);
  }
  return Math.min(HALL_OF_FAME, Math.max(0, Math.floor(Number.isFinite(league) ? league : 0)));
}

/** The stage root's `data-league`: "0".."7", or "hall" in the Hall of Fame (of `shownLeague`). */
export function stageLeagueKey(state: FactoryState): string {
  const league = shownLeague(state);
  return league >= HALL_OF_FAME ? "hall" : String(league);
}

// ----- the Up next effect line ----------------------------------------------------------------

/** Characters line 2 of an Up next row may take with its label (SPEC §16.2). */
export const UP_NEXT_EFFECT_MAX = 26;

export interface UpNextEffect {
  /** The short label, or null when it was dropped for the width. */
  label: string | null;
  now: string;
  /** After the next level; null when maxed. */
  next: string | null;
  /** The whole line as shown: "Hand 6 → 7". */
  text: string;
}

const UNITS: readonly [number, string][] = [
  [1e12, "T"],
  [1e9, "B"],
  [1e6, "M"],
  [1e3, "K"],
];

/** 113,406 → "113.4K", 1,234,567 → "1.23M" (one decimal from 10, else two); under 10,000 unchanged. */
export function compactValue(v: number): string {
  if (!Number.isFinite(v) || Math.abs(v) < 1e4) return v.toLocaleString("en-US", { maximumFractionDigits: 2 });
  for (const [unit, suffix] of UNITS) {
    if (Math.abs(v) < unit) continue;
    const m = v / unit;
    const digits = Math.abs(m) >= 10 ? 1 : 2;
    return `${Number(m.toFixed(digits))}${suffix}`;
  }
  return String(v);
}

/** Every long number written with thousands separators ("113,406") made compact ("113.4K"). */
function compactNumbers(text: string): string {
  return text.replace(/\d{1,3}(?:,\d{3})+(?:\.\d+)?/g, (n) => compactValue(Number(n.replace(/,/g, ""))));
}

/**
 * Line 2 of an Up next row: "label now → next"; without the label when that passes 26 characters;
 * if the values alone still do, with compact numbers ("113.4K gold → 136.1K gold").
 */
export function upNextEffect(state: FactoryState, id: NodeId): UpNextEffect {
  const effect = nodeById(id).effect;
  const e = effectText(state, id);
  if (!effect) return { label: null, now: e.now, next: e.next, text: "" };
  const label = shortEffectLabel(effect.kind, effect.piece);
  const line = (now: string, next: string | null) => (next === null ? now : `${now} → ${next}`);
  const full = `${label} ${line(e.now, e.next)}`;
  if (full.length <= UP_NEXT_EFFECT_MAX) return { label, now: e.now, next: e.next, text: full };
  if (line(e.now, e.next).length <= UP_NEXT_EFFECT_MAX) return { label: null, now: e.now, next: e.next, text: line(e.now, e.next) };
  const now = compactNumbers(e.now);
  const next = e.next === null ? null : compactNumbers(e.next);
  return { label: null, now, next, text: line(now, next) };
}
