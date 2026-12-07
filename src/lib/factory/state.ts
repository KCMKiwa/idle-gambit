// The initial state of a new factory and the defaults the sanitizer falls back to.
import { defaultSettings } from "../game/state";
import { PIECES, SAVE_VERSION, UPGRADE_IDS } from "./constants";
import { seedFrom } from "./rng";
import type { BoardState, FactoryState, PieceId, Settings, Stats, UpgradeId } from "./types";

export { defaultSettings };

export function pieceRecord(value: number): Record<PieceId, number> {
  const out = {} as Record<PieceId, number>;
  for (const p of PIECES) out[p] = value;
  return out;
}

export function defaultUpgrades(): Record<UpgradeId, number> {
  const out = {} as Record<UpgradeId, number>;
  for (const id of UPGRADE_IDS) out[id] = 0;
  return out;
}

export function defaultBoard(): BoardState {
  return { attack: null, queue: 0, coach: false, benched: false };
}

export function defaultStats(): Stats {
  return {
    timePlayedMs: 0,
    clicks: 0,
    made: pieceRecord(0),
    attacks: 0,
    goldEarned: 0,
    bossesWon: 0,
    bossesLost: 0,
    checksBlocked: 0,
    checksMissed: 0,
    flawlessWins: 0,
    brilliancySolved: 0,
    brilliancyFailed: 0,
    goldenKnights: 0,
    workshopsBought: 0,
  };
}

/** A new game at the clock `now`; the RNG seed comes from `now` unless given. */
export function createInitialState(now: number, seed?: number, settings: Settings = defaultSettings()): FactoryState {
  const clock = Number.isFinite(now) ? now : 0;
  return {
    version: SAVE_VERSION,
    gold: 0,
    stock: pieceRecord(0),
    bench: { piece: "pawn", strokes: 0 },
    workshops: pieceRecord(0),
    mates: 0,
    league: 0,
    boards: [defaultBoard()],
    upgrades: defaultUpgrades(),
    foreman: false,
    boss: { fight: null, cooldownUntil: 0 },
    incidents: { nextAt: 0, active: null, blitzUntil: 0 },
    stats: defaultStats(),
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
}

/**
 * A deep copy for the reducer to work on (the input state is never touched). Everything in the
 * state is plain data, so a structural copy is enough.
 */
export function cloneState(s: FactoryState): FactoryState {
  return {
    ...s,
    stock: { ...s.stock },
    bench: { ...s.bench },
    workshops: { ...s.workshops },
    boards: s.boards.map((b) => ({ ...b, attack: b.attack ? { ...b.attack } : null })),
    upgrades: { ...s.upgrades },
    boss: {
      ...s.boss,
      fight: s.boss.fight ? { ...s.boss.fight, checks: s.boss.fight.checks.slice(), check: s.boss.fight.check ? { ...s.boss.fight.check } : null } : null,
    },
    incidents: { ...s.incidents, active: s.incidents.active ? { ...s.incidents.active } : null },
    stats: { ...s.stats, made: { ...s.stats.made } },
    achievements: s.achievements.slice(),
    toasts: s.toasts.slice(),
    ceremonies: s.ceremonies.slice(),
    tutorial: { ...s.tutorial },
    settings: { ...s.settings },
    offline: s.offline ? { ...s.offline, made: { ...s.offline.made } } : null,
  };
}
