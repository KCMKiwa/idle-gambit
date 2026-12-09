# Plan

The scaffold (Next.js template, lint, typecheck, Vitest, CI) comes from the Software Factory and
is already in place. Status is updated as tasks are accepted.

| # | Task | Tier | After | Status |
| --- | --- | --- | --- | --- |
| 1 | Chess engine and exercises | careful | – | done |
| 2 | Game economy and saves | careful | – | done |
| 3 | Game shell UI | careful | 2 | done |
| 4 | Training board and matches | careful | 1, 2 | done |
| 5 | Desktop shell and packaging | heavy | 4 | done |
| 6 | Steam integration and release kit | careful | 5 | done |
| 7 | Title screen and desktop polish | careful | 5 | done |
| 8 | Pixel art kit and FX layer | fable | 7 | done |
| 9 | Arcade UI reskin | careful | 8 | done |
| 10 | Animated board and duels | fable | 8 | done |
| 11 | Scenes, ceremonies and Golden Knight | careful | 8 | done |
| 12 | Window scaling and release polish | careful | 9, 10, 11 | done |
| 13 | Chess bot and game rules | heavy | – | done |
| 14 | Master Class content | careful | – | done |
| 15 | Economy for the Road to 1000 | careful | – | done |
| 16 | Board orientation | medium | – | done |
| 17 | Play screen for full games | careful | 13, 15, 16 | done |
| 18 | Master Class screen | careful | 14, 15, 16 | done |
| 19 | Introduction and Road to 1000 | careful | 15 | done |
| 20 | Version 2 polish and release material | careful | 17, 18, 19 | done |
| 21 | Introduction and tutorial | careful | 19 | done |
| 22 | Road to 1000 and mission | careful | 19 | done |
| 23 | Mission and screen fixes | careful | 21, 22 | done |

## 1. Chess engine and exercises

Build `src/lib/chess/` (SPEC §5) and `src/lib/puzzles/` (SPEC §6): rules engine with perft
tests, seeded RNG, lesson content for all 13 lessons, one generator per lesson, `generateExercise`,
`checkAnswer`, `legalTargets`. Verified by `npx vitest run src/lib/chess src/lib/puzzles`,
`npx eslint src/lib/chess src/lib/puzzles`, and no type errors in those folders.

## 2. Game economy and saves

Build `src/lib/game/` (SPEC §7): state, balance constants, pure reducer (solve, mistake, hire,
unlock lesson, buy upgrade, toggle coach, match result, promote, buy crown upgrade, settings,
tick, offline), derived selectors (production, costs, Elo, next rival, crowns on promotion),
achievements, save/load/export/import, number formatting, and the pacing simulation test.
Verified by `npx vitest run src/lib/game`, eslint and types for that folder.

## 3. Game shell UI

Build everything on screen except the training board (SPEC §8, §9): `Game.tsx` client root with
reducer, tick loop, autosave and offline modal; top bar; side panel with Academy, Upgrades,
Rivals, Promotion, Records; settings modal; toasts; `src/lib/sfx.ts`; theme in `globals.css`;
`layout.tsx`/`page.tsx`; README and `site.ts`. The training area is a clearly marked placeholder
component (`TrainingPanel`) with the props task 4 will need. Remove the template `Hero`.
Verified by `npm run check` and component tests for the panels.

## 4. Training board and matches

Build `Board`, `TrainingPanel`, `LessonCard` (intro modal) and `MatchModal` (rival exam) on top
of `puzzles` and the reducer, plus the Analysis Engine auto-solver and the victory modal trigger
(SPEC §6, §8, §9). Verified by `npm run check`, component tests, and a Playwright smoke run
against `npm run dev`: solve pawn exercises, hire a student, win the first match.

## 5. Desktop shell and packaging

Build the Electron shell in `desktop/` (SPEC §11): static export, `app://` protocol, window
handling, preload bridge, disk saves with the storage adapter in the game, packaging scripts and
an end-to-end smoke test that launches the packaged-style app, plays, quits and finds the save
again. Verified by `npm run check`, `npm run desktop:smoke` and an unpacked Linux build that starts.

## 6. Steam integration and release kit

