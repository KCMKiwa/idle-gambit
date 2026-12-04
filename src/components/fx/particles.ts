// The particle model of the FX layer: plain data and pure functions. Randomness comes in as a
// parameter (`rng` returns 0..1), so every burst can be tested without a canvas or a clock.
// Units are CSS pixels and seconds; the canvas in engine.ts draws them as crisp squares.
import { ICON_PALETTE } from "@/components/art/icons";
import { sprite, spritePixels, type SpritePixel } from "@/components/art/spriteData";
import type { BurstOptions, BurstPreset } from "./types";

export type Rng = () => number;

/** A small pixel map drawn instead of a square (a coin, a crown, a sparkle cross). */
export interface ParticleShape {
  /** Animation frames, looped at `fps`. */
  readonly frames: readonly (readonly SpritePixel[])[];
  /** Size of the largest frame in shape pixels. */
  readonly w: number;
  readonly h: number;
  readonly fps: number;
  /** Drawn in the particle's colour instead of the map's own colours. */
  readonly tinted: boolean;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Downward acceleration in px/s². */
  gravity: number;
  /** Velocity lost per second (0 = none). */
  drag: number;
  /** Seconds until it appears (it does not move before). */
  delay: number;
  age: number;
  life: number;
  /** Side of the square, or of one shape pixel, in CSS pixels. */
  size: number;
  color: string;
  shape: ParticleShape | null;
  /** Squares shrink to nothing over their last 40 %; shapes just vanish. */
  shrink: boolean;
  /** Side-to-side flutter in px/s (confetti). */
  sway: number;
  /** Phase of the flutter and of the shape animation, 0..1. */
  phase: number;
}

/** A coin on its way from one point to another along an arc. */
export interface CoinFlight {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  /** Control point of the arc. */
  viaX: number;
  viaY: number;
  /** Seconds until it leaves. */
  delay: number;
  age: number;
  duration: number;
  phase: number;
}

/** Hard cap on live particles; the oldest go first. */
export const MAX_PARTICLES = 480;
export const MAX_COINS = 40;

/** Time between two coins leaving, and the time each one flies. The landing timers use the same numbers. */
export const COIN_STAGGER_MS = 45;
export const COIN_FLIGHT_MS = 520;

function shape(frames: readonly (readonly string[])[], fps: number, tinted = false): ParticleShape {
  const sprites = frames.map((rows) => sprite(rows));
  const w = Math.max(...sprites.map((s) => s.w));
  const h = Math.max(...sprites.map((s) => s.h));
  return {
    // Narrower frames are centred, so a spinning coin turns around its middle.
    frames: sprites.map((s) => {
      const dx = (w - s.w) / 2;
      return spritePixels(s, ICON_PALETTE).map((p) => ({ x: p.x + dx, y: p.y, color: p.color }));
    }),
    w,
    h,
    fps,
    tinted,
  };
}

const COIN_WIDE = [".oooo.", "oywggo", "oyggGo", "oyggGo", "ogGGGo", ".oooo."];
const COIN_HALF = [".oo.", "oygo", "oygo", "ogGo", "ogGo", ".oo."];
const COIN_EDGE = ["oo", "yg", "yg", "yg", "gG", "oo"];

/** A spinning coin, 6×6. */
export const COIN_SHAPE = shape([COIN_WIDE, COIN_HALF, COIN_EDGE, COIN_HALF], 12);

/** A four-pointed glint that twinkles, 5×5. Drawn in the particle's own colour. */
export const SPARK_SHAPE = shape(
  [
    ["..w..", "..w..", "wwwww", "..w..", "..w.."],
    [".....", "..w..", ".www.", "..w..", "....."],
  ],
  10,
  true,
);

/** A small crown, 9×6. */
export const CROWN_SHAPE = shape([[".o..o..o.", "oyooyooyo", "oyyyyyyGo", "oyryyryGo", "ogggggGGo", ".ooooooo."]], 1);

const SPARKLE_COLORS = ["#ffffff", "#ffe58a", "#ffc94a", "#8fd0ff"];
const CONFETTI_COLORS = ["#ffc94a", "#5fd36a", "#ff5d5d", "#5db7ff", "#b06cff", "#fff4dc"];
const PUFF_COLORS = ["#ff5d5d", "#ff9a9a", "#c2343f"];
const CAPTURE_FALLBACK = ["#fff0cf", "#dcb57b", "#0f0a14"];

