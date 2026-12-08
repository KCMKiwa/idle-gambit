"use client";

// Dev-only review sheet of the version 3.1 art (SPEC §14.6), mounted by `Gallery`: node icons,
// medallions in every state per branch, a mock tree on its ground, the node card, the Tempo
// meter, the stamps, the newspaper, the league backdrops behind real board cards and the intro.
import { useState, type ReactNode } from "react";
import { NODE_ICON_KEYS, type NodeIconKey } from "@/components/art";
import { useFx } from "@/components/fx";
import { DailyGambit } from "./DailyGambit";
import { BrilliantStamp, CardShake, ImmortalStamp, OnFireOverlay, PerfectCutSpark } from "./Flair";
import { IntroPanel } from "./IntroPanel";
import { LeagueBackdrop } from "./LeagueBackdrop";
import { MiniBoard, type RecipeCounts } from "./MiniBoard";
import { NodeCard } from "./NodeCard";
import { NodeIcon } from "./NodeIcon";
import { TempoMeter, TrophyChip } from "./Tempo";
import { TreeEdge, TreeGround } from "./TreeEdge";
import { TREE_BRANCHES, TREE_NODE_STATES, TreeNode, type BossId, type TreeBranch, type TreeNodeState } from "./TreeNode";
import { Workbench } from "./Workbench";
import { brilliantFountain, immortalFx, perfectCutFx } from "./fx";
import { HEX_DIRECTIONS, nodeBox } from "./treeGeometry";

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

function Btn({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className="ig-btn min-h-8! px-3! text-[15px]!" onClick={onClick}>
      {children}
    </button>
  );
}

const BRANCH_ICON: Record<TreeBranch, NodeIconKey> = {
  pawn: "chisel",
  knight: "fork",
  bishop: "coinStack",
  rook: "tables",
  queen: "tools",
  king: "shield",
};
const BRANCH_BOSS: Record<TreeBranch, BossId> = {
  pawn: "pete",
  knight: "knightley",
  bishop: "bianca",
  rook: "rosa",
  queen: "queenie",
  king: "champion",
};

const LEAGUE_RECIPES: RecipeCounts[] = [
  { pawn: 2 },
  { pawn: 3, knight: 1 },
  { pawn: 4, knight: 1, bishop: 1 },
  { pawn: 5, knight: 1, bishop: 1, rook: 1 },
  { pawn: 6, knight: 2, bishop: 1, rook: 1, queen: 1 },
  { pawn: 7, knight: 2, bishop: 2, rook: 1, queen: 1 },
  { pawn: 8, knight: 2, bishop: 2, rook: 2, queen: 1 },
  { pawn: 16, knight: 4, bishop: 4, rook: 4, queen: 2 },
  { pawn: 16, knight: 4, bishop: 4, rook: 4, queen: 2 },
];

// ---------------------------------------------------------------- mock tree

interface MockNode {
  id: string;
  x: number;
  y: number;
  branch: TreeBranch;
  icon: NodeIconKey;
  state: TreeNodeState;
  level: number;
  max: number;
  mastery?: boolean;
  parent?: string;
  cost?: string;
  boss?: BossId;
}

const MOCK_DIRS: Record<TreeBranch, number> = { pawn: 4, knight: 5, rook: 0, bishop: 1, queen: 2, king: 3 };
const MOCK_ICONS: Record<TreeBranch, NodeIconKey[]> = {
  pawn: ["chisel", "hand", "spark", "apprentice", "crown"],
  knight: ["fork", "horseshoe", "immortal", "clover", "star"],
  rook: ["clock", "tables", "queue", "flame", "trophy"],
  bishop: ["coin", "sponsor", "discount", "coinStack", "crown"],
  queen: ["tools", "overtime", "coach", "moon", "trophy"],
  king: ["swords", "fuse", "shield", "castle", "heart"],
};

