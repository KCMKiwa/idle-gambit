"use client";

// The one-shot effects of the big board (SPEC §15.3, §15.6, §15.9): the CHECK! ring, damage
// numbers, the capture burst, a flying coin, the toppling king and the CHECKMATE! stamp. Every
// effect is short (under 600 ms of motion) so twenty a second never smear, and particle counts are
// capped. Transient effects (DamagePop, CaptureBurst, CoinFly, KingTopple) play once when they
// mount: the screen keeps a short list of them keyed by event id and drops each after its `*_MS`.
// Stamps on the persistent board replay on a changed key. Props only; CSS `ig-bd4-*`.
import { memo, useState, type CSSProperties } from "react";
import { Icon, PIECE_PALETTES, PIECE_SPRITES, Sprite, pieceColors } from "@/components/art";
import {
  ARENA_SQUARE,
  KIND_LETTER,
  SHIELD,
  SHIELD_GREY_PALETTE,
  pieceScale,
  squareCenter,
  squareOrigin,
  type ArenaColor,
  type ArenaPieceKind,
  type ArenaPoint,
} from "./boardArt";
import { chipsFor } from "./ChipBurst";
import { BrilliantStamp, RAINBOW } from "./Flair";
import { usePlayed, useReducedMotion, type ReplayKey } from "./motion";

/** Lifetime of a damage number. */
export const DAMAGE_POP_MS = 560;
/** Lifetime of a capture burst. */
export const CAPTURE_BURST_MS = 600;
/** Flight time of a coin. */
export const COIN_FLY_MS = 500;
/** The king's fall; it then lies still until the next position. */
export const KING_TOPPLE_MS = 480;
/** How long the CHECKMATE! stamp stays (SPEC §9a: stamps stay at most 1.2 s). */
export const MATE_STAMP_MS = 1150;
/** Most chips in one capture burst. */
export const MAX_CAPTURE_CHIPS = 12;
/** The wording of a Brilliant hand hit. */
export const BRILLIANT_MOVE_TEXT = "BRILLIANT MOVE!!";

// --- CHECK! -----------------------------------------------------------------------------------

export interface CheckRingProps {
  /** The checking piece's square. */
  square: number;
  squareSize?: number;
  /** The whole check window (SPEC §15.6: 2.5 s). */
  totalMs: number;
  /** Time left when the ring mounts; the ring starts that far along. Later changes only move the reduced-motion bar. */
  msLeft: number;
  /** Change it for a new check on the same square (or remount with a new React key). */
  checkKey?: ReplayKey;
  /** The tag text. Default `CHECK!`. */
  label?: string;
}

/**
 * A red ring closing on the checking piece over `totalMs`, started `totalMs - msLeft` in (a CSS
 * animation with a negative delay), and CHECK! above it. Reduced motion: the ring stands at the
 * square and a bar shows the time left from `msLeft`.
 */
export const CheckRing = memo(function CheckRing({ square, squareSize = ARENA_SQUARE, totalMs, msLeft, checkKey, label = "CHECK!" }: CheckRingProps) {
  const reduced = useReducedMotion();
  const id = `${square}:${String(checkKey)}:${totalMs}`;
  const [start, setStart] = useState({ id, msLeft });
  if (start.id !== id) setStart({ id, msLeft });
  const begin = start.id === id ? start.msLeft : msLeft;
  const total = Math.max(1, totalMs);
  const elapsed = Math.max(0, Math.min(total, total - begin));
  const o = squareOrigin(square, squareSize);
  const left = Math.max(0, Math.min(1, msLeft / total));
  return (
    <span
      key={id}
      className={`ig-bd4-check ${reduced ? "ig-bd4-still" : ""}`}
      style={
        {
          "--sq": `${squareSize}px`,
          "--check-ms": `${total}ms`,
          "--check-delay": `-${elapsed}ms`,
          transform: `translate(${o.x}px, ${o.y}px)`,
        } as CSSProperties
      }
      data-testid="check-ring"
      data-square={square}
    >
      <span className="ig-bd4-check-target" aria-hidden="true" />
      {/* SPEC §16.4 item 7: the ring slams in from large onto the piece, then closes. */}
      {reduced || elapsed > 200 ? null : <span className="ig-dr-checkslam" aria-hidden="true" data-testid="check-slam" />}
      <span className="ig-bd4-check-ring" aria-hidden="true" />
      <span className="ig-bd4-tag ig-bd4-check-tag">{label}</span>
      {reduced ? (
        <span className="ig-bd4-check-bar" aria-hidden="true" data-testid="check-bar">
          <span style={{ transform: `scaleX(${left})` }} />
        </span>
      ) : null}
    </span>
  );
});

