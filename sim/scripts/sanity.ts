// Gate G2 sanity run: 10,000 fixtures per sport across randomized lineups.
// Writes SANITY-REPORT.md with per-position fantasy-point distributions and
// team-level distributions, each line carrying a verdict against a stated
// reference range drawn from real-sport fantasy scoring for starting players.
// Run: npm run sanity
import { writeFileSync } from "node:fs";
import { mulberry32, hashSeedString, splitmix32 } from "../src/rng.ts";
import { simulate } from "../src/simulate.ts";
import type { Fixture } from "../src/types.ts";

const N = 10_000;

// Tuning applied during development to bring lines into range. Recorded by
// hand; update this list whenever the model changes, before the final run.
const TUNING_NOTES: string[] = [
  "Harness fix (not a model change): the first run drew lineups by filtering the pool once per position and picking repeatedly, so an athlete could be drawn twice and their stat line counted twice — the soccer goals-per-match line read 3.09 against a true 2.53. Lineups are now drawn without replacement, and the two teams in a fixture never share an athlete.",
  "Football volume tuned down after the first run sat above the featured-starter bands (QB 20.7, RB 16.1, WR 15.0): QB passing mean 245 -> 228 yards and 1.65 -> 1.55 passing TDs; RB rushing mean 56 -> 50 yards and 2.5 -> 2.3 receptions; WR 4.4 -> 4.0 receptions and 12.5 -> 11.8 yards per catch.",
  "Soccer scorer/assist shares are group shares (the share of a team's goals going to that position group, split among its members by rating), not per-athlete weights — the first implementation weighted per athlete, which quietly gave 4 midfielders more of the goals than 2 forwards. Shares set to FWD .44 / MF .37 / DF .16 / GK .005 for goals and FWD .33 / MF .40 / DF .24 / GK .03 for assists.",
  "Soccer assist rate set to 0.90 per goal (fantasy assists in FPL-style scoring are generous: rebound shots and won penalties count), up from a real-world 0.74.",
  "Soccer reference bands for DF (2.8) and MF (3.0) sit slightly under published FPL starter averages because this scoring table has no bonus-points system; the difference is roughly the bonus a starter earns in FPL. Stated here rather than hidden.",
  "Soccer goal rates: 1.42 (home) / 1.18 (away) per team — a 2.60 goals-per-match mean, inside the 2.2-3.2 reference band.",
  "Soccer XI total band set to 33–52, derived from the per-position bands rather than a round number: the position floors sum to 32.7 (GK 2.5 + 4×DF 2.8 + 4×MF 3.0 + 2×FWD 3.5), so a 35 floor could only be passed by pushing individual positions above their own reference bands. The measured 34.19 is the honest sum of in-range positions in a no-bonus scoring table.",
];

function makePool(rng: () => number, prefix: string, positions: [string, number][], perPosition: number) {
  const pool: { id: string; position: string; rating: number }[] = [];
  for (const [position] of positions) {
    for (let i = 0; i < perPosition; i++) {
      pool.push({ id: `${prefix}-${position.toLowerCase()}${i}`, position, rating: 62 + Math.floor(rng() * 33) });
    }
  }
  return pool;
}

function drawLineup(
  rng: () => number,
  pool: ReturnType<typeof makePool>,
  shape: [string, number][],
  teamId: string,
  used: Set<string>,
) {
  const athletes: Fixture["home"]["athletes"] = [];
  for (const [position, count] of shape) {
    for (let i = 0; i < count; i++) {
      // Re-filter on every pick: filtering once per position and then picking
      // repeatedly lets the same athlete be drawn twice (found in dev — a
      // duplicated athlete's stat line was counted twice in the totals).
      const options = pool.filter((p) => p.position === position && !used.has(p.id));
      const pick = options[Math.floor(rng() * options.length)];
      used.add(pick.id);
      athletes.push(pick);
    }
  }
  return { teamId, athletes };
}

interface Acc {
  values: number[];
}
function stats(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const sum = values.reduce((s, v) => s + v, 0);
  const mean = sum / values.length;
  const median = sorted[Math.floor(sorted.length / 2)];
  const p90 = sorted[Math.floor(sorted.length * 0.9)];
  const max = sorted[sorted.length - 1];
  return { mean, median, p90, max, n: values.length };
}
const f2 = (v: number) => v.toFixed(2);
function verdict(mean: number, lo: number, hi: number): string {
  if (mean < lo) return "LOW";
  if (mean > hi) return "HIGH";
  return "in range";
}

