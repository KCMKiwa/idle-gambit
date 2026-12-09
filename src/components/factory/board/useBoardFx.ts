"use client";

// Plays the lib's one-shot flashes on the Board screen: after every state change, the flashes
// newer than the last one played (`flashesSince`) go into the effects store once, with their
// sounds (`playThrottled`) and the board's impacts (nudge, shake, punch, hit-stop: SPEC §16.4).
// A boot, a load or a new game (`events.epoch`) starts over at `events.floor`, so nothing old ever
// replays. White pieces that join the army (a purchase) drop in with dust.
//
// The store can come from `BoardFxContext` (the root provides one, so the stage-level effects of
// `drama/StageDrama.tsx` read the same store); without a provider the hook keeps its own.
// `domStagePort` is the DOM side of the fly-to-target effects: it finds its targets by attribute
// inside `[data-board-stage]` (`data-gold-counter`, `data-mates-counter`, `data-clock`,
// `data-boss-portrait`) and skips whatever is missing.
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { flashesSince, tempoView, type FactoryState } from "@/lib/factory";
import { prefersReducedMotion } from "@/components/fx";
import type { ArenaPoint } from "../art";
import { playThrottled } from "../view";
import type { ScreenEvents } from "../root";
import { BoardFxStore, type StagePort, type StageTarget } from "./boardFx";
import { squareCenter } from "../art";
import { SQUARE } from "./layout";

/** The effects store shared by the board and the stage overlays (null: each board keeps its own). */
export const BoardFxContext = createContext<BoardFxStore | null>(null);

/** The stage elements the effects fly to and thump, by attribute. */
export const STAGE_TARGETS: Readonly<Record<StageTarget, string>> = {
  gold: "[data-gold-counter]",
  mates: "[data-mates-counter]",
  clock: "[data-clock]",
  portrait: "[data-boss-portrait]",
};

/** The thump class of a target, played as two alternating classes so each thump restarts it. */
const THUMP_CLASS: Readonly<Record<StageTarget, readonly [string, string]>> = {
  gold: ["ig-dr-thump-a", "ig-dr-thump-b"],
  mates: ["ig-dr-thump-a", "ig-dr-thump-b"],
  clock: ["ig-dr-thump-a", "ig-dr-thump-b"],
  portrait: ["ig-dr-wince-a", "ig-dr-wince-b"],
};

/** At most one thump per target in this long (twenty coins a second make one steady beat). */
export const THUMP_GAP_MS = 250;

function stageEl(): Element | null {
  if (typeof document === "undefined") return null;
  return document.querySelector("[data-board-stage]");
}

/** A target element on the stage, or null. */
export function stageTarget(target: StageTarget): HTMLElement | null {
  const stage = stageEl();
  return (stage?.querySelector<HTMLElement>(STAGE_TARGETS[target]) ?? null) as HTMLElement | null;
}

/** The centre of a square of the big board in stage px, or null when the board is not on screen. */
export function squareInStage(square: number): ArenaPoint | null {
  const stage = stageEl();
  const squares = stage?.querySelector('[data-testid="board-hit"]');
  if (!stage || !squares) return null;
  const s = stage.getBoundingClientRect();
  const b = squares.getBoundingClientRect();
  if (!(b.width > 0)) return null;
  const k = b.width / (SQUARE * 8);
  const c = squareCenter(square, SQUARE);
  return { x: b.left - s.left + c.x * k, y: b.top - s.top + c.y * k };
}

/** The box of a target in stage px, or null. */
export function targetBox(target: StageTarget): { x: number; y: number; width: number; height: number } | null {
  const stage = stageEl();
  const el = stageTarget(target);
  if (!stage || !el) return null;
  const s = stage.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  if (!(r.width > 0)) return null;
  return { x: r.left - s.left, y: r.top - s.top, width: r.width, height: r.height };
}

/** Where a coin of a capture on `square` flies: from the square to the gold counter, in stage px. */
export function coinPathInStage(square: number): { from: ArenaPoint; to: ArenaPoint } | null {
  return domStagePort.path(square, "gold");
}

const lastThump = new Map<StageTarget, number>();

const classTimers = new WeakMap<Element, Map<string, ReturnType<typeof setTimeout>>>();

/**
 * Plays a one-shot CSS class on an element someone else renders: `<base>-a` or `<base>-b` in
 * turn (so a repeat restarts the animation without a forced reflow), taken off again after `ms`.
 */
export function playClass(el: Element, pair: readonly [string, string], ms: number): void {
  const odd = !el.classList.contains(pair[0]);
  el.classList.remove(pair[0], pair[1]);
  const cls = odd ? pair[0] : pair[1];
  el.classList.add(cls);
  let timers = classTimers.get(el);
  if (!timers) {
    timers = new Map();
    classTimers.set(el, timers);
  }
  const key = pair[0];
  const old = timers.get(key);
  if (old) clearTimeout(old);
  timers.set(
    key,
    setTimeout(() => {
      el.classList.remove(cls);
      timers.delete(key);
    }, ms),
  );
}

/** Restarts the thump of a target element (at most one per `THUMP_GAP_MS`). */
export function thumpElement(el: Element, target: StageTarget): void {
  const now = typeof performance !== "undefined" ? performance.now() : Date.now();
  const last = lastThump.get(target);
  if (last !== undefined && now - last < THUMP_GAP_MS) return;
  lastThump.set(target, now);
  playClass(el, THUMP_CLASS[target], 420);
}

/** The real stage: flight paths between the board and the cards, thumps on the cards. */
export const domStagePort: StagePort = {
  path(square, target) {
    try {
      const from = squareInStage(square);
      const box = targetBox(target);
      if (!from || !box) return null;
      const to = { x: box.x + (target === "gold" ? Math.min(24, box.width / 2) : box.width / 2), y: box.y + box.height / 2 };
      return { from, to };
    } catch {
      return null;
    }
  },
  thump(target, delayMs) {
    if (prefersReducedMotion()) return;
    const run = () => {
      try {
        const el = stageTarget(target);
        if (el) thumpElement(el, target);
      } catch {
        // Decoration only.
      }
    };
    if (delayMs > 0) setTimeout(run, delayMs);
    else run();
  },
};

export function useBoardFx(state: FactoryState, events: Pick<ScreenEvents, "floor" | "epoch">): BoardFxStore {
  const shared = useContext(BoardFxContext);
  const [own] = useState(() => new BoardFxStore());
  const store = shared ?? own;
  const played = useRef({ epoch: events.epoch, last: events.floor });
  // The white pieces seen in this epoch (null until the first look: nothing drops in on a load).
  const army = useRef<{ epoch: number; ids: Set<number> } | null>(null);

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
      stage: domStagePort,
      fight: state.boss.fight !== null,
      reduced: state.settings.reducedMotion || prefersReducedMotion(),
    });
    for (const cue of out.sounds) playThrottled(cue.name, state.settings, cue.gapMs, cue.step !== undefined ? { step: cue.step } : undefined);
  }, [state, events.epoch, events.floor, store]);

  // A purchase that recruits a piece: it drops onto its home square with dust.
  useEffect(() => {
    const seen = army.current;
    const ids = new Set(state.army.map((w) => w.id));
    if (seen && seen.epoch === events.epoch) {
      const joined = state.army.filter((w) => !seen.ids.has(w.id));
      if (joined.length > 0 && joined.length <= 4) store.recruit(joined.map((w) => ({ id: w.id, square: w.square })));
    }
    army.current = { epoch: events.epoch, ids };
  }, [state.army, events.epoch, store]);

  useEffect(() => () => store.reset(), [store]);
  return store;
}
