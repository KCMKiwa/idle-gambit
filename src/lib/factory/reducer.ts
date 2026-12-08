// The pure reducer of the Checkmate Factory. Never mutates its input: every valid action works on
// a fresh copy; invalid actions return the same state object.
import { achievementById, pendingAchievements } from "./achievements";
import {
  BOSSES,
  CHECK_WINDOW,
  COACH_LEAGUE,
  FINAL_MOVE_HEAL,
  HALL_OF_FAME,
  LEAGUES,
  MAX_TICK_MS,
  MAX_VALUE,
  MILESTONES,
  OFFLINE_MAX_STEPS,
  OFFLINE_MIN_STEP_MS,
  OFFLINE_REPORT_MIN_MS,
  PERFECT_CUT_ROLLS,
  PIECE_VALUE,
  PIECES,
  SEASON_BONUS,
  STRIKE_FLIGHT_MS,
  TICK_STEP_MS,
  TUTORIAL_STEPS,
  isPieceId,
} from "./constants";
import {
  abandonFight,
  addPieces,
  blitzFactor,
  bossEvents,
  bossName,
  feedTempo,
  foremanUnlocked,
  loseFight,
  pushFlash,
  pushToast,
  scoreMates,
  startAttack,
  step,
  takeRecipe,
  winFight,
} from "./engine";
import { drawInt, draw, seedFrom, type RngCursor } from "./rng";
import {
  atGate,
  blitzMsOf,
  blockMsOf,
  boardCap,
  brilliancyMates,
  brilliancyPuzzleMsOf,
  bulkCost,
  castlesOf,
  clickPower,
  coachCost,
  fuseMsOf,
  gateOf,
  isUnlocked,
  maxAffordable,
  missBurnMsOf,
  nextBoardCost,
  offlineCapMs,
  offlineEfficiency,
  perfectCutChance,
  perfectCutPieces,
  queueCap,
  seasonMultiplier,
  setsInStock,
  strikeCostOf,
  workshopPriceFactor,
} from "./rules";
import { cloneState, createInitialState, pieceRecord } from "./state";
import { TREE, isNodeId, nodeById, type NodeId } from "./tree";
import { isHintId, pendingTips, tipToast } from "./hints";
import { buyNodeLevel, canBuyNode, effectTotal, levelOf } from "./treeRules";
import type { BossFight, FactoryAction, FactoryState, OfflineReport, SetSettingAction } from "./types";

// ----- time --------------------------------------------------------------------------------

function tick(state: FactoryState, now: number): FactoryState {
  if (!Number.isFinite(now)) return state;
  if (now < state.lastSeen) {
    // The clock went backwards (system time changed): re-anchor without crediting anything.
    return { ...cloneState(state), lastSeen: now };
  }
  if (now === state.lastSeen) return state;
  const d = cloneState(state);
  const dt = Math.min(now - state.lastSeen, MAX_TICK_MS);
  let t = now - dt;
  while (t < now) {
    const t1 = Math.min(now, t + TICK_STEP_MS);
    step(d, t, t1, "live");
    t = t1;
  }
  d.stats.timePlayedMs += dt;
  d.lastSeen = now;
  return d;
}

/**
 * Ends what was running when the game closed. A boss fight is called off without a verdict: it
 * does not count as lost, no cooldown, and the pieces of its strikes go back into the stock (the
 * player is told by a toast). An incident on screen is gone. Returns the boss's name of a fight
 * that was called off. Blitz is ended by the caller after the replay (its time left still counts).
 */
function endTransients(d: FactoryState): string | null {
  const fight = d.boss.fight;
  let calledOff: string | null = null;
  if (fight) {
    const cost = strikeCostOf(d, fight.league);
    for (const p of PIECES) if (cost[p] > 0) d.stock[p] = Math.min(d.stock[p] + cost[p] * fight.strikes, MAX_VALUE);
    calledOff = bossName(fight.league);
    pushToast(d, {
      kind: "boss",
      refId: LEAGUES[fight.league].boss,
      text: "Boss fight called off",
      detail: `The game closed during the fight against ${calledOff}. It does not count as lost, and the pieces are back in stock.`,
    });
  }
  abandonFight(d);
  d.incidents.active = null;
  return calledOff;
}

