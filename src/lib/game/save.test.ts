import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installFakeDesktop, uninstallFakeDesktop } from "../desktop.fake";
import { LESSON_IDS } from "../lessonIds";
import { SAVE_ADOPTED_KEY, SAVE_BACKUP_KEY, SAVE_KEY } from "./constants";
import { reduce } from "./reducer";
import { sanitizeState } from "./sanitize";
import {
  clearSave,
  exportSave,
  importSave,
  loadGame,
  loadGameAsync,
  saveGame,
  saveGameAsync,
  saveGameOnExit,
  serialize,
} from "./save";
import { createInitialState } from "./state";
import type { GameState } from "./types";

const NOW = 5_000_000;

function played(): GameState {
  let s = createInitialState(NOW - 1000);
  for (let i = 0; i < 12; i++) s = reduce(s, { type: "solve", lessonId: "pawn" });
  s = reduce(s, { type: "hire", lessonId: "pawn", amount: "max" });
  s = reduce(s, { type: "setSetting", key: "relaxedTimers", value: true });
  s = reduce(s, { type: "markIntroSeen", lessonId: "pawn" });
  return reduce(s, { type: "tick", now: NOW });
}

beforeEach(() => localStorage.clear());
afterEach(() => {
  vi.restoreAllMocks();
  uninstallFakeDesktop();
});

describe("saveGame / loadGame", () => {
  it("round-trips the state (without transient toasts and offline report)", () => {
    const s = played();
    expect(s.toasts.length).toBeGreaterThan(0);
    expect(saveGame(s)).toBe(true);
    const { state, status } = loadGame(NOW + 10);
    expect(status).toBe("loaded");
    expect(state).toEqual({ ...s, toasts: [], nextToastId: 1, offline: null });
  });

  it("returns a fresh state when there is no save", () => {
    const { state, status } = loadGame(NOW);
    expect(status).toBe("new");
    expect(state).toEqual(createInitialState(NOW));
  });

  it("corrupt or foreign data → fresh state, raw string kept as backup", () => {
    for (const raw of ["{not json", JSON.stringify({ hello: "world" }), JSON.stringify([1, 2]), "null", JSON.stringify({ version: 99, lessons: {} })]) {
      localStorage.setItem(SAVE_KEY, raw);
      const { state, status } = loadGame(NOW);
      expect(status).toBe("corrupt");
      expect(state).toEqual(createInitialState(NOW));
      expect(localStorage.getItem(SAVE_BACKUP_KEY)).toBe(raw);
    }
  });

  it("survives a throwing localStorage", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("denied");
    });
    expect(saveGame(played())).toBe(false);
    expect(loadGame(NOW).status).toBe("new");
  });

  it("clearSave removes the save", () => {
    saveGame(played());
    expect(clearSave()).toBe(true);
    expect(localStorage.getItem(SAVE_KEY)).toBeNull();
  });
});

describe("storage adapter without the desktop bridge (browser)", () => {
  it("loadGameAsync / saveGameAsync / saveGameOnExit use localStorage", async () => {
    const s = played();
    expect(await saveGameAsync(s)).toBe(true);
    expect(localStorage.getItem(SAVE_KEY)).toBe(serialize(s));
    expect(await loadGameAsync(NOW)).toEqual(loadGame(NOW));
    localStorage.clear();
    expect(saveGameOnExit(s)).toBe(true);
    expect(localStorage.getItem(SAVE_KEY)).toBe(serialize(s));
  });

  it("keeps the corrupt-save backup behaviour", async () => {
    localStorage.setItem(SAVE_KEY, "{broken");
    const { status } = await loadGameAsync(NOW);
    expect(status).toBe("corrupt");
    expect(localStorage.getItem(SAVE_BACKUP_KEY)).toBe("{broken");
  });
});

