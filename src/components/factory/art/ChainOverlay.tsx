import { memo, type CSSProperties } from "react";
import { CHAIN_TILE, FACTORY_PALETTE, Icon } from "@/components/art";
import { SpriteStrip } from "./SpriteStrip";

export interface ChainOverlayProps {
  /** A padlock on the chain. Default true. */
  lock?: boolean;
  /** CSS px per sprite pixel of the chain. Default 2. */
  scale?: number;
  /** CSS px per sprite pixel of the padlock. Default one more than `scale`. */
  lockScale?: number;
  className?: string;
  style?: CSSProperties;
}

/**
 * A chain across any positioned box, edge to edge through the middle, with a padlock on it: the
 * gate (SPEC §13.4, boards at the gate). Kept horizontal so the pixels stay crisp; covers the box
 * (`inset: 0`) and lets the pointer through. Static.
 */
export const ChainOverlay = memo(function ChainOverlay({ lock = true, scale = 2, lockScale, className = "", style }: ChainOverlayProps) {
  return (
    <span className={`ig-fa-chain ${className}`} style={style} aria-hidden="true" data-testid="chain-overlay">
      <SpriteStrip tile={CHAIN_TILE} palette={FACTORY_PALETTE} scale={scale} className="ig-fa-chain-strip" />
      {lock ? <Icon name="lock" scale={lockScale ?? scale + 1} className="ig-fa-chain-lock" /> : null}
    </span>
  );
});