const between = (rng: Rng, min: number, max: number) => min + (max - min) * rng();
const pick = <T>(rng: Rng, list: readonly T[]): T => list[Math.min(list.length - 1, Math.floor(rng() * list.length))];

function particle(over: Partial<Particle> & Pick<Particle, "x" | "y" | "life" | "size" | "color">): Particle {
  return { vx: 0, vy: 0, gravity: 0, drag: 0, delay: 0, age: 0, shape: null, shrink: true, sway: 0, phase: 0, ...over };
}

export interface Viewport {
  width: number;
  height: number;
}

/** The particles of one burst preset at (x, y). */
export function spawnBurst(
  preset: BurstPreset,
  x: number,
  y: number,
  options: BurstOptions,
  rng: Rng,
  viewport: Viewport,
): Particle[] {
  const colors = options.colors && options.colors.length > 0 ? options.colors : null;
  const count = (fallback: number) => Math.max(0, Math.min(MAX_PARTICLES, Math.round(options.count ?? fallback)));
  const out: Particle[] = [];
  switch (preset) {
    case "sparkle": {
      const n = count(16);
      for (let i = 0; i < n; i++) {
        const angle = (i / n) * Math.PI * 2 + between(rng, -0.3, 0.3);
        const speed = between(rng, 160, 480);
        const cross = i % 3 === 0;
        out.push(
          particle({
            x,
            y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            drag: 4.5,
            life: between(rng, 0.4, 0.75),
            size: cross ? 4 : rng() < 0.5 ? 8 : 6,
            color: pick(rng, colors ?? SPARKLE_COLORS),
            shape: cross ? SPARK_SHAPE : null,
            shrink: !cross,
          }),
        );
      }
      break;
    }
    case "capture": {
      const n = count(28);
      for (let i = 0; i < n; i++) {
        const angle = between(rng, -Math.PI, 0) + between(rng, -0.4, 0.4);
        const speed = between(rng, 120, 420);
        out.push(
          particle({
            x: x + between(rng, -10, 10),
            y: y + between(rng, -10, 10),
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 60,
            gravity: 950,
            drag: 0.8,
            life: between(rng, 0.45, 0.9),
            size: rng() < 0.5 ? 8 : 6,
            color: pick(rng, colors ?? CAPTURE_FALLBACK),
          }),
        );
      }
      break;
    }
    case "coin": {
      const n = count(8);
      for (let i = 0; i < n; i++) {
        out.push(
          particle({
            x,
            y,
            vx: between(rng, -170, 170),
            vy: between(rng, -460, -260),
            gravity: 1150,
            life: between(rng, 0.7, 1),
            size: 3,
            color: "#ffc94a",
            shape: COIN_SHAPE,
            shrink: false,
            phase: rng(),
          }),
        );
      }
      break;
    }
    case "confetti": {
      const n = count(110);
      for (let i = 0; i < n; i++) {
        const angle = between(rng, -Math.PI * 0.95, -Math.PI * 0.05);
        const speed = between(rng, 260, 760);
        out.push(
          particle({
            x,
            y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            gravity: 620,
            drag: 1.5,
            life: between(rng, 1.3, 2.4),
            size: rng() < 0.5 ? 8 : 6,
            color: pick(rng, colors ?? CONFETTI_COLORS),
            sway: between(rng, 30, 90),
            phase: rng(),
          }),
        );
      }
      break;
    }
    case "puffRed": {
      const n = count(16);
      for (let i = 0; i < n; i++) {
        const angle = (i / n) * Math.PI * 2 + between(rng, -0.25, 0.25);
        const speed = between(rng, 90, 260);
        out.push(
          particle({
            x,
            y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            gravity: -60,
            drag: 4,
            life: between(rng, 0.35, 0.6),
            size: rng() < 0.5 ? 10 : 8,
            color: pick(rng, colors ?? PUFF_COLORS),
          }),
        );
      }
      break;
    }
    case "crownRain": {
      const n = count(22);
      for (let i = 0; i < n; i++) {
        // Spread over the whole width in even lanes, each crown a little late and a little off.
        const lane = ((i + between(rng, 0.15, 0.85)) / n) * viewport.width;
        const vy = between(rng, 220, 380);
        out.push(
          particle({
            x: lane,
            y: -30,
            vy,
            gravity: 260,
            delay: between(rng, 0, 1.1),
            life: (viewport.height + 80) / vy + 0.4,
            size: 4,
            color: "#ffc94a",
            shape: CROWN_SHAPE,
            shrink: false,
            sway: between(rng, 10, 30),
            phase: rng(),
          }),
        );
      }
      break;
    }
  }
  return out;
}

