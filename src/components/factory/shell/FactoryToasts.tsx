"use client";

// The toasts (`toastView`: achievement, unlock, incident, boss, and the one-time tips), one at a
// time (SPEC §15.9), 4 s each, then `dismissToast` and the next one. They drop in over the right
// half of the top bar (the "/ 1,000,000" bar and the league line; the gold and the checkmate
// digits stay visible) and end above the boss card and the board, so they never cover the board,
// the boss card or its clock, Up next or the coach boards (`ig-bs-toasts`). The label, the text and
// the detail run as one paragraph of at most two lines. Clicks go through it.
import { memo, useEffect, useRef } from "react";
import type { FactoryAction, Settings, Toast, ToastKind } from "@/lib/factory";
import { playSfx, type SfxName } from "@/lib/sfx";
import { Icon, type IconName } from "@/components/art";

export const TOAST_MS = 4000;

const STYLE: Record<ToastKind, { label: string; icon: IconName; tile: string; text: string; sound: SfxName | null }> = {
  achievement: { label: "Achievement", icon: "trophy", tile: "bg-brass", text: "text-brass", sound: "achievement" },
  unlock: { label: "Unlocked", icon: "star", tile: "bg-good", text: "text-good", sound: null },
  incident: { label: "Incident", icon: "alarm", tile: "bg-info", text: "text-text", sound: null },
  boss: { label: "Boss", icon: "swords", tile: "bg-bad", text: "text-text", sound: null },
  tip: { label: "Tip", icon: "star", tile: "bg-info", text: "text-text", sound: null },
};

export interface FactoryToastsProps {
  /** The toast to show now (`toastView(state)`), or null. */
  toast: Toast | null;
  settings: Settings;
  dispatch: (action: FactoryAction) => void;
}

export const FactoryToasts = memo(function FactoryToasts({ toast, settings, dispatch }: FactoryToastsProps) {
  const settingsRef = useRef(settings);
  useEffect(() => {
    settingsRef.current = settings;
  });
  const sounded = useRef(new Set<number>());

  // Each toast: its sound once, then dismissed after TOAST_MS (the next one follows).
  const id = toast?.id ?? null;
  const kind = toast?.kind ?? null;
  useEffect(() => {
    if (id === null || kind === null) return;
    if (!sounded.current.has(id)) {
      sounded.current.add(id);
      const sound = STYLE[kind]?.sound;
      if (sound) playSfx(sound, settingsRef.current);
    }
    const timer = setTimeout(() => dispatch({ type: "dismissToast", id }), TOAST_MS);
    return () => clearTimeout(timer);
  }, [id, kind, dispatch]);

  const style = toast ? (STYLE[toast.kind] ?? STYLE.unlock) : null;
  return (
    <div aria-live="polite" className="ig-bs-toasts" data-testid="toasts">
      {toast && style ? (
        <div key={toast.id} data-kind={toast.kind} className="ig-panel ig-panel-raised ig-toast-in ig-bs-toast" data-testid="toast">
          <span aria-hidden="true" className={`ig-tile h-10 w-10 shrink-0 ${style.tile}`}>
            <Icon name={style.icon} scale={2} />
          </span>
          <p className="ig-bs-toast-text">
            {toast.text.toLowerCase().startsWith(style.label.toLowerCase()) ? null : <span className="ig-bs-toast-label">{style.label} </span>}
            <span className={style.text}>{toast.text}</span>
            {toast.detail ? <span className="text-muted"> · {toast.detail}</span> : null}
          </p>
        </div>
      ) : null}
    </div>
  );
});
