"use client";

// The hand on the big board (SPEC §15.3, §15.9): an invisible layer over the squares that turns
// the pointer into `hit` actions. A press hits the square under it; while the button is held,
// entering a square with a black piece or the incident marker hits it (a sweep), and resting on
// one repeats the hit `holdRate` times a second (0 = no repeat). Pointer capture keeps a sweep
// going when the pointer leaves the board and comes back; release, leaving the window, a window
// blur and a pause stop it. Touch and pen work the same way. The cursor is the pixel hand
// (`handCursor`), a fist while held, and a held sweep leaves the short `SweepTrail`.
import { memo, useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { SweepTrail, handCursor, type TrailPoint } from "../art";
import { BOARD_SIDE, squareAtPoint } from "./layout";

export interface BoardHitLayerProps {
  /** A dialog or the title screen is up: no input, and a held sweep stops. */
  paused: boolean;
  /** Repeat hits per second while the button rests on a piece (0 = none). */
  holdRate: number;
  /** Squares a held sweep or the hold repeat hits: the black pieces and the incident marker. */
  targets: ReadonlySet<number>;
  onHit: (square: number) => void;
  /** Accessible name of the layer. */
  label?: string;
}

/** Trail points closer together than this are skipped. */
const TRAIL_STEP_PX = 10;

export const BoardHitLayer = memo(function BoardHitLayer({ paused, holdRate, targets, onHit, label = "Board: press or hold the button over the black pieces" }: BoardHitLayerProps) {
  const [down, setDown] = useState(false);
  const [trail, setTrail] = useState<TrailPoint[]>([]);
  const layerRef = useRef<HTMLDivElement>(null);
  const held = useRef(false);
  const over = useRef<number | null>(null);
  const repeat = useRef<number | null>(null);
  const trailId = useRef(0);
  const live = useRef({ paused, holdRate, targets, onHit });
  useEffect(() => {
    live.current = { paused, holdRate, targets, onHit };
  });

  const stopRepeat = useCallback(() => {
    if (repeat.current !== null) window.clearInterval(repeat.current);
    repeat.current = null;
  }, []);

  const startRepeat = useCallback(() => {
    stopRepeat();
    const rate = live.current.holdRate;
    if (!(rate > 0) || !Number.isFinite(rate)) return;
    repeat.current = window.setInterval(() => {
      const { paused: still, targets: t, onHit: hit } = live.current;
      const sq = over.current;
      if (held.current && !still && sq !== null && t.has(sq)) hit(sq);
    }, 1000 / rate);
  }, [stopRepeat]);

  const stop = useCallback(() => {
    if (!held.current && repeat.current === null) return;
    held.current = false;
    over.current = null;
    stopRepeat();
    setDown(false);
    setTrail([]);
  }, [stopRepeat]);

  // A new hold rate while the button is held takes effect at once.
  useEffect(() => {
    if (held.current) startRepeat();
  }, [holdRate, startRepeat]);

  // Pausing, a window blur or a hidden window ends the sweep.
  useEffect(() => {
    if (paused) stop();
  }, [paused, stop]);
  useEffect(() => {
    const onBlur = () => stop();
    const onVisibility = () => {
      if (document.visibilityState === "hidden") stop();
    };
    window.addEventListener("blur", onBlur);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("visibilitychange", onVisibility);
      if (repeat.current !== null) window.clearInterval(repeat.current);
    };
  }, [stop]);

  /** The point relative to the squares, and the square there. */
  const locate = (e: ReactPointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const side = rect.width > 0 ? rect.width : BOARD_SIDE;
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    return { x: (x * BOARD_SIDE) / side, y: (y * BOARD_SIDE) / side, square: squareAtPoint(x, y, side) };
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (paused) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      // Capture is a nicety (jsdom, an already released pointer).
    }
    const { x, y, square } = locate(e);
    held.current = true;
    over.current = square;
    setDown(true);
    setTrail([{ id: ++trailId.current, x, y }]);
    if (square !== null) onHit(square);
    startRepeat();
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!held.current) return;
    if (typeof window !== "undefined" && window.innerWidth > 0 && (e.clientX < 0 || e.clientY < 0 || e.clientX > window.innerWidth || e.clientY > window.innerHeight)) {
      // The pointer left the window with the button held.
      stop();
      return;
    }
    const { x, y, square } = locate(e);
    setTrail((t) => {
      const last = t[t.length - 1];
      if (last && Math.abs(last.x - x) + Math.abs(last.y - y) < TRAIL_STEP_PX) return t;
      return [...t.slice(-7), { id: ++trailId.current, x, y }];
    });
    if (square === over.current) return;
    over.current = square;
    if (square !== null && !paused && targets.has(square)) onHit(square);
  };

  return (
    <div
      ref={layerRef}
      className="ig-bs-hit"
      style={{ cursor: handCursor(down) }}
      role="application"
      aria-label={label}
      data-testid="board-hit"
      data-factory-tutorial="board"
      data-held={down ? "true" : undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={stop}
      onPointerCancel={stop}
      onLostPointerCapture={stop}
      onContextMenu={(e) => e.preventDefault()}
    >
      <SweepTrail points={down ? trail : []} />
    </div>
  );
});
