# Releasing Idle Gambit on Steam

A step-by-step guide for a first-time Steam publisher. It covers everything from the partner account
to pressing "Release". The code side (Electron shell, Steamworks, builds) is done in this repository;
the account side has to be done by you on the Steamworks partner site,
<https://partner.steamgames.com>.

**About accuracy.** This guide was written without access to the Steamworks documentation. Every
statement about how Steamworks works that could not be checked is marked **(verify in Steamworks)**.
Fees, image sizes and review times are deliberately not given: look them up in the Steamworks
documentation (<https://partner.steamgames.com/doc>) when you reach that step. Statements about this
repository (paths, commands, what the code does) were checked.

Files in this folder:

| File | What it is |
| --- | --- |
| `README.md` | This guide |
| `achievements.md` | The 35 achievements to enter in Steamworks (generated, do not edit) |
| `cloud.md` | Steam Auto-Cloud settings for the save folder |
| `store/description.md` | Store page text, tags, system requirements |
| `scripts/app_build.vdf`, `scripts/depot_build_windows.vdf`, `scripts/depot_build_linux.vdf` | SteamPipe upload scripts |
| `scripts/README.md` | The exact `steamcmd` upload command |
| `scripts/achievements.cjs` | Regenerates `achievements.md` |
| `scripts/screenshots.cjs` | Regenerates the store screenshots (section 9) |
| `store/screenshots/` | Store screenshots, 1920×1080 PNG (generated) |

---

## 1. Partner account and app

1. Create a Steamworks partner account at <https://partner.steamgames.com> with a Steam account
   you will keep for the life of the game. You go through identity, bank and tax information
   before you can pay for an app (verify in Steamworks).
2. Pay the Steam Direct fee for one app. The fee and whether/when it is paid back are listed on the
   partner site; this guide does not quote an amount (verify in Steamworks).
3. Steamworks creates the **app** for the game and gives you its **app id** (a number such as
   `1234560`). Steamworks usually also creates default **depots** for it (verify in Steamworks).

## 2. App id and depot ids: what they are and where they go

- **App id**: the number that identifies Idle Gambit on Steam. The store page, achievements, cloud
  saves and builds all hang off it.
- **Depot**: a set of files Steam downloads to players. Idle Gambit uses one depot per operating
  system: one for Windows, one for Linux (Steam Deck uses the Linux depot). Each depot has its own
  **depot id**. Create or rename them in Steamworks under the app's SteamPipe → Depots page, and set
  each depot's operating system there, so Windows players only get the Windows files and Linux
  players only the Linux files (verify in Steamworks).

Where they go in this repository:

| Value | File | What to change |
| --- | --- | --- |
| App id | `desktop/steam-config.cjs` | `appId: null` → `appId: 1234560`. Release builds without it run without Steam. |
| App id | `steam/scripts/app_build.vdf` | `"AppID" "REPLACE_WITH_APP_ID"` |
| Windows depot id | `steam/scripts/app_build.vdf` and `steam/scripts/depot_build_windows.vdf` | `REPLACE_WITH_WINDOWS_DEPOT_ID` |
| Linux depot id | `steam/scripts/app_build.vdf` and `steam/scripts/depot_build_linux.vdf` | `REPLACE_WITH_LINUX_DEPOT_ID` |

How the game picks the app id (`desktop/lib/steam-app-id.cjs`), first match wins:

1. The environment variable `STEAM_APP_ID` (for tests: `STEAM_APP_ID=1234560 ./idle-gambit`).
2. A file `steam_appid.txt` with the id on its first line, next to the executable (in development
   also in the repository root).
3. `appId` in `desktop/steam-config.cjs`.
4. `480` (Valve's public test app "Spacewar") only for development runs (`npm run desktop:start`,
   `desktop:dev`), never in a packaged build.
5. Otherwise the game runs without Steam.

Do not ship a `steam_appid.txt` in the depots: it is meant for development, and with it present the
Steam API does not relaunch a game that was started outside Steam (verify in Steamworks). The depot
scripts exclude it.

When the Steam API cannot start (Steam not running, not logged in, app not owned, library missing),
the game logs one line, `Steam: not available (app id …): …; running without Steam`, and runs
normally. The Steam API itself also prints a few `[S_API]` lines.

## 3. Building

On a machine with Node.js 22 or newer:

```bash
npm ci
npm run desktop:dist:win     # → release/win-unpacked/    (Idle Gambit.exe)
npm run desktop:dist:linux   # → release/linux-unpacked/  (idle-gambit)
```

Both commands first build the game (`npm run desktop:build`, static export into `out/`), then
package it with electron-builder as an unpacked folder (no installer, which is what a Steam depot
wants). The Windows build can be made on Linux; it is not code-signed (see section 12). A macOS
build has to be made on a Mac (`npm run desktop:dist`, or `desktop:release:mac` below) and is not
covered by the upload scripts (there is no macOS depot).

What is in a build folder:

- The Electron runtime and the executable (`Idle Gambit.exe` on Windows, `idle-gambit` on Linux).
- `resources/app.asar`: the game and the main process.
- `resources/app.asar.unpacked/node_modules/steamworks.js/`: the Steamworks native module and the
  Steam API library (`steam_api64.dll` / `libsteam_api.so`). Native files cannot be loaded from
  inside the asar archive, so they are unpacked. The Windows build also has a copy of
  `steam_api64.dll` next to `Idle Gambit.exe`.
- `resources/icon.png`: the window icon.

Check a build before uploading:

```bash
xvfb-run -a npm run desktop:smoke -- release/linux-unpacked/idle-gambit   # Linux, headless
npm run desktop:smoke -- "release/win-unpacked/Idle Gambit.exe"           # on Windows
npm run desktop:smoke -- "release/mac-arm64/Idle Gambit.app/Contents/MacOS/Idle Gambit"   # on a Mac
```

The smoke test needs Playwright (`npm install --no-save playwright` or `npm i -g playwright`); it
starts a new game of version 4, walks through the intro and skips the tutorial, hits the black
pieces on the board until checkmates and gold come in, buys the first Up next row with key `1`,
opens and closes the Opening Tree with `T`, checks the save on disk, quits, relaunches and
continues, and checks that a version 2 save on disk is kept as a backup while a new game starts.
It runs without Steam. On a small display it checks
the window zoom at the sizes the display allows and logs the sizes it had to skip.

### Download files for a GitHub release (not for Steam)

Players who do not use Steam can download the game from the GitHub release. These files are made
by separate scripts; the `desktop:dist*` folders for the Steam depots stay as they are.

```bash
npm run desktop:release:linux   # release/Idle-Gambit-<version>-linux-x64.AppImage and .tar.gz
npm run desktop:release:win     # release/Idle-Gambit-<version>-windows-x64.zip (also on Linux)
npm run desktop:release:mac     # on a Mac: release/Idle-Gambit-<version>-macos-apple-silicon.dmg
                                #           and release/Idle-Gambit-<version>-macos-intel.dmg
node desktop/scripts/release-files.cjs linux   # prints the paths of the files to upload (win, mac)
```

`<version>` is `version` in `package.json`; the game shows the same number on the title screen and
in the credits. Each script builds the game first, leaves the unpacked app in `release/`
(`linux-unpacked/`, `win-unpacked/`, `mac-arm64/` and `mac/`) for the smoke test, and checks that
every file exists and is at least 30 MB. The names are defined in
`desktop/scripts/release-artifacts.cjs` and pinned by its test. The Windows zip holds the files of
`win-unpacked/` at its top level (no folder inside); the Linux tar.gz holds one folder named like
the archive. Player instructions (SmartScreen, Gatekeeper, FUSE) are in the main `README.md` under
"Download and run".

### macOS

Nothing in this section has been run on a Mac yet; it was checked on Linux as far as possible
(unverified on macOS).

- **Build on a Mac**: `npm run desktop:release:mac` makes two separate apps, Apple Silicon
  (`release/mac-arm64/Idle Gambit.app`) and Intel (`release/mac/Idle Gambit.app`), each in its own
  DMG. There is no universal app: it would merge the Steam native files of both architectures into
  one bundle, which is untested. On Linux the script packs both apps unsigned as a configuration
  check and then fails, because the DMG (`hdiutil`) and the signature (`codesign`) need macOS.
- **Signing**: there is no Apple Developer ID certificate. Apple Silicon refuses to start unsigned
  code, so the app gets an ad-hoc signature, set explicitly in `package.json` → `build.mac`:
  `identity: "-"` (electron-builder 26 has no automatic ad-hoc fallback; with no identity it would
  skip signing), `hardenedRuntime: false` (with an ad-hoc signature the hardened runtime's library
  validation can refuse the Electron frameworks and the Steam library), `timestamp: "none"` (an
  ad-hoc signature has no use for Apple's timestamp server) and `notarize: false` (notarisation
  needs a Developer ID). `CSC_IDENTITY_AUTO_DISCOVERY=false` does not switch this off: it only
  stops the search for a certificate when no identity is named. The script also sets
  `CSC_FOR_PULL_REQUEST=true`, because electron-builder otherwise skips all macOS signing in a
  pull-request build. After the build it runs `codesign --verify --deep --strict` on each app,
  logs the signature kind (`adhoc` expected), checks the executable's architecture with
  `lipo -archs` and verifies the signatures of the Steam native files.
- **Icon**: electron-builder makes `Contents/Resources/icon.icns` from `build/icon.png`
  (1024 px); no `.icns` file is kept in the repository.
- **Steam**: `steamworks.js` ships `steamworksjs.darwin-arm64.node`, `steamworksjs.darwin-x64.node`
  and a universal `libsteam_api.dylib` (i386, x86_64, arm64) that the module loads from its own
  folder (`@loader_path`). They are packaged in
  `Contents/Resources/app.asar.unpacked/node_modules/steamworks.js/dist/osx/`. If they cannot be
  loaded, `desktop/steam.cjs` logs one line and the game runs without Steam. Steam on macOS has
  not been tested with a Steam client, and there is no macOS depot or launch option yet.
- **Players**: the app is not notarised, so macOS blocks the first start. The way around it
  (System Settings → Privacy & Security → *Open Anyway*, or
  `xattr -dr com.apple.quarantine "/Applications/Idle Gambit.app"`) is in the main `README.md`.
  The app needs macOS 13 or newer (`LSMinimumSystemVersion` in the bundle).
- **A notarised build later** needs an Apple Developer ID: then name that identity instead of
  `"-"`, turn the hardened runtime back on and give electron-builder the notarisation credentials
  (see the electron-builder "Code Signing" and "Notarize" documentation).

## 4. Uploading with SteamPipe

1. Download the Steamworks SDK from the partner site. Its `tools/ContentBuilder/` folder contains
   `steamcmd` (verify in Steamworks).
2. Fill in the ids (section 2) in `steam/scripts/*.vdf`.
3. Build both folders (section 3).
4. Run the upload as described in [`scripts/README.md`](scripts/README.md). The first upload asks
   for your Steam Guard code.
5. In Steamworks, open the app's SteamPipe → Builds page: the new build appears there. Set it live
   on a branch (first a private test branch or `default` before release) and publish (verify in
   Steamworks).

Upload the Linux depot from Linux (or macOS) so the executable bit of `idle-gambit` and
`chrome-sandbox` survives; files uploaded from Windows may lose it (verify in Steamworks).

## 5. Launch options (which executable)

In Steamworks under Installation → General Installation, add one launch option per operating
system (verify in Steamworks):

| OS | Executable (relative to the depot root) | Arguments | Operating system setting |
| --- | --- | --- | --- |
| Windows | `Idle Gambit.exe` | none | Windows, 64-bit |
| Linux / Steam Deck | `idle-gambit` | none (see below) | Linux + SteamOS |

Electron on Linux uses a sandbox helper (`chrome-sandbox`) that needs either user namespaces or a
setuid-root helper. Inside Steam's Linux runtime container this can fail; the symptom is that the
game does not start and prints a message about the sandbox. If that happens on a test machine or a
Steam Deck, add `--no-sandbox` as the argument of the Linux launch option (verify on a real Steam
Deck). The game only loads its own local files, so this is an accepted trade-off for Electron games,
but test without it first.

Optional: **relaunch through Steam.** Set `relaunchThroughSteam: true` in
`desktop/steam-config.cjs` (together with a real `appId`). A packaged game started outside Steam
(double-clicking the exe) then exits and asks Steam to start it, so the Steam API, overlay and
achievements always work (`SteamAPI_RestartAppIfNecessary`; the call happens in
`desktop/steam.cjs` before anything else starts). It is never active in development runs or with
app id 480. Enable it only after you have tested the build from the Steam client, and do not ship
`steam_appid.txt`, which disables the check (verify in Steamworks).

## 6. Steam overlay

The overlay (Shift+Tab) is enabled with `steamworks.js`'s `electronEnableSteamOverlay()`, called in
`desktop/steam.cjs` right after the Steam API started, before the window exists. It turns on
Chromium's in-process GPU mode and repaints the window continuously so the overlay can draw over
it. Without Steam none of this happens. The overlay could not be tested here (no Steam client);
test it from the Steam client on Windows and on a Steam Deck. On Linux, Electron overlays are known
to be unreliable (verify on a real machine).

## 7. Achievements

1. In Steamworks, open App Admin → Stats & Achievements → Achievements (verify in Steamworks).
2. Enter the 35 achievements from [`achievements.md`](achievements.md). The **API name** must match
   exactly (`FIRST_PAWN`, …): the game unlocks by that name. Display name and description are
   free text you may polish.
3. Upload two icons per achievement (achieved and unachieved/greyed). The required size and format
   are listed on that Steamworks page; this guide does not quote them (verify in Steamworks). The
   game has no achievement artwork yet.
4. Publish the changes: achievement edits only take effect for players after they are published
   (verify in Steamworks).

How the game unlocks them: the game sends all earned achievement ids once after loading a save
and each new one when it is earned (`src/components/factory/FactoryGame.tsx` → bridge →
`desktop/steam.cjs`). The list is the one of version 4 (`src/lib/factory/achievements.ts`); the
parked version 2 list and the version 3 list were never entered in Steamworks.
Each id is mapped to its API name (`desktop/lib/steam-achievements.cjs`), activated once if Steam
does not already have it, and stats are stored. Unlocks earned while Steam was not running are
therefore sent on the next start with Steam.

**Testing (not possible in this repository's container, which has no Steam client):**

1. Install Steam, log in with an account that owns the app (your developer account does, or use a
   key from Steamworks).
2. Put a `steam_appid.txt` with your app id next to the executable of a local build (or start it
   with `STEAM_APP_ID=<id>`), start Steam, then start the game. The console shows
   `Steam: connected (app id …)`.
3. Earn "Century" (deliver 100 checkmates): the Steam notification should appear and
   the achievement shows on your profile. A save with more progress (Settings → Import) unlocks the rest
   on load.
4. Reset your achievements for another test with the Steam console (`steam://open/console`) and its
   achievement reset commands (verify in Steamworks), or temporarily with steamworks.js
   `achievement.clear(name)` in a scratch script.
5. Remove `steam_appid.txt` again before building the release folders.

App id 480 (Spacewar) only proves that the Steam API starts: it does not have Idle Gambit's
achievements, so unlocks log `Steam: achievement … was not unlocked (is it defined and published in
Steamworks?)`.

## 8. Steam Cloud

The save is a few small JSON files in one folder per user. Set up Steam Auto-Cloud with the values
in [`cloud.md`](cloud.md); no code is needed. Window size and position are deliberately not synced.

## 9. Store page

- Text: [`store/description.md`](store/description.md) has the short description, "About this
  game", the feature list, suggested genres/tags and system requirements.
- Graphics: Steam needs several capsule images (main, small, header, library), a library hero and
  logo, and screenshots; a trailer is optional but recommended. The exact sizes are listed in the
  Steamworks "Graphical Assets" documentation; this guide does not quote them (verify in Steamworks).
  Capsule art should be made by an artist; the game's icon is `build/icon.svg`.
- Screenshots: seven 1920×1080 PNGs of version 4 in `store/screenshots/` (`01-first-game` (the
  first game on the Park Bench, the hand taking pieces), `02-sweep` (a sweep across the board with
  captures and coins), `03-boss-fight-check` (a boss fight on the chess clock with a CHECK! ring),
  `04-opening-tree` (the Opening Tree mid-game with a node card), `05-simul-army` (a late Simul
  board with the full army of 15), `06-coaches` (the coach strip with a coached board's win),
  `07-one-million` (checkmate number 1,000,000 and the Hall of Fame)), made by
  `scripts/screenshots.cjs` from states of the game's own pacing simulation
  (`src/lib/factory/simulate.ts`). They show the game as a 1920×1080
  window shows it: the 1280×720 layout zoomed ×1.5. Regenerate after UI changes with
  `npm run desktop:build` (if `out/` is stale), then
  `xvfb-run -a -s "-screen 0 1920x1080x24" node steam/scripts/screenshots.cjs` (add `03 05` to redo
  only some).
- Content survey, pricing, release date and supported languages (English only) are filled in on
  the partner site.

## 10. Review and release checklist

Valve reviews the store page and the build before the game can be released; the "Coming Soon"
page usually has to be public for a minimum time before release. Look up the current review times
and the minimum Coming Soon period on the partner site (verify in Steamworks).

- [ ] App id in `desktop/steam-config.cjs`; depot ids and app id in `steam/scripts/*.vdf`.
- [ ] Depots created with the right operating systems; launch options for Windows and Linux.
- [ ] 35 achievements entered with icons, published.
- [ ] Auto-Cloud configured as in `cloud.md`; tested by playing on one machine and continuing on another.
- [ ] Store page text, tags, system requirements, capsules, screenshots, content survey, price.
- [ ] `npm run check` green, then `npm run desktop:dist:win` and `npm run desktop:dist:linux`.
- [ ] Smoke test on both build folders.
- [ ] Builds uploaded, set live on a private branch, installed through Steam on Windows and on a
      Steam Deck (or Linux), and tested: game starts, overlay opens, an achievement unlocks, the save
      survives a restart, cloud sync works.
- [ ] Optional: `relaunchThroughSteam: true`, rebuilt, re-uploaded, tested.
- [ ] Store page and build submitted for review; Coming Soon page live.
- [ ] Build set live on `default`; release.

## 11. Steam Deck

- The Deck runs the **Linux build** natively (Steam picks the Linux depot when the launch option
  is marked for Linux/SteamOS). It could also run the Windows build through Proton, but the native
  build is the one to test.
- The Deck screen is **1280×800**. The game is laid out for 1280×720 and up (window minimum
  1024×640) and starts fullscreen if it was fullscreen last time; `F11` / `Alt+Enter` toggle it. Check
  on a Deck that the layout fills 1280×800 and that text is readable at that size.
- **Controller support is not implemented.** The game is played with mouse/touch and keyboard
  shortcuts. On a Deck the touchscreen acts as a mouse and the trackpads can drive the pointer with
  a Steam Input "mouse" style controller configuration that you set as the default in Steamworks
  (verify in Steamworks). Typing (save import) needs the on-screen keyboard (Steam + X).
- Valve tests Deck compatibility itself. A game without full controller support is unlikely to be
  rated "Verified"; "Playable" is the realistic target (verify in Steamworks).
- The Steam library (`steamworks.js` native module) needs glibc 2.34 or newer; SteamOS has it. On
  older Linux systems the game runs without Steam features (checked in this repository with
  `objdump`; the Electron binary itself needs glibc 2.25).

## 12. Code signing (Windows)

The Windows build is not signed. Players who install through Steam usually do not see a
SmartScreen warning because Steam starts the game, but unsigned executables are more often flagged
by antivirus software (verify with your own tests). Signing needs a code-signing certificate from a
certificate authority, bought by you; electron-builder can sign during the Windows build (see the
electron-builder "Code Signing" documentation, environment variables `CSC_LINK` /
`CSC_KEY_PASSWORD` or `win.signtoolOptions`). Signing usually has to run on Windows or with extra
tools on Linux. Do not apply Valve's optional DRM wrapper to the Electron executable without
testing it (verify in Steamworks).

## 13. Done in this repo vs. still to do

**Done in this repository**

- Electron desktop shell, disk saves, fullscreen, unpacked Windows and Linux builds.
- Download files for GitHub releases (section 3): Linux AppImage and tar.gz, Windows zip, macOS DMGs
  for Apple Silicon and Intel (ad-hoc signed, not notarised; built only on a Mac, untested there).
- Steamworks (`steamworks.js` 0.4.0) in the main process: start in try/catch, overlay, 25
  achievements mapped to Steam API names and unlocked with catch-up, optional relaunch through
  Steam. Without Steam the game runs normally (tested).
- Native Steam files packaged outside the asar archive for Windows and Linux.
- SteamPipe build scripts with placeholders, the achievements table, Auto-Cloud settings, store text.

**You still have to do**

- Partner account, Steam Direct fee, app creation; app id and depot ids into the files of section 2.
- Achievements and their icons in Steamworks; Auto-Cloud settings; launch options.
- Store page: capsule art, screenshots, optional trailer, pricing, content survey.
- Upload builds with `steamcmd`, test them from the Steam client (achievements, overlay, cloud,
  Steam Deck), submit for review, release.
- Optional: Windows code signing; controller support for a better Deck rating; macOS on Steam (a
  macOS depot and launch option; the macOS build itself is in section 3, untested on a Mac).
