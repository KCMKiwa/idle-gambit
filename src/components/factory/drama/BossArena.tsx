"use client";

// The boss arena (SPEC §13.3, §13.4): a full-stage overlay while `state.boss.fight` exists, and a
// short aftermath when it ends (won: the king topples and the boss bows out, then the arena closes
// and LEAGUE UP follows; lost: the boss laughs until "Back to the hall"). Everything it shows comes
// from `bossView`; what happened between two renders (a hit landed, a CHECK! opened, a check was
// missed or parried, the fight ended) is found while rendering (the "adjust state when a prop
// changes" pattern) and kept as a numbered beat; sounds and particles run in an effect per beat.
// Countdowns move with the root's ticks (about ten a second) and the fuse's CSS transition, so a
// paused game (no ticks) freezes them.
import { memo, useEffect, useEffectEvent, useRef, useState } from "react";
import {
  CHECK_BLOCK_MS,
  bossView,
  formatNumber,
  leagueName,
  type BossId,
  type BossView,
  type FactoryState,
} from "@/lib/factory";
import type { Move } from "@/lib/chess";
import type { Exercise } from "@/lib/puzzles";
import { playSfx, type SfxName } from "@/lib/sfx";
import { Character, Icon, PieceSprite, RIVAL_CHARACTERS, FACTORY_PIECE_TYPE, type Mood } from "@/components/art";
import { useFx } from "@/components/fx";
import { Board } from "@/components/training/Board";
import { revealMove, type Reveal } from "@/components/training/exercise";
import { CheckAlarm, Fuse, HitPips, MiniBoard, RecipeRow } from "../art";
import type { DramaProps } from "./contracts";
import { FINAL_MOVE_LINE, LOSS_LINE, bossLine, type BossMoment } from "./lines";
import { MateInOne } from "./MateInOne";
import { FUSE_URGENT_MS, POP_MS, WIN_AFTERMATH_MS, isTypingTarget, puzzleSeedOf, secondsLeft } from "./shared";

/** What changes between renders and makes the boss react (primitive fields only). */
interface Snap {
  /** The fight's identity: its start time. */
  id: number;
  league: number;
  hitsLeft: number;
  missed: number;
  blocked: number;
  phase: BossView["phase"];
  check: boolean;
}

interface Beat {
  seq: number;
  moment: BossMoment;
  /** Game clock when it happened. */
  at: number;
}

interface End {
  result: "won" | "lost";
  at: number;
  view: BossView;
  league: number;
  /** The Champion's mating move, shown on the real board. */
  final: Reveal | null;
  dismissed: boolean;
}

interface Memory {
  snap: Snap | null;
  /** The view at the last change (what the aftermath shows). */
  view: BossView | null;
  beat: Beat;
  hitKey: number;
  healKey: number;
  /** Board shakes: a landing strike or a CHECK!. */
  shakeKey: number;
  /** Screen shakes: a missed check. */
  quakeKey: number;
  blockAt: number | null;
  missAt: number | null;
  end: End | null;
}

const NEARLY_HITS = 2;
/** Pips of 12×12 at scale 2 with a 2 px gap: more than ten wrap into two even rows. */
const pipRowWidth = (hits: number) => Math.ceil(hits / (hits > 10 ? 2 : 1)) * 26;

function snapOf(state: FactoryState, view: BossView | null): Snap | null {
  const fight = state.boss.fight;
  if (!fight || !view) return null;
  return {
    id: fight.startedAt,
    league: fight.league,
    hitsLeft: view.hitsLeft,
    missed: view.missed,
    blocked: view.blocked,
    phase: view.phase,
    check: view.check !== null,
  };
}

function sameSnap(a: Snap | null, b: Snap | null): boolean {
  if (a === null || b === null) return a === b;
  return (
    a.id === b.id &&
    a.league === b.league &&
    a.hitsLeft === b.hitsLeft &&
    a.missed === b.missed &&
    a.blocked === b.blocked &&
    a.phase === b.phase &&
    a.check === b.check
  );
}

function initialMemory(snap: Snap | null, view: BossView | null, now: number): Memory {
  return {
    snap,
    view,
    beat: { seq: 0, moment: "start", at: now },
    hitKey: 0,
    healKey: 0,
    shakeKey: 0,
    quakeKey: 0,
    blockAt: null,
    missAt: null,
    end: null,
  };
}

