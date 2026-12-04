import { memo, type CSSProperties } from "react";
import { SpritePaths } from "./Sprite";
import {
  BODY_TOP,
  CHARACTER_BODIES,
  CHARACTER_FACES,
  CHARACTER_HEIGHT,
  CHARACTER_WIDTH,
  CHARACTERS,
  type CharacterDef,
  type CharacterId,
  type Mood,
} from "./characters";

export interface CharacterProps {
  /** A character id (`"pete"`, `"student"`, …) or a custom definition. */
  character: CharacterId | CharacterDef;
  mood?: Mood;
  /** CSS pixels per sprite pixel; the drawing is 24 × 28 sprite pixels. Default 4 = 96 × 112 px. */
  scale?: number;
  /** Blink every few seconds (never under reduced motion). Default true. */
  blink?: boolean;
  /** Offset of the blink in seconds, so a row of characters does not blink together. */
  blinkDelay?: number;
  /** Mirror left to right (the knight then looks right). */
  flip?: boolean;
  /** Accessible name. Without it the character is decoration (`aria-hidden`). */
  label?: string;
  className?: string;
  style?: CSSProperties;
}

/** A stable per-character blink offset, 0 to -3.5 s, from the name. */
function defaultBlinkDelay(name: string): number {
  let sum = 0;
  for (let i = 0; i < name.length; i++) sum = (sum * 31 + name.charCodeAt(i)) % 36;
  return -sum / 10;
}

/**
 * A chess piece with a face: body, mood, blinking eyes and the character's accessory, drawn as
 * one crisp SVG. The moods change the eyes and the mouth; the eyes blink through CSS only
 * (`ig-eyes-open` / `ig-eyes-shut` in globals.css).
 */
export const Character = memo(function Character({
  character,
  mood = "idle",
  scale = 4,
  blink = true,
  blinkDelay,
  flip = false,
  label,
  className = "",
  style,
}: CharacterProps) {
  const def = typeof character === "string" ? CHARACTERS[character] : character;
  const body = CHARACTER_BODIES[def.piece];
  const face = CHARACTER_FACES[body.view][mood];
  const accessory = def.accessory;
  const faceX = body.faceX;
  const faceY = body.faceY + BODY_TOP;
  const showEyes = !accessory?.hidesEyes;
  const blinks = blink && showEyes && face.shut !== null;
  const delay = blinkDelay ?? defaultBlinkDelay(def.name);

  return (
    <svg
      className={`ig-sprite ${className}`}
      width={CHARACTER_WIDTH * scale}
      height={CHARACTER_HEIGHT * scale}
      viewBox={`0 0 ${CHARACTER_WIDTH} ${CHARACTER_HEIGHT}`}
      shapeRendering="crispEdges"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
      data-character={def.name}
      data-mood={mood}
      style={blinks ? ({ ...style, "--blink-delay": `${delay}s` } as CSSProperties) : style}
    >
      <g transform={flip ? `translate(${CHARACTER_WIDTH} 0) scale(-1 1)` : undefined}>
        {accessory?.back ? <SpritePaths sprite={accessory.back} palette={def.palette} /> : null}
        <SpritePaths sprite={body.sprite} palette={def.palette} y={BODY_TOP} />
        {accessory?.under ? <SpritePaths sprite={accessory.under} palette={def.palette} /> : null}
        <SpritePaths sprite={face.rest} palette={def.palette} x={faceX} y={faceY} />
        {showEyes ? (
          <SpritePaths
            sprite={face.eyes}
            palette={def.palette}
            x={faceX}
            y={faceY}
            className={blinks ? "ig-eyes-open" : undefined}
          />
        ) : null}
        {blinks && face.shut ? (
          <SpritePaths sprite={face.shut} palette={def.palette} x={faceX} y={faceY} className="ig-eyes-shut" />
        ) : null}
        {accessory?.front ? <SpritePaths sprite={accessory.front} palette={def.palette} /> : null}
      </g>
    </svg>
  );
});
