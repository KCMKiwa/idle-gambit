#!/usr/bin/env node
// Self-play between bot levels (dev tool, not shipped).
//
//   node tools/bot/match.mjs b1000 b900 [--games 100] [--seed 1] [--workers 4] [--max-plies 400]
//   node tools/bot/match.mjs --ladder [--games 100]     every level against the next one
//   add --stats for behaviour statistics (slower: a reference search for every move)
//   --set b1000.depth=3,b900.hang=0.1   try other profile numbers without editing the source
//
// Games are seeded (game i uses seeds derived from --seed and i) and alternate colours. Prints
// wins/draws/losses of the first level, its score, the Elo difference that score implies with a
// 95 % interval, and per level how often a move hangs a piece and how often a one-move tactic
// (mate in one, a free capture) is missed.

import os from "node:os";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { fileURLToPath } from "node:url";
import { loadLib, loadModule } from "./load.mjs";
import { applyOverrides, eloFromResults } from "./stats.mjs";

const LEVELS = ["b400", "b600", "b800", "b900", "b1000"];

function parseArgs(argv) {
  const opts = { games: 100, seed: 1, workers: Math.max(1, os.cpus().length), maxPlies: 400, ladder: false, levels: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--games") opts.games = Number(argv[++i]);
    else if (a === "--seed") opts.seed = Number(argv[++i]);
    else if (a === "--workers") opts.workers = Number(argv[++i]);
    else if (a === "--max-plies") opts.maxPlies = Number(argv[++i]);
    else if (a === "--ladder") opts.ladder = true;
    else if (a === "--json") opts.json = true;
    else if (a === "--stats") opts.stats = true;
    else if (a === "--set") opts.set = argv[++i];
    else opts.levels.push(a);
  }
  return opts;
}

// ------------------------------------------------------------------------------------- worker

function playGames({ a, b, indices, seed, maxPlies, opts }) {
  const chess = loadLib("chess");
  const bot = loadLib("bot");
  applyOverrides(bot.BOTS, opts.set);
  const { mulberry32 } = loadModule("puzzles/rng");
  const { Board, F_CAPTURE, F_EP, PAWN, KING } = loadModule("bot/board");
  const { see } = loadModule("bot/see");
  const { VALUE } = loadModule("bot/evaluate");

  const REFERENCE = { maxDepth: 4, maxNodes: 60_000 };
  const seeOf = (board, move) => {
    const m = board.legalMoves().find((x) => (x & 63) === move.from && ((x >> 6) & 63) === move.to);
    return m === undefined ? 0 : see(board, m);
  };
  const blank = () => ({ moves: 0, judged: 0, hangs: 0, chances: 0, missed: 0, reasons: {}, ms: 0, maxMs: 0 });
  const stats = { [a]: blank(), [b]: blank() };
  const games = [];

  /** Largest material the side to move can win with one capture (SEE), counting pieces only. */
  const bestWin = (board) => {
    let best = 0;
    for (const m of board.legalMoves()) {
      if (!(m & F_CAPTURE)) continue;
      const victim = m & F_EP ? PAWN : board.sq[(m >> 6) & 63] & 7;
      if (victim === KING || VALUE[victim] < 300) continue;
      best = Math.max(best, see(board, m));
    }
    return best;
  };

  for (const i of indices) {
    const aWhite = i % 2 === 0;
    const rngs = { [a]: mulberry32(seed * 7919 + i * 2 + 1), [b]: mulberry32(seed * 7919 + i * 2 + 2) };
    let game = chess.createGame();
    while (chess.gameStatus(game).state === "playing" && game.moves.length < maxPlies) {
      const id = (game.position.turn === "w") === aWhite ? a : b;
      const st = stats[id];
      const t0 = performance.now();
      const { move, reason } = bot.chooseMove(game, id, rngs[id]);
      const ms = performance.now() - t0;
      st.ms += ms;
      st.maxMs = Math.max(st.maxMs, ms);
      st.moves += 1;
      st.reasons[reason] = (st.reasons[reason] ?? 0) + 1;
      if (reason !== "book" && opts.stats) {
        // Compare with the reference search (b1000's search without its weaknesses).
        st.judged += 1;
        const ref = bot.searchBest(game, REFERENCE).move;
        const same = ref.from === move.from && ref.to === move.to && ref.promotion === move.promotion;
        const before = Board.fromPosition(game.position);
        const refBoard = Board.fromPosition(chess.playMove(game, ref).position);
        const tactic = chess.toSan(game.position, ref).endsWith("#") || (before.sq[ref.to] !== 0 && seeOf(before, ref) >= 200);
        if (tactic) {
          st.chances += 1;
          if (!same) st.missed += 1;
        }
        const after = Board.fromPosition(chess.playMove(game, move).position);
        if (!same && bestWin(after) >= 200 && bestWin(refBoard) < 200) st.hangs += 1;
      }
      game = chess.playMove(game, move);
    }
    const status = chess.gameStatus(game);
    let result = "1/2";
    if (status.state === "checkmate") result = status.winner === "w" ? "1-0" : "0-1";
    const aScore = result === "1/2" ? 0.5 : (result === "1-0") === aWhite ? 1 : 0;
    games.push({ i, aWhite, result, aScore, plies: game.moves.length, end: game.moves.length >= maxPlies ? "maxPlies" : status.state });
  }
  return { games, stats };
}

