// Static evaluation in centipawns from the side to move: material, piece-square tables (separate
// king table for the endgame, blended by game phase), mobility, king safety (pawn shield, open
// files, attacks on the king's squares), pieces left hanging, passed pawns, and a mop-up term that
// drives a lone king to the edge so won endings get finished.

import { KING_TARGETS, KNIGHT_TARGETS, RAYS } from "../chess";
import { BISHOP, BLACK, Board, KING, KNIGHT, PAWN, QUEEN, ROOK } from "./board";

/** Piece values by type code (pawn .. king). */
export const VALUE = [0, 100, 320, 330, 500, 900, 0];

// Tables are written as seen from White with rank 8 on top (the usual diagram order).
// prettier-ignore
const PAWN_T = [
   0,  0,  0,  0,  0,  0,  0,  0,
  50, 50, 50, 50, 50, 50, 50, 50,
  10, 10, 20, 30, 30, 20, 10, 10,
   5,  5, 10, 25, 25, 10,  5,  5,
   0,  0,  0, 20, 20,  0,  0,  0,
   5, -5,-10,  0,  0,-10, -5,  5,
   5, 10, 10,-20,-20, 10, 10,  5,
   0,  0,  0,  0,  0,  0,  0,  0,
];
// prettier-ignore
const KNIGHT_T = [
  -50,-40,-30,-30,-30,-30,-40,-50,
  -40,-20,  0,  0,  0,  0,-20,-40,
  -30,  0, 10, 15, 15, 10,  0,-30,
  -30,  5, 15, 20, 20, 15,  5,-30,
  -30,  0, 15, 20, 20, 15,  0,-30,
  -30,  5, 10, 15, 15, 10,  5,-30,
  -40,-20,  0,  5,  5,  0,-20,-40,
  -50,-40,-30,-30,-30,-30,-40,-50,
];
// prettier-ignore
const BISHOP_T = [
  -20,-10,-10,-10,-10,-10,-10,-20,
  -10,  0,  0,  0,  0,  0,  0,-10,
  -10,  0,  5, 10, 10,  5,  0,-10,
  -10,  5,  5, 10, 10,  5,  5,-10,
  -10,  0, 10, 10, 10, 10,  0,-10,
  -10, 10, 10, 10, 10, 10, 10,-10,
  -10,  5,  0,  0,  0,  0,  5,-10,
  -20,-10,-10,-10,-10,-10,-10,-20,
];
// prettier-ignore
const ROOK_T = [
   0,  0,  0,  0,  0,  0,  0,  0,
   5, 10, 10, 10, 10, 10, 10,  5,
  -5,  0,  0,  0,  0,  0,  0, -5,
  -5,  0,  0,  0,  0,  0,  0, -5,
  -5,  0,  0,  0,  0,  0,  0, -5,
  -5,  0,  0,  0,  0,  0,  0, -5,
  -5,  0,  0,  0,  0,  0,  0, -5,
   0,  0,  0,  5,  5,  0,  0,  0,
];
// prettier-ignore
const QUEEN_T = [
  -20,-10,-10, -5, -5,-10,-10,-20,
  -10,  0,  0,  0,  0,  0,  0,-10,
  -10,  0,  5,  5,  5,  5,  0,-10,
   -5,  0,  5,  5,  5,  5,  0, -5,
    0,  0,  5,  5,  5,  5,  0, -5,
  -10,  5,  5,  5,  5,  5,  0,-10,
  -10,  0,  5,  0,  0,  0,  0,-10,
  -20,-10,-10, -5, -5,-10,-10,-20,
];
// prettier-ignore
const KING_MG_T = [
  -30,-40,-40,-50,-50,-40,-40,-30,
  -30,-40,-40,-50,-50,-40,-40,-30,
  -30,-40,-40,-50,-50,-40,-40,-30,
  -30,-40,-40,-50,-50,-40,-40,-30,
  -20,-30,-30,-40,-40,-30,-30,-20,
  -10,-20,-20,-20,-20,-20,-20,-10,
   20, 20,  0,  0,  0,  0, 20, 20,
   20, 30, 10,  0,  0, 10, 30, 20,
];
// prettier-ignore
const KING_EG_T = [
  -50,-40,-30,-20,-20,-30,-40,-50,
  -30,-20,-10,  0,  0,-10,-20,-30,
  -30,-10, 20, 30, 30, 20,-10,-30,
  -30,-10, 30, 40, 40, 30,-10,-30,
  -30,-10, 30, 40, 40, 30,-10,-30,
  -30,-10, 20, 30, 30, 20,-10,-30,
  -30,-30,  0,  0,  0,  0,-30,-30,
  -50,-30,-30,-30,-30,-30,-30,-50,
];

/** Index into a diagram-order table for a piece of `color` (0 white, 1 black) on `sq`. */
const tableIndex = (sq: number, color: number): number => (color === 0 ? (7 - (sq >> 3)) * 8 + (sq & 7) : sq);

