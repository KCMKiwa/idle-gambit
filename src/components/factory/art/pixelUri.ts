// Pixel art as CSS background images: a sprite (or a few layers of sprites) serialised to an SVG
// data URI, so a tile repeats across any width (`background-repeat`) without one DOM node per
// tile. Pure and cached per sprite, palette and scale. Data URIs are allowed by the desktop CSP
// (`img-src 'self' data:`).
import { spriteLayers, type Palette, type SpriteData } from "@/components/art";

const cache = new WeakMap<SpriteData, WeakMap<Palette, Map<number, string>>>();

/** The SVG markup of one sprite at a whole scale. */
export function spriteSvg(data: SpriteData, palette: Palette, scale = 1): string {
  const paths = spriteLayers(data, palette)
    .map((layer) => `<path d="${layer.d}" fill="${layer.color}"/>`)
    .join("");
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${data.w * scale}" height="${data.h * scale}" ` +
    `viewBox="0 0 ${data.w} ${data.h}" shape-rendering="crispEdges">${paths}</svg>`
  );
}

/** `url("data:image/svg+xml,…")` of a sprite at a whole scale, for `background-image`. */
export function spriteUrl(data: SpriteData, palette: Palette, scale = 1): string {
  let perPalette = cache.get(data);
  if (!perPalette) {
    perPalette = new WeakMap();
    cache.set(data, perPalette);
  }
  let perScale = perPalette.get(palette);
  if (!perScale) {
    perScale = new Map();
    perPalette.set(palette, perScale);
  }
  let url = perScale.get(scale);
  if (!url) {
    url = `url("data:image/svg+xml,${encodeURIComponent(spriteSvg(data, palette, scale))}")`;
    perScale.set(scale, url);
  }
  return url;
}
