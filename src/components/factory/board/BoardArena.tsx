"use client";

// The board column of the Board screen (SPEC §15.9): the league backdrop behind the whole column,
// one line above the board (game number and Simul on the left, the Tempo meter on the right), the
// 576 px board with its pieces, CHECK! rings, the incident marker and the effects, and one line
// below it ("Hand 12 · Army 48/s", and the hint of the moment on the right). Pieces are keyed by
// their stable ids from `boardView`; the black pieces of a new position drop in from above (25 ms
// apart, under 300 ms in all) and the white pieces glide home. Effects come from the screen's
// effects store (`boardFx.ts`), read here per part so a damage number never re-renders the board.
//
// Version 4.1 (SPEC §16.4): the board sits in an impact wrapper (`BoardImpact`) that the effects
// nudge, shake and punch (a transform written per frame while an impact plays, nothing otherwise);
// a hit-stop freezes only the effects layer (`.ig-dr-fx[data-stop]`). Behind the board the
// Immortal's rays turn, along the top of its frame the Tempo flames run (the stage's `data-fire`
// wins when it is set), and the effects layer adds sparks, the Brilliant bolt, the checkmate rays
// and flash, the coin rain, the grey board of a fallen flag and the dust of a recruited piece.
import { memo, useEffect, useMemo, useRef, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { IMMORTAL_POWER, type BlackPieceView, type BoardMarker, type BoardView, type TempoView, type WhitePieceView } from "@/lib/factory";
import {
  ArenaBoard,
  ArenaPiece,
  BlunderTag,
  BoardFlash,
  BrilliantBolt,
  BrilliantMoveStamp,
  CaptureBurst,
  CheckRing,
  CoinRain,
  DamagePop,
  FrameFlames,
  FrameFlash,
  GoldenKnightSprite,
  HitSparks,
  ImmortalRays,
  KingTopple,
  LeagueBackdrop,
  MateRays,
  MateStamp,
  RecruitDust,
  TempoMeter,
  squareOrigin,
} from "../art";
import { formatAmount, formatCompact } from "../view";
import type { BoardFxStore, FxSnapshot } from "./boardFx";
import { BoardHitLayer } from "./BoardHitLayer";
import { BOARD_FRAME, BOARD_SIDE, PIECE_SCALE, SQUARE, dropDelayMs } from "./layout";

export interface BoardArenaProps {
  view: BoardView;
  tempo: TempoView;
  store: BoardFxStore;
  paused: boolean;
  onHit: (square: number) => void;
  /** The hint of the moment, right-aligned under the board (null for none). */
  hint: string | null;
}

/** Reads one part of the effects snapshot (a stable reference while that part does not change). */
function useFxPart<T>(store: BoardFxStore, pick: (s: FxSnapshot) => T): T {
  return useSyncExternalStore(store.subscribe, () => pick(store.getSnapshot()), () => pick(store.getSnapshot()));
}

const pickHits = (s: FxSnapshot) => s.hits;
const pickBumps = (s: FxSnapshot) => s.bumps;
const pickRecruits = (s: FxSnapshot) => s.recruits;
const pickImmortal = (s: FxSnapshot) => s.immortal;
const pickFrameFlash = (s: FxSnapshot) => s.frameFlash;
const pickGrey = (s: FxSnapshot) => s.grey;

const dropStyles = new Map<number, CSSProperties>();
/** The drop-in delay as a style object, one per delay (so the memoised pieces keep equal props). */
function dropStyle(delay: number): CSSProperties {
  let style = dropStyles.get(delay);
  if (!style) {
    style = { "--drop-delay": `${delay}ms` } as CSSProperties;
    dropStyles.set(delay, style);
  }
  return style;
}

/** Pieces on rank 8 carry their tags below them, so nothing sticks out over the line above the board. */
const topRank = (square: number) => square >= 56;

const BlackPieces = memo(function BlackPieces({ black, store }: { black: readonly BlackPieceView[]; store: BoardFxStore }) {
  const hits = useFxPart(store, pickHits);
  return (
    <>
      {black.map((b, i) => (
        <ArenaPiece
          key={b.id}
          kind={b.kind}
          color="black"
          square={b.square}
          scale={PIECE_SCALE}
          hp={b.hp}
          maxHp={b.maxHp}
          golden={b.golden}
          guarded={b.guarded}
          exposed={b.exposed}
          hitKey={hits[b.id]}
          className={`ig-bs-drop ${topRank(b.square) ? "ig-bs-top" : ""}`}
          style={dropStyle(dropDelayMs(i, black.length))}
        />
      ))}
    </>
  );
});

const WhitePieces = memo(function WhitePieces({ white, store }: { white: readonly WhitePieceView[]; store: BoardFxStore }) {
  const bumps = useFxPart(store, pickBumps);
  const recruits = useFxPart(store, pickRecruits);
  return (
    <>
      {white.map((w) => {
        const bump = bumps[w.id];
        const recruit = recruits[w.id];
        return (
          <ArenaPiece
            key={w.id}
            kind={w.kind}
            color="white"
            square={w.square}
            scale={PIECE_SCALE}
            promoted={w.promoted}
            bumpToward={bump ? bump.to : null}
            bumpKey={bump?.n}
            className={recruit ? "ig-bs-white ig-dr-recruit" : "ig-bs-white"}
          />
        );
      })}
    </>
  );
});

/** The incident on the board: the Golden Knight, the Blunder's "?!" or the Brilliancy's "!!". */
const Marker = memo(function Marker({ marker }: { marker: BoardMarker }) {
  if (marker.kind === "goldenKnight") return <GoldenKnightSprite square={marker.square} scale={PIECE_SCALE} label="Golden Knight: hit it for Blitz" />;
  if (marker.kind === "blunder") return <BlunderTag square={marker.square} totalMs={marker.totalMs} msLeft={marker.msLeft} />;
  if (marker.phase !== "offered") return null;
  const o = squareOrigin(marker.square, SQUARE);
  return (
    <span className="ig-bs-brilliancy" style={{ transform: `translate(${o.x}px, ${o.y}px)` }} data-testid="brilliancy-marker" role="img" aria-label="Brilliancy: hit it for a bonus puzzle">
      <span className="ig-bd4-tag ig-bs-brilliancy-tag">!!</span>
    </span>
  );
});

/** Damage numbers, bursts, the toppled king and the small tags: the part of the effects that changes most. */
const QuickEffects = memo(function QuickEffects({ store }: { store: BoardFxStore }) {
  const fx = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  return (
    <>
      {fx.boardFlash ? <BoardFlash key={fx.boardFlash.key} tone={fx.boardFlash.tone} /> : null}
      {fx.rays ? <MateRays key={fx.rays.key} square={fx.rays.square} compact={fx.rays.compact} /> : null}
      {fx.topple ? <KingTopple key={fx.topple.id} square={fx.topple.square} scale={PIECE_SCALE} /> : null}
      {fx.dust.map((d) => (
        <RecruitDust key={d.id} square={d.square} />
      ))}
      {fx.sparks.map((sp) => (
        <HitSparks key={sp.id} square={sp.square} gold={sp.gold} seed={sp.id} />
      ))}
      {fx.bolt ? <BrilliantBolt key={fx.bolt.key} square={fx.bolt.square} /> : null}
      {fx.bursts.map((b) => (
        <CaptureBurst key={b.id} square={b.square} kind={b.kind} golden={b.golden} seed={b.id} scale={PIECE_SCALE} />
      ))}
      {fx.pops.map((p) =>
        topRank(p.square) ? (
          <span key={p.id} className="ig-bs-top">
            <DamagePop square={p.square} amount={p.amount} variant={p.variant} offsetX={p.offsetX} />
          </span>
        ) : (
          <DamagePop key={p.id} square={p.square} amount={p.amount} variant={p.variant} offsetX={p.offsetX} />
        ),
      )}
      {fx.marks.map((m) => {
        const o = squareOrigin(m.square, SQUARE);
        return (
          <span key={m.id} className="ig-bs-mark" data-tone={m.tone} style={{ left: o.x + SQUARE / 2, top: o.y + 6 }} data-testid="board-mark">
            {m.text}
          </span>
        );
      })}
      {fx.brilliant ? <BrilliantNear key={fx.brilliant.key} square={fx.brilliant.square} playKey={fx.brilliant.key} /> : null}
      {fx.immortal ? <CoinRain key={fx.immortal.key} /> : null}
      <MateStamp playKey={fx.mate?.key ?? null} gain={fx.mate?.gain} immortal={fx.mate?.immortal} immortalFactor={fx.immortal?.factor ?? IMMORTAL_POWER} />
      {fx.flag ? (
        <span key={fx.flag.key} className="ig-bs-flag" role="status" data-testid="flag-stamp">
          <span className="ig-bs-flag-band">FLAG FELL</span>
        </span>
      ) : null}
    </>
  );
});

/** BRILLIANT MOVE!! in a box around the square (kept inside the board). */
function BrilliantNear({ square, playKey }: { square: number; playKey: number }) {
  const o = squareOrigin(square, SQUARE);
  const w = 360;
  const h = 96;
  const left = Math.max(0, Math.min(BOARD_SIDE - w, o.x + SQUARE / 2 - w / 2));
  const top = Math.max(0, Math.min(BOARD_SIDE - h, o.y - h));
  return (
    <span className="ig-bs-brilliant" style={{ left, top, width: w, height: h }}>
      <BrilliantMoveStamp playKey={playKey} />
    </span>
  );
}

/** "Game 1,136" (compact from 10,000: "Game 52.3K") or "Boss fight": the left of the line above the board. */
export function boardCaption(view: Pick<BoardView, "phase" | "gameNo">): string {
  if (view.phase === "boss" || view.phase === "bossWon" || view.phase === "bossLost") return "Boss fight";
  return `Game ${formatCompact(view.gameNo)}`;
}

/**
 * The wrapper the impacts move (SPEC §16.4): while an impact plays, one transform per frame from
 * `store.impact.sample`; at rest no transform and no frame loop. A hit-stop marks the effects layer
 * (`data-stop`), which pauses its animations; the game runs on. Behind the board the Immortal's
 * rays, along its top the Tempo flames, over its frame the Brilliant flash; a fallen flag greys it.
 */
const BoardImpact = memo(function BoardImpact({ store, fire, children }: { store: BoardFxStore; fire: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const immortal = useFxPart(store, pickImmortal);
  const frameFlash = useFxPart(store, pickFrameFlash);
  const grey = useFxPart(store, pickGrey);
  useEffect(() => {
    const impact = store.impact;
    let raf = 0;
    let stopped = false;
    let written = "";
    const frame = () => {
      raf = 0;
      const el = ref.current;
      if (!el) return;
      const f = impact.sample(performance.now());
      // Whole pixels and a few scale steps: most frames repeat the last value, which is not rewritten.
      const transform = f.x !== 0 || f.y !== 0 || f.scale !== 1 ? `translate(${f.x}px, ${f.y}px) scale(${f.scale.toFixed(3)})` : "";
      if (transform !== written) {
        written = transform;
        el.style.transform = transform;
      }
      if (f.frozen !== stopped) {
        stopped = f.frozen;
        el.querySelector(".ig-dr-fx")?.toggleAttribute("data-stop", stopped);
      }
      if (f.active) raf = requestAnimationFrame(frame);
    };
    const start = () => {
      if (!raf && typeof requestAnimationFrame === "function") raf = requestAnimationFrame(frame);
    };
    const off = impact.subscribe(start);
    return () => {
      off();
      if (raf) cancelAnimationFrame(raf);
    };
  }, [store]);
  return (
    <div ref={ref} className="ig-dr-impact" data-grey={grey ? grey.key : undefined} data-testid="board-impact">
      {immortal ? <ImmortalRays key={immortal.key} /> : null}
      <FrameFlames on={fire} />
      {children}
      {frameFlash ? <FrameFlash key={frameFlash.key} /> : null}
    </div>
  );
});

export const BoardArena = memo(function BoardArena({ view, tempo, store, paused, onHit, hint }: BoardArenaProps) {
  const targets = useMemo(() => {
    const set = new Set<number>(view.black.map((b) => b.square));
    if (view.marker && (view.marker.kind !== "brilliancy" || view.marker.phase === "offered")) set.add(view.marker.square);
    return set;
  }, [view.black, view.marker]);
  const king = view.black.find((b) => b.kind === "king");
  const kingOrigin = king ? squareOrigin(king.square, SQUARE) : null;
  const danger = view.phase === "boss";
  return (
    <section className="ig-bs-column" aria-label="The board" data-testid="board-column" data-phase={view.phase}>
      <LeagueBackdrop league={view.league} className="ig-bs-backdrop" />
      <div className="ig-bs-above">
        <span className="ig-bs-line-text" data-testid="board-game">
          {boardCaption(view)}
          {view.simul > 1 ? <span className="text-brass"> · Simul ×{formatCompact(view.simul)}</span> : null}
        </span>
        {tempo.unlocked ? (
          <span title="Tempo: hit by hand to heat it up; it cools down after 3 s without">
            <TempoMeter value={tempo.value} multiplier={tempo.goldMult} onFire={tempo.onFire} className="ig-bs-tempo" />
          </span>
        ) : null}
      </div>
      <div className="ig-bs-board">
        <BoardImpact store={store} fire={tempo.unlocked && tempo.onFire}>
          <ArenaBoard simul={view.simul} danger={danger} coords={false} style={{ "--frame": `${BOARD_FRAME}px` } as CSSProperties}>
            <WhitePieces white={view.white} store={store} />
            <BlackPieces black={view.black} store={store} />
            {view.black.map((b) =>
              b.check ? (
                <span key={`check-${b.id}`} className={topRank(b.square) ? "ig-bs-top" : undefined}>
                  <CheckRing square={b.square} totalMs={b.check.totalMs} msLeft={b.check.msLeft} checkKey={b.id} />
                </span>
              ) : null,
            )}
            {view.marker ? <Marker marker={view.marker} /> : null}
            <div className="ig-dr-fx">
              <QuickEffects store={store} />
            </div>
            <BoardHitLayer paused={paused} holdRate={view.holdRate} targets={targets} onHit={onHit} />
            {kingOrigin ? (
              <span
                className="ig-bs-anchor"
                style={{ transform: `translate(${kingOrigin.x}px, ${kingOrigin.y}px)` }}
                data-factory-tutorial="king"
                aria-hidden="true"
              />
            ) : null}
          </ArenaBoard>
        </BoardImpact>
      </div>
      <div className="ig-bs-below">
        <span className="ig-bs-line-text" data-testid="board-power">
          Hand {formatAmount(view.handPower)} · Army {formatAmount(view.armyDps)}/s
        </span>
        {hint ? (
          <span className="ig-bs-hint" data-testid="board-hint">
            {hint}
          </span>
        ) : null}
      </div>
    </section>
  );
});
