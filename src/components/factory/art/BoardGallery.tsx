"use client";

// Dev-only review sheet of the version 4 board art (SPEC §15.3–§15.7, §15.9), not routed: mount
// it on a temporary page to look (like `Gallery`). Every state of every board component, three
// typical positions (early, mid game, boss fight) that answer clicks with hits, captures and a
// checkmate, and a button per one-shot effect. Local demo state only; no game rules.
import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { FxProvider, useFx } from "@/components/fx";
import { Icon, Sprite } from "@/components/art";
import { ArenaBoard } from "./ArenaBoard";
import { ArenaPiece } from "./ArenaPiece";
import {
  BrilliantMoveStamp,
  CAPTURE_BURST_MS,
  COIN_FLY_MS,
  CaptureBurst,
  CheckRing,
  CoinFly,
  DAMAGE_POP_MS,
  DamagePop,
  KingTopple,
  MateStamp,
  type DamagePopVariant,
} from "./BoardEffects";
import { BlunderTag, GoldenKnightSprite } from "./BoardIncidents";
import { ChessClock } from "./ChessClock";
import { CoachBoard } from "./CoachBoard";
import { SweepTrail, handCursor, type TrailPoint } from "./HandCursor";
import { ARENA_SQUARE, HAND_OPEN, HAND_PALETTE, HAND_STRIKE, squareCenter, type ArenaColor, type ArenaPieceKind, type ArenaPoint } from "./boardArt";
import { immortalFx } from "./fx";

const SQ = ARENA_SQUARE;
const SIDE = SQ * 8;

function Section({ title, id, children, actions }: { title: string; id: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <section className="ig-panel flex flex-col gap-4 p-4" data-gallery={id}>
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-[24px] text-brass">{title}</h2>
        {actions}
      </div>
      {children}
    </section>
  );
}

function Btn({ onClick, children, testId }: { onClick: () => void; children: ReactNode; testId?: string }) {
  return (
    <button type="button" className="ig-btn min-h-9! px-3! text-[18px]!" onClick={onClick} data-testid={testId}>
      {children}
    </button>
  );
}

function Caption({ children }: { children: ReactNode }) {
  return <p className="text-[18px] text-muted">{children}</p>;
}

// --- A playable demo board: click black pieces ------------------------------------------------

interface DemoPiece {
  id: string;
  kind: ArenaPieceKind;
  color: ArenaColor;
  square: number;
  hp: number;
  maxHp: number;
  golden?: boolean;
  promoted?: boolean;
}

interface Fx {
  id: number;
  type: "pop" | "burst" | "coin" | "topple";
  square: number;
  amount?: string;
  variant?: DamagePopVariant;
  kind?: ArenaPieceKind;
  golden?: boolean;
  from?: ArenaPoint;
  to?: ArenaPoint;
  offsetX?: number;
}

const EARLY: readonly DemoPiece[] = [
  { id: "k", kind: "king", color: "black", square: 60, hp: 4, maxHp: 4 },
  { id: "p1", kind: "pawn", color: "black", square: 51, hp: 3, maxHp: 3 },
  { id: "p2", kind: "pawn", color: "black", square: 52, hp: 3, maxHp: 3 },
  { id: "p3", kind: "pawn", color: "black", square: 53, hp: 3, maxHp: 3 },
  { id: "w1", kind: "pawn", color: "white", square: 12, hp: 1, maxHp: 1 },
];

