"use strict";
// Game achievement id → Steam achievement API name (SPEC §11): "first-pawn" → "FIRST_PAWN".
// The main process cannot import the game's TypeScript, so the ids of
// `src/lib/factory/achievements.ts` (version 4, the Board) are repeated here;
// `steam-achievements.test.ts` fails when the two lists differ, and `steam/achievements.md` (the
// table for Steamworks) is generated from both by `steam/scripts/achievements.cjs`. An API name,
// once entered in Steamworks and released, must never change: rename a game id only together with
// a mapping that keeps the old API name. (The parked version 2 list and the version 3 list were
// never released on Steam: version 4 replaced "first-pawn", "foreman" and "perfect-cut"; before its
// release the economy task replaced "first-capture", "first-checkmate", "first-node" and "sweep-5",
// which were earned in the first seconds.)

/** The 35 game achievement ids, in the order of `ACHIEVEMENTS` in src/lib/factory/achievements.ts. */
const GAME_ACHIEVEMENT_IDS = Object.freeze([
  "captures-1000",
  "mates-100",
  "first-knight",
  "first-bishop",
  "first-rook",
  "first-queen",
  "beat-pete",
  "beat-knightley",
  "beat-bianca",
  "beat-rosa",
  "beat-queenie",
  "beat-castellan",
  "beat-zug",
  "boards-4",
  "boards-8",
  "first-coach",
  "full-army",
  "checks-blocked-25",
  "flawless-boss",
  "first-brilliancy",
  "brilliancies-10",
  "golden-knight",
  "mates-1000",
  "mates-100000",
  "one-million",
  "nodes-10",
  "nodes-100",
  "tempo-full",
  "sweep-10",
  "first-brilliant",
  "brilliants-100",
  "first-immortal",
  "first-mastery",
  "season-2",
  "title-defended",
]);

/** Characters this project allows in a Steam API name: upper-case letters, digits, underscore. */
const STEAM_API_NAME = /^[A-Z][A-Z0-9_]{0,63}$/;

/** The upper snake case form of a game id ("mastery-all-5" → "MASTERY_ALL_5"), or null if it is not a valid API name. */
function toSteamApiName(id) {
  if (typeof id !== "string") return null;
  const name = id.replace(/-/g, "_").toUpperCase();
  return STEAM_API_NAME.test(name) ? name : null;
}

/** Game id → Steam API name for every known achievement. */
const STEAM_API_NAMES = Object.freeze(
  Object.fromEntries(GAME_ACHIEVEMENT_IDS.map((id) => [id, toSteamApiName(id)])),
);

/** The Steam API name of a known game achievement id; null for unknown ids. */
function steamApiNameFor(id) {
  return typeof id === "string" && Object.prototype.hasOwnProperty.call(STEAM_API_NAMES, id) ? STEAM_API_NAMES[id] : null;
}

module.exports = { GAME_ACHIEVEMENT_IDS, STEAM_API_NAME, STEAM_API_NAMES, toSteamApiName, steamApiNameFor };
