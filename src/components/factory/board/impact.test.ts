import { describe, expect, it, vi } from "vitest";
import { IMPACT_CAPS, IMPACT_MS, ImpactStore } from "./impact";

describe("ImpactStore", () => {
  it("a nudge pushes the board 2 px along its direction and comes back", () => {
    const s = new ImpactStore();
    s.push([{ kind: "nudge", dx: 3, dy: 0 }], 0);
    const f = s.sample(0);
    expect(f).toMatchObject({ x: 2, y: 0, scale: 1, frozen: false, active: true });
    expect(s.sample(IMPACT_MS.nudge + 1)).toMatchObject({ x: 0, y: 0, active: false });
  });

  it("caps every amplitude: nudge 2 px, shake 6 px, punch 1.02, hit-stop 70 ms", () => {
    const s = new ImpactStore();
    s.push([{ kind: "nudge", dx: 0, dy: 1, px: 40 }], 0);
    expect(Math.abs(s.sample(0).y)).toBeLessThanOrEqual(IMPACT_CAPS.nudgePx);
    s.push([{ kind: "shake", px: 50 }, { kind: "punch", scale: 3 }, { kind: "hitStop", ms: 5000 }], 10);
    expect(s.sample(10).scale).toBeCloseTo(1.02);
    for (let t = 10; t < 400; t += 7) {
      const f = s.sample(t);
      expect(Math.abs(f.x)).toBeLessThanOrEqual(IMPACT_CAPS.shakePx);
      expect(Math.abs(f.y)).toBeLessThanOrEqual(IMPACT_CAPS.shakePx);
      expect(f.scale).toBeLessThanOrEqual(IMPACT_CAPS.punchScale + 1e-9);
      expect(f.frozen).toBe(t < 10 + IMPACT_CAPS.hitStopMs);
    }
  });

  it("several impacts in one frame take the largest; they never add up", () => {
    const s = new ImpactStore();
    s.push(
      [
        { kind: "shake", px: 4 },
        { kind: "shake", px: 4 },
        { kind: "shake", px: 4 },
        { kind: "nudge", dx: 1, dy: 0 },
      ],
      0,
    );
    let peak = 0;
    for (let t = 0; t < IMPACT_MS.shake; t += 5) peak = Math.max(peak, Math.abs(s.sample(t).x), Math.abs(s.sample(t).y));
    expect(peak).toBe(4);
  });

  it("a weaker impact does not cut a stronger one short; a stronger one takes over", () => {
    const s = new ImpactStore();
    s.push([{ kind: "shake", px: 6 }], 0);
    s.push([{ kind: "nudge", dx: 1, dy: 0 }], 20);
    // Still the shake: its first step is 6 px to the right, then 6 px to the left.
    expect(Math.abs(s.sample(40).x)).toBeGreaterThan(2);
    s.push([{ kind: "shake", px: 6 }], IMPACT_MS.shake - 10);
    expect(s.sample(IMPACT_MS.shake + 50).active).toBe(true);
  });

  it("reduced motion: nothing moves, nothing freezes", () => {
    const s = new ImpactStore();
    s.reduced = true;
    const l = vi.fn();
    s.subscribe(l);
    s.push([{ kind: "shake", px: 6 }, { kind: "punch" }, { kind: "hitStop" }, { kind: "nudge", dx: 1, dy: 1 }], 0);
    expect(s.sample(1)).toEqual({ x: 0, y: 0, scale: 1, frozen: false, active: false });
    expect(l).not.toHaveBeenCalled();
  });

  it("tells its listener when something starts, and reset stops it all", () => {
    const s = new ImpactStore();
    const l = vi.fn();
    s.subscribe(l);
    s.push([{ kind: "punch" }], 0);
    expect(l).toHaveBeenCalledTimes(1);
    s.reset();
    expect(s.sample(1).active).toBe(false);
  });
});
