"use client";

// The toasts of version 3 (`state.toasts`: achievement, unlock, incident, boss, and the one-time tips), bottom right,
// three at a time, 4 s each, then `dismissToast`. Clicks go through them (they sit over the side
// panel's buy buttons). Adapted from the version 2 `Toasts` (other
// kinds, a batch dismiss action and the victory / mission hooks).
import { memo, useEffect, useRef } from "react";
import type { FactoryAction, Settings, Toast, ToastKind } from "@/lib/factory";
import { playSfx, type SfxName } from "@/lib/sfx";
import { Icon, type IconName } from "@/components/art";

export const TOAST_MS = 4000;
export const MAX_VISIBLE_TOASTS = 3;

const STYLE: Record<ToastKind, { label: string; icon: IconName; tile: string; text: string; sound: SfxName | null }> = {
  achievement: { label: "Achievement", icon: "trophy", tile: "bg-brass", text: "text-brass", sound: "achievement" },
  unlock: { label: "Unlocked", icon: "star", tile: "bg-good", text: "text-good", sound: null },
  incident: { label: "Incident", icon: "alarm", tile: "bg-info", text: "text-text", sound: null },
  boss: { label: "Boss", icon: "swords", tile: "bg-bad", text: "text-text", sound: null },
  tip: { label: "Tip", icon: "star", tile: "bg-info", text: "text-text", sound: null },
};

export interface FactoryToastsProps {
  toasts: readonly Toast[];
  settings: Settings;
  dispatch: (action: FactoryAction) => void;
}

export const FactoryToasts = memo(function FactoryToasts({ toasts, settings, dispatch }: FactoryToastsProps) {
  const seen = useRef(new Set<number>());
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());
  const settingsRef = useRef(settings);
  useEffect(() => {
    settingsRef.current = settings;
  });

  const visible = [...toasts].sort((a, b) => a.id - b.id).slice(0, MAX_VISIBLE_TOASTS);

  useEffect(() => {
    for (const t of [...toasts].sort((a, b) => a.id - b.id).slice(0, MAX_VISIBLE_TOASTS)) {
      if (!seen.current.has(t.id)) {
        seen.current.add(t.id);
        const sound = STYLE[t.kind]?.sound;
        if (sound) playSfx(sound, settingsRef.current);
      }
      if (!timers.current.has(t.id)) {
        timers.current.set(
          t.id,
          setTimeout(() => {
            timers.current.delete(t.id);
            dispatch({ type: "dismissToast", id: t.id });
          }, TOAST_MS),
        );
      }
    }
  }, [toasts, dispatch]);

  useEffect(() => {
    const map = timers.current;
    return () => {
      for (const id of map.values()) clearTimeout(id);
      map.clear();
    };
  }, []);

  return (
    <div aria-live="polite" className="pointer-events-none fixed right-3 bottom-3 z-40 flex w-[320px] flex-col gap-2">
      {visible.map((t) => {
        const style = STYLE[t.kind] ?? STYLE.unlock;
        return (
          <div key={t.id} data-kind={t.kind} className="ig-panel ig-panel-raised ig-toast-in flex items-center gap-2 p-1.5 pr-3">
            <span aria-hidden="true" className={`ig-tile h-11 w-11 ${style.tile}`}>
              <Icon name={style.icon} scale={2} />
            </span>
            <div className="min-w-0">
              {t.text.toLowerCase().startsWith(style.label.toLowerCase()) ? null : (
                <div className="text-[15px] leading-tight font-semibold tracking-wider text-muted uppercase">{style.label}</div>
              )}
              <div className={`text-[15px] leading-tight font-bold ${style.text}`}>{t.text}</div>
              {t.detail ? <div className="text-[15px] leading-tight text-muted">{t.detail}</div> : null}
            </div>
          </div>
        );
      })}
    </div>
  );
});
