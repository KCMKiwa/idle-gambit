# Idle Gambit — Game Spec

> **Version 3 (§13) is the current game:** a factory incremental with the goal of 1,000,000
> checkmates. §1–§8, §10 and §12 describe the learning game of versions 1–2, which is parked
> (§13.2). §9 (art direction) and §11 (desktop shell) apply to every version.

## 1. Idea and goal

**Fantasy.** You found a chess academy knowing nothing. You learn chess one concept at a time by
solving bite-size exercises on a real board. Whatever you have learned, you can teach: hire
students who drill that lesson for you, automatically. The further you get, the more the academy
runs itself (students → coaches → manager → analysis engine → auto-promotion), and the player's
attention moves from "how does a bishop move" to tactics and checkmates.

**Goal (version 2, details in §12).** Become a real chess player: the game takes a complete
beginner to roughly the level of a 1000-rated player. The Elo ladder runs from *Novice* (400) to
1000; the game is won by beating the **Club Champion**, a bot tuned to about 1000 Elo, in a full
game of chess. After that the game continues endlessly.

**Learning promise.** A player who finishes knows the rules (all six pieces, captures, check,
the ways out of check, piece values, checkmate in one, castling, en passant, promotion, forks),
does not leave pieces hanging, sees pins, skewers and the common mating patterns, follows the
opening principles, plays three openings (the Italian Game as White, an answer to 1.e4 and an
answer to 1.d4 as Black), can win the basic endgames, and has beaten bots of rising strength in
full games. Learning is never optional: students can only be hired for a lesson the player solved
by hand, the Master Class cannot be automated at all, and the last three rivals are real games.

## 2. Non-goals

- No multiplayer, no accounts, no backend. (Version 1 also ruled out full games against an AI;
  version 2 adds them: bots of 400–1000 Elo, §12.4.)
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

**Currencies.** *Insight* (main). *Elo* = `floor(400 + 37.5·log10(1 + runInsight / 20))` where
`runInsight` is Insight earned in the current run, capped at the next unbeaten rival's Elo
(version 1 used the scale 150; §12.1). *Crowns* (prestige).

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

**Rivals / titles.** Reaching a rival's Elo unlocks a match. Rivals 1–5 are exams: `n` exercises
drawn from the pool, a timer per exercise (20 s; 60 s with the "relaxed timers" setting), win with
at most one wrong answer. Every pool lesson needs mastery ≥ 1 before the match can start. Rivals
6–8 are full games against a bot (§12.1). Losing only starts a 30 s cooldown. Each title doubles
all production and unlocks the next lessons. The ladder as of version 2 (§12.1 is the source; the
version 1 ladder ran from 600 to 2800 Elo with chess-federation titles):

| # | Elo | Title won | Rival | Match |
| --- | --- | --- | --- | --- |
| 1 | 450 | Beginner | Pete the Pawn-Pusher | 5 exercises: pawn, rook |
| 2 | 525 | Casual Player | Bianca Bishop | 5 exercises: + bishop, knight |
| 3 | 600 | Hobby Player | Sir Knightley | 5 exercises: + queen, king, capture |
| 4 | 675 | Club Rookie | Rookmaster Rosa | 6 exercises: + check, escape |
| 5 | 750 | Club Player | Queenie Gambit | 6 exercises: + values, mate1 |
| 6 | 825 | Tournament Rookie | The Castellan | full game, you play White |
| 7 | 900 | Tournament Player | Professor Zugzwang | full game, you play Black |
| 8 | 1000 | Club Champion | The Club Champion | full game, you play White |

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

**Achievements** (24, stable string ids, each +1 % production): first solve; 10 / 100 / 1000
solves; combo 10 / 25; first student; 100 / 1000 students; titles 1–7; perfect match; first
Promotion; 10 Crowns; every lesson at mastery 5; Club Champion (id `world-champion`, kept from
version 1); the mission's first checkmate, 1,000 and 100,000 checkmates (§12.6).

**Pacing targets** (checked by a simulation test with a scripted player who solves one exercise
every 3 s, buys greedily and wins every match once eligible; bounds deliberately loose):
first title 2–6 min, title 3 in 15–45 min, first Promotion eligible in 45–120 min, Club Champion
(version 2, §12) reachable in 4–12 h including 1–4 Promotions. Tune the constants until the test
passes. Version 2: the scripted player also earns the needed chapter stars (a drill every 4 s, a
clean line or endgame round per minute), plays 8-minute rival games (two for rivals 7 and 8) and
plays on until the mission (§12.6) is complete: 100,000 checkmates in 4–14 h, not before title 6.
Measured: first title 3.1 min, title 3 18.5 min, Promotion eligible 74 min, Club Champion
4.5–4.8 h, mission 5.1–5.8 h (no bound had to be widened; exam titles count checkmates since the
version 2 review: before that 4.6–4.9 h and 5.2–5.9 h).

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
  `--text #f4ecd8`; `--muted #cfc2de` (8.9:1 on `--panel`, 7.4:1 on `--raised`); gold `--brass #ffc94a`, `--brass-strong #ffdb7a`,
  `--brass-dark #c98a1b`, `--on-brass #2a1a05`; `--good #5fd36a`; `--bad #ff7272`;
  `--info #5db7ff`; `--crown #bf85ff` (prestige; gold, green, red and violet accents are all at least 4.5:1 on `--panel` and `--raised`); wood `--wood #a0683c`, `--wood-dark #5c3a20`
  (board frame, desks). Board squares `--board-light #f6e7c1`, `--board-dark #5aa469`,
  selection `#ffd84a`.
- **Type**: the bundled pixel fonts Jersey 20 (OFL) for all text and Jersey 25 (OFL,
  `font-display`) for display text. On the 1280×720 stage nothing is below 18 px; body text is
  20 px, titles 24 px, display text 32 px and up in Jersey 25 and keeps its outline or hard
  shadow. Weight 400 only with `font-synthesis: none`: emphasis comes from size, colour or the
  display face, never bold. Letter spacing 0.02em; numbers use `tabular-nums`. Primary text
  `--text`, muted text at least 7:1 on its panel. `font-serif` maps to the text face.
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
- **CRT filter**: scanlines and a soft vignette on the stage background only, under every panel
  and never over text; on by default, with a setting to switch it off.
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
  drops in), Promotion (a pawn marches up the ranks and is crowned, Crowns rain), Club
  Champion (full celebration; called World Champion in version 1), mission milestones (§12.6). One at a time, never on top of another celebration: while a match
  is open (its own win screen celebrates) new ceremonies wait and play when the player leaves the
  result screen; the victory modal waits until no ceremony plays or waits, so the last match goes:
  result screen, Club Champion ceremony, victory modal. **Rival matches are duels**: the rival character with taunts in a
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

## 12. Version 2: Road to 1000

This section overrides the earlier sections wherever they disagree. Shared ids:
`src/lib/curriculumIds.ts` (`CHAPTER_IDS`, `BOT_IDS`, `BOT_ELO`).

### 12.1 Elo ladder

- `ELO_SCALE` 150 → 37.5. Every rival keeps its `runInsight` requirement; only the numbers shown
  change. Rival Elo and titles:

| # | Elo | Rival | Title won | Match |
| --- | --- | --- | --- | --- |
| 1 | 450 | Pete the Pawn-Pusher | Beginner | exam: pawn, rook |
| 2 | 525 | Bianca Bishop | Casual Player | exam: + bishop, knight |
| 3 | 600 | Sir Knightley | Hobby Player | exam: + queen, king, capture |
| 4 | 675 | Rookmaster Rosa | Club Rookie | exam: + check, escape |
| 5 | 750 | Queenie Gambit | Club Player | exam: + values, mate1 |
| 6 | 825 | The Castellan | Tournament Rookie | **full game** against bot `b800` |
| 7 | 900 | Professor Zugzwang (id stays `zug`) | Tournament Player | **full game** against bot `b900` |
| 8 | 1000 | The Club Champion (id stays `champion`) | Club Champion | **full game** against bot `b1000` |

- **Elo cap.** Shown Elo = `min(formula, Elo of the next unbeaten rival)`. Nobody passes a rival's
  rating without beating that rival. After rival 8 the cap is gone.
- A full-game rival is won only by checkmating the bot or by its resignation; a draw or a loss is
  a lost match (30 s cooldown as before). In rival games the player has White against rival 6,
  Black against rival 7, White against rival 8.
- Requirements to start a match (all shown as a checklist): the rival's Elo; mastery ≥ 1 in every
  pool lesson (rivals 1–5); rival 6: lessons 1–12 at mastery ≥ 1 and one star in `safety`,
  `tactics`, `mates`; rival 7: all 13 lessons and one star in `principles`, `italian`, `e4e5`,
  `qgd`; rival 8: one star in `endgames` (and everything before).
- Texts that said "World Champion" / "Grandmaster" follow the new names (victory screen,
  achievements, Steam achievement names; achievement ids stay).
- Implementation choices (`src/lib/game`): chapter requirements are cumulative (rival 7 also needs
  the stars of rival 6, rival 8 all eight chapters). The checklist and rival availability use the
  uncapped Elo, so the cap never blocks a match. Reputation concedes exam and game rivals alike.
  Rival games: the UI dispatches `gameResult` (reward, stats) and `matchResult` (title or
  cooldown); either order works.

### 12.2 Coaches: one Head Coach budget

Bug: every coach bought as many students as it could, lesson by lesson in order, so the cheapest
lesson ate all Insight. New rule (pure, in `src/lib/game`): once per tick the enabled coaches act
as one buyer. Candidates = the next single student of every lesson with an enabled coach. The
buyer picks the candidate with the shortest **payback time** (`cost ÷ production gained by that
one student`, including a milestone that this student reaches). If it is affordable it is bought
and the choice repeats (bounded per tick); if not, the coaches **save** for it and buy nothing
else. Exception: while total production is 0, the cheapest affordable candidate is bought.
Selector `coachPlan(state)` → `{ lessonId, cost, missing, etaSeconds } | null` for the UI line
"Coaches are saving for: The Rook student (1.2K of 3.4K)". Because every purchase raises that
lesson's price by 15 %, its payback worsens and the other lessons get their turn. Bounds: at most
200 purchases per live tick and 5,000 after an offline catch-up or a long gap (`etaSeconds` is
null while nothing produces).

### 12.3 Master Class (`src/lib/school`)

Eight chapters the player works through personally (no students, no engine). Unlocked by title:
`safety` at title 3; `tactics`, `mates` at title 4; `principles`, `italian`, `e4e5`, `qgd`,
`endgames` at title 5. Progress per chapter: correct, un-hinted drills counted; stars at 5 / 15 / 30
(openings: every line completed without a mistake 1 / 2 / 3 times; endgames: every endgame won
1 / 2 / 3 times). Stars are permanent (kept through Promotion). Each correct drill pays twice the
manual reward of the player's highest unlocked lesson (combo applies, hint halves it). A chapter
opens with the best title ever won, so once open it stays open after Promotion. A hinted drill
counts no progress and does not raise the combo; a clean line or endgame round pays ten drill
rewards and does not change the combo.

| id | Name | Drill |
| --- | --- | --- |
| `safety` | Hanging Pieces | (a) Capture the piece that can be taken for free (a defended piece guarded by a cheaper attacker does not count). (b) A white piece is attacked: make a move after which Black cannot win material with a capture. |
| `tactics` | Pins and Skewers | A bishop, rook or queen move that pins a piece to the king or skewers the king and wins material, on a square where the piece is safe. |
| `mates` | Mating Patterns | Mate in one by pattern (back rank, ladder with two rooks, queen next to the king protected by a piece), then forced mate in two (verified by exhaustive search; the first move is the answer, the reply is played, the second move is asked). |
| `principles` | Opening Principles | Curated early positions (at least 20): play a move that follows the principles (centre pawn, develop a knight or bishop, castle); every accepted move and the reason are in the data; moving a piece twice, an early queen sortie or an edge pawn is explained as wrong. |
| `italian` | The Italian Game (White) | Line trainer: 1.e4 e5 2.Nf3 Nc6 3.Bc4 with the main replies 3...Bc5 (4.c3 Nf6 5.d3 d6 6.O-O) and 3...Nf6 (4.d3 Bc5 5.c3 d6 6.O-O), 8–10 plies each. |
| `e4e5` | Meeting 1.e4 (Black) | Line trainer from Black's side: 1.e4 e5 2.Nf3 Nc6 against 3.Bc4 (3...Bc5 4.c3 Nf6 5.d3 d6) and against 3.Bb5 (3...a6 4.Ba4 Nf6 5.O-O Be7), and 2.Bc4 Nf6. |
| `qgd` | Meeting 1.d4 (Black) | Line trainer: 1.d4 d5 2.c4 e6 3.Nc3 Nf6 4.Bg5 Be7 5.e3 O-O 6.Nf3 Nbd7, and against the London 2.Bf4 Nf6 3.e3 c5 4.c3 Nc6. |
| `endgames` | Winning Endgames | Played out against the best defence: two rooks vs king (mate within 12 moves), queen vs king (within 15), rook vs king (within 25), from generated legal starting positions. |

