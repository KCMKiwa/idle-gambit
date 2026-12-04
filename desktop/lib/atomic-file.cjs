"use strict";
// Crash-safe file writes: the data goes to a temp file in the same folder, is flushed to disk,
// and then renamed over the target, so a reader sees either the old or the new file, never half
// of one. Synchronous on purpose: saves are a few KB, and one code path serves both the
// autosave and the write during shutdown without any interleaving.
const fs = require("node:fs");
const path = require("node:path");

/** Rename errors that Windows reports while a virus scanner or sync client holds the file. */
const RETRYABLE = new Set(["EPERM", "EACCES", "EBUSY"]);
const RETRIES = 4;

let counter = 0;

function sleepSync(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function renameWithRetrySync(from, to) {
  for (let attempt = 0; ; attempt++) {
    try {
      fs.renameSync(from, to);
      return;
    } catch (err) {
      if (attempt >= RETRIES || !RETRYABLE.has(err && err.code)) throw err;
      sleepSync(10 * (attempt + 1));
    }
  }
}

/** Flushes the folder entry after a rename (POSIX only; Windows cannot open folders). */
function syncDirSync(dir) {
  if (process.platform === "win32") return;
  let fd;
  try {
    fd = fs.openSync(dir, "r");
    fs.fsyncSync(fd);
  } catch {
    // Best effort: some file systems refuse to fsync a folder.
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}

/** Temp file next to `file`; hidden and ending in `.tmp`, so cloud sync rules for `*.json` skip it. */
function tempPathFor(file) {
  counter += 1;
  return path.join(path.dirname(file), `.${path.basename(file)}.${process.pid}.${counter}.tmp`);
}

/** Writes `data` to `file` atomically, creating the folder when needed. Throws on failure. */
function writeFileAtomicSync(file, data) {
  const dir = path.dirname(file);
  fs.mkdirSync(dir, { recursive: true });
  const tmp = tempPathFor(file);
  let fd;
  try {
    fd = fs.openSync(tmp, "w");
    fs.writeFileSync(fd, data);
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = undefined;
    renameWithRetrySync(tmp, file);
  } catch (err) {
    if (fd !== undefined) {
      try {
        fs.closeSync(fd);
      } catch {
        // Already closed or invalid; the unlink below still runs.
      }
    }
    try {
      fs.unlinkSync(tmp);
    } catch {
      // The temp file may not exist.
    }
    throw err;
  }
  syncDirSync(dir);
}

/** The file as UTF-8 text, or null when it is missing or unreadable. */
function readTextSync(file) {
  try {
    return fs.readFileSync(file, "utf8");
  } catch {
    return null;
  }
}

module.exports = { writeFileAtomicSync, readTextSync };
