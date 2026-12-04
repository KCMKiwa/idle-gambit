"use client";

// The Golden Knight (SPEC §9a): every few minutes of play a golden knight hops across the window
// in L-shaped jumps. Clicking it dispatches `goldenKnight` with a reward picked with equal odds
// from those worth something now (Blitz or a lump of Insight; only the lump while nothing
// produces). When and where it appears is decided here, with an injectable RNG and timers; what
// it pays lives in @/lib/game (`goldenKnight` action, `goldenRewards`, `goldenLumpAmount`).
import { memo, useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import {
  BLITZ_MS,
  BLITZ_MULTIPLIER,
  formatNumber,
  type GameAction,
  type GoldenReward,
  type Settings,
} from "@/lib/game";
import { playSfx } from "@/lib/sfx";
import { PIECE_SPRITES, Sprite, type Palette } from "@/components/art";
import { prefersReducedMotion, useFx } from "@/components/fx";

/** The first knight of a session comes after this much play, so new players meet it early. */
export const GOLDEN_FIRST_MS = 90_000;
/** Later knights come 3 to 6 minutes of play after the previous one left. */
export const GOLDEN_MIN_GAP_MS = 180_000;
export const GOLDEN_MAX_GAP_MS = 360_000;
/** How long a knight stays before it leaves on its own. */
export const GOLDEN_VISIBLE_MS = 12_000;
/** Resolution of the play clock (only time while the knight may appear counts). */
export const GOLDEN_STEP_MS = 250;
/** Jumps across the window (the last one leaves it). */
export const GOLDEN_HOPS = 12;
/** 16 × 16 sprite pixels at this scale: 64 px. */
const SCALE = 4;
const SIZE = 16 * SCALE;
const HOP_ANIM_MS = 520;

/** The knight sprite in gold (outline, highlight, body, shade, dark). */
export const GOLD_PIECE_PALETTE: Palette = {
  o: "#0f0a14",
  h: "#fffbe2",
  b: "#ffc94a",
  s: "#e0a42c",
  d: "#a8690f",
};
const GOLD_SPARKS = ["#ffc94a", "#ffdb7a", "#fff4dc", "#ffffff"];
const INSIGHT_TARGET = '[data-testid="insight-value"]';
const BOTH_REWARDS: readonly GoldenReward[] = ["blitz", "lump"];

/** One of `rewards` with equal odds (or the injected pick, when it is one of them). */
export function chooseReward(
  rewards: readonly GoldenReward[],
  rng: () => number,
  pickReward?: (rewards: readonly GoldenReward[]) => GoldenReward,
): GoldenReward {
  const options = rewards.length > 0 ? rewards : (["lump"] as const);
  if (pickReward) {
    const picked = pickReward(options);
    return options.includes(picked) ? picked : options[0];
  }
  const i = Math.floor(Math.min(0.999999, Math.max(0, rng())) * options.length);
  return options[i];
}

export interface XY {
  x: number;
  y: number;
}

/**
 * A path of `hops + 1` points across a `width × height` window for a `size` px sprite: every jump
 * is a knight move (2 cells one way and 1 the other), always forward, the first point on the edge
 * and the last one just outside the window. Pure: the same RNG gives the same route.
 */
export function knightRoute(rng: () => number, width: number, height: number, size = SIZE, hops = GOLDEN_HOPS): XY[] {
  const fromLeft = rng() < 0.5;
  const dir = fromLeft ? 1 : -1;
  // Long leg forward (2 cells) or short leg forward (1 cell); scale the cells so the jumps cross.
  const shapes = Array.from({ length: hops }, () => (rng() < 0.6 ? { fwd: 2, side: 1 } : { fwd: 1, side: 2 }));
  const fwdCells = shapes.reduce((a, s) => a + s.fwd, 0);
  const span = Math.max(width, size) + size; // from the edge to fully outside the far edge
  const cell = span / fwdCells;
  const sideCell = Math.min(cell, Math.max(24, height / 10));
  const top = Math.min(Math.max(88, height * 0.16), Math.max(0, height - size));
  const bottom = Math.max(top, height * 0.8 - size);
  let x = fromLeft ? 0 : Math.max(0, width - size);
  let y = top + rng() * (bottom - top);
  const route: XY[] = [{ x, y }];
  for (const s of shapes) {
    x += dir * s.fwd * cell;
    let dy = (rng() < 0.5 ? -1 : 1) * s.side * sideCell;
    if (y + dy < top || y + dy > bottom) dy = -dy;
    y = Math.min(bottom, Math.max(top, y + dy));
    route.push({ x, y });
  }
  return route;
}

interface Shown {
  id: number;
  route: XY[];
  /** Reduced motion: the knight stands in one place and blinks. */
  still: boolean;
  /** Time on screen so far. */
  elapsed: number;
}

export interface GoldenKnightProps {
  /** The knight may appear (in play: no title screen, match or modal). */
  active: boolean;
  settings: Settings;
  /** What the lump pays now (`goldenLumpAmount(state)`), for the floating number. */
  lumpAmount: number;
  /** The rewards worth something now (`goldenRewards(state)`); default both. */
  rewards?: readonly GoldenReward[];
  dispatch: (action: GameAction) => void;
  /** Play time before the first knight. */
  firstDelayMs?: number;
  minGapMs?: number;
  maxGapMs?: number;
  visibleMs?: number;
  /** Floats in [0, 1): gaps, routes and (without `pickReward`) the reward. */
  rng?: () => number;
  /** Picks the reward from `rewards`; a pick outside them falls back to the first of them. */
  pickReward?: (rewards: readonly GoldenReward[]) => GoldenReward;
  /** Clock for the dispatched action (Blitz starts at this time). */
  now?: () => number;
}

function pageHidden(): boolean {
  return typeof document !== "undefined" && document.visibilityState === "hidden";
}

/** A dialog opened by any component (lesson intro, match) keeps the knight away. */
function dialogOpen(): boolean {
  return typeof document !== "undefined" && document.querySelector('[aria-modal="true"]') !== null;
}

/**
 * The Golden Knight button. It counts play time only while `active`, the window is visible and no
 * dialog is open; when that stops while it is on screen, it leaves (a missed knight just goes).
 */
export const GoldenKnight = memo(function GoldenKnight({
  active,
  settings,
  lumpAmount,
  rewards = BOTH_REWARDS,
  dispatch,
  firstDelayMs = GOLDEN_FIRST_MS,
  minGapMs = GOLDEN_MIN_GAP_MS,
  maxGapMs = GOLDEN_MAX_GAP_MS,
  visibleMs = GOLDEN_VISIBLE_MS,
  rng = Math.random,
  pickReward,
  now = Date.now,
}: GoldenKnightProps) {
  const fx = useFx();
  const [shown, setShown] = useState<Shown | null>(null);

  // Latest props for the timer and the click handler.
  const live = useRef({ active, settings, lumpAmount, rewards, dispatch, minGapMs, maxGapMs, visibleMs, rng, pickReward, now, fx });
  useEffect(() => {
    live.current = { active, settings, lumpAmount, rewards, dispatch, minGapMs, maxGapMs, visibleMs, rng, pickReward, now, fx };
  });
  const shownRef = useRef<Shown | null>(null);
  const waitRef = useRef(firstDelayMs);
  const nextId = useRef(1);

  const show = useCallback((next: Shown | null) => {
    shownRef.current = next;
    setShown(next);
  }, []);

  /** The knight goes (caught or missed); the next one comes after a fresh gap. */
  const leave = useCallback(() => {
    const { rng: r, minGapMs: lo, maxGapMs: hi } = live.current;
    waitRef.current = lo + Math.max(0, hi - lo) * Math.min(1, Math.max(0, r()));
    show(null);
  }, [show]);

  useEffect(() => {
    const id = setInterval(() => {
      const p = live.current;
      const eligible = p.active && !pageHidden() && !dialogOpen();
      const cur = shownRef.current;
      if (cur) {
        const elapsed = cur.elapsed + GOLDEN_STEP_MS;
        if (!eligible || elapsed >= p.visibleMs) leave();
        else show({ ...cur, elapsed });
        return;
      }
      if (!eligible) return;
      waitRef.current -= GOLDEN_STEP_MS;
      if (waitRef.current > 0) return;
      const still = p.settings.reducedMotion || prefersReducedMotion();
      const w = window.innerWidth || 1280;
      const h = window.innerHeight || 720;
      const route = still
        ? [{ x: w * (0.2 + 0.6 * p.rng()) - SIZE / 2, y: h * (0.3 + 0.4 * p.rng()) - SIZE / 2 }]
        : knightRoute(p.rng, w, h);
      show({ id: nextId.current++, route, still, elapsed: 0 });
    }, GOLDEN_STEP_MS);
    return () => clearInterval(id);
  }, [leave, show]);

  const hop = shown ? hopIndex(shown, visibleMs) : 0;
  const pos = shown ? shown.route[hop] : null;

  // A small gold sparkle where the knight lands (the FX layer skips it under reduced motion).
  const landingKey = shown && !shown.still ? `${shown.id}:${hop}` : "";
  useEffect(() => {
    if (!landingKey) return;
    const t = setTimeout(() => {
      const cur = shownRef.current;
      if (!cur) return;
      const at = cur.route[hopIndex(cur, live.current.visibleMs)];
      live.current.fx.burst({ x: at.x + SIZE / 2, y: at.y + SIZE - 6 }, "sparkle", { colors: GOLD_SPARKS, count: 8 });
    }, HOP_ANIM_MS);
    return () => clearTimeout(t);
  }, [landingKey]);

  const onCatch = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      if (!shownRef.current) return;
      const p = live.current;
      const r = e.currentTarget.getBoundingClientRect();
      const at = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      const reward = chooseReward(p.rewards, p.rng, p.pickReward);
      const amount = p.lumpAmount;
      p.dispatch({ type: "goldenKnight", reward, now: p.now() });
      playSfx("golden", p.settings);
      p.fx.burst(at, "sparkle", { colors: GOLD_SPARKS, count: 36 });
      p.fx.flash("#ffdb7a");
      if (reward === "blitz") {
        p.fx.banner(`BLITZ! Production ×${BLITZ_MULTIPLIER} for ${BLITZ_MS / 1000} seconds`, "brass");
      } else {
        p.fx.floatText(at, `+${formatNumber(amount)}`, "brass");
        p.fx.coins(at, INSIGHT_TARGET, 10, {
          onLand: (i) => {
            if (i % 3 === 0) playSfx("coin", live.current.settings, { step: i });
          },
        });
      }
      leave();
    },
    [leave],
  );

  if (!shown || !pos) return null;
  const style: CSSProperties = {
    position: "fixed",
    left: 0,
    top: 0,
    zIndex: 45,
    transform: `translate(${Math.round(pos.x)}px, ${Math.round(pos.y)}px)`,
  };
  return (
    <>
      {shown.still ? null : <LTrail key={`${shown.id}:${hop}`} route={shown.route} hop={hop} />}
      <button
        type="button"
        aria-label="Golden Knight: click for a bonus"
        data-testid="golden-knight"
        data-hop={hop}
        className={`ig-golden ${shown.still ? "ig-golden-still" : ""}`}
        style={style}
        onClick={onCatch}
      >
        <span key={shown.still ? "still" : `${shown.id}:${hop}`} className={shown.still ? "ig-golden-blink" : "ig-golden-hop"}>
          <Sprite
            sprite={PIECE_SPRITES.n}
            palette={GOLD_PIECE_PALETTE}
            scale={SCALE}
            halo="#fff4dc"
            flip={isFacingRight(shown.route)}
          />
        </span>
      </button>
    </>
  );
});

