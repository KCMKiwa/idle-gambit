"use client";

// One full game against a bot (SPEC §12.4, §12.7), shared by sparring (`PlayScreen`) and the rival
// games (`RivalGame`): the board with the player's colour at the bottom, the bot with its mood and
// speech bubble, captured pieces, the move list, Hint / Take back (sparring only), Resign, the
// result card with the reward, and the after-game review.
//
// The bot thinks in time slices (a few ms per timer tick) so the window never freezes. It starts
// after the player's move has landed and answers no sooner than MIN_REPLY_MS after that move.
import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { CHARACTERS, Character, Icon, PieceSprite, type Mood } from "@/components/art";
import { prefersReducedMotion, useFx } from "@/components/fx";
import { NO_SQUARES, targetsFrom } from "@/components/school/view";
import { useBeats } from "@/components/training/beats";
import { Board, type BoardMove } from "@/components/training/Board";
import { isTypingTarget } from "@/components/training/exercise";
import { INSIGHT_TARGET } from "@/components/training/TrainingPanel";
import { LAND_MS, SETTLE_MS, describeMove, type BoardMotion } from "@/components/training/motion";
import { TOPPLE_MS, showMove, stampSpot } from "@/components/training/moveShow";
import { Button } from "@/components/ui/Button";
import {
  BOTS,
  HINT_OPTIONS,
  createAnalysis,
  createBotMove,
  createSearch,
  type Analysis,
  type BotThinking,
  type Mistake,
  type Search,
} from "@/lib/bot";
import {
  createGame,
  gameStatus,
  legalMovesFrom,
  playMove,
  undoMove,
  type Color,
  type Game,
  type Move,
  type Piece,
  type PromotionType,
} from "@/lib/chess";
import type { BotId } from "@/lib/curriculumIds";
import {
  formatNumber,
  gameCheckmates,
  gameReward,
  rivalById,
  type GameAction,
  type GameMode,
  type GameOutcome,
  type GameReward,
  type GameState,
  type RivalId,
} from "@/lib/game";
import type { Rng } from "@/lib/puzzles";
import { playSfx } from "@/lib/sfx";
import { Review } from "./Review";
import {
  HINTS_PER_GAME,
  MIN_REPLY_MS,
  SLICE_MS,
  SLICE_NODES,
  SLICE_STEPS,
  botCharacter,
  botLine,
  botName,
  captures,
  colorName,
  endMood,
  materialGain,
  moveRows,
  outcomeOf,
  resultTitle,
  strengthLine,
  type BotMoment,
  type EndReason,
} from "./view";

export interface BotGameProps {
  state: GameState;
  dispatch: (action: GameAction) => void;
  /** Current time (the last tick), for the reward and the dispatched results. */
  now: number;
  /** No input, no keys, the bot and the searches do not step. */
  paused: boolean;
  bot: BotId;
  playerColor: Color;
  mode: GameMode;
  /** Rival games: the rival whose match this is (`matchResult` after `gameResult`). */
  rivalId?: RivalId;
  /** The bot's randomness (seeded by the caller). */
  rng: Rng;
  /** Start position (tests). Default: the normal start. */
  startFen?: string;
  /** Sparring, after the game: the same bot and colour again. */
  onPlayAgain?: () => void;
  /** Sparring, after the game: back to the bot cards. */
  onOtherOpponent?: () => void;
  /** Sparring, after the game: the colour choice for this bot. */
  onNewGame?: () => void;
  /** Rival games, after the game: leave. */
  onContinue?: () => void;
}

interface End {
  reason: EndReason;
  outcome: GameOutcome;
  /** Read from the selectors before the results were dispatched. */
  reward: GameReward;
  /** Checkmates counted for a win by checkmate, else null. */
  checkmates: number | null;
}

interface Play {
  game: Game;
  /** The animation of the last move (null after a take-back). */
  motion: BoardMotion | null;
  selected: number | null;
  /** A pawn move to the last rank waiting for the piece choice. */
  promo: { from: number; to: number } | null;
  hint: Move | null;
  hintsLeft: number;
  mood: Mood;
  speech: string;
  /** Counts the positions: a search started for an older one is dropped. */
  turn: number;
  end: End | null;
}

