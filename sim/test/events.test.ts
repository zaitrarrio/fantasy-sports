// Session 6B.1 — event feed tests.
//
// Three guarantees, in order of importance:
//   1. REGRESSION: simulate() output is byte-identical to the pre-6B
//      snapshot (test/fixtures/pre-6b-snapshot.json, captured from the
//      unmodified sim before any 6B code existed). The event feed must not
//      move the sim by one byte.
//   2. DETERMINISM: same (seed, fixture, result) -> byte-identical feed.
//   3. MECHANICAL TRACE: every event traces to the FixtureResult —
//      per-athlete goal/assist/save/card sums equal the stat lines, the
//      scoreline matches goalsConceded/cleanSheet, minutes respect the
//      minutes stat, and sum(fpDelta) + appearance == athlete fp.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { simulate } from "../src/simulate.ts";
import { deriveEvents, appearancePoints, type MatchFeed } from "../src/events.ts";
import { ATHLETES } from "../src/canon/canon.ts";
import { SOCCER_SCORING } from "../src/scoring/score.ts";
import { mulberry32, hashSeedString, splitmix32 } from "../src/rng.ts";
import type { Fixture, FixtureResult } from "../src/types.ts";

const ALLOWED_TYPES = new Set(["kickoff", "goal", "save", "yellowCard", "redCard", "halftime", "fulltime"]);

function soccerFixture11(id: string): Fixture {
  const side = (teamId: string, prefix: string) => ({
    teamId,
    athletes: [
      { id: `${prefix}-gk`, position: "GK", rating: 83 },
      ...[1, 2, 3, 4].map((n) => ({ id: `${prefix}-df${n}`, position: "DF", rating: 80 })),
      ...[1, 2, 3, 4].map((n) => ({ id: `${prefix}-mf${n}`, position: "MF", rating: 82 })),
      ...[1, 2].map((n) => ({ id: `${prefix}-fw${n}`, position: "FWD", rating: 86 })),
    ],
  });
  return { id, sport: "soccer", home: side("home-team", "h"), away: side("away-team", "a") };
}

function soccerFixture7(id: string, rng: () => number, pool: { id: string; position: string; rating: number }[]): Fixture {
  const used = new Set<string>();
  const draw = (teamId: string): Fixture["home"] => {
    const athletes: Fixture["home"]["athletes"] = [];
    for (const [pos, count] of [["GK", 1], ["DF", 2], ["MF", 2], ["FWD", 2]] as [string, number][]) {
      for (let k = 0; k < count; k++) {
        const opts = pool.filter((p) => p.position === pos && !used.has(p.id));
        const pick = opts[Math.floor(rng() * opts.length)];
        used.add(pick.id);
        athletes.push(pick);
      }
    }
    return { teamId, athletes };
  };
  return { id, sport: "soccer", home: draw("home-team"), away: draw("away-team") };
}

function pool7(): { id: string; position: string; rating: number }[] {
  const rng = mulberry32(splitmix32(hashSeedString("events-test-pool")));
  const pool: { id: string; position: string; rating: number }[] = [];
  for (const [pos, n] of [["GK", 4], ["DF", 8], ["MF", 8], ["FWD", 6]] as [string, number][]) {
    for (let i = 0; i < n; i++) pool.push({ id: `pool-${pos.toLowerCase()}${i}`, position: pos, rating: 62 + Math.floor(rng() * 33) });
  }
  return pool;
}

