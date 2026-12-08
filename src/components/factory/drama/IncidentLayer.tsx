"use client";

// The Brilliancy puzzle of version 4 (SPEC §15.7): once the player opened the "!!" on the board (a
// hit on its square, or `brilliancyOpen`), a mate in one in a dialog with its fuse and reward; the
// answer is `brilliancyResult`. The Golden Knight and the Blunder are drawn by the board itself
// (`boardView().marker`). Timing comes from `incidentView` and the game clock (`now`), so nothing
// runs while the game is paused. Nothing shows during a boss fight or while paused.
import { memo, useEffect, useRef, useState } from "react";
import { incidentView } from "@/lib/factory";
import type { Move } from "@/lib/chess";
import { playSfx } from "@/lib/sfx";
import { Icon } from "@/components/art";
import { useFx } from "@/components/fx";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Fuse } from "../art";
import type { DramaProps } from "./contracts";
import { MateInOne } from "./MateInOne";
import { BRILLIANCY_FAILED_MS, BRILLIANCY_SOLVED_MS, FUSE_URGENT_MS, mateCounterTarget, secondsLeft } from "./shared";
import { formatAmount } from "../view";

// ----- Brilliancy ---------------------------------------------------------------------------

interface BrilliancyEnd {
  /** The puzzle's start time (its identity). */
  startedAt: number;
  seed: number;
  solved: boolean;
  /** Game clock of the result. */
  at: number;
  rewardMates: number;
  rewardGold: number;
  dismissed: boolean;
}

