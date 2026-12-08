// View models for the screens of version 3. Pure functions of the state; the clock is
// `state.lastSeen` (the time of the last tick). Components show these and dispatch actions; they
// hold no game maths.
import { achievementRows } from "./achievements";
import {
  BOSS_NAME,
  BOSS_SHORT_NAME,
  BOSSES,
  COACH_LEAGUE,
  FOREMAN_LEAGUE,
  FOREMAN_SHARE,
  HALL_OF_FAME,
  HALL_OF_FAME_NAME,
  LEAGUE_FAME,
  LEAGUES,
  MAX_BOARDS,
  MILLION,
  PIECE_NAME,
  PIECE_UNLOCK_LEAGUE,
  PIECE_VALUE,
  PIECES,
  UPGRADE_IDS,
  WORKSHOP_NAME,
} from "./constants";
import { formatMultiplier } from "../game/format";
import { zugzwangLine } from "./engine";
import {
  apprenticeStrokes,
  atGate,
  attackMsOf,
  blitzFactorAt,
  blitzFactorOf,
  blitzMsOf,
  boardCap,
  boardCapacity,
  bottleneckPiece,
  brilliancyPuzzleMsOf,
  foremanShare,
  fuseMsOf,
  holdRate,
  perfectCutChance,
  sponsorRate,
  strikeCostOf,
  tempoGoldMult,
  tempoValueAt,
  workshopPriceFactor,
  brilliancyMates,
  bulkCost,
  clickPower,
  coachActive,
  coachCost,
  coachCount,
  gateOf,
  gateRoom,
  isEnded,
  isUnlocked,
  leagueDef,
  livePieceRate,
  maxAffordable,
  nextBoardCost,
  nextUpgrade,
  pieceLimitedRate,
  prizeOf,
  queueCap,
  recipeOf,
  setsInStock,
  strikesNeeded,
  sustainedMateRate,
  tablesOf,
  upgradeLevels,
  workshopCost,
} from "./rules";
import type { AchievementId, BossId, BossPhase, FactoryState, PieceId, Recipe, UpgradeId } from "./types";
import { toolPiece } from "./rules";
import { EFFECTS, nodeById } from "./tree";
import { effectText } from "./treeView";
import { levelOf } from "./treeRules";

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

/** The current league for the top bar and the banner. */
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
  const stop = gateOf(state.league);
  const span = Math.max(1, def.gate - def.start);
  return {
    index: state.league,
    name: def.name,
    gate: def.gate,
    matesToGate: Math.max(0, floor(stop - state.mates)),
    atGate: atGate(state),
    progress: Math.max(0, Math.min(1, (state.mates - def.start) / span)),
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
  /** What the win unlocked, one line each ("Knight", "Board 2"), then the hall's fame if it raises production. */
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
  const fame = LEAGUE_FAME[Math.min(7, l)];
  if (fame > 1) unlocks.push(`Fame: all production ${formatMultiplier(fame)}`);
  return { league: l, name: leagueName(l), bossId: beaten ? beaten.boss : null, unlocks };
}

/** Pieces per checkmate in the current league. */
export function recipe(state: FactoryState): Recipe {
  return recipeOf(state.league);
}

/** Pieces per strike against the current boss (null in the Hall of Fame). */
export function bossRecipe(state: FactoryState): Recipe | null {
  return isEnded(state) ? null : strikeCostOf(state, state.league);
}

/** Recipe as a list of (piece, count) for icons, pieces with 0 left out. */
export function recipeList(r: Recipe): { piece: PieceId; count: number }[] {
  return PIECES.filter((p) => r[p] > 0).map((p) => ({ piece: p, count: r[p] }));
}

// ----- rates -------------------------------------------------------------------------------

/** Checkmates per second the current setup sustains (workshops vs boards; no Blitz, ignores the gate). */
export function mateRate(state: FactoryState): number {
  return sustainedMateRate(state);
}

/**
 * Gold per second: the sustained checkmate rate × prize money × Tempo now (nothing is scored at
 * the gate), plus the sponsors (paid at the gate too).
 */
