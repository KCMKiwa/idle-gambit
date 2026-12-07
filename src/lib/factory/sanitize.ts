// Validation of untrusted save data (storage, imports). Pure. Turns any JSON object that claims to
// be a version 3 save into a valid state: wrong types, negative or non-finite numbers, too many
// boards and impossible league/unlock combinations are repaired. An incident in progress ends; a
// boss fight in progress is kept only as far as calling it off needs (its league and strikes) and
// Blitz keeps its time left: the replay that always follows a load (`offline`) ends both.
import { looksLikeSave as looksLikeLegacySave } from "../game/sanitize";
import { isAchievementId } from "./achievements";
import {
  ATTACK_MS,
  BLITZ_MS,
  BOSS_COOLDOWN_MS,
  BOSSES,
  COACH_LEAGUE,
  FOREMAN_LEAGUE,
  HALL_OF_FAME,
  LEAGUES,
  MAX_VALUE,
  MILLION,
  PIECE_UNLOCK_LEAGUE,
  PIECE_VALUE,
  PIECES,
  SAVE_VERSION,
  TABLES,
  TOOL_THRESHOLDS,
  TUTORIAL_STEPS,
  UPGRADE_IDS,
  isPieceId,
} from "./constants";
import { seedFrom } from "./rng";
import { boardCap, gateOf, queueCap, toolPiece, upgradeLevels } from "./rules";
import { createInitialState, defaultBoard, defaultSettings, defaultStats } from "./state";
import type { AchievementId, Attack, BoardState, BossFight, FactoryState, PieceId, Settings, Stats, UpgradeId } from "./types";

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

/** Is this a version 3 save (an object with `version: 3`)? */
export function isFactorySave(raw: unknown): raw is Obj {
  return isObj(raw) && raw.version === SAVE_VERSION;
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
  const made = { ...d.made };
  if (isObj(raw.made)) for (const p of PIECES) made[p] = num(raw.made[p], 0);
  return {
    timePlayedMs: num(raw.timePlayedMs, 0),
    clicks: int(raw.clicks, 0),
    made,
    attacks: int(raw.attacks, 0),
    goldEarned: num(raw.goldEarned, 0),
    bossesWon: int(raw.bossesWon, 0, 1e9),
    bossesLost: int(raw.bossesLost, 0, 1e9),
    checksBlocked: int(raw.checksBlocked, 0, 1e9),
    checksMissed: int(raw.checksMissed, 0, 1e9),
    flawlessWins: int(raw.flawlessWins, 0, 1e9),
    brilliancySolved: int(raw.brilliancySolved, 0, 1e9),
    brilliancyFailed: int(raw.brilliancyFailed, 0, 1e9),
    goldenKnights: int(raw.goldenKnights, 0, 1e9),
    workshopsBought: int(raw.workshopsBought, 0),
  };
}

function sanitizeAttack(raw: unknown, now: number): Attack | null {
  if (!isObj(raw)) return null;
  const durationMs = num(raw.durationMs, NaN, ATTACK_MS[0]);
  const mates = int(raw.mates, 0, TABLES[TABLES.length - 1]);
  if (!(durationMs > 0) || mates < 1 || typeof raw.endsAt !== "number" || !Number.isFinite(raw.endsAt)) return null;
  // A clock that went backwards must not leave an attack running for longer than its length.
  const endsAt = Math.min(raw.endsAt, now + durationMs);
  return { endsAt, durationMs, mates };
}

/**
 * A boss fight that was open when the game closed. Only its league (the current one) and its
 * strikes matter: the replay on load (`offline`) calls it off and gives the strikes' pieces back.
 * The rest is a fresh, harmless fight of that boss.
 */
function sanitizeFight(raw: unknown, league: number, at: number): BossFight | null {
  if (!isObj(raw) || league >= HALL_OF_FAME || raw.league !== league) return null;
  const def = BOSSES[league];
  return {
    league,
    phase: "fight",
    startedAt: at,
    hitsLeft: def.hits,
    maxHits: def.hits,
    fuseMs: def.fuseMs,
    fuseEndsAt: at + def.fuseMs,
    fuseLeftMs: def.fuseMs,
    strikeLandsAt: null,
    checks: [],
    check: null,
    strikes: int(raw.strikes, 0, 1_000),
    blocked: 0,
    missed: 0,
    puzzleSeed: 0,
  };
}

/**
 * The validated state of a version 3 save, or null when `raw` is not one. `now` replaces a
 * missing `lastSeen` and anchors running attacks.
 */
