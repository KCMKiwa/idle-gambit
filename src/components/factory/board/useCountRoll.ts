"use client";

// Counters that roll (SPEC §16.4 item 11): the gold and checkmates totals count to a new value over
// `COUNT_ROLL_MS` instead of jumping. A change under `COUNT_ROLL_MIN` (1 %) of the value on screen
// shows at once (at high rates every tick is such a change: no frames spent on it). Instant with
// reduced motion. The hook writes the rolling text straight into the element's text node (no
// re-render per frame); React renders the exact value, and the exact value is back on screen when
// the roll ends. The element's accessible text is not this one: the component keeps the exact value
// in a visually hidden twin and hides the rolling one from assistive technology.
import { useLayoutEffect, useRef, type RefObject } from "react";
import { prefersReducedMotion } from "@/components/fx";

/** How long a roll takes. */
export const COUNT_ROLL_MS = 300;

/** Changes smaller than this share of the shown value do not roll. */
export const COUNT_ROLL_MIN = 0.01;

/** Whether going from `shown` to `next` rolls: a change of at least 1 % of the shown value. */
export function shouldRoll(shown: number, next: number): boolean {
  if (!Number.isFinite(shown) || !Number.isFinite(next)) return false;
  const delta = Math.abs(next - shown);
  if (delta === 0) return false;
  return delta >= Math.abs(shown) * COUNT_ROLL_MIN;
}

/** The value on screen `elapsed` ms into a roll from `from` to `to` (ease-out; `to` from the end on). */
export function rollValueAt(from: number, to: number, elapsed: number, duration = COUNT_ROLL_MS): number {
  if (!(duration > 0) || elapsed >= duration) return to;
  const t = Math.max(0, elapsed) / duration;
  const eased = 1 - Math.pow(1 - t, 3);
  return from + (to - from) * eased;
}

interface Roll {
  from: number;
  to: number;
  start: number;
}

/** Writes into the element's single text node, the one React renders. */
function writeText(el: HTMLElement | null, text: string): void {
  const node = el?.firstChild;
  if (node && node === el.lastChild && node.nodeType === Node.TEXT_NODE && node.nodeValue !== text) node.nodeValue = text;
}

/**
 * Rolls the number rendered in `ref` (which must render exactly `format(value)` as its only child)
 * to each new `value` over `COUNT_ROLL_MS`; changes under 1 % and reduced motion show at once.
 */
export function useCountRoll(ref: RefObject<HTMLElement | null>, value: number, format: (n: number) => string): void {
  const roll = useRef<Roll | null>(null);
  const shown = useRef(value);
  const frame = useRef(0);
  const formatRef = useRef(format);

  // Every render: React has written the exact value; while a roll runs, put the rolling one back before paint.
  useLayoutEffect(() => {
    formatRef.current = format;
    const r = roll.current;
    if (r) writeText(ref.current, format(rollValueAt(r.from, r.to, performance.now() - r.start)));
  });

  useLayoutEffect(() => {
    const el = ref.current;
    const now = typeof performance !== "undefined" ? performance.now() : 0;
    const r = roll.current;
    const from = r ? rollValueAt(r.from, r.to, now - r.start) : shown.current;
    const stop = () => {
      if (frame.current) cancelAnimationFrame(frame.current);
      frame.current = 0;
      roll.current = null;
      shown.current = value;
      writeText(el, formatRef.current(value));
    };
    if (!el || typeof requestAnimationFrame !== "function" || prefersReducedMotion() || !shouldRoll(from, value)) {
      // A small change during a roll: the roll keeps going, now to the new value.
      if (r && el && !prefersReducedMotion() && from !== value) {
        r.to = value;
        return;
      }
      stop();
      return;
    }
    roll.current = { from, to: value, start: now };
    writeText(el, formatRef.current(from));
    if (frame.current) return;
    const step = () => {
      const cur = roll.current;
      if (!cur) {
        frame.current = 0;
        return;
      }
      const elapsed = performance.now() - cur.start;
      if (elapsed >= COUNT_ROLL_MS) {
        roll.current = null;
        frame.current = 0;
        shown.current = cur.to;
        writeText(ref.current, formatRef.current(cur.to));
        return;
      }
      writeText(ref.current, formatRef.current(rollValueAt(cur.from, cur.to, elapsed)));
      frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
    // `format` is read through a ref; only a new value starts or steers a roll.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  useLayoutEffect(
    () => () => {
      if (frame.current) cancelAnimationFrame(frame.current);
      frame.current = 0;
    },
    [],
  );
}
