"use client";

// The ceremonies of version 3 (SPEC §13.4, §13.5): `state.ceremonies[0]`, one at a time, in the
// manner of the version 2 ceremony layer (`src/components/scene/CeremonyLayer.tsx`): dimmed stage,
// a timer, a click or any key skips, sounds and confetti once per ceremony. Each one ends with
// `ceremonyDone`. ONE MILLION is followed by the victory card, which ends it with "Keep playing".
// Nothing plays over a running boss fight, the aftermath of a won one (the arena closes first),
// an open Brilliancy puzzle or a paused game; the ceremony then waits.
import { memo, useCallback, useEffect, useRef, useState } from "react";
import {
  ending,
  formatDuration,
  incidentView,
  leagueUpView,
  type Ceremony,
} from "@/lib/factory";
import { playSfx } from "@/lib/sfx";
import { Icon } from "@/components/art";
import { prefersReducedMotion, useFx } from "@/components/fx";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { CeremonyLeagueUp, CeremonyMilestone, CeremonyMillion, FACTORY_CEREMONY_MS, celebrateFactory, formatCount } from "../art";
import type { DramaProps } from "./contracts";
import { WIN_AFTERMATH_MS } from "./shared";
import { formatAmount } from "../view";

/** The victory card (§13.5): the run in numbers and "Keep playing". */
export function VictoryCard({ state, onKeepPlaying }: { state: DramaProps["state"]; onKeepPlaying: () => void }) {
  const e = ending(state);
  const rows: [string, string][] = [
    ["Time played", formatDuration(e.wonAtMs ?? e.timePlayedMs)],
    ["Clicks", formatAmount(e.clicks)],
    ["Pieces made", formatAmount(e.piecesMade)],
    ["Boss fights lost", formatAmount(e.bossesLost)],
    ["Checks blocked", formatAmount(e.checksBlocked)],
    ["Brilliancies solved", formatAmount(e.brilliancySolved)],
  ];
  return (
    <Modal
      title="Victory!"
      icon={<Icon name="trophy" scale={2} />}
      footer={
        <Button variant="primary" size="lg" onClick={onKeepPlaying} autoFocus>
          Keep playing
        </Button>
      }
    >
      <div className="flex flex-col gap-4" data-testid="victory-card">
        <p className="text-[17px] text-text">
          You built the Checkmate Factory and played checkmate number {formatCount(e.target)} yourself.
        </p>
        <dl className="grid grid-cols-[auto_1fr] items-baseline gap-x-8 gap-y-2">
          {rows.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-muted">{label}</dt>
              <dd className="text-[20px] text-text tabular-nums" data-stat={label}>
                {value}
              </dd>
            </div>
          ))}
        </dl>
        <p className="text-[15px] text-muted">The Hall of Fame is open: no more gates, the counter runs on.</p>
      </div>
    </Modal>
  );
}

function CeremonyContent({ ceremony, still }: { ceremony: Ceremony; still: boolean }) {
  if (ceremony.kind === "leagueUp") {
    const v = leagueUpView(ceremony.league);
    return <CeremonyLeagueUp league={Math.min(7, v.league)} leagueName={v.name} unlocks={v.unlocks} bossId={v.bossId ?? undefined} still={still} />;
  }
  if (ceremony.kind === "milestone") return <CeremonyMilestone value={ceremony.value} still={still} />;
  return <CeremonyMillion still={still} />;
}

export const FactoryCeremonies = memo(function FactoryCeremonies({ state, dispatch, now, paused }: DramaProps) {
  const fx = useFx();
  const fightOn = state.boss.fight !== null;
  // When the last fight ended: a won fight's arena stays a moment before LEAGUE UP plays.
  const [fight, setFight] = useState<{ on: boolean; endedAt: number | null }>({ on: fightOn, endedAt: null });
  if (fight.on !== fightOn) setFight({ on: fightOn, endedAt: fightOn ? null : now });
  // The ceremony whose victory card is showing (ONE MILLION is over, "Keep playing" ends it).
  // Ceremonies are told apart by object (their ids restart after a reset or a load).
  const [victoryOf, setVictoryOf] = useState<Ceremony | null>(null);

  const inc = incidentView(state);
  const puzzleOpen = inc?.kind === "brilliancy" && inc.phase === "open";
  const afterFight = fight.endedAt !== null && now < fight.endedAt + WIN_AFTERMATH_MS;
  const hold = paused || fightOn || puzzleOpen || afterFight;
  const current = state.ceremonies[0] ?? null;
  const showingCard = current !== null && current.kind === "million" && victoryOf === current;
  const playing = current && !hold && !showingCard ? current : null;

  const done = useRef<Ceremony | null>(null);
  const finish = useCallback(
    (c: Ceremony) => {
      if (c.kind === "million") {
        setVictoryOf(c);
        return;
      }
      if (done.current === c) return;
      done.current = c;
      dispatch({ type: "ceremonyDone" });
    },
    [dispatch],
  );
  const keepPlaying = () => {
    if (!current || done.current === current) return;
    done.current = current;
    dispatch({ type: "ceremonyDone" });
  };

  const live = useRef({ settings: state.settings, finish });
  useEffect(() => {
    live.current = { settings: state.settings, finish };
  });

  // The sound once per ceremony; the particles each time it is on screen (Strict Mode runs the
  // effect twice in development: the cleanup cancels the first run's timers, the second run
  // schedules them again).
  const sounded = useRef<Ceremony | null>(null);
  useEffect(() => {
    const c = playing;
    if (!c) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const first = sounded.current !== c;
    sounded.current = c;
    if (first) playSfx(c.kind === "milestone" ? "title" : "ceremony", live.current.settings);
    if (c.kind === "million") timers.push(setTimeout(() => playSfx("title", live.current.settings), 1300));
    const stop = celebrateFactory(c.kind, fx);
    return () => {
      stop();
      timers.forEach(clearTimeout);
    };
  }, [playing, fx]);

  // The timer that ends it, and the skipping key.
  useEffect(() => {
    const c = playing;
    if (!c) return;
    const timer = setTimeout(() => live.current.finish(c), FACTORY_CEREMONY_MS[c.kind]);
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      e.preventDefault();
      e.stopPropagation();
      live.current.finish(c);
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [playing]);

  if (showingCard && !paused) return <VictoryCard state={state} onKeepPlaying={keepPlaying} />;
  if (!playing) return null;
  const still = state.settings.reducedMotion || prefersReducedMotion();
  return (
    <div
      className={`ig-cer ${still ? "ig-cer-still" : ""}`}
      role="status"
      aria-live="polite"
      aria-label="Celebration: click or press any key to continue"
      data-testid="factory-ceremony"
      data-kind={playing.kind}
      onClick={() => finish(playing)}
    >
      <CeremonyContent key={playing.id} ceremony={playing} still={still} />
      <span className="ig-cer-hint">Click or press any key</span>
    </div>
  );
});
