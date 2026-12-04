// Mutable board with make/unmake for the search. The rules engine in `src/lib/chess` is immutable
// and allocates a position per move; the search needs millions of moves, so it works on this
// board instead. Perft tests in `board.test.ts` check it against the rules engine.

import { KING_TARGETS, KNIGHT_TARGETS, RAYS, makePiece } from "../chess";
import type { Move, PieceType, Position, PromotionType } from "../chess";
import { mulberry32 } from "../puzzles/rng";

// Piece codes: type 1..6 (pawn, knight, bishop, rook, queen, king), plus 8 for black.
export const PAWN = 1;
export const KNIGHT = 2;
export const BISHOP = 3;
export const ROOK = 4;
export const QUEEN = 5;
export const KING = 6;
export const BLACK = 8;
const WP = PAWN;
const BP = PAWN | BLACK;

const TYPE_LETTERS = " pnbrqk";

// A move is an int: from (6 bits) | to << 6 | promotion type << 12 | flags.
export const F_CAPTURE = 1 << 16;
export const F_EP = 2 << 16;
export const F_CASTLE = 4 << 16;
export const F_DOUBLE = 8 << 16;
export const moveFrom = (m: number): number => m & 63;
export const moveTo = (m: number): number => (m >> 6) & 63;
export const movePromo = (m: number): number => (m >> 12) & 7;

// Castling bits.
const C_WK = 1;
const C_WQ = 2;
const C_BK = 4;
const C_BQ = 8;
const CASTLE_KEEP = new Int8Array(64).fill(15);
CASTLE_KEEP[0] = 15 & ~C_WQ;
CASTLE_KEEP[7] = 15 & ~C_WK;
CASTLE_KEEP[56] = 15 & ~C_BQ;
CASTLE_KEEP[63] = 15 & ~C_BK;

// Zobrist keys, two 32-bit halves (low half indexes the table, both halves compare).
const zrng = mulberry32(0x1d1e6a3b);
const rand32 = (): number => (zrng() * 4294967296) | 0;
const Z_PIECE_LO = new Int32Array(16 * 64).map(rand32);
const Z_PIECE_HI = new Int32Array(16 * 64).map(rand32);
const Z_CASTLE_LO = new Int32Array(16).map(rand32);
const Z_CASTLE_HI = new Int32Array(16).map(rand32);
const Z_EP_LO = new Int32Array(8).map(rand32);
const Z_EP_HI = new Int32Array(8).map(rand32);
const Z_SIDE_LO = rand32();
const Z_SIDE_HI = rand32();

const STACK = 1024;
const SLIDER_DIRS = [
  [],
  [],
  [],
  [4, 5, 6, 7], // bishop
  [0, 1, 2, 3], // rook
  [0, 1, 2, 3, 4, 5, 6, 7], // queen
];

export class Board {
  /** Piece codes per square (a1 = 0). */
  readonly sq = new Int8Array(64);
  /** 0 = white to move, 1 = black. */
  side = 0;
  castle = 0;
  /** En passant target square or -1 (set after every double step, like the rules engine). */
  ep = -1;
  /** Half-move clock. */
  half = 0;
  /** King squares by colour (-1 if there is none). */
  readonly king = new Int8Array([-1, -1]);
  lo = 0;
  hi = 0;
  private pieceLo = 0;
  private pieceHi = 0;

  private sp = 0;
  private readonly sMove = new Int32Array(STACK);
  private readonly sCap = new Int8Array(STACK);
  private readonly sCastle = new Int8Array(STACK);
  private readonly sEp = new Int8Array(STACK);
  private readonly sHalf = new Int16Array(STACK);
  private readonly sPLo = new Int32Array(STACK);
  private readonly sPHi = new Int32Array(STACK);
  /** Hashes of the positions so far (game history and search path); the last is the current one. */
  private readonly hLo = new Int32Array(STACK);
  private readonly hHi = new Int32Array(STACK);
  private hLen = 0;
  /** Knights, bishops, rooks and queens per colour. */
  readonly pieces = new Int8Array(2);

  static fromPosition(pos: Position, halfmoveClock = 0): Board {
    const b = new Board();
    b.load(pos, halfmoveClock);
    return b;
  }

