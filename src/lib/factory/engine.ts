// Time stepping on a draft (a fresh copy made by the reducer; the caller's state is never
// touched). One step [t0, t1] applies, in this order: workshops, the Apprentice and the sponsors
// produce → the foreman buys → coached boards and queued attacks start → running attacks finish
// (score, luck, pay, gate) → the boss fight's events → incidents. Live steps do everything;
// offline steps only the first four, with coached boards (queued attacks by hand wait for the
// player), and luck counted as its expected value.
import {
  BOSS_NAME,
  BRILLIANCY_OFFER_MS,
  CHECK_AFTER_HIT_MS,
  FINAL_LEAGUE,
  FOREMAN_LEAGUE,
  FOREMAN_MAX_BUYS,
  GOLDEN_KNIGHT_MS,
  HALL_OF_FAME,
  IMMORTAL_POWER,
  INCIDENT_AFTER_FIGHT_MS,
  INCIDENT_GAP_MS,
  INCIDENT_LEAGUE,
  INCIDENT_WEIGHTS,
  LEAGUES,
  MAX_ATTACKS_PER_STEP,
  MAX_FLASHES,
  MAX_TOASTS,
  MAX_VALUE,
  PIECE_NAME,
  PIECE_PLURAL,
  PIECE_VALUE,
  PIECES,
  SEASON_TROPHIES,
  TEMPO_GAIN,
  type TempoAction,
} from "./constants";
import { draw, drawInt, type RngCursor } from "./rng";
import {
  apprenticeStrokes,
  attackMsOf,
  blitzFactorOf,
  bossCooldownMsOf,
  bottleneckPiece,
  brilliantChance,
  brilliantPower,
  coachActive,
  foremanShare,
  gateOf,
  gateRoom,
  goldenKnightWeight,
  immortalShare,
  isUnlocked,
  leagueDef,
  luckExpectation,
  matesInFlight,
  pieceRate,
  prizeOf,
  recipeOf,
  setsInStock,
  sponsorRate,
  tablesOf,
  tempoGoldMult,
  tempoUnlocked,
  tempoValueAt,
  workshopCost,
  workshopPriceFactor,
  zugzwangClicksOf,
  zugzwangMsOf,
} from "./rules";
import type { Attack, FactoryState, Flash, Incident, PieceId, Recipe, Toast } from "./types";

export type StepMode = "live" | "offline";

function cap(v: number): number {
  return Math.min(v, MAX_VALUE);
}

// ----- toasts and flashes ------------------------------------------------------------------

export function pushToast(d: FactoryState, toast: Omit<Toast, "id">): void {
  d.toasts.push({ ...toast, id: d.nextToastId });
  d.nextToastId += 1;
  if (d.toasts.length > MAX_TOASTS) d.toasts.splice(0, d.toasts.length - MAX_TOASTS);
}

type FlashInput = Flash extends infer F ? (F extends Flash ? Omit<F, "id"> : never) : never;

/** Queues a one-shot screen event (the list keeps the newest MAX_FLASHES). */
export function pushFlash(d: FactoryState, flash: FlashInput): void {
  d.flashes = [...d.flashes, { ...flash, id: d.nextFlashId } as Flash];
  d.nextFlashId += 1;
  if (d.flashes.length > MAX_FLASHES) d.flashes = d.flashes.slice(d.flashes.length - MAX_FLASHES);
}

// ----- Tempo -------------------------------------------------------------------------------

/** A hand action at `now` feeds the Tempo meter (once unlocked; never offline). */
export function feedTempo(d: FactoryState, action: TempoAction, now: number): void {
  if (!tempoUnlocked(d) || !Number.isFinite(now)) return;
  const before = tempoValueAt(d, now);
  const value = Math.min(1, before + TEMPO_GAIN[action]);
  if (value >= 1 && before < 1) d.stats.tempoFull += 1;
  d.tempo = { value, lastHandAt: Math.max(now, d.tempo.lastHandAt) };
}

