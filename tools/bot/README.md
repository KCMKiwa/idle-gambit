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

MEASUREMENTS
