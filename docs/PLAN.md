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
| 26 | Factory screen | careful | 24, 25 | open |
| 27 | Bosses and incidents | careful | 24, 25 | done |
| 28 | Version 3 polish and release material | careful | 26, 27 | open |

24: `src/lib/factory` (state, reducer, selectors, saves, achievements, simulation and tuning to
the pacing targets of §13.3). 25: new sprites and animations (workbench, five workshops, gold,
board card pieces, ice, chain, check alarm). 26: the main screen (top bar, workshop column, hall
of boards, side panel, first-minutes coach, title/pause/settings wiring, offline modal). 27: boss
arena, the last checkmate, incidents (Golden Knight, Brilliancy puzzle, Zugzwang), ceremonies and
the ending. 28: play-through, fixes, docs, store text and screenshots, achievements for Steam,
desktop smoke test, version 3.0.0.
