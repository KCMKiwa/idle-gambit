// View models of the Board screen of version 4 (SPEC §15.9). Pure functions of the state and the
// clock `now` (the game clock the root passes to every action; between two ticks `now` may be a
// little past `state.lastSeen`, timers are read against it).
//
// ## UI contract (task 36 builds the real screen on these; nothing else is needed from the lib)
//
// The board
// - `boardView(state, now): BoardView` — `phase` "play" (a normal game), "won" (between games:
//   `rematch` { msLeft, totalMs }), "boss" (a fight on the board), "bossWon" / "bossLost" (the
//   fight's end shown until the next game; `rematch` runs). `gameNo`, `league`, `leagueName`,
//   `simul` (boards at once: draw the stack behind the board when > 1).
//   `black`: { id, kind, square, hp, maxHp, golden, guarded, exposed, check } — ids are stable for
//   the whole game (key sprites by id); `guarded` is the king with his shield (a hit only shows
//   it), `exposed` the king that pulses "MATE!"; `check` { msLeft, totalMs } while this piece gives
//   CHECK! (the red ring closes over `totalMs`).
//   `white`: { id, kind, square, promoted } — glide a piece when its square changes (ids stable).
//   `handPower`, `armyDps` ("Hand 12 · Army 48/s"), `holdRate` (repeat hits per second while the
//   button rests on a piece; 0 = no repeat), `reach` (share the neighbours take; draw the reach).
//   `marker`: the incident on the board, or null — { kind: "goldenKnight" | "blunder" |
//   "brilliancy", square, msLeft, totalMs, phase } (phase "offered" | "open" for the Brilliancy).
//   `blitz` { msLeft, totalMs } or null.
// - Actions: `{ type: "hit", square, now }` on every click on a square, and, while the button is
//   held, whenever the pointer enters a square with a black piece or a marker; while it rests on a
//   piece with the button held, repeat it `holdRate` times a second. The lib does not rate-limit
//   hits. A hit on the marker's square catches the Golden Knight, takes the Blunder queen or opens
//   the Brilliancy (then show the puzzle of `incidentView`, answer with `brilliancyResult`).
//   `{ type: "parry", now }` on Space (a hit on the piece giving CHECK!).
//
// The boss card
// - `bossCardView(state, now): BossCardView | null` (null in the Hall of Fame) — `bossId`, `name`,
//   `shortName`, `mates` / `gate` / `progress` for "8 / 10 checkmates", `unlockLine` ("Beat Pete:
//   knights join your army"), `canChallenge` (show CHALLENGE), `cooldownMs` (> 0 after a lost
//   fight), `fight` { msLeft, totalMs, checksParried, checksMissed, checksTotal, kingHpShare,
//   wavesLeft } while a fight runs, `result` { won, clockLeftMs, totalMs } while its end is shown,
//   and `line` { moment, n } — the boss's line: `bossLine(bossId, moment, n)` of `drama/lines.ts`
//   (moments are the boss's side: "victory" = the player lost).
// - Action: `{ type: "challengeBoss", now }`.
//
// Coach boards
// - `coachBoardsView(state, now): CoachBoardsView` — `unlocked`; before league 3 `quietLine`
//   ("Coaches join after you beat Bianca Bishop"); `coaches`: { index, progress 0..1, wins } (a
//   win when `wins` rises: pulse); `share` of your army each plays with; `winsPerMinute` in all.
//
// Top bar, words
// - `topBarView(state, now)` — gold, gold per second (measured or estimated), Trophies,
//   checkmates / target and the bar, the goal line, league name and "Boss in N".
// - `toastView(state)` — the one toast to show now (oldest first; dismiss with `dismissToast`).
// - `tutorialView(state)` (`guide.ts`): three steps, `anchor` "board" | "king" | "up-next".
// - `recordsView(state)` (`selectors.ts`): statistics, achievements, the ladder.
//
// One-shot events
// - `flashesSince(state, lastId)` (`treeView.ts`): rising ids, the newest 32 kept. Kinds: "hit"
//   { square, damage, brilliant, blocked, by "hand" | "ghost", trick, twice }, "strike" { whiteId,
//   from, to, damage, captured }, "move" { whiteId, from, to, promoted }, "capture" { square, piece,
//   gold, golden, brilliant, by }, "checkmate" { mates, gold, immortal, by, boss }, "check",
//   "parried", "missed" { burnedMs }, "castled", "wave", "goldenKnight" { square, blitzMs },
//   "blunder" { square, gold }, "flag", "newGame" { gameNo, boss }.
import { ARMY_MAX, BOSS_NAME, BOSS_SHORT_NAME, COACH_LEAGUE, HALL_OF_FAME, LEAGUES, MILLION, PIECES, PIECE_UNLOCK_LEAGUE, type LeagueDef } from "./constants";
import { isGuarded, playsAs } from "./engine";
import { nextGoal } from "./guide";
import { canStartBoss } from "./reducer";
import {
  armyCountOf,
  armyDpsOf,
  blitzMsOf,
  coachCountOf,
  coachShareOf,
  coachWinRateOf,
  gateOf,
  handPowerOf,
  holdRateOf,
  leagueDef,
  leagueProgress,
  reachOf,
  simulOf,
} from "./rules";
import { goldRate, leagueName } from "./selectors";
import { nodeNext } from "./treeRules";
import { TREE } from "./tree";
import { upNext, type TreeNodeView } from "./treeView";
import type { BlackKind, BossId, BossMoment, FactoryState, PieceId, Toast } from "./types";

