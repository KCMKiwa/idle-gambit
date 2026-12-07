"use client";

import { memo, type CSSProperties } from "react";
import {
  FACTORY_PALETTE,
  SpritePaths,
  WORKSHOP_ART,
  WORKSHOP_HEIGHT,
  WORKSHOP_WIDTH,
  frozenPalette,
  type FactoryPieceId,
} from "@/components/art";
import { IceOverlay } from "./IceOverlay";
import { usePlayed, type ReplayKey } from "./motion";

/** CSS px per sprite pixel for a wanted width: 40 → 2 (40 × 44), 64 → 3 (60 × 66), 80 → 4. */
export function workshopScale(size: number): number {
  return Math.max(1, Math.round((Number.isFinite(size) ? size : 40) / WORKSHOP_WIDTH));
}

export interface WorkshopSpriteProps {
  /** Which workshop: Pawn Carver, Knight Stable, Bishop Chapel, Rook Masonry, Queen's Court. */
  piece: FactoryPieceId;
  /** About this wide in CSS px; snapped to a whole sprite scale (see `workshopScale`). Default 40. */
  size?: number;
  /** Producing: the two working frames alternate (smoke, the nodding knight, lit windows, hoist, flag). */
  working?: boolean;
  /** Iced over by Zugzwang: ice colours, frost and crystals; no work frames. */
  frozen?: boolean;
  /** Change it to shake the building (a click on a frozen workshop). */
  shakeKey?: ReplayKey;
  /** Accessible name; decoration without it. */
  label?: string;
  className?: string;
  style?: CSSProperties;
}

/**
 * One workshop building, 20×22 sprite pixels at a whole scale. Working animates two frames with
 * CSS steps (reduced motion: the first frame stands still, so the lit windows still show it
 * works); frozen swaps the palette to ice and lays an `IceOverlay` on top.
 */
export const WorkshopSprite = memo(function WorkshopSprite({
  piece,
  size = 40,
  working = false,
  frozen = false,
  shakeKey,
  label,
  className = "",
  style,
}: WorkshopSpriteProps) {
  const art = WORKSHOP_ART[piece];
  const scale = workshopScale(size);
  const shaking = usePlayed(shakeKey);
  const palette = frozen ? frozenPalette(FACTORY_PALETTE) : FACTORY_PALETTE;
  const showWork = working && !frozen;
  return (
    <span
      key={shaking ? String(shakeKey) : "still"}
      className={`ig-fa-shop ${shaking ? "ig-fa-shake" : ""} ${className}`}
      style={{ width: WORKSHOP_WIDTH * scale, height: WORKSHOP_HEIGHT * scale, ...style }}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      data-piece={piece}
      data-working={showWork || undefined}
      data-frozen={frozen || undefined}
    >
      <svg
        className="ig-sprite"
        width={WORKSHOP_WIDTH * scale}
        height={WORKSHOP_HEIGHT * scale}
        viewBox={`0 0 ${WORKSHOP_WIDTH} ${WORKSHOP_HEIGHT}`}
        shapeRendering="crispEdges"
        focusable="false"
        aria-hidden="true"
      >
        <SpritePaths sprite={art.base} palette={palette} />
        {showWork ? (
          <>
            <SpritePaths sprite={art.work[0]} palette={palette} className="ig-fa-frame-a" />
            <SpritePaths sprite={art.work[1]} palette={palette} className="ig-fa-frame-b" />
          </>
        ) : null}
      </svg>
      {frozen ? <IceOverlay glaze={false} icicles={false} scale={Math.max(1, scale - 1)} /> : null}
    </span>
  );
});