function offline(state: FactoryState, now: number): FactoryState {
  if (!Number.isFinite(now)) return state;
  if (now <= state.lastSeen) {
    // No time to replay, but a fight or an incident from before the load still ends here.
    if (!state.boss.fight && !state.incidents.active) return state;
    const d = cloneState(state);
    endTransients(d);
    return d;
  }
  const d = cloneState(state);
  const elapsed = now - state.lastSeen;
  const capMs = offlineCapMs(d);
  const real = Math.min(elapsed, capMs);
  const efficiency = offlineEfficiency(d);
  const virtual = real * efficiency;
  const coachedBoards = d.boards.filter((b) => b.coach && !b.benched).length;
  const workshops = PIECES.reduce((n, p) => n + d.workshops[p], 0);
  const calledOff = endTransients(d);
  // Tempo does not exist offline: the meter is empty when the player comes back.
  d.tempo = { value: 0, lastHandAt: d.tempo.lastHandAt };
  const steps = Math.max(1, Math.min(OFFLINE_MAX_STEPS, Math.ceil(virtual / OFFLINE_MIN_STEP_MS)));
  const stepMs = virtual / steps;
  const start = state.lastSeen;
  for (let i = 0; i < steps; i++) {
    const t0 = start + i * stepMs;
    const t1 = i === steps - 1 ? start + virtual : t0 + stepMs;
    step(d, t0, t1, "offline");
  }
  // Blitz caught before closing counted for its time left (at the offline rate); it ends now.
  d.incidents.blitzUntil = 0;
  // Shift the virtual clock onto the real one: running attacks keep their remaining time.
  const shift = now - (start + virtual);
  for (const b of d.boards) if (b.attack) b.attack.endsAt += shift;
  d.boss.cooldownUntil = 0;
  if (d.incidents.nextAt > 0) {
    const rng: RngCursor = { seed: d.rng };
    d.incidents.nextAt = now + drawInt(rng, 30_000, 90_000);
    d.rng = rng.seed;
  }
  d.lastSeen = now;
  if (elapsed >= OFFLINE_REPORT_MIN_MS) {
    const made = pieceRecord(0);
    for (const p of PIECES) made[p] = d.stats.made[p] - state.stats.made[p];
    const report: OfflineReport = {
      elapsedMs: elapsed,
      creditedMs: virtual,
      efficiency,
      capped: elapsed > capMs,
      mates: d.mates - state.mates,
      gold: d.stats.goldEarned - state.stats.goldEarned,
      made,
      stoppedAtGate: atGate(d),
      coachedBoards,
      workshops,
      fightCalledOff: calledOff,
    };
    d.offline = report;
  }
  return d;
}

// ----- bench and workshops -----------------------------------------------------------------

function carve(state: FactoryState, now: number): FactoryState {
  const piece = state.bench.piece;
  if (!isUnlocked(state, piece)) return state;
  const d = cloneState(state);
  const at = Number.isFinite(now) ? now : d.lastSeen;
  const value = PIECE_VALUE[piece];
  const total = d.bench.strokes + clickPower(d) * blitzFactor(d, at);
  const made = Math.floor(total / value + 1e-9);
  d.bench.strokes = Math.max(0, total - made * value);
  // Perfect Cut: each piece finished by hand may come out as several (big clicks: the rest as
  // the expected value).
  let extra = 0;
  const chance = perfectCutChance(d);
  if (made > 0 && chance > 0) {
    const per = perfectCutPieces(d) - 1;
    const rng: RngCursor = { seed: d.rng };
    const rolled = Math.min(made, PERFECT_CUT_ROLLS);
    let hits = 0;
    for (let i = 0; i < rolled; i++) if (draw(rng) < chance) hits += 1;
    d.rng = rng.seed;
    extra = hits * per + (made - rolled) * chance * per;
    if (hits > 0) {
      d.stats.perfectCuts += 1;
      pushFlash(d, { kind: "perfectCut", piece, pieces: Math.floor(made + extra + 1e-9), base: made });
    }
  }
  addPieces(d, piece, made + extra);
  d.stats.clicks += 1;
  feedTempo(d, "carve", at);
  return d;
}

