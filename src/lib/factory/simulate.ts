// Scripted players for the pacing test (SPEC §13.3). Pure and deterministic: the clock is a
// number, every chance comes from a seeded RNG. `simulate(profile)` plays from a new game to
// checkmate 1,000,000 (or `maxHours`) and returns the timeline.
import { mulberry32, type Rng } from "../puzzles/rng";
import { COACH_LEAGUE, FINAL_LEAGUE, FOREMAN_LEAGUE, HALL_OF_FAME, PIECE_VALUE, PIECES, UPGRADE_IDS } from "./constants";
import { canStartBoss, reduce } from "./reducer";
import {
  atGate,
  attackMsOf,
  bossRecipeOf,
  clickPower,
  coachCost,
  isUnlocked,
  nextBoardCost,
  nextUpgrade,
  pieceRate,
  prizeOf,
  recipeOf,
  setsInStock,
  strikesNeeded,
  tablesOf,
  workshopCost,
} from "./rules";
import { createInitialState } from "./state";
import type { FactoryAction, FactoryState, PieceId, UpgradeId } from "./types";

export interface PlayerProfile {
  name: string;
  /** Bench clicks per second while clicking still matters. */
  clicksPerSecond: number;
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
  seed: number;
}

export const ACTIVE_PLAYER: PlayerProfile = {
  name: "active",
  clicksPerSecond: 3,
  attentionS: 1,
  idleAttentionS: 1,
  blockRate: 0.8,
  brilliancy: 0.6,
  goldenKnight: 0.6,
  breakFreeze: true,
  finalMove: 0.8,
  bossMargin: 1.25,
  seed: 1,
};

export const LAZY_PLAYER: PlayerProfile = {
  ...ACTIVE_PLAYER,
  name: "lazy",
  clicksPerSecond: 1.5,
  attentionS: 2,
  idleAttentionS: 2,
  brilliancy: 0,
  goldenKnight: 0.3,
  seed: 2,
};

/** Buys only every 5 minutes once every board has a coach. */
export const IDLE_PLAYER: PlayerProfile = { ...ACTIVE_PLAYER, name: "idle", idleAttentionS: 300, brilliancy: 0, goldenKnight: 0, seed: 3 };

export interface SimOptions {
  maxHours?: number;
  /** Simulation step outside boss fights (s). */
  stepS?: number;
  /** Called every `sampleS` seconds of play (tuning logs). */
  onSample?: (t: number, state: FactoryState) => void;
  sampleS?: number;
  /** Stop once this boss (league index) is beaten (tuning runs). */
  stopAfterBoss?: number;
}

export interface SimResult {
  profile: string;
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
  purchases: number;
  final: FactoryState;
}

/** Sustained-rate model of the scripted player: a soft minimum over pieces and boards. */
const SOFT_K = 6;

