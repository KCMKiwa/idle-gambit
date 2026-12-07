// The rules as pure functions of the state: costs, rates, recipes, gates. Shared by the reducer,
// the selectors, the achievements and the simulation (no view text here).
import {
  ATTACK_MS,
  BLITZ_FACTOR,
  BOARD_COST_MATES,
  BRILLIANCY_RATE_S,
  BRILLIANCY_TABLES,
  BOSSES,
  CLICK_POWER,
  COACH_BASE_MATES,
  COACH_LEAGUE,
  COACH_COST_GROWTH,
  COACH_TRAINING,
  FINAL_LEAGUE,
  HALL_OF_FAME,
  LEAGUES,
  LEAGUE_FAME,
  MAX_BOARDS,
  MILLION,
  MIN_ATTACK_MS,
  NIGHT_SHIFT,
  PIECE_UNLOCK_LEAGUE,
  PIECES,
  PRIZE,
  PRIZE_UPGRADE_FACTOR,
  QUEUE,
  TABLES,
  TOOL_COST_FACTOR,
  TOOL_THRESHOLDS,
  TOOL_UPGRADE,
  UPGRADE_SPEC,
  WORKSHOP_BASE_MATES,
  WORKSHOP_BASE_RATE,
  WORKSHOP_COST_GROWTH,
  type LeagueDef,
  type UpgradeLevel,
} from "./constants";
import type { BoardState, FactoryState, PieceId, Recipe, UpgradeId } from "./types";

// ----- leagues and gates -------------------------------------------------------------------

/** League table row whose recipe, prize and boss apply (the Hall of Fame uses league 7). */
export function leagueDef(league: number): LeagueDef {
  return LEAGUES[Math.max(0, Math.min(FINAL_LEAGUE, Math.floor(league)))];
}

/**
 * Where the counter stops in a league: the league's gate, except the World Championship, which
 * stops at 999,999 (checkmate 1,000,000 is the final move). No gate in the Hall of Fame.
 */
export function gateOf(league: number): number {
  if (league >= HALL_OF_FAME) return Infinity;
  if (league === FINAL_LEAGUE) return MILLION - 1;
  return leagueDef(league).gate;
}

export function isEnded(state: FactoryState): boolean {
  return state.league >= HALL_OF_FAME;
}

/** The counter is at the gate: boards stop, the boss can be challenged. */
export function atGate(state: FactoryState): boolean {
  return state.league < HALL_OF_FAME && state.mates >= gateOf(state.league);
}

/** Checkmates already promised to running attacks. */
export function matesInFlight(state: FactoryState): number {
  let n = 0;
  for (const b of state.boards) if (b.attack) n += b.attack.mates;
  return n;
}

/** Checkmates that may still be started before the gate. */
export function gateRoom(state: FactoryState): number {
  return Math.max(0, gateOf(state.league) - state.mates - matesInFlight(state));
}

export function recipeOf(league: number): Recipe {
  return leagueDef(league).recipe;
}

/** A strike in the boss fight of `league` costs this. */
export function bossRecipeOf(league: number): Recipe {
  const r = recipeOf(league);
  const f = BOSSES[Math.max(0, Math.min(FINAL_LEAGUE, league))].factor;
  return { pawn: r.pawn * f, knight: r.knight * f, bishop: r.bishop * f, rook: r.rook * f, queen: r.queen * f };
}

/** How many times `recipe` fits in the stock (whole sets). */
export function setsInStock(stock: Record<PieceId, number>, recipe: Recipe): number {
  let sets = Infinity;
  for (const p of PIECES) {
    if (recipe[p] > 0) sets = Math.min(sets, Math.floor(stock[p] / recipe[p] + 1e-9));
  }
  return Number.isFinite(sets) ? Math.max(0, sets) : 0;
}

/** Strikes the boss fight would need: all hits, but the Champion's last one is the final move. */
export function strikesNeeded(league: number): number {
  const hits = BOSSES[Math.max(0, Math.min(FINAL_LEAGUE, league))].hits;
  return league === FINAL_LEAGUE ? hits - 1 : hits;
}

// ----- pieces and workshops ----------------------------------------------------------------

export function isUnlocked(state: FactoryState, piece: PieceId): boolean {
  return state.league >= PIECE_UNLOCK_LEAGUE[piece];
}

/** Gold worth `mates` checkmates at the base prize of `league` (how prices are set). */
export function matesWorth(mates: number, league: number): number {
  return mates * PRIZE[Math.max(0, Math.min(FINAL_LEAGUE, league))];
}

/** Price of the first workshop of a kind. */
export function workshopBaseCost(piece: PieceId): number {
  return matesWorth(WORKSHOP_BASE_MATES[piece], PIECE_UNLOCK_LEAGUE[piece]);
}

