#!/usr/bin/env node
// Speed figures for tools/bot/README.md (dev tool, not shipped): search nodes per second, the hint
// search, bot moves per level, the after-game review and the endgame defender.
//
//   node tools/bot/perf.mjs

import { loadLib } from "./load.mjs";

const chess = loadLib("chess");
const bot = loadLib("bot");
const { mulberry32 } = loadLib("puzzles");

const FENS = [
  "r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3",
  "r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1",
  "r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10",
  "2r3k1/pp3ppp/2n1b3/3p4/3P4/2PB1N2/P4PPP/R5K1 w - - 0 20",
  "8/5pk1/6p1/3R4/7P/6P1/r4PK1/8 w - - 0 40",
];
const ms = (t0) => performance.now() - t0;

// Warm up the JIT.
for (const fen of FENS) bot.searchBest(chess.createGame(fen), { maxNodes: 20_000 });

let nodes = 0;
let time = 0;
console.log(`hint search (HINT_OPTIONS: ${JSON.stringify(bot.HINT_OPTIONS)})`);
for (const fen of FENS) {
  const t0 = performance.now();
  const r = bot.searchBest(chess.createGame(fen), bot.HINT_OPTIONS);
  const t = ms(t0);
  nodes += r.nodes;
  time += t;
  console.log(`  depth ${r.depth}, ${r.nodes} nodes, ${t.toFixed(0)} ms  ${fen}`);
}
console.log(`  ${Math.round((nodes / time) * 1000)} nodes/s on average`);

const per = {};
for (let g = 0; g < 6; g++) {
  for (const [w, b] of [["b1000", "b900"], ["b800", "b600"], ["b400", "b1000"]]) {
    const rng = mulberry32(g * 31 + 7);
    let game = chess.createGame();
    while (chess.gameStatus(game).state === "playing" && game.moves.length < 200) {
      const id = game.position.turn === "w" ? w : b;
      const t0 = performance.now();
      const { move } = bot.chooseMove(game, id, rng);
      const t = ms(t0);
      const p = (per[id] ??= { n: 0, t: 0, max: 0 });
      p.n += 1;
      p.t += t;
      p.max = Math.max(p.max, t);
      game = chess.playMove(game, move);
    }
  }
}
console.log("bot moves (chooseMove, one thread):");
for (const id of ["b400", "b600", "b800", "b900", "b1000"]) {
  const p = per[id];
  console.log(`  ${id}: ${(p.t / p.n).toFixed(1)} ms average, ${p.max.toFixed(0)} ms max over ${p.n} moves`);
}

const rng = mulberry32(12);
let game = chess.createGame();
while (game.moves.length < 120) {
  if (chess.gameStatus(game).state !== "playing") game = chess.createGame();
  game = chess.playMove(game, bot.chooseMove(game, game.position.turn === "w" ? "b600" : "b800", rng).move);
}
for (const color of ["w", "b"]) {
  const t0 = performance.now();
  const mistakes = bot.analyseGame(game, color);
  console.log(`review of a 60-move game for ${color}: ${ms(t0).toFixed(0)} ms, ${mistakes.length} mistakes`);
}

for (const fen of ["8/8/8/3k4/8/8/8/Q3K3 b - - 0 1", "8/8/8/3k4/8/8/8/R3K3 b - - 0 1", "8/8/8/3k4/8/8/8/RR2K3 b - - 0 1"]) {
  const g = chess.createGame(fen);
  const t0 = performance.now();
  for (let i = 0; i < 10; i++) bot.defendEndgame(g, mulberry32(i));
  console.log(`defendEndgame ${fen}: ${(ms(t0) / 10).toFixed(1)} ms`);
}