const floor = (v: number) => Math.floor(v + 1e-9);

export interface Timer {
  msLeft: number;
  totalMs: number;
}

const timer = (endsAt: number, totalMs: number, now: number): Timer => ({ msLeft: Math.max(0, endsAt - now), totalMs: Math.max(1, totalMs) });

// ----- the board ---------------------------------------------------------------------------

export type BoardPhase = "play" | "won" | "boss" | "bossWon" | "bossLost";

export interface BlackPieceView {
  id: number;
  kind: BlackKind;
  square: number;
  hp: number;
  maxHp: number;
  golden: boolean;
  /** The king behind his guards: hits only show the shield. */
  guarded: boolean;
  /** The king with no guard left: "MATE!". */
  exposed: boolean;
  /** This piece gives CHECK! (boss fights): the ring closes over `totalMs`. */
  check: Timer | null;
}

export interface WhitePieceView {
  id: number;
  /** The kind it plays as (a promoted pawn: "queen"). */
  kind: PieceId;
  square: number;
  promoted: boolean;
}

export interface BoardMarker {
  kind: "goldenKnight" | "blunder" | "brilliancy";
  square: number;
  msLeft: number;
  totalMs: number;
  /** The Brilliancy: "offered" (the "!!" marker) or "open" (the puzzle runs); null otherwise. */
  phase: "offered" | "open" | null;
}

export interface BoardView {
  phase: BoardPhase;
  gameNo: number;
  league: number;
  leagueName: string;
  black: BlackPieceView[];
  white: WhitePieceView[];
  /** Boards at once (Simul): every checkmate counts this many times. */
  simul: number;
  /** Between games: the pause before the next position. */
  rematch: Timer | null;
  handPower: number;
  armyDps: number;
  holdRate: number;
  reach: number;
  marker: BoardMarker | null;
  blitz: Timer | null;
}

export function boardView(state: FactoryState, now: number = state.lastSeen): BoardView {
  const fight = state.boss.fight;
  const game = state.game;
  let phase: BoardPhase = game.phase;
  if (fight) phase = "boss";
  else if (state.boss.result && game.phase === "won") phase = state.boss.result.won ? "bossWon" : "bossLost";
  const check = fight?.check ?? null;
  const black: BlackPieceView[] = game.black.map((b) => {
    const guarded = isGuarded(state, b);
    return {
      id: b.id,
      kind: b.kind,
      square: b.square,
      hp: b.hp,
      maxHp: b.maxHp,
      golden: b.golden,
      guarded,
      exposed: b.kind === "king" && !guarded && game.phase === "play",
      check: check && check.pieceId === b.id ? timer(check.deadline, check.deadline - check.startedAt, now) : null,
    };
  });
  const a = state.incidents.active;
  const marker: BoardMarker | null = a
    ? { kind: a.kind, square: a.square, ...timer(a.endsAt, a.endsAt - a.startedAt, now), phase: a.kind === "brilliancy" ? a.phase : null }
    : null;
  return {
    phase,
    gameNo: game.gameNo,
    league: state.league,
    leagueName: leagueName(state.league),
    black,
    white: state.army.map((w) => ({ id: w.id, kind: playsAs(w), square: w.square, promoted: w.promoted })),
    simul: simulOf(state),
    rematch: game.phase === "won" ? timer(game.rematchAt, game.rematchMs, now) : null,
    handPower: handPowerOf(state),
    armyDps: armyDpsOf(state),
    holdRate: holdRateOf(state),
    reach: reachOf(state),
    marker,
    blitz: state.incidents.blitzUntil > now ? timer(state.incidents.blitzUntil, blitzMsOf(state), now) : null,
  };
}

