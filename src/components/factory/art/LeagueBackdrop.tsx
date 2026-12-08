"use client";

import { memo, type CSSProperties } from "react";
import { BACKDROP_HEIGHT, BACKDROP_SCALE, leagueBackdrop, type BackdropScene, type Palette } from "@/components/art";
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

/** Height of the scene strip between the goal banner and the boards (CSS px). */
export const LEAGUE_STRIP_HEIGHT = 44;

/**
 * Where the strip looks into each scene (league 0–7, 8 = Hall of Fame): the top of its window in
 * CSS px of a scene drawn at its design height, chosen on the part that names the place (the
 * park's trees, the café's cups, the club's trophies, the city through the windows, the flags,
 * the spotlights, the curtain, the studio rig, the gold drapes).
 */
export const LEAGUE_STRIP_FOCUS: readonly number[] = [346, 130, 96, 320, 200, 30, 40, 36, 40];

/**
 * The league's place as a narrow window (SPEC §14.6): the same scene as the backdrop, brighter,
 * framed in a strip so the place stays recognisable when the boards cover the hall.
 */
export const LeagueStrip = memo(function LeagueStrip({ league, className = "" }: { league: number; className?: string }) {
  const i = Math.min(8, Math.max(0, Math.floor(Number.isFinite(league) ? league : 0)));
  const scene = leagueBackdrop(i);
  return (
    <div className={`ig-fx3-strip ${className}`} style={{ height: LEAGUE_STRIP_HEIGHT }} aria-hidden="true" data-testid="league-strip" data-scene={scene.name}>
      <LeagueBackdrop league={i} style={{ top: -LEAGUE_STRIP_FOCUS[i], bottom: "auto", height: BACKDROP_HEIGHT }} />
    </div>
  );
});
