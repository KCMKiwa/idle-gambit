import { afterEach, describe, expect, it, vi } from "vitest";

type Ctx = { createOscillator: ReturnType<typeof vi.fn> };

const NEW_SOUNDS = [
  "move",
  "capture",
  "check",
  "mate",
  "coin",
  "brilliant",
  "combo",
  "comboBreak",
  "golden",
  "heartBreak",
  "ceremony",
  "brilliantMate",
  "immortal",
  "perfectCut",
  "castled",
  "tick",
] as const;

function fakeAudio() {
  const frequencies: number[] = [];
  const param = () => ({
    setValueAtTime: vi.fn((value: number) => frequencies.push(value)),
    exponentialRampToValueAtTime: vi.fn(),
  });
  const quiet = () => ({ setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() });
  const created: Ctx[] = [];
  class FakeContext {
    state = "suspended";
    currentTime = 0;
    destination = {};
    resume = vi.fn(() => Promise.resolve());
    createOscillator = vi.fn(() => ({ type: "sine", frequency: param(), connect: vi.fn(), start: vi.fn(), stop: vi.fn() }));
    createGain = vi.fn(() => ({ gain: quiet(), connect: vi.fn() }));
    constructor() {
      created.push(this);
    }
  }
  return { FakeContext, created, frequencies };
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

  it("knows the board, reward and ceremony sounds and never throws without WebAudio", async () => {
    vi.stubGlobal("AudioContext", undefined);
    const { playSfx, SFX_NAMES } = await import("./sfx");
    expect(SFX_NAMES).toEqual(expect.arrayContaining([...NEW_SOUNDS]));
    for (const name of SFX_NAMES) {
      expect(() => playSfx(name, { volume: 1, muted: false })).not.toThrow();
      expect(() => playSfx(name, { volume: 1, muted: false }, { step: 7 })).not.toThrow();
    }
  });

  it("plays every new sound as a short burst of notes", async () => {
    const { FakeContext, created } = fakeAudio();
    vi.stubGlobal("AudioContext", FakeContext);
    const { playSfx } = await import("./sfx");
    for (const name of NEW_SOUNDS) playSfx(name, { volume: 1, muted: false });
    expect(created).toHaveLength(1);
    const notes = created[0].createOscillator.mock.calls.length;
    expect(notes).toBeGreaterThanOrEqual(NEW_SOUNDS.length * 2);
    expect(notes).toBeLessThanOrEqual(NEW_SOUNDS.length * 9);
  });

  it("raises the pitch by semitone steps, clamped, and ignores a broken step", async () => {
    const { FakeContext, frequencies } = fakeAudio();
    vi.stubGlobal("AudioContext", FakeContext);
    const { playSfx } = await import("./sfx");
    const settings = { volume: 1, muted: false };
    playSfx("coin", settings);
    playSfx("coin", settings, { step: 12 });
    playSfx("coin", settings, { step: 999 });
    playSfx("coin", settings, { step: Number.NaN });
    const base = frequencies[0];
    expect(base).toBeCloseTo(987.8);
    expect(frequencies[2]).toBeCloseTo(base * 2);
    expect(frequencies[4]).toBeCloseTo(base * 4);
    expect(frequencies[6]).toBeCloseTo(base);
  });
});
