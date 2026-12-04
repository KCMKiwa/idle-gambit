"use strict";
// Steam seam for the main process. Task 6 fills this in with steamworks.js (SPEC §11): init in
// try/catch, overlay, achievement unlocks (game id "first-solve" → Steam API name "FIRST_SOLVE").
// Until then every function is a safe no-op and the game runs as if Steam were not there.
//
// Call order from main.cjs: init() once when the app is ready (before the window is created, as
// the Steam overlay needs), isAvailable() for the bridge's steamAvailable(), unlock(ids) with
// validated game ids (all earned ids after load, then each new one), shutdown() on quit.

/** Starts the Steam client API. Returns true when Steam is available. Never throws. */
function init() {
  return false;
}

/** True when init() connected to a running Steam client. */
function isAvailable() {
  return false;
}

/** Unlocks the Steam achievements for these game achievement ids; unknown ids are ignored. */
function unlock(ids) {
  void ids;
}

/** Releases the Steam client API. Safe to call when init() failed or was never called. */
function shutdown() {}

module.exports = { init, isAvailable, unlock, shutdown };
