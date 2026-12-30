import { test } from "node:test";
import assert from "node:assert/strict";
import { scoreFootball, scoreSoccer } from "../src/scoring/score.ts";

test("football: hand-computed QB line", () => {
  // 300 pass yds x 0.04 = 12; 2 pass TD x 4 = 8; 1 INT x -2 = -2; 20 rush yds x 0.1 = 2 -> 20.0
  const fp = scoreFootball({ passYds: 300, passTD: 2, interceptions: 1, rushYds: 20, rushTD: 0 });
  assert.equal(fp, 20);
});

test("football: hand-computed RB line (PPR)", () => {
  // 80 rush yds = 8; 1 rush TD = 6; 3 rec = 3; 25 rec yds = 2.5; 0 rec TD -> 19.5
  const fp = scoreFootball({ rushYds: 80, rushTD: 1, receptions: 3, recYds: 25, recTD: 0 });
  assert.equal(fp, 19.5);
});

test("football: defensive line with a sack and a pick", () => {
  // 6 tackles = 6; 1 sack = 2; 1 def INT = 3 -> 11
  const fp = scoreFootball({ tackles: 6, sacks: 1, defInterceptions: 1 });
  assert.equal(fp, 11);
});

test("football: an all-zero line scores zero", () => {
  assert.equal(scoreFootball({}), 0);
});

test("soccer: hand-computed FWD line", () => {
  // 90 min = 2; 1 goal (FWD) = 4; 1 assist = 3 -> 9
  const fp = scoreSoccer("FWD", { minutes: 90, goals: 1, assists: 1, cleanSheet: 0, goalsConceded: 2 });
  assert.equal(fp, 9);
});

test("soccer: hand-computed GK line with clean sheet and saves", () => {
  // 90 min = 2; clean sheet (GK) = 4; 4 saves -> floor(4/3) = 1 -> 7
  const fp = scoreSoccer("GK", { minutes: 90, goals: 0, assists: 0, cleanSheet: 1, goalsConceded: 0, saves: 4 });
  assert.equal(fp, 7);
});

test("soccer: DF clean sheet vs MF clean sheet values differ per the table", () => {
  assert.equal(scoreSoccer("DF", { minutes: 90, cleanSheet: 1, goalsConceded: 0 }), 6); // 2 + 4
  assert.equal(scoreSoccer("MF", { minutes: 90, cleanSheet: 1, goalsConceded: 0 }), 3); // 2 + 1
});

test("soccer: partial appearance and conceded deduction for a DF", () => {
  // 45 min = 1; conceded 3 -> floor(3/2) = 1 x -1 -> 0
  const fp = scoreSoccer("DF", { minutes: 45, cleanSheet: 0, goalsConceded: 3 });
  assert.equal(fp, 0);
});

test("soccer: a DF goal is worth 6, an MF goal 5", () => {
  assert.equal(scoreSoccer("DF", { minutes: 90, goals: 1, cleanSheet: 0, goalsConceded: 1 }), 8);
  assert.equal(scoreSoccer("MF", { minutes: 90, goals: 1, cleanSheet: 0, goalsConceded: 1 }), 7);
});
