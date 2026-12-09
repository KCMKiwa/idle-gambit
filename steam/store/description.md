# Store page text (English)

Copy the sections below into the Steamworks store page editor. Everything described here exists in
the game as specified in `docs/SPEC.md`; if you change the game, check this text again. Notes for
you (not for the store) are in *italics*.

---

## Short description

*One or two sentences, shown next to the capsule. Check the character limit in the editor
(verify in Steamworks).*

One chessboard, one million checkmates. Take the black pieces by hand, build a white army that
captures with real chess moves, beat eight bosses on a chess clock and grow the Opening Tree. A
pixel-art incremental game; no chess knowledge needed.

---

## About this game

**Take the pieces. Mate the kings. Reach one million.**

Idle Gambit is an incremental game played on one big chessboard. You start with a cheap plastic
set on a park bench. Click a black piece and your hand hits it; hold the button and sweep across a
rank to hit every piece on the way. Captured pieces burst into chips and pay gold at once. Take the
king's guards, mate the king, and the next position slides in. A game lasts seconds.

**An army that plays real chess.** Spend your gold on white pieces and they stand on the board and
capture by themselves, the way real pieces move: pawns take diagonally, knights jump, bishops,
rooks and the queen slide until something is in the way. The full set is yours to collect: eight
pawns, two knights, two bishops, two rooks and the queen. Later the same board clears in one sweep.

**The Opening Tree.** Around the king grow six branches with 106 upgrades: a stronger hand and a
hand that hits by itself, forks, skewers and Brilliant moves, golden pieces worth ten times the
gold, prize money and sponsors, Simul (many opponents at once, every checkmate counted many
times), your army's recruits, power and speed, and an edge in the boss fights. "Up next" beside
the board offers the levels you can buy now, one key each, so you never have to leave the board.

**Eight leagues, eight bosses on a chess clock.** Climb from the Park Bench to the World
Championship. At the end of every league a boss blocks the way, from Pete the Pawn-Pusher to the
Champion, each with an army of his own. Challenge him whenever you like: your hand and your army
play against the clock, and when a black piece gives CHECK!, hit it before the red ring closes
(or press Space) or lose seconds. If the flag falls, nothing is lost: buy a few more levels and
try again.

**Coaches.** After the third boss, coaches join you. Each plays his own small board beside yours
with a share of your army's strength, and every game they win counts for you. While the game is
closed, your army and your coaches keep playing at a reduced rate.

**Things happen on the board.** A Golden Knight hops across the squares: hit it for Blitz. A black
queen blunders and hangs for a moment: take it for a jackpot. A "!!" marks a Brilliancy, an
optional mate-in-one puzzle for a bonus.

**One million, then seasons.** The million takes about three hours. After checkmate number one
million the Hall of Fame opens and you can start a new season: your Trophies (one for every
achievement) buy Mastery upgrades that stay, and every season runs faster than the last.

**No chess knowledge needed.** Your pieces know how to move; you only point at what to take. A
short tutorial shows the first three steps, and the Brilliancy puzzles are optional.

**How it feels.** Pixel art on an arcade stage whose felt swirls in the colours of every league,
from the park to the world stage, large readable text, a CHECKMATE! stamp when a king topples,
coins flying to your gold, and the front page of The Daily Gambit for every boss you beat.

---

## Features

- One big board: hit and sweep the black pieces by hand, mate the king, win prize money
- A white army of up to 15 pieces that captures by itself with real chess moves
- The Opening Tree: 106 upgrades in six branches around the king; "Up next" beside the board
  buys with keys 1–4
- Luck: Brilliant moves, Immortal checkmates and golden pieces
- Simul: play many opponents at once and count every checkmate many times
- Eight leagues and eight boss fights on a chess clock, with CHECK!s to parry; a lost fight costs
  nothing
- Up to seven coaches, each playing his own board beside yours
- Incidents: the Golden Knight (Blitz), the Blunder jackpot and optional mate-in-one Brilliancy
  puzzles
- One goal: 1,000,000 checkmates in about three hours, with a ceremony and a victory card; after
  it the Hall of Fame lets the counter run on
- Seasons: start again after the million, faster each time; Trophies buy Mastery upgrades that
  stay
- Pixel art throughout, synthesized sound effects, an optional CRT filter and a reduced-motion
  setting
- Offline progress: your army and coaches keep playing while you are away
- 35 Steam achievements
- Steam Cloud saves *(only if you configure Auto-Cloud as in `steam/cloud.md`; remove otherwise)*
- Mouse and keyboard: click or hold and sweep to hit, 1–4 buy from Up next, C challenges the
  boss, Space parries a CHECK!, T opens the Opening Tree, Esc pauses
- Fullscreen or windowed at any size: the 1280×720 layout scales up with the window (×1.5 at
  1920×1080, ×2 at 2560×1440) and remembers its size; save export and import
- No account, no ads, no internet connection needed to play

*Do not claim controller support: it is not implemented (see `steam/README.md`, Steam Deck).*
*"About three hours" is the measured active run in `docs/SPEC.md` §15.11 (2 h 42 min to 2 h 48
min); a slower player takes longer.*

---

## Suggested genres and tags

*Steam lets you pick genres and then up to a limited number of user tags; use the ones that exist
in the tag picker (verify in Steamworks).*

- Genres: Casual, Simulation, Strategy, Indie
- Tags: Incremental, Idler, Clicker, Chess, Casual, Strategy, Singleplayer, Relaxing, 2D,
  Pixel Graphics

---

## System requirements

*Minimums derived from what the build is made of. They are not tested on the oldest systems
listed: verify them on real hardware before publishing.*

**Windows (minimum)**

- OS: Windows 10 64-bit or newer (the game runs on Electron 45; Electron's Chromium no longer
  supports Windows 7, 8 or 8.1; verify against Electron's supported platforms list)
- Processor: 64-bit (x64) dual-core
- Memory: 4 GB RAM (the running game used about 0.6 GB in a measurement on Linux)
- Graphics: any graphics card with up-to-date drivers; Chromium falls back to software rendering
- Storage: 500 MB available space (the Windows build is about 370 MB)

**SteamOS + Linux (minimum)**

- OS: 64-bit Linux with glibc 2.34 or newer for Steam features (for example Ubuntu 22.04, Debian 12,
  Fedora 35, SteamOS 3); the game itself starts from glibc 2.25 but without achievements and
  overlay
- Processor: 64-bit (x64) dual-core
- Memory: 4 GB RAM
- Graphics: any graphics card with up-to-date drivers
- Storage: 400 MB available space (the Linux build is about 285 MB)

*macOS: not offered until a macOS build is made and tested on a Mac.*

---

## Languages

English (interface and text). No voice.
