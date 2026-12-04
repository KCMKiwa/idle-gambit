# Plan

The scaffold (Next.js template, lint, typecheck, Vitest, CI) comes from the Software Factory and
is already in place. Status is updated as tasks are accepted.

| # | Task | Tier | After | Status |
| --- | --- | --- | --- | --- |
| 1 | Chess engine and exercises | careful | – | done |
| 2 | Game economy and saves | careful | – | done |
| 3 | Game shell UI | careful | 2 | done |
| 4 | Training board and matches | careful | 1, 2 | done, polish round open |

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
