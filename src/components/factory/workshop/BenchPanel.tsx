"use client";

// The workbench (SPEC §13.4, §14.4): the `Workbench` art is the click target, a row of small
// piece buttons chooses what to carve, the stroke count and the click power. Holding carves only
// once Steady Hands is bought (`bench.holdRate` carves per second after `HOLD_DELAY_MS`); it stops
// on release, when the pointer leaves, when the window loses focus and while the game is paused.
// The Apprentice sits at the bench once he works (his strokes per second under the click power); a Perfect Cut sparks with
// its piece count; at 100 % Tempo the bench is on fire. The parent dispatches `carve` /
// `selectBench`.
import { memo, useEffect, useRef } from "react";
import { PIECE_NAME, PIECE_UNLOCK_LEAGUE, beatText, formatNumber, type BenchView, type PieceId } from "@/lib/factory";
import { FACTORY_PIECE_TYPE, Icon, PieceSprite } from "@/components/art";
import { NodeIcon, OnFireOverlay, PerfectCutSpark, Workbench, perfectCutFx, useReducedMotion } from "@/components/factory/art";
import { useFx } from "@/components/fx";
import { playSfx } from "@/lib/sfx";
import type { Settings } from "@/lib/factory";

/** Holding the bench starts repeating after this long (Steady Hands). */
export const HOLD_DELAY_MS = 300;
/** Where the Perfect Cut spark bursts on the 220×180 bench (the piece in the clamp). */
export const CUT_POINT = { x: 112, y: 78 } as const;

/** Milliseconds between carves while held at `rate` carves per second (0: no repeat). */
export function holdInterval(rate: number): number {
  return rate > 0 && Number.isFinite(rate) ? Math.max(40, Math.round(1000 / rate)) : 0;
}

/** How many strokes each piece takes (its value), for the picker's tooltips. */
const PIECE_VALUE_TEXT: Readonly<Record<PieceId, string>> = {
  pawn: "1 stroke each",
  knight: "3 strokes each",
  bishop: "3 strokes each",
  rook: "5 strokes each",
  queen: "9 strokes each",
};

export interface BenchPanelProps {
  bench: BenchView;
  hitKey: number;
  finishedKey: number;
  finishedText: string;
  /** +1 per Perfect Cut, with its text ("+2"). */
  perfectCutKey?: number;
  perfectCutText?: string;
  /** Tempo at 100 %: the bench burns. */
  onFire?: boolean;
  /** The game is paused (or covered): a held carve stops, no sparks. */
  paused?: boolean;
  /** For the Perfect Cut sound. */
  settings?: Settings;
  onCarve: () => void;
  onSelect: (piece: PieceId) => void;
}

