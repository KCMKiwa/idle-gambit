// Iterative deepening alpha-beta (negamax, principal variation search) with quiescence on captures,
// a transposition table, check extension, MVV-LVA/SEE capture ordering, killer and history moves,
// mate scores that prefer faster mates, and draws by repetition, fifty moves and bare material.
//
// The search is time-sliced: `createSearch(...).step(maxNodes)` runs about `maxNodes` nodes and
// returns; the upper plies run as generators so the search can pause between any two subtrees of
// depth 2 or less. Everything is counted in nodes, never in time, so the same input always gives the
// same move however the work is sliced.

import type { Game, Move } from "../chess";
import { Board, F_CAPTURE, F_EP, PAWN, toMove } from "./board";
import { VALUE, evaluate } from "./evaluate";
import { see } from "./see";

export const MATE = 30000;
/** Scores beyond this (in absolute value) are mate scores. */
export const MATE_BOUND = MATE - 1000;
const INF = 32000;
const MAX_PLY = 100;
/** Nodes with at least this remaining depth run as generators (pause points). */
const GEN_DEPTH = 3;
const EXACT = 1;
const LOWER = 2;
const UPPER = 3;
/** Sentinel for `prepare`: the node needs its move loop. */
const SEARCH_ON = 99999;

/**
 * Default node budget of a search (the hint): about 335k nodes/s were measured on the dev machine,
 * so 0.2 to 0.4 s there and about one second in a browser three times slower.
 */
export const DEFAULT_NODES = 100_000;

export interface SearchOptions {
  /** Deepest iteration in plies (extensions come on top). Default: until the node budget is used. */
  maxDepth?: number;
  /** Node budget for the whole search. Default `DEFAULT_NODES`. */
  maxNodes?: number;
  /** Root moves scoring within this many centipawns of the best get exact scores in `lines`. */
  margin?: number;
  /** Root moves to leave out (unless that leaves none). */
  exclude?: readonly Move[];
  /** Centipawns added to a root move's score (human-like preferences). */
  rootBias?: (move: Move) => number;
}

export interface SearchLine {
  move: Move;
  /** Centipawns from the side to move (mate scores: `MATE - plies`). */
  score: number;
}

export interface SearchResult {
  /** Best move found, null when there is no legal move. */
  move: Move | null;
  score: number;
  /** Deepest fully searched iteration (a partly searched deeper one may have improved the move). */
  depth: number;
  nodes: number;
  /** Root moves with exact scores, best first: the best and every move within `margin` of it. */
  lines: SearchLine[];
  /** Forced mate found: moves until mate, positive when the side to move mates, negative when mated. */
  mate: number | null;
}

export interface Search {
  /** Runs about `maxNodes` more nodes; returns true once the search has finished. */
  step(maxNodes: number): boolean;
  readonly done: boolean;
  /** Nodes searched so far. */
  readonly nodes: number;
  /** Best result so far (final once `done`). */
  result(): SearchResult;
}

/** Moves to mate for a mate score, else null. */
export function mateDistance(score: number): number | null {
  if (score >= MATE_BOUND) return Math.ceil((MATE - score) / 2);
  if (score <= -MATE_BOUND) return -Math.ceil((MATE + score) / 2);
  return null;
}

/**
 * A board for the game's position after `ply` plies (default: the current position) that knows the
 * positions since the last irreversible move, for repetition detection.
 */
export function boardForGame(game: Game, ply: number = game.positions.length - 1): Board {
  const clock = game.clocks[ply];
  const board = Board.fromPosition(game.positions[ply], clock);
  const back = Math.min(clock, ply, 200);
  board.setHistory(game.positions.slice(ply - back, ply));
  return board;
}

