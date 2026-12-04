"use strict";
// The Steam session of the main process, independent of Electron so it can be tested with a fake
// `steamworks.js` (SPEC §11). `desktop/steam.cjs` creates one with the real module.
//
// Rules: nothing here throws. When the Steam API cannot start (Steam not running, native library
// missing, unsupported platform, no app id) the session is "off" and every call is a no-op.
// Achievement ids that arrive before init() are kept and sent once Steam is ready.

const { steamApiNameFor } = require("./steam-achievements.cjs");
const { isRealAppId, parseAppId } = require("./steam-app-id.cjs");

function message(err) {
  return err && typeof err.message === "string" ? err.message : String(err);
}

/**
 * @param {object} [options]
 * @param {() => any} [options.load]   returns the steamworks.js module (may throw)
 * @param {(line: string) => void} [options.log]
 */
function createSteamSession({ load = () => require("steamworks.js"), log = (line) => console.log(line) } = {}) {
  /** "idle" before init(), "ready" with a client, "off" without Steam. */
  let state = "idle";
  let client = null;
  /** Game ids received before init(). */
  const pending = new Set();
  /** Game ids already activated (or found activated) on Steam. */
  const done = new Set();
  /** Game ids whose failure was logged already (one line each). */
  const failed = new Set();

  function safeLog(line) {
    try {
      log(line);
    } catch {
      // logging must not break the game
    }
  }

  /** Activates the given known game ids on Steam; returns how many were newly activated. */
  function activateAll(ids) {
    let activated = 0;
    for (const id of ids) {
      if (done.has(id)) continue;
      const name = steamApiNameFor(id);
      if (name === null) continue;
      try {
        if (client.achievement.isActivated(name) === true) {
          done.add(id);
          continue;
        }
        if (client.achievement.activate(name) === true) {
          done.add(id);
          activated++;
        } else if (!failed.has(id)) {
          failed.add(id);
          safeLog(`Steam: achievement ${name} was not unlocked (is it defined and published in Steamworks?)`);
        }
      } catch (err) {
        if (!failed.has(id)) {
          failed.add(id);
          safeLog(`Steam: achievement ${name} failed: ${message(err)}`);
        }
      }
    }
    if (activated > 0) {
      // Uploads the new unlocks right away (activate() may already have done so; storing twice is harmless).
      try {
        if (client.stats && typeof client.stats.store === "function") client.stats.store();
      } catch (err) {
        safeLog(`Steam: storing stats failed: ${message(err)}`);
      }
    }
    return activated;
  }

  /**
   * Starts the Steam API for `appId` (null: no app id, Steam stays off). `overlay` enables the
   * Steam overlay for Electron after a successful start; it has to run before the app is ready.
   * Returns true when Steam is available. Only the first call does anything.
   */
  function init(appId, { overlay = false } = {}) {
    if (state !== "idle") return state === "ready";
    const id = parseAppId(appId);
    if (id === null) {
      state = "off";
      pending.clear();
      safeLog("Steam: no app id configured, running without Steam");
      return false;
    }
    let steamworks;
    try {
      steamworks = load();
      client = steamworks.init(id);
      if (!client || typeof client !== "object" || !client.achievement) throw new Error("steamworks.js returned no client");
    } catch (err) {
      state = "off";
      client = null;
      pending.clear();
      safeLog(`Steam: not available (app id ${id}): ${message(err)}; running without Steam`);
      return false;
    }
    state = "ready";
    safeLog(`Steam: connected (app id ${id})`);
    if (overlay) {
      try {
        steamworks.electronEnableSteamOverlay();
      } catch (err) {
        safeLog(`Steam: overlay could not be enabled: ${message(err)}`);
      }
    }
    if (pending.size > 0) {
      const queued = [...pending];
      pending.clear();
      activateAll(queued);
    }
    return true;
  }

  /** Unlocks the Steam achievements for these game ids; unknown ids are ignored. */
  function unlock(ids) {
    if (!Array.isArray(ids)) return;
    const known = ids.filter((id) => steamApiNameFor(id) !== null);
    if (state === "idle") {
      for (const id of known) pending.add(id);
    } else if (state === "ready") {
      activateAll(known);
    }
  }

  function isAvailable() {
    return state === "ready";
  }

  /**
   * The opt-in relaunch guard for release builds: when `enabled`, the app is packaged and `appId`
   * is a real app id (not 480), asks Steam whether the game was started outside Steam. True means
   * Steam is starting the game again and this process must exit at once. Never throws.
   */
  function relaunchThroughSteam({ appId, enabled, packaged }) {
    if (enabled !== true || packaged !== true || !isRealAppId(appId)) return false;
    try {
      return load().restartAppIfNecessary(appId) === true;
    } catch (err) {
      safeLog(`Steam: relaunch check failed: ${message(err)}`);
      return false;
    }
  }

  /** Stops using Steam. steamworks.js 0.4.0 has no SteamAPI_Shutdown call; the process exit ends the session. */
  function shutdown() {
    state = "off";
    client = null;
    pending.clear();
  }

  return { init, unlock, isAvailable, relaunchThroughSteam, shutdown };
}

module.exports = { createSteamSession };
