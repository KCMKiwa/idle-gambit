"use strict";
// The save on disk (SPEC §11): `<userData>/saves/save.json`, written atomically, with a rolling
// `save.bak.json` (the previous save), `save.v3.json` (a version 3 save, which version 4 cannot
// convert: SPEC §15.10) and `save.unreadable.json` (any other save the game could not read). Both
// are kept by `backupSave`. The main process only checks that a file is a JSON object (and reads
// its `version` to file it); the game validates the contents (`sanitizeState`).
const path = require("node:path");
const { readTextSync, writeFileAtomicSync } = require("./atomic-file.cjs");

/** Largest save the shell accepts (UTF-8 bytes). Real saves are a few KB. */
const MAX_SAVE_BYTES = 4 * 1024 * 1024;

/** A non-empty string of at most MAX_SAVE_BYTES; anything else is refused before touching disk. */
function isSaveText(raw) {
  return typeof raw === "string" && raw.length > 0 && Buffer.byteLength(raw, "utf8") <= MAX_SAVE_BYTES;
}

/** True when the text parses to a JSON object (not an array, not a primitive). */
function isJsonObject(text) {
  if (typeof text !== "string") return false;
  try {
    const value = JSON.parse(text);
    return value !== null && typeof value === "object" && !Array.isArray(value);
  } catch {
    return false;
  }
}

/** True when the text is a JSON object with `version: 3` (a save of the Checkmate Factory). */
function isVersion3(text) {
  if (!isJsonObject(text)) return false;
  return JSON.parse(text).version === 3;
}

function createSaveStore(dir) {
  const file = path.join(dir, "save.json");
  const backupFile = path.join(dir, "save.bak.json");
  const unreadableFile = path.join(dir, "save.unreadable.json");
  const v3File = path.join(dir, "save.v3.json");

  /**
   * The save text: `save.json`, or `save.bak.json` when the main file is missing or not a JSON
   * object. When neither is good, the main file's text is returned as it is (the game reports it
   * as corrupt, keeps a copy through `backupUnreadable` and starts fresh); null means no save.
   */
  function read() {
    const main = readTextSync(file);
    if (isJsonObject(main)) return main;
    const backup = readTextSync(backupFile);
    if (isJsonObject(backup)) return backup;
    return main;
  }

  /** Writes a new save; the current one (when it is JSON) becomes `save.bak.json` first. */
  function write(raw) {
    if (!isSaveText(raw)) return false;
    try {
      const current = readTextSync(file);
      if (isJsonObject(current)) writeFileAtomicSync(backupFile, current);
      writeFileAtomicSync(file, raw);
      return true;
    } catch {
      return false;
    }
  }

  /** Keeps a copy of a save the game could not read next to the real one (a version 3 save as `save.v3.json`). */
  function backupUnreadable(raw) {
    if (!isSaveText(raw)) return false;
    try {
      writeFileAtomicSync(isVersion3(raw) ? v3File : unreadableFile, raw);
      return true;
    } catch {
      return false;
    }
  }

  return { dir, file, backupFile, unreadableFile, v3File, read, write, backupUnreadable };
}

module.exports = { MAX_SAVE_BYTES, isSaveText, isJsonObject, isVersion3, createSaveStore };
