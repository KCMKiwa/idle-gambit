import { memo, type CSSProperties } from "react";
import { spriteHalo, spriteLayers, type Palette, type SpriteData } from "./spriteData";

export interface SpritePathsProps {
  sprite: SpriteData;
  palette: Palette;
  /** Offset inside the parent drawing, in sprite pixels. */
  x?: number;
  y?: number;
  className?: string;
}

/** The paths of one sprite as an SVG group: the building block for layered drawings. */
export const SpritePaths = memo(function SpritePaths({ sprite, palette, x = 0, y = 0, className }: SpritePathsProps) {
  const layers = spriteLayers(sprite, palette);
  return (
    <g transform={x !== 0 || y !== 0 ? `translate(${x} ${y})` : undefined} className={className}>
      {layers.map((layer) => (
        <path key={layer.color} d={layer.d} fill={layer.color} />
      ))}
    </g>
  );
});

export interface SpriteProps {
  sprite: SpriteData;
  palette: Palette;
  /** CSS pixels per sprite pixel; use whole numbers. Default 2. */
  scale?: number;
  /** Colour of a 1 px rim drawn around the silhouette (outside the box, no layout change). */
  halo?: string;
  /** Mirror left to right. */
  flip?: boolean;
  /** Accessible name. Without it the sprite is decoration (`aria-hidden`). */
  label?: string;
  className?: string;
  style?: CSSProperties;
}

/**
 * One pixel map drawn as a crisp SVG, `w × scale` by `h × scale` CSS pixels. Memoised: pass
 * module-level sprite and palette objects so equal props skip the render and the path cache hits.
 */
export const Sprite = memo(function Sprite({
  sprite,
  palette,
  scale = 2,
  halo,
  flip = false,
  label,
  className = "",
  style,
}: SpriteProps) {
  return (
    <svg
      className={`ig-sprite ${className}`}
      width={sprite.w * scale}
      height={sprite.h * scale}
      viewBox={`0 0 ${sprite.w} ${sprite.h}`}
      shapeRendering="crispEdges"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
      style={style}
    >
      <g transform={flip ? `translate(${sprite.w} 0) scale(-1 1)` : undefined}>
        {halo ? <path d={spriteHalo(sprite)} fill={halo} /> : null}
        <SpritePaths sprite={sprite} palette={palette} />
      </g>
    </svg>
  );
});
