import { describe, expect, it } from "vitest";
import { FINAL_LEAGUE, MILLION } from "./constants";
import { ACTIVE_PLAYER, IDLE_PLAYER, LAZY_PLAYER, formatTimeline, maxedGameS, secondSeason, simulate, type SimResult } from "./simulate";

const MIN = 60;
const HOUR = 3600;
/** SPEC §15.11: the active player's leagues end at about these minutes (target ±12 %, guarded at ±25 %). */
const LEAGUE_END_MIN = [0.92, 5.25, 13, 28, 53, 84, 122, 162];
const SEEDS = [1, 2, 3];

// Guard rails around the pacing of SPEC §15.11 (the "Measured" table there is the reference; it
// also names the targets these guards do not reach yet). Every bound sits at least 10 % away from
// the value measured on seeds 1–3. Print the timelines with
// `FACTORY_TIMELINE=1 npx vitest run src/lib/factory/simulate.test.ts --silent=false`.
function log(r: SimResult): void {
  if (process.env.FACTORY_TIMELINE) console.info(formatTimeline(r));
}

const started = performance.now();
const active = simulate(ACTIVE_PLAYER, { maxHours: 5 });
const activeWallMs = performance.now() - started;
const actives = [active, ...SEEDS.slice(1).map((seed) => simulate({ ...ACTIVE_PLAYER, seed }, { maxHours: 5 }))];
const lazies = SEEDS.map((seed) => simulate({ ...LAZY_PLAYER, seed }, { maxHours: 6.5 }));
const idles = SEEDS.map((seed) => simulate({ ...IDLE_PLAYER, seed }, { maxHours: 10 }));
const season2 = secondSeason(active);
const maxedGame = maxedGameS(active);
for (const r of [...actives, ...lazies, ...idles]) log(r);
const leagues = Array.from({ length: FINAL_LEAGUE + 1 }, (_, l) => l);

describe("pacing simulation: the active player (5 hits/s, holds the button)", () => {
  it("runs in under 20 seconds", () => {
    expect(activeWallMs).toBeLessThan(20_000);
  });

  it("the first minutes: capture at once, mate within 10 s, a purchase within 40 s, a pawn within 90 s", () => {
    expect(active.firstCaptureAt!).toBeLessThanOrEqual(1);
    expect(active.firstMateAt!).toBeLessThanOrEqual(10);
    expect(active.firstPurchaseAt!).toBeLessThanOrEqual(40);
    expect(active.firstRecruitAt!).toBeLessThanOrEqual(90);
    expect(active.firstChallengeAt!).toBeLessThanOrEqual(2.5 * MIN);
  });

  it("reaches the million between 2 h 18 and 3 h 06 (seeds 1–3; target 2 h 30 – 3 h 05)", () => {
    for (const r of actives) {
      expect(r.millionAt, `seed run ${r.profile}`).not.toBeNull();
      expect(r.millionAt!).toBeGreaterThanOrEqual(2.3 * HOUR);
      expect(r.millionAt!).toBeLessThanOrEqual(3.1 * HOUR);
      expect(r.final.mates).toBeGreaterThanOrEqual(MILLION);
    }
  });

  it("leagues end near their planned minutes (seeds 1–3, ±25 %)", () => {
    actives.forEach((r, i) => {
      for (const l of leagues) {
        const end = r.leagueEndAt[l]! / MIN;
        expect(end, `seed ${SEEDS[i]} league ${l}`).toBeGreaterThanOrEqual(LEAGUE_END_MIN[l] * 0.75);
        expect(end, `seed ${SEEDS[i]} league ${l}`).toBeLessThanOrEqual(LEAGUE_END_MIN[l] * 1.25);
      }
    });
  });

  it("every boss falls at the first try (seeds 1–3), with about a third of the clock left on average", () => {
    actives.forEach((r, i) => {
      let left = 0;
      for (const l of leagues) {
        expect(r.bossTries[l], `seed ${SEEDS[i]} league ${l}`).toBe(1);
        expect(r.bossClockLeft[l]!, `seed ${SEEDS[i]} league ${l}`).toBeGreaterThanOrEqual(0.1);
        expect(r.bossClockLeft[l]!, `seed ${SEEDS[i]} league ${l}`).toBeLessThanOrEqual(0.8);
        left += r.bossClockLeft[l]!;
      }
      expect(left / leagues.length).toBeGreaterThanOrEqual(0.25);
      expect(left / leagues.length).toBeLessThanOrEqual(0.55);
    });
  });

  it("buys at least 2.5 levels a minute in every league and never waits 2.6 min for an affordable one", () => {
    actives.forEach((r, i) => {
      for (const l of leagues) expect(r.purchasesPerMinute[l], `seed ${SEEDS[i]} league ${l}`).toBeGreaterThanOrEqual(2.5);
      expect(r.longestUnaffordableS, `seed ${SEEDS[i]}`).toBeLessThanOrEqual(155);
    });
  });

  it("games last 1.8–8 s, the hand keeps a fifth to a half of the damage from league 1 on", () => {
    actives.forEach((r, i) => {
      for (const l of leagues) {
        // Target 2–8 s in every league.
        expect(r.avgGameS[l]!, `seed ${SEEDS[i]} league ${l}`).toBeGreaterThanOrEqual(1.8);
        expect(r.avgGameS[l]!, `seed ${SEEDS[i]} league ${l}`).toBeLessThanOrEqual(8);
        // Target 25–50 % from league 1 on.
        if (l >= 1) {
          expect(r.handShare[l]!, `seed ${SEEDS[i]} league ${l}`).toBeGreaterThanOrEqual(0.2);
          expect(r.handShare[l]!, `seed ${SEEDS[i]} league ${l}`).toBeLessThanOrEqual(0.55);
        }
      }
    });
  });

  it("with the whole tree bought a game in the Hall of Fame still lasts 0.6 s", () => {
    expect(maxedGame).not.toBeNull();
    expect(maxedGame!).toBeGreaterThanOrEqual(0.6);
  });

  it("pieces take a few hand hits at a league's start, and no more by its end", () => {
    actives.forEach((r, i) => {
      for (const l of leagues) {
        const hits = r.hitsToCapture[l]!;
        // Target near 2/5/8/14, at most 3/7/11/19.
        const most = [4, 9, 15, 25];
        hits.start.forEach((h, k) => expect(h, `seed ${SEEDS[i]} league ${l} piece ${k}`).toBeLessThanOrEqual(most[k]));
        expect(hits.start[3], `seed ${SEEDS[i]} league ${l} queen`).toBeGreaterThanOrEqual(l === 0 ? 1 : 7);
        if (l >= 1) expect(hits.end[3], `seed ${SEEDS[i]} league ${l} queen at the end`).toBeLessThanOrEqual(hits.start[3] + 3);
      }
    });
  });

  it("an Immortal comes at most every 2 minutes on average in every league (seeds 1–3)", () => {
    for (const l of leagues) {
      const gaps = actives.map((r) => r.immortalEveryS[l] ?? Infinity);
      expect(gaps.reduce((a, b) => a + b, 0) / gaps.length, `league ${l}`).toBeGreaterThanOrEqual(2 * MIN);
    }
  });

  it("season 2 takes at most 55 % of season 1", () => {
    expect(season2.millionAt).not.toBeNull();
    expect(season2.millionAt! / active.millionAt!).toBeLessThanOrEqual(0.55);
  });
});

