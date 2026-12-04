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

/**
 * A version 1 save as the game wrote it before "Road to 1000" (shape of `createInitialState` at
 * version 1): title 3 this run, best title 5, one Promotion behind it.
 */
const SAVE_V1 = {
  "version": 1,
  "insight": 12345.5,
  "runInsight": 5000000.0,
  "combo": 4,
  "stats": {
    "totalInsight": 90000000000.0,
    "manualSolves": 420,
    "hintedSolves": 0,
    "engineSolves": 0,
    "mistakes": 17,
    "bestCombo": 31,
    "matchesWon": 8,
    "matchesLost": 0,
    "perfectMatches": 0,
    "promotions": 1,
    "studentsHired": 250,
    "timePlayedMs": 7200000,
    "goldenKnights": 3
  },
  "lessons": {
    "pawn": {
      "unlocked": true,
      "students": 40,
      "mastery": 30,
      "coach": true,
      "coachEnabled": true
    },
    "rook": {
      "unlocked": true,
      "students": 35,
      "mastery": 27,
      "coach": false,
      "coachEnabled": false
    },
    "bishop": {
      "unlocked": true,
      "students": 30,
      "mastery": 24,
      "coach": false,
      "coachEnabled": false
    },
    "knight": {
      "unlocked": true,
      "students": 25,
      "mastery": 21,
      "coach": false,
      "coachEnabled": false
    },
    "queen": {
      "unlocked": true,
      "students": 20,
      "mastery": 18,
      "coach": false,
      "coachEnabled": false
    },
    "king": {
      "unlocked": true,
      "students": 15,
      "mastery": 15,
      "coach": false,
      "coachEnabled": false
    },
    "capture": {
      "unlocked": true,
      "students": 10,
      "mastery": 12,
      "coach": false,
      "coachEnabled": false
    },
    "check": {
      "unlocked": false,
      "students": 0,
      "mastery": 0,
      "coach": false,
      "coachEnabled": false
    },
    "escape": {
      "unlocked": false,
      "students": 0,
      "mastery": 0,
      "coach": false,
      "coachEnabled": false
    },
    "values": {
      "unlocked": false,
      "students": 0,
      "mastery": 0,
      "coach": false,
      "coachEnabled": false
    },
    "mate1": {
      "unlocked": false,
      "students": 0,
      "mastery": 0,
      "coach": false,
      "coachEnabled": false
    },
    "special": {
      "unlocked": false,
      "students": 0,
      "mastery": 0,
      "coach": false,
      "coachEnabled": false
    },
    "fork": {
      "unlocked": false,
      "students": 0,
      "mastery": 0,
      "coach": false,
      "coachEnabled": false
    }
  },
  "titles": 3,
  "bestTitle": 5,
  "matchCooldownUntil": 0,
  "upgrades": {
    "sharperFocus": 0,
    "deepFocus": 0,
    "comboTraining": 0,
    "academyManager": 0,
    "analysisEngine": 0
  },
  "crowns": 1,
  "crownsEarned": 2,
  "crownUpgrades": {
    "openingPreparation": true,
    "reputation": false,
    "endgameTablebase": false,
    "coachingTradition": false,
    "grandmastersIntuition": false,
    "simultaneousExhibition": false,
    "autoPromotion": false
  },
  "autoPromote": true,
  "achievements": [
    "first-solve",
    "solves-10",
    "title-1",
    "title-2",
    "title-3"
  ],
  "settings": {
    "volume": 0.6,
    "muted": false,
    "relaxedTimers": false,
    "reducedMotion": false,
    "crt": true
  },
  "introSeen": [
    "pawn",
    "rook"
  ],
  "lastSeen": 4000000,
  "blitzUntil": 0,
  "won": false
} as const;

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
    expect(sanitizeState({ version: 3, lessons: {} }, NOW)).toBeNull();
  });
});

