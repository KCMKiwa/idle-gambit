# Idle Gambit — Game Spec

## 1. Idea and goal

**Fantasy.** You found a chess academy knowing nothing. You learn chess one concept at a time by
solving bite-size exercises on a real board. Whatever you have learned, you can teach: hire
students who drill that lesson for you, automatically. The further you get, the more the academy
runs itself (students → coaches → manager → analysis engine → auto-promotion), and the player's
attention moves from "how does a bishop move" to tactics and checkmates.

**Goal.** Climb the Elo ladder from *Novice* (400) by beating seven rivals in exam matches, earn
the *Grandmaster* title, then defeat the **World Champion** (Elo 2800). That is the win screen.
After it the game continues endlessly.

**Learning promise.** A player who finishes knows: how all six pieces move, captures, check,
the three ways out of check, piece values, checkmate in one, castling, en passant, promotion,
and knight forks. Learning is never optional: students for a lesson can only be hired after the
player solved that lesson by hand, and rival matches are timed exams on the lessons.

## 2. Non-goals

- No full game of chess against an AI, no multiplayer, no accounts, no backend.
- No real Elo/rating calculation; Elo is a progress number.
- No rewrite in a game engine: the desktop build wraps the web game (§11).

## 3. Stack

Electron desktop shell (§11) around Next.js 16.4 (App Router, see `AGENTS.md`: read `node_modules/next/dist/docs/` before using Next
APIs), React 19, TypeScript strict, Tailwind 4, Vitest + Testing Library. No further runtime
dependencies. The whole game is one client component tree rendered by `src/app/page.tsx`.
All state is local (`localStorage`). UI language: English.

## 4. Architecture

| Module | Responsibility |
| --- | --- |
| `src/lib/lessonIds.ts` | Shared list of lesson ids (contract between puzzles and economy). |
| `src/lib/chess/` | Pure chess rules: position, FEN, move generation, attack/check/mate detection. No UI, no randomness. |
| `src/lib/puzzles/` | Seeded RNG, lesson content (texts, demo diagrams), exercise generators per lesson, answer checking. Depends on `chess`. |
| `src/lib/game/` | Pure economy: state type, balance constants, reducer, tick, offline progress, save/load, achievements, number formatting. No dependency on `chess`/`puzzles` beyond `lessonIds`. |
| `src/lib/sfx.ts` | Tiny WebAudio synth (no audio files). |
| `src/components/` | React UI. `Game.tsx` is the client root: `useReducer` over the game reducer, tick loop, autosave. |

Rules: `lib/` is pure and deterministic (time and RNG are passed in). Components contain no game
maths. Every lib module has Vitest tests next to it.

## 5. Chess engine (`src/lib/chess`)

- Squares are `0..63`, `a1 = 0`, `h8 = 63`; helpers for file/rank/algebraic names.
- `Position`: `board` (64 entries, piece or null), `turn`, castling rights, en-passant square.
- Pieces: `{ color: 'w' | 'b', type: 'p' | 'n' | 'b' | 'r' | 'q' | 'k' }`.
- `parseFen` / `toFen` (halfmove/fullmove counters may be ignored on output as `0 1`).
- `pseudoLegalMoves(pos)`, `legalMoves(pos)`, `applyMove(pos, move)`, `isSquareAttacked(pos, sq, byColor)`,
  `inCheck(pos, color)`, `isCheckmate(pos)`, `isStalemate(pos)`.
- Full rules: double pawn push, en passant, promotion (all four pieces), castling with all
  conditions (rights, empty squares, not in/through/into check).
- **Positions without kings must work** (movement lessons use a lone piece): legality filtering is
  skipped for a side that has no king.
- Correctness is proven by perft tests: start position depth 1–3 = 20 / 400 / 8902 (depth 4 =
  197281 if it runs under ~5 s), "Kiwipete" (`r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1`)
  depth 1–3 = 48 / 2039 / 97862, and position 3 (`8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1`) depth 1–4 =
  14 / 191 / 2812 / 43238.

