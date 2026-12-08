// Validation of untrusted save data (storage, imports). Pure. Turns any JSON object that claims to
// be a version 4 save into a valid state: wrong types, negative or non-finite numbers, impossible
// league/level combinations and broken positions are repaired. The army is rebuilt on its home
// squares from the recruit levels; a position that does not hold up (no king, pieces off the
// board or on one square, guard points out of range) is replaced by a fresh one. An incident in
// progress ends; a boss fight in progress is kept only as far as calling it off needs (its league):
// the replay that always follows a load (`offline`) ends it, and Blitz.
import { looksLikeSave as looksLikeLegacySave } from "../game/sanitize";
import { isAchievementId } from "./achievements";
import { isSquare, rankOf } from "./board";
import {
  BOSS_COOLDOWN_MS,
  HALL_OF_FAME,
  LEAGUES,
  MAX_COACHES,
  MAX_VALUE,
  MILLION,
  SAVE_VERSION,
  SEASON_TROPHIES,
  TUTORIAL_STEPS,
  isBlackKind,
} from "./constants";
import { startFight, startGame, syncArmy } from "./engine";
import { HINT_IDS, hintsFromProgress } from "./hints";
import { seedFrom } from "./rng";
import { blitzMsOf, coachCountOf, gateOf } from "./rules";
import { createInitialState, defaultSettings, defaultStats } from "./state";
import { ROOT_ID, TREE } from "./tree";
import type { AchievementId, BlackPiece, CoachBoard, FactoryState, GameState, SeasonRecord, SeasonState, Settings, Stats } from "./types";

type Obj = Record<string, unknown>;

function isObj(v: unknown): v is Obj {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Finite number in [0, max], otherwise the fallback. */
function num(v: unknown, fallback: number, max = MAX_VALUE): number {
  if (typeof v !== "number" || !Number.isFinite(v) || v < 0) return fallback;
  return Math.min(v, max);
}

function int(v: unknown, fallback: number, max = Number.MAX_SAFE_INTEGER): number {
  return Math.floor(num(v, fallback, max));
}

function bool(v: unknown, fallback: boolean): boolean {
  return typeof v === "boolean" ? v : fallback;
}

/** Is this a version 4 save (an object with `version: 4`)? */
export function isFactorySave(raw: unknown): raw is Obj {
  return isObj(raw) && raw.version === SAVE_VERSION;
}

/** A save of version 3 (the Checkmate Factory): kept as a backup, never converted (SPEC §15.10). */
export function isV3Save(raw: unknown): boolean {
  return isObj(raw) && raw.version === 3;
}

/** A save of version 1 or 2 (the parked learning game): kept as a backup, never migrated. */
export function isLegacySave(raw: unknown): boolean {
  return looksLikeLegacySave(raw);
}

function sanitizeSettings(raw: unknown): Settings {
  const d = defaultSettings();
  if (!isObj(raw)) return d;
  return {
    volume: Math.min(1, num(raw.volume, d.volume, 1)),
    muted: bool(raw.muted, d.muted),
    relaxedTimers: bool(raw.relaxedTimers, d.relaxedTimers),
    reducedMotion: bool(raw.reducedMotion, d.reducedMotion),
    crt: bool(raw.crt, d.crt),
  };
}

function sanitizeStats(raw: unknown): Stats {
  const d = defaultStats();
  if (!isObj(raw)) return d;
  const out = { ...d };
  for (const key of Object.keys(d) as (keyof Stats)[]) {
    const isCount = key !== "timePlayedMs" && key !== "goldEarned" && key !== "handDamage" && key !== "armyDamage" && key !== "ghostDamage";
    out[key] = isCount ? int(raw[key], 0, 1e15) : num(raw[key], 0);
  }
  return out;
}

function sanitizeSeason(raw: unknown, timePlayedMs: number): SeasonState {
  if (!isObj(raw)) return { number: 1, startedAtMs: 0, records: [] };
  const records: SeasonRecord[] = [];
  if (Array.isArray(raw.records)) {
    for (const r of raw.records.slice(0, 1_000)) {
      if (!isObj(r)) continue;
      records.push({ season: int(r.season, records.length + 1, 1e6), timeMs: num(r.timeMs, 0) });
    }
  }
  const number = Math.max(1, int(raw.number, 1, 1e6), records.length);
  return { number, startedAtMs: Math.min(num(raw.startedAtMs, 0), timePlayedMs), records };
}

/**
 * The black pieces of a saved position, or null when the position does not hold up: one king,
 * at most 32 pieces, squares on ranks 3–8 and all different, 0 < hp ≤ maxHp, ids unique.
 */
function sanitizeBlack(raw: unknown): BlackPiece[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > 32) return null;
  const out: BlackPiece[] = [];
  const squares = new Set<number>();
  const ids = new Set<number>();
  for (const r of raw) {
    if (!isObj(r) || !isBlackKind(r.kind) || !isSquare(r.square) || rankOf(r.square) < 2 || squares.has(r.square)) return null;
    const maxHp = num(r.maxHp, NaN);
    const hp = num(r.hp, NaN, maxHp);
    const id = int(r.id, NaN, 1e12);
    if (!(maxHp > 0) || !(hp > 0) || !Number.isFinite(id) || ids.has(id)) return null;
    squares.add(r.square);
    ids.add(id);
    out.push({ id, kind: r.kind, square: r.square, hp, maxHp, golden: r.kind !== "king" && bool(r.golden, false) });
  }
  return out.filter((p) => p.kind === "king").length === 1 ? out : null;
}