export function sanitizeState(raw: unknown, now: number): FactoryState | null {
  if (!isFactorySave(raw)) return null;
  const clock = Number.isFinite(now) ? now : 0;
  const base = createInitialState(clock);
  const league = int(raw.league, 0, HALL_OF_FAME);
  const unlocked = (p: PieceId) => league >= PIECE_UNLOCK_LEAGUE[p];

  // Counter: inside the league (at least its start, never past its gate).
  const start = league >= HALL_OF_FAME ? MILLION : LEAGUES[league].start;
  let mates = Math.max(start, num(raw.mates, 0));
  mates = Math.min(mates, gateOf(league));

  const stock = { ...base.stock };
  const workshops = { ...base.workshops };
  const rawStock = isObj(raw.stock) ? raw.stock : {};
  const rawWorkshops = isObj(raw.workshops) ? raw.workshops : {};
  for (const p of PIECES) {
    stock[p] = unlocked(p) ? num(rawStock[p], 0) : 0;
    workshops[p] = unlocked(p) ? int(rawWorkshops[p], 0, 100_000) : 0;
  }

  // Upgrades: never past the last level, a level's league or a tool tier's workshop count.
  const upgrades = { ...base.upgrades };
  const rawUpgrades = isObj(raw.upgrades) ? raw.upgrades : {};
  for (const id of UPGRADE_IDS) {
    const levels = upgradeLevels(id);
    let level = int(rawUpgrades[id], 0, levels.length);
    while (level > 0 && levels[level - 1].league > league) level -= 1;
    const piece = toolPiece(id);
    if (piece) {
      while (level > 0 && (TOOL_THRESHOLDS[level - 1] > workshops[piece] || !unlocked(piece))) level -= 1;
    }
    upgrades[id as UpgradeId] = level;
  }
  const settings = sanitizeSettings(raw.settings);
  const stats = sanitizeStats(raw.stats);

  const rawBench = isObj(raw.bench) ? raw.bench : {};
  const benchPiece: PieceId = isPieceId(rawBench.piece) && unlocked(rawBench.piece) ? rawBench.piece : "pawn";
  const strokes = int(rawBench.strokes, 0, PIECE_VALUE[benchPiece] - 1);

  const draft: FactoryState = {
    ...base,
    gold: num(raw.gold, 0),
    stock,
    bench: { piece: benchPiece, strokes },
    workshops,
    mates,
    league,
    upgrades,
    foreman: league >= FOREMAN_LEAGUE && bool(raw.foreman, false),
    stats,
    settings,
    lastSeen: typeof raw.lastSeen === "number" && Number.isFinite(raw.lastSeen) && raw.lastSeen >= 0 ? Math.min(raw.lastSeen, clock) : clock,
    rng: typeof raw.rng === "number" && Number.isInteger(raw.rng) && raw.rng >= 0 && raw.rng <= 0xffffffff ? raw.rng : seedFrom(clock),
  };

  // Boards: one to the league's cap; coaches only from league 3 on; attacks never past the gate.
  const rawBoards = Array.isArray(raw.boards) ? raw.boards.slice(0, boardCap(league)) : [];
  const qCap = queueCap(draft);
  const boards: BoardState[] = rawBoards.map((b) => {
    if (!isObj(b)) return defaultBoard();
    const coach = league >= COACH_LEAGUE && bool(b.coach, false);
    return {
      attack: sanitizeAttack(b.attack, clock),
      queue: int(b.queue, 0, qCap),
      coach,
      benched: coach && bool(b.benched, false),
    };
  });
  if (boards.length === 0) boards.push(defaultBoard());
  let room = Math.max(0, gateOf(league) - mates);
  for (const b of boards) {
    if (!b.attack) continue;
    if (b.attack.mates > room) b.attack = null;
    else room -= b.attack.mates;
  }
  draft.boards = boards;

  // Transient play: an incident ends on load; a fight and Blitz are ended by the replay after the
  // load (see `sanitizeFight`); the incident clock keeps its time.
  const rawBoss = isObj(raw.boss) ? raw.boss : {};
  const cooldown = num(rawBoss.cooldownUntil, 0);
  draft.boss = { fight: sanitizeFight(rawBoss.fight, league, draft.lastSeen), cooldownUntil: Math.min(cooldown, draft.lastSeen + BOSS_COOLDOWN_MS) };
  const rawIncidents = isObj(raw.incidents) ? raw.incidents : {};
  draft.incidents = {
    nextAt: num(rawIncidents.nextAt, 0),
    active: null,
    blitzUntil: Math.min(num(rawIncidents.blitzUntil, 0), draft.lastSeen + BLITZ_MS),
  };

  const rawAchievements = Array.isArray(raw.achievements) ? raw.achievements : [];
  const achievements: AchievementId[] = [];
  for (const a of rawAchievements) if (isAchievementId(a) && !achievements.includes(a)) achievements.push(a);
  draft.achievements = achievements;

  const rawTutorial = isObj(raw.tutorial) ? raw.tutorial : {};
  draft.tutorial = { step: int(rawTutorial.step, 0, TUTORIAL_STEPS.length - 1), skipped: bool(rawTutorial.skipped, false) };

  if (league >= HALL_OF_FAME) {
    draft.wonAtMs = num(raw.wonAtMs, stats.timePlayedMs);
  } else {
    draft.wonAtMs = null;
  }
  return draft;
}
