// The pure reducer of version 4, the Board. Never mutates its input: every valid action works on a
// fresh copy; invalid actions return the same state object.
import { achievementById, pendingAchievements } from "./achievements";
import {
  HALL_OF_FAME,
  INCIDENT_GAP_MS,
  INCOME_TAU_MS,
  LEAGUES,
  MAX_TICK_MS,
  MAX_VALUE,
  MILESTONES,
  OFFLINE_REPORT_MIN_MS,
  SEASON_BONUS,
  TUTORIAL_STEPS,
} from "./constants";
import {
  advance,
  callOffFight,
  creditByRate,
  handHit,
  openBrilliancy,
  parryHit,
  pushToast,
  scheduleGhost,
  shiftTimers,
  solveBrilliancy,
  startFight,
  startGame,
  syncArmy,
} from "./engine";
import { isHintId, pendingTips, tipToast } from "./hints";
import { drawInt, seedFrom, type RngCursor } from "./rng";
import { armyDpsOf, atGate, coachCountOf, offlineCapMsOf, offlineEfficiencyOf, seasonMultiplier } from "./rules";
import { cloneState, createInitialState } from "./state";
import { TREE, isNodeId, nodeById, type NodeId } from "./tree";
import { buyNodeLevel, canBuyNode, effectTotal, goldLevelsOwned, levelOf } from "./treeRules";
import type { FactoryAction, FactoryState, OfflineReport, SetSettingAction } from "./types";

// ----- time --------------------------------------------------------------------------------

/**
 * Advances a draft to `now` (live play): the board's events, the measured income, the time played.
 * A gap over MAX_TICK_MS is not played: the board's timers move on with the clock.
 */
function liveTo(d: FactoryState, now: number): void {
  if (!Number.isFinite(now) || now <= d.lastSeen) return;
  const gap = now - d.lastSeen;
  if (gap > MAX_TICK_MS) {
    shiftTimers(d, gap - MAX_TICK_MS);
    d.lastSeen = now - MAX_TICK_MS;
  }
  const dt = now - d.lastSeen;
  advance(d, now);
  d.stats.timePlayedMs += dt;
  const earned = d.stats.goldEarned - d.income.mark;
  const alpha = 1 - Math.exp(-dt / INCOME_TAU_MS);
  d.income = { rate: Math.max(0, d.income.rate + ((earned * 1000) / dt - d.income.rate) * alpha), mark: d.stats.goldEarned };
  d.lastSeen = now;
}

function tick(state: FactoryState, now: number): FactoryState {
  if (!Number.isFinite(now)) return state;
  if (now < state.lastSeen) {
    // The clock went backwards (system time changed): re-anchor without crediting anything.
    const d = cloneState(state);
    shiftTimers(d, now - state.lastSeen);
    d.lastSeen = now;
    return d;
  }
  if (now === state.lastSeen) return state;
  const d = cloneState(state);
  liveTo(d, now);
  return d;
}

/** The clock an action happens at: `now`, never before the last tick. */
function clockOf(state: FactoryState, now: number): number {
  return Number.isFinite(now) ? Math.max(now, state.lastSeen) : state.lastSeen;
}

/**
 * Ends what was running when the game closed: a boss fight is called off without a verdict (no
 * loss, no cooldown; a toast says so), an incident on screen is gone, Blitz ends. Returns the
 * boss's name of a fight that was called off.
 */
function endTransients(d: FactoryState, at: number): string | null {
  const name = callOffFight(d, at);
  if (name) {
    pushToast(d, {
      kind: "boss",
      refId: LEAGUES[Math.min(d.league, LEAGUES.length - 1)].boss,
      text: "Boss fight called off",
      detail: `The game closed during the fight against ${name}. It does not count as lost.`,
    });
  }
  d.incidents.active = null;
  d.incidents.blitzUntil = 0;
  return name;
}

