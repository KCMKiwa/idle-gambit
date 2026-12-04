// The effects of a move around the board: particles, stamps and sounds in time with the move
// animation of Board.tsx (which is pure CSS). Shared by the training panel and the duel.
import { pieceColors, piecePixels } from "@/components/art";
import type { FxApi, FxTone } from "@/components/fx";
import { playSfx, type SfxSettings } from "@/lib/sfx";
import type { Beats } from "./beats";
import { boardEdgePoint, boardSpriteScale, squarePoint } from "./Board";
import { LAND_MS, type MoveEvent } from "./motion";

/** How much quieter the Analysis Engine's moves are than the player's. */
export const LIGHT_VOLUME = 0.3;
/** After the landing: when a toppling king hits the board (Board.tsx `ig-bd-topple`). */
export const TOPPLE_MS = 490;

export interface MoveShow {
  fx: FxApi;
  beats: Beats;
  /** An element that contains the board. */
  root: Element | null;
  event: MoveEvent;
  settings: SfxSettings;
  /** The quiet form for demonstrated moves: no stamps, no shake, a small burst, a soft sound. */
  light?: boolean;
  /** Reduced motion: everything happens at once and stamps are left to the caller's text. */
  reduced?: boolean;
}

/** When the moved piece lands, in ms from now. */
export function landingMs(reduced: boolean | undefined): number {
  return reduced ? 0 : LAND_MS;
}

/** Schedules the effects of `event`. Board beats are dropped when the sequence is skipped. */
export function showMove({ fx, beats, root, event, settings, light = false, reduced = false }: MoveShow): void {
  const land = landingMs(reduced);
  const to = () => squarePoint(root, event.move.to);
  // Stamps slam onto the bottom edge of the board (the speed grade takes the top edge).
  const stamp = (text: string, tone: FxTone) => {
    const at = boardEdgePoint(root, "bottom");
    if (!reduced && at) fx.stamp(at, text, tone);
  };

  if (light) {
    beats.at(land, () => {
      playSfx("move", { ...settings, volume: settings.volume * LIGHT_VOLUME });
      const cap = event.capture;
      const at = cap ? squarePoint(root, cap.square) : null;
      if (cap && at && !cap.enPassant) {
        fx.burst(at, "capture", { colors: pieceColors(cap.piece.type, cap.piece.color), count: 10 });
      }
      const here = to();
      if (event.star && here) fx.burst(here, "sparkle", { count: 6 });
    });
    return;
  }

  beats.at(land, () => {
    const here = to();
    const cap = event.capture;
    playSfx(cap ? "capture" : "move", settings);
    if (cap && !cap.enPassant) {
      const at = squarePoint(root, cap.square);
      if (at) fx.shatter(at, piecePixels(cap.piece.type, cap.piece.color), boardSpriteScale(root));
    }
    if (event.star && here) fx.burst(here, "sparkle");
    if (event.promotion && here) fx.burst(here, "sparkle", { count: 24 });
    if (event.mate || event.check !== null) return;
    if (event.castle) stamp("CASTLED", "info");
    else if (event.promotion) stamp("PROMOTED!", "crown");
  });

  if (event.mate) {
    beats.at(land + 80, () => {
      playSfx("mate", settings);
      stamp("CHECKMATE!", "brass");
    });
    beats.at(land + TOPPLE_MS, () => {
      const king = event.check !== null ? squarePoint(root, event.check) : to();
      if (king) fx.burst(king, "confetti");
      fx.shake(2);
    });
  } else if (event.check !== null) {
    const kingSq = event.check;
    beats.at(land + 60, () => {
      playSfx("check", settings);
      stamp("CHECK!", "bad");
      const king = squarePoint(root, kingSq);
      if (king) fx.burst(king, "puffRed", { count: 10 });
    });
  }

  if (event.forks.length >= 2 && !event.mate) {
    beats.at(land + 260, () => {
      if (event.check === null) stamp("FORK!", "bad");
      for (const sq of event.forks) {
        const p = squarePoint(root, sq);
        if (p) fx.burst(p, "puffRed", { count: 8 });
      }
    });
  }
}
