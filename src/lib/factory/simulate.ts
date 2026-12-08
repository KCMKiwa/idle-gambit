// Scripted players for the pacing test (SPEC §13.3, §14.7). Pure and deterministic: the clock is
// a number, every chance comes from a seeded RNG. `simulate(profile)` plays from a new game (or
// from `options.from`, e.g. the start of a new season) to checkmate 1,000,000 (or `maxHours`) and
// returns the timeline.
import { mulberry32, type Rng } from "../puzzles/rng";
import { COACH_LEAGUE, FINAL_LEAGUE, FOREMAN_LEAGUE, HALL_OF_FAME, PIECE_VALUE, PIECES } from "./constants";
import { canStartBoss, reduce } from "./reducer";
import {
  apprenticeStrokes,
  atGate,
  attackMsOf,
  clickPower,
  coachCost,
  holdRate,
  isUnlocked,
  luckExpectation,
  nextBoardCost,
  perfectCutChance,
  perfectCutPieces,
  pieceRate,
  prizeOf,
  recipeOf,
  setsInStock,
  sponsorRate,
  strikeCostOf,
  strikesNeeded,
  tablesOf,
  tempoMaxMult,
  tempoUnlocked,
  workshopCost,
  workshopPriceFactor,
} from "./rules";
import { createInitialState } from "./state";
import { EFFECTS, TREE, type EffectKind, type NodeId } from "./tree";
import { canBuyNode, nodeNext } from "./treeRules";
import type { FactoryAction, FactoryState, PieceId } from "./types";

export interface PlayerProfile {
  name: string;
  /** Bench clicks per second while clicking still matters. */
  clicksPerSecond: number;
  /** Share of the Steady Hands hold rate the player uses (holds the bench down). */
  hold: number;
  /** Keeps carving once Tempo is unlocked, even when the bench adds little (keeps the meter full). */
  tempo: boolean;
  /** Seconds between decisions (attacks by hand, purchases, incidents). */
  attentionS: number;
  /** Seconds between decisions once every board has a coach (idle-heavy players). */
  idleAttentionS: number;
  /** Share of CHECK!s blocked. */
  blockRate: number;
  /** Chance to open and solve an offered Brilliancy. */
  brilliancy: number;
  /** Chance to catch a Golden Knight. */
  goldenKnight: number;
  /** Clicks the frozen workshop free. */
  breakFreeze: boolean;
  /** Chance that the Champion's final move is right. */
  finalMove: number;
  /** Challenges a boss once the stock pays for needed strikes × this (plus one). */
  bossMargin: number;
  /** Buys a node that does not raise the income model once it costs at most this share of the gold. */
  utilityShare: number;
  seed: number;
}

export const ACTIVE_PLAYER: PlayerProfile = {
  name: "active",
  clicksPerSecond: 3,
  hold: 1,
  tempo: true,
  attentionS: 1,
  idleAttentionS: 1,
  blockRate: 0.8,
  brilliancy: 0.6,
  goldenKnight: 0.6,
  breakFreeze: true,
  finalMove: 0.8,
  bossMargin: 1.25,
  utilityShare: 0.1,
  seed: 1,
};

/** Half the clicks, holds the bench half the time, lets Tempo cool, no Brilliancies. */
export const LAZY_PLAYER: PlayerProfile = {
  ...ACTIVE_PLAYER,
  name: "lazy",
  clicksPerSecond: 1.5,
  hold: 0.5,
  tempo: false,
  attentionS: 2,
  idleAttentionS: 2,
  brilliancy: 0,
  goldenKnight: 0.3,
  seed: 2,
};

/** Buys only every 5 minutes once every board has a coach (and stops feeding Tempo then). */
export const IDLE_PLAYER: PlayerProfile = { ...ACTIVE_PLAYER, name: "idle", idleAttentionS: 300, brilliancy: 0, goldenKnight: 0, seed: 3 };

/**
 * The "sensible Mastery pick" of the season test: production and the season bonus first, then the
 * head start, then the branch tips that pay gold, as the Trophies allow (cheapest level first).
 */
export const MASTERY_PICK: readonly NodeId[] = [
  "divineRight",
  "coronation",
  "royalTreasury",
  "patronage",
  "queensGambit",
  "evergreen",
  "simulMaster",
  "promotion",
];