export const BenchPanel = memo(function BenchPanel({
  bench,
  hitKey,
  finishedKey,
  finishedText,
  perfectCutKey = 0,
  perfectCutText = "+2",
  onFire = false,
  paused = false,
  settings,
  onCarve,
  onSelect,
}: BenchPanelProps) {
  const fx = useFx();
  const reduced = useReducedMotion();
  const hold = useRef<{ delay: ReturnType<typeof setTimeout> | null; repeat: ReturnType<typeof setInterval> | null }>({
    delay: null,
    repeat: null,
  });
  const benchRef = useRef<HTMLSpanElement>(null);
  const live = useRef({ onCarve, rate: bench.holdRate, paused, settings });
  useEffect(() => {
    live.current = { onCarve, rate: bench.holdRate, paused, settings };
  });

  const stop = () => {
    const h = hold.current;
    if (h.delay !== null) clearTimeout(h.delay);
    if (h.repeat !== null) clearInterval(h.repeat);
    h.delay = null;
    h.repeat = null;
  };
  // Stop holding on unmount, when the window loses focus and when the game pauses.
  useEffect(() => {
    window.addEventListener("blur", stop);
    return () => {
      window.removeEventListener("blur", stop);
      stop();
    };
  }, []);
  useEffect(() => {
    if (paused) stop();
  }, [paused]);

  const start = () => {
    stop();
    live.current.onCarve();
    const every = holdInterval(live.current.rate);
    if (every === 0) return;
    hold.current.delay = setTimeout(() => {
      hold.current.repeat = setInterval(() => {
        const l = live.current;
        // The rate can change while held (a level bought, Steady Hands lost to a new season).
        if (l.paused || holdInterval(l.rate) === 0) stop();
        else l.onCarve();
      }, every);
    }, HOLD_DELAY_MS);
  };

  // A Perfect Cut: sparks at the cut and its sound (not while paused).
  const cutSeen = useRef(perfectCutKey);
  useEffect(() => {
    if (cutSeen.current === perfectCutKey) return;
    cutSeen.current = perfectCutKey;
    const el = benchRef.current;
    if (!el || live.current.paused) return;
    const r = el.getBoundingClientRect();
    perfectCutFx(fx, { x: r.left + CUT_POINT.x, y: r.top + CUT_POINT.y });
    if (live.current.settings) playSfx("perfectCut", live.current.settings);
  }, [perfectCutKey, fx]);

  const name = PIECE_NAME[bench.piece];
  return (
    <section aria-label="Workbench" className="ig-panel flex shrink-0 gap-2 p-2">
      <span ref={benchRef} className="ig-fx3-benchwrap">
        <button
          type="button"
          className="ig-fx3-bench"
          data-factory-tutorial="bench"
          aria-label={`Carve a ${name.toLowerCase()} (Space)`}
          title={bench.holdRate > 0 ? "Click or hold (Space)" : "Click (Space)"}
          data-hold={bench.holdRate > 0 ? "true" : undefined}
          onPointerDown={(e) => {
            if (e.button > 0) return;
            start();
          }}
          onPointerUp={stop}
          onPointerCancel={stop}
          onPointerLeave={stop}
          onClick={(e) => {
            // Keyboard activation (Enter): pointer clicks already carved on pointer down.
            if (e.detail === 0) onCarve();
          }}
        >
          <Workbench piece={bench.piece} strokes={bench.strokes} strokesNeeded={bench.value} hitKey={hitKey} finishedKey={finishedKey} finishedText={finishedText} />
        </button>
        <OnFireOverlay active={onFire} variant="bench" />
        {paused ? null : <PerfectCutSpark playKey={perfectCutKey} x={CUT_POINT.x} y={CUT_POINT.y} text={perfectCutText} />}
        {bench.apprenticeRate > 0 ? (
          <span className="ig-fx3-apprentice" aria-hidden="true" title="The Apprentice carves the selected piece">
            <span className={reduced ? "" : "ig-fx3-apprentice-bob"}>
              <NodeIcon icon="apprentice" scale={2} />
            </span>
          </span>
        ) : null}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5 pt-0.5">
        <h2 className="ig-heading text-[17px] leading-none">Workbench</h2>
        <div role="group" aria-label="What to carve" className="grid grid-cols-3 gap-1.5">
          {bench.options.map((o) => (
            <button
              key={o.piece}
              type="button"
              className={`ig-fx3-pick ${o.selected ? "ig-fx3-pick-on" : ""}`}
              aria-pressed={o.selected}
              aria-label={o.unlocked ? `Carve ${PIECE_NAME[o.piece]}s` : `${PIECE_NAME[o.piece]}: locked`}
              title={o.unlocked ? `Carve ${PIECE_NAME[o.piece]}s (${PIECE_VALUE_TEXT[o.piece]})` : `${PIECE_NAME[o.piece]}: ${beatText(PIECE_UNLOCK_LEAGUE[o.piece])} to unlock`}
              disabled={!o.unlocked}
              onClick={() => onSelect(o.piece)}
            >
              <PieceSprite type={FACTORY_PIECE_TYPE[o.piece]} color="w" scale={2} className={o.unlocked ? "" : "ig-grey opacity-50"} />
              {o.unlocked ? null : (
                <span className="ig-fx3-pick-lock" aria-hidden="true">
                  <Icon name="lock" scale={1} />
                </span>
              )}
            </button>
          ))}
        </div>
        <p className="text-[15px] leading-tight text-muted" data-testid="bench-strokes">
          Strokes <span className="font-bold text-text">{Math.floor(bench.strokes)}</span> / {bench.value}
        </p>
        <p className="text-[15px] leading-tight text-muted" data-testid="click-power">
          Click power <span className="font-bold text-brass">×{formatNumber(bench.strokesPerClick)}</span>
        </p>
        {bench.apprenticeRate > 0 ? (
          <p
            className="text-[15px] leading-tight whitespace-nowrap text-muted"
            data-testid="apprentice"
            title={`The Apprentice carves the selected piece: +${formatNumber(bench.apprenticeRate)} strokes per second`}
          >
            Apprentice <span className="font-bold text-text">+{formatNumber(bench.apprenticeRate)}/s</span>
          </p>
        ) : null}
      </div>
    </section>
  );
});
