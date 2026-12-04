import { afterEach, describe, expect, it, vi } from "vitest";

type Ctx = { createOscillator: ReturnType<typeof vi.fn> };

function fakeAudio() {
  const param = () => ({ setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() });
  const created: Ctx[] = [];
  class FakeContext {
    state = "suspended";
    currentTime = 0;
    destination = {};
    resume = vi.fn(() => Promise.resolve());
    createOscillator = vi.fn(() => ({ type: "sine", frequency: param(), connect: vi.fn(), start: vi.fn(), stop: vi.fn() }));
    createGain = vi.fn(() => ({ gain: param(), connect: vi.fn() }));
    constructor() {
      created.push(this);
    }
  }
  return { FakeContext, created };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("playSfx", () => {
  it("never throws when WebAudio is missing", async () => {
    vi.stubGlobal("AudioContext", undefined);
    const { playSfx } = await import("./sfx");
    expect(() => playSfx("correct", { volume: 1, muted: false })).not.toThrow();
  });

  it("never throws when the AudioContext constructor fails", async () => {
    vi.stubGlobal(
      "AudioContext",
      class {
        constructor() {
          throw new Error("blocked");
        }
      },
    );
    const { playSfx } = await import("./sfx");
    expect(() => playSfx("title", { volume: 1, muted: false })).not.toThrow();
  });

  it("creates one context lazily, plays notes and respects mute and volume", async () => {
    const { FakeContext, created } = fakeAudio();
    vi.stubGlobal("AudioContext", FakeContext);
    const { playSfx } = await import("./sfx");
    playSfx("buy", { volume: 1, muted: true });
    playSfx("buy", { volume: 0, muted: false });
    expect(created).toHaveLength(0);
    playSfx("correct", { volume: 0.5, muted: false });
    playSfx("promote", { volume: 0.5, muted: false });
    expect(created).toHaveLength(1);
    expect(created[0].createOscillator).toHaveBeenCalledTimes(2 + 4);
  });
});