describe("version 1 saves", () => {
  it("load with titles 1:1, the new fields at defaults and the tutorial finished", () => {
    const s = sanitizeState(JSON.parse(JSON.stringify(SAVE_V1)), NOW)!;
    expect(s.version).toBe(2);
    expect(s.titles).toBe(3);
    expect(s.bestTitle).toBe(5);
    expect(s.insight).toBe(12345.5);
    expect(s.runInsight).toBe(5e6);
    expect(s.lastSeen).toBe(4_000_000);
    expect(s.lessons.pawn).toEqual({ unlocked: true, students: 40, mastery: 30, coach: true, coachEnabled: true });
    expect(s.achievements).toEqual(SAVE_V1.achievements);
    expect(s.stats).toMatchObject({ checkmates: 0, manualSolves: 420, chapterSolves: 0, chapterRounds: 0, gamesPlayed: 0, gamesWon: 0, gamesDrawn: 0 });
    expect(Object.values(s.chapters).every((c) => c.progress === 0 && c.best === 0)).toBe(true);
    expect(s.play.bestBotBeaten).toBeNull();
    expect(Object.values(s.play.botWins).every((n) => n === 0)).toBe(true);
    expect(s.tutorial).toEqual({ step: 0, done: true, introSeen: true, introCheckmate: false });
  });

  it("a version 1 save without a title or much play keeps the tutorial", () => {
    const fresh = { ...JSON.parse(JSON.stringify(SAVE_V1)), titles: 0, bestTitle: 0, stats: { manualSolves: 3, totalInsight: 5 } };
    expect(sanitizeState(fresh, NOW)!.tutorial).toEqual({ step: 0, done: false, introSeen: true, introCheckmate: false });
    const untouched = { ...fresh, stats: {} };
    expect(sanitizeState(untouched, NOW)!.tutorial).toEqual({ step: 0, done: false, introSeen: false, introCheckmate: false });
    const busy = { ...fresh, stats: { manualSolves: 25 } };
    expect(sanitizeState(busy, NOW)!.tutorial.done).toBe(true);
  });

  it("keeps the title of the loaded run through the first tick", () => {
    const s = sanitizeState(JSON.parse(JSON.stringify(SAVE_V1)), NOW)!;
    expect(s.titles).toBe(3);
    expect(reduce(s, { type: "tick", now: NOW }).titles).toBe(3);
  });

  it("round-trips the new fields and sanitizes them", () => {
    let s = played();
    s = { ...s, bestTitle: 5, chapters: { ...s.chapters, safety: { progress: 7, streak: 2, best: 4 } } };
    s = { ...s, play: { ...s.play, botWins: { ...s.play.botWins, b600: 2 }, sparringRewardAt: { ...s.play.sparringRewardAt, b600: NOW } } };
    s = { ...s, tutorial: { step: 3, done: false, introSeen: true, introCheckmate: true } };
    s = { ...s, stats: { ...s.stats, checkmates: 12.375 } };
    const back = sanitizeState(JSON.parse(serialize(s)), NOW)!;
    expect(back.chapters.safety).toEqual({ progress: 7, streak: 2, best: 4 });
    expect(back.play.botWins.b600).toBe(2);
    expect(back.play.bestBotBeaten).toBe("b600");
    expect(back.play.sparringRewardAt.b600).toBe(NOW);
    expect(back.tutorial).toEqual({ step: 3, done: false, introSeen: true, introCheckmate: true });
    expect(back.stats.checkmates).toBe(12.375);

    const bad = sanitizeState(
      {
        ...JSON.parse(serialize(s)),
        chapters: { safety: { progress: -3, streak: "x", best: 1 }, dragons: { progress: 5 } },
        play: { botWins: { b400: 1.5, b9999: 3 }, sparringRewardAt: { b400: -1 }, bestBotBeaten: "b9999" },
        tutorial: { step: 99, done: "yes", introSeen: 1 },
        stats: { checkmates: -4 },
      },
      NOW,
    )!;
    expect(bad.chapters.safety).toEqual({ progress: 0, streak: 0, best: 1 });
    expect("dragons" in bad.chapters).toBe(false);
    expect(bad.play.botWins.b400).toBe(1);
    expect("b9999" in bad.play.botWins).toBe(false);
    expect(bad.play.sparringRewardAt.b400).toBe(0);
    expect(bad.play.bestBotBeaten).toBe("b400");
    expect(bad.tutorial.step).toBe(8);
    expect(typeof bad.tutorial.done).toBe("boolean");
    expect(typeof bad.tutorial.introSeen).toBe("boolean");
    expect(bad.stats.checkmates).toBe(0);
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
