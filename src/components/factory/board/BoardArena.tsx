"use client";

// The board column of the Board screen (SPEC §15.9): the league backdrop behind the whole column,
// one line above the board (game number and Simul on the left, the Tempo meter on the right), the
// 576 px board with its pieces, CHECK! rings, the incident marker and the effects, and one line
// below it ("Hand 12 · Army 48/s", and the hint of the moment on the right). Pieces are keyed by
// their stable ids from `boardView`; the black pieces of a new position drop in from above (25 ms
// apart, under 300 ms in all) and the white pieces glide home. Effects come from the screen's
// effects store (`boardFx.ts`), read here per part so a damage number never re-renders the board.
import { memo, useMemo, useSyncExternalStore, type CSSProperties } from "react";
import type { BlackPieceView, BoardMarker, BoardView, TempoView, WhitePieceView } from "@/lib/factory";
import {
  ArenaBoard,
  ArenaPiece,
  BlunderTag,
  BrilliantMoveStamp,
  CaptureBurst,
  CheckRing,
  DamagePop,
  GoldenKnightSprite,
  KingTopple,
  LeagueBackdrop,
  MateStamp,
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
  return (
    <>
      {white.map((w) => {
        const bump = bumps[w.id];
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
            className="ig-bs-white"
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
      {fx.topple ? <KingTopple key={fx.topple.id} square={fx.topple.square} scale={PIECE_SCALE} /> : null}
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
      <MateStamp playKey={fx.mate?.key ?? null} gain={fx.mate?.gain} immortal={fx.mate?.immortal} />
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

/** The board's flash key and the mate stamp's key come from the store; the board itself re-renders with the view. */
function useFlashKey(store: BoardFxStore): number {
  return useSyncExternalStore(store.subscribe, () => store.getSnapshot().flashKey, () => store.getSnapshot().flashKey);
}

export const BoardArena = memo(function BoardArena({ view, tempo, store, paused, onHit, hint }: BoardArenaProps) {
  const flashKey = useFlashKey(store);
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
        <ArenaBoard simul={view.simul} danger={danger} flashKey={flashKey} coords={false} style={{ "--frame": `${BOARD_FRAME}px` } as CSSProperties}>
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
          <QuickEffects store={store} />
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