function mockTree(): MockNode[] {
  const nodes: MockNode[] = [{ id: "root", x: 0, y: 0, branch: "king", icon: "king", state: "owned", level: 1, max: 1 }];
  TREE_BRANCHES.forEach((branch, b) => {
    const d = HEX_DIRECTIONS[MOCK_DIRS[branch]];
    const side = HEX_DIRECTIONS[(MOCK_DIRS[branch] + 1) % 6];
    const icons = MOCK_ICONS[branch];
    const deep = b % 2 === 0;
    nodes.push(
      { id: `${branch}1`, x: d.dx, y: d.dy, branch, icon: icons[0], state: deep ? "maxed" : "owned", level: deep ? 5 : 3, max: 5, parent: "root" },
      {
        id: `${branch}2`,
        x: d.dx * 2,
        y: d.dy * 2,
        branch,
        icon: icons[1],
        state: deep ? "owned" : "affordable",
        level: deep ? 2 : 0,
        max: deep ? 10 : 4,
        parent: `${branch}1`,
        cost: "450",
      },
      {
        id: `${branch}3`,
        x: d.dx * 3,
        y: d.dy * 3,
        branch,
        icon: icons[2],
        state: deep ? "affordable" : "available",
        level: 0,
        max: 3,
        parent: `${branch}2`,
        cost: deep ? "1.2K" : "3.4K",
      },
      {
        id: `${branch}s`,
        x: d.dx * 2 + side.dx,
        y: d.dy * 2 + side.dy,
        branch,
        icon: icons[3],
        state: b === 1 || b === 4 ? "locked" : "available",
        level: 0,
        max: 6,
        parent: `${branch}2`,
        cost: "9.9K",
        boss: BRANCH_BOSS[branch],
      },
      {
        id: `${branch}m`,
        x: d.dx * 4,
        y: d.dy * 4,
        branch,
        icon: icons[4],
        state: "locked",
        level: 0,
        max: 3,
        mastery: true,
        parent: `${branch}3`,
        boss: "champion",
      },
    );
  });
  return nodes;
}

const MOCK = mockTree();
const MOCK_BY_ID = new Map(MOCK.map((n) => [n.id, n]));

function MockTree() {
  const [spark, setSpark] = useState(0);
  const [focus, setFocus] = useState("rook2");
  return (
    <Section
      title={`Mock tree (${MOCK.length} nodes) on the ground`}
      id="tree-mock"
      actions={
        <>
          <Btn onClick={() => setSpark((s) => s + 1)}>Sparks</Btn>
          <Btn onClick={() => setFocus((f) => (f === "rook2" ? "knight3" : "rook2"))}>Move focus</Btn>
        </>
      }
    >
      <div className="relative h-[800px] w-[1040px] overflow-hidden ig-inset" data-testid="mock-tree">
        <TreeGround panX={520} panY={400}>
          <div className="absolute left-1/2 top-1/2">
            {MOCK.filter((n) => n.parent).map((n) => {
              const p = MOCK_BY_ID.get(n.parent!)!;
              return (
                <TreeEdge
                  key={`e${n.id}`}
                  from={{ x: p.x, y: p.y }}
                  to={{ x: n.x, y: n.y }}
                  branch={n.branch}
                  lit={n.state === "owned" || n.state === "maxed" || n.level > 0}
                  sparkKey={spark}
                />
              );
            })}
            {MOCK.map((n) => {
              const box = nodeBox(n.x, n.y, n.mastery);
              return (
                <TreeNode
                  key={n.id}
                  icon={n.icon}
                  branch={n.branch}
                  state={n.state}
                  level={n.level}
                  maxLevel={n.max}
                  mastery={n.mastery}
                  costText={n.cost}
                  lockCrest={n.state === "locked" ? n.boss : undefined}
                  focused={n.id === focus}
                  style={{ position: "absolute", left: box.left, top: box.top }}
                />
              );
            })}
          </div>
        </TreeGround>
      </div>
    </Section>
  );
}

// ---------------------------------------------------------------- sections

