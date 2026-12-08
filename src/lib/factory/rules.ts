// The rules of version 4 as pure functions of the state (SPEC §15): gates, what the Opening Tree's
// effects make of the hand, the army, the boards, the money and the fight. Shared by the engine,
// the reducer, the selectors, the achievements and the simulation (no view text here).
import { leagueArmy, valueOf } from "./board";
import {
  APPROACH_MOVES,
  ARMY_MAX,
  ARMY_POWER_SCALE,
  BLITZ_GOLD,
  BLITZ_MS,
  BLITZ_SPEED,
  BOSSES,
  BOSS_WEAR_MIN,
  BOSS_WEAR_PER_LOSS,
  BRILLIANT_LEAGUE,
  CAPTURE_GOLD,
  CHECK_MS,
  COACH_LEAGUE,
  COACH_MIN_GAME_MS,
  FINAL_LEAGUE,
  HALL_OF_FAME,
  HP_GROWTH,
  HP_SCALE,
  IMMORTAL_LEAGUE,
  IMMORTAL_POWER,
  LEAGUES,
  MAX_COACHES,
  MILLION,
  MIN_MOVE_MS,
  MIN_REMATCH_MS,
  MISS_BURN_MS,
  MOVE_MS,
  OFFLINE_CAP_MS,
  PIECES,
  PIECE_UNLOCK_LEAGUE,
  PIECE_VALUE,
  PRIZE,
  QUIET_MOVE_MIN_MS,
  QUIET_MOVE_SHARE,
  SEASON_BONUS,
  TEMPO_BASE_BONUS,
  TEMPO_COOL_PER_S,
  TEMPO_FIRE_BRILLIANT,
  TEMPO_GRACE_MS,
  TEMPO_MAX_MULT,
  type LeagueDef,
} from "./constants";
import { effectTotal } from "./treeRules";
import type { BlackKind, FactoryState, PieceId } from "./types";

type S = Pick<FactoryState, "upgrades" | "league"> & Partial<Pick<FactoryState, "season" | "mates">>;

/** The league whose numbers apply (the Hall of Fame plays with league 7's). */
export function tableLeague(league: number): number {
  return Math.max(0, Math.min(FINAL_LEAGUE, Math.floor(Number.isFinite(league) ? league : 0)));
}

// ----- leagues and gates -------------------------------------------------------------------

export function leagueDef(league: number): LeagueDef {
  return LEAGUES[tableLeague(league)];
}

/**
 * Where the counter stops in a league: the league's gate, except the World Championship, which
 * stops at 999,999 (beating the Champion is checkmate 1,000,000). No gate in the Hall of Fame.
 */
export function gateOf(league: number): number {
  if (league >= HALL_OF_FAME) return Infinity;
  if (league === FINAL_LEAGUE) return MILLION - 1;
  return leagueDef(league).gate;
}

export function isEnded(state: Pick<FactoryState, "league">): boolean {
  return state.league >= HALL_OF_FAME;
}

/** The counter is at the gate: checkmates add nothing (gold still flows), the boss can be challenged. */
export function atGate(state: Pick<FactoryState, "league" | "mates">): boolean {
  return state.league < HALL_OF_FAME && state.mates >= gateOf(state.league);
}

/** Checkmates that still count before the gate. */
export function gateRoom(state: Pick<FactoryState, "league" | "mates">): number {
  return Math.max(0, gateOf(state.league) - state.mates);
}

/** How far the counter is through the league (0 at its start, 1 at the gate). */
export function leagueProgress(state: Pick<FactoryState, "league" | "mates">): number {
  if (state.league >= HALL_OF_FAME) return 1;
  const def = leagueDef(state.league);
  const span = def.gate - def.start;
  return span > 0 ? Math.max(0, Math.min(1, (state.mates - def.start) / span)) : 1;
}

// ----- the season --------------------------------------------------------------------------

/** All gold × (1 + 0.5 (plus Coronation) × seasons before this one). */
export function seasonMultiplier(state: S): number {
  const before = Math.max(0, (state.season?.number ?? 1) - 1);
  return 1 + (SEASON_BONUS + effectTotal(state, "seasonBonus")) * before;
}

// ----- the hand (Pawn branch) --------------------------------------------------------------

/** Hand and army power × this (Divine Right). */
export function allPowerOf(state: S): number {
  return effectTotal(state, "allPower");
}

/** Damage of one hand hit before luck and the boss bonus: power × strength + Master's Hand. */
export function handPowerOf(state: S): number {
  const base = effectTotal(state, "handPower") * effectTotal(state, "handMult");
  const masters = effectTotal(state, "mastersHand");
  return (base + (masters > 0 ? masters * armyDpsOf(state) : 0)) * allPowerOf(state);
}

