"use client";

// The toasts (`toastView`: achievement, unlock, incident, boss, and the one-time tips), bottom
// right of the stage over the coach boards (never over the board), one at a time (SPEC §15.9), 4 s each, then `dismissToast` and the next one. Clicks go
// through it. Adapted from the version 2 `Toasts` (other kinds, a batch dismiss action and the
// victory / mission hooks).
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
    <div aria-live="polite" className="pointer-events-none absolute right-3 bottom-3 z-40 flex w-[320px] flex-col gap-2">
      {toast && style ? (
        <div key={toast.id} data-kind={toast.kind} className="ig-panel ig-panel-raised ig-toast-in flex items-center gap-2 p-1.5 pr-3">
          <span aria-hidden="true" className={`ig-tile h-11 w-11 ${style.tile}`}>
            <Icon name={style.icon} scale={2} />
          </span>
          <div className="min-w-0">
            {toast.text.toLowerCase().startsWith(style.label.toLowerCase()) ? null : (
              <div className="text-[18px] leading-tight tracking-wider text-muted uppercase">{style.label}</div>
            )}
            <div className={`text-[18px] leading-tight ${style.text}`}>{toast.text}</div>
            {toast.detail ? <div className="text-[18px] leading-tight text-muted">{toast.detail}</div> : null}
          </div>
        </div>
      ) : null}
    </div>
  );
});