// ----- the boss card -----------------------------------------------------------------------

export interface BossFightView extends Timer {
  checksParried: number;
  checksMissed: number;
  checksTotal: number;
  /** The boss king's guard points left, 0..1. */
  kingHpShare: number;
  /** The Champion's armies still to come. */
  wavesLeft: number;
}

export interface BossCardView {
  league: number;
  bossId: BossId;
  name: string;
  shortName: string;
  /** "8 / 10 checkmates" and its bar (through the league). */
  mates: number;
  gate: number;
  progress: number;
  atGate: boolean;
  /** "Beat Pete: knights join your army". */
  unlockLine: string;
  canChallenge: boolean;
  /** After a lost fight: CHALLENGE comes back in this long (0 = none). */
  cooldownMs: number;
  fight: BossFightView | null;
  result: { won: boolean; clockLeftMs: number; totalMs: number } | null;
  /** The boss's line: `bossLine(bossId, moment, n)`. */
  line: { moment: BossMoment; n: number };
}

export function bossCardView(state: FactoryState, now: number = state.lastSeen): BossCardView | null {
  const fight = state.boss.fight;
  const result = state.boss.result;
  const league = fight ? fight.league : result && !fight ? result.league : state.league;
  if (league >= HALL_OF_FAME) return null;
  const def: LeagueDef = leagueDef(league);
  const king = fight ? state.game.black.find((b) => b.kind === "king") : undefined;
  let line: { moment: BossMoment; n: number } = { moment: "start", n: 0 };
  if (fight) line = { moment: fight.moment, n: fight.momentN };
  else if (result) line = { moment: result.won ? "defeat" : "victory", n: Math.floor(result.at) };
  return {
    league,
    bossId: def.boss,
    name: BOSS_NAME[def.boss],
    shortName: BOSS_SHORT_NAME[def.boss],
    // The card's own league (the beaten boss's while his result shows): its counter and bar.
    mates: floor(Math.min(state.mates, gateOf(league))),
    gate: def.gate,
    progress: league < state.league ? 1 : leagueProgress(state),
    atGate: state.league === league && state.mates >= gateOf(league),
    unlockLine: `Beat ${BOSS_SHORT_NAME[def.boss]}: ${def.unlockLine}`,
    canChallenge: canStartBoss(state, now),
    cooldownMs: fight ? 0 : Math.max(0, state.boss.cooldownUntil - now),
    fight: fight
      ? {
          ...timer(fight.endsAt, fight.totalMs, now),
          checksParried: fight.parried + fight.castled,
          checksMissed: fight.missed,
          checksTotal: fight.checksTotal,
          kingHpShare: king ? Math.max(0, Math.min(1, king.hp / king.maxHp)) : 0,
          wavesLeft: fight.wavesLeft,
        }
      : null,
    result: result && !fight ? { won: result.won, clockLeftMs: result.clockLeftMs, totalMs: result.totalMs } : null,
    line,
  };
}

// ----- coach boards ------------------------------------------------------------------------

export interface CoachBoardView {
  index: number;
  /** 0..1 to the next win. */
  progress: number;
  /** Wins so far: a rise is a win (pulse). */
  wins: number;
}

