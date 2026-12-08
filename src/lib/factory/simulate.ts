// Scripted players for the pacing check (SPEC §15.11). Pure and deterministic: the clock is a
// number, every choice of the player comes from a seeded RNG, and the game itself runs through the
// real reducer (ticks, hand hits, purchases, boss fights). `simulate(profile)` plays from a new game
// (or from `options.from`) to checkmate 1,000,000 (or `maxHours`) and returns the timeline.
//
// Profiles: active (5 hand hits a second plus the Touch-Move hold rate, aimed sensibly), lazy (one
// hit a second), idle (hits like the active player until Sir Knightley is beaten, then never
// again). All of them buy the cheapest affordable level at once (Mastery levels with Trophies too),
// challenge every boss as soon as they may and retry after a loss.
import { mulberry32, type Rng } from "../puzzles/rng";
import { FINAL_LEAGUE, HALL_OF_FAME, MILLION, PIECE_VALUE } from "./constants";
import { isGuarded } from "./engine";
import { canStartBoss, reduce } from "./reducer";
import { holdRateOf } from "./rules";
import { createInitialState } from "./state";
import { TREE, nodeById, type NodeId } from "./tree";
import { canBuyNode, nodeNext } from "./treeRules";
import type { BlackPiece, FactoryState } from "./types";

export interface PlayerProfile {
  name: string;
  /** Hand hits per second (clicks and sweeps). */
  hitsPerSecond: number;
  /** Also holds the button on a piece (adds the Touch-Move hold rate). */
  holds: boolean;
  /** Stops hitting once this league is reached (Infinity: never stops). */
  handUntilLeague: number;
  /** Share of CHECK!s parried (while hitting). */
  parry: number;
  /** Chance to take a Golden Knight or a Blunder queen. */
  incidents: number;
  /** Chance to open and solve an offered Brilliancy. */
  brilliancy: number;
  seed: number;
}

export const ACTIVE_PLAYER: PlayerProfile = {
  name: "active",
  hitsPerSecond: 5,
  holds: true,
  handUntilLeague: Infinity,
  parry: 0.9,
  incidents: 0.8,
  brilliancy: 0.6,
  seed: 1,
};

export const LAZY_PLAYER: PlayerProfile = {
  name: "lazy",
  hitsPerSecond: 1,
  holds: false,
  handUntilLeague: Infinity,
  parry: 0.5,
  incidents: 0.3,
  brilliancy: 0,
  seed: 2,
};

/** Plays like the active player through league 1, then only watches (and buys, and challenges). */
export const IDLE_PLAYER: PlayerProfile = { ...ACTIVE_PLAYER, name: "idle", handUntilLeague: 2, seed: 3 };

export interface SimOptions {
  maxHours?: number;
  /** Simulation tick (ms). */
  stepMs?: number;
  /** Seconds between purchase checks. */
  buyEveryS?: number;
  /** Start from this state (a new season) instead of a new game; times count from it. */
  from?: FactoryState;
  /** Called every `sampleS` seconds of play (tuning logs). */
  onSample?: (t: number, state: FactoryState) => void;
  sampleS?: number;
}

export interface SimResult {
  profile: string;
  /** Seconds of play at each event (null = never). */
  firstCaptureAt: number | null;
  firstMateAt: number | null;
  firstPurchaseAt: number | null;
  firstRecruitAt: number | null;
  firstChallengeAt: number | null;
  /** When each league ended (its boss beaten), index = league. */
  leagueEndAt: (number | null)[];
  /** Boss fights started per league. */
  bossTries: number[];
  /** Clock left at the win, share of the clock (per league). */
  bossClockLeft: (number | null)[];
  purchasesByLeague: number[];
  purchasesPerMinute: number[];
  /** Longest stretch with nothing affordable per league (s), and overall. */
  longestUnaffordableByLeague: number[];
  longestUnaffordableS: number;
  /** Average length of a normal game per league (s, first checkmate excluded from nothing). */
  avgGameS: (number | null)[];
  /** Share of the damage dealt by the hand (and the Ghost Hand) per league. */
  handShare: (number | null)[];
  /** Gold earned and spent on levels per league (the economy task calibrates prices with these). */
  goldByLeague: number[];
  spentByLeague: number[];
  millionAt: number | null;
  purchases: number;
  nodeBuys: { id: NodeId; t: number }[];
  final: FactoryState;
}