export function workshopCost(piece: PieceId, owned: number): number {
  return workshopBaseCost(piece) * Math.pow(WORKSHOP_COST_GROWTH, owned);
}

/** Price of `count` more workshops when `owned` are owned (geometric sum; Infinity on overflow). */
export function bulkCost(piece: PieceId, owned: number, count: number): number {
  if (!(count > 0)) return 0;
  const r = WORKSHOP_COST_GROWTH;
  const cost = (workshopCost(piece, owned) * (Math.pow(r, count) - 1)) / (r - 1);
  return Number.isFinite(cost) ? cost : Infinity;
}

/** How many workshops `budget` buys (closed form with a bounded correction). */
export function maxAffordable(piece: PieceId, owned: number, budget: number): number {
  const first = workshopCost(piece, owned);
  if (!Number.isFinite(first) || !(budget >= first)) return 0;
  const r = WORKSHOP_COST_GROWTH;
  let n = Math.floor(Math.log(1 + (budget * (r - 1)) / first) / Math.log(r));
  if (!Number.isFinite(n) || n < 0) return 0;
  for (let i = 0; i < 3 && n > 0 && !(bulkCost(piece, owned, n) <= budget); i++) n -= 1;
  for (let i = 0; i < 3 && bulkCost(piece, owned, n + 1) <= budget; i++) n += 1;
  return n;
}

/** ×2 per tool tier bought. */
export function toolMultiplier(state: FactoryState, piece: PieceId): number {
  return Math.pow(2, state.upgrades[TOOL_UPGRADE[piece]]);
}

export function blitzActive(state: FactoryState, now = state.lastSeen): boolean {
  return now < state.incidents.blitzUntil;
}

/** Workshop the Zugzwang incident has frozen (at the game clock), or null. */
export function frozenPiece(state: FactoryState): PieceId | null {
  const a = state.incidents.active;
  return a && a.kind === "zugzwang" ? a.piece : null;
}

/** The hall's fame of the current league (the Hall of Fame keeps league 7's). */
export function leagueFame(state: FactoryState): number {
  return LEAGUE_FAME[Math.max(0, Math.min(state.league, FINAL_LEAGUE))];
}

/** Steady production of a piece per second: count × base rate × tools × fame (no Blitz, no freeze). */
export function pieceRate(state: FactoryState, piece: PieceId): number {
  if (!isUnlocked(state, piece)) return 0;
  return state.workshops[piece] * WORKSHOP_BASE_RATE[piece] * toolMultiplier(state, piece) * leagueFame(state);
}

/** Production right now: Blitz ×5, a frozen workshop makes nothing. */
export function livePieceRate(state: FactoryState, piece: PieceId, now = state.lastSeen): number {
  if (frozenPiece(state) === piece) return 0;
  return pieceRate(state, piece) * (blitzActive(state, now) ? BLITZ_FACTOR : 1);
}

// ----- bench -------------------------------------------------------------------------------

export function clickPower(state: FactoryState): number {
  return CLICK_POWER[Math.min(state.upgrades.chisel, CLICK_POWER.length - 1)];
}

// ----- boards ------------------------------------------------------------------------------

/** Boards the league allows: one, plus one per boss beaten, at most eight. */
export function boardCap(league: number): number {
  return Math.min(MAX_BOARDS, Math.max(1, league + 1));
}

/** Price of board number `n` (2..8). */
export function boardCost(n: number): number {
  return matesWorth(BOARD_COST_MATES[n - 2] ?? Infinity, n - 1);
}

/** Price of the next board, null when eight are owned. */
export function nextBoardCost(state: FactoryState): number | null {
  const n = state.boards.length;
  if (n >= MAX_BOARDS || n < 1) return null;
  return boardCost(n + 1);
}

export function tablesOf(state: FactoryState): number {
  return TABLES[Math.min(state.upgrades.tables, TABLES.length - 1)];
}

export function queueCap(state: FactoryState): number {
  return QUEUE[Math.min(state.upgrades.queue, QUEUE.length - 1)];
}

export function coachActive(board: BoardState): boolean {
  return board.coach && !board.benched;
}

/** Attack length of a board (Faster Clocks, Coach Training for coached boards, 0.5 s floor; Blitz ÷5). */
export function attackMsOf(state: FactoryState, board: BoardState, now = state.lastSeen): number {
  let ms = ATTACK_MS[Math.min(state.upgrades.clocks, ATTACK_MS.length - 1)];
  if (board.coach) ms *= COACH_TRAINING[Math.min(state.upgrades.coachTraining, COACH_TRAINING.length - 1)];
  ms = Math.max(MIN_ATTACK_MS, ms);
  return blitzActive(state, now) ? ms / BLITZ_FACTOR : ms;
}