describe("pacing simulation: the lazy player (1 hit/s) and the idle player (no hand after league 1)", () => {
  it("the lazy player reaches the million within 5 h 30 with at most 3 tries per boss (seeds 1–3)", () => {
    lazies.forEach((r, i) => {
      expect(r.millionAt, `seed ${SEEDS[i]}`).not.toBeNull();
      expect(r.millionAt!).toBeLessThanOrEqual(5.5 * HOUR);
      expect(r.millionAt!).toBeGreaterThan(active.millionAt!);
      for (const l of leagues) expect(r.bossTries[l], `seed ${SEEDS[i]} league ${l}`).toBeLessThanOrEqual(3);
    });
  });

  it("the idle player reaches the million within 9 hours with at most 4 tries per boss (seeds 1–3)", () => {
    idles.forEach((r, i) => {
      expect(r.millionAt, `seed ${SEEDS[i]}`).not.toBeNull();
      expect(r.millionAt!).toBeLessThanOrEqual(9 * HOUR);
      for (const l of leagues) expect(r.bossTries[l], `seed ${SEEDS[i]} league ${l}`).toBeLessThanOrEqual(4);
      expect(r.longestUnaffordableS).toBeLessThanOrEqual(10 * MIN);
      // After league 1 only the Ghost Hand clicks: the army does most of the damage.
      for (let l = 3; l <= FINAL_LEAGUE; l++) expect(r.handShare[l]!, `seed ${SEEDS[i]} league ${l}`).toBeLessThan(0.6);
    });
  });
});

describe("simulate", () => {
  it("is deterministic for a profile and its seed", () => {
    const a = simulate(LAZY_PLAYER, { maxHours: 0.05 });
    const b = simulate(LAZY_PLAYER, { maxHours: 0.05 });
    expect(a.final).toEqual(b.final);
    expect(a.nodeBuys).toEqual(b.nodeBuys);
    expect(formatTimeline(a)).toContain("lazy:");
  });

  it("goes on from a given state", () => {
    const from = active.final;
    const more = simulate(ACTIVE_PLAYER, { from, maxHours: 0.02 });
    expect(more.final.stats.timePlayedMs).toBeGreaterThan(from.stats.timePlayedMs);
  });
});
