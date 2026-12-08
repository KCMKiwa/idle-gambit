"use client";

// The boss arena (SPEC §13.3, §13.4): a full-stage overlay while `state.boss.fight` exists, and a
// short aftermath when it ends (won: the king topples and the boss bows out, then the arena closes
// and LEAGUE UP follows; lost: the boss laughs until "Back to the hall"). Three columns under the
// fuse: the boss (left), his king's board with the hit pips and the one action button (middle),
// the player's army and the fight log (right). A one-second versus card opens the fight.
// Everything it shows comes from `bossView`; what happened between two renders (a hit landed, a
// CHECK! opened, a check was missed or parried, the fight ended) is found while rendering (the
// "adjust state when a prop changes" pattern) and kept as a numbered beat; sounds and particles run
// in an effect per beat. Countdowns move with the root's ticks (about ten a second) and CSS
// transitions, so a paused game (no ticks) freezes them. Version 3.1: a CHECK! blocked by Castling
// (a "castled" flash) gets its own log line and a shield flash on the action spot; the block
// window and the burn of a missed check come from `bossView` (King nodes change them).
import { memo, useEffect, useEffectEvent, useRef, useState } from "react";
import {
  PIECE_PLURAL,
  bossView,
  leagueName,
  type BossId,
  type BossView,
  type FactoryState,
} from "@/lib/factory";
import type { Move } from "@/lib/chess";
import type { Exercise } from "@/lib/puzzles";
import { playSfx, type SfxName } from "@/lib/sfx";
import {
  Character,
  FACTORY_PALETTE,
  FACTORY_PIECE_TYPE,
  Icon,
  PieceSprite,
  RIVAL_CHARACTERS,
  Sprite,
  leagueCrest,
  type Mood,
} from "@/components/art";
import { useFx } from "@/components/fx";
import { Board } from "@/components/training/Board";
import { revealMove, type Reveal } from "@/components/training/exercise";
import { CheckAlarm, Fuse, HitPips, MiniBoard, NodeIcon } from "../art";
import type { DramaProps } from "./contracts";
import { FINAL_MOVE_LINE, LOSS_LINE, bossLine, type BossMoment } from "./lines";
import { MateInOne } from "./MateInOne";
import {
  FIGHT_LOG_LINES,
  FUSE_URGENT_MS,
  POP_MS,
  VERSUS_MS,
  WIN_AFTERMATH_MS,
  isTypingTarget,
  puzzleSeedOf,
  secondsLeft,
} from "./shared";
import { formatAmount } from "../view";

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
  /** Id of the newest "castled" flash (0: none). */
  castled: number;
}

interface Beat {
  seq: number;
  moment: BossMoment;
  /** Game clock when it happened. */
  at: number;
  /** The pip the beat touched (emptied by a hit, refilled by a miss), or -1. */
  pip: number;
  /** A sound other than the moment's own. */
  sound?: SfxName;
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

type LogTone = "good" | "bad" | "plain";

interface LogLine {
  seq: number;
  text: string;
  tone: LogTone;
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
  /** Game clock of the last CHECK! that Castling blocked. */
  castleAt: number | null;
  missAt: number | null;
  /** Fuse fraction before the last missed check (where the rope jumps back from). */
  missFrom: number;
  /** Newest first, at most `FIGHT_LOG_LINES`. */
  log: LogLine[];
  end: End | null;
}

const NEARLY_HITS = 2;
/** Pip sprites are 12×12; the arena draws them at 4× with a 2 px gap. */
const PIP_SCALE = 4;
const PIP_STEP = 12 * PIP_SCALE + 2;
/** More than ten pips wrap into two even rows. */
const pipRowWidth = (hits: number) => Math.ceil(hits / (hits > 10 ? 2 : 1)) * PIP_STEP;
/** The boss at twice his old size: 24 × 28 sprite pixels at 14 = 336 × 392 px. */
const BOSS_SCALE = 14;

/** The newest "castled" flash of the state (the lib keeps the last few). */
function castledId(state: FactoryState): number {
  let id = 0;
  for (const f of state.flashes) if (f.kind === "castled" && f.id > id) id = f.id;
  return id;
}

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
    castled: castledId(state),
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
    a.check === b.check &&
    a.castled === b.castled
  );
}

