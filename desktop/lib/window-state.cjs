"use strict";
// Window size, position and fullscreen, remembered in `<userData>/window.json`. Everything read
// from the file is validated: bad values fall back to the defaults, and a window that would not
// be visible on any current display (monitor unplugged, resolution changed) opens centred at the
// default size.
const { readTextSync, writeFileAtomicSync } = require("./atomic-file.cjs");

const DEFAULT_SIZE = Object.freeze({ width: 1280, height: 720 });
const MIN_SIZE = Object.freeze({ width: 1024, height: 640 });
const MAX_SIDE = 16384;
/** How much of the window must overlap a display's work area to count as visible. */
const MIN_VISIBLE = Object.freeze({ width: 160, height: 80 });

function isInt(value) {
  return typeof value === "number" && Number.isInteger(value);
}

function isRect(area) {
  return area !== null && typeof area === "object" && [area.x, area.y, area.width, area.height].every(isInt);
}

function overlap(a, b) {
  const width = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const height = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return { width: Math.max(0, width), height: Math.max(0, height) };
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

/**
 * Validated window state from untrusted data. `workAreas` are the work areas of the current
 * displays (`screen.getAllDisplays().map(d => d.workArea)`). Returns `{ width, height,
 * fullscreen, maximized }` plus `x` and `y` when the saved position is usable.
 */
function sanitizeWindowState(raw, workAreas) {
  const data = raw !== null && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const flags = { fullscreen: data.fullscreen === true, maximized: data.maximized === true };
  const defaults = { ...DEFAULT_SIZE, ...flags };
  if (!isInt(data.width) || !isInt(data.height)) return defaults;
  let width = clamp(data.width, MIN_SIZE.width, MAX_SIDE);
  let height = clamp(data.height, MIN_SIZE.height, MAX_SIDE);
  if (data.x === undefined && data.y === undefined) return { width, height, ...flags };
  if (!isInt(data.x) || !isInt(data.y)) return defaults;
  const rect = { x: data.x, y: data.y, width, height };
  const areas = Array.isArray(workAreas) ? workAreas.filter(isRect) : [];
  const home = areas.find((area) => {
    const o = overlap(area, rect);
    return o.width >= MIN_VISIBLE.width && o.height >= MIN_VISIBLE.height;
  });
  if (!home) return defaults;
  // Never larger than the display it is on (but never below the minimum size either).
  width = Math.max(MIN_SIZE.width, Math.min(width, home.width));
  height = Math.max(MIN_SIZE.height, Math.min(height, home.height));
  return { x: data.x, y: data.y, width, height, ...flags };
}

/** Reads and validates `window.json`; defaults when it is missing or broken. */
function readWindowState(file, workAreas) {
  const text = readTextSync(file);
  let raw = null;
  if (text !== null) {
    try {
      raw = JSON.parse(text);
    } catch {
      raw = null;
    }
  }
  return sanitizeWindowState(raw, workAreas);
}

/** Writes the window state; returns false when the file cannot be written. */
function writeWindowState(file, state) {
  const { x, y, width, height } = state;
  const data = { x, y, width, height, fullscreen: state.fullscreen === true, maximized: state.maximized === true };
  try {
    writeFileAtomicSync(file, `${JSON.stringify(data, null, 2)}\n`);
    return true;
  } catch {
    return false;
  }
}

module.exports = { DEFAULT_SIZE, MIN_SIZE, MIN_VISIBLE, sanitizeWindowState, readWindowState, writeWindowState };