export interface SimOptions {
  maxHours?: number;
  /** Simulation step outside boss fights (s). */
  stepS?: number;
  /** Called every `sampleS` seconds of play (tuning logs). */
  onSample?: (t: number, state: FactoryState) => void;
  sampleS?: number;
  /** Stop once this boss (league index) is beaten (tuning runs). */
  stopAfterBoss?: number;
  /** Start from this state (a new season) instead of a new game; times count from it. */
  from?: FactoryState;
  /** Mastery nodes to buy with Trophies, in this order (default `MASTERY_PICK`). */
  mastery?: readonly NodeId[];
}

export interface SimResult {
  profile: string;
  /** Season played (1 = the first). */
  season: number;
  /** Seconds of play at each event (null = never). */
  firstMateAt: number | null;
  /** Time each boss was beaten (index = league). */
  bossWinAt: (number | null)[];
  bossLosses: number;
  /** When the counter first reached each league's gate, and the checkmate rate the pieces sustained then. */
  gateAt: (number | null)[];
  gateRate: (number | null)[];
  coachesUnlockedAt: number | null;
  firstCoachAt: number | null;
  allCoachedAt: number | null;
  foremanAt: number | null;
  millionAt: number | null;
  /** Longest stretch without a purchase (s) and when it ended. */
  longestNoBuyS: number;
  longestNoBuyEndsAt: number;
  /** The same before the last league. */
  longestNoBuyBeforeLastS: number;
  /** Longest stretch before the last league in which nothing useful was affordable. */
  longestUnaffordableS: number;
  /** Longest stretch without a purchase while in each league (index = league, 0–7; a stretch that crosses into a league counts there with its full length). */
  longestNoBuyByLeague: number[];
  purchases: number;
  /** Purchases made in each league (index = league, 0–7). */
  purchasesByLeague: number[];
  /** Every tree level bought: node and time. */
  nodeBuys: { id: NodeId; t: number }[];
  final: FactoryState;
}

/** Sustained-rate model of the scripted player: a soft minimum over pieces and boards. */
const SOFT_K = 6;

function softRate(state: FactoryState, benchStrokes: number): number {
  const recipe = recipeOf(state.league);
  let strokesPerMate = 0;
  for (const p of PIECES) strokesPerMate += recipe[p] * PIECE_VALUE[p];
  let sum = 0;
  for (const p of PIECES) {
    if (recipe[p] <= 0) continue;
    const rate = pieceRate(state, p) / recipe[p] + benchStrokes / strokesPerMate;
    if (!(rate > 0)) return 0;
    sum += Math.pow(1 / rate, SOFT_K);
  }
  const t = tablesOf(state);
  let boards = 0;
  for (const b of state.boards) boards += (t * 1000) / attackMsOf(state, b, Infinity);
  sum += Math.pow(1 / boards, SOFT_K);
  return Math.pow(sum, -1 / SOFT_K);
}

/** Checkmates per second the pieces sustain (workshops plus the bench), boards ignored. */
function pieceMateRate(state: FactoryState, benchStrokes: number): number {
  const recipe = recipeOf(state.league);
  let strokesPerMate = 0;
  for (const p of PIECES) strokesPerMate += recipe[p] * PIECE_VALUE[p];
  let rate = Infinity;
  for (const p of PIECES) if (recipe[p] > 0) rate = Math.min(rate, pieceRate(state, p) / recipe[p] + benchStrokes / strokesPerMate);
  return Number.isFinite(rate) ? rate : 0;
}

/** Effect kinds the income model sees; other nodes are "utility" (bought when cheap). */
const INCOME_KINDS: ReadonlySet<EffectKind> = new Set<EffectKind>([
  "clickPower",
  "clickMult",
  "holdRate",
  "perfectCutChance",
  "perfectCutPieces",
  "apprentice",
  "apprenticeMult",
  "brilliantChance",
  "brilliantPower",
  "immortalShare",
  "fireBrilliant",
  "prizeMult",
  "sponsors",
  "tempo",
  "tempoCap",
  "tempoPay",
  "attackTime",
  "tables",
  "tablesMult",
  "tools",
  "overtime",
  "production",
  "coachSpeed",
]);

