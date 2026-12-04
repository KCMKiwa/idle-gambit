import type { ReactNode } from "react";

type Tone = "brass" | "good" | "muted" | "info";

const TONES: Record<Tone, string> = {
  brass: "border-brass/60 text-brass",
  good: "border-good/50 text-good",
  muted: "border-line text-muted",
  info: "border-info/50 text-info",
};

/** Small status label. */
export function Chip({ tone = "muted", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span
      className={`inline-flex h-5 shrink-0 items-center rounded-full border px-2 text-[11px] font-medium tracking-wide whitespace-nowrap uppercase ${TONES[tone]}`}
    >
      {children}
    </span>
  );
}
