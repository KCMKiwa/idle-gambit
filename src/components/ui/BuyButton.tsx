"use client";

import type { MouseEvent, ReactNode } from "react";
import { formatNumber } from "@/lib/game";
import { Icon } from "@/components/art";
import { useFx } from "@/components/fx";
import { Button, type ButtonProps } from "./Button";

export interface BuyButtonProps extends Omit<ButtonProps, "children" | "variant" | "onClick" | "disabled"> {
  /** What the button buys ("Hire 1", "Unlock"). */
  label: ReactNode;
  /** Price; null shows no price. */
  cost: number | null;
  currency?: "insight" | "crown";
  affordable: boolean;
  /** Called on click; the button bursts first. Sound: the caller's dispatch plays "buy". */
  onBuy: () => void;
}

/**
 * A purchase button: brass (crown purple for Crowns) with the currency icon and the price when
 * affordable, sunk and grey when not. A click bursts coins (sparkles for Crowns) at the button.
 * Accessible name "<label> · <price>" (the icon is decoration).
 */
export function BuyButton({
  label,
  cost,
  currency = "insight",
  affordable,
  onBuy,
  className = "",
  "aria-label": ariaLabel,
  ...rest
}: BuyButtonProps) {
  const fx = useFx();
  const crown = currency === "crown";
  const onClick = (e: MouseEvent<HTMLButtonElement>) => {
    fx.burst(e.currentTarget, crown ? "sparkle" : "coin");
    onBuy();
  };
  return (
    <Button
      variant={affordable ? (crown ? "crown" : "primary") : "secondary"}
      disabled={!affordable}
      onClick={onClick}
      className={`gap-1.5! ${className}`}
      aria-label={ariaLabel ?? (typeof label === "string" && cost !== null ? `${label} · ${formatNumber(cost)}` : undefined)}
      {...rest}
    >
      <span>{label}</span>
      {cost !== null ? (
        <>
          <Icon name={crown ? "crown" : "insight"} scale={2} className={affordable ? "" : "opacity-60 grayscale"} />
          <span className="tabular-nums">{formatNumber(cost)}</span>
        </>
      ) : null}
    </Button>
  );
}