/** Rounds a fractional checkmate count to a whole one without bias (the counter stays whole). */
function wholeMates(x: number, rng: RngCursor): number {
  if (!(x > 0)) return 0;
  const whole = Math.floor(x + 1e-9);
  const frac = x - whole;
  return frac > 1e-9 && draw(rng) < frac ? whole + 1 : whole;
}

// ----- stock -------------------------------------------------------------------------------

export function addPieces(d: FactoryState, piece: PieceId, amount: number): void {
  if (!(amount > 0)) return;
  d.stock[piece] = cap(d.stock[piece] + amount);
  d.stats.made[piece] = cap(d.stats.made[piece] + amount);
}

export function takeRecipe(d: FactoryState, recipe: Recipe, times: number): void {
  for (const p of PIECES) {
    if (recipe[p] > 0) d.stock[p] = Math.max(0, d.stock[p] - recipe[p] * times);
  }
}

function addGold(d: FactoryState, gold: number): void {
  if (!(gold > 0)) return;
  d.gold = cap(d.gold + gold);
  d.stats.goldEarned = cap(d.stats.goldEarned + gold);
}

/** Scores checkmates and pays their prize money (× Tempo at `at`). */
export function scoreMates(d: FactoryState, mates: number, at = d.lastSeen): void {
  if (!(mates > 0)) return;
  d.mates = cap(d.mates + mates);
  addGold(d, mates * prizeOf(d) * tempoGoldMult(d, tempoValueAt(d, at)));
}

// ----- 1. production -----------------------------------------------------------------------

function produce(d: FactoryState, t0: number, t1: number): void {
  const dt = (t1 - t0) / 1000;
  if (!(dt > 0)) return;
  const blitzS = Math.max(0, Math.min(t1, d.incidents.blitzUntil) - t0) / 1000;
  const factor = dt + blitzS * (blitzFactorOf(d) - 1);
  const frozen = d.incidents.active?.kind === "zugzwang" ? d.incidents.active.piece : null;
  for (const p of PIECES) {
    if (p === frozen) continue;
    addPieces(d, p, pieceRate(d, p) * factor);
  }
  // The Apprentice carves the bench's piece (he obeys Zugzwang like a workshop).
  const piece = d.bench.piece;
  const strokes = apprenticeStrokes(d);
  if (strokes > 0 && piece !== frozen && isUnlocked(d, piece)) {
    const total = d.bench.strokes + strokes * factor;
    const value = PIECE_VALUE[piece];
    const made = Math.floor(total / value + 1e-9);
    d.bench.strokes = Math.max(0, total - made * value);
    addPieces(d, piece, made);
  }
  addGold(d, sponsorRate(d) * dt);
}

// ----- 2. the foreman ----------------------------------------------------------------------

/** Buys one workshop of a kind (gold permitting); returns whether it did. */
export function buyOneWorkshop(d: FactoryState, piece: PieceId): boolean {
  const cost = workshopCost(piece, d.workshops[piece], workshopPriceFactor(d));
  if (!(d.gold >= cost) || !isUnlocked(d, piece)) return false;
  d.gold -= cost;
  d.workshops[piece] += 1;
  d.stats.workshopsBought += 1;
  return true;
}

export function foremanUnlocked(d: FactoryState): boolean {
  return d.league >= FOREMAN_LEAGUE;
}

function foremanBuys(d: FactoryState): void {
  if (!d.foreman || !foremanUnlocked(d)) return;
  const share = foremanShare(d);
  const factor = workshopPriceFactor(d);
  for (let i = 0; i < FOREMAN_MAX_BUYS; i++) {
    const piece = bottleneckPiece(d);
    const cost = workshopCost(piece, d.workshops[piece], factor);
    if (!(cost <= d.gold * share)) return;
    if (!buyOneWorkshop(d, piece)) return;
  }
}

// ----- 3./4. boards ------------------------------------------------------------------------