export function goldRate(state: FactoryState): number {
  const mates = atGate(state) ? 0 : sustainedMateRate(state) * prizeOf(state) * tempoGoldMult(state, tempoValueAt(state, state.lastSeen));
  return mates + sponsorRate(state);
}

export type Bottleneck = { kind: "piece"; piece: PieceId } | { kind: "boards" };

/** What limits the checkmate rate: the scarcest piece, or the boards when they are slower. */
export function bottleneck(state: FactoryState): Bottleneck {
  if (boardCapacity(state) < pieceLimitedRate(state)) return { kind: "boards" };
  return { kind: "piece", piece: bottleneckPiece(state) };
}

// ----- workshops and bench -----------------------------------------------------------------

export interface WorkshopRow {
  piece: PieceId;
  name: string;
  workshopName: string;
  unlocked: boolean;
  /** "Beat Pete the Pawn-Pusher" while locked. */
  lockReason: string | null;
  /** Whole pieces in stock. */
  stock: number;
  /** Pieces per second right now (Blitz included, 0 while frozen). */
  rate: number;
  count: number;
  /** Needed per checkmate in this league. */
  needed: number;
  cost1: number;
  cost10: number;
  /** How many "max" buys, and their price (0 / 0 when none is affordable). */
  maxCount: number;
  costMax: number;
  affordable1: boolean;
  affordable10: boolean;
  frozen: boolean;
  /** Clicks left to break the freeze. */
  clicksLeft: number;
  isBottleneck: boolean;
}

/** One row per piece for the workshop column. */
export function workshopRows(state: FactoryState): WorkshopRow[] {
  const r = recipeOf(state.league);
  const bn = bottleneck(state);
  const active = state.incidents.active;
  const factor = workshopPriceFactor(state);
  return PIECES.map((p) => {
    const unlocked = isUnlocked(state, p);
    const count = state.workshops[p];
    const cost1 = workshopCost(p, count, factor);
    const cost10 = bulkCost(p, count, 10, factor);
    const maxCount = unlocked ? maxAffordable(p, count, state.gold, factor) : 0;
    const frozen = active?.kind === "zugzwang" && active.piece === p;
    return {
      piece: p,
      name: PIECE_NAME[p],
      workshopName: WORKSHOP_NAME[p],
      unlocked,
      lockReason: unlocked ? null : beatText(PIECE_UNLOCK_LEAGUE[p]),
      stock: floor(state.stock[p]),
      rate: livePieceRate(state, p),
      count,
      needed: r[p],
      cost1,
      cost10,
      maxCount,
      costMax: maxCount > 0 ? bulkCost(p, count, maxCount, factor) : 0,
      affordable1: unlocked && state.gold >= cost1,
      affordable10: unlocked && state.gold >= cost10,
      frozen,
      clicksLeft: frozen && active?.kind === "zugzwang" ? active.clicksLeft : 0,
      isBottleneck: unlocked && r[p] > 0 && bn.kind === "piece" && bn.piece === p,
    };
  });
}

export interface BenchView {
  piece: PieceId;
  /** Strokes per piece (its value). */
  value: number;
  strokes: number;
  clickPower: number;
  /** Strokes one click adds right now (Blitz included). */
  strokesPerClick: number;
  /** Carves per second while the bench is held (Touch-Move); 0: holding does not repeat. */
  holdRate: number;
  /** Strokes per second the Apprentice adds to the selected piece (0 without him). */
  apprenticeRate: number;
  /** Chance that a piece finished by hand comes out as a Perfect Cut. */
  perfectCutChance: number;
  options: { piece: PieceId; unlocked: boolean; selected: boolean }[];
}

/** The workbench: selected piece, stroke bar, piece buttons. */
export function benchView(state: FactoryState): BenchView {
  const power = clickPower(state);
  return {
    piece: state.bench.piece,
    value: PIECE_VALUE[state.bench.piece],
    strokes: state.bench.strokes,
    clickPower: power,
    strokesPerClick: power * blitzFactorAt(state),
    holdRate: holdRate(state),
    apprenticeRate: apprenticeStrokes(state) * blitzFactorAt(state),
    perfectCutChance: perfectCutChance(state),
    options: PIECES.map((p) => ({ piece: p, unlocked: isUnlocked(state, p), selected: state.bench.piece === p })),
  };
}

