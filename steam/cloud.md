# Steam Cloud (Auto-Cloud) for Idle Gambit

The game needs no Steam Cloud code: Steam's **Auto-Cloud** copies the save folder to the cloud when
the game exits and back before it starts (verify in Steamworks). This page lists what to enter.

## Where the save lives

`desktop/main.cjs` sets the user-data folder to `<appData>/Idle Gambit` (Electron's
`app.getPath("appData")` plus the app name), and the save store (`desktop/lib/save-store.cjs`)
writes into its `saves` subfolder:

| OS | Save folder | Electron `appData` |
| --- | --- | --- |
| Windows | `%APPDATA%\Idle Gambit\saves\` (`C:\Users\<name>\AppData\Roaming\Idle Gambit\saves\`) | `%APPDATA%` |
| Linux / Steam Deck | `~/.config/Idle Gambit/saves/` (`$XDG_CONFIG_HOME/Idle Gambit/saves/` when set) | `$XDG_CONFIG_HOME` or `~/.config` |
| macOS | `~/Library/Application Support/Idle Gambit/saves/` | `~/Library/Application Support` |

Files in that folder:

| File | What it is | Sync? |
| --- | --- | --- |
| `save.json` | The save (written atomically every 15 s, when hidden and on exit) | yes |
| `save.bak.json` | The previous save, used when `save.json` is damaged | yes |
| `save.unreadable.json` | Copy of a save the game could not read (rare) | harmless, matched by the pattern |
| `.save.json.<pid>.<n>.tmp` | Temporary file during a write, renamed at once | no (hidden, ends in `.tmp`) |

`window.json` (window size and position) is one folder up, in `Idle Gambit/`, and is deliberately
not synced: a window position from a desktop monitor makes no sense on a Steam Deck.

## Settings to enter

In Steamworks: App Admin → Cloud (verify in Steamworks).

1. **Byte quota per user** and **number of files per user**: the save is a few kilobytes. 1 MB and
   10 files leave ample room. Check the limits and wording on that page (verify in Steamworks).
2. Enable Steam Cloud for the app and turn on **Auto-Cloud** (root paths) (verify in Steamworks).
3. Add one root path, for Windows:

   | Field | Value |
   | --- | --- |
   | Root | `WinAppDataRoaming` |
   | Subdirectory | `Idle Gambit/saves` |
   | Pattern | `*.json` |
   | OS | Windows |
   | Recursive | no |

4. Add **root overrides** so the same cloud files map to the other systems' folders (verify in
   Steamworks: the override feature and the exact root names):

   | Original root | OS | New root | Add/replace path |
   | --- | --- | --- | --- |
   | `WinAppDataRoaming` | Linux + SteamOS | `LinuxHome` | `.config/Idle Gambit/saves` (replace the subdirectory) |
   | `WinAppDataRoaming` | macOS | `MacAppSupport` | `Idle Gambit/saves` (keep the subdirectory) |

   If Steamworks offers an XDG config root for Linux (a root that follows `$XDG_CONFIG_HOME`), use
   it with `Idle Gambit/saves` instead of `LinuxHome` + `.config/…`: it matches the game exactly
   when a player has changed `$XDG_CONFIG_HOME`. On a Steam Deck both are the same folder.
   (verify in Steamworks)

   The macOS override only matters if you ship a macOS build later.

5. Save, then publish the change (verify in Steamworks).

## Testing

1. Install the build through Steam on machine A, play a minute, close the game (the save is written
   on close).
2. Check the files in the Steam Cloud view of your account (Steam's "Steam Cloud" page in your
   account, or the app's Cloud page in Steamworks) (verify in Steamworks).
3. Start the game on machine B (or a Steam Deck): the progress should be there. The game also shows
   "while you were away" offline progress from the saved time.

The game reads the save once at start and writes it on exit, which is what Auto-Cloud expects. If
both machines were played offline, Steam shows a conflict dialog and lets the player choose
(verify in Steamworks). Export/import in Settings remains as a manual way to move a save.
