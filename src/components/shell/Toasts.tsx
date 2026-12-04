"use client";

import { memo, useEffect, useRef } from "react";
import { MISSION_TARGET, type GameAction, type Settings, type Toast, type ToastKind } from "@/lib/game";
import { playSfx, type SfxName } from "@/lib/sfx";
import { Icon, PieceSprite, type IconName } from "@/components/art";

/** How long a toast stays on screen. */
export const TOAST_MS = 4000;

/**
 * Sound per toast kind when it appears. Titles, achievements, Promotion and victory are played by
 * the ceremony layer (src/components/scene/), so they stay silent here; a new kind can add one.
 */
const TOAST_SOUNDS: Partial<Record<ToastKind, SfxName>> = {};

/** Label, icon, the icon tile's colour and the text colour of each kind. */
const STYLE: Record<ToastKind, { label: string; icon: IconName; tile: string; text: string }> = {
  title: { label: "Title", icon: "trophy", tile: "bg-brass", text: "text-brass" },
  achievement: { label: "Achievement", icon: "star", tile: "bg-info", text: "text-text" },
  promotion: { label: "Promotion", icon: "crown", tile: "bg-crown", text: "text-crown" },
  victory: { label: "Victory", icon: "trophy", tile: "bg-brass", text: "text-brass" },
  mission: { label: "Mission", icon: "check", tile: "bg-good", text: "text-good" },
};

export interface ToastsProps {
  toasts: Toast[];
  settings: Settings;
  dispatch: (action: GameAction) => void;
  /** Called once when a `victory` toast arrives. */
  onVictory: () => void;
  /** Called once when the mission-complete toast (100,000 checkmates) arrives. */
  onMissionComplete?: () => void;
  /**
   * "corner" (default): bottom right of the window. "stage": bottom right of the centre stage (from
   * `lg`), so toasts leave the side panel's buttons free while the tutorial points at them.
   */
  placement?: "corner" | "stage";
}

/** At most this many toasts are on screen; the rest wait their turn. */
export const MAX_VISIBLE_TOASTS = 3;

/** The mission-complete toast: its ceremony (MISSION COMPLETE) says it all, so it is not shown. */
function isMissionComplete(t: Toast): boolean {
  return t.kind === "mission" && Number(t.refId) >= MISSION_TARGET;
}

/** Toasts that are never shown: victory (opens the victory modal) and mission complete (its ceremony). */
function isHidden(t: Toast): boolean {
  return t.kind === "victory" || isMissionComplete(t);
}

/** Toasts in arrival order, split into the hidden ones and the visible stack. */
function splitToasts(toasts: Toast[]): { hidden: Toast[]; visible: Toast[] } {
  const ordered = [...toasts].sort((a, b) => a.id - b.id);
  return {
    hidden: ordered.filter(isHidden),
    visible: ordered.filter((t) => !isHidden(t)).slice(0, MAX_VISIBLE_TOASTS),
  };
}

/**
 * Stack of `state.toasts`, oldest on top, newest at the bottom. At most three are shown; the rest
 * queue and appear as earlier ones go. Each toast plays its sound (if any) when it appears, stays 4 s and
 * is then dismissed through the reducer. Victory toasts are not shown: they open the victory modal;
 * neither is the mission-complete one (its ceremony plays, and Game may follow with Chess Legend).
 */
export const Toasts = memo(function Toasts({
  toasts,
  settings,
  dispatch,
  onVictory,
  onMissionComplete,
  placement = "corner",
}: ToastsProps) {
  const seen = useRef(new Set<number>());
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());
  const settingsRef = useRef(settings);
  const onVictoryRef = useRef(onVictory);
  const onMissionCompleteRef = useRef(onMissionComplete);

  useEffect(() => {
    settingsRef.current = settings;
    onVictoryRef.current = onVictory;
    onMissionCompleteRef.current = onMissionComplete;
  });

  useEffect(() => {
    const { hidden, visible } = splitToasts(toasts);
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
    for (const t of [...hidden, ...visible]) {
      if (!seen.current.has(t.id)) {
        seen.current.add(t.id);
        const sound = TOAST_SOUNDS[t.kind];
        if (sound) playSfx(sound, settingsRef.current);
        if (t.kind === "victory") onVictoryRef.current();
        else if (isMissionComplete(t)) onMissionCompleteRef.current?.();
      }
      schedule(t, isHidden(t) ? 0 : TOAST_MS);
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
      data-placement={placement}
      className={`pointer-events-none fixed inset-x-3 bottom-3 z-40 flex flex-col gap-3 lg:inset-x-auto lg:bottom-4 ${
        // "stage": the side panel is 460 px wide with 16 px gaps (Game.tsx), so its left edge is 492 px from the right.
        placement === "stage" ? "lg:right-[492px] lg:w-[340px]" : "lg:right-4 lg:w-[360px]"
      }`}
    >
      {visible.map((t) => {
        const style = STYLE[t.kind];
        return (
          <div
            key={t.id}
            data-kind={t.kind}
            className="ig-panel ig-panel-raised ig-toast-in pointer-events-auto flex items-center gap-3 p-2 pr-4"
          >
            <span aria-hidden="true" className={`ig-tile h-14 w-14 ${style.tile}`}>
              {t.kind === "mission" ? (
                <PieceSprite type="k" color="b" scale={2} className="rotate-90" />
              ) : (
                <Icon name={style.icon} scale={3} />
              )}
            </span>
            <div className="min-w-0 py-0.5">
              {/* The kind as a label, unless the text already starts with it ("Achievement: ..."). */}
              {t.text.toLowerCase().startsWith(style.label.toLowerCase()) ? null : (
                <div className="text-[15px] leading-tight font-semibold tracking-wider text-muted uppercase">{style.label}</div>
              )}
              <div className={`text-[17px] leading-tight font-bold ${style.text}`}>{t.text}</div>
              {t.detail ? <div className="text-[15px] leading-tight text-muted">{t.detail}</div> : null}
            </div>
          </div>
        );
      })}
    </div>
  );
});
