// The board engine of version 4 (SPEC §15.3–15.7), working on a draft (a fresh copy made by the
// reducer; the caller's state is never touched).
//
// Time. `advance(d, now)` moves the game clock from `d.lastSeen` to `now` by stepping the board's
// events in time order: white pieces acting (each on its own timer), Ghost Hand hits, the rematch
// ending, the boss fight's CHECK!s, ring deadlines and flag, the incidents' hops, ends and spawns.
// Between two events the continuous parts run (sponsor money, coach boards, Professor Zugzwang's
// regeneration). A hard cap on the events per call keeps any tick bounded; time beyond it is
// credited by the rate estimate (`creditByRate`). Hand hits are actions (`handHit`), applied at
// the clock after advancing to them.
import {
  ARMY_BOSS_POWER,
  BLUNDER_INCOME_S,
  BLUNDER_MS,
  BOSS_COOLDOWN_MS,
  BOSS_MOMENT_MS,
  BOSS_NAME,
  BOSS_RESULT_MS,
  BOSSES,
  BRILLIANCY_MATES,
  BRILLIANCY_OFFER_MS,
  BRILLIANCY_PUZZLE_MS,
  BRILLIANCY_RATE_S,
  CHECK_WINDOW,
  FINAL_LEAGUE,
  GOLDEN_KNIGHT_HOP_MS,
  GOLDEN_KNIGHT_MS,
  HALL_OF_FAME,
  HOME_SQUARES,
  IMMORTAL_POWER,
  INCIDENT_AFTER_FIGHT_MS,
  INCIDENT_GAP_MS,
  INCIDENT_LEAGUE,
  INCIDENT_WEIGHTS,
  LEAGUES,
  MAX_FLASHES,
  MAX_TICK_EVENTS,
  MAX_TOASTS,
  MAX_VALUE,
  PIECES,
  PIECE_VALUE,
  SEASON_TROPHIES,
  SWEEP_WINDOW_MS,
  TEMPO_GAIN,
  type TempoAction,
} from "./constants";
import {
  attackedBlack,
  behindOnFile,
  bossPosition,
  bossWave,
  fileOf,
  isSquare,
  knightSquares,
  LAST_RANK,
  leagueArmy,
  occupancy,
  positionFor,
  quietMoves,
  rankOf,
  reachSquares,
  type Occupancy,
  type PlacedPiece,
} from "./board";
import { draw, drawInt, type RngCursor } from "./rng";
import {
  approachMsOf,
  armyCountOf,
  armyDpsOf,
  armyPowerOf,
  blitzGoldAt,
  blitzMsOf,
  blitzSpeedAt,
  bossDamageOf,
  bossWearOf,
  brilliantChanceOf,
  brilliantPowerOf,
  captureGoldOf,
  castlesOf,
  chainOf,
  checkMsOf,
  clockMsOf,
  coachCountOf,
  coachWinRateOf,
  discoveredOf,
  exposeAtOf,
  forkOf,
  gambitOf,
  gateRoom,
  ghostRateOf,
  goldenChanceOf,
  goldenValueOf,
  handPowerOf,
  hpScaleOf,
  immortalChanceOf,
  incidentGapFactor,
  leagueDef,
  leagueProgress,
  luckExpectation,
  missBurnMsOf,
  moveMsOf,
  positionGoldOf,
  positionHpOf,
  prizeOf,
  promotionOn,
  quietMsOf,
  reachOf,
  reachRadiusOf,
  rematchMsOf,
  simulOf,
  skewerOf,
  sponsorRateOf,
  tableLeague,
  tempoGoldMult,
  tempoValueAt,
  zwischenzugOf,
} from "./rules";
import type { Actor, BlackPiece, BossFight, BossMoment, FactoryState, Flash, Incident, PieceId, Toast, WhitePiece } from "./types";

export function cap(v: number): number {
  return Math.min(v, MAX_VALUE);
}

// ----- toasts and flashes ------------------------------------------------------------------

export function pushToast(d: FactoryState, toast: Omit<Toast, "id">): void {
  d.toasts.push({ ...toast, id: d.nextToastId });
  d.nextToastId += 1;
  if (d.toasts.length > MAX_TOASTS) d.toasts.splice(0, d.toasts.length - MAX_TOASTS);
}

type FlashInput = Flash extends infer F ? (F extends Flash ? Omit<F, "id"> : never) : never;

/** Queues a one-shot screen event (the list keeps the newest MAX_FLASHES). */
export function pushFlash(d: FactoryState, flash: FlashInput): void {
  d.flashes.push({ ...flash, id: d.nextFlashId } as Flash);
  d.nextFlashId += 1;
  if (d.flashes.length > MAX_FLASHES) d.flashes.splice(0, d.flashes.length - MAX_FLASHES);
}

export function bossName(league: number): string {
  return BOSS_NAME[leagueDef(league).boss];
}

// ----- money and Tempo ---------------------------------------------------------------------

export function addGold(d: FactoryState, gold: number): void {
  if (!(gold > 0)) return;
  d.gold = cap(d.gold + gold);
  d.stats.goldEarned = cap(d.stats.goldEarned + gold);
}

/** A hand action at `now` feeds the Tempo meter. */
export function feedTempo(d: FactoryState, action: TempoAction, now: number): void {
  if (!Number.isFinite(now)) return;
  const before = tempoValueAt(d, now);
  const value = Math.min(1, before + TEMPO_GAIN[action]);
  if (value >= 1 && before < 1) d.stats.tempoFull += 1;
  d.tempo = { value, lastHandAt: Math.max(now, d.tempo.lastHandAt) };
}

/** Gold × Tempo × Blitz at `at` (everything paid on the big board). */
function boardGoldMult(d: FactoryState, at: number): number {
  return tempoGoldMult(d, tempoValueAt(d, at)) * blitzGoldAt(d, at);
}

// ----- the army ----------------------------------------------------------------------------

/** The kind a white piece plays as (a promoted pawn plays as a queen). */
export function playsAs(w: WhitePiece): PieceId {
  return w.promoted ? "queen" : w.kind;
}

