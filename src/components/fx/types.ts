// The contract of the FX layer (SPEC §9a). Components call these from event handlers through
// `useFx()`; every method returns at once and nothing in the game waits for an effect.
import type { SpritePixel } from "@/components/art/spriteData";

/** Viewport coordinates in CSS pixels (as in `getBoundingClientRect`). */
export interface FxXY {
  x: number;
  y: number;
}

/** Where an effect happens: a viewport point, or an element (its centre). */
export type FxPoint = FxXY | Element;

/** A point, or a CSS selector for the element to aim at (e.g. `[data-testid="insight-value"]`). */
export type FxTarget = FxPoint | string;

/** Colour of a text effect, from the theme tokens. */
export type FxTone = "good" | "bad" | "brass" | "info" | "crown" | "plain";

export type BurstPreset = "sparkle" | "capture" | "coin" | "confetti" | "puffRed" | "crownRain";

export interface BurstOptions {
  /** Particle colours. `capture` uses them for the captured piece (see `pieceColors`). */
  colors?: readonly string[];
  /** Number of particles instead of the preset's own. */
  count?: number;
}

export interface CoinsOptions {
  /** Called once per coin when it lands, with the coin's index. */
  onLand?: (index: number) => void;
  /** Called after the last coin has landed. */
  onDone?: () => void;
  /** Bump the target element on every landing. Default true. */
  pulse?: boolean;
}

export interface FxApi {
  /** Pixel particles from a point. `crownRain` falls over the whole window and ignores the point's height. */
  burst(at: FxPoint, preset: BurstPreset, options?: BurstOptions): void;
  /**
   * A sprite falls apart: one particle per pixel, starting where the pixel is drawn. `at` is the
   * centre of the sprite on screen, `scale` its CSS pixels per sprite pixel (see `piecePixels`).
   */
  shatter(at: FxPoint, pixels: readonly SpritePixel[], scale: number): void;
  /**
   * Coins arc from a point to a target. Callbacks are driven by timers, not by frames; with
   * reduced motion (or without a provider) they run immediately and nothing is drawn.
   */
  coins(from: FxPoint, to: FxTarget, count: number, options?: CoinsOptions): void;
  /** A short text that rises from a point and fades ("+120"). */
  floatText(at: FxPoint, text: string, tone?: FxTone): void;
  /** A tag that slams in at a point ("CHECK!", "Brilliant !!"). */
  stamp(at: FxPoint, text: string, tone?: FxTone): void;
  /**
   * Every stamp on screen fades out at once (in `FX_STAMP_OUT_MS`). Called when the next exercise
   * or question appears, so the stamps of the finished one never hang over the new position.
   */
  clearStamps(): void;
  /** A full-width ribbon across the window for ceremonies. One at a time: a new one replaces the old. */
  banner(text: string, tone?: FxTone): void;
  /** Shakes the stage. `strength` 1 (a nudge) to 3 (a slam); default 1. */
  shake(strength?: number): void;
  /** One short full-window flash of a colour; default white. */
  flash(color?: string): void;
}