function initialMemory(snap: Snap | null, view: BossView | null, now: number, seq = 0): Memory {
  return {
    snap,
    view,
    beat: { seq, moment: "start", at: now, pip: -1 },
    hitKey: 0,
    healKey: 0,
    shakeKey: 0,
    quakeKey: 0,
    blockAt: null,
    castleAt: null,
    missAt: null,
    missFrom: 0,
    log: snap ? [{ seq, text: "The fight begins", tone: "plain" }] : [],
    end: null,
  };
}

const withLog = (log: LogLine[], line: LogLine): LogLine[] => [line, ...log].slice(0, FIGHT_LOG_LINES);

/** The fight log's line for a CHECK! that Castling blocked. */
export const CASTLED_LINE = "Castled: the rook took the check";

/** "5 s", "3.5 s": what a missed check burns off the fuse. */
const burnText = (ms: number) => `${Math.round(ms / 100) / 10} s`;

/** The next memory after the fight changed from `m.snap` to `snap`. */
function advance(
  m: Memory,
  snap: Snap | null,
  view: BossView | null,
  league: number,
  now: number,
  final: { fightId: number; reveal: Reveal } | null,
): Memory {
  const seq = m.beat.seq + 1;
  const beat = (moment: BossMoment, pip = -1): Beat => ({ seq, moment, at: now, pip });
  const log = (text: string, tone: LogTone) => withLog(m.log, { seq, text, tone });
  const prev = m.snap;
  if (!snap || !view) {
    if (!prev || !m.view) return { ...m, snap: null };
    const won = league > prev.league;
    const lastView: BossView = won ? { ...m.view, hitsLeft: 0, strikeInAir: false, check: null } : { ...m.view, check: null, strikeInAir: false };
    return {
      ...m,
      snap: null,
      beat: beat(won ? "defeat" : "victory", won ? 0 : -1),
      hitKey: won ? m.hitKey + 1 : m.hitKey,
      log: won ? log("Checkmate!", "good") : log("Fight lost", "bad"),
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
  if (!prev || prev.id !== snap.id) return { ...initialMemory(snap, view, now, seq), hitKey: m.hitKey, healKey: m.healKey };
  const next: Memory = { ...m, snap, view };
  if (prev.phase === "fight" && snap.phase === "finalMove") {
    next.hitKey += 1;
    next.beat = beat("finalMove", snap.hitsLeft);
    next.log = log("The king is cornered", "good");
  } else if (prev.phase === "finalMove" && snap.phase === "fight") {
    next.healKey += 1;
    next.quakeKey += 1;
    next.beat = beat("finalWrong", snap.hitsLeft - 1);
    const back = snap.hitsLeft - prev.hitsLeft;
    next.log = log(`Wrong move: ${back} ${back === 1 ? "hit" : "hits"} back`, "bad");
  } else if (snap.missed > prev.missed) {
    next.healKey += 1;
    next.quakeKey += 1;
    next.missAt = now;
    next.missFrom = m.view && m.view.fuseMs > 0 ? Math.min(1, (view.fuseLeftMs + view.missBurnMs) / m.view.fuseMs) : view.fuseFraction;
    next.beat = beat("missed", snap.hitsLeft - 1);
    next.log = log(`Check missed: −${burnText(view.missBurnMs)}`, "bad");
  } else if (snap.hitsLeft < prev.hitsLeft) {
    next.hitKey += 1;
    next.shakeKey += 1;
    next.beat = beat(snap.hitsLeft <= NEARLY_HITS ? "nearly" : "hit", snap.hitsLeft);
    next.log = log("Strike landed", "good");
  } else if (snap.castled > prev.castled) {
    next.castleAt = now;
    next.beat = { ...beat("blocked"), sound: "castled" };
    next.log = log(CASTLED_LINE, "good");
  } else if (snap.check && !prev.check) {
    next.shakeKey += 1;
    next.beat = beat("check");
  } else if (snap.blocked > prev.blocked) {
    next.blockAt = now;
    next.beat = beat("blocked");
    next.log = log("Check parried", "good");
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

/** How the boss moves for a moment: grin, flinch (with a red flash), cocky sway, stomp, bow. */
const MOTION: Readonly<Record<BossMoment, string>> = {
  start: "ig-dr-grin",
  check: "ig-dr-stomp",
  hit: "ig-dr-flinch",
  nearly: "ig-dr-flinch",
  missed: "ig-dr-cocky",
  blocked: "ig-dr-stomp",
  finalMove: "ig-duel-mood-idle",
  finalWrong: "ig-dr-cocky",
  victory: "ig-dr-cocky",
  defeat: "ig-dr-bow",
  freed: "ig-dr-stomp",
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

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** The boss, large on a pedestal, with a speech bubble over him and his league on the name plate. */
function BossSide({
  bossId,
  name,
  league,
  moment,
  speech,
  seq,
  sweating,
}: {
  bossId: BossId;
  name: string;
  league: number;
  moment: BossMoment;
  speech: string;
  seq: number;
  sweating: boolean;
}) {
  const mood = MOOD[moment];
  const motion = MOTION[moment];
  return (
    <div className="ig-dr-boss">
      <p key={`s${seq}`} className="ig-dr-bubble" data-testid="boss-speech" aria-live="polite">
        {speech}
      </p>
      <div className="ig-dr-figure">
        <span
          key={`c${seq}`}
          className={`ig-duel-char ${motion}`}
          data-testid="boss-character"
          data-mood={mood}
          data-motion={motion}
          data-sweat={sweating || undefined}
        >
          <Character character={bossId} mood={mood} scale={BOSS_SCALE} flip={RIVAL_CHARACTERS[bossId].piece === "n"} label={name} />
        </span>
        {sweating ? (
          <span className="ig-dr-sweat" aria-hidden="true" data-testid="boss-sweat">
            <span />
            <span />
          </span>
        ) : null}
        <span className="ig-dr-pedestal" aria-hidden="true" />
      </div>
      <div className="ig-dr-nameplate">
        <Sprite sprite={leagueCrest(league)} palette={FACTORY_PALETTE} scale={2} />
        <span className="flex min-w-0 flex-col">
          <span className="ig-heading text-[22px] leading-tight">{name}</span>
          <span className="text-[15px] text-muted">Boss of the {leagueName(league)}</span>
        </span>
      </div>
    </div>
  );
}

/** Right column: the pieces a strike needs, the strikes they pay for, the last events. */
function ArmyPanel({ view, log }: { view: BossView; log: LogLine[] }) {
  const low = view.strikesInStock < view.hitsLeft;
  return (
    <>
      <section className="ig-panel ig-dr-card" aria-label="Your army">
        <span className="ig-dr-label">Your army</span>
        <ul className="ig-dr-army">
          {view.strikeStock.map((row) => (
            <li
              key={row.piece}
              className={`ig-dr-armyrow ${row.short ? "text-bad" : "text-text"}`}
              data-piece={row.piece}
              data-short={row.short || undefined}
            >
              <PieceSprite type={FACTORY_PIECE_TYPE[row.piece]} color="w" scale={2} label={capital(PIECE_PLURAL[row.piece])} />
              <span className="ig-dr-count tabular-nums">{formatAmount(row.stock)}</span>
              <span className={`ig-dr-cost ${row.short ? "text-bad" : "text-muted"}`}>
                {formatAmount(row.cost)} per strike{row.short ? <span className="sr-only">, not enough</span> : null}
              </span>
            </li>
          ))}
        </ul>
        <div className="ig-dr-stockline">
          <span className={`ig-dr-big ${low ? "ig-dr-big-low" : ""}`} data-testid="strikes-in-stock" data-low={low || undefined}>
            {formatAmount(view.strikesInStock)}
          </span>
          <span className="text-[17px] leading-tight text-text">strikes in stock</span>
        </div>
      </section>
      <section className="ig-panel ig-dr-card ig-dr-logcard" aria-label="Fight log">
        <span className="ig-dr-label">Fight log</span>
        <ol className="ig-dr-log" data-testid="fight-log">
          {log.map((l, i) => (
            <li key={l.seq} className={`ig-dr-log-${l.tone} ${i === 0 ? "ig-dr-log-new" : ""}`}>
              {l.text}
            </li>
          ))}
        </ol>
      </section>
    </>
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
  const [introSkipped, setIntroSkipped] = useState<number | null>(null);

  let m = memory;
  if (!sameSnap(memory.snap, snap)) {
    m = advance(memory, snap, liveView, state.league, now, final);
    setMemory(m);
  }

  const end = m.end && !m.end.dismissed && (m.end.result === "lost" || now < m.end.at + WIN_AFTERMATH_MS) && !liveView ? m.end : null;
  const view = liveView ?? end?.view ?? null;
  const fightId = snap?.id ?? null;
  const intro =
    liveView !== null &&
    fightId !== null &&
    liveView.phase === "fight" &&
    liveView.check === null &&
    !paused &&
    introSkipped !== fightId &&
    now < fightId + VERSUS_MS;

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
    const sound = beat.sound ?? SOUND[beat.moment];
    if (sound) playSfx(sound, settingsRef.current);
    const root = arenaRef.current;
    const pip = beat.pip >= 0 ? root?.querySelectorAll('[data-testid="hit-pips"] > .ig-fa-pip')[beat.pip] : undefined;
    const king = root?.querySelector('[data-testid="arena-king"]');
    if (beat.moment === "hit" || beat.moment === "nearly" || beat.moment === "finalMove") {
      if (king) fx.stamp(king, "HIT!", "brass");
      if (pip) fx.burst(pip, "puffRed", { count: 14 });
    }
    if (beat.moment === "missed" || beat.moment === "finalWrong") {
      fx.shake(2);
      if (pip) fx.burst(pip, "sparkle", { count: 12 });
    }
    if (beat.moment === "defeat") {
      const board = root?.querySelector('[data-testid="arena-board"]') ?? root?.querySelector('[data-testid="final-move-played"]');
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
  const skipIntro = () => {
    if (fightId !== null) setIntroSkipped(fightId);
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

  // The versus card: any key skips it. Then Space strikes, B blocks (only while the fight runs
  // and the game is not paused).
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (!liveView || liveView.phase !== "fight" || paused || isTypingTarget(e.target)) return;
    if (intro) {
      if (e.key === "Shift" || e.key === "Control" || e.key === "Alt" || e.key === "Meta") return;
      e.preventDefault();
      e.stopPropagation();
      skipIntro();
      return;
    }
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
  const urgent = !final1 && !end && view.fuseLeftMs < FUSE_URGENT_MS;
  const sweating = !end && view.hitsLeft > 0 && view.hitsLeft <= NEARLY_HITS;
  const showMiss = m.missAt !== null && now < m.missAt + POP_MS && !end;
  const showBlock = m.blockAt !== null && now < m.blockAt + POP_MS && !end;
  const showCastle = m.castleAt !== null && now < m.castleAt + POP_MS && !end;
  const quake = m.quakeKey > 0 ? (m.quakeKey % 2 === 1 ? "ig-dr-quake-a" : "ig-dr-quake-b") : "";
  const shake = m.shakeKey > 0 ? (m.shakeKey % 2 === 1 ? "ig-dr-shake-a" : "ig-dr-shake-b") : "";
  const leaving = confirmLeave !== null && confirmLeave === fightId;
  const fuseFraction = end?.result === "lost" ? 0 : view.fuseFraction;
  const checkFraction = view.check ? Math.min(1, Math.max(0, view.check.msLeft / Math.max(1, view.blockMs))) : 0;

  let reason: string | null = null;
  if (!end && !final1) {
    if (view.check) reason = "Block the check first!";
    else if (view.strikeInAir) reason = "Strike in the air…";
    else if (view.strikesInStock < 1) reason = "Not enough pieces for a strike.";
  }

  const leaveControl = (
    <div className="ig-dr-leave">
      {leaving ? (
        <div className="ig-dr-confirm" role="group" aria-label="Leave the fight?">
          <span className="text-[15px] text-text">Leave? The fight counts as lost.</span>
          <span className="flex gap-2">
            <button type="button" className="ig-btn ig-btn-sm ig-btn-bad" onClick={leave} disabled={paused} title={paused ? "The game is paused" : undefined}>
              Leave
            </button>
            <button type="button" className="ig-btn ig-btn-sm" onClick={() => setConfirmLeave(null)} disabled={paused} title={paused ? "The game is paused" : undefined}>
              Stay
            </button>
          </span>
        </div>
      ) : (
        <button
          type="button"
          className="ig-dr-textbtn"
          onClick={() => setConfirmLeave(fightId)}
          disabled={paused}
          title={paused ? "The game is paused" : "Give up: the fight counts as lost"}
        >
          Leave the fight
        </button>
      )}
    </div>
  );

  const resultCard = end ? <ResultCard end={end} onBack={() => setMemory({ ...m, end: { ...end, dismissed: true } })} paused={paused} /> : null;

  return (
    <div
      ref={arenaRef}
      className={`ig-dr-arena ${quake} ${urgent ? "ig-dr-urgent" : ""}`}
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
          <div className="ig-dr-fusewrap">
            <Fuse fraction={fuseFraction} urgent={urgent} label="Fuse" />
            {showMiss ? (
              <span
                key={`lost${m.missAt}`}
                className="ig-dr-fuse-lost"
                style={{ left: `${fuseFraction * 100}%`, width: `${Math.max(0, m.missFrom - fuseFraction) * 100}%` }}
                aria-hidden="true"
                data-testid="fuse-lost"
              />
            ) : null}
            {showMiss ? (
              <span
                key={`miss${m.missAt}`}
                className="ig-dr-pop ig-dr-pop-bad ig-dr-minus"
                style={{ left: `${fuseFraction * 100}%` }}
                data-testid="fuse-loss"
              >
                −{burnText(view.missBurnMs)}
              </span>
            ) : null}
          </div>
          <span className={`ig-dr-seconds ${urgent ? "text-bad" : "text-text"}`} data-testid="fuse-seconds">
            {end?.result === "lost" ? "0 s" : `${secondsLeft(view.fuseLeftMs)} s`}
          </span>
          {final1 ? <span className="text-[15px] text-muted whitespace-nowrap">fuse stopped</span> : null}
        </div>
      </header>

      <div className="ig-dr-main">
        <BossSide bossId={view.bossId} name={view.name} league={fightLeague} moment={moment} speech={speech} seq={beat.seq} sweating={sweating} />

        <div className="ig-dr-centre">
          {final1 && fightId !== null ? (
            <div className="ig-dr-final" data-testid="final-move">
              <p className="ig-heading ig-dr-finalline">{FINAL_MOVE_LINE}</p>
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
              <p className="ig-heading ig-dr-finalline">CHECKMATE!</p>
              <div className="ig-dr-final-board">
                <Board position={end.final.position} lastMove={end.final.lastMove} ring={end.final.ring} motion={end.final.motion} label="The final move" />
              </div>
              {resultCard}
            </div>
          ) : (
            <>
              <div className="ig-dr-pipsrow">
                <HitPips
                  total={view.maxHits}
                  left={view.hitsLeft}
                  hitKey={m.hitKey}
                  healKey={m.healKey}
                  scale={PIP_SCALE}
                  className="ig-dr-pips"
                  style={{ maxWidth: pipRowWidth(view.maxHits) }}
                />
                <span className="ig-dr-hitsleft" data-testid="hits-left">
                  {end ? " " : view.hitsLeft === 1 ? "1 hit to go" : `${view.hitsLeft} hits to go`}
                </span>
              </div>
              <div className={`ig-dr-boardwrap ${shake}`} data-testid="arena-board">
                <div className="ig-dr-zoom">
                  <MiniBoard
                    size={240}
                    league={fightLeague}
                    recipe={view.strikeCost}
                    progress={view.strikeInAir ? view.strikeProgress : 0}
                    mateKey={end?.result === "won" ? end.at : undefined}
                    idle={!view.strikeInAir && !end}
                    label={`${view.name}'s king`}
                  />
                  <span key={`k${m.hitKey}`} className={`ig-dr-kingsq ${m.hitKey > 0 ? "ig-dr-kingsq-hit" : ""}`} data-testid="arena-king" aria-hidden="true" />
                </div>
                {showBlock ? (
                  <span key={`block${m.blockAt}`} className="ig-dr-pop ig-dr-pop-good ig-dr-parried" role="status" data-testid="parried">
                    Parried!
                  </span>
                ) : null}
              </div>
              <div className="ig-dr-action">
                {showCastle ? (
                  <span key={`castle${m.castleAt}`} className="ig-dr-castle" role="status" data-testid="castled">
                    <NodeIcon icon="shield" scale={3} />
                    <span>Castled!</span>
                  </span>
                ) : null}
                {end ? (
                  resultCard
                ) : view.check ? (
                  <button
                    key={`block${m.shakeKey}`}
                    type="button"
                    className="ig-btn ig-btn-bad ig-dr-bigbtn ig-dr-block"
                    onClick={block}
                    disabled={paused}
                    aria-describedby="ig-dr-strike-reason"
                    data-testid="block-button"
                  >
                    <span className="ig-dr-btnlabel">
                      BLOCK <span className="ig-dr-key">B</span>
                    </span>
                    <span className="ig-dr-btnbar" aria-hidden="true">
                      <span className="ig-dr-btnbar-fill" style={{ transform: `scaleX(${checkFraction})` }} />
                    </span>
                  </button>
                ) : (
                  <button
                    key="strike"
                    type="button"
                    className="ig-btn ig-btn-brass ig-dr-bigbtn ig-dr-strike"
                    onClick={strike}
                    disabled={paused || !view.canStrike}
                    aria-describedby="ig-dr-strike-reason"
                    data-testid="strike-button"
                  >
                    <span className="ig-dr-btnlabel">
                      STRIKE <span className="ig-dr-key">Space</span>
                    </span>
                  </button>
                )}
              </div>
              {end ? null : (
                <p id="ig-dr-strike-reason" className="ig-dr-reason" data-testid="strike-reason">
                  {reason ?? ""}
                </p>
              )}
            </>
          )}
        </div>

        <div className="ig-dr-side">
          {final1 ? (
            <section className="ig-panel ig-dr-card ig-dr-calm" data-testid="final-calm">
              <Icon name="hourglass" scale={3} />
              <span className="ig-heading text-[24px] leading-tight">The fuse has stopped.</span>
              <span className="text-[19px] text-text">Take your time.</span>
            </section>
          ) : (
            <ArmyPanel view={view} log={m.log} />
          )}
          {end ? null : leaveControl}
        </div>
      </div>

      <CheckAlarm active={!!view.check && !end && !paused} msLeft={view.check?.msLeft ?? 0} totalMs={view.blockMs} position="absolute" />

      {intro ? <VersusCard view={view} league={fightLeague} onSkip={skipIntro} /> : null}

      {paused ? (
        <div className="ig-dr-veil" data-testid="arena-paused">
          <span className="ig-heading text-[40px]">Paused</span>
        </div>
      ) : null}
    </div>
  );
});

/** "YOU vs PETE THE PAWN-PUSHER": one second at the start of a fight; a click skips it. */
function VersusCard({ view, league, onSkip }: { view: BossView; league: number; onSkip: () => void }) {
  return (
    <div className="ig-dr-versus" data-testid="versus-card">
      <button type="button" className="ig-dr-versus-card" onClick={onSkip}>
        <span className="ig-dr-versus-row">
          <span className="ig-heading ig-dr-versus-you">YOU</span>
          <span className="ig-dr-versus-vs">vs</span>
          <span className="ig-dr-versus-boss">
            <Sprite sprite={leagueCrest(league)} palette={FACTORY_PALETTE} scale={3} />
            <span className="ig-heading ig-dr-versus-name">{view.name.toUpperCase()}</span>
          </span>
        </span>
        <span className="ig-dr-versus-facts">
          <span>
            <Icon name="pipFull" scale={2} /> {view.maxHits} hits
          </span>
          <span>
            <Icon name="hourglass" scale={2} /> {secondsLeft(view.fuseMs)} s fuse
          </span>
        </span>
      </button>
    </div>
  );
}

/** Beaten! / Fight lost, under the board in the middle column. */
function ResultCard({ end, onBack, paused }: { end: End; onBack: () => void; paused: boolean }) {
  if (end.result === "won") {
    return (
      <div className="ig-panel ig-dr-result" data-testid="arena-won">
        <span className="flex flex-col">
          <span className="ig-heading text-[32px] leading-tight text-good">Beaten!</span>
          <span className="text-[18px] text-text">{end.view.name} is out of the way.</span>
        </span>
      </div>
    );
  }
  return (
    <div className="ig-panel ig-dr-result" data-testid="arena-lost">
      <span className="flex min-w-0 flex-col">
        <span className="ig-heading text-[30px] leading-tight text-bad">Fight lost</span>
        <span className="text-[18px] leading-snug text-text">{LOSS_LINE}</span>
      </span>
      <button type="button" className="ig-btn ig-btn-brass ig-btn-lg" onClick={onBack} disabled={paused} autoFocus>
        Back to the hall
      </button>
    </div>
  );
}
