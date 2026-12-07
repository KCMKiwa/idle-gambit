# Parked: the chess school of version 2

Version 3, the Checkmate Factory (SPEC §13), replaced the game the player sees. The learning game
of versions 1–2 ("Road to 1000", SPEC §12) is **parked, not deleted** (SPEC §13.2): its code stays
in the repository, its tests keep running in `npm run check`, but nothing mounts it.

## What is parked

| Part | Where it lives |
| --- | --- |
| Lessons, exercises, answer checking | `src/lib/puzzles`, `src/components/training` (`TrainingPanel`, `LessonCard`, `MatchModal`) |
| Master Class (drills, opening lines, endgames) | `src/lib/school`, `src/components/school` |
| Play against bots, rival games, review | `src/lib/bot`, `src/components/play` |
| Economy: Insight, students, Elo ladder, rivals, Promotion and Crowns, the mission of 100,000 checkmates | `src/lib/game` |
| The version 2 client root | `src/components/Game.tsx` |
| Side tabs (Academy, Upgrades, Rivals, Promotion, Records) | `src/components/panels` |
| Road to 1000 | `src/components/road` |
| Intro pages and the tutorial coach | `src/components/intro` (`IntroOverlay`, `IntroPages`, `TutorialCoach`, `coachSteps`) |
| Version 2 chrome | `src/components/shell` (all but `CreditsModal` and `useRollingNumber`), `src/components/scene` (ceremonies, `CeremonyLayer`; the Golden Knight and the Blitz chip are reused) |

Version 3 imports some of it and never changes its behaviour: the training `Board` and its move
view (`training/Board`, `training/exercise`), the mate-in-one generator (`lib/puzzles`), the rules
engine (`lib/chess`), the art, FX and UI kit, `sfx`, the number formatting of `lib/game/format`,
`CreditsModal`, `useRollingNumber`, the Golden Knight sprite and route, the coach bubble placement
(`intro/placement`, `intro/useAnchor`).

## Saves

Both versions use the same save slot (`idle-gambit-save` in `localStorage`, `saves/save.json` on
the desktop). When version 3 finds a version 1 or 2 save it does not migrate it: it keeps a copy
(browser: `localStorage["idle-gambit-save-v2"]`; desktop: `saves/save.unreadable.json` through the
bridge's `backupSave`), starts a new game and says so on the title screen.

## How to mount it again

1. In `src/app/page.tsx` render `Game` from `@/components/Game` instead of `FactoryGame` (that is
   the whole switch; the version 2 root brings its own boot, tick, saves and keyboard).
2. Give version 2 its own save slot before players can have both: change `SAVE_KEY` (and
   `SAVE_BACKUP_KEY`, `SAVE_ADOPTED_KEY`) in `src/lib/game/constants.ts`, otherwise the two
   versions overwrite each other's save and version 3 would back up a version 2 save on every
   start. On the desktop both would still write `saves/save.json`: the shell has one save file,
   so a second slot needs a second file in `desktop/lib/save-store.cjs` and the bridge.
3. Achievements: Steam only knows the version 3 list (`desktop/lib/steam-achievements.cjs`,
   `steam/achievements.md`). The version 2 achievements (`src/lib/game/achievements.ts`) were never
   released on Steam; bringing them back means new API names in that list and in Steamworks.
4. The idea for a later version (SPEC §13.2): the school comes back as an optional **Chess Club**
   inside the factory that gives bonuses, mounted from the factory root rather than as its own page.

Run `npm run check` afterwards: the version 2 tests never stopped running, so they still describe
how it behaves.
