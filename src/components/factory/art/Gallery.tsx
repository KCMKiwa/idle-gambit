"use client";

// Dev-only review sheet of the factory art: every sprite, icon, crest and component state on the
// dark stage, with buttons that replay the animations. Not mounted by the game; to look at it,
// render <Gallery /> from a temporary page (and delete that page again).
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  FACTORY_PALETTE,
  FACTORY_PIECE_IDS,
  GOLD_HEAP,
  ICON_PALETTE,
  ICONS,
  Icon,
  LEAGUE_CRESTS,
  MINI_PIECE_SPRITES,
  PIECE_PALETTES,
  Sprite,
  WORKSHOP_ART,
  type FactoryPieceId,
  type IconName,
} from "@/components/art";
import { FxProvider, useFx } from "@/components/fx";
import { BoardCoach } from "./BoardCoach";
import { ChainOverlay } from "./ChainOverlay";
import { CheckAlarm } from "./CheckAlarm";
import { ChipBurst } from "./ChipBurst";
import { CeremonyLeagueUp, CeremonyMilestone, CeremonyMillion } from "./Ceremonies";
import { Fuse } from "./Fuse";
import { HitPips } from "./HitPips";
import { IceOverlay } from "./IceOverlay";
import { MiniBoard, MINI_BOARD_SIZES, type RecipeCounts } from "./MiniBoard";
import { RecipeRow } from "./RecipeRow";
import { Workbench } from "./Workbench";
import { TreeGallery } from "./TreeGallery";
import { WorkshopSprite } from "./WorkshopSprite";
import { celebrateFactory, flyGold, GOLD_COUNTER, FACTORY_CEREMONY_MS, type FactoryCeremonyKind } from "./fx";

const NEW_ICONS: IconName[] = [
  "tables",
  "queue",
  "clock",
  "whistle",
  "hardHat",
  "moon",
  "lock",
  "brilliancy",
  "alarm",
  "ice",
  "chain",
  "swords",
  "pipFull",
  "pipEmpty",
  "flame",
  "coin",
  "coinPile",
  "coinStack",
  "chisel",
];

const LEAGUE_NAMES = [
  "Park Bench",
  "Chess Café",
  "Local Club",
  "City League",
  "National Open",
  "Grand Prix",
  "Candidates",
  "World Championship",
];

const RECIPES: RecipeCounts[] = [
  { pawn: 2 },
  { pawn: 3, knight: 1 },
  { pawn: 4, knight: 1, bishop: 1 },
  { pawn: 5, knight: 1, bishop: 1, rook: 1 },
  { pawn: 6, knight: 2, bishop: 1, rook: 1, queen: 1 },
  { pawn: 7, knight: 2, bishop: 2, rook: 1, queen: 1 },
  { pawn: 8, knight: 2, bishop: 2, rook: 2, queen: 1 },
  { pawn: 16, knight: 4, bishop: 4, rook: 4, queen: 2 },
];

const VALUE: Record<FactoryPieceId, number> = { pawn: 1, knight: 3, bishop: 3, rook: 5, queen: 9 };

function Section({ title, id, children, actions }: { title: string; id: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <section className="ig-panel flex flex-col gap-3 p-4" data-gallery={id}>
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-[20px] font-bold text-brass">{title}</h2>
        {actions}
      </div>
      {children}
    </section>
  );
}

function Cell({ label, children }: { label: string; children: ReactNode }) {
  return (
    <figure className="m-0 flex flex-col items-center gap-2">
      <div className="flex min-h-12 items-end justify-center">{children}</div>
      <figcaption className="text-center text-[15px] leading-tight text-muted">{label}</figcaption>
    </figure>
  );
}

function Btn({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className="ig-btn min-h-8! px-3! text-[15px]!" onClick={onClick}>
      {children}
    </button>
  );
}

