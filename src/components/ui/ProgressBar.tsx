import { memo } from "react";

export interface ProgressBarProps {
  /** 0..1 */
  value: number;
  /** Accessible name. */
  label: string;
  /** Height class, default 6 px. */
  className?: string;
}

/** Thin brass bar. Animates with a transform so ticks never trigger layout. */
export const ProgressBar = memo(function ProgressBar({ value, label, className = "h-1.5" }: ProgressBarProps) {
  const v = Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(v * 100)}
      className={`w-full overflow-hidden rounded-full bg-raised ${className}`}
    >
      <div
        className="h-full w-full origin-left bg-brass transition-transform duration-150 ease-out"
        style={{ transform: `scaleX(${v})` }}
      />
    </div>
  );
});
