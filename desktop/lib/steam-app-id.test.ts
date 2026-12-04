// @vitest-environment node
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DEV_APP_ID, isRealAppId, normalizeSteamConfig, parseAppId, resolveAppId } from "./steam-app-id.cjs";

const files = (map: Record<string, string>) => (file: string) => map[file] ?? null;

describe("parseAppId", () => {
  it("accepts positive integers as number or text", () => {
    expect(parseAppId(480)).toBe(480);
    expect(parseAppId("1234560")).toBe(1234560);
    expect(parseAppId(" 1234560\n")).toBe(1234560);
  });

  it("rejects everything else", () => {
    for (const v of [0, -1, 1.5, NaN, "", "abc", "12a", "0x10", "99999999999", null, undefined, {}]) {
      expect(parseAppId(v), String(v)).toBeNull();
    }
  });
});

describe("isRealAppId / normalizeSteamConfig", () => {
  it("treats 480 and missing ids as not real", () => {
    expect(isRealAppId(1234560)).toBe(true);
    expect(isRealAppId(DEV_APP_ID)).toBe(false);
    expect(isRealAppId(null)).toBe(false);
  });

  it("validates the config file", () => {
    expect(normalizeSteamConfig({ appId: 1234560, relaunchThroughSteam: true })).toEqual({ appId: 1234560, relaunchThroughSteam: true });
    expect(normalizeSteamConfig({ appId: "nope", relaunchThroughSteam: "yes" })).toEqual({ appId: null, relaunchThroughSteam: false });
    expect(normalizeSteamConfig(null)).toEqual({ appId: null, relaunchThroughSteam: false });
  });
});

describe("resolveAppId", () => {
  const exeDir = path.join("/games", "idle-gambit");
  const root = path.join("/src", "idle-gambit");

  it("prefers STEAM_APP_ID", () => {
    const readFile = files({ [path.join(exeDir, "steam_appid.txt")]: "111" });
    expect(resolveAppId({ env: { STEAM_APP_ID: "222" }, dirs: [exeDir], readFile, configured: 333, packaged: true })).toEqual({
      appId: 222,
      source: "STEAM_APP_ID",
    });
  });

  it("ignores a malformed STEAM_APP_ID and reads steam_appid.txt in folder order", () => {
    const readFile = files({ [path.join(root, "steam_appid.txt")]: "444\r\nignored", [path.join(exeDir, "steam_appid.txt")]: "111" });
    expect(resolveAppId({ env: { STEAM_APP_ID: "x" }, dirs: [root, exeDir], readFile, packaged: false })).toEqual({
      appId: 444,
      source: path.join(root, "steam_appid.txt"),
    });
  });

  it("skips unreadable or invalid files", () => {
    const readFile = (file: string) => {
      if (file.startsWith(root)) throw new Error("EACCES");
      return "not a number";
    };
    expect(resolveAppId({ env: {}, dirs: [root, exeDir], readFile, configured: 555, packaged: true })).toEqual({
      appId: 555,
      source: "desktop/steam-config.cjs",
    });
  });

  it("falls back to 480 only when not packaged", () => {
    expect(resolveAppId({ env: {}, dirs: [exeDir], readFile: files({}), packaged: false })).toEqual({
      appId: 480,
      source: "development default (480)",
    });
    expect(resolveAppId({ env: {}, dirs: [exeDir], readFile: files({}), packaged: true })).toEqual({ appId: null, source: "none" });
    expect(resolveAppId({ env: {}, dirs: [exeDir], readFile: files({}), configured: null, packaged: true }).appId).toBeNull();
  });
});