function BenchDemo({ piece }: { piece: FactoryPieceId }) {
  const [strokes, setStrokes] = useState(piece === "queen" ? 5 : 0);
  const [hit, setHit] = useState(0);
  const [done, setDone] = useState(0);
  const needed = VALUE[piece];
  const strike = () => {
    setHit((h) => h + 1);
    if (strokes + 1 >= needed) {
      setStrokes(0);
      setDone((d) => d + 1);
    } else setStrokes(strokes + 1);
  };
  return (
    <Cell label={`${piece}: ${strokes} / ${needed}`}>
      <button type="button" className="cursor-pointer border-0 bg-transparent p-0" onClick={strike} data-bench={piece}>
        <Workbench piece={piece} strokes={strokes} strokesNeeded={needed} hitKey={hit} finishedKey={done} />
      </button>
    </Cell>
  );
}

function MiniBoardDemo() {
  const [mate, setMate] = useState(0);
  const [progress, setProgress] = useState(0);
  const [running, setRunning] = useState(false);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      setProgress((p) => {
        if (p >= 1) {
          setMate((m) => m + 1);
          return 0;
        }
        return Math.min(1, p + 0.05);
      });
    }, 100);
    return () => clearInterval(id);
  }, [running]);
  return (
    <Section
      title="MiniBoard"
      id="miniboard"
      actions={
        <>
          <Btn onClick={() => setMate((m) => m + 1)}>Mate</Btn>
          <Btn onClick={() => setRunning((r) => !r)}>{running ? "Stop attack loop" : "Run attack loop"}</Btn>
        </>
      }
    >
      <div className="flex flex-wrap items-end gap-6">
        {MINI_BOARD_SIZES.map((size) =>
          [0, 0.5, 1].map((p) => (
            <Cell key={`${size}-${p}`} label={`${size} px · progress ${p}`}>
              <MiniBoard size={size} league={4} recipe={RECIPES[4]} progress={p} mateKey={mate} />
            </Cell>
          )),
        )}
      </div>
      <div className="flex flex-wrap items-end gap-6">
        <Cell label={`live ${progress.toFixed(2)}`}>
          <MiniBoard size={144} league={2} recipe={RECIPES[2]} progress={progress} mateKey={mate} idle={!running} />
        </Cell>
        <Cell label="idle (king bobs)">
          <MiniBoard size={144} league={0} recipe={RECIPES[0]} idle mateKey={mate} />
        </Cell>
        <Cell label="dimmed + chained 96">
          <MiniBoard size={96} league={1} recipe={RECIPES[1]} dimmed chained />
        </Cell>
        <Cell label="dimmed + chained 144">
          <MiniBoard size={144} league={3} recipe={RECIPES[3]} dimmed chained />
        </Cell>
        <Cell label="brilliancy 144">
          <MiniBoard size={144} league={5} recipe={RECIPES[5]} progress={0.3} brilliancy />
        </Cell>
        <Cell label="brilliancy 96">
          <MiniBoard size={96} league={6} recipe={RECIPES[6]} brilliancy idle />
        </Cell>
        <Cell label="chained 240">
          <MiniBoard size={240} league={7} recipe={RECIPES[7]} progress={1} dimmed chained />
        </Cell>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        {LEAGUE_NAMES.map((name, i) => (
          <Cell key={name} label={`${i} ${name}`}>
            <MiniBoard size={96} league={i} recipe={RECIPES[i]} progress={1} mateKey={mate} />
          </Cell>
        ))}
      </div>
    </Section>
  );
}