/** The next memory after the fight changed from `m.snap` to `snap`. */
function advance(
  m: Memory,
  snap: Snap | null,
  view: BossView | null,
  league: number,
  now: number,
  final: { fightId: number; reveal: Reveal } | null,
): Memory {
  const beat = (moment: BossMoment): Beat => ({ seq: m.beat.seq + 1, moment, at: now });
  const prev = m.snap;
  if (!snap || !view) {
    if (!prev || !m.view) return { ...m, snap: null };
    const won = league > prev.league;
    const lastView: BossView = won ? { ...m.view, hitsLeft: 0, strikeInAir: false, check: null } : { ...m.view, check: null, strikeInAir: false };
    return {
      ...m,
      snap: null,
      beat: beat(won ? "defeat" : "victory"),
      hitKey: won ? m.hitKey + 1 : m.hitKey,
      end: {
        result: won ? "won" : "lost",
        at: now,
        view: lastView,
        league: prev.league,
        final: won && final && final.fightId === prev.id ? final.reveal : null,
        dismissed: false,
      },
    };
  }
  if (!prev || prev.id !== snap.id) return { ...initialMemory(snap, view, now), beat: beat("start"), hitKey: m.hitKey, healKey: m.healKey };
  const next: Memory = { ...m, snap, view };
  if (prev.phase === "fight" && snap.phase === "finalMove") {
    next.hitKey += 1;
    next.beat = beat("finalMove");
  } else if (prev.phase === "finalMove" && snap.phase === "fight") {
    next.healKey += 1;
    next.quakeKey += 1;
    next.beat = beat("finalWrong");
  } else if (snap.missed > prev.missed) {
    next.healKey += 1;
    next.quakeKey += 1;
    next.missAt = now;
    next.beat = beat("missed");
  } else if (snap.hitsLeft < prev.hitsLeft) {
    next.hitKey += 1;
    next.shakeKey += 1;
    next.beat = beat(snap.hitsLeft <= NEARLY_HITS ? "nearly" : "hit");
  } else if (snap.check && !prev.check) {
    next.shakeKey += 1;
    next.beat = beat("check");
  } else if (snap.blocked > prev.blocked) {
    next.blockAt = now;
    next.beat = beat("blocked");
  }
  return next;
}

const MOOD: Readonly<Record<BossMoment, Mood>> = {
  start: "happy",
  check: "angry",
  hit: "sad",
  nearly: "sad",
  missed: "happy",
  blocked: "angry",
  finalMove: "idle",
  finalWrong: "happy",
  victory: "happy",
  defeat: "sad",
  freed: "angry",
};

const SOUND: Partial<Record<BossMoment, SfxName>> = {
  check: "check",
  hit: "capture",
  nearly: "capture",
  missed: "heartBreak",
  blocked: "correct",
  finalMove: "brilliant",
  finalWrong: "wrong",
  victory: "wrong",
  defeat: "mate",
};

/** The boss, large, with a speech bubble over him. */
function BossSide({ bossId, name, league, moment, speech, seq }: { bossId: BossId; name: string; league: number; moment: BossMoment; speech: string; seq: number }) {
  const mood = MOOD[moment];
  const motion = moment === "defeat" ? "ig-duel-bow" : `ig-duel-mood-${mood}`;
  return (
    <div className="ig-dr-boss">
      <p key={`s${seq}`} className="ig-dr-bubble" data-testid="boss-speech" aria-live="polite">
        {speech}
      </p>
      <span key={`c${seq}`} className={`ig-duel-char ${motion}`} data-testid="boss-character" data-mood={mood}>
        <Character character={bossId} mood={mood} scale={7} flip={RIVAL_CHARACTERS[bossId].piece === "n"} label={name} />
      </span>
      <div className="ig-dr-nameplate">
        <span className="ig-heading text-[22px] leading-tight">{name}</span>
        <span className="text-[15px] text-muted">Boss of the {leagueName(league)}</span>
      </div>
    </div>
  );
}