// --- Damage numbers -------------------------------------------------------------------------------

export type DamagePopVariant = "normal" | "brilliant" | "gold" | "blocked";

export interface DamagePopProps {
  square: number;
  squareSize?: number;
  /** The number as shown (`"12"`, `"1.2K"`); a gold pop gets "+", a Brilliant "!!". Ignored when blocked. */
  amount?: string;
  /** normal: white; brilliant: gold, bigger, "!!"; gold: coin and gold amount; blocked: a small grey shield tick. */
  variant?: DamagePopVariant;
  /** Sideways nudge in px, so pops on one square do not stack exactly. */
  offsetX?: number;
}

/** A number that pops up from a square and fades within `DAMAGE_POP_MS`. Plays on mount. */
export const DamagePop = memo(function DamagePop({ square, squareSize = ARENA_SQUARE, amount = "", variant = "normal", offsetX = 0 }: DamagePopProps) {
  const reduced = useReducedMotion();
  const c = squareCenter(square, squareSize);
  const top = c.y - squareSize * 0.3;
  return (
    <span
      className={`ig-bd4-pop ${reduced ? "ig-bd4-still" : ""}`}
      style={{ left: c.x + offsetX, top }}
      data-variant={variant}
      data-testid="damage-pop"
      aria-hidden="true"
    >
      {variant === "blocked" ? (
        <Sprite sprite={SHIELD} palette={SHIELD_GREY_PALETTE} scale={2} />
      ) : variant === "gold" ? (
        <>
          <Icon name="coin" scale={2} />
          <span className="ig-bd4-pop-text">+{amount}</span>
        </>
      ) : (
        <span className="ig-bd4-pop-text">
          {amount}
          {variant === "brilliant" ? "!!" : ""}
        </span>
      )}
    </span>
  );
});

// --- Capture ------------------------------------------------------------------------------------

export interface CaptureBurstProps {
  square: number;
  squareSize?: number;
  kind: ArenaPieceKind;
  color?: ArenaColor;
  /** A golden piece bursts in gold. */
  golden?: boolean;
  /** Chips, capped at `MAX_CAPTURE_CHIPS`. Default 10. */
  count?: number;
  /** Seed of the chip pattern (the event id), so a re-render never reshuffles it. */
  seed?: ReplayKey;
  /** Whole pixel scale of the piece's flash. Default `pieceScale(squareSize)`. */
  scale?: number;
}

const GOLD_CHIPS = ["#ffc94a", "#ffdb7a", "#fffbe2", "#e0a42c"];

/**
 * The captured piece bursts like bubble wrap: a squashed flash of the piece, a white ring that
 * snaps open and chips of its own colours flying out (the `ig-fa-chip` motion of ChipBurst).
 * Plays on mount; reduced motion: nothing (the piece is simply gone).
 */
