"use client";

// The workbench (SPEC §13.4): the `Workbench` art is the click target (holding repeats at
// 8 clicks per second at most), a row of small piece buttons chooses what to carve, the stroke
// count and the click power. The parent dispatches `carve` / `selectBench`.
import { memo, useEffect, useRef } from "react";
import { PIECE_NAME, PIECE_UNLOCK_LEAGUE, beatText, type BenchView, type PieceId } from "@/lib/factory";
import { FACTORY_PIECE_TYPE, Icon, PieceSprite } from "@/components/art";
import { Workbench } from "@/components/factory/art";

/** A held button repeats at this interval (8 per second at most) after `HOLD_DELAY_MS`. */
export const REPEAT_MS = 125;
export const HOLD_DELAY_MS = 300;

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
  onCarve: () => void;
  onSelect: (piece: PieceId) => void;
}

export const BenchPanel = memo(function BenchPanel({ bench, hitKey, finishedKey, finishedText, onCarve, onSelect }: BenchPanelProps) {
  const hold = useRef<{ delay: ReturnType<typeof setTimeout> | null; repeat: ReturnType<typeof setInterval> | null }>({
    delay: null,
    repeat: null,
  });
  const carveRef = useRef(onCarve);
  useEffect(() => {
    carveRef.current = onCarve;
  });

  const stop = () => {
    const h = hold.current;
    if (h.delay !== null) clearTimeout(h.delay);
    if (h.repeat !== null) clearInterval(h.repeat);
    h.delay = null;
    h.repeat = null;
  };
  useEffect(() => stop, []);

  const start = () => {
    stop();
    carveRef.current();
    hold.current.delay = setTimeout(() => {
      hold.current.repeat = setInterval(() => carveRef.current(), REPEAT_MS);
    }, HOLD_DELAY_MS);
  };

  const name = PIECE_NAME[bench.piece];
  return (
    <section aria-label="Workbench" className="ig-panel flex shrink-0 gap-2 p-2">
      <button
        type="button"
        className="ig-fx3-bench"
        data-factory-tutorial="bench"
        aria-label={`Carve a ${name.toLowerCase()} (Space)`}
        title="Click or hold (Space)"
        onPointerDown={(e) => {
          if (e.button > 0) return;
          e.currentTarget.setPointerCapture?.(e.pointerId);
          start();
        }}
        onPointerUp={stop}
        onPointerCancel={stop}
        onLostPointerCapture={stop}
        onClick={(e) => {
          // Keyboard activation (Enter): pointer clicks already carved on pointer down.
          if (e.detail === 0) onCarve();
        }}
      >
        <Workbench piece={bench.piece} strokes={bench.strokes} strokesNeeded={bench.value} hitKey={hitKey} finishedKey={finishedKey} finishedText={finishedText} />
      </button>
      <div className="flex min-w-0 flex-1 flex-col gap-2 pt-0.5">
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
          Strokes <span className="font-bold text-text">{bench.strokes}</span> / {bench.value}
        </p>
        <p className="text-[15px] leading-tight text-muted" data-testid="click-power">
          Click power <span className="font-bold text-brass">×{bench.strokesPerClick}</span>
        </p>
      </div>
    </section>
  );
});