function offline(state: FactoryState, now: number): FactoryState {
  if (!Number.isFinite(now)) return state;
  if (now <= state.lastSeen) {
    // No time to replay, but a fight or an incident from before the load still ends here.
    if (!state.boss.fight && !state.incidents.active && state.incidents.blitzUntil <= 0) return state;
    const d = cloneState(state);
    endTransients(d, state.lastSeen);
    return d;
  }
  const d = cloneState(state);
  const elapsed = now - state.lastSeen;
  const capMs = offlineCapMsOf();
  const efficiency = offlineEfficiencyOf(d);
  const credited = Math.min(elapsed, capMs) * efficiency;
  const calledOff = endTransients(d, state.lastSeen);
  // Tempo does not exist offline: the meter is empty when the player comes back.
  d.tempo = { value: 0, lastHandAt: d.tempo.lastHandAt };
  const armyDps = armyDpsOf(d);
  const coaches = coachCountOf(d);
  const credit = creditByRate(d, credited);
  // The board's timers move with the clock: the position on screen goes on where it was.
  shiftTimers(d, elapsed);
  d.boss.cooldownUntil = 0;
  if (d.incidents.nextAt > 0) {
    const rng: RngCursor = { seed: d.rng };
    d.incidents.nextAt = now + drawInt(rng, INCIDENT_GAP_MS[0] / 2, INCIDENT_GAP_MS[1]);
    d.rng = rng.seed;
  }
  d.income = { rate: d.income.rate, mark: d.stats.goldEarned };
  d.lastSeen = now;
  if (elapsed >= OFFLINE_REPORT_MIN_MS) {
    const report: OfflineReport = {
      elapsedMs: elapsed,
      creditedMs: credited,
      efficiency,
      capped: elapsed > capMs,
      mates: d.mates - state.mates,
      gold: d.stats.goldEarned - state.stats.goldEarned,
      games: credit.games,
      stoppedAtGate: atGate(d),
      armyDps,
      coaches,
      fightCalledOff: calledOff,
    };
    d.offline = report;
  }
  return d;
}

// ----- the hand and the fight --------------------------------------------------------------

function hit(state: FactoryState, square: number, now: number): FactoryState {
  if (!Number.isInteger(square) || square < 0 || square > 63) return state;
  const d = cloneState(state);
  const at = clockOf(state, now);
  liveTo(d, at);
  if (!handHit(d, square, at)) return d.lastSeen === state.lastSeen ? state : d;
  return d;
}

function parry(state: FactoryState, now: number): FactoryState {
  if (!state.boss.fight?.check) return state;
  const d = cloneState(state);
  const at = clockOf(state, now);
  liveTo(d, at);
  if (!parryHit(d, at)) return d.lastSeen === state.lastSeen ? state : d;
  return d;
}

/** Whether a boss fight may start now (at the gate, no fight, cooldown over). */
export function canStartBoss(state: FactoryState, now: number = state.lastSeen): boolean {
  return state.league < HALL_OF_FAME && atGate(state) && !state.boss.fight && now >= state.boss.cooldownUntil;
}

function challengeBoss(state: FactoryState, now: number): FactoryState {
  const at = clockOf(state, now);
  if (!canStartBoss(state, at)) return state;
  const d = cloneState(state);
  liveTo(d, at);
  if (!canStartBoss(d, at)) return d;
  startFight(d, at);
  return d;
}

function brilliancyOpen(state: FactoryState, now: number): FactoryState {
  const a = state.incidents.active;
  if (!a || a.kind !== "brilliancy" || a.phase !== "offered") return state;
  const d = cloneState(state);
  const at = clockOf(state, now);
  liveTo(d, at);
  return openBrilliancy(d, at) ? d : d.lastSeen === state.lastSeen ? state : d;
}

function brilliancyResult(state: FactoryState, solved: boolean, now: number): FactoryState {
  const a = state.incidents.active;
  if (!a || a.kind !== "brilliancy" || a.phase !== "open") return state;
  const d = cloneState(state);
  const at = clockOf(state, now);
  // The puzzle's own clock decides; the board is not advanced past it here.
  if (!solveBrilliancy(d, solved, at)) return state;
  return d;
}

// ----- the tree and seasons ------------------------------------------------------------------