const MID: readonly DemoPiece[] = [
  { id: "k", kind: "king", color: "black", square: 62, hp: 12, maxHp: 12 },
  { id: "r", kind: "rook", color: "black", square: 56, hp: 9, maxHp: 25 },
  { id: "n", kind: "knight", color: "black", square: 42, hp: 15, maxHp: 15, golden: true },
  { id: "b", kind: "bishop", color: "black", square: 45, hp: 5, maxHp: 15 },
  { id: "q", kind: "queen", color: "black", square: 59, hp: 45, maxHp: 45 },
  { id: "p1", kind: "pawn", color: "black", square: 53, hp: 5, maxHp: 5 },
  { id: "p2", kind: "pawn", color: "black", square: 54, hp: 2, maxHp: 5 },
  { id: "p3", kind: "pawn", color: "black", square: 36, hp: 5, maxHp: 5 },
  { id: "p4", kind: "pawn", color: "black", square: 48, hp: 4, maxHp: 5 },
  { id: "wn", kind: "knight", color: "white", square: 21, hp: 1, maxHp: 1 },
  { id: "wb", kind: "bishop", color: "white", square: 26, hp: 1, maxHp: 1 },
  { id: "wp1", kind: "pawn", color: "white", square: 8, hp: 1, maxHp: 1 },
  { id: "wp2", kind: "pawn", color: "white", square: 11, hp: 1, maxHp: 1 },
  { id: "wp3", kind: "pawn", color: "white", square: 27, hp: 1, maxHp: 1 },
  { id: "wp4", kind: "pawn", color: "white", square: 41, hp: 1, maxHp: 1, promoted: true },
  { id: "wr", kind: "rook", color: "white", square: 0, hp: 1, maxHp: 1 },
];

const BOSS: readonly DemoPiece[] = [
  { id: "k", kind: "king", color: "black", square: 60, hp: 40, maxHp: 40 },
  { id: "r1", kind: "rook", color: "black", square: 56, hp: 60, maxHp: 60 },
  { id: "r2", kind: "rook", color: "black", square: 63, hp: 34, maxHp: 60 },
  ...[48, 49, 50, 51, 52, 53, 54, 55].map((sq, i) => ({ id: `p${i}`, kind: "pawn" as const, color: "black" as const, square: sq, hp: i % 3 === 0 ? 7 : 12, maxHp: 12 })),
  { id: "wq", kind: "queen", color: "white", square: 3, hp: 1, maxHp: 1 },
  { id: "wr", kind: "rook", color: "white", square: 7, hp: 1, maxHp: 1 },
  { id: "wn1", kind: "knight", color: "white", square: 18, hp: 1, maxHp: 1 },
  { id: "wn2", kind: "knight", color: "white", square: 21, hp: 1, maxHp: 1 },
  ...[8, 9, 10, 13, 14, 15].map((sq, i) => ({ id: `wp${i}`, kind: "pawn" as const, color: "white" as const, square: sq, hp: 1, maxHp: 1 })),
];

function squareAt(e: PointerEvent<HTMLDivElement>): number | null {
  const rect = e.currentTarget.getBoundingClientRect();
  const file = Math.floor(((e.clientX - rect.left) / rect.width) * 8);
  const rankFromTop = Math.floor(((e.clientY - rect.top) / rect.height) * 8);
  if (file < 0 || file > 7 || rankFromTop < 0 || rankFromTop > 7) return null;
  return (7 - rankFromTop) * 8 + file;
}

interface DemoBoardProps {
  start: readonly DemoPiece[];
  simul?: number;
  danger?: boolean;
  /** Guarded king while more than this many other black pieces stand. */
  exposeAt?: number;
  hand?: number;
  extra?: ReactNode;
  testId: string;
}

