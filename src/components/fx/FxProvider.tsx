"use client";

// The FX layer (SPEC §9a): mounted once around the game. It owns one full-window canvas for
// pixel particles and one DOM layer for text effects, and hands out an imperative API through
// `useFx()`. Effects never block input and nothing waits for them: lifetimes and callbacks are
// timers. With reduced motion (the OS preference, or `reduced-motion` on <html>) particles,
// shakes and flashes are skipped and text effects stand still for a short fixed time.
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { FxEngine } from "./engine";
import { MAX_COINS, coinLandingMs, spawnBurst, spawnCoinFlight, spawnShatter } from "./particles";
import type { CoinsOptions, FxApi, FxTarget, FxTone, FxXY } from "./types";

/** How long each text effect stays, in ms. The CSS animations in globals.css use the same lengths. */
export const FX_FLOAT_MS = 900;
export const FX_STAMP_MS = 1200;
/** `clearStamps()`: how long the stamps on screen take to fade out. */
export const FX_STAMP_OUT_MS = 160;
export const FX_BANNER_MS = 2600;
export const FX_FLASH_MS = 280;
/** Reduced motion: text effects appear without movement for this long. */
export const FX_STILL_MS = 1400;
/** How long the target of flying coins keeps its bump class. */
export const FX_PULSE_MS = 160;

const MAX_FLOATS = 12;
const MAX_STAMPS = 4;

function runCoinCallbacks(count: number, options: CoinsOptions | undefined): void {
  const n = Math.max(0, Math.min(MAX_COINS, Math.floor(count)));
  for (let i = 0; i < n; i++) options?.onLand?.(i);
  options?.onDone?.();
}

/** Without a provider there is nothing to draw on; coin callbacks still run so no caller waits. */
export const NOOP_FX: FxApi = {
  burst: () => {},
  shatter: () => {},
  coins: (_from, _to, count, options) => runCoinCallbacks(count, options),
  floatText: () => {},
  stamp: () => {},
  clearStamps: () => {},
  banner: () => {},
  shake: () => {},
  flash: () => {},
};

const FxContext = createContext<FxApi>(NOOP_FX);

/** The FX API. Stable for the provider's lifetime; a safe no-op outside a provider. */
export function useFx(): FxApi {
  return useContext(FxContext);
}

