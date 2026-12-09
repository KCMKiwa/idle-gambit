<!-- Animated art in docs/readme/ is drawn from the game's own sprites and palette (src/components/art, src/app/globals.css). -->
<p align="center">
  <img src="docs/readme/hero.svg" width="100%" alt="Idle Gambit, version 4, the Board: a pixel-art chess incremental game">
</p>

<p align="center">
  <a href="https://github.com/KCMKiwa/idle-gambit/releases"><img alt="Release" src="https://img.shields.io/github/v/release/KCMKiwa/idle-gambit?style=for-the-badge&labelColor=1a1423&color=ffc94a&label=release"></a> <a href="https://github.com/KCMKiwa/idle-gambit/actions/workflows/ci.yml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/KCMKiwa/idle-gambit/ci.yml?branch=main&style=for-the-badge&labelColor=1a1423&color=5fd36a&label=CI"></a> <img alt="platforms" src="https://img.shields.io/badge/platforms-Win%20%C2%B7%20macOS%20%C2%B7%20Linux%20%C2%B7%20Web-b06cff?style=for-the-badge&labelColor=1a1423"> <img alt="Steam" src="https://img.shields.io/badge/Steam-ready-5db7ff?style=for-the-badge&labelColor=1a1423&logo=steam&logoColor=fff4dc">
</p>

<p align="center">
  <b>A chess incremental game on one board:</b> take the pieces, mate the kings, beat eight bosses<br>
  and reach <b>1,000,000 checkmates</b>. No chess knowledge needed.
</p>

<p align="center">
  <a href="#-download-and-run"><b>▶ Download</b></a> &nbsp;·&nbsp;
  <a href="#-how-to-play"><b>♞ How to play</b></a> &nbsp;·&nbsp;
  <a href="#-whats-new-in-40"><b>★ What's new</b></a> &nbsp;·&nbsp;
  <a href="#-getting-started"><b>⚙ Build from source</b></a>
</p>

<p align="center"><img src="docs/readme/divider.svg" width="100%" alt=""></p>

## ♟ The opening

You sit down at a chessboard in the park with a cheap plastic set. Click a black piece and your
hand hits it; hold the button and sweep across the board to hit every piece on the way. Captures
pay gold at once, and when the king falls the next position slides in. Gold buys levels in the
**Opening Tree** (106 upgrades around the king, also offered as *Up next* beside the board) and
white pieces that stand on the board and capture by themselves with real chess moves. At the end
of each of the eight leagues a boss blocks the gate; beat him on a chess clock to move on. You end
with the full white army, a Simul against more than a hundred opponents at once, seven coaches
playing boards beside yours, and checkmate number 1,000,000 after about three hours. Then a new
season starts faster, with the Trophies you earned.

> [!TIP]
> **The loop:** hit pieces → checkmates → gold → a stronger hand and army.

<p align="center">
  <img src="docs/readme/ladder.svg" width="100%" alt="The league ladder: Park Bench (10 checkmates, Pete the Pawn-Pusher) to the World Championship (1,000,000, The Champion)">
</p>

## ✨ Pixel arcade feel

It looks and plays like a pixel arcade game: big pixel-art pieces on one board, text at 20 px and
up. The screen has three columns: your run on the left (the boss, checkmates, power, gold and the
league ladder), the board in the middle, the shop on the right. Behind them the felt swirls in the
colours of the current league (red in a boss fight), and hits, captures, checkmates, boss intros and
league changes come with sparks, shakes, slams and a chapter card.