  load(pos: Position, halfmoveClock = 0): void {
    this.sq.fill(0);
    this.king[0] = -1;
    this.king[1] = -1;
    this.pieces[0] = 0;
    this.pieces[1] = 0;
    for (let s = 0; s < 64; s++) {
      const p = pos.board[s];
      if (!p) continue;
      const code = TYPE_LETTERS.indexOf(p.type) | (p.color === "b" ? BLACK : 0);
      this.sq[s] = code;
      if (p.type === "k") this.king[p.color === "w" ? 0 : 1] = s;
      else if (p.type !== "p") this.pieces[p.color === "w" ? 0 : 1] += 1;
    }
    this.side = pos.turn === "w" ? 0 : 1;
    const c = pos.castling;
    this.castle = (c.wK ? C_WK : 0) | (c.wQ ? C_WQ : 0) | (c.bK ? C_BK : 0) | (c.bQ ? C_BQ : 0);
    this.ep = pos.epSquare ?? -1;
    this.half = halfmoveClock;
    this.sp = 0;
    this.pieceLo = 0;
    this.pieceHi = 0;
    for (let s = 0; s < 64; s++) {
      const code = this.sq[s];
      if (code) {
        this.pieceLo ^= Z_PIECE_LO[code * 64 + s];
        this.pieceHi ^= Z_PIECE_HI[code * 64 + s];
      }
    }
    this.rehash();
    this.hLen = 0;
    this.pushHistory();
  }

  /** Adds earlier positions (oldest first) for repetition detection; call right after `load`. */
  setHistory(positions: readonly Position[]): void {
    const current = { lo: this.lo, hi: this.hi };
    this.hLen = 0;
    const tmp = new Board();
    for (const p of positions) {
      tmp.load(p);
      this.hLo[this.hLen] = tmp.lo;
      this.hHi[this.hLen] = tmp.hi;
      this.hLen += 1;
    }
    this.hLo[this.hLen] = current.lo;
    this.hHi[this.hLen] = current.hi;
    this.hLen += 1;
  }

  toPosition(): Position {
    const board: Position["board"] = new Array(64).fill(null);
    for (let s = 0; s < 64; s++) {
      const code = this.sq[s];
      if (code) board[s] = makePiece(code & BLACK ? "b" : "w", TYPE_LETTERS[code & 7] as PieceType);
    }
    return {
      board,
      turn: this.side === 0 ? "w" : "b",
      castling: {
        wK: (this.castle & C_WK) !== 0,
        wQ: (this.castle & C_WQ) !== 0,
        bK: (this.castle & C_BK) !== 0,
        bQ: (this.castle & C_BQ) !== 0,
      },
      epSquare: this.ep < 0 ? null : this.ep,
    };
  }

  private pushHistory(): void {
    this.hLo[this.hLen] = this.lo;
    this.hHi[this.hLen] = this.hi;
    this.hLen += 1;
  }

  /** The en passant square counts for the hash only when an enemy pawn stands next to the pawn. */
  private epHashed(): boolean {
    if (this.ep < 0) return false;
    const pawnSq = this.side === 0 ? this.ep - 8 : this.ep + 8;
    const mine = this.side === 0 ? WP : BP;
    const f = pawnSq & 7;
    return (f > 0 && this.sq[pawnSq - 1] === mine) || (f < 7 && this.sq[pawnSq + 1] === mine);
  }

  private rehash(): void {
    let lo = this.pieceLo ^ Z_CASTLE_LO[this.castle];
    let hi = this.pieceHi ^ Z_CASTLE_HI[this.castle];
    if (this.side) {
      lo ^= Z_SIDE_LO;
      hi ^= Z_SIDE_HI;
    }
    if (this.epHashed()) {
      lo ^= Z_EP_LO[this.ep & 7];
      hi ^= Z_EP_HI[this.ep & 7];
    }
    this.lo = lo;
    this.hi = hi;
  }

  /** The current position occurred before since the last irreversible move. */
  isRepetition(): boolean {
    const last = this.hLen - 1;
    const stop = Math.max(0, last - this.half);
    for (let i = last - 2; i >= stop; i -= 2) {
      if (this.hLo[i] === this.lo && this.hHi[i] === this.hi) return true;
    }
    return false;
  }

  // ------------------------------------------------------------------------------- attacks

