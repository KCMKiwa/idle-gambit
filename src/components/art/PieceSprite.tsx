import { memo, type CSSProperties } from "react";
import type { Color, PieceType } from "@/lib/chess";
import { Sprite } from "./Sprite";
import { PIECE_PALETTES, PIECE_SPRITES } from "./pieces";

export interface PieceSpriteProps {
  type: PieceType;
  color: Color;
  /** CSS pixels per sprite pixel (the piece is 16 × 16 sprite pixels). Default 2 = 32 px. */
  scale?: number;
  /** Colour of a 1 px rim around the piece, for busy or very dark backgrounds. */
  halo?: string;
  /** Mirror left to right (a knight that looks right). */
  flip?: boolean;
  label?: string;
  className?: string;
  style?: CSSProperties;
}

/** One chess piece as pixel art. Decoration unless `label` is given. */
export const PieceSprite = memo(function PieceSprite({ type, color, ...rest }: PieceSpriteProps) {
  return <Sprite sprite={PIECE_SPRITES[type]} palette={PIECE_PALETTES[color]} {...rest} />;
});
