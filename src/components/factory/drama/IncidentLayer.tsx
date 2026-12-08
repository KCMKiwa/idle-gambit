"use client";

// The incidents (SPEC §13.3, from league 2 on): the Golden Knight hopping across the hall, the
// Brilliancy puzzle once the player opened it from its board (`brilliancyOpen` is dispatched by
// the main screen), and the boss's announcement of a Zugzwang (the frozen workshop itself is drawn
// by the workshop column). Positions and timing come from `incidentView` and the game clock
// (`now`), so nothing moves while the game is paused. Nothing shows during a boss fight or while
// paused.
import { memo, useEffect, useMemo, useRef, useState } from "react";
import {
  blitzView,
  incidentView,
  type BossId,
  type IncidentView,
} from "@/lib/factory";
import type { Move } from "@/lib/chess";
import { mulberry32 } from "@/lib/puzzles";
import { playSfx } from "@/lib/sfx";
import { Character, Icon, PIECE_SPRITES, RIVAL_CHARACTERS, Sprite } from "@/components/art";
import { useFx } from "@/components/fx";
import { GOLD_PIECE_PALETTE, knightRoute } from "@/components/scene/GoldenKnight";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Fuse, useReducedMotion } from "../art";
import type { DramaProps } from "./contracts";
import { bossLine } from "./lines";
import { MateInOne } from "./MateInOne";
import {
  BRILLIANCY_FAILED_MS,
  BRILLIANCY_SOLVED_MS,
  FREED_LINE_MS,
  FUSE_URGENT_MS,
  ZUGZWANG_INTRO_MS,
  mateCounterTarget,
  secondsLeft,
} from "./shared";
import { formatAmount } from "../view";

/** The hall on the 1280×720 stage, where the Golden Knight hops (centre column). */
export const HALL_FIELD = { left: 400, top: 96, width: 540, height: 560 } as const;
const KNIGHT_SCALE = 4;
const KNIGHT_SIZE = 16 * KNIGHT_SCALE;
const KNIGHT_HOPS = 9;
const GOLD_SPARKS = ["#ffc94a", "#ffdb7a", "#fff4dc", "#ffffff"];

// ----- Golden Knight -----------------------------------------------------------------------

function GoldenKnightIncident({
  view,
  now,
  factor,
  onCatch,
}: {
  view: Extract<IncidentView, { kind: "goldenKnight" }>;
  now: number;
  /** Blitz's production factor (Knight nodes raise it). */
  factor: number;
  onCatch: (el: HTMLElement) => void;
}) {
  const still = useReducedMotion();
  const route = useMemo(
    () => knightRoute(mulberry32(view.startedAt >>> 0), HALL_FIELD.width, HALL_FIELD.height, KNIGHT_SIZE, KNIGHT_HOPS),
    [view.startedAt],
  );
  const total = Math.max(1, now - view.startedAt + view.msLeft);
  const hops = route.length - 1;
  const hop = still ? 0 : Math.min(hops, Math.floor((now - view.startedAt) / (total / (hops + 0.5))));
  const pos = still ? { x: (HALL_FIELD.width - KNIGHT_SIZE) / 2, y: (HALL_FIELD.height - KNIGHT_SIZE) / 2 } : route[hop];
  const facingRight = route[route.length - 1].x > route[0].x;
  return (
    <div className="ig-dr-hall" style={HALL_FIELD} data-testid="golden-field">
      <button
        type="button"
        aria-label={`Golden Knight: click for Blitz ×${factor}`}
        data-testid="golden-knight"
        data-hop={hop}
        className={`ig-golden ${still ? "ig-golden-still" : ""}`}
        style={{ position: "absolute", left: 0, top: 0, transform: `translate(${Math.round(pos.x)}px, ${Math.round(pos.y)}px)` }}
        onClick={(e) => onCatch(e.currentTarget)}
      >
        <span key={still ? "still" : `hop${hop}`} className={still ? "ig-golden-blink" : "ig-golden-hop"}>
          <Sprite sprite={PIECE_SPRITES.n} palette={GOLD_PIECE_PALETTE} scale={KNIGHT_SCALE} halo="#fff4dc" flip={facingRight} />
        </span>
      </button>
    </div>
  );
}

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

// ----- Zugzwang -----------------------------------------------------------------------------

