"use client";

// The message strip under the board (SPEC §16.2): 56 px, the one place for words. It shows one
// message at a time, toast before tutorial before hint:
// - a toast (`toastView`: achievement, unlock, incident, boss, the one-time tips), 4 s each with its
//   sound, then `dismissToast` and the next one;
// - the tutorial's step (`tutorialView`: hit a piece, mate the king, buy the first level) with the
//   coach's head, "1 / 3" and Skip (the ring on the target is `coach/FactoryCoach`);
// - the hint of the moment ("Space parries a CHECK!", "New: the Opening Tree. Press T.").
// Each fits two lines of 20 px; nothing is cut. Clicks go through everything but the Skip button.
import { memo, useEffect, useRef } from "react";
import type { FactoryAction, Settings, Toast, ToastKind, TutorialView } from "@/lib/factory";
import { playSfx, type SfxName } from "@/lib/sfx";
import { Character, Icon, type IconName } from "@/components/art";

export const TOAST_MS = 4000;

/** Toast kinds: label, icon and the tone of the tile (a colour means one thing, SPEC §16.3). */
export const TOAST_STYLE: Readonly<Record<ToastKind, { label: string; icon: IconName; tone: string; sound: SfxName | null }>> = {
  achievement: { label: "Achievement", icon: "trophy", tone: "purple", sound: "achievement" },
  unlock: { label: "Unlocked", icon: "star", tone: "green", sound: null },
  incident: { label: "Incident", icon: "alarm", tone: "gold", sound: null },
  boss: { label: "Boss", icon: "swords", tone: "red", sound: null },
  tip: { label: "Tip", icon: "star", tone: "plain", sound: null },
};

export type StripMessage =
  | { kind: "toast"; toast: Toast }
  | { kind: "tutorial"; view: TutorialView }
  | { kind: "hint"; text: string }
  | null;

/** The one message to show: the toast, else the tutorial's step, else the hint. */
export function stripMessage(toast: Toast | null, tutorial: TutorialView | null, hint: string | null): StripMessage {
  if (toast) return { kind: "toast", toast };
  if (tutorial && tutorial.active) return { kind: "tutorial", view: tutorial };
  if (hint) return { kind: "hint", text: hint };
  return null;
}

/** Plays a toast's sound once and dismisses it after `TOAST_MS`. */
function useToastLifecycle(toast: Toast | null, settings: Settings, dispatch: (action: FactoryAction) => void) {
  const settingsRef = useRef(settings);
  useEffect(() => {
    settingsRef.current = settings;
  });
  const sounded = useRef(new Set<number>());
  const id = toast?.id ?? null;
  const kind = toast?.kind ?? null;
  useEffect(() => {
    if (id === null || kind === null) return;
    if (!sounded.current.has(id)) {
      sounded.current.add(id);
      const sound = TOAST_STYLE[kind]?.sound;
      if (sound) playSfx(sound, settingsRef.current);
    }
    const timer = setTimeout(() => dispatch({ type: "dismissToast", id }), TOAST_MS);
    return () => clearTimeout(timer);
  }, [id, kind, dispatch]);
}

function ToastMessage({ toast }: { toast: Toast }) {
  const style = TOAST_STYLE[toast.kind] ?? TOAST_STYLE.unlock;
  const labelled = toast.text.toLowerCase().startsWith(style.label.toLowerCase());
  return (
    <div key={toast.id} className="ig-st-msg ig-st-msg-in" data-kind={toast.kind} data-testid="toast">
      <span className="ig-st-msg-tile" data-tone={style.tone} aria-hidden="true">
        <Icon name={style.icon} scale={2} />
      </span>
      <p className="ig-st-msg-text">
        {labelled ? null : <span className="ig-st-msg-label">{style.label} </span>}
        <span>{toast.text}</span>
        {toast.detail ? <span className="text-muted"> · {toast.detail}</span> : null}
      </p>
    </div>
  );
}

function TutorialMessage({ view, onSkip }: { view: TutorialView; onSkip: () => void }) {
  return (
    <div className="ig-st-msg ig-st-msg-in" aria-label="Tutorial" data-testid="factory-coach" data-step={view.step}>
      <span className="ig-st-msg-head" aria-hidden="true">
        <Character character="coach" mood="happy" scale={1} />
      </span>
      <p className="ig-st-msg-text" data-testid="factory-coach-text">
        {view.text}
      </p>
      {view.total > 1 ? (
        <span className="ig-st-msg-count" data-testid="factory-coach-count">
          {view.index} / {view.total}
        </span>
      ) : null}
      <button type="button" className="ig-btn ig-btn-sm ig-st-msg-skip" onClick={onSkip}>
        Skip
      </button>
    </div>
  );
}

export interface MessageStripProps {
  /** The toast to show now (`toastView(state)`), or null. */
  toast: Toast | null;
  /** The tutorial's step while it runs and nothing covers the stage, else null. */
  tutorial: TutorialView | null;
  onSkipTutorial: () => void;
  /** The hint of the moment, or null. */
  hint: string | null;
  settings: Settings;
  dispatch: (action: FactoryAction) => void;
}

export const MessageStrip = memo(function MessageStrip({ toast, tutorial, onSkipTutorial, hint, settings, dispatch }: MessageStripProps) {
  useToastLifecycle(toast, settings, dispatch);
  const message = stripMessage(toast, tutorial, hint);
  return (
    <div className="ig-st-strip" aria-live="polite" data-testid="message-strip" data-message={message?.kind}>
      {message?.kind === "toast" ? (
        <ToastMessage toast={message.toast} />
      ) : message?.kind === "tutorial" ? (
        <TutorialMessage key={message.view.step} view={message.view} onSkip={onSkipTutorial} />
      ) : message?.kind === "hint" ? (
        <div key={message.text} className="ig-st-msg ig-st-msg-in" data-testid="board-hint">
          <p className="ig-st-msg-text ig-st-msg-hint">{message.text}</p>
        </div>
      ) : null}
    </div>
  );
});
