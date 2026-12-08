"use client";

// Plays the lib's one-shot flashes on the Board screen: after every state change, the flashes
// newer than the last one played (`flashesSince`) go into the effects store once, with their
// sounds (`playThrottled`) and a stage shake for a missed CHECK!. A boot, a load or a new game
// (`events.epoch`) starts over at `events.floor`, so nothing old ever replays.
import { useEffect, useRef, useState } from "react";
import { flashesSince, tempoView, type FactoryState } from "@/lib/factory";
import { useFx } from "@/components/fx";
import type { ArenaPoint } from "../art";
import { playThrottled } from "../view";
import type { ScreenEvents } from "../root";
import { BoardFxStore } from "./boardFx";
import { squareCenter } from "../art";
import { SQUARE } from "./layout";

/** Where a coin of a capture on `square` flies: from the square to the gold counter, in stage px. */
export function coinPathInStage(square: number): { from: ArenaPoint; to: ArenaPoint } | null {
  if (typeof document === "undefined") return null;
  const stage = document.querySelector("[data-board-stage]");
  const squares = document.querySelector('[data-testid="board-hit"]');
  const gold = document.querySelector("[data-gold-counter]");
  if (!stage || !squares || !gold) return null;
  const s = stage.getBoundingClientRect();
  const b = squares.getBoundingClientRect();
  const g = gold.getBoundingClientRect();
  if (!(b.width > 0) || !(g.width > 0)) return null;
  const k = b.width / (SQUARE * 8);
  const c = squareCenter(square, SQUARE);
  return {
    from: { x: b.left - s.left + c.x * k, y: b.top - s.top + c.y * k },
    to: { x: g.left - s.left + Math.min(24, g.width / 2), y: g.top - s.top + g.height / 2 },
  };
}

export function useBoardFx(state: FactoryState, events: Pick<ScreenEvents, "floor" | "epoch">): BoardFxStore {
  const [store] = useState(() => new BoardFxStore());
  const fx = useFx();
  const played = useRef({ epoch: events.epoch, last: events.floor });

  useEffect(() => {
    const p = played.current;
    if (p.epoch !== events.epoch) {
      played.current = { epoch: events.epoch, last: events.floor };
      store.reset();
    }
    const fresh = flashesSince(state, Math.max(played.current.last, events.floor));
    if (fresh.length === 0) return;
    played.current.last = fresh[fresh.length - 1].id;
    const now = typeof performance !== "undefined" ? performance.now() : Date.now();
    const out = store.ingest(fresh, {
      now,
      black: state.game.black,
      tempo: tempoView(state).value,
      coinPath: coinPathInStage,
    });
    for (const cue of out.sounds) playThrottled(cue.name, state.settings, cue.gapMs, cue.step !== undefined ? { step: cue.step } : undefined);
    if (out.shake > 0 && !state.settings.reducedMotion) fx.shake(out.shake);
  }, [state, events.epoch, events.floor, store, fx]);

  useEffect(() => () => store.reset(), [store]);
  return store;
}
