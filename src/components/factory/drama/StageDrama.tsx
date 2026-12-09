"use client";

// The stage-level drama of version 4.1 (SPEC §16.4), mounted inside the 1280×720 stage above the
// screen: text flying to the cards ("+4" to the checkmates, "−5 s" to the clock), the VS splash of
// a fight, the red stage edge on CHECK!, DEFEATED with shards over the boss's portrait, the retry
// ring after a lost fight, the last ten seconds of a fight (the vignette pulses red once a second,
// the clock thumps, a tick sounds), and the shop's life (a bought row flashes green and sparks, its
// icon hops; a row that becomes affordable shimmers once; a recruited piece pops into its slot of
// "Your set"; the gold and checkmates counters roll when they change). Effects read the board's
// effects store (`BoardFxContext`); the shop and counters are found by attribute
// (`data-shop-row`, `data-set-slot`, `data-gold-counter`, `data-mates-counter`) and skipped when
// missing. Nothing here takes pointer events.
import { memo, useContext, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { BOSS_COOLDOWN_MS, bossCardView, canBuyNode, isNodeId, type FactoryState, type PieceId } from "@/lib/factory";
import { prefersReducedMotion } from "@/components/fx";
import { FlightText, CLOCK_LOW_MS, useReducedMotion } from "../art";
import { BoardFxContext, domStagePort, playClass, squareInStage, stageTarget, targetBox } from "../board/useBoardFx";
import type { BoardFxStore, FxSnapshot } from "../board/boardFx";
import { playThrottled } from "../view";
import { VsSplash } from "./VsSplash";

/** Shards that fly off the beaten boss's portrait. */
export const DEFEAT_SHARDS = 10;
/** Sparks off a bought row. */
export const BUY_SPARKS = 6;
/** Counter rolls at most this often. */
const ROLL_GAP_MS = 250;
/** Between purchases the shop rows and counters are looked at this often (the state ticks faster). */
const SCAN_GAP_MS = 250;

function useFxPart<T>(store: BoardFxStore, pick: (s: FxSnapshot) => T): T {
  return useSyncExternalStore(store.subscribe, () => pick(store.getSnapshot()), () => pick(store.getSnapshot()));
}

const pickFlights = (s: FxSnapshot) => s.flights;
const pickVs = (s: FxSnapshot) => s.vs;
const pickDefeat = (s: FxSnapshot) => s.defeat;
const pickEdge = (s: FxSnapshot) => s.edge;

const FlightLayer = memo(function FlightLayer({ store }: { store: BoardFxStore }) {
  const flights = useFxPart(store, pickFlights);
  if (flights.length === 0) return null;
  return (
    <div className="ig-dr-layer" aria-hidden="true">
      {flights.map((f) => (
        <FlightText key={f.id} from={f.from} to={f.to} text={f.text} tone={f.tone} />
      ))}
    </div>
  );
});

const VsLayer = memo(function VsLayer({ store, bossId, bossName }: { store: BoardFxStore; bossId: Parameters<typeof VsSplash>[0]["bossId"] | null; bossName: string }) {
  const vs = useFxPart(store, pickVs);
  const reduced = useReducedMotion();
  if (!vs || !bossId) return null;
  return <VsSplash key={vs.key} bossId={bossId} bossName={bossName} still={reduced} />;
});

const EdgeLayer = memo(function EdgeLayer({ store }: { store: BoardFxStore }) {
  const edge = useFxPart(store, pickEdge);
  const reduced = useReducedMotion();
  if (!edge || reduced) return null;
  return <span key={edge.key} className="ig-dr-edge" data-testid="stage-edge" aria-hidden="true" />;
});

/** Where an overlay sits on the boss's portrait (measured once, when it mounts); else over the board's top. */
function portraitSpot(): { x: number; y: number; w: number; h: number } | null {
  try {
    const box = targetBox("portrait");
    if (box) return { x: box.x + box.width / 2, y: box.y + box.height / 2, w: box.width, h: box.height };
    const top = squareInStage(59);
    return top ? { x: top.x - 36, y: top.y + 60, w: 96, h: 96 } : null;
  } catch {
    return null;
  }
}

type Spot = NonNullable<ReturnType<typeof portraitSpot>>;

/** The portrait's spot, measured once after mount (the card is in the document by then). */
function usePortraitSpot(): Spot | null {
  const [spot, setSpot] = useState<Spot | null>(null);
  useLayoutEffect(() => {
    // A measurement of the committed layout: it has to happen after the commit.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSpot(portraitSpot());
  }, []);
  return spot;
}

/**
 * Half the DEFEATED stamp's width and a margin: the stamp's centre stays this far from the stage's
 * left edge, so the word is never cut by it (the portrait sits close to that edge).
 */
export const DEFEAT_MIN_X = 128;

function DefeatStamp() {
  const spot = usePortraitSpot();
  const reduced = useReducedMotion();
  if (!spot) return null;
  return (
    <span className={`ig-dr-defeat ${reduced ? "ig-dr-still" : ""}`} style={{ left: Math.max(DEFEAT_MIN_X, spot.x), top: spot.y } as CSSProperties} data-testid="defeat-stamp" role="status">
      {reduced
        ? null
        : Array.from({ length: DEFEAT_SHARDS }, (_, i) => (
            <span key={i} className="ig-dr-shard" style={{ "--a": `${i * (360 / DEFEAT_SHARDS) + 9}deg`, "--r": `${70 + (i % 3) * 26}px` } as CSSProperties} aria-hidden="true" />
          ))}
      <span className="ig-dr-defeat-word font-display">DEFEATED</span>
    </span>
  );
}

const DefeatLayer = memo(function DefeatLayer({ store }: { store: BoardFxStore }) {
  const defeat = useFxPart(store, pickDefeat);
  if (!defeat) return null;
  return <DefeatStamp key={defeat.key} />;
});

/** The wait after a lost fight: a ring around the boss's portrait that fills until CHALLENGE is back. */
function RetryRing({ msLeft, paused }: { msLeft: number; paused: boolean }) {
  const spot = usePortraitSpot();
  const [start] = useState(msLeft);
  if (!spot) return null;
  const size = Math.max(spot.w, spot.h) + 20;
  const elapsed = Math.max(0, Math.min(BOSS_COOLDOWN_MS, BOSS_COOLDOWN_MS - start));
  return (
    <span
      className="ig-dr-retry"
      style={
        {
          left: spot.x,
          top: spot.y,
          width: size,
          height: size,
          "--retry-ms": `${BOSS_COOLDOWN_MS}ms`,
          "--retry-delay": `-${Math.round(elapsed)}ms`,
          animationPlayState: paused ? "paused" : undefined,
        } as CSSProperties
      }
      data-testid="retry-ring"
      role="timer"
      aria-label={`Challenge again in ${Math.ceil(msLeft / 1000)} s`}
    />
  );
}

/** The last ten seconds of a fight: a red vignette that pulses once a second, the clock thumps, a tick. */
function LastSeconds({ state, msLeft, paused }: { state: FactoryState; msLeft: number; paused: boolean }) {
  const secs = Math.ceil(msLeft / 1000);
  const settings = useRef(state.settings);
  useEffect(() => {
    settings.current = state.settings;
  });
  useEffect(() => {
    if (paused) return;
    playThrottled("tick", settings.current, 800);
    domStagePort.thump("clock", 0);
  }, [secs, paused]);
  const reduced = useReducedMotion();
  return <span className={`ig-dr-lowtime ${reduced || paused ? "ig-dr-still" : ""}`} data-testid="low-time" aria-hidden="true" />;
}

interface ShopSpark {
  id: number;
  x: number;
  y: number;
  /** The row left the list on the purchase: a green flash stands where it was. */
  ghost: { w: number; h: number; top: number } | null;
}

interface RowBox {
  left: number;
  top: number;
  w: number;
  h: number;
}

const PIECES: readonly PieceId[] = ["pawn", "knight", "bishop", "rook", "queen"];

function armyCounts(state: FactoryState): Record<PieceId, number> {
  const out: Record<PieceId, number> = { pawn: 0, knight: 0, bishop: 0, rook: 0, queen: 0 };
  for (const w of state.army) out[w.kind] += 1;
  return out;
}

/** The shop's life and the counters' roll, from state changes (a purchase raises a level). */
function ShopLife({ state, epoch }: { state: FactoryState; epoch: number }) {
  const prev = useRef<{
    epoch: number;
    upgrades: FactoryState["upgrades"];
    affordable: Set<string>;
    army: Record<PieceId, number>;
    armyLen: number;
    gold: number;
    mates: number;
    rolledAt: number;
    scannedAt: number;
  } | null>(null);
  const [sparks, setSparks] = useState<ShopSpark[]>([]);
  const nextId = useRef(1);
  // Where each shop row stood at the last commit, measured only when the rows change: a row
  // bought out of "Up next" is gone by the time the purchase shows, so its flash stands here.
  const rows = useRef<{ ids: string; boxes: Map<string, RowBox> }>({ ids: "", boxes: new Map() });

  useEffect(() => {
    const stale = () => {
      rows.current = { ids: "", boxes: new Map() };
    };
    window.addEventListener("resize", stale);
    return () => window.removeEventListener("resize", stale);
  }, []);

  useEffect(() => {
    const p = prev.current && prev.current.epoch === epoch ? prev.current : null;
    const now = typeof performance !== "undefined" ? performance.now() : 0;
    // The state changes every tick: between purchases the shop is looked at four times a second.
    if (p && p.upgrades === state.upgrades && p.armyLen === state.army.length && now - p.scannedAt < SCAN_GAP_MS) return;
    const stage = typeof document !== "undefined" ? document.querySelector("[data-board-stage]") : null;
    const reduced = prefersReducedMotion();
    const army = armyCounts(state);
    const affordable = new Set<string>();
    const bought = new Set<string>();
    const fresh: ShopSpark[] = [];
    if (stage && p && !reduced) {
      if (p.upgrades !== state.upgrades) {
        for (const [id, level] of Object.entries(state.upgrades)) {
          if ((level ?? 0) <= (p.upgrades[id as keyof typeof p.upgrades] ?? 0)) continue;
          bought.add(id);
          const row = stage.querySelector(`[data-shop-row="${CSS.escape(id)}"]`);
          if (!row) {
            const was = rows.current.boxes.get(id);
            if (was) fresh.push({ id: nextId.current++, x: was.left + 36, y: was.top + was.h / 2, ghost: { w: was.w, h: was.h, top: was.h / 2 } });
            continue;
          }
          playClass(row, ["ig-dr-bought-a", "ig-dr-bought-b"], 640);
          const s = stage.getBoundingClientRect();
          const r = row.getBoundingClientRect();
          if (r.width > 0) fresh.push({ id: nextId.current++, x: r.left - s.left + 36, y: r.top - s.top + r.height / 2, ghost: null });
        }
      }
      for (const kind of PIECES) {
        for (let n = p.army[kind] + 1; n <= army[kind] && n - p.army[kind] <= 4; n++) {
          const slot = stage.querySelector(`[data-set-slot="${kind}-${n}"]`);
          if (slot) playClass(slot, ["ig-dr-slotpop-a", "ig-dr-slotpop-b"], 520);
        }
      }
    }
    if (stage) {
      const list = stage.querySelectorAll("[data-shop-row]");
      const ids: string[] = [];
      list.forEach((row) => {
        const id = row.getAttribute("data-shop-row") ?? "";
        ids.push(id);
        if (!isNodeId(id) || !canBuyNode(state, id)) return;
        affordable.add(id);
        if (p && !reduced && !p.affordable.has(id) && !bought.has(id)) playClass(row, ["ig-dr-shimmer-a", "ig-dr-shimmer-b"], 760);
      });
      const key = ids.join(" ");
      if (key !== rows.current.ids) {
        const s = stage.getBoundingClientRect();
        const boxes = new Map<string, RowBox>();
        list.forEach((row) => {
          const r = row.getBoundingClientRect();
          if (r.width > 0) boxes.set(row.getAttribute("data-shop-row") ?? "", { left: r.left - s.left, top: r.top - s.top, w: r.width, h: r.height });
        });
        rows.current = { ids: key, boxes };
      }
    }
    // The counters roll on a change (gold: a purchase or a jump of 5 % and more).
    let rolledAt = p?.rolledAt ?? 0;
    if (stage && p && !reduced && now - rolledAt >= ROLL_GAP_MS) {
      const mates = Math.floor(state.mates);
      const goldJump = state.gold < p.gold - 0.5 || state.gold >= p.gold * 1.05 + 1;
      if (mates !== p.mates) {
        const el = stageTarget("mates");
        if (el) playClass(el, ["ig-dr-roll-a", "ig-dr-roll-b"], 300);
        rolledAt = now;
      }
      if (goldJump) {
        const el = stageTarget("gold");
        if (el) playClass(el, ["ig-dr-roll-a", "ig-dr-roll-b"], 300);
        rolledAt = now;
      }
    }
    prev.current = { epoch, upgrades: state.upgrades, affordable, army, armyLen: state.army.length, gold: state.gold, mates: Math.floor(state.mates), rolledAt, scannedAt: now };
    if (fresh.length > 0) {
      // The sparks sit where the bought row is on screen: known only from the committed layout.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSparks((list) => [...list, ...fresh].slice(-4));
      const ids = new Set(fresh.map((f) => f.id));
      setTimeout(() => setSparks((list) => list.filter((x) => !ids.has(x.id))), 560);
    }
  }, [state, epoch]);

  if (sparks.length === 0) return null;
  return (
    <div className="ig-dr-layer" aria-hidden="true">
      {sparks.map((s) => (
        <span key={s.id} className="ig-dr-buysparks" style={{ left: s.x, top: s.y }} data-testid="buy-sparks">
          {s.ghost ? <span className="ig-dr-boughtghost" style={{ left: -36, top: -s.ghost.top, width: s.ghost.w, height: s.ghost.h }} data-testid="bought-ghost" /> : null}
          {Array.from({ length: BUY_SPARKS }, (_, i) => (
            <span key={i} className="ig-dr-buyspark" style={{ "--a": `${i * (360 / BUY_SPARKS) + 15}deg` } as CSSProperties} />
          ))}
        </span>
      ))}
    </div>
  );
}

export interface StageDramaProps {
  state: FactoryState;
  /** `ScreenEvents.epoch`: a boot, load or new game starts the shop's memory over. */
  epoch: number;
  /** A dialog or the title is up: the clock's last seconds hold. */
  paused: boolean;
}

/** Everything of §16.4 that plays over the whole stage. Needs `BoardFxContext`; renders nothing without it. */
export function StageDrama({ state, epoch, paused }: StageDramaProps) {
  const store = useContext(BoardFxContext);
  const card = bossCardView(state, state.lastSeen);
  const fight = card?.fight ?? null;
  const low = fight !== null && fight.msLeft > 0 && fight.msLeft <= CLOCK_LOW_MS;
  const lost = card !== null && card.cooldownMs > 0 && !fight;
  return (
    <>
      {store ? (
        <>
          <EdgeLayer store={store} />
          <FlightLayer store={store} />
          <DefeatLayer store={store} />
          <VsLayer store={store} bossId={card?.bossId ?? null} bossName={card?.name ?? ""} />
        </>
      ) : null}
      {low && fight ? <LastSeconds state={state} msLeft={fight.msLeft} paused={paused} /> : null}
      {lost && card ? <RetryRing key={state.boss.cooldownUntil} msLeft={card.cooldownMs} paused={paused} /> : null}
      <ShopLife state={state} epoch={epoch} />
    </>
  );
}
