"use client";

// One board of the hall (SPEC §13.4): the mini board with the enemy king and the attackers, the
// recipe with what is missing, the attack bar, the `×tables` badge, the queue dots, and either the
// Attack button or the coach at the board with his bench switch. A finished attack topples the
// king (the art), sends coins to the gold counter and floats `+N`. Version 3.1: a Brilliant
// checkmate stamps BRILLIANT!!, shakes the card and sends a coin fountain twice the size (an
// Immortal shakes it and sends the fountain; its stamp is the hall's); at 100 % Tempo the card is
// on fire. Memoised on plain props.
import { memo, useEffect, useMemo, useRef } from "react";
import { PIECE_PLURAL, type PieceId, type Recipe, type Settings } from "@/lib/factory";
import { Icon } from "@/components/art";
import {
  BoardCoach,
  BrilliantStamp,
  CardShake,
  GOLD_COUNTER,
  MiniBoard,
  OnFireOverlay,
  RecipeRow,
  brilliantFountain,
  flyGold,
  type MiniBoardSize,
} from "@/components/factory/art";
import { useFx } from "@/components/fx";
import { playThrottled, type CardVariant } from "../view";

export interface BoardCardProps {
  index: number;
  variant: CardVariant;
  league: number;
  recipe: Recipe;
  /** Pieces short of one checkmate, comma-separated ("knight,bishop"); empty when none. */
  missing: string;
  running: boolean;
  progress: number;
  /** End time of the running attack (keys the bar so a new attack starts from zero). */
  attackKey: number;
  tables: number;
  queue: number;
  queueCap: number;
  canAttack: boolean;
  coach: boolean;
  benched: boolean;
  brilliancy: boolean;
  /** At the gate: dimmed, chained. */
  gate: boolean;
  /** +1 per finished attack on this board. */
  mateKey: number;
  /** Checkmates of the last finished attack. */
  lastMates: number;
  /** +1 per Brilliant checkmate on this board. */
  brilliantKey?: number;
  /** +1 per Immortal checkmate on this board. */
  immortalKey?: number;
  /** Tempo at 100 %: the card burns. */
  onFire?: boolean;
  /** A dialog covers the screen: finished attacks count but send no coins or `+N`. */
  quiet: boolean;
  settings: Settings;
  onAttack: (index: number) => void;
  onBrilliancy: () => void;
  onBench: (index: number, benched: boolean) => void;
}

const BOARD_SIZE: Readonly<Record<CardVariant, MiniBoardSize>> = { large: 240, tall: 240, wide: 144, small: 96 };

function QueueDots({ queue, cap }: { queue: number; cap: number }) {
  return (
    <span className="ig-fx3-queue" role="img" aria-label={`Queue ${queue} of ${cap}`} title={`Queued attacks: ${queue} / ${cap}`}>
      {Array.from({ length: cap }, (_, i) => (
        <span key={i} className={`ig-fx3-dot ${i < queue ? "ig-fx3-dot-on" : ""}`} />
      ))}
    </span>
  );
}

function AttackBar({ progress, attackKey, running }: { progress: number; attackKey: number; running: boolean }) {
  return (
    <span className="ig-bar ig-fx3-attack-bar block" role="progressbar" aria-label="Attack" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
      <span key={attackKey} className="ig-bar-fill ig-fx3-attack-fill block" style={{ transform: `scaleX(${running ? progress : 0})` }} />
    </span>
  );
}

