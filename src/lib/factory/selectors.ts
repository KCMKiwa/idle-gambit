// View models of version 4 besides the board (`boardView.ts`) and the tree (`treeView.ts`): the
// league, the LEAGUE UP ceremony, incidents, Blitz, the records and the end. Pure functions of the
// state; components show these and dispatch actions, they hold no game maths.
import { achievementRows } from "./achievements";
import { BLITZ_GOLD, BLITZ_SPEED, BOSS_NAME, HALL_OF_FAME, HALL_OF_FAME_NAME, LEAGUES, MILLION } from "./constants";
import { autoGoldRate, autoMateRate, brilliancyMates } from "./engine";
import { armySizeOf, atGate, blitzMsOf, coachCountOf, gateOf, isEnded, leagueDef, leagueProgress, prizeOf, simulOf } from "./rules";
import type { AchievementId, BossId, FactoryState } from "./types";

const floor = (v: number) => Math.floor(v + 1e-9);

/** "Beat Sir Knightley": the boss whose defeat reaches `league`. */
export function beatText(league: number): string {
  return `Beat ${BOSS_NAME[LEAGUES[Math.max(0, Math.min(7, league - 1))].boss]}`;
}

/** Name of a league index (8 = the Hall of Fame). */
export function leagueName(league: number): string {
  return league >= HALL_OF_FAME ? HALL_OF_FAME_NAME : leagueDef(league).name;
}

// ----- league ------------------------------------------------------------------------------

export interface LeagueInfo {
  index: number;
  name: string;
  /** The league's gate as shown ("Boss in 655"); null in the Hall of Fame. */
  gate: number | null;
  /** Checkmates left until the counter stops (0 at the gate). */
  matesToGate: number;
  atGate: boolean;
  /** Progress through the league, 0..1. */
  progress: number;
  bossId: BossId | null;
  bossName: string | null;
  /** What beating this league's boss unlocks. */
  unlocks: string | null;
  hallOfFame: boolean;
}

/** The current league for the top bar and the boss card. */
export function leagueInfo(state: FactoryState): LeagueInfo {
  if (isEnded(state)) {
    return {
      index: state.league,
      name: HALL_OF_FAME_NAME,
      gate: null,
      matesToGate: 0,
      atGate: false,
      progress: 1,
      bossId: null,
      bossName: null,
      unlocks: null,
      hallOfFame: true,
    };
  }
  const def = leagueDef(state.league);
  return {
    index: state.league,
    name: def.name,
    gate: def.gate,
    matesToGate: Math.max(0, gateOf(state.league) - floor(state.mates)),
    atGate: atGate(state),
    progress: leagueProgress(state),
    bossId: def.boss,
    bossName: BOSS_NAME[def.boss],
    unlocks: def.unlocks,
    hallOfFame: false,
  };
}

export interface LeagueUpView {
  league: number;
  name: string;
  /** The boss whose defeat reached this league (null for league 0). */
  bossId: BossId | null;
  /** What the win unlocked, one line each ("Knights", "Simul"). */
  unlocks: string[];
}

/** The LEAGUE UP ceremony of `league` (the league just reached). */
export function leagueUpView(league: number): LeagueUpView {
  const l = Math.max(0, Math.min(HALL_OF_FAME, Math.floor(league)));
  const beaten = l > 0 ? LEAGUES[Math.min(7, l - 1)] : null;
  const unlocks = beaten
    ? beaten.unlocks
        .split(",")
        .map((part) => part.trim())
        .filter((part) => part.length > 0)
        .map((part) => part[0].toUpperCase() + part.slice(1))
    : [];
  return { league: l, name: leagueName(l), bossId: beaten ? beaten.boss : null, unlocks };
}

// ----- incidents ---------------------------------------------------------------------------

export type IncidentView =
  /** `startedAt`: when the incident (for an open Brilliancy: the puzzle) started, game clock; `totalMs`: its full length. */
  | { kind: "goldenKnight"; square: number; startedAt: number; totalMs: number; msLeft: number }
  | { kind: "blunder"; square: number; startedAt: number; totalMs: number; msLeft: number }
  | {
      kind: "brilliancy";
      square: number;
      startedAt: number;
      totalMs: number;
      phase: "offered" | "open";
      msLeft: number;
      /** Checkmates and gold a solve pays (shown before solving). */
      rewardMates: number;
      rewardGold: number;
      puzzleSeed: number;
    };

/** The active incident, null when none. */
export function incidentView(state: FactoryState, now: number = state.lastSeen): IncidentView | null {
  const a = state.incidents.active;
  if (!a) return null;
  const msLeft = Math.max(0, a.endsAt - now);
  const totalMs = Math.max(1, a.endsAt - a.startedAt);
  if (a.kind === "brilliancy") {
    const mates = brilliancyMates(state);
    return {
      kind: a.kind,
      square: a.square,
      startedAt: a.startedAt,
      totalMs,
      phase: a.phase,
      msLeft,
      rewardMates: mates,
      rewardGold: Math.max(mates, 5) * prizeOf(state),
      puzzleSeed: a.puzzleSeed,
    };
  }
  return { kind: a.kind, square: a.square, startedAt: a.startedAt, totalMs, msLeft };
}

export interface BlitzView {
  active: boolean;
  msLeft: number;
  /** Gold × this during Blitz. */
  goldFactor: number;
  /** The army moves this many times as fast. */
  speedFactor: number;
  /** Length of one Blitz. */
  totalMs: number;
}

