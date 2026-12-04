"use strict";
// The virtual resolution of the game window (SPEC §11). The layout is designed for a 1280×720
// stage of CSS pixels; a bigger window zooms the page so that stage grows with it instead of
// leaving small text and sprites in a big window. Never below 1 (small windows keep 1:1 CSS
// pixels and the layout reflows), capped so a huge window does not blow the UI up without end.

/** The stage the layout is designed and verified for, in CSS pixels. */
const VIRTUAL_SIZE = Object.freeze({ width: 1280, height: 720 });
const MIN_ZOOM = 1;
const MAX_ZOOM = 4;

/**
 * Zoom factor for a window content area of `width × height` (DIPs, as `getContentSize()` gives
 * them): `min(width / 1280, height / 720)`, at least 1 and at most 4. Bad input gives 1.
 */
function zoomForContentSize(width, height) {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return MIN_ZOOM;
  const fit = Math.min(width / VIRTUAL_SIZE.width, height / VIRTUAL_SIZE.height);
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, fit));
}

module.exports = { VIRTUAL_SIZE, MIN_ZOOM, MAX_ZOOM, zoomForContentSize };