/** Starts an attack on an idle board at time `at`; false when no pieces or the gate is full. */
export function startAttack(d: FactoryState, index: number, at: number): boolean {
  const board = d.boards[index];
  if (!board || board.attack) return false;
  const recipe = recipeOf(d.league);
  const mates = Math.min(tablesOf(d), setsInStock(d.stock, recipe), Math.floor(gateRoom(d) + 1e-9));
  if (!(mates >= 1)) return false;
  takeRecipe(d, recipe, mates);
  const durationMs = attackMsOf(d, board, at);
  board.attack = { endsAt: at + durationMs, durationMs, mates };
  d.stats.attacks += 1;
  return true;
}

/**
 * An attack on board `index` ended at `at` (the board is already free): its checkmates score.
 * Live, a roll can make it Brilliant (× the Brilliant power) or Immortal (× 25); offline the luck
 * counts as its expected value. The counter never passes the gate (room is kept for the attacks
 * still running); the gold is paid in full.
 */
function finishAttack(d: FactoryState, index: number, attack: Attack, at: number, mode: StepMode): void {
  const rng: RngCursor = { seed: d.rng };
  const base = attack.mates;
  let mult = 1;
  let kind: "brilliant" | "immortal" | null = null;
  if (mode === "live") {
    const chance = brilliantChance(d, tempoValueAt(d, at) >= 1);
    if (chance > 0 && draw(rng) < chance) {
      kind = draw(rng) < immortalShare(d) ? "immortal" : "brilliant";
      mult = kind === "immortal" ? IMMORTAL_POWER : brilliantPower(d);
    }
  } else {
    mult = luckExpectation(d);
  }
  const room = Math.max(0, gateOf(d.league) - d.mates - base - matesInFlight(d));
  const extra = Math.min(room, mult > 1 ? wholeMates(base * (mult - 1), rng) : 0);
  d.rng = rng.seed;
  const mates = base + extra;
  d.mates = cap(d.mates + mates);
  const gold = base * mult * prizeOf(d) * tempoGoldMult(d, tempoValueAt(d, at));
  addGold(d, gold);
  if (kind) {
    d.stats.brilliants += 1;
    if (kind === "immortal") d.stats.immortals += 1;
    pushFlash(d, { kind, board: index, mates, gold });
  }
}

function runBoard(d: FactoryState, index: number, t0: number, t1: number, mode: StepMode): void {
  let cursor = t0;
  for (let n = 0; n < MAX_ATTACKS_PER_STEP * 2; n++) {
    const board = d.boards[index];
    if (board.attack) {
      if (board.attack.endsAt > t1) return;
      const attack = board.attack;
      board.attack = null;
      finishAttack(d, index, attack, attack.endsAt, mode);
      cursor = Math.max(cursor, attack.endsAt);
      continue;
    }
    const auto = coachActive(board);
    if (board.queue > 0 && (mode === "live" || auto)) {
      if (!startAttack(d, index, cursor)) return;
      board.queue -= 1;
      continue;
    }
    if (auto && startAttack(d, index, cursor)) continue;
    return;
  }
}

// ----- boss fight --------------------------------------------------------------------------

export function bossName(league: number): string {
  return BOSS_NAME[leagueDef(league).boss];
}

/** The boss is beaten at `at`: league up, unlocks, ceremony; the Champion ends the season. */
export function winFight(d: FactoryState, at: number): void {
  const fight = d.boss.fight;
  if (!fight) return;
  const league = fight.league;
  d.boss.fight = null;
  d.stats.bossesWon += 1;
  if (fight.missed === 0) d.stats.flawlessWins += 1;
  const def = LEAGUES[league];
  if (league === FINAL_LEAGUE) {
    scoreMates(d, 1, at);
    d.league = HALL_OF_FAME;
    d.wonAtMs = d.stats.timePlayedMs;
    d.season = {
      ...d.season,
      records: [...d.season.records, { season: d.season.number, timeMs: Math.max(0, d.stats.timePlayedMs - d.season.startedAtMs) }],
    };
    d.trophies = cap(d.trophies + SEASON_TROPHIES);
    d.ceremonies.push({ id: d.nextCeremonyId++, kind: "million" });
  } else {
    d.league = league + 1;
    d.ceremonies.push({ id: d.nextCeremonyId++, kind: "leagueUp", league: d.league });
  }
  pushToast(d, { kind: "boss", refId: def.boss, text: `${BOSS_NAME[def.boss]} beaten!`, detail: `Unlocked: ${def.unlocks}` });
  scheduleIncidentAfterFight(d, at);
}

