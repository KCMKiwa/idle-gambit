import type { ComponentProps } from "react";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "sm" | "md" | "lg";

/** All `<button>` props, `ref` included (React 19 passes it as a prop). */
export interface ButtonProps extends ComponentProps<"button"> {
  variant?: Variant;
  size?: Size;
}

const VARIANTS: Record<Variant, string> = {
  primary: "bg-brass text-on-brass font-semibold hover:bg-brass-strong",
  secondary: "bg-raised text-text border border-line hover:border-muted",
  ghost: "text-muted hover:text-text hover:bg-raised",
  danger: "bg-raised text-bad border border-bad/50 hover:border-bad",
};

const SIZES: Record<Size, string> = {
  sm: "h-8 px-3 text-sm",
  md: "h-10 px-4 text-sm",
  lg: "h-12 px-6 text-base",
};

/** The one button of the game. Disabled buttons stay readable at 40 % opacity. */
export function Button({ variant = "secondary", size = "md", className = "", type = "button", ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-2 rounded-[8px] whitespace-nowrap transition-[background-color,border-color,color,transform] duration-150 ease-out active:translate-y-px disabled:pointer-events-none disabled:opacity-40 ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
      {...rest}
    />
  );
}