export interface CoachBoardsView {
  unlocked: boolean;
  /** Before the coaches: one quiet line. */
  quietLine: string | null;
  coaches: CoachBoardView[];
  /** Share of your army's damage each coach plays with. */
  share: number;
  /** Wins per minute of all coach boards together. */
  winsPerMinute: number;
}

export function coachBoardsView(state: FactoryState, now: number = state.lastSeen): CoachBoardsView {
  void now;
  const unlocked = state.league >= COACH_LEAGUE;
  const count = coachCountOf(state);
  const rate = coachWinRateOf(state);
  return {
    unlocked,
    quietLine: unlocked
      ? count === 0
        ? "Hire a coach in the Rook branch: he plays his own board."
        : null
      : `Coaches join after you beat ${BOSS_NAME[LEAGUES[COACH_LEAGUE - 1].boss]}`,
    coaches: state.coaches.slice(0, count).map((c, index) => ({ index, progress: Math.max(0, Math.min(1, c.progress)), wins: c.wins })),
    share: coachShareOf(state),
    winsPerMinute: count * rate * 60,
  };
}

// ----- top bar and words -------------------------------------------------------------------

export interface TopBarView {
  gold: number;
  goldRate: number;
  trophies: number;
  mates: number;
  target: number;
  /** Progress to the million, 0..1. */
  fraction: number;
  goal: string;
  league: number;
  leagueName: string;
  /** "Boss in N": checkmates to the gate; 0 at the gate; null in the Hall of Fame. */
  bossIn: number | null;
}

export function topBarView(state: FactoryState, now: number = state.lastSeen): TopBarView {
  const mates = floor(state.mates);
  return {
    gold: state.gold,
    goldRate: goldRate(state),
    trophies: state.trophies,
    mates,
    target: MILLION,
    fraction: Math.max(0, Math.min(1, mates / MILLION)),
    goal: nextGoal(state, now).text,
    league: state.league,
    leagueName: leagueName(state.league),
    bossIn: state.league >= HALL_OF_FAME ? null : Math.max(0, gateOf(state.league) - mates),
  };
}

/** The one toast to show now (the oldest queued), or null. */
export function toastView(state: FactoryState): Toast | null {
  return state.toasts.length > 0 ? state.toasts[0] : null;
}

// ----- Up next and its teaser ----------------------------------------------------------------

/** A level is listed in "Up next" when it can be bought now or after at most this long of income. */
export const UP_NEXT_SHORT_WAIT_MS = 60_000;

/** Rows of the "Up next" panel (task 37): at most this many, the teaser included. */
export const UP_NEXT_PANEL_ROWS = 4;

/** Characters the teaser line may take (the 72 px row without a price button, 20 px type). */
export const TEASER_MAX_CHARS = 60;

export interface UpNextListRow {
  node: TreeNodeView;
  /** "buy": can be bought now; "save": short of gold, affordable within `UP_NEXT_SHORT_WAIT_MS`. */
  kind: "buy" | "save";
  /** Time until the price is on hand at the current income, ms (0 for "buy"; Infinity without income). */
  waitMs: number;
}

export interface UpNextTeaser {
  /** The next boss ("Pete"). */
  bossShortName: string;
  /** Names of the nodes whose next level his defeat unlocks, cheapest first. */
  names: string[];
}

export interface UpNextPanelView {
  /** The rows that can be bought now or soon (keys 1–4 in this order). */
  rows: UpNextListRow[];
  /** One locked row at the end: what the next boss unlocks; null when the rows are full or nothing waits. */
  teaser: UpNextTeaser | null;
}

/** Time until `cost` gold is on hand at the current income (0 when it is; Infinity without income). */
function waitFor(state: FactoryState, cost: number): number {
  const missing = cost - state.gold;
  if (!(missing > 0)) return 0;
  const rate = goldRate(state);
  return rate > 0 ? (missing / rate) * 1000 : Infinity;
}