Line trainer: every player move has a one-sentence idea in the data. First pass "learn" (the move
is shown with a pulse and its idea), later passes "recall" (no help; a wrong move shows the idea
and the line restarts). The opponent's replies are played automatically. Black lines are shown
with Black at the bottom (`Board` prop `orientation`). All chess content is validated by tests:
every move in every line is legal, every drill's accepted moves are legal and meet the stated
definition, generators run over 300 seeds.

### 12.4 Bots and full games (`src/lib/chess`, `src/lib/bot`)

- Full rules for a game: move history, check, checkmate, stalemate, threefold repetition,
  fifty-move rule, insufficient material, promotion to any piece, SAN notation.
- Bot = alpha-beta search with quiescence and a small evaluation (material, piece-square tables,
  mobility, king safety, hanging pieces), made human-like by level: search depth, a chance to
  overlook the opponent's threat, a chance to pick among the top few moves, and an opening book
  that follows the three taught openings for the first moves so the player's preparation applies.
  Five levels `b400 … b1000`. Deterministic for a given seed. A move must be found within about
  one second on ordinary hardware without freezing the window (time-sliced search).
- Strength is an **estimate**: levels must be ordered (each beats the one below clearly in
  self-play, checked by a test) and are anchored against a reference engine where one is
  available; the UI says "plays roughly like a 1000-rated player".
- Sparring (free practice, any time): unlocked at title 5 once lesson `special` has mastery ≥ 1.
  `b400` and `b600` first; a rival's bot becomes available for sparring when that rival is
  unlocked. The player chooses the colour. Hints (3 per game) and take-backs are allowed in
  sparring only. Rewards: a rival win gives 10 minutes of production, a sparring win 5 minutes
  once per bot per 10 minutes, draws and losses 1 minute (un-boosted production, at least 5 plain
  manual rewards of the highest unlocked lesson per minute; a repeated sparring win within the
  10 minutes pays like a draw). "Title 5" means won in any run; a rival's bot opens once that
  rival was reached in any run.
- After every game a short **review**: up to three of the player's biggest mistakes (evaluation
  swing of three pawns or more) with the position, what went wrong in words where it can be
  named ("2. Nf3? let Black win your knight on f3": the opponent wins material there, also when
  the piece was defended but attacked by a cheaper one) and the better move.

### 12.5 Introduction

- **Intro** on the first start (skippable, also under "How to play" in the title screen and the
  pause menu), three pages with the coach character: the goal (learn chess for real, beat the
  1000-rated Club Champion); the loop (solve → Insight → students solve for you → Elo → rival
  → new lessons); the road (rules → tactics → openings → endgames → real games).
- **Guided steps** with a coach bubble and a highlight ring on the element to use, one at a
  time, never blocking the rest of the screen: read the lesson card and start; click the pawn;
  click a ★ it can reach; "that earned Insight, solve four more"; hire the first student; unlock
  The Rook; "your Elo rises as you learn, at 450 Pete tests you"; open Rivals and challenge Pete;
  after the first title: "you know the loop" with a pointer to the Road. "Skip tutorial" in every
  bubble; "Replay tutorial" in Settings. A save that already has a title starts with it finished.
- **Learning mode**: in the six movement lessons, while that lesson's mastery level is 0 (fewer
  than 5 solves), selecting a piece shows its legal squares for free. Later only the Hint shows them.
- The current tutorial step is derived from the game state (`tutorialProgress`): a step whose goal,
  or a later step's goal, is reached is skipped. A version 1 save with a title, a Promotion or at
  least 25 manual solves loads with the tutorial finished.
- **Road to 1000**: opened from the goal banner and the top bar. The eight stages as a path with
  the player's position, what each stage teaches, and the checklist for the next rival (Elo,
  lessons, chapters), each line saying what to do when it is not met.
- The centre stage has three modes: **Lessons** (the existing training), **Master Class**,
  **Play** (sparring). Locked modes say what unlocks them.

### 12.6 The mission: 100,000 checkmates

The game has two goals that are always on screen. **Your skill:** the Road to 1000 (§12.1).
**Your academy:** deliver **100,000 checkmates**. First by hand, then the academy does it for you.

- `stats.checkmates` is a lifetime counter, never reset (Promotion keeps it). The top bar shows
  `Checkmates 1,234 / 100,000` with a bar towards the next milestone from the first minute.
