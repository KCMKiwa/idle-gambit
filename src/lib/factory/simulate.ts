// Scripted players for the pacing check (SPEC §15.11). Pure and deterministic: the clock is a
// number, every choice of the player comes from a seeded RNG, and the game itself runs through the
// real reducer (ticks, hand hits, purchases, boss fights). `simulate(profile)` plays from a new game
// (or from `options.from`) to checkmate 1,000,000 (or `maxHours`) and returns the timeline;
// `measure(profile)` adds the boss test of an underbuilt player, the second season and the game
// length with the whole tree bought, and `formatReport` prints it as a table per league.
//
// Profiles: active (5 hand hits a second plus the Touch-Move hold rate, aimed sensibly), lazy (one
// hit a second), idle (hits like the active player until Sir Knightley is beaten, then never
// again). All of them buy the cheapest affordable level at once (Mastery levels with Trophies too),
// challenge every boss as soon as they may and retry after a loss. The underbuilt measurement
// replays every league of the active run from two minutes before its gate without buying until
// the first challenge.
import { mulberry32, type Rng } from "../puzzles/rng";
import { FINAL_LEAGUE, HALL_OF_FAME, MILLION, PIECE_VALUE } from "./constants";
import { isGuarded } from "./engine";
import { canStartBoss, reduce } from "./reducer";
import { atGate, goldenChanceOf, handPowerOf, holdRateOf } from "./rules";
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
  /** Start from this state (a new season, a replay) instead of a new game; times count from it. */
  from?: FactoryState;
  /** Buys nothing until this run's first boss challenge (the underbuilt player). */
  holdPurchases?: boolean;
  /** Stops once this league is reached. */
  untilLeague?: number;
  /** Keeps the states from two minutes before each gate (for `underbuilt`). */
  keepGateSnapshots?: boolean;
  /** Called every `sampleS` seconds of play (tuning logs). */
  onSample?: (t: number, state: FactoryState) => void;
  sampleS?: number;
  /**
   * Calibration: picks the next level instead of "the cheapest affordable" (null: none now), given
   * the time since the league started; with `freeGold` the price is handed over first, so the
   * build follows a plan whatever the gold.
   */
  chooser?: (state: FactoryState, leagueMs: number) => NodeId | null;
  freeGold?: boolean;
  /** Plays on past checkmate 1,000,000 (the Hall of Fame) until `maxHours`. */
  playOn?: boolean;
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
  /** When the counter first stood at each league's gate. */
  gateAt: (number | null)[];
  /** Boss fights started per league. */
  bossTries: number[];
  /** Clock left at the win, share of the clock (per league). */
  bossClockLeft: (number | null)[];
  purchasesByLeague: number[];
  purchasesPerMinute: number[];
  /** Longest stretch with nothing affordable per league (s), and overall. */
  longestUnaffordableByLeague: number[];
  longestUnaffordableS: number;
  /** Average length of a normal game per league (s, from the first position to the checkmate). */
  avgGameS: (number | null)[];
  /** Share of the damage dealt by the hand (and the Ghost Hand) per league. */
  handShare: (number | null)[];
  /** Gold earned and spent on levels per league (the economy task calibrates prices with these). */
  goldByLeague: number[];
  spentByLeague: number[];
  /** The next gold level's price in seconds of income, averaged over the league (sampled every 5 s). */
  nextPriceS: (number | null)[];
  /** Measured income (gold/s) when each league started and ended. */
  incomeStart: (number | null)[];
  incomeEnd: (number | null)[];
  /**
   * Hand hits to capture a pawn, a knight (or bishop), a rook and a queen with the hand's power
   * (no tricks, no luck) in the league's first game and in its last game before the boss.
   */
  hitsToCapture: ({ start: number[]; end: number[] } | null)[];
  /** Seconds between two Brilliant hits, two Immortal checkmates, two golden pieces, two incidents (per league). */
  brilliantEveryS: (number | null)[];
  immortalEveryS: (number | null)[];
  goldenEveryS: (number | null)[];
  incidentEveryS: (number | null)[];
  millionAt: number | null;
  purchases: number;
  nodeBuys: { id: NodeId; t: number }[];
  /** States two minutes before each gate (only with `keepGateSnapshots`). */
  gateSnapshots: (FactoryState | null)[];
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