// ---- Mechanical trace: every event must be implied by the stat lines. ----
function assertFeedTraces(feed: MatchFeed, result: FixtureResult, fixture: Fixture): void {
  assert.equal(feed.fixtureId, fixture.id);
  assert.equal(feed.seed, result.seed);
  assert.equal(feed.sport, "soccer");
  const events = feed.events;

  // Ordering: sequence == index; chronological by (minute, stoppage), with
  // halftime/fulltime sorting after same-minute events (stoppage treated as 99).
  events.forEach((e, i) => assert.equal(e.sequence, i, `sequence must equal index (event ${i})`));
  const keyOf = (e: (typeof events)[number]) => {
    const stop = e.type === "halftime" || e.type === "fulltime" ? 99 : (e.stoppage ?? 0);
    return e.minute * 100 + stop;
  };
  for (let i = 1; i < events.length; i++) {
    assert.ok(keyOf(events[i]) >= keyOf(events[i - 1]), `events out of order at index ${i}`);
  }

  // Structural markers: exactly one each, in the right places.
  assert.equal(events.filter((e) => e.type === "kickoff").length, 1);
  assert.equal(events.filter((e) => e.type === "halftime").length, 1);
  assert.equal(events.filter((e) => e.type === "fulltime").length, 1);
  assert.equal(events[0].type, "kickoff");
  assert.equal(events[0].minute, 0);
  assert.equal(events[events.length - 1].type, "fulltime");
  assert.equal(events[events.length - 1].minute, 90);
  const ht = events.find((e) => e.type === "halftime")!;
  assert.equal(ht.minute, 45);
  assert.ok(events.every((e) => e.minute <= 45 || e.sequence > ht.sequence), "halftime must follow all first-half events");
  assert.ok(events.every((e) => e.minute > 45 || e.sequence < ht.sequence || e.type === "halftime"), "no second-half event before halftime");
  for (const e of events) {
    assert.ok(ALLOWED_TYPES.has(e.type), `unknown event type ${e.type}`);
    if (e.stoppage !== undefined) {
      assert.ok(e.minute === 45 || e.minute === 90, "stoppage only past 45 or 90");
      assert.ok(e.stoppage > 0 && e.stoppage <= 5);
    }
    if (e.type === "kickoff" || e.type === "halftime" || e.type === "fulltime") {
      assert.equal(e.teamId, null);
      assert.deepEqual(e.fpDelta, e.type === "fulltime" ? e.fpDelta : {});
    }
  }

  const teamOf = new Map<string, string>();
  const posOf = new Map<string, string>();
  const statsOf = new Map<string, Record<string, number>>();
  for (const [team, lineup] of [[result.home, fixture.home], [result.away, fixture.away]] as const) {
    for (const a of team.athletes) {
      teamOf.set(a.athleteId, team.teamId);
      statsOf.set(a.athleteId, a.stats);
    }
    for (const a of lineup.athletes) posOf.set(a.id, a.position);
  }
  const windowOf = (id: string): [number, number] => {
    const m = statsOf.get(id)!.minutes ?? 0;
    return m >= 90 ? [1, 90] : [91 - m, 90];
  };
  const redKeyOf = new Map<string, { key: number; sequence: number }>();
  for (const e of events) {
    if (e.type === "redCard" && e.athleteId) {
      const k = { key: e.minute * 100 + (e.stoppage ?? 0), sequence: e.sequence };
      const prev = redKeyOf.get(e.athleteId);
      if (!prev || k.key < prev.key) redKeyOf.set(e.athleteId, k);
    }
  }
  const afterRed = (id: string, e: (typeof events)[number]): boolean => {
    const red = redKeyOf.get(id);
    if (!red) return false;
    const k = e.minute * 100 + (e.stoppage ?? 0);
    return k > red.key || (k === red.key && e.sequence > red.sequence);
  };

  // Per-athlete counts must equal the stat lines exactly.
  const count = (type: string, id: string, field: "athleteId" | "assisterId" = "athleteId") =>
    events.filter((e) => e.type === type && e[field] === id).length;
  for (const [id, s] of statsOf) {
    assert.equal(count("goal", id), s.goals ?? 0, `${id}: goal events != goals stat`);
    assert.equal(count("goal", id, "assisterId"), s.assists ?? 0, `${id}: assist events != assists stat`);
    assert.equal(count("save", id), s.saves ?? 0, `${id}: save events != saves stat`);
    assert.equal(count("yellowCard", id), s.yellowCards ?? 0, `${id}: yellow events != yellowCards stat`);
    assert.equal(count("redCard", id), s.redCards ?? 0, `${id}: red events != redCards stat`);
    // Minutes: every event for this athlete inside their playing window,
    // and never after their sending-off.
    const [lo, hi] = windowOf(id);
    for (const e of events.filter((x) => x.athleteId === id && x.type !== "kickoff")) {
      assert.ok(e.minute >= lo && e.minute <= hi, `${id}: event at ${e.minute}' outside playing window [${lo}, ${hi}]`);
      assert.ok(!(e.type !== "redCard" && afterRed(id, e)), `${id}: event after their red card`);
    }
  }

  // Goals: scorer/assister distinct, assister on the pitch at that minute,
  // unassisted goals == goals - assists per team; opponent GK named.
  for (const e of events.filter((x) => x.type === "goal")) {
    assert.equal(e.teamId, teamOf.get(e.athleteId!));
    assert.notEqual(e.assisterId, e.athleteId, "a goal cannot be assisted by its scorer");
    if (e.assisterId) {
      assert.equal(teamOf.get(e.assisterId), e.teamId, "assister must be on the scoring team");
      const [lo, hi] = windowOf(e.assisterId);
      assert.ok(e.minute >= lo && e.minute <= hi, "assister was not on the pitch at the goal minute");
      assert.ok(!afterRed(e.assisterId, e), "assister was sent off before the goal");
    }
    const oppLineup = e.teamId === fixture.home.teamId ? fixture.away : fixture.home;
    const oppGk = oppLineup.athletes.find((a) => a.position === "GK");
    assert.equal(e.opponentGkId, oppGk?.id, "goal must name the conceding GK");
  }
  for (const [team, opp] of [[result.home, result.away], [result.away, result.home]] as const) {
    const teamGoals = team.athletes.reduce((s, a) => s + (a.stats.goals ?? 0), 0);
    const teamAssists = team.athletes.reduce((s, a) => s + (a.stats.assists ?? 0), 0);
    const goalEvents = events.filter((e) => e.type === "goal" && e.teamId === team.teamId);
    assert.equal(goalEvents.length, teamGoals);
    assert.equal(goalEvents.filter((e) => !e.assisterId).length, teamGoals - teamAssists, "unassisted goals must equal goals minus assists");
    assert.equal(feed.homeScore, result.home.athletes.reduce((s, a) => s + (a.stats.goals ?? 0), 0));
    assert.equal(feed.awayScore, result.away.athletes.reduce((s, a) => s + (a.stats.goals ?? 0), 0));
    // Scoreline consistency: every athlete's goalsConceded == opponent goals,
    // cleanSheet == 1 iff the opponent scored 0.
    const oppGoals = opp.athletes.reduce((s, a) => s + (a.stats.goals ?? 0), 0);
    for (const a of team.athletes) {
      assert.equal(a.stats.goalsConceded, oppGoals, `${a.athleteId}: goalsConceded != opponent goals`);
      assert.equal(a.stats.cleanSheet, oppGoals === 0 ? 1 : 0, `${a.athleteId}: cleanSheet inconsistent with scoreline`);
    }
  }

  // Saves: only the GK, never a named shooter; +1 FP only on the 3rd/6th/...
  // save in chronological order.
  const saveSeen = new Map<string, number>();
  for (const e of events) {
    if (e.type !== "save") continue;
    assert.equal(posOf.get(e.athleteId!), "GK", "only a GK can make a save event");
    assert.equal(e.assisterId, undefined, "a save must not name a shooter — the stat lines do not say who shot");
    assert.equal(e.opponentGkId, undefined);
    const n = (saveSeen.get(e.athleteId!) ?? 0) + 1;
    saveSeen.set(e.athleteId!, n);
    assert.equal(
      e.fpDelta[e.athleteId!] ?? 0,
      n % SOCCER_SCORING.saves.perSaves === 0 ? SOCCER_SCORING.saves.points : 0,
      `${e.athleteId}: save #${n} FP wrong`,
    );
  }

  // Fulltime carries the team-level FP (clean sheet + conceded); nothing else does.
  const ft = events.find((e) => e.type === "fulltime")!;
  const expectedFt: Record<string, number> = {};
  for (const team of [result.home, result.away]) {
    for (const a of team.athletes) {
      let d = 0;
      if ((a.stats.cleanSheet ?? 0) === 1) d += SOCCER_SCORING.cleanSheetByPosition[a.position] ?? 0;
      if (SOCCER_SCORING.conceded.appliesTo.includes(a.position)) {
        d += Math.floor((a.stats.goalsConceded ?? 0) / SOCCER_SCORING.conceded.perGoals) * SOCCER_SCORING.conceded.points;
      }
      if (d !== 0) expectedFt[a.athleteId] = d;
    }
  }
  assert.deepEqual(ft.fpDelta, expectedFt, "fulltime fpDelta must be exactly the clean-sheet/conceded FP");

  // FP trace: sum(fpDelta over all events) + appearance == athlete fp.
  const fpSum = new Map<string, number>();
  for (const e of events) {
    for (const [id, d] of Object.entries(e.fpDelta)) fpSum.set(id, (fpSum.get(id) ?? 0) + d);
  }
  for (const team of [result.home, result.away]) {
    for (const a of team.athletes) {
      const expect = Math.round(((fpSum.get(a.athleteId) ?? 0) + appearancePoints(a.stats.minutes ?? 0)) * 100) / 100;
      assert.equal(expect, a.fp, `${a.athleteId}: event FP + appearance != stat-line fp`);
    }
  }
}

