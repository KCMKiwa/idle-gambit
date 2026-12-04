# SteamPipe upload scripts

| File | Uploads |
| --- | --- |
| `app_build.vdf` | The app build: both depots below in one build |
| `depot_build_windows.vdf` | `release/win-unpacked/` (Windows x64) |
| `depot_build_linux.vdf` | `release/linux-unpacked/` (Linux x64, Steam Deck) |
| `achievements.cjs` | Not an upload script: regenerates `steam/achievements.md` (`node steam/scripts/achievements.cjs`) |
| `screenshots.cjs` | Not an upload script: regenerates `steam/store/screenshots/` (see `steam/README.md`, section 9) |

Placeholders to replace first (see `steam/README.md`, section 2):

- `REPLACE_WITH_APP_ID` in `app_build.vdf`
- `REPLACE_WITH_WINDOWS_DEPOT_ID` in `app_build.vdf` and `depot_build_windows.vdf`
- `REPLACE_WITH_LINUX_DEPOT_ID` in `app_build.vdf` and `depot_build_linux.vdf`

All paths in the scripts are relative to the script files, so the commands below work from any
folder as long as you pass the full path of `app_build.vdf`.

## Upload

1. Build both folders from the repository root:

   ```bash
   npm ci
   npm run desktop:dist:win
   npm run desktop:dist:linux
   ```

2. Get `steamcmd`: it is in the Steamworks SDK under `tools/ContentBuilder/builder` (Windows),
   `builder_linux` and `builder_osx` (verify in Steamworks). Log in with a Steam account that has
   permission to upload builds for the app.

3. Run, from the repository root (Linux or macOS; Windows: `steamcmd.exe` and backslashes):

   ```bash
   <path-to-sdk>/tools/ContentBuilder/builder_linux/steamcmd.sh \
     +login <steam-account-name> \
     +run_app_build "$(pwd)/steam/scripts/app_build.vdf" \
     +quit
   ```

   The first login asks for the password and the Steam Guard code. To check the scripts without
   uploading, set `"Preview" "1"` in `app_build.vdf` first.

4. Logs land in `release/steampipe-output/`. The build then appears in Steamworks under
   SteamPipe → Builds, where you set it live on a branch (verify in Steamworks).

The command and the script fields follow the Steamworks SteamPipe documentation as remembered when
this was written; check them against <https://partner.steamgames.com/doc/sdk/uploading> before the
first upload (verify in Steamworks).