| | |
| --- | --- |
| ✋ **Your hand** | Click or hold and sweep: pieces shake, numbers pop, captures burst into chips and coins fly to your gold |
| ♟️ **Your army** | Up to 15 white pieces capture by themselves, the way real pieces move |
| ⏱️ **Boss fights** | A chess clock, the boss's own army and **CHECK!** rings to parry with a hit or `Space` |
| 🌳 **The Opening Tree** | 106 upgrades in six branches around the king; *Up next* beside the board buys with `1`–`4` |
| ✨ **Luck and Tempo** | Brilliant moves, **Immortal** checkmates, golden pieces, and a flame meter that pays more gold while you play by hand |
| 🧑‍🏫 **Coaches** | Up to seven coaches play their own boards beside yours |
| 📰 **The Daily Gambit** | A front page after every boss, and a ceremony for **ONE MILLION** |
| 🐴 **Incidents** | The Golden Knight (Blitz), the Blunder jackpot and the optional Brilliancy mate in one |
| 📺 **CRT filter** | Optional, for the full arcade glow (never over text) |
| 🔊 **Synth sound** | A tiny WebAudio synth, no audio files and no network at runtime |

<table>
  <tr><td width="50%" align="center"><img src="steam/store/screenshots/01-first-game.png" width="100%" alt="The first game"><br><sub><b>The first game</b></sub></td><td width="50%" align="center"><img src="steam/store/screenshots/02-sweep.png" width="100%" alt="A sweep: captures and coins"><br><sub><b>A sweep: captures and coins</b></sub></td></tr>
  <tr><td width="50%" align="center"><img src="steam/store/screenshots/03-boss-fight-check.png" width="100%" alt="Boss fight: parry the CHECK!"><br><sub><b>Boss fight: parry the CHECK!</b></sub></td><td width="50%" align="center"><img src="steam/store/screenshots/04-opening-tree.png" width="100%" alt="The Opening Tree"><br><sub><b>The Opening Tree</b></sub></td></tr>
  <tr><td width="50%" align="center"><img src="steam/store/screenshots/05-simul-army.png" width="100%" alt="Simul with the full army"><br><sub><b>Simul with the full army</b></sub></td><td width="50%" align="center"><img src="steam/store/screenshots/06-coaches.png" width="100%" alt="Coaches"><br><sub><b>Coaches</b></sub></td></tr>
</table>

<p align="center"><img src="steam/store/screenshots/07-one-million.png" width="50%" alt="ONE MILLION"><br><sub><b>ONE MILLION</b></sub></p>

<p align="center"><img src="docs/readme/divider.svg" width="100%" alt=""></p>

## ♞ How to play

1. **Hit.** Click a black piece to hit it; hold the button and sweep across the board to hit every
   piece you pass. A captured piece pays gold at once.
2. **Mate.** The king is guarded while his pieces stand (he wears a shield). Take them, then hit
   the king when he pulses **MATE!**. Every checkmate counts towards the million and pays a prize.
3. **Build.** Buy levels from *Up next* beside the board (`1`–`4`) or in the **Opening Tree**
   (`T`): a stronger hand, forks and Brilliant moves, prize money, Simul, and white pieces that
   capture by themselves.
4. **Beat the boss.** At the end of each league the counter stops at the gate. **CHALLENGE** the
   boss (`C`): your hand and your army play against his army on a chess clock. When a piece gives
   **CHECK!**, hit it (or press `Space`) before the red ring closes. If the flag falls, nothing is
   lost: buy a few levels and try again.
5. **Automate.** Each boss brings new pieces for your army; after Bianca Bishop, coaches play their
   own boards beside yours. Your army and coaches keep playing while the game is closed.
6. **Reach the million.** After checkmate number 1,000,000 the Hall of Fame opens: no more gates,
   the counter runs on, and **Season 2** starts a new run that keeps your Trophies, Mastery
   upgrades and achievements and runs faster.

A three-step tutorial shows the first moves (hit a piece, mate the king, buy the first level), and
a short tip explains each new idea the first time it comes up.

| Key | Action |
| :-: | --- |
| Mouse | Click a piece to hit it; hold and sweep to hit many |
| <kbd>1</kbd>–<kbd>4</kbd> | Buy a row of *Up next* |
| <kbd>C</kbd> | Challenge the boss |
| <kbd>Space</kbd> | Parry a CHECK! in a boss fight |
| <kbd>T</kbd> | The Opening Tree |
| <kbd>Esc</kbd> | Pause |
| <kbd>F11</kbd> / <kbd>Alt</kbd>+<kbd>Enter</kbd> | Fullscreen (desktop) |

