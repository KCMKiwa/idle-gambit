# Store page text (English)

Copy the sections below into the Steamworks store page editor. Everything described here exists in
the game as specified in `docs/SPEC.md`; if you change the game, check this text again. Notes for
you (not for the store) are in *italics*.

---

## Short description

*One or two sentences, shown next to the capsule. Check the character limit in the editor
(verify in Steamworks).*

Learn chess one rule at a time, teach it to your students, and beat the Club Champion, a bot that
plays roughly like a 1000-rated player, in a full game. A pixel-art incremental chess academy.

---

## About this game

**Learn chess by playing it, then let your academy do the work.**

Idle Gambit is an incremental game about learning chess, from your first pawn move to full
games at roughly club level (about 1000 Elo). Every exercise is a single move on a real board: move the rook to a marked square, find the capture, give check, escape from check, deliver
checkmate in one. Get it right and you earn Insight. Get it wrong and the game tells you why, in
plain words: bishops stay on their diagonals, the rook cannot jump over the pawn.

**What you learn.** Thirteen lessons build on each other: how the pawn, rook, bishop, knight,
queen and king move; captures; check and the three ways out of it; piece values; checkmate in one;
castling, en passant and promotion; and knight forks. Every lesson has notes with simple rules, a
diagram and a tip. Exercises are generated, so you never run out of fresh positions.

The **Master Class** goes further, and no student can do it for you: eight chapters on hanging
pieces, pins and skewers, mating patterns, opening principles, three openings (the Italian Game as
White, an answer to 1.e4 and an answer to 1.d4 as Black, practised move by move in a line
trainer) and the basic winning endgames (queen, rook or two rooks against a king). Each chapter has
three stars to earn.

**How it automates.** Every correct answer raises your mastery of that lesson. Once you have
mastered a lesson you can hire students who solve it for you and earn Insight every second; while
the game is closed they keep working at a reduced rate. Coaches hire more students for you, an
Academy Manager buys upgrades, and the Analysis Engine solves exercises on the board by itself. You
decide when to play and when to let the academy run.

**How it feels.** Everything is pixel art on a dark arcade stage, and the board answers every
move: pieces slide and the knight hops, captured pieces burst into pixels, a checked king's square
flashes, a mated king topples over, and stamps such as CHECK! and CHECKMATE! slam onto the board
while coins fly to your Insight counter. Answer fast for a speed grade: within 2 seconds is
Brilliant !! (double reward), within 5 seconds Great ! (one and a half). Your students sit at
their desks and hop each time they earn. Every few minutes a Golden Knight hops across the screen:
catch it for Blitz (all production ×7 for 30 seconds) or a lump of Insight. Titles, achievements
and Promotion each get their own short celebration, and an optional CRT filter adds scanlines.

**Two goals.** *Your skill:* the Road to 1000. Your Elo rises with your Insight, but it stops at
each rival until you beat them. Eight rivals stand between 400 and 1000 Elo, from Pete the
Pawn-Pusher to the Club Champion; each is a chess piece with a face who comments on your play in a
speech bubble. The first five test you in timed duels of exercises, where your mistakes are
hearts and the timer is a burning fuse. The Castellan, Professor Zugzwang and the Club Champion
play a full game of chess against you, with no hints and no take-backs. Each win earns a title:
Beginner, Casual Player, Hobby Player, Club Rookie, Club Player, Tournament Rookie, Tournament
Player and Club Champion. The Road to 1000 screen shows every stage and what is still missing.

*Your academy:* deliver 100,000 checkmates. The first one you play yourself in the introduction;
then you mate by hand in exercises, endgames and won games until the students of Checkmate in One
take over. Milestones along the way raise student production. Reach both goals to become a Chess
Legend; the game goes on after that.

**Play.** Spar against five bots that play roughly like 400-, 600-, 800-, 900- and 1000-rated
players (their strength is an estimate, not an official rating). Choose your colour, ask for a
hint, take a move back or resign; after the game a short review shows your biggest mistakes and
the better move in words.

**New to chess?** A short introduction lets you deliver your first checkmate in the first
minute, and a coach points at the next thing to do until you have won your first title.

When the climb slows down, Promote: start a new run with Crowns that buy permanent advantages,
while your mastery, Master Class stars and checkmates stay with you.

---

## Features

- 13 chess lessons, from how the pawn moves to knight forks, with generated exercises and
  an explanation when you get it wrong
- The Master Class: 8 chapters on tactics, mating patterns, opening principles, three openings
  and basic endgames
- Full games against five bots of roughly 400 to 1000 Elo, with a review of your mistakes
- A real chess rules engine: castling, en passant, promotion, check and checkmate are all exact
- Students, coaches and upgrades that automate what you have mastered
- The Road to 1000: 8 rivals and 8 titles, five timed duels (relaxed timers available) and three
  full games
- The mission: 100,000 checkmates, with milestones that boost your academy
- Pixel art and an animated board: move animations, captures that burst into pixels,
  CHECK! and CHECKMATE! stamps, flying coins, synthesized sound effects
- Speed grades: Brilliant !! and Great ! pay extra for fast answers
- The Golden Knight: catch it for Blitz or a lump of Insight
- Celebrations for titles, achievements, mission milestones, Promotion and the Club Champion
- Optional CRT filter and a reduced-motion setting
- Promotion: a prestige layer with Crowns and 7 permanent Crown upgrades
- Offline progress: your academy keeps earning while you are away
- 24 Steam achievements
- Steam Cloud saves *(only if you configure Auto-Cloud as in `steam/cloud.md`; remove otherwise)*
- An introduction with a guided first checkmate and a tutorial coach for new players
- Mouse and keyboard; shortcuts for hints, notes, sound, the three modes and the side panels
- Fullscreen or windowed at any size: the 1280×720 layout scales up with the window (×1.5 at
  1920×1080, ×2 at 2560×1440) and remembers its size; save export and import
- No account, no ads, no internet connection needed to play

*Do not claim controller support: it is not implemented (see `steam/README.md`, Steam Deck).*

---

## Suggested genres and tags

*Steam lets you pick genres and then up to a limited number of user tags; use the ones that exist
in the tag picker (verify in Steamworks).*

- Genres: Casual, Simulation, Strategy, Indie
- Tags: Incremental, Idler, Clicker, Chess, Educational, Casual, Strategy, Singleplayer,
  Relaxing, 2D, Pixel Graphics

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