/** What the next boss's defeat unlocks in the tree (null in the Hall of Fame or when nothing waits). */
export function upNextTeaser(state: FactoryState): UpNextTeaser | null {
  if (state.league >= HALL_OF_FAME) return null;
  const opens = state.league + 1;
  const waiting: { name: string; cost: number }[] = [];
  for (const n of TREE) {
    const next = nodeNext(state, n.id);
    if (!next || next.currency !== "gold" || next.block !== "league" || next.league !== opens) continue;
    waiting.push({ name: n.name, cost: next.cost });
  }
  if (waiting.length === 0) return null;
  // Cheapest first (the order of `lockedNext`): what the player buys first after the boss.
  const names = waiting.sort((a, b) => a.cost - b.cost).map((w) => w.name);
  return { bossShortName: BOSS_SHORT_NAME[LEAGUES[state.league].boss], names };
}

/**
 * "After Pete: Golden Set, Sponsors, Recruit Knights +4 more": whole names only (never cut inside
 * a word), as many as fit `maxChars` with the "+n more" tail.
 */
export function teaserLine(teaser: UpNextTeaser, maxChars: number = TEASER_MAX_CHARS): string {
  const head = `After ${teaser.bossShortName}: `;
  const total = teaser.names.length;
  let shown = 0;
  let body = "";
  for (let i = 0; i < total; i++) {
    const candidate = body === "" ? teaser.names[i] : `${body}, ${teaser.names[i]}`;
    const rest = total - (i + 1);
    const tail = rest > 0 ? ` +${rest} more` : "";
    if (shown > 0 && head.length + candidate.length + tail.length > maxChars) break;
    body = candidate;
    shown = i + 1;
  }
  const rest = total - shown;
  return `${head}${body}${rest > 0 ? ` +${rest} more` : ""}`;
}

/**
 * The "Up next" panel: the levels that can be bought now (cheapest first), then those affordable
 * within `UP_NEXT_SHORT_WAIT_MS`; with neither, the one cheapest gold level to save for. At most
 * `max` rows; when a row is left over, one teaser of what the next boss unlocks goes last.
 */
export function upNextPanelView(state: FactoryState, max: number = UP_NEXT_PANEL_ROWS): UpNextPanelView {
  const limit = Math.max(0, Math.floor(max));
  const candidates = upNext(state);
  const rows: UpNextListRow[] = [];
  for (const node of candidates) {
    if (rows.length >= limit) break;
    if (node.canBuy) {
      rows.push({ node, kind: "buy", waitMs: 0 });
      continue;
    }
    if (node.currency !== "gold" || node.cost === null) continue;
    const waitMs = waitFor(state, node.cost);
    if (waitMs <= UP_NEXT_SHORT_WAIT_MS) rows.push({ node, kind: "save", waitMs });
  }
  if (rows.length === 0 && limit > 0) {
    const cheapest = candidates.find((n) => !n.canBuy && n.currency === "gold" && n.cost !== null);
    if (cheapest) rows.push({ node: cheapest, kind: "save", waitMs: waitFor(state, cheapest.cost!) });
  }
  const teaser = rows.length < limit ? upNextTeaser(state) : null;
  return { rows, teaser };
}

// ----- the army roster ----------------------------------------------------------------------

export interface RosterSlot {
  kind: PieceId;
  /** This piece stands in your army. */
  owned: boolean;
  /** Its kind cannot be recruited yet. */
  locked: boolean;
  /** "Pete": the boss whose defeat unlocks the kind (null once it is unlocked). */
  unlockAfter: string | null;
}

export interface ArmyRosterView {
  owned: number;
  /** The real set: 15 (8 pawns, 2 knights, 2 bishops, 2 rooks, 1 queen). */
  total: number;
  slots: RosterSlot[];
}

/** "Your set 7 / 15": one slot per piece of the real set, in unlock order. */
export function armyRosterView(state: FactoryState): ArmyRosterView {
  const slots: RosterSlot[] = [];
  let owned = 0;
  for (const kind of PIECES) {
    const unlockLeague = PIECE_UNLOCK_LEAGUE[kind];
    const locked = state.league < unlockLeague;
    const count = armyCountOf(state, kind);
    owned += count;
    const unlockAfter = locked ? BOSS_SHORT_NAME[LEAGUES[Math.max(0, unlockLeague - 1)].boss] : null;
    for (let i = 0; i < ARMY_MAX[kind]; i++) slots.push({ kind, owned: i < count, locked, unlockAfter });
  }
  return { owned, total: slots.length, slots };
}