// ----- boards ------------------------------------------------------------------------------

export type BoardStatus = "idle" | "running" | "queued" | "blocked";

export interface BoardView {
  index: number;
  /** Key that attacks it ("1".."8"). */
  key: string;
  status: BoardStatus;
  /** Progress of the running attack, 0..1. */
  progress: number;
  remainingMs: number;
  /** Checkmates the running attack will score. */
  attackMates: number;
  tables: number;
  queue: number;
  queueCap: number;
  /** Pieces short of one checkmate (red marks on the recipe). */
  missing: Recipe;
  /** A click starts or queues an attack. */
  canAttack: boolean;
  coach: boolean;
  benched: boolean;
  /** The coach starts attacks by himself. */
  coachActive: boolean;
  /** The board shows `!!` (an offered Brilliancy). */
  brilliancy: boolean;
}

/** Every board card of the hall. */
export function boardViews(state: FactoryState): BoardView[] {
  const now = state.lastSeen;
  const r = recipeOf(state.league);
  const missing = {} as Recipe;
  for (const p of PIECES) missing[p] = Math.max(0, r[p] - floor(state.stock[p]));
  const hasPieces = setsInStock(state.stock, r) >= 1;
  const room = gateRoom(state);
  const gate = atGate(state);
  const tables = tablesOf(state);
  const qCap = queueCap(state);
  const active = state.incidents.active;
  const fight = state.boss.fight !== null;
  return state.boards.map((b, index) => {
    const running = b.attack !== null;
    const remainingMs = b.attack ? Math.max(0, b.attack.endsAt - now) : 0;
    const progress = b.attack ? Math.max(0, Math.min(1, 1 - remainingMs / Math.max(1, b.attack.durationMs))) : 0;
    let status: BoardStatus = "idle";
    if (running) status = "running";
    else if (gate || room < 1) status = "blocked";
    else if (b.queue > 0) status = "queued";
    const canAttack = !fight && (running ? b.queue < qCap : !gate && room >= 1 && hasPieces);
    return {
      index,
      key: String(index + 1),
      status,
      progress,
      remainingMs,
      attackMates: b.attack?.mates ?? 0,
      tables,
      queue: b.queue,
      queueCap: qCap,
      missing: { ...missing },
      canAttack,
      coach: b.coach,
      benched: b.benched,
      coachActive: coachActive(b),
      brilliancy: active?.kind === "brilliancy" && active.phase === "offered" && active.board === index,
    };
  });
}

export interface BoardPurchase {
  owned: number;
  /** Boards this league allows. */
  cap: number;
  nextCost: number | null;
  canBuy: boolean;
  /** Why not: all eight owned, the league caps it ("Beat Pete to unlock board 2"), or gold. */
  reason: "max" | "league" | "gold" | null;
  reasonText: string | null;
}

/** The "buy a board" button. */
export function boardPurchase(state: FactoryState): BoardPurchase {
  const owned = state.boards.length;
  const cap = boardCap(state.league);
  const nextCost = nextBoardCost(state);
  if (nextCost === null) return { owned, cap, nextCost, canBuy: false, reason: "max", reasonText: "All eight boards are set up" };
  if (owned >= cap) {
    return { owned, cap, nextCost, canBuy: false, reason: "league", reasonText: `${beatText(owned)} to unlock board ${owned + 1}` };
  }
  if (state.gold < nextCost) return { owned, cap, nextCost, canBuy: false, reason: "gold", reasonText: null };
  return { owned, cap, nextCost, canBuy: true, reason: null, reasonText: null };
}

/** Attack length of a board right now (ms), for tooltips. */
export function boardAttackMs(state: FactoryState, index: number): number {
  const b = state.boards[index];
  return b ? attackMsOf(state, b) : 0;
}

// ----- upgrades, coaches, foreman ----------------------------------------------------------

export interface UpgradeRow {
  id: UpgradeId;
  name: string;
  effect: string;
  /** Levels owned / available. */
  level: number;
  maxLevel: number;
  /** Price of the next level, null when maxed. */
  cost: number | null;
  /** The requirement is met (only gold may be missing). */
  available: boolean;
  affordable: boolean;
  maxed: boolean;
  /** "Needs Local Club" / "Needs 25 Pawn Carvers"; null when met. */
  requirement: string | null;
}