const PROMOTIONS: readonly { type: PromotionType; name: string }[] = [
  { type: "q", name: "Queen" },
  { type: "r", name: "Rook" },
  { type: "b", name: "Bishop" },
  { type: "n", name: "Knight" },
];

/** Runs `step` for one slice: until done, SLICE_MS have passed, or SLICE_STEPS calls. */
function slice(task: { step(maxNodes: number): boolean; readonly done: boolean }): boolean {
  const start = performance.now();
  for (let i = 0; i < SLICE_STEPS && !task.done; i++) {
    task.step(SLICE_NODES);
    if (performance.now() - start >= SLICE_MS) break;
  }
  return task.done;
}

/** Runs `run` in slices on timers until it returns false. Returns the cancel function. */
function sliced(run: () => boolean, firstDelay = 0): () => void {
  let alive = true;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const loop = () => {
    if (!alive) return;
    if (run()) timer = setTimeout(loop, 0);
  };
  timer = setTimeout(loop, firstDelay);
  return () => {
    alive = false;
    clearTimeout(timer);
  };
}

function CapturedRow({ pieces, plus, label }: { pieces: readonly Piece[]; plus: number; label: string }) {
  return (
    <div className="flex min-h-8 items-center gap-2" aria-label={`${label}: ${pieces.length === 0 ? "nothing" : pieces.length}${plus > 0 ? `, +${plus}` : ""}`} role="group">
      <span className="shrink-0 text-[15px] text-muted">{label}</span>
      <span className="flex min-w-0 flex-1 flex-wrap items-center" data-testid="captured">
        {pieces.map((p, i) => (
          <span key={i} className="ig-play-captured" aria-hidden="true">
            <PieceSprite type={p.type} color={p.color} scale={2} />
          </span>
        ))}
      </span>
      {plus > 0 ? (
        <span className="shrink-0 text-[17px] font-semibold text-good tabular-nums" data-testid="material-plus">
          +{plus}
        </span>
      ) : null}
    </div>
  );
}