function BrilliancyModal({
  seed,
  msLeft,
  totalMs,
  rewardMates,
  rewardGold,
  end,
  paused,
  onAnswer,
  onGiveUp,
  onClose,
}: {
  seed: number;
  msLeft: number;
  /** The puzzle's full time (Knight nodes lengthen it). */
  totalMs: number;
  rewardMates: number;
  rewardGold: number;
  end: BrilliancyEnd | null;
  paused: boolean;
  onAnswer: (correct: boolean, move: Move, root: HTMLElement | null) => void;
  onGiveUp: () => void;
  onClose: () => void;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const urgent = msLeft < FUSE_URGENT_MS;
  return (
    <Modal
      title="Brilliancy!"
      size="lg"
      icon={<Icon name="brilliancy" scale={2} />}
      footer={
        end ? (
          <Button variant="primary" onClick={onClose}>
            {end.solved ? "Continue" : "Close"}
          </Button>
        ) : (
          <Button onClick={onGiveUp} disabled={paused}>
            Close
          </Button>
        )
      }
    >
      <div className="ig-dr-brill" data-testid="brilliancy-modal">
        <div className="ig-dr-brill-side">
          <p className="ig-heading text-[22px] leading-tight">White to move: mate in one</p>
          <p className="text-[17px] text-text" data-testid="brilliancy-reward">
            Reward: <span className="text-good">+{formatAmount(rewardMates)} {rewardMates === 1 ? "checkmate" : "checkmates"}</span>
            {rewardGold > 0 ? <span className="text-muted"> and {formatAmount(rewardGold)} gold</span> : null}
          </p>
          {end ? null : (
            <div className="ig-dr-fuse ig-dr-fuse-small">
              <Icon name="hourglass" scale={2} />
              <Fuse fraction={msLeft / Math.max(1, totalMs)} urgent={urgent} label="Puzzle time" />
              <span className={`ig-dr-seconds ${urgent ? "text-bad" : "text-text"}`} data-testid="brilliancy-seconds">
                {secondsLeft(msLeft)} s
              </span>
            </div>
          )}
          <div className="ig-dr-brill-result" aria-live="polite">
            {end ? (
              end.solved ? (
                <span className="text-[20px] text-good" data-testid="brilliancy-solved">
                  Solved! +{formatAmount(end.rewardMates)} {end.rewardMates === 1 ? "checkmate" : "checkmates"}
                </span>
              ) : (
                <span className="text-[20px] text-text" data-testid="brilliancy-failed">
                  Not this time.
                </span>
              )
            ) : (
              <span className="text-[15px] text-muted">Click a white piece, then its square.</span>
            )}
          </div>
        </div>
        <div ref={boxRef} className="ig-dr-brill-board">
          <MateInOne seed={seed} locked={paused || end !== null} label="Brilliancy puzzle" onAnswer={(c, mv) => onAnswer(c, mv, boxRef.current)} />
        </div>
      </div>
    </Modal>
  );
}

// ----- the layer ----------------------------------------------------------------------------

interface Track {
  /** Open Brilliancy puzzle (its start time), or null. */
  openKey: number | null;
  openSeed: number;
  openReward: number;
  openGold: number;
}

export const IncidentLayer = memo(function IncidentLayer({ state, dispatch, now, clock, paused }: DramaProps) {
  const fx = useFx();
  const view = incidentView(state);
  const fight = state.boss.fight !== null;
  const open = view && view.kind === "brilliancy" && view.phase === "open" ? view : null;
  const [brill, setBrill] = useState<BrilliancyEnd | null>(null);
  const [track, setTrack] = useState<Track>({
    openKey: open?.startedAt ?? null,
    openSeed: open?.puzzleSeed ?? 0,
    openReward: open?.rewardMates ?? 0,
    openGold: open?.rewardGold ?? 0,
  });

  // What changed since the last render: a puzzle that ran out.
  const openKey = open?.startedAt ?? null;
  if (track.openKey !== openKey) {
    const next: Track = {
      openKey,
      openSeed: open?.puzzleSeed ?? track.openSeed,
      openReward: open?.rewardMates ?? track.openReward,
      openGold: open?.rewardGold ?? track.openGold,
    };
    if (track.openKey !== null && openKey !== track.openKey && brill?.startedAt !== track.openKey) {
      // The puzzle closed without an answer from here: the time ran out.
      setBrill({ startedAt: track.openKey, seed: track.openSeed, solved: false, at: now, rewardMates: track.openReward, rewardGold: track.openGold, dismissed: false });
    }
    setTrack(next);
  }

  // The FX and sounds of a result run from the click; the time-out sound runs here once.
  const settingsRef = useRef(state.settings);
  useEffect(() => {
    settingsRef.current = state.settings;
  });
  const failedKey = brill && !brill.solved ? brill.startedAt : null;
  const failSounded = useRef<number | null>(null);
  useEffect(() => {
    if (failedKey === null || failSounded.current === failedKey) return;
    failSounded.current = failedKey;
    playSfx("wrong", settingsRef.current);
  }, [failedKey]);

  if (paused || fight) return null;

  const answer = (correct: boolean, _move: Move, root: HTMLElement | null) => {
    if (!open) return;
    const t = clock();
    setBrill({ startedAt: open.startedAt, seed: open.puzzleSeed, solved: correct, at: now, rewardMates: open.rewardMates, rewardGold: open.rewardGold, dismissed: false });
    dispatch({ type: "brilliancyResult", solved: correct, now: t });
    if (correct) {
      playSfx("brilliant", state.settings);
      if (root) {
        fx.stamp(root, "BRILLIANT!!", "brass");
        fx.floatText(root, `+${formatAmount(open.rewardMates)}`, "good");
        fx.coins(root, mateCounterTarget(), 8, {
          onLand: (i) => {
            if (i % 2 === 0) playSfx("coin", settingsRef.current, { step: i });
          },
        });
      }
    }
  };
  const giveUp = () => {
    if (!open) return;
    setBrill({ startedAt: open.startedAt, seed: open.puzzleSeed, solved: false, at: now, rewardMates: open.rewardMates, rewardGold: open.rewardGold, dismissed: false });
    dispatch({ type: "brilliancyResult", solved: false, now: clock() });
  };
  const closeResult = () => {
    if (brill) setBrill({ ...brill, dismissed: true });
  };

  const brillEnd =
    brill && !brill.dismissed && !open && now < brill.at + (brill.solved ? BRILLIANCY_SOLVED_MS : BRILLIANCY_FAILED_MS) ? brill : null;

  if (open) {
    return (
      <BrilliancyModal
        key={open.startedAt}
        seed={open.puzzleSeed}
        msLeft={open.msLeft}
        totalMs={open.totalMs}
        rewardMates={open.rewardMates}
        rewardGold={open.rewardGold}
        end={null}
        paused={paused}
        onAnswer={answer}
        onGiveUp={giveUp}
        onClose={closeResult}
      />
    );
  }
  if (brillEnd) {
    return (
      <BrilliancyModal
        key={brillEnd.startedAt}
        seed={brillEnd.seed}
        msLeft={0}
        totalMs={1}
        rewardMates={brillEnd.rewardMates}
        rewardGold={brillEnd.rewardGold}
        end={brillEnd}
        paused={paused}
        onAnswer={() => {}}
        onGiveUp={closeResult}
        onClose={closeResult}
      />
    );
  }
  return null;
});