export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  /** What one level does, for the list. */
  effect: string;
  /** Tools: the piece whose workshops it improves. */
  piece?: PieceId;
}

/** The twelve upgrades of version 3.0, now nodes of the Opening Tree (for the Upgrades tab). */
export const UPGRADES: readonly UpgradeDef[] = UPGRADE_IDS.map((id) => {
  const node = nodeById(id);
  const piece = toolPiece(id) ?? undefined;
  const effect = piece ? `${WORKSHOP_NAME[piece]}s ×2` : EFFECTS[node.effect!.kind].label;
  return piece ? { id, name: node.name, effect, piece } : { id, name: node.name, effect };
});

function upgradeRow(state: FactoryState, id: UpgradeId): UpgradeRow {
  const def = UPGRADES.find((u) => u.id === id)!;
  const next = nextUpgrade(state, id);
  const maxLevel = upgradeLevels(id).length;
  const level = levelOf(state, id);
  if (!next) {
    return { id, name: def.name, effect: def.effect, level, maxLevel, cost: null, available: false, affordable: false, maxed: true, requirement: null };
  }
  let requirement: string | null = null;
  if (next.block === "league") requirement = `Needs ${leagueName(next.league)}`;
  else if (next.block === "workshops" && def.piece) requirement = `Needs ${next.workshops} ${WORKSHOP_NAME[def.piece]}s`;
  else if (next.block === "parent") requirement = `Needs ${nodeById(nodeById(id).parents[0]).name}`;
  const available = next.block === null;
  return {
    id,
    name: def.name,
    effect: def.effect,
    level,
    maxLevel,
    cost: next.cost,
    available,
    affordable: available && state.gold >= next.cost,
    maxed: false,
    requirement,
  };
}

/** The upgrade list: affordable first, then available by price, then locked, maxed last. */
export function upgradeRows(state: FactoryState): UpgradeRow[] {
  const rows = UPGRADES.filter((u) => !u.piece || isUnlocked(state, u.piece)).map((u) => upgradeRow(state, u.id));
  const rank = (r: UpgradeRow) => (r.maxed ? 3 : r.affordable ? 0 : r.available ? 1 : 2);
  return rows.sort((a, b) => rank(a) - rank(b) || (a.cost ?? Infinity) - (b.cost ?? Infinity));
}

export interface CoachRows {
  unlocked: boolean;
  /** "Beat Bianca Bishop" while locked. */
  lockText: string | null;
  /** Price of the next coach. */
  cost: number;
  hired: number;
  rows: { index: number; coach: boolean; benched: boolean; canHire: boolean }[];
}

/** The Coaches tab. */
export function coachRows(state: FactoryState): CoachRows {
  const unlocked = state.league >= COACH_LEAGUE;
  const cost = coachCost(state);
  return {
    unlocked,
    lockText: unlocked ? null : beatText(COACH_LEAGUE),
    cost,
    hired: coachCount(state),
    rows: state.boards.map((b, index) => ({ index, coach: b.coach, benched: b.benched, canHire: unlocked && !b.coach && state.gold >= cost })),
  };
}

export interface ForemanView {
  unlocked: boolean;
  on: boolean;
  lockText: string | null;
  /** The workshop he would buy next and its price. */
  target: PieceId;
  targetCost: number;
  /** He buys while the price is at most this share of the gold. */
  share: number;
}

/** The foreman toggle. */
export function foremanView(state: FactoryState): ForemanView {
  const unlocked = state.league >= FOREMAN_LEAGUE;
  const target = bottleneckPiece(state);
  return {
    unlocked,
    on: state.foreman,
    lockText: unlocked ? null : beatText(FOREMAN_LEAGUE),
    target,
    targetCost: workshopCost(target, state.workshops[target], workshopPriceFactor(state)),
    share: foremanShare(state),
  };
}

// ----- the gate and the boss ---------------------------------------------------------------

