"use client";

// A coach board (SPEC §15.5, §15.9): an 88 px tile with a tiny board (8 px squares, the 8 × 8 mini
// piece sprites), the coach's face from the shared characters and a progress bar 0..1 towards his
// next win. A changed `winKey` slams a "#" stamp (the checkmate sign). Empty and locked tiles fill
// the row before coaches are hired. Props only; CSS `ig-bd4-coach*`.
import { memo, type CSSProperties } from "react";
import {
  BLACK_PIECE_PALETTE,
  Character,
  Icon,
  MINI_PIECE_SPRITES,
  Sprite,
  WHITE_PIECE_PALETTE,
  type CharacterDef,
  type CharacterId,
} from "@/components/art";
import { KIND_LETTER, squareOrigin, type ArenaColor, type ArenaPieceKind } from "./boardArt";
import { usePlayed, useReducedMotion, type ReplayKey } from "./motion";

/** Side of the tile. */
export const COACH_TILE = 88;
/** Side of one square of the tiny board. */
const MINI_SQUARE = 8;

export type CoachBoardState = "active" | "empty" | "locked";

export interface CoachBoardPiece {
  kind: ArenaPieceKind;
  color: ArenaColor;
  square: number;
}

export interface CoachBoardProps {
  /** active: a coach playing; empty: a free seat; locked: not yet available. Default active. */
  state?: CoachBoardState;
  /** The coach's face. Default the academy coach. */
  character?: CharacterId | CharacterDef;
  /** Progress towards the next win, 0..1. */
  progress?: number;
  /** Change it when the coach wins a game: "#" stamp. */
  winKey?: ReplayKey;
  /** Pieces on the tiny board. Default a lone black king and two white pawns. */
  pieces?: readonly CoachBoardPiece[];
  /** Accessible name. Default "Coach board" / "Free coach seat" / "Locked". */
  label?: string;
  className?: string;
  style?: CSSProperties;
}

const DEFAULT_PIECES: readonly CoachBoardPiece[] = [
  { kind: "king", color: "black", square: 60 },
  { kind: "pawn", color: "white", square: 11 },
  { kind: "pawn", color: "white", square: 12 },
];

/** One coach board tile. */
export const CoachBoard = memo(function CoachBoard({
  state = "active",
  character = "coach",
  progress = 0,
  winKey,
  pieces = DEFAULT_PIECES,
  label,
  className = "",
  style,
}: CoachBoardProps) {
  const won = usePlayed(winKey);
  const reduced = useReducedMotion();
  const name = label ?? (state === "active" ? "Coach board" : state === "empty" ? "Free coach seat" : "Locked");
  if (state !== "active") {
    return (
      <div className={`ig-bd4-coach ${className}`} data-state={state} style={style} role="img" aria-label={name} data-testid="coach-board">
        {state === "locked" ? <Icon name="lock" scale={3} /> : <span className="ig-bd4-coach-plus">+</span>}
      </div>
    );
  }
  const f = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  return (
    <div className={`ig-bd4-coach ${className}`} data-state={state} style={style} role="img" aria-label={`${name}, ${Math.round(f * 100)} %`} data-testid="coach-board">
      <span className="ig-bd4-coach-board" aria-hidden="true">
        {pieces.map((p, i) => {
          const o = squareOrigin(p.square, MINI_SQUARE);
          return (
            <Sprite
              key={i}
              sprite={MINI_PIECE_SPRITES[KIND_LETTER[p.kind]]}
              palette={p.color === "white" ? WHITE_PIECE_PALETTE : BLACK_PIECE_PALETTE}
              scale={1}
              className="ig-bd4-coach-piece"
              style={{ transform: `translate(${o.x}px, ${o.y}px)` }}
            />
          );
        })}
        {won ? <span key={String(winKey)} className={`ig-bd4-coach-win ${reduced ? "ig-bd4-still" : ""}`} data-testid="coach-win">#</span> : null}
      </span>
      <span className="ig-bd4-coach-face" aria-hidden="true">
        <Character character={character} scale={1} mood={won ? "happy" : "idle"} />
      </span>
      <span className="ig-bd4-coach-bar" aria-hidden="true">
        <span className="ig-bd4-coach-fill" style={{ transform: `scaleX(${f})` }} data-testid="coach-progress" />
      </span>
    </div>
  );
});