// ---- Regression: FixtureResult byte-identical to the pre-6B snapshot. ----
test("regression: simulate() output is byte-identical to the pre-6B snapshot (50 fixtures)", () => {
  const snapshot = JSON.parse(readFileSync(new URL("./fixtures/pre-6b-snapshot.json", import.meta.url), "utf8")) as {
    seed: string;
    fixture: Fixture;
    director?: { home?: string[]; away?: string[] };
    result: FixtureResult;
  }[];
  assert.equal(snapshot.length, 50);
  for (const entry of snapshot) {
    const now = simulate(entry.seed, entry.fixture, entry.director);
    assert.equal(
      JSON.stringify(now),
      JSON.stringify(entry.result),
      `FixtureResult changed for ${entry.fixture.id} (seed ${entry.seed}) — the event feed must not move the sim`,
    );
  }
});

// ---- Determinism of the feed itself. ----
test("feed determinism: same inputs produce byte-identical feeds across re-runs", () => {
  const fx = soccerFixture11("fx-ev-det");
  const result = simulate("seed-ev-alpha", fx, { home: ["press-higher"] });
  const feeds = new Set<string>();
  for (let i = 0; i < 5; i++) feeds.add(JSON.stringify(deriveEvents("seed-ev-alpha", fx, result, { home: ["press-higher"] })));
  assert.equal(feeds.size, 1);
  // deriveEvents must not mutate the result it read.
  assert.equal(JSON.stringify(result), JSON.stringify(simulate("seed-ev-alpha", fx, { home: ["press-higher"] })));
});

