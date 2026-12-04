#!/usr/bin/env node
// Bot levels against Stockfish as a reference (dev tool, not shipped).
//
//   node tools/bot/anchor.mjs [b1000 b900 ...] [--ref elo1320|skill0] [--games 100] [--workers 4]
//                             [--movetime 100] [--stockfish /usr/games/stockfish] [--set b1000.depth=3]
//
// --ref elo1320: UCI_LimitStrength with the lowest UCI_Elo Stockfish allows (1320);
// --ref skill0:  "Skill Level" 0 (in Stockfish 16 UCI_Elo 1320 maps to the same skill level).
// Stockfish's UCI_Elo is calibrated on engine-versus-engine blitz games (CCRL scale), not on
// human ratings: the "implied rating" printed here is a rating on that engine scale.
// Expected score of a bot rated T against a reference rated R: 1 / (1 + 10^((R - T) / 400)).

import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import readline from "node:readline";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { fileURLToPath } from "node:url";
import { loadLib, loadModule } from "./load.mjs";
import { applyOverrides, eloFromResults } from "./stats.mjs";

const LEVELS = ["b400", "b600", "b800", "b900", "b1000"];
const REF_ELO = 1320;

function findStockfish(explicit) {
  for (const p of [explicit, process.env.STOCKFISH_PATH, "/usr/games/stockfish", "/usr/bin/stockfish", "/usr/local/bin/stockfish"]) {
    if (p && fs.existsSync(p)) return p;
  }
  return null;
}

class Engine {
  constructor(path) {
    this.proc = spawn(path, [], { stdio: ["pipe", "pipe", "ignore"] });
    this.waiters = [];
    readline.createInterface({ input: this.proc.stdout }).on("line", (line) => {
      const w = this.waiters[0];
      if (w && line.startsWith(w.prefix)) {
        this.waiters.shift();
        w.resolve(line);
      }
    });
  }
  send(cmd) {
    this.proc.stdin.write(cmd + "\n");
  }
  wait(prefix) {
    return new Promise((resolve) => this.waiters.push({ prefix, resolve }));
  }
  async init(ref) {
    this.send("uci");
    await this.wait("uciok");
    this.send("setoption name Threads value 1");
    this.send("setoption name Hash value 16");
    if (ref === "skill0") this.send("setoption name Skill Level value 0");
    else {
      this.send("setoption name UCI_LimitStrength value true");
      this.send(`setoption name UCI_Elo value ${REF_ELO}`);
    }
    this.send("isready");
    await this.wait("readyok");
  }
  async move(uciMoves, movetime) {
    this.send(`position startpos${uciMoves.length ? " moves " + uciMoves.join(" ") : ""}`);
    this.send(`go movetime ${movetime}`);
    const line = await this.wait("bestmove");
    return line.split(" ")[1];
  }
  quit() {
    this.send("quit");
  }
}

async function workerMain({ level, indices, ref, movetime, maxPlies, seed, stockfish, set }) {
  const chess = loadLib("chess");
  const bot = loadLib("bot");
  applyOverrides(bot.BOTS, set);
  const { mulberry32 } = loadModule("puzzles/rng");
  const engine = new Engine(stockfish);
  await engine.init(ref);
  const games = [];
  let botMs = 0;
  let botMoves = 0;
  for (const i of indices) {
    engine.send("ucinewgame");
    const botWhite = i % 2 === 0;
    const rng = mulberry32(seed * 7919 + i);
    let game = chess.createGame();
    while (chess.gameStatus(game).state === "playing" && game.moves.length < maxPlies) {
      const botTurn = (game.position.turn === "w") === botWhite;
      if (botTurn) {
        const t0 = performance.now();
        const { move } = bot.chooseMove(game, level, rng);
        botMs += performance.now() - t0;
        botMoves += 1;
        game = chess.playMove(game, move);
      } else {
        const uci = await engine.move(game.moves.map((m) => m.uci), movetime);
        const move = chess.parseUci(game.position, uci);
        if (!move) throw new Error(`Stockfish played ${uci} in ${chess.gameFen(game)}`);
        game = chess.playMove(game, move);
      }
    }
    const status = chess.gameStatus(game);
    let botScore = 0.5;
    if (status.state === "checkmate") botScore = (status.winner === "w") === botWhite ? 1 : 0;
    games.push({ i, botScore, plies: game.moves.length, end: game.moves.length >= maxPlies ? "maxPlies" : status.state });
  }
  engine.quit();
  return { games, botMs, botMoves };
}

