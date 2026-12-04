# Idle Gambit

A chess incremental game: learn how the pieces move, hire students to automate what you've mastered, and climb from Novice to World Champion.

You found a chess academy knowing nothing. You learn chess one concept at a time by solving
bite-size exercises on a real board, from how a pawn moves to castling, en passant and knight
forks. Whatever you have learned, you can teach: students drill that lesson for you and earn
Insight while you are away. **Goal:** beat seven rivals in timed duels, earn the
Grandmaster title, then defeat the World Champion (Elo 2800). The game continues after that.

It looks and plays like a pixel arcade game: pixel-art pieces and characters on a dark stage, an
animated board (sliding pieces, captures that burst into pixels, CHECK! and CHECKMATE! stamps,
coins that fly to the Insight counter), speed grades for fast answers (Brilliant !! within 2 s pays
×2, Great ! within 5 s ×1.5), rival duels with hearts and a burning fuse, a Golden Knight that
hops across the screen every few minutes (Blitz: production ×7 for 30 s, or a lump of Insight),
short ceremonies for titles, achievements and Promotion, and an optional CRT filter.

Created with the [Software Factory](https://github.com/KCMKiwa/software-factory).

## How to play

1. Solve exercises on the board (click a white piece, then a square) to earn Insight and mastery.
2. Five solves of a lesson by hand let you hire students for it in the **Academy** tab.
3. Insight raises your Elo; buy **Upgrades**, unlock new lessons and hire coaches.
4. At a rival's Elo, play the match in the **Rivals** tab: each title doubles all production.
5. From Candidate Master on, **Promotion** restarts the run for Crowns, permanent bonuses.

The "Next goal" line above the board always says what to do next. Keys: `1`–`5` side tabs,
`H` hint, `N` lesson notes, `M` mute, `Esc` closes dialogs.

## Download and run

Every GitHub release lists ready-made files under *Assets*. Download the one for your system
(`<version>` is the release number, for example `1.0.1`):

| System | File | How to start it |
| --- | --- | --- |
| Windows 10 or 11, 64-bit | `Idle-Gambit-<version>-windows-x64.zip` | Unzip it (right-click → *Extract All*), open the folder and run `Idle Gambit.exe`. Keep all files together. |
| macOS on Apple Silicon (M1 or newer) | `Idle-Gambit-<version>-macos-apple-silicon.dmg` | Open the DMG, drag *Idle Gambit* to *Applications*, start it from there. |
| macOS on an Intel Mac | `Idle-Gambit-<version>-macos-intel.dmg` | As above. |
| Linux, 64-bit | `Idle-Gambit-<version>-linux-x64.AppImage` | `chmod +x Idle-Gambit-<version>-linux-x64.AppImage`, then run it. |
| Linux, 64-bit, without AppImage | `Idle-Gambit-<version>-linux-x64.tar.gz` | `tar -xzf Idle-Gambit-<version>-linux-x64.tar.gz`, then run `idle-gambit` in the new folder. |

None of the files is signed by a certificate, so the first start needs one extra step:

- **Windows**: SmartScreen may show "Windows protected your PC". Click *More info*, then
  *Run anyway*. The zip holds the game's files directly (no folder inside); *Extract All* puts
  them into a folder named after the zip.
- **macOS**: the app is not notarised by Apple (it only has an ad-hoc signature), so macOS blocks
  the first start. Open *System Settings → Privacy & Security*, scroll down to the message about
  Idle Gambit and click *Open Anyway*, then confirm. Or run once in Terminal:
  `xattr -dr com.apple.quarantine "/Applications/Idle Gambit.app"`. The app needs macOS 13 or
  newer.
- **Linux**: an AppImage needs FUSE 2 (the `libfuse2` package; on Ubuntu 24.04 `libfuse2t64`).
  Without it, start it as `./Idle-Gambit-<version>-linux-x64.AppImage --appimage-extract-and-run`
  or use the tar.gz. If the game does not start and prints a message about the sandbox (Ubuntu
  23.10 and newer restrict the user namespaces Electron's sandbox uses), start it with
  `--no-sandbox`.

Status of 1.0.1: both Linux files were started and played through by the smoke test (in a Linux
container). The Windows and macOS files are built by the release workflow on GitHub's runners,
which runs the smoke test against the unpacked Windows app and the Apple Silicon app before the
upload; the Intel app is built there but not started. Nobody has started the downloads on a
Windows PC or a Mac yet (unverified). Progress is saved on disk (see "Where the save lives"
below), separately from the browser version.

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

## Desktop build

The Steam version is the same game in its own Electron window (`desktop/`, SPEC §11). The shell
serves a static export of the game from `app://game/` and keeps saves as files on disk. The window
has a virtual resolution: the page is zoomed by `min(width / 1280, height / 720)`, at least 1 and
at most 4, so the 1280×720 layout grows with the window (×1.5 at 1920×1080, ×2 at 2560×1440)
instead of staying small; the browser version is not zoomed.

| Command                      | What it does                                                                 |
| ---------------------------- | ---------------------------------------------------------------------------- |
| `npm run desktop:dev`        | `next dev` and Electron against it in one command (F12 opens DevTools); closing the window or Ctrl+C stops both |
| `npm run desktop:build`      | Static export of the game into `out/`                                        |
| `npm run desktop:start`      | Electron on the existing `out/`                                              |
| `npm run desktop:dist`       | `desktop:build`, then the unpacked app for the current OS in `release/`      |
| `npm run desktop:dist:win`   | Unpacked Windows x64 app in `release/win-unpacked/` (works on Linux too)      |
| `npm run desktop:dist:linux` | Unpacked Linux x64 app in `release/linux-unpacked/`                          |
| `npm run desktop:release:linux` | `desktop:build`, then the Linux download files `release/Idle-Gambit-<version>-linux-x64.AppImage` and `.tar.gz` (and `release/linux-unpacked/`) |
| `npm run desktop:release:win` | `desktop:build`, then `release/Idle-Gambit-<version>-windows-x64.zip` (and `release/win-unpacked/`); works on Linux too |
| `npm run desktop:release:mac` | macOS only: `desktop:build`, then `release/Idle-Gambit-<version>-macos-apple-silicon.dmg` and `-macos-intel.dmg` (and `release/mac-arm64/`, `release/mac/`), ad-hoc signed |
| `node desktop/scripts/release-files.cjs <linux\|win\|mac>` | Prints the paths of that system's download files; fails if one is missing or under 30 MB |
| `npm run desktop:smoke`      | End-to-end test: play, quit, relaunch, find the save (run `desktop:build` first; `-- <executable>` tests a packaged build) |

On Linux without a display, run Electron through `xvfb-run -a` (for example
`xvfb-run -a npm run desktop:smoke`); when Chromium's sandbox cannot start (as root, or with user
namespaces switched off) the scripts add `--no-sandbox`. The smoke test needs Playwright, which
is not a project dependency (`npm install --no-save playwright`). The `desktop:dist*` builds are
unpacked folders (electron-builder `dir` target), which is what a Steam depot takes; the
`desktop:release:*` scripts make the files for a GitHub release (see "Download and run"). Only the
macOS app is signed, ad-hoc and without notarisation; macOS files have to be made on a Mac (on
Linux the script only checks the configuration and fails). The icon is `build/icon.png`, rendered
from `build/icon.svg` with `node desktop/scripts/icon.cjs`; electron-builder converts it to the
Windows and macOS icon formats.

Steam: the main process starts Steamworks with the app id from `STEAM_APP_ID`, a `steam_appid.txt`
next to the executable (in development also in the repository root), `desktop/steam-config.cjs`, or
480 (Valve's test app) in development. Without a running Steam client it logs one line and the game
runs normally. Releasing on Steam is described in [`steam/README.md`](steam/README.md).

**Where the save lives**

| OS      | Folder                                                 |
| ------- | ------------------------------------------------------ |
| Windows | `%APPDATA%\Idle Gambit\saves\`                      |
| macOS   | `~/Library/Application Support/Idle Gambit/saves/`     |
| Linux   | `~/.config/Idle Gambit/saves/` (`$XDG_CONFIG_HOME`)    |

`save.json` is the save, written atomically every 15 s, when the window is hidden and when the
game closes. `save.bak.json` is the previous save and is used when `save.json` is damaged;
`save.unreadable.json` is a copy of a save the game could not read. Window size, position and
fullscreen are kept in `window.json` one folder up. A browser save from `localStorage` is taken
over once when there is no save on disk. Export/import in Settings works as in the browser.

## Project structure

```
desktop/            Electron shell: main process, preload bridge, Steamworks (steam.cjs), lib/ helpers, scripts/
steam/              Steam release kit: guide, SteamPipe scripts, achievements table, cloud settings, store text
build/              App icon (icon.svg source, icon.png render)
src/
  app/              Next.js App Router shell (layout, page, theme in globals.css)
  components/       React UI: Game.tsx (client root), shell/ (top bar, modals, toasts),
                    panels/ (side tabs), training/ (board, lessons, matches), ui/ (primitives)
  lib/chess/        Pure chess rules engine (moves, check, mate, perft-tested)
  lib/puzzles/      Seeded exercise generators, lesson texts, answer checking
  lib/game/         Pure economy: state, reducer, selectors, saves, achievements, formatting
  lib/sfx.ts        Tiny WebAudio synth, no audio files
  lib/desktop.ts    Contract with the desktop shell (window.idleGambit), getDesktop()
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

- An Electron desktop shell with saves on disk, fullscreen and unpacked Windows/Linux builds (see Desktop build),
  plus download files for Windows, macOS and Linux for GitHub releases (see Download and run).
- Steamworks through `steamworks.js` in the main process (`desktop/steam.cjs`): started in try/catch, Steam
  overlay, the 21 achievements mapped to Steam API names (`first-solve` → `FIRST_SOLVE`) and unlocked with
  catch-up for unlocks earned offline, and an opt-in "relaunch through Steam" guard. Without Steam (not
  running, no app id, unsupported system) the game runs normally and logs one line.
- The app id goes into `desktop/steam-config.cjs` (release builds without it run without Steam);
  `STEAM_APP_ID` or a `steam_appid.txt` next to the executable override it, and development runs fall
  back to Valve's test app 480.
- The native Steam files are packaged outside the asar archive (`resources/app.asar.unpacked/`).
- A release kit in [`steam/`](steam/README.md): step-by-step release guide, SteamPipe upload scripts with
  placeholders for app and depot ids, the achievements table for Steamworks (generated, checked by a test),
  Steam Auto-Cloud settings for the save folder, store page text and system requirements.
- A complete save system (autosave, offline progress, base64 export/import, hard reset).
- Settings (volume, mute, relaxed timers, reduced motion, CRT filter) and a fullscreen toggle; full keyboard
  support for the main actions.
- No network access at runtime and no external assets: sounds are synthesised.
- A layout designed for 1280×720, the Steam minimum resolution, that also works on phones; in the desktop
  window it is zoomed to fill bigger windows (virtual resolution, SPEC §11).
- Seven 1920×1080 store screenshots in `steam/store/screenshots/`, generated from prepared saves.

What the publisher still has to do (not doable from this repo, see `steam/README.md`):

- Steamworks partner account, app id and depot ids (into `desktop/steam-config.cjs` and `steam/scripts/*.vdf`).
- Enter the achievements (with icons), Auto-Cloud settings, launch options and the store page in Steamworks.
- Capsule artwork and a trailer (screenshots are in the repo; replace them if you like); Windows code signing
  (optional).
- Upload builds with `steamcmd`, test achievements, overlay, cloud saves and Steam Deck from the Steam client
  (not testable here), submit for review and release.
- Controller support is not implemented (relevant for a Steam Deck rating).

## Stack

Next.js (App Router), React 19, TypeScript, Tailwind CSS, ESLint, Vitest + Testing Library, Dependabot.