function sanitizeGame(raw: unknown, clock: number): GameState | null {
  if (!isObj(raw)) return null;
  const black = sanitizeBlack(raw.black);
  if (!black) return null;
  const phase = raw.phase === "won" ? "won" : "play";
  const rematchMs = Math.min(num(raw.rematchMs, 0, 10_000), 10_000);
  return {
    gameNo: Math.max(1, int(raw.gameNo, 1, 1e12)),
    phase,
    startedAt: Math.min(num(raw.startedAt, clock), clock),
    black,
    // A pause between games never runs longer than its length from now.
    rematchAt: phase === "won" ? Math.min(num(raw.rematchAt, clock), clock + rematchMs) : 0,
    rematchMs: phase === "won" ? rematchMs : 0,
    endedAt: phase === "won" ? Math.min(num(raw.endedAt, clock), clock) : 0,
    ghostAt: 0,
  };
}

function sanitizeCoaches(raw: unknown, count: number): CoachBoard[] {
  const out: CoachBoard[] = [];
  const list = Array.isArray(raw) ? raw.slice(0, Math.min(MAX_COACHES, count)) : [];
  for (const c of list) {
    if (!isObj(c)) out.push({ progress: 0, wins: 0 });
    else out.push({ progress: Math.min(0.999, num(c.progress, 0, 1)), wins: int(c.wins, 0, 1e15) });
  }
  while (out.length < count) out.push({ progress: 0, wins: 0 });
  return out;
}

/**
 * The validated state of a version 4 save, or null when `raw` is not one. `now` replaces a
 * missing `lastSeen`.
 */
