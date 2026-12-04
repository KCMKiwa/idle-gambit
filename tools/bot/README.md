# Bot tools

Dev tools for the chess bots in `src/lib/bot` (SPEC §12.4). They run in plain Node (no extra
dependencies): `load.mjs` transpiles the TypeScript library with the project's `typescript`
dev dependency. Nothing here is shipped.

| Command | What it does |
| --- | --- |
| `node tools/bot/match.mjs b1000 b900 --games 200` | seeded self-play between two levels, alternating colours; prints wins/draws/losses, score and the Elo difference with a 95 % interval |
| `node tools/bot/match.mjs --ladder --games 200 --stats` | every level against the next one; `--stats` adds behaviour statistics (a reference search for every move, slower) |
| `node tools/bot/anchor.mjs b1000 b900 --games 200 --ref elo1320` | levels against Stockfish (`--ref skill0` for Skill Level 0) |
| `node tools/bot/perf.mjs` | nodes per second, hint search, time per bot move, review and endgame defender timings |
| `--set b1000.hang=0.12,b900.depth=1` | (match and anchor) try other profile numbers without editing `profiles.ts` |

Stockfish comes from the Ubuntu package (`apt-get install stockfish`, Stockfish 16); `anchor.mjs`
also looks at `$STOCKFISH_PATH` and `--stockfish <path>`.

## Measurements (2026-12-04)

Machine: Intel Xeon 2.1 GHz, 4 cores, Node 22. A browser runs the same code roughly 1.5 to 3
times slower.

### Levels

| Level | depth | nodes | book plies | random | hang | missThreat | topN (count, window) | takeFree | seeMate |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| b400 | 1 | 5 000 | 4 | 0.13 | 0.23 | 0 | 0.70 (4, 240) | 0.58 | 0.48 |
| b600 | 1 | 5 000 | 6 | 0.07 | 0.20 | 0 | 0.60 (4, 180) | 0.70 | 0.65 |
| b800 | 2 | 20 000 | 8 | 0.04 | 0.18 | 0.95 | 0.50 (3, 160) | 0.85 | 0.85 |
| b900 | 2 | 20 000 | 10 | 0.02 | 0.14 | 0.85 | 0.45 (3, 130) | 0.93 | 0.95 |
| b1000 | 2 | 20 000 | 12 | 0 | 0.10 | 0.70 | 0.40 (2, 100) | 0.98 | 1 |

### Self-play ladder

`node tools/bot/match.mjs --ladder --games 400` (seed 1, alternating colours):

| Pair | W / D / L | Score | Elo difference (95 %) |
| --- | --- | --- | --- |
| b1000 vs b900 | 265 / 17 / 118 | 68.4 % | +134 [99, 171] |
| b900 vs b800 | 256 / 30 / 114 | 67.8 % | +129 [95, 165] |
| b800 vs b600 | 284 / 38 / 78 | 75.8 % | +198 [163, 237] |
| b600 vs b400 | 275 / 58 / 67 | 76.0 % | +200 [166, 238] |

Every level scores well above 65 % against the level below. `strength.test.ts` replays a smaller
version (14 games per pair, more than 55 %) in the test suite.

### Stockfish anchor

`node tools/bot/anchor.mjs b1000 b900 b800 --games 200 --ref skill0` (and `--ref elo1320`),
Stockfish 16 at 100 ms per move. Stockfish's lowest `UCI_Elo` is 1320 and is the same setting as
Skill Level 0, so both references play at about 1320 on Stockfish's own scale (calibrated against
engines at blitz time controls). Target score of a level rated R: `1 / (1 + 10^((1320 - R) / 400))`.

| Level | Reference | W / D / L | Score | Target | Implied rating (95 %) |
| --- | --- | --- | --- | --- | --- |
| b1000 | UCI_Elo 1320 | 33 / 5 / 162 | 17.8 % | 13.7 % | 1054 [983, 1109] |
| b1000 | Skill 0 | 28 / 8 / 164 | 16.0 % | 13.7 % | 1032 [959, 1089] |
| b900 | UCI_Elo 1320 | 15 / 2 / 183 | 8.0 % | 8.2 % | 896 [781, 969] |
| b900 | Skill 0 | 14 / 3 / 183 | 7.8 % | 8.2 % | 890 [774, 963] |
| b800 | Skill 0 | 8 / 5 / 187 | 5.3 % | 4.8 % | 817 [673, 899] |

b600 and b400 are too weak to score against the lowest Stockfish setting, so they are placed
only by self-play (about 200 points per step).

How far to trust these numbers:

- Engine-versus-engine ratings are not human ratings. Stockfish's 1320 is on an engine scale;
  people rated 1000 online make different mistakes from these bots. "About 1000" means "scores
  like a 1000 against the weakest Stockfish", nothing more. Playtesting with people is the real
  check.
- The intervals are wide (60 to 110 points either side) and Stockfish is not deterministic, so a
  rerun gives somewhat different scores. b1000's point estimate (about 1040) is a little above
  1000; b900 and b800 sit on their targets.
- Self-play differences between versions of the same engine usually overstate the gap a human
  would see; the 100-point steps measure about 130.

### Behaviour

`node tools/bot/match.mjs --ladder --games 100 --stats` compares every move with a reference
search (depth 4, 60 000 nodes):

| Level | leaves a piece en prise where the reference would not | misses one-move tactics the reference plays |
| --- | --- | --- |
| b1000 | 5.3 % of moves | 10.9 % |
| b900 | 5.6 to 6.9 % | 13 to 17 % |
| b800 | 7.2 to 7.4 % | 18 to 23 % |
| b600 | 8.0 to 8.2 % | 35 to 37 % |
| b400 | 8.8 % | 41.6 % |

Takes a queen offered for free (clear-cut positions from the tests): b1000 99 %, b900 92.5 %,
b800 85 %, b600 68 %, b400 51 %. b1000 plays every mate in one.

### Speed

| What | Time |
| --- | --- |
| fast board perft | about 3.9 million positions per second |
| search | about 300 000 nodes per second |
| bot move (`chooseMove`), self-play | 0.5 to 2.4 ms average, 5 to 22 ms max (one thread); up to about 220 ms max with four workers busy |
| bot move, chaotic random positions | b400/b600 about 2.5 ms average, b800 to b1000 5 to 7 ms average, max 210 ms |
| hint (`bestMoveHint`, 100 000 nodes, depth 5 to 6) | 215 to 430 ms |
| review of a 60-move game (`analyseGame`) | 290 to 330 ms |
| endgame defender (`defendEndgame`, depth 4) | 17 to 31 ms |

Bots and the hint can be time-sliced (`createBotMove`, `createSearch`, `createAnalysis`:
`step(maxNodes)`), so the UI can spread longer searches over frames.