export class Engine {
  readonly board: Board;
  nodes = 0;
  limit = Infinity;
  sliceEnd = Infinity;
  aborted = false;
  private readonly ttMask: number;
  private readonly ttLo: Int32Array;
  private readonly ttHi: Int32Array;
  private readonly ttMove: Int32Array;
  private readonly ttScore: Int16Array;
  private readonly ttDepth: Int8Array;
  private readonly ttFlag: Uint8Array;
  private readonly killers = new Int32Array(MAX_PLY * 2);
  private readonly history = new Int32Array(64 * 64);
  private readonly moves = new Int32Array(MAX_PLY * 256);
  private readonly order = new Int32Array(MAX_PLY * 256);
  // Results of `prepare` for the node being entered.
  private pDepth = 0;
  private pAlpha = 0;
  private pBeta = 0;
  private pEnd = 0;
  private pCheck = false;

  constructor(board: Board, ttBits = 16) {
    this.board = board;
    const size = 1 << ttBits;
    this.ttMask = size - 1;
    this.ttLo = new Int32Array(size);
    this.ttHi = new Int32Array(size);
    this.ttMove = new Int32Array(size);
    this.ttScore = new Int16Array(size);
    this.ttDepth = new Int8Array(size);
    this.ttFlag = new Uint8Array(size);
  }

  // ---------------------------------------------------------------------------- ordering

  private scoreMoves(start: number, end: number, ttMove: number, ply: number): void {
    const sq = this.board.sq;
    const k1 = this.killers[ply * 2];
    const k2 = this.killers[ply * 2 + 1];
    for (let i = start; i < end; i++) {
      const m = this.moves[i];
      let s: number;
      if (m === ttMove) s = 3_000_000;
      else if (m & F_CAPTURE) {
        const victim = m & F_EP ? PAWN : sq[(m >> 6) & 63] & 7;
        const attacker = sq[m & 63] & 7;
        const mvvLva = VALUE[victim] * 10 - VALUE[attacker] / 10;
        s = VALUE[attacker] > VALUE[victim] && see(this.board, m) < 0 ? -500_000 + mvvLva : 2_000_000 + mvvLva;
      } else if ((m >> 12) & 7) s = 1_900_000 + ((m >> 12) & 7);
      else if (m === k1) s = 1_000_000;
      else if (m === k2) s = 999_000;
      else s = this.history[m & 4095];
      this.order[i] = s;
    }
  }

  /** Swaps the best-ordered remaining move into slot i and returns it. */
  private pick(i: number, end: number): number {
    let bi = i;
    let bs = this.order[i];
    for (let j = i + 1; j < end; j++) {
      if (this.order[j] > bs) {
        bs = this.order[j];
        bi = j;
      }
    }
    if (bi !== i) {
      const m = this.moves[bi];
      this.moves[bi] = this.moves[i];
      this.moves[i] = m;
      this.order[bi] = this.order[i];
      this.order[i] = bs;
    }
    return this.moves[i];
  }

  private rememberCutoff(m: number, ply: number, depth: number): void {
    if (m & F_CAPTURE || (m >> 12) & 7) return;
    if (this.killers[ply * 2] !== m) {
      this.killers[ply * 2 + 1] = this.killers[ply * 2];
      this.killers[ply * 2] = m;
    }
    const h = (this.history[m & 4095] += depth * depth);
    if (h > 400_000) for (let i = 0; i < 4096; i++) this.history[i] >>= 1;
  }

  // ---------------------------------------------------------------------------- transposition table

  private store(depth: number, flag: number, score: number, move: number, ply: number): void {
    const b = this.board;
    const idx = b.lo & this.ttMask;
    let s = score;
    if (s >= MATE_BOUND) s += ply;
    else if (s <= -MATE_BOUND) s -= ply;
    this.ttLo[idx] = b.lo;
    this.ttHi[idx] = b.hi;
    this.ttMove[idx] = move;
    this.ttScore[idx] = s;
    this.ttDepth[idx] = depth;
    this.ttFlag[idx] = flag;
  }

  // ---------------------------------------------------------------------------- nodes