/** The fight is lost at `at` (fuse burnt or left): the pieces are gone, a cooldown starts. */
export function loseFight(d: FactoryState, at: number): void {
  if (!d.boss.fight) return;
  d.boss.fight = null;
  d.boss.cooldownUntil = at + bossCooldownMsOf(d);
  d.stats.bossesLost += 1;
  scheduleIncidentAfterFight(d, at);
}

/** Processes the boss fight's timed events up to `t` in time order. */
export function bossEvents(d: FactoryState, t: number): void {
  for (let n = 0; n < 64; n++) {
    const fight = d.boss.fight;
    if (!fight || fight.phase !== "fight") return;
    const strike = fight.strikeLandsAt ?? Infinity;
    const deadline = fight.check ? fight.check.deadline : Infinity;
    const nextCheck = fight.checks.length > 0 ? fight.checks[0] : Infinity;
    const fuse = fight.fuseEndsAt;
    const first = Math.min(strike, deadline, nextCheck, fuse);
    if (first > t) return;
    if (strike === first && strike <= fuse) {
      fight.strikeLandsAt = null;
      fight.hitsLeft -= 1;
      if (fight.hitsLeft <= 0) {
        winFight(d, strike);
        return;
      }
      if (fight.league === FINAL_LEAGUE && fight.hitsLeft === 1) {
        // The Champion's last hit is the final move: the fuse stops, no more checks.
        fight.phase = "finalMove";
        fight.fuseLeftMs = Math.max(0, fuse - strike);
        fight.checks = [];
        fight.check = null;
        return;
      }
      // A quick fight still sees every CHECK!: when the hits left before the end (the Champion's
      // final move excluded) are no more than the CHECK!s to come, the next one comes right away.
      const hitsBeforeEnd = fight.hitsLeft - (fight.league === FINAL_LEAGUE ? 1 : 0);
      const soon = strike + CHECK_AFTER_HIT_MS;
      if (!fight.check && fight.checks.length > 0 && hitsBeforeEnd <= fight.checks.length && fight.checks[0] > soon) fight.checks[0] = soon;
    } else if (deadline === first && deadline <= fuse) {
      fight.check = null;
      fight.missed += 1;
      d.stats.checksMissed += 1;
      fight.fuseEndsAt -= fight.missBurnMs;
      fight.hitsLeft = Math.min(fight.maxHits, fight.hitsLeft + 1);
    } else if (nextCheck === first && nextCheck < fuse) {
      fight.checks.shift();
      if (fight.check) continue;
      if (fight.castles > 0) {
        // Castling: this CHECK! bounces off the rook, blocked for the player.
        fight.castles -= 1;
        fight.blocked += 1;
        d.stats.checksBlocked += 1;
        pushFlash(d, { kind: "castled" });
      } else {
        fight.check = { deadline: nextCheck + fight.blockMs };
      }
    } else {
      loseFight(d, fuse);
      return;
    }
  }
}

/** Ends a fight without a verdict (a save loaded mid-fight, offline time): no stats, no cooldown. */
export function abandonFight(d: FactoryState): void {
  d.boss.fight = null;
}

// ----- incidents ---------------------------------------------------------------------------

function incidentGap(rng: RngCursor): number {
  return drawInt(rng, INCIDENT_GAP_MS[0], INCIDENT_GAP_MS[1]);
}

export function scheduleIncidentAfterFight(d: FactoryState, at: number): void {
  if (d.league < INCIDENT_LEAGUE) return;
  const rng: RngCursor = { seed: d.rng };
  if (d.incidents.nextAt <= 0) d.incidents.nextAt = at + incidentGap(rng);
  d.incidents.nextAt = Math.max(d.incidents.nextAt, at + INCIDENT_AFTER_FIGHT_MS);
  d.rng = rng.seed;
}

