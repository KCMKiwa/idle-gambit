import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { installFakeDesktop, uninstallFakeDesktop } from "../desktop.fake";
import { SAVE_BACKUP_KEY, SAVE_KEY, SAVE_V2_BACKUP_KEY } from "./constants";
import { reduce } from "./reducer";
import {
  clearSave,
  exportSave,
  importSave,
  legacyBackup,
  loadGame,
  loadGameAsync,
  saveGame,
  saveGameAsync,
  saveGameOnExit,
  serialize,
} from "./save";
import { atLeague } from "./testing";

const NOW = 5_000_000;
const V2_SAVE = JSON.stringify({ version: 2, insight: 5, lessons: { pawn: { unlocked: true } } });

function played() {
  let s = atLeague(2, { gold: 777, lastSeen: NOW - 1000, workshops: { pawn: 12, knight: 4, bishop: 2, rook: 0, queen: 0 } });
  s = reduce(s, { type: "carve", now: NOW - 1000 });
  return s;
}

describe("browser saves", () => {
  beforeEach(() => localStorage.clear());

  it("round trip without the transient fields", () => {
    const s = played();
    expect(s.toasts.length).toBeGreaterThan(0);
    expect(saveGame(s)).toBe(true);
    const { state, status } = loadGame(NOW);
    expect(status).toBe("loaded");
    expect(state).toEqual({ ...s, toasts: [], nextToastId: 1, ceremonies: [], nextCeremonyId: 1, offline: null });
    expect(JSON.parse(localStorage.getItem(SAVE_KEY)!).version).toBe(3);
  });

  it("no save: a new game", () => {
    const { state, status } = loadGame(NOW);
    expect(status).toBe("new");
    expect(state.lastSeen).toBe(NOW);
  });

  it("a version 2 save is kept under a second key and a new game starts", () => {
    localStorage.setItem(SAVE_KEY, V2_SAVE);
    const { state, status } = loadGame(NOW);
    expect(status).toBe("legacy");
    expect(state.mates).toBe(0);
    expect(localStorage.getItem(SAVE_V2_BACKUP_KEY)).toBe(V2_SAVE);
    expect(legacyBackup()).toBe(V2_SAVE);
    // The live slot still holds the old save until version 3 writes over it.
    saveGame(state);
    expect(JSON.parse(localStorage.getItem(SAVE_KEY)!).version).toBe(3);
    expect(localStorage.getItem(SAVE_V2_BACKUP_KEY)).toBe(V2_SAVE);
  });

  it("an unreadable save is kept under the backup key", () => {
    localStorage.setItem(SAVE_KEY, "{not json");
    const { status } = loadGame(NOW);
    expect(status).toBe("corrupt");
    expect(localStorage.getItem(SAVE_BACKUP_KEY)).toBe("{not json");
  });

  it("clearSave removes only the live save", () => {
    localStorage.setItem(SAVE_V2_BACKUP_KEY, V2_SAVE);
    saveGame(played());
    expect(clearSave()).toBe(true);
    expect(localStorage.getItem(SAVE_KEY)).toBeNull();
    expect(localStorage.getItem(SAVE_V2_BACKUP_KEY)).toBe(V2_SAVE);
  });

  it("export and import (base64 and raw JSON); junk is rejected", () => {
    const s = played();
    const text = exportSave(s);
    expect(importSave(text, NOW)).toEqual(JSON.parse(serialize(s)));
    expect(importSave(serialize(s), NOW)).toEqual(JSON.parse(serialize(s)));
    expect(importSave("", NOW)).toBeNull();
    expect(importSave("!!!", NOW)).toBeNull();
    expect(importSave(btoa(V2_SAVE), NOW)).toBeNull();
  });
});

describe("desktop saves", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => uninstallFakeDesktop());

  it("saves to disk and loads it back", async () => {
    const fake = installFakeDesktop();
    const s = played();
    expect(await saveGameAsync(s)).toBe(true);
    expect(fake.writeSave).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem(SAVE_KEY)).toBeNull();
    const { state, status } = await loadGameAsync(NOW);
    expect(status).toBe("loaded");
    expect(state.gold).toBe(777);
    expect(saveGameOnExit(state)).toBe(true);
    expect(fake.writeSaveSync).toHaveBeenCalledTimes(1);
  });

  it("a version 2 save on disk goes to the bridge's backup and a new game starts", async () => {
    const fake = installFakeDesktop(V2_SAVE);
    const { state, status } = await loadGameAsync(NOW);
    expect(status).toBe("legacy");
    expect(state.mates).toBe(0);
    expect(fake.backupSave).toHaveBeenCalledWith(V2_SAVE);
  });

  it("an unreadable disk save is backed up; a failing bridge never throws", async () => {
    const fake = installFakeDesktop("garbage");
    expect((await loadGameAsync(NOW)).status).toBe("corrupt");
    expect(fake.backupSave).toHaveBeenCalledWith("garbage");
    fake.loadSave = async () => {
      throw new Error("disk");
    };
    expect((await loadGameAsync(NOW)).status).toBe("new");
    fake.writeSave = async () => {
      throw new Error("disk");
    };
    expect(await saveGameAsync(played())).toBe(false);
    fake.writeSaveSync = () => {
      throw new Error("disk");
    };
    expect(saveGameOnExit(played())).toBe(false);
  });
});