/** Price of the cheapest gold level open now (affordable or not), or null. */
function cheapestOpenGold(state: FactoryState): number | null {
  let best: number | null = null;
  for (const n of TREE) {
    const next = nodeNext(state, n.id);
    if (next && next.currency === "gold" && next.block === null && (best === null || next.cost < best)) best = next.cost;
  }
  return best;
}

/** Hand hits to capture a pawn, a knight, a rook and a queen of the game now (null: no piece to tell). */
function hitsNow(state: FactoryState): number[] | null {
  const hand = handPowerOf(state);
  const piece = state.game.black.find((b) => b.kind !== "king");
  if (!piece || !(hand > 0)) return null;
  const perValue = piece.maxHp / PIECE_VALUE[piece.kind];
  return HITS_KINDS.map((k) => Math.max(1, Math.ceil((PIECE_VALUE[k] * perValue) / hand - 1e-9)));
}

const HITS_KINDS = ["pawn", "knight", "rook", "queen"] as const;

function anyGoldAffordable(state: FactoryState): boolean {
  for (const n of TREE) if (n.levels[0]?.currency === "gold" && canBuyNode(state, n.id)) return true;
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
    gateAt: nulls(),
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
    nextPriceS: nulls(),
    incomeStart: nulls(),
    incomeEnd: nulls(),
    brilliantEveryS: nulls(),
    immortalEveryS: nulls(),
    goldenEveryS: nulls(),
    incidentEveryS: nulls(),
    millionAt: null,
    purchases: 0,
    nodeBuys: [],
    gateSnapshots: Array.from({ length: FINAL_LEAGUE + 1 }, () => null),
    hitsToCapture: Array.from({ length: FINAL_LEAGUE + 1 }, () => null),
    final: state,
  };
  const gameTime = leagues();
  const gameCount = leagues();
  const dmgHand = leagues();
  const dmgAll = leagues();
  const leagueStart = leagues();
  leagueStart[Math.min(FINAL_LEAGUE, state.league)] = t0;
  const playMs = leagues();
  const activeMs = leagues();
  const brilliants = leagues();
  const immortals = leagues();
  const goldens = leagues();
  const goldenMs = leagues();
  const incidents = leagues();
  const priceSum = leagues();
  const priceN = leagues();
  const snapshots: { t: number; state: FactoryState }[] = [];
  let unaffordableSince: number | null = null;
  let hitCredit = 0;
  let nextBuy = t0;
  let nextSample = t0;
  let nextPriceSample = t0;
  let nextSnapshot = t0;
  let challenged = false;
  let lastGameNo = state.game.gameNo;
  let pendingSolve: { at: number; solved: boolean } | null = null;
  const sec = (t: number) => (t - t0) / 1000;
  if (state.league <= FINAL_LEAGUE) r.incomeStart[state.league] = state.income.rate;
  if (state.league <= FINAL_LEAGUE && !state.boss.fight) {
    const h0 = hitsNow(state);
    if (h0) r.hitsToCapture[state.league] = { start: h0, end: h0 };
  }

  for (let now = t0 + stepMs; now - t0 <= maxMs; now += stepMs) {
    const league = Math.min(FINAL_LEAGUE, state.league);
    const before = state;
    state = reduce(state, { type: "tick", now });
    if (!before.incidents.active && state.incidents.active) incidents[league] += 1;
    // Hand hits, spread evenly.
    const hands = state.league < profile.handUntilLeague;
    if (hands) {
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
        challenged = true;
        r.bossTries[Math.min(FINAL_LEAGUE, state.league)] += 1;
        if (r.firstChallengeAt === null) r.firstChallengeAt = sec(now);
      }
    }
    // Purchases: the cheapest affordable level, again and again.
    if (now >= nextBuy && (!options.holdPurchases || challenged)) {
      nextBuy = now + buyEveryMs;
      // Nothing to buy before this check's purchases: no gold level affordable, or none left in the league.
      const stuck = !anyGoldAffordable(state) && state.league < HALL_OF_FAME;
      for (let i = 0; i < 50; i++) {
        const id = options.chooser ? options.chooser(state, now - leagueStart[league]) : cheapest(state);
        if (!id) break;
        const want = nodeNext(state, id);
        if (options.freeGold && want && want.currency === "gold" && state.gold < want.cost) state = { ...state, gold: want.cost };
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
      if (stuck && unaffordableSince === null) unaffordableSince = now;
      if (!stuck && unaffordableSince !== null) {
        const s = (now - unaffordableSince) / 1000;
        const l = Math.min(FINAL_LEAGUE, state.league);
        r.longestUnaffordableByLeague[l] = Math.max(r.longestUnaffordableByLeague[l], s);
        r.longestUnaffordableS = Math.max(r.longestUnaffordableS, s);
        unaffordableSince = null;
      }
    }
    // The next level's price in seconds of income (sampled; not during fights).
    if (now >= nextPriceSample && !state.boss.fight && state.league < HALL_OF_FAME) {
      nextPriceSample = now + 5_000;
      const price = cheapestOpenGold(state);
      if (price !== null && state.income.rate > 0 && now - leagueStart[league] >= 20_000) {
        priceSum[league] += price;
        priceN[league] += state.income.rate;
      }
    }
    // Snapshots for the underbuilt player.
    if (options.keepGateSnapshots && now >= nextSnapshot) {
      nextSnapshot = now + 10_000;
      snapshots.push({ t: now, state });
      if (snapshots.length > 20) snapshots.shift();
    }
    // Bookkeeping.
    if (r.firstCaptureAt === null && state.stats.handCaptures + state.stats.armyCaptures > 0) r.firstCaptureAt = sec(now);
    if (r.firstMateAt === null && state.mates > 0) r.firstMateAt = sec(now);
    if (state.stats.games > before.stats.games && state.game.endedAt > 0 && state.game.phase === "won" && !state.boss.result) {
      gameTime[league] += (state.game.endedAt - state.game.startedAt) / 1000;
      gameCount[league] += 1;
    }
    if (state.league < HALL_OF_FAME && r.gateAt[league] === null && atGate(state)) {
      r.gateAt[league] = sec(now);
      if (options.keepGateSnapshots) {
        const from = Math.max(now - 120_000, leagueStart[league]);
        const snap = snapshots.find((s) => s.t >= from) ?? { state: before };
        r.gateSnapshots[league] = snap.state;
      }
    }
    if (!state.boss.fight) {
      playMs[league] += stepMs;
      if (goldenChanceOf(state) > 0) goldenMs[league] += stepMs;
      if (hands) activeMs[league] += stepMs;
    }
    if (state.game.gameNo !== lastGameNo) {
      lastGameNo = state.game.gameNo;
      if (!state.boss.fight) {
        for (const b of state.game.black) if (b.golden) goldens[league] += 1;
        const hits = hitsNow(state);
        const l = Math.min(FINAL_LEAGUE, state.league);
        if (hits && state.league <= FINAL_LEAGUE) {
          const h = r.hitsToCapture[l];
          r.hitsToCapture[l] = h ? { start: h.start, end: hits } : { start: hits, end: hits };
        }
      }
    }
    const s = state.stats;
    const p = before.stats;
    brilliants[league] += s.brilliants - p.brilliants;
    immortals[league] += s.immortals - p.immortals;
    r.goldByLeague[league] += Math.max(0, s.goldEarned - p.goldEarned);
    dmgHand[league] += s.handDamage + s.ghostDamage - p.handDamage - p.ghostDamage;
    dmgAll[league] += s.handDamage + s.ghostDamage + s.armyDamage - p.handDamage - p.ghostDamage - p.armyDamage;
    if (state.league > before.league) {
      for (let l = before.league; l < Math.min(state.league, FINAL_LEAGUE + 1); l++) {
        r.leagueEndAt[l] = sec(now);
        r.incomeEnd[l] = before.income.rate;
        const res = state.boss.result;
        r.bossClockLeft[l] = res ? res.clockLeftMs / res.totalMs : null;
        const span = (now - leagueStart[l]) / 60_000;
        r.purchasesPerMinute[l] = span > 0 ? r.purchasesByLeague[l] / span : 0;
      }
      if (state.league <= FINAL_LEAGUE) {
        leagueStart[state.league] = now;
        r.incomeStart[state.league] = state.income.rate;
      }
    }
    if (options.onSample && now >= nextSample) {
      nextSample = now + (options.sampleS ?? 60) * 1000;
      options.onSample(sec(now), state);
    }
    if (options.untilLeague !== undefined && state.league >= options.untilLeague) break;
    if (state.mates >= MILLION && state.league >= HALL_OF_FAME && r.millionAt === null) {
      r.millionAt = sec(now);
      if (!options.playOn) break;
    }
  }
  const every = (ms: number, n: number) => (n > 0 ? ms / 1000 / n : null);
  for (let l = 0; l <= FINAL_LEAGUE; l++) {
    r.avgGameS[l] = gameCount[l] > 0 ? gameTime[l] / gameCount[l] : null;
    r.handShare[l] = dmgAll[l] > 0 ? dmgHand[l] / dmgAll[l] : null;
    r.nextPriceS[l] = priceN[l] > 0 ? priceSum[l] / priceN[l] : null;
    r.brilliantEveryS[l] = every(activeMs[l], brilliants[l]);
    r.immortalEveryS[l] = every(playMs[l], immortals[l]);
    r.goldenEveryS[l] = every(goldenMs[l], goldens[l]);
    r.incidentEveryS[l] = every(playMs[l], incidents[l]);
  }
  r.final = state;
  return r;
}

