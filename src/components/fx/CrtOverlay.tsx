/**
 * The CRT filter (SPEC §9): fine scanlines and a soft vignette over the whole window. Pure CSS
 * (`ig-crt` in globals.css), static, above everything and transparent to the pointer.
 */
export function CrtOverlay({ enabled = true }: { enabled?: boolean }) {
  if (!enabled) return null;
  return <div className="ig-crt" aria-hidden="true" data-testid="crt-overlay" />;
}