function buyNode(state: FactoryState, id: NodeId, amount: 1 | "max"): FactoryState {
  if (!isNodeId(id) || !canBuyNode(state, id)) return state;
  const d = cloneState(state);
  const most = amount === "max" ? 100 : 1;
  for (let n = 0; n < most && canBuyNode(d, id); n++) buyNodeLevel(d, id);
  // A recruit level puts a new piece on the board at once; the Ghost Hand starts at once too.
  syncArmy(d, d.lastSeen);
  if (d.game.phase === "play" && d.game.ghostAt <= 0) scheduleGhost(d, d.lastSeen);
  // The coach's "New: the Opening Tree" hint has done its job once a gold node is bought.
  if (!d.hints.includes("tree") && nodeById(id).levels[0]?.currency === "gold") d.hints = [...d.hints, "tree"];
  return d;
}

/** Whether "Start season N" works now: the Hall of Fame, no fight. */
export function canStartSeason(state: FactoryState): boolean {
  return state.league >= HALL_OF_FAME && !state.boss.fight;
}

/**
 * A new season (SPEC §14.5): gold, the army, the coaches, the counter, the league and every gold
 * node start over; Trophies, Mastery nodes, achievements, statistics, settings and the season
 * records stay. Royal Treasury pays its gold at the start.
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
    stats: { ...state.stats },
    tutorial: { ...state.tutorial },
    introDone: true,
    hints: state.hints.slice(),
    season: { number: state.season.number + 1, startedAtMs: state.stats.timePlayedMs, records: state.season.records.slice() },
    toasts: state.toasts.slice(),
    nextToastId: state.nextToastId,
    nextCeremonyId: state.nextCeremonyId,
    nextFlashId: state.nextFlashId,
    income: { rate: 0, mark: state.stats.goldEarned },
  };
  d.gold = Math.max(0, effectTotal(d, "startGold"));
  // The Mastery nodes may change the first position (Gambit, golden pieces): deal it again.
  startGame(d, now);
  d.game.gameNo = 1;
  syncArmy(d, now);
  const mult = seasonMultiplier(d);
  pushToast(d, {
    kind: "unlock",
    refId: "season",
    text: `Season ${d.season.number} begins`,
    detail: `Back to the park bench. All gold ×${Math.round(mult * 100) / 100} this season.`,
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
    case "hit":
      return hit(state, action.square, action.now);
    case "parry":
      return parry(state, action.now);
    case "challengeBoss":
      return challengeBoss(state, action.now);
    case "buyNode":
      return buyNode(state, action.id, action.amount === "max" ? "max" : 1);
    case "brilliancyOpen":
      return brilliancyOpen(state, action.now);
    case "brilliancyResult":
      return brilliancyResult(state, action.solved === true, action.now);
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
function tutorialStepDone(prev: FactoryState, next: FactoryState): boolean {
  switch (TUTORIAL_STEPS[next.tutorial.step]) {
    case "hit":
      return next.stats.handCaptures > prev.stats.handCaptures || next.mates > prev.mates;
    case "mate":
      return next.mates > prev.mates || next.stats.games > prev.stats.games;
    case "buy":
      return goldLevelsOwned(next) > goldLevelsOwned(prev);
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
    action.type === "hintSeen" ||
    action.type === "setSetting"
  )
    return next;
  // `next` is always a fresh object here; copy the parts this function writes to when shared.
  const d = next.achievements === prev.achievements ? cloneState(next) : next;
  for (const m of MILESTONES) {
    if (prev.mates < m && d.mates >= m) d.ceremonies.push({ id: d.nextCeremonyId++, kind: "milestone", value: m });
  }
  if (!d.tutorial.skipped && d.tutorial.step < DONE_STEP && tutorialStepDone(prev, d)) d.tutorial.step += 1;
  // A checkmate by the first hit (or a replayed tutorial) also completes the next step.
  if (!d.tutorial.skipped && TUTORIAL_STEPS[d.tutorial.step] === "mate" && tutorialStepDone(prev, d)) d.tutorial.step += 1;
  for (const a of pendingAchievements(d)) {
    d.achievements.push(a.id);
    // One Trophy per achievement (SPEC §14.4).
    d.trophies = Math.min(MAX_VALUE, d.trophies + 1);
    const def = achievementById(a.id)!;
    pushToast(d, { kind: "achievement", refId: a.id, text: `Achievement: ${def.name}`, detail: def.description });
  }
  // One-time tips: the first Trophy, Tempo, a Brilliant hit, the Ghost Hand, hold-to-hit.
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
