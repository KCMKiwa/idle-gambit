"use client";

import { memo, type CSSProperties } from "react";
import { BACKDROP_SCALE, leagueBackdrop, type BackdropScene, type Palette } from "@/components/art";
import { spriteUrl } from "./pixelUri";

/** The layers of a scene as absolutely placed bands with a repeating background image. */
export function SceneLayers({ scene, palette, scale = BACKDROP_SCALE }: { scene: BackdropScene; palette?: Palette; scale?: number }) {
  const colors = palette ?? scene.palette;
  return (
    <>
      {scene.layers.map((layer, i) => {
        const h = (layer.height ?? layer.tile.h) * scale;
        return (
          <span
            key={i}
            className="ig-tr-layer"
            style={{
              [layer.anchor]: layer.offset * scale,
              height: h,
              backgroundImage: spriteUrl(layer.tile, colors, scale),
              backgroundSize: `${layer.tile.w * scale}px ${layer.tile.h * scale}px`,
              backgroundRepeat: layer.repeat === "both" ? "repeat" : "repeat-x",
              backgroundPosition: layer.anchor === "top" ? "center top" : "center bottom",
            }}
          />
        );
      })}
    </>
  );
}

export interface LeagueBackdropProps {
  /** League 0–7, or 8 for the Hall of Fame (clamped). */
  league: number;
  className?: string;
  style?: CSSProperties;
}

/**
 * The current league's place behind the boards (SPEC §14.6): a dark, low-contrast pixel scene
 * that fills its positioned parent (`absolute inset-0`; designed for about 540×560 px) and tiles
 * across any width. Static: it never moves and never takes the pointer.
 */
export const LeagueBackdrop = memo(function LeagueBackdrop({ league, className = "", style }: LeagueBackdropProps) {
  const scene = leagueBackdrop(league);
  return (
    <div
      className={`ig-tr-backdrop ${className}`}
      style={{ backgroundColor: scene.wall, ...style }}
      aria-hidden="true"
      data-league={Math.min(8, Math.max(0, Math.floor(Number.isFinite(league) ? league : 0)))}
      data-scene={scene.name}
    >
      <SceneLayers scene={scene} />
    </div>
  );
});