function hopIndex(shown: Shown, visibleMs: number): number {
  if (shown.still) return 0;
  const hops = shown.route.length - 1;
  // Spread the jumps so the last one (off the window) starts before the knight's time is up.
  const hopMs = visibleMs / (hops + 0.5);
  return Math.min(hops, Math.floor(shown.elapsed / hopMs));
}

/** The knight sprite looks left; mirror it when it travels to the right. */
function isFacingRight(route: XY[]): boolean {
  return route.length > 1 && route[route.length - 1].x > route[0].x;
}

/**
 * The L of the last jump as a short-lived dotted gold trail in window coordinates: from the
 * previous square along the long leg to the corner, then the short leg to where the knight lands.
 */
function LTrail({ route, hop }: { route: XY[]; hop: number }) {
  if (hop === 0) return null;
  const from = route[hop - 1];
  const to = route[hop];
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  // The long leg goes first: horizontal when the jump is wider than tall.
  const corner = Math.abs(dx) >= Math.abs(dy) ? { x: to.x, y: from.y } : { x: from.x, y: to.y };
  const dots: XY[] = [];
  const leg = (a: XY, b: XY) => {
    const n = Math.max(2, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / 18));
    for (let i = 0; i < n; i++) dots.push({ x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n });
  };
  leg(from, corner);
  leg(corner, to);
  return (
    <span aria-hidden="true" className="ig-golden-trail">
      {dots.map((d, i) => (
        <span
          key={i}
          className="ig-golden-dot"
          style={{
            left: Math.round(d.x + SIZE / 2 - 3),
            top: Math.round(d.y + SIZE - 8),
            animationDelay: `${i * 16}ms`,
          }}
        />
      ))}
    </span>
  );
}
