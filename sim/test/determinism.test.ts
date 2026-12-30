import { test } from "node:test";
import assert from "node:assert/strict";
import { simulate } from "../src/simulate.ts";
import type { Fixture } from "../src/types.ts";

function footballFixture(): Fixture {
  const side = (teamId: string, prefix: string) => ({
    teamId,
    athletes: [
      { id: `${prefix}-qb`, position: "QB", rating: 84 },
      { id: `${prefix}-rb`, position: "RB", rating: 88 },
      { id: `${prefix}-wr1`, position: "WR", rating: 82 },
      { id: `${prefix}-wr2`, position: "WR", rating: 78 },
      { id: `${prefix}-te`, position: "TE", rating: 76 },
      { id: `${prefix}-lb`, position: "LB", rating: 80 },
      { id: `${prefix}-dl`, position: "DL", rating: 77 },
    ],
  });
  return { id: "fx-det-1", sport: "football", home: side("home-team", "h"), away: side("away-team", "a") };
}

function soccerFixture(): Fixture {
  const side = (teamId: string, prefix: string) => ({
    teamId,
    athletes: [
      { id: `${prefix}-gk`, position: "GK", rating: 83 },
      ...[1, 2, 3, 4].map((n) => ({ id: `${prefix}-df${n}`, position: "DF", rating: 80 })),
      ...[1, 2, 3, 4].map((n) => ({ id: `${prefix}-mf${n}`, position: "MF", rating: 82 })),
      ...[1, 2].map((n) => ({ id: `${prefix}-fw${n}`, position: "FWD", rating: 86 })),
    ],
  });
  return { id: "fx-det-2", sport: "soccer", home: side("home-team", "h"), away: side("away-team", "a") };
}

test("football: same inputs produce byte-identical JSON across repeated runs", () => {
  const runs = new Set<string>();
  for (let i = 0; i < 5; i++) {
    runs.add(JSON.stringify(simulate("seed-alpha", footballFixture(), { home: ["break-the-smoke"] })));
  }
  assert.equal(runs.size, 1);
});

test("soccer: same inputs produce byte-identical JSON across repeated runs", () => {
  const runs = new Set<string>();
  for (let i = 0; i < 5; i++) {
    runs.add(JSON.stringify(simulate("seed-alpha", soccerFixture(), { away: ["press-higher", "shoot-early"] })));
  }
  assert.equal(runs.size, 1);
});

test("a different seed produces a different result", () => {
  const a = JSON.stringify(simulate("seed-alpha", footballFixture()));
  const b = JSON.stringify(simulate("seed-b", footballFixture()));
  assert.notEqual(a, b);
  const c = JSON.stringify(simulate("seed-alpha", soccerFixture()));
  const d = JSON.stringify(simulate("seed-b", soccerFixture()));
  assert.notEqual(c, d);
});

test("lineup order does not change the result (streams are per-athlete)", () => {
  const fx = footballFixture();
  const shuffled: Fixture = {
    ...fx,
    home: { ...fx.home, athletes: [...fx.home.athletes].reverse() },
    away: { ...fx.away, athletes: [...fx.away.athletes].reverse() },
  };
  assert.equal(JSON.stringify(simulate("seed-alpha", fx)), JSON.stringify(simulate("seed-alpha", shuffled)));
});

test("a director instruction changes the output and is reported as applied", () => {
  const plain = simulate("seed-alpha", footballFixture());
  const directed = simulate("seed-alpha", footballFixture(), { home: ["break-the-smoke"] });
  assert.notEqual(JSON.stringify(plain), JSON.stringify(directed));
  assert.deepEqual(directed.directorApplied.home, ["break-the-smoke"]);
  assert.deepEqual(plain.directorApplied.home, []);
});

test("soccer: goals and conceded mirror across the two teams", () => {
  const r = simulate("seed-gamma", soccerFixture());
  const goalsOf = (t: typeof r.home) => t.athletes.reduce((s, a) => s + (a.stats.goals ?? 0), 0);
  const concededOf = (t: typeof r.home) => t.athletes.find((a) => a.position === "GK")!.stats.goalsConceded;
  assert.equal(goalsOf(r.home), concededOf(r.away));
  assert.equal(goalsOf(r.away), concededOf(r.home));
});

test("a lineup listing the same athlete twice is rejected", () => {
  const fx = footballFixture();
  const dup: Fixture = {
    ...fx,
    home: { ...fx.home, athletes: [...fx.home.athletes, fx.home.athletes[0]] },
  };
  assert.throws(() => simulate("seed-alpha", dup), /more than once/);
});

test("results carry the seed and fixture id, and totals equal the athlete sum", () => {
  const r = simulate("seed-alpha", soccerFixture());
  assert.equal(r.seed, "seed-alpha");
  assert.equal(r.fixtureId, "fx-det-2");
  for (const team of [r.home, r.away]) {
    const sum = Math.round(team.athletes.reduce((s, a) => s + a.fp, 0) * 100) / 100;
    assert.equal(team.totalFp, sum);
  }
});