function homeFree(d: FactoryState, w: WhitePiece): number {
  const taken = new Set<number>();
  for (const o of d.army) if (o.id !== w.id) taken.add(o.square);
  for (const b of d.game.black) taken.add(b.square);
  if (!taken.has(w.home)) return w.home;
  for (let s = 0; s < 16; s++) if (!taken.has(s)) return s;
  return w.square;
}

/** First action of each piece of a new game: staggered over its move time. */
function staggeredStart(d: FactoryState, w: WhitePiece, i: number, at: number): number {
  const frac = (i * 0.618_034) % 1;
  return at + (moveMsOf(d, w.kind) * (0.15 + 0.35 * frac)) / blitzSpeedAt(d, at);
}

/** Every white piece back on its home square (a new game). */
export function armyHome(d: FactoryState, at: number): void {
  d.army.forEach((w, i) => {
    w.square = w.home;
    w.promoted = false;
    w.nextMoveAt = staggeredStart(d, w, i, at);
  });
}

/**
 * Makes the army match the recruit nodes: one piece per level, on the home squares in recruiting
 * order (a newcomer lands on its home square, or the nearest free square on ranks 1 and 2).
 */
export function syncArmy(d: FactoryState, at: number): void {
  const keep: WhitePiece[] = [];
  for (const kind of PIECES) {
    const want = armyCountOf(d, kind);
    const mine = d.army.filter((w) => w.kind === kind);
    for (let i = 0; i < Math.min(want, mine.length); i++) keep.push(mine[i]);
    for (let i = mine.length; i < want; i++) {
      const home = HOME_SQUARES[kind][i];
      const w: WhitePiece = { id: d.nextPieceId++, kind, square: home, home, nextMoveAt: at, promoted: false };
      keep.push(w);
      w.square = homeFree({ ...d, army: keep }, w);
      w.nextMoveAt = staggeredStart(d, w, keep.length, at);
    }
  }
  d.army = keep;
}

// ----- positions and games -----------------------------------------------------------------

/** The black pieces of a new game; with chance `golden` one of them (never the king) is golden. */
function makeBlack(d: FactoryState, placed: readonly PlacedPiece[], hpPerValue: number, rng: RngCursor, golden: number): BlackPiece[] {
  const others = placed.filter((p) => p.kind !== "king");
  const pick = golden > 0 && others.length > 0 && draw(rng) < golden ? others[Math.floor(draw(rng) * others.length)] : null;
  return placed.map((p) => {
    const maxHp = PIECE_VALUE[p.kind] * hpPerValue;
    return { id: d.nextPieceId++, kind: p.kind, square: p.square, hp: maxHp, maxHp, golden: p === pick };
  });
}

/** A new normal game at `at`: the next position of the league, the army back home. */
export function startGame(d: FactoryState, at: number): void {
  const rng: RngCursor = { seed: d.rng };
  const progress = leagueProgress(d);
  const placed = positionFor(d.league, progress, rng);
  const black = makeBlack(d, placed, hpScaleOf(d.league, progress) * (1 - gambitOf(d)), rng, goldenChanceOf(d));
  d.rng = rng.seed;
  d.game = { gameNo: d.game ? d.game.gameNo + 1 : 1, phase: "play", startedAt: at, black, rematchAt: 0, rematchMs: 0, endedAt: 0, ghostAt: 0 };
  d.boss.result = null;
  armyHome(d, at);
  scheduleGhost(d, at);
  pushFlash(d, { kind: "newGame", gameNo: d.game.gameNo, boss: false });
}

/** The next Ghost Hand hit (none without the node). */
export function scheduleGhost(d: FactoryState, at: number): void {
  const rate = ghostRateOf(d);
  d.game.ghostAt = rate > 0 ? at + 1000 / rate : 0;
}

/** Whether a black piece is the guarded king (a guarded king takes no damage). */
function guardedKing(d: FactoryState, p: BlackPiece): boolean {
  if (p.kind !== "king") return false;
  if (d.boss.fight && d.boss.fight.wavesLeft > 0) return true;
  return d.game.black.length - 1 > exposeAtOf(d);
}

export function isGuarded(d: FactoryState, p: BlackPiece): boolean {
  return guardedKing(d, p);
}

function pieceOn(d: FactoryState, square: number): BlackPiece | null {
  for (const b of d.game.black) if (b.square === square) return b;
  return null;
}

function pieceById(d: FactoryState, id: number): BlackPiece | null {
  for (const b of d.game.black) if (b.id === id) return b;
  return null;
}

/** The game is being played (not between games, not showing a fight's result). */
function playing(d: FactoryState): boolean {
  return d.game.phase === "play";
}

/**
 * Deals `damage` to a black piece (nothing to a guarded king). Takes it at 0 guard points: pays,
 * removes it, and mates when it is the king. Returns whether it was captured.
 */
function damagePiece(d: FactoryState, p: BlackPiece, damage: number, actor: Actor, at: number, brilliant: boolean): boolean {
  if (!(damage > 0) || !playing(d) || guardedKing(d, p)) return false;
  const dealt = Math.min(p.hp, damage);
  if (actor === "hand") d.stats.handDamage = cap(d.stats.handDamage + dealt);
  else if (actor === "army") d.stats.armyDamage = cap(d.stats.armyDamage + dealt);
  else d.stats.ghostDamage = cap(d.stats.ghostDamage + dealt);
  p.hp -= damage;
  if (p.hp > 1e-9 * p.maxHp) return false;
  capture(d, p, actor, at, brilliant);
  return true;
}