/** Hits per second while the button rests on a piece (0 = holding does not repeat). */
export function holdRateOf(state: S): number {
  return Math.max(0, effectTotal(state, "holdRate"));
}

/** Long Reach: share of a hit's damage the neighbours take. */
export function reachOf(state: S): number {
  return Math.max(0, Math.min(1, effectTotal(state, "reach")));
}

/** Wide Reach: how many squares around a hit Long Reach strikes (1 = the eight neighbours). */
export function reachRadiusOf(state: S): number {
  return Math.max(1, Math.min(7, Math.floor(effectTotal(state, "reachRadius") + 1e-9)));
}

/** Ghost Hand hits per second. */
export function ghostRateOf(state: S): number {
  return Math.max(0, effectTotal(state, "ghostHand"));
}

// ----- tricks and luck (Knight branch) ------------------------------------------------------

/** Fork: how many other pieces a knight's move away a hand hit also strikes. */
export function forkOf(state: S): number {
  return Math.max(0, Math.floor(effectTotal(state, "fork") + 1e-9));
}

/** Skewer: share of the damage the piece behind on the file takes. */
export function skewerOf(state: S): number {
  return Math.max(0, effectTotal(state, "skewer"));
}

/** Discovered Attack: a hand capture hits another piece for this × the hand power. */
export function discoveredOf(state: S): number {
  return Math.max(0, effectTotal(state, "discovered"));
}

/** Windmill: Discovered Attacks that capture open another one, this many times in a row. */
export function chainOf(state: S): number {
  return Math.max(0, Math.floor(effectTotal(state, "chain") + 1e-9));
}

/** Zwischenzug: chance that a hit lands twice. */
export function zwischenzugOf(state: S): number {
  return Math.max(0, Math.min(1, effectTotal(state, "zwischenzug")));
}

/** Chance that a hand hit is Brilliant (from league 2; a full Tempo meter adds a little). */
export function brilliantChanceOf(state: S, onFire = false): number {
  if (state.league < BRILLIANT_LEAGUE) return 0;
  return Math.max(0, Math.min(1, effectTotal(state, "brilliantChance") + (onFire ? TEMPO_FIRE_BRILLIANT : 0)));
}

/** A Brilliant hit deals (and its capture pays) this many times as much. */
export function brilliantPowerOf(state: S): number {
  return Math.max(1, effectTotal(state, "brilliantPower"));
}

/** Chance that a checkmate is Immortal (× IMMORTAL_POWER checkmates and prize), from league 3. */
export function immortalChanceOf(state: S): number {
  if (state.league < IMMORTAL_LEAGUE) return 0;
  return Math.max(0, Math.min(1, effectTotal(state, "immortalChance")));
}

/** Chance that a normal game has a golden piece (one of black's pieces, never the king). */
export function goldenChanceOf(state: S): number {
  return Math.max(0, Math.min(1, effectTotal(state, "goldenChance")));
}

/** A golden piece pays this many times the gold. */
export function goldenValueOf(state: S): number {
  return Math.max(1, effectTotal(state, "goldenValue"));
}

/** Gaps between incidents × this (Knight Errant, Outpost). */
export function incidentGapFactor(state: S): number {
  return Math.max(0.2, 1 - effectTotal(state, "incidentRate"));
}

export function blitzMsOf(state: S): number {
  return BLITZ_MS + Math.max(0, effectTotal(state, "blitzTime"));
}

export function blitzActive(state: Pick<FactoryState, "incidents" | "lastSeen">, now = state.lastSeen): boolean {
  return now < state.incidents.blitzUntil;
}

/** Gold × this at `now` (Blitz). */
export function blitzGoldAt(state: Pick<FactoryState, "incidents" | "lastSeen">, now = state.lastSeen): number {
  return blitzActive(state, now) ? BLITZ_GOLD : 1;
}

/** Army speed × this at `now` (Blitz). */
export function blitzSpeedAt(state: Pick<FactoryState, "incidents" | "lastSeen">, now = state.lastSeen): number {
  return blitzActive(state, now) ? BLITZ_SPEED : 1;
}

// ----- the army (Queen branch) ---------------------------------------------------------------

/** Pieces of a kind in the army (the recruit node's level; 0 before the kind unlocks). */
export function armyCountOf(state: S, kind: PieceId): number {
  if (state.league < PIECE_UNLOCK_LEAGUE[kind]) return 0;
  return Math.max(0, Math.min(ARMY_MAX[kind], Math.floor(effectTotal(state, "recruit", kind) + 1e-9)));
}

export function armySizeOf(state: S): number {
  let n = 0;
  for (const k of PIECES) n += armyCountOf(state, k);
  return n;
}

/** Time between two actions of a white piece (never under MIN_MOVE_MS; Blitz divides it at play time). */
export function moveMsOf(state: S, kind: PieceId): number {
  return Math.max(MIN_MOVE_MS, MOVE_MS[kind] * effectTotal(state, "armySpeed", kind) * effectTotal(state, "armyHaste"));
}