test("feed determinism: a different seed produces a different feed", () => {
  const fx = soccerFixture11("fx-ev-det2");
  const a = deriveEvents("seed-ev-alpha", fx, simulate("seed-ev-alpha", fx));
  const b = deriveEvents("seed-ev-beta", fx, simulate("seed-ev-beta", fx));
  assert.notEqual(JSON.stringify(a), JSON.stringify(b));
});

// ---- Mechanical trace over 100 seeded soccer fixtures. ----
test("consistency: the feed traces mechanically to the stat lines over 100 seeded fixtures", () => {
  const p = pool7();
  for (let i = 0; i < 50; i++) {
    const fx = soccerFixture11(`events-100-11-${i}`);
    const seed = `events-100-seed-${i}`;
    const result = simulate(seed, fx, i % 3 === 0 ? { home: ["press-higher"], away: ["shoot-early"] } : undefined);
    assertFeedTraces(deriveEvents(seed, fx, result), result, fx);
  }
  for (let i = 0; i < 50; i++) {
    const rng = mulberry32(splitmix32(hashSeedString(`events-100-7-lineup-${i}`)));
    const fx = soccerFixture7(`events-100-7-${i}`, rng, p);
    const seed = `events-100-7-seed-${i}`;
    const result = simulate(seed, fx);
    assertFeedTraces(deriveEvents(seed, fx, result), result, fx);
  }
});

