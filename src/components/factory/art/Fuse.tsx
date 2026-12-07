import { memo, type CSSProperties } from "react";
import { Icon } from "@/components/art";

export interface FuseProps {
  /** Rope left, 0..1 (1 = full time). */
  fraction: number;
  /** The last stretch: the rope burns red and the spark flickers faster. */
  urgent?: boolean;
  /** Accessible name. Default "Time left". */
  label?: string;
  className?: string;
  style?: CSSProperties;
}

/**
 * The burning fuse of the rival duels (MatchModal), as a component: it reuses that fuse's
 * `ig-duel-fuse*` classes unchanged (rope, ash marks, flame on the burning end, red when low), so
 * the boss arena and the Brilliancy puzzle burn exactly like the duels did. Grows to the width of
 * its flex parent (at least 80 px). The spark is hidden once the rope is gone.
 */
export const Fuse = memo(function Fuse({ fraction, urgent = false, label = "Time left", className = "", style }: FuseProps) {
  const f = Number.isFinite(fraction) ? Math.min(1, Math.max(0, fraction)) : 0;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(f * 100)}
      className={`ig-duel-fuse ${urgent ? "ig-duel-fuse-low" : ""} ${className}`}
      style={style}
      data-testid="fuse"
    >
      <div className="ig-duel-fuse-rope" style={{ width: `${f * 100}%` }}>
        {f > 0 ? (
          <span className="ig-duel-fuse-spark">
            <Icon name="flame" scale={2} />
          </span>
        ) : null}
      </div>
    </div>
  );
});
