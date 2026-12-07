import { memo, useId } from "react";
import { spriteLayers, type Palette, type SpriteData } from "@/components/art";

export interface SpriteStripProps {
  /** A tile that repeats seamlessly to the right (the chain, the icicles). */
  tile: SpriteData;
  palette: Palette;
  /** CSS px per sprite pixel. */
  scale: number;
  className?: string;
}

/**
 * A horizontal strip as wide as its parent, filled with one pixel tile through an SVG pattern:
 * crisp at a whole scale, one element however wide the box is. Decoration only.
 */
export const SpriteStrip = memo(function SpriteStrip({ tile, palette, scale, className = "" }: SpriteStripProps) {
  const id = `ig-strip-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const w = tile.w * scale;
  const h = tile.h * scale;
  return (
    <svg className={`ig-sprite ${className}`} width="100%" height={h} shapeRendering="crispEdges" aria-hidden="true" focusable="false">
      <defs>
        <pattern id={id} width={w} height={h} patternUnits="userSpaceOnUse">
          <g transform={`scale(${scale})`}>
            {spriteLayers(tile, palette).map((layer) => (
              <path key={layer.color} d={layer.d} fill={layer.color} />
            ))}
          </g>
        </pattern>
      </defs>
      <rect width="100%" height={h} fill={`url(#${id})`} />
    </svg>
  );
});