const leagues = () => Array.from({ length: FINAL_LEAGUE + 1 }, () => 0);
const nulls = () => Array.from({ length: FINAL_LEAGUE + 1 }, (): number | null => null);

/** Where the player clicks: the CHECK! piece, an incident, the exposed king, the weakest piece. */
function aim(state: FactoryState, rng: Rng, profile: PlayerProfile, memo: Map<string, boolean>): number | null {
  const fight = state.boss.fight;
  if (fight?.check) {
    const key = `check:${fight.check.pieceId}:${fight.check.startedAt}`;
    if (!memo.has(key)) memo.set(key, rng() < profile.parry);
    if (memo.get(key)) {
      const p = state.game.black.find((b) => b.id === fight.check!.pieceId);
      if (p) return p.square;
    }
  }
  const a = state.incidents.active;
  if (a && a.kind !== "brilliancy") {
    const key = `inc:${a.startedAt}`;
    if (!memo.has(key)) memo.set(key, rng() < profile.incidents);
    if (memo.get(key)) return a.square;
  }
  if (a && a.kind === "brilliancy" && a.phase === "offered") {
    const key = `bri:${a.startedAt}`;
    if (!memo.has(key)) memo.set(key, rng() < profile.brilliancy);
    if (memo.get(key)) return a.square;
  }
  if (state.game.phase !== "play") return null;
  let best: BlackPiece | null = null;
  for (const b of state.game.black) {
    if (isGuarded(state, b)) continue;
    if (b.kind === "king") return b.square;
    if (!best || b.hp < best.hp || (b.hp === best.hp && PIECE_VALUE[b.kind] > PIECE_VALUE[best.kind])) best = b;
  }
  return best ? best.square : null;
}

/** The cheapest level that can be bought now (gold or Trophies), or null. */
function cheapest(state: FactoryState): NodeId | null {
  let best: NodeId | null = null;
  let bestCost = Infinity;
  for (const n of TREE) {
    if (!canBuyNode(state, n.id)) continue;
    const next = nodeNext(state, n.id)!;
    // Trophies and gold are separate wallets: compare Trophy prices as if tiny.
    const cost = next.currency === "trophies" ? -1 / next.cost : next.cost;
    if (cost < bestCost) {
      bestCost = cost;
      best = n.id;
    }
  }
  return best;
}

function anyGoldAffordable(state: FactoryState): boolean {
  for (const n of TREE) if (n.levels[0]?.currency === "gold" && canBuyNode(state, n.id)) return true;
  return false;
}

/** Whether any gold level is left to buy at all in this league (not maxed, not locked). */
function anyGoldOpen(state: FactoryState): boolean {
  for (const n of TREE) {
    const next = nodeNext(state, n.id);
    if (next && next.currency === "gold" && next.block === null) return true;
  }
  return false;
}