const PST = [[], PAWN_T, KNIGHT_T, BISHOP_T, ROOK_T, QUEEN_T, KING_MG_T];
const PHASE_WEIGHT = [0, 0, 1, 1, 2, 4, 0];
const MAX_PHASE = 24;
const MOBILITY = [0, 0, 4, 4, 2, 1, 0];
const MOBILITY_BASE = [0, 0, 4, 6, 6, 12, 0];
const PASSED_BONUS = [0, 10, 15, 25, 40, 60, 90, 0];
const KING_ZONE_ATTACK = [0, 6, 16, 30, 48, 70, 95, 120, 145, 170];

/** Distance of a square from the centre (0 in the middle four squares, 6 in a corner). */
export function centreDistance(sq: number): number {
  const f = sq & 7;
  const r = sq >> 3;
  return Math.max(3 - f, f - 4) + Math.max(3 - r, r - 4);
}

// Scratch arrays, reused by every call (evaluation is not re-entrant).
const attCount = new Int8Array(128);
const minAttacker = new Int16Array(128);
const pawnCount = new Int8Array(16);
const pawnMinRank = new Int8Array(16);
const pawnMaxRank = new Int8Array(16);

function addAttack(color: number, sq: number, value: number): void {
  const i = color * 64 + sq;
  attCount[i] += 1;
  if (value < minAttacker[i]) minAttacker[i] = value;
}

/**
 * Evaluation from the side to move. With `naive` only material and piece-square tables count:
 * the view of a player who does not look at what is attacked (used for blunders).
 */