export function coachCount(state: FactoryState): number {
  return state.boards.filter((b) => b.coach).length;
}

export function coachCost(state: FactoryState): number {
  return matesWorth(COACH_BASE_MATES, COACH_LEAGUE) * Math.pow(COACH_COST_GROWTH, coachCount(state));
}

// ----- money -------------------------------------------------------------------------------

/** Gold per checkmate right now. */
export function prizeOf(state: FactoryState): number {
  return PRIZE[Math.min(state.league, FINAL_LEAGUE)] * Math.pow(PRIZE_UPGRADE_FACTOR, state.upgrades.prize);
}

export function offlineEfficiency(state: FactoryState): number {
  return NIGHT_SHIFT[Math.min(state.upgrades.nightShift, NIGHT_SHIFT.length - 1)];
}

// ----- upgrades ----------------------------------------------------------------------------

/** All levels of an upgrade (tools: one tier per threshold, priced from the workshop price there). */
export function upgradeLevels(id: UpgradeId): readonly UpgradeLevel[] {
  if (id.startsWith("tools-")) {
    const piece = id.slice("tools-".length) as PieceId;
    return TOOL_THRESHOLDS.map((t) => ({ cost: TOOL_COST_FACTOR * workshopCost(piece, t), league: PIECE_UNLOCK_LEAGUE[piece] }));
  }
  return UPGRADE_SPEC[id as keyof typeof UPGRADE_SPEC].map(([mates, league]) => ({ cost: matesWorth(mates, league), league }));
}

export function toolPiece(id: UpgradeId): PieceId | null {
  return id.startsWith("tools-") ? (id.slice("tools-".length) as PieceId) : null;
}

export type UpgradeBlock = "league" | "workshops" | null;

export interface NextUpgrade {
  /** Level that buying gives (1-based). */
  level: number;
  cost: number;
  league: number;
  /** Tools: workshops of the kind needed. */
  workshops: number | null;
  /** Why it cannot be bought yet regardless of gold (null = only gold matters). */
  block: UpgradeBlock;
}

/** The next level of an upgrade, or null when every level is owned. */
export function nextUpgrade(state: FactoryState, id: UpgradeId): NextUpgrade | null {
  const all = upgradeLevels(id);
  const owned = state.upgrades[id];
  if (owned >= all.length) return null;
  const lvl = all[owned];
  const piece = toolPiece(id);
  const workshops = piece ? TOOL_THRESHOLDS[owned] : null;
  let block: UpgradeBlock = null;
  if (state.league < lvl.league) block = "league";
  else if (piece && state.workshops[piece] < (workshops ?? 0)) block = "workshops";
  return { level: owned + 1, cost: lvl.cost, league: lvl.league, workshops, block };
}

export function canBuyUpgrade(state: FactoryState, id: UpgradeId): boolean {
  const next = nextUpgrade(state, id);
  return next !== null && next.block === null && state.gold >= next.cost;
}

// ----- rates -------------------------------------------------------------------------------

/** Checkmates per second the workshops sustain. */
export function pieceLimitedRate(state: FactoryState): number {
  const r = recipeOf(state.league);
  let rate = Infinity;
  for (const p of PIECES) if (r[p] > 0) rate = Math.min(rate, pieceRate(state, p) / r[p]);
  return Number.isFinite(rate) ? rate : 0;
}

/** Checkmates per second the boards can play when kept busy (all boards, coached or by hand). */
export function boardCapacity(state: FactoryState): number {
  const t = tablesOf(state);
  let rate = 0;
  for (const b of state.boards) rate += (t * 1000) / attackMsOf(state, b, Infinity);
  return rate;
}

/** Checkmates per second the current setup sustains (workshops vs boards; no Blitz). */
export function sustainedMateRate(state: FactoryState): number {
  return Math.min(pieceLimitedRate(state), boardCapacity(state));
}

/** The piece that limits the checkmate rate the most (lowest rate per recipe need). */
export function bottleneckPiece(state: FactoryState): PieceId {
  const r = recipeOf(state.league);
  let best: PieceId = "pawn";
  let bestRate = Infinity;
  for (const p of PIECES) {
    if (r[p] <= 0) continue;
    const rate = pieceRate(state, p) / r[p];
    if (rate < bestRate) {
      bestRate = rate;
      best = p;
    }
  }
  return best;
}

/**
 * Checkmates a solved Brilliancy pays: the larger of 5 × tables and 30 s of the sustained
 * checkmate rate, never past the gate.
 */
export function brilliancyMates(state: FactoryState): number {
  const want = Math.max(BRILLIANCY_TABLES * tablesOf(state), Math.floor(BRILLIANCY_RATE_S * sustainedMateRate(state)));
  return Math.max(0, Math.min(want, gateRoom(state)));
}
