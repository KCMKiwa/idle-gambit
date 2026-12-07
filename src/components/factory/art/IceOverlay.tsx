import { memo, type CSSProperties } from "react";
import { FACTORY_PALETTE, ICICLES, Icon } from "@/components/art";
import { SpriteStrip } from "./SpriteStrip";

export interface IceOverlayProps {
  /** Ice crystals in two corners. Default true. */
  crystals?: boolean;
  /** Icicles along the top edge. Default true. */
  icicles?: boolean;
  /** The pale blue glaze and frost rim over the whole box. Default true (off for see-through sprites). */
  glaze?: boolean;
  /** CSS px per sprite pixel of the icicles and crystals. Default 2. */
  scale?: number;
  className?: string;
  style?: CSSProperties;
}

/**
 * Ice over any positioned box (a frozen workshop row, a building): a pale blue glaze with a frost
 * rim, icicles hanging from the top edge and two crystals. Covers the box (`inset: 0`), lets the
 * pointer through and does not move, so it needs no reduced-motion form.
 */
export const IceOverlay = memo(function IceOverlay({ crystals = true, icicles = true, glaze = true, scale = 2, className = "", style }: IceOverlayProps) {
  return (
    <span className={`ig-fa-ice ${glaze ? "ig-fa-ice-glaze" : ""} ${className}`} style={style} aria-hidden="true" data-testid="ice-overlay">
      {icicles ? <SpriteStrip tile={ICICLES} palette={FACTORY_PALETTE} scale={scale} className="ig-fa-ice-icicles" /> : null}
      {crystals ? (
        <>
          <Icon name="ice" scale={scale} className="ig-fa-ice-crystal ig-fa-ice-crystal-a" />
          <Icon name="ice" scale={scale} className="ig-fa-ice-crystal ig-fa-ice-crystal-b" />
        </>
      ) : null}
    </span>
  );
});