export function evaluate(b: Board, naive = false): number {
  const sq = b.sq;
  const mg = [0, 0];
  const eg = [0, 0];
  const material = [0, 0];
  const bishops = [0, 0];
  const queens = [0, 0];
  const pawns = [0, 0];
  let phase = 0;
  pawnCount.fill(0);
  pawnMinRank.fill(8);
  pawnMaxRank.fill(-1);

  for (let s = 0; s < 64; s++) {
    const code = sq[s];
    if (code === 0) continue;
    const c = code & BLACK ? 1 : 0;
    const t = code & 7;
    const idx = tableIndex(s, c);
    if (t === KING) {
      mg[c] += KING_MG_T[idx];
      eg[c] += KING_EG_T[idx];
      continue;
    }
    const v = VALUE[t] + PST[t][idx];
    mg[c] += v;
    eg[c] += v;
    material[c] += VALUE[t];
    phase += PHASE_WEIGHT[t];
    if (t === BISHOP) bishops[c] += 1;
    else if (t === QUEEN) queens[c] += 1;
    else if (t === PAWN) {
      pawns[c] += 1;
      const fi = c * 8 + (s & 7);
      pawnCount[fi] += 1;
      const r = s >> 3;
      if (r < pawnMinRank[fi]) pawnMinRank[fi] = r;
      if (r > pawnMaxRank[fi]) pawnMaxRank[fi] = r;
    }
  }
  if (phase > MAX_PHASE) phase = MAX_PHASE;
  const us = b.side;
  const them = us ^ 1;

  if (naive) {
    const white = (mg[0] * phase + eg[0] * (MAX_PHASE - phase)) / MAX_PHASE;
    const black = (mg[1] * phase + eg[1] * (MAX_PHASE - phase)) / MAX_PHASE;
    return Math.round(us === 0 ? white - black : black - white);
  }

  for (let c = 0; c < 2; c++) if (bishops[c] >= 2) {
    mg[c] += 30;
    eg[c] += 40;
  }

  // Passed pawns and rooks on open files.
  for (let s = 0; s < 64; s++) {
    const code = sq[s];
    const t = code & 7;
    if (t !== PAWN && t !== ROOK) continue;
    const c = code & BLACK ? 1 : 0;
    const f = s & 7;
    const r = s >> 3;
    if (t === ROOK) {
      if (pawnCount[c * 8 + f] === 0) {
        const open = pawnCount[(c ^ 1) * 8 + f] === 0;
        mg[c] += open ? 15 : 8;
        eg[c] += open ? 10 : 5;
      }
      continue;
    }
    let passed = true;
    for (let ff = Math.max(0, f - 1); ff <= Math.min(7, f + 1) && passed; ff++) {
      const ei = (c ^ 1) * 8 + ff;
      if (pawnCount[ei] === 0) continue;
      if (c === 0 ? pawnMaxRank[ei] > r : pawnMinRank[ei] < r) passed = false;
    }
    if (passed) {
      const steps = c === 0 ? r : 7 - r;
      mg[c] += PASSED_BONUS[steps] >> 1;
      eg[c] += PASSED_BONUS[steps];
    }
  }

  // Attack maps: mobility, king zone, hanging pieces.
  attCount.fill(0);
  minAttacker.fill(10000);
  for (let s = 0; s < 64; s++) {
    const code = sq[s];
    if (code === 0) continue;
    const c = code & BLACK ? 1 : 0;
    const t = code & 7;
    const v = t === KING ? 2000 : VALUE[t];
    if (t === PAWN) {
      const f = s & 7;
      const to = c === 0 ? s + 8 : s - 8;
      if (to >= 0 && to < 64) {
        if (f > 0) addAttack(c, to - 1, v);
        if (f < 7) addAttack(c, to + 1, v);
      }
    } else if (t === KNIGHT || t === KING) {
      const table = t === KNIGHT ? KNIGHT_TARGETS[s] : KING_TARGETS[s];
      let mob = 0;
      for (let i = 0; i < table.length; i++) {
        const to = table[i];
        addAttack(c, to, v);
        const target = sq[to];
        if (target === 0 || (target & BLACK ? 1 : 0) !== c) mob += 1;
      }
      if (t === KNIGHT) {
        mg[c] += (mob - MOBILITY_BASE[t]) * MOBILITY[t];
        eg[c] += (mob - MOBILITY_BASE[t]) * MOBILITY[t];
      }
    } else {
      const rays = RAYS[s];
      const first = t === BISHOP ? 4 : 0;
      const last = t === ROOK ? 4 : 8;
      let mob = 0;
      for (let d = first; d < last; d++) {
        const ray = rays[d];
        for (let i = 0; i < ray.length; i++) {
          const to = ray[i];
          addAttack(c, to, v);
          const target = sq[to];
          if (target === 0) {
            mob += 1;
            continue;
          }
          if ((target & BLACK ? 1 : 0) !== c) mob += 1;
          break;
        }
      }
      mg[c] += (mob - MOBILITY_BASE[t]) * MOBILITY[t];
      eg[c] += (mob - MOBILITY_BASE[t]) * MOBILITY[t];
    }
  }

  // King safety, middlegame only: pawn shield, open files next to the king, attacked king squares.
  for (let c = 0; c < 2; c++) {
    const k = b.king[c];
    if (k < 0) continue;
    const kf = k & 7;
    const kr = k >> 3;
    let safety = 0;
    const homeRank = c === 0 ? kr <= 1 : kr >= 6;
    for (let f = Math.max(0, kf - 1); f <= Math.min(7, kf + 1); f++) {
      const own = c * 8 + f;
      if (pawnCount[own] === 0) {
        safety -= pawnCount[(c ^ 1) * 8 + f] === 0 ? 25 : 15;
      } else if (homeRank) {
        const nearest = c === 0 ? pawnMinRank[own] - kr : kr - pawnMaxRank[own];
        if (nearest === 1) safety += 12;
        else if (nearest === 2) safety += 6;
      }
    }
    let zone = attCount[(c ^ 1) * 64 + k] > 0 ? 1 : 0;
    const around = KING_TARGETS[k];
    for (let i = 0; i < around.length; i++) if (attCount[(c ^ 1) * 64 + around[i]] > 0) zone += 1;
    safety -= (KING_ZONE_ATTACK[Math.min(zone, 9)] * (queens[c ^ 1] > 0 ? 2 : 1)) >> 1;
    mg[c] += safety;
  }

  // Pieces of the side to move that are attacked and not defended well enough. The side to move can
  // save one of them; the second one is lost.
  let worst = 0;
  let second = 0;
  for (let s = 0; s < 64; s++) {
    const code = sq[s];
    if (code === 0 || (code & BLACK ? 1 : 0) !== us) continue;
    const t = code & 7;
    if (t === KING) continue;
    const ti = them * 64 + s;
    if (attCount[ti] === 0) continue;
    let loss = 0;
    if (attCount[us * 64 + s] === 0) loss = VALUE[t];
    else if (minAttacker[ti] < VALUE[t]) loss = VALUE[t] - minAttacker[ti];
    if (loss > worst) {
      second = worst;
      worst = loss;
    } else if (loss > second) second = loss;
  }

  let score =
    ((mg[us] - mg[them]) * phase + (eg[us] - eg[them]) * (MAX_PHASE - phase)) / MAX_PHASE - (second * 3) / 4 + 10;

  // Mop-up: with a clear material lead against a side without pawns, push the enemy king to the
  // edge and bring the own king closer.
  const lead = material[us] - material[them];
  if (Math.abs(lead) >= 400) {
    const strong = lead > 0 ? us : them;
    const weak = strong ^ 1;
    if (pawns[weak] === 0) {
      const sk = b.king[strong];
      const wk = b.king[weak];
      if (sk >= 0 && wk >= 0) {
        const dist = Math.abs((sk & 7) - (wk & 7)) + Math.abs((sk >> 3) - (wk >> 3));
        const bonus = centreDistance(wk) * 12 + (14 - dist) * 5;
        score += strong === us ? bonus : -bonus;
      }
    }
  }
  return Math.round(score);
}
