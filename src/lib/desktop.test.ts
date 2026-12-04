import { afterEach, describe, expect, it, vi } from "vitest";
import { getDesktop } from "./desktop";
import { installFakeDesktop, uninstallFakeDesktop } from "./desktop.fake";

afterEach(() => {
  vi.unstubAllGlobals();
  uninstallFakeDesktop();
});

describe("getDesktop", () => {
  it("is null in a plain browser", () => {
    expect(getDesktop()).toBeNull();
  });

  it("returns the bridge set by the preload", () => {
    const bridge = installFakeDesktop();
    expect(getDesktop()).toBe(bridge);
  });

  it("ignores something that is not a bridge", () => {
    for (const junk of [42, "bridge", { loadSave: "nope" }, null]) {
      (window as unknown as { idleGambit: unknown }).idleGambit = junk;
      expect(getDesktop()).toBeNull();
    }
  });

  it("is null without a window (prerender)", () => {
    vi.stubGlobal("window", undefined);
    expect(getDesktop()).toBeNull();
  });
});
