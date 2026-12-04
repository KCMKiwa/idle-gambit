"use client";

// Timed beats of an effect sequence ("when the piece lands: burst, sound, coins"). Timers only:
// nothing here renders, and nothing in the game waits for a beat.
import { useEffect, useState } from "react";

export interface Beats {
  /**
   * Runs `run` after `ms` (at once when `ms` is 0 or less). `keep`: when the sequence is skipped
   * the beat still runs, immediately (a reward must never be lost); other beats are dropped.
   */
  at(ms: number, run: () => void, keep?: boolean): void;
  /** Ends the sequence now: kept beats run, the rest are cancelled. */
  skip(): void;
  /** Cancels everything (unmount). */
  clear(): void;
}

interface Pending {
  timer: ReturnType<typeof setTimeout>;
  run: () => void;
  keep: boolean;
}

export function createBeats(): Beats {
  const pending = new Set<Pending>();
  return {
    at(ms, run, keep = false) {
      if (!(ms > 0)) {
        run();
        return;
      }
      const entry: Pending = {
        keep,
        run,
        timer: setTimeout(() => {
          pending.delete(entry);
          run();
        }, ms),
      };
      pending.add(entry);
    },
    skip() {
      const list = [...pending];
      pending.clear();
      for (const entry of list) clearTimeout(entry.timer);
      for (const entry of list) if (entry.keep) entry.run();
    },
    clear() {
      for (const entry of pending) clearTimeout(entry.timer);
      pending.clear();
    },
  };
}

/** One beat scheduler for the component's life; pending beats are cancelled on unmount. */
export function useBeats(): Beats {
  const [beats] = useState(createBeats);
  useEffect(() => () => beats.clear(), [beats]);
  return beats;
}