/** A board that plays a little: click or sweep over black pieces with the button held. */
function DemoBoard({ start, simul = 1, danger = false, exposeAt = 0, hand = 1, extra, testId }: DemoBoardProps) {
  const [pieces, setPieces] = useState<DemoPiece[]>(() => start.map((p) => ({ ...p })));
  const [hits, setHits] = useState<Record<string, number>>({});
  const [effects, setEffects] = useState<Fx[]>([]);
  const [mate, setMate] = useState<{ key: number; immortal: boolean; gain: string } | null>(null);
  const [down, setDown] = useState(false);
  const [trail, setTrail] = useState<TrailPoint[]>([]);
  const [gold, setGold] = useState(0);
  const nextId = useRef(1);
  const lastSquare = useRef<number | null>(null);

  const add = useCallback((fx: Omit<Fx, "id">, lifeMs: number) => {
    const id = nextId.current++;
    setEffects((list) => [...list.slice(-24), { ...fx, id }]);
    window.setTimeout(() => setEffects((list) => list.filter((f) => f.id !== id)), lifeMs);
  }, []);

  const blackLeft = pieces.filter((p) => p.color === "black" && p.kind !== "king").length;
  const guarded = blackLeft > exposeAt;

  const hit = useCallback(
    (square: number) => {
      const target = pieces.find((p) => p.square === square && p.color === "black");
      if (!target) return;
      if (target.kind === "king" && guarded) {
        add({ type: "pop", square, variant: "blocked" }, DAMAGE_POP_MS);
        return;
      }
      const brilliant = Math.random() < 0.15;
      const dmg = brilliant ? hand * 5 : hand;
      setHits((h) => ({ ...h, [target.id]: (h[target.id] ?? 0) + 1 }));
      add({ type: "pop", square, amount: String(dmg), variant: brilliant ? "brilliant" : "normal", offsetX: Math.round(Math.random() * 16 - 8) }, DAMAGE_POP_MS);
      const hp = target.hp - dmg;
      if (hp > 0) {
        setPieces((list) => list.map((p) => (p.id === target.id ? { ...p, hp } : p)));
        return;
      }
      setPieces((list) => list.filter((p) => p.id !== target.id));
      if (target.kind === "king") {
        const immortal = Math.random() < 0.25;
        add({ type: "topple", square, kind: "king" }, 1300);
        setMate({ key: Date.now(), immortal, gain: immortal ? `+${25 * simul}` : `+${simul}` });
        window.setTimeout(() => {
          setPieces(start.map((p) => ({ ...p })));
          setHits({});
        }, 1300);
        return;
      }
      add({ type: "burst", square, kind: target.kind, golden: target.golden }, CAPTURE_BURST_MS);
      const c = squareCenter(square, SQ);
      add({ type: "coin", square, from: c, to: { x: SIDE - 40, y: -56 } }, COIN_FLY_MS + 50);
      add({ type: "pop", square, amount: target.golden ? "30" : "3", variant: "gold", offsetX: 18 }, DAMAGE_POP_MS);
      window.setTimeout(() => setGold((g) => g + (target.golden ? 30 : 3)), COIN_FLY_MS);
    },
    [pieces, guarded, hand, add, simul, start],
  );

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    setDown(true);
    const sq = squareAt(e);
    lastSquare.current = sq;
    if (sq !== null) hit(sq);
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!down) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const id = nextId.current++;
    setTrail((t) => [...t.slice(-7), { id, x: e.clientX - rect.left, y: e.clientY - rect.top }]);
    const sq = squareAt(e);
    if (sq !== null && sq !== lastSquare.current) {
      lastSquare.current = sq;
      hit(sq);
    }
  };
  const onUp = () => {
    setDown(false);
    setTrail([]);
  };

  const king = pieces.find((p) => p.kind === "king" && p.color === "black");
  return (
    <div className="relative inline-block self-start pt-16" data-testid={testId}>
      <span className="ig-inset absolute top-0 right-0 flex items-center gap-2 px-3 py-1 text-[24px] text-brass">
        <Icon name="coin" scale={2} />
        {gold}
      </span>
      <ArenaBoard simul={simul} danger={danger} flashKey={mate?.key}>
        <div
          style={{ position: "absolute", inset: 0, pointerEvents: "auto", cursor: handCursor(down), touchAction: "none" }}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerLeave={onUp}
          data-testid={`${testId}-hit`}
        />
        {pieces.map((p) => (
          <ArenaPiece
            key={p.id}
            kind={p.kind}
            color={p.color}
            square={p.square}
            hp={p.hp}
            maxHp={p.maxHp}
            golden={p.golden}
            promoted={p.promoted}
            guarded={p.kind === "king" && p.color === "black" && guarded}
            exposed={p.kind === "king" && p.color === "black" && !guarded}
            hitKey={hits[p.id]}
          />
        ))}
        {effects.map((f) =>
          f.type === "pop" ? (
            <DamagePop key={f.id} square={f.square} amount={f.amount} variant={f.variant} offsetX={f.offsetX} />
          ) : f.type === "burst" ? (
            <CaptureBurst key={f.id} square={f.square} kind={f.kind ?? "pawn"} golden={f.golden} seed={f.id} />
          ) : f.type === "coin" && f.from && f.to ? (
            <CoinFly key={f.id} from={f.from} to={f.to} />
          ) : f.type === "topple" ? (
            <KingTopple key={f.id} square={f.square} />
          ) : null,
        )}
        {extra}
        <SweepTrail points={trail} />
        <MateStamp playKey={mate?.key} gain={mate?.gain} immortal={mate?.immortal} />
      </ArenaBoard>
      <p className="mt-3 text-[20px] text-text">
        {king ? (guarded ? "King guarded: take the other pieces first." : "King exposed: mate him!") : "Checkmate!"}
      </p>
    </div>
  );
}