- **By hand.** The very first thing a new player does (last page of the intro) is one guided
  checkmate: a prepared mate in one where the queen and the target square glow; it counts as
  checkmate number 1. After that: every title won against an exam rival (rivals 1–5)
  +`EXAM_CHECKMATES_PER_INDEX` (5) × the rival's index, so 5, 10, 15, 20, 25 (counted where the
  title is granted: also when the rival concedes through Reputation, and again in every run; the
  title toast and the exam's win screen name the number; selector `examCheckmates(rivalId)`);
  every manual solve in lesson `mate1` +1; every correct drill in
  the `mates` chapter +1 (a completed mate in two +2); a won endgame round +3; a game won against
  a bot by checkmate: rival game +max(25, 5 minutes of the academy's checkmate rate), sparring
  +max(10, 2 minutes). An Analysis Engine solve on the `mate1` lesson +1.
- **Automated.** Students of the lesson `mate1` deliver checkmates: rate per second =
  `students × MATE_RATE × that lesson's milestone and mastery multipliers × Crowns bonus ×
  (1 + 0.05 per Master Class star) × 1.5 per bot beaten at least once`. Title multipliers and
  the other Insight multipliers do not apply (the counter must stay countable). Coaches, Blitz
  and offline progress act on it like on Insight. Until `mate1` is learned by hand the top bar
  says what is missing ("Learn Checkmate in One to let your academy checkmate").
- **Milestones** at 1, 10, 100, 1,000, 10,000 and 100,000: a ceremony and +10 % to student
  production each, permanently (texts say "Student production +10 %"). 100,000 completes the mission.
- **Endings.** Beating the Club Champion and completing the mission are celebrated separately;
  when both are done the player sees the final screen "Chess Legend". The game continues.
- **Tuning.** `MATE_RATE` is chosen so that the scripted player of the pacing test reaches
  100,000 between 4 and 14 hours and not before title 6: `MATE_RATE` = 2e-5 (5.1–5.8 h, after the
  Club Champion). The counter is stored with its fraction and shown floored. The milestone bonus is
  additive (+10 % each, ×1.6 at most) on student production. Achievements `first-checkmate`,
  `checkmates-1000`, `checkmates-100000` (24 in total).
- Selector `missionStatus(state)` → `{ checkmates, target, ratePerSecond, nextMilestone,
  previousMilestone, unlocked, requirement, done }`.

### 12.7 Screens of version 2

Everything keeps the pixel-arcade look of §9 and the game feel of §9a; UI text is English.

- **Mode switch**: a three-part switch above the centre stage: `LESSONS` · `MASTER CLASS` · `PLAY`
  (keys F1 / F2 / F3). A locked mode shows a lock and, when clicked, one line saying what opens it
  (`chapterStatus(...).requirement` of the first chapter; `sparringStatus(...).missing`). An alert
  dot comes from `tabAlerts` (`masterClass`, `play`). The mode is UI state in `Game.tsx`; the three
  stages are `TrainingPanel`, `MasterClass` (`src/components/school`), `PlayScreen`
  (`src/components/play`).
- **Top bar**: next to Elo a mission block: king icon, `Checkmates 1 / 100,000`, a thin bar from
  the last milestone to the next one, and the academy's rate (`+0.4/s`) once it is above zero.
  Clicking it or the Elo block opens the Road. While the Elo cap is active the Elo block says
  `Next: beat <rival>` (its tooltip: `Your Elo stays at <cap> until you beat <rival>`).
- **Road to 1000** (modal, key R, button in the goal banner): left a vertical path of the eight
  stages (rival character, Elo, title, exam or full game, what the stage teaches; done ✓, current
  with the player's marker, later ones dimmed); right the current stage's checklist
  (`rivalRequirements`), each unmet line with its hint, and a button that jumps to the place where
  it is done (lesson → Lessons with that lesson, chapter → Master Class, Elo → Academy). Below the
  path the **mission** panel: checkmates, rate per second, next milestone and its bonus, the ways
  to checkmate by hand (exam rivals, Checkmate in One, Mating Patterns, Winning Endgames, won games) and
  automatically (students of Checkmate in One; stars and beaten bots raise the rate), and the two
  endings with their state: Club Champion, 100,000 checkmates; both → Chess Legend.
- **Rivals tab**: the next rival shows its checklist instead of one message. Game rivals say
  `Full game · you play White/Black · no take-backs` and open `RivalGame` (a full-screen overlay
  like the exam) instead of `MatchModal`.
- **Head Coach line** in the Academy tab once a coach is owned: `Head Coach: saving for The Rook
  student (1.2K of 3.4K · 12 s)` or `Head Coach: hiring The Rook students` (`coachPlan`).
- **Intro** (`IntroOverlay`): full-screen, coach character left, text right, page dots, `Next`,
  `Skip`. Page 4 is the guided first checkmate on a small board: a back-rank mate in one, the
  rook pulsing, the mating square marked; after the move the CHECKMATE stamp and
  `Checkmate 1 of 100,000`. Finishing or skipping dispatches `introSeen`; the mate `introCheckmate`.
- **Tutorial** (`TutorialCoach`): the coach's head with a speech bubble in the lower left of the
  centre stage, a brass highlight ring that pulses around the anchor element
  (`data-tutorial`, names in `src/components/intro/anchors.ts`), `Got it` where the step has no
  action of its own, `Skip tutorial` in every bubble. Never covers the anchor; pointer events
  pass through the ring.
- **Master Class**: chapter list (icon piece, name, three stars, progress `3 / 5`, lock line)
  → chapter view: the lesson card of the chapter (rules, tip, demo position) then drills on the
  board with the same answer feedback as lessons. Line trainer: move list of the line beside the
  board, the idea of the move under it, `learn` (move shown) until the line was played once, then
  `recall`; a round is every line of the chapter played clean in recall, shown as ticks per line;
  a half-finished round is kept only while the chapter stays open. Endgames: the three endgames
  as cards with move counter `7 / 12`; a round is all three won.
- **Play**: bot cards (character, `plays roughly like a 600-rated player`, wins, reward state)
  → colour choice → game: board (player's colour at the bottom), move list in SAN, captured
  pieces, the bot's speech bubble, `Hint (3)`, `Take back`, `Resign`; the bot "thinks" for at
  least 0.6 s. Result screen with the reward and checkmates counted, then the review (up to three
  mistakes with position, words and the better move).
- **Endings**: milestone toasts for the mission; at 100,000 a full ceremony `MISSION COMPLETE`;
  when both endings are reached the `CHESS LEGEND` screen (statistics: time, games won, stars,
  checkmates by hand and by the academy are not separated; show the totals that exist).

## 13. Version 3: the Checkmate Factory

Version 3 replaces the game the player sees. **This section wins over §1–§12 wherever they
disagree.** §9 (art direction) and §11 (desktop shell) stay in force.

### 13.1 Idea

Idle Gambit is now a pure incremental game: **make chess pieces, spend them on checkmates, reach
1,000,000 checkmates.** You start alone at a workbench carving pawns and mating one king at a
time. You end with a hall of boards run by coaches, fed by workshops for all five pieces, and
you play checkmate number 1,000,000 yourself.

The loop: **pieces → checkmates → gold → more pieces.**

- You *make* pieces: by hand at the workbench, then in workshops that you buy with gold.
- You *spend* pieces on boards. Every board holds an enemy king; an attack uses up the pieces of
  the league's recipe and ends in checkmate.
- Every checkmate counts toward the million and pays prize money (gold).
- It gets harder: eight leagues, each with a bigger recipe that needs the next piece, and a boss
  who blocks the way at the end of each league.
- It gets more automated: workshops first, then more boards and more checkmates per attack,
  later coaches who play the boards for you, and last a foreman who buys workshops.

No chess knowledge is needed. The only real chess in the game is optional: the Brilliancy puzzle
(a mate in one for a bonus) and the very last checkmate.

### 13.2 Parked, not deleted

The learning game of version 2 is **parked**: lessons, Master Class, Play against bots, Road to
1000, students and Promotion. Its code stays in the repository untouched and unmounted
(`src/lib/game`, `src/lib/school`, `src/lib/bot`, `src/lib/puzzles`, `src/components/{Game.tsx,
training, panels, school, play, road, intro}` and the v2-only parts of `shell` and `scene`), and
its tests keep running. Version 3 lives in new folders (`src/lib/factory`,
`src/components/factory`) and may import from the parked code (the board, the mate-in-one
generator, art, FX, UI kit, sfx, format helpers) but never changes its behaviour. A later version
may bring the school back as an optional Chess Club that gives bonuses. `docs/PARKED.md` lists
what is parked and how to mount it again.

### 13.3 Economy (`src/lib/factory`, pure and deterministic like `src/lib/game`)

**Pieces.** `pawn, knight, bishop, rook, queen` with the real values 1, 3, 3, 5, 9. The pawn is
available from the start; knight, bishop, rook and queen unlock in this order by beating bosses.
The stock of each piece is a number (fractions allowed internally, shown rounded down).

**Workbench (by hand).** The player picks an unlocked piece and clicks. Each click adds
`clickPower` strokes; a piece is finished after as many strokes as its value (pawn 1, knight 3,
bishop 3, rook 5, queen 9). `clickPower` starts at 1 and grows with upgrades. Holding the button
or the Space key repeats at 8 clicks per second at most (changed in 3.1, see §14.7: holding
repeats only with the Touch-Move node, 2–5 carves per second).

**Workshops.** One kind per piece: Pawn Carver, Knight Stable, Bishop Chapel, Rook Masonry,
Queen's Court. A workshop makes its piece on its own. Rate of piece p =
`count_p × baseRate_p × toolMultiplier_p × globalMultiplier`. The next workshop costs
`baseCost_p × 1.15^count_p` gold. Buttons buy 1, 10 or the maximum.

**Leagues, recipes and bosses.** The league is the number of bosses beaten (0–7; 8 after the
end). A checkmate in league L costs that league's recipe:

| L | League | Checkmates | Recipe per checkmate | Boss at the gate | Beating the boss unlocks |
| --- | --- | --- | --- | --- | --- |
| 0 | Park Bench | 0 – 10 | 2 pawns | Pete the Pawn-Pusher | Knight, board 2 |
| 1 | Chess Café | 10 – 100 | 3 pawns, 1 knight | Sir Knightley | Bishop, board 3, incidents |
| 2 | Local Club | 100 – 1,000 | 4 pawns, 1 knight, 1 bishop | Bianca Bishop | Rook, board 4, **coaches** |
| 3 | City League | 1,000 – 5,000 | 5 pawns, 1 knight, 1 bishop, 1 rook | Rookmaster Rosa | **Queen**, board 5 |
| 4 | National Open | 5,000 – 25,000 | 6 pawns, 2 knights, 1 bishop, 1 rook, 1 queen | Queenie Gambit | Board 6, **foreman** |
| 5 | Grand Prix | 25,000 – 100,000 | 7 pawns, 2 knights, 2 bishops, 1 rook, 1 queen | The Castellan | Board 7 |
| 6 | Candidates | 100,000 – 400,000 | 8 pawns, 2 knights, 2 bishops, 2 rooks, 1 queen (a full army) | Professor Zugzwang | Board 8 |
| 7 | World Championship | 400,000 – 1,000,000 | two full armies | The Champion | The end |

Prize money per checkmate starts at 1 gold in league 0 and is multiplied by 4 per league (1, 4,
16, 64, 256, 1,024, 4,096, 16,384; the Hall of Fame pays like league 7; changed in 3.1, see §14.7:
4, 8, 16, 64, 256, 1,024, 16,384, 131,072).

**Boards.** The player owns 1 to 8 boards (bought with gold; the league caps how many). One
attack on a board: the recipe × `tables` is taken from the stock at the start, the attack runs
for `attackMs` (starts at 4 s, upgrades bring it down to 0.5 s at best; changed in 3.1, see §14.7:
the floor is 0.25 s), then `tables`
checkmates are scored and paid. `tables` ("checkmates per attack": 1, 2, 3, 5, 8, 12, 20, 30,
50, …) is an upgrade line: *first one checkmate at a time, then two, and so on.* A board without
a coach is started by hand (click, or key 1–8); clicking a busy board queues one more attack (the
queue holds 2 at first, upgrades raise it; queued attacks take their pieces when they start). A
board with a coach starts by itself whenever it is idle and the pieces are there.

**The gate.** The checkmate counter never passes the end of the current league. When it reaches
the gate, the boards stop (nothing is taken, nothing is scored), the workshops keep producing,
and the boss can be challenged. The stock that piles up at the gate is what the boss fight eats.

**Boss fight.** Started by the player at the gate. The boss has `hits` (5 for Pete up to 20 for
the Champion) and a fuse (45–75 s). Each strike is launched by hand (button or Space), costs the
boss recipe (the league recipe × a boss factor, fixed per boss). Measured with the scripted players at
the moment they reach the gate: Pete's five strikes (50 pawns each, 250 pawns; changed in 3.1, see
§14.7: 100 pawns each, 500 pawns) cost about 75 s of an active player's carving and workshops and about 2.5 min for a lazy one; every later boss's
strikes together cost about 115–155 s of the production at the gate (Sir Knightley and Bianca the
most, about 2.5 min). A strike lands after 1.2 s. Two to four times per fight the boss gives
**CHECK!**: the player has 2.5 s to block (button or key B); a missed check costs 5 s of the fuse
and heals the boss by one hit. The CHECK!s are spread over the fuse, but a boss never goes down
without giving all of them: once the hits left (before the Champion's final move) are no more
than the CHECK!s still to come, the next one comes 0.4 s after a hit lands. All hits landed in time: the boss is beaten, the league rises, the
unlocks apply, the counter moves on. Fuse burnt down: the fight is lost, the spent pieces are
gone, the boss can be challenged again after 20 s. A fight can also be left early (counts as
lost). The pre-fight card shows how many strikes the stock pays for (`14 / 20 strikes in stock`)
so the player can judge when to go in. Coaches never fight bosses.

**The last checkmate.** The Champion's last hit is not a button: the fuse stops and the player
plays a real mate in one on a full board (from `src/lib/puzzles`, lesson `mateInOne`). A wrong
move heals the Champion by two hits and the fight goes on. The right move is checkmate number
1,000,000 and ends the game (§13.5). After the end the game continues without gates ("Hall of
Fame", recipe of league 7).

**Coaches (from league 3 on).** One coach per board, hired with gold, price rising per coach. A
coached board attacks by itself. Coach training (upgrade levels) makes coached boards faster.
A coach can be benched with a switch (to pile up stock before a boss).

**Foreman (from league 5 on).** A toggle. When on, he spends gold on workshops by himself: always
the workshop of the piece that currently limits the checkmate rate, as long as it costs at most a
fixed share of the gold on hand.

**Upgrades** (gold, side panel): Sharper Chisel (click power), tools per piece (×2 production of
one workshop kind, offered at 10/25/50/100/150/200 workshops of that kind), Faster Clocks (attack
time), Tables (checkmates per attack), Longer Queue, Prize Money (×1.5 per level), Coach Training,
Night Shift (offline rate). Each upgrade names its league requirement; the list shows what is
affordable first.

**Incidents** (from league 2 on, only while the game is open and no boss fight runs; one at a
time; one every 90–180 s, seeded):

- *Golden Knight*: hops across the hall; click it for Blitz (all production and board speed ×5
  for 30 s).
- *Brilliancy*: a board shows `!!` for 20 s. Clicking it opens a real mate in one with a 30 s
  fuse. Solved: an instant burst of checkmates (the larger of 5 × tables and 30 s of the current
  checkmate rate; never past the gate) with their prize money. Wrong or ignored: nothing happens.
- *Zugzwang*: the next boss freezes one kind of workshop for 45 s ("Your knights are going
  nowhere."). Five clicks on the frozen workshop break it free at once.

**Offline.** On load the time away (at most 8 h) is replayed in coarse steps at 50 % (Night Shift
raises it): workshops and coached boards only, no incidents, stopping at the gate. Blitz caught
before closing counts for its time left. A modal says what happened, and while nothing (or only
the workshops) runs on its own it says so in one line ("No coaches yet: the workshops kept
producing, the boards waited for you."). A boss fight that was open when the game closed is
called off: no verdict, no cooldown, the pieces of its strikes go back into the stock, and a
toast (and the offline modal) says so.

**Saves.** `version: 3`, own sanitizer. A save of version 1 or 2 is not migrated: it is kept as a
backup copy (the desktop bridge already has a backup call; in the browser under a second
localStorage key) and a new game starts. Same single save slot and bridge as before.

**Achievements.** About 20 (changed in 3.1: 35, see §14.4), own list
(`src/lib/factory/achievements.ts`), mirrored in `desktop/lib/steam-achievements.cjs` and
`steam/achievements.md` with a test that the ids agree.

**Pacing (tuned by simulation, `src/lib/factory/simulate.ts`, a scripted active player).**
Targets: first checkmate within 20 s; Pete beaten after 2–4 min; coaches after 30–45 min; every
league 15–45 min; no stretch longer than 5 min in which nothing useful can be bought; the million
after 3.5–5 h (changed in 3.1: the targets and measurements of §14.7 replace these). The
constants in this section's table (recipes, gates, unlock order) are fixed; rates, costs, prize
money, boss factors and upgrade prices are tuned to hit the targets and the measured times are
written back into this section.

*Tuned numbers* (`src/lib/factory/constants.ts`; prices are set in "checkmates' worth" at a
league's prize money, the gold figures below are the result):

| Piece | Base rate /s | First workshop | Unlocked in |
| --- | --- | --- | --- |
| Pawn | 0.25 (3.1: 0.15) | 5 gold (3.1: 6) | L0 |
| Knight | 0.15 (3.1: 0.08) | 120 gold (3.1: 48) | L1 |
| Bishop | 0.15 (3.1: 0.08) | 4,800 gold (3.1: 6,400) | L2 |
| Rook | 0.12 (3.1: 0.06) | 40,960 gold | L3 |
| Queen | 0.10 (3.1: 0.05) | 102,400 gold | L4 |

The base rates and the first prices changed in 3.1 (see §14.7): the Opening Tree adds production
of its own.

- `globalMultiplier` = league fame × Blitz. Fame per league 0–7: 1, 1, 1, 1, 1.3, 1.3, 2.2, 4.4
  (the Hall of Fame keeps 4.4; changed in 3.1, see §14.7: 1, 1, 1, 1, 1.1, 1.1, 1.15, 1.5);
  Blitz ×5. Tools ×2 per level; a tool costs 3 × the price of the workshop that triggers it
  (3.1: 1 ×; offered at 10/25/50/100/150/200 workshops).
- Boards 2–8: 60; 3,200; 9,600; 153,600; 2.04 M; 20.4 M; 245 M gold (3.1: 80; 3,200; 9,600;
  153,600; 2.05 M; 81.9 M; 1.97 B). The league allows league + 1 boards.
- Coaches: 44,800 gold for the first, ×2 for each next one.
- Bosses (hits / fuse / factor / CHECK!s per fight): Pete 5 / 45 s / 25 / 2; Sir Knightley
  7 / 50 s / 17 / 2–3; Bianca 9 / 55 s / 18 / 2–3; Rosa 11 / 60 s / 30 / 3; Queenie
  13 / 60 s / 140 / 3–4; Castellan 15 / 65 s / 430 / 3–4; Zugzwang 17 / 70 s / 670 / 3–4;
  the Champion 20 / 75 s / 1,500 / 4 (changed in 3.1, see §14.7: the factors are 25, 28, 28, 30,
  70, 330, 450, 700).
- Upgrade lines below: changed in 3.1, they are nodes of the Opening Tree now (levels, prices and
  leagues in §14.7).
- Attack time 4 s, 3.2, 2.5, 2, 1.6, 1.25, 1, 0.8, 0.65, 0.5 s (Faster Clocks, 9 levels from L3:
  512 gold to 24.5 M). Tables 1, 2, 3, 5, 8, 12, 20, 30, 50, 80, 120, 200 (11 levels from L3:
  3,840 gold to 131 M). Queue 2, 3, 4, 5, 6, 8 (5 levels from L1: 40 gold to 409,600).
- Click power 1, 2, 3, 5, 8, 12, 20 (Sharper Chisel, 6 levels from L2: 640 gold to 16.3 M).
  Prize Money ×1.5 per level (15 levels from L1: 100 gold to 81.9 M). Coach Training: coached
  attacks take ×0.8, 0.64, 0.5, 0.4 of the time (4 levels from L3: 9,600 gold to 3.27 M). Night
  Shift: offline 50 % up to 100 % in steps of 10 (5 levels from L2: 800 gold to 3.27 M).
- Foreman: buys the limiting workshop while it costs at most 25 % of the gold on hand, up to 10
  per second. Incidents every 90–180 s (and not before 30 s after a fight), weights Golden Knight
  4, Brilliancy 4, Zugzwang 2.

*Measured for version 3.0* (changed in 3.1, see §14.7 for the current numbers;
`npx vitest run src/lib/factory/simulate.test.ts`; the scripted players share their
clicks between the bench and the boards, buy the best payback, save up for a coach when it costs
at most 5 min of income, and fight once the stock pays for the fight with a margin):

| Event | Active (3 clicks/s) | Lazy (1.5 clicks/s, no Brilliancies) | Idle-heavy (looks in every 5 min once coached) |
| --- | --- | --- | --- |
| First checkmate | 5 s | 6 s | 5 s |
| Pete | 2 min 22 s | 4 min 17 s | 2 min 22 s |
| Sir Knightley | 8 min 22 s | 12 min 27 s | 8 min 22 s |
| Bianca (coaches unlock) | 25 min 05 s | 37 min 09 s | 32 min 23 s |
| First coach hired | 30 min 49 s | 48 min 59 s | 39 min 20 s |
| Rosa | 1 h 03 min | 1 h 35 min | 1 h 26 min |
| All boards coached | 1 h 33 min | 2 h 14 min | 2 h 11 min |
| Queenie (foreman) | 1 h 41 min | 2 h 23 min | 2 h 26 min |
| The Castellan | 2 h 09 min | 2 h 55 min | 3 h 10 min |
| Professor Zugzwang | 2 h 51 min | 3 h 36 min | 4 h 09 min |
| The Champion: the million | 3 h 35 min | 4 h 13 min | 5 h 02 min |
| Longest stretch with nothing to buy | 3 min 51 s | 6 min 38 s | 10 min (looks in every 5 min) |
| Boss fights lost | 0 | 0 | 0 |

League lengths for the active player, L1 to L7: 5 min 59 s, 16 min 42 s, 38 min 43 s,
37 min 55 s, 27 min 22 s, 42 min 21 s, 44 min 13 s. The Chess Café is shorter than 15 min on
purpose (a short second league after Pete); coaches count from the first hire (they unlock with
Bianca at 25 min).

### 13.4 Screens (1280×720 stage, the pixel arcade look of §9)

**Top bar.** Logo · gold (with +/s) · the checkmate counter, the biggest number on screen:
`12,345 / 1,000,000` with a progress bar and the checkmate rate · league name and "Boss in 655"
· sound, settings.

**Left column, the workshop (about 380 px).** On top the workbench: a large pixel piece on a
bench, the click target, with a stroke bar (`2 / 3`) and a row of small piece buttons to choose
what to carve. Each click throws wood chips and a `+1` floats up when a piece is finished. Below
it one row per piece: sprite, stock, rate per second, number of workshops, buy buttons. Locked
rows say who must be beaten ("Beat Sir Knightley"). A frozen row (Zugzwang) is iced over and
shakes when clicked.

**Centre, the hall (about 540 px).** A banner on top with the next goal in one line and, at the
gate, the pulsing button `CHALLENGE PETE`. Below it the boards in a grid: 1 board large, 2 side
by side, 3–4 in a 2×2 grid, 5–8 in a 4×2 grid. A board card shows a small pixel board with the
enemy king (the face of the league's boss as his crest) and the attacking pieces walking in, the
recipe as piece icons with a red mark on what is missing, the attack bar, the `×tables` badge,
the queue dots, and either the `Attack` button or the coach at the board with his bench switch.
A finished attack topples the king, stamps CHECKMATE!, and coins fly to the gold counter. At the
gate the boards are dimmed with a chain across them.

**Right column (about 320 px).** Tabs: Upgrades · Coaches (locked until league 3, shows who
unlocks it) · Records (statistics, achievements, the league ladder with the bosses and what each
unlocks).

**Boss panel (in the hall).** Pinned to the bottom of the hall under the boards: the next boss
(about 96 px) with his league, the league's progress bar (`655 / 1,000 checkmates`), what beating
him unlocks ("Beat Bianca to unlock: Rook · Board 4 · Coaches") and, from 80 % of the league on,
his taunts in a speech bubble. At the gate the same panel becomes the challenge card: the pulsing
`CHALLENGE <BOSS>` button (a rematch countdown after a loss), the strikes in stock (`3 / 5`,
green when enough, red when short), hits and fuse, and while the stock is short the hint "Keep
producing: the boards are closed, your pieces pile up for the fight." With 5–8 boards it shrinks
to a 56 px strip; in the Hall of Fame it shows the beaten Champion. It is also the first-minutes
coach's last anchor ("Ten checkmates and Pete wants a word").

**Boss arena.** A full-stage overlay in three columns under the burning fuse (seconds left on the
right of it). Left: the boss at 2× on a plinth with his name plate and speech bubbles (taunts at
the start, on a check, when hit, when losing) and moods (grin, flinch with a red flash, sweat at
1–2 hits left, bow when beaten). Middle: the hit pips (`5 hits to go`), his king on a 360 px board
(the hit flashes the king's square with a `HIT!` stamp), and one action spot where the big
`STRIKE` (Space) and `BLOCK` (B, with its countdown bar) swap; under it one line says why STRIKE
is greyed out ("Block the check first!", "Strike in the air…", "Not enough pieces for a strike.").
Right: the army (stock and cost per strike per piece, strikes in stock) and the **fight log**, the
last three events ("Strike landed", "Check parried", "Check missed: −5 s"), and "Leave the fight"
(asks once: it counts as lost). A one-second **versus card** ("YOU vs PETE THE PAWN-PUSHER",
hits and fuse) opens every fight; a click or any key skips it. CHECK! flashes the screen edge red,
shakes the board and shows `BLOCK`; a missed check quakes the arena, the burnt-off stretch of the
fuse blinks with `−5 s` and a pip refills; in the last 10 s the edge glows red and the fuse
pulses. Win: the king topples, "Beaten!", then the LEAGUE UP ceremony with the new league's name
and the unlocks. Loss: the boss laughs, "Fight lost" with "Come back with a bigger army." and
`Back to the hall`. The Champion's final move replaces the king's board with the real board and
"The fuse has stopped. Take your time." on the right.

**Pause.** The title screen, the pause menu (`Esc`, also during a boss fight), settings, credits
and the offline report stop the game clock: nothing is produced, no attack runs on, the boss fuse
and a CHECK! hold still, and the arena shows "Paused". Keys never act through a dialog. Every
greyed-out button says why in its tooltip (not enough gold, missing pieces, the gate, a full
queue, a locked league).

**Brilliancy puzzle.** A modal with the real board (the parked `Board` component), "White to
move: mate in one", a fuse, the reward shown before solving.

**First minutes.** No intro pages. The title screen starts the game directly; a coach bubble
(the knight mascot) gives one line at a time and rings the thing to click: carve a pawn → carve
one more → attack the king → checkmate, prize money → buy a Pawn Carver → ten checkmates bring
Pete. Then it is gone. It can be skipped and replayed from the settings.

**Boss taunts in the hall.** From 80 % of a league on, the boss comments in a bubble on the
banner once in a while.

### 13.5 The end

Checkmate 1,000,000 → the ONE MILLION ceremony (full screen, confetti, the toppled Champion) →
the victory card with time played, clicks, pieces made, boss fights lost, Brilliancies solved →
"Keep playing" (Hall of Fame, no gates, counter runs on).

Milestone ceremonies at 100, 1,000, 10,000 and 100,000 checkmates (short, like the title
ceremonies of §9).

## 14. Version 3.1: the Opening Tree

### 14.1 Why

Version 3 has the right skeleton (pieces → checkmates → leagues → bosses → one million) but too
little to buy and too few moments that make a player grin. The popular short incrementals of
2024–2026 (scratch-card, node-busting, digging and cleaning games) share a pattern, and 3.1 adopts
it without copying any of them:

1. **One hand action that feels good on its own**, and upgrades that visibly change it (bigger,
   stronger, luckier).
2. **One big visible upgrade tree**: something new to buy every minute, new branches coming into
   view, dozens of nodes, most with several levels.
3. **Luck**: crits and rare jackpots that interrupt the routine with a big stamp and a shower of
   coins.
4. **Automation that takes over the hand work bit by bit**, while playing by hand stays rewarded.
5. **A permanent layer** that survives a restart and makes every new run faster.
6. **Short and finite** (3–5 hours), with a clear end and a reason for a second run.
7. **Personality**: a simple purpose anyone understands, jokes in the text, a world that changes
   as you climb.

Everything of §13 stays valid unless this section says otherwise.

### 14.2 The story in three lines (the "sense")

You carve chess pieces on a park bench. Pete the Pawn-Pusher laughs at your wooden toys. So you
carve an army, climb eight leagues and deliver one million checkmates to take the Champion's
crown. The game says this in a three-panel intro at the start of a new game (skippable, replayable
from the settings), and after every boss the newspaper **The Daily Gambit** reports your rise
(§14.6). Every league has its own place (§14.6), so the hall looks different each time.

### 14.3 The Opening Tree (`src/lib/factory/tree.ts`)

The upgrade list of §13 becomes one tree. The king sits in the middle (the root, owned from the
start); six branches grow out of him, one per chess piece. Node names are chess terms, every node
has one line of flavour text with a joke.

| Branch | Theme | What its nodes do |
| --- | --- | --- |
| Pawn (green) | the hand | Sharper Chisel (strokes per click), Steady Hands (hold the mouse to carve), Perfect Cut (chance that a hand-carved piece comes out as several), its power, the Apprentice (carves the selected piece on his own, strokes per second), his speed |
| Knight (gold) | tricks and luck | Fork (chance of a **Brilliant** checkmate), its power, the **Immortal** jackpot, Golden Knight (comes more often, Blitz lasts longer, Blitz is stronger), Brilliancy reward and puzzle time, Zugzwang thaws faster |
| Bishop (purple) | gold | Prize Money, Sponsors (a share of the prize rate as steady income), cheaper workshops, cheaper boards, cheaper coaches, Tempo pays more |
| Rook (blue) | the boards | Faster Clocks, More Tables (several checkmates per attack), Longer Queue, **Tempo** (unlock, cap, how slowly it cools) |
| Queen (red) | workshops and staff | per piece: Carving Tools (output ×2 per level, as before) and Overtime (chance of a double batch); Coach Training, Night Shift, longer offline cap, the Foreman's budget |
| King (white) | the fight | cheaper strikes, a longer fuse, a longer block window, a missed check burns less fuse, shorter rematch cooldown, Castling (the first CHECK! of a fight is blocked for you) |

Rules:

- A node has 1–10 levels. Costs are gold and grow per level. A node is **revealed** when one of
  its parents has at least one level; unrevealed nodes are not shown at all. A revealed node can
  carry a **league lock** ("Beat Bianca Bishop"): visible, not buyable.
- **Mastery nodes** (gold rim, 2–3 at the tip of every branch plus a crown cluster next to the
  king) cost **Trophies** and are permanent: they survive a new season (§14.5).
- Size: **90–110 nodes, at least 350 levels in total**. The first ring (6–8 nodes) is buyable in
  the Park Bench league within the first two minutes; "More Tables" has its first level in league
  1 (after Pete), so "two checkmates at a time" comes early.
- The twelve upgrade ids of §13 stay (same id, same meaning, levels may grow) and are nodes of the
  tree, so a 3.0.0 save keeps what it bought. Every node has: `id`, `branch`, `name`, `flavour`,
  `icon` (a key of §14.6), `x`/`y` on an integer grid (root at 0,0; the branch directions are
  60° apart; no two nodes on the same cell, edges only between neighbours), `parents`, `levels`,
  cost curve, `league` lock, `mastery` flag, and an `effect` (one of a closed list of effect kinds
  with a per-level value).
- Selectors give the UI everything: the tree view (nodes with state `hidden | locked | available
  | affordable | owned | maxed`, level, cost, effect now → next as text, lock reason, and for a
  league lock the league and the boss: `lockLeague`, `lockBoss`), the edges, the "up next" list
  (the cheapest buyable levels, at most 7), the "coming up next" list (`lockedNext`: the next
  levels that wait for a boss or a workshop count, nearest first, at most 4), and how many levels
  are affordable (for the badge). Effect lines keep a unit with its number and "now → next" on
  one line (no-break spaces); below one second they show two decimals ("0.65 s → 0.5 s"). Actions: `buyNode {id, amount: 1 | "max"}` (replaces `buyUpgrade`, which stays
  as an alias for old tests).

### 14.4 New mechanics

- **Brilliant checkmate.** When an attack ends, a roll (seeded RNG) can make it Brilliant: its
  checkmates and gold × the Brilliant power (2 at first, nodes raise it). One Brilliant in a few
  (a fixed share, nodes raise it) is an **Immortal**: × 25. Chance 0 until the first Fork level.
  The gate still caps the counter. Offline and coached boards use the expected value.
- **Perfect Cut.** A piece finished by hand can come out as 2 (later more) pieces.
- **The Apprentice.** Adds strokes per second to the workbench for the selected piece (it obeys
  Zugzwang and the piece locks like the hand does). It makes the bench choice matter all game:
  point it at the piece you are short of.
- **Tempo.** A meter from 0 to 100 %, unlocked by a Rook node. Every hand action (a carve click
  that lands, an attack started by hand, a boss strike or block, a caught Golden Knight, a solved
  Brilliancy) adds to it; after 3 s without one it cools down. Gold from checkmates is multiplied
  by 1 … Tempo cap (1.5 at first, nodes raise it to 3) in proportion to the meter. At 100 % the
  bench and the boards are "on fire" (visual) and Brilliant chance gets a small bonus. Tempo does
  not exist offline.
- **Sponsors.** Steady gold per second: a share of the current league's prize times the boards
  you own (not times checkmates), so gold keeps trickling at the gate.
- **Trophies.** One per achievement (the 25 of §13 plus 10 new ones for the tree, Tempo,
  Brilliant/Immortal and seasons: 35), paid at once for achievements a loaded save already has,
  plus 5 for every finished season. Spent on Mastery nodes. `trophyView` gives the balance, the
  Trophies earned and the Trophies spent (the Trophy prices of the owned Mastery levels).
- **Tips.** Six one-time explanations (`hints.ts`, `state.hints`, kept across seasons): the
  Opening Tree hint of the coach (once per game, retired by opening the tree or buying a gold
  level) and a `tip` toast the first time each of these comes up: Trophies (after the tutorial),
  Tempo, a Brilliant checkmate, the Apprentice, hold-to-carve. A 3.0.0 save marks the ones its
  progress already passed.

### 14.5 Seasons (the permanent layer)

After checkmate 1,000,000 the Hall of Fame offers **"Start season 2"** (confirm dialog that lists
what stays). A new season resets gold, stock, workshops, boards, coaches, the counter, the league
and all gold nodes. It keeps Trophies, Mastery nodes, achievements, statistics, settings and the
season records. Every season after the first runs faster: all workshop output and all prize money
× (1 + 0.5 × seasons finished). The Records tab lists each season's time to the million and marks
the best. Bosses and recipes are the same every season.

### 14.6 Screens and art

**Tree screen.** A full-stage overlay opened with `T` or the "Opening Tree" button; the game keeps
running under it (it is not a pause); it cannot be opened during a boss fight, a ceremony or a
puzzle. At zoom 0.6 only affordable and selected nodes show their price (the others keep the
level pips), so labels do not overlap. Top strip: gold (with +/s), Trophies, the checkmate counter small, close (`Esc` or `T`).
The tree fills the rest on a dark board-pattern ground. Nodes are 56 px medallions (72 px for
Mastery) in the branch colour with the node's icon; edges are 4 px pixel lines that light up in
the branch colour once the child is owned. States: locked (grey, padlock, boss crest), available
(dim, cost under it), affordable (bright, gold rim pulsing, cost in gold), owned (branch colour,
level pips `3/6` under it), maxed (filled, star). Hover or keyboard focus opens the **node card**
(right side, 300 px): name, branch, flavour in italics, level, "now → next" effect text, cost,
the lock reason, and `Buy` (`Enter`) / `Buy max` (`Shift+Enter`, shift-click). A buy pops the
medallion, sends a spark along the edge to newly revealed children (they fade in) and plays the
buy sound. Drag pans, the wheel zooms in three steps (0.6 / 0.8 / 1), arrow keys move the focus to
the nearest node in that direction and keep it in view, `Home` centres the king. Pan and zoom are
remembered while the game is open. Opening the tree the first time centres the king at zoom 1.

**Right column.** The Upgrades tab becomes **Tree**: the big button `Opening Tree [T]` with the
number of affordable levels as a badge, Trophies (once the first was earned) with the line
"Trophies buy Mastery nodes: they stay forever.", and under it "Up next": at most seven rows
(icon, name, level, effect now → next, price button) that buy without opening the tree. When no
level can be bought with gold, "Nothing to buy right now. Coming up next:" lists at most four
greyed rows of `lockedNext` (name, level, lock reason with a padlock, price), without buttons.

**Top bar.** After Tempo is unlocked, a flame meter sits under the checkmate counter (fills left
to right, flickers at 100 %, shows `×1.8 gold`). A Trophy chip next to the gold, shown from the
first Trophy ever earned (a fresh game does not show it).

**Feedback.** Brilliant: the board flashes, a `BRILLIANT!!` stamp in gold, a coin fountain twice
the usual size, a short shake of the card. Immortal: the whole stage shakes once, a rainbow
`IMMORTAL!!!` stamp over the hall for 1.5 s, a fanfare. Perfect Cut: a bright spark at the bench
and `+2` in gold. All of it respects the reduced-motion setting (no shake, no flash).

**The Daily Gambit.** The LEAGUE UP ceremony gains a newspaper front page: masthead, a headline
for the league ("PARK BENCH CARVER TOPPLES PETE"), a one-line quote of the beaten boss, the photo
frame with the boss's portrait, then the unlocks as before. The page spins in (0.9 s) and stays
3 s, or until a click or a key. The million gets a special edition.

**League backdrops.** Behind the boards the hall shows the current league's place as a subdued
pixel backdrop (low contrast, never fighting the boards): park trees and a bench; café shelves
and cups; club room with trophy shelves; city skyline through windows; flags; spotlights; heavy
curtains; a stage with cameras. The Hall of Fame gets gold drapes. With four or eight boards the
cards cover most of it, so a 44 px band of the same scene, brighter and cropped to its most
telling part, sits under the goal banner (`LeagueStrip`), and the board cards are slightly
translucent: the place reads at 1, 2, 4 and 8 boards in every league.

**Intro.** Three panels (pixel scenes with one sentence each, §14.2), `Next` / `Skip`.

**Coach and hints.** The coach's bubble and the tree hint hide while a ceremony, a boss fight, a
puzzle, the intro or the tree is open. At the gate the banner says "Stock up for Pete the
Pawn-Pusher: 2 / 5 strikes ready" while strikes are missing, and CHALLENGE pulses only when the
stock is enough (its title says how many strikes are missing). The bench shows the Apprentice at
the workbench and his rate ("Apprentice +1.5/s") in the text column, clear of the on-fire flames.

**Icon keys for nodes** (art provides one 16×16 pixel icon each; the tree data uses only these):
`king, pawn, knight, bishop, rook, queen, chisel, hand, spark, apprentice, fork, star, immortal,
horseshoe, clover, puzzle, thaw, coin, coinStack, sponsor, discount, flame, clock, tables, queue,
tools, overtime, coach, moon, hourglass, hardHat, swords, fuse, shield, heart, castle, trophy,
crown`.

### 14.7 Targets (measured with `simulate.ts`, written back into this section)

- First season, active player: one million after 2 h 45 min – 3 h 45 min; the last league takes
  at most 50 minutes.
- Leagues 0 and 1 (active player): at least 4 purchases a minute in each (workshops and tree
  levels together), at least 4 tree levels bought before Pete and at least 10 before Sir
  Knightley, Pete after 2–3 minutes, never more than 90 seconds without a purchase.
- From league 2 to the million (active player): never more than 3 minutes without an actual
  purchase (not only "something affordable").
- Second season with a sensible Mastery pick: at most 70 % of the first season's time.
- Saves stay `version: 3`; a 3.0.0 save loads with the new fields at their defaults.

*Tuned for 3.1* (`src/lib/factory/constants.ts`, `src/lib/factory/tree.ts`):

- Prize money per checkmate, league 0–7: 4, 8, 16, 64, 256, 1,024, 16,384, 131,072 gold (the Hall
  of Fame pays like league 7). Fame per league 0–7: 1, 1, 1, 1, 1.1, 1.1, 1.15, 1.5.
- Workshop base rates per second: pawn 0.15, knight 0.08, bishop 0.08, rook 0.06, queen 0.05.
  First workshops (checkmates' worth at the prize of their league → gold): pawn 1.5 → 6, knight
  6 → 48, bishop 400 → 6,400, rook 640 → 40,960, queen 400 → 102,400; growth ×1.15. A tool costs
  1 × the price of the workshop that triggers it (3.0: 3 ×). Boards 2–8: 80; 3,200; 9,600;
  153,600; 2.05 M; 81.9 M; 1.97 B. Coaches 44,800 gold, ×2 for each next one.
- Boss factors (hits, fuses and CHECK!s as in §13.3): Pete 25 (five strikes of 50 pawns), Sir
  Knightley 28, Bianca 28, Rosa 30, Queenie 70, the Castellan 330, Professor Zugzwang 450, the
  Champion 700. Attack time floor 0.25 s. Discounts (workshops, boards, coaches, strikes) never
  pass 60 %.
- Gold levels cost `mates × base prize of their league × scale`, scale per league 1, 1, 5, 8, 10,
  25, 75, 180; the league is also the level's lock. The levels of leagues 5–7 are spread evenly
  over each league (income nodes from 880, 1,870 and 3,150 checkmates' worth up to ×6, ×8 and ×10
  of that, the others from 150, 300 and 500), so the last two leagues always have a next level in
  reach. Mastery levels cost 2–16 Trophies.
- Luck: Fork 2–6 % (Double Check, Swindle, Morphy add up to 8 % more; +2 % on fire, Zeitnot +3 %),
  Brilliant ×2 (Sacrifice, Windmill: up to ×4.25), Immortal ×25 for 5 % of the Brilliants
  (Immortal Game +5 %, Evergreen +6 %). Tempo gains: carve 2 %, attack 4 %, strike 10 %, block
  15 %, Golden Knight 30 %, Brilliancy 50 %; cools 10 %/s after 3 s; gold ×1.5 at 100 %, up to ×3
  with Initiative and Fianchetto. Perfect Cut up to 15 % + 8 % (2 pieces, Tripled Pawns up to 5).

| Branch | Nodes (gold + Mastery) | Levels (gold) | Gold prices | Mastery, all levels | First ring (Park Bench) |
| --- | --- | --- | --- | --- | --- |
| Pawn | 16 (13 + 3) | 62 (53) | 4 gold – 59.0 B | 53 Trophies | Sharper Chisel 4, Touch-Move 6 |
| Knight | 16 (13 + 3) | 55 (46) | 4 gold – 184 B | 53 Trophies | Fork 4 |
| Bishop | 16 (13 + 3) | 72 (63) | 4 gold – 708 B | 49 Trophies | Prize Money 4, Sponsors 6 |
| Rook | 15 (12 + 3) | 55 (47) | 4 gold – 111 B | 41 Trophies | Faster Clocks 4 |
| Queen | 17 (14 + 3) | 83 (73) | 6 gold – 661 B (tools: the workshop's price) | 61 Trophies | Overtime: Pawns 6 |
| King | 14 (11 + 3) | 39 (32) | 4 gold – 75.5 B | 40 Trophies | Gambit 4 |
| Crown | 3 Mastery | 14 | – | 103 Trophies | (Trophies) |

98 nodes with the king, 380 levels (3.1 first cut: 362; the new levels went to X-Ray, Pin, Skewer,
Colour Complex, Bishop Pair and Overtime: Knights, Bishops, Rooks and Queens). Cost
curves of the main lines (gold, league lock): Sharper Chisel 4 (L0), 96, 3,200, 51,200, 512,000,
5.63 M, 1.04 B, 26.0 B (L7) for +1 … +25 strokes; Faster Clocks 4 (L0) … 21.0 B (L7) for 4 s →
0.5 s; More Tables 120 (L1), 3,200 … 96.7 B (L7) for 2 … 200 checkmates per attack; Prize Money 4
(L0), 200, 4,800 … 377 B (L7), ×1.4 per level; Fork 4 (L0) … 512,000 (L4); Tempo 160 (L1);
Sponsors 6 (L0) … 35.8 M (L5); Gambit 4 (L0) … 768,000 (L4).

*Measured* (`FACTORY_TIMELINE=1 npx vitest run src/lib/factory/simulate.test.ts --silent=false`).
The scripted players buy by payback over an income model (checkmate rate × prize × luck × Tempo +
Sponsors), buy nodes the model does not see (fight, incidents, offline, discounts) once they cost
at most 10 % of the gold, spend Trophies on Mastery as soon as they can (order: Divine Right,
Coronation, Royal Treasury, then branch tips), and the active one keeps carving to hold Tempo at
100 %.

| Event | Active (3 clicks/s, Tempo) | Lazy (1.5 clicks/s, no Tempo, no Brilliancies) | Idle-heavy (looks in every 5 min once coached) |
| --- | --- | --- | --- |
| First checkmate | 5 s | 6 s | 5 s |
| Pete | 2 min 20 s | 3 min 51 s | 2 min 20 s |
| Sir Knightley | 5 min 11 s | 8 min 00 s | 5 min 25 s |
| Bianca (coaches unlock) | 14 min 19 s | 22 min 55 s | 16 min 00 s |
| First coach hired | 16 min 11 s | 26 min 55 s | 18 min 36 s |
| Rosa | 35 min 08 s | 56 min 51 s | 49 min 42 s |
| All boards coached | 27 min 18 s | 49 min 32 s | 34 min 26 s |
| Queenie (foreman) | 1 h 01 min | 1 h 27 min | 1 h 30 min |
| The Castellan | 1 h 29 min | 1 h 55 min | 2 h 10 min |
| Professor Zugzwang | 2 h 08 min | 2 h 47 min | 3 h 20 min |
| The Champion: the million | **2 h 51 min** | 3 h 37 min | 4 h 40 min |
| The last league | **42 min 25 s** | 50 min 36 s | 1 h 20 min |
| Purchases (tree levels among them) | 880 (232) | 880 (230) | 818 (229) |
| Tree levels before Pete / before Sir Knightley | **5 / 16** | 6 / 14 | 5 / 16 |
| Longest stretch with nothing useful affordable, before the last league | 18 s | 18 s | 5 min (looks in every 5 min) |
| Longest stretch without a purchase, leagues 0–1 | **1 min 02 s** | 56 s | 1 min 02 s |
| Longest stretch without a purchase, league 2 to the million | **2 min 51 s** | 4 min 14 s | 10 min |

*After these measurements Pete's factor was halved from 50 to 25, because stocking 500 pawns behind the closed boards made the first gate drag for a human player. Active player, same seed, with factor 25: Pete after 1 min 23 s, Sir Knightley after 4 min 24 s, the million after 2 h 39 min; the other rows shift by about the same 12 minutes or less.*

The active player, league by league (0 to 7):

| League | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Duration | 2 min 20 s | 2 min 50 s | 9 min 07 s | 20 min 49 s | 25 min 54 s | 28 min 00 s | 39 min 48 s | 42 min 25 s |
| Purchases per minute | 4.7 | 10.2 | 2.5 | 4.0 | 7.7 | 6.1 | 4.4 | 4.5 |
| Longest stretch without a purchase | 55 s | 1 min 02 s | 2 min 11 s | 2 min 47 s | 1 min 56 s | 2 min 31 s | 2 min 02 s | 2 min 51 s |

5.1 purchases a minute on average. Other seeds of the active player (4, 5, 6, 7): the million
after 2 h 43 min 34 s – 2 h 53 min 44 s (seed 6 one and a half minutes under 2 h 45 min, seed 5
on it), the last league 39–42 min, leagues 0 and 1 at 4.6–7.1 purchases a minute with 5 tree
levels before Pete and 16 before Sir Knightley, at most 66 s without a purchase in leagues 0–1,
but from league 2 on longest stretches of 3 min 18 s – 4 min 34 s (in league 3, 6 or 7, while
the payback player saves for its next big step). `simulate.test.ts` checks the targets on the
default seed.

Second season (the active player starts it at once, with the Trophies of season 1 already spent
on Divine Right 2, Coronation 2, Royal Treasury 2, Patronage 1, Queen's Gambit 1, Evergreen 1;
Divine Right 3 follows early in season 2): Pete 40 s, Bianca 8 min 24 s, Rosa 21 min 55 s,
Zugzwang 59 min 27 s, the million after **1 h 20 min = 47 %** of the first season (44–51 % over
the seeds above).

Known gap (found in task 32, not fixed): the scripted players value a node by the income it adds
with Tempo counted only once Tempo is unlocked, so buying the Tempo node itself shows no gain and
the active player never buys it, nor Initiative and Fianchetto behind it (the default seed ends
the first season with Tempo, the Apprentice nodes and Touch-Move at level 0). The "Tempo" in the
active column above is therefore never switched on; a real player who buys Tempo (160 gold in
league 1) should be faster than these times.

Notes: "a purchase is affordable" is measured at each decision of the scripted player: something
that raises the income model, or a utility node, costs no more than the gold on hand (the player
may still save for a better one, so actual purchases leave longer gaps). "Without a purchase"
counts actual purchases (workshops, boards, coaches, tree levels, Mastery) and includes gate waits
and boss fights; a stretch that runs into a new league counts in that league with its full
length. Mastery levels bought in the first season count for it too (Trophies arrive with the first
achievements). The early leagues are fast because the Park Bench ring costs 4–6 gold and a pawn
workshop 6, at 4 gold a checkmate; Pete's 500 pawns hold the first league at 2–3 minutes.

## 15. Version 4: the Board

Version 4 replaces the core of version 3 (carving, stock, recipes, queued attacks). The league
ladder, the bosses, the Opening Tree, Tempo, Trophies, seasons, the intro, the Daily Gambit and
the pixel arcade look stay. Where this section and §13/§14 disagree, this section wins.

### 15.1 Why (what the hits do, and what we did that they do not)

Second look at the genre (Scritchy Scratchy, Nodebuster and its followers, Moon Sweepers, Digseum,
Ball x Pit, CloverPit, developer write-ups). What keeps players excited:

1. **One big tactile action in the middle of the screen**, with an instant and varying reward.
2. **Short rounds**: seconds to a minute, then spend, then the same round is visibly easier.
3. **Power you can see**: the screen fills up; later the same action clears it in one sweep.
4. **Automation you can watch**, not a number per second.
5. **Luck**: crits, jackpots, golden targets.
6. **One or two currencies** and one place to spend them.
7. **A test of the build** (boss, timer) with a fail state that costs nothing but a retry.
8. **Short and finite** (3–5 hours), large readable text, little reading.

What version 3.1 had that none of them has, and that made it worse:

| We had | Why it hurt | Version 4 |
|---|---|---|
| Carve → stock → recipe → queue → attack → checkmate | three steps between the click and the reward | click a piece, it is captured, gold pops |
| Five stock counters, gold, checkmates, Trophies, strokes | bookkeeping | gold, checkmates (the goal), Trophies (meta) |
| A dashboard of six panels, the action in a corner | nothing to look at | one big board; everything else is small |
| Wooden pieces "used up" to make abstract checkmates | no sense, not chess | real captures, real piece moves, the king is mated |
| Four locked rows and locked boards from the first second | clutter | one line: what the next boss unlocks |
| Bosses paid with saved-up stock | waiting | challenge at once; the build decides |
| Three places to buy (workshops, tabs, tree) | confusion | the tree, with "Up next" beside the board |
| Tiny5 at 15 px, scanlines over text | hard to read | Jersey at 20 px and up, no scanlines on text |
| Many toasts and hints at once | noise | one at a time |

### 15.2 The game in one sentence

You sit down at a chessboard: take their pieces with your hand, mate the king, win prize money,
buy better moves and pieces that play for you, beat the boss of each of the eight leagues, and
reach one million checkmates.

Every rule is chess: pieces are worth 1 / 3 / 3 / 5 / 9, your pieces move the way real pieces move,
a fork hits two pieces, a simul is many boards at once, the boss fight runs on a chess clock.

### 15.3 A game on the board (the core loop)

- **The board**: 8×8, squares 0..63 (a1 = 0), White (you) at the bottom. One game = one black
  position. A game lasts seconds; when the king is mated the next position comes.
- **Black pieces** have a kind (pawn, knight, bishop, rook, queen, king), a square and guard points
  (`hp`, `maxHp`). `maxHp = PIECE_VALUE × hpScale(league)`; the king counts as value 2. Black does
  not move in a normal game.
- **Positions** come from `positionFor(league, gameNo, rng)`: a table per league gives the army
  (the Park Bench starts with a king and three pawns and fields eight pawns by its last games;
  from the Chess Café nine or more pieces stand, from the City League all sixteen; later leagues
  are harder through guard points, not more pieces), placed in formation from rank 8 downwards,
  never below rank 4. Seeded, deterministic.
- **The king is guarded** while more than `exposeAt` other black pieces stand (0 at the start; the
  "Back-Rank Weakness" node raises it). A guarded king takes no damage and shows a shield. An
  exposed king pulses "MATE!".
- **Your hand**: action `hit { square, now }` deals `handPower` to the black piece on that square
  (nothing happens on an empty square or a guarded king). The screen sends a hit on every click,
  and, while the button is held, whenever the pointer enters a square with a black piece, so a
  held sweep across a rank takes a hit on each piece from the first second. While the pointer
  rests on a piece with the button held, the hit repeats `holdRate` times a second (0 until the
  "Touch-Move" node).
- **Capture**: `hp ≤ 0` removes the piece and pays
  `PIECE_VALUE × captureGold(league) × multipliers` at once.
- **Brilliant move** (luck, from league 2): a hand hit rolls `brilliantChance`; a Brilliant deals
  `brilliantPower` times the damage and its capture pays that much more.
- **Tricks** (Knight branch): Fork (a hit also strikes up to *n* pieces a knight's move away),
  Skewer (and the piece behind it on the file), Discovered Attack (a capture damages a random
  other piece), Zwischenzug (chance that a hit lands twice), Golden pieces (chance that a black
  piece is golden: ten times the gold).
- **Checkmate**: the hit that takes the exposed king's last guard point. It adds
  `matesPerWin` (Simul, see 15.5) checkmates and pays the prize `PRIZE[league] × matesPerWin ×
  multipliers`. A checkmate rolls **Immortal** (`immortalChance`, from league 3): ×15 checkmates
  and prize for that game. Then the board rests for `rematchMs` (900 ms at the start, never under
  250 ms) and the next game begins.
- **The gate** is unchanged: the counter stops at the league's gate until the boss is beaten;
  games go on and pay gold.
- **Tempo** stays (§14.4): hand hits and captures feed the meter, it cools after 3 s without a
  hand hit, a full meter multiplies gold and is "on fire". It is unlocked from the first game.
- Nothing in a normal game can be lost. The tension comes from Tempo, luck, the incidents and the
  boss clock.

### 15.4 Your army (the automation you can watch)

- White pieces stand on the board and capture by themselves with **real chess moves**: a pawn
  takes one square diagonally forward, a knight jumps in an L, bishop, rook and queen slide until
  something is in the way.
- The army is the real set: at most 8 pawns, 2 knights, 2 bishops, 2 rooks, 1 queen. Pawns can be
  recruited from the start; knights after Pete, bishops after Sir Knightley, rooks after Bianca,
  the queen after Rosa. Recruiting is a tree node per kind (its level is the count).
- Every white piece acts once per `moveMs(kind)` (start: pawn 2.0 s, knight 1.6 s, bishop 1.6 s,
  rook 1.8 s, queen 1.4 s; nodes shorten it; never under 250 ms):
  1. If it attacks black pieces from its square, it strikes one for `armyPower(kind)`
     (`PIECE_VALUE × powerScale × nodes`; ×4 against a boss, `ARMY_BOSS_POWER`): first choice a
     piece it captures with this strike, then the exposed king, then the most valuable. A capture
     moves it onto that square. A strike takes the whole `moveMs`.
  2. Otherwise it makes a legal quiet move to a square from which it attacks a black piece
     (seeded choice); a pawn steps forward, two squares from its home rank.
  3. Otherwise any legal move. A quiet move (2 or 3, the approach) takes 0.3 × `moveMs`, never
     under 150 ms, so the first pawn strike of a game lands within about 2.5 s.
  4. A stuck pawn (on the last rank, or with a black piece straight in front) goes back to a free
     square of rank 2 on a file next to a black piece it can still march up to (else to its home
     square). With the "Promotion" node a pawn on the last rank plays as a queen for the rest of
     the game.
- An exposed king can be mated by the army: the game plays itself, slowly, while you are away.
- Between games the white pieces return to their home squares on ranks 1 and 2.
- `armyDps` (shown under the board) is the sum of `armyPower / moveMs`; offline progress and the
  coach boards use it and add the approach (two quiet moves of the slowest recruited kind) to
  every game, so their numbers stay honest.

### 15.5 Simul and coaches

- **Simul ×N** (Rook branch, from the Chess Café, league 1): you play N opponents at once; every checkmate counts
  N times (`matesPerWin`) and pays N prizes. The board frame shows the stack of boards behind it.
- **Coaches** (from league 3, after Bianca; at most 7; tree nodes): each coach plays his own small
  board beside yours with `coachShare` of your army's damage per second. A coach board wins a game
  every `approach + positionHp(league) / (armyDps × coachShare)` seconds (never under 1 s) and scores like
  your own checkmate, without Tempo and Brilliant. The "Head Coach" node (league 5, the old
  foreman) raises the share.
- **Offline**: army and coaches keep playing at the offline efficiency of §13.3; the report stays.

### 15.6 Boss fights (the test of the build)

- When the counter stands at the gate, the boss card shows CHALLENGE. A fight costs nothing.
- The fight is a game on the big board against the boss's own army (Pete: a wall of pawns; Sir
  Knightley: knights; Bianca: bishops; Rosa: rooks; Queenie: queens; the Castellan: a king behind a
  pawn wall and rooks; Professor Zugzwang: pieces that win guard points back; the Champion: the
  full army in two waves) with `hp × bossFactor(league)`, on a **chess clock** (45–75 s; Pete
  45 s). Your hand and your army both play; the army strikes four times as hard as in a game.
- **CHECK!**: several times per fight a black piece gives check: a red ring closes on it over
  `checkMs` (2.5 s). Hit that piece before the ring closes (click, sweep, or Space) to parry: it
  takes a Brilliant hit. If the ring closes, the clock loses `missBurnMs` (5 s) and the screen
  shakes. The Castling node parries the first checks by itself.
- Mate the boss king before the flag falls: league up, the Daily Gambit, new pieces. If the flag
  falls: "Flag fell." The boss laughs, nothing is lost, and CHALLENGE is back after 5 s. Every
  lost try wears him down: the next fight starts with 30 % fewer guard points (70 %, 40 %, then a
  quarter, never less; `BOSS_WEAR_PER_LOSS`, `BOSS_WEAR_MIN`; a win resets it), so a player who
  mostly watches gets through in three or four tries. The first try is never touched.
- Tuning target: a player who bought what he could afford wins on the first try with 20–50 % of
  the clock left; a player who skipped upgrades loses and wins after two or three more nodes.

### 15.7 Incidents on the board (from league 2, as before never during a fight)

- **Golden Knight**: a golden knight hops over the board in L-moves every 0.7 s for 8 s. Hit it:
  Blitz (gold ×5 and the army twice as fast for 30 s).
- **Blunder!**: a black queen "hangs" for 4 s with one guard point. Take it: a jackpot of 30 s of
  income.
- **Brilliancy** (the bonus puzzle the publisher asked to keep): a "!!" marker on the board opens
  the mate-in-one puzzle of §13; it is optional and never blocks the game.

### 15.8 The Opening Tree in version 4

Same screen, same rules (reveal, league locks, Mastery for Trophies, §14.3), same six branches and
node positions; names and effects follow the new game. Everything is bought here; "Up next" beside
the board offers the same levels. At least 90 nodes and 350 levels.

| Branch | Is | Must contain |
|---|---|---|
| Pawn (green) | the hand | Sharper Moves (hand power), Touch-Move (hold rate), Long Reach (a hit also strikes the neighbouring squares), Master's Hand (hand power gets a share of `armyDps`), Ghost Hand (hits by itself, the old Apprentice) |
| Knight (gold) | tricks and luck | Fork, Skewer, Discovered Attack, Zwischenzug, Brilliant chance and power, Immortal, Golden pieces, luckier incidents |
| Bishop (purple) | gold | capture gold, prize money, Sponsors, Tempo cap and cooling, golden value, offline efficiency |
| Rook (blue) | the boards | Simul, rematch speed, Back-Rank Weakness (`exposeAt`), Gambit (black starts each game with fewer guard points), coaches, coach share, Head Coach |
| Queen (red) | the army | Recruit per kind, power per kind, speed per kind, Promotion, Teamwork (power per piece on the board) |
| King (white) | the fight | clock, check window, smaller clock loss, Castling, damage against bosses |
| Crown | Mastery | permanent gold, power, a head start for new seasons |

As built by the economy task: 106 nodes, 662 gold levels and 65 Mastery levels (727). A version 4
node has 1–20 levels (the hand, capture gold, prize money, Simul and army-power lines run through
all eight leagues). Brilliant chance is Double Check; the other Brilliant nodes raise its power.
Prices follow planned minutes (`PLAN_END_MIN`) between `PRICE_START` and `PRICE_END` of each
league, with a reserve that makes a league's last levels dearer (`tree.ts`). The first ring costs
4–8 gold; every league reveals new levels in at least three branches. Gold levels per league:
10, 28, 30, 63, 104, 115, 151, 161.

### 15.9 Screens (1280×720 stage)

One screen. No side tabs.

- **Top bar** (64 px): logo; gold (30 px digits); Trophies chip (opens Records: achievements,
  seasons, statistics); the goal in the middle (checkmates in 36 px, "/ 1,000,000", bar); league
  crest, name and "Boss in N"; sound; settings.
- **Left: the board**, 576×576 (72 px squares) at x 24, y 100, in a wooden frame, the league
  backdrop behind it. Above it one line: game number and Simul on the left, the Tempo meter on the
  right. Below it one line: "Hand 12 · Army 48/s".
  - Black pieces are big sprites with a guard bar under them once damaged. Hit: the piece shakes
    and flashes, a number pops. Capture: it bursts into chips, a coin flies to the gold counter,
    the capture sound rises in pitch with the Tempo. A Brilliant shows "!!".
  - The guarded king wears a shield; exposed, it pulses with "MATE!". Checkmate: the king tips
    over, the CHECKMATE! stamp with "+N", the board flashes, the next position slides in.
  - White pieces glide to the square they move to (about 180 ms) and bump the piece they strike.
  - The pointer over the board is a hand; held down it leaves a short trail.
- **Right column** (x 624–1264):
  1. **Boss card** (132 px): portrait, name, "8 / 10 checkmates" bar, one line "Beat Pete: knights
     join your army", CHALLENGE when ready. In a fight it is the clock (48 px digits), the boss's
     lines and the CHECK! count.
  2. **Opening Tree button** with the badge, and **Up next**: four rows of 72 px (icon, name,
     effect "now → next" in 18 px, price button). Buying never needs the tree to be open.
  3. **Coach boards** (110 px): up to seven small boards with the coach's face and a progress
     ring. Before league 3 this is one quiet line.
- **Type**: Jersey 20 for text, Jersey 25 for display text (both SIL OFL, bundled). Nothing under
  18 px; text 20 px, titles 24 px, display 32 px and more. Weight 400 only, `font-synthesis:
  none`. Primary text `#f4ecd8`; secondary text at least 7:1 on its panel. Display text keeps the
  hard 2–3 px drop shadow. No scanlines or CRT overlay over text.
- **Words**: at most one toast at a time (queued). The tutorial is three steps: hit a piece, mate
  the king, buy the first level.
- The intro tells the new story: a cheap plastic set on a park bench, Pete laughs, eight leagues
  up to the crown.

### 15.10 Saves and achievements

- Save version 4. A version 3 save cannot be converted (stock and workshops no longer exist): it
  is kept as a backup the way version 2 saves were, a new game starts and the title screen says so
  once.
- The achievements keep their count (35) and, where the meaning carries over, their ids; the Steam
  table and `steam/achievements.md` follow. None is earned in the first 10 s of play: the economy
  task replaced "first-capture", "first-checkmate", "first-node" and "sweep-5" with
  "captures-1000" (1,000 pieces), "mates-100", "nodes-10" (10 levels) and "sweep-10" (10 pieces by
  hand within a second).

### 15.11 Targets (measured with `simulate.ts`, written back here by the economy task)

Profiles: *active* (5 hand hits a second, sweeps, buys the cheapest affordable level at once,
challenges every boss at once), *lazy* (1 hit a second), *idle* (stops hitting after league 1).

- First capture with the first click; first checkmate within 10 s; first purchase within 40 s;
  first white pawn within 90 s; Pete challenged within 2.5 min.
- Leagues end (active) at about 0:55, 5:15, 13, 28, 53, 84, 122 and 162 min (±12 %); the million
  between 2 h 30 and 3 h 05. Lazy within 5 h 30 and idle within 9 h, with at most 3 (lazy) and 4
  (idle) tries per boss. Season 2 takes at most 55 % of season 1.
- Every boss falls to the active player at the first try with 20–60 % of the clock left (Pete up
  to 65 %); the lazy player beats Pete at the first try with at least 15 % left.
- A game lasts 2–8 s in every league of the active run, and at least 0.6 s in the Hall of Fame
  with the whole tree bought; at least 3.4 purchases a minute in every league; never more than
  2 min without an affordable level.
- Hand hits stay worth it: from league 1 on the active hand deals 25–50 % of the damage. At a
  league's start a pawn / knight / rook / queen takes about 2/5/8/14 hand hits (at most
  3/7/11/19), fewer by its end. An Immortal comes at most every 2 min on average.

*Measured* (task 35, return round; `FACTORY_TIMELINE=1 npx vitest run
src/lib/factory/simulate.test.ts --silent=false`, report with `measure()` in `simulate.ts`). Active,
seeds 1, 2 and 3: ends per seed, the other columns as the range over the three seeds; "Hits" are
seed 1's hand hits to take a pawn / knight / rook / queen (no tricks, no luck) in a league's first
game → its last game before the boss.

| League | Ends (seed 1, 2, 3) | Boss clock left | Buys/min | Game | Hand share | Hits P/N/R/Q |
|---|---|---|---|---|---|---|
| 0 Park Bench | 0:54, 0:57, 0:55 | 47 % | 10.5–11.0 | 2.4–2.6 s | 57 % | 1/3/5/9 → 3/9/15/26 |
| 1 Chess Café | 5:37, 5:32, 5:26 | 41–44 % | 5.1–5.3 | 2.5–2.6 s | 32–33 % | 2/4/6/10 → 2/4/7/12 |
| 2 Local Club | 14:34, 13:26, 12:47 | 24–37 % | 4.2–5.2 | 2.0–2.1 s | 28–31 % | 3/7/11/19 → 2/4/6/11 |
| 3 City League | 27:38, 29:01, 25:46 | 20–33 % | 4.0–4.9 | 2.9–3.3 s | 31 % | 2/6/10/18 → 3/7/11/19 |
| 4 National Open | 46:14, 51:55, 47:34 | 15–59 % | 4.3–5.2 | 2.5–2.6 s | 26–32 % | 3/7/11/20 → 3/7/12/21 |
| 5 Grand Prix | 77:09, 82:16, 76:52 | 28–60 % | 3.7–4.1 | 2.4–2.6 s | 33–37 % | 3/8/13/22 → 2/6/10/18 |
| 6 Candidates | 119:02, 126:55, 114:03 | 39–48 % | 3.2–3.5 | 2.3–2.5 s | 44–45 % | 3/7/12/21 → 2/5/8/15 |
| 7 World Championship | 157:02, 167:49, 155:02 | 44–69 % | 2.8–3.7 | 2.3–2.6 s | 33–42 % | 3/7/12/21 → 2/5/9/15 |

- First capture 0:00, first checkmate 0:01, first purchase 0:01, first pawn 0:06, Pete
  challenged 0:30–0:33 and beaten at the first try with 47 % of his 45 s left; the last game
  before Pete takes 3 hand hits for a pawn. The million at 2 h 37, 2 h 48 and 2 h 35. Every boss
  falls at the first try on all three seeds (15–69 % left). Longest wait for an affordable level:
  138 s (seed 1, the end of league 3; seeds 2 and 3: 77 s, 92 s). 605–621 purchases.
- Luck from league 2 on: a Brilliant every 4–9 s; an Immortal on average every 8.6 min in league
  3, 6.3 min in league 4, 7.1 min in league 5, 3.1 min in league 6 and 4.5 min in league 7
  (seeds 1–3; the shortest single gap 121 s, seed 3 in league 6); a golden piece every 16–31 s;
  an incident every 62–166 s. The first minutes after Pete offer a level about every 11–12 s
  (5.1–5.3 purchases a minute).
- Season 2: the million at 66:30, 42 % of season 1; it waits up to 285 s for an affordable level
  in its late leagues (the doubled gold buys the tree out). With the whole tree bought a game in
  the Hall of Fame lasts 0.72 s.
- Underbuilt (no purchases in the 2 minutes before each gate): every boss still falls at the first
  try, with 11–69 % left.
- Lazy (1 hit/s): the million at 4 h 43, 4 h 16 and 4 h 59 (seeds 1, 2, 3); leagues end on seed 2
  at 2:25, 13:39, 31:13, 49:54, 73:45, 118:01, 186:10 and 256:12. At most 2 tries per boss (a
  second try at Bianca, the Castellan or the Champion on some seeds); Pete falls at the first
  try with 8–19 % left; hand share 8–28 %; longest wait 107–199 s.
- Idle (no hand after league 1): the million at 7 h 34, 7 h 34 and 7 h 35 (seeds 1, 2, 3); leagues
  end on seed 3 at 0:55, 5:26, 30:34, 60:51, 115:34, 201:16, 336:51 and 454:53. Tries per boss 1,
  1, 2, 1–2, 3, 2, 3, 3: the army alone needs the worn-down boss (100 %, 70 %, 40 %). Its games
  take 5–9 s on the army, coaches and Ghost Hand (hand share 1–8 %).
- Not reached yet: the Local Club ends at 14:34 on seed 1 (12.1 % late) and the National Open at
  46:14 (12.7 % early); Queenie keeps 15 % of the clock on seed 2 and the Champion 69 % on seed 1
  (a Blitz from a Golden Knight doubles the army's speed in a fight); 3.2 purchases a minute in
  the Candidates (seed 2) and 2.8–3.2 in the World Championship (seeds 2 and 3); 138 s without an
  affordable level at the end of the City League on seed 1; at a league's start a queen takes
  20–22 hand hits, a rook 12–13 and a knight 8 on some seeds of leagues 4–7 (one to three over
  the limit), and in leagues 1, 3, 4 and 5 they rise by a hit or two within the league on some
  seeds instead of coming down; the lazy player
  keeps only 8–9 % of Pete's clock on seeds 1 and 3 (19 % on its own seed 2). The simulation is
  chaotic: a 2 s change in Pete's fight moves later league ends by up to 7 %, so the guards in
  `simulate.test.ts` keep 10 % from these numbers and are wider than the targets (league ends
  ±25 %, the million 2 h 18 – 3 h 06, games ≥ 1.8 s, hand share 20–55 %, ≥ 2.5 purchases a
  minute, ≤ 155 s without an affordable level).
- Tuned constants (`constants.ts`, `tree.ts`): `HP_SCALE`, `HP_GROWTH`, `ARMY_POWER_SCALE`,
  `CAPTURE_GOLD`, `PRIZE`, `LEAGUE_ARMY`, the boss factors (5.9, 109, 194, 117, 108, 135, 113, 76)
  and clocks (Pete 45 s, then 50–75 s), `ARMY_BOSS_POWER` 4, `BOSS_WEAR_PER_LOSS` 0.3 and
  `BOSS_WEAR_MIN` 0.25, `QUIET_MOVE_SHARE` 0.3 and `QUIET_MOVE_MIN_MS` 150, `APPROACH_MOVES` 2,
  `IMMORTAL_POWER` 15, `SEASON_BONUS` 1, `TEMPO_GAIN` (hit 0.006, capture 0.012),
  `TEMPO_FIRE_BRILLIANT` 0.002, `INCIDENT_GAP_MS` 70–130 s; in the tree `PLAN_END_MIN`,
  `PRICE_START`, `PRICE_END`, `PRICE_RESERVE` 2, the base Immortal chance (1.1 %) and every node's
  levels and values. The return round of task 35 moved: Pete's clock and factor, the Park Bench
  growth (11), Sharper Moves (½ hand power first, a second level at 30 gold), Simul's first board
  into the Chess Café, the army of every league (`ARMY_POWER_SCALE`), the guard points of every
  league (league 1 growth 1.8, leagues 3–5 steeper), Back-Rank Weakness and Zeitnot down to one
  level each (Zeitnot in league 7), softer tricks, Touch-Move and boss-damage nodes, a stronger
  Ghost Hand, coach share and Quick Rematch, the Tempo cap (Fianchetto +4 % a level, ×1.78 at
  most), prices 5–21 % lower from league 2 (the City League's last levels dearer, the World
  Championship's cheaper), the Immortal chance, a stronger boss wear, and the top Mastery levels
  of Underpromotion, Divine Right, Grandmaster's Touch and Child Prodigy (the whole-tree game).

## 16. Version 4.1: the Stage

Version 4.1 changes how the game of §15 looks and reads. No rule, number or save changes. Where
§15.9 and this section differ, this section wins.

### 16.1 Why

- **Structure.** The same fact sits in two places (checkmates in the top bar and in the boss
  card), power and Tempo hang as loose lines around the board, and nothing shows the road from the
  Park Bench to the crown. The player cannot tell at a glance: where am I, what is my goal, what
  can I buy.
- **Colour.** Everything is purple on purple. Gold, danger, checkmates and buying do not have a
  colour of their own, and every league looks the same.
- **Drama.** Hits, checkmates, boss fights and league changes are small events on a quiet screen.

### 16.2 Layout: three columns, one job each

Stage 1280×720, outer margin 16 px, column gap 16 px. There is no top bar.

**Left, "the run" (x 16, 256 px wide): where am I, what is my goal.** From the top:

1. **Opponent card** (red tab "OPPONENT"): boss portrait (64 px), name (24 px, may wrap),
   "37 / 100 checkmates" with a bar of fixed width, the unlock line (up to two lines, never
   clipped), and CHALLENGE `C` when the gate is reached. In a fight the tab reads "BOSS FIGHT" and
   the card shows the chess clock (40 px digits), "CHECK! 0 / 2 parried" and the king's bar. The
   boss's line is a speech bubble that hangs over the top edge of the board, with its tail towards
   the card; at most two lines.
2. **Checkmates card** (blue tab "CHECKMATES"): the total in 40 px display digits, "of 1,000,000"
   and a thin bar.
3. **Power**: two chips side by side, red "HAND 6.1" and blue "ARMY 148/s"; under them the Tempo
   meter (flame, bar, "×1.5 gold").
4. **Gold card** (gold tab "GOLD"): coin, amount in 32 px, "+39 /s"; the Trophies chip beside it
   (opens Records).
5. **League ladder**: eight crests in a row and the crown at the end. Leagues done are filled and
   ticked, the current one is raised and glows in its league colour, later ones are dark. Under it
   "League 2 of 8 · Chess Café". Hover or focus on a crest names the league and its boss. The
   ladder hides during a boss fight (the clock needs the room).
6. **Footer**: Records, sound, settings as 40 px buttons.

**Centre, "the board" (x 288, 592 px wide): play.** One line above the board ("Game 93 ·
Simul ×2"), the board (576 px of squares in its frame), and under it the **message strip** (56 px):
the one place for words. Toasts, the tutorial text and hints such as "Space parries a CHECK!"
appear there and nowhere else, one at a time.

**Right, "the shop" (x 896, 368 px wide): what can I buy.** From the top:

1. Green tab "SHOP" with the Opening Tree button `T` and its badge.
2. **Up next**: four rows of 76 px. Icon; line 1 the name and "4/20"; line 2 the effect as
   "label now → next" with a short label of at most 12 characters per effect kind ("Hand",
   "Rematch", "Pawns"); when label and values together pass 26 characters the label is dropped.
   The price button with its key sits on the right. Nothing is clipped or cut with an ellipsis.
3. The locked teaser row (40 px), shortened to fit ("After Pete: Golden Set +8 more").
4. **Your set** card: "YOUR SET 6 / 15" and the fifteen slots on a second line.
5. **Coaches** card: up to seven small boards in one row, "35 wins / min"; one quiet line before
   the first coach.

### 16.3 Colour

- **A colour means one thing, everywhere.** Red: the opponent, danger and the hand. Blue:
  checkmates and the army. Gold: gold and prices. Green: affordable and good news. Purple:
  trophies and Mastery. Orange: Tempo and fire. Card tabs, chips, numbers and effects use these.
- **Stronger accents on a darker base**: background `#120d1a`, panel `#231a31`, raised `#33284a`,
  line `#4d3f68`, ink `#08050c`; red `#ff5266`, blue `#44acff`, gold `#ffc531`, green `#43de72`,
  purple `#b970ff`, orange `#ff8b2b`. Text stays `#f4ecd8`, secondary text at least 7:1 on its
  panel, an accent used as text at least 4.5:1. Text sits on solid panels only.
- **The felt.** The stage background is a slow swirl of the league's colours (one loop takes
  about 50 s; three soft blobs moved with transforms; no canvas). The board's dark squares take a
  tone of the league colour; the light squares stay cream; pieces must stay as readable as today.

  | League | Felt | Accent | Dark squares |
  |---|---|---|---|
  | 0 Park Bench | `#2f9a66`, `#145a50` | `#7be07f` | `#5aa469` |
  | 1 Chess Café | `#c0582a`, `#6a2a1e` | `#ffb04a` | `#b3743f` |
  | 2 Local Club | `#2f72d0`, `#22348a` | `#5db7ff` | `#6a9ad6` |
  | 3 City League | `#a63cbc`, `#4e2290` | `#e07bff` | `#c76bbf` |
  | 4 National Open | `#d03a50`, `#74203e` | `#ff7a5a` | `#b8705a` |
  | 5 Grand Prix | `#c8921c`, `#5e4410` | `#ffd84a` | `#ad8a3e` |
  | 6 Candidates | `#18a6b8`, `#24407e` | `#5ef0e0` | `#3e9a9a` |
  | 7 World Championship | `#c01a30`, `#4a1430` | `#ffc531` | `#cc7a7e` |
  | Hall of Fame | `#dcaa2a`, `#7a5e24` | `#fff4dc` | `#a8925c` |
  | Title screen | `#8a1220`, `#1a2560` | `#ffc531` | `#a35866` |

  The table lives in one place, `src/lib/factory/leagueColors.ts`; the stage root and the title
  screen set it as CSS variables, the chapter card reads it directly. The felt is clearly
  coloured: the ground is the second tone, unmixed, and the swirl of the first tone is recognisable
  around and between the cards. The dark squares are chosen so the purple black pieces stand out.
  In a boss fight the felt turns red (`#e0203c`, `#5a0a1c`) and moves twice as fast; with Tempo on
  fire it moves one and a half times as fast. A league change blends over 1.2 s, when the chapter
  card leaves. A dark vignette frames the stage: it darkens the outer 10 % only. The scanline
  overlay stays on the felt only. The title screen lies on the same felt in its own tones.
- Panels keep the thick ink outline and the hard drop shadow; each card has a solid coloured tab
  with dark text in the display face.

### 16.4 Drama

Rules: an effect lasts at most 1.2 s unless it is a ceremony; no effect blocks input; shake is at
most 6 px; with reduced motion everything is instant and nothing shakes; the caps on simultaneous
effects stay; the frame time measured as in task 36 (league 7, Simul, 20 hits a second) stays at
17.5 ms on average or below.

1. **Hit.** The piece squashes (as now), four sparks fly, the board nudges 2 px away from the hit.
   A Brilliant or a double hit shakes 4 px and flashes the frame.
2. **Capture.** The piece shatters and a shock ring spreads. A rook or queen adds a 70 ms
   hit-stop (the effects freeze; the game does not) and a punch of the board (scale 1.02 → 1).
   Coins arc to the gold card; the card thumps and flashes when they land.
3. **Checkmate.** The board flashes in the league accent, twelve rays shoot from the king's
   square, the king tips over, CHECKMATE! slams in (scale 2.2 → 1) with a shake, and "+N" flies to
   the Checkmates card, which thumps. Games less than 3 s apart use the compact form (rays and
   "+N").
4. **Brilliant.** A gold bolt strikes the square with "!!". **Immortal**: golden rays turn behind
   the board for 1.2 s, the banner "IMMORTAL GAME ×15" slams across it, coins rain.
5. **Tempo on fire.** Pixel flames run along the top of the board frame and the Tempo meter.
6. **Boss intro.** On CHALLENGE a 0.9 s "VS" splash: your white king from the left, the boss's
   portrait (three times its size) and name from the right, "VS" stamped in the middle; the felt
   turns red; the boss's pieces drop in. Hits already count.
7. **In the fight.** CHECK!: the ring slams in from large to the piece, the stage edge flashes red.
   Parried: a blue flash and "PARRIED!". Missed: "−5 s" flies from the piece to the clock, the
   clock shakes. Hits on the boss's king make his portrait flinch. The last 10 s: the vignette
   pulses red once a second, the clock's digits turn red and thump, a tick sounds.
8. **Boss beaten.** The board freezes white for 0.3 s, "DEFEATED" stamps over the portrait, shards
   fly, then the newspaper. **Flag fell**: the board loses its colour for 0.9 s, FLAG FELL stamps,
   the retry wait shows as a ring that fills.
9. **Chapter card.** After the newspaper (and after the intro, for the Park Bench) a curtain in
   the new league's colours wipes across and shows "LEAGUE 3 OF 8", the league's name in 48 px,
   its crest, "Goal: 1,000 checkmates", the boss with portrait, and what is new ("New: bishops ·
   Simul · Brilliant moves"). It leaves after 2.2 s or on a click or key. Then the felt changes
   and the ladder's crest fills with a pop.
10. **Buying.** The row flashes green, its icon hops, sparks fly; a row that becomes affordable
    shimmers once. A recruited piece pops into its slot of "Your set" and drops onto the board
    with dust.
11. **Small life.** A hovered shop row tilts by 1–2°; CHALLENGE breathes; number changes of gold
    and checkmates roll.
