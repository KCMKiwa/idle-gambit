/**
 * The CRT filter (SPEC §9, §15.9): fine scanlines and a soft vignette on the stage background, under
 * every panel and line of text. Pure CSS (`ig-crt` in globals.css), static, transparent to the pointer.
 */
export function CrtOverlay({ enabled = true }: { enabled?: boolean }) {
  if (!enabled) return null;
  return <div className="ig-crt" aria-hidden="true" data-testid="crt-overlay" />;
}
