<!-- Animated art in docs/readme/ is drawn from the game's own sprites and palette (src/components/art, src/app/globals.css). -->
<p align="center">
  <img src="docs/readme/hero.svg" width="100%" alt="Idle Gambit, the Checkmate Factory: a pixel-art chess incremental game">
</p>

<p align="center">
  <a href="https://github.com/KCMKiwa/idle-gambit/releases"><img alt="Release" src="https://img.shields.io/github/v/release/KCMKiwa/idle-gambit?style=for-the-badge&labelColor=1a1423&color=ffc94a&label=release"></a> <a href="https://github.com/KCMKiwa/idle-gambit/actions/workflows/ci.yml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/KCMKiwa/idle-gambit/ci.yml?branch=main&style=for-the-badge&labelColor=1a1423&color=5fd36a&label=CI"></a> <img alt="platforms" src="https://img.shields.io/badge/platforms-Win%20%C2%B7%20macOS%20%C2%B7%20Linux%20%C2%B7%20Web-b06cff?style=for-the-badge&labelColor=1a1423"> <img alt="Steam" src="https://img.shields.io/badge/Steam-ready-5db7ff?style=for-the-badge&labelColor=1a1423&logo=steam&logoColor=fff4dc">
</p>

<p align="center">
  <b>A chess incremental game:</b> carve chess pieces, spend them on checkmates, beat eight bosses<br>
  and reach <b>1,000,000 checkmates</b>. No chess knowledge needed.
</p>

<p align="center">
  <a href="#-download-and-run"><b>▶ Download</b></a> &nbsp;·&nbsp;
  <a href="#-how-to-play"><b>♞ How to play</b></a> &nbsp;·&nbsp;
  <a href="#-whats-new-in-31"><b>★ What's new</b></a> &nbsp;·&nbsp;
  <a href="#-getting-started"><b>⚙ Build from source</b></a>
</p>

<p align="center"><img src="docs/readme/divider.svg" width="100%" alt=""></p>

## ♟ The opening

You start alone at a workbench, carving pawns by hand and mating one king at a time in the park.
Every checkmate pays prize money; prize money buys workshops that carve for you, more boards, and
levels in the **Opening Tree**, a tree of about a hundred upgrades around the king. Each league needs a bigger army (a knight in the Chess
Café, a bishop at the Local Club, all the way to two full armies at the World Championship), and
at the end of each league a boss blocks the gate. You end with a hall of eight boards run by
coaches, fed by five workshops and a foreman who buys more of them, and you play checkmate number
1,000,000 yourself. Then a new season starts faster, with the Trophies you earned.

> [!TIP]
> **The loop:** pieces → checkmates → gold → more pieces.

<p align="center">
  <img src="docs/readme/ladder.svg" width="100%" alt="The league ladder: Park Bench (10 checkmates, Pete the Pawn-Pusher) to the World Championship (1,000,000, The Champion)">
</p>

## ✨ Pixel arcade feel

It looks and plays like a pixel arcade game: pixel-art pieces, workshops and bosses on a dark stage.

| | |
| --- | --- |
| 🪵 **The workbench** | Wood chips fly as you carve; a knight takes three strokes, a queen nine |
| ♟️ **Mini boards** | Attackers walk onto the boards, **CHECKMATE!** stamps, coins fly to the gold counter |
| 🔥 **Boss fights** | Strike before the fuse burns down, block his <b>CHECK!</b>s, rematch after a loss |
| 🌳 **The Opening Tree** | 98 nodes in six branches, one per chess piece; new branches come into view as you buy |
| ✨ **Luck and Tempo** | **BRILLIANT!!** and **IMMORTAL!!!** checkmates, Perfect Cuts, and a flame meter that pays up to ×3 gold for playing by hand |
| 📰 **The Daily Gambit** | A front page after every boss, and a backdrop for every league |
| 🏆 **LEAGUE UP** | A ceremony for every boss beaten, and ceremonies at 100, 1,000, 10,000, 100,000 and **ONE MILLION** |
| 🐴 **Incidents** | The Golden Knight (Blitz ×5 for 30 s), the Brilliancy mate in one, Professor Zugzwang's frozen workshops |
| 📺 **CRT filter** | Optional, for the full arcade glow |
| 🔊 **Synth sound** | A tiny WebAudio synth, no audio files and no network at runtime |