export interface GateStatus {
  atGate: boolean;
  gate: number | null;
  mates: number;
  /** The CHALLENGE button works now. */
  canChallenge: boolean;
  /** Cooldown after a lost fight. */
  cooldownMs: number;
  fightRunning: boolean;
  bossId: BossId | null;
  bossName: string | null;
  bossShortName: string | null;
}

/** The gate banner and the CHALLENGE button. */
export function gateStatus(state: FactoryState): GateStatus {
  const info = leagueInfo(state);
  const cooldownMs = Math.max(0, state.boss.cooldownUntil - state.lastSeen);
  const fightRunning = state.boss.fight !== null;
  return {
    atGate: info.atGate,
    gate: info.gate,
    mates: floor(state.mates),
    canChallenge: info.atGate && !fightRunning && cooldownMs === 0,
    cooldownMs,
    fightRunning,
    bossId: info.bossId,
    bossName: info.bossName,
    bossShortName: info.bossId ? BOSS_SHORT_NAME[info.bossId] : null,
  };
}

export interface BossCard {
  bossId: BossId;
  name: string;
  hits: number;
  fuseMs: number;
  strikeCost: Recipe;
  /** Strikes the stock pays for and strikes the fight needs ("14 / 20 strikes in stock"). */
  strikesInStock: number;
  strikesNeeded: number;
  canChallenge: boolean;
  cooldownMs: number;
  /** CHECK!s to expect (min, max). */
  checks: readonly [number, number];
  /** The Champion: the last hit is a real mate in one. */
  finalMove: boolean;
}

/** The pre-fight card (null in the Hall of Fame). */
export function bossCard(state: FactoryState): BossCard | null {
  if (isEnded(state)) return null;
  const def = BOSSES[state.league];
  const cost = strikeCostOf(state, state.league);
  const gate = gateStatus(state);
  const bossId = leagueDef(state.league).boss;
  return {
    bossId,
    name: BOSS_NAME[bossId],
    hits: def.hits,
    fuseMs: fuseMsOf(state, state.league),
    strikeCost: cost,
    strikesInStock: setsInStock(state.stock, cost),
    strikesNeeded: strikesNeeded(state.league),
    canChallenge: gate.canChallenge,
    cooldownMs: gate.cooldownMs,
    checks: def.checks,
    finalMove: state.league === 7,
  };
}

export interface BossView {
  bossId: BossId;
  name: string;
  phase: BossPhase;
  hitsLeft: number;
  maxHits: number;
  fuseMs: number;
  /** Fuse left (stopped during the final move). */
  fuseLeftMs: number;
  fuseFraction: number;
  /** The strike in the air and its flight progress 0..1. */
  strikeInAir: boolean;
  strikeProgress: number;
  /** An open CHECK! and the time left to block it. */
  check: { msLeft: number } | null;
  canStrike: boolean;
  canBlock: boolean;
  strikeCost: Recipe;
  strikesInStock: number;
  /** The pieces one strike uses: stock (rounded down), cost per strike, short when the stock cannot pay. */
  strikeStock: { piece: PieceId; stock: number; cost: number; short: boolean }[];
  /** Pieces the stock is short of for one strike (empty when a strike is paid for). */
  strikeMissing: PieceId[];
  strikes: number;
  blocked: number;
  missed: number;
  /** Seed of the final move's mate in one. */
  puzzleSeed: number;
  /** Length of this fight's block window and the fuse a missed CHECK! burns (King branch). */
  blockMs: number;
  missBurnMs: number;
  /** CHECK!s Castling will still block for the player. */
  castles: number;
}