// ----- the boss test, the second season, the whole tree ---------------------------------------

export interface UnderbuiltLeague {
  /** Won the first fight (null: never got there). */
  firstTryWon: boolean | null;
  /** Fights until the win (0: never won within the time). */
  tries: number;
  /** Clock left at the first fight's end, share (0 when lost). */
  firstClockLeft: number | null;
}

/**
 * The underbuilt player of every league: the active run's state two minutes before the gate (or the
 * league's start), no purchases until the first challenge, then buying and retrying as usual.
 */
export function underbuilt(active: SimResult, profile: PlayerProfile = ACTIVE_PLAYER): UnderbuiltLeague[] {
  return active.gateSnapshots.map((snap, l) => {
    if (!snap) return { firstTryWon: null, tries: 0, firstClockLeft: null };
    const run = simulate(profile, { from: snap, holdPurchases: true, untilLeague: l + 1, maxHours: 0.5 });
    const won = run.final.league > l;
    const tries = run.bossTries[l];
    if (tries === 0) return { firstTryWon: null, tries: 0, firstClockLeft: null };
    const first = won && tries === 1;
    return { firstTryWon: first, tries: won ? tries : 0, firstClockLeft: first ? run.bossClockLeft[l] : 0 };
  });
}

/** Season 2 of the active player: from the end of season 1, "Start season 2", play to the million. */
export function secondSeason(season1: SimResult, profile: PlayerProfile = ACTIVE_PLAYER, maxHours = 4): SimResult {
  const s = season1.final;
  const started = reduce(s, { type: "startSeason", now: s.lastSeen });
  return simulate(profile, { from: started, maxHours });
}