/** Damage of one strike of a white piece: value × scale × nodes × Teamwork (per white piece). */
export function armyPowerOf(state: S, kind: PieceId, armySize = armySizeOf(state)): number {
  const teamwork = 1 + Math.max(0, effectTotal(state, "teamwork")) * armySize;
  return PIECE_VALUE[kind] * ARMY_POWER_SCALE[tableLeague(state.league)] * effectTotal(state, "armyPower", kind) * effectTotal(state, "armyMult") * allPowerOf(state) * teamwork;
}

/** The army's damage per second: Σ strike power / move time (no Blitz, no luck). */
export function armyDpsOf(state: S): number {
  const size = armySizeOf(state);
  if (size === 0) return 0;
  let dps = 0;
  for (const k of PIECES) {
    const n = armyCountOf(state, k);
    if (n > 0) dps += (n * armyPowerOf(state, k, size) * 1000) / moveMsOf(state, k);
  }
  return dps;
}

/** Time of a quiet move (an approach): a share of the move time, never under QUIET_MOVE_MIN_MS (before Blitz). */
export function quietMsOf(state: S, kind: PieceId): number {
  return Math.max(QUIET_MOVE_MIN_MS, QUIET_MOVE_SHARE * moveMsOf(state, kind));
}

/**
 * Time the army needs at the start of a game before it strikes: the slowest recruited kind's
 * approach moves (the rate estimates add it to every game, so offline and coach numbers stay honest).
 */
export function approachMsOf(state: S): number {
  let ms = 0;
  for (const k of PIECES) if (armyCountOf(state, k) > 0) ms = Math.max(ms, APPROACH_MOVES * quietMsOf(state, k));
  return ms;
}

/** A pawn on the last rank plays as a queen for the rest of the game (the Promotion node). */
export function promotionOn(state: S): boolean {
  return effectTotal(state, "promotion") >= 1;
}

// ----- the boards (Rook branch) --------------------------------------------------------------

/** Simul: boards at once; every checkmate counts this many times (from league 2). */
export function simulOf(state: S): number {
  return Math.max(1, Math.floor(effectTotal(state, "simul") * effectTotal(state, "simulMult") + 1e-9));
}

/** The pause between a checkmate and the next game. */
export function rematchMsOf(state: S): number {
  return Math.max(MIN_REMATCH_MS, effectTotal(state, "rematchTime"));
}

/** The king is exposed once no more than this many other black pieces stand. */
export function exposeAtOf(state: S): number {
  return Math.max(0, Math.floor(effectTotal(state, "exposeAt") + 1e-9));
}

/** Gambit: share of guard points black misses at the start of a normal game (never over 90 %). */
export function gambitOf(state: S): number {
  return Math.max(0, Math.min(0.9, effectTotal(state, "gambit")));
}

/** Coaches playing their own boards (from league 3, at most 7). */
export function coachCountOf(state: S): number {
  if (state.league < COACH_LEAGUE) return 0;
  return Math.max(0, Math.min(MAX_COACHES, Math.floor(effectTotal(state, "coaches") + 1e-9)));
}

/** Share of the army's damage per second each coach plays with. */
export function coachShareOf(state: S): number {
  return Math.max(0, effectTotal(state, "coachShare"));
}

/** Guard points per point of piece value in `league` at `progress` (0 = first game, 1 = the gate and the boss). */
export function hpScaleOf(league: number, progress: number): number {
  const l = tableLeague(league);
  const p = Number.isFinite(progress) ? Math.max(0, Math.min(1, progress)) : 1;
  return HP_SCALE[l] * Math.pow(HP_GROWTH[l], p);
}

/** Guard points of a typical position now (the coach boards and offline play use it). */
export function positionHpOf(state: S): number {
  const progress = leagueProgress({ league: state.league, mates: state.mates ?? 0 });
  const counts = leagueArmy(state.league, progress);
  let value = PIECE_VALUE.king;
  for (const k of PIECES) value += counts[k] * PIECE_VALUE[k];
  return value * hpScaleOf(state.league, progress) * (1 - gambitOf(state));
}

/** Gold of capturing every piece of a typical position (before luck and Tempo). */
export function positionGoldOf(state: S): number {
  const counts = leagueArmy(state.league, leagueProgress({ league: state.league, mates: state.mates ?? 0 }));
  let value = PIECE_VALUE.king;
  for (const k of PIECES) value += counts[k] * PIECE_VALUE[k];
  return value * CAPTURE_GOLD[tableLeague(state.league)] * effectTotal(state, "captureGold") * seasonMultiplier(state);
}