<table>
  <tr><td width="50%" align="center"><img src="steam/store/screenshots/01-title.png" width="100%" alt="Title screen"><br><sub><b>Title screen</b></sub></td><td width="50%" align="center"><img src="steam/store/screenshots/02-first-minutes.png" width="100%" alt="The first minutes"><br><sub><b>The first minutes</b></sub></td></tr>
  <tr><td width="50%" align="center"><img src="steam/store/screenshots/03-tree-node-card.png" width="100%" alt="The Opening Tree"><br><sub><b>The Opening Tree</b></sub></td><td width="50%" align="center"><img src="steam/store/screenshots/04-hall-brilliant.png" width="100%" alt="BRILLIANT!!"><br><sub><b>BRILLIANT!!</b></sub></td></tr>
  <tr><td width="50%" align="center"><img src="steam/store/screenshots/05-boss-fight-check.png" width="100%" alt="Boss fight: block the CHECK!"><br><sub><b>Boss fight: block the CHECK!</b></sub></td><td width="50%" align="center"><img src="steam/store/screenshots/06-daily-gambit.png" width="100%" alt="The Daily Gambit"><br><sub><b>The Daily Gambit</b></sub></td></tr>
  <tr><td width="50%" align="center"><img src="steam/store/screenshots/07-eight-boards-on-fire.png" width="100%" alt="Eight boards on fire"><br><sub><b>Eight boards on fire</b></sub></td><td width="50%" align="center"><img src="steam/store/screenshots/08-late-tree.png" width="100%" alt="The tree, late in a run"><br><sub><b>The tree, late in a run</b></sub></td></tr>
</table>

<p align="center"><img src="steam/store/screenshots/09-one-million.png" width="50%" alt="ONE MILLION"><br><sub><b>ONE MILLION</b></sub></p>

<p align="center"><img src="docs/readme/divider.svg" width="100%" alt=""></p>

## ♞ How to play

1. **Carve.** Click the workbench (or hold `Space`) to carve pawns. A knight takes three strokes,
   a queen nine.
2. **Checkmate.** Click a board (or press `1`–`8`) to attack its king. The attack uses the
   league's recipe (two pawns in the park) and scores checkmates that pay gold.
3. **Build.** Buy workshops (Pawn Carver, Knight Stable, …) that make pieces by themselves, and
   levels in the **Opening Tree** (`T`, or the *Up next* list in the Tree tab): a sharper chisel,
   Brilliant checkmates, prize money, faster clocks, more checkmates per attack, cheaper strikes.
4. **Beat the boss.** At the end of each league the boards stop at the gate. Let the pieces pile
   up, then **CHALLENGE** the boss: `STRIKE` (`Space`) until his hits run out before the fuse burns
   down, and `BLOCK` (`B`) his CHECK!s.
5. **Automate.** Each boss unlocks the next piece and a new board; Bianca Bishop unlocks
   **coaches** who play the boards for you, Queenie Gambit the **foreman** who buys workshops.
6. **Reach the million.** The last checkmate is a real mate in one against the Champion. After it
   the Hall of Fame opens: no more gates, the counter runs on, and **Start season 2** begins a new
   run that keeps your Trophies, Mastery nodes and achievements and runs faster.

The banner above the boards always says what to do next; a coach bubble walks you through the
first minutes, and a short tip explains Tempo, Trophies, Brilliant checkmates, the Apprentice and
hold-to-carve the first time each one comes up.

| Key | Action |
| :-: | --- |
| <kbd>Space</kbd> | Carve (and strike in a boss fight) |
| <kbd>1</kbd>–<kbd>8</kbd> | Attack a board (or open a Brilliancy on it) |
| <kbd>B</kbd> | Block a CHECK! |
| <kbd>T</kbd> | The Opening Tree |
| <kbd>Esc</kbd> | Pause |
| <kbd>F11</kbd> / <kbd>Alt</kbd>+<kbd>Enter</kbd> | Fullscreen (desktop) |

<p align="center"><img src="docs/readme/divider.svg" width="100%" alt=""></p>

## ★ What's new in 3.1

Version 3.1 adds **the Opening Tree** and a reason to play on:

- **The Opening Tree**: 98 nodes (the king included) and 380 levels in six branches (the hand, tricks
  and luck, gold, the boards, workshops and staff, the fight). New branches come into view as you
  buy; levels that wait for a boss say which one. Open it with `T`, or buy the cheapest levels from
  the *Up next* list without opening it.
- **Luck**: Brilliant checkmates (×2 and more, with a BRILLIANT!! stamp), the rare Immortal (×25),
  Perfect Cuts at the bench.
- **The Apprentice** carves on his own; **hold the mouse** to carve; **Tempo**, a flame meter that
  pays up to ×3 gold while you keep playing by hand; **Sponsors** pay a little gold at the gate.
- **Trophies** (one per achievement, five per finished season) buy **Mastery** nodes that stay
  forever. **Seasons**: after the million, start again faster; the Records tab compares them.
