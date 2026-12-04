import { describe, expect, it } from "vitest";
import { mulberry32 } from "@/lib/puzzles";
import { piecePixels } from "@/components/art";
import {
  COIN_FLIGHT_MS,
  COIN_SHAPE,
  COIN_STAGGER_MS,
  CROWN_SHAPE,
  MAX_PARTICLES,
  coinLandingMs,
  coinPosition,
  particleSize,
  spawnBurst,
  spawnCoinFlight,
  spawnShatter,
  stepFlights,
  stepParticles,
} from "./particles";
import type { BurstPreset } from "./types";

const VIEW = { width: 1280, height: 720 };
const PRESETS: BurstPreset[] = ["sparkle", "capture", "coin", "confetti", "puffRed", "crownRain"];

describe("spawnBurst", () => {
  it("gives every preset a bounded number of finite particles", () => {
    for (const preset of PRESETS) {
      const particles = spawnBurst(preset, 100, 200, {}, mulberry32(7), VIEW);
      expect(particles.length, preset).toBeGreaterThan(5);
      expect(particles.length, preset).toBeLessThanOrEqual(MAX_PARTICLES);
      for (const p of particles) {
        for (const n of [p.x, p.y, p.vx, p.vy, p.life, p.size]) expect(Number.isFinite(n), preset).toBe(true);
        expect(p.life, preset).toBeGreaterThan(0);
        expect(p.color, preset).toMatch(/^#[0-9a-f]{6}$/);
      }
    }
  });

  it("is deterministic for a seed", () => {
    expect(spawnBurst("confetti", 5, 5, {}, mulberry32(3), VIEW)).toEqual(
      spawnBurst("confetti", 5, 5, {}, mulberry32(3), VIEW),
    );
  });

  it("bursts a captured piece in the colours it is given and respects count", () => {
    const colors = ["#111111", "#222222"];
    const particles = spawnBurst("capture", 0, 0, { colors, count: 12 }, mulberry32(1), VIEW);
    expect(particles).toHaveLength(12);
    for (const p of particles) expect(colors).toContain(p.color);
    expect(spawnBurst("sparkle", 0, 0, { count: 1e9 }, mulberry32(1), VIEW)).toHaveLength(MAX_PARTICLES);
    expect(spawnBurst("sparkle", 0, 0, { count: -5 }, mulberry32(1), VIEW)).toHaveLength(0);
  });

  it("throws coins as coins and rains crowns over the whole width from above", () => {
    for (const p of spawnBurst("coin", 0, 0, {}, mulberry32(2), VIEW)) expect(p.shape).toBe(COIN_SHAPE);
    const crowns = spawnBurst("crownRain", 640, 360, {}, mulberry32(2), VIEW);
    for (const p of crowns) {
      expect(p.shape).toBe(CROWN_SHAPE);
      expect(p.y).toBeLessThan(0);
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThanOrEqual(VIEW.width);
    }
    expect(Math.min(...crowns.map((p) => p.x))).toBeLessThan(VIEW.width * 0.2);
    expect(Math.max(...crowns.map((p) => p.x))).toBeGreaterThan(VIEW.width * 0.8);
  });
});

describe("spawnShatter", () => {
  it("starts one particle per pixel where the pixel is drawn", () => {
    const pixels = [
      { x: 0, y: 0, color: "#aaaaaa" },
      { x: 3, y: 0, color: "#bbbbbb" },
      { x: 0, y: 3, color: "#cccccc" },
    ];
    const particles = spawnShatter(100, 100, pixels, 10, mulberry32(4));
    expect(particles.map((p) => [p.x, p.y, p.color])).toEqual([
      [85, 85, "#aaaaaa"],
      [115, 85, "#bbbbbb"],
      [85, 115, "#cccccc"],
    ]);
    expect(spawnShatter(0, 0, [], 4, mulberry32(4))).toEqual([]);
  });

  it("thins a whole piece to about a hundred chunks", () => {
    const pixels = piecePixels("k", "w");
    const particles = spawnShatter(0, 0, pixels, 4, mulberry32(4));
    expect(particles.length).toBeGreaterThan(40);
    expect(particles.length).toBeLessThanOrEqual(110);
  });
});

describe("stepping", () => {
  it("moves particles, applies gravity and removes them at the end of their life", () => {
    let particles = spawnBurst("capture", 0, 0, { count: 4 }, mulberry32(9), VIEW);
    const startVy = particles[0].vy;
    particles = stepParticles(particles, 0.1);
    expect(particles).toHaveLength(4);
    expect(particles[0].vy).toBeGreaterThan(startVy);
    expect(stepParticles(particles, 5)).toHaveLength(0);
  });

  it("holds delayed particles still until their time", () => {
    const [crown] = spawnBurst("crownRain", 0, 0, { count: 1 }, () => 0.5, VIEW);
    expect(crown.delay).toBeGreaterThan(0);
    const y = crown.y;
    stepParticles([crown], crown.delay / 2);
    expect(crown.y).toBe(y);
    expect(crown.age).toBe(0);
  });

  it("shrinks squares over the last part of their life, never below one pixel", () => {
    const [p] = spawnBurst("puffRed", 0, 0, { count: 1 }, mulberry32(1), VIEW);
    expect(particleSize(p)).toBe(p.size);
    p.age = p.life * 0.99;
    expect(particleSize(p)).toBeGreaterThanOrEqual(1);
    expect(particleSize(p)).toBeLessThan(p.size);
  });

  it("flies coins from the start to the target and lands them on the timer's schedule", () => {
    const flight = spawnCoinFlight(10, 20, 300, 40, 2, mulberry32(5));
    expect(flight.delay).toBeCloseTo((2 * COIN_STAGGER_MS) / 1000);
    expect(coinPosition(flight)).toEqual({ x: 10, y: 20 });
    flight.age = flight.duration;
    expect(coinPosition(flight)).toEqual({ x: 300, y: 40 });
    expect(coinLandingMs(2)).toBe(2 * COIN_STAGGER_MS + COIN_FLIGHT_MS);

    let flights = [spawnCoinFlight(0, 0, 100, 100, 0, mulberry32(5))];
    flights = stepFlights(flights, 0.1);
    expect(flights).toHaveLength(1);
    // The arc rises above both ends on its way.
    expect(coinPosition(flights[0]).y).toBeLessThan(coinPosition(flights[0]).x);
    expect(stepFlights(flights, 1)).toHaveLength(0);
  });
});