## 6. Lessons and exercises (`src/lib/puzzles`)

Every exercise is "make one move as White": the player clicks a white piece (auto-selected when
only one white piece can move), then a destination square.

```ts
interface Exercise {
  lessonId: LessonId;
  position: Position;        // White to move
  prompt: string;            // e.g. "Move the bishop to a ★"
  markers: number[];         // ★ squares drawn on the board (may be empty)
  solutions: Move[];         // every accepted move, never empty, all legal in `position`
  explain: string;           // one or two sentences shown after a correct answer (the rule, in words)
}
generateExercise(lessonId, rng): Exercise
checkAnswer(ex, move): { correct: boolean; message: string }  // message teaches *why* when wrong
legalTargets(ex, from): number[]   // for the hint / post-answer reveal
```

Wrong-answer messages must be specific to the mistake where practical ("Bishops stay on their
diagonals", "That move is legal, but it does not give check", "The rook cannot jump over the
pawn"). Promotion moves: the UI always promotes to a queen; solutions use queen promotion.

| # | id | Name | Requires title | Exercise |
| --- | --- | --- | --- | --- |
| 1 | `pawn` | The Pawn | – | Lone white pawn (sometimes on its start rank, sometimes blocked by a piece two squares ahead), 3–4 ★ on nearby squares, at least one reachable. Move to a ★. |
| 2 | `rook` | The Rook | – | Rook plus 1–3 blocking pieces, ★ on reachable and unreachable (blocked / off-line) squares. Move to a ★. |
| 3 | `bishop` | The Bishop | 1 | Same pattern on diagonals. |
| 4 | `knight` | The Knight | 1 | Same pattern with L-jumps; blockers demonstrate that knights jump. |
| 5 | `queen` | The Queen | 2 | Same pattern, lines and diagonals. |
| 6 | `king` | The King | 2 | Same pattern, one step; includes squares attacked by an enemy piece that the king may not enter (kings present, full legality). |
| 7 | `capture` | Captures | 2 | One white piece (any type, pawns included so diagonal pawn captures appear), 3–5 black pieces, at least one capturable, some out of reach or shielded. Make a capture. |
| 8 | `check` | Check | 3 | White king + 1–2 white pieces vs black king (+ a few black pieces). Make a move that gives check. |
| 9 | `escape` | Out of Check | 3 | White king is in check. Any legal move is a solution; `explain` names which of the three ways was used (move away / block / capture the attacker). Positions must not be checkmate. |
| 10 | `values` | Piece Values | 4 | One white piece attacks 2–4 undefended black pieces of different value (pawn 1, knight 3, bishop 3, rook 5, queen 9). Capture the most valuable one (unique maximum). |
| 11 | `mate1` | Checkmate in One | 4 | Generated legal positions (K+Q, K+R, K+R+R, K+Q+R vs K, optionally black pawns) that contain a mate in one. Every mating move is a solution. |
| 12 | `special` | Special Moves | 5 | Rotates three sub-types: castle (king- or queenside, when legal), capture en passant, push a pawn to the last rank to promote. |
| 13 | `fork` | Forks | 6 | Knight move that attacks two or more of Black's king/queen/rooks at once, landing on a square no black piece attacks. Every such move is a solution. |

Generators take a seeded RNG (`mulberry32`), must terminate (bounded retries, then a fallback
hand-written position), and are tested over at least 300 seeds per lesson: solutions non-empty,
all solutions legal, markers contain at least one solution target where markers are used, king
safety respected, no position where the side not to move is in check.

**Lesson content** (per lesson): `name`, `icon` (piece glyph), `summary` (one line), `rules`
(2–4 short bullets in plain words a 10-year-old understands), `demo` (a position plus highlighted
squares for the intro diagram), `tip` (one practical sentence). Chess facts must be exact.

## 7. Economy (`src/lib/game`)

**Currencies.** *Insight* (main). *Elo* = `floor(400 + 150·log10(1 + runInsight / 20))` where
`runInsight` is Insight earned in the current run. *Crowns* (prestige).

**Manual solve.** Reward = lesson manual base × Focus upgrades × combo × global multiplier
+ `deepFocusSeconds` × current total production. Combo: +0.1 per consecutive correct answer from
×1 up to a cap (×3, upgradeable); a wrong answer resets it and costs nothing else. A hinted solve
pays half and does not raise the combo. Each manual solve adds 1 *mastery point* to the lesson.

**Mastery** (permanent, survives Promotion). Level `L` needs `5·L·(L+1)/2` manual solves
(5, 15, 30, 50, 75, …). Each level gives that lesson's students +25 % production (additive).
Students of a lesson can only be hired at mastery level ≥ 1.

**Students.** One generator per lesson. Cost `base · 1.15^owned`; production `base · owned ·
milestones · mastery · global`. Milestones: ×2 at 10, 25, 50, 100, 150, 200 owned. Buy ×1 / ×10 /
max. Starting table; the tuned numbers live in `src/lib/game/constants.ts`, which is the source of
truth (costs as below, production and manual base grow about ×4.5 per lesson):

| Lesson | Unlock cost | Student base cost | Base production /s | Manual base |
| --- | --- | --- | --- | --- |
| pawn | 0 | 15 | 0.2 | 1 |
| rook | 60 | 100 | 1 | 3 |
| bishop | 500 | 1.1e3 | 8 | 12 |
| knight | 2.5e3 | 1.2e4 | 47 | 50 |
| queen | 2e4 | 1.3e5 | 260 | 250 |
| king | 1e5 | 1.4e6 | 1.4e3 | 1.2e3 |
| capture | 6e5 | 2e7 | 7.8e3 | 6e3 |
| check | 5e6 | 3.3e8 | 4.4e4 | 4e4 |
| escape | 4e7 | 5.1e9 | 2.6e5 | 3e5 |
| values | 5e8 | 7.5e10 | 1.6e6 | 2e6 |
| mate1 | 6e9 | 1e12 | 1e7 | 1.5e7 |
| special | 8e10 | 1.4e13 | 6.5e7 | 1e8 |
| fork | 1e12 | 2e14 | 4.3e8 | 8e8 |

Lesson unlocks need the listed title (§6) and persist through Promotion.

**Rivals / titles.** Reaching a rival's Elo unlocks a match: `n` exercises drawn from the pool,
a timer per exercise (20 s; 60 s with the "relaxed timers" setting), win with at most one wrong
answer (final: at most two). Every pool lesson needs mastery ≥ 1 before the match can start.
Losing only starts a 30 s cooldown. Each title doubles all production and unlocks the next lessons.

| # | Elo | Title won | Rival | Questions | Pool |
| --- | --- | --- | --- | --- | --- |
| 1 | 600 | Club Rookie | Pete the Pawn-Pusher | 5 | pawn, rook |
| 2 | 900 | Club Player | Bianca Bishop | 5 | + bishop, knight |
| 3 | 1200 | Tournament Player | Sir Knightley | 5 | + queen, king, capture |
| 4 | 1500 | Expert | Rookmaster Rosa | 6 | + check, escape |
| 5 | 1800 | Candidate Master | Queenie Gambit | 6 | + values, mate1 |
| 6 | 2100 | Master | The Castellan | 6 | + special |
| 7 | 2400 | Grandmaster | Grandmaster Zug | 8 | + fork (all lessons) |
| 8 | 2800 | World Champion | The World Champion | 10 | all lessons, weighted to the later ones |

**Insight upgrades** (reset on Promotion):
- *Sharper Focus* I–VI: manual reward ×2 each.
- *Deep Focus* I–III: a manual solve also grants 5 / 10 / 20 s of total production.
- *Combo Training* I–II: combo cap ×3 → ×4 → ×5.
- *Coach* per lesson (needs title 2): auto-hires students of that lesson when affordable; toggle.
- *Academy Manager* (needs title 4): auto-buys affordable Insight upgrades and lesson unlocks.
- *Analysis Engine* (needs title 5): solves the exercise on the training board every 4 s
  (shown on the board as a demo). Pays the manual reward without combo and without mastery.
  Pauses for 10 s after any manual board input.

**Promotion** (prestige, themed as a pawn reaching the 8th rank). Available from title 5. Crowns
gained = `floor(sqrt(runInsight / 5e10))`. Resets Insight, `runInsight`, students,
Insight upgrades, titles. Keeps mastery, unlocked lessons, Crowns, Crown upgrades, achievements,
stats, settings. Every Crown ever earned gives +5 % production. Crown upgrades (permanent):

| Upgrade | Cost | Effect |
| --- | --- | --- |
| Opening Preparation | 1 | Start each run with 10 pawn students and 10 rook students. |
| Reputation | 2 | Rivals beaten in any earlier run concede automatically when you reach their Elo. |
| Endgame Tablebase | 3 | Offline progress 50 % for 8 h → 100 % for 24 h. |
| Coaching Tradition | 5 | All coaches are free, owned and switched on at the start of each run. |
| Grandmaster's Intuition | 8 | Manual rewards ×3, combo starts at ×2. |
| Simultaneous Exhibition | 15 | All students ×3. |
| Auto-Promotion | 25 | Promotes automatically when the run would at least double total Crowns; toggle. |

**Offline progress.** On load, `elapsed = now − lastSeen`, capped at 8 h, at 50 % efficiency
(Tablebase: 24 h, 100 %). Shown in a "while you were away" modal when the gain is > 0 and
elapsed > 60 s. The live tick uses real elapsed time too (capped per tick at the offline cap), so
a throttled background tab loses nothing.

**Achievements** (~20, stable string ids, each +1 % production): first solve; 10 / 100 / 1000
solves; combo 10 / 25; first student; 100 / 1000 students; each of the 8 titles; perfect match;
first Promotion; 10 Crowns; every lesson at mastery 5; World Champion.

**Pacing targets** (checked by a simulation test with a scripted player who solves one exercise
every 3 s, buys greedily and wins every match once eligible; bounds deliberately loose):
first title 2–6 min, title 3 in 15–45 min, first Promotion eligible in 45–120 min, World Champion
reachable in 4–12 h including 1–4 Promotions. Tune the constants until the test passes.

**Save.** `localStorage` key `idle-gambit-save`, JSON with `version`. `loadSave` validates and
fills defaults for every field (corrupt or foreign data → fresh state; the raw string is kept
under `idle-gambit-save-backup`). Autosave every 15 s and on `visibilitychange`/`pagehide`.
Export/import as a base64 string. Hard reset behind a confirm. All storage access in try/catch.

## 8. Screens

Desktop-first (designed for 1280×720 and up, the Steam minimum), usable down to 360 px wide
(columns stack: board first, panels below).

- **Top bar**: wordmark; Insight (large, tabular numbers) with "+x /s"; Elo with current title and a
  progress bar to the next rival's Elo; Crowns (once the player has any or Promotion is unlocked);
  settings button.
- **Training (left, ~55 %)**: lesson chips (unlocked lessons; locked ones are shown dimmed with
  their requirement), prompt line, the board, feedback line (correct/wrong message), combo meter,
  buttons "Hint" and "Lesson notes", mastery bar of the active lesson.
- **Side panel (right)**, tabs: **Academy** (one row per lesson: mastery level and bar, students
  owned, production/s, hire ×1/×10/max, coach toggle, or the unlock button/requirement),
  **Upgrades**, **Rivals** (the ladder: beaten, current with a "Play match" button or what is
  missing, future ones), **Promotion** (from title 5; before that a teaser line), **Records**
  (stats and achievements).
- **Modals**: lesson intro (shown the first time a lesson is opened, reopened via "Lesson notes"),
  rival match, offline progress, victory, settings (sound volume/mute, relaxed timers, reduced
  motion, fullscreen, export/import, hard reset).
- **Toasts** for achievements and titles.

Board behaviour: click a white piece to select, click a square to move. Legal-move dots are *not*
shown while solving (they would give the answer away) unless Hint is used. After an answer the
board shows the played move and, for a correct answer, briefly dots on all legal targets of that
piece; the next exercise follows after ~0.9 s (correct) or on the next click (wrong, so the
message can be read). Keyboard: `H` hint, `N` lesson notes, `M` mute, `Esc` closes modals,
`1`–`5` side tabs. Board squares are buttons with aria labels ("white bishop on c1", "empty e4, target").

## 9. Art direction: pixel arcade chess club

The game must read as a **game** at first glance, not as an app: vibrant pixel art, chunky
tactile UI, characters, and constant small motion. The look is our own; it follows the
conventions of pixel-art arcade and incremental games (bold outlines, hard shadows, saturated
colour on a dark stage, optional CRT filter) and copies no existing game's art or characters.

- **Palette** (CSS variables in `globals.css`; the token names stay, the values change):
  stage background `--bg #1a1423` with a faint checker of `#211a2d`; `--panel #2b2238`;
  `--raised #3a2f4b`; `--line #51426a`; `--ink #0f0a14` (every outline and hard shadow);
  `--text #fff4dc`; `--muted #b9a9c9`; gold `--brass #ffc94a`, `--brass-strong #ffdb7a`,
  `--brass-dark #c98a1b`, `--on-brass #2a1a05`; `--good #5fd36a`; `--bad #ff5d5d`;
  `--info #5db7ff`; `--crown #b06cff` (prestige); wood `--wood #a0683c`, `--wood-dark #5c3a20`
  (board frame, desks). Board squares `--board-light #f6e7c1`, `--board-dark #5aa469`,
  selection `#ffd84a`.
- **Type**: the bundled pixel font Tiny5 (OFL) for all text, with digits from VT323 (OFL) so
  numbers are tabular and unmistakable (5 vs S, 0 vs O); bold is synthesized for headings.
  Never below 15 px, lesson texts 17 px with 1.5 line height. The
  old serif stack is gone (`font-serif` maps to the pixel font so nothing breaks).
- **Shape**: 3 px `--ink` outlines, 6 px radius, hard offset shadows without blur
  (`0 4px 0 var(--ink)` buttons, `0 6px 0` panels). Buttons are physical: they sit 4 px high
  and press down on click. No gradients, no soft shadows, no hairlines.
- **Sprites**: all art is pixel maps in code (`src/components/art/`), drawn crisp at integer
  scales. Pieces are 16×16 with outline, body, shade and highlight; white pieces cream, black
  pieces deep violet with a light rim so both read on both square colours. A small icon set
  (insight bulb, coin, crown, trophy, heart, flame, lock, star, student cap, whistle, cog,
  speaker, hourglass). **Characters are chess pieces with faces**: big piece sprites with
  blinking eyes and one accessory each; the eight rivals and the students are built this way.
- **Board**: wooden frame with coordinates on the frame, pieces as sprites that sit on a small
  ground shadow.
- **CRT filter**: scanlines and a soft vignette over the whole window, on by default, with a
  setting to switch it off.
- **Numbers**: `1,234` below 1e6, then `1.23M`, `B`, `T`, `Qa`, `Qi`, then scientific.

### 9a. Motion and game feel

Everything the player does answers back. All effects go through one FX layer
(`src/components/fx/`: a full-window canvas for pixel particles plus DOM banners), respect the
reduced-motion setting (effects become instant state changes, never missing information), and
never block input.

- **Pieces move**: slide with a slight squash on landing; the knight hops in an arc; a selected
  piece bobs; legal-move dots pulse.
- **Captures**: the captured piece bursts into its own pixels. **Check**: the attacked king's
  square flashes red and a "CHECK!" tag slams in. **Checkmate**: the black king topples over,
  a "CHECKMATE!" stamp, confetti. **Castling**: king and rook slide past each other with a
  "CASTLED" tag. **En passant**: the passed pawn fades as a ghost. **Promotion**: the pawn
  flashes and becomes a queen under a falling crown. **Fork**: attack lines shoot from the
  knight to each forked piece. **Stars**: the collected ★ bursts into sparkles.
- **Rewards**: coins fly from the board to the Insight counter, which bumps and rolls up; a
  floating reward number; pitch of the coin sound rises with the combo.
- **Speed grades** (chess annotation marks): a correct, un-hinted answer within 2 s is
  **Brilliant !!** (reward ×2), within 5 s **Great !** (×1.5), shown as a stamp on the board.
- **Stamps** ("CHECK!", "BRILLIANT !!", ...) slam in on the rim of the board ("COMBO ×2" on the
  combo flame) and stay at most 1.2 s; when the next exercise (training, about 0.9 s after a correct answer) or the next
  question (match, 1.2 s) appears, the stamps still on screen fade out in 0.16 s, so they never
  hang over the new position. A skipped reveal clears them at once.
- **Combo**: a flame that grows with the streak, milestone pops at ×2, ×3, …, and a visible
  break when it is lost. **Wrong**: board shake, the piece shakes its head, red puff.
- **Automation is visible**: every lesson card shows its students as little pawn characters at
  a desk who hop and throw coins in time with their production; coaches and the manager appear
  as characters when owned.
- **Golden Knight** (the classic incremental surprise): every few minutes a golden knight hops
  across the window in L-shaped jumps for 12 s. Clicking it gives either **Blitz** (all
  production ×7 for 30 s, shown as a timer in the top bar) or a lump of Insight worth 3 minutes
  of production. Numbers (`constants.ts`): the first knight comes after 90 s of play, later ones
  3–6 min of play after the previous one left (play = in the game, no modal, window visible);
  reward 50/50 among the rewards worth something (`goldenRewards`): Blitz only while students
  produce, so with 0/s production (a new player's first knight) it is always the lump. Blitz multiplies student production (and so Deep Focus) while the game clock is
  before its end; catching a knight during Blitz restarts it at 30 s; offline catch-up gets Blitz
  only for the part of the 30 s that was still left (at offline efficiency); Promotion and reset
  end it. The lump is 180 s of un-boosted production, at least 10 plain manual pawn rewards
  (focus × global, no combo), and counts as earned Insight (Elo). `stats.goldenKnights` counts
  catches; there is no achievement for it.
- **Ceremonies**: title won (banner unrolls, rival bows out, confetti), achievement (medal
  drops in), Promotion (a pawn marches up the ranks and is crowned, Crowns rain), World
  Champion (full celebration). One at a time, never on top of another celebration: while a match
  is open (its own win screen celebrates) new ceremonies wait and play when the player leaves the
  result screen; the victory modal waits until no ceremony plays or waits, so the last match goes:
  result screen, World Champion ceremony, victory modal. **Rival matches are duels**: the rival character with taunts in a
  speech bubble, hearts for the mistakes you may still make, the timer as a burning fuse.
- **Sound**: every one of these has a short synthesized sound; nothing loops.

## 10. Definition of done (MVP)

`npm run check` green; a new player can go from the first pawn exercise to hiring students,
beating rival 1, and (by save editing or simulation) every later system works: all 13 lessons
generate valid exercises, matches, Promotion, Crown upgrades, offline progress, export/import,
achievements, victory screen. No console errors. Layout holds at 1280×720 and 390×844.

## 11. Desktop game (the product)

Idle Gambit ships as a **desktop game for Steam** (Windows first, Linux/Steam Deck second, macOS
possible). The browser build stays as the development target and an optional demo. The same
approach is used by other incremental games on Steam: the game is written with web technology
and runs inside its own Electron window, with no browser UI.

**Shell (`desktop/`, plain CommonJS, no build step).**
- `DESKTOP_BUILD=1 next build` produces a static export in `out/`. The main process serves it
  through a privileged custom protocol `app://game/` (path-traversal safe); in development it
  loads `http://localhost:3000` instead.
- One window: 1280×720 default, minimum 1024×640, background `#0e1412`, no menu bar, title
  "Idle Gambit". Size, position and fullscreen state are remembered.
- **Virtual resolution**: the layout is designed and verified for a 1280×720 stage of CSS pixels.
  The main process zooms the page (`webContents.setZoomFactor`) by
  `min(contentWidth / 1280, contentHeight / 720)`, never below 1 and at most 4
  (`desktop/lib/window-zoom.cjs`), so the stage grows with the window: 1920×1080 → ×1.5,
  2560×1440 → ×2, 1280×800 (Steam Deck) and 1024×640 → ×1 (the layout reflows). Applied on load,
  on resize, on entering and leaving fullscreen and when display metrics change (another scale
  factor). The FX canvas follows `devicePixelRatio` (zoom × display scale), so particles stay
  crisp and land where the DOM says; sprites are SVG with `crispEdges`. The browser build is not
  zoomed. `F11` and `Alt+Enter`
  toggle fullscreen. Single-instance lock. `contextIsolation` on, `sandbox` on, no Node in the
  renderer, navigation and new windows blocked.
- Preload exposes the bridge `window.idleGambit` (typed in `src/lib/desktop.ts`, the contract
  between shell and game): platform and version, save load/write (async) and a synchronous write
  for shutdown, fullscreen get/set, quit, Steam availability, achievement unlock.
- Saves live on disk: `<userData>/saves/save.json`, written atomically (temp file + rename) with
  a rolling `save.bak.json`. The game talks to storage through one adapter: the bridge when
  present, `localStorage` in a browser. Steam Auto-Cloud syncs that folder.

**Steam (`steamworks.js` in the main process).** Initialised in try/catch; without Steam the game
runs normally. App id from `steam_appid.txt` / `STEAM_APP_ID` (480 during development). Steam
overlay enabled. Every achievement id maps to a Steam API name (`first-solve` → `FIRST_SOLVE`);
the game sends all earned ids on load and each new one when earned, so unlocks made offline
catch up.

**Packaging.** `electron-builder` produces unpacked app folders (`dir` target), which is what a
Steam depot wants: no installer. Scripts: `desktop:dev`, `desktop:build`, `desktop:start`,
`desktop:dist` (current OS), `desktop:dist:win`, `desktop:dist:linux`, `desktop:smoke`.

**Downloads (GitHub release).** For players outside Steam, `desktop:release:<system>` makes
download files in `release/` (`<version>` from `package.json`, which the game also shows):

| System | Script | Files (target) |
| --- | --- | --- |
| Linux x64 | `desktop:release:linux` | `Idle-Gambit-<version>-linux-x64.AppImage` (AppImage), `Idle-Gambit-<version>-linux-x64.tar.gz` (one folder inside) |
| Windows x64 | `desktop:release:win` | `Idle-Gambit-<version>-windows-x64.zip` (portable, files at the top level, no installer) |
| macOS arm64 | `desktop:release:mac` | `Idle-Gambit-<version>-macos-apple-silicon.dmg` |
| macOS x64 | `desktop:release:mac` | `Idle-Gambit-<version>-macos-intel.dmg` (a separate build, no universal app) |

The names live in `desktop/scripts/release-artifacts.cjs`; `release-files.cjs <system>` lists the
files for the release workflow and fails when one is missing or under 30 MB. The unpacked apps
stay in `release/` for `desktop:smoke`. Nothing is signed with a certificate: the macOS apps get an
ad-hoc signature without hardened runtime and are not notarised; the macOS files can only be built
on macOS. The Windows and macOS downloads have not been started on a real PC or Mac yet.

**In-game presentation for a desktop release.** Title screen (Continue / New game, Settings,
Credits, Quit), `Esc` pause menu, display settings wired to the bridge, credits with licences,
and a bundled chess-piece font so pieces look identical on every OS.

**Release kit (`steam/`).** Step-by-step release guide, SteamPipe build scripts with placeholders
for app and depot ids, the achievements table for Steamworks, Auto-Cloud settings, store page
text, screenshots.

**Needs the publisher (not doable from this repo):** a Steamworks partner account and app id,
entering the store page and achievements in Steamworks, uploading builds with `steamcmd`,
code signing, capsule artwork by an artist.