function buyWorkshop(state: FactoryState, action: Extract<FactoryAction, { type: "buyWorkshop" }>): FactoryState {
  const { piece, amount } = action;
  if (!isPieceId(piece) || !isUnlocked(state, piece)) return state;
  const owned = state.workshops[piece];
  const factor = workshopPriceFactor(state);
  const n = amount === "max" ? maxAffordable(piece, owned, state.gold, factor) : amount === 1 || amount === 10 ? amount : 0;
  if (!(n >= 1)) return state;
  const cost = bulkCost(piece, owned, n, factor);
  if (!(state.gold >= cost)) return state;
  const d = cloneState(state);
  d.gold = Math.max(0, d.gold - cost);
  d.workshops[piece] += n;
  d.stats.workshopsBought += n;
  return d;
}

// ----- boards ------------------------------------------------------------------------------

function attack(state: FactoryState, index: number, now: number): FactoryState {
  const board = state.boards[index];
  if (!Number.isInteger(index) || !board || state.boss.fight) return state;
  const d = cloneState(state);
  const at = Number.isFinite(now) ? now : d.lastSeen;
  if (!board.attack) {
    if (!startAttack(d, index, at)) return state;
    feedTempo(d, "attack", at);
    return d;
  }
  if (board.queue >= queueCap(state)) return state;
  d.boards[index].queue += 1;
  feedTempo(d, "attack", at);
  return d;
}

function buyBoard(state: FactoryState): FactoryState {
  const cost = nextBoardCost(state);
  if (cost === null || state.boards.length >= boardCap(state.league) || !(state.gold >= cost)) return state;
  const d = cloneState(state);
  d.gold -= cost;
  d.boards.push({ attack: null, queue: 0, coach: false, benched: false });
  return d;
}

function hireCoach(state: FactoryState, index: number): FactoryState {
  const board = state.boards[index];
  if (state.league < COACH_LEAGUE || !board || board.coach) return state;
  const cost = coachCost(state);
  if (!(state.gold >= cost)) return state;
  const d = cloneState(state);
  d.gold -= cost;
  d.boards[index].coach = true;
  d.boards[index].benched = false;
  return d;
}

// ----- boss fight --------------------------------------------------------------------------

/** Whether a boss fight may start now (at the gate, no fight, cooldown over). */
export function canStartBoss(state: FactoryState, now: number): boolean {
  return state.league < HALL_OF_FAME && atGate(state) && !state.boss.fight && now >= state.boss.cooldownUntil;
}

function bossStart(state: FactoryState, now: number): FactoryState {
  if (!Number.isFinite(now) || !canStartBoss(state, now)) return state;
  const d = cloneState(state);
  const def = BOSSES[d.league];
  const fuseMs = fuseMsOf(d, d.league);
  const blockMs = blockMsOf(d);
  const rng: RngCursor = { seed: d.rng };
  const count = drawInt(rng, def.checks[0], def.checks[1]);
  const from = fuseMs * CHECK_WINDOW[0];
  const span = (fuseMs * (CHECK_WINDOW[1] - CHECK_WINDOW[0])) / count;
  const checks: number[] = [];
  for (let i = 0; i < count; i++) {
    // One CHECK! per slot, at least a block window apart.
    const room = Math.max(0, span - blockMs - 500);
    checks.push(Math.round(now + from + i * span + draw(rng) * room));
  }
  const fight: BossFight = {
    league: d.league,
    phase: "fight",
    startedAt: now,
    hitsLeft: def.hits,
    maxHits: def.hits,
    fuseMs,
    fuseEndsAt: now + fuseMs,
    fuseLeftMs: fuseMs,
    strikeLandsAt: null,
    checks,
    check: null,
    strikes: 0,
    blocked: 0,
    missed: 0,
    puzzleSeed: Math.floor(draw(rng) * 4294967296) >>> 0,
    castles: castlesOf(d),
    blockMs,
    missBurnMs: missBurnMsOf(d),
  };
  d.rng = rng.seed;
  d.boss.fight = fight;
  // No incidents during a fight.
  d.incidents.active = null;
  return d;
}

function bossStrike(state: FactoryState, now: number): FactoryState {
  if (!state.boss.fight || !Number.isFinite(now)) return state;
  const d = cloneState(state);
  bossEvents(d, now);
  const fight = d.boss.fight;
  if (!fight || fight.phase !== "fight" || fight.strikeLandsAt !== null || fight.check) return state;
  const cost = strikeCostOf(d, fight.league);
  if (setsInStock(d.stock, cost) < 1) return state;
  takeRecipe(d, cost, 1);
  fight.strikeLandsAt = now + STRIKE_FLIGHT_MS;
  fight.strikes += 1;
  feedTempo(d, "strike", now);
  return d;
}

