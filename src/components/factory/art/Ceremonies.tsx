"use client";

// The ceremonies of version 3 (SPEC §13.4, §13.5) in the style of the version 2 ones in
// `src/components/scene/`: they reuse that ribbon, its rollers, the unroll and the drop
// (`ig-cer-*` classes) and are the content of a ceremony layer, which supplies the dimmed stage
// (`ig-cer`), the timer (`FACTORY_CEREMONY_MS`), the sound and the confetti (`celebrateFactory`).
// `still` is the reduced-motion form: the finished card, nothing moves.
import { Character, FACTORY_PALETTE, Icon, PieceSprite, Sprite, leagueCrest, type CharacterId } from "@/components/art";

/** Counts as the game writes them: 1,000,000. */
export function formatCount(value: number): string {
  return Math.max(0, Math.floor(Number.isFinite(value) ? value : 0)).toLocaleString("en-US");
}

export interface CeremonyLeagueUpProps {
  /** The new league, 0–7 (its crest drops onto the ribbon). */
  league: number;
  /** The new league's name ("Chess Café"). */
  leagueName: string;
  /** What beating the boss unlocked, one line each; at most three are shown. */
  unlocks: readonly string[];
  /** The beaten boss, who bows out below the ribbon (optional). */
  bossId?: CharacterId;
  /** Reduced motion: the finished card. */
  still: boolean;
}

/** LEAGUE UP: the new league's crest drops onto the ribbon, its name unrolls, the unlocks tick in. */
export function CeremonyLeagueUp({ league, leagueName, unlocks, bossId, still }: CeremonyLeagueUpProps) {
  const lines = unlocks.slice(0, 3);
  return (
    <div className="ig-cer-title" data-ceremony="leagueUp" data-league={league}>
      <span className={still ? "" : "ig-cer-crown-drop"}>
        <Sprite sprite={leagueCrest(league)} palette={FACTORY_PALETTE} scale={5} label={`${leagueName} crest`} />
      </span>
      <div className={`ig-cer-ribbon ${still ? "" : "ig-cer-unroll"}`}>
        <span className="ig-cer-roller ig-cer-roller-left" aria-hidden="true" />
        <div className="ig-cer-ribbon-face">
          <span className="ig-cer-ribbon-label">League up</span>
          <span className="ig-cer-ribbon-title">{leagueName}</span>
        </div>
        <span className="ig-cer-roller ig-cer-roller-right" aria-hidden="true" />
      </div>
      {lines.length > 0 ? (
        <ul className="ig-fa-cer-unlocks">
          {lines.map((line, i) => (
            <li key={line} className={still ? "" : "ig-fa-cer-line"} style={{ animationDelay: `${900 + i * 260}ms` }}>
              <Icon name="check" scale={2} />
              <span>{line}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {bossId ? (
        <span className={still ? "" : "ig-cer-bow"}>
          <Character character={bossId} mood="sad" scale={3} blink={false} />
        </span>
      ) : null}
    </div>
  );
}

export interface CeremonyMilestoneProps {
  /** The checkmates reached: 100, 1,000, 10,000 or 100,000. */
  value: number;
  /** A line under the ribbon (a reward, a record), optional. */
  detail?: string;
  still: boolean;
}

/**
 * A checkmate milestone (SPEC §13.5): short, like the title ceremony: a toppled black king drops
 * onto a ribbon with the count. A copy of the version 2 mission milestone in the ribbon form,
 * because `CeremonyMission` is a medal labelled "Mission" that takes a version 2 toast item.
 */
export function CeremonyMilestone({ value, detail, still }: CeremonyMilestoneProps) {
  return (
    <div className="ig-cer-title" data-ceremony="milestone" data-value={value}>
      <span className={still ? "" : "ig-cer-crown-drop"}>
        <PieceSprite type="k" color="b" scale={4} halo="#d9c2ff" className="rotate-90" />
      </span>
      <div className={`ig-cer-ribbon ${still ? "" : "ig-cer-unroll"}`}>
        <span className="ig-cer-roller ig-cer-roller-left" aria-hidden="true" />
        <div className="ig-cer-ribbon-face">
          <span className="ig-cer-ribbon-label">Milestone</span>
          <span className="ig-cer-ribbon-title">{formatCount(value)}</span>
          <span className="ig-cer-ribbon-label">checkmates</span>
        </div>
        <span className="ig-cer-roller ig-cer-roller-right" aria-hidden="true" />
      </div>
      {detail ? <span className="ig-cer-caption">{detail}</span> : null}
    </div>
  );
}

export interface CeremonyMillionProps {
  still: boolean;
  /** The caption under the ribbon. */
  caption?: string;
}

/**
 * ONE MILLION (SPEC §13.5): the Champion topples over onto the big ribbon reading 1,000,000
 * checkmates; the confetti comes from `celebrateFactory("million", fx)`.
 */
export function CeremonyMillion({ still, caption = "You played checkmate number 1,000,000." }: CeremonyMillionProps) {
  return (
    <div className="ig-cer-title ig-cer-title-champion" data-ceremony="million">
      <span className="ig-fa-cer-fallen">
        <span className={still ? "ig-fa-cer-toppled" : "ig-fa-cer-topple"}>
          <Character character="champion" mood="sad" scale={4} blink={false} label="The Champion, toppled" />
        </span>
      </span>
      <div className={`ig-cer-ribbon ${still ? "" : "ig-cer-unroll"}`}>
        <span className="ig-cer-roller ig-cer-roller-left" aria-hidden="true" />
        <div className="ig-cer-ribbon-face">
          <span className="ig-cer-ribbon-label">One million</span>
          <span className="ig-cer-ribbon-title">{formatCount(1_000_000)}</span>
          <span className="ig-cer-ribbon-label">checkmates</span>
        </div>
        <span className="ig-cer-roller ig-cer-roller-right" aria-hidden="true" />
      </div>
      <span className="ig-cer-caption">{caption}</span>
    </div>
  );
}