function zugzwangPiece(d: FactoryState, rng: RngCursor): PieceId | null {
  const options = PIECES.filter((p) => isUnlocked(d, p) && d.workshops[p] > 0);
  if (options.length === 0) return null;
  return options[Math.floor(draw(rng) * options.length)];
}

function spawnIncident(d: FactoryState, at: number, rng: RngCursor): Incident | null {
  const canZug = d.league < HALL_OF_FAME;
  const weights: [Incident["kind"], number][] = [
    ["goldenKnight", goldenKnightWeight(d)],
    ["brilliancy", d.boards.length > 0 ? INCIDENT_WEIGHTS.brilliancy : 0],
    ["zugzwang", canZug ? INCIDENT_WEIGHTS.zugzwang : 0],
  ];
  const total = weights.reduce((s, [, w]) => s + w, 0);
  let roll = draw(rng) * total;
  let kind: Incident["kind"] = "goldenKnight";
  for (const [k, w] of weights) {
    if (roll < w) {
      kind = k;
      break;
    }
    roll -= w;
  }
  if (kind === "brilliancy") {
    const board = Math.floor(draw(rng) * d.boards.length);
    const puzzleSeed = Math.floor(draw(rng) * 4294967296) >>> 0;
    return { kind, board, phase: "offered", startedAt: at, endsAt: at + BRILLIANCY_OFFER_MS, puzzleSeed };
  }
  if (kind === "zugzwang") {
    const piece = zugzwangPiece(d, rng);
    if (piece) {
      const boss = leagueDef(d.league).boss;
      return { kind, piece, boss, startedAt: at, endsAt: at + zugzwangMsOf(d), clicksLeft: zugzwangClicksOf(d) };
    }
  }
  return { kind: "goldenKnight", startedAt: at, endsAt: at + GOLDEN_KNIGHT_MS };
}

/** The line a Zugzwang shows ("Your knights are going nowhere."). */
export function zugzwangLine(piece: PieceId): string {
  return `Your ${PIECE_PLURAL[piece]} are going nowhere.`;
}

function incidentEvents(d: FactoryState, t: number): void {
  const active = d.incidents.active;
  if (active && t >= active.endsAt) {
    if (active.kind === "brilliancy" && active.phase === "open") d.stats.brilliancyFailed += 1;
    d.incidents.active = null;
  }
  if (d.incidents.active || d.boss.fight || d.league < INCIDENT_LEAGUE) return;
  const rng: RngCursor = { seed: d.rng };
  if (d.incidents.nextAt <= 0) {
    d.incidents.nextAt = t + incidentGap(rng);
    d.rng = rng.seed;
    return;
  }
  if (t < d.incidents.nextAt) return;
  const incident = spawnIncident(d, t, rng);
  d.incidents.active = incident;
  d.incidents.nextAt = t + incidentGap(rng);
  d.rng = rng.seed;
  if (incident?.kind === "zugzwang") {
    pushToast(d, {
      kind: "incident",
      refId: "zugzwang",
      text: zugzwangLine(incident.piece),
      detail: `${BOSS_NAME[incident.boss]} froze your ${PIECE_NAME[incident.piece]} workshops.`,
    });
  }
}

// ----- one step ----------------------------------------------------------------------------

export function step(d: FactoryState, t0: number, t1: number, mode: StepMode): void {
  produce(d, t0, t1);
  foremanBuys(d);
  for (let i = 0; i < d.boards.length; i++) runBoard(d, i, t0, t1, mode);
  if (mode === "live") {
    bossEvents(d, t1);
    incidentEvents(d, t1);
  }
}

/** Current Blitz factor at a time (for the bench). */
export function blitzFactor(d: FactoryState, now: number): number {
  return now < d.incidents.blitzUntil ? blitzFactorOf(d) : 1;
}