if (!isMainThread) {
  workerMain(workerData).then((r) => parentPort.postMessage(r));
}

async function runLevel(level, opts, stockfish) {
  const workers = Math.min(opts.workers, opts.games);
  const parts = await Promise.all(
    Array.from({ length: workers }, (_, w) => {
      const indices = [];
      for (let i = w; i < opts.games; i += workers) indices.push(i);
      return new Promise((resolve, reject) => {
        const worker = new Worker(fileURLToPath(import.meta.url), {
          workerData: { level, indices, ref: opts.ref, movetime: opts.movetime, maxPlies: opts.maxPlies, seed: opts.seed, stockfish, set: opts.set },
        });
        worker.once("message", resolve);
        worker.once("error", reject);
      });
    }),
  );
  const games = parts.flatMap((p) => p.games);
  const wins = games.filter((g) => g.botScore === 1).length;
  const losses = games.filter((g) => g.botScore === 0).length;
  const draws = games.length - wins - losses;
  const ends = {};
  for (const g of games) ends[g.end] = (ends[g.end] ?? 0) + 1;
  const ms = parts.reduce((s, p) => s + p.botMs, 0) / Math.max(1, parts.reduce((s, p) => s + p.botMoves, 0));
  return { level, wins, draws, losses, ...eloFromResults(wins, draws, losses), ends, ms };
}

async function main() {
  const opts = { games: 100, workers: Math.max(1, os.cpus().length), ref: "elo1320", movetime: 100, maxPlies: 400, seed: 1, levels: [] };
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--games") opts.games = Number(argv[++i]);
    else if (a === "--workers") opts.workers = Number(argv[++i]);
    else if (a === "--ref") opts.ref = argv[++i];
    else if (a === "--movetime") opts.movetime = Number(argv[++i]);
    else if (a === "--seed") opts.seed = Number(argv[++i]);
    else if (a === "--stockfish") opts.stockfish = argv[++i];
    else if (a === "--set") opts.set = argv[++i];
    else opts.levels.push(a);
  }
  const stockfish = findStockfish(opts.stockfish);
  if (!stockfish) {
    console.log("No Stockfish binary found (try `apt-get install stockfish` or --stockfish <path>).");
    process.exit(1);
  }
  const levels = opts.levels.length ? opts.levels : LEVELS.slice().reverse();
  console.log(`reference: Stockfish ${opts.ref} (${REF_ELO} on its engine scale), movetime ${opts.movetime} ms, ${opts.games} games per level`);
  for (const level of levels) {
    const t0 = performance.now();
    const r = await runLevel(level, opts, stockfish);
    const target = { b400: 400, b600: 600, b800: 800, b900: 900, b1000: 1000 }[level];
    const expected = 1 / (1 + 10 ** ((REF_ELO - target) / 400));
    console.log(
      `${level}: +${r.wins} =${r.draws} -${r.losses}  score ${(100 * r.score).toFixed(1)} % (target ${(100 * expected).toFixed(1)} %)  ` +
        `implied ${Math.round(REF_ELO + r.elo)} [${Math.round(REF_ELO + r.low)}, ${Math.round(REF_ELO + r.high)}]  ` +
        `ends ${JSON.stringify(r.ends)}  bot ${r.ms.toFixed(0)} ms/move  (${((performance.now() - t0) / 1000).toFixed(0)} s)`,
    );
  }
}

if (isMainThread && process.argv[1] === fileURLToPath(import.meta.url)) await main();
