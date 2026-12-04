"use client";

// A rival match played as a full game (rivals 6–8, SPEC §12.1 and §12.4): a full-screen overlay
// that Game.tsx mounts instead of the exam `MatchModal` when the rival's `kind` is "game". First a
// pre-game card (leaving it dispatches nothing), then the game without hints or take-backs; the
// game dispatches `gameResult` and then `matchResult` once it ends.
import { useState } from "react";
import { CHARACTERS, Character } from "@/components/art";
import { PLAYER_CHARACTER, RIVAL_GREETINGS } from "@/components/training/duel";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { Modal } from "@/components/ui/Modal";
import { BOTS } from "@/lib/bot";
import type { Color } from "@/lib/chess";
import { rivalById, type GameAction, type GameState, type RivalId } from "@/lib/game";
import { mulberry32, type Rng } from "@/lib/puzzles";
import { BotGame } from "./BotGame";
import { colorName, openingNames, strengthLine } from "./view";

export interface RivalGameProps {
  state: GameState;
  /** A rival with `kind: "game"`; for any other rival the component renders nothing. */
  rivalId: RivalId;
  dispatch: (action: GameAction) => void;
  /** Current time (the last tick), for `gameResult` and `matchResult`. */
  now: number;
  /** Called when the player leaves the result screen (or leaves before the first move). */
  onClose: () => void;
  /** RNG seed for the bot (tests). Default: the clock, read once when the game starts. */
  seed?: number;
}

export function RivalGame({ state, rivalId, dispatch, now, onClose, seed }: RivalGameProps) {
  const [rng, setRng] = useState<Rng | null>(null);
  const rival = rivalById(rivalId);
  if (!rival || rival.kind !== "game" || !rival.bot || !rival.playerColor) return null;
  const bot = rival.bot;
  const color: Color = rival.playerColor === "white" ? "w" : "b";
  const flip = CHARACTERS[rival.id].piece === "n";

  function start() {
    if (rng) return;
    // The clock is read here, in the click handler (never during render).
    const made = mulberry32(seed ?? Date.now());
    setRng(() => made);
  }

  if (!rng) {
    return (
      <Modal
        title={rival.name}
        onClose={onClose}
        footer={
          <>
            <Button onClick={onClose}>Not yet</Button>
            <Button variant="primary" onClick={start}>
              Start
            </Button>
          </>
        }
      >
        <div className="ig-duel-anim flex flex-col gap-4" data-testid="rival-pregame">
          <div className="ig-duel-faceoff">
            <div className="flex flex-col items-center gap-1">
              <span className="ig-duel-char">
                <Character character={PLAYER_CHARACTER} scale={4} />
              </span>
              <span className="text-[15px] font-semibold text-muted">You</span>
            </div>
            <span className="ig-heading text-[30px]" aria-hidden="true">
              VS
            </span>
            <div className="flex flex-col items-center gap-1">
              <span className="ig-duel-char ig-duel-mood-idle">
                <Character character={rival.id} scale={4} flip={flip} />
              </span>
              <span className="text-[15px] font-semibold text-muted">Elo {rival.elo}</span>
            </div>
          </div>
          <p className="ig-duel-speech ig-duel-speech-wide" data-testid="duel-speech">
            {RIVAL_GREETINGS[rival.id]}
          </p>
          <div className="flex flex-col gap-2 text-[17px] text-text">
            <p data-testid="rival-terms">
              Full game · you play {colorName(color)} · no hints, no take-backs
            </p>
            <p className="text-[15px] text-muted">
              {rival.name} {strengthLine(BOTS[bot].elo)}. Win by checkmate to take the title {rival.title}; a draw or a loss
              ends the match.
            </p>
            <p data-testid="rival-advice">
              <span className="font-semibold text-brass">Remember your opening: </span>
              {openingNames(color).join(" and ")}
            </p>
          </div>
        </div>
      </Modal>
    );
  }

  return (
    <div className="ig-modal-backdrop fixed inset-0 z-50 flex items-stretch justify-center p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Game against ${rival.name}`}
        className="ig-panel ig-pop flex h-full w-full max-w-[calc(100dvh+280px)] flex-col overflow-hidden"
        data-testid="rival-game"
      >
        <header className="flex shrink-0 flex-wrap items-center gap-3 border-b-[3px] border-ink bg-raised px-5 py-2.5">
          <h2 className="ig-heading text-[24px] leading-tight">{rival.name}</h2>
          <Chip tone="brass">Title at stake: {rival.title}</Chip>
          <span className="text-[15px] text-muted">Full game · you play {colorName(color)} · no hints, no take-backs</span>
        </header>
        <div className="flex min-h-0 flex-1 flex-col overflow-auto p-4">
          <BotGame
            state={state}
            dispatch={dispatch}
            now={now}
            paused={false}
            bot={bot}
            playerColor={color}
            mode="rival"
            rivalId={rival.id}
            rng={rng}
            onContinue={onClose}
          />
        </div>
      </div>
    </div>
  );
}
