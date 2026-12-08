// The rules as pure functions of the state: costs, rates, recipes, gates, and what the Opening
// Tree's effects make of them (SPEC §13.3, §14). Shared by the reducer, the selectors, the
// achievements and the simulation (no view text here).
import {
  BLITZ_FACTOR,
  BLITZ_MS,
  BOARD_COST_MATES,
  BOSS_COOLDOWN_MS,
  BOSSES,
  BRILLIANCY_PUZZLE_MS,
  BRILLIANCY_RATE_S,
  BRILLIANCY_TABLES,
  BRILLIANT_POWER,
  CHECK_BLOCK_MS,
  CHECK_MISS_FUSE_MS,
  COACH_BASE_MATES,
  COACH_COST_GROWTH,
  COACH_LEAGUE,
  DISCOUNT_CAP,
  FINAL_LEAGUE,
  HALL_OF_FAME,
  IMMORTAL_POWER,
  INCIDENT_WEIGHTS,
  LEAGUES,
  LEAGUE_FAME,
  MAX_BOARDS,
  MILLION,
  MIN_ATTACK_MS,
  PIECE_UNLOCK_LEAGUE,
  PIECES,
  PRIZE,
  SEASON_BONUS,
  TEMPO_BASE_BONUS,
  TEMPO_COOL_PER_S,
  TEMPO_GRACE_MS,
  TEMPO_MAX_MULT,
  TOOL_THRESHOLDS,
  WORKSHOP_BASE_MATES,
  WORKSHOP_BASE_RATE,
  WORKSHOP_COST_GROWTH,
  ZUGZWANG_CLICKS,
  ZUGZWANG_MS,
  type LeagueDef,
} from "./constants";
import { nodeById, type NodeId } from "./tree";
import { effectTotal, levelOf, nodeNext, workshopPiece } from "./treeRules";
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

/** A strike in the boss fight of `league` costs this before discounts (the league recipe × the boss factor). */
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

// ----- the season --------------------------------------------------------------------------

/** Workshop output and prize money × (1 + 0.5 (plus Coronation) × seasons before this one). */
export function seasonMultiplier(state: FactoryState): number {
  const before = Math.max(0, (state.season?.number ?? 1) - 1);
  return 1 + (SEASON_BONUS + effectTotal(state, "seasonBonus")) * before;
}

// ----- pieces and workshops ----------------------------------------------------------------

export function isUnlocked(state: FactoryState, piece: PieceId): boolean {
  return state.league >= PIECE_UNLOCK_LEAGUE[piece];
}

/** Gold worth `mates` checkmates at the base prize of `league` (how prices are set). */
export function matesWorth(mates: number, league: number): number {
  return mates * PRIZE[Math.max(0, Math.min(FINAL_LEAGUE, league))];
}

/** Share of the price left after a discount kind (never below 1 − DISCOUNT_CAP). */
function priceFactor(state: FactoryState, kind: "workshopDiscount" | "boardDiscount" | "coachDiscount" | "strikeDiscount"): number {
  return 1 - Math.min(DISCOUNT_CAP, Math.max(0, effectTotal(state, kind)));
}

/** Workshop prices × this (Bishop branch discounts). */
export function workshopPriceFactor(state: FactoryState): number {
  return priceFactor(state, "workshopDiscount");
}

/** Price of the first workshop of a kind (before discounts). */
export function workshopBaseCost(piece: PieceId): number {
  return matesWorth(WORKSHOP_BASE_MATES[piece], PIECE_UNLOCK_LEAGUE[piece]);
}

/** Price of the next workshop when `owned` are owned (`factor`: the discount, see `workshopPriceFactor`). */
export function workshopCost(piece: PieceId, owned: number, factor = 1): number {
  return workshopBaseCost(piece) * Math.pow(WORKSHOP_COST_GROWTH, owned) * factor;
}

/** Price of `count` more workshops when `owned` are owned (geometric sum; Infinity on overflow). */
export function bulkCost(piece: PieceId, owned: number, count: number, factor = 1): number {
  if (!(count > 0)) return 0;
  const r = WORKSHOP_COST_GROWTH;
  const cost = (workshopCost(piece, owned, factor) * (Math.pow(r, count) - 1)) / (r - 1);
  return Number.isFinite(cost) ? cost : Infinity;
}

/** How many workshops `budget` buys (closed form with a bounded correction). */
export function maxAffordable(piece: PieceId, owned: number, budget: number, factor = 1): number {
  const first = workshopCost(piece, owned, factor);
  if (!Number.isFinite(first) || !(budget >= first)) return 0;
  const r = WORKSHOP_COST_GROWTH;
  let n = Math.floor(Math.log(1 + (budget * (r - 1)) / first) / Math.log(r));
  if (!Number.isFinite(n) || n < 0) return 0;
  for (let i = 0; i < 3 && n > 0 && !(bulkCost(piece, owned, n, factor) <= budget); i++) n -= 1;
  for (let i = 0; i < 3 && bulkCost(piece, owned, n + 1, factor) <= budget; i++) n += 1;
  return n;
}