function capture(d: FactoryState, p: BlackPiece, actor: Actor, at: number, brilliant: boolean): void {
  d.game.black = d.game.black.filter((b) => b.id !== p.id);
  const gold = captureGoldOf(d, p.kind) * (p.golden ? goldenValueOf(d) : 1) * (brilliant ? brilliantPowerOf(d) : 1) * boardGoldMult(d, at);
  addGold(d, gold);
  pushFlash(d, { kind: "capture", square: p.square, piece: p.kind, gold, golden: p.golden, brilliant, by: actor });
  if (actor === "hand") {
    d.stats.handCaptures += 1;
    feedTempo(d, "capture", at);
    d.recentCaptures = [...d.recentCaptures.filter((t) => t > at - SWEEP_WINDOW_MS), at];
    d.stats.bestSweep = Math.max(d.stats.bestSweep, d.recentCaptures.length);
  } else if (actor === "army") {
    d.stats.armyCaptures += 1;
  }
  const fight = d.boss.fight;
  if (fight?.check && fight.check.pieceId === p.id) parried(d, fight, p, false, at);
  if (p.kind === "king") {
    checkmate(d, actor, at);
    return;
  }
  if (fight) {
    if (fight.wavesLeft > 0 && d.game.black.every((b) => b.kind === "king")) spawnWave(d, fight, at);
    else if (fight.moment !== "nearly" && !d.game.black.some((b) => guardedKing(d, b)) && d.game.black.length > 0) setMoment(d, fight, "nearly", at);
    else if (actor === "hand" && at - fight.momentAt >= BOSS_MOMENT_MS) setMoment(d, fight, "hit", at);
  }
}

/** The king fell: a checkmate (a normal game) or the boss beaten. */
function checkmate(d: FactoryState, actor: Actor, at: number): void {
  if (d.boss.fight) {
    winFight(d, actor, at);
    return;
  }
  const rng: RngCursor = { seed: d.rng };
  const chance = immortalChanceOf(d);
  const immortal = chance > 0 && draw(rng) < chance;
  d.rng = rng.seed;
  const times = simulOf(d) * (immortal ? IMMORTAL_POWER : 1);
  const mates = Math.min(times, gateRoom(d));
  d.mates = cap(d.mates + mates);
  const gold = prizeOf(d) * times * boardGoldMult(d, at);
  addGold(d, gold);
  d.stats.games += 1;
  if (immortal) d.stats.immortals += 1;
  pushFlash(d, { kind: "checkmate", mates, gold, immortal, by: actor, boss: false });
  endGame(d, at, rematchMsOf(d));
}

function endGame(d: FactoryState, at: number, pauseMs: number): void {
  d.game.phase = "won";
  d.game.endedAt = at;
  d.game.rematchMs = pauseMs;
  d.game.rematchAt = at + pauseMs;
  d.game.ghostAt = 0;
}

// ----- the army's actions (SPEC §15.4) -------------------------------------------------------

function strikeable(d: FactoryState, occ: Occupancy, squares: number[]): BlackPiece[] {
  const out: BlackPiece[] = [];
  for (const s of squares) {
    if (occ[s] >= 0) continue;
    const p = pieceOn(d, s);
    if (p && !guardedKing(d, p)) out.push(p);
  }
  return out;
}

/** Target order: a piece this strike captures (the king first), then the exposed king, then the most valuable. */
function chooseTarget(targets: BlackPiece[], power: number): BlackPiece {
  const byValue = (a: BlackPiece, b: BlackPiece) => PIECE_VALUE[b.kind] - PIECE_VALUE[a.kind] || a.hp - b.hp || a.square - b.square;
  const captures = targets.filter((p) => p.hp <= power * (1 + 1e-9));
  if (captures.length > 0) {
    const king = captures.find((p) => p.kind === "king");
    return king ?? captures.slice().sort(byValue)[0];
  }
  const king = targets.find((p) => p.kind === "king");
  return king ?? targets.slice().sort(byValue)[0];
}

function armyAct(d: FactoryState, w: WhitePiece, at: number): void {
  const kind = playsAs(w);
  const blitz = blitzSpeedAt(d, at);
  // A strike (or a wait) takes the whole move time; a quiet move only a share of it.
  w.nextMoveAt = at + moveMsOf(d, kind) / blitz;
  if (!playing(d)) return;
  const occ = occupancy(d.game.black, d.army);
  const targets = strikeable(d, occ, attackedBlack(kind, w.square, occ));
  if (targets.length > 0) {
    const power = armyPowerOf(d, kind) * (d.boss.fight ? bossDamageOf(d) * ARMY_BOSS_POWER : 1);
    const target = chooseTarget(targets, power);
    const from = w.square;
    const to = target.square;
    const captured = damagePiece(d, target, power, "army", at, false);
    if (captured) w.square = to;
    pushFlash(d, { kind: "strike", whiteId: w.id, from, to, damage: power, captured });
    if (captured) arrive(d, w, at);
    return;
  }
  const moves = quietMoves(kind, w.square, occ);
  if (moves.length > 0) {
    const from = w.square;
    occ[from] = 0;
    const attacking = moves.filter((s) => {
      occ[s] = 1;
      const hits = strikeable(d, occ, attackedBlack(kind, s, occ)).length;
      occ[s] = 0;
      return hits > 0;
    });
    const rng: RngCursor = { seed: d.rng };
    let to: number;
    if (attacking.length > 0) to = attacking[Math.floor(draw(rng) * attacking.length)];
    else if (kind === "pawn") to = moves[moves.length - 1]; // the double step from the home rank
    else to = moves[Math.floor(draw(rng) * moves.length)];
    d.rng = rng.seed;
    w.square = to;
    w.nextMoveAt = at + quietMsOf(d, kind) / blitz;
    pushFlash(d, { kind: "move", whiteId: w.id, from, to, promoted: false });
    arrive(d, w, at);
    return;
  }
  if (w.kind === "pawn" && !w.promoted && (rankOf(w.square) === LAST_RANK || occ[w.square + 8] < 0)) {
    // A pawn on the last rank, or stuck behind a black piece, goes back to the second rank, on a
    // file next to a piece it can still take (else to its home square).
    const from = w.square;
    w.square = pawnReturn(d, w);
    if (w.square !== from) pushFlash(d, { kind: "move", whiteId: w.id, from, to: w.square, promoted: false });
  }
}