`steamworks.js` in the main process (init, overlay, achievements), packaging of its native
binaries, and the `steam/` release kit: release guide, SteamPipe scripts, achievements table,
Auto-Cloud settings, store text. Verified by unit tests for the id mapping and the no-Steam path,
`npm run check`, and the smoke test still passing without Steam.

## 7. Title screen and desktop polish

Title screen, `Esc` pause menu, display settings and quit wired to the bridge, credits, bundled
chess font. Verified by `npm run check`, component tests and screenshots of the Electron window.

## 8–11. Game look and feel (SPEC §9, §9a)

8: theme tokens, pixel font, sprite system (pieces, icons, characters), FX layer and CRT filter.
9: every panel, modal, the top bar and the title screen in the new chunky style with icons and
student desks in the Academy. 10: sprite board with all chess-themed move animations, rewards
flying to the counter, speed grades, combo flame, rival duels. 11: economy for speed grades,
Blitz and the Golden Knight, ceremonies, CRT setting, wiring in `Game.tsx`.

## 12. Window scaling and release polish

Scale the desktop window to a 1280×720 virtual resolution, hold ceremonies while a match is open,
no Blitz reward without production, smoke test and store screenshots for the new look.

## 13–20. Version 2: Road to 1000 (SPEC §12)

13: full game rules, SAN, the bot with five levels (`src/lib/chess`, `src/lib/bot`). 14: Master
Class chapters, drills and opening lines (`src/lib/school`). 15: Elo ladder, cap, rival kinds,
Head Coach buying, chapter and tutorial state, rewards (`src/lib/game`). 16: `Board` orientation.
17: the game screen against a bot with review (`src/components/play`). 18: Master Class screen and
line trainer (`src/components/school`). 19: intro, guided steps, learning mode, Road to 1000, mode
switch and wiring. 20: integration fixes, store screenshots and texts.

## 21–23. Version 2 follow-ups (SPEC §12.5–§12.7)

21: the intro with the guided first checkmate and the tutorial coach (bubble, highlight ring,
steps derived from the game state). 22: the Road to 1000 modal and the mission of 100,000
checkmates (counter, milestones, ceremonies, Chess Legend ending). 23: fixes from playing it
through: goal banner at most two lines, Rivals tab scrolls to the next rival, coach bubble keeps
off the board and says what Pete still needs, release material for 2.0.0.

## Version 3: the Checkmate Factory (SPEC §13)

| # | Task | Tier | After | Status |
| --- | --- | --- | --- | --- |
| 24 | Factory economy | careful | – | done |
| 25 | Factory art | careful | – | done |
| 26 | Factory screen | careful | 24, 25 | done |
| 27 | Bosses and incidents | careful | 24, 25 | done |
| 28 | Version 3 polish and release material | careful | 26, 27 | done |

**24. Factory economy** (`src/lib/factory`). The whole game as pure, deterministic code: state with
the clock and the RNG inside it, a reducer that never mutates its input, time steps (production →
foreman → boards → boss events → incidents), the fixed league table, prices, rates, upgrades,
coaches, the foreman, boss fights with CHECK!s and the final move, the three incidents, offline
replay, the version 3 save with its own sanitizer (version 1/2 saves kept as a backup), the 25
achievements and view selectors for every screen. Scripted players (active, lazy, idle-heavy) tune
the numbers to the pacing targets; the measured times are in SPEC §13.3.

**25. Factory art** (`src/components/factory/art`, `src/components/art/factory.ts`, `crests.ts`).
New pixel art drawn as data: the workbench with the carving animation and wood chips, the five
workshops with two working frames and a frozen look, the mini boards with the league crests,
attackers walking in, the mating net, the topple and the stamp, ice and chain overlays, hit pips,
the fuse, the CHECK! alarm, the coach and the foreman at the board, and the LEAGUE UP, milestone and
ONE MILLION ceremonies; a dev-only gallery shows every state.

**26. Factory screen** (`src/components/factory`). The 1280×720 main screen: top bar with gold, the
checkmate counter against the million and the league; the workshop column (bench, five rows with
×1 / ×10 / Max); the hall with the goal banner, the board grid (1 / 2 / 2×2 / 4×2), the buy-board
card and the boss panel; the side tabs (Upgrades, Coaches, Records); the first-minutes coach; the
title screen, pause menu, settings, credits, toasts and the offline report; keys and autosave.

