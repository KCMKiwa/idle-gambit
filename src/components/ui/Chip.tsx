import type { CSSProperties, ReactNode } from "react";

type Tone = "brass" | "good" | "muted" | "info" | "bad" | "crown";

/** Face and text colour per tone. */
const TONES: Record<Tone, CSSProperties> = {
  brass: { "--chip-face": "var(--brass)", "--chip-text": "var(--on-brass)" } as CSSProperties,
  good: { "--chip-face": "var(--good)", "--chip-text": "#0b2a10" } as CSSProperties,
  muted: {},
  info: { "--chip-face": "var(--info)", "--chip-text": "#06213a" } as CSSProperties,
  bad: { "--chip-face": "var(--bad)", "--chip-text": "#2c0709" } as CSSProperties,
  crown: { "--chip-face": "var(--crown)", "--chip-text": "#1c0a36" } as CSSProperties,
};

/** Small chunky status label (`ig-chip`), optionally with a leading icon. */
export function Chip({ tone = "muted", icon, children }: { tone?: Tone; icon?: ReactNode; children: ReactNode }) {
  return (
    <span className="ig-chip" data-tone={tone} style={TONES[tone]}>
      {icon}
      {children}
    </span>
  );
}