/** True when motion is switched off by the OS or by the in-game setting. */
export function prefersReducedMotion(): boolean {
  try {
    if (document.documentElement.classList.contains("reduced-motion")) return true;
    return typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

/** A viewport point for a point, an element (its centre) or a selector; null when nothing matches. */
export function resolvePoint(target: FxTarget): FxXY | null {
  try {
    const el = typeof target === "string" ? document.querySelector(target) : target;
    if (!el) return null;
    if (el instanceof Element) {
      const rect = el.getBoundingClientRect();
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    }
    return Number.isFinite(el.x) && Number.isFinite(el.y) ? { x: el.x, y: el.y } : null;
  } catch {
    return null;
  }
}

type TextKind = "float" | "stamp" | "banner" | "flash";

interface TextItem {
  id: number;
  kind: TextKind;
  x: number;
  y: number;
  text: string;
  tone: FxTone;
  color: string;
  still: boolean;
  /** Fading out after `clearStamps()`; removed `FX_STAMP_OUT_MS` later. */
  leaving?: boolean;
}

const KIND_LIMIT: Record<TextKind, number> = { float: MAX_FLOATS, stamp: MAX_STAMPS, banner: 1, flash: 1 };
const KIND_MS: Record<TextKind, number> = {
  float: FX_FLOAT_MS,
  stamp: FX_STAMP_MS,
  banner: FX_BANNER_MS,
  flash: FX_FLASH_MS,
};

function shakeStage(strength: number): void {
  const stage = document.querySelector<HTMLElement>("[data-fx-stage]") ?? document.body;
  if (typeof stage.animate !== "function") return;
  const s = Math.min(3, Math.max(1, Number.isFinite(strength) ? strength : 1));
  const d = 3 * s;
  const timing = { duration: 160 + 50 * s, easing: "steps(6, end)" };
  // A transform turns the stage into the containing block of its fixed children (modals), which
  // is only harmless while the stage fills the window exactly. In a scrolled page the stage is
  // moved with margins instead: its fixed children then simply stay put.
  const rect = stage.getBoundingClientRect();
  const fillsWindow =
    Math.abs(rect.top) < 1 && Math.abs(rect.left) < 1 && Math.abs(rect.height - window.innerHeight) < 1;
  if (fillsWindow) {
    stage.animate(
      [
        { transform: "translate(0, 0)" },
        { transform: `translate(${-d}px, ${d / 2}px)` },
        { transform: `translate(${d}px, ${-d / 2}px)` },
        { transform: `translate(${-d / 2}px, ${-d / 3}px)` },
        { transform: `translate(${d / 2}px, ${d / 3}px)` },
        { transform: "translate(0, 0)" },
      ],
      timing,
    );
  } else {
    const shift = (px: number) => ({ marginLeft: `${px}px`, marginRight: `${-px}px` });
    stage.animate([shift(0), shift(-d), shift(d), shift(-d / 2), shift(d / 2), shift(0)], timing);
  }
}

export function FxProvider({ children }: { children: ReactNode }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<FxEngine | null>(null);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const nextId = useRef(1);
  const [items, setItems] = useState<readonly TextItem[]>([]);

  useEffect(() => {
    const pending = timers.current;
    return () => {
      for (const id of pending) clearTimeout(id);
      pending.clear();
      engineRef.current?.destroy();
      engineRef.current = null;
    };
  }, []);

  /** A timer that is cancelled when the provider unmounts. */
  const later = useCallback((fn: () => void, ms: number) => {
    const id = setTimeout(() => {
      timers.current.delete(id);
      fn();
    }, ms);
    timers.current.add(id);
  }, []);

  const engine = useCallback((): FxEngine | null => {
    if (!engineRef.current && canvasRef.current) engineRef.current = new FxEngine(canvasRef.current);
    return engineRef.current;
  }, []);

  const addText = useCallback(
    (kind: TextKind, at: FxXY, text: string, tone: FxTone, color = "") => {
      const still = prefersReducedMotion();
      const id = nextId.current++;
      const item: TextItem = { id, kind, x: at.x, y: at.y, text, tone, color, still };
      setItems((list) => {
        const others = list.filter((it) => it.kind !== kind);
        const same = list.filter((it) => it.kind === kind);
        // Over the limit the oldest of the kind goes (a new banner replaces the old one).
        return [...others, ...same.slice(Math.max(0, same.length - KIND_LIMIT[kind] + 1)), item];
      });
      later(() => setItems((list) => list.filter((it) => it.id !== id)), still ? FX_STILL_MS : KIND_MS[kind]);
    },
    [later],
  );

  const api = useMemo<FxApi>(
    () => ({
      burst(at, preset, options = {}) {
        if (prefersReducedMotion()) return;
        const point = resolvePoint(at);
        const fx = engine();
        if (!point || !fx) return;
        const viewport = { width: window.innerWidth, height: window.innerHeight };
        fx.add(spawnBurst(preset, point.x, point.y, options, Math.random, viewport));
      },
      shatter(at, pixels, scale) {
        if (prefersReducedMotion()) return;
        const point = resolvePoint(at);
        const fx = engine();
        if (!point || !fx) return;
        fx.add(spawnShatter(point.x, point.y, pixels, scale, Math.random));
      },
      coins(from, to, count, options) {
        const n = Math.max(0, Math.min(MAX_COINS, Math.floor(count)));
        const start = resolvePoint(from);
        const end = resolvePoint(to);
        const fx = engine();
        if (prefersReducedMotion() || !start || !end || !fx || n === 0) {
          runCoinCallbacks(n, options);
          return;
        }
        const flights = [];
        for (let i = 0; i < n; i++) flights.push(spawnCoinFlight(start.x, start.y, end.x, end.y, i, Math.random));
        fx.addFlights(flights);
        const pulse = options?.pulse !== false;
        for (let i = 0; i < n; i++) {
          later(() => {
            if (pulse) pulseTarget(to, later);
            options?.onLand?.(i);
            if (i === n - 1) options?.onDone?.();
          }, coinLandingMs(i));
        }
      },
      floatText(at, text, tone = "plain") {
        const point = resolvePoint(at);
        if (point) addText("float", point, text, tone);
      },
      stamp(at, text, tone = "brass") {
        const point = resolvePoint(at);
        if (point) addText("stamp", point, text, tone);
      },
      clearStamps() {
        setItems((list) =>
          list.some((it) => it.kind === "stamp" && !it.leaving)
            ? list.map((it) => (it.kind === "stamp" && !it.leaving ? { ...it, leaving: true } : it))
            : list,
        );
        // Removes whatever is fading out by then (nothing, when there was no stamp).
        later(() => setItems((list) => (list.some((it) => it.leaving) ? list.filter((it) => !it.leaving) : list)), FX_STAMP_OUT_MS);
      },
      banner(text, tone = "brass") {
        addText("banner", { x: 0, y: 0 }, text, tone);
      },
      shake(strength = 1) {
        if (prefersReducedMotion()) return;
        try {
          shakeStage(strength);
        } catch {
          // Decoration only.
        }
      },
      flash(color = "#ffffff") {
        if (prefersReducedMotion()) return;
        addText("flash", { x: 0, y: 0 }, "", "plain", color);
      },
    }),
    [addText, engine, later],
  );

  return (
    <FxContext value={api}>
      {children}
      <canvas ref={canvasRef} className="ig-fx-canvas" aria-hidden="true" data-testid="fx-canvas" />
      <div className="ig-fx-layer" aria-hidden="true" data-testid="fx-layer">
        {items.map((item) => (
          <FxText key={item.id} item={item} />
        ))}
      </div>
    </FxContext>
  );
}

/** Restarts the bump animation on the element the coins fly to. */
function pulseTarget(target: FxTarget, later: (fn: () => void, ms: number) => void): void {
  try {
    const el = typeof target === "string" ? document.querySelector(target) : target;
    if (!(el instanceof Element)) return;
    el.classList.remove("ig-fx-pulse");
    // Reading the box between the two class changes makes the animation start again.
    void el.getBoundingClientRect();
    el.classList.add("ig-fx-pulse");
    later(() => el.classList.remove("ig-fx-pulse"), FX_PULSE_MS);
  } catch {
    // Decoration only.
  }
}

function FxText({ item }: { item: TextItem }) {
  const still = item.still ? " ig-fx-still" : "";
  const tone = `ig-tone-${item.tone}`;
  const at: CSSProperties = { left: item.x, top: item.y };
  switch (item.kind) {
    case "float":
      return (
        <div className={`ig-fx-float ig-text-outline ${tone}${still}`} style={at} data-fx="float">
          {item.text}
        </div>
      );
    case "stamp":
      return (
        <div
          className={`ig-fx-stamp ${tone}${still}${item.leaving ? " ig-fx-out" : ""}`}
          style={at}
          data-fx="stamp"
          data-leaving={item.leaving ? "true" : undefined}
        >
          {item.text}
        </div>
      );
    case "banner":
      return (
        <div className={`ig-fx-banner ${tone}${still}`} data-fx="banner">
          <span className="ig-fx-banner-text">{item.text}</span>
        </div>
      );
    case "flash":
      return <div className="ig-fx-flash" style={{ backgroundColor: item.color }} data-fx="flash" />;
  }
}