// ---- Guards: the feed refuses inputs it cannot express honestly. ----
test("deriveEvents throws for football fixtures (soccer-only in 6B)", () => {
  const fx: Fixture = {
    id: "fx-ev-fb",
    sport: "football",
    home: { teamId: "home-team", athletes: [{ id: "h-qb", position: "QB", rating: 84 }] },
    away: { teamId: "away-team", athletes: [{ id: "a-qb", position: "QB", rating: 84 }] },
  };
  const result = simulate("seed-ev-fb", fx);
  assert.throws(() => deriveEvents("seed-ev-fb", fx, result), /soccer-only/);
});

test("deriveEvents throws on a seed or fixture mismatch with the result", () => {
  const fx = soccerFixture11("fx-ev-mm");
  const result = simulate("seed-ev-mm", fx);
  assert.throws(() => deriveEvents("other-seed", fx, result), /seed mismatch/);
  const other = soccerFixture11("fx-ev-mm-other");
  assert.throws(() => deriveEvents("seed-ev-mm", other, result), /fixture mismatch/);
});

// ---- Launch fixture: the recorded seed reproduces the recorded feed. ----
test("launch fixture: 6B-FIXTURE.json reproduces from the registry + seed", () => {
  const doc = JSON.parse(readFileSync(new URL("../6B-FIXTURE.json", import.meta.url), "utf8"));
  assert.equal(doc.fixtureId, "rose-league-launch-01");
  assert.equal(doc.seed, "rl-launch-117");
  const byId = new Map(ATHLETES.map((a) => [a.id, a]));
  for (const side of [doc.fixture.home, doc.fixture.away]) {
    for (const a of side.athletes) {
      const canon = byId.get(a.id)!;
      assert.equal(a.position, canon.position, `${a.id}: position must match the registry`);
      assert.equal(a.rating, canon.rating, `${a.id}: rating must match the registry`);
    }
  }
  const result = simulate(doc.seed, doc.fixture);
  assert.equal(JSON.stringify(result), JSON.stringify(doc.result), "launch FixtureResult must reproduce from the seed");
  const feed = deriveEvents(doc.seed, doc.fixture, result);
  assert.equal(JSON.stringify(feed), JSON.stringify(doc.feed), "launch feed must reproduce from the seed");
  // The brief's criteria, re-checked from the reproduced result.
  const stat = (team: "home" | "away", id: string, key: string) =>
    result[team].athletes.find((a) => a.athleteId === id)!.stats[key] ?? 0;
  assert.ok(stat("home", "okafor", "goals") >= 1, "Okafor must score");
  assert.ok(stat("away", "kira-vance", "saves") >= 2, "Vance must make at least 2 saves");
  assert.ok(["2-1", "1-2", "3-2", "2-3"].includes(`${feed.homeScore}-${feed.awayScore}`), "scoreline must be 2–1 or 3–2 either way");
  assert.equal(
    [...result.home.athletes, ...result.away.athletes].reduce((s, a) => s + (a.stats.redCards ?? 0), 0),
    0,
    "no red cards",
  );
  assertFeedTraces(feed, result, doc.fixture);
});