interface Candidate {
  action: FactoryAction;
  cost: number;
  /** State after the purchase, for the income model (gold untouched). */
  after: FactoryState;
}

function withLevel(s: FactoryState, id: NodeId, level: number): FactoryState {
  return { ...s, upgrades: { ...s.upgrades, [id]: level } };
}

function candidates(s: FactoryState): { income: Candidate[]; utility: Candidate[] } {
  const income: Candidate[] = [];
  const utility: Candidate[] = [];
  const factor = workshopPriceFactor(s);
  for (const p of PIECES) {
    if (!isUnlocked(s, p)) continue;
    income.push({
      action: { type: "buyWorkshop", piece: p, amount: 1 },
      cost: workshopCost(p, s.workshops[p], factor),
      after: { ...s, workshops: { ...s.workshops, [p]: s.workshops[p] + 1 } },
    });
  }
  const boardCost = nextBoardCost(s);
  if (boardCost !== null && s.boards.length < Math.min(8, s.league + 1)) {
    income.push({
      action: { type: "buyBoard" },
      cost: boardCost,
      after: { ...s, boards: [...s.boards, { attack: null, queue: 0, coach: false, benched: false }] },
    });
  }
  for (const node of TREE) {
    if (node.mastery || !node.effect) continue;
    const next = nodeNext(s, node.id);
    if (!next || next.block !== null || next.currency !== "gold") continue;
    const c: Candidate = { action: { type: "buyNode", id: node.id, amount: 1 }, cost: next.cost, after: withLevel(s, node.id, next.level) };
    (INCOME_KINDS.has(node.effect.kind) ? income : utility).push(c);
  }
  return { income, utility };
}

