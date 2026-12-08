// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { createSteamSession } from "./steam-client.cjs";

/** A fake steamworks.js module with a Steam account that has `activated` unlocked already. */
function fakeSteamworks({ activated = [] as string[], initError = null as Error | null, activateResult = true } = {}) {
  const unlocked = new Set(activated);
  const client = {
    achievement: {
      isActivated: vi.fn((name: string) => unlocked.has(name)),
      activate: vi.fn((name: string) => {
        if (activateResult) unlocked.add(name);
        return activateResult;
      }),
    },
    stats: { store: vi.fn(() => true) },
  };
  const steamworks = {
    init: vi.fn(() => {
      if (initError) throw initError;
      return client;
    }),
    electronEnableSteamOverlay: vi.fn(),
    restartAppIfNecessary: vi.fn(() => true),
  };
  return { module: steamworks, client, unlocked };
}

function session(fake: ReturnType<typeof fakeSteamworks> | null, load?: () => unknown) {
  const log = vi.fn();
  const steam = createSteamSession({ load: load ?? (() => fake!.module), log });
  return { steam, log };
}

describe("init", () => {
  it("connects with the app id, enables the overlay on request and logs one line", () => {
    const fake = fakeSteamworks();
    const { steam, log } = session(fake);
    expect(steam.isAvailable()).toBe(false);
    expect(steam.init(480, { overlay: true })).toBe(true);
    expect(fake.module.init).toHaveBeenCalledWith(480);
    expect(fake.module.electronEnableSteamOverlay).toHaveBeenCalledTimes(1);
    expect(steam.isAvailable()).toBe(true);
    expect(log).toHaveBeenCalledTimes(1);
    expect(steam.init(480)).toBe(true);
    expect(fake.module.init).toHaveBeenCalledTimes(1);
  });

  it("survives Steam not running: one log line, no overlay, not available", () => {
    const fake = fakeSteamworks({ initError: new Error("Steam is probably not running") });
    const { steam, log } = session(fake);
    expect(steam.init(480, { overlay: true })).toBe(false);
    expect(steam.isAvailable()).toBe(false);
    expect(fake.module.electronEnableSteamOverlay).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledTimes(1);
    expect(log.mock.calls[0][0]).toContain("Steam is probably not running");
  });

  it("survives a library that cannot load (unsupported platform, missing native file)", () => {
    const { steam, log } = session(null, () => {
      throw new Error("Unsupported OS: freebsd");
    });
    expect(steam.init(480)).toBe(false);
    expect(log).toHaveBeenCalledTimes(1);
    expect(() => steam.unlock(["first-capture"])).not.toThrow();
  });

  it("does not load Steam without an app id", () => {
    const load = vi.fn();
    const { steam, log } = session(null, load);
    expect(steam.init(null)).toBe(false);
    expect(load).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledWith("Steam: no app id configured, running without Steam");
  });

  it("survives a throwing overlay call and a throwing logger", () => {
    const fake = fakeSteamworks();
    fake.module.electronEnableSteamOverlay.mockImplementation(() => {
      throw new Error("no electron");
    });
    const steam = createSteamSession({
      load: () => fake.module,
      log: () => {
        throw new Error("log broken");
      },
    });
    expect(steam.init(480, { overlay: true })).toBe(true);
    expect(steam.isAvailable()).toBe(true);
  });
});

