import { memo, type CSSProperties } from "react";
import {
  ACCESSORIES,
  CHARACTER_HEIGHT,
  CHARACTER_WIDTH,
  Character,
  FACTORY_PALETTE,
  STAFF_CHARACTERS,
  STOOL,
  Sprite,
  characterPalette,
  type CharacterDef,
  type Mood,
} from "@/components/art";

/**
 * The foreman (SPEC §13.3, from league 5): the academy coach's knight in a yellow hard hat
 * (the `hardHat` accessory, tones A–C) instead of his whistle.
 */
export const FOREMAN_CHARACTER: CharacterDef = {
  name: "Foreman",
  piece: "n",
  palette: characterPalette(
    { h: STAFF_CHARACTERS.coach.palette.h, b: STAFF_CHARACTERS.coach.palette.b, s: STAFF_CHARACTERS.coach.palette.s, d: STAFF_CHARACTERS.coach.palette.d },
    { A: "#ffe58a", B: "#ffc94a", C: "#c98a1b" },
  ),
  accessory: ACCESSORIES.hardHat,
};

export type BoardCoachKind = "coach" | "foreman";

export interface BoardCoachProps {
  /** The coach of a board (the version 2 academy coach, reused) or the foreman. Default coach. */
  kind?: BoardCoachKind;
  /** Sitting on a stool at the board; standing otherwise. Default true. */
  seated?: boolean;
  /** Benched (switched off): greyed out and dozing. */
  benched?: boolean;
  mood?: Mood;
  /** CSS px per sprite pixel. Default 2 (48 px wide). */
  scale?: number;
  /** Look to the right (towards a board on the right). */
  flip?: boolean;
  label?: string;
  className?: string;
  style?: CSSProperties;
}

/** Stool height in sprite pixels below the character when seated. */
const STOOL_H = 7;

/**
 * A coach at a board card: the knight coach (or the foreman), standing, or seated on a wooden
 * stool. Blinks like every character (CSS); benched coaches are grey and keep their eyes shut.
 */
export const BoardCoach = memo(function BoardCoach({
  kind = "coach",
  seated = true,
  benched = false,
  mood,
  scale = 2,
  flip = false,
  label,
  className = "",
  style,
}: BoardCoachProps) {
  const character = kind === "foreman" ? FOREMAN_CHARACTER : "coach";
  const w = CHARACTER_WIDTH * scale;
  const h = (CHARACTER_HEIGHT + (seated ? STOOL_H - 1 : 0)) * scale;
  return (
    <span
      className={`ig-fa-coach ${benched ? "ig-grey" : ""} ${className}`}
      style={{ width: w, height: h, ...style }}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      data-kind={kind}
      data-seated={seated || undefined}
      data-benched={benched || undefined}
    >
      {seated ? (
        <Sprite sprite={STOOL} palette={FACTORY_PALETTE} scale={scale} className="ig-fa-coach-stool" style={{ left: 4 * scale }} />
      ) : null}
      <Character character={character} mood={mood ?? (benched ? "sad" : "idle")} scale={scale} blink={!benched} flip={flip} className="ig-fa-coach-body" />
    </span>
  );
});
