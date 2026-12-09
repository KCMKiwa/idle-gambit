"use client";

// The felt behind the Stage (SPEC §16.3): a slow swirl of the league's two felt colours. Three soft
// blobs drift on a 50 s loop (CSS transforms only, no canvas), a dark vignette frames the stage and
// the scanline overlay lies on the felt only (never over text). The colours are the CSS variables
// `--felt-a` / `--felt-b` that the stage root sets per league (`data-league`, red with `data-fight`)
// and blends over 1.2 s; this component only draws. `speed` (2 in a boss fight, 1.5 with Tempo on
// fire) changes the playback rate of the running loops without a jump. Reduced motion: it stands
// still. Props only; CSS in the `ig-st-` block of globals.css.
import { memo, useEffect, useRef } from "react";

export const FELT_LOOP_MS = 50_000;

export interface StageFeltProps {
  /** Playback rate of the swirl: 1, 1.5 (Tempo on fire), 2 (boss fight). */
  speed?: number;
  className?: string;
}

/** The running animations of an element and its children (empty where the API is missing). */
function animationsOf(el: HTMLElement | null): Animation[] {
  if (!el || typeof el.getAnimations !== "function") return [];
  try {
    return el.getAnimations({ subtree: true });
  } catch {
    return [];
  }
}

export const StageFelt = memo(function StageFelt({ speed = 1, className = "" }: StageFeltProps) {
  const ref = useRef<HTMLDivElement>(null);
  const rate = Number.isFinite(speed) && speed > 0 ? speed : 1;
  useEffect(() => {
    for (const a of animationsOf(ref.current)) {
      if (a.playbackRate === rate) continue;
      if (typeof a.updatePlaybackRate === "function") a.updatePlaybackRate(rate);
      else a.playbackRate = rate;
    }
  }, [rate]);
  return (
    <div ref={ref} className={`ig-st-felt ${className}`} data-speed={rate} aria-hidden="true" data-testid="stage-felt">
      <span className="ig-st-blob ig-st-blob-1" />
      <span className="ig-st-blob ig-st-blob-2" />
      <span className="ig-st-blob ig-st-blob-3" />
      <span className="ig-st-scan" />
      <span className="ig-st-vignette" />
    </div>
  );
});
