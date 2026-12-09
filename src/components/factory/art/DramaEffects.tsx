"use client";

// The drama of version 4.1 on the big board (SPEC §16.4): presentational parts, props in, CSS out
// (`ig-dr-*` in the last block of globals.css). Every part plays once on mount (the effects store
// keys and drops them) and lasts at most 1.2 s; none takes pointer events; under reduced motion
// the moving parts render nothing (or stand still where the words matter). Drawn in code only:
// CSS boxes, gradients and the shared pixel sprites.
import { memo, type CSSProperties } from "react";
import { FIRE_EDGE, FLAME_PALETTE, Icon, PIECE_PALETTES, PIECE_SPRITES, Sprite } from "@/components/art";
import { ARENA_SQUARE, squareCenter, squareOrigin, type ArenaPoint } from "./boardArt";
import { useReducedMotion } from "./motion";
import { spriteUrl } from "./pixelUri";

/** Rays of a checkmate (SPEC §16.4 item 3). */
export const MATE_RAYS = 12;
/** Coins of the Immortal's rain (kept small: the frame-time budget). */
export const COIN_RAIN = 12;
/** Sparks of a hand hit. */
export const HIT_SPARKS = 4;

// --- Hit ---------------------------------------------------------------------------------------

/** Four pixel sparks flying off a hit, diagonally (gold for a Brilliant). */
export const HitSparks = memo(function HitSparks({ square, gold = false, seed = 0 }: { square: number; gold?: boolean; seed?: number }) {
  const reduced = useReducedMotion();
  if (reduced) return null;
  const c = squareCenter(square, ARENA_SQUARE);
  // A small turn per hit so two sparks on one square do not overlap exactly.
  const turn = (seed % 4) * 11;
  return (
    <span className="ig-dr-sparks" data-gold={gold ? "" : undefined} style={{ left: c.x, top: c.y - 10, "--turn": `${turn}deg` } as CSSProperties} data-testid="hit-sparks" aria-hidden="true">
      {Array.from({ length: HIT_SPARKS }, (_, i) => (
        <span key={i} className="ig-dr-spark" style={{ "--a": `${45 + i * 90}deg` } as CSSProperties} />
      ))}
    </span>
  );
});

/** The frame lights up for a moment (a Brilliant or a double hit). Lives in the impact wrapper. */
export function FrameFlash() {
  const reduced = useReducedMotion();
  if (reduced) return null;
  return <span className="ig-dr-frameflash" data-testid="frame-flash" aria-hidden="true" />;
}

// --- Brilliant -----------------------------------------------------------------------------------

/** A gold bolt from the top of the board down onto the square, with "!!" where it lands. */
export const BrilliantBolt = memo(function BrilliantBolt({ square }: { square: number }) {
  const reduced = useReducedMotion();
  const c = squareCenter(square, ARENA_SQUARE);
  // At least three squares long: on the top ranks the bolt comes down from above the frame.
  const h = Math.max(ARENA_SQUARE * 3, c.y);
  return (
    <span className={`ig-dr-bolt ${reduced ? "ig-dr-still" : ""}`} style={{ left: c.x, top: c.y - h, height: h } as CSSProperties} data-testid="brilliant-bolt" aria-hidden="true">
      {reduced ? null : (
        <>
          <span className="ig-dr-bolt-glow" />
          <span className="ig-dr-bolt-core" />
        </>
      )}
      <span className="ig-dr-bolt-tag">!!</span>
    </span>
  );
});

// --- Checkmate -----------------------------------------------------------------------------------

/** Twelve rays shooting from the mated king's square (shorter in the compact form). */
export const MateRays = memo(function MateRays({ square, compact = false }: { square: number; compact?: boolean }) {
  const reduced = useReducedMotion();
  if (reduced) return null;
  const c = squareCenter(square, ARENA_SQUARE);
  return (
    <span className="ig-dr-rays" data-compact={compact ? "" : undefined} style={{ left: c.x, top: c.y }} data-testid="mate-rays" aria-hidden="true">
      {Array.from({ length: MATE_RAYS }, (_, i) => (
        <span key={i} className="ig-dr-ray" style={{ "--a": `${i * (360 / MATE_RAYS)}deg` } as CSSProperties} />
      ))}
    </span>
  );
});

