import type { ComponentProps } from "react";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "good" | "info" | "crown" | "wood" | "light";
type Size = "sm" | "md" | "lg";

/** All `<button>` props, `ref` included (React 19 passes it as a prop). */
export interface ButtonProps extends ComponentProps<"button"> {
  variant?: Variant;
  size?: Size;
  /** Square button for one icon (give it an `aria-label`). */
  icon?: boolean;
}

/** Tone classes of the chunky kit (globals.css): the face sits 4 px high and presses down. */
const VARIANTS: Record<Variant, string> = {
  primary: "ig-btn-brass",
  secondary: "",
  ghost: "ig-btn-ghost",
  danger: "ig-btn-bad",
  good: "ig-btn-good",
  info: "ig-btn-info",
  crown: "ig-btn-crown",
  wood: "ig-btn-wood",
  /** Cream face for the main action of a menu that means no currency (version 4, SPEC §16.3). */
  light: "ig-st-btn-light",
};

const SIZES: Record<Size, string> = {
  sm: "ig-btn-sm",
  md: "",
  lg: "ig-btn-lg",
};

/** The one button of the game: a physical arcade button. Disabled buttons sink and turn grey. */
export function Button({
  variant = "secondary",
  size = "md",
  icon = false,
  className = "",
  type = "button",
  ...rest
}: ButtonProps) {
  const classes = ["ig-btn", VARIANTS[variant], SIZES[size], icon ? "ig-btn-icon" : "", className]
    .filter(Boolean)
    .join(" ");
  return <button type={type} className={classes} {...rest} />;
}
