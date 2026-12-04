// Persistence. The only module in src/lib/game that touches browser storage; every access is
// wrapped in try/catch so private mode, quotas or a missing `localStorage` never crash the game.
import { SAVE_BACKUP_KEY, SAVE_KEY } from "./constants";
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

/** The persisted form: transient UI fields (toasts, offline report) are not stored. */
export function serialize(state: GameState): string {
  return JSON.stringify({ ...state, toasts: [], nextToastId: 1, offline: null });
}

/** Writes the save. Returns false when storage is unavailable or full. */
export function saveGame(state: GameState): boolean {
  try {
    const ls = storage();
    if (!ls) return false;
    ls.setItem(SAVE_KEY, serialize(state));
    return true;
  } catch {
    return false;
  }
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
  let raw: string | null = null;
  try {
    raw = storage()?.getItem(SAVE_KEY) ?? null;
  } catch {
    raw = null;
  }
  if (raw === null) return { state: createInitialState(now), status: "new" };
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(raw);
  } catch {
    parsed = null;
  }
  const state = sanitizeState(parsed, now);
  if (state) return { state, status: "loaded" };
  try {
    storage()?.setItem(SAVE_BACKUP_KEY, raw);
  } catch {
    // Nothing more we can do; the fresh state still loads.
  }
  return { state: createInitialState(now), status: "corrupt" };
}

/** Removes the save (hard reset). The backup key is left alone. */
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
