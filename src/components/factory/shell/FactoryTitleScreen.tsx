"use client";

// The title screen of version 4: New game / Continue, Settings, Credits, Quit; the stars and the
// parade of pieces of the version 2 `TitleScreen` (copied: its summary line, tagline and "How to
// play" belong to version 2). When `loadGame` found an older save (version 1, 2 or 3) it says
// once that the old save is kept as a backup (`OLD_SAVE_NOTICE`, SPEC §15.10). Behind it the
// Stage's felt in the title's own tones (`TITLE_COLORS`: crimson and indigo, gold accent).
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { OLD_SAVE_NOTICE, TITLE_COLORS, feltVars } from "@/lib/factory";
import { site } from "@/lib/site";
import type { PieceType } from "@/lib/chess";
import { Icon, PieceSprite } from "@/components/art";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { StageFelt } from "../art";

export const TITLE_FADE_MS = 180;

export interface FactoryTitleProgress {
  mates: string;
  leagueName: string;
  played: string;
}

export interface FactoryTitleScreenProps {
  /** Null for a game without progress ("New game" starts it, no summary). */
  progress: FactoryTitleProgress | null;
  /** An older save (version 1, 2 or 3) was found and kept as a backup (`keptOldSave`). */
  legacy: boolean;
  version: string | null;
  /** A modal (settings, credits) is open over the title screen. */
  covered: boolean;
  reducedMotion: boolean;
  /** Called once the fade-out has finished. */
  onContinue: () => void;
  /** Erases the game and starts a new one (after the confirm dialog when there is progress). */
  onNewGame: () => void;
  onSettings: () => void;
  onCredits: () => void;
  onQuit: (() => void) | null;
}

const MENU_BUTTON = "w-[300px]";

const PARADE: readonly { type: PieceType; color: "w" | "b" }[] = [
  { type: "p", color: "w" },
  { type: "n", color: "w" },
  { type: "b", color: "w" },
  { type: "r", color: "w" },
  { type: "q", color: "w" },
  { type: "k", color: "b" },
  { type: "p", color: "b" },
  { type: "p", color: "b" },
];

const STARS: readonly [number, number, number][] = [
  [8, 12, 0],
  [21, 30, -0.7],
  [33, 8, -1.3],
  [64, 14, -0.4],
  [79, 6, -1.6],
  [90, 26, -1],
  [12, 48, -1.8],
  [86, 50, -0.2],
];

function prefersReducedMotion(): boolean {
  try {
    return typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

export function FactoryTitleScreen({
  progress,
  legacy,
  version,
  covered,
  reducedMotion,
  onContinue,
  onNewGame,
  onSettings,
  onCredits,
  onQuit,
}: FactoryTitleScreenProps) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const fadeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const blocked = covered || confirmOpen || leaving;

  useEffect(
    () => () => {
      if (fadeTimer.current !== null) clearTimeout(fadeTimer.current);
    },
    [],
  );

  useEffect(() => {
    const menu = menuRef.current;
    if (blocked || !menu) return;
    const buttons = () => Array.from(menu.querySelectorAll<HTMLButtonElement>("button[data-key]"));
    buttons()[0]?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      const items = buttons();
      if (items.length === 0) return;
      e.preventDefault();
      const down = e.key === "ArrowDown";
      const i = items.findIndex((b) => b === document.activeElement);
      const next = i < 0 ? 0 : (i + (down ? 1 : -1) + items.length) % items.length;
      items[next].focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [blocked]);

  const leave = (then: () => void) => {
    if (leaving) return;
    if (reducedMotion || prefersReducedMotion()) {
      then();
      return;
    }
    setLeaving(true);
    fadeTimer.current = setTimeout(then, TITLE_FADE_MS);
  };

  return (
    <section
      aria-label="Title screen"
      inert={leaving}
      className={`ig-stage fixed inset-0 z-45 overflow-hidden transition-opacity duration-[180ms] ease-out ${
        leaving ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
      style={feltVars(TITLE_COLORS) as CSSProperties}
      data-testid="title-screen"
    >
      <StageFelt />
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

      <div className="relative flex h-full flex-col">
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center-safe px-6 pt-2 pb-2 text-center">
          <div className="flex items-center gap-5">
            <span className="ig-float" aria-hidden="true">
              <PieceSprite type="n" color="w" scale={5} halo="#0f0a14" />
            </span>
            <h1 className="ig-logo text-[76px] uppercase">{site.name}</h1>
            <span className="ig-float" aria-hidden="true" style={{ animationDelay: "-1.2s" }}>
              <PieceSprite type="k" color="b" scale={5} halo="#d9c2ff" />
            </span>
          </div>
          <p className="ig-text-outline mt-3 text-[20px] text-text">{site.tagline}</p>
          {progress ? (
            <p className="ig-inset mt-3 px-3 py-1 text-[20px] text-text" data-testid="title-summary">
              {progress.mates} {progress.mates === "1" ? "checkmate" : "checkmates"} · {progress.leagueName} · {progress.played} played
            </p>
          ) : null}
          {legacy ? (
            <p className="ig-inset mt-3 max-w-[560px] px-3 py-1.5 text-[20px] leading-snug text-text" data-testid="title-legacy">
              {OLD_SAVE_NOTICE}
            </p>
          ) : null}

          <div ref={menuRef} role="group" aria-label="Main menu" className="mt-4 flex flex-col items-center gap-2">
            {progress ? (
              <Button data-key="continue" size="lg" variant="light" className={MENU_BUTTON} onClick={() => leave(onContinue)}>
                Continue
              </Button>
            ) : null}
            <Button
              data-key="new"
              size="lg"
              variant={progress ? "secondary" : "light"}
              className={MENU_BUTTON}
              onClick={() => (progress ? setConfirmOpen(true) : leave(onContinue))}
            >
              New game
            </Button>
            <Button data-key="settings" size="lg" className={MENU_BUTTON} onClick={onSettings}>
              Settings
            </Button>
            <Button data-key="credits" size="lg" className={MENU_BUTTON} onClick={onCredits}>
              Credits
            </Button>
            {onQuit ? (
              <Button data-key="quit" size="lg" className={MENU_BUTTON} onClick={onQuit}>
                Quit
              </Button>
            ) : null}
          </div>
        </div>

        <div aria-hidden="true" className="pointer-events-none relative h-[130px] shrink-0">
          <div className="ig-floor absolute inset-x-0 bottom-0 h-[84px]" />
          <div className="absolute inset-x-0 bottom-[52px] flex items-end justify-around px-16">
            {PARADE.map((piece, i) => (
              <span key={i} className="flex flex-col items-center">
                <span className="ig-bob" style={{ "--delay": `${-i * 0.16}s` } as CSSProperties}>
                  <PieceSprite type={piece.type} color={piece.color} scale={4} flip={piece.color === "b"} />
                </span>
                <span className="-mt-1.5 h-2.5 w-12 rounded-[50%] bg-ink/45" />
              </span>
            ))}
          </div>
        </div>
      </div>

      {version ? <p className="ig-text-outline absolute top-4 left-5 text-[18px] text-muted">v{version}</p> : null}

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
                  leave(onContinue);
                }}
              >
                Erase and start over
              </Button>
            </>
          }
        >
          <p className="text-[20px] text-muted">
            This erases your game: gold, checkmates, the tree, achievements and records. Your settings stay. This cannot
            be undone.
          </p>
        </Modal>
      ) : null}
    </section>
  );
}