function NodeStates() {
  const [pop, setPop] = useState(0);
  const [reveal, setReveal] = useState(0);
  return (
    <Section
      title="TreeNode: every state per branch (56 px), Mastery (72 px)"
      id="tree-nodes"
      actions={
        <>
          <Btn onClick={() => setPop((p) => p + 1)}>Pop</Btn>
          <Btn onClick={() => setReveal((r) => r + 1)}>Fade in</Btn>
        </>
      }
    >
      <div className="relative ig-inset p-4" style={{ backgroundColor: "#17111f" }}>
        <div className="grid gap-x-10 gap-y-14 pb-8" style={{ gridTemplateColumns: "110px repeat(7, 76px)" }}>
          <span />
          {[...TREE_NODE_STATES, "owned 7/10", "focused"].map((s) => (
            <span key={s} className="text-[15px] text-muted">
              {s}
            </span>
          ))}
          {TREE_BRANCHES.map((branch) => (
            <Row key={branch} branch={branch} pop={pop} reveal={reveal} />
          ))}
          <span className="text-[15px] text-brass">mastery</span>
          {TREE_NODE_STATES.map((state) => (
            <TreeNode
              key={state}
              icon="crown"
              branch="king"
              state={state}
              level={state === "maxed" ? 3 : state === "owned" ? 1 : 0}
              maxLevel={3}
              mastery
              costText="5"
              lockCrest="champion"
              popKey={pop}
            />
          ))}
          <TreeNode icon="trophy" branch="queen" state="owned" level={2} maxLevel={3} mastery />
          <TreeNode icon="immortal" branch="knight" state="affordable" level={0} maxLevel={2} mastery costText="12" focused />
        </div>
      </div>
    </Section>
  );
}

function Row({ branch, pop, reveal }: { branch: TreeBranch; pop: number; reveal: number }) {
  const icon = BRANCH_ICON[branch];
  return (
    <>
      <span className="text-[15px]" style={{ color: `var(--tree-${branch})` }}>
        {branch}
      </span>
      {TREE_NODE_STATES.map((state) => (
        <TreeNode
          key={`${state}-${reveal}`}
          icon={icon}
          branch={branch}
          state={state}
          level={state === "maxed" ? 4 : state === "owned" ? 2 : 0}
          maxLevel={4}
          costText={state === "affordable" ? "120" : "1.5K"}
          lockCrest={BRANCH_BOSS[branch]}
          popKey={pop}
          fadeIn={reveal > 0}
        />
      ))}
      <TreeNode icon={icon} branch={branch} state="owned" level={7} maxLevel={10} />
      <TreeNode icon={icon} branch={branch} state="affordable" level={1} maxLevel={4} costText="800" focused />
    </>
  );
}

function IconSheet() {
  return (
    <Section title={`Node icons (${NODE_ICON_KEYS.length} keys, 16×16, scale 2 and 3)`} id="tree-icons">
      <div className="grid gap-x-3 gap-y-4" style={{ gridTemplateColumns: "repeat(10, 92px)" }}>
        {NODE_ICON_KEYS.map((key, i) => (
          <figure key={key} className="m-0 flex flex-col items-center gap-1" data-icon={key}>
            <div className="flex items-end gap-2">
              <NodeIcon icon={key} scale={2} />
              <TreeNode icon={key} branch={TREE_BRANCHES[i % 6]} state="owned" level={1} maxLevel={1} />
            </div>
            <figcaption className="text-[15px] text-muted">{key}</figcaption>
          </figure>
        ))}
      </div>
    </Section>
  );
}