describe("storage adapter with the desktop bridge", () => {
  it("loads the disk save", async () => {
    const s = played();
    const desktop = installFakeDesktop(serialize(s));
    const { state, status } = await loadGameAsync(NOW + 10);
    expect(status).toBe("loaded");
    expect(state).toEqual({ ...s, toasts: [], nextToastId: 1, offline: null });
    expect(desktop.loadSave).toHaveBeenCalledTimes(1);
  });

  it("writes to disk, not to localStorage", async () => {
    const desktop = installFakeDesktop();
    const s = played();
    expect(await saveGameAsync(s)).toBe(true);
    expect(desktop.writeSave).toHaveBeenCalledWith(serialize(s));
    expect(saveGameOnExit(s)).toBe(true);
    expect(desktop.writeSaveSync).toHaveBeenCalledWith(serialize(s));
    expect(localStorage.getItem(SAVE_KEY)).toBeNull();
  });

  it("reports failed writes as false, also when the bridge throws", async () => {
    const desktop = installFakeDesktop();
    vi.mocked(desktop.writeSave).mockResolvedValueOnce(false).mockRejectedValueOnce(new Error("ipc"));
    vi.mocked(desktop.writeSaveSync).mockImplementationOnce(() => {
      throw new Error("ipc");
    });
    expect(await saveGameAsync(played())).toBe(false);
    expect(await saveGameAsync(played())).toBe(false);
    expect(saveGameOnExit(played())).toBe(false);
  });

  it("backs up a corrupt disk save and starts fresh", async () => {
    for (const raw of ["{not json", JSON.stringify({ hello: "world" }), JSON.stringify({ version: 99, lessons: {} })]) {
      const desktop = installFakeDesktop(raw);
      const { state, status } = await loadGameAsync(NOW);
      expect(status).toBe("corrupt");
      expect(state).toEqual(createInitialState(NOW));
      expect(desktop.backupSave).toHaveBeenCalledWith(raw);
    }
  });

  it("still starts when the backup or the load fails", async () => {
    const desktop = installFakeDesktop("{broken");
    vi.mocked(desktop.backupSave).mockRejectedValueOnce(new Error("disk full"));
    expect((await loadGameAsync(NOW)).status).toBe("corrupt");
    vi.mocked(desktop.loadSave).mockRejectedValueOnce(new Error("ipc"));
    expect((await loadGameAsync(NOW)).status).toBe("new");
  });

  it("adopts a localStorage save once when there is no disk save", async () => {
    const s = played();
    localStorage.setItem(SAVE_KEY, serialize(s));
    const desktop = installFakeDesktop(null);
    const first = await loadGameAsync(NOW);
    expect(first.status).toBe("loaded");
    expect(first.state.insight).toBe(s.insight);
    expect(desktop.writeSave).toHaveBeenCalledWith(serialize(first.state));
    expect(desktop.disk).toBe(serialize(first.state));
    expect(localStorage.getItem(SAVE_ADOPTED_KEY)).not.toBeNull();

    // The disk save wins from now on; and if it disappears, the old browser save does not return.
    desktop.disk = null;
    expect((await loadGameAsync(NOW)).status).toBe("new");
  });

  it("does not mark the adoption when the disk write fails", async () => {
    localStorage.setItem(SAVE_KEY, serialize(played()));
    const desktop = installFakeDesktop(null);
    vi.mocked(desktop.writeSave).mockResolvedValueOnce(false);
    expect((await loadGameAsync(NOW)).status).toBe("loaded");
    expect(localStorage.getItem(SAVE_ADOPTED_KEY)).toBeNull();
  });

  it("ignores an unreadable localStorage save", async () => {
    localStorage.setItem(SAVE_KEY, "{broken");
    const desktop = installFakeDesktop(null);
    expect((await loadGameAsync(NOW)).status).toBe("new");
    expect(desktop.writeSave).not.toHaveBeenCalled();
  });
});

