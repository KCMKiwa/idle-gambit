import { memo } from "react";

export interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Visible label next to the switch. */
  label: string;
  disabled?: boolean;
  className?: string;
}

/** On/off toggle (role="switch"). */
export const Switch = memo(function Switch({ checked, onChange, label, disabled, className = "" }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`inline-flex items-center gap-2 rounded-[8px] text-sm text-text disabled:pointer-events-none disabled:opacity-40 ${className}`}
    >
      <span
        aria-hidden="true"
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors duration-150 ease-out ${
          checked ? "border-brass bg-brass" : "border-line bg-raised"
        }`}
      >
        <span
          className={`absolute left-0.5 h-3.5 w-3.5 rounded-full transition-transform duration-150 ease-out ${
            checked ? "translate-x-4 bg-on-brass" : "translate-x-0 bg-muted"
          }`}
        />
      </span>
      <span>{label}</span>
    </button>
  );
});