  /**
   * Everything a node does before its move loop. Returns the node's score when it is decided
   * without searching moves, else SEARCH_ON with the moves generated and the p* fields set.
   */
  private prepare(depth: number, alpha: number, beta: number, ply: number): number {
    const b = this.board;
    if (this.nodes >= this.limit) {
      this.aborted = true;
      return 0;
    }
    this.nodes += 1;
    if (b.half >= 100 || b.isRepetition() || b.insufficientMaterial()) return 0;
    if (alpha < -MATE + ply) alpha = -MATE + ply;
    if (beta > MATE - ply - 1) beta = MATE - ply - 1;
    if (alpha >= beta) return alpha;
    const check = b.inCheck();
    if (check && ply < MAX_PLY - 20) depth += 1;
    if (depth <= 0) {
      this.nodes -= 1;
      return this.quiesce(alpha, beta, ply);
    }
    if (ply >= MAX_PLY - 4) return evaluate(b);

    const idx = b.lo & this.ttMask;
    let ttMove = 0;
    if (this.ttLo[idx] === b.lo && this.ttHi[idx] === b.hi) {
      ttMove = this.ttMove[idx];
      if (this.ttDepth[idx] >= depth) {
        let s = this.ttScore[idx];
        if (s >= MATE_BOUND) s -= ply;
        else if (s <= -MATE_BOUND) s += ply;
        const flag = this.ttFlag[idx];
        if (flag === EXACT || (flag === LOWER && s >= beta) || (flag === UPPER && s <= alpha)) return s;
      }
    }
    const start = ply * 256;
    const end = b.generate(this.moves, start, false);
    this.scoreMoves(start, end, ttMove, ply);
    this.pDepth = depth;
    this.pAlpha = alpha;
    this.pBeta = beta;
    this.pEnd = end;
    this.pCheck = check;
    return SEARCH_ON;
  }

  /** Plain recursive node (subtrees too small to be worth a pause point). */
  node(depth: number, alpha: number, beta: number, ply: number): number {
    const pre = this.prepare(depth, alpha, beta, ply);
    if (pre !== SEARCH_ON) return pre;
    depth = this.pDepth;
    alpha = this.pAlpha;
    beta = this.pBeta;
    const end = this.pEnd;
    const check = this.pCheck;
    const alpha0 = alpha;
    const b = this.board;
    let best = -INF;
    let bestMove = 0;
    let legal = 0;
    for (let i = ply * 256; i < end; i++) {
      const m = this.pick(i, end);
      b.make(m);
      if (b.leftKingAttacked()) {
        b.unmake();
        continue;
      }
      legal += 1;
      let score: number;
      if (legal === 1) score = -this.node(depth - 1, -beta, -alpha, ply + 1);
      else {
        score = -this.node(depth - 1, -alpha - 1, -alpha, ply + 1);
        if (score > alpha && score < beta && !this.aborted) score = -this.node(depth - 1, -beta, -alpha, ply + 1);
      }
      b.unmake();
      if (this.aborted) return 0;
      if (score > best) {
        best = score;
        bestMove = m;
        if (score > alpha) {
          alpha = score;
          if (score >= beta) {
            this.rememberCutoff(m, ply, depth);
            break;
          }
        }
      }
    }
    return this.finish(legal, check, best, bestMove, alpha0, beta, depth, ply);
  }

  /** The same node as a generator: it pauses after a child when the slice's nodes are used up. */
  *nodeGen(depth: number, alpha: number, beta: number, ply: number): Generator<void, number, void> {
    const pre = this.prepare(depth, alpha, beta, ply);
    if (pre !== SEARCH_ON) return pre;
    depth = this.pDepth;
    alpha = this.pAlpha;
    beta = this.pBeta;
    const end = this.pEnd;
    const check = this.pCheck;
    const alpha0 = alpha;
    const b = this.board;
    let best = -INF;
    let bestMove = 0;
    let legal = 0;
    for (let i = ply * 256; i < end; i++) {
      const m = this.pick(i, end);
      b.make(m);
      if (b.leftKingAttacked()) {
        b.unmake();
        continue;
      }
      legal += 1;
      let score: number;
      if (legal === 1) score = -(yield* this.child(depth - 1, -beta, -alpha, ply + 1));
      else {
        score = -(yield* this.child(depth - 1, -alpha - 1, -alpha, ply + 1));
        if (score > alpha && score < beta && !this.aborted) {
          score = -(yield* this.child(depth - 1, -beta, -alpha, ply + 1));
        }
      }
      b.unmake();
      if (this.aborted) return 0;
      if (score > best) {
        best = score;
        bestMove = m;
        if (score > alpha) {
          alpha = score;
          if (score >= beta) {
            this.rememberCutoff(m, ply, depth);
            break;
          }
        }
      }
      if (this.nodes >= this.sliceEnd) yield;
    }
    return this.finish(legal, check, best, bestMove, alpha0, beta, depth, ply);
  }