describe("sanitizeState", () => {
  it("fills defaults for every missing field", () => {
    const s = sanitizeState({ version: 1, lessons: {} }, NOW)!;
    expect(s).toEqual(createInitialState(NOW));
  });

  it("drops unknown ids and invalid numbers", () => {
    const raw = {
      ...JSON.parse(serialize(played())),
      insight: -5,
      runInsight: "lots",
      combo: Infinity,
      titles: 42,
      bestTitle: -1,
      crowns: NaN,
      matchCooldownUntil: -100,
      lastSeen: "yesterday",
      upgrades: { sharperFocus: 99, deepFocus: -2, hacked: 5 },
      crownUpgrades: { reputation: true, autoPromotion: "yes", cheat: true },
      achievements: ["first-solve", "first-solve", "made-up"],
      introSeen: ["pawn", "dragon", "pawn"],
      settings: { volume: 3, muted: "no", relaxedTimers: true },
      lessons: {
        pawn: { unlocked: false, students: -3, mastery: 1.7, coach: false },
        rook: { unlocked: true, students: 1e99, mastery: 12, coach: true, coachEnabled: "on" },
        dragon: { unlocked: true, students: 5 },
      },
      stats: { manualSolves: -1, mistakes: 3.9, timePlayedMs: Infinity },
    };
    const s = sanitizeState(JSON.parse(JSON.stringify(raw)), NOW)!;
    expect(s.insight).toBe(0);
    expect(s.runInsight).toBe(0);
    expect(s.combo).toBe(0);
    expect(s.titles).toBe(8);
    expect(s.bestTitle).toBe(8);
    expect(s.won).toBe(true);
    expect(s.crowns).toBe(0);
    expect(s.matchCooldownUntil).toBe(0);
    expect(s.lastSeen).toBe(NOW);
    expect(s.upgrades).toEqual({ sharperFocus: 6, deepFocus: 0, comboTraining: 0, academyManager: 0, analysisEngine: 0 });
    expect(s.crownUpgrades.reputation).toBe(true);
    expect(s.crownUpgrades.autoPromotion).toBe(false);
    expect("cheat" in s.crownUpgrades).toBe(false);
    expect(s.achievements).toEqual(["first-solve"]);
    expect(s.introSeen).toEqual(["pawn"]);
    expect(s.settings).toEqual({ volume: 1, muted: false, relaxedTimers: true, reducedMotion: false, crt: true });
    expect(s.lessons.pawn).toEqual({ unlocked: true, students: 0, mastery: 1, coach: false, coachEnabled: false });
    expect(s.lessons.rook.students).toBe(100_000);
    expect(s.lessons.rook.coachEnabled).toBe(true);
    expect(Object.keys(s.lessons)).toEqual([...LESSON_IDS]);
    expect(s.stats.manualSolves).toBe(0);
    expect(s.stats.mistakes).toBe(3);
    expect(s.stats.timePlayedMs).toBe(0);
    const numbers = JSON.stringify(s).match(/-?\d+(\.\d+)?(e[+-]?\d+)?/g) ?? [];
    expect(numbers.every((n) => Number.isFinite(Number(n)) && Number(n) >= 0)).toBe(true);
  });

  it("loads an older save without the Blitz and Golden Knight fields", () => {
    const old = JSON.parse(serialize(played()));
    delete old.blitzUntil;
    delete old.stats.goldenKnights;
    const s = sanitizeState(old, NOW)!;
    expect(s.blitzUntil).toBe(0);
    expect(s.stats.goldenKnights).toBe(0);
    expect(s.stats.manualSolves).toBe(12);
  });

  it("keeps a running Blitz, drops an ended one and never holds more than one full Blitz", () => {
    const at = (blitzUntil: unknown, goldenKnights: unknown = 3) =>
      sanitizeState({ ...JSON.parse(serialize(played())), blitzUntil, stats: { goldenKnights } }, NOW)!;
    expect(at(NOW + 10_000).blitzUntil).toBe(NOW + 10_000);
    expect(at(NOW + 10_000).stats.goldenKnights).toBe(3);
    expect(at(NOW - 1).blitzUntil).toBe(0);
    expect(at(NOW + 1e12).blitzUntil).toBe(NOW + 30_000);
    expect(at("soon", -4).blitzUntil).toBe(0);
    expect(at(Infinity, 2.7).stats.goldenKnights).toBe(2);
  });

  it("rejects non-saves", () => {
    expect(sanitizeState(null, NOW)).toBeNull();
    expect(sanitizeState("x", NOW)).toBeNull();
    expect(sanitizeState({ version: "1", lessons: {} }, NOW)).toBeNull();
    expect(sanitizeState({ version: 1 }, NOW)).toBeNull();
    expect(sanitizeState({ version: 2, lessons: {} }, NOW)).toBeNull();
  });
});

describe("export / import", () => {
  it("round-trips through base64", () => {
    const s = played();
    const text = exportSave(s);
    expect(text).toMatch(/^[A-Za-z0-9+/=]+$/);
    expect(importSave(text, NOW)).toEqual({ ...s, toasts: [], nextToastId: 1, offline: null });
    expect(importSave(`  ${text.slice(0, 20)}\n${text.slice(20)}  `, NOW)).toEqual(importSave(text, NOW));
  });

  it("accepts raw JSON too", () => {
    const s = played();
    expect(importSave(serialize(s), NOW)?.insight).toBe(s.insight);
  });

  it("returns null for garbage", () => {
    expect(importSave("", NOW)).toBeNull();
    expect(importSave("!!!not base64!!!", NOW)).toBeNull();
    expect(importSave(btoa("hello"), NOW)).toBeNull();
    expect(importSave(btoa(JSON.stringify({ foo: 1 })), NOW)).toBeNull();
  });
});
