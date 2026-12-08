// The state of the root (`FactoryGame`): the game state plus the screen's event counters that key
// one-shot animations and sounds. The counters are read off `flashesSince` (the last flash id
// shown is kept here; a boot or a load starts after the newest one, so nothing old replays); no
// game maths happens here. Version 4 counts captures, checkmates and Immortal checkmates. The board
// screen plays the flashes itself (`useBoardFx`): it plays every flash above `floor` once, and
// starts over at `floor` whenever `epoch` changes (a boot, a load or a new game).
import { flashesSince, reduce, type FactoryAction, type FactoryState, type LoadStatus } from "@/lib/factory";

export interface ScreenEvents {
  /** +1 per capture (hand, ghost or army). */
  captures: number;
  /** +1 per checkmate (a normal game or a boss), and the checkmates of the last one. */
  checkmates: number;
  lastMates: number;
  /** +1 per Immortal checkmate. */
  immortal: number;
  /** Id of the newest flash already turned into a counter. */
  flashSeen: number;
  /** The newest flash id at the last boot, load or new game: nothing at or below it is played. */
  floor: number;
  /** +1 per boot, load and new game (flash ids may start over). */
  epoch: number;
}

export interface Root {
  game: FactoryState;
  /** The save has been read and offline progress applied. */
  loaded: boolean;
  /** How the save loaded ("legacy" / "v3": an older save was kept as a backup). */
  loadStatus: LoadStatus | null;
  events: ScreenEvents;
}

export type RootAction =
  | FactoryAction
  /** The save has been read: take it and replay the time away. */
  | { type: "boot"; save: FactoryState; status: LoadStatus; now: number }
  /** Replace the game (an imported save), then replay the time away. */
  | { type: "load"; save: FactoryState; now: number };

export function emptyEvents(flashSeen = 0, epoch = 0): ScreenEvents {
  return { captures: 0, checkmates: 0, lastMates: 0, immortal: 0, flashSeen, floor: flashSeen, epoch };
}

/** The newest flash id of a state (nothing at or below it is played). */
function newestFlash(game: FactoryState): number {
  return Math.max(game.nextFlashId - 1, ...game.flashes.map((f) => f.id), 0);
}

/** The counters for the flashes newer than the last one seen. */
function flashEvents(game: FactoryState, events: ScreenEvents): ScreenEvents {
  const fresh = flashesSince(game, events.flashSeen);
  if (fresh.length === 0) return events;
  const out: ScreenEvents = { ...events };
  for (const f of fresh) {
    out.flashSeen = Math.max(out.flashSeen, f.id);
    if (f.kind === "capture") out.captures += 1;
    else if (f.kind === "checkmate") {
      out.checkmates += 1;
      out.lastMates = f.mates;
      if (f.immortal) out.immortal += 1;
    }
  }
  return out;
}

export function initRoot(game: FactoryState): Root {
  return { game, loaded: false, loadStatus: null, events: emptyEvents() };
}

/** `reduce` plus the boot / load steps and the screen's event counters. */
export function rootReduce(root: Root, action: RootAction): Root {
  if (action.type === "boot" || action.type === "load") {
    const game = reduce(action.save, { type: "offline", now: action.now });
    return {
      game,
      loaded: true,
      loadStatus: action.type === "boot" ? action.status : root.loadStatus,
      events: emptyEvents(newestFlash(game), root.events.epoch + 1),
    };
  }
  const prev = root.game;
  const game = reduce(prev, action);
  if (game === prev) return root;
  const events = action.type === "reset" ? emptyEvents(newestFlash(game), root.events.epoch + 1) : root.events;
  return { ...root, game, events: flashEvents(game, events) };
}
