import { memo } from "react";
import { Icon } from "@/components/art";

export interface CheckAlarmProps {
  /** The boss gave check and the block window is open. Nothing is drawn while false. */
  active: boolean;
  /** Time left to block, in ms. */
  msLeft: number;
  /** The whole block window, in ms (2,500 in SPEC §13.3). */
  totalMs: number;
  /**
   * `fixed` (default) covers the window, above the arena and below the ceremonies; `absolute`
   * covers the nearest positioned parent instead.
   */
  position?: "fixed" | "absolute";
}

/**
 * CHECK! during a boss fight (SPEC §13.4): the edges of the stage flash red, a CHECK! stamp with
 * the alarm shield slams in at the top and a bar under it runs out with the block window. Never
 * takes the pointer (the BLOCK button stays clickable). Reduced motion: a steady red rim and a
 * still stamp; the bar still shows the time.
 */
export const CheckAlarm = memo(function CheckAlarm({ active, msLeft, totalMs, position = "fixed" }: CheckAlarmProps) {
  if (!active) return null;
  const f = totalMs > 0 && Number.isFinite(msLeft) ? Math.min(1, Math.max(0, msLeft / totalMs)) : 0;
  return (
    <div className={`ig-fa-alarm ig-fa-alarm-${position}`} role="alert" data-testid="check-alarm">
      <span className="ig-fa-alarm-rim" aria-hidden="true" />
      <span className="ig-fa-alarm-stamp">
        <Icon name="alarm" scale={3} />
        <span className="ig-fa-alarm-text">CHECK!</span>
      </span>
      <span
        className="ig-fa-alarm-bar"
        role="progressbar"
        aria-label="Time to block"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(f * 100)}
      >
        <span className="ig-fa-alarm-bar-fill" style={{ transform: `scaleX(${f})` }} />
      </span>
    </div>
  );
});