export function simulate(profile: PlayerProfile = ACTIVE_PLAYER, options: SimOptions = {}): SimResult {
  const maxS = (options.maxHours ?? 8) * 3600;
  const stepS = options.stepS ?? 1;
  const sampleS = options.sampleS ?? 300;
  const mastery = options.mastery ?? MASTERY_PICK;
  const rng: Rng = mulberry32(profile.seed);
  let s = options.from ?? reduce(createInitialState(0, profile.seed * 7919), { type: "tutorialSkip" });
  if (!s.introDone) s = reduce(s, { type: "introDone" });
  const baseMs = s.lastSeen;
  const at = (t: number) => baseMs + t * 1000;
  let t = 0;
  let nextDecision = 0;
  let lastBuy = 0;
  let longest = 0;
  let longestEnd = 0;
  let longestBeforeLast = 0;
  let lastAffordable = 0;
  const gapByLeague: number[] = Array(8).fill(0);
  const trackGap = () => {
    if (s.league <= FINAL_LEAGUE) gapByLeague[s.league] = Math.max(gapByLeague[s.league], t - lastBuy);
  };
  let longestUnaffordable = 0;
  let purchases = 0;
  const purchasesByLeague: number[] = Array(8).fill(0);
  const nodeBuys: { id: NodeId; t: number }[] = [];
  const bossWinAt: (number | null)[] = Array(8).fill(null);
  const gateAt: (number | null)[] = Array(8).fill(null);
  const gateRate: (number | null)[] = Array(8).fill(null);
  let firstMateAt: number | null = null;
  let coachesUnlockedAt: number | null = null;
  let firstCoachAt: number | null = null;
  let allCoachedAt: number | null = null;
  let foremanAt: number | null = null;
  let millionAt: number | null = null;
  let checkDecision: { deadline: number; block: boolean } | null = null;
  let clickBudget = 0;

  const dispatch = (a: FactoryAction): boolean => {
    const next = reduce(s, a);
    const changed = next !== s;
    s = next;
    return changed;
  };
  const bought = (league: number) => {
    purchases += 1;
    purchasesByLeague[Math.min(FINAL_LEAGUE, league)] += 1;
    const gap = t - lastBuy;
    if (gap > longest) {
      longest = gap;
      longestEnd = t;
    }
    if (league < FINAL_LEAGUE && gap > longestBeforeLast) longestBeforeLast = gap;
    trackGap();
    lastBuy = t;
  };
  /** The piece the bench should carve: the one the stock is shortest of (boss strikes at the gate). */
  const benchPiece = (): PieceId => {
    const recipe = atGate(s) ? strikeCostOf(s, s.league) : recipeOf(s.league);
    let best: PieceId = "pawn";
    let bestScore = Infinity;
    for (const p of PIECES) {
      if (recipe[p] <= 0 || !isUnlocked(s, p)) continue;
      const score = s.stock[p] / recipe[p];
      if (score < bestScore) {
        bestScore = score;
        best = p;
      }
    }
    return best;
  };
  /** Carves per second by hand: clicks, or holding the bench down with Steady Hands. */
  const carvesPerS = (state: FactoryState) => Math.max(profile.clicksPerSecond, profile.hold * holdRate(state));
  /** Bench strokes per second of a state (hand with Perfect Cut, plus the Apprentice). */
  const benchOf = (state: FactoryState, hand: boolean) => {
    const cut = 1 + perfectCutChance(state) * (perfectCutPieces(state) - 1);
    return (hand ? carvesPerS(state) * clickPower(state) * cut : 0) + apprenticeStrokes(state);
  };
  /** The hand carves while it adds a tenth of the piece's workshops (or to keep Tempo up). */
  const handMatters = () => {
    const p = benchPiece();
    const strokes = carvesPerS(s) * clickPower(s);
    return strokes / PIECE_VALUE[p] >= 0.1 * pieceRate(s, p);
  };
  /** Gold per second the player expects from a state (the purchase model). */
  const incomeOf = (state: FactoryState, hand: boolean, tempo: boolean) => {
    const mates = softRate(state, benchOf(state, hand));
    const tempoMult = tempo && tempoUnlocked(state) ? tempoMaxMult(state) : 1;
    return mates * prizeOf(state) * luckExpectation(state, tempo) * tempoMult + sponsorRate(state);
  };
  const buyMastery = () => {
    for (let n = 0; n < 50; n++) {
      let done = true;
      for (const id of mastery) {
        if (canBuyNode(s, id) && dispatch({ type: "buyNode", id, amount: 1 })) {
          nodeBuys.push({ id, t });
          done = false;
          break;
        }
      }
      if (done) return;
    }
  };

  while (t < maxS && s.league < HALL_OF_FAME) {
    trackGap();
    if (options.stopAfterBoss !== undefined && bossWinAt[options.stopAfterBoss] !== null) break;
    const now = at(t);
    const allCoached = s.league >= COACH_LEAGUE && s.boards.every((b) => b.coach) && s.boards.length >= Math.min(8, s.league + 1);
    const hand = handMatters();
    const tempo = profile.tempo && tempoUnlocked(s) && !(allCoached && profile.idleAttentionS > profile.attentionS);
    if (atGate(s) && gateAt[s.league] === null) {
      gateAt[s.league] = t;
      gateRate[s.league] = pieceMateRate(s, benchOf(s, hand));
    }
    const fight = s.boss.fight;
    if (fight) {
      if (fight.phase === "finalMove") {
        dispatch({ type: "finalMove", correct: rng() < profile.finalMove, now });
      } else {
        if (fight.check) {
          if (!checkDecision || checkDecision.deadline !== fight.check.deadline) {
            checkDecision = { deadline: fight.check.deadline, block: rng() < profile.blockRate };
          }
          if (checkDecision.block && now >= fight.check.deadline - 1_900) dispatch({ type: "bossBlock", now });
        } else if (fight.strikeLandsAt === null) {
          if (!dispatch({ type: "bossStrike", now })) dispatch({ type: "bossLeave", now });
        }
      }
      t += 0.2;
      dispatch({ type: "tick", now: at(t) });
      if (s.league > (fight.league ?? 0) && bossWinAt[fight.league] === null) bossWinAt[fight.league] = t;
      continue;
    }

    // The player's clicks: attacks by hand come out of the same budget as the bench.
    clickBudget = Math.min(clickBudget + carvesPerS(s) * stepS, carvesPerS(s) * 2);

    if (t >= nextDecision) {
      nextDecision = t + (allCoached ? profile.idleAttentionS : profile.attentionS);
      // Incidents.
      const inc = s.incidents.active;
      if (inc?.kind === "goldenKnight" && rng() < profile.goldenKnight) dispatch({ type: "goldenKnightCatch", now });
      if (inc?.kind === "brilliancy" && inc.phase === "offered" && profile.brilliancy > 0) {
        if (dispatch({ type: "brilliancyOpen", now })) dispatch({ type: "brilliancyResult", solved: rng() < profile.brilliancy, now: now + 10_000 });
      }
      if (inc?.kind === "zugzwang" && profile.breakFreeze) for (let i = 0; i < 5; i++) dispatch({ type: "breakFreeze", now });
      // Boards by hand.
      for (let i = 0; i < s.boards.length; i++) {
        if (s.boards[i].coach && !s.boards[i].benched) continue;
        for (let k = 0; k < 10 && dispatch({ type: "attack", board: i, now }); k++) clickBudget -= 1;
      }
      // The boss.
      if (canStartBoss(s, now)) {
        const need = Math.ceil(strikesNeeded(s.league) * profile.bossMargin) + 1;
        if (setsInStock(s.stock, strikeCostOf(s, s.league)) >= need) {
          checkDecision = null;
          dispatch({ type: "bossStart", now });
          t += stepS;
          continue;
        }
      }
      if (s.league >= FOREMAN_LEAGUE && !s.foreman) {
        dispatch({ type: "setForeman", on: true });
        foremanAt ??= t;
      }
      buyMastery();
      // Coaches first (the player saves for the next one when it costs at most 5 minutes of
      // income), then the best payback, then cheap utility nodes.
      const uncoached = s.league >= COACH_LEAGUE && s.boards.some((b) => !b.coach);
      const income = Math.max(1e-9, incomeOf(s, hand, tempo));
      const reserve = uncoached && coachCost(s) <= income * 300 ? coachCost(s) : 0;
      for (let i = 0; i < s.boards.length; i++) {
        if (s.league >= COACH_LEAGUE && !s.boards[i].coach && s.gold >= coachCost(s)) {
          if (dispatch({ type: "hireCoach", board: i })) {
            bought(s.league);
            firstCoachAt ??= t;
          }
        }
      }
      for (let n = 0; n < 200; n++) {
        const base = incomeOf(s, hand, tempo);
        const goldRate = Math.max(1e-9, base);
        const { income: inc2, utility } = candidates(s);
        let best: Candidate | null = null;
        let bestScore = Infinity;
        for (const c of inc2) {
          const gain = incomeOf(c.after, hand, tempo) - base;
          if (!(gain > 0)) continue;
          const score = c.cost / gain + Math.max(0, c.cost - s.gold) / goldRate;
          if (score < bestScore) {
            bestScore = score;
            best = c;
          }
        }
        if (best && s.gold - best.cost >= reserve && dispatch(best.action)) {
          bought(s.league);
          if (n === 0) lastAffordable = t;
          if (best.action.type === "buyNode") nodeBuys.push({ id: best.action.id, t });
          continue;
        }
        let cheapest: Candidate | null = null;
        for (const c of utility) if (!cheapest || c.cost < cheapest.cost) cheapest = c;
        if (n === 0) {
          // Something useful the player could buy right now (even if he saves for better)?
          const useful = inc2.some((c) => c.cost <= s.gold && incomeOf(c.after, hand, tempo) > base) || (cheapest !== null && cheapest.cost <= s.gold);
          if (useful) {
            if (s.league < FINAL_LEAGUE) longestUnaffordable = Math.max(longestUnaffordable, t - lastAffordable);
            lastAffordable = t;
          }
        }
        if (cheapest && cheapest.cost <= profile.utilityShare * s.gold && dispatch(cheapest.action)) {
          bought(s.league);
          if (cheapest.action.type === "buyNode") nodeBuys.push({ id: cheapest.action.id, t });
          continue;
        }
        break;
      }
      if (s.mates >= 1) firstMateAt ??= t;
    }
    // The bench gets the clicks that are left (and one carve a second keeps Tempo up).
    const carve = hand || tempo;
    if (carve && clickBudget >= 1) {
      dispatch({ type: "selectBench", piece: benchPiece() });
      const clicks = hand ? Math.floor(clickBudget) : 1;
      for (let i = 0; i < clicks; i++) dispatch({ type: "carve", now });
      clickBudget -= clicks;
    } else if (apprenticeStrokes(s) > 0) {
      dispatch({ type: "selectBench", piece: benchPiece() });
    }
    if (s.league >= COACH_LEAGUE) coachesUnlockedAt ??= t;
    if (allCoached) allCoachedAt ??= t;
    t += stepS;
    dispatch({ type: "tick", now: at(t) });
    if (s.mates >= 1) firstMateAt ??= t;
    if (options.onSample && Math.floor(t / sampleS) !== Math.floor((t - stepS) / sampleS)) options.onSample(t, s);
  }
  if (s.league >= HALL_OF_FAME) millionAt = t;
  if (s.league >= FINAL_LEAGUE) {
    // The gap still open when the last league began counts too.
    const lastStart = bossWinAt[FINAL_LEAGUE - 1];
    if (lastStart !== null && lastStart - lastBuy > longestBeforeLast && lastBuy < lastStart) longestBeforeLast = lastStart - lastBuy;
  }
  return {
    profile: profile.name,
    season: s.season.number,
    firstMateAt,
    bossWinAt,
    bossLosses: s.stats.bossesLost,
    gateAt,
    gateRate,
    coachesUnlockedAt,
    firstCoachAt,
    allCoachedAt,
    foremanAt,
    millionAt,
    longestNoBuyS: longest,
    longestNoBuyEndsAt: longestEnd,
    longestNoBuyBeforeLastS: longestBeforeLast,
    longestUnaffordableS: longestUnaffordable,
    longestNoBuyByLeague: gapByLeague,
    purchases,
    purchasesByLeague,
    nodeBuys,
    final: s,
  };
}

