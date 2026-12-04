// Persistence. The only module in src/lib/game that touches storage; every access is wrapped in
// try/catch so private mode, quotas, a missing `localStorage` or a failing disk never crash the
// game. Storage adapter: in the desktop shell (`getDesktop()`), saves go to disk through the
// bridge (async variants below); in a browser they go to `localStorage` (sync API, also used by
// the async variants when there is no bridge).
import { getDesktop, type DesktopBridge } from "../desktop";
import { SAVE_ADOPTED_KEY, SAVE_BACKUP_KEY, SAVE_KEY } from "./constants";
import { sanitizeState } from "./sanitize";
import { createInitialState } from "./state";
import type { GameState } from "./types";

function storage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

function readLocal(key: string): string | null {
  try {
    return storage()?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function writeLocal(key: string, value: string): boolean {
  try {
    const ls = storage();
    if (!ls) return false;
    ls.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

/** The validated state in a save string, or null when it is not a readable Idle Gambit save. */
function parseSave(raw: string, now: number): GameState | null {
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(raw);
  } catch {
    parsed = null;
  }
  return sanitizeState(parsed, now);
}

/** The persisted form: transient UI fields (toasts, offline report) are not stored. */
export function serialize(state: GameState): string {
  return JSON.stringify({ ...state, toasts: [], nextToastId: 1, offline: null });
}

/** Writes the save to `localStorage`. Returns false when storage is unavailable or full. */
export function saveGame(state: GameState): boolean {
  return writeLocal(SAVE_KEY, serialize(state));
}

export type LoadStatus =
  /** No save found (or storage unavailable): fresh state. */
  | "new"
  /** Save loaded (invalid fields replaced by defaults). */
  | "loaded"
  /** Save unreadable or foreign: fresh state, raw string kept under the backup key. */
  | "corrupt";

export interface LoadResult {
  state: GameState;
  status: LoadStatus;
}

/**
 * Reads and validates the save. Offline progress is NOT applied here: dispatch
 * `{ type: "applyOffline", now }` after loading to credit it and fill `state.offline`.
 */
export function loadGame(now: number): LoadResult {
  const raw = readLocal(SAVE_KEY);
  if (raw === null) return { state: createInitialState(now), status: "new" };
  const state = parseSave(raw, now);
  if (state) return { state, status: "loaded" };
  // If even the backup cannot be written, nothing more can be done; the fresh state still loads.
  writeLocal(SAVE_BACKUP_KEY, raw);
  return { state: createInitialState(now), status: "corrupt" };
}

/**
 * A `localStorage` save from before the desktop shell kept saves on disk: adopted once (written
 * to disk, then marked with SAVE_ADOPTED_KEY so a later missing disk save does not bring it back).
 */
async function adoptLocalSave(desktop: DesktopBridge, now: number): Promise<LoadResult | null> {
  if (readLocal(SAVE_ADOPTED_KEY) !== null) return null;
  const raw = readLocal(SAVE_KEY);
  if (raw === null) return null;
  const state = parseSave(raw, now);
  if (!state) return null;
  let written = false;
  try {
    written = (await desktop.writeSave(serialize(state))) === true;
  } catch {
    written = false;
  }
  if (written) writeLocal(SAVE_ADOPTED_KEY, String(now));
  return { state, status: "loaded" };
}

/**
 * `loadGame` through the storage adapter. With the desktop bridge the save is read from disk; a
 * corrupt disk save is kept through `backupSave` before a fresh state starts, and without a disk
 * save a `localStorage` save is adopted once. Without the bridge this is `loadGame`. Never rejects.
 */
export async function loadGameAsync(now: number): Promise<LoadResult> {
  const desktop = getDesktop();
  if (!desktop) return loadGame(now);
  let raw: unknown = null;
  try {
    raw = await desktop.loadSave();
  } catch {
    raw = null;
  }
  if (typeof raw === "string") {
    const state = parseSave(raw, now);
    if (state) return { state, status: "loaded" };
    try {
      await desktop.backupSave(raw);
    } catch {
      // Keeping the copy failed; the fresh state still loads.
    }
    return { state: createInitialState(now), status: "corrupt" };
  }
  return (await adoptLocalSave(desktop, now)) ?? { state: createInitialState(now), status: "new" };
}

/** Autosave through the storage adapter: disk with the desktop bridge, else `localStorage`. */
export async function saveGameAsync(state: GameState): Promise<boolean> {
  const desktop = getDesktop();
  if (!desktop) return saveGame(state);
  try {
    return (await desktop.writeSave(serialize(state))) === true;
  } catch {
    return false;
  }
}

/**
 * Synchronous save for shutdown (`pagehide`, `beforeunload`): the desktop bridge blocks until the
 * file is on disk, so quitting never loses progress. Without the bridge this is `saveGame`.
 */
export function saveGameOnExit(state: GameState): boolean {
  const desktop = getDesktop();
  if (!desktop) return saveGame(state);
  try {
    return desktop.writeSaveSync(serialize(state)) === true;
  } catch {
    return false;
  }
}

/**
 * Removes the `localStorage` save (hard reset). The backup key is left alone. On desktop the disk
 * save is replaced by the reset state at the next save.
 */
export function clearSave(): boolean {
  try {
    storage()?.removeItem(SAVE_KEY);
    return true;
  } catch {
    return false;
  }
}

function toBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

function fromBase64(text: string): string {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

/** Base64 export string of the save. */
export function exportSave(state: GameState): string {
  return toBase64(serialize(state));
}

/**
 * Parses an export string (base64, or raw JSON as a convenience). Returns null when the text is
 * not a valid Idle Gambit save. `now` only replaces a missing or invalid `lastSeen`.
 */
export function importSave(text: string, now: number): GameState | null {
  try {
    const trimmed = text.trim().replace(/\s+/g, "");
    if (trimmed.length === 0) return null;
    const json = trimmed.startsWith("{") ? text.trim() : fromBase64(trimmed);
    return sanitizeState(JSON.parse(json), now);
  } catch {
    return null;
  }
}