/** A flash over the squares: the league accent (checkmate), blue (parried) or white (the boss falls). */
export function BoardFlash({ tone }: { tone: "accent" | "info" | "white" }) {
  const reduced = useReducedMotion();
  if (reduced) return null;
  return <span className="ig-dr-boardflash" data-tone={tone} data-testid="board-flash" aria-hidden="true" />;
}

// --- Immortal ------------------------------------------------------------------------------------

/** Golden rays turning behind the board for 1.2 s. Lives in the impact wrapper, under the board. */
export function ImmortalRays() {
  const reduced = useReducedMotion();
  if (reduced) return null;
  return <span className="ig-dr-immortal-rays" data-testid="immortal-rays" aria-hidden="true" />;
}

/** A rain of coins over the board (a dozen, staggered, the same pattern every time). */
export const CoinRain = memo(function CoinRain() {
  const reduced = useReducedMotion();
  if (reduced) return null;
  return (
    <span className="ig-dr-rain" data-testid="coin-rain" aria-hidden="true">
      {Array.from({ length: COIN_RAIN }, (_, i) => (
        <span
          key={i}
          className="ig-dr-rain-coin"
          style={{ left: 24 + ((i * 197) % 528), "--delay": `${(i * 83) % 420}ms`, "--fall": `${520 + ((i * 53) % 120)}px` } as CSSProperties}
        >
          <Icon name="coin" scale={2} />
        </span>
      ))}
    </span>
  );
});

// --- Tempo on fire -------------------------------------------------------------------------------

/** Pixel flames running along the top edge of the board frame while Tempo is on fire. */
export const FrameFlames = memo(function FrameFlames({ on }: { on: boolean }) {
  const a = spriteUrl(FIRE_EDGE[0], FLAME_PALETTE, 3);
  const b = spriteUrl(FIRE_EDGE[1], FLAME_PALETTE, 3);
  return (
    <span className="ig-dr-flames" data-on={on ? "true" : undefined} data-testid="frame-flames" aria-hidden="true">
      <span className="ig-dr-flames-run">
        <span className="ig-dr-flames-a" style={{ backgroundImage: a }} />
        <span className="ig-dr-flames-b" style={{ backgroundImage: b }} />
      </span>
    </span>
  );
});

// --- Recruits ------------------------------------------------------------------------------------

/** Dust puffing out where a recruited piece lands. */
export const RecruitDust = memo(function RecruitDust({ square }: { square: number }) {
  const reduced = useReducedMotion();
  if (reduced) return null;
  const o = squareOrigin(square, ARENA_SQUARE);
  return (
    <span className="ig-dr-dust" style={{ left: o.x + ARENA_SQUARE / 2, top: o.y + ARENA_SQUARE - 10 }} data-testid="recruit-dust" aria-hidden="true">
      <span className="ig-dr-puff" style={{ "--dx": "-26px" } as CSSProperties} />
      <span className="ig-dr-puff" style={{ "--dx": "-10px" } as CSSProperties} />
      <span className="ig-dr-puff" style={{ "--dx": "10px" } as CSSProperties} />
      <span className="ig-dr-puff" style={{ "--dx": "26px" } as CSSProperties} />
    </span>
  );
});

// --- Over the stage --------------------------------------------------------------------------------

/** Text flying along an arc from one point to another on the stage ("+4" to the checkmates, "−5 s" to the clock). */
export const FlightText = memo(function FlightText({ from, to, text, tone }: { from: ArenaPoint; to: ArenaPoint; text: string; tone: "mate" | "bad" }) {
  const reduced = useReducedMotion();
  if (reduced) return null;
  return (
    <span
      className="ig-dr-flight"
      data-tone={tone}
      style={{ left: from.x, top: from.y, "--fx": `${Math.round(to.x - from.x)}px`, "--fy": `${Math.round(to.y - from.y)}px` } as CSSProperties}
      data-testid="flight"
      aria-hidden="true"
    >
      <span className="ig-dr-flight-y">
        <span className="ig-dr-flight-text">{text}</span>
      </span>
    </span>
  );
});

/** The white king of the VS splash (the player's side). */
export function WhiteKing({ scale }: { scale: number }) {
  return <Sprite sprite={PIECE_SPRITES.k} palette={PIECE_PALETTES.w} scale={scale} />;
}