/** Plays season 1, starts season 2 at once, buys Mastery (`MASTERY_PICK`) and plays it too. */
export function simulateTwoSeasons(profile: PlayerProfile = ACTIVE_PLAYER, options: SimOptions = {}): [SimResult, SimResult | null] {
  const first = simulate(profile, options);
  if (first.millionAt === null) return [first, null];
  const next = reduce(first.final, { type: "startSeason", now: first.final.lastSeen });
  return [first, simulate(profile, { ...options, from: next })];
}

function mmss(s: number | null): string {
  if (s === null) return "—";
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = Math.floor(s % 60);
  return h > 0 ? `${h}h${String(m).padStart(2, "0")}m` : `${m}m${String(sec).padStart(2, "0")}s`;
}

/** A readable timeline of a run (for the tuning log and SPEC §14.7). */
export function formatTimeline(r: SimResult): string {
  const lines = [`${r.profile} (season ${r.season}): first checkmate ${mmss(r.firstMateAt)}`];
  let prev = 0;
  r.bossWinAt.forEach((t, i) => {
    const league = t !== null ? t - prev : null;
    const perMin = league ? ` ${(r.purchasesByLeague[i] / (league / 60)).toFixed(1)} buys/min` : "";
    const gap = league !== null ? `, longest gap ${mmss(r.longestNoBuyByLeague[i])}` : "";
    lines.push(`  boss ${i} beaten ${mmss(t)}${league !== null ? ` (league ${mmss(league)},${perMin}${gap})` : ""}`);
    if (t !== null) prev = t;
  });
  lines.push(
    `  coaches unlocked ${mmss(r.coachesUnlockedAt)}, first coach ${mmss(r.firstCoachAt)}, all coached ${mmss(r.allCoachedAt)}, foreman ${mmss(r.foremanAt)}`,
  );
  lines.push(`  million ${mmss(r.millionAt)}, boss fights lost ${r.bossLosses}, purchases ${r.purchases}, tree levels ${r.nodeBuys.length}`);
  lines.push(
    `  longest stretch without a purchase ${mmss(r.longestNoBuyS)} (until ${mmss(r.longestNoBuyEndsAt)}), before the last league ${mmss(r.longestNoBuyBeforeLastS)}; nothing affordable at most ${mmss(r.longestUnaffordableS)}`,
  );
  return lines.join("\n");
}

/** Keeps `EFFECTS` linked for readers of this file: every kind is either income or utility. */
export const SIM_INCOME_KINDS: readonly EffectKind[] = (Object.keys(EFFECTS) as EffectKind[]).filter((k) => INCOME_KINDS.has(k));