  *child(depth: number, alpha: number, beta: number, ply: number): Generator<void, number, void> {
    if (depth >= GEN_DEPTH) return yield* this.nodeGen(depth, alpha, beta, ply);
    return this.node(depth, alpha, beta, ply);
  }

  private finish(
    legal: number,
    check: boolean,
    best: number,
    bestMove: number,
    alpha0: number,
    beta: number,
    depth: number,
    ply: number,
  ): number {
    if (legal === 0) return check ? -MATE + ply : 0;
    const flag = best >= beta ? LOWER : best > alpha0 ? EXACT : UPPER;
    this.store(depth, flag, best, bestMove, ply);
    return best;
  }

  /** Quiescence: stand pat or captures (all moves when in check). */
  quiesce(alpha: number, beta: number, ply: number): number {
    if (this.nodes >= this.limit) {
      this.aborted = true;
      return 0;
    }
    this.nodes += 1;
    const b = this.board;
    const check = b.inCheck();
    let best = -INF;
    let stand = -INF;
    if (!check) {
      // Stalemate is easy to overlook in a quiet position: check for it when only king and pawns are left.
      if (b.pieces[b.side] === 0 && !b.hasLegalMove()) return 0;
      stand = evaluate(b);
      if (stand >= beta || ply >= MAX_PLY - 2) return stand;
      if (stand > alpha) alpha = stand;
      best = stand;
    } else if (ply >= MAX_PLY - 2) return evaluate(b);

    const start = ply * 256;
    const end = b.generate(this.moves, start, !check);
    const sq = b.sq;
    for (let i = start; i < end; i++) {
      const m = this.moves[i];
      if (m & F_CAPTURE) {
        const victim = m & F_EP ? PAWN : sq[(m >> 6) & 63] & 7;
        this.order[i] = 100_000 + VALUE[victim] * 10 - VALUE[sq[m & 63] & 7] / 10 + ((m >> 12) & 7 ? 9000 : 0);
      } else this.order[i] = (m >> 12) & 7 ? 90_000 : 0;
    }
    let legal = 0;
    for (let i = start; i < end; i++) {
      const m = this.pick(i, end);
      if (!check && !((m >> 12) & 7)) {
        const victim = m & F_EP ? PAWN : sq[(m >> 6) & 63] & 7;
        if (stand + VALUE[victim] + 200 <= alpha) continue;
        if (VALUE[sq[m & 63] & 7] > VALUE[victim] && see(b, m) < 0) continue;
      }
      b.make(m);
      if (b.leftKingAttacked()) {
        b.unmake();
        continue;
      }
      legal += 1;
      const score = -this.quiesce(-beta, -alpha, ply + 1);
      b.unmake();
      if (this.aborted) return 0;
      if (score > best) {
        best = score;
        if (score > alpha) {
          alpha = score;
          if (score >= beta) break;
        }
      }
    }
    if (check && legal === 0) return -MATE + ply;
    return best;
  }
}

interface RootState {
  depth: number;
  lines: SearchLine[];
}

/** A time-sliced iterative deepening search of the game's current position. */
export function createSearch(game: Game, options: SearchOptions = {}): Search {
  return createBoardSearch(boardForGame(game), options);
}