// --- Piece states --------------------------------------------------------------------------------

function PieceStates() {
  const [hit, setHit] = useState(0);
  const [bump, setBump] = useState(0);
  const [moved, setMoved] = useState(false);
  const kinds: ArenaPieceKind[] = ["pawn", "knight", "bishop", "rook", "queen", "king"];
  return (
    <Section
      title="ArenaPiece: every state"
      id="pieces"
      actions={
        <>
          <Btn onClick={() => setHit((n) => n + 1)} testId="g-hit">
            Hit all
          </Btn>
          <Btn onClick={() => setBump((n) => n + 1)} testId="g-bump">
            Army strike (lunge)
          </Btn>
          <Btn onClick={() => setMoved((m) => !m)} testId="g-move">
            Glide white pieces
          </Btn>
        </>
      }
    >
      <ArenaBoard coords>
        {kinds.map((k, i) => (
          <ArenaPiece key={`full-${k}`} kind={k} color="black" square={56 + i} hp={10} maxHp={10} hitKey={hit} />
        ))}
        {[0.9, 0.62, 0.45, 0.31, 0.2, 0.05].map((f, i) => (
          <ArenaPiece key={`hp-${i}`} kind={kinds[i]} color="black" square={48 + i} hp={Math.round(f * 100)} maxHp={100} hitKey={hit} />
        ))}
        {kinds.slice(0, 5).map((k, i) => (
          <ArenaPiece key={`gold-${k}`} kind={k} color="black" square={40 + i} hp={7} maxHp={10} golden hitKey={hit} />
        ))}
        <ArenaPiece kind="king" color="black" square={34} guarded />
        <ArenaPiece kind="king" color="black" square={37} exposed hp={3} maxHp={8} hitKey={hit} />
        <ArenaPiece kind="pawn" color="white" square={32} promoted />
        <ArenaPiece kind="pawn" color="white" square={39} golden />
        {kinds.map((k, i) => (
          <ArenaPiece key={`w-${k}`} kind={k} color="white" square={(moved ? 16 : 8) + i} bumpToward={i % 2 === 0 ? 24 + i + 1 : 24 + i - 1} bumpKey={bump} />
        ))}
        {kinds.map((k, i) => (
          <ArenaPiece key={`w2-${k}`} kind={k} color="white" square={i + 1} />
        ))}
      </ArenaBoard>
      <Caption>
        Rank 8 full guard; rank 7 guard bars from green through yellow to red; rank 6 golden; rank 5 a guarded king, an exposed king
        (MATE!), a promoted pawn and a golden white pawn; ranks 2–1 the white army.
      </Caption>
    </Section>
  );
}

// --- One-shot effects ---------------------------------------------------------------------------