/** The boss arena during a fight, null otherwise. */
export function bossView(state: FactoryState): BossView | null {
  const f = state.boss.fight;
  if (!f) return null;
  const now = state.lastSeen;
  const bossId = LEAGUES[f.league].boss;
  const cost = strikeCostOf(state, f.league);
  const fuseLeftMs = f.phase === "finalMove" ? f.fuseLeftMs : Math.max(0, f.fuseEndsAt - now);
  const strikeInAir = f.strikeLandsAt !== null;
  const strikeProgress = f.strikeLandsAt !== null ? Math.max(0, Math.min(1, 1 - (f.strikeLandsAt - now) / 1200)) : 0;
  const stock = setsInStock(state.stock, cost);
  const strikeStock = PIECES.filter((p) => cost[p] > 0).map((p) => ({
    piece: p,
    stock: floor(state.stock[p]),
    cost: cost[p],
    short: Math.floor(state.stock[p] / cost[p] + 1e-9) < 1,
  }));
  return {
    bossId,
    name: BOSS_NAME[bossId],
    phase: f.phase,
    hitsLeft: f.hitsLeft,
    maxHits: f.maxHits,
    fuseMs: f.fuseMs,
    fuseLeftMs,
    fuseFraction: Math.max(0, Math.min(1, fuseLeftMs / f.fuseMs)),
    strikeInAir,
    strikeProgress,
    check: f.check ? { msLeft: Math.max(0, f.check.deadline - now) } : null,
    canStrike: f.phase === "fight" && !strikeInAir && !f.check && stock >= 1,
    canBlock: f.check !== null,
    strikeCost: cost,
    strikesInStock: stock,
    strikeStock,
    strikeMissing: strikeStock.filter((r) => r.short).map((r) => r.piece),
    strikes: f.strikes,
    blocked: f.blocked,
    missed: f.missed,
    puzzleSeed: f.puzzleSeed,
    blockMs: f.blockMs,
    missBurnMs: f.missBurnMs,
    castles: f.castles,
  };
}

// ----- incidents ---------------------------------------------------------------------------

export type IncidentView =
  /** `startedAt`: when the incident (for an open Brilliancy: the puzzle) started, game clock; `totalMs`: its full length. */
  | { kind: "goldenKnight"; startedAt: number; totalMs: number; msLeft: number; progress: number }
  | {
      kind: "brilliancy";
      startedAt: number;
      totalMs: number;
      board: number;
      phase: "offered" | "open";
      msLeft: number;
      /** Checkmates and gold a solve pays (shown before solving). */
      rewardMates: number;
      rewardGold: number;
      puzzleSeed: number;
    }
  | {
      kind: "zugzwang";
      startedAt: number;
      totalMs: number;
      piece: PieceId;
      bossId: BossId;
      bossName: string;
      line: string;
      clicksLeft: number;
      msLeft: number;
    };

/** The active incident, null when none. */
export function incidentView(state: FactoryState): IncidentView | null {
  const a = state.incidents.active;
  if (!a) return null;
  const now = state.lastSeen;
  const msLeft = Math.max(0, a.endsAt - now);
  const totalMs = Math.max(1, a.endsAt - a.startedAt);
  if (a.kind === "goldenKnight") {
    return { kind: a.kind, startedAt: a.startedAt, totalMs, msLeft, progress: Math.max(0, Math.min(1, (now - a.startedAt) / totalMs)) };
  }
  if (a.kind === "brilliancy") {
    const mates = brilliancyMates(state);
    return {
      kind: a.kind,
      startedAt: a.startedAt,
      totalMs: a.phase === "open" ? brilliancyPuzzleMsOf(state) : totalMs,
      board: a.board,
      phase: a.phase,
      msLeft,
      rewardMates: mates,
      rewardGold: mates * prizeOf(state),
      puzzleSeed: a.puzzleSeed,
    };
  }
  return {
    kind: a.kind,
    startedAt: a.startedAt,
    totalMs,
    piece: a.piece,
    bossId: a.boss,
    bossName: BOSS_NAME[a.boss],
    line: zugzwangLine(a.piece),
    clicksLeft: a.clicksLeft,
    msLeft,
  };
}

export interface BlitzView {
  active: boolean;
  msLeft: number;
  /** Production and board speed × this during Blitz (5, Knight nodes raise it). */
  factor: number;
  /** Length of one Blitz. */
  totalMs: number;
}

/** Blitz (production and board speed ×5 or more) for the top-bar chip. */
export function blitzView(state: FactoryState): BlitzView {
  const msLeft = Math.max(0, state.incidents.blitzUntil - state.lastSeen);
  return { active: msLeft > 0, msLeft, factor: blitzFactorOf(state), totalMs: blitzMsOf(state) };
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
  clicks: number;
  made: Record<PieceId, number>;
  piecesMade: number;
  attacks: number;
  mates: number;
  goldEarned: number;
  workshops: number;
  boards: number;
  coaches: number;
  bossesWon: number;
  bossesLost: number;
  checksBlocked: number;
  checksMissed: number;
  brilliancySolved: number;
  brilliancyFailed: number;
  goldenKnights: number;
  achievements: { id: AchievementId; name: string; description: string; earned: boolean }[];
  achievementsEarned: number;
  ladder: LadderRow[];
}

