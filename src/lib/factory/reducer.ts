// The pure reducer of the Checkmate Factory. Never mutates its input: every valid action works on
// a fresh copy; invalid actions return the same state object.
import { achievementById, pendingAchievements } from "./achievements";
import {
  BLITZ_MS,
  BOSSES,
  BRILLIANCY_PUZZLE_MS,
  CHECK_BLOCK_MS,
  CHECK_WINDOW,
  COACH_LEAGUE,
  FINAL_MOVE_HEAL,
  HALL_OF_FAME,
  LEAGUES,
  MAX_TICK_MS,
  MAX_VALUE,
  MILESTONES,
  OFFLINE_CAP_MS,
  OFFLINE_MAX_STEPS,
  OFFLINE_MIN_STEP_MS,
  OFFLINE_REPORT_MIN_MS,
  PIECE_VALUE,
  PIECES,
  STRIKE_FLIGHT_MS,
  TICK_STEP_MS,
  TUTORIAL_STEPS,
  isPieceId,
  isUpgradeId,
} from "./constants";
import {
  abandonFight,
  addPieces,
  blitzFactor,
  bossEvents,
  bossName,
  foremanUnlocked,
  loseFight,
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
  bossRecipeOf,
  boardCap,
  brilliancyMates,
  bulkCost,
  canBuyUpgrade,
  clickPower,
  coachCost,
  gateOf,
  isUnlocked,
  maxAffordable,
  nextBoardCost,
  nextUpgrade,
  offlineEfficiency,
  queueCap,
  setsInStock,
} from "./rules";
import { cloneState, createInitialState, pieceRecord } from "./state";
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
    const cost = bossRecipeOf(fight.league);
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
  const real = Math.min(elapsed, OFFLINE_CAP_MS);
  const efficiency = offlineEfficiency(d);
  const virtual = real * efficiency;
  const coachedBoards = d.boards.filter((b) => b.coach && !b.benched).length;
  const workshops = PIECES.reduce((n, p) => n + d.workshops[p], 0);
  const calledOff = endTransients(d);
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
      capped: elapsed > OFFLINE_CAP_MS,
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
  const value = PIECE_VALUE[piece];
  const total = d.bench.strokes + clickPower(d) * blitzFactor(d, Number.isFinite(now) ? now : d.lastSeen);
  const made = Math.floor(total / value);
  d.bench.strokes = total - made * value;
  addPieces(d, piece, made);
  d.stats.clicks += 1;
  return d;
}

function buyWorkshop(state: FactoryState, action: Extract<FactoryAction, { type: "buyWorkshop" }>): FactoryState {
  const { piece, amount } = action;
  if (!isPieceId(piece) || !isUnlocked(state, piece)) return state;
  const owned = state.workshops[piece];
  const n = amount === "max" ? maxAffordable(piece, owned, state.gold) : amount === 1 || amount === 10 ? amount : 0;
  if (!(n >= 1)) return state;
  const cost = bulkCost(piece, owned, n);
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
  if (!board.attack) {
    if (startAttack(d, index, Number.isFinite(now) ? now : d.lastSeen)) return d;
    return state;
  }
  if (board.queue >= queueCap(state)) return state;
  d.boards[index].queue += 1;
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
  const rng: RngCursor = { seed: d.rng };
  const count = drawInt(rng, def.checks[0], def.checks[1]);
  const from = def.fuseMs * CHECK_WINDOW[0];
  const span = (def.fuseMs * (CHECK_WINDOW[1] - CHECK_WINDOW[0])) / count;
  const checks: number[] = [];
  for (let i = 0; i < count; i++) {
    // One CHECK! per slot, at least a block window apart.
    const room = Math.max(0, span - CHECK_BLOCK_MS - 500);
    checks.push(Math.round(now + from + i * span + draw(rng) * room));
  }
  const fight: BossFight = {
    league: d.league,
    phase: "fight",
    startedAt: now,
    hitsLeft: def.hits,
    maxHits: def.hits,
    fuseMs: def.fuseMs,
    fuseEndsAt: now + def.fuseMs,
    fuseLeftMs: def.fuseMs,
    strikeLandsAt: null,
    checks,
    check: null,
    strikes: 0,
    blocked: 0,
    missed: 0,
    puzzleSeed: Math.floor(draw(rng) * 4294967296) >>> 0,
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
  const cost = bossRecipeOf(fight.league);
  if (setsInStock(d.stock, cost) < 1) return state;
  takeRecipe(d, cost, 1);
  fight.strikeLandsAt = now + STRIKE_FLIGHT_MS;
  fight.strikes += 1;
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
  d.incidents.blitzUntil = Math.max(d.incidents.blitzUntil, now) + BLITZ_MS;
  d.stats.goldenKnights += 1;
  return d;
}

function brilliancyOpen(state: FactoryState, now: number): FactoryState {
  const a = state.incidents.active;
  if (!a || a.kind !== "brilliancy" || a.phase !== "offered" || !(now <= a.endsAt)) return state;
  const d = cloneState(state);
  d.incidents.active = { ...a, phase: "open", startedAt: now, endsAt: now + BRILLIANCY_PUZZLE_MS };
  return d;
}

function brilliancyResult(state: FactoryState, solved: boolean, now: number): FactoryState {
  const a = state.incidents.active;
  if (!a || a.kind !== "brilliancy" || a.phase !== "open" || !(now <= a.endsAt)) return state;
  const d = cloneState(state);
  d.incidents.active = null;
  if (solved) {
    scoreMates(d, brilliancyMates(d));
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
    case "buyUpgrade": {
      if (!isUpgradeId(action.id) || !canBuyUpgrade(state, action.id)) return state;
      const next = nextUpgrade(state, action.id)!;
      const d = cloneState(state);
      d.gold -= next.cost;
      d.upgrades[action.id] += 1;
      return d;
    }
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
  if (action.type === "reset" || action.type === "dismissToast" || action.type === "ceremonyDone" || action.type === "dismissOffline")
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
    const def = achievementById(a.id)!;
    pushToast(d, { kind: "achievement", refId: a.id, text: `Achievement: ${def.name}`, detail: def.description });
  }
  return d;
}

/** The reducer: `reduce(state, action)` → next state (the same object when nothing changed). */
export function reduce(state: FactoryState, action: FactoryAction): FactoryState {
  const next = apply(state, action);
  if (next === state) return state;
  return finalize(state, next, action);
}

