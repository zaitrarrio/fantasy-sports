// One-off: write sim/6B-FIXTURE.json for the chosen launch seed.
// Run: node scripts/gen-launch-fixture.ts [seed]
// Default seed: rl-launch-117 (3–2, Okafor 88' winner, Corvo scores,
// Vance 3 saves, no reds — first scanned seed with a five-goal,
// lead-changing arc; see 6B-SIM-REPORT.md).
import { writeFileSync } from "node:fs";
import { simulate } from "../src/simulate.ts";
import { deriveEvents } from "../src/events.ts";
import { launchFixture } from "./find-launch-fixture.ts";

const seed = process.argv[2] ?? "rl-launch-117";
const fixture = launchFixture();
const result = simulate(seed, fixture);
const feed = deriveEvents(seed, fixture, result);

const stat = (team: "home" | "away", id: string, key: string) =>
  result[team].athletes.find((a) => a.athleteId === id)!.stats[key] ?? 0;
const goals = (team: "home" | "away") =>
  result[team].athletes.reduce((s, a) => s + (a.stats.goals ?? 0), 0);
const reds = [...result.home.athletes, ...result.away.athletes].reduce(
  (s, a) => s + (a.stats.redCards ?? 0),
  0,
);

const doc = {
  fixtureId: fixture.id,
  seed,
  fixture,
  result,
  feed,
  selection: {
    criteria: {
      okaforGoalsAtLeast: 1,
      vanceSavesAtLeast: 2,
      scorelineOneOf: ["2-1", "1-2", "3-2", "2-3"],
      redCards: 0,
    },
    checks: {
      okaforGoals: stat("home", "okafor", "goals"),
      corvoGoals: stat("away", "tara-corvo", "goals"),
      vanceSaves: stat("away", "kira-vance", "saves"),
      brennerSaves: stat("home", "brenner", "saves"),
      scoreline: `${goals("home")}-${goals("away")}`,
      redCards: reds,
    },
  },
};

if (doc.selection.checks.okaforGoals < 1) throw new Error("seed fails: Okafor did not score");
if (doc.selection.checks.vanceSaves < 2) throw new Error("seed fails: Vance made fewer than 2 saves");
if (!["2-1", "1-2", "3-2", "2-3"].includes(doc.selection.checks.scoreline)) {
  throw new Error(`seed fails: scoreline ${doc.selection.checks.scoreline}`);
}
if (reds !== 0) throw new Error("seed fails: red cards present");

writeFileSync(new URL("../6B-FIXTURE.json", import.meta.url), JSON.stringify(doc, null, 2) + "\n");
console.log(`wrote 6B-FIXTURE.json: ${seed} ${doc.selection.checks.scoreline}, Okafor ${doc.selection.checks.okaforGoals}g, Vance ${doc.selection.checks.vanceSaves}sv`);
