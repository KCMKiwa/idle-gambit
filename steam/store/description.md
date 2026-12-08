# Store page text (English)

Copy the sections below into the Steamworks store page editor. Everything described here exists in
the game as specified in `docs/SPEC.md`; if you change the game, check this text again. Notes for
you (not for the store) are in *italics*.

---

## Short description

*One or two sentences, shown next to the capsule. Check the character limit in the editor
(verify in Steamworks).*

Carve chess pieces, spend them on checkmates and grow an upgrade tree until your factory delivers
one million of them. A pixel-art incremental game with eight bosses to beat; no chess knowledge
needed.

---

## About this game

**Make pieces. Mate kings. Reach one million.**

Idle Gambit is an incremental game about a checkmate factory. You start alone at a workbench,
carving pawns by hand and sending them onto a board to mate a single enemy king. Every checkmate
pays prize money. Prize money buys workshops that carve for you, more boards and levels in the
Opening Tree, until thousands of pieces a second pour into a hall of eight boards. The loop is
simple: pieces, checkmates, gold, more pieces.

**The Opening Tree.** Around the king grow six branches, one per chess piece, with about a hundred
upgrades and nearly 400 levels: a sharper chisel and an Apprentice who carves for you, luck that
turns a checkmate Brilliant (and, rarely, Immortal), prize money and sponsors, faster clocks and
more checkmates per attack, workshop tools and night shifts, cheaper strikes and a longer fuse for
the boss fights. New branches come into view as you buy, and there is always something within
reach. Keep playing by hand to fill the Tempo flame: while it burns, every checkmate pays up to
three times the gold.

**Eight leagues, eight bosses.** You climb from the Park Bench to the World Championship, and every
league asks for a bigger army: two pawns in the park, a knight in the Chess Café, then bishops,
rooks and queens, up to two full armies for the world title. At the end of each league a boss
blocks the gate, from Pete the Pawn-Pusher to the Champion. Pile up pieces, then challenge him:
strike until his hits run out before the fuse burns down, and block his CHECK!s in time. Lose and
he laughs; come back with a bigger army.

**From clicking to running a factory.** Each boss beaten unlocks a new piece and a new board.
Bianca Bishop unlocks coaches who play the boards by themselves; Queenie Gambit unlocks a foreman
who buys the workshop you need most. Bench a coach to save pieces for a boss fight. While the
game is closed, the workshops and coaches keep working at a reduced rate.

**Things happen.** A Golden Knight hops across the hall: catch it for Blitz, everything five
times as fast for 30 seconds. A board lights up with a Brilliancy: solve a real mate in one for a
burst of checkmates, or ignore it. The next boss plays Zugzwang and freezes one kind of workshop:
click the ice to break it free.

**One million, then again, faster.** After checkmate number one million the Hall of Fame opens
and you can start a new season. Your Trophies (one for every achievement) buy Mastery nodes that
stay forever, and every season runs faster than the last. The Records tab keeps your times.

**No chess knowledge needed.** The only real chess in the game is optional: the Brilliancy puzzles
and the very last checkmate, a mate in one against the Champion, played with the fuse stopped, so
you can take your time. A coach walks you through the first minutes, and a short tip explains
each new idea the first time it comes up.

**How it feels.** Pixel art on a dark arcade stage: wood chips fly at the bench, attackers walk
onto the boards, kings topple under a CHECKMATE! stamp and coins fly to your gold; a Brilliant
checkmate gets a BRILLIANT!! stamp and a coin fountain. Boss fights fill the screen with a burning
fuse, hit pips and a CHECK! alarm. Every boss beaten makes the front page of The Daily Gambit,
every league has its own place, from the park to the world stage, and checkmate number one
million gets a special edition. An optional CRT filter adds scanlines.

---

## Features

- Carve pieces by hand, then buy five kinds of workshops: Pawn Carver, Knight Stable, Bishop
  Chapel, Rook Masonry and Queen's Court
- Up to eight boards, each mating its own king
- The Opening Tree: nearly a hundred upgrade nodes and 380 levels in six branches around the
  king, opened with one key or bought from an "Up next" list
- Luck and flair: Brilliant and Immortal checkmates, Perfect Cuts at the bench, the Tempo flame
  that pays up to ×3 gold while you play by hand
- Eight leagues with growing recipes and eight boss fights with strikes, CHECK!s to block and a
  burning fuse
- Coaches who play boards for you and a foreman who buys workshops
- Incidents: the Golden Knight (Blitz), Brilliancy puzzles, Zugzwang freezing a workshop
- One goal: 1,000,000 checkmates, with milestone ceremonies and a victory card; after it the
  Hall of Fame lets the counter run on
- Seasons: start again after the million, faster each time; Trophies buy Mastery nodes that stay
  forever
- The only real chess is optional: mate-in-one puzzles and the final checkmate
- Pixel art throughout, synthesized sound effects, an optional CRT filter and a reduced-motion
  setting
- Offline progress: workshops and coaches keep working while you are away
- 35 Steam achievements
- Steam Cloud saves *(only if you configure Auto-Cloud as in `steam/cloud.md`; remove otherwise)*
- Mouse and keyboard: Space carves and strikes, 1–8 attack the boards, B blocks, T opens the
  Opening Tree, Esc pauses
- Fullscreen or windowed at any size: the 1280×720 layout scales up with the window (×1.5 at
  1920×1080, ×2 at 2560×1440) and remembers its size; save export and import
- No account, no ads, no internet connection needed to play

*Do not claim controller support: it is not implemented (see `steam/README.md`, Steam Deck).*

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
