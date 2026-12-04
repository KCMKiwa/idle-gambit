"use client";

// The three-part switch above the centre stage (SPEC §12.7): LESSONS · MASTER CLASS · PLAY, keys
// F1 / F2 / F3. A locked mode shows a lock; clicking it shows one line saying what opens it, under
// the switch for a few seconds.
import { memo, useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "@/components/art";
import { Button } from "@/components/ui/Button";

export type StageMode = "lessons" | "masterClass" | "play";

export const STAGE_MODES = [
  { id: "lessons", label: "Lessons", key: "F1" },
  { id: "masterClass", label: "Master Class", key: "F2" },
  { id: "play", label: "Play", key: "F3" },
] as const satisfies readonly { id: StageMode; label: string; key: string }[];

/** How long the lock line stays under the switch. */
export const LOCK_LINE_MS = 4000;

export interface ModeSwitchProps {
  mode: StageMode;
  onChange: (mode: StageMode) => void;
  /** What opens each mode, null when it is open (Lessons is always open). */
  locks: Partial<Record<StageMode, string | null>>;
  /** Brass dots (`tabAlerts`: masterClass, play). */
  alerts: Partial<Record<StageMode, boolean>>;
  /** F1–F3 work (the game is loaded and no overlay is open). */
  keysEnabled: boolean;
}

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}

export const ModeSwitch = memo(function ModeSwitch({ mode, onChange, locks, alerts, keysEnabled }: ModeSwitchProps) {
  const [lockLine, setLockLine] = useState<{ mode: StageMode; text: string } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current !== null) clearTimeout(timer.current);
    },
    [],
  );

  const pick = useCallback(
    (next: StageMode) => {
      const lock = locks[next] ?? null;
      if (timer.current !== null) clearTimeout(timer.current);
      timer.current = null;
      if (lock) {
        setLockLine({ mode: next, text: lock });
        timer.current = setTimeout(() => {
          timer.current = null;
          setLockLine(null);
        }, LOCK_LINE_MS);
        return;
      }
      setLockLine(null);
      onChange(next);
    },
    [locks, onChange],
  );

  const pickRef = useRef(pick);
  useEffect(() => {
    pickRef.current = pick;
  }, [pick]);

  useEffect(() => {
    if (!keysEnabled) return;
    const onKey = (e: KeyboardEvent) => {
      const index = ["F1", "F2", "F3"].indexOf(e.key);
      if (index < 0 || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      if (isTyping(e.target) || document.querySelector('[aria-modal="true"]')) return;
      e.preventDefault();
      pickRef.current(STAGE_MODES[index].id);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [keysEnabled]);

  return (
    <div className="relative shrink-0">
      <div role="group" aria-label="Centre stage" className="ig-inset flex gap-1.5 p-1.5">
        {STAGE_MODES.map((m) => {
          const lock = locks[m.id] ?? null;
          const active = m.id === mode;
          const alert = !lock && alerts[m.id] === true;
          return (
            <Button
              key={m.id}
              size="sm"
              variant={active ? "primary" : "secondary"}
              aria-pressed={active}
              title={lock ? `${m.label}: ${lock}` : `${m.label} (${m.key})`}
              className={`relative flex-1 uppercase ${lock ? "opacity-70" : ""}`}
              onClick={() => pick(m.id)}
            >
              {lock ? <Icon name="lock" scale={2} /> : null}
              {m.label}
              {lock ? <span className="sr-only"> (locked)</span> : null}
              {alert ? (
                <>
                  <span className="sr-only"> (something to do)</span>
                  <span aria-hidden="true" className="ig-pip" />
                </>
              ) : null}
            </Button>
          );
        })}
      </div>
      {lockLine ? (
        <p
          role="status"
          data-testid="mode-lock-line"
          className="ig-inset absolute inset-x-0 top-full z-20 mt-1 flex items-center gap-2 bg-panel! px-3 py-1.5 text-[15px] text-text"
        >
          <Icon name="lock" scale={2} className="shrink-0" />
          <span className="min-w-0">
            <span className="font-bold text-brass">{STAGE_MODES.find((m) => m.id === lockLine.mode)?.label}:</span>{" "}
            {lockLine.text}
          </span>
        </p>
      ) : null}
    </div>
  );
});