function Cards() {
  const [bought, setBought] = useState(0);
  return (
    <Section title={`NodeCard (300 px) · bought ${bought}`} id="tree-card">
      <div className="flex flex-wrap items-start gap-6">
        <NodeCard
          name="Sharper Chisel"
          icon="chisel"
          branch="pawn"
          state="affordable"
          level={3}
          maxLevel={10}
          flavour="A sharp tool is half the carving. The other half is not cutting your thumb."
          nowText="+3 strokes per click"
          nextText="+4 strokes per click"
          costText="1,250"
          onBuy={() => setBought((b) => b + 1)}
          onBuyMax={() => setBought((b) => b + 4)}
          buyMaxText="Buy max ×4"
        />
        <NodeCard
          name="Fork"
          icon="fork"
          branch="knight"
          state="available"
          level={0}
          maxLevel={5}
          flavour="Two pieces, one knight, zero manners."
          nowText="No Brilliant checkmates"
          nextText="2 % Brilliant chance"
          costText="3.4K"
          onBuy={() => undefined}
          onBuyMax={() => undefined}
          buyDisabledReason="Not enough gold: costs 3.4K"
          buyMaxDisabledReason="Not enough gold: costs 3.4K"
        />
        <NodeCard
          name="Overtime"
          icon="overtime"
          branch="queen"
          state="locked"
          level={0}
          maxLevel={6}
          flavour="Nobody asked the pieces. The pieces do not have a union."
          nowText="No double batches"
          nextText="5 % double batch"
          costText="25K"
          lockReason="Beat Queenie Gambit"
          lockCrest="queenie"
          onBuy={() => undefined}
          buyDisabledReason="Locked: beat Queenie Gambit"
        />
        <NodeCard
          name="Castling"
          icon="castle"
          branch="king"
          state="maxed"
          level={1}
          maxLevel={1}
          flavour="The king hides behind a rook. Very royal."
          nowText="The first CHECK! of a fight is blocked for you"
        />
        <NodeCard
          name="Immortal Game"
          icon="immortal"
          branch="knight"
          state="affordable"
          level={1}
          maxLevel={3}
          mastery
          flavour="Anderssen sends his regards."
          nowText="Immortal ×25"
          nextText="Immortal ×30"
          costText="12"
          onBuy={() => undefined}
          onBuyMax={() => undefined}
        />
      </div>
    </Section>
  );
}

function TempoSection() {
  return (
    <Section title="TempoMeter · TrophyChip" id="tempo">
      <div className="flex flex-col items-start gap-6 pt-4">
        <TempoMeter value={0} multiplier={1} onFire={false} />
        <TempoMeter value={0.5} multiplier={1.4} onFire={false} />
        <TempoMeter value={1} multiplier={1.8} onFire />
        <TempoMeter value={0.75} multiplier={2.5} onFire={false} showIcon={false} />
        <div className="flex items-center gap-4">
          <TrophyChip count={0} />
          <TrophyChip count={27} />
          <TrophyChip count={1234} />
        </div>
      </div>
    </Section>
  );
}

function FlairSection() {
  const fx = useFx();
  const [brill, setBrill] = useState(0);
  const [imm, setImm] = useState(0);
  const [cut, setCut] = useState(0);
  const [fire, setFire] = useState(true);
  const playBrilliant = () => {
    setBrill((b) => b + 1);
    const el = document.querySelector('[data-brill-demo="144"]');
    if (el) brilliantFountain(fx, el, "[data-gold-counter]", 4);
  };
  const playImmortal = () => {
    setImm((i) => i + 1);
    const el = document.querySelector('[data-testid="immortal-hall"]');
    if (el) {
      const r = el.getBoundingClientRect();
      immortalFx(fx, { x: r.left + r.width / 2, y: r.top + r.height / 2 });
    }
  };
  const playCut = () => {
    setCut((c) => c + 1);
    const el = document.querySelector('[data-testid="cut-bench"]');
    if (el) perfectCutFx(fx, el);
  };
  return (
    <Section
      title="Feedback: BRILLIANT!! · IMMORTAL!!! · Perfect Cut · on fire"
      id="flair"
      actions={
        <>
          <Btn onClick={playBrilliant}>Brilliant</Btn>
          <Btn onClick={playImmortal}>Immortal</Btn>
          <Btn onClick={playCut}>Perfect Cut</Btn>
          <Btn onClick={() => setFire((f) => !f)}>{fire ? "Fire off" : "Fire on"}</Btn>
        </>
      }
    >
      <div className="flex flex-wrap items-end gap-8">
        {([96, 144, 240] as const).map((size) => (
          <CardShake key={size} shakeKey={brill}>
            <div className="ig-panel relative p-2" data-brill-demo={size}>
              <MiniBoard size={size} league={3} recipe={LEAGUE_RECIPES[3]} progress={1} />
              <BrilliantStamp playKey={brill} size={size} />
            </div>
          </CardShake>
        ))}
        <div className="ig-panel relative p-2">
          <MiniBoard size={144} league={5} recipe={LEAGUE_RECIPES[5]} progress={0.6} />
          <OnFireOverlay active={fire} />
        </div>
        <div className="ig-panel relative p-1" data-testid="cut-bench">
          <Workbench piece="knight" strokes={1} strokesNeeded={3} />
          <PerfectCutSpark playKey={cut} x={132} y={62} />
          <OnFireOverlay active={fire} variant="bench" />
        </div>
      </div>
      <div className="relative h-[300px] w-[560px] overflow-hidden ig-inset" data-testid="immortal-hall">
        <LeagueBackdrop league={4} />
        <div className="absolute inset-0 grid grid-cols-2 place-items-center">
          <MiniBoard size={96} league={4} recipe={LEAGUE_RECIPES[4]} progress={0.3} />
          <MiniBoard size={96} league={4} recipe={LEAGUE_RECIPES[4]} progress={0.8} />
        </div>
        <ImmortalStamp playKey={imm} />
      </div>
    </Section>
  );
}