/** Wins per second of one coach board (never more than one a second). */
export function coachWinRateOf(state: S): number {
  const hp = positionHpOf(state);
  const dps = armyDpsOf(state) * coachShareOf(state);
  if (!(hp > 0) || !(dps > 0)) return 0;
  return Math.min(1000 / COACH_MIN_GAME_MS, 1000 / (approachMsOf(state) + (hp / dps) * 1000));
}

// ----- money (Bishop branch) -----------------------------------------------------------------

/** Gold for capturing a black piece of `kind` (before golden, Brilliant, Tempo and Blitz). */
export function captureGoldOf(state: S, kind: BlackKind): number {
  return PIECE_VALUE[kind] * CAPTURE_GOLD[tableLeague(state.league)] * effectTotal(state, "captureGold") * seasonMultiplier(state);
}

/** Prize money per checkmate (before Simul, Immortal, Tempo and Blitz). */
export function prizeOf(state: S): number {
  return PRIZE[tableLeague(state.league)] * effectTotal(state, "prizeMult") * seasonMultiplier(state);
}

/** Sponsor money per second: a share of a checkmate's prize per board you play (paid at the gate too). */
export function sponsorRateOf(state: S): number {
  const share = effectTotal(state, "sponsors");
  return share > 0 ? share * prizeOf(state) * (1 + coachCountOf(state)) : 0;
}

export function offlineEfficiencyOf(state: S): number {
  return Math.max(0, Math.min(1, effectTotal(state, "offlineRate")));
}

/** At most this much time away counts. */
export function offlineCapMsOf(): number {
  return OFFLINE_CAP_MS;
}

/** Expected checkmates per game won (Immortal as its average; offline play). */
export function luckExpectation(state: S): number {
  const c = immortalChanceOf(state);
  return 1 + c * (IMMORTAL_POWER - 1);
}

// ----- Tempo -------------------------------------------------------------------------------

/** Tempo is part of the game from the first game (SPEC §15.3). */
export function tempoUnlocked(state: S): boolean {
  void state;
  return true;
}

/** Gold multiplier of a full meter: 1.5 at first, Bishop nodes raise it to 3. */
export function tempoMaxMult(state: S): number {
  return Math.min(TEMPO_MAX_MULT, 1 + TEMPO_BASE_BONUS + Math.max(0, effectTotal(state, "tempoCap")));
}

/** Share of the meter lost per second once it cools (Pin slows it). */
export function tempoCoolPerS(state: S): number {
  return TEMPO_COOL_PER_S * Math.max(0.05, 1 - effectTotal(state, "tempoCool"));
}

/** Meter value at `now`: the stored value, cooled after the grace time. */
export function tempoValueAt(state: S & Pick<FactoryState, "tempo">, now: number): number {
  const t = state.tempo;
  if (!t || !(t.value > 0)) return 0;
  const coolFrom = t.lastHandAt + TEMPO_GRACE_MS;
  if (!(now > coolFrom)) return Math.min(1, t.value);
  return Math.max(0, Math.min(1, t.value) - (tempoCoolPerS(state) * (now - coolFrom)) / 1000);
}

/** Gold multiplier at a meter value (1 … tempoMaxMult). */
export function tempoGoldMult(state: S, value: number): number {
  return 1 + (tempoMaxMult(state) - 1) * Math.max(0, Math.min(1, value));
}

// ----- the fight (King branch) ---------------------------------------------------------------

/** The chess clock of the boss of `league` (Fortress and friends lengthen it). */
export function clockMsOf(state: S, league: number): number {
  return BOSSES[tableLeague(league)].clockMs + Math.max(0, effectTotal(state, "clockTime"));
}

/** How long a CHECK! ring takes to close. */
export function checkMsOf(state: S): number {
  return CHECK_MS + Math.max(0, effectTotal(state, "checkWindow"));
}

/** Clock a missed CHECK! burns (never under one second). */
export function missBurnMsOf(state: S): number {
  return Math.max(1_000, MISS_BURN_MS - Math.max(0, effectTotal(state, "missBurn")));
}

/** CHECK!s of a fight that Castling parries by itself. */
export function castlesOf(state: S): number {
  return Math.max(0, Math.floor(effectTotal(state, "castling") + 1e-9));
}

/** Damage (hand and army) × this in a boss fight. */
export function bossDamageOf(state: S): number {
  return Math.max(1, effectTotal(state, "bossDamage"));
}

/** Guard points of the boss of `league` (his whole army). */
/** Share of the full guard points the boss starts the next fight with (lost tries wear him down). */
export function bossWearOf(state: Pick<FactoryState, "boss">): number {
  return Math.max(BOSS_WEAR_MIN, 1 - BOSS_WEAR_PER_LOSS * state.boss.losses);
}

export function bossHpOf(league: number, pieces: readonly { kind: BlackKind }[]): number {
  return valueOf(pieces) * hpScaleOf(league, 1) * BOSSES[tableLeague(league)].factor;
}
