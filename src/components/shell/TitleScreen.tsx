"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { formatDuration } from "@/lib/game";
import { site } from "@/lib/site";
import type { PieceType } from "@/lib/chess";
import { Icon, PieceSprite } from "@/components/art";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";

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
  /** Opens the intro over the title screen ("How to play"). */
  onHowToPlay?: () => void;
  /** Erases the save (after the confirm dialog); the title screen stays. */
  onNewGame: () => void;
  /** Null in a browser (no Quit button). */
  onQuit: (() => void) | null;
}

/** The menu buttons share size and width. */
const MENU_BUTTON = "w-[300px]";

/** The parade on the floor: white pieces on the left, black ones on the right, facing each other. */
const PARADE: readonly { type: PieceType; color: "w" | "b" }[] = [
  { type: "r", color: "w" },
  { type: "b", color: "w" },
  { type: "q", color: "w" },
  { type: "k", color: "w" },
  { type: "p", color: "w" },
  { type: "p", color: "b" },
  { type: "k", color: "b" },
  { type: "q", color: "b" },
  { type: "b", color: "b" },
  { type: "r", color: "b" },
];

/** Twinkling stars on the stage: [left %, top %, delay s]. */
const STARS: readonly [number, number, number][] = [
  [8, 12, 0],
  [21, 30, -0.7],
  [33, 8, -1.3],
  [64, 14, -0.4],
  [79, 6, -1.6],
  [90, 26, -1],
  [12, 48, -1.8],
  [86, 50, -0.2],
  [5, 70, -1.1],
  [95, 68, -0.6],
];

function prefersReducedMotion(): boolean {
  try {
    return typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

/** Decoration: twinkling stars over the stage. */
function Stars() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0">
      {STARS.map(([left, top, delay]) => (
        <span
          key={`${left}-${top}`}
          className="ig-twinkle absolute"
          style={{ left: `${left}%`, top: `${top}%`, "--delay": `${delay}s` } as CSSProperties}
        >
          <Icon name="star" scale={2} />
        </span>
      ))}
    </div>
  );
}

/** Decoration: a checker floor with a parade of bobbing pieces and a knight hopping across. */
function Floor() {
  return (
    <div aria-hidden="true" className="pointer-events-none relative h-[150px] shrink-0">
      <div className="ig-floor absolute inset-x-0 bottom-0 h-[96px]" />
      <div className="absolute inset-x-0 bottom-[60px] flex items-end justify-around px-6">
        {PARADE.map((piece, i) => (
          <span key={i} className="flex flex-col items-center">
            <span className="ig-bob" style={{ "--delay": `${-i * 0.16}s` } as CSSProperties}>
              <PieceSprite type={piece.type} color={piece.color} scale={4} flip={piece.color === "b"} />
            </span>
            <span className="-mt-1.5 h-2.5 w-12 rounded-[50%] bg-ink/45" />
          </span>
        ))}
      </div>
      <div className="ig-run absolute bottom-[10px] left-0 z-[1]">
        <span className="ig-hop block">
          <PieceSprite type="n" color="w" scale={4} halo="#0f0a14" />
        </span>
      </div>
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
  onHowToPlay,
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
      className={`ig-stage fixed inset-0 z-45 overflow-hidden transition-opacity duration-[180ms] ease-out ${
        leaving ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
    >
      <Stars />

      <div className="relative flex h-full flex-col">
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center-safe overflow-y-auto px-6 pt-2 pb-2 text-center">
          <div className="flex items-center gap-5">
            <span className="ig-float hidden sm:block" aria-hidden="true">
              <PieceSprite type="n" color="w" scale={5} halo="#0f0a14" />
            </span>
            <h1 className="ig-logo text-[52px] uppercase lg:text-[76px]">{site.name}</h1>
            <span className="ig-float hidden sm:block" aria-hidden="true" style={{ animationDelay: "-1.2s" }}>
              <PieceSprite type="n" color="b" scale={5} halo="#d9c2ff" flip />
            </span>
          </div>
          <p className="ig-text-outline mt-4 text-[20px] font-semibold text-text">
            Learn chess. Teach it. Become Club Champion.
          </p>
          {progress ? (
            <p
              className="ig-inset mt-3 px-3 py-1 text-[17px] text-brass tabular-nums"
              data-testid="title-summary"
            >
              Elo {progress.elo} · {progress.title} · {formatDuration(progress.playedMs)} played
            </p>
          ) : null}

          <div
            ref={menuRef}
            role="group"
            aria-label="Main menu"
            className="mt-4 flex flex-col items-center gap-2"
            onFocus={(e) => {
              const key = e.target instanceof HTMLElement ? e.target.dataset.key : undefined;
              if (key) lastFocused.current = key;
            }}
          >
            <Button data-key="continue" size="lg" variant="primary" className={MENU_BUTTON} onClick={dismiss}>
              {progress ? "Continue" : "Start"}
            </Button>
            {onHowToPlay ? (
              <Button data-key="howto" size="lg" className={MENU_BUTTON} onClick={onHowToPlay}>
                How to play
              </Button>
            ) : null}
            <Button data-key="settings" size="lg" className={MENU_BUTTON} onClick={onSettings}>
              Settings
            </Button>
            <Button data-key="credits" size="lg" className={MENU_BUTTON} onClick={onCredits}>
              Credits
            </Button>
            {progress ? (
              <Button data-key="new" size="lg" variant="wood" className={MENU_BUTTON} onClick={() => setConfirmOpen(true)}>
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

        <Floor />
      </div>

      {version ? <p className="ig-text-outline absolute top-4 left-5 text-[15px] text-muted">v{version}</p> : null}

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
          <p className="text-[17px] text-muted">
            This erases everything: progress, Crowns, achievements and records. Your settings stay. This cannot be
            undone.
          </p>
        </Modal>
      ) : null}
    </section>
  );
}
