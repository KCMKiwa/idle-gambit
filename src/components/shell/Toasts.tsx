"use client";

import { memo, useEffect, useRef } from "react";
import type { GameAction, Settings, Toast, ToastKind } from "@/lib/game";
import { playSfx, type SfxName } from "@/lib/sfx";
import { QUEEN, glyph } from "@/components/ui/glyph";

/** How long a toast stays on screen. */
export const TOAST_MS = 4000;

const SOUND: Partial<Record<ToastKind, SfxName>> = {
  title: "title",
  achievement: "achievement",
  promotion: "promote",
  victory: "title",
};

const STYLE: Record<ToastKind, { label: string; icon: string; className: string }> = {
  title: { label: "Title", icon: glyph("♚"), className: "border-brass bg-raised" },
  achievement: { label: "Achievement", icon: glyph("♝"), className: "border-line bg-raised" },
  promotion: { label: "Promotion", icon: QUEEN, className: "border-brass bg-raised" },
  victory: { label: "Victory", icon: glyph("♚"), className: "border-brass bg-raised" },
};

export interface ToastsProps {
  toasts: Toast[];
  settings: Settings;
  dispatch: (action: GameAction) => void;
  /** Called once when a `victory` toast arrives. */
  onVictory: () => void;
}

/**
 * Bottom-right stack of `state.toasts`. Each toast plays its sound once, stays for 4 s and is then
 * dismissed through the reducer. Victory toasts are not shown: they open the victory modal.
 */
export const Toasts = memo(function Toasts({ toasts, settings, dispatch, onVictory }: ToastsProps) {
  const seen = useRef(new Set<number>());
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());
  const settingsRef = useRef(settings);
  const onVictoryRef = useRef(onVictory);

  useEffect(() => {
    settingsRef.current = settings;
    onVictoryRef.current = onVictory;
  });

  useEffect(() => {
    for (const t of toasts) {
      if (!seen.current.has(t.id)) {
        seen.current.add(t.id);
        const sound = SOUND[t.kind];
        if (sound) playSfx(sound, settingsRef.current);
        if (t.kind === "victory") onVictoryRef.current();
      }
      if (!timers.current.has(t.id)) {
        const delay = t.kind === "victory" ? 0 : TOAST_MS;
        timers.current.set(
          t.id,
          setTimeout(() => {
            timers.current.delete(t.id);
            dispatch({ type: "dismissToasts", ids: [t.id] });
          }, delay),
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

  const visible = toasts.filter((t) => t.kind !== "victory");
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed right-4 bottom-4 z-40 flex w-[min(20rem,calc(100vw-2rem))] flex-col gap-2"
    >
      {visible.map((t) => {
        const style = STYLE[t.kind];
        return (
          <div
            key={t.id}
            data-kind={t.kind}
            className={`pointer-events-auto flex transition-[opacity,translate] duration-150 ease-out starting:translate-y-1 starting:opacity-0 items-start gap-3 rounded-[10px] border px-4 py-3 ${style.className}`}
          >
            <span aria-hidden="true" className="font-serif text-2xl leading-none text-brass">
              {style.icon}
            </span>
            <div className="min-w-0">
              <div className="text-[11px] font-medium tracking-wider text-muted uppercase">{style.label}</div>
              <div className={`text-sm font-semibold ${t.kind === "achievement" ? "text-text" : "text-brass"}`}>{t.text}</div>
              {t.detail ? <div className="text-xs text-muted">{t.detail}</div> : null}
            </div>
          </div>
        );
      })}
    </div>
  );
});