function bossBlock(state: FactoryState, now: number): FactoryState {
  if (!state.boss.fight?.check || !Number.isFinite(now)) return state;
  const d = cloneState(state);
  bossEvents(d, now);
  const fight = d.boss.fight;
  if (!fight || !fight.check || now > fight.check.deadline) return state;
  fight.check = null;
  fight.blocked += 1;
  d.stats.checksBlocked += 1;
  feedTempo(d, "block", now);
  return d;
}

function bossLeave(state: FactoryState, now: number): FactoryState {
  if (!state.boss.fight || !Number.isFinite(now)) return state;
  const d = cloneState(state);
  bossEvents(d, now);
  if (!d.boss.fight) return d;
  loseFight(d, now);
  return d;
}

function finalMove(state: FactoryState, correct: boolean, now: number): FactoryState {
  const fight = state.boss.fight;
  if (!fight || fight.phase !== "finalMove" || !Number.isFinite(now)) return state;
  const d = cloneState(state);
  const f = d.boss.fight!;
  if (correct) {
    f.hitsLeft = 0;
    winFight(d, now);
    return d;
  }
  f.hitsLeft = Math.min(f.maxHits, f.hitsLeft + FINAL_MOVE_HEAL);
  f.phase = "fight";
  f.fuseEndsAt = now + f.fuseLeftMs;
  return d;
}

// ----- incidents ---------------------------------------------------------------------------

function goldenKnightCatch(state: FactoryState, now: number): FactoryState {
  const a = state.incidents.active;
  if (!a || a.kind !== "goldenKnight" || !(now <= a.endsAt)) return state;
  const d = cloneState(state);
  d.incidents.active = null;
  d.incidents.blitzUntil = Math.max(d.incidents.blitzUntil, now) + blitzMsOf(d);
  d.stats.goldenKnights += 1;
  feedTempo(d, "goldenKnight", now);
  return d;
}

function brilliancyOpen(state: FactoryState, now: number): FactoryState {
  const a = state.incidents.active;
  if (!a || a.kind !== "brilliancy" || a.phase !== "offered" || !(now <= a.endsAt)) return state;
  const d = cloneState(state);
  d.incidents.active = { ...a, phase: "open", startedAt: now, endsAt: now + brilliancyPuzzleMsOf(d) };
  return d;
}

function brilliancyResult(state: FactoryState, solved: boolean, now: number): FactoryState {
  const a = state.incidents.active;
  if (!a || a.kind !== "brilliancy" || a.phase !== "open" || !(now <= a.endsAt)) return state;
  const d = cloneState(state);
  d.incidents.active = null;
  if (solved) {
    feedTempo(d, "brilliancy", now);
    scoreMates(d, brilliancyMates(d), now);
    d.stats.brilliancySolved += 1;
  } else {
    d.stats.brilliancyFailed += 1;
  }
  return d;
}

function breakFreeze(state: FactoryState, now: number): FactoryState {
  const a = state.incidents.active;
  if (!a || a.kind !== "zugzwang" || !(now < a.endsAt)) return state;
  const d = cloneState(state);
  const left = a.clicksLeft - 1;
  d.incidents.active = left <= 0 ? null : { ...a, clicksLeft: left };
  return d;
}

// ----- the tree and seasons ------------------------------------------------------------------

function buyNode(state: FactoryState, id: NodeId, amount: 1 | "max"): FactoryState {
  if (!isNodeId(id) || !canBuyNode(state, id)) return state;
  const d = cloneState(state);
  const most = amount === "max" ? 100 : 1;
  for (let n = 0; n < most && canBuyNode(d, id); n++) buyNodeLevel(d, id);
  // The coach's "New: the Opening Tree" hint has done its job once a gold node is bought.
  if (!d.hints.includes("tree") && nodeById(id).levels[0]?.currency === "gold") d.hints = [...d.hints, "tree"];
  return d;
}

/** Whether "Start season N" works now: the Hall of Fame, no fight. */
export function canStartSeason(state: FactoryState): boolean {
  return state.league >= HALL_OF_FAME && !state.boss.fight;
}

/**
 * A new season (SPEC §14.5): gold, stock, workshops, boards, coaches, the counter, the league and
 * every gold node start over; Trophies, Mastery nodes, achievements, statistics, settings and the
 * season records stay. Royal Treasury pays its gold at the start.
 */