export const CaptureBurst = memo(function CaptureBurst({ square, squareSize = ARENA_SQUARE, kind, color = "black", golden = false, count = 10, seed, scale: scaleProp }: CaptureBurstProps) {
  const reduced = useReducedMotion();
  if (reduced) return null;
  const c = squareCenter(square, squareSize);
  const letter = KIND_LETTER[kind];
  const colors = golden ? GOLD_CHIPS : pieceColors(letter, color === "white" ? "w" : "b").filter((c) => c !== "#0f0a14").slice(0, 4);
  const n = Math.max(1, Math.min(MAX_CAPTURE_CHIPS, Math.floor(count)));
  const chips = chipsFor(seed ?? `${square}${kind}`, n, colors, 0);
  const scale = scaleProp ?? pieceScale(squareSize);
  return (
    <span className="ig-bd4-capture" style={{ left: c.x, top: c.y, "--ps": `${16 * scale}px` } as CSSProperties} data-testid="capture-burst" aria-hidden="true">
      <span className="ig-bd4-capture-ghost">
        <Sprite sprite={PIECE_SPRITES[letter]} palette={PIECE_PALETTES[color === "white" ? "w" : "b"]} scale={scale} />
      </span>
      <span className="ig-bd4-capture-ring" />
      <span className="ig-dr-shock" />
      <span className="ig-bd4-capture-star" />
      <span className="ig-fa-chips ig-bd4-capture-chips">
        {chips.map((chip, i) => {
          const angle = (i / n) * Math.PI * 2;
          const reach = 22 + Math.abs(chip.dx) * 0.6;
          return (
            <span
              key={i}
              className="ig-fa-chip"
              style={
                {
                  "--dx": `${Math.round(Math.cos(angle) * reach)}px`,
                  "--rise": `${Math.round(Math.sin(angle) * reach * 0.7 - 14)}px`,
                  "--fall": `${Math.round(Math.sin(angle) * reach + 18)}px`,
                  width: chip.size + 4,
                  height: chip.size + 4,
                  backgroundColor: chip.color,
                  animationDelay: `${Math.round(chip.delay / 2)}ms`,
                } as CSSProperties
              }
            />
          );
        })}
      </span>
    </span>
  );
});

// --- Coins ---------------------------------------------------------------------------------------

export interface CoinFlyProps {
  /** Start and end in px inside the positioned parent (the stage). */
  from: ArenaPoint;
  to: ArenaPoint;
  /** Flight time. Default `COIN_FLY_MS`. */
  durationMs?: number;
  /** Start later (a stream of coins). */
  delayMs?: number;
  /** Height of the arc above the higher end, px. Default 60. */
  arc?: number;
}

/** A coin flying along an arc from one point to another. Plays on mount; reduced motion: nothing. */
export const CoinFly = memo(function CoinFly({ from, to, durationMs = COIN_FLY_MS, delayMs = 0, arc = 60 }: CoinFlyProps) {
  const reduced = useReducedMotion();
  if (reduced) return null;
  return (
    <span
      className="ig-bd4-coin"
      style={
        {
          left: from.x,
          top: from.y,
          "--cx": `${to.x - from.x}px`,
          "--cy": `${to.y - from.y}px`,
          "--arc": `${-Math.abs(arc)}px`,
          "--coin-ms": `${durationMs}ms`,
          "--coin-delay": `${delayMs}ms`,
        } as CSSProperties
      }
      data-testid="coin-fly"
      aria-hidden="true"
    >
      <span className="ig-bd4-coin-arc">
        <span className="ig-bd4-coin-spin">
          <Icon name="coin" scale={2} />
        </span>
      </span>
    </span>
  );
});

// --- Checkmate ------------------------------------------------------------------------------------

export interface KingToppleProps {
  square: number;
  squareSize?: number;
  /** Default black (your mates). */
  color?: ArenaColor;
  /** Whole pixel scale of the sprite. Default `pieceScale(squareSize)`. */
  scale?: number;
}

/**
 * The mated king tips over on its square (a wobble back, the fall, a bounce) and lies there until
 * the next position. Plays on mount, in place of the king's ArenaPiece; reduced motion: it lies at once.
 */
