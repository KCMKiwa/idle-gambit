# File map

- `docs/SPEC.md` — game design, rules, economy, visual design; the source of truth
- `docs/PLAN.md` — task list and status
- `src/app/layout.tsx` — html shell, metadata
- `src/app/page.tsx` — renders the game root
- `src/app/globals.css` — Tailwind import, theme variables, shared animations
- `src/lib/site.ts` — project name and description
- `src/lib/lessonIds.ts` — the 13 lesson ids; shared contract, change only with the spec
- `src/lib/chess/` — chess rules engine (position, FEN, moves, check, mate)
- `src/lib/puzzles/` — RNG, lesson content, exercise generators, answer checking
- `src/lib/game/` — economy: state, constants, reducer, selectors, save, achievements, formatting
- `src/lib/sfx.ts` — WebAudio sound effects
- `src/components/` — React UI (`Game.tsx` is the client root)
