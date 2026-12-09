"use client";

// The boss clock (SPEC §15.6, §15.9): a pixel chess clock with 48 px digits `m:ss.t`. Low time
// (under 10 s) turns the digits red and pulses; a burn (a missed check) flashes "−5 s" and shakes
// the clock; a fallen flag drops the red flag. Props only; CSS `ig-bd4-clock*`.
import { memo, type CSSProperties } from "react";
import { Sprite } from "@/components/art";
import { CLOCK_FLAG, CLOCK_FLAG_PALETTE, formatClock } from "./boardArt";
import { usePlayCount, useReducedMotion, type ReplayKey } from "./motion";

/** Under this the clock reads low. */
export const CLOCK_LOW_MS = 10_000;

export type ChessClockState = "normal" | "low" | "fallen";

/** The clock's look for a reading. */
export function clockState(msLeft: number, fallen = false): ChessClockState {
  if (fallen || msLeft <= 0) return "fallen";
  return msLeft < CLOCK_LOW_MS ? "low" : "normal";
}

export interface ChessClockProps {
  /** Time left on the boss clock. */
  msLeft: number;
  /** The flag fell (the fight is lost). Also shown when `msLeft` reaches 0. */
  fallen?: boolean;
  /** Change it when a missed check burns time: "−5 s" flashes red and the clock shakes. */
  burnKey?: ReplayKey;
  /** The burn text. Default `−5 s`. */
  burnText?: string;
  className?: string;
  style?: CSSProperties;
}

/** The chess clock of a boss fight. */
export const ChessClock = memo(function ChessClock({ msLeft, fallen = false, burnKey, burnText = "−5 s", className = "", style }: ChessClockProps) {
  const reduced = useReducedMotion();
  const burns = usePlayCount(burnKey);
  const state = clockState(msLeft, fallen);
  const text = formatClock(state === "fallen" ? 0 : msLeft);
  const shake = burns === 0 || reduced ? "" : burns % 2 === 1 ? "ig-bd4-shake-a" : "ig-bd4-shake-b";
  return (
    <div className={`ig-bd4-clock ${shake} ${className}`} style={style} data-state={state} data-testid="chess-clock" data-clock="">
      <span className="ig-bd4-clock-buttons" aria-hidden="true">
        <span className="ig-bd4-clock-button ig-bd4-clock-button-down" />
        <span className="ig-bd4-clock-button" />
      </span>
      <span className="ig-bd4-clock-body">
        <span className="ig-bd4-clock-face" role="timer" aria-label={state === "fallen" ? "Flag fell" : `Clock ${text}`}>
          <span className="ig-bd4-clock-digits" data-testid="clock-digits">
            {text}
          </span>
        </span>
      </span>
      {state === "fallen" ? (
        <span className={`ig-bd4-clock-flag ${reduced ? "ig-bd4-still" : ""}`} data-testid="clock-flag" aria-hidden="true">
          <Sprite sprite={CLOCK_FLAG} palette={CLOCK_FLAG_PALETTE} scale={3} />
        </span>
      ) : null}
      {burns > 0 ? (
        <span key={burns} className={`ig-bd4-clock-burn ${reduced ? "ig-bd4-still" : ""}`} data-testid="clock-burn">
          {burnText}
        </span>
      ) : null}
    </div>
  );
});
