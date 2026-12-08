// Persistence of version 4. The only module in src/lib/factory that touches storage; every access
// is wrapped in try/catch. The live save uses the same slot as versions 2 and 3 (localStorage key
// `idle-gambit-save`, the desktop shell's `save.json` through the bridge). A save of version 1, 2
// or 3 is not converted (SPEC §15.10): it is kept as a backup (browser: a localStorage key per
// version; desktop: the bridge's `backupSave`, which files a version 3 save as `save.v3.json`) and
// a new game starts; the title screen says so once.
import { getDesktop } from "../desktop";
import { SAVE_BACKUP_KEY, SAVE_KEY, SAVE_V2_BACKUP_KEY, SAVE_V3_BACKUP_KEY } from "./constants";
import { isLegacySave, isV3Save, sanitizeState } from "./sanitize";
import { createInitialState } from "./state";
import type { FactoryState } from "./types";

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

/** The persisted form: transient UI fields (toasts, ceremonies, offline report) are not stored. */
export function serialize(state: FactoryState): string {
  return JSON.stringify({ ...state, toasts: [], nextToastId: 1, ceremonies: [], nextCeremonyId: 1, offline: null, flashes: [] });
}

export type LoadStatus =
  /** No save found (or storage unavailable): new game. */
  | "new"
  /** Version 4 save loaded (invalid fields repaired). */
  | "loaded"
  /** A version 1 or 2 save was found: kept as a backup, new game. */
  | "legacy"
  /** A version 3 save was found: kept as a backup, new game. */
  | "v3"
  /** Unreadable or foreign save: kept as a backup, new game. */
  | "corrupt";

export interface LoadResult {
  state: FactoryState;
  status: LoadStatus;
}

type Parsed = { kind: "v4"; state: FactoryState } | { kind: "v3" } | { kind: "legacy" } | { kind: "corrupt" };

function parse(raw: string, now: number): Parsed {
  let json: unknown = null;
  try {
    json = JSON.parse(raw);
  } catch {
    return { kind: "corrupt" };
  }
  const state = sanitizeState(json, now);
  if (state) return { kind: "v4", state };
  if (isV3Save(json)) return { kind: "v3" };
  return isLegacySave(json) ? { kind: "legacy" } : { kind: "corrupt" };
}

/** Writes the save to `localStorage`. False when storage is unavailable or full. */
export function saveGame(state: FactoryState): boolean {
  return writeLocal(SAVE_KEY, serialize(state));
}

/**
 * Reads and validates the browser save. Offline progress is NOT applied here: dispatch
 * `{ type: "offline", now }` after loading.
 */
export function loadGame(now: number): LoadResult {
  const raw = readLocal(SAVE_KEY);
  if (raw === null) return { state: createInitialState(now), status: "new" };
  const parsed = parse(raw, now);
  if (parsed.kind === "v4") return { state: parsed.state, status: "loaded" };
  if (parsed.kind === "v3") {
    writeLocal(SAVE_V3_BACKUP_KEY, raw);
    return { state: createInitialState(now), status: "v3" };
  }
  if (parsed.kind === "legacy") {
    writeLocal(SAVE_V2_BACKUP_KEY, raw);
    return { state: createInitialState(now), status: "legacy" };
  }
  writeLocal(SAVE_BACKUP_KEY, raw);
  return { state: createInitialState(now), status: "corrupt" };
}

/**
 * `loadGame` through the storage adapter: with the desktop bridge the save is read from disk and
 * a legacy or unreadable save is kept through `backupSave`; without it this is `loadGame`.
 * Never rejects.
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
  if (typeof raw !== "string") return { state: createInitialState(now), status: "new" };
  const parsed = parse(raw, now);
  if (parsed.kind === "v4") return { state: parsed.state, status: "loaded" };
  try {
    await desktop.backupSave(raw);
  } catch {
    // Keeping the copy failed; the new game still starts.
  }
  return { state: createInitialState(now), status: parsed.kind };
}

/** Autosave through the storage adapter: disk with the desktop bridge, else `localStorage`. */
export async function saveGameAsync(state: FactoryState): Promise<boolean> {
  const desktop = getDesktop();
  if (!desktop) return saveGame(state);
  try {
    return (await desktop.writeSave(serialize(state))) === true;
  } catch {
    return false;
  }
}

/** Synchronous save for shutdown (`pagehide`, `beforeunload`). */
export function saveGameOnExit(state: FactoryState): boolean {
  const desktop = getDesktop();
  if (!desktop) return saveGame(state);
  try {
    return desktop.writeSaveSync(serialize(state)) === true;
  } catch {
    return false;
  }
}

/** Removes the browser save (new game from the settings). Backups are left alone. */
export function clearSave(): boolean {
  try {
    storage()?.removeItem(SAVE_KEY);
    return true;
  } catch {
    return false;
  }
}

/** The kept version 3 save of the browser, else the kept version 1/2 save, if any (for an export button). */
export function legacyBackup(): string | null {
  return readLocal(SAVE_V3_BACKUP_KEY) ?? readLocal(SAVE_V2_BACKUP_KEY);
}

/** Whether the title screen should say once that an older save was kept as a backup. */
export function keptOldSave(status: LoadStatus): boolean {
  return status === "legacy" || status === "v3";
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
export function exportSave(state: FactoryState): string {
  return toBase64(serialize(state));
}

/** Parses an export string (base64 or raw JSON); null when it is not a version 4 save. */
export function importSave(text: string, now: number): FactoryState | null {
  try {
    const trimmed = text.trim().replace(/\s+/g, "");
    if (trimmed.length === 0) return null;
    const json = trimmed.startsWith("{") ? text.trim() : fromBase64(trimmed);
    return sanitizeState(JSON.parse(json), now);
  } catch {
    return null;
  }
}