/** The Records tab: statistics, achievements, the league ladder. */
export function recordsView(state: FactoryState): RecordsView {
  const made = {} as Record<PieceId, number>;
  let piecesMade = 0;
  for (const p of PIECES) {
    made[p] = floor(state.stats.made[p]);
    piecesMade += made[p];
  }
  const achievements = achievementRows(state);
  return {
    timePlayedMs: state.stats.timePlayedMs,
    clicks: state.stats.clicks,
    made,
    piecesMade,
    attacks: state.stats.attacks,
    mates: floor(state.mates),
    goldEarned: state.stats.goldEarned,
    workshops: PIECES.reduce((s, p) => s + state.workshops[p], 0),
    boards: state.boards.length,
    coaches: coachCount(state),
    bossesWon: state.stats.bossesWon,
    bossesLost: state.stats.bossesLost,
    checksBlocked: state.stats.checksBlocked,
    checksMissed: state.stats.checksMissed,
    brilliancySolved: state.stats.brilliancySolved,
    brilliancyFailed: state.stats.brilliancyFailed,
    goldenKnights: state.stats.goldenKnights,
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
  clicks: number;
  piecesMade: number;
  bossesLost: number;
  checksBlocked: number;
  brilliancySolved: number;
  mates: number;
  target: number;
}

/** The victory card (§13.5). */
export function ending(state: FactoryState): Ending {
  const records = recordsView(state);
  return {
    won: state.wonAtMs !== null,
    wonAtMs: state.wonAtMs,
    timePlayedMs: state.stats.timePlayedMs,
    clicks: state.stats.clicks,
    piecesMade: records.piecesMade,
    bossesLost: state.stats.bossesLost,
    checksBlocked: state.stats.checksBlocked,
    brilliancySolved: state.stats.brilliancySolved,
    mates: floor(state.mates),
    target: MILLION,
  };
}

/** Total boards the game can ever have. */
export const BOARD_LIMIT = MAX_BOARDS;

// ----- the main screen (version 3, task 26) ------------------------------------------------

export interface CounterView {
  /** Whole checkmates so far. */
  mates: number;
  /** The goal: 1,000,000. */
  target: number;
  /** Progress to the million, 0..1. */
  fraction: number;
  /** Checkmates per second the setup sustains. */
  rate: number;
  /** Gold per second (0 at the gate). */
  goldRate: number;
}

/** The checkmate counter of the top bar: `12,345 / 1,000,000`, its bar and the rates. */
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

export interface UpgradeEffect {
  /** What the upgrade changes, in plain words ("Checkmates per attack"). */
  label: string;
  /** The value now ("1") and after the next level ("2"); `next` is null when maxed. */
  now: string;
  next: string | null;
}

/** The effect of an upgrade now → after its next level, for the Upgrades tab ("Checkmates per attack: 1 → 2"). */
export function upgradeEffect(state: FactoryState, id: UpgradeId): UpgradeEffect {
  return effectText(state, id);
}

export interface SideTabAlerts {
  /** An upgrade is affordable. */
  upgrades: boolean;
  /** A coach can be hired or Coach Training bought. */
  coaches: boolean;
}

/** The brass dots on the side tabs: something in them can be bought now. */
export function sideTabAlerts(state: FactoryState): SideTabAlerts {
  const upgrades = upgradeRows(state).some((r) => r.affordable);
  const coaches = coachRows(state);
  const training = coaches.unlocked && canBuyUpgradeNow(state, "coachTraining");
  return { upgrades, coaches: coaches.unlocked && (coaches.rows.some((r) => r.canHire) || training) };
}

function canBuyUpgradeNow(state: FactoryState, id: UpgradeId): boolean {
  const next = nextUpgrade(state, id);
  return next !== null && next.block === null && state.gold >= next.cost;
}