/** The fight is a full-stage overlay; it returns null when there is no fight and no aftermath. */
export const BossArena = memo(function BossArena({ state, dispatch, now, clock, paused }: DramaProps) {
  const fx = useFx();
  const liveView = bossView(state);
  const snap = snapOf(state, liveView);
  const [final, setFinal] = useState<{ fightId: number; reveal: Reveal } | null>(null);
  const [memory, setMemory] = useState<Memory>(() => initialMemory(snap, liveView, now));
  const [confirmLeave, setConfirmLeave] = useState<number | null>(null);

  let m = memory;
  if (!sameSnap(memory.snap, snap)) {
    m = advance(memory, snap, liveView, state.league, now, final);
    setMemory(m);
  }

  const end = m.end && !m.end.dismissed && (m.end.result === "lost" || now < m.end.at + WIN_AFTERMATH_MS) && !liveView ? m.end : null;
  const view = liveView ?? end?.view ?? null;
  const fightId = snap?.id ?? null;

  // Sounds and particles once per beat (not while paused; Strict Mode runs effects twice).
  const played = useRef(0);
  const settingsRef = useRef(state.settings);
  const pausedRef = useRef(paused);
  const arenaRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    settingsRef.current = state.settings;
    pausedRef.current = paused;
  });
  const beat = m.beat;
  useEffect(() => {
    if (beat.seq === 0 || played.current >= beat.seq) return;
    played.current = beat.seq;
    if (pausedRef.current) return;
    const sound = SOUND[beat.moment];
    if (sound) playSfx(sound, settingsRef.current);
    if (beat.moment === "missed" || beat.moment === "finalWrong") fx.shake(2);
    if (beat.moment === "defeat") {
      const board = arenaRef.current?.querySelector('[data-testid="arena-board"]');
      if (board) fx.burst(board, "sparkle", { count: 30 });
    }
  }, [beat, fx]);

  const strike = () => {
    if (paused || !liveView?.canStrike) return;
    dispatch({ type: "bossStrike", now: clock() });
    playSfx("move", state.settings);
  };
  const block = () => {
    if (paused || !liveView?.canBlock) return;
    dispatch({ type: "bossBlock", now: clock() });
  };
  const leave = () => {
    if (paused || !liveView) return;
    setConfirmLeave(null);
    dispatch({ type: "bossLeave", now: clock() });
  };
  const onFinalAnswer = (correct: boolean, move: Move, ex: Exercise) => {
    if (paused || fightId === null) return;
    if (correct) {
      setFinal({ fightId, reveal: revealMove(ex, move, "good", false, fightId + 1) });
      dispatch({ type: "finalMove", correct: true, now: clock() });
    } else {
      // The Champion's reaction (sound, shake, line) follows the healed pips as a beat.
      dispatch({ type: "finalMove", correct: false, now: clock() });
    }
  };

  // Space strikes, B blocks (only while the fight runs and the game is not paused).
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (!liveView || liveView.phase !== "fight" || paused || isTypingTarget(e.target)) return;
    const isSpace = e.code === "Space" || e.key === " ";
    const isBlock = e.key === "b" || e.key === "B";
    if (!isSpace && !isBlock) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.repeat) return;
    if (isSpace) strike();
    else block();
  });
  const active = liveView !== null;
  useEffect(() => {
    if (!active) return;
    const handler = (e: KeyboardEvent) => onKey(e);
    window.addEventListener("keydown", handler, true);
    return () => window.removeEventListener("keydown", handler, true);
  }, [active]);

  if (!view) return null;

  const moment = beat.moment;
  const line = bossLine(view.bossId, moment, beat.seq + (fightId ?? end?.at ?? 0));
  // Lost fight: the boss laughs.
  const speech = moment === "victory" ? `Ha ha ha! ${line}` : line;
  const fightLeague = snap?.league ?? end?.league ?? state.league;
  const final1 = view.phase === "finalMove" && !end;
  const urgent = !final1 && view.fuseLeftMs < FUSE_URGENT_MS;
  const showMiss = m.missAt !== null && now < m.missAt + POP_MS && !end;
  const showBlock = m.blockAt !== null && now < m.blockAt + POP_MS && !end;
  const quake = m.quakeKey > 0 ? (m.quakeKey % 2 === 1 ? "ig-dr-quake-a" : "ig-dr-quake-b") : "";
  const shake = m.shakeKey > 0 ? (m.shakeKey % 2 === 1 ? "ig-dr-shake-a" : "ig-dr-shake-b") : "";
  const leaving = confirmLeave !== null && confirmLeave === fightId;

  let reason: string | null = null;
  if (!end && !final1) {
    if (view.check) reason = "Block the check first!";
    else if (view.strikeInAir) reason = "Strike in the air…";
    else if (view.strikesInStock < 1) reason = "Not enough pieces for a strike.";
  }

  return (
    <div
      ref={arenaRef}
      className={`ig-dr-arena ${quake}`}
      role="dialog"
      aria-modal="true"
      aria-label={`Boss fight: ${view.name}`}
      data-testid="boss-arena"
      data-phase={end ? end.result : view.phase}
      data-beat={`${beat.seq}:${beat.moment}`}
    >
      <header className="ig-dr-top">
        <span className="ig-heading text-[26px] leading-none whitespace-nowrap">BOSS FIGHT</span>
        <div className="ig-dr-fuse">
          <Icon name="hourglass" scale={2} />
          <Fuse fraction={end?.result === "lost" ? 0 : view.fuseFraction} urgent={urgent} label="Fuse" />
          <span className={`ig-dr-seconds ${urgent ? "text-bad" : "text-text"}`} data-testid="fuse-seconds">
            {end?.result === "lost" ? "0 s" : `${secondsLeft(view.fuseLeftMs)} s`}
          </span>
          {final1 ? <span className="text-[15px] text-muted whitespace-nowrap">fuse stopped</span> : null}
          {showMiss ? (
            <span key={`miss${m.missAt}`} className="ig-dr-pop ig-dr-pop-bad ig-dr-minus" data-testid="fuse-loss">
              −5 s
            </span>
          ) : null}
        </div>
      </header>

      <div className="ig-dr-main">
        <BossSide bossId={view.bossId} name={view.name} league={fightLeague} moment={moment} speech={speech} seq={beat.seq} />

        <div className="ig-dr-centre">
          {final1 && fightId !== null ? (
            <div className="ig-dr-final" data-testid="final-move">
              <p className="ig-heading text-center text-[22px] leading-tight">{FINAL_MOVE_LINE}</p>
              <p className="text-center text-[17px] text-text">White to move: mate in one</p>
              <div className="ig-dr-final-board">
                <MateInOne
                  key={view.strikes}
                  seed={puzzleSeedOf(view.puzzleSeed, view.strikes)}
                  onAnswer={onFinalAnswer}
                  locked={paused}
                  label="The final move"
                />
              </div>
            </div>
          ) : end?.final ? (
            <div className="ig-dr-final" data-testid="final-move-played">
              <p className="ig-heading text-center text-[26px] leading-tight">CHECKMATE!</p>
              <div className="ig-dr-final-board">
                <Board position={end.final.position} lastMove={end.final.lastMove} ring={end.final.ring} motion={end.final.motion} label="The final move" />
              </div>
            </div>
          ) : (
            <>
              <HitPips
                total={view.maxHits}
                left={view.hitsLeft}
                hitKey={m.hitKey}
                healKey={m.healKey}
                className="ig-dr-pips"
                style={{ maxWidth: pipRowWidth(view.maxHits) }}
              />
              <span className="text-[15px] text-muted" data-testid="hits-left">
                {end ? "\u00a0" : view.hitsLeft === 1 ? "1 hit to go" : `${view.hitsLeft} hits to go`}
              </span>
              <div className={`ig-dr-boardwrap ${shake}`} data-testid="arena-board">
                <MiniBoard
                  size={240}
                  league={fightLeague}
                  recipe={view.strikeCost}
                  progress={view.strikeInAir ? view.strikeProgress : 0}
                  mateKey={end?.result === "won" ? end.at : undefined}
                  idle={!view.strikeInAir && !end}
                  label={`${view.name}'s king`}
                />
              </div>
              <div className="ig-dr-under">
                {view.check && !end ? (
                  <button type="button" className="ig-btn ig-btn-bad ig-dr-block" onClick={block} disabled={paused} data-testid="block-button">
                    BLOCK <span className="ig-dr-key">B</span>
                  </button>
                ) : showBlock ? (
                  <span key={`block${m.blockAt}`} className="ig-dr-pop ig-dr-pop-good" role="status" data-testid="parried">
                    Parried!
                  </span>
                ) : view.strikeInAir && !end ? (
                  <span className="text-[17px] text-brass">Strike in the air…</span>
                ) : null}
              </div>
            </>
          )}
        </div>

        <div className="ig-dr-side">
          {end ? (
            <EndPanel end={end} onBack={() => setMemory({ ...m, end: { ...end, dismissed: true } })} paused={paused} />
          ) : (
            <>
              <div className="ig-panel ig-dr-card">
                <span className="text-[15px] text-muted">One strike costs</span>
                <RecipeRow recipe={view.strikeCost} missing={view.strikeMissing} scale={2} />
                <div className="ig-dr-stockline">
                  <span className="ig-dr-big" data-testid="strikes-in-stock">
                    {formatNumber(view.strikesInStock)}
                  </span>
                  <span className="text-[17px] text-text">strikes in stock</span>
                </div>
                <ul className="ig-dr-stock" aria-label="Stock">
                  {view.strikeStock.map((row) => (
                    <li key={row.piece} className={row.short ? "text-bad" : "text-text"} data-piece={row.piece} data-short={row.short || undefined}>
                      <PieceSprite type={FACTORY_PIECE_TYPE[row.piece]} color="w" scale={1} />
                      <span className="tabular-nums">{formatNumber(row.stock)}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <button
                type="button"
                className="ig-btn ig-btn-brass ig-dr-strike"
                onClick={strike}
                disabled={paused || !view.canStrike}
                aria-describedby="ig-dr-strike-reason"
                data-testid="strike-button"
              >
                STRIKE <span className="ig-dr-key">Space</span>
              </button>
              <p id="ig-dr-strike-reason" className="ig-dr-reason" data-testid="strike-reason">
                {reason ?? (final1 ? "Play the last move on the board." : "")}
              </p>
              <div className="ig-dr-leave">
                {leaving ? (
                  <div className="ig-dr-confirm" role="group" aria-label="Leave the fight?">
                    <span className="text-[15px] text-text">Leave? The fight counts as lost.</span>
                    <span className="flex gap-2">
                      <button type="button" className="ig-btn ig-btn-sm ig-btn-bad" onClick={leave} disabled={paused}>
                        Leave
                      </button>
                      <button type="button" className="ig-btn ig-btn-sm" onClick={() => setConfirmLeave(null)} disabled={paused}>
                        Stay
                      </button>
                    </span>
                  </div>
                ) : (
                  <button type="button" className="ig-dr-textbtn" onClick={() => setConfirmLeave(fightId)} disabled={paused}>
                    Leave the fight
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      <CheckAlarm active={!!view.check && !end && !paused} msLeft={view.check?.msLeft ?? 0} totalMs={CHECK_BLOCK_MS} position="absolute" />

      {paused ? (
        <div className="ig-dr-veil" data-testid="arena-paused">
          <span className="ig-heading text-[40px]">Paused</span>
        </div>
      ) : null}
    </div>
  );
});

function EndPanel({ end, onBack, paused }: { end: End; onBack: () => void; paused: boolean }) {
  if (end.result === "won") {
    return (
      <div className="ig-panel ig-dr-card ig-dr-endcard" data-testid="arena-won">
        <span className="ig-heading text-[30px] leading-tight text-good">Beaten!</span>
        <span className="text-[17px] text-text">{end.view.name} is out of the way.</span>
      </div>
    );
  }
  return (
    <div className="ig-panel ig-dr-card ig-dr-endcard" data-testid="arena-lost">
      <span className="ig-heading text-[30px] leading-tight text-bad">Fight lost</span>
      <span className="text-[20px] leading-snug text-text">{LOSS_LINE}</span>
      <span className="text-[15px] text-muted">The pieces you spent are gone.</span>
      <button type="button" className="ig-btn ig-btn-brass ig-btn-lg" onClick={onBack} disabled={paused} autoFocus>
        Back to the hall
      </button>
    </div>
  );
}