export function simulate(profile: PlayerProfile, options: SimOptions = {}): SimResult {
  const maxMs = (options.maxHours ?? 8) * 3_600_000;
  const stepMs = options.stepMs ?? 200;
  const buyEveryMs = (options.buyEveryS ?? 1) * 1000;
  const rng = mulberry32(profile.seed);
  let state: FactoryState = options.from
    ? options.from
    : { ...createInitialState(0, profile.seed * 7919), introDone: true, tutorial: { step: 3, skipped: false } };
  const t0 = state.lastSeen;
  const memo = new Map<string, boolean>();
  const r: SimResult = {
    profile: profile.name,
    firstCaptureAt: null,
    firstMateAt: null,
    firstPurchaseAt: null,
    firstRecruitAt: null,
    firstChallengeAt: null,
    leagueEndAt: nulls(),
    bossTries: leagues(),
    bossClockLeft: nulls(),
    purchasesByLeague: leagues(),
    purchasesPerMinute: leagues(),
    longestUnaffordableByLeague: leagues(),
    longestUnaffordableS: 0,
    avgGameS: nulls(),
    handShare: nulls(),
    goldByLeague: leagues(),
    spentByLeague: leagues(),
    millionAt: null,
    purchases: 0,
    nodeBuys: [],
    final: state,
  };
  const gameTime = leagues();
  const gameCount = leagues();
  const dmgHand = leagues();
  const dmgAll = leagues();
  const leagueStart = leagues();
  let unaffordableSince: number | null = null;
  let hitCredit = 0;
  let nextBuy = t0;
  let nextSample = t0;
  let pendingSolve: { at: number; solved: boolean } | null = null;
  const sec = (t: number) => (t - t0) / 1000;

  for (let now = t0 + stepMs; now - t0 <= maxMs; now += stepMs) {
    const league = Math.min(FINAL_LEAGUE, state.league);
    const before = state;
    state = reduce(state, { type: "tick", now });
    // Hand hits, spread evenly.
    if (state.league < profile.handUntilLeague) {
      const rate = profile.hitsPerSecond + (profile.holds ? holdRateOf(state) : 0);
      hitCredit += (rate * stepMs) / 1000;
      while (hitCredit >= 1) {
        hitCredit -= 1;
        const square = aim(state, rng, profile, memo);
        if (square === null) break;
        state = reduce(state, { type: "hit", square, now });
      }
    } else hitCredit = 0;
    // The Brilliancy puzzle: a few seconds to think.
    const a = state.incidents.active;
    if (a && a.kind === "brilliancy" && a.phase === "open" && !pendingSolve) pendingSolve = { at: now + 6_000, solved: rng() < 0.85 };
    if (pendingSolve && now >= pendingSolve.at) {
      state = reduce(state, { type: "brilliancyResult", solved: pendingSolve.solved, now });
      pendingSolve = null;
    }
    // Bosses: at once, again after a loss.
    if (canStartBoss(state, now)) {
      state = reduce(state, { type: "challengeBoss", now });
      if (state.boss.fight) {
        r.bossTries[Math.min(FINAL_LEAGUE, state.league)] += 1;
        if (r.firstChallengeAt === null) r.firstChallengeAt = sec(now);
      }
    }
    // Purchases: the cheapest affordable level, again and again.
    if (now >= nextBuy) {
      nextBuy = now + buyEveryMs;
      for (let i = 0; i < 50; i++) {
        const id = cheapest(state);
        if (!id) break;
        const next = reduce(state, { type: "buyNode", id, amount: 1 });
        if (next === state) break;
        r.spentByLeague[Math.min(FINAL_LEAGUE, state.league)] += Math.max(0, state.gold - next.gold);
        state = next;
        r.purchases += 1;
        r.purchasesByLeague[Math.min(FINAL_LEAGUE, state.league)] += 1;
        r.nodeBuys.push({ id, t: sec(now) });
        if (r.firstPurchaseAt === null) r.firstPurchaseAt = sec(now);
        if (r.firstRecruitAt === null && nodeById(id).effect?.kind === "recruit") r.firstRecruitAt = sec(now);
      }
      const stuck = !anyGoldAffordable(state) && anyGoldOpen(state) && state.league < HALL_OF_FAME;
      if (stuck && unaffordableSince === null) unaffordableSince = now;
      if (!stuck && unaffordableSince !== null) {
        const s = (now - unaffordableSince) / 1000;
        const l = Math.min(FINAL_LEAGUE, state.league);
        r.longestUnaffordableByLeague[l] = Math.max(r.longestUnaffordableByLeague[l], s);
        r.longestUnaffordableS = Math.max(r.longestUnaffordableS, s);
        unaffordableSince = null;
      }
    }
    // Bookkeeping.
    if (r.firstCaptureAt === null && state.stats.handCaptures + state.stats.armyCaptures > 0) r.firstCaptureAt = sec(now);
    if (r.firstMateAt === null && state.mates > 0) r.firstMateAt = sec(now);
    if (state.stats.games > before.stats.games && state.game.endedAt > 0 && state.game.phase === "won" && !state.boss.result) {
      gameTime[league] += (state.game.endedAt - state.game.startedAt) / 1000;
      gameCount[league] += 1;
    }
    const s = state.stats;
    const p = before.stats;
    r.goldByLeague[league] += Math.max(0, s.goldEarned - p.goldEarned);
    dmgHand[league] += s.handDamage + s.ghostDamage - p.handDamage - p.ghostDamage;
    dmgAll[league] += s.handDamage + s.ghostDamage + s.armyDamage - p.handDamage - p.ghostDamage - p.armyDamage;
    if (state.league > before.league) {
      for (let l = before.league; l < Math.min(state.league, FINAL_LEAGUE + 1); l++) {
        r.leagueEndAt[l] = sec(now);
        const res = state.boss.result;
        r.bossClockLeft[l] = res ? res.clockLeftMs / res.totalMs : null;
        const span = (now - leagueStart[l]) / 60_000;
        r.purchasesPerMinute[l] = span > 0 ? r.purchasesByLeague[l] / span : 0;
      }
      if (state.league <= FINAL_LEAGUE) leagueStart[state.league] = now;
    }
    if (options.onSample && now >= nextSample) {
      nextSample = now + (options.sampleS ?? 60) * 1000;
      options.onSample(sec(now), state);
    }
    if (state.mates >= MILLION && state.league >= HALL_OF_FAME) {
      r.millionAt = sec(now);
      break;
    }
  }
  for (let l = 0; l <= FINAL_LEAGUE; l++) {
    r.avgGameS[l] = gameCount[l] > 0 ? gameTime[l] / gameCount[l] : null;
    r.handShare[l] = dmgAll[l] > 0 ? dmgHand[l] / dmgAll[l] : null;
  }
  r.final = state;
  return r;
}

