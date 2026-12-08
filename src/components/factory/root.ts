// The state of the factory root (`FactoryGame`): the game state plus the screen's event counters
// that key one-shot animations (a chisel strike, a finished piece, a finished attack, the
// foreman's last purchase, and the 3.1 flashes: Brilliant and Immortal checkmates, Perfect Cuts).
// The counters are read off the difference between the state before and after an action and off
// `flashesSince` (the last flash id shown is kept here; a boot or a load starts after the newest
// one, so nothing old replays); no game maths happens here.
import { PIECES, flashesSince, reduce, type FactoryAction, type FactoryState, type LoadStatus, type PieceId } from "@/lib/factory";

/** What the foreman bought on his last round. */
export interface ForemanBuy {
  piece: PieceId;
  count: number;
  /** Game clock of the tick that bought them. */
  at: number;
}

export interface ScreenEvents {
  /** +1 per click on the bench that went through (the chisel strikes). */
  benchHits: number;
  /** +1 per click that finished at least one piece (the `+1` pops). */
  benchFinished: number;
  /** Text of the last pop: "+1", "+3". */
  finishedText: string;
  /** Per board: +1 every time an attack on it finished (the king topples, coins fly). */
  boardMates: number[];
  /** Per board: checkmates of its last finished attack (the floating `+N`). */
  boardLastMates: number[];
  foreman: ForemanBuy | null;
  /** Per board: +1 per Brilliant checkmate (stamp, shake, coin fountain). */
  boardBrilliant: number[];
  /** Per board: +1 per Immortal checkmate (shake and fountain on the card). */
  boardImmortal: number[];
  /** +1 per Immortal anywhere (the IMMORTAL!!! stamp over the hall, the fanfare). */
  immortal: number;
  /** +1 per Perfect Cut at the bench, with its text ("+2"). */
  perfectCut: number;
  perfectCutText: string;
  /** Id of the newest flash already turned into a counter. */
  flashSeen: number;
}

export interface Root {
  game: FactoryState;
  /** The save has been read and offline progress applied. */
  loaded: boolean;
  /** How the save loaded ("legacy": a version 1/2 save was kept as a backup). */
  loadStatus: LoadStatus | null;
  events: ScreenEvents;
}

export type RootAction =
  | FactoryAction
  /** The save has been read: take it and replay the time away. */
  | { type: "boot"; save: FactoryState; status: LoadStatus; now: number }
  /** Replace the game (an imported save), then replay the time away. */
  | { type: "load"; save: FactoryState; now: number };

export function emptyEvents(flashSeen = 0): ScreenEvents {
  return {
    benchHits: 0,
    benchFinished: 0,
    finishedText: "+1",
    boardMates: [],
    boardLastMates: [],
    foreman: null,
    boardBrilliant: [],
    boardImmortal: [],
    immortal: 0,
    perfectCut: 0,
    perfectCutText: "+2",
    flashSeen,
  };
}

/** The newest flash id of a state (nothing at or below it is played). */
function newestFlash(game: FactoryState): number {
  return Math.max(game.nextFlashId - 1, ...game.flashes.map((f) => f.id), 0);
}

/** The counters for the flashes newer than the last one seen. */
function flashEvents(game: FactoryState, events: ScreenEvents): ScreenEvents {
  const fresh = flashesSince(game, events.flashSeen);
  if (fresh.length === 0) return events;
  const out: ScreenEvents = { ...events, boardBrilliant: events.boardBrilliant.slice(), boardImmortal: events.boardImmortal.slice() };
  for (const f of fresh) {
    out.flashSeen = Math.max(out.flashSeen, f.id);
    if (f.kind === "brilliant") out.boardBrilliant[f.board] = (out.boardBrilliant[f.board] ?? 0) + 1;
    else if (f.kind === "immortal") {
      out.boardImmortal[f.board] = (out.boardImmortal[f.board] ?? 0) + 1;
      out.immortal += 1;
    } else if (f.kind === "perfectCut") {
      out.perfectCut += 1;
      out.perfectCutText = `+${f.pieces}`;
    }
  }
  return out;
}

export function initRoot(game: FactoryState): Root {
  return { game, loaded: false, loadStatus: null, events: emptyEvents() };
}

/** Counters for the boards whose attack ended in this tick (the attack was due by `now`). */
function finishedAttacks(prev: FactoryState, next: FactoryState, now: number, events: ScreenEvents): ScreenEvents | null {
  let out: ScreenEvents | null = null;
  prev.boards.forEach((board, i) => {
    const attack = board.attack;
    if (!attack || attack.endsAt > now || next.mates <= prev.mates) return;
    // Still the same attack (a long gap is capped by the reducer): it has not finished yet.
    if (next.boards[i]?.attack?.endsAt === attack.endsAt) return;
    out ??= { ...events, boardMates: events.boardMates.slice(), boardLastMates: events.boardLastMates.slice() };
    out.boardMates[i] = (out.boardMates[i] ?? 0) + 1;
    out.boardLastMates[i] = attack.mates;
  });
  return out;
}

/** The workshops bought during a tick (only the foreman buys on a tick): the kind he bought most of. */
function foremanBought(prev: FactoryState, next: FactoryState, now: number): ForemanBuy | null {
  let best: ForemanBuy | null = null;
  for (const p of PIECES) {
    const n = next.workshops[p] - prev.workshops[p];
    if (n > 0 && (!best || n > best.count)) best = { piece: p, count: n, at: now };
  }
  return best;
}

/** `reduce` plus the boot / load steps and the screen's event counters. */
export function rootReduce(root: Root, action: RootAction): Root {
  if (action.type === "boot" || action.type === "load") {
    const game = reduce(action.save, { type: "offline", now: action.now });
    return {
      game,
      loaded: true,
      loadStatus: action.type === "boot" ? action.status : root.loadStatus,
      events: emptyEvents(newestFlash(game)),
    };
  }
  const prev = root.game;
  const game = reduce(prev, action);
  if (game === prev) return root;
  let events = root.events;
  if (action.type === "carve") {
    const piece = prev.bench.piece;
    const made = Math.round(game.stats.made[piece] - prev.stats.made[piece]);
    events = {
      ...events,
      benchHits: events.benchHits + 1,
      benchFinished: made > 0 ? events.benchFinished + 1 : events.benchFinished,
      finishedText: made > 0 ? `+${made}` : events.finishedText,
    };
  } else if (action.type === "tick") {
    events = finishedAttacks(prev, game, action.now, events) ?? events;
    if (game.foreman) {
      const bought = foremanBought(prev, game, action.now);
      if (bought) events = { ...events, foreman: bought };
    }
  } else if (action.type === "reset") {
    events = emptyEvents(newestFlash(game));
  }
  return { ...root, game, events: flashEvents(game, events) };
}