function Effects() {
  const [items, setItems] = useState<{ id: number; node: (id: number) => ReactNode; life: number }[]>([]);
  const [mate, setMate] = useState<{ key: number; immortal: boolean; gain: string } | null>(null);
  const [brill, setBrill] = useState(0);
  const [flash, setFlash] = useState(0);
  const [check, setCheck] = useState(0);
  const [blunder, setBlunder] = useState(0);
  const [toppled, setToppled] = useState(0);
  const fx = useFx();
  const ref = useRef<HTMLDivElement>(null);
  const next = useRef(1);
  const play = (node: (id: number) => ReactNode, life: number) => {
    const id = next.current++;
    setItems((list) => [...list, { id, node, life }]);
    window.setTimeout(() => setItems((list) => list.filter((i) => i.id !== id)), life);
  };
  const pops = (variant: DamagePopVariant, amount: string) => play((id) => <DamagePop key={id} square={27} amount={amount} variant={variant} />, DAMAGE_POP_MS);
  const center = squareCenter(36, SQ);
  return (
    <Section
      title="Effects (each button plays one)"
      id="effects"
      actions={
        <>
          <Btn onClick={() => pops("normal", "12")} testId="g-pop">
            Damage
          </Btn>
          <Btn
            onClick={() => {
              pops("brilliant", "60");
              setBrill((n) => n + 1);
            }}
            testId="g-brilliant"
          >
            Brilliant move
          </Btn>
          <Btn onClick={() => pops("gold", "1.2K")} testId="g-gold">
            Gold
          </Btn>
          <Btn onClick={() => pops("blocked", "")} testId="g-blocked">
            Blocked
          </Btn>
          <Btn onClick={() => play((id) => <CaptureBurst key={id} square={36} kind="rook" seed={id} />, CAPTURE_BURST_MS)} testId="g-capture">
            Capture
          </Btn>
          <Btn onClick={() => play((id) => <CaptureBurst key={id} square={36} kind="queen" golden seed={id} />, CAPTURE_BURST_MS)} testId="g-capture-gold">
            Golden capture
          </Btn>
          <Btn
            onClick={() => {
              for (let i = 0; i < 5; i++) play((id) => <CoinFly key={id} from={center} to={{ x: SIDE - 30, y: -50 }} delayMs={i * 60} />, COIN_FLY_MS + 400);
            }}
            testId="g-coins"
          >
            Coins
          </Btn>
          <Btn
            onClick={() => {
              setToppled((n) => n + 1);
              setFlash((n) => n + 1);
              setMate({ key: Date.now(), immortal: false, gain: "+4" });
            }}
            testId="g-mate"
          >
            Checkmate +4
          </Btn>
          <Btn
            onClick={() => {
              setToppled((n) => n + 1);
              setFlash((n) => n + 1);
              setMate({ key: Date.now(), immortal: true, gain: "+100" });
              const r = ref.current?.getBoundingClientRect();
              if (fx && r) immortalFx(fx, { x: r.left + r.width / 2, y: r.top + r.height / 2 });
            }}
            testId="g-immortal"
          >
            Immortal +100
          </Btn>
          <Btn onClick={() => setCheck((n) => n + 1)} testId="g-check">
            CHECK!
          </Btn>
          <Btn onClick={() => setBlunder((n) => n + 1)} testId="g-blunder">
            Blunder ?!
          </Btn>
        </>
      }
    >
      <div ref={ref} className="relative inline-block self-start pt-16">
        <span className="ig-inset absolute top-0 right-0 flex items-center gap-2 px-3 py-1 text-[24px] text-brass">
          <Icon name="coin" scale={2} />
          1,234
        </span>
        <ArenaBoard simul={4} flashKey={flash}>
          <ArenaPiece kind="pawn" color="black" square={27} hp={2} maxHp={5} />
          {toppled ? <KingTopple key={toppled} square={60} /> : <ArenaPiece kind="king" color="black" square={60} exposed hp={1} maxHp={8} />}
          <ArenaPiece kind="rook" color="black" square={43} hp={20} maxHp={25} />
          <CheckRing square={43} totalMs={2500} msLeft={2500} checkKey={check} />
          <ArenaPiece kind="queen" color="black" square={45} hp={1} maxHp={45} />
          <BlunderTag square={45} totalMs={4000} msLeft={4000} blunderKey={blunder} />
          {items.map((i) => i.node(i.id))}
          <MateStamp playKey={mate?.key} gain={mate?.gain} immortal={mate?.immortal} />
          <BrilliantMoveStamp playKey={brill || undefined} />
        </ArenaBoard>
      </div>
      <Caption>Simul ×4 shows three more boards behind the frame. CHECK! closes over 2.5 s; Blunder ?! drains over 4 s.</Caption>
    </Section>
  );
}