export function BotGame({
  state,
  dispatch,
  now,
  paused,
  bot,
  playerColor,
  mode,
  rivalId,
  rng,
  startFen,
  onPlayAgain,
  onOtherOpponent,
  onNewGame,
  onContinue,
}: BotGameProps) {
  const fx = useFx();
  const beats = useBeats();
  const rootRef = useRef<HTMLDivElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const motionId = useRef(0);
  const finished = useRef(false);
  /** When the last player move (or the game) started: the bot answers MIN_REPLY_MS after it. */
  const movedAt = useRef(0);
  const thinkRef = useRef<{ key: number; thinking: BotThinking } | null>(null);
  const hintRef = useRef<{ key: number; search: Search } | null>(null);
  const analysisRef = useRef<Analysis | null>(null);

  const sparring = mode === "sparring";
  const name = botName(bot);
  const character = botCharacter(bot);
  const botColor: Color = playerColor === "w" ? "b" : "w";

  const [play, setPlay] = useState<Play>(() => ({
    game: createGame(startFen),
    motion: null,
    selected: null,
    promo: null,
    hint: null,
    hintsLeft: sparring ? HINTS_PER_GAME : 0,
    mood: "idle",
    speech: botLine("start", 0),
    turn: 0,
    end: null,
  }));
  const [confirmResign, setConfirmResign] = useState(false);
  /** The turn a hint is being searched for, else null. */
  const [hintFor, setHintFor] = useState<number | null>(null);
  const [mistakes, setMistakes] = useState<Mistake[] | null>(null);
  const [resultHidden, setResultHidden] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);

  useEffect(() => {
    movedAt.current = Date.now();
    return () => fx.clearStamps();
  }, [fx]);

  function isReduced(): boolean {
    return state.settings.reducedMotion || prefersReducedMotion();
  }

  /** The bot's mood and line after a move by `who`. */
  function react(p: Play, who: "player" | "bot"): Play {
    const n = p.game.moves.length;
    const gain = materialGain(p.game);
    let moment: BotMoment | null = null;
    let mood = p.mood;
    if (gain > 0) {
      moment = who === "bot" ? "botTakes" : "playerTakes";
      mood = who === "bot" ? "happy" : "sad";
    } else if (gameStatus(p.game).inCheck) {
      moment = who === "bot" ? "botChecks" : "playerChecks";
    }
    return moment ? { ...p, mood, speech: botLine(moment, n) } : p;
  }

  /** The game is over: reward read first, then `gameResult` (and `matchResult`), then the effects. */
  function endGame(p: Play, reason: EndReason, winner: Color | null): Play {
    if (finished.current) return p;
    finished.current = true;
    thinkRef.current = null;
    hintRef.current = null;
    const outcome = outcomeOf(reason, winner, playerColor);
    const reward = gameReward(state, { bot, mode, result: outcome, now });
    const byCheckmate = outcome === "win" && reason === "checkmate";
    const checkmates = byCheckmate ? gameCheckmates(state, mode) : null;
    dispatch(
      byCheckmate
        ? { type: "gameResult", bot, mode, result: outcome, now, byCheckmate: true }
        : { type: "gameResult", bot, mode, result: outcome, now },
    );
    if (mode === "rival" && rivalId) dispatch({ type: "matchResult", rivalId, won: outcome === "win", result: outcome, now });

    // Effects: a win gets the checkmate show (from the move) and the coins; a loss a gentle shake.
    const reduced = isReduced();
    const root = boardRef.current;
    const settled = reduced ? 0 : reason === "resigned" ? 0 : LAND_MS + TOPPLE_MS;
    if (reason === "checkmate" && outcome === "loss") {
      beats.at(reduced ? 0 : LAND_MS + 80, () => {
        const at = stampSpot(root, null, "move", false);
        if (at && !reduced) fx.stamp(at, "CHECKMATE", "bad");
      });
    } else if (outcome === "draw") {
      beats.at(settled, () => {
        const at = stampSpot(root, null, "move", false);
        if (at && !reduced) fx.stamp(at, "DRAW", "info");
      });
    }
    if (outcome === "loss") beats.at(settled, () => fx.shake(1));
    // The coins leave from the reward line of the result card (shown by then) for the Insight counter.
    const settings = state.settings;
    beats.at(
      settled + 300,
      () => {
        const from = rootRef.current?.querySelector('[data-testid="result-reward"]') ?? root;
        if (from) fx.coins(from, INSIGHT_TARGET, outcome === "win" ? 10 : 3, { onLand: (i) => playSfx("coin", settings, { step: i }) });
      },
      true,
    );

    const moment: BotMoment = reason === "resigned" ? "resigned" : outcome === "win" ? "loss" : outcome === "loss" ? "win" : "draw";
    return {
      ...p,
      selected: null,
      promo: null,
      hint: null,
      mood: endMood(outcome),
      speech: botLine(moment, p.game.moves.length),
      end: { reason, outcome, reward, checkmates },
    };
  }

  /** `move` played by `who`: the animation and its effects, the bot's reaction, the end check. */
  function applyMove(p: Play, move: Move, who: "player" | "bot"): Play {
    const before = p.game.position;
    const game = playMove(p.game, move);
    // The bot answers MIN_REPLY_MS after the player's move at the earliest.
    if (who === "player") movedAt.current = Date.now();
    const status = gameStatus(game);
    motionId.current += 1;
    const event = describeMove(before, game.moves[game.moves.length - 1].move);
    if (event) {
      // The bot's mating move is shown quietly: no confetti for the player's own king.
      const light = who === "bot" && status.state === "checkmate";
      showMove({ fx, beats, root: boardRef.current, event, settings: state.settings, reduced: isReduced(), light });
    }
    let next: Play = {
      ...p,
      game,
      motion: event ? { id: motionId.current, event } : null,
      selected: null,
      promo: null,
      hint: null,
      turn: p.turn + 1,
    };
    next = react(next, who);
    if (status.state !== "playing") next = endGame(next, status.state, status.winner);
    return next;
  }

  // ---------------------------------------------------------------- the bot's move
  const myTurn = !play.end && play.game.position.turn === playerColor;
  const botTurn = !play.end && !myTurn;
  const turnKey = play.turn;

  /** One slice of the bot's search; true while it needs more. */
  const thinkSlice = useEffectEvent((key: number): boolean => {
    if (play.turn !== key || play.end) return false;
    let t = thinkRef.current;
    if (!t || t.key !== key) {
      t = { key, thinking: createBotMove(play.game, bot, rng) };
      thinkRef.current = t;
    }
    return !slice(t.thinking);
  });
  const botMove = useEffectEvent((key: number) => {
    const t = thinkRef.current;
    if (!t || t.key !== key || play.turn !== key || play.end) return;
    const result = t.thinking.result();
    thinkRef.current = null;
    if (!result) return;
    setPlay(applyMove(play, result.move, "bot"));
  });
  const thinkDelay = useEffectEvent(() => (isReduced() || play.game.moves.length === 0 ? 0 : LAND_MS + SETTLE_MS));
  useEffect(() => {
    if (!botTurn || paused) return;
    let wait: ReturnType<typeof setTimeout> | undefined;
    const cancel = sliced(() => {
      if (thinkSlice(turnKey)) return true;
      if (thinkRef.current?.key !== turnKey || !thinkRef.current.thinking.done) return false;
      wait = setTimeout(() => botMove(turnKey), Math.max(0, movedAt.current + MIN_REPLY_MS - Date.now()));
      return false;
    }, thinkDelay());
    return () => {
      cancel();
      clearTimeout(wait);
    };
  }, [botTurn, paused, turnKey]);

  // ---------------------------------------------------------------- hint (sparring)
  const hintSlice = useEffectEvent((key: number): boolean => {
    if (play.turn !== key || play.end) {
      hintRef.current = null;
      setHintFor(null);
      return false;
    }
    let h = hintRef.current;
    if (!h || h.key !== key) {
      h = { key, search: createSearch(play.game, HINT_OPTIONS) };
      hintRef.current = h;
    }
    if (!slice(h.search)) return true;
    const move = h.search.result().move;
    hintRef.current = null;
    setHintFor(null);
    if (move) setPlay({ ...play, hint: move, hintsLeft: Math.max(0, play.hintsLeft - 1) });
    return false;
  });
  useEffect(() => {
    if (hintFor === null || paused) return;
    return sliced(() => hintSlice(hintFor));
  }, [hintFor, paused]);

  // ---------------------------------------------------------------- the review, after the game
  const ended = play.end !== null;
  const analysisSlice = useEffectEvent((): boolean => {
    let a = analysisRef.current;
    if (!a) {
      a = createAnalysis(play.game, playerColor);
      analysisRef.current = a;
    }
    if (!slice(a)) return true;
    setMistakes(a.result());
    return false;
  });
  useEffect(() => {
    if (!ended || paused || mistakes !== null) return;
    return sliced(() => analysisSlice());
  }, [ended, paused, mistakes]);

  // The move list follows the game.
  const plies = play.game.moves.length;
  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [plies]);

  // ---------------------------------------------------------------- input
  const canHint = sparring && myTurn && !paused && play.hintsLeft > 0 && play.hint === null && hintFor === null;
  const lastTwo = play.game.moves.slice(-2);
  const canTakeBack =
    sparring && myTurn && !paused && hintFor === null && lastTwo.length === 2 && lastTwo[0].color === playerColor;

  function handleSquare(sq: number) {
    const p = play;
    if (paused || !myTurn || p.promo || confirmResign) return;
    const pos = p.game.position;
    const piece = pos.board[sq];
    if (piece && piece.color === playerColor) {
      setPlay({ ...p, selected: p.selected === sq ? null : sq });
      return;
    }
    if (p.selected === null) return;
    const moves = legalMovesFrom(pos, p.selected).filter((m) => m.to === sq);
    if (moves.length === 0) {
      setPlay({ ...p, selected: null });
      return;
    }
    if (moves.some((m) => m.promotion)) {
      setPlay({ ...p, promo: { from: p.selected, to: sq } });
      return;
    }
    setPlay(applyMove(p, moves[0], "player"));
  }

  function promote(type: PromotionType) {
    const p = play;
    if (paused || !p.promo) return;
    setPlay(applyMove(p, { from: p.promo.from, to: p.promo.to, promotion: type }, "player"));
  }

  function closePromo() {
    if (play.promo) setPlay({ ...play, promo: null, selected: null });
  }

  function askHint() {
    if (!canHint) return;
    playSfx("click", state.settings);
    // The search starts on a timer: the button press paints first.
    setHintFor(play.turn);
  }

  function takeBack() {
    if (!canTakeBack) return;
    const p = play;
    hintRef.current = null;
    fx.clearStamps();
    setPlay({
      ...p,
      game: undoMove(p.game, 2),
      motion: null,
      selected: null,
      promo: null,
      hint: null,
      speech: botLine("takeBack", p.game.moves.length),
      turn: p.turn + 1,
    });
  }

  function resign() {
    if (paused || play.end) return;
    setConfirmResign(false);
    setHintFor(null);
    setPlay(endGame(play, "resigned", botColor));
  }

  const handleRef = useRef(handleSquare);
  useLayoutEffect(() => {
    handleRef.current = handleSquare;
  });
  const onSquareClick = useCallback((sq: number) => handleRef.current(sq), []);

  // Keys: H hint, Backspace take back, Esc closes the promotion picker / the resign question /
  // deselects. Captured before the game's own Esc (pause menu), which then sees `defaultPrevented`.
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || isTypingTarget(e.target)) return;
    const dialog = document.querySelector('[aria-modal="true"]');
    if (dialog && !dialog.contains(rootRef.current)) return;
    if (e.key === "Escape") {
      if (play.promo) closePromo();
      else if (confirmResign) setConfirmResign(false);
      else if (play.selected !== null && !play.end) setPlay({ ...play, selected: null });
      else return;
      e.preventDefault();
      e.stopPropagation();
    } else if ((e.key === "h" || e.key === "H") && !e.repeat) {
      if (!canHint) return;
      e.preventDefault();
      askHint();
    } else if (e.key === "Backspace" && !e.repeat) {
      if (!canTakeBack) return;
      e.preventDefault();
      takeBack();
    }
  });
  useEffect(() => {
    if (paused) return;
    const listener = (e: KeyboardEvent) => onKey(e);
    window.addEventListener("keydown", listener, true);
    return () => window.removeEventListener("keydown", listener, true);
  }, [paused]);

  // ---------------------------------------------------------------- view
  const { game, selected, end } = play;
  const lastPlayed = game.moves[game.moves.length - 1];
  const lastMove: BoardMove | null = lastPlayed ? { from: lastPlayed.move.from, to: lastPlayed.move.to } : null;
  const dots = myTurn && selected !== null && !paused ? targetsFrom(game.position, selected) : NO_SQUARES;
  const hint = play.hint;
  const highlights = hint ? [hint.from, hint.to] : NO_SQUARES;
  const pulse = hint ? (selected === hint.from ? hint.to : hint.from) : null;
  const caps = captures(game);
  const playerTook = playerColor === "w" ? caps.byWhite : caps.byBlack;
  const botTook = playerColor === "w" ? caps.byBlack : caps.byWhite;
  const playerAhead = (playerColor === "w" ? 1 : -1) * caps.balance;
  const rows = moveRows(game);
  const inCheck = !end && gameStatus(game).inCheck;
  const rival = rivalId ? rivalById(rivalId) : undefined;
  const flip = CHARACTERS[character].piece === "n";

  if (end && reviewOpen) {
    return (
      <div ref={rootRef} className="flex flex-col gap-3 lg:min-h-0 lg:flex-1" data-testid="bot-game">
        <Review game={game} playerColor={playerColor} mistakes={mistakes} onClose={() => setReviewOpen(false)} />
      </div>
    );
  }

  let status: string;
  if (end) status = resultTitle(end.reason, end.outcome);
  else if (paused) status = "Paused";
  else if (botTurn) status = `${name} is thinking…`;
  else if (hintFor !== null) status = "Looking for a good move…";
  else status = inCheck ? "Your move. You are in check!" : "Your move";

  return (
    <div ref={rootRef} className="flex flex-col gap-3 lg:min-h-0 lg:flex-1 lg:flex-row lg:gap-4" data-testid="bot-game">
      <div className="flex w-full justify-center lg:min-h-0 lg:min-w-0 lg:flex-1 lg:justify-start lg:[container-type:size]">
        <div ref={boardRef} className="ig-tr-boardbox ig-play-board relative" data-testid="board-frame">
          <Board
            position={game.position}
            orientation={playerColor === "w" ? "white" : "black"}
            selected={myTurn ? selected : null}
            lastMove={lastMove}
            dots={dots}
            highlights={highlights}
            pulse={pulse}
            motion={play.motion}
            onSquareClick={onSquareClick}
            label="Game board"
          />
          {play.promo ? (
            <div className="ig-play-over" data-testid="promotion-picker">
              <div className="ig-panel ig-pop flex flex-col items-center gap-3 p-4" role="group" aria-label="Promote to">
                <p className="text-[17px] font-semibold text-text">Promote to</p>
                <div className="flex gap-2">
                  {PROMOTIONS.map((p) => (
                    <button
                      key={p.type}
                      type="button"
                      className="ig-btn ig-btn-icon h-16 w-16"
                      aria-label={p.name}
                      title={p.name}
                      onClick={() => promote(p.type)}
                    >
                      <PieceSprite type={p.type} color={playerColor} scale={3} />
                    </button>
                  ))}
                </div>
                <Button size="sm" variant="ghost" onClick={closePromo}>
                  Cancel
                </Button>
              </div>
            </div>
          ) : null}
          {end && !resultHidden ? (
            <div className="ig-play-over" data-testid="result-card">
              <div className="ig-panel ig-pop flex w-[min(100%,400px)] flex-col gap-3 p-4" role="group" aria-label="Game result">
                <p className={`ig-heading text-[24px] leading-tight ${end.outcome === "win" ? "text-brass" : end.outcome === "loss" ? "text-bad" : "text-info"}`} data-testid="result-title">
                  {resultTitle(end.reason, end.outcome)}
                </p>
                {rival ? (
                  <p className="text-[17px] text-text" data-testid="match-line">
                    {end.outcome === "win"
                      ? `You beat ${rival.name}. Title won: ${rival.title}.`
                      : `Match lost. ${rival.name} waits for a rematch after a short cooldown.`}
                  </p>
                ) : null}
                <div className="flex flex-col gap-1">
                  <span className="flex items-center gap-2 text-[17px] font-semibold text-brass tabular-nums" data-testid="result-reward">
                    <Icon name="insight" scale={2} />+{formatNumber(end.reward.amount)} Insight
                  </span>
                  {end.checkmates !== null ? (
                    <span className="flex items-center gap-2 text-[17px] font-semibold text-good tabular-nums" data-testid="result-checkmates">
                      <PieceSprite type="k" color="b" scale={1} />+{formatNumber(Math.floor(end.checkmates))} checkmates
                    </span>
                  ) : null}
                  {sparring && end.outcome === "win" && end.reward.kind !== "sparringWin" ? (
                    <span className="text-[15px] text-muted">A repeat win within 10 minutes pays like a draw.</span>
                  ) : null}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="info" onClick={() => setReviewOpen(true)} disabled={paused}>
                    {mistakes === null ? "Review (analysing…)" : "Review"}
                  </Button>
                  {sparring ? (
                    <>
                      <Button size="sm" variant="primary" onClick={onPlayAgain} disabled={paused}>
                        Play again
                      </Button>
                      <Button size="sm" onClick={onOtherOpponent} disabled={paused}>
                        Other opponent
                      </Button>
                    </>
                  ) : (
                    <Button size="sm" variant="primary" onClick={onContinue}>
                      Continue
                    </Button>
                  )}
                  <Button size="sm" variant="ghost" onClick={() => setResultHidden(true)}>
                    View board
                  </Button>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      <div className="ig-tr-info flex flex-col gap-2 lg:min-h-0 lg:shrink-0">
        <div className="ig-duel-rival">
          <span key={`${play.mood}-${play.speech}`} className={`ig-duel-char ig-duel-mood-${play.mood}`} data-testid="bot-mood" data-mood={play.mood}>
            <Character character={character} mood={play.mood} scale={2} flip={flip} />
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="text-[15px] leading-tight font-semibold text-text">{name}</span>
            <p className="ig-duel-speech ig-play-speech" data-testid="bot-speech" aria-live="polite">
              {play.speech}
            </p>
          </div>
        </div>
        <p className="text-[15px] leading-tight text-muted">
          {strengthLine(BOTS[bot].elo)} · you play {colorName(playerColor)}
        </p>

        <CapturedRow pieces={botTook} plus={-playerAhead} label={`${name.replace(/^The /, "")} took`} />
        <ol ref={listRef} className="ig-inset grid min-h-[72px] grid-cols-[2.25rem_1fr_1fr] content-start gap-x-1 overflow-y-auto px-2 py-1 text-[15px] tabular-nums lg:flex-1" aria-label="Moves" data-testid="move-list">
          {rows.length === 0 ? <li className="col-span-3 text-muted">No moves yet</li> : null}
          {rows.map((r, i) => {
            const last = i === rows.length - 1;
            const lastBlack = last && r.black !== null;
            return (
              <li key={r.number} className="contents">
                <span className="text-muted">{r.number}.</span>
                <span className={last && !lastBlack && r.white ? "bg-brass px-1 text-on-brass" : "px-1 text-text"}>{r.white ?? "…"}</span>
                <span className={lastBlack ? "bg-brass px-1 text-on-brass" : "px-1 text-text"}>{r.black ?? ""}</span>
              </li>
            );
          })}
        </ol>
        <CapturedRow pieces={playerTook} plus={playerAhead} label="You took" />

        <p className={`text-[15px] font-semibold ${inCheck ? "text-bad" : end ? "text-brass" : "text-text"}`} data-testid="game-status" aria-live="polite">
          {status}
        </p>

        {confirmResign && !end ? (
          <div className="ig-inset flex flex-col gap-2 p-2" role="group" aria-label="Resign this game?">
            <span className="text-[15px] font-semibold text-text">Resign this game?</span>
            <div className="grid grid-cols-2 gap-2">
              <Button size="sm" variant="danger" onClick={resign} disabled={paused}>
                Resign
              </Button>
              <Button size="sm" onClick={() => setConfirmResign(false)}>
                Keep playing
              </Button>
            </div>
          </div>
        ) : end ? (
          <div className="grid grid-cols-2 gap-2">
            {resultHidden ? (
              <Button size="sm" variant="primary" onClick={() => setResultHidden(false)}>
                Show result
              </Button>
            ) : null}
            {sparring ? (
              <Button size="sm" onClick={onNewGame} disabled={paused}>
                New game
              </Button>
            ) : null}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {sparring ? (
              <>
                <Button size="sm" variant="info" onClick={askHint} disabled={!canHint} title="Hint (H)">
                  Hint ({play.hintsLeft})
                </Button>
                <Button size="sm" onClick={takeBack} disabled={!canTakeBack} title="Take back (Backspace)">
                  Take back
                </Button>
              </>
            ) : null}
            <Button size="sm" variant="danger" className="col-span-2" onClick={() => setConfirmResign(true)} disabled={paused}>
              Resign
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