**27. Bosses and incidents** (`src/components/factory/drama`). The full-stage boss arena in three
columns (the boss with his moods and lines, the hit pips and his king, STRIKE / BLOCK in one
spot, the army and a fight log) with a versus card, the Champion's final move on a real board, the
Golden Knight, the Brilliancy puzzle, Zugzwang, the ceremony queue and the victory card.

**28. Polish and release material for 3.0.0.** A scripted play-through from a fresh start to Sir
Knightley's gate and injected saves for every later state (coaches, foreman, each incident, a lost
fight, the final move, the million, offline returns, a version 2 save, reloads mid-incident and
mid-fight). Fixes: the game clock stops while paused (title, pause menu, dialogs), so production,
attacks and the boss fuse hold still, and `Esc` pauses a boss fight; a quick boss fight still gives
every CHECK!; a fight open when the game closed is called off with a toast and its pieces given
back, and Blitz time left still counts offline; the offline report says in one line what ran on its
own; the coach says how much gold the first Pawn Carver needs; every disabled button says why in
its tooltip; prices are rounded up and amounts share one number scale; toasts let clicks through;
"1 checkmate" in the banner and on the title screen; the boards' coins and `+N` no longer draw over
a fight, a ceremony, the victory card or a Brilliancy; the coin sound plays at most four times a
second. Performance with eight coached boards, the fastest clocks and Blitz (10 s of frames, static
export in Chromium): 16.7 ms per frame on average, worst 33 ms (the dev server: 20.6 ms, worst
100 ms). Docs and release kit: README, `docs/PARKED.md`, SPEC §13.3–§13.4 brought up to date, the
Steam store text, the 25 achievements mirrored for Steam with a test, nine new store screenshots
(`steam/scripts/screenshots.cjs` rewritten for version 3), the desktop smoke test for version 3,
`site.ts`, and version 3.0.0. Still open: very large prices fall back to `e` notation past the Qi
suffix (`9.51e24`), as in version 2.

## Version 3.1: the Opening Tree (SPEC §14)

| # | Task | Tier | After | State |
| --- | --- | --- | --- | --- |
| 29 | Tree economy and luck | heavy | – | done |
| 30 | Tree and flair art | careful | – | done |
| 31 | Tree screen and flair | careful | 29, 30 | done |
| 32 | Version 3.1 polish and release material | careful | 31 | done |

- **29 Tree economy and luck.** `src/lib/factory`: the tree data and rules (§14.3), Brilliant and Immortal checkmates, Perfect Cut, the Apprentice, Tempo, Sponsors, Trophies, seasons (§14.4–§14.5), selectors and actions for the UI, 3.0.0 save compatibility, new achievements mirrored into the Steam files, and the retuned economy measured with `simulate.ts` against §14.7. Verified by unit tests and the simulation numbers written into SPEC §14.7.
- **30 Tree and flair art.** `src/components/factory/art` and the art kit: node medallions in all states, the node icons of §14.6, tree edges and ground, the node card frame, Tempo flame meter, Trophy icon, BRILLIANT / IMMORTAL / Perfect Cut effects, The Daily Gambit front page, eight league backdrops plus the Hall of Fame, the three intro panels. Verified in the dev gallery with screenshots.
- **31 Tree screen and flair.** `src/components/factory`: the tree overlay, the Tree tab, Tempo meter, Trophy chip, feedback effects, backdrops, newspaper, intro, hold-to-carve, the season flow and records. Verified by component tests and a scripted play-through with screenshots.
- **32 Version 3.1 polish and release material.** Play-through from a fresh start and late stages, fixes, version 3.1.0, README, Steam text, achievements, store screenshots, desktop smoke test.