export const KingTopple = memo(function KingTopple({ square, squareSize = ARENA_SQUARE, color = "black", scale: scaleProp }: KingToppleProps) {
  const reduced = useReducedMotion();
  const scale = scaleProp ?? pieceScale(squareSize);
  const o = squareOrigin(square, squareSize);
  return (
    <span
      className={`ig-bd4-topple ${reduced ? "ig-bd4-still" : ""}`}
      style={{ "--sq": `${squareSize}px`, "--ps": `${16 * scale}px`, transform: `translate(${o.x}px, ${o.y}px)` } as CSSProperties}
      data-testid="king-topple"
      role="img"
      aria-label={`${color} king, mated`}
    >
      <span className="ig-bd4-topple-king">
        <Sprite sprite={PIECE_SPRITES.k} palette={PIECE_PALETTES[color === "white" ? "w" : "b"]} scale={scale} />
      </span>
      <span className="ig-bd4-topple-dust" aria-hidden="true" />
    </span>
  );
});

export interface MateStampProps {
  /** Change it on a checkmate. */
  playKey?: ReplayKey;
  /** The checkmates won, e.g. `"+4"` (Simul ×4) or `"+25"` (Immortal). */
  gain?: string;
  /** The Immortal banner in rainbow letters instead of CHECKMATE!. */
  immortal?: boolean;
  /** The Immortal's factor (rules `IMMORTAL_POWER`): the banner reads "IMMORTAL GAME ×15". Without it: IMMORTAL!!!. */
  immortalFactor?: number;
}

/** "IMMORTAL GAME ×15" for a factor, "IMMORTAL!!!" without one. */
export function immortalBanner(factor?: number): string {
  return factor !== undefined && Number.isFinite(factor) && factor > 0 ? `IMMORTAL GAME ×${Math.round(factor)}` : "IMMORTAL!!!";
}

/**
 * CHECKMATE! slammed over the board with gold rays and "+N" below, for `MATE_STAMP_MS`; the
 * Immortal variant spells IMMORTAL!!! in rainbow letters. Place it inside the ArenaBoard layer (it
 * covers the squares). Pair it with `flashKey`, KingTopple and confetti. Reduced motion: no slam
 * and no rays, the words stand for their time.
 */
export const MateStamp = memo(function MateStamp({ playKey, gain, immortal = false, immortalFactor }: MateStampProps) {
  const played = usePlayed(playKey);
  const reduced = useReducedMotion();
  if (!played) return null;
  const word = immortal ? immortalBanner(immortalFactor) : "CHECKMATE!";
  return (
    <span
      key={String(playKey)}
      className={`ig-bd4-mate ${reduced ? "ig-bd4-still" : ""}`}
      data-immortal={immortal ? "true" : undefined}
      data-testid="mate-stamp"
      role="status"
    >
      {reduced ? null : <span className="ig-bd4-mate-rays" aria-hidden="true" />}
      <span className="ig-bd4-mate-band">
        <span className="ig-bd4-mate-word" aria-label={word} role="img">
          {immortal
            ? [...word].map((ch, i) => (
                <span key={i} className="ig-bd4-mate-letter" aria-hidden="true" style={{ color: RAINBOW[i % RAINBOW.length], animationDelay: `${i * 30}ms` }}>
                  {ch}
                </span>
              ))
            : word}
        </span>
        {gain ? (
          <span className="ig-bd4-mate-gain" data-testid="mate-gain">
            {gain}
          </span>
        ) : null}
      </span>
    </span>
  );
});

export interface BrilliantMoveStampProps {
  /** Change it on a Brilliant hand hit. */
  playKey?: ReplayKey;
}

/** BRILLIANT MOVE!! over the big board: the shared BrilliantStamp at board size with the hit's wording. */
export function BrilliantMoveStamp({ playKey }: BrilliantMoveStampProps) {
  return <BrilliantStamp playKey={playKey} size={576} text={BRILLIANT_MOVE_TEXT} className="ig-bd4-brilliant" />;
}