if (!isMainThread) {
  parentPort.postMessage(playGames(workerData));
}

// ------------------------------------------------------------------------------------- main

function runMatch(a, b, opts) {
  const workers = Math.min(opts.workers, opts.games);
  const jobs = [];
  for (let w = 0; w < workers; w++) {
    const indices = [];
    for (let i = w; i < opts.games; i += workers) indices.push(i);
    jobs.push(
      new Promise((resolve, reject) => {
        const worker = new Worker(fileURLToPath(import.meta.url), {
          workerData: { a, b, indices, seed: opts.seed, maxPlies: opts.maxPlies, opts: { stats: opts.stats, set: opts.set } },
        });
        worker.once("message", resolve);
        worker.once("error", reject);
      }),
    );
  }
  return Promise.all(jobs).then((parts) => {
    const games = parts.flatMap((p) => p.games).sort((x, y) => x.i - y.i);
    const stats = {};
    for (const p of parts) {
      for (const [id, s] of Object.entries(p.stats)) {
        const t = (stats[id] ??= { moves: 0, judged: 0, hangs: 0, chances: 0, missed: 0, reasons: {}, ms: 0, maxMs: 0 });
        for (const k of ["moves", "judged", "hangs", "chances", "missed", "ms"]) t[k] += s[k];
        t.maxMs = Math.max(t.maxMs, s.maxMs);
        for (const [r, n] of Object.entries(s.reasons)) t.reasons[r] = (t.reasons[r] ?? 0) + n;
      }
    }
    const wins = games.filter((g) => g.aScore === 1).length;
    const losses = games.filter((g) => g.aScore === 0).length;
    const draws = games.length - wins - losses;
    const ends = {};
    for (const g of games) ends[g.end] = (ends[g.end] ?? 0) + 1;
    return { a, b, wins, draws, losses, ...eloFromResults(wins, draws, losses), ends, stats, avgPlies: games.reduce((s, g) => s + g.plies, 0) / games.length };
  });
}

function printMatch(r) {
  const pct = (x) => `${(100 * x).toFixed(1)} %`;
  console.log(
    `${r.a} vs ${r.b}: +${r.wins} =${r.draws} -${r.losses}  score ${pct(r.score)}  Elo ${r.elo >= 0 ? "+" : ""}${Math.round(r.elo)} ` +
      `[${Math.round(r.low)}, ${Math.round(r.high)}]  avg ${Math.round(r.avgPlies)} plies  ends ${JSON.stringify(r.ends)}`,
  );
  for (const [id, s] of Object.entries(r.stats)) {
    if (!s.judged) {
      console.log(`  ${id}: ${(s.ms / s.moves).toFixed(0)} ms/move (max ${Math.round(s.maxMs)}), reasons ${JSON.stringify(s.reasons)}`);
      continue;
    }
    console.log(
      `  ${id}: leaves a piece en prise (where the reference move would not) after ${pct(s.hangs / s.judged)} of its moves, ` +
        `misses ${s.missed}/${s.chances} one-move tactics the reference plays ` +
        `(${pct(s.missed / Math.max(1, s.chances))}), ${(s.ms / s.moves).toFixed(0)} ms/move (max ${Math.round(s.maxMs)}), reasons ${JSON.stringify(s.reasons)}`,
    );
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const pairs = [];
  if (opts.ladder) for (let i = LEVELS.length - 1; i > 0; i--) pairs.push([LEVELS[i], LEVELS[i - 1]]);
  else if (opts.levels.length === 2) pairs.push(opts.levels);
  else {
    console.log("usage: node tools/bot/match.mjs <levelA> <levelB> [--games N] [--seed S] [--workers W] | --ladder");
    process.exit(1);
  }
  const results = [];
  for (const [a, b] of pairs) {
    const t0 = performance.now();
    const r = await runMatch(a, b, opts);
    results.push(r);
    printMatch(r);
    console.log(`  (${((performance.now() - t0) / 1000).toFixed(0)} s)`);
  }
  if (opts.json) console.log(JSON.stringify(results));
}

if (isMainThread && process.argv[1] === fileURLToPath(import.meta.url)) await main();
