"use client";

import { useLayoutEffect, useRef, type RefObject } from "react";
import { prefersReducedMotion } from "@/components/fx";

/** How long the counter rolls up to a new value after a jump. */
export const ROLL_MS = 450;

/** A rise counts as a jump (roll and bump) when it is more than this many seconds of income. */
export const JUMP_SECONDS = 0.5;

interface Roll {
  from: number;
  to: number;
  start: number;
}

/** Writes into the element's single text node, the one React renders; React overwrites it later. */
function writeText(el: HTMLElement | null, text: string): void {
  const node = el?.firstChild;
  if (node && node === el.lastChild && node.nodeType === Node.TEXT_NODE && node.nodeValue !== text) {
    node.nodeValue = text;
  }
}

/** Restarts the one-shot `ig-bump` animation on the element. */
function bump(el: HTMLElement): void {
  el.classList.remove("ig-bump");
  void el.offsetWidth;
  el.classList.add("ig-bump");
}

/**
 * Rolls a rendered number up to its new value when it jumps (a reward, an offline gain) and bumps
 * it once; passive income (less than `JUMP_SECONDS` of `perSecond` per update) and drops show at
 * once. The element must render exactly `format(value)` as its only child; while a roll runs, the
 * text node shows the in-between values (frame by frame, only during the roll). Instant with
 * reduced motion.
 */
export function useRollingNumber(
  ref: RefObject<HTMLElement | null>,
  value: number,
  perSecond: number,
  format: (n: number) => string,
): void {
  const prev = useRef(value);
  const roll = useRef<Roll | null>(null);
  const frame = useRef(0);
  const formatRef = useRef(format);

  const shownAt = (r: Roll, now: number): number => {
    const t = Math.min(1, (now - r.start) / ROLL_MS);
    const eased = 1 - Math.pow(1 - t, 3);
    return r.from + (r.to - r.from) * eased;
  };

  // Every render: React has written the final value; put the rolling one back before paint.
  useLayoutEffect(() => {
    formatRef.current = format;
    const r = roll.current;
    if (r) writeText(ref.current, format(shownAt(r, performance.now())));
  });

  useLayoutEffect(() => {
    const before = prev.current;
    prev.current = value;
    const el = ref.current;
    const delta = value - before;
    const r = roll.current;
    const stop = () => {
      cancelAnimationFrame(frame.current);
      frame.current = 0;
      roll.current = null;
      writeText(el, formatRef.current(value));
    };
    if (!el || delta < 0 || prefersReducedMotion() || typeof requestAnimationFrame !== "function") {
      stop();
      return;
    }
    const now = performance.now();
    if (delta > Math.max(0, perSecond) * JUMP_SECONDS) {
      roll.current = { from: r ? shownAt(r, now) : before, to: value, start: now };
      bump(el);
    } else if (r) {
      r.to = value;
    } else {
      return;
    }
    writeText(el, formatRef.current(shownAt(roll.current!, now)));
    if (frame.current) return;
    const step = () => {
      const cur = roll.current;
      if (!cur) {
        frame.current = 0;
        return;
      }
      const t = performance.now();
      if (t - cur.start >= ROLL_MS) {
        roll.current = null;
        frame.current = 0;
        writeText(ref.current, formatRef.current(cur.to));
        return;
      }
      writeText(ref.current, formatRef.current(shownAt(cur, t)));
      frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
    // perSecond only tunes the threshold; a change of it alone is no update.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  useLayoutEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
      frame.current = 0;
    },
    [],
  );
}
