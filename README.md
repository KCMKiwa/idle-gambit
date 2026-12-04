# Idle Gambit

A chess incremental game: learn how the pieces move, hire students to automate what you've mastered, and climb from Novice to World Champion.

You found a chess academy knowing nothing. You learn chess one concept at a time by solving
bite-size exercises on a real board, from how a pawn moves to castling, en passant and knight
forks. Whatever you have learned, you can teach: students drill that lesson for you and earn
Insight while you are away. **Goal:** beat seven rivals in timed exam matches, earn the
Grandmaster title, then defeat the World Champion (Elo 2800). The game continues after that.

Created with the [Software Factory](https://github.com/KCMKiwa/software-factory).

## How to play

1. Solve exercises on the board (click a white piece, then a square) to earn Insight and mastery.
2. Five solves of a lesson by hand let you hire students for it in the **Academy** tab.
3. Insight raises your Elo; buy **Upgrades**, unlock new lessons and hire coaches.
4. At a rival's Elo, play the match in the **Rivals** tab: each title doubles all production.
5. From Candidate Master on, **Promotion** restarts the run for Crowns, permanent bonuses.

The "Next goal" line above the board always says what to do next. Keys: `1`–`5` side tabs,
`H` hint, `N` lesson notes, `M` mute, `Esc` closes dialogs.

## Getting started

```bash
npm install
npm run dev
```

Then open <http://localhost:3000>. Progress is saved in the browser (`localStorage`); export and
import a save string in Settings.

## Commands

| Command             | What it does                                 |
| ------------------- | -------------------------------------------- |
| `npm run dev`       | Start the development server                 |
| `npm run lint`      | Run ESLint                                   |
| `npm run typecheck` | Check TypeScript                             |
| `npm test`          | Run the tests with Vitest                    |
| `npm run build`     | Create a production build                    |
| `npm run check`     | All of the above in order (like the CI pipeline) |

## Project structure

```
src/
  app/              Next.js App Router shell (layout, page, theme in globals.css)
  components/       React UI: Game.tsx (client root), shell/ (top bar, modals, toasts),
                    panels/ (side tabs), training/ (board, lessons, matches), ui/ (primitives)
  lib/chess/        Pure chess rules engine (moves, check, mate, perft-tested)
  lib/puzzles/      Seeded exercise generators, lesson texts, answer checking
  lib/game/         Pure economy: state, reducer, selectors, saves, achievements, formatting
  lib/sfx.ts        Tiny WebAudio synth, no audio files
docs/               SPEC.md (game design) and PLAN.md
filemap.md          Where everything lives
```

Game logic in `src/lib` is pure and deterministic and has tests next to the code; components
only call selectors and dispatch reducer actions.

## Pipeline

- **CI** (`.github/workflows/ci.yml`): runs on every push and pull request. Lint, typecheck, tests and build.
- **Deploy** (`.github/workflows/deploy.yml`): deploys to Vercel (production), but only when `main` is pushed to the `production` branch:

  ```bash
  git push origin main:production
  ```

  Alternatively in GitHub under *Actions → Deploy to Vercel → Run workflow*.

The results of both workflows are also stored as JSON in the `factory-status` branch.

## Steam readiness

What is in this repo:

- A complete save system (autosave, offline progress, base64 export/import, hard reset).
- Settings (volume, mute, relaxed timers, reduced motion) and a fullscreen toggle.
- Full keyboard support for the main actions.
- Stable achievement ids (`src/lib/game/achievements.ts`), ready to map to Steam achievements.
- No network access at runtime and no external assets: fonts are system fonts, sounds are synthesised.
- A layout designed for 1280×720, the Steam minimum resolution, that also works on phones.

What is still needed for a Steam release (not in this repo):

- A desktop wrapper such as Electron or Tauri that serves the static build.
- Steamworks integration: achievements and Steam Cloud saves.
- Store assets: capsule images, screenshots, trailer, store texts.
- Own piece artwork instead of the Unicode chess glyphs of the system font.

## Stack

Next.js (App Router), React 19, TypeScript, Tailwind CSS, ESLint, Vitest + Testing Library, Dependabot.