// --- Clock ------------------------------------------------------------------------------------------

function Clocks() {
  const [ms, setMs] = useState(52_300);
  const [running, setRunning] = useState(false);
  const [burn, setBurn] = useState(0);
  useEffect(() => {
    if (!running) return;
    const t = window.setInterval(() => setMs((v) => Math.max(0, v - 100)), 100);
    return () => window.clearInterval(t);
  }, [running]);
  return (
    <Section
      title="ChessClock"
      id="clock"
      actions={
        <>
          <Btn onClick={() => setRunning((r) => !r)} testId="g-clock-run">
            {running ? "Stop" : "Run"}
          </Btn>
          <Btn
            onClick={() => {
              setBurn((n) => n + 1);
              setMs((v) => Math.max(0, v - 5000));
            }}
            testId="g-burn"
          >
            Burn −5 s
          </Btn>
          <Btn onClick={() => setMs(12_000)} testId="g-clock-12">
            12 s
          </Btn>
        </>
      }
    >
      <div className="flex flex-wrap items-end gap-10">
        <figure className="m-0 flex flex-col items-center gap-2">
          <ChessClock msLeft={ms} burnKey={burn} />
          <Caption>live</Caption>
        </figure>
        <figure className="m-0 flex flex-col items-center gap-2">
          <ChessClock msLeft={63_400} />
          <Caption>normal</Caption>
        </figure>
        <figure className="m-0 flex flex-col items-center gap-2">
          <ChessClock msLeft={8_400} />
          <Caption>low (under 10 s)</Caption>
        </figure>
        <figure className="m-0 flex flex-col items-center gap-2">
          <ChessClock msLeft={0} fallen />
          <Caption>flag fell</Caption>
        </figure>
      </div>
    </Section>
  );
}

// --- Coaches ---------------------------------------------------------------------------------------

function Coaches() {
  const [win, setWin] = useState(0);
  const [progress, setProgress] = useState(0.35);
  useEffect(() => {
    const t = window.setInterval(() => {
      setProgress((p) => {
        if (p >= 1) {
          setWin((n) => n + 1);
          return 0;
        }
        return Math.min(1, p + 0.1);
      });
    }, 300);
    return () => window.clearInterval(t);
  }, []);
  return (
    <Section
      title="CoachBoard (88 px)"
      id="coaches"
      actions={
        <Btn onClick={() => setWin((n) => n + 1)} testId="g-coach-win">
          Win #
        </Btn>
      }
    >
      <div className="flex flex-wrap items-center gap-3">
        <CoachBoard progress={progress} winKey={win} />
        <CoachBoard progress={0} character="pete" />
        <CoachBoard
          progress={0.5}
          character="manager"
          pieces={[
            { kind: "king", color: "black", square: 62 },
            { kind: "rook", color: "black", square: 56 },
            { kind: "queen", color: "white", square: 3 },
            { kind: "knight", color: "white", square: 21 },
          ]}
        />
        <CoachBoard progress={0.9} character="student" />
        <CoachBoard state="empty" />
        <CoachBoard state="locked" />
      </div>
      <Caption>Live coach winning every 3 s; Pete at 0; the manager at 50 %; the student at 90 %; a free seat; locked.</Caption>
    </Section>
  );
}

// --- Hand, Golden Knight, Blunder --------------------------------------------------------------------

const KNIGHT_PATH = [1, 18, 35, 52, 37, 22, 39, 54, 44, 27, 10, 25];