/**
 * Where a stuck pawn goes back to: a free second-rank square from which it can march up to a black
 * piece on a neighbouring file (no black piece in the way), or else its home square.
 */
function pawnReturn(d: FactoryState, w: WhitePiece): number {
  const taken = new Set<number>();
  const blackOn = new Set<number>();
  for (const o of d.army) if (o.id !== w.id) taken.add(o.square);
  for (const b of d.game.black) {
    taken.add(b.square);
    blackOn.add(b.square);
  }
  const open = (file: number, toRank: number): boolean => {
    for (let r = 2; r < toRank; r++) if (blackOn.has(r * 8 + file)) return false;
    return true;
  };
  const prey = (s: number): boolean =>
    d.game.black.some(
      (b) => !guardedKing(d, b) && Math.abs(fileOf(b.square) - fileOf(s)) === 1 && rankOf(b.square) > 1 && open(fileOf(s), rankOf(b.square)),
    );
  const order = [w.home, 8, 9, 10, 11, 12, 13, 14, 15];
  for (const s of order) if (rankOf(s) === 1 && !taken.has(s) && prey(s)) return s;
  return homeFree(d, w);
}

/** A pawn that reached the last rank promotes (the Promotion node) and plays as a queen. */
function arrive(d: FactoryState, w: WhitePiece, at: number): void {
  void at;
  if (w.kind !== "pawn" || w.promoted || rankOf(w.square) !== LAST_RANK || !promotionOn(d)) return;
  w.promoted = true;
  pushFlash(d, { kind: "move", whiteId: w.id, from: w.square, to: w.square, promoted: true });
}

// ----- the hand ----------------------------------------------------------------------------

/** One hit of the Ghost Hand on a seeded black piece (no tricks, no luck, no Tempo). */
function ghostAct(d: FactoryState, at: number): void {
  const rate = ghostRateOf(d);
  d.game.ghostAt = rate > 0 ? at + 1000 / rate : 0;
  if (!playing(d)) return;
  const targets = d.game.black.filter((b) => !guardedKing(d, b));
  if (targets.length === 0) return;
  const rng: RngCursor = { seed: d.rng };
  const target = targets[Math.floor(draw(rng) * targets.length)];
  d.rng = rng.seed;
  const damage = handPowerOf(d) * (d.boss.fight ? bossDamageOf(d) : 1);
  pushFlash(d, { kind: "hit", square: target.square, damage, brilliant: false, blocked: false, by: "ghost", trick: null, twice: false });
  damagePiece(d, target, damage, "ghost", at, false);
}

/**
 * A hand hit on `square` at `at` (the clock is already there). Catches an incident on the square;
 * otherwise damages the black piece there (a guarded king only shows the shield), rolls Brilliant
 * and Zwischenzug, parries a CHECK! on the checking piece, and carries the tricks of the tree:
 * Discovered Attack (after a capture), Fork, Skewer and Long Reach. Returns whether anything
 * happened.
 */
export function handHit(d: FactoryState, square: number, at: number): boolean {
  if (!isSquare(square)) return false;
  if (incidentHit(d, square, at)) return true;
  if (!playing(d)) return false;
  const piece = pieceOn(d, square);
  if (!piece) return false;
  if (guardedKing(d, piece)) {
    pushFlash(d, { kind: "hit", square, damage: 0, brilliant: false, blocked: true, by: "hand", trick: null, twice: false });
    return true;
  }
  const fight = d.boss.fight;
  const isParry = !!fight?.check && fight.check.pieceId === piece.id;
  const base = handPowerOf(d) * (fight ? bossDamageOf(d) : 1);
  const rng: RngCursor = { seed: d.rng };
  const onFire = tempoValueAt(d, at) >= 1;
  const chance = brilliantChanceOf(d, onFire);
  const brilliant = isParry || (chance > 0 && draw(rng) < chance);
  const z = zwischenzugOf(d);
  const twice = z > 0 && draw(rng) < z;
  d.rng = rng.seed;
  const damage = base * (brilliant ? brilliantPowerOf(d) : 1) * (twice ? 2 : 1);
  d.stats.hits += 1;
  if (brilliant) d.stats.brilliants += 1;
  feedTempo(d, "hit", at);
  if (isParry && fight) parried(d, fight, piece, true, at);
  pushFlash(d, { kind: "hit", square, damage, brilliant, blocked: false, by: "hand", trick: null, twice });
  const captured = damagePiece(d, piece, damage, "hand", at, brilliant);
  // Tricks: each strikes with the plain hand power (no luck), and stop once the game is over.
  // Discovered Attack after a capture; with the Windmill a capture by it opens the next one.
  const share = discoveredOf(d);
  if (captured && share > 0) {
    let left = 1 + chainOf(d);
    while (left > 0 && playing(d)) {
      left -= 1;
      const others = d.game.black.filter((b) => !guardedKing(d, b));
      if (others.length === 0) break;
      const c: RngCursor = { seed: d.rng };
      const target = others[Math.floor(draw(c) * others.length)];
      d.rng = c.seed;
      if (!trickHit(d, target, base * share, "discovered", at)) break;
    }
  }
  const forks = forkOf(d);
  if (forks > 0 && playing(d)) {
    const occ = occupancy(d.game.black, d.army);
    const targets = strikeable(d, occ, knightSquares(square)).sort(
      (a, b) => PIECE_VALUE[b.kind] - PIECE_VALUE[a.kind] || a.square - b.square,
    );
    for (const t of targets.slice(0, forks)) {
      if (!playing(d)) break;
      trickHit(d, t, base, "fork", at);
    }
  }
  const skewer = skewerOf(d);
  if (skewer > 0 && playing(d)) {
    const behind = pieceOn(d, behindOnFile(square, occupancy(d.game.black, [])));
    if (behind && !guardedKing(d, behind)) trickHit(d, behind, base * skewer, "skewer", at);
  }
  const reach = reachOf(d);
  if (reach > 0 && playing(d)) {
    for (const s of reachSquares(square, reachRadiusOf(d))) {
      if (!playing(d)) break;
      const p = pieceOn(d, s);
      if (p && !guardedKing(d, p)) trickHit(d, p, base * reach, "reach", at);
    }
  }
  return true;
}

