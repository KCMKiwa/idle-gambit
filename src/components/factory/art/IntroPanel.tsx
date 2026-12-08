"use client";

import type { CSSProperties, ReactNode } from "react";
import {
  CHARACTERS,
  Character,
  FACTORY_PALETTE,
  INTRO_BENCH,
  Icon,
  LEAGUE_CRESTS,
  PARK_INTRO_PALETTE,
  PARK_TILES,
  PieceSprite,
  Sprite,
  type CharacterDef,
} from "@/components/art";
import { SceneLayers } from "./LeagueBackdrop";

export const INTRO_PANEL_WIDTH = 560;
export const INTRO_PANEL_HEIGHT = 300;
export const INTRO_PANEL_COUNT = 3;

/** The player in the intro: a cream pawn with a face, no accessory. */
export const YOU_CHARACTER: CharacterDef = { name: "You", piece: "p", palette: CHARACTERS.student.palette };

const PARK = {
  name: "Park (intro)",
  wall: "#2a2550",
  palette: PARK_INTRO_PALETTE,
  layers: [
    { tile: PARK_TILES.stars, anchor: "top" as const, offset: 0, height: 40, repeat: "both" as const },
    { tile: PARK_TILES.trees, anchor: "bottom" as const, offset: 10 },
    { tile: PARK_TILES.ground, anchor: "bottom" as const, offset: 0 },
  ],
};
const NIGHT = { ...PARK, layers: [{ ...PARK.layers[0], height: 75 }] };

/** The cheap plastic set on the bench: a few cream and dark pieces side by side. */
const PLASTIC_SET: readonly { type: "p" | "n" | "b" | "r" | "k"; color: "w" | "b" }[] = [
  { type: "r", color: "w" },
  { type: "n", color: "w" },
  { type: "p", color: "w" },
  { type: "k", color: "b" },
  { type: "p", color: "b" },
];

/** Panel 1: a cheap plastic chess set on a park bench, and you beside it. */
function Bench() {
  return (
    <>
      <SceneLayers scene={PARK} />
      <span className="ig-tr-intro-at" style={{ left: 160, bottom: 58 }}>
        <Sprite sprite={INTRO_BENCH} palette={PARK_INTRO_PALETTE} scale={4} />
      </span>
      <span className="ig-tr-intro-at" style={{ left: 176, bottom: 90 }}>
        <Character character={YOU_CHARACTER} mood="happy" scale={3} label="You" />
      </span>
      {PLASTIC_SET.map((piece, i) => (
        <span key={i} className="ig-tr-intro-at" style={{ left: 252 + i * 30, bottom: 98 }}>
          <PieceSprite type={piece.type} color={piece.color} scale={2} />
        </span>
      ))}
    </>
  );
}

/** Panel 2: Pete laughs at the plastic pieces. */
function Laughing() {
  const plastic = ["p", "n", "b", "r"] as const;
  return (
    <>
      <SceneLayers scene={PARK} />
      <span className="ig-tr-intro-at" style={{ left: 40, bottom: 58 }}>
        <Sprite sprite={INTRO_BENCH} palette={PARK_INTRO_PALETTE} scale={4} />
      </span>
      {plastic.map((type, i) => (
        <span key={type} className="ig-tr-intro-at" style={{ left: 64 + i * 34, bottom: 98 }}>
          <PieceSprite type={type} color="w" scale={2} />
        </span>
      ))}
      <span className="ig-tr-intro-at" style={{ left: 236, bottom: 54 }}>
        <Character character={YOU_CHARACTER} mood="sad" scale={2} label="You" />
      </span>
      <span className="ig-tr-intro-at ig-tr-laugh" style={{ left: 370, bottom: 50 }}>
        <Character character="pete" mood="happy" scale={4} label="Pete the Pawn-Pusher" />
      </span>
      <span className="ig-tr-intro-ha ig-tr-intro-ha-a">HA</span>
      <span className="ig-tr-intro-ha ig-tr-intro-ha-b">HA!</span>
    </>
  );
}

/** Panel 3: eight league crests rise like a ladder to the crown. */
function Ladder() {
  return (
    <>
      <SceneLayers scene={NIGHT} />
      {LEAGUE_CRESTS.map((crest, i) => (
        <span key={i} className="ig-tr-intro-step" style={{ left: 76 + i * 52, bottom: 52 + i * 26 }} data-league={i}>
          <Sprite sprite={crest} palette={FACTORY_PALETTE} scale={3} />
          <span className="ig-tr-intro-plinth" />
        </span>
      ))}
      <span className="ig-tr-intro-at ig-tr-intro-crown" style={{ left: 494, top: 8 }}>
        <Icon name="crown" scale={5} label="The crown" />
      </span>
      <span className="ig-tr-intro-at" style={{ left: 16, bottom: 52 }}>
        <Character character={YOU_CHARACTER} mood="idle" scale={2} label="You" />
      </span>
    </>
  );
}

export interface IntroPanelProps {
  /** Which of the three scenes (SPEC §14.2): 0 the plastic set on the bench, 1 Pete laughs, 2 the ladder. */
  index: 0 | 1 | 2;
  /** The panel's sentence, shown on a strip along the bottom (the UI passes it in). */
  caption?: ReactNode;
  className?: string;
  style?: CSSProperties;
}

/**
 * One panel of the three-panel intro (SPEC §14.2, §14.6), 560×300: a framed pixel scene. The
 * text is not part of the art: pass it as `caption` (a strip over the bottom) or set it beside
 * the panel. Only Pete's laugh moves (not under reduced motion).
 */
export function IntroPanel({ index, caption, className = "", style }: IntroPanelProps) {
  return (
    <figure
      className={`ig-tr-intro ${className}`}
      style={{ width: INTRO_PANEL_WIDTH, height: INTRO_PANEL_HEIGHT, ...style }}
      data-panel={index}
      data-testid="intro-panel"
    >
      <span className="ig-tr-intro-scene">{index === 0 ? <Bench /> : index === 1 ? <Laughing /> : <Ladder />}</span>
      {caption ? <figcaption className="ig-tr-intro-caption">{caption}</figcaption> : null}
    </figure>
  );
}
