// Formatting and small presentation helpers of the Board screen (no game maths): numbers, prices,
// rates and throttled sounds.
import { formatNumber, type Settings } from "@/lib/factory";
import { playSfx, type SfxName, type SfxOptions } from "@/lib/sfx";

/** Whole numbers with separators up to the billions (`1,000,000`), then `1.23T` (the counters). */
export function formatWhole(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "0";
  const whole = Math.floor(value);
  return whole < 1e10 ? whole.toLocaleString("en-US") : formatNumber(whole);
}

/**
 * Amounts (gold, stock, rewards), floored so the screen never shows more than there is:
 * `0.2`, `9.5`, `1,234`, `9,999`, `12.3K`, `456K`, `4.56M`, `7.89B`.
 */
export function formatAmount(value: number): string {
  if (Number.isNaN(value) || value <= 0) return "0";
  if (value >= 1e4 && value < 1e6) {
    const k = Math.floor(value / 100 + 1e-9) / 10;
    return `${k >= 100 ? Math.floor(k) : k}K`;
  }
  return formatNumber(value);
}

/**
 * Short counts for tight lines (the caption above the board, the boss card), floored: `950`,
 * `9,999`, `12.3K`, `182.4K`, `250K`, `1M`, `4.56B`.
 */
export function formatCompact(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "0";
  if (value < 1e4) return Math.floor(value).toLocaleString("en-US");
  for (const [unit, suffix] of [
    [1e12, "T"],
    [1e9, "B"],
    [1e6, "M"],
    [1e3, "K"],
  ] as const) {
    if (value < unit) continue;
    const m = value / unit;
    const decimals = m >= 10 ? 1 : 2;
    const f = Math.pow(10, decimals);
    const shown = Math.floor(m * f + 1e-9) / f;
    return `${Number(shown.toFixed(decimals))}${suffix}`;
  }
  return formatNumber(value);
}

/**
 * Prices, rounded *up* to what is shown so a price never looks cheaper than it is (the same
 * scale as `formatAmount`): `5.8` for 5.75, `950`, `45.7K` for 45,678, `1.24M`.
 */
export function formatPrice(value: number): string {
  if (!Number.isFinite(value)) return "–";
  if (value <= 0) return "0";
  if (value < 10) return formatNumber(Math.ceil(value * 10 - 1e-9) / 10);
  if (value < 1e4) return formatNumber(Math.ceil(value - 1e-9));
  if (value < 1e6) {
    const k = Math.ceil(value / 100 - 1e-9) / 10;
    if (k >= 1000) return formatNumber(1e6);
    return `${k >= 100 ? Math.ceil(k) : k}K`;
  }
  const exponent = Math.floor(Math.log10(value));
  const unit = Math.pow(10, exponent - (exponent % 3));
  const mantissa = value / unit;
  const scale = mantissa >= 100 ? 1 : mantissa >= 10 ? 10 : 100;
  const up = Math.ceil(mantissa * scale - 1e-7) / scale;
  return formatNumber(up * unit * (1 + 1e-12));
}

/** `+12.3 /s` (rates of the top bar and the workshop rows); small rates keep two decimals. */
export function formatPerSecond(value: number): string {
  const v = Number.isFinite(value) ? Math.max(0, value) : 0;
  if (v > 0 && v < 0.1) return `+${v < 0.01 ? "<0.01" : (Math.floor(v * 100 + 1e-9) / 100).toFixed(2)} /s`;
  return `+${formatAmount(v)} /s`;
}

const lastPlayed = new Map<SfxName, number>();

/**
 * Plays a sound unless the same one played less than `gapMs` ago (eight boards finishing at
 * once would otherwise drown everything). For event handlers and effects only.
 */
export function playThrottled(name: SfxName, settings: Settings, gapMs = 120, options?: SfxOptions): void {
  const now = typeof performance !== "undefined" ? performance.now() : Date.now();
  const last = lastPlayed.get(name);
  if (last !== undefined && now - last < gapMs) return;
  lastPlayed.set(name, now);
  playSfx(name, settings, options);
}