/** A trick's hit on another piece; returns whether it captured. */
function trickHit(d: FactoryState, p: BlackPiece, damage: number, trick: "fork" | "skewer" | "reach" | "discovered", at: number): boolean {
  pushFlash(d, { kind: "hit", square: p.square, damage, brilliant: false, blocked: false, by: "hand", trick, twice: false });
  return damagePiece(d, p, damage, "hand", at, false);
}

/** The keyboard parry: a hand hit on the piece that gives CHECK!. */
export function parryHit(d: FactoryState, at: number): boolean {
  const check = d.boss.fight?.check;
  if (!check) return false;
  const p = pieceById(d, check.pieceId);
  return p ? handHit(d, p.square, at) : false;
}

// ----- boss fights (SPEC §15.6) --------------------------------------------------------------

function setMoment(d: FactoryState, fight: BossFight, moment: BossMoment, at: number): void {
  fight.moment = moment;
  fight.momentAt = at;
  fight.momentN += 1;
}

function parried(d: FactoryState, fight: BossFight, p: BlackPiece, byHand: boolean, at: number): void {
  fight.check = null;
  fight.parried += 1;
  d.stats.checksBlocked += 1;
  pushFlash(d, { kind: "parried", pieceId: p.id, square: p.square, byHand });
  if (byHand) feedTempo(d, "parry", at);
  setMoment(d, fight, "blocked", at);
}

/** Starts the fight against the boss of the current league at `at` (the caller checked it may). */
export function startFight(d: FactoryState, at: number): void {
  const league = d.league;
  const def = BOSSES[tableLeague(league)];
  const totalMs = clockMsOf(d, league);
  const checkMs = checkMsOf(d);
  const rng: RngCursor = { seed: d.rng };
  const count = drawInt(rng, def.checks[0], def.checks[1]);
  const from = totalMs * CHECK_WINDOW[0];
  const span = (totalMs * (CHECK_WINDOW[1] - CHECK_WINDOW[0])) / count;
  const checks: number[] = [];
  for (let i = 0; i < count; i++) {
    const room = Math.max(0, span - checkMs - 500);
    checks.push(Math.round(at + from + i * span + draw(rng) * room));
  }
  d.rng = rng.seed;
  d.boss.fight = {
    league,
    startedAt: at,
    totalMs,
    endsAt: at + totalMs,
    checks,
    checksTotal: count,
    check: null,
    parried: 0,
    castled: 0,
    missed: 0,
    castles: castlesOf(d),
    checkMs,
    missBurnMs: missBurnMsOf(d),
    wavesLeft: def.wave && def.wave.length > 0 ? 1 : 0,
    regenPerS: def.regenPerS ?? 0,
    moment: "start",
    momentAt: at,
    momentN: 0,
  };
  d.boss.result = null;
  d.incidents.active = null;
  const black = makeBlack(d, bossPosition(league), hpScaleOf(league, 1) * def.factor * bossWearOf(d), rng, 0);
  d.game = { ...d.game, phase: "play", startedAt: at, black, rematchAt: 0, rematchMs: 0, endedAt: 0, ghostAt: 0 };
  armyHome(d, at);
  scheduleGhost(d, at);
  pushFlash(d, { kind: "newGame", gameNo: d.game.gameNo, boss: true });
}

function spawnWave(d: FactoryState, fight: BossFight, at: number): void {
  fight.wavesLeft -= 1;
  const occ = occupancy(d.game.black, d.army);
  const placed = bossWave(fight.league).filter((p) => occ[p.square] === 0);
  const rng: RngCursor = { seed: d.rng };
  d.game.black = [...d.game.black, ...makeBlack(d, placed, hpScaleOf(fight.league, 1) * BOSSES[tableLeague(fight.league)].factor * bossWearOf(d), rng, 0)];
  d.rng = rng.seed;
  pushFlash(d, { kind: "wave" });
  setMoment(d, fight, "start", at);
}

/** The boss king fell at `at`: league up, unlocks, ceremony; the Champion is checkmate 1,000,000. */
function winFight(d: FactoryState, actor: Actor, at: number): void {
  const fight = d.boss.fight!;
  const league = fight.league;
  const clockLeftMs = Math.max(0, fight.endsAt - at);
  d.boss.fight = null;
  d.boss.result = { league, won: true, at, clockLeftMs, totalMs: fight.totalMs };
  d.boss.losses = 0;
  d.stats.bossesWon += 1;
  if (fight.missed === 0) d.stats.flawlessWins += 1;
  if (clockLeftMs * 2 >= fight.totalMs) d.stats.fastWins += 1;
  const gold = prizeOf(d) * simulOf(d) * boardGoldMult(d, at);
  addGold(d, gold);
  const def = LEAGUES[league];
  let mates = 0;
  if (league === FINAL_LEAGUE) {
    mates = 1;
    d.mates = cap(d.mates + 1);
    d.league = HALL_OF_FAME;
    d.wonAtMs = d.stats.timePlayedMs;
    d.season = {
      ...d.season,
      records: [...d.season.records, { season: d.season.number, timeMs: Math.max(0, d.stats.timePlayedMs - d.season.startedAtMs) }],
    };
    d.trophies = cap(d.trophies + SEASON_TROPHIES);
    d.ceremonies.push({ id: d.nextCeremonyId++, kind: "million" });
  } else {
    d.league = league + 1;
    d.ceremonies.push({ id: d.nextCeremonyId++, kind: "leagueUp", league: d.league });
  }
  pushFlash(d, { kind: "checkmate", mates, gold, immortal: false, by: actor, boss: true });
  pushToast(d, { kind: "boss", refId: def.boss, text: `${BOSS_NAME[def.boss]} beaten!`, detail: `Unlocked: ${def.unlocks}` });
  endGame(d, at, BOSS_RESULT_MS);
  scheduleIncidentAfterFight(d, at);
}