const mmss = (s: number | null) => (s === null ? "never" : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`);
const fixed = (v: number | null, d = 1) => (v === null ? "-" : v.toFixed(d));

/** The timeline of a run as text (tuning logs and the report). */
export function formatTimeline(r: SimResult): string {
  const lines = [
    `${r.profile}: million ${mmss(r.millionAt)}, first capture ${mmss(r.firstCaptureAt)}, first mate ${mmss(r.firstMateAt)}, first purchase ${mmss(r.firstPurchaseAt)}, first recruit ${mmss(r.firstRecruitAt)}, first challenge ${mmss(r.firstChallengeAt)}, purchases ${r.purchases}, longest with nothing affordable ${fixed(r.longestUnaffordableS, 0)} s`,
    "league  ends    tries  clock-left  buys/min  stuck-s  game-s  hand-share",
  ];
  for (let l = 0; l <= FINAL_LEAGUE; l++) {
    lines.push(
      [
        String(l).padEnd(7),
        mmss(r.leagueEndAt[l]).padEnd(7),
        String(r.bossTries[l]).padEnd(6),
        (r.bossClockLeft[l] === null ? "-" : `${Math.round(r.bossClockLeft[l]! * 100)} %`).padEnd(11),
        fixed(r.purchasesPerMinute[l]).padEnd(9),
        fixed(r.longestUnaffordableByLeague[l], 0).padEnd(8),
        fixed(r.avgGameS[l]).padEnd(7),
        r.handShare[l] === null ? "-" : `${Math.round(r.handShare[l]! * 100)} %`,
      ].join(" "),
    );
  }
  return lines.join("\n");
}