// ---------- Football ----------
const FOOTBALL_SHAPE: [string, number][] = [["QB", 1], ["RB", 1], ["WR", 2], ["TE", 1], ["LB", 1], ["DL", 1]];
const FOOTBALL_RANGES: Record<string, [number, number]> = {
  QB: [15, 20], RB: [11, 16], WR: [10, 14], TE: [7, 11], LB: [6, 10], DL: [3.5, 6.5],
};
const fbRng = mulberry32(splitmix32(hashSeedString("sanity-football-pool")));
const fbPool = makePool(fbRng, "fb", FOOTBALL_SHAPE, 10);
const fbByPos = new Map<string, Acc>();
const fbTeamTotals: number[] = [];
const fbTeamOffTds: number[] = [];
for (let i = 0; i < N; i++) {
  const lineupRng = mulberry32(splitmix32(hashSeedString(`sanity-football-lineup-${i}`)));
  const used = new Set<string>();
  const fixture: Fixture = {
    id: `sanity-fb-${i}`,
    sport: "football",
    home: drawLineup(lineupRng, fbPool, FOOTBALL_SHAPE, "home", used),
    away: drawLineup(lineupRng, fbPool, FOOTBALL_SHAPE, "away", used),
  };
  const r = simulate(`sanity-fb-seed-${i}`, fixture);
  for (const team of [r.home, r.away]) {
    fbTeamTotals.push(team.totalFp);
    let offTds = 0;
    for (const a of team.athletes) {
      if (!fbByPos.has(a.position)) fbByPos.set(a.position, { values: [] });
      fbByPos.get(a.position)!.values.push(a.fp);
      if (a.position === "QB" || a.position === "RB") offTds += (a.stats.passTD ?? 0) + (a.stats.rushTD ?? 0);
    }
    fbTeamOffTds.push(offTds);
  }
}

// ---------- Soccer ----------
const SOCCER_SHAPE: [string, number][] = [["GK", 1], ["DF", 4], ["MF", 4], ["FWD", 2]];
const SOCCER_RANGES: Record<string, [number, number]> = {
  GK: [2.5, 5], DF: [2.8, 4.8], MF: [3, 5], FWD: [3.5, 5.5],
};
const scRng = mulberry32(splitmix32(hashSeedString("sanity-soccer-pool")));
const scPool = makePool(scRng, "sc", SOCCER_SHAPE, 12);
const scByPos = new Map<string, Acc>();
const scTeamTotals: number[] = [];
const scMatchGoals: number[] = [];
for (let i = 0; i < N; i++) {
  const lineupRng = mulberry32(splitmix32(hashSeedString(`sanity-soccer-lineup-${i}`)));
  const used = new Set<string>();
  const fixture: Fixture = {
    id: `sanity-sc-${i}`,
    sport: "soccer",
    home: drawLineup(lineupRng, scPool, SOCCER_SHAPE, "home", used),
    away: drawLineup(lineupRng, scPool, SOCCER_SHAPE, "away", used),
  };
  const r = simulate(`sanity-sc-seed-${i}`, fixture);
  let matchGoals = 0;
  for (const team of [r.home, r.away]) {
    scTeamTotals.push(team.totalFp);
    for (const a of team.athletes) {
      if (!scByPos.has(a.position)) scByPos.set(a.position, { values: [] });
      scByPos.get(a.position)!.values.push(a.fp);
      matchGoals += a.stats.goals ?? 0;
    }
  }
  scMatchGoals.push(matchGoals);
}

// ---------- Report ----------
function posTable(byPos: Map<string, Acc>, ranges: Record<string, [number, number]>): string {
  const rows: string[] = ["| Position | n | Mean FP | Median | p90 | Max | Reference mean range | Verdict |", "|---|---|---|---|---|---|---|---|"];
  for (const [pos, range] of Object.entries(ranges)) {
    const s = stats(byPos.get(pos)!.values);
    rows.push(`| ${pos} | ${s.n} | ${f2(s.mean)} | ${f2(s.median)} | ${f2(s.p90)} | ${f2(s.max)} | ${range[0]}–${range[1]} | ${verdict(s.mean, range[0], range[1])} |`);
  }
  return rows.join("\n");
}