/** Blitz (gold ×5, the army twice as fast) for its chip. */
export function blitzView(state: FactoryState, now: number = state.lastSeen): BlitzView {
  const msLeft = Math.max(0, state.incidents.blitzUntil - now);
  return { active: msLeft > 0, msLeft, goldFactor: BLITZ_GOLD, speedFactor: BLITZ_SPEED, totalMs: blitzMsOf(state) };
}

// ----- rates -------------------------------------------------------------------------------

/** Gold per second shown: the measured average, or the automation's estimate when that is higher. */
export function goldRate(state: FactoryState): number {
  return Math.max(state.income.rate, autoGoldRate(state));
}

/** Checkmates per second the army and the coaches make by themselves (0 at the gate). */
export function mateRate(state: FactoryState): number {
  return atGate(state) ? 0 : autoMateRate(state);
}

// ----- records and the end -----------------------------------------------------------------

export interface LadderRow {
  index: number;
  name: string;
  /** First checkmate of the league (the previous gate). */
  start: number;
  gate: number;
  bossId: BossId;
  bossName: string;
  unlocks: string;
  beaten: boolean;
  current: boolean;
}

export interface RecordsView {
  timePlayedMs: number;
  hits: number;
  captures: number;
  handCaptures: number;
  armyCaptures: number;
  games: number;
  coachGames: number;
  mates: number;
  goldEarned: number;
  /** Share of all damage dealt by the hand (Ghost Hand included), 0..1. */
  handShare: number;
  armySize: number;
  simul: number;
  coaches: number;
  bossesWon: number;
  bossesLost: number;
  checksBlocked: number;
  checksMissed: number;
  brilliants: number;
  immortals: number;
  brilliancySolved: number;
  brilliancyFailed: number;
  goldenKnights: number;
  blunders: number;
  bestSweep: number;
  achievements: { id: AchievementId; name: string; description: string; earned: boolean }[];
  achievementsEarned: number;
  ladder: LadderRow[];
}

/** The Records: statistics, achievements, the league ladder. */
export function recordsView(state: FactoryState): RecordsView {
  const achievements = achievementRows(state);
  const s = state.stats;
  const hand = s.handDamage + s.ghostDamage;
  const all = hand + s.armyDamage;
  return {
    timePlayedMs: s.timePlayedMs,
    hits: s.hits,
    captures: s.handCaptures + s.armyCaptures,
    handCaptures: s.handCaptures,
    armyCaptures: s.armyCaptures,
    games: s.games,
    coachGames: s.coachGames,
    mates: floor(state.mates),
    goldEarned: s.goldEarned,
    handShare: all > 0 ? hand / all : 0,
    armySize: armySizeOf(state),
    simul: simulOf(state),
    coaches: coachCountOf(state),
    bossesWon: s.bossesWon,
    bossesLost: s.bossesLost,
    checksBlocked: s.checksBlocked,
    checksMissed: s.checksMissed,
    brilliants: s.brilliants,
    immortals: s.immortals,
    brilliancySolved: s.brilliancySolved,
    brilliancyFailed: s.brilliancyFailed,
    goldenKnights: s.goldenKnights,
    blunders: s.blunders,
    bestSweep: s.bestSweep,
    achievements,
    achievementsEarned: achievements.filter((a) => a.earned).length,
    ladder: LEAGUES.map((l) => ({
      index: l.index,
      name: l.name,
      start: l.start,
      gate: l.gate,
      bossId: l.boss,
      bossName: BOSS_NAME[l.boss],
      unlocks: l.unlocks,
      beaten: state.league > l.index,
      current: state.league === l.index,
    })),
  };
}

export interface Ending {
  /** Checkmate 1,000,000 was played. */
  won: boolean;
  /** Time played when it happened. */
  wonAtMs: number | null;
  timePlayedMs: number;
  hits: number;
  captures: number;
  bossesLost: number;
  checksBlocked: number;
  brilliancySolved: number;
  mates: number;
  target: number;
}

/** The victory card (§13.5). */
export function ending(state: FactoryState): Ending {
  return {
    won: state.wonAtMs !== null,
    wonAtMs: state.wonAtMs,
    timePlayedMs: state.stats.timePlayedMs,
    hits: state.stats.hits,
    captures: state.stats.handCaptures + state.stats.armyCaptures,
    bossesLost: state.stats.bossesLost,
    checksBlocked: state.stats.checksBlocked,
    brilliancySolved: state.stats.brilliancySolved,
    mates: floor(state.mates),
    target: MILLION,
  };
}

export interface CounterView {
  /** Whole checkmates so far. */
  mates: number;
  /** The goal: 1,000,000. */
  target: number;
  /** Progress to the million, 0..1. */
  fraction: number;
  /** Checkmates per second the army and coaches make by themselves. */
  rate: number;
  /** Gold per second. */
  goldRate: number;
}

/** The checkmate counter: `12,345 / 1,000,000`, its bar and the rates. */
export function counterView(state: FactoryState): CounterView {
  const mates = floor(state.mates);
  return {
    mates,
    target: MILLION,
    fraction: Math.max(0, Math.min(1, mates / MILLION)),
    rate: mateRate(state),
    goldRate: goldRate(state),
  };
}