/** Average game length with every node of the tree bought, in the Hall of Fame (the hardest position). */
export function maxedGameS(season1: SimResult, profile: PlayerProfile = ACTIVE_PLAYER, minutes = 2): number | null {
  const s = season1.final;
  const upgrades = { ...s.upgrades };
  for (const n of TREE) upgrades[n.id] = n.levels.length;
  const r = simulate(profile, { from: { ...s, upgrades }, maxHours: minutes / 60, playOn: true });
  let t = 0;
  let n = 0;
  for (const g of r.avgGameS) {
    if (g !== null) {
      t += g;
      n += 1;
    }
  }
  return n > 0 ? t / n : null;
}

export interface SimReport {
  active: SimResult;
  underbuilt: UnderbuiltLeague[];
  season2: SimResult;
  maxedGameS: number | null;
}

export function measure(profile: PlayerProfile = ACTIVE_PLAYER, maxHours = 6): SimReport {
  const active = simulate(profile, { maxHours, keepGateSnapshots: true });
  return { active, underbuilt: underbuilt(active, profile), season2: secondSeason(active, profile), maxedGameS: maxedGameS(active, profile) };
}

// ----- text ------------------------------------------------------------------------------------

const mmss = (s: number | null) => (s === null ? "never" : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`);
const fixed = (v: number | null, d = 1) => (v === null ? "-" : v.toFixed(d));
const pct = (v: number | null) => (v === null ? "-" : `${Math.round(v * 100)} %`);

const hitsText = (h: { start: number[]; end: number[] } | null) => (h ? `${h.start.join("/")} -> ${h.end.join("/")}` : "-");

/** The timeline of a run as text (tuning logs and the report). */
export function formatTimeline(r: SimResult): string {
  const lines = [
    `${r.profile}: million ${mmss(r.millionAt)}, first capture ${mmss(r.firstCaptureAt)}, first mate ${mmss(r.firstMateAt)}, first purchase ${mmss(r.firstPurchaseAt)}, first recruit ${mmss(r.firstRecruitAt)}, first challenge ${mmss(r.firstChallengeAt)}, purchases ${r.purchases}, longest with nothing affordable ${fixed(r.longestUnaffordableS, 0)} s`,
    "league  ends    tries  clock-left  buys/min  stuck-s  game-s  hand-share  next-s  brill-s  immo-s  gold-s  inc-s   hits P/N/R/Q start -> end",
  ];
  for (let l = 0; l <= FINAL_LEAGUE; l++) {
    lines.push(
      [
        String(l).padEnd(7),
        mmss(r.leagueEndAt[l]).padEnd(7),
        String(r.bossTries[l]).padEnd(6),
        pct(r.bossClockLeft[l]).padEnd(11),
        fixed(r.purchasesPerMinute[l]).padEnd(9),
        fixed(r.longestUnaffordableByLeague[l], 0).padEnd(8),
        fixed(r.avgGameS[l]).padEnd(7),
        pct(r.handShare[l]).padEnd(11),
        fixed(r.nextPriceS[l], 0).padEnd(7),
        fixed(r.brilliantEveryS[l], 0).padEnd(8),
        fixed(r.immortalEveryS[l], 0).padEnd(7),
        fixed(r.goldenEveryS[l], 0).padEnd(7),
        fixed(r.incidentEveryS[l], 0).padEnd(6),
        hitsText(r.hitsToCapture[l]),
      ].join(" "),
    );
  }
  return lines.join("\n");
}

/** The underbuilt boss test as text. */
export function formatUnderbuilt(u: readonly UnderbuiltLeague[]): string {
  const lines = ["underbuilt (no purchases in the 2 min before the gate): league  first-try  clock-left  tries-to-win"];
  u.forEach((x, l) => lines.push(`  ${l}  ${x.firstTryWon === null ? "-" : x.firstTryWon ? "won" : "lost"}  ${pct(x.firstClockLeft)}  ${x.tries}`));
  return lines.join("\n");
}

/** The whole report: the active run, the underbuilt test, season 2 and the game length with the tree bought. */
export function formatReport(m: SimReport): string {
  const s1 = m.active.millionAt;
  const s2 = m.season2.millionAt;
  return [
    formatTimeline(m.active),
    formatUnderbuilt(m.underbuilt),
    `season 2: million ${mmss(s2)} (${s1 && s2 ? Math.round((s2 / s1) * 100) : "-"} % of season 1)`,
    formatTimeline(m.season2),
    `game length with the whole tree bought: ${fixed(m.maxedGameS, 2)} s`,
  ].join("\n");
}
