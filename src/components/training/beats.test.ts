import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createBeats } from "./beats";

describe("createBeats", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("runs a beat after its delay, and at once for a delay of 0", () => {
    const beats = createBeats();
    const log: string[] = [];
    beats.at(0, () => log.push("now"));
    beats.at(200, () => log.push("later"));
    expect(log).toEqual(["now"]);
    vi.advanceTimersByTime(199);
    expect(log).toEqual(["now"]);
    vi.advanceTimersByTime(1);
    expect(log).toEqual(["now", "later"]);
  });

  it("skip runs the kept beats now, in order, and drops the rest", () => {
    const beats = createBeats();
    const log: string[] = [];
    beats.at(100, () => log.push("burst"));
    beats.at(100, () => log.push("reward"), true);
    beats.at(300, () => log.push("combo"), true);
    beats.skip();
    expect(log).toEqual(["reward", "combo"]);
    vi.advanceTimersByTime(1000);
    expect(log).toEqual(["reward", "combo"]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("a beat that already ran is not run again by skip", () => {
    const beats = createBeats();
    const run = vi.fn();
    beats.at(100, run, true);
    vi.advanceTimersByTime(100);
    beats.skip();
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("clear cancels everything, kept beats included", () => {
    const beats = createBeats();
    const run = vi.fn();
    beats.at(100, run, true);
    beats.at(100, run);
    beats.clear();
    vi.advanceTimersByTime(1000);
    expect(run).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });
});