- A three-panel intro, **The Daily Gambit** newspaper after every boss, and a backdrop for every
  league above the boards.
- 35 achievements (10 new). Saves of 3.0.0 load as they are, with the new fields at their defaults.

<details>
<summary><b>What was new in 3.0</b></summary>

Version 3 is a new game, **the Checkmate Factory**:

- A pure incremental: workbench, five workshops, up to eight boards, upgrades, coaches and a
  foreman, from one pawn at a time to millions of pieces.
- **Eight leagues and eight bosses**, from Pete the Pawn-Pusher on the park bench to the Champion,
  each with his own fight: strikes, CHECK!s to block, a fuse, a rematch after a loss.
- **Incidents** from the Local Club on: the Golden Knight (catch him for Blitz, ×5 for 30 s), the
  Brilliancy (an optional mate in one for a burst of checkmates) and Professor Zugzwang's frozen
  workshops.
- **The goal: 1,000,000 checkmates**, with ceremonies at 100, 1,000, 10,000 and 100,000, the ONE
  MILLION ceremony and a victory card with your run in numbers.
- 25 achievements (Steam). Offline progress: workshops and coached boards keep working while
  you are away (50 %, more with Night Shift, at most 8 hours).
- Saves of versions 1 and 2 are not carried over: the old save is kept as a backup and a new game
  starts (the title screen says so).

</details>

<details>
<summary><b>What happened to the chess school</b></summary>

The learning game of versions 1 and 2 (lessons, Master Class, games against bots, the Road to
1000, students and Promotion) is **parked**: its code is still in the repository and its tests
still run, but the game no longer shows it. [`docs/PARKED.md`](docs/PARKED.md) lists what is
parked, where it lives and how to mount it again. A later version may bring it back as an optional
Chess Club inside the factory.

</details>

<p align="center"><img src="docs/readme/divider.svg" width="100%" alt=""></p>

## ▶ Download and run

Every GitHub release lists ready-made files under *Assets*. Download the one for your system
(`<version>` is the release number, for example `3.1.0`):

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

Status: every release from 2.0.0 on comes with all five files. For 1.0.1 both Linux files were started and played through by the smoke test (in
a Linux container). The Windows and macOS files are built by the release workflow on GitHub's runners,
which runs the smoke test against the unpacked Windows app and the Apple Silicon app before the
upload; the Intel app is built there but not started. Nobody has started the downloads on a
Windows PC or a Mac yet (unverified). Progress is saved on disk (see "Where the save lives"
below), separately from the browser version.

<p align="center"><img src="docs/readme/divider.svg" width="100%" alt=""></p>

## ⚙ Getting started

```bash
npm install
npm run dev
```

Then open <http://localhost:3000>. Progress is saved in the browser (`localStorage`); export and
import a save string in Settings.

### Commands

| Command             | What it does                                 |
| ------------------- | -------------------------------------------- |
| `npm run dev`       | Start the development server                 |
| `npm run lint`      | Run ESLint                                   |
| `npm run typecheck` | Check TypeScript                             |
| `npm test`          | Run the tests with Vitest                    |
| `npm run build`     | Create a production build                    |
| `npm run check`     | All of the above in order (like the CI pipeline) |

<details>
<summary><b>🖥 Desktop build (Electron)</b></summary>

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
| `npm run desktop:smoke`      | End-to-end test: title screen, a new game reaches the factory and plays, a version 3 save on disk, quit, relaunch and continue, a version 2 save on disk is kept as a backup and a new game starts (run `desktop:build` first; `-- <executable>` tests a packaged build) |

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

`save.json` is the save, written atomically every 30 s, when the window is hidden and when the
game closes. `save.bak.json` is the previous save and is used when `save.json` is damaged;
`save.unreadable.json` is a copy of a save the game could not read. Window size, position and
fullscreen are kept in `window.json` one folder up. A browser save from `localStorage` is taken
over once when there is no save on disk. Export/import in Settings works as in the browser.

</details>

<details>
<summary><b>🗂 Project structure</b></summary>