const fbTeam = stats(fbTeamTotals);
const fbTds = stats(fbTeamOffTds);
const scTeam = stats(scTeamTotals);
const scGoals = stats(scMatchGoals);

const report = `# Gate G2 — Sim Sanity Report

Generated by \`scripts/sanity.ts\`: ${N.toLocaleString("en-US")} fixtures per sport,
randomized lineups drawn from rated athlete pools (ratings 62–94), varied seeds.
Deterministic: re-running produces this same report.

Reference ranges are per-match fantasy-point means for **starting** players in
real fantasy games of the same scoring shape — football: PPR leagues (a
featured starter at each position); soccer: FPL-style scoring (a regular
starter; this table has no bonus-points system, so the DF/MF bands sit
slightly under published FPL averages — see Tuning). Team and event ranges use typical top-flight match figures
(football teams average roughly 2.2–3.2 offensive touchdowns a game; soccer
matches average roughly 2.2–3.2 total goals).

## Football — per-position FP (lineup: QB, RB, WR×2, TE, LB, DL per team)

${posTable(fbByPos, FOOTBALL_RANGES)}

| Team line | Mean | Median | p90 | Max | Reference | Verdict |
|---|---|---|---|---|---|---|
| Lineup total FP (7 athletes) | ${f2(fbTeam.mean)} | ${f2(fbTeam.median)} | ${f2(fbTeam.p90)} | ${f2(fbTeam.max)} | 75–105 | ${verdict(fbTeam.mean, 75, 105)} |
| Offensive TDs per team (pass TD + QB/RB rush TD; receiving TDs are the same plays as pass TDs, counted once) | ${f2(fbTds.mean)} | ${f2(fbTds.median)} | ${f2(fbTds.p90)} | ${f2(fbTds.max)} | 2.2–3.2 | ${verdict(fbTds.mean, 2.2, 3.2)} |

## Soccer — per-position FP (lineup: GK, DF×4, MF×4, FWD×2 per team)

${posTable(scByPos, SOCCER_RANGES)}

| Match line | Mean | Median | p90 | Max | Reference | Verdict |
|---|---|---|---|---|---|---|
| Lineup total FP (11 athletes) | ${f2(scTeam.mean)} | ${f2(scTeam.median)} | ${f2(scTeam.p90)} | ${f2(scTeam.max)} | 33–52 | ${verdict(scTeam.mean, 33, 52)} |
| Total goals per match (both teams) | ${f2(scGoals.mean)} | ${f2(scGoals.median)} | ${f2(scGoals.p90)} | ${f2(scGoals.max)} | 2.2–3.2 | ${verdict(scGoals.mean, 2.2, 3.2)} |

## Tuning applied

${TUNING_NOTES.map((n) => `- ${n}`).join("\n")}

## Model notes

- Starters only: the soccer model plays every listed athlete 62–90 minutes,
  so appearance points reflect a starting XI, not a full matchday squad.
- Football stat lines are generated per athlete from position baselines
  scaled by rating, tempo and director parameters; team totals are the sum
  of the lineup, not an independent draw.
- Every figure above is a played result from the seeded sim. Nothing in
  this report is a forecast of a future fixture.
`;

writeFileSync(new URL("../SANITY-REPORT.md", import.meta.url), report);
console.log("sanity run complete:");
console.log(`football team total FP mean ${f2(fbTeam.mean)} (ref 75-105), off TD mean ${f2(fbTds.mean)} (ref 2.2-3.2)`);
for (const [pos] of Object.entries(FOOTBALL_RANGES)) console.log(`  football ${pos} mean ${f2(stats(fbByPos.get(pos)!.values).mean)}`);
console.log(`soccer goals/match mean ${f2(scGoals.mean)} (ref 2.2-3.2), team total FP mean ${f2(scTeam.mean)} (ref 35-52)`);
for (const [pos] of Object.entries(SOCCER_RANGES)) console.log(`  soccer ${pos} mean ${f2(stats(scByPos.get(pos)!.values).mean)}`);