function BossCallout({ bossId, text, testId }: { bossId: BossId; text: string; testId: string }) {
  return (
    <div className="ig-dr-callout" data-testid={testId} role="status">
      <span className="ig-dr-callout-char">
        <Character character={bossId} mood="happy" scale={4} flip={RIVAL_CHARACTERS[bossId].piece === "n"} />
      </span>
      <p className="ig-dr-bubble ig-dr-bubble-left">{text}</p>
    </div>
  );
}

// ----- the layer ----------------------------------------------------------------------------

interface Track {
  /** Open Brilliancy puzzle (its start time), or null. */
  openKey: number | null;
  openSeed: number;
  openReward: number;
  openGold: number;
  /** The Zugzwang on screen: its start, end and boss. */
  zug: { startedAt: number; endsAt: number; bossId: BossId } | null;
  /** The player broke a Zugzwang early: the boss's line until `at + FREED_LINE_MS`. */
  freed: { bossId: BossId; at: number; n: number } | null;
}

export const IncidentLayer = memo(function IncidentLayer({ state, dispatch, now, clock, paused }: DramaProps) {
  const fx = useFx();
  const view = incidentView(state);
  const fight = state.boss.fight !== null;
  const open = view && view.kind === "brilliancy" && view.phase === "open" ? view : null;
  const zug = view && view.kind === "zugzwang" ? view : null;
  const [brill, setBrill] = useState<BrilliancyEnd | null>(null);
  const [track, setTrack] = useState<Track>({
    openKey: open?.startedAt ?? null,
    openSeed: open?.puzzleSeed ?? 0,
    openReward: open?.rewardMates ?? 0,
    openGold: open?.rewardGold ?? 0,
    zug: zug ? { startedAt: zug.startedAt, endsAt: now + zug.msLeft, bossId: zug.bossId } : null,
    freed: null,
  });

  // What changed since the last render: a puzzle that ran out, a Zugzwang that was broken early.
  const openKey = open?.startedAt ?? null;
  const zugKey = zug?.startedAt ?? null;
  if (track.openKey !== openKey || (track.zug?.startedAt ?? null) !== zugKey) {
    const next: Track = {
      ...track,
      openKey,
      openSeed: open?.puzzleSeed ?? track.openSeed,
      openReward: open?.rewardMates ?? track.openReward,
      openGold: open?.rewardGold ?? track.openGold,
      zug: zug ? { startedAt: zug.startedAt, endsAt: now + zug.msLeft, bossId: zug.bossId } : null,
    };
    if (track.openKey !== null && openKey !== track.openKey && brill?.startedAt !== track.openKey) {
      // The puzzle closed without an answer from here: the time ran out.
      setBrill({ startedAt: track.openKey, seed: track.openSeed, solved: false, at: now, rewardMates: track.openReward, rewardGold: track.openGold, dismissed: false });
    }
    // (A boss fight also clears the incident: that is no break-free.)
    if (track.zug && zugKey !== track.zug.startedAt && now < track.zug.endsAt && !fight) {
      next.freed = { bossId: track.zug.bossId, at: now, n: track.zug.startedAt };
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

  const catchKnight = (el: HTMLElement) => {
    dispatch({ type: "goldenKnightCatch", now: clock() });
    playSfx("golden", state.settings);
    const r = el.getBoundingClientRect();
    const at = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    fx.burst(at, "sparkle", { colors: GOLD_SPARKS, count: 36 });
    fx.flash("#ffdb7a");
    fx.stamp(at, `BLITZ ×${blitzView(state).factor}`, "brass");
  };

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
  const freed = track.freed && !zug && now < track.freed.at + FREED_LINE_MS ? track.freed : null;
  const zugIntro = zug && now < zug.startedAt + ZUGZWANG_INTRO_MS ? zug : null;

  return (
    <>
      {view?.kind === "goldenKnight" ? <GoldenKnightIncident view={view} now={now} factor={blitzView(state).factor} onCatch={catchKnight} /> : null}
      {open ? (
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
      ) : brillEnd ? (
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
      ) : null}
      {zugIntro ? <BossCallout key={`z${zugIntro.startedAt}`} bossId={zugIntro.bossId} text={zugIntro.line} testId="zugzwang-callout" /> : null}
      {freed ? <BossCallout key={`f${freed.at}`} bossId={freed.bossId} text={bossLine(freed.bossId, "freed", freed.n)} testId="zugzwang-freed" /> : null}
    </>
  );
});
