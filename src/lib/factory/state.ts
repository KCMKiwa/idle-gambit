// The initial state of a new game of version 4 and the defaults the sanitizer falls back to.
import { defaultSettings } from "../game/state";
import { SAVE_VERSION } from "./constants";
import { startGame } from "./engine";
import { seedFrom } from "./rng";
import type { NodeId } from "./tree";
import { emptyLevels } from "./treeRules";
import type { FactoryState, GameState, IncomeState, SeasonState, Settings, Stats, TempoState } from "./types";

export { defaultSettings };

/** Every tree node at level 0, the root (the king) at 1. */
export function defaultUpgrades(): Record<NodeId, number> {
  return emptyLevels();
}

export function defaultTempo(): TempoState {
  return { value: 0, lastHandAt: 0 };
}

export function defaultSeason(): SeasonState {
  return { number: 1, startedAtMs: 0, records: [] };
}

export function defaultIncome(): IncomeState {
  return { rate: 0, mark: 0 };
}

export function defaultStats(): Stats {
  return {
    timePlayedMs: 0,
    hits: 0,
    handCaptures: 0,
    armyCaptures: 0,
    games: 0,
    coachGames: 0,
    handDamage: 0,
    armyDamage: 0,
    ghostDamage: 0,
    goldEarned: 0,
    bossesWon: 0,
    bossesLost: 0,
    checksBlocked: 0,
    checksMissed: 0,
    flawlessWins: 0,
    fastWins: 0,
    brilliancySolved: 0,
    brilliancyFailed: 0,
    goldenKnights: 0,
    blunders: 0,
    brilliants: 0,
    immortals: 0,
    tempoFull: 0,
    bestSweep: 0,
  };
}

/** A game record before the first position is set up (`startGame` fills it). */
export function emptyGame(): GameState {
  return { gameNo: 0, phase: "play", startedAt: 0, black: [], rematchAt: 0, rematchMs: 0, endedAt: 0, ghostAt: 0 };
}

/** A new game at the clock `now`; the RNG seed comes from `now` unless given. */
export function createInitialState(now: number, seed?: number, settings: Settings = defaultSettings()): FactoryState {
  const clock = Number.isFinite(now) ? now : 0;
  const s: FactoryState = {
    version: SAVE_VERSION,
    gold: 0,
    mates: 0,
    league: 0,
    upgrades: defaultUpgrades(),
    trophies: 0,
    tempo: defaultTempo(),
    season: defaultSeason(),
    introDone: false,
    hints: [],
    game: emptyGame(),
    army: [],
    nextPieceId: 1,
    coaches: [],
    flashes: [],
    nextFlashId: 1,
    boss: { fight: null, cooldownUntil: 0, result: null, losses: 0 },
    incidents: { nextAt: 0, active: null, blitzUntil: 0 },
    stats: defaultStats(),
    recentCaptures: [],
    income: defaultIncome(),
    achievements: [],
    toasts: [],
    nextToastId: 1,
    ceremonies: [],
    nextCeremonyId: 1,
    tutorial: { step: 0, skipped: false },
    settings: { ...settings },
    wonAtMs: null,
    lastSeen: clock,
    rng: (seed ?? seedFrom(clock)) >>> 0,
    offline: null,
  };
  startGame(s, clock);
  // The first position needs no "slide in".
  s.flashes = [];
  return s;
}

/**
 * A deep copy for the reducer to work on (the input state is never touched). Everything in the
 * state is plain data, so a structural copy is enough. `upgrades` is shared: it is never changed
 * in place, every new level replaces the object (the effect totals are cached per object).
 */
export function cloneState(s: FactoryState): FactoryState {
  return {
    ...s,
    upgrades: s.upgrades,
    tempo: { ...s.tempo },
    season: { ...s.season, records: s.season.records.slice() },
    game: { ...s.game, black: s.game.black.map((b) => ({ ...b })) },
    army: s.army.map((w) => ({ ...w })),
    coaches: s.coaches.map((c) => ({ ...c })),
    flashes: s.flashes.slice(),
    boss: {
      ...s.boss,
      fight: s.boss.fight ? { ...s.boss.fight, checks: s.boss.fight.checks.slice(), check: s.boss.fight.check ? { ...s.boss.fight.check } : null } : null,
      result: s.boss.result ? { ...s.boss.result } : null,
    },
    incidents: { ...s.incidents, active: s.incidents.active ? { ...s.incidents.active } : null },
    stats: { ...s.stats },
    recentCaptures: s.recentCaptures.slice(),
    income: { ...s.income },
    achievements: s.achievements.slice(),
    hints: s.hints.slice(),
    toasts: s.toasts.slice(),
    ceremonies: s.ceremonies.slice(),
    tutorial: { ...s.tutorial },
    settings: { ...s.settings },
    offline: s.offline ? { ...s.offline } : null,
  };
}