/** `createSearch` on a prepared board (the board is used and changed during the search). */
export function createBoardSearch(board: Board, options: SearchOptions = {}): Search {
  const maxNodes = options.maxNodes ?? DEFAULT_NODES;
  const maxDepth = Math.max(1, Math.min(options.maxDepth ?? 64, 64));
  const margin = Math.max(0, options.margin ?? 0);
  const ttBits = Math.max(12, Math.min(18, Math.ceil(Math.log2(Math.max(4096, maxNodes / 2)))));
  const engine = new Engine(board, ttBits);
  engine.limit = maxNodes;

  const legal = board.legalMoves();
  const excluded = (m: number) => {
    const mv = toMove(m);
    return (options.exclude ?? []).some(
      (e) => e.from === mv.from && e.to === mv.to && (e.promotion ?? null) === (mv.promotion ?? null),
    );
  };
  let rootMoves = legal.filter((m) => !excluded(m));
  if (rootMoves.length === 0) rootMoves = legal;
  const bias = rootMoves.map((m) => (options.rootBias ? Math.round(options.rootBias(toMove(m))) : 0));

  const state: RootState = { depth: 0, lines: [] };
  let done = false;

  function* run(): Generator<void, void, void> {
    if (rootMoves.length === 0) return;
    // Root order: by bias first (all scores are equal before the first iteration).
    let order = rootMoves.map((_, i) => i).sort((a, b) => bias[b] - bias[a]);
    for (let depth = 1; depth <= maxDepth; depth++) {
      const scores: number[] = new Array(rootMoves.length).fill(-INF);
      const exact: boolean[] = new Array(rootMoves.length).fill(false);
      let best = -INF;
      let completed = 0;
      for (const i of order) {
        const floor = completed === 0 ? -INF : best - margin;
        const lo = floor === -INF ? -INF : floor - bias[i];
        board.make(rootMoves[i]);
        let score: number;
        if (completed === 0) score = -(yield* engine.child(depth - 1, -INF, INF, 1)) + bias[i];
        else {
          score = -(yield* engine.child(depth - 1, -lo - 1, -lo, 1)) + bias[i];
          if (score > floor && !engine.aborted) score = -(yield* engine.child(depth - 1, -INF, -lo, 1)) + bias[i];
        }
        board.unmake();
        if (engine.aborted) break;
        completed += 1;
        scores[i] = score;
        exact[i] = completed === 1 || score > floor;
        if (score > best) best = score;
        if (engine.nodes >= engine.sliceEnd) yield;
      }
      if (completed === 0) return;
      const ranked = order.slice(0, completed).sort((a, b) => scores[b] - scores[a]);
      state.lines = ranked
        .filter((i) => exact[i] && scores[i] >= best - margin)
        .map((i) => ({ move: toMove(rootMoves[i]), score: scores[i] }));
      if (engine.aborted) return;
      state.depth = depth;
      order = [...ranked, ...order.slice(completed)];
      const mate = mateDistance(best);
      if (mate !== null && Math.abs(mate) * 2 <= depth) return;
    }
  }

  const gen = run();
  return {
    step(slice: number): boolean {
      if (done) return true;
      engine.sliceEnd = engine.nodes + Math.max(1, slice);
      if (gen.next().done) done = true;
      return done;
    },
    get done() {
      return done;
    },
    get nodes() {
      return engine.nodes;
    },
    result(): SearchResult {
      const top = state.lines[0];
      return {
        move: top ? top.move : rootMoves.length ? toMove(rootMoves[0]) : null,
        score: top ? top.score : 0,
        depth: state.depth,
        nodes: engine.nodes,
        lines: state.lines.map((l) => ({ move: { ...l.move }, score: l.score })),
        mate: top ? mateDistance(top.score) : null,
      };
    },
  };
}

/** Steps a search until it has finished and returns its result. */
export function runToEnd(search: Search): SearchResult {
  while (!search.step(1_000_000)) {
    // keep stepping
  }
  return search.result();
}

/** Runs a search to the end in one go (tests, tools, and callers that may block). */
export function searchBest(game: Game, options: SearchOptions = {}): SearchResult {
  return runToEnd(createSearch(game, options));
}