Task 32 played a new game through the intro, the Park Bench, the Pete fight and The Daily Gambit
into the Chess Café, and loaded states of the pacing simulation for every league, Tempo, coaches,
the late tree, the million, the Hall of Fame and season 2. Fixed: the league backdrop vanished
behind four or eight boards (now also a 44 px `LeagueStrip` under the goal banner and slightly
translucent cards, checked at 1, 2, 4 and 8 boards in all nine leagues); the Apprentice line
collided with the on-fire flames (his rate moved to the bench's text column); the coach bubble and
the tree hint showed over ceremonies, fights, puzzles, the intro and the open tree (hidden now; the
tree hint is once per game through the new `hints` field, sanitised for 3.0.0 saves); the tree
crests parsed the lock text (now `lockLeague` / `lockBoss` from `treeView`, plus `trophiesSpent`
for the Records tab); an empty "Up next" said nothing (now the next four locked levels with their
reason and price); one-time `tip` toasts explain Trophies, Tempo, Brilliant, the Apprentice and
hold-to-carve; CHALLENGE no longer pulses with too few strikes and the banner says "Stock up for
…"; the newspaper stays 3 s; at zoom 0.6 only affordable or selected nodes show a price; effect
lines no longer wrap a unit or read "0.5 s → 0.5 s". Release: version 3.1.0, README, SPEC §14,
Steam texts, nine new store screenshots from simulation states, the desktop smoke test for 3.1
(intro, a Tree tab purchase found in the tree, `T` open and close). Still open: the simulated
players never buy Tempo (SPEC §14.7), and the ceremony's "Click or press any key" line sits over
the boss panel's last line.

## Version 4: the Board (SPEC §15)

Tasks 33 and 34 run in parallel; 35 and 36 run in parallel after them; 37 comes last.

- [x] **33 Board engine** (heavy). Rework `src/lib/factory` to SPEC §15.3–§15.7 and §15.10: state
  (black position, white army, game phase, boss fight on the board, coach boards), the tick
  (army moves, coach boards, incidents, clock), the actions (`hit`, challenge, buy), seeded
  positions, flashes for the screen, save version 4, offline progress. Carving, workshops, stock,
  recipes, queues and the foreman go. The tree keeps its screen contract and node positions; its
  effects are mapped to the new game so that it plays from the first game to the million, roughly
  balanced. The UI contract for the board screen is written at the top of a new `boardView.ts`.
  Verified by unit tests for every rule and `npm run check` (components may be stubbed only where
  the brief allows).
- [x] **34 Readable type and board art** (careful). Jersey 20 / Jersey 25 replace Tiny5 and VT323
  everywhere (SPEC §15.9 type rules); new presentational art for the board screen (big board,
  pieces with guard bars, hit, capture, shield, MATE! pulse, check ring, chess clock, coach board,
  hand pointer) with a gallery page. Verified by screenshots of the gallery and of the existing
  screens, and `npm run check`.
- [x] **35 Tree and economy** (heavy, after 33). Author the full version 4 tree (SPEC §15.8) and
  tune every number against the targets of §15.11 with `simulate.ts`; write the measured numbers
  back into §15.11. Verified by guard tests on the simulation.
- [x] **36 Board screen** (careful, after 33 and 34). The one-screen layout of §15.9 on the new
  view models: board with hand hits and sweep, army motion, boss fight, Up next, coach boards,
  Records, the three-step tutorial, the intro text; the old hall, bench, workshop and tab
  components go. Verified by component tests, a scripted play of the first league in a browser
  with screenshots, and `npm run check`.
- [x] **37 Version 4 polish and release material** (careful, after 35 and 36). Scripted play
  through the first three leagues and prepared late-game states, fixes, store screenshots, README,
  desktop smoke test, achievements table, filemap, version 4.0.0.

## Version 4.1: the Stage (SPEC §16)

Tasks 38 and 39 run in parallel; 40 comes last.

- [x] **38 Three-column stage and colour** (careful). The layout of SPEC §16.2 (run column, board
  column with the message strip, shop column; no top bar), the colour rules and the league felt of
  §16.3, short effect labels and the league ladder as pure view helpers. Verified by component
  tests, screenshots of every league and of a boss fight, the desktop smoke test and
  `npm run check`.
- [x] **39 Dramatic effects** (careful). The effects of SPEC §16.4: hit, capture, checkmate,
  Brilliant and Immortal, Tempo on fire, the VS splash, the fight's last seconds, boss beaten and
  flag fell, the chapter card, buying. Verified by tests of the effect mapping, screenshots or
  frame captures of each effect, the frame-time measurement and `npm run check`.
- [x] **40 Version 4.1 polish and release material** (medium, after 38 and 39). Fixes from the
  review, store screenshots, README, filemap, version 4.1.0.