/** One particle per sprite pixel, flying apart from where the pixel is drawn around (cx, cy). */
export function spawnShatter(
  cx: number,
  cy: number,
  pixels: readonly SpritePixel[],
  scale: number,
  rng: Rng,
): Particle[] {
  if (pixels.length === 0) return [];
  let maxX = 0;
  let maxY = 0;
  for (const p of pixels) {
    maxX = Math.max(maxX, p.x + 1);
    maxY = Math.max(maxY, p.y + 1);
  }
  // About a hundred chunks whatever the sprite: every n-th pixel, drawn a little larger.
  const step = Math.max(1, Math.ceil(pixels.length / 110));
  const out: Particle[] = [];
  for (let i = 0; i < pixels.length; i += step) {
    const p = pixels[i];
    const dx = (p.x + 0.5 - maxX / 2) * scale;
    const dy = (p.y + 0.5 - maxY / 2) * scale;
    const push = between(rng, 3, 9);
    out.push(
      particle({
        x: cx + dx,
        y: cy + dy,
        vx: dx * push + between(rng, -50, 50),
        vy: dy * push - between(rng, 60, 220),
        gravity: 900,
        drag: 0.9,
        life: between(rng, 0.45, 0.95),
        size: Math.max(4, Math.round(scale * (step > 1 ? 1.5 : 1))),
        color: p.color,
      }),
    );
  }
  return out;
}

/** The arc of coin `index` of `count` from one point to another. */
export function spawnCoinFlight(
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  index: number,
  rng: Rng,
): CoinFlight {
  const lift = Math.max(60, Math.hypot(toX - fromX, toY - fromY) * 0.35);
  return {
    fromX,
    fromY,
    toX,
    toY,
    viaX: (fromX + toX) / 2 + between(rng, -90, 90),
    viaY: Math.min(fromY, toY) - lift * between(rng, 0.6, 1.2),
    delay: index * COIN_STAGGER_MS * 0.001,
    age: 0,
    duration: COIN_FLIGHT_MS * 0.001,
    phase: rng(),
  };
}

/** When coin `index` lands, in ms after the call. */
export function coinLandingMs(index: number): number {
  return index * COIN_STAGGER_MS + COIN_FLIGHT_MS;
}

/** Position of a coin in flight (quadratic Bézier, ease-in so it speeds up into the target). */
export function coinPosition(flight: CoinFlight): { x: number; y: number } {
  const linear = Math.min(1, Math.max(0, flight.age / flight.duration));
  const t = linear * linear * (3 - 2 * linear);
  const u = 1 - t;
  return {
    x: u * u * flight.fromX + 2 * u * t * flight.viaX + t * t * flight.toX,
    y: u * u * flight.fromY + 2 * u * t * flight.viaY + t * t * flight.toY,
  };
}

/** Advances particles by `dt` seconds in place and returns the ones still alive. */
export function stepParticles(particles: Particle[], dt: number): Particle[] {
  const alive: Particle[] = [];
  for (const p of particles) {
    if (p.delay > 0) {
      p.delay -= dt;
      alive.push(p);
      continue;
    }
    p.age += dt;
    if (p.age >= p.life) continue;
    const damp = Math.max(0, 1 - p.drag * dt);
    p.vx *= damp;
    p.vy = p.vy * damp + p.gravity * dt;
    const flutter = p.sway === 0 ? 0 : Math.sin((p.age * 6 + p.phase * 6.283) % 6.283) * p.sway;
    p.x += (p.vx + flutter) * dt;
    p.y += p.vy * dt;
    alive.push(p);
  }
  return alive;
}

/** Advances coin flights by `dt` seconds in place and returns the ones still in the air. */
export function stepFlights(flights: CoinFlight[], dt: number): CoinFlight[] {
  const alive: CoinFlight[] = [];
  for (const f of flights) {
    if (f.delay > 0) {
      f.delay -= dt;
      alive.push(f);
      continue;
    }
    f.age += dt;
    if (f.age < f.duration) alive.push(f);
  }
  return alive;
}

/** Current side of a square particle: full size, then down to nothing over the last 40 % of its life. */
export function particleSize(p: Particle): number {
  if (!p.shrink) return p.size;
  const left = 1 - p.age / p.life;
  return left >= 0.4 ? p.size : Math.max(1, Math.round((p.size * left) / 0.4));
}
