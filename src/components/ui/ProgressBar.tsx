import { memo, type CSSProperties } from "react";

export interface ProgressBarProps {
  /** 0..1 */
  value: number;
  /** Accessible name. */
  label: string;
  /** Extra classes (height, margins). The chunky bar is never thinner than 14 px. */
  className?: string;
  /** Fill colour, a CSS colour or variable. Default brass. */
  color?: string;
  /** Segment width in px (the ink notches). Default 12. */
  segment?: number;
}

/** Segmented chunky bar (`ig-bar`). Animates with a transform so ticks never trigger layout. */
export const ProgressBar = memo(function ProgressBar({ value, label, className = "", color, segment }: ProgressBarProps) {
  const v = Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
  const style = {
    ...(color ? { "--bar-color": color } : {}),
    ...(segment ? { "--bar-seg": `${segment}px` } : {}),
  } as CSSProperties;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(v * 100)}
      className={`ig-bar min-h-3.5 w-full ${className}`}
      style={style}
    >
      <div
        className="ig-bar-fill transition-transform duration-150 ease-out"
        style={{ transform: `scaleX(${v})` }}
      />
    </div>
  );
});
