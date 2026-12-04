"use strict";
// Which Steam app id the game starts the Steam API with (SPEC §11). Pure: the caller passes the
// environment, the folders to look in, a file reader and the configuration.
//
// Order: STEAM_APP_ID (environment) → steam_appid.txt in the given folders (next to the executable;
// in development also the project root) → `appId` in desktop/steam-config.cjs → 480 (Valve's
// public test app "Spacewar") only when the app is not packaged → none (the game runs without
// Steam).

const path = require("node:path");

/** Valve's public test app. Only ever used for unpackaged development runs. */
const DEV_APP_ID = 480;
const APP_ID_FILE = "steam_appid.txt";
const MAX_APP_ID = 0xffffffff;

/** A positive integer app id from a number or text (surrounding whitespace allowed), else null. */
function parseAppId(value) {
  let n;
  if (typeof value === "number") n = value;
  else if (typeof value === "string" && /^\s*\d{1,10}\s*$/.test(value)) n = Number(value.trim());
  else return null;
  return Number.isInteger(n) && n > 0 && n <= MAX_APP_ID ? n : null;
}

/** True for an app id of a real game, not missing and not the 480 test app. */
function isRealAppId(appId) {
  return parseAppId(appId) !== null && appId !== DEV_APP_ID;
}

/** desktop/steam-config.cjs, validated: `{ appId: number | null, relaunchThroughSteam: boolean }`. */
function normalizeSteamConfig(raw) {
  const config = raw !== null && typeof raw === "object" ? raw : {};
  return {
    appId: parseAppId(config.appId),
    relaunchThroughSteam: config.relaunchThroughSteam === true,
  };
}

/**
 * Resolves the app id.
 * @param {object} options
 * @param {Record<string, string | undefined>} [options.env]    process.env
 * @param {string[]} [options.dirs]                             folders that may hold steam_appid.txt, in order
 * @param {(file: string) => string | null} [options.readFile]  file text, or null when missing/unreadable
 * @param {number | null} [options.configured]                  appId from steam-config.cjs
 * @param {boolean} [options.packaged]                          app.isPackaged
 * @returns {{ appId: number | null, source: string }}
 */
function resolveAppId({ env = {}, dirs = [], readFile = () => null, configured = null, packaged = true }) {
  const fromEnv = parseAppId(env.STEAM_APP_ID);
  if (fromEnv !== null) return { appId: fromEnv, source: "STEAM_APP_ID" };
  for (const dir of dirs) {
    const file = path.join(dir, APP_ID_FILE);
    let text = null;
    try {
      text = readFile(file);
    } catch {
      text = null;
    }
    // steam_appid.txt holds the id on its first line.
    const id = typeof text === "string" ? parseAppId(text.split(/\r?\n/)[0]) : null;
    if (id !== null) return { appId: id, source: file };
  }
  const fromConfig = parseAppId(configured);
  if (fromConfig !== null) return { appId: fromConfig, source: "desktop/steam-config.cjs" };
  if (!packaged) return { appId: DEV_APP_ID, source: "development default (480)" };
  return { appId: null, source: "none" };
}

module.exports = { APP_ID_FILE, DEV_APP_ID, isRealAppId, normalizeSteamConfig, parseAppId, resolveAppId };
