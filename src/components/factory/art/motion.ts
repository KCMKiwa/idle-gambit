"use client";

// Motion helpers of the factory art. Every animation here is CSS, started by a changed "key" prop
// (the parent bumps a number when something happens); nothing runs per frame in React. Reduced
// motion follows the game's convention (SPEC §9a): the OS preference or `reduced-motion` on <html>
// (set by the settings), read through `prefersReducedMotion` of the FX layer.
import { useState, useSyncExternalStore } from "react";
import { prefersReducedMotion } from "@/components/fx";

/** A key that starts an animation each time it changes: a counter, an id, a timestamp. */
export type ReplayKey = string | number | null | undefined;

/**
 * True once `key` differs from its value at mount: the animation keyed by it should play. The
 * first render never plays, so a component that mounts with an old key stays quiet.
 */
export function usePlayed(key: ReplayKey): boolean {
  const [first] = useState(key);
  return key !== first;
}

const listeners = new Set<() => void>();
let teardown: (() => void) | null = null;

function notify(): void {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (!teardown) {
    // One shared watcher for every subscriber: the OS preference and the class on <html>.
    const cleanups: (() => void)[] = [];
    try {
      const query = typeof window.matchMedia === "function" ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
      if (query && typeof query.addEventListener === "function") {
        query.addEventListener("change", notify);
        cleanups.push(() => query.removeEventListener("change", notify));
      }
      if (typeof MutationObserver === "function") {
        const observer = new MutationObserver(notify);
        observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
        cleanups.push(() => observer.disconnect());
      }
    } catch {
      // No window: nothing to watch.
    }
    teardown = () => cleanups.forEach((fn) => fn());
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && teardown) {
      teardown();
      teardown = null;
    }
  };
}

/**
 * Reduced motion as React state: true when the OS asks for it or the in-game setting is on.
 * False during server rendering; follows changes of either source.
 */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, prefersReducedMotion, () => false);
}

/**
 * How often `key` has changed since mount (0 at mount). A component that must not remount its
 * content to replay an effect switches between two identical animations on the parity of this
 * count (`-a` / `-b` classes), which restarts the animation on every change.
 */
export function usePlayCount(key: ReplayKey): number {
  const [seen, setSeen] = useState({ key, plays: 0 });
  if (seen.key !== key) {
    setSeen({ key, plays: seen.plays + 1 });
    return seen.plays + 1;
  }
  return seen.plays;
}

/** A stable small number from a string (animation offsets that differ between instances). */
export function hashString(text: string): number {
  let sum = 0;
  for (let i = 0; i < text.length; i++) sum = (sum * 31 + text.charCodeAt(i)) % 9973;
  return sum;
}
