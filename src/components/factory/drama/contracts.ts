// Contract between the root (`FactoryGame.tsx`) and the drama layer (the Brilliancy puzzle, the
// ceremonies). The root mounts both components at all times; each decides from the state whether
// it shows anything.
import type { FactoryAction, FactoryState } from "@/lib/factory";

export interface DramaProps {
  state: FactoryState;
  dispatch: (action: FactoryAction) => void;
  /** Game clock of the latest tick (ms); re-rendered about ten times per second. */
  now: number;
  /** Current game clock for dispatching actions (`dispatch({ type: "brilliancyResult", solved, now: clock() })`). */
  clock: () => number;
  /** True while the pause menu, the title screen or a settings dialog is open: no input, no sounds. */
  paused: boolean;
}