export function sanitizeState(raw: unknown, now: number): FactoryState | null {
  if (!isFactorySave(raw)) return null;
  const clock = Number.isFinite(now) ? now : 0;
  const league = int(raw.league, 0, HALL_OF_FAME);
  const lastSeen = typeof raw.lastSeen === "number" && Number.isFinite(raw.lastSeen) && raw.lastSeen >= 0 ? Math.min(raw.lastSeen, clock) : clock;
  const rng = typeof raw.rng === "number" && Number.isInteger(raw.rng) && raw.rng >= 0 && raw.rng <= 0xffffffff ? raw.rng : seedFrom(clock);
  const base = createInitialState(lastSeen, rng);

  // Counter: inside the league (at least its start, never past its gate).
  const start = league >= HALL_OF_FAME ? MILLION : LEAGUES[league].start;
  const mates = Math.min(Math.max(start, num(raw.mates, 0)), gateOf(league));

  // Tree nodes: never past the last level or a level's league. Mastery levels have no league.
  const upgrades = { ...base.upgrades };
  const rawUpgrades = isObj(raw.upgrades) ? raw.upgrades : {};
  for (const node of TREE) {
    if (node.id === ROOT_ID) continue;
    let level = int(rawUpgrades[node.id], 0, node.levels.length);
    while (level > 0 && node.levels[level - 1].league > league) level -= 1;
    upgrades[node.id] = level;
  }
  const stats = sanitizeStats(raw.stats);

  const d: FactoryState = {
    ...base,
    gold: num(raw.gold, 0),
    mates,
    league,
    upgrades,
    stats,
    settings: sanitizeSettings(raw.settings),
    lastSeen,
    // The saved RNG goes on (the fresh base position above drew from a copy).
    rng,
    flashes: [],
    nextFlashId: Math.max(1, int(raw.nextFlashId, 1, 1e15)),
  };

  // The board: the saved position when it holds up, else a fresh one; the army at home.
  const game = sanitizeGame(raw.game, lastSeen);
  const maxId = game ? Math.max(...game.black.map((b) => b.id)) : 0;
  d.nextPieceId = Math.max(int(raw.nextPieceId, 1, 1e12), maxId + 1, d.nextPieceId);
  if (game) d.game = game;
  else {
    d.game = { ...d.game, gameNo: Math.max(0, int(isObj(raw.game) ? raw.game.gameNo : 0, 0, 1e12) - 1) };
    startGame(d, lastSeen);
  }
  d.army = [];
  syncArmy(d, lastSeen);
  d.coaches = sanitizeCoaches(raw.coaches, coachCountOf(d));

  // Transient play: an incident ends on load; a fight is set up afresh only so the replay after
  // the load can call it off (no verdict); Blitz keeps at most its length.
  const rawBoss = isObj(raw.boss) ? raw.boss : {};
  const cooldown = num(rawBoss.cooldownUntil, 0);
  d.boss = { fight: null, cooldownUntil: Math.min(cooldown, lastSeen + BOSS_COOLDOWN_MS), result: null, losses: int(rawBoss.losses, 0, 1_000) };
  if (isObj(rawBoss.fight) && rawBoss.fight.league === league && league < HALL_OF_FAME) startFight(d, lastSeen);
  d.flashes = [];
  const rawIncidents = isObj(raw.incidents) ? raw.incidents : {};
  d.incidents = {
    nextAt: num(rawIncidents.nextAt, 0),
    active: null,
    blitzUntil: Math.min(num(rawIncidents.blitzUntil, 0), lastSeen + blitzMsOf(d)),
  };

  const rawAchievements = Array.isArray(raw.achievements) ? raw.achievements : [];
  const achievements: AchievementId[] = [];
  for (const a of rawAchievements) if (isAchievementId(a) && !achievements.includes(a)) achievements.push(a);
  d.achievements = achievements;

  d.season = sanitizeSeason(raw.season, stats.timePlayedMs);
  d.trophies = typeof raw.trophies === "number" ? num(raw.trophies, 0) : achievements.length + SEASON_TROPHIES * d.season.records.length;
  d.introDone = bool(raw.introDone, true);
  d.hints = Array.isArray(raw.hints) ? HINT_IDS.filter((id) => (raw.hints as unknown[]).includes(id)) : hintsFromProgress(d);
  const rawTempo = isObj(raw.tempo) ? raw.tempo : {};
  d.tempo = { value: Math.min(1, num(rawTempo.value, 0)), lastHandAt: Math.min(num(rawTempo.lastHandAt, 0), lastSeen) };
  const rawIncome = isObj(raw.income) ? raw.income : {};
  d.income = { rate: num(rawIncome.rate, 0), mark: stats.goldEarned };
  d.recentCaptures = [];

  const rawTutorial = isObj(raw.tutorial) ? raw.tutorial : {};
  d.tutorial = { step: int(rawTutorial.step, 0, TUTORIAL_STEPS.length - 1), skipped: bool(rawTutorial.skipped, false) };
  d.wonAtMs = league >= HALL_OF_FAME ? num(raw.wonAtMs, stats.timePlayedMs) : null;
  return d;
}
