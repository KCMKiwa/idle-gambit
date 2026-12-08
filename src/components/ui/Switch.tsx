import { memo } from "react";

export interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Visible label next to the switch. */
  label: string;
  disabled?: boolean;
  className?: string;
}

/** Chunky on/off toggle (role="switch"): an ink-outlined track with a square knob. */
export const Switch = memo(function Switch({ checked, onChange, label, disabled, className = "" }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`inline-flex cursor-pointer items-center gap-3 rounded-[6px] text-[20px] text-text disabled:pointer-events-none disabled:opacity-50 ${className}`}
    >
      <span aria-hidden="true" className="ig-switch-track" data-on={checked}>
        <span className="ig-switch-knob" />
      </span>
      <span>{label}</span>
    </button>
  );
});
