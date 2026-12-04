// Static exchange evaluation: the material result of a capture sequence on one square when both
// sides always recapture with their cheapest piece (and may stop when that is better for them).

import { KING_TARGETS, KNIGHT_TARGETS, RAYS } from "../chess";
import { BISHOP, BLACK, Board, F_EP, KING, KNIGHT, PAWN, QUEEN, ROOK } from "./board";
import { VALUE } from "./evaluate";

const SEE_VALUE = [0, 100, 320, 330, 500, 900, 20000];
const removed = new Uint8Array(64);
const gain = new Int32Array(40);

/** Square of the cheapest piece of `side` attacking `to`, ignoring removed squares; -1 if none. */
function leastAttacker(b: Board, to: number, side: number): number {
  const sq = b.sq;
  const bit = side ? BLACK : 0;
  const f = to & 7;
  if (side === 0) {
    if (f > 0 && to >= 9 && sq[to - 9] === PAWN && !removed[to - 9]) return to - 9;
    if (f < 7 && to >= 7 && sq[to - 7] === PAWN && !removed[to - 7]) return to - 7;
  } else {
    if (f < 7 && to + 9 < 64 && sq[to + 9] === (PAWN | BLACK) && !removed[to + 9]) return to + 9;
    if (f > 0 && to + 7 < 64 && sq[to + 7] === (PAWN | BLACK) && !removed[to + 7]) return to + 7;
  }
  const kn = KNIGHT_TARGETS[to];
  for (let i = 0; i < kn.length; i++) if (sq[kn[i]] === (KNIGHT | bit) && !removed[kn[i]]) return kn[i];
  let bishop = -1;
  let rook = -1;
  let queen = -1;
  const rays = RAYS[to];
  for (let d = 0; d < 8; d++) {
    const ray = rays[d];
    for (let i = 0; i < ray.length; i++) {
      const s = ray[i];
      const code = sq[s];
      if (code === 0 || removed[s]) continue;
      if ((code & BLACK) === bit) {
        const t = code & 7;
        if (t === QUEEN && queen < 0) queen = s;
        else if (d < 4 && t === ROOK && rook < 0) rook = s;
        else if (d >= 4 && t === BISHOP && bishop < 0) bishop = s;
      }
      break;
    }
  }
  if (bishop >= 0) return bishop;
  if (rook >= 0) return rook;
  if (queen >= 0) return queen;
  const kg = KING_TARGETS[to];
  for (let i = 0; i < kg.length; i++) if (sq[kg[i]] === (KING | bit) && !removed[kg[i]]) return kg[i];
  return -1;
}

/** Material gain of capture `m` (a board move) for the side making it, in centipawns. */
export function see(b: Board, m: number): number {
  const sq = b.sq;
  const from = m & 63;
  const to = (m >> 6) & 63;
  const mover = sq[from];
  const promo = (m >> 12) & 7;
  removed.fill(0);
  let d = 0;
  if (m & F_EP) {
    gain[0] = VALUE[PAWN];
    removed[mover & BLACK ? to + 8 : to - 8] = 1;
  } else {
    gain[0] = VALUE[sq[to] & 7];
  }
  let attackerValue = SEE_VALUE[mover & 7];
  if (promo) {
    gain[0] += VALUE[promo] - VALUE[PAWN];
    attackerValue = SEE_VALUE[promo];
  }
  removed[from] = 1;
  let side = mover & BLACK ? 0 : 1;
  for (;;) {
    d += 1;
    // What the other side nets if it recaptures now (used only if it has a recapture).
    gain[d] = attackerValue - gain[d - 1];
    const a = leastAttacker(b, to, side);
    if (a < 0) break;
    attackerValue = SEE_VALUE[sq[a] & 7];
    removed[a] = 1;
    side ^= 1;
    if (d >= 38) break;
  }
  while (--d) gain[d - 1] = -Math.max(-gain[d - 1], gain[d]);
  return gain[0];
}

/** Cheapest attacker of `side` on `to` (exported for the analysis), -1 if none. */
export function cheapestAttacker(b: Board, to: number, side: number): number {
  removed.fill(0);
  return leastAttacker(b, to, side);
}