function FxDemo() {
  const fx = useFx();
  const [chips, setChips] = useState(0);
  const boardRef = useRef<HTMLDivElement>(null);
  return (
    <Section
      title="Chips and coins"
      id="fx"
      actions={
        <>
          <Btn onClick={() => setChips((c) => c + 1)}>ChipBurst</Btn>
          <Btn onClick={() => boardRef.current && flyGold(fx, boardRef.current, GOLD_COUNTER, 6)}>Coins to gold counter</Btn>
        </>
      }
    >
      <div className="flex items-center gap-10">
        <div className="relative h-24 w-40 ig-inset">
          <ChipBurst burstKey={chips} x={80} y={60} count={10} />
        </div>
        <div ref={boardRef}>
          <MiniBoard size={96} league={1} recipe={RECIPES[1]} progress={1} />
        </div>
        <span className="ig-inset flex items-center gap-2 px-3 py-2 text-[20px] font-bold text-brass" data-gold-counter>
          <Icon name="coinStack" scale={2} /> 12,345
        </span>
      </div>
    </Section>
  );
}

function CeremonyDemo() {
  const fx = useFx();
  const [show, setShow] = useState<FactoryCeremonyKind | null>(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!show) return;
    const stop = celebrateFactory(show, fx);
    const id = setTimeout(() => setShow(null), FACTORY_CEREMONY_MS[show]);
    return () => {
      stop();
      clearTimeout(id);
    };
  }, [show, n, fx]);
  const play = (kind: FactoryCeremonyKind) => {
    setShow(kind);
    setN((x) => x + 1);
  };
  return (
    <Section
      title="Ceremonies (still previews; buttons play them)"
      id="ceremonies"
      actions={
        <>
          <Btn onClick={() => play("leagueUp")}>League up</Btn>
          <Btn onClick={() => play("milestone")}>Milestone</Btn>
          <Btn onClick={() => play("million")}>One million</Btn>
        </>
      }
    >
      <div className="flex flex-wrap items-start gap-8">
        <CeremonyLeagueUp league={1} leagueName="Chess Café" unlocks={["Knight", "Board 2"]} bossId="pete" still />
        <CeremonyMilestone value={10_000} detail="Prize money ×1.5 for ten minutes" still />
        <CeremonyMillion still />
      </div>
      {show ? (
        <div key={n} className="ig-cer" onClick={() => setShow(null)} data-testid="gallery-ceremony">
          {show === "leagueUp" ? (
            <CeremonyLeagueUp league={3} leagueName="City League" unlocks={["Queen", "Board 5", "Coaches train faster"]} bossId="bianca" still={false} />
          ) : show === "milestone" ? (
            <CeremonyMilestone value={1_000} still={false} />
          ) : (
            <CeremonyMillion still={false} />
          )}
          <span className="ig-cer-hint">Click to close</span>
        </div>
      ) : null}
    </Section>
  );
}

