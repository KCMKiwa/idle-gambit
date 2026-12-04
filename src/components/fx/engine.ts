// Draws the particle model on one full-window canvas. Device-pixel aware (every square lands on
// whole device pixels, no smoothing) and asleep whenever nothing is alive: the frame loop only
// runs between the first spawn and the last particle's death.
import {
  COIN_SHAPE,
  MAX_PARTICLES,
  coinPosition,
  particleSize,
  stepFlights,
  stepParticles,
  type CoinFlight,
  type Particle,
  type ParticleShape,
} from "./particles";

/** Longest simulated step: a background tab that wakes up does not fling particles across the window. */
const MAX_DT = 0.05;

export class FxEngine {
  private particles: Particle[] = [];
  private flights: CoinFlight[] = [];
  private ctx: CanvasRenderingContext2D | null = null;
  private frame = 0;
  private last = 0;
  private dpr = 1;
  private dead = false;

  constructor(private readonly canvas: HTMLCanvasElement) {}

  /** Live particles and coins. */
  get alive(): number {
    return this.particles.length + this.flights.length;
  }

  /** True while the frame loop is stopped. */
  get sleeping(): boolean {
    return this.frame === 0;
  }

  add(particles: readonly Particle[]): void {
    if (this.dead || particles.length === 0) return;
    this.particles.push(...particles);
    const over = this.particles.length - MAX_PARTICLES;
    if (over > 0) this.particles.splice(0, over);
    this.wake();
  }

  addFlights(flights: readonly CoinFlight[]): void {
    if (this.dead || flights.length === 0) return;
    this.flights.push(...flights);
    this.wake();
  }

  /** Drops everything and stops the loop (unmount, or reduced motion switched on). */
  clear(): void {
    this.particles = [];
    this.flights = [];
    this.sleep();
  }

  destroy(): void {
    this.clear();
    this.dead = true;
  }

  private wake(): void {
    if (this.frame !== 0) return;
    if (!this.ctx) {
      try {
        this.ctx = this.canvas.getContext("2d");
      } catch {
        this.ctx = null;
      }
    }
    if (!this.ctx || typeof requestAnimationFrame !== "function") {
      // No canvas (or no frames): effects are decoration, so they are simply not shown.
      this.particles = [];
      this.flights = [];
      return;
    }
    this.resize();
    this.last = 0;
    this.frame = requestAnimationFrame(this.tick);
  }

  private sleep(): void {
    if (this.frame !== 0 && typeof cancelAnimationFrame === "function") cancelAnimationFrame(this.frame);
    this.frame = 0;
    if (this.ctx) this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  /** Matches the backing store to the window in device pixels. */
  private resize(): void {
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    const width = Math.round(window.innerWidth * dpr);
    const height = Math.round(window.innerHeight * dpr);
    this.dpr = dpr;
    if (this.canvas.width !== width) this.canvas.width = width;
    if (this.canvas.height !== height) this.canvas.height = height;
  }

  private readonly tick = (time: number): void => {
    this.frame = 0;
    const ctx = this.ctx;
    if (!ctx || this.dead) return;
    const dt = this.last === 0 ? 1 / 60 : Math.min(MAX_DT, Math.max(0, (time - this.last) / 1000));
    this.last = time;
    this.particles = stepParticles(this.particles, dt);
    this.flights = stepFlights(this.flights, dt);
    this.resize();
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    if (this.alive === 0) return; // asleep until the next spawn
    ctx.imageSmoothingEnabled = false;
    for (const p of this.particles) {
      if (p.delay > 0) continue;
      if (p.shape) this.drawShape(ctx, p.shape, p.x, p.y, p.size, p.age + p.phase, p.color);
      else this.drawSquare(ctx, p.x, p.y, particleSize(p), p.color);
    }
    for (const f of this.flights) {
      if (f.delay > 0) continue;
      const at = coinPosition(f);
      this.drawShape(ctx, COIN_SHAPE, at.x, at.y, 4, f.age + f.phase, "");
    }
    this.frame = requestAnimationFrame(this.tick);
  };

  /** A square centred on (x, y), snapped to device pixels. */
  private drawSquare(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, color: string): void {
    const side = Math.max(1, Math.round(size * this.dpr));
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x * this.dpr - side / 2), Math.round(y * this.dpr - side / 2), side, side);
  }

  /** A pixel map centred on (x, y); `clock` in seconds picks the frame; tinted shapes take `color`. */
  private drawShape(
    ctx: CanvasRenderingContext2D,
    shape: ParticleShape,
    x: number,
    y: number,
    size: number,
    clock: number,
    color: string,
  ): void {
    const frame = shape.frames[Math.floor(clock * shape.fps) % shape.frames.length];
    const side = Math.max(1, Math.round(size * this.dpr));
    const left = Math.round(x * this.dpr - (shape.w * side) / 2);
    const top = Math.round(y * this.dpr - (shape.h * side) / 2);
    for (const pixel of frame) {
      ctx.fillStyle = shape.tinted ? color : pixel.color;
      ctx.fillRect(left + Math.round(pixel.x * side), top + pixel.y * side, side, side);
    }
  }
}