describe("unlock", () => {
  it("activates each known id once and stores the stats", () => {
    const fake = fakeSteamworks();
    const { steam } = session(fake);
    steam.init(480);
    steam.unlock(["first-capture", "beat-knightley", "first-capture"]);
    expect(fake.client.achievement.activate.mock.calls.map((c) => c[0])).toEqual(["FIRST_CAPTURE", "BEAT_KNIGHTLEY"]);
    expect(fake.client.stats.store).toHaveBeenCalledTimes(1);
    // The game resends every earned id when a new one is earned.
    steam.unlock(["first-capture", "beat-knightley", "first-checkmate"]);
    expect(fake.client.achievement.activate.mock.calls.map((c) => c[0])).toEqual(["FIRST_CAPTURE", "BEAT_KNIGHTLEY", "FIRST_CHECKMATE"]);
    expect(fake.client.stats.store).toHaveBeenCalledTimes(2);
  });

  it("skips achievements Steam already has", () => {
    const fake = fakeSteamworks({ activated: ["FIRST_CAPTURE"] });
    const { steam } = session(fake);
    steam.init(480);
    steam.unlock(["first-capture"]);
    expect(fake.client.achievement.activate).not.toHaveBeenCalled();
    expect(fake.client.stats.store).not.toHaveBeenCalled();
  });

  it("ignores unknown ids and non-arrays", () => {
    const fake = fakeSteamworks();
    const { steam } = session(fake);
    steam.init(480);
    steam.unlock(["no-such-achievement", "__proto__"]);
    steam.unlock("first-capture" as unknown as string[]);
    expect(fake.client.achievement.isActivated).not.toHaveBeenCalled();
  });

  it("survives a throwing client, logs once per achievement and keeps going", () => {
    const fake = fakeSteamworks();
    fake.client.achievement.activate.mockImplementation((name: string) => {
      if (name === "FIRST_CAPTURE") throw new Error("boom");
      return true;
    });
    const { steam, log } = session(fake);
    steam.init(480);
    log.mockClear();
    expect(() => steam.unlock(["first-capture", "first-checkmate"])).not.toThrow();
    expect(() => steam.unlock(["first-capture", "first-checkmate"])).not.toThrow();
    expect(fake.client.achievement.activate.mock.calls.map((c) => c[0])).toEqual(["FIRST_CAPTURE", "FIRST_CHECKMATE", "FIRST_CAPTURE"]);
    expect(log).toHaveBeenCalledTimes(1);
    expect(steam.isAvailable()).toBe(true);
  });

  it("logs an achievement Steam refuses (not defined in Steamworks) once", () => {
    const fake = fakeSteamworks({ activateResult: false });
    const { steam, log } = session(fake);
    steam.init(480);
    log.mockClear();
    steam.unlock(["one-million"]);
    steam.unlock(["one-million"]);
    expect(log).toHaveBeenCalledTimes(1);
    expect(log.mock.calls[0][0]).toContain("ONE_MILLION");
  });

  it("queues ids received before init and flushes them after", () => {
    const fake = fakeSteamworks();
    const { steam } = session(fake);
    steam.unlock(["first-capture", "unknown-id"]);
    steam.unlock(["first-coach"]);
    expect(fake.module.init).not.toHaveBeenCalled();
    steam.init(480);
    expect(fake.client.achievement.activate.mock.calls.map((c) => c[0])).toEqual(["FIRST_CAPTURE", "FIRST_COACH"]);
  });

  it("drops the queue when Steam is not available", () => {
    const fake = fakeSteamworks({ initError: new Error("no Steam") });
    const { steam } = session(fake);
    steam.unlock(["first-capture"]);
    steam.init(480);
    steam.unlock(["first-capture"]);
    expect(fake.client.achievement.activate).not.toHaveBeenCalled();
  });

  it("does nothing after shutdown", () => {
    const fake = fakeSteamworks();
    const { steam } = session(fake);
    steam.init(480);
    steam.shutdown();
    expect(steam.isAvailable()).toBe(false);
    steam.unlock(["first-capture"]);
    expect(fake.client.achievement.activate).not.toHaveBeenCalled();
    expect(() => steam.shutdown()).not.toThrow();
  });
});

describe("relaunchThroughSteam", () => {
  it("is off unless enabled, packaged and given a real app id", () => {
    const fake = fakeSteamworks();
    const { steam } = session(fake);
    expect(steam.relaunchThroughSteam({ appId: 1234560, enabled: false, packaged: true })).toBe(false);
    expect(steam.relaunchThroughSteam({ appId: 1234560, enabled: true, packaged: false })).toBe(false);
    expect(steam.relaunchThroughSteam({ appId: 480, enabled: true, packaged: true })).toBe(false);
    expect(steam.relaunchThroughSteam({ appId: null, enabled: true, packaged: true })).toBe(false);
    expect(fake.module.restartAppIfNecessary).not.toHaveBeenCalled();
    expect(steam.relaunchThroughSteam({ appId: 1234560, enabled: true, packaged: true })).toBe(true);
    expect(fake.module.restartAppIfNecessary).toHaveBeenCalledWith(1234560);
  });

  it("never throws", () => {
    const { steam, log } = session(null, () => {
      throw new Error("library missing");
    });
    expect(steam.relaunchThroughSteam({ appId: 1234560, enabled: true, packaged: true })).toBe(false);
    expect(log).toHaveBeenCalledTimes(1);
  });
});
