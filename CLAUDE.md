# Idle Gambit

Chess incremental game for Steam: an Electron desktop shell (`desktop/`, SPEC §11) around a Next.js web game. Next.js 16.4 (App Router) · React 19 · TypeScript strict · Tailwind 4 · Vitest.

- **Current game: version 4, the Board (SPEC §15; it overrides §13 and §14 where they differ; its look is SPEC §16, which overrides §15.9)** in `src/lib/factory` and `src/components/factory` (the folder names are historical). The v2 learning game is parked (SPEC §13.2): import from it if useful, never change its behaviour.
- Spec: `docs/SPEC.md` · Plan: `docs/PLAN.md` · Navigation: `filemap.md` (update it when you add or move files).
- Next.js 16 differs from older versions: read the relevant guide in `node_modules/next/dist/docs/` before using a Next API.

## Commands

- `npm run check` — lint + typecheck + test + build; must be green before any push.
- `npx vitest run <path>` — tests for one folder. `npm run dev` — dev server on :3000.
- Desktop: `npm run desktop:dev`, `desktop:build`, `desktop:start`, `desktop:dist`, `desktop:smoke`. On Linux without a display run Electron through `xvfb-run -a` with `--no-sandbox`.

## Conventions

- `src/lib/**` is pure and deterministic: no `Date.now()`, `Math.random()`, DOM or storage inside
  logic; time and RNG are parameters. Only `game/save.ts` and `sfx.ts` touch browser APIs, in try/catch.
- Components hold no game maths; they call selectors and dispatch reducer actions from `src/lib/game`.
- Squares are `0..63` with `a1 = 0`, `h8 = 63`. Lesson ids come from `src/lib/lessonIds.ts` only.
- Tests live next to the code as `*.test.ts(x)`; every lib module and every panel has one.
- The game must run identically in a browser and in Electron: reach the shell only through `src/lib/desktop.ts`.
- No `next/font/google`, no network at runtime, no new runtime dependencies without asking.
- Do not touch `.github/workflows/`. Do not commit or push; the orchestrator does that.
- UI text is English. Colours and type come from the CSS variables in `src/app/globals.css` (SPEC §9).