/** The flag fell at `at`: "Flag fell." Nothing is lost; CHALLENGE is back after the cooldown. */
function loseFight(d: FactoryState, at: number): void {
  const fight = d.boss.fight!;
  d.boss.fight = null;
  d.boss.result = { league: fight.league, won: false, at, clockLeftMs: 0, totalMs: fight.totalMs };
  d.boss.cooldownUntil = at + BOSS_COOLDOWN_MS;
  d.boss.losses += 1;
  d.stats.bossesLost += 1;
  pushFlash(d, { kind: "flag" });
  endGame(d, at, BOSS_RESULT_MS);
  scheduleIncidentAfterFight(d, at);
}

/**
 * Ends a fight without a verdict (a save loaded mid-fight, offline time): no statistics, no
 * cooldown; a normal game starts. Returns the boss's name, or null when no fight was open.
 */
export function callOffFight(d: FactoryState, at: number): string | null {
  const fight = d.boss.fight;
  if (!fight) return null;
  d.boss.fight = null;
  d.boss.result = null;
  startGame(d, at);
  return bossName(fight.league);
}

function nextFightEvent(fight: BossFight): number {
  const deadline = fight.check ? fight.check.deadline : Infinity;
  const nextCheck = fight.checks.length > 0 ? fight.checks[0] : Infinity;
  return Math.min(deadline, nextCheck, fight.endsAt);
}

function fightEvent(d: FactoryState, fight: BossFight, at: number): void {
  if (fight.check && fight.check.deadline <= at && fight.check.deadline <= fight.endsAt) {
    const p = pieceById(d, fight.check.pieceId);
    fight.check = null;
    fight.missed += 1;
    d.stats.checksMissed += 1;
    fight.endsAt -= fight.missBurnMs;
    pushFlash(d, { kind: "missed", pieceId: p?.id ?? -1, square: p?.square ?? -1, burnedMs: fight.missBurnMs });
    setMoment(d, fight, "missed", at);
    return;
  }
  if (fight.checks.length > 0 && fight.checks[0] <= at && fight.checks[0] < fight.endsAt) {
    const t = fight.checks.shift()!;
    if (fight.check) {
      // One ring at a time: this CHECK! comes right after the open one closes.
      fight.checks.unshift(fight.check.deadline + 300);
      fight.checks.sort((a, b) => a - b);
      return;
    }
    if (fight.castles > 0) {
      fight.castles -= 1;
      fight.castled += 1;
      d.stats.checksBlocked += 1;
      pushFlash(d, { kind: "castled" });
      setMoment(d, fight, "blocked", t);
      return;
    }
    const candidates = d.game.black.filter((b) => b.kind !== "king");
    const pool = candidates.length > 0 ? candidates : d.game.black;
    if (pool.length === 0) return;
    const rng: RngCursor = { seed: d.rng };
    const p = pool[Math.floor(draw(rng) * pool.length)];
    d.rng = rng.seed;
    fight.check = { pieceId: p.id, startedAt: t, deadline: t + fight.checkMs };
    pushFlash(d, { kind: "check", pieceId: p.id, square: p.square, ms: fight.checkMs });
    setMoment(d, fight, "check", t);
    return;
  }
  if (fight.endsAt <= at) loseFight(d, fight.endsAt);
}

// ----- incidents (SPEC §15.7) ----------------------------------------------------------------

function incidentGap(d: FactoryState, rng: RngCursor): number {
  return Math.round(drawInt(rng, INCIDENT_GAP_MS[0], INCIDENT_GAP_MS[1]) * incidentGapFactor(d));
}

export function scheduleIncidentAfterFight(d: FactoryState, at: number): void {
  if (d.league < INCIDENT_LEAGUE) return;
  const rng: RngCursor = { seed: d.rng };
  if (d.incidents.nextAt <= 0) d.incidents.nextAt = at + incidentGap(d, rng);
  d.incidents.nextAt = Math.max(d.incidents.nextAt, at + INCIDENT_AFTER_FIGHT_MS);
  d.rng = rng.seed;
}

function freeSquares(d: FactoryState): number[] {
  const occ = occupancy(d.game.black, d.army);
  const out: number[] = [];
  // Ranks 3 to 6: in the middle of the action, never on a home rank.
  for (let s = 16; s < 48; s++) if (occ[s] === 0) out.push(s);
  return out;
}

function spawnIncident(d: FactoryState, at: number, rng: RngCursor): Incident | null {
  const free = freeSquares(d);
  if (free.length === 0) return null;
  const square = free[Math.floor(draw(rng) * free.length)];
  const total = INCIDENT_WEIGHTS.goldenKnight + INCIDENT_WEIGHTS.blunder + INCIDENT_WEIGHTS.brilliancy;
  let roll = draw(rng) * total;
  if ((roll -= INCIDENT_WEIGHTS.goldenKnight) < 0) {
    return { kind: "goldenKnight", square, startedAt: at, endsAt: at + GOLDEN_KNIGHT_MS, nextHopAt: at + GOLDEN_KNIGHT_HOP_MS };
  }
  if ((roll -= INCIDENT_WEIGHTS.blunder) < 0) return { kind: "blunder", square, startedAt: at, endsAt: at + BLUNDER_MS };
  const puzzleSeed = Math.floor(draw(rng) * 4294967296) >>> 0;
  return { kind: "brilliancy", square, phase: "offered", startedAt: at, endsAt: at + BRILLIANCY_OFFER_MS, puzzleSeed };
}

/** When the incidents need attention next (-Infinity: right away, to plan the first one). */
function nextIncidentEvent(d: FactoryState): number {
  const a = d.incidents.active;
  if (a) return a.kind === "goldenKnight" ? Math.min(a.endsAt, a.nextHopAt) : a.endsAt;
  if (d.boss.fight || d.league < INCIDENT_LEAGUE) return Infinity;
  return d.incidents.nextAt <= 0 ? -Infinity : d.incidents.nextAt;
}

