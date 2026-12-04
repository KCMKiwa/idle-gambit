# Store page text (English)

Copy the sections below into the Steamworks store page editor. Everything described here exists in
the game as specified in `docs/SPEC.md`; if you change the game, check this text again. Notes for
you (not for the store) are in *italics*.

---

## Short description

*One or two sentences, shown next to the capsule. Check the character limit in the editor
(verify in Steamworks).*

Learn chess one rule at a time, then hire students to play what you have mastered. A calm
incremental game that takes you from your first pawn move to World Champion.

---

## About this game

**Learn chess by playing it, then let your academy do the work.**

Idle Gambit is an incremental game about learning chess. Every exercise is a single move on a real
board: move the rook to a marked square, find the capture, give check, escape from check, deliver
checkmate in one. Get it right and you earn Insight. Get it wrong and the game tells you why, in
plain words: bishops stay on their diagonals, the rook cannot jump over the pawn.

**What you learn.** Thirteen lessons build on each other: how the pawn, rook, bishop, knight,
queen and king move; captures; check and the three ways out of it; piece values; checkmate in one;
castling, en passant and promotion; and knight forks. Every lesson has notes with simple rules, a
diagram and a tip. Exercises are generated, so you never run out of fresh positions.

**How it automates.** Every correct answer raises your mastery of that lesson. Once you have
mastered a lesson you can hire students who solve it for you and earn Insight every second; while
the game is closed they keep working at a reduced rate. Coaches hire more students for you, an
Academy Manager buys upgrades, and the Analysis Engine solves exercises on the board by itself. You
decide when to play and when to let the academy run.

**The goal.** Your Elo rises with your Insight. Challenge eight rivals in timed matches, from Pete
the Pawn-Pusher to the World Champion, and earn a title each time: Club Rookie, Club Player,
Tournament Player, Expert, Candidate Master, Master, Grandmaster and, at the end, World Champion.
When the climb slows down, Promote: start a new run with Crowns that buy permanent advantages,
while your mastery stays with you.

---

## Features

- 13 chess lessons, from how the pawn moves to knight forks, with generated exercises and
  an explanation when you get it wrong
- A real chess rules engine: castling, en passant, promotion, check and checkmate are all exact
- Students, coaches and upgrades that automate what you have mastered
- 8 rivals and 8 titles on the way to World Champion, with timed matches (relaxed timers available)
- Promotion: a prestige layer with Crowns and 7 permanent Crown upgrades
- Offline progress: your academy keeps earning while you are away
- 21 Steam achievements
- Steam Cloud saves *(only if you configure Auto-Cloud as in `steam/cloud.md`; remove otherwise)*
- Mouse and keyboard; shortcuts for hints, notes, sound and the side panels
- Fullscreen or windowed, remembers its window size; save export and import
- No account, no ads, no internet connection needed to play

*Do not claim controller support: it is not implemented (see `steam/README.md`, Steam Deck).*

---

## Suggested genres and tags

*Steam lets you pick genres and then up to a limited number of user tags; use the ones that exist
in the tag picker (verify in Steamworks).*

- Genres: Casual, Simulation, Strategy, Indie
- Tags: Incremental, Idler, Clicker, Chess, Educational, Casual, Strategy, Singleplayer,
  Relaxing, 2D, Minimalist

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
