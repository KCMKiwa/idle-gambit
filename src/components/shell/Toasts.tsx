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

/** At most this many toasts are on screen; the rest wait their turn. */
export const MAX_VISIBLE_TOASTS = 3;

/** Toasts in arrival order, split into the victory ones (never shown) and the visible stack. */
function splitToasts(toasts: Toast[]): { victories: Toast[]; visible: Toast[] } {
  const ordered = [...toasts].sort((a, b) => a.id - b.id);
  return {
    victories: ordered.filter((t) => t.kind === "victory"),
    visible: ordered.filter((t) => t.kind !== "victory").slice(0, MAX_VISIBLE_TOASTS),
  };
}

/**
 * Stack of `state.toasts`, oldest on top, newest at the bottom. At most three are shown; the rest
 * queue and appear as earlier ones go. Each toast plays its sound when it appears, stays 4 s and
 * is then dismissed through the reducer. Victory toasts are not shown: they open the victory modal.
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
    const { victories, visible } = splitToasts(toasts);
    const schedule = (t: Toast, delay: number) => {
      if (timers.current.has(t.id)) return;
      timers.current.set(
        t.id,
        setTimeout(() => {
          timers.current.delete(t.id);
          dispatch({ type: "dismissToasts", ids: [t.id] });
        }, delay),
      );
    };
    for (const t of [...victories, ...visible]) {
      if (!seen.current.has(t.id)) {
        seen.current.add(t.id);
        const sound = SOUND[t.kind];
        if (sound) playSfx(sound, settingsRef.current);
        if (t.kind === "victory") onVictoryRef.current();
      }
      schedule(t, t.kind === "victory" ? 0 : TOAST_MS);
    }
  }, [toasts, dispatch]);

  useEffect(() => {
    const map = timers.current;
    return () => {
      for (const id of map.values()) clearTimeout(id);
      map.clear();
    };
  }, []);

  const { visible } = splitToasts(toasts);
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-3 bottom-3 z-40 flex flex-col gap-2 lg:inset-x-auto lg:right-4 lg:bottom-4 lg:w-80"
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