export const BoardCard = memo(function BoardCard(props: BoardCardProps) {
  const { index, variant, league, recipe, missing, running, progress, attackKey, tables, queue, queueCap, canAttack, coach, benched, brilliancy, gate } = props;
  const { mateKey, lastMates, quiet, settings, onAttack, onBrilliancy, onBench, brilliantKey = 0, immortalKey = 0, onFire = false } = props;
  const fx = useFx();
  const cardRef = useRef<HTMLElement>(null);
  const boardRef = useRef<HTMLButtonElement>(null);
  const handled = useRef({ mate: mateKey, luck: brilliantKey + immortalKey });
  const settingsRef = useRef(settings);
  const quietRef = useRef(quiet);
  useEffect(() => {
    settingsRef.current = settings;
    quietRef.current = quiet;
  });

  // A finished attack: coins to the gold counter, `+N` over the board, the checkmate sound. A
  // Brilliant or Immortal one sends the fountain (twice the coins) instead, with its own sound
  // (the Immortal's fanfare is the hall's).
  const luck = brilliantKey + immortalKey;
  useEffect(() => {
    const h = handled.current;
    const mated = h.mate !== mateKey;
    const lucky = h.luck !== luck;
    handled.current = { mate: mateKey, luck };
    if (!mated && !lucky) return;
    const from = boardRef.current;
    if (!from || quietRef.current) return;
    const coins = Math.min(6, 1 + Math.floor(Math.log2(Math.max(1, lastMates))));
    const onLand = (i: number) => {
      // At most four coin blips a second: eight coached boards in Blitz land coins all the time.
      if (i === 0) playThrottled("coin", settingsRef.current, 250);
    };
    fx.floatText(from, `+${lastMates}`, "good");
    if (lucky) {
      brilliantFountain(fx, from, GOLD_COUNTER, coins, { onLand });
      playThrottled("brilliantMate", settingsRef.current, 300);
      return;
    }
    flyGold(fx, from, GOLD_COUNTER, coins, { onLand });
    playThrottled("mate", settingsRef.current, 500);
  }, [mateKey, luck, lastMates, fx]);

  const missingList = useMemo(() => (missing ? (missing.split(",") as PieceId[]) : []), [missing]);
  const size = BOARD_SIZE[variant];
  const number = index + 1;
  const label = brilliancy
    ? `Board ${number}: a Brilliancy! Click to solve it`
    : gate
      ? `Board ${number}: stopped at the gate`
      : `Board ${number}: ${running ? "attacking" : "idle"}`;

  const click = () => (brilliancy ? onBrilliancy() : onAttack(index));
  // Why the button is greyed out (every disabled button says why).
  const attackTitle = brilliancy
    ? `Solve the Brilliancy (${number})`
    : canAttack
      ? `${running ? "Queue one more attack" : "Attack"} (key ${number})`
      : gate
        ? "Stopped at the gate: beat the boss to go on"
        : running && queue >= queueCap
          ? `Queue full (${queue} / ${queueCap}): wait for the attack to finish`
          : missingList.length > 0
            ? `Not enough pieces: make more ${missingList.map((p) => PIECE_PLURAL[p]).join(" and ")}`
            : "Not ready";
  // A benched coach leaves the board to the player. Only the 240 px cards have room for the coach,
  // his switch and the Attack button; on the smaller ones the board itself is the button.
  const showAttack = !coach || (benched && (variant === "large" || variant === "tall"));

  const controls = (
    <div className="flex items-center gap-1.5">
      {coach ? (
        <span className="flex min-w-0 items-center gap-1">
          <BoardCoach benched={benched} scale={1} seated={false} label={benched ? "Coach, benched" : "Coach"} />
          <button
            type="button"
            role="switch"
            aria-checked={!benched}
            aria-label={`Coach on board ${number}`}
            title={benched ? "Send the coach back to the board" : "Bench the coach"}
            className="ig-fx3-mini-switch shrink-0"
            onClick={() => onBench(index, !benched)}
          >
            <span aria-hidden="true" className="ig-switch-track" data-on={!benched}>
              <span className="ig-switch-knob" />
            </span>
          </button>
        </span>
      ) : null}
      {showAttack ? (
        <button
          type="button"
          className={`ig-btn ig-btn-sm ${brilliancy ? "ig-btn-crown" : "ig-btn-good"} ig-fx3-attack ${coach ? "" : "flex-1"}`}
          disabled={!brilliancy && !canAttack}
          title={attackTitle}
          data-factory-tutorial={index === 0 ? "board-0-attack" : undefined}
          onClick={click}
        >
          {brilliancy ? "!! Solve" : running && queue < queueCap ? "Queue" : "Attack"}
          {variant === "small" || coach ? null : <span className="ig-fx3-key">{number}</span>}
        </button>
      ) : null}
    </div>
  );

  const badges = (
    <span className="flex items-center gap-1.5">
      <span className="ig-chip ig-fx3-tables" title={`Checkmates per attack: ${tables}`}>
        <Icon name="tables" scale={1} />×{tables}
      </span>
      <QueueDots queue={queue} cap={queueCap} />
    </span>
  );

  const board = (
    <button
      ref={boardRef}
      type="button"
      tabIndex={-1}
      className="ig-fx3-board-btn"
      aria-label={label}
      data-factory-tutorial={index === 0 ? "board-0" : undefined}
      onClick={click}
    >
      <MiniBoard
        size={size}
        league={Math.min(league, 7)}
        recipe={recipe}
        progress={running ? progress : 0}
        mateKey={mateKey}
        dimmed={gate}
        chained={gate}
        brilliancy={brilliancy}
        idle={!running}
      />
    </button>
  );

  const recipeRow = <RecipeRow recipe={recipe} missing={missingList} className={variant === "small" || variant === "wide" ? "ig-fx3-recipe-compact" : ""} />;

  return (
    <CardShake shakeKey={luck} className="ig-fx3-cardwrap">
      <article
        ref={cardRef}
        className={`ig-card ig-fx3-card ig-fx3-card-${variant}`}
        data-board={index}
        data-running={running || undefined}
        aria-label={`Board ${number}`}
      >
        {variant === "large" || variant === "wide" ? (
          <>
            {board}
            <div className="flex min-w-0 flex-1 flex-col justify-between gap-1.5">
              <div className="flex flex-col gap-1.5">
                <span className="flex items-center justify-between gap-1">
                  <span className="text-[15px] leading-none font-bold text-muted">Board {number}</span>
                </span>
                {recipeRow}
                {badges}
              </div>
              <div className="flex flex-col gap-1.5">
                <AttackBar progress={progress} attackKey={attackKey} running={running} />
                {controls}
              </div>
            </div>
          </>
        ) : (
          <>
            <span className="flex w-full items-center justify-between gap-1">
              <span className="text-[15px] leading-none font-bold text-muted">{number}</span>
              {badges}
            </span>
            {board}
            {recipeRow}
            <AttackBar progress={progress} attackKey={attackKey} running={running} />
            {controls}
          </>
        )}
        <OnFireOverlay active={onFire && !gate} variant="card" />
      </article>
      {quiet ? null : <BrilliantStamp playKey={brilliantKey} size={size} />}
    </CardShake>
  );
});
