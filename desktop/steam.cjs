"use strict";
// Steam seam for the main process (SPEC §11): steamworks.js with the overlay and achievements.
// The logic lives in lib/steam-client.cjs (tested with a fake client); this file connects it to
// Electron, the file system and desktop/steam-config.cjs. Nothing here throws: without Steam
// (not running, library missing, unsupported platform, no app id) the game runs normally.
//
// Call order from main.cjs, all before the app is ready:
//   relaunchThroughSteam()  first; true means Steam starts the game again and this process exits
//   init()                  starts the Steam API and, on success, enables the Steam overlay. The
//                           overlay needs Chromium switches (in-process GPU) that only work when
//                           appended before `ready`, and the Steam API started before the window's
//                           graphics are created.
// Then isAvailable() for the bridge's steamAvailable(), unlock(ids) with validated game ids (all
// earned ids after load, then each new one), shutdown() on quit.
const fs = require("node:fs");
const path = require("node:path");
const { app } = require("electron");
const { createSteamSession } = require("./lib/steam-client.cjs");
const { normalizeSteamConfig, resolveAppId } = require("./lib/steam-app-id.cjs");

const PROJECT_ROOT = path.join(__dirname, "..");

const session = createSteamSession({ load: () => require("steamworks.js") });

function readConfig() {
  try {
    return normalizeSteamConfig(require("./steam-config.cjs"));
  } catch {
    return normalizeSteamConfig(null);
  }
}

function readTextFile(file) {
  try {
    return fs.readFileSync(file, "utf8");
  } catch {
    return null;
  }
}

/** Folders that may hold steam_appid.txt: next to the executable; in development also the project root. */
function appIdDirs() {
  const exeDir = path.dirname(process.execPath);
  return app.isPackaged ? [exeDir] : [PROJECT_ROOT, exeDir];
}

/**
 * The opt-in "relaunch through Steam" guard (desktop/steam-config.cjs → relaunchThroughSteam).
 * True when the game was started outside Steam and Steam is starting it again: exit at once.
 */
function relaunchThroughSteam() {
  try {
    const config = readConfig();
    return session.relaunchThroughSteam({ appId: config.appId, enabled: config.relaunchThroughSteam, packaged: app.isPackaged });
  } catch (err) {
    console.error("Steam relaunch check failed:", err);
    return false;
  }
}

/** Starts the Steam client API and the overlay. Returns true when Steam is available. Never throws. */
function init() {
  try {
    const { appId } = resolveAppId({
      env: process.env,
      dirs: appIdDirs(),
      readFile: readTextFile,
      configured: readConfig().appId,
      packaged: app.isPackaged,
    });
    return session.init(appId, { overlay: true });
  } catch (err) {
    console.error("Steam init failed:", err);
    return false;
  }
}

/** True when init() connected to a running Steam client. */
function isAvailable() {
  return session.isAvailable();
}

/** Unlocks the Steam achievements for these game achievement ids; unknown ids are ignored. */
function unlock(ids) {
  try {
    session.unlock(ids);
  } catch (err) {
    console.error("Steam achievement unlock failed:", err);
  }
}

/** Releases the Steam client API. Safe to call when init() failed or was never called. */
function shutdown() {
  session.shutdown();
}

module.exports = { init, isAvailable, unlock, shutdown, relaunchThroughSteam };
