"use strict";
// IPC channel names and argument checks for the bridge (`window.idleGambit`, typed in
// `src/lib/desktop.ts`). The sandboxed preload cannot require local files, so
// `desktop/preload.cjs` repeats these names; `ipc.test.ts` checks that they match.

const CHANNELS = Object.freeze({
  info: "idle-gambit:info",
  loadSave: "idle-gambit:save-load",
  writeSave: "idle-gambit:save-write",
  writeSaveSync: "idle-gambit:save-write-sync",
  backupSave: "idle-gambit:save-backup",
  isFullscreen: "idle-gambit:fullscreen-get",
  setFullscreen: "idle-gambit:fullscreen-set",
  fullscreenChanged: "idle-gambit:fullscreen-changed",
  quit: "idle-gambit:quit",
  steamAvailable: "idle-gambit:steam-available",
  unlockAchievements: "idle-gambit:achievements-unlock",
});

const MAX_ACHIEVEMENT_IDS = 256;
const ACHIEVEMENT_ID = /^[a-z0-9][a-z0-9-]{0,63}$/;

/**
 * Achievement ids from the renderer: an array (at most MAX_ACHIEVEMENT_IDS entries) of game ids
 * such as "first-solve". Entries that are not well-formed ids are dropped, duplicates removed;
 * anything that is not an array gives null.
 */
function parseAchievementIds(value) {
  if (!Array.isArray(value) || value.length > MAX_ACHIEVEMENT_IDS) return null;
  const ids = [];
  for (const id of value) {
    if (typeof id === "string" && ACHIEVEMENT_ID.test(id) && !ids.includes(id)) ids.push(id);
  }
  return ids;
}

/** `process.platform` narrowed to the three platforms the bridge reports. */
function bridgePlatform(platform) {
  return platform === "win32" || platform === "darwin" ? platform : "linux";
}

module.exports = { CHANNELS, MAX_ACHIEVEMENT_IDS, parseAchievementIds, bridgePlatform };