function GalleryBody() {
  const [shake, setShake] = useState(0);
  const [pips, setPips] = useState({ left: 6, hit: 0, heal: 0 });
  const [alarm, setAlarm] = useState(0);
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    document.documentElement.classList.toggle("reduced-motion", reduced);
  }, [reduced]);

  return (
    <div className="ig-stage flex min-h-screen flex-col gap-5 p-5 text-text" data-fx-stage>
      <header className="flex items-center gap-4">
        <h1 className="text-[28px] font-bold">Factory art gallery</h1>
        <Btn onClick={() => setReduced((r) => !r)}>{reduced ? "Reduced motion: on" : "Reduced motion: off"}</Btn>
      </header>

      <Section title="Icons (12×12, scale 2 and 4)" id="icons">
        <div className="flex flex-wrap items-end gap-5">
          {NEW_ICONS.map((name) => (
            <Cell key={name} label={name}>
              <Icon name={name} scale={2} />
              <Icon name={name} scale={4} />
            </Cell>
          ))}
        </div>
      </Section>

      <Section title="League crests (16×16, scale 1, 2, 4)" id="crests">
        <div className="flex flex-wrap items-end gap-6">
          {LEAGUE_CRESTS.map((crest, i) => (
            <Cell key={i} label={`${i} ${LEAGUE_NAMES[i]}`}>
              <Sprite sprite={crest} palette={FACTORY_PALETTE} scale={1} />
              <Sprite sprite={crest} palette={FACTORY_PALETTE} scale={2} />
              <Sprite sprite={crest} palette={FACTORY_PALETTE} scale={4} />
            </Cell>
          ))}
        </div>
      </Section>

      <Section title="Gold" id="gold">
        <div className="flex flex-wrap items-end gap-6">
          <Cell label="coin">
            <Icon name="coin" scale={2} />
            <Icon name="coin" scale={4} />
          </Cell>
          <Cell label="coinPile (small pile)">
            <Icon name="coinPile" scale={2} />
            <Icon name="coinPile" scale={4} />
          </Cell>
          <Cell label="GOLD_HEAP (big pile)">
            <Sprite sprite={GOLD_HEAP} palette={FACTORY_PALETTE} scale={2} />
            <Sprite sprite={GOLD_HEAP} palette={FACTORY_PALETTE} scale={4} />
          </Cell>
          <Cell label="coinStack (top bar counter)">
            <span className="ig-inset flex items-center gap-2 px-3 py-1 text-[20px] font-bold text-brass">
              <Icon name="coinStack" scale={2} /> 1.23M
            </span>
          </Cell>
        </div>
      </Section>

      <Section title="Workshops (40 and 64 px)" id="workshops" actions={<Btn onClick={() => setShake((s) => s + 1)}>Shake frozen</Btn>}>
        <div className="flex flex-wrap items-end gap-6">
          {FACTORY_PIECE_IDS.map((piece) => (
            <Cell key={piece} label={WORKSHOP_ART[piece].name}>
              <WorkshopSprite piece={piece} size={40} />
              <WorkshopSprite piece={piece} size={40} working />
              <WorkshopSprite piece={piece} size={40} frozen shakeKey={shake} />
              <WorkshopSprite piece={piece} size={64} />
              <WorkshopSprite piece={piece} size={64} working />
              <WorkshopSprite piece={piece} size={64} frozen shakeKey={shake} />
            </Cell>
          ))}
        </div>
        <div className="flex flex-wrap items-end gap-6">
          {FACTORY_PIECE_IDS.map((piece) => (
            <Cell key={piece} label={`${piece} frames A / B (scale 4)`}>
              <Sprite sprite={WORKSHOP_ART[piece].base} palette={FACTORY_PALETTE} scale={4} />
              <span className="relative inline-block">
                <Sprite sprite={WORKSHOP_ART[piece].base} palette={FACTORY_PALETTE} scale={4} />
                <Sprite sprite={WORKSHOP_ART[piece].work[0]} palette={FACTORY_PALETTE} scale={4} className="absolute left-0 top-0" />
              </span>
              <span className="relative inline-block">
                <Sprite sprite={WORKSHOP_ART[piece].base} palette={FACTORY_PALETTE} scale={4} />
                <Sprite sprite={WORKSHOP_ART[piece].work[1]} palette={FACTORY_PALETTE} scale={4} className="absolute left-0 top-0" />
              </span>
            </Cell>
          ))}
        </div>
      </Section>

      <Section title="Workbench (click a bench to strike)" id="workbench">
        <div className="flex flex-wrap items-end gap-6">
          {FACTORY_PIECE_IDS.map((piece) => (
            <BenchDemo key={piece} piece={piece} />
          ))}
        </div>
      </Section>

      <MiniBoardDemo />

      <Section title="Mini pieces (8×8, scale 1, 2, 3)" id="minis">
        <div className="flex flex-wrap items-end gap-5">
          {(["p", "n", "b", "r", "q", "k"] as const).map((t) => (
            <Cell key={t} label={t}>
              {[1, 2, 3].map((s) => (
                <Sprite key={s} sprite={MINI_PIECE_SPRITES[t]} palette={PIECE_PALETTES[t === "k" ? "b" : "w"]} scale={s} />
              ))}
            </Cell>
          ))}
        </div>
      </Section>

      <Section title="RecipeRow" id="recipe">
        <div className="flex flex-col items-start gap-3">
          {RECIPES.map((r, i) => (
            <RecipeRow key={i} recipe={r} missing={i === 2 ? ["bishop"] : i === 4 ? ["knight", "queen"] : []} />
          ))}
          <RecipeRow recipe={RECIPES[5]} missing={["rook"]} scale={2} />
        </div>
      </Section>

      <Section
        title="HitPips · Fuse"
        id="pips"
        actions={
          <>
            <Btn onClick={() => setPips((p) => ({ ...p, left: Math.max(0, p.left - 1), hit: p.hit + 1 }))}>Hit</Btn>
            <Btn onClick={() => setPips((p) => ({ ...p, left: Math.min(10, p.left + 1), heal: p.heal + 1 }))}>Heal</Btn>
          </>
        }
      >
        <HitPips total={10} left={pips.left} hitKey={pips.hit} healKey={pips.heal} />
        <HitPips total={20} left={13} scale={1} />
        <div className="flex w-[420px] flex-col gap-4">
          <div className="flex items-center gap-2">
            <Fuse fraction={1} />
          </div>
          <div className="flex items-center gap-2">
            <Fuse fraction={0.5} />
          </div>
          <div className="flex items-center gap-2">
            <Fuse fraction={0.15} urgent />
          </div>
        </div>
      </Section>

      <Section title="CheckAlarm (contained here; fixed on the stage in the game)" id="alarm" actions={<Btn onClick={() => setAlarm((a) => a + 1)}>Check!</Btn>}>
        <div className="relative h-[240px] w-[560px] overflow-hidden ig-inset">
          <CheckAlarm key={alarm} active msLeft={1500} totalMs={2500} position="absolute" />
        </div>
      </Section>

      <Section title="IceOverlay · ChainOverlay" id="overlays">
        <div className="flex flex-wrap items-center gap-6">
          <div className="ig-panel relative flex h-16 w-[340px] items-center gap-3 px-3">
            <Sprite sprite={WORKSHOP_ART.knight.base} palette={FACTORY_PALETTE} scale={2} />
            <span className="text-[17px]">Knight Stable · 12</span>
            <IceOverlay />
          </div>
          <div className="ig-panel relative h-32 w-48">
            <ChainOverlay />
          </div>
          <div className="relative h-20 w-[300px] ig-inset">
            <ChainOverlay scale={2} lock={false} />
          </div>
        </div>
      </Section>

      <Section title="Coach and foreman" id="coach">
        <div className="flex flex-wrap items-end gap-6">
          <Cell label="coach seated">
            <BoardCoach />
          </Cell>
          <Cell label="coach standing">
            <BoardCoach seated={false} />
          </Cell>
          <Cell label="coach benched">
            <BoardCoach benched />
          </Cell>
          <Cell label="foreman seated">
            <BoardCoach kind="foreman" />
          </Cell>
          <Cell label="foreman standing ×3">
            <BoardCoach kind="foreman" seated={false} scale={3} />
          </Cell>
          <Cell label="coach at a board">
            <span className="flex items-end gap-1">
              <MiniBoard size={96} league={3} recipe={RECIPES[3]} progress={0.6} />
              <BoardCoach flip={false} />
            </span>
          </Cell>
        </div>
      </Section>

      <FxDemo />
      <CeremonyDemo />
      <TreeGallery />
      <Section title="Palettes" id="palettes">
        <div className="flex flex-wrap gap-1">
          {[...new Set([...Object.values(FACTORY_PALETTE), ...Object.values(ICON_PALETTE)])].map((c) => (
            <span key={c} title={c} className="inline-block h-6 w-6 border-[3px] border-ink" style={{ backgroundColor: c }} />
          ))}
        </div>
        <p className="text-[15px] text-muted">{Object.keys(ICONS).length} icons in the shared set.</p>
      </Section>
    </div>
  );
}

/** The review sheet, with its own FX layer so coins, chips and confetti show. */
export function Gallery() {
  return (
    <FxProvider>
      <GalleryBody />
    </FxProvider>
  );
}