/** ×2 per tool tier bought (Queen branch). */
export function toolMultiplier(state: FactoryState, piece: PieceId): number {
  return effectTotal(state, "tools", piece);
}

/** Overtime: a share of batches comes out double, counted as its expected value (× 1 + share). */
export function overtimeMultiplier(state: FactoryState, piece: PieceId): number {
  return 1 + effectTotal(state, "overtime", piece);
}

/** Blitz multiplies production, the bench and board speed by this (Knight branch raises it). */
export function blitzFactorOf(state: FactoryState): number {
  return BLITZ_FACTOR + effectTotal(state, "blitzPower");
}

/** Length of a Blitz from one Golden Knight. */
export function blitzMsOf(state: FactoryState): number {
  return BLITZ_MS + effectTotal(state, "blitzTime");
}

export function blitzActive(state: FactoryState, now = state.lastSeen): boolean {
  return now < state.incidents.blitzUntil;
}

/** Current Blitz factor at a time (1 without Blitz). */
export function blitzFactorAt(state: FactoryState, now = state.lastSeen): number {
  return blitzActive(state, now) ? blitzFactorOf(state) : 1;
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

/** Output of every workshop × this: fame, Mastery production, the season. */
export function productionMultiplier(state: FactoryState): number {
  return leagueFame(state) * effectTotal(state, "production") * seasonMultiplier(state);
}

/** Steady production of a piece per second: count × base rate × tools × overtime × production (no Blitz, no freeze). */
export function pieceRate(state: FactoryState, piece: PieceId): number {
  if (!isUnlocked(state, piece)) return 0;
  return (
    state.workshops[piece] * WORKSHOP_BASE_RATE[piece] * toolMultiplier(state, piece) * overtimeMultiplier(state, piece) * productionMultiplier(state)
  );
}

/** Production right now: Blitz, a frozen workshop makes nothing. */
export function livePieceRate(state: FactoryState, piece: PieceId, now = state.lastSeen): number {
  if (frozenPiece(state) === piece) return 0;
  return pieceRate(state, piece) * blitzFactorAt(state, now);
}

// ----- bench -------------------------------------------------------------------------------

/** Strokes one click adds (before Blitz): Sharper Chisel and friends × click strength. */
export function clickPower(state: FactoryState): number {
  return effectTotal(state, "clickPower") * effectTotal(state, "clickMult");
}

/** Carves per second while the bench is held down (Touch-Move); 0 = holding does not repeat. */
export function holdRate(state: FactoryState): number {
  return effectTotal(state, "holdRate");
}

/** Strokes per second the Apprentice adds to the selected piece (his swings × your click power; no Blitz). */
export function apprenticeStrokes(state: FactoryState): number {
  const swings = effectTotal(state, "apprentice");
  return swings > 0 ? swings * effectTotal(state, "apprenticeMult") * clickPower(state) : 0;
}

/** Chance that a piece finished by hand comes out as a Perfect Cut. */
export function perfectCutChance(state: FactoryState): number {
  return Math.min(1, effectTotal(state, "perfectCutChance"));
}

/** Pieces a Perfect Cut makes out of one. */
export function perfectCutPieces(state: FactoryState): number {
  return Math.max(1, Math.floor(effectTotal(state, "perfectCutPieces")));
}

// ----- boards ------------------------------------------------------------------------------

/** Boards the league allows: one, plus one per boss beaten, at most eight. */
export function boardCap(league: number): number {
  return Math.min(MAX_BOARDS, Math.max(1, league + 1));
}

/** Price of board number `n` (2..8) before discounts. */
export function boardCost(n: number, factor = 1): number {
  return matesWorth(BOARD_COST_MATES[n - 2] ?? Infinity, n - 1) * factor;
}

/** Price of the next board, null when eight are owned. */
export function nextBoardCost(state: FactoryState): number | null {
  const n = state.boards.length;
  if (n >= MAX_BOARDS || n < 1) return null;
  return boardCost(n + 1, priceFactor(state, "boardDiscount"));
}

/** Checkmates per attack (More Tables and friends). */
export function tablesOf(state: FactoryState): number {
  return Math.max(1, Math.floor(effectTotal(state, "tables") * effectTotal(state, "tablesMult") + 1e-9));
}

export function queueCap(state: FactoryState): number {
  return Math.max(0, Math.floor(effectTotal(state, "queue")));
}

export function coachActive(board: BoardState): boolean {
  return board.coach && !board.benched;
}

/** Attack length of a board: clocks and friends, coach training for coached boards, the floor; Blitz divides. */
export function attackMsOf(state: FactoryState, board: BoardState, now = state.lastSeen): number {
  let ms = effectTotal(state, "attackTime");
  if (board.coach) ms *= effectTotal(state, "coachSpeed");
  ms = Math.max(MIN_ATTACK_MS, ms);
  return ms / blitzFactorAt(state, now);
}

export function coachCount(state: FactoryState): number {
  return state.boards.filter((b) => b.coach).length;
}

export function coachCost(state: FactoryState): number {
  return matesWorth(COACH_BASE_MATES, COACH_LEAGUE) * Math.pow(COACH_COST_GROWTH, coachCount(state)) * priceFactor(state, "coachDiscount");
}

/** The foreman buys while a workshop costs at most this share of the gold on hand. */
export function foremanShare(state: FactoryState): number {
  return Math.min(1, effectTotal(state, "foremanBudget"));
}

// ----- money -------------------------------------------------------------------------------

/** Gold per checkmate right now (before Tempo and luck). */
export function prizeOf(state: FactoryState): number {
  return PRIZE[Math.min(state.league, FINAL_LEAGUE)] * effectTotal(state, "prizeMult") * seasonMultiplier(state);
}

/** Sponsor money per second: a share of the prize per board owned (paid at the gate too). */
export function sponsorRate(state: FactoryState): number {
  const share = effectTotal(state, "sponsors");
  return share > 0 ? share * prizeOf(state) * state.boards.length : 0;
}

export function offlineEfficiency(state: FactoryState): number {
  return Math.min(1, effectTotal(state, "offlineRate"));
}

/** At most this much time away counts. */
export function offlineCapMs(state: FactoryState): number {
  return effectTotal(state, "offlineCap");
}

// ----- luck --------------------------------------------------------------------------------

/** Chance that a finished attack is Brilliant (0 until Fork); a full Tempo meter adds a little. */
export function brilliantChance(state: FactoryState, onFire = false): number {
  const base = effectTotal(state, "brilliantChance");
  if (!(base > 0)) return 0;
  return Math.min(1, base + (onFire ? effectTotal(state, "fireBrilliant") : 0));
}

/** A Brilliant multiplies its attack's checkmates and gold by this. */
export function brilliantPower(state: FactoryState): number {
  return Math.max(BRILLIANT_POWER, effectTotal(state, "brilliantPower"));
}

/** Share of Brilliants that are Immortal (× IMMORTAL_POWER). */
export function immortalShare(state: FactoryState): number {
  return Math.min(1, effectTotal(state, "immortalShare"));
}

/** Expected multiplier of one attack's checkmates (offline: luck as its average). */
export function luckExpectation(state: FactoryState, onFire = false): number {
  const c = brilliantChance(state, onFire);
  if (!(c > 0)) return 1;
  const i = immortalShare(state);
  return 1 - c + c * ((1 - i) * brilliantPower(state) + i * IMMORTAL_POWER);
}

// ----- Tempo -------------------------------------------------------------------------------

export function tempoUnlocked(state: FactoryState): boolean {
  return effectTotal(state, "tempo") >= 1;
}

/** Gold multiplier of a full meter: 1.5 at first, Rook and Bishop nodes raise it to 3. */
export function tempoMaxMult(state: FactoryState): number {
  return Math.min(TEMPO_MAX_MULT, 1 + TEMPO_BASE_BONUS + effectTotal(state, "tempoCap") + effectTotal(state, "tempoPay"));
}

/** Meter value at `now`: the stored value, cooled after the grace time. */
export function tempoValueAt(state: FactoryState, now: number): number {
  const t = state.tempo;
  if (!tempoUnlocked(state) || !t || !(t.value > 0)) return 0;
  const coolFrom = t.lastHandAt + TEMPO_GRACE_MS;
  if (!(now > coolFrom)) return Math.min(1, t.value);
  return Math.max(0, Math.min(1, t.value) - (tempoCoolPerS(state) * (now - coolFrom)) / 1000);
}

/** Share of the meter lost per second once it cools (Increment, Tablebase slow it). */
export function tempoCoolPerS(state: FactoryState): number {
  return TEMPO_COOL_PER_S * Math.max(0.05, 1 - effectTotal(state, "tempoCool"));
}

/** Gold multiplier of checkmates at a meter value (1 … tempoMaxMult). */
export function tempoGoldMult(state: FactoryState, value: number): number {
  if (!tempoUnlocked(state)) return 1;
  return 1 + (tempoMaxMult(state) - 1) * Math.max(0, Math.min(1, value));
}

// ----- the fight (King branch) -------------------------------------------------------------

/** A strike against the boss of `league` costs this (King branch discounts; fractions allowed). */
export function strikeCostOf(state: FactoryState, league: number): Recipe {
  const r = bossRecipeOf(league);
  const f = priceFactor(state, "strikeDiscount");
  return { pawn: r.pawn * f, knight: r.knight * f, bishop: r.bishop * f, rook: r.rook * f, queen: r.queen * f };
}

/** Fuse of the boss of `league` in ms (Fortress and friends lengthen it). */
export function fuseMsOf(state: FactoryState, league: number): number {
  return BOSSES[Math.max(0, Math.min(FINAL_LEAGUE, league))].fuseMs + effectTotal(state, "fuseTime");
}

/** How long the player has to block a CHECK!. */
export function blockMsOf(state: FactoryState): number {
  return CHECK_BLOCK_MS + effectTotal(state, "blockWindow");
}

/** Fuse a missed CHECK! burns (never under one second). */
export function missBurnMsOf(state: FactoryState): number {
  return Math.max(1_000, CHECK_MISS_FUSE_MS - effectTotal(state, "missBurn"));
}

/** Wait after a lost fight. */
export function bossCooldownMsOf(state: FactoryState): number {
  return BOSS_COOLDOWN_MS * Math.max(0, 1 - Math.min(0.9, effectTotal(state, "rematch")));
}

/** CHECK!s of a fight that Castling blocks for the player. */
export function castlesOf(state: FactoryState): number {
  return Math.max(0, Math.floor(effectTotal(state, "castling")));
}

// ----- incidents (Knight branch) -----------------------------------------------------------

/** Relative weight of the Golden Knight among the incidents. */
export function goldenKnightWeight(state: FactoryState): number {
  return INCIDENT_WEIGHTS.goldenKnight * (1 + effectTotal(state, "goldenKnight"));
}

export function brilliancyPuzzleMsOf(state: FactoryState): number {
  return BRILLIANCY_PUZZLE_MS + effectTotal(state, "brilliancyTime");
}

/** How long a Zugzwang freezes a workshop, and the clicks that break it. */
export function zugzwangMsOf(state: FactoryState): number {
  return ZUGZWANG_MS * Math.max(0.1, 1 - effectTotal(state, "zugzwangThaw"));
}

export function zugzwangClicksOf(state: FactoryState): number {
  return Math.max(1, Math.ceil(ZUGZWANG_CLICKS * Math.max(0.1, 1 - effectTotal(state, "zugzwangThaw")) - 1e-9));
}

// ----- the upgrades of version 3.0 (tree nodes) --------------------------------------------

export interface UpgradeLevel {
  cost: number;
  /** League needed to buy this level. */
  league: number;
}

/** All levels of a node (the twelve upgrade ids of version 3.0 included). */
export function upgradeLevels(id: UpgradeId | NodeId): readonly UpgradeLevel[] {
  return nodeById(id).levels.map((l) => ({ cost: l.cost, league: l.league }));
}

export function toolPiece(id: UpgradeId | NodeId): PieceId | null {
  return workshopPiece(nodeById(id));
}

export type UpgradeBlock = "league" | "workshops" | "parent" | null;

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

/** The next level of an upgrade (a tree node), or null when every level is owned. */
export function nextUpgrade(state: FactoryState, id: UpgradeId | NodeId): NextUpgrade | null {
  const next = nodeNext(state, id);
  if (!next) return null;
  const block: UpgradeBlock = next.block === "hidden" ? "parent" : next.block;
  return { level: next.level, cost: next.cost, league: next.league, workshops: next.workshops, block };
}

export function canBuyUpgrade(state: FactoryState, id: UpgradeId | NodeId): boolean {
  const next = nextUpgrade(state, id);
  return next !== null && next.block === null && state.gold >= next.cost;
}

/** Level of a version 3.0 upgrade (a tree node). */
export function upgradeLevel(state: FactoryState, id: UpgradeId): number {
  return levelOf(state, id);
}

/** Tool tier thresholds (workshops of the kind per level). */
export const TOOL_TIERS = TOOL_THRESHOLDS;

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

/** Checkmates per second the current setup sustains (workshops vs boards; no Blitz, no luck). */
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
 * checkmate rate, × the Brilliancy reward nodes, never past the gate.
 */
export function brilliancyMates(state: FactoryState): number {
  const base = Math.max(BRILLIANCY_TABLES * tablesOf(state), Math.floor(BRILLIANCY_RATE_S * sustainedMateRate(state)));
  const want = Math.floor(base * effectTotal(state, "brilliancyReward") + 1e-9);
  return Math.max(0, Math.min(want, gateRoom(state)));
}