function Incidents() {
  const [step, setStep] = useState(0);
  const [running, setRunning] = useState(true);
  useEffect(() => {
    if (!running) return;
    const t = window.setInterval(() => setStep((s) => (s + 1) % KNIGHT_PATH.length), 700);
    return () => window.clearInterval(t);
  }, [running]);
  return (
    <Section
      title="Golden Knight · hand cursor"
      id="incidents"
      actions={
        <Btn onClick={() => setRunning((r) => !r)} testId="g-knight">
          {running ? "Hold the knight" : "Let it hop"}
        </Btn>
      }
    >
      <div className="flex flex-wrap items-start gap-8">
        <ArenaBoard squareSize={48}>
          <GoldenKnightSprite square={KNIGHT_PATH[step]} squareSize={48} />
          <ArenaPiece kind="king" color="black" square={60} squareSize={48} guarded />
          <ArenaPiece kind="pawn" color="black" square={52} squareSize={48} hp={2} maxHp={3} />
        </ArenaBoard>
        <div className="flex flex-col gap-3">
          <div className="flex items-end gap-6">
            <figure className="m-0 flex flex-col items-center gap-2">
              <Sprite sprite={HAND_OPEN} palette={HAND_PALETTE} scale={4} />
              <Caption>open hand</Caption>
            </figure>
            <figure className="m-0 flex flex-col items-center gap-2">
              <Sprite sprite={HAND_STRIKE} palette={HAND_PALETTE} scale={4} />
              <Caption>striking (held)</Caption>
            </figure>
          </div>
          <div className="ig-inset grid h-24 w-64 place-items-center text-[18px] text-muted" style={{ cursor: handCursor(false) } as CSSProperties}>
            hover: open hand
          </div>
          <div className="ig-inset grid h-24 w-64 place-items-center text-[18px] text-muted" style={{ cursor: handCursor(true) } as CSSProperties}>
            hover: striking hand
          </div>
          <Caption>The board at 48 px squares: every part takes the square size.</Caption>
        </div>
      </div>
    </Section>
  );
}

function BoardGalleryBody() {
  return (
    <div className="ig-stage flex min-h-dvh flex-col gap-6 p-6" data-testid="board-gallery">
      <h1 className="ig-heading text-[40px]">Board screen art</h1>
      <Caption>Version 4 (SPEC §15.9). Click or sweep (button held) over black pieces on the three boards below.</Caption>
      <Section title="Early game: a king and three pawns" id="early">
        <DemoBoard start={EARLY} testId="demo-early" />
      </Section>
      <Section title="Mid game: Simul ×2, golden knight, promoted pawn" id="mid">
        <DemoBoard start={MID} simul={2} exposeAt={0} hand={3} testId="demo-mid" />
      </Section>
      <Section title="Boss fight: the clock and CHECK!" id="boss">
        <div className="flex flex-wrap items-start gap-8">
          <DemoBoard start={BOSS} danger hand={6} testId="demo-boss" extra={<BossCheck />} />
          <BossClock />
        </div>
      </Section>
      <PieceStates />
      <Effects />
      <Clocks />
      <Coaches />
      <Incidents />
    </div>
  );
}

/** A CHECK! ring that comes back every 3 s on the boss's rook. */
function BossCheck() {
  const [n, setN] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => setN((v) => v + 1), 3000);
    return () => window.clearInterval(t);
  }, []);
  return <CheckRing square={n % 2 === 0 ? 63 : 56} totalMs={2500} msLeft={2500} checkKey={n} />;
}

function BossClock() {
  const [ms, setMs] = useState(47_800);
  const [burn, setBurn] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => setMs((v) => (v <= 0 ? 47_800 : v - 100)), 100);
    return () => window.clearInterval(t);
  }, []);
  return (
    <div className="flex flex-col items-center gap-4 pt-16">
      <ChessClock msLeft={ms} burnKey={burn} />
      <Btn
        onClick={() => {
          setBurn((b) => b + 1);
          setMs((v) => Math.max(0, v - 5000));
        }}
      >
        Miss a check
      </Btn>
    </div>
  );
}

/** The board art review sheet, with its own FX layer (confetti for Immortal). */
export function BoardGallery() {
  return (
    <FxProvider>
      <BoardGalleryBody />
    </FxProvider>
  );
}