```
desktop/            Electron shell: main process, preload bridge, Steamworks (steam.cjs), lib/ helpers, scripts/
steam/              Steam release kit: guide, SteamPipe scripts, achievements table, cloud settings, store text
build/              App icon (icon.svg source, icon.png render)
src/
  app/              Next.js App Router shell (layout, page, theme in globals.css)
  components/
    factory/        Version 3 UI: FactoryGame.tsx (client root), shell/, workshop/, hall/,
                    panels/, coach/, drama/ (boss arena, incidents, ceremonies), art/
    art/ fx/ ui/    Pixel sprites, the effects layer, UI primitives (shared)
    ...             The parked version 2 UI (Game.tsx, training/, school/, play/, road/, …)
  lib/factory/      Version 3 economy, pure: state, reducer, selectors, saves, achievements, pacing simulation
  lib/chess/        Pure chess rules engine (moves, check, mate, perft-tested)
  lib/puzzles/      Seeded exercise generators (the mate in one of the Brilliancy and the last checkmate)
  lib/game/, lib/school/, lib/bot/   The parked version 2 economy, Master Class and bots
  lib/sfx.ts        Tiny WebAudio synth, no audio files
  lib/desktop.ts    Contract with the desktop shell (window.idleGambit), getDesktop()
docs/               SPEC.md (game design), PLAN.md, PARKED.md (the parked chess school)
filemap.md          Where everything lives
```

Game logic in `src/lib` is pure and deterministic and has tests next to the code; components
only call selectors and dispatch reducer actions.

</details>

<details>
<summary><b>🚀 Pipeline</b></summary>

- **CI** (`.github/workflows/ci.yml`): runs on every push and pull request. Lint, typecheck, tests and build.
- **Deploy** (`.github/workflows/deploy.yml`): deploys to Vercel (production), but only when `main` is pushed to the `production` branch:

  ```bash
  git push origin main:production
  ```

  Alternatively in GitHub under *Actions → Deploy to Vercel → Run workflow*.

The results of both workflows are also stored as JSON in the `factory-status` branch.

</details>

## ◆ Steam readiness

<details>
<summary><b>What is in this repo, and what the publisher still has to do</b></summary>

What is in this repo:

- An Electron desktop shell with saves on disk, fullscreen and unpacked Windows/Linux builds (see Desktop build),
  plus download files for Windows, macOS and Linux for GitHub releases (see Download and run).
- Steamworks through `steamworks.js` in the main process (`desktop/steam.cjs`): started in try/catch, Steam
  overlay, the 35 achievements mapped to Steam API names (`first-pawn` → `FIRST_PAWN`) and unlocked with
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
- Settings (volume, mute, reduced motion, replay the first-minutes coach, CRT filter) and a fullscreen
  toggle; keyboard support for the main actions (`Space`, `1`–`8`, `B`, `Esc`).
- No network access at runtime and no external assets: sounds are synthesised.
- A layout designed for a 1280×720 stage, the Steam minimum resolution; in the desktop window it is
  zoomed to fill bigger windows (virtual resolution, SPEC §11).
- 1920×1080 store screenshots of version 3.1 in `steam/store/screenshots/`, generated from prepared saves
  (`steam/scripts/screenshots.cjs`).

What the publisher still has to do (not doable from this repo, see `steam/README.md`):

- Steamworks partner account, app id and depot ids (into `desktop/steam-config.cjs` and `steam/scripts/*.vdf`).
- Enter the achievements (with icons), Auto-Cloud settings, launch options and the store page in Steamworks.
- Capsule artwork and a trailer (screenshots are in the repo; replace them if you like); Windows code signing
  (optional).
- Upload builds with `steamcmd`, test achievements, overlay, cloud saves and Steam Deck from the Steam client
  (not testable here), submit for review and release.
- Controller support is not implemented (relevant for a Steam Deck rating).

</details>

## 🧰 Stack

<p>
  <img alt="Next.js" src="https://img.shields.io/badge/Next.js-16-0f0a14?style=for-the-badge&labelColor=1a1423&logo=nextdotjs&logoColor=fff4dc"> <img alt="React" src="https://img.shields.io/badge/React-19-0f0a14?style=for-the-badge&labelColor=1a1423&logo=react&logoColor=fff4dc"> <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-strict-0f0a14?style=for-the-badge&labelColor=1a1423&logo=typescript&logoColor=fff4dc"> <img alt="Tailwind" src="https://img.shields.io/badge/Tailwind-4-0f0a14?style=for-the-badge&labelColor=1a1423&logo=tailwindcss&logoColor=fff4dc"> <img alt="Electron" src="https://img.shields.io/badge/Electron-desktop-0f0a14?style=for-the-badge&labelColor=1a1423&logo=electron&logoColor=fff4dc"> <img alt="Vitest" src="https://img.shields.io/badge/Vitest-tested-0f0a14?style=for-the-badge&labelColor=1a1423&logo=vitest&logoColor=fff4dc">
</p>

Next.js (App Router), React 19, TypeScript, Tailwind CSS, ESLint, Vitest + Testing Library, Dependabot.
Created with the [Software Factory](https://github.com/KCMKiwa/software-factory).

<p align="center">
  <img src="docs/readme/footer.svg" width="100%" alt="Your move">
</p>
