"use client";

import { useEffect, useRef, useState } from "react";
import { formatDuration } from "@/lib/game";
import { site } from "@/lib/site";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { KNIGHT } from "@/components/ui/glyph";

/** Fade-out when the title screen is dismissed (instant with reduced motion). */
export const TITLE_FADE_MS = 180;

/** What the summary line shows when the save has progress. */
export interface TitleProgress {
  elo: number;
  title: string;
  playedMs: number;
}

export interface TitleScreenProps {
  /** Null for a save without progress ("Start", no summary, no "New game"). */
  progress: TitleProgress | null;
  /** App version from the desktop bridge; null in a browser (the line is hidden). */
  version: string | null;
  /** A modal (settings, credits) is open over the title screen: the menu keys pause. */
  covered: boolean;
  /** The in-game reduced-motion setting (the OS preference is checked as well). */
  reducedMotion: boolean;
  /** Called once the fade-out has finished. */
  onContinue: () => void;
  onSettings: () => void;
  onCredits: () => void;
  /** Erases the save (after the confirm dialog); the title screen stays. */
  onNewGame: () => void;
  /** Null in a browser (no Quit button). */
  onQuit: (() => void) | null;
}

/** The menu buttons share size and width. */
const MENU_BUTTON = "w-[280px]";

const SQUARES = Array.from({ length: 64 }, (_, i) => i);

function prefersReducedMotion(): boolean {
  try {
    return typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

/** Purely decorative: a low-contrast board with a large brass knight, filling the right half. */
function Backdrop() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 hidden w-1/2 overflow-hidden lg:block">
      <div className="absolute top-1/2 left-1/2 grid size-[max(50vw,100dvh)] -translate-x-1/2 -translate-y-1/2 grid-cols-8 grid-rows-8">
        {SQUARES.map((i) => (
          <div key={i} className={((i >> 3) + (i & 7)) % 2 === 0 ? "bg-raised" : "bg-panel"} />
        ))}
      </div>
      <span className="absolute inset-0 flex items-center justify-center translate-y-[0.15em] font-chess text-[min(30vw,60dvh)] leading-none text-brass opacity-30 select-none">
        {KNIGHT}
      </span>
    </div>
  );
}

/**
 * Full-window title screen, shown once per launch after the save has loaded (and again via
 * "Back to title"). The game keeps ticking underneath. Up/Down move through the menu, Enter
 * activates; the primary button has focus on mount and again whenever a modal over it closes.
 */
export function TitleScreen({
  progress,
  version,
  covered,
  reducedMotion,
  onContinue,
  onSettings,
  onCredits,
  onNewGame,
  onQuit,
}: TitleScreenProps) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const lastFocused = useRef("continue");
  const fadeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const blocked = covered || confirmOpen || leaving;

  useEffect(
    () => () => {
      if (fadeTimer.current !== null) clearTimeout(fadeTimer.current);
    },
    [],
  );

  // Focus (on mount and when a modal over the menu closes) and the arrow keys.
  useEffect(() => {
    const menu = menuRef.current;
    if (blocked || !menu) return;
    const buttons = () => Array.from(menu.querySelectorAll<HTMLButtonElement>("button[data-key]"));
    const list = buttons();
    (list.find((b) => b.dataset.key === lastFocused.current) ?? list[0])?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      const items = buttons();
      if (items.length === 0) return;
      e.preventDefault();
      const down = e.key === "ArrowDown";
      const i = items.findIndex((b) => b === document.activeElement);
      const next = i < 0 ? (down ? 0 : items.length - 1) : (i + (down ? 1 : -1) + items.length) % items.length;
      items[next].focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [blocked]);

  const dismiss = () => {
    if (leaving) return;
    if (reducedMotion || prefersReducedMotion()) {
      onContinue();
      return;
    }
    setLeaving(true);
    fadeTimer.current = setTimeout(onContinue, TITLE_FADE_MS);
  };

  return (
    <section
      aria-label="Title screen"
      inert={leaving}
      className={`fixed inset-0 z-45 overflow-hidden bg-bg transition-opacity duration-[180ms] ease-out ${
        leaving ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
    >
      <Backdrop />

      <div className="relative flex h-full flex-col justify-center overflow-y-auto px-6 py-16 lg:px-0">
        <div className="mx-auto w-full max-w-[420px] lg:mx-0 lg:ml-24 lg:w-[420px] lg:max-w-none">
          <h1 className="font-serif text-5xl leading-none text-text lg:text-[64px]">{site.name}</h1>
          <p className="mt-4 text-lg text-muted">Learn chess. Teach it. Become World Champion.</p>
          {progress ? (
            <p className="mt-3 text-sm text-muted tabular-nums" data-testid="title-summary">
              Elo {progress.elo} · {progress.title} · {formatDuration(progress.playedMs)} played
            </p>
          ) : null}

          <div
            ref={menuRef}
            role="group"
            aria-label="Main menu"
            className="mt-10 flex flex-col gap-3"
            onFocus={(e) => {
              const key = e.target instanceof HTMLElement ? e.target.dataset.key : undefined;
              if (key) lastFocused.current = key;
            }}
          >
            <Button data-key="continue" size="lg" variant="primary" className={MENU_BUTTON} onClick={dismiss}>
              {progress ? "Continue" : "Start"}
            </Button>
            <Button data-key="settings" size="lg" className={MENU_BUTTON} onClick={onSettings}>
              Settings
            </Button>
            <Button data-key="credits" size="lg" className={MENU_BUTTON} onClick={onCredits}>
              Credits
            </Button>
            {progress ? (
              <Button
                data-key="new"
                size="lg"
                variant="ghost"
                className={MENU_BUTTON}
                onClick={() => setConfirmOpen(true)}
              >
                New game
              </Button>
            ) : null}
            {onQuit ? (
              <Button data-key="quit" size="lg" className={MENU_BUTTON} onClick={onQuit}>
                Quit
              </Button>
            ) : null}
          </div>
        </div>
      </div>

      {version ? <p className="absolute bottom-6 left-6 text-xs text-muted lg:left-24">v{version}</p> : null}

      {confirmOpen ? (
        <Modal
          title="Start a new game?"
          size="sm"
          onClose={() => setConfirmOpen(false)}
          footer={
            <>
              <Button variant="ghost" onClick={() => setConfirmOpen(false)}>
                Cancel
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  setConfirmOpen(false);
                  onNewGame();
                }}
              >
                Erase and start over
              </Button>
            </>
          }
        >
          <p className="text-sm text-muted">
            This erases everything: progress, Crowns, achievements and records. Your settings stay. This cannot be
            undone.
          </p>
        </Modal>
      ) : null}
    </section>
  );
}