function GambitSection() {
  const [n, setN] = useState(0);
  return (
    <Section title="The Daily Gambit (still previews; the button plays the spin)" id="gambit" actions={<Btn onClick={() => setN((x) => x + 1)}>Spin in</Btn>}>
      <div className="flex flex-wrap items-start gap-10 p-4">
        <DailyGambit
          key={`a${n}`}
          league={3}
          headline="Park bench carver topples Pete"
          quote="Those were just wooden toys. Were they not?"
          boss="pete"
          still={n === 0}
        />
        <DailyGambit
          key={`b${n}`}
          league={8}
          headline="One million checkmates! The crown changes hands"
          quote="I would like a rematch. In a few years."
          boss="champion"
          edition="special"
          still={n === 0}
        />
      </div>
    </Section>
  );
}

const PLACES = ["Park Bench", "Chess Café", "Local Club", "City League", "National Open", "Grand Prix", "Candidates", "World Championship", "Hall of Fame"];

function BackdropSection() {
  return (
    <Section title="League backdrops (540×560) with four board cards; the last also at 820 px" id="backdrops">
      <div className="flex flex-wrap gap-4">
        {PLACES.map((place, league) => (
          <figure key={place} className="m-0 flex flex-col gap-1" data-backdrop={league}>
            <div className="relative h-[560px] w-[540px] overflow-hidden ig-inset">
              <LeagueBackdrop league={league} />
              <div className="absolute inset-0 grid grid-cols-2 place-items-center p-6">
                {[0.2, 0.55, 1, 0].map((p, i) => (
                  <div key={i} className="ig-panel flex flex-col items-center gap-2 p-2">
                    <MiniBoard size={144} league={Math.min(7, league)} recipe={LEAGUE_RECIPES[league]} progress={p} idle={p === 0} />
                    <span className="text-[15px] text-muted">Board {i + 1}</span>
                  </div>
                ))}
              </div>
            </div>
            <figcaption className="text-[15px] text-muted">
              {league} {place}
            </figcaption>
          </figure>
        ))}
        <figure className="m-0 flex flex-col gap-1" data-backdrop="wide">
          <div className="relative h-[560px] w-[820px] overflow-hidden ig-inset">
            <LeagueBackdrop league={3} />
          </div>
          <figcaption className="text-[15px] text-muted">City League at 820 px</figcaption>
        </figure>
      </div>
    </Section>
  );
}

const CAPTIONS = [
  "You carve chess pieces on a park bench.",
  "Pete the Pawn-Pusher laughs at your wooden toys.",
  "So you carve an army and climb eight leagues to the crown.",
];

function IntroSection() {
  return (
    <Section title="Intro panels (560×300; captions are passed in)" id="intro">
      <div className="flex flex-wrap gap-6">
        {([0, 1, 2] as const).map((i) => (
          <IntroPanel key={i} index={i} caption={CAPTIONS[i]} />
        ))}
      </div>
    </Section>
  );
}

/** Every version 3.1 section of the gallery. */
export function TreeGallery() {
  return (
    <>
      <IconSheet />
      <NodeStates />
      <MockTree />
      <Cards />
      <TempoSection />
      <FlairSection />
      <GambitSection />
      <BackdropSection />
      <IntroSection />
    </>
  );
}