function incidentEvent(d: FactoryState, at: number): void {
  const a = d.incidents.active;
  const rng: RngCursor = { seed: d.rng };
  if (a) {
    if (at >= a.endsAt) {
      if (a.kind === "brilliancy" && a.phase === "open") d.stats.brilliancyFailed += 1;
      d.incidents.active = null;
    } else if (a.kind === "goldenKnight" && at >= a.nextHopAt) {
      const occ = occupancy(d.game.black, d.army);
      const hops = knightSquares(a.square).filter((s) => occ[s] === 0);
      const square = hops.length > 0 ? hops[Math.floor(draw(rng) * hops.length)] : a.square;
      d.incidents.active = { ...a, square, nextHopAt: at + GOLDEN_KNIGHT_HOP_MS };
    }
    d.rng = rng.seed;
    return;
  }
  if (d.incidents.nextAt <= 0) {
    d.incidents.nextAt = at + incidentGap(d, rng);
    d.rng = rng.seed;
    return;
  }
  if (playing(d)) d.incidents.active = spawnIncident(d, at, rng);
  d.incidents.nextAt = at + incidentGap(d, rng);
  d.rng = rng.seed;
}

/** Income the jackpot is measured in: the larger of the measured average and the automation's estimate. */
export function incomeRateOf(d: FactoryState): number {
  return Math.max(d.income.rate, autoGoldRate(d));
}

function incidentHit(d: FactoryState, square: number, at: number): boolean {
  const a = d.incidents.active;
  if (!a || a.square !== square || at >= a.endsAt) return false;
  if (a.kind === "goldenKnight") {
    d.incidents.active = null;
    const blitzMs = blitzMsOf(d);
    d.incidents.blitzUntil = Math.max(d.incidents.blitzUntil, at) + blitzMs;
    d.stats.goldenKnights += 1;
    feedTempo(d, "goldenKnight", at);
    pushFlash(d, { kind: "goldenKnight", square, blitzMs });
    // The army speeds up at once.
    for (const w of d.army) w.nextMoveAt = Math.min(w.nextMoveAt, at + moveMsOf(d, playsAs(w)) / blitzSpeedAt(d, at));
    return true;
  }
  if (a.kind === "blunder") {
    d.incidents.active = null;
    const gold = BLUNDER_INCOME_S * incomeRateOf(d);
    addGold(d, gold);
    d.stats.blunders += 1;
    feedTempo(d, "blunder", at);
    pushFlash(d, { kind: "blunder", square, gold });
    return true;
  }
  if (a.phase === "offered") {
    openBrilliancy(d, at);
    return true;
  }
  return false;
}

export function openBrilliancy(d: FactoryState, at: number): boolean {
  const a = d.incidents.active;
  if (!a || a.kind !== "brilliancy" || a.phase !== "offered" || !(at < a.endsAt)) return false;
  d.incidents.active = { ...a, phase: "open", startedAt: at, endsAt: at + BRILLIANCY_PUZZLE_MS };
  return true;
}

/** Checkmates a solved Brilliancy pays: max(5 × Simul, 30 s of the checkmate rate), never past the gate. */
export function brilliancyMates(d: FactoryState): number {
  const want = Math.max(BRILLIANCY_MATES * simulOf(d), Math.floor(BRILLIANCY_RATE_S * autoMateRate(d)));
  return Math.max(0, Math.min(want, gateRoom(d)));
}

export function solveBrilliancy(d: FactoryState, solved: boolean, at: number): boolean {
  const a = d.incidents.active;
  if (!a || a.kind !== "brilliancy" || a.phase !== "open" || !(at <= a.endsAt)) return false;
  d.incidents.active = null;
  if (!solved) {
    d.stats.brilliancyFailed += 1;
    return true;
  }
  feedTempo(d, "brilliancy", at);
  const mates = brilliancyMates(d);
  d.mates = cap(d.mates + mates);
  addGold(d, Math.max(mates, BRILLIANCY_MATES) * prizeOf(d) * boardGoldMult(d, at));
  d.stats.brilliancySolved += 1;
  return true;
}

// ----- rates (offline, coaches, estimates) ---------------------------------------------------

/** Games per second the army wins on the big board by itself (no hand, no luck). */
export function autoGameRate(d: FactoryState): number {
  const dps = armyDpsOf(d);
  if (!(dps > 0)) return 0;
  const hp = positionHpOf(d);
  return 1000 / ((hp / dps) * 1000 + approachMsOf(d) + rematchMsOf(d));
}

/** Capture gold of a game with the golden piece as its average (one piece of the position, by chance). */
function goldenExpectation(d: FactoryState): number {
  const counts = leagueArmy(d.league, leagueProgress(d));
  let pieces = 0;
  for (const k of PIECES) pieces += counts[k];
  return pieces > 0 ? 1 + (goldenChanceOf(d) * (goldenValueOf(d) - 1)) / (pieces + 1) : 1;
}

/** Gold of one game won (prize for every Simul board, Immortal as its average, the captures). */
export function goldPerGame(d: FactoryState): number {
  return prizeOf(d) * simulOf(d) * luckExpectation(d) + positionGoldOf(d) * goldenExpectation(d);
}

/** Checkmates per second the army and the coaches make by themselves. */
export function autoMateRate(d: FactoryState): number {
  const games = autoGameRate(d) + coachCountOf(d) * coachWinRateOf(d);
  return games * simulOf(d) * luckExpectation(d);
}

/** Gold per second of the automation: the army's games, the coaches, the sponsors. */
export function autoGoldRate(d: FactoryState): number {
  const games = autoGameRate(d) + coachCountOf(d) * coachWinRateOf(d);
  return games * goldPerGame(d) + sponsorRateOf(d);
}

/**
 * Credits `ms` of play by the rate estimate (offline play, or a tick past its event cap): the
 * army's and the coaches' games, the sponsors. The counter stops at the gate; gold keeps flowing.
 */