function startSeason(state: FactoryState, now: number): FactoryState {
  if (!Number.isFinite(now) || !canStartSeason(state)) return state;
  const fresh = createInitialState(now, seedFrom(now ^ state.rng), state.settings);
  const upgrades = { ...fresh.upgrades };
  for (const n of TREE) if (n.mastery) upgrades[n.id] = levelOf(state, n.id);
  const d: FactoryState = {
    ...fresh,
    upgrades,
    trophies: state.trophies,
    achievements: state.achievements.slice(),
    stats: { ...state.stats, made: { ...state.stats.made } },
    tutorial: { ...state.tutorial },
    introDone: true,
    hints: state.hints.slice(),
    season: { number: state.season.number + 1, startedAtMs: state.stats.timePlayedMs, records: state.season.records.slice() },
    toasts: state.toasts.slice(),
    nextToastId: state.nextToastId,
    nextCeremonyId: state.nextCeremonyId,
    nextFlashId: state.nextFlashId,
  };
  d.gold = Math.max(0, effectTotal(d, "startGold"));
  const mult = seasonMultiplier(d);
  pushToast(d, {
    kind: "unlock",
    refId: "season",
    text: `Season ${d.season.number} begins`,
    detail: `Back to the park bench. Workshops and prize money ×${Math.round(mult * 100) / 100} this season.`,
  });
  return d;
}

/** The season multiplier the next season would have (for the confirm dialog). */
export function nextSeasonMultiplier(state: FactoryState): number {
  return 1 + (SEASON_BONUS + effectTotal(state, "seasonBonus")) * state.season.number;
}

// ----- settings ----------------------------------------------------------------------------

function setSetting(state: FactoryState, action: SetSettingAction): FactoryState {
  const { key, value } = action;
  if (!(key in state.settings)) return state;
  if (key === "volume") {
    if (typeof value !== "number" || !Number.isFinite(value)) return state;
    const v = Math.max(0, Math.min(1, value));
    if (v === state.settings.volume) return state;
    return { ...state, settings: { ...state.settings, volume: v } };
  }
  if (typeof value !== "boolean" || state.settings[key] === value) return state;
  return { ...state, settings: { ...state.settings, [key]: value } };
}

// ----- dispatch ----------------------------------------------------------------------------

function apply(state: FactoryState, action: FactoryAction): FactoryState {
  switch (action.type) {
    case "tick":
      return tick(state, action.now);
    case "selectBench": {
      if (!isPieceId(action.piece) || !isUnlocked(state, action.piece) || state.bench.piece === action.piece) return state;
      const d = cloneState(state);
      d.bench = { piece: action.piece, strokes: 0 };
      return d;
    }
    case "carve":
      return carve(state, action.now);
    case "buyWorkshop":
      return buyWorkshop(state, action);
    case "buyBoard":
      return buyBoard(state);
    case "attack":
      return attack(state, action.board, action.now);
    case "buyNode":
      return buyNode(state, action.id, action.amount === "max" ? "max" : 1);
    case "buyUpgrade":
      return buyNode(state, action.id, 1);
    case "hireCoach":
      return hireCoach(state, action.board);
    case "setCoachBenched": {
      const board = state.boards[action.board];
      if (!board || !board.coach || typeof action.benched !== "boolean" || board.benched === action.benched) return state;
      const d = cloneState(state);
      d.boards[action.board].benched = action.benched;
      return d;
    }
    case "setForeman": {
      if (typeof action.on !== "boolean" || !foremanUnlocked(state) || state.foreman === action.on) return state;
      const d = cloneState(state);
      d.foreman = action.on;
      return d;
    }
    case "bossStart":
      return bossStart(state, action.now);
    case "bossStrike":
      return bossStrike(state, action.now);
    case "bossBlock":
      return bossBlock(state, action.now);
    case "bossLeave":
      return bossLeave(state, action.now);
    case "finalMove":
      return finalMove(state, action.correct === true, action.now);
    case "goldenKnightCatch":
      return goldenKnightCatch(state, action.now);
    case "brilliancyOpen":
      return brilliancyOpen(state, action.now);
    case "brilliancyResult":
      return brilliancyResult(state, action.solved === true, action.now);
    case "breakFreeze":
      return breakFreeze(state, action.now);
    case "offline":
      return offline(state, action.now);
    case "dismissOffline":
      return state.offline ? { ...state, offline: null } : state;
    case "dismissToast":
      return state.toasts.some((t) => t.id === action.id) ? { ...state, toasts: state.toasts.filter((t) => t.id !== action.id) } : state;
    case "ceremonyDone":
      return state.ceremonies.length > 0 ? { ...state, ceremonies: state.ceremonies.slice(1) } : state;
    case "tutorialSkip":
      if (state.tutorial.skipped || TUTORIAL_STEPS[state.tutorial.step] === "done") return state;
      return { ...state, tutorial: { ...state.tutorial, skipped: true } };
    case "tutorialRestart":
      if (state.tutorial.step === 0 && !state.tutorial.skipped) return state;
      return { ...state, tutorial: { step: 0, skipped: false } };
    case "setSetting":
      return setSetting(state, action);
    case "introDone":
      return state.introDone ? state : { ...state, introDone: true };
    case "hintSeen":
      return !isHintId(action.id) || state.hints.includes(action.id) ? state : { ...state, hints: [...state.hints, action.id] };
    case "startSeason":
      return startSeason(state, action.now);
    case "reset": {
      const now = Number.isFinite(action.now) ? action.now : state.lastSeen;
      return createInitialState(now, seedFrom(now ^ state.rng), state.settings);
    }
    default:
      return state;
  }
}

