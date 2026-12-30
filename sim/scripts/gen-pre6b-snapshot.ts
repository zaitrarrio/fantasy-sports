// One-off generator for the pre-6B regression snapshot.
// Run BEFORE any 6B change: `node scripts/gen-pre6b-snapshot.ts`.
// Captures FixtureResult JSON for a fixed set of seeded fixtures (both
// sports, with and without director instructions) so events.test.ts can
// prove the sim output is byte-identical after the 6B event feed lands.
// The fixture/seed list below is frozen: do not extend it, or the
// regression test loses its meaning. If the sim model ever changes
// deliberately, regenerate and record the reason in 6B-SIM-REPORT.md.
import { writeFileSync } from "node:fs";
import { mulberry32, hashSeedString, splitmix32 } from "../src/rng.ts";
import { simulate } from "../src/simulate.ts";
import type { Fixture } from "../src/types.ts";

interface Entry {
  seed: string;
  fixture: Fixture;
  director?: { home?: string[]; away?: string[] };
  result: ReturnType<typeof simulate>;
}

function soccerSide(teamId: string, prefix: string): Fixture["home"] {
  return {
    teamId,
    athletes: [
      { id: `${prefix}-gk`, position: "GK", rating: 83 },
      ...[1, 2, 3, 4].map((n) => ({ id: `${prefix}-df${n}`, position: "DF", rating: 80 })),
      ...[1, 2, 3, 4].map((n) => ({ id: `${prefix}-mf${n}`, position: "MF", rating: 82 })),
      ...[1, 2].map((n) => ({ id: `${prefix}-fw${n}`, position: "FWD", rating: 86 })),
    ],
  };
}

function footballSide(teamId: string, prefix: string): Fixture["home"] {
  return {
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
  };
}

const entries: Entry[] = [];

// Fixed seeds, fixed lineups: 25 soccer + 15 football.
for (let i = 0; i < 25; i++) {
  const fixture: Fixture = {
    id: `pre6b-soccer-${i}`,
    sport: "soccer",
    home: soccerSide("home-team", "h"),
    away: soccerSide("away-team", "a"),
  };
  const director =
    i % 5 === 0 ? { home: ["press-higher"], away: ["shoot-early"] } : i % 5 === 1 ? { away: ["park-the-bus"] } : undefined;
  entries.push({ seed: `pre6b-seed-${i}`, fixture, director, result: simulate(`pre6b-seed-${i}`, fixture, director) });
}
for (let i = 0; i < 15; i++) {
  const fixture: Fixture = {
    id: `pre6b-football-${i}`,
    sport: "football",
    home: footballSide("home-team", "h"),
    away: footballSide("away-team", "a"),
  };
  const director = i % 4 === 0 ? { home: ["break-the-smoke"] } : undefined;
  entries.push({ seed: `pre6b-fb-seed-${i}`, fixture, director, result: simulate(`pre6b-fb-seed-${i}`, fixture, director) });
}

// 10 soccer fixtures with randomized 7-a-side lineups (launch-fixture shape),
// ratings drawn from a seeded pool — covers the small-lineup path.
const poolRng = mulberry32(splitmix32(hashSeedString("pre6b-pool")));
const pool: { id: string; position: string; rating: number }[] = [];
for (const [pos, n] of [["GK", 4], ["DF", 8], ["MF", 8], ["FWD", 6]] as [string, number][]) {
  for (let i = 0; i < n; i++) pool.push({ id: `pool-${pos.toLowerCase()}${i}`, position: pos, rating: 62 + Math.floor(poolRng() * 33) });
}
for (let i = 0; i < 10; i++) {
  const rng = mulberry32(splitmix32(hashSeedString(`pre6b-rand-${i}`)));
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
  const fixture: Fixture = { id: `pre6b-rand-soccer-${i}`, sport: "soccer", home: draw("home-team"), away: draw("away-team") };
  entries.push({ seed: `pre6b-rand-seed-${i}`, fixture, result: simulate(`pre6b-rand-seed-${i}`, fixture) });
}

writeFileSync(
  new URL("../test/fixtures/pre-6b-snapshot.json", import.meta.url),
  JSON.stringify(entries, null, 2) + "\n",
);
console.log(`wrote ${entries.length} snapshot entries`);