export function creditByRate(d: FactoryState, ms: number): { mates: number; games: number; gold: number } {
  if (!(ms > 0)) return { mates: 0, games: 0, gold: 0 };
  const s = ms / 1000;
  const own = autoGameRate(d) * s;
  const coached = coachCountOf(d) * coachWinRateOf(d) * s;
  const games = own + coached;
  const mates = Math.min(Math.floor(games * simulOf(d) * luckExpectation(d) + 1e-9), gateRoom(d));
  const gold = games * goldPerGame(d) + sponsorRateOf(d) * s;
  d.mates = cap(d.mates + mates);
  addGold(d, gold);
  d.stats.games += Math.floor(own);
  d.stats.coachGames += Math.floor(coached);
  return { mates, games: Math.floor(games), gold };
}

// ----- coaches, sponsors, regeneration (continuous) ------------------------------------------

/**
 * A coach board won `times` games. Coach boards score like your own checkmates with the Immortal
 * chance as its average (the big Immortal stamp belongs to the big board).
 */
function coachWin(d: FactoryState, index: number, times: number, at: number): void {
  const board = d.coaches[index];
  board.wins += times;
  d.stats.coachGames += times;
  const mult = times * luckExpectation(d);
  const mates = Math.min(Math.floor(simulOf(d) * mult + 1e-9), gateRoom(d));
  d.mates = cap(d.mates + mates);
  addGold(d, prizeOf(d) * simulOf(d) * mult + positionGoldOf(d) * goldenExpectation(d) * times);
  void at;
}

function continuous(d: FactoryState, t0: number, t1: number): void {
  const dt = t1 - t0;
  if (!(dt > 0)) return;
  const s = dt / 1000;
  addGold(d, sponsorRateOf(d) * s);
  const coaches = coachCountOf(d);
  while (d.coaches.length < coaches) d.coaches.push({ progress: 0, wins: 0 });
  if (coaches > 0) {
    const rate = coachWinRateOf(d);
    for (let i = 0; i < coaches; i++) {
      const c = d.coaches[i];
      c.progress += rate * s;
      if (c.progress >= 1) {
        const wins = Math.floor(c.progress + 1e-9);
        c.progress -= wins;
        coachWin(d, i, wins, t1);
      }
    }
  }
  const fight = d.boss.fight;
  if (fight && fight.regenPerS > 0 && playing(d)) {
    for (const b of d.game.black) b.hp = Math.min(b.maxHp, b.hp + b.maxHp * fight.regenPerS * s);
  }
}

// ----- the event loop ------------------------------------------------------------------------

/** All absolute timers of the board moved by `ms` (time that was not played). */
export function shiftTimers(d: FactoryState, ms: number): void {
  if (!(ms !== 0) || !Number.isFinite(ms)) return;
  for (const w of d.army) w.nextMoveAt += ms;
  if (d.game.rematchAt > 0) d.game.rematchAt += ms;
  if (d.game.ghostAt > 0) d.game.ghostAt += ms;
  if (d.game.endedAt > 0) d.game.endedAt += ms;
  d.game.startedAt += ms;
  const fight = d.boss.fight;
  if (fight) {
    fight.startedAt += ms;
    fight.endsAt += ms;
    fight.momentAt += ms;
    fight.checks = fight.checks.map((t) => t + ms);
    if (fight.check) fight.check = { ...fight.check, startedAt: fight.check.startedAt + ms, deadline: fight.check.deadline + ms };
  }
  if (d.boss.cooldownUntil > 0) d.boss.cooldownUntil += ms;
  if (d.boss.result) d.boss.result = { ...d.boss.result, at: d.boss.result.at + ms };
  const a = d.incidents.active;
  if (a) {
    a.startedAt += ms;
    a.endsAt += ms;
    if (a.kind === "goldenKnight") a.nextHopAt += ms;
  }
  if (d.incidents.nextAt > 0) d.incidents.nextAt += ms;
  if (d.incidents.blitzUntil > 0) d.incidents.blitzUntil += ms;
  d.tempo = { ...d.tempo, lastHandAt: d.tempo.lastHandAt + ms };
}

/**
 * Plays the board from `d.lastSeen` to `now`, events in time order (see the top of this file).
 * Does not touch `lastSeen` or the statistics of time; the reducer does.
 */
export function advance(d: FactoryState, now: number): void {
  let t = d.lastSeen;
  let events = 0;
  while (events < MAX_TICK_EVENTS) {
    let next = Infinity;
    let kind = 0;
    if (d.game.phase === "won") {
      next = d.game.rematchAt;
      kind = 1;
    } else {
      for (const w of d.army) {
        if (w.nextMoveAt < next) {
          next = w.nextMoveAt;
          kind = 2;
        }
      }
      if (d.game.ghostAt > 0 && d.game.ghostAt < next) {
        next = d.game.ghostAt;
        kind = 3;
      }
    }
    const fight = d.boss.fight;
    if (fight) {
      const f = nextFightEvent(fight);
      if (f < next) {
        next = f;
        kind = 4;
      }
    }
    const inc = nextIncidentEvent(d);
    if (inc < next) {
      next = Math.max(t, inc);
      kind = 5;
    }
    if (!(next <= now)) break;
    if (next < t) next = t;
    continuous(d, t, next);
    t = next;
    events += 1;
    switch (kind) {
      case 1:
        startGame(d, t);
        break;
      case 2: {
        // The piece whose timer is due (the first one in army order on a tie).
        let first: WhitePiece | null = null;
        for (const w of d.army) if (!first || w.nextMoveAt < first.nextMoveAt) first = w;
        if (first) armyAct(d, first, t);
        break;
      }
      case 3:
        ghostAct(d, t);
        break;
      case 4:
        fightEvent(d, fight!, t);
        break;
      default:
        incidentEvent(d, t);
    }
  }
  if (events >= MAX_TICK_EVENTS && t < now) {
    // Past the cap: the rest of the time by the rate estimate, the board's timers moved on.
    creditByRate(d, now - t);
    shiftTimers(d, now - t);
    return;
  }
  continuous(d, t, now);
}