  isAttacked(s: number, by: number): boolean {
    const sq = this.sq;
    const f = s & 7;
    if (by === 0) {
      if (f > 0 && s >= 9 && sq[s - 9] === WP) return true;
      if (f < 7 && s >= 7 && sq[s - 7] === WP) return true;
    } else {
      if (f < 7 && s + 9 < 64 && sq[s + 9] === BP) return true;
      if (f > 0 && s + 7 < 64 && sq[s + 7] === BP) return true;
    }
    const bit = by ? BLACK : 0;
    const kn = KNIGHT_TARGETS[s];
    for (let i = 0; i < kn.length; i++) if (sq[kn[i]] === (KNIGHT | bit)) return true;
    const kg = KING_TARGETS[s];
    for (let i = 0; i < kg.length; i++) if (sq[kg[i]] === (KING | bit)) return true;
    const rays = RAYS[s];
    for (let d = 0; d < 8; d++) {
      const ray = rays[d];
      for (let i = 0; i < ray.length; i++) {
        const code = sq[ray[i]];
        if (code === 0) continue;
        if ((code & BLACK) === bit) {
          const t = code & 7;
          if (t === QUEEN || (d < 4 ? t === ROOK : t === BISHOP)) return true;
        }
        break;
      }
    }
    return false;
  }

  /** The side to move is in check. */
  inCheck(): boolean {
    const k = this.king[this.side];
    return k >= 0 && this.isAttacked(k, this.side ^ 1);
  }

  /** The side that just moved left its own king attacked (the last move was illegal). */
  leftKingAttacked(): boolean {
    const k = this.king[this.side ^ 1];
    return k >= 0 && this.isAttacked(k, this.side);
  }

  // ------------------------------------------------------------------------------- moves

  /**
   * Pseudo-legal moves of the side to move written to `out` from index `n`; returns the new end.
   * `tactical` limits them to captures and queen promotions (for the quiescence search).
   */
  generate(out: Int32Array, n: number, tactical: boolean): number {
    const sq = this.sq;
    const us = this.side;
    const bit = us ? BLACK : 0;
    for (let from = 0; from < 64; from++) {
      const code = sq[from];
      if (code === 0 || (code & BLACK) !== bit) continue;
      const t = code & 7;
      if (t === PAWN) {
        n = this.pawnMoves(out, n, from, tactical);
      } else if (t === KNIGHT || t === KING) {
        const table = t === KNIGHT ? KNIGHT_TARGETS[from] : KING_TARGETS[from];
        for (let i = 0; i < table.length; i++) {
          const to = table[i];
          const target = sq[to];
          if (target === 0) {
            if (!tactical) out[n++] = from | (to << 6);
          } else if ((target & BLACK) !== bit) {
            out[n++] = from | (to << 6) | F_CAPTURE;
          }
        }
        if (t === KING && !tactical) n = this.castleMoves(out, n, from);
      } else {
        const dirs = SLIDER_DIRS[t];
        const rays = RAYS[from];
        for (let di = 0; di < dirs.length; di++) {
          const ray = rays[dirs[di]];
          for (let i = 0; i < ray.length; i++) {
            const to = ray[i];
            const target = sq[to];
            if (target === 0) {
              if (!tactical) out[n++] = from | (to << 6);
              continue;
            }
            if ((target & BLACK) !== bit) out[n++] = from | (to << 6) | F_CAPTURE;
            break;
          }
        }
      }
    }
    return n;
  }

  private pawnMoves(out: Int32Array, n: number, from: number, tactical: boolean): number {
    const sq = this.sq;
    const us = this.side;
    const dir = us === 0 ? 8 : -8;
    const lastRank = us === 0 ? 7 : 0;
    const startRank = us === 0 ? 1 : 6;
    const f = from & 7;
    const one = from + dir;
    const promo = one >> 3 === lastRank;
    for (let df = -1; df <= 1; df += 2) {
      if (f + df < 0 || f + df > 7) continue;
      const to = one + df;
      const target = sq[to];
      if (target !== 0 && (target & BLACK) !== (us ? BLACK : 0)) {
        if (promo) n = this.promotions(out, n, from | (to << 6) | F_CAPTURE, tactical);
        else out[n++] = from | (to << 6) | F_CAPTURE;
      } else if (target === 0 && to === this.ep) {
        out[n++] = from | (to << 6) | F_CAPTURE | F_EP;
      }
    }
    if (sq[one] === 0) {
      if (promo) n = this.promotions(out, n, from | (one << 6), tactical);
      else if (!tactical) {
        out[n++] = from | (one << 6);
        const two = one + dir;
        if (from >> 3 === startRank && sq[two] === 0) out[n++] = from | (two << 6) | F_DOUBLE;
      }
    }
    return n;
  }

