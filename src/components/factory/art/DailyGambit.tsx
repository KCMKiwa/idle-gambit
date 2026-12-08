"use client";

import type { CSSProperties } from "react";
import { CHARACTERS, Character, Icon } from "@/components/art";
import { useReducedMotion } from "./motion";
import type { BossId } from "./TreeNode";

export const DAILY_GAMBIT_WIDTH = 500;

export interface DailyGambitProps {
  /** The edition number: the league just reached ("League edition No. 3"). */
  league: number;
  /** The headline ("PARK BENCH CARVER TOPPLES PETE"). */
  headline: string;
  /** One line of the beaten boss, without quotation marks. */
  quote: string;
  /** The beaten boss: his portrait in the photo frame. */
  boss: BossId;
  /** His name for the caption and the quote (the game's own name for him; default: the character's). */
  bossName?: string;
  /** The million: a gold masthead and "Special edition". */
  edition?: "special";
  /** Reduced motion or a replay: no spin, the page lies still. Default: the reduced-motion setting. */
  still?: boolean;
  className?: string;
  style?: CSSProperties;
}

/** Three grey "lines of print" per column, widths in per cent. */
const PRINT = [
  [100, 92, 97, 60],
  [96, 100, 88, 100, 40],
];

/**
 * The front page of The Daily Gambit for the LEAGUE UP ceremony (SPEC §14.6): masthead, issue
 * line, the headline, the beaten boss in a photo frame with his quote and columns of print. On
 * paper, tilted a little, it spins in (lies still under reduced motion). The special edition (the
 * million) has a gold masthead. All text comes in as props except the paper's own name.
 */
export function DailyGambit({ league, headline, quote, boss, bossName, edition, still, className = "", style }: DailyGambitProps) {
  const reduced = useReducedMotion();
  const calm = still ?? reduced;
  const special = edition === "special";
  const name = bossName ?? CHARACTERS[boss]?.name ?? "The boss";
  return (
    <article
      className={`ig-tr-paper ${calm ? "" : "ig-tr-paper-spin"} ${className}`}
      style={{ width: DAILY_GAMBIT_WIDTH, ...style }}
      data-edition={special ? "special" : "league"}
      data-testid="daily-gambit"
    >
      <header className={`ig-tr-paper-mast ${special ? "ig-tr-paper-mast-gold" : ""}`}>
        {special ? <Icon name="crown" scale={2} /> : null}
        <span className="ig-tr-paper-title">The Daily Gambit</span>
        {special ? <Icon name="crown" scale={2} /> : null}
      </header>
      <div className="ig-tr-paper-issue">
        <span>{special ? "Special edition" : `League edition No. ${league}`}</span>
        <span>Price: one pawn</span>
      </div>
      <h2 className="ig-tr-paper-headline">{headline}</h2>
      <div className="ig-tr-paper-body">
        <figure className="ig-tr-paper-photo">
          <span className="ig-tr-paper-frame">
            <span className="ig-tr-paper-halftone" />
            <span className="ig-tr-paper-portrait" data-testid="daily-gambit-portrait" data-boss={boss}>
              <Character character={boss} mood="sad" scale={3} blink={false} />
            </span>
          </span>
          <figcaption>{name}</figcaption>
        </figure>
        <div className="ig-tr-paper-story">
          <p className="ig-tr-paper-quote">
            “{quote}”<span className="ig-tr-paper-said"> — {name}</span>
          </p>
          <div className="ig-tr-paper-columns" aria-hidden="true">
            {PRINT.map((col, c) => (
              <span key={c} className="ig-tr-paper-col">
                {col.map((w, i) => (
                  <span key={i} className="ig-tr-paper-line" style={{ width: `${w}%` }} />
                ))}
              </span>
            ))}
          </div>
        </div>
      </div>
    </article>
  );
}

