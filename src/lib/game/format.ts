// Number and duration formatting (SPEC §9). Values are floored, never rounded up, so the UI never
// shows more Insight than the player has.

const SUFFIXES: readonly [number, string][] = [
  [1e18, "Qi"],
  [1e15, "Qa"],
  [1e12, "T"],
  [1e9, "B"],
  [1e6, "M"],
];

function withCommas(int: number): string {
  const digits = String(int);
  let out = "";
  for (let i = 0; i < digits.length; i++) {
    if (i > 0 && (digits.length - i) % 3 === 0) out += ",";
    out += digits[i];
  }
  return out;
}

/** Three significant digits, floored: 1.234 → "1.23", 12.34 → "12.3", 123.4 → "123". */
function threeSignificant(mantissa: number): string {
  // mantissa is in [1, 1000)
  const intDigits = mantissa >= 100 ? 3 : mantissa >= 10 ? 2 : 1;
  const decimals = 3 - intDigits;
  const scale = Math.pow(10, decimals);
  const floored = Math.floor(mantissa * scale + 1e-7) / scale;
  return floored.toFixed(decimals);
}

/**
 * `0.2`, `9.5`, `1,234`, `999,999`, `1.23M`, `45.6B`, `789T`, `1.00Qa`, `2.50Qi`, `1.23e21`.
 * Values below 10 keep one decimal (for rates such as `0.2 /s`), dropping a trailing `.0`.
 */
export function formatNumber(value: number): string {
  if (Number.isNaN(value)) return "0";
  if (value === Infinity) return "∞";
  if (value === -Infinity) return "-∞";
  if (value < 0) {
    const inner = formatNumber(-value);
    return inner === "0" ? "0" : `-${inner}`;
  }
  if (value < 10) {
    const floored = Math.floor(value * 10 + 1e-9) / 10;
    return Number.isInteger(floored) ? String(floored) : floored.toFixed(1);
  }
  if (value < 1e6) return withCommas(Math.floor(value));
  if (value < 1e21) {
    for (const [unit, suffix] of SUFFIXES) {
      if (value >= unit) {
        const mantissa = value / unit;
        if (mantissa >= 1000) continue; // cannot happen with ordered suffixes, kept for safety
        return `${threeSignificant(mantissa)}${suffix}`;
      }
    }
  }
  let exponent = Math.floor(Math.log10(value));
  let mantissa = value / Math.pow(10, exponent);
  if (mantissa >= 10) {
    mantissa /= 10;
    exponent += 1;
  } else if (mantissa < 1) {
    mantissa *= 10;
    exponent -= 1;
  }
  return `${threeSignificant(mantissa)}e${exponent}`;
}

/** e.g. `+1.23M /s` style rates: "0.2 /s". */
export function formatRate(perSecond: number): string {
  return `${formatNumber(perSecond)} /s`;
}

/** Multiplier such as `×2`, `×1.5`, `×1.25`, `×1.23M`. */
export function formatMultiplier(factor: number): string {
  if (Number.isFinite(factor) && factor < 1000) {
    return `×${Math.round(factor * 100) / 100}`;
  }
  return `×${formatNumber(factor)}`;
}

/** `45s`, `12m 5s`, `1h 23m`, `2d 4h`. Negative and non-finite values → `0s`. */
export function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return "0s";
  const totalSeconds = Math.floor(ms / 1000);
  const days = Math.floor(totalSeconds / 86_400);
  const hours = Math.floor((totalSeconds % 86_400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (days > 0) return hours > 0 ? `${days}d ${hours}h` : `${days}d`;
  if (hours > 0) return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  if (minutes > 0) return seconds > 0 ? `${minutes}m ${seconds}s` : `${minutes}m`;
  return `${seconds}s`;
}
