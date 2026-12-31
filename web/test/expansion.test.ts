import test from "node:test";
import assert from "node:assert/strict";
import * as L from "../src/lib/league.ts";
import { reel } from "../src/lib/highlights.ts";
import { castOf, sceneFor } from "../src/watch/plays.ts";
import { kitOf } from "../src/watch/looks.ts";
import { simulate } from "../../sim/src/index.ts";

test("A player cannot be drafted into a different league", () => {
  const seen = new Set<string>();
  for (const sport of L.sports) {
    const l = L.newLeague(sport, "division", "A");
    for (const id of L.pool(sport)) {
      assert.ok(!seen.has(id));
      seen.add(id);
      for (const other of L.sports.filter((s) => s !== sport))
        assert.ok(L.pickProblem(l, L.onClock(l)!, L.pool(other)[0]));
    }
  }
  assert.equal(seen.size, 124);
});
test("Basketball play ledger matches points, box scores and deterministic replays", () => {
  for (let k = 0; k < 30; k++) {
    const { results, fx } = L.weekResults(
      "basketball",
      "court" + k,
      (k % 10) + 1,
    );
    results.forEach((result, i) => {
      assert.deepEqual(result, simulate(result.seed, fx[i]));
      const plays = result.plays!;
      const final = plays.at(-1)!.score;
      assert.notEqual(final[0], final[1]);
      const credit = new Map<string, number>();
      for (const p of plays)
        for (const [id, n] of p.credits)
          credit.set(id, (credit.get(id) ?? 0) + n);
      [result.home, result.away].forEach((team, index) => {
        assert.equal(
          team.athletes.reduce((n, a) => n + a.stats.points, 0),
          final[index],
        );
        for (const a of team.athletes) {
          assert.equal(L.fmt(credit.get(a.athleteId) ?? 0), L.fmt(a.fp));
          assert.equal(
            L.fmt(
              L.breakdown(a.athleteId, a).reduce((n, r) => n + r.points, 0),
            ),
            L.fmt(a.fp),
          );
        }
      });
    });
  }
});
test("Men's football uses the football engine, kits and stadium choreography", () => {
  const l = L.newLeague("gridiron", "first", "Blue");
  const r = reel(l.sport, l.seed, 1, 0),
    cast = castOf(r);
  assert.ok(kitOf(r.clubs[0], false).helmet);
  assert.ok(kitOf(r.clubs[1], true).num);
  assert.ok(r.squads.flat().every((id) => id.startsWith("grid-")));
  for (const h of r.moments)
    assert.ok(
      sceneFor(h, r, cast).frames.every((f) => f.every(Number.isFinite)),
    );
});