function softRate(state: FactoryState, clickStrokes: number): number {
  const recipe = recipeOf(state.league);
  let strokesPerMate = 0;
  for (const p of PIECES) strokesPerMate += recipe[p] * PIECE_VALUE[p];
  let sum = 0;
  for (const p of PIECES) {
    if (recipe[p] <= 0) continue;
    const rate = pieceRate(state, p) / recipe[p] + clickStrokes / strokesPerMate;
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
function pieceMateRate(state: FactoryState, clickStrokes: number): number {
  const recipe = recipeOf(state.league);
  let strokesPerMate = 0;
  for (const p of PIECES) strokesPerMate += recipe[p] * PIECE_VALUE[p];
  let rate = Infinity;
  for (const p of PIECES) if (recipe[p] > 0) rate = Math.min(rate, pieceRate(state, p) / recipe[p] + clickStrokes / strokesPerMate);
  return Number.isFinite(rate) ? rate : 0;
}

interface Candidate {
  action: FactoryAction;
  cost: number;
  /** State after the purchase, for the rate model (gold untouched). */
  after: FactoryState;
}

function candidates(s: FactoryState): Candidate[] {
  const out: Candidate[] = [];
  for (const p of PIECES) {
    if (!isUnlocked(s, p)) continue;
    out.push({
      action: { type: "buyWorkshop", piece: p, amount: 1 },
      cost: workshopCost(p, s.workshops[p]),
      after: { ...s, workshops: { ...s.workshops, [p]: s.workshops[p] + 1 } },
    });
  }
  const boardCost = nextBoardCost(s);
  if (boardCost !== null && s.boards.length < Math.min(8, s.league + 1)) {
    out.push({
      action: { type: "buyBoard" },
      cost: boardCost,
      after: { ...s, boards: [...s.boards, { attack: null, queue: 0, coach: false, benched: false }] },
    });
  }
  for (const id of UPGRADE_IDS) {
    if (id === "queue" || id === "nightShift") continue;
    const next = nextUpgrade(s, id);
    if (!next || next.block) continue;
    out.push({ action: { type: "buyUpgrade", id }, cost: next.cost, after: { ...s, upgrades: { ...s.upgrades, [id]: s.upgrades[id] + 1 } } });
  }
  return out;
}

const UTILITY: readonly UpgradeId[] = ["queue", "nightShift"];

export function simulate(profile: PlayerProfile = ACTIVE_PLAYER, options: SimOptions = {}): SimResult {
  const maxS = (options.maxHours ?? 8) * 3600;
  const stepS = options.stepS ?? 1;
  const sampleS = options.sampleS ?? 300;
  const rng: Rng = mulberry32(profile.seed);
  let s = createInitialState(0, profile.seed * 7919);
  s = reduce(s, { type: "tutorialSkip" });
  let t = 0;
  let nextDecision = 0;
  let lastBuy = 0;
  let longest = 0;
  let longestEnd = 0;
  let purchases = 0;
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
  const bought = () => {
    purchases += 1;
    const gap = t - lastBuy;
    if (gap > longest) {
      longest = gap;
      longestEnd = t;
    }
    lastBuy = t;
  };
  /** The piece the bench should carve: the one the stock is shortest of (boss recipe at the gate). */
  const benchPiece = (): PieceId => {
    const recipe = atGate(s) ? bossRecipeOf(s.league) : recipeOf(s.league);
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
  /** Bench strokes per second while clicking matters (the bench adds a tenth of the piece's workshops). */
  const clickStrokes = () => {
    const p = benchPiece();
    const strokes = profile.clicksPerSecond * clickPower(s);
    return strokes / PIECE_VALUE[p] >= 0.1 * pieceRate(s, p) ? strokes : 0;
  };

  while (t < maxS && s.league < HALL_OF_FAME) {
    if (options.stopAfterBoss !== undefined && bossWinAt[options.stopAfterBoss] !== null) break;
    const now = t * 1000;
    if (atGate(s) && gateAt[s.league] === null) {
      gateAt[s.league] = t;
      gateRate[s.league] = pieceMateRate(s, clickStrokes());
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
      dispatch({ type: "tick", now: t * 1000 });
      if (s.league > (fight.league ?? 0) && bossWinAt[fight.league] === null) bossWinAt[fight.league] = t;
      continue;
    }

    // The player's clicks: attacks by hand come out of the same budget as the bench.
    clickBudget = Math.min(clickBudget + profile.clicksPerSecond * stepS, profile.clicksPerSecond * 2);

    const allCoached = s.league >= COACH_LEAGUE && s.boards.every((b) => b.coach) && s.boards.length >= Math.min(8, s.league + 1);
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
        if (setsInStock(s.stock, bossRecipeOf(s.league)) >= need) {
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
      // Coaches first (the player saves for the next one when it costs at most 5 minutes of
      // income), then the best payback.
      const uncoached = s.league >= COACH_LEAGUE && s.boards.some((b) => !b.coach);
      const income = Math.max(1e-9, softRate(s, clickStrokes()) * prizeOf(s));
      const reserve = uncoached && coachCost(s) <= income * 300 ? coachCost(s) : 0;
      for (let i = 0; i < s.boards.length; i++) {
        if (s.league >= COACH_LEAGUE && !s.boards[i].coach && s.gold >= coachCost(s)) {
          if (dispatch({ type: "hireCoach", board: i })) {
            bought();
            firstCoachAt ??= t;
          }
        }
      }
      for (let n = 0; n < 200; n++) {
        const clicks = clickStrokes();
        const base = softRate(s, clicks);
        const prize = prizeOf(s);
        const goldRate = Math.max(1e-9, base * prize);
        let best: Candidate | null = null;
        let bestScore = Infinity;
        for (const c of candidates(s)) {
          const gain = softRate(c.after, clicks) * prizeOf(c.after) - base * prize;
          if (!(gain > 0)) continue;
          const score = c.cost / gain + Math.max(0, c.cost - s.gold) / goldRate;
          if (score < bestScore) {
            bestScore = score;
            best = c;
          }
        }
        if (best && s.gold - best.cost >= reserve && dispatch(best.action)) {
          bought();
          continue;
        }
        let utility = false;
        for (const id of UTILITY) {
          const next = nextUpgrade(s, id);
          if (next && !next.block && next.cost <= 0.03 * s.gold && dispatch({ type: "buyUpgrade", id })) {
            bought();
            utility = true;
          }
        }
        if (!utility) break;
      }
      if (s.mates >= 1) firstMateAt ??= t;
    }
    // The bench gets the clicks that are left.
    if (clickStrokes() > 0 && clickBudget >= 1) {
      dispatch({ type: "selectBench", piece: benchPiece() });
      const clicks = Math.floor(clickBudget);
      for (let i = 0; i < clicks; i++) dispatch({ type: "carve", now });
      clickBudget -= clicks;
    }
    if (s.league >= COACH_LEAGUE) coachesUnlockedAt ??= t;
    if (allCoached) allCoachedAt ??= t;
    t += stepS;
    dispatch({ type: "tick", now: t * 1000 });
    if (s.mates >= 1) firstMateAt ??= t;
    if (options.onSample && Math.floor(t / sampleS) !== Math.floor((t - stepS) / sampleS)) options.onSample(t, s);
  }
  if (s.league >= HALL_OF_FAME) millionAt = t;
  void FINAL_LEAGUE;
  return {
    profile: profile.name,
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
    purchases,
    final: s,
  };
}

function mmss(s: number | null): string {
  if (s === null) return "—";
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = Math.floor(s % 60);
  return h > 0 ? `${h}h${String(m).padStart(2, "0")}m` : `${m}m${String(sec).padStart(2, "0")}s`;
}

/** A readable timeline of a run (for the tuning log and SPEC §13.3). */
export function formatTimeline(r: SimResult): string {
  const lines = [`${r.profile}: first checkmate ${mmss(r.firstMateAt)}`];
  let prev = 0;
  r.bossWinAt.forEach((at, i) => {
    lines.push(`  boss ${i} beaten ${mmss(at)}${at !== null ? ` (league ${mmss(at - prev)})` : ""}`);
    if (at !== null) prev = at;
  });
  lines.push(
    `  coaches unlocked ${mmss(r.coachesUnlockedAt)}, first coach ${mmss(r.firstCoachAt)}, all coached ${mmss(r.allCoachedAt)}, foreman ${mmss(r.foremanAt)}`,
  );
  lines.push(`  million ${mmss(r.millionAt)}, boss fights lost ${r.bossLosses}, purchases ${r.purchases}`);
  lines.push(`  longest stretch without a purchase ${mmss(r.longestNoBuyS)} (until ${mmss(r.longestNoBuyEndsAt)})`);
  return lines.join("\n");
}