<p align="center"><img src="docs/readme/divider.svg" width="100%" alt=""></p>

## ★ What's new in 4.0

Version 4 is a new game on one board, **the Board**:

- **One big board** instead of the workbench, the stock and the eight small boards: you hit the
  black pieces by hand, captures pay gold at once, and the king falls when his guards are gone.
- **A white army** of up to 15 pieces (8 pawns, 2 knights, 2 bishops, 2 rooks, the queen) that
  captures with real chess moves.
- **Boss fights on a chess clock** against the boss's own army, with CHECK! rings to parry; a lost
  fight costs nothing and wears the boss down.
- **The Opening Tree** rebuilt for the board: 106 upgrades in six branches (the hand, tricks and
  luck, gold, the boards, the army, the fight) plus Mastery, with *Up next* beside the board.
- **Simul and coaches**: one checkmate counts for many opponents; coaches play their own boards.
- Larger type (Jersey, nothing under 18 px), one toast at a time, a three-step tutorial.
- 35 achievements (Steam). Saves of version 3 cannot be converted: the old save is kept as a
  backup and a new game starts (the title screen says so).

<details>
<summary><b>What was new in 3.1 and 3.0</b></summary>

Version 3, **the Checkmate Factory**, was a pure incremental with a workbench, five workshops, up
to eight boards, coaches and a foreman. 3.1 added the Opening Tree, Brilliant and Immortal
checkmates, Tempo, Trophies and Mastery, seasons, the intro and The Daily Gambit. Version 4 keeps
the league ladder, the bosses, the Opening Tree, Tempo, Trophies, seasons, the intro and The Daily
Gambit, and replaces the rest.

</details>

<details>
<summary><b>What happened to the chess school</b></summary>

The learning game of versions 1 and 2 (lessons, Master Class, games against bots, the Road to
1000, students and Promotion) is **parked**: its code is still in the repository and its tests
still run, but the game no longer shows it. [`docs/PARKED.md`](docs/PARKED.md) lists what is
parked, where it lives and how to mount it again. A later version may bring it back as an optional
Chess Club inside the game.

</details>

<p align="center"><img src="docs/readme/divider.svg" width="100%" alt=""></p>

## ▶ Download and run

Every GitHub release lists ready-made files under *Assets*. Download the one for your system
(`<version>` is the release number, for example `4.1.0`):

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
| `npm run desktop:smoke`      | End-to-end test: title screen, a new game reaches the board and plays (hits, a checkmate, a purchase with `1`, the Opening Tree with `T`), a version 4 save on disk, quit, relaunch and continue, a version 2 save on disk is kept as a backup and a new game starts (run `desktop:build` first; `-- <executable>` tests a packaged build) |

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
    factory/        Version 4 UI (the folder name is historical): FactoryGame.tsx (client root),
                    board/ (the board screen), tree/, shell/, hall/, panels/, coach/,
                    drama/ (incidents, ceremonies), art/
    art/ fx/ ui/    Pixel sprites, the effects layer, UI primitives (shared)
    ...             The parked version 2 UI (Game.tsx, training/, school/, play/, road/, …)
  lib/factory/      Version 4 game, pure: board engine, state, reducer, selectors, view models, tree, saves,
                    achievements, pacing simulation
  lib/chess/        Pure chess rules engine (moves, check, mate, perft-tested)
  lib/puzzles/      Seeded exercise generators (the mate in one of the Brilliancy)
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
  overlay, the 35 achievements mapped to Steam API names (`mates-100` → `MATES_100`) and unlocked with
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
  toggle; keyboard support for the main actions (`1`–`4`, `C`, `Space`, `T`, `Esc`).
- No network access at runtime and no external assets: sounds are synthesised.
- A layout designed for a 1280×720 stage, the Steam minimum resolution; in the desktop window it is
  zoomed to fill bigger windows (virtual resolution, SPEC §11).
- 1920×1080 store screenshots of version 4.1 in `steam/store/screenshots/`, generated from prepared saves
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