  private promotions(out: Int32Array, n: number, base: number, tactical: boolean): number {
    out[n++] = base | (QUEEN << 12);
    if (!tactical) {
      out[n++] = base | (KNIGHT << 12);
      out[n++] = base | (ROOK << 12);
      out[n++] = base | (BISHOP << 12);
    }
    return n;
  }

  private castleMoves(out: Int32Array, n: number, from: number): number {
    const sq = this.sq;
    const us = this.side;
    const them = us ^ 1;
    const home = us === 0 ? 4 : 60;
    if (from !== home) return n;
    const rook = ROOK | (us ? BLACK : 0);
    const kRight = us === 0 ? C_WK : C_BK;
    const qRight = us === 0 ? C_WQ : C_BQ;
    if (
      this.castle & kRight &&
      sq[home + 1] === 0 &&
      sq[home + 2] === 0 &&
      sq[home + 3] === rook &&
      !this.isAttacked(home, them) &&
      !this.isAttacked(home + 1, them) &&
      !this.isAttacked(home + 2, them)
    ) {
      out[n++] = from | ((home + 2) << 6) | F_CASTLE;
    }
    if (
      this.castle & qRight &&
      sq[home - 1] === 0 &&
      sq[home - 2] === 0 &&
      sq[home - 3] === 0 &&
      sq[home - 4] === rook &&
      !this.isAttacked(home, them) &&
      !this.isAttacked(home - 1, them) &&
      !this.isAttacked(home - 2, them)
    ) {
      out[n++] = from | ((home - 2) << 6) | F_CASTLE;
    }
    return n;
  }

  /** Plays a pseudo-legal move. Check `leftKingAttacked()` afterwards for legality. */
  make(m: number): void {
    const sq = this.sq;
    const from = m & 63;
    const to = (m >> 6) & 63;
    const code = sq[from];
    const us = this.side;
    const sp = this.sp++;
    this.sMove[sp] = m;
    this.sCastle[sp] = this.castle;
    this.sEp[sp] = this.ep;
    this.sHalf[sp] = this.half;
    this.sPLo[sp] = this.pieceLo;
    this.sPHi[sp] = this.pieceHi;

    let lo = this.pieceLo ^ Z_PIECE_LO[code * 64 + from];
    let hi = this.pieceHi ^ Z_PIECE_HI[code * 64 + from];
    let captured = 0;
    if (m & F_EP) {
      const capSq = us === 0 ? to - 8 : to + 8;
      captured = sq[capSq];
      sq[capSq] = 0;
      lo ^= Z_PIECE_LO[captured * 64 + capSq];
      hi ^= Z_PIECE_HI[captured * 64 + capSq];
    } else {
      captured = sq[to];
      if (captured) {
        lo ^= Z_PIECE_LO[captured * 64 + to];
        hi ^= Z_PIECE_HI[captured * 64 + to];
      }
    }
    this.sCap[sp] = captured;
    if (captured && (captured & 7) !== PAWN) this.pieces[us ^ 1] -= 1;
    const promo = (m >> 12) & 7;
    const placed = promo ? promo | (us ? BLACK : 0) : code;
    if (promo) this.pieces[us] += 1;
    sq[to] = placed;
    sq[from] = 0;
    lo ^= Z_PIECE_LO[placed * 64 + to];
    hi ^= Z_PIECE_HI[placed * 64 + to];

    const type = code & 7;
    if (type === KING) {
      this.king[us] = to;
      this.castle &= us === 0 ? ~(C_WK | C_WQ) : ~(C_BK | C_BQ);
      if (m & F_CASTLE) {
        const rFrom = to > from ? to + 1 : to - 2;
        const rTo = to > from ? to - 1 : to + 1;
        const rook = sq[rFrom];
        sq[rTo] = rook;
        sq[rFrom] = 0;
        lo ^= Z_PIECE_LO[rook * 64 + rFrom] ^ Z_PIECE_LO[rook * 64 + rTo];
        hi ^= Z_PIECE_HI[rook * 64 + rFrom] ^ Z_PIECE_HI[rook * 64 + rTo];
      }
    }
    this.castle &= CASTLE_KEEP[from] & CASTLE_KEEP[to];
    this.ep = m & F_DOUBLE ? (from + to) >> 1 : -1;
    this.half = type === PAWN || captured ? 0 : this.half + 1;
    this.side = us ^ 1;
    this.pieceLo = lo;
    this.pieceHi = hi;
    this.rehash();
    this.pushHistory();
  }