// ----- after every change: milestones, tutorial, achievements ------------------------------

const DONE_STEP = TUTORIAL_STEPS.indexOf("done");

/** Whether the current tutorial step is complete after `action` turned `prev` into `next`. */
function tutorialStepDone(prev: FactoryState, next: FactoryState, action: FactoryAction): boolean {
  switch (TUTORIAL_STEPS[next.tutorial.step]) {
    case "carve":
    case "carveMore":
      return action.type === "carve" && next.stats.made.pawn > prev.stats.made.pawn;
    case "attack":
      return next.stats.attacks > prev.stats.attacks;
    case "checkmate":
      return next.mates > prev.mates;
    case "buyCarver":
      return next.workshops.pawn > prev.workshops.pawn;
    case "tenMates":
      return next.league > 0 || next.mates >= gateOf(0);
    default:
      return false;
  }
}

function finalize(prev: FactoryState, next: FactoryState, action: FactoryAction): FactoryState {
  if (
    action.type === "reset" ||
    action.type === "dismissToast" ||
    action.type === "ceremonyDone" ||
    action.type === "dismissOffline" ||
    action.type === "introDone" ||
    action.type === "hintSeen"
  )
    return next;
  // `next` is always a fresh object here; copy the parts this function writes to when shared.
  const d = next.achievements === prev.achievements ? cloneState(next) : next;
  for (const m of MILESTONES) {
    if (prev.mates < m && d.mates >= m) d.ceremonies.push({ id: d.nextCeremonyId++, kind: "milestone", value: m });
  }
  if (!d.tutorial.skipped && d.tutorial.step < DONE_STEP && tutorialStepDone(prev, d, action)) d.tutorial.step += 1;
  // A replayed tutorial on an advanced game: "ten checkmates bring Pete" is already true.
  if (!d.tutorial.skipped && TUTORIAL_STEPS[d.tutorial.step] === "tenMates" && tutorialStepDone(prev, d, action)) d.tutorial.step += 1;
  for (const a of pendingAchievements(d)) {
    d.achievements.push(a.id);
    // One Trophy per achievement (SPEC §14.4).
    d.trophies = Math.min(MAX_VALUE, d.trophies + 1);
    const def = achievementById(a.id)!;
    pushToast(d, { kind: "achievement", refId: a.id, text: `Achievement: ${def.name}`, detail: def.description });
  }
  // One-time tips: the first Trophy, Tempo, a Brilliant checkmate, the Apprentice, hold-to-carve.
  for (const id of pendingTips(d)) {
    const toast = tipToast(d, id);
    if (toast) pushToast(d, toast);
    d.hints = [...d.hints, id];
  }
  return d;
}

/** The reducer: `reduce(state, action)` → next state (the same object when nothing changed). */
export function reduce(state: FactoryState, action: FactoryAction): FactoryState {
  const next = apply(state, action);
  if (next === state) return state;
  return finalize(state, next, action);
}

