"use client";

// The ceremony layer (SPEC §9a): watches the toast queue for titles, achievements, Promotion and
// the Club Champion and plays one short celebration at a time. New toasts are detected while
// rendering (the documented "adjust state when a prop changes" pattern), never in an effect;
// sounds, particles and the end-of-ceremony timer run in an effect keyed by the ceremony.
import { memo, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type { Settings, Toast } from "@/lib/game";
import { playSfx, type SfxName } from "@/lib/sfx";
import { prefersReducedMotion, useFx, type FxApi } from "@/components/fx";
import { CeremonyAchievement } from "./CeremonyAchievement";
import { CeremonyMission } from "./CeremonyMission";
import { CeremonyMissionComplete } from "./CeremonyMissionComplete";
import { CeremonyPromotion } from "./CeremonyPromotion";
import { CeremonyTitle } from "./CeremonyTitle";
import { ceremoniesFromToasts, ceremonyMs, enqueue, isBlocking, type CeremonyItem } from "./ceremonies";

export interface CeremonyLayerProps {
  /** `state.toasts` */
  toasts: Toast[];
  /** `state.nextToastId`: tells new toasts apart (it only grows, except after a reset or load). */
  nextToastId: number;
  settings: Settings;
  /** False on the title screen: nothing plays and the queue is dropped. */
  enabled: boolean;
  /**
   * True while something else celebrates (the result screen of a rival match): new ceremonies are
   * queued but nothing plays until it turns false again.
   */
  hold?: boolean;
  /**
   * Shown only while no ceremony plays or waits (held ones included), e.g. the victory modal, so
   * it follows the Club Champion ceremony instead of opening under it.
   */
  whenIdle?: ReactNode;
  /** The Club Champion is beaten (the MISSION COMPLETE caption names him while he is not). */
  championBeaten?: boolean;
}

interface Seen {
  next: number;
  /** Batches seen so far: keeps ceremony keys unique when toast ids restart after a reset. */
  batch: number;
}

const CONFETTI = ["#ffc94a", "#5fd36a", "#5db7ff", "#ff5d5d", "#b06cff", "#fff4dc"];
const SPARKLE = ["#ffc94a", "#ffdb7a", "#fff4dc"];

/** Sounds and particles of one ceremony; returns a cleanup for its timers. */
function celebrate(item: CeremonyItem, fx: FxApi, settings: Settings): () => void {
  const timers: ReturnType<typeof setTimeout>[] = [];
  const later = (ms: number, fn: () => void) => timers.push(setTimeout(fn, ms));
  const sound = (name: SfxName) => playSfx(name, settings);
  const w = typeof window !== "undefined" ? window.innerWidth : 1280;
  const h = typeof window !== "undefined" ? window.innerHeight : 720;
  switch (item.kind) {
    case "title":
      sound("ceremony");
      later(350, () => {
        fx.burst({ x: w * 0.3, y: h * 0.38 }, "confetti", { colors: CONFETTI });
        fx.burst({ x: w * 0.7, y: h * 0.38 }, "confetti", { colors: CONFETTI });
      });
      break;
    case "champion":
      sound("ceremony");
      fx.flash("#ffdb7a");
      fx.shake(2);
      later(300, () => fx.burst({ x: w * 0.5, y: h * 0.3 }, "crownRain"));
      later(400, () => {
        fx.burst({ x: w * 0.2, y: h * 0.4 }, "confetti", { colors: CONFETTI });
        fx.burst({ x: w * 0.8, y: h * 0.4 }, "confetti", { colors: CONFETTI });
      });
      later(1300, () => {
        sound("title");
        fx.burst({ x: w * 0.5, y: h * 0.25 }, "confetti", { colors: CONFETTI, count: 90 });
      });
      later(2200, () => {
        fx.burst({ x: w * 0.35, y: h * 0.5 }, "confetti", { colors: CONFETTI });
        fx.burst({ x: w * 0.65, y: h * 0.5 }, "confetti", { colors: CONFETTI });
      });
      break;
    case "promotion":
      later(1350, () => {
        sound("promote");
        fx.flash("#ffffff");
        fx.burst({ x: w * 0.5, y: h * 0.2 }, "crownRain");
      });
      break;
    case "achievement":
    case "mission":
      sound("achievement");
      later(380, () => fx.burst({ x: w * 0.5 - 120, y: 120 }, "sparkle", { colors: SPARKLE, count: 18 }));
      break;
    case "missionComplete":
      sound("ceremony");
      fx.flash("#5fd36a");
      fx.shake(2);
      later(400, () => {
        fx.burst({ x: w * 0.2, y: h * 0.4 }, "confetti", { colors: CONFETTI });
        fx.burst({ x: w * 0.8, y: h * 0.4 }, "confetti", { colors: CONFETTI });
      });
      later(1300, () => {
        sound("title");
        fx.burst({ x: w * 0.5, y: h * 0.25 }, "confetti", { colors: CONFETTI, count: 90 });
      });
      break;
  }
  return () => {
    for (const t of timers) clearTimeout(t);
  };
}

/**
 * One ceremony at a time from a queue; each lasts its `CEREMONY_MS` (about 2 to 3.5 s) and a click
 * or any key skips it. The big ones dim the window and take the pointer (and the skipping key) for
 * that time; the achievement medal leaves the game usable. Reduced motion: the same cards, still.
 */
export const CeremonyLayer = memo(function CeremonyLayer({
  toasts,
  nextToastId,
  settings,
  enabled,
  hold = false,
  whenIdle = null,
  championBeaten = false,
}: CeremonyLayerProps) {
  const fx = useFx();
  const [seen, setSeen] = useState<Seen>({ next: nextToastId, batch: 0 });
  const [queue, setQueue] = useState<CeremonyItem[]>([]);

  // New toasts since the last render start ceremonies (only in play; the title screen drops them).
  if (seen.next !== nextToastId) {
    const fresh = nextToastId > seen.next ? toasts.filter((t) => t.id >= seen.next) : [];
    setSeen({ next: nextToastId, batch: seen.batch + 1 });
    if (enabled && fresh.length > 0) {
      const items = ceremoniesFromToasts(fresh).map((c) => ({ ...c, key: `${seen.batch}:${c.key}` }));
      if (items.length > 0) setQueue((q) => enqueue(q, items));
    }
  }
  if (!enabled && queue.length > 0) setQueue([]);

  const current = enabled && !hold ? (queue[0] ?? null) : null;
  const idle = !enabled || queue.length === 0 ? whenIdle : null;
  const currentKey = current?.key ?? null;

  /** Ends the ceremony on screen (no-op if another one already took its place). */
  const finish = useCallback((key: string) => {
    setQueue((q) => (q[0]?.key === key ? q.slice(1) : q));
  }, []);

  const settingsRef = useRef(settings);
  const currentRef = useRef<CeremonyItem | null>(current);
  useEffect(() => {
    settingsRef.current = settings;
    currentRef.current = current;
  });

  // Sounds and particles once per ceremony (Strict Mode runs effects twice in development).
  const celebrated = useRef<string | null>(null);
  useEffect(() => {
    const item = currentRef.current;
    if (!item || celebrated.current === item.key) return;
    celebrated.current = item.key;
    return celebrate(item, fx, settingsRef.current);
  }, [currentKey, fx]);

  // The timer that ends it, and the skipping key.
  useEffect(() => {
    const item = currentRef.current;
    if (!item) return;
    const key = item.key;
    const blocking = isBlocking(item);
    const timer = setTimeout(() => finish(key), ceremonyMs(item));
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (blocking) {
        e.preventDefault();
        e.stopPropagation();
      }
      finish(key);
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [currentKey, finish]);

  if (!current) return idle;
  const still = settings.reducedMotion || prefersReducedMotion();
  const skip = () => finish(current.key);

  if (current.kind === "achievement" || current.kind === "mission") {
    return (
      <div className="ig-cer ig-cer-light" role="status" aria-live="polite" data-testid="ceremony">
        {current.kind === "achievement" ? (
          <CeremonyAchievement key={current.key} item={current} still={still} onSkip={skip} />
        ) : (
          <CeremonyMission key={current.key} item={current} still={still} onSkip={skip} />
        )}
      </div>
    );
  }
  return (
    <div
      className={`ig-cer ${still ? "ig-cer-still" : ""}`}
      role="status"
      aria-live="polite"
      aria-label="Celebration: click or press any key to continue"
      data-testid="ceremony"
      onClick={skip}
    >
      {current.kind === "promotion" ? (
        <CeremonyPromotion key={current.key} item={current} still={still} />
      ) : current.kind === "missionComplete" ? (
        <CeremonyMissionComplete key={current.key} item={current} still={still} championBeaten={championBeaten} />
      ) : (
        <CeremonyTitle key={current.key} item={current} still={still} />
      )}
      <span className="ig-cer-hint">Click or press any key</span>
    </div>
  );
});