  unmake(): void {
    const sp = --this.sp;
    const m = this.sMove[sp];
    const sq = this.sq;
    const from = m & 63;
    const to = (m >> 6) & 63;
    const us = this.side ^ 1;
    const moved = sq[to];
    const piece = (m >> 12) & 7 ? PAWN | (us ? BLACK : 0) : moved;
    sq[from] = piece;
    const captured = this.sCap[sp];
    if (captured && (captured & 7) !== PAWN) this.pieces[us ^ 1] += 1;
    if ((m >> 12) & 7) this.pieces[us] -= 1;
    if (m & F_EP) {
      sq[to] = 0;
      sq[us === 0 ? to - 8 : to + 8] = captured;
    } else {
      sq[to] = captured;
    }
    if ((piece & 7) === KING) {
      this.king[us] = from;
      if (m & F_CASTLE) {
        const rFrom = to > from ? to + 1 : to - 2;
        const rTo = to > from ? to - 1 : to + 1;
        sq[rFrom] = sq[rTo];
        sq[rTo] = 0;
      }
    }
    this.side = us;
    this.castle = this.sCastle[sp];
    this.ep = this.sEp[sp];
    this.half = this.sHalf[sp];
    this.pieceLo = this.sPLo[sp];
    this.pieceHi = this.sPHi[sp];
    this.hLen -= 1;
    this.lo = this.hLo[this.hLen - 1];
    this.hi = this.hHi[this.hLen - 1];
  }

  /** Plays a move if it is legal; returns false (board unchanged) otherwise. */
  makeLegal(m: number): boolean {
    this.make(m);
    if (this.leftKingAttacked()) {
      this.unmake();
      return false;
    }
    return true;
  }

  /** The side to move has at least one legal move. */
  hasLegalMove(): boolean {
    const buf = new Int32Array(256);
    const n = this.generate(buf, 0, false);
    for (let i = 0; i < n; i++) {
      if (this.makeLegal(buf[i])) {
        this.unmake();
        return true;
      }
    }
    return false;
  }

  /** Legal moves of the side to move. */
  legalMoves(): number[] {
    const buf = new Int32Array(256);
    const n = this.generate(buf, 0, false);
    const out: number[] = [];
    for (let i = 0; i < n; i++) {
      if (this.makeLegal(buf[i])) {
        this.unmake();
        out.push(buf[i]);
      }
    }
    return out;
  }

  /** Neither side can mate: bare kings, or one minor piece, or bishops all on one colour. */
  insufficientMaterial(): boolean {
    let minors = 0;
    let knights = 0;
    let light = 0;
    let dark = 0;
    for (let s = 0; s < 64; s++) {
      const t = this.sq[s] & 7;
      if (t === 0 || t === KING) continue;
      if (t === PAWN || t === ROOK || t === QUEEN) return false;
      minors += 1;
      if (t === KNIGHT) knights += 1;
      else if (((s & 7) + (s >> 3)) % 2 === 1) light += 1;
      else dark += 1;
    }
    return minors <= 1 || (knights === 0 && (light === 0 || dark === 0));
  }
}

const PROMO_TYPES: Record<number, PromotionType> = { [KNIGHT]: "n", [BISHOP]: "b", [ROOK]: "r", [QUEEN]: "q" };

/** Board move int → rules-engine move. */
export function toMove(m: number): Move {
  const move: Move = { from: m & 63, to: (m >> 6) & 63 };
  const promo = (m >> 12) & 7;
  if (promo) move.promotion = PROMO_TYPES[promo];
  return move;
}

/** The legal board move equal to a rules-engine move, or 0. */
export function fromMove(board: Board, move: Move): number {
  for (const m of board.legalMoves()) {
    if ((m & 63) !== move.from || ((m >> 6) & 63) !== move.to) continue;
    const promo = (m >> 12) & 7;
    if ((promo ? PROMO_TYPES[promo] : undefined) === (move.promotion ?? (promo ? "q" : undefined))) return m;
  }
  return 0;
}

/** Leaf count of the legal move tree (perft) on the fast board. */
export function perftBoard(board: Board, depth: number): number {
  if (depth === 0) return 1;
  const buf = new Int32Array(256);
  const n = board.generate(buf, 0, false);
  let total = 0;
  for (let i = 0; i < n; i++) {
    if (!board.makeLegal(buf[i])) continue;
    total += depth === 1 ? 1 : perftBoard(board, depth - 1);
    board.unmake();
  }
  return total;
}
