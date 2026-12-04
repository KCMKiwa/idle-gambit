"use client";

// Play (SPEC §12.4, §12.7): the centre stage in "Play" mode. Sparring against the bots: bot cards
// → colour choice → the game (`BotGame`) → result, review, play again.
import { useState } from "react";
import { BOTS } from "@/lib/bot";
import type { Color } from "@/lib/chess";
import type { BotId } from "@/lib/curriculumIds";
import { botRows, type GameAction, type GameState } from "@/lib/game";
import { mulberry32, type Rng } from "@/lib/puzzles";
import { BotGame } from "./BotGame";
import { BotPicker, ColourPick, type ColourChoice } from "./BotPicker";

export interface PlayScreenProps {
  state: GameState;
  dispatch: (action: GameAction) => void;
  /** Current time (the last tick), for reward cooldowns and `gameResult`. */
  now: number;
  /** True while a modal or another overlay is open: the bot does not move, no keyboard shortcuts. */
  paused: boolean;
  /** RNG seed for the bot (tests). Default: the clock, read once on the first pick. */
  seed?: number;
}

type View =
  | { kind: "pick" }
  | { kind: "colour"; bot: BotId }
  | { kind: "game"; bot: BotId; color: Color; serial: number };

export function PlayScreen({ state, dispatch, now, paused, seed }: PlayScreenProps) {
  const [view, setView] = useState<View>({ kind: "pick" });
  const [rng, setRng] = useState<Rng | null>(null);
  const rows = botRows(state, now);

  /** The RNG, made on first use: the clock is read here, in an event handler, never in render. */
  function ensureRng(): Rng {
    if (rng) return rng;
    const made = mulberry32(seed ?? Date.now());
    // A function in state is stored through an updater so React does not call it.
    setRng(() => made);
    return made;
  }

  function pick(bot: BotId) {
    if (paused || !rows.some((r) => r.bot === bot && r.available)) return;
    ensureRng();
    setView({ kind: "colour", bot });
  }

  function choose(bot: BotId, choice: ColourChoice) {
    if (paused) return;
    const r = ensureRng();
    const color: Color = choice === "random" ? (r() < 0.5 ? "w" : "b") : choice;
    setView({ kind: "game", bot, color, serial: 1 });
  }

  let body;
  if (view.kind === "game" && rng) {
    const { bot, color, serial } = view;
    body = (
      <BotGame
        key={serial}
        state={state}
        dispatch={dispatch}
        now={now}
        paused={paused}
        bot={bot}
        playerColor={color}
        mode="sparring"
        rng={rng}
        onPlayAgain={() => setView({ kind: "game", bot, color, serial: serial + 1 })}
        onOtherOpponent={() => setView({ kind: "pick" })}
        onNewGame={() => setView({ kind: "colour", bot })}
      />
    );
  } else if (view.kind === "colour") {
    const { bot } = view;
    body = (
      <ColourPick
        bot={bot}
        elo={BOTS[bot].elo}
        disabled={paused}
        onChoose={(c) => choose(bot, c)}
        onBack={() => setView({ kind: "pick" })}
      />
    );
  } else {
    body = <BotPicker state={state} rows={rows} now={now} disabled={paused} onPick={pick} />;
  }

  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="play-screen">
      {body}
    </div>
  );
}
