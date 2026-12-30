import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ATHLETES, CLUBS, MANAGER_SQUADS } from "../src/canon/canon.ts";
import { REAL_NAME_BLOCKLIST } from "../src/canon/blocklist.ts";

// The registry holds the approved universe: design/CANON.md (13 athletes,
// canonCore: true) + design/ROSTER-G1.md (approved 2026-11-10).
const CANON_CORE_IDS = [
  "fenn", "harlow", "ibarra", "kade", "kira-vance", "marlowe", "marsh",
  "okafor", "rose", "rue", "solace", "tara-corvo", "vega",
].sort();

test("registry holds the full approved universe: 61 athletes, each exactly once", () => {
  assert.equal(ATHLETES.length, 61);
  assert.equal(new Set(ATHLETES.map((a) => a.id)).size, 61);
  assert.equal(new Set(ATHLETES.map((a) => a.fullName)).size, 61);
});

test("sport split is 32 football / 28 soccer / 1 basketball", () => {
  const count = (s: string) => ATHLETES.filter((a) => a.sport === s).length;
  assert.equal(count("football"), 32);
  assert.equal(count("soccer"), 28);
  assert.equal(count("basketball"), 1);
});

test("canonCore marks exactly the original 13; their split is 6 / 6 / 1", () => {
  const core = ATHLETES.filter((a) => a.canonCore);
  assert.deepEqual(core.map((a) => a.id).sort(), CANON_CORE_IDS);
  const count = (s: string) => core.filter((a) => a.sport === s).length;
  assert.equal(count("football"), 6);
  assert.equal(count("soccer"), 6);
  assert.equal(count("basketball"), 1);
});

test("the 8 clubs are the approved G1 clubs: 4 football, 4 soccer", () => {
  assert.equal(CLUBS.length, 8);
  assert.deepEqual(
    CLUBS.filter((c) => c.sport === "football").map((c) => c.name).sort(),
    ["Ashfall", "Cinder Athletic", "Iron Hollow", "Night Foundry"],
  );
  assert.deepEqual(
    CLUBS.filter((c) => c.sport === "soccer").map((c) => c.name).sort(),
    ["Emberline", "RL Premier", "Storm Strikers", "Veil Athletic"],
  );
  for (const c of CLUBS) {
    assert.ok(c.style.length > 0, `${c.name} missing style`);
    assert.ok(c.kit.length > 0, `${c.name} missing kit note`);
    // Club sport matches the sport of every athlete assigned to it.
    for (const a of ATHLETES.filter((x) => x.club === c.name)) {
      assert.equal(a.sport, c.sport, `${a.id} sport vs club ${c.name}`);
    }
  }
});

test("every athlete is final: the provisional flag is off for all 61", () => {
  assert.ok(ATHLETES.every((a) => a.provisional === false));
});

test("the eight former provisionals are final with their G1 numbers and clubs", () => {
  const expected: Record<string, { position: string; number: number; club: string }> = {
    marlowe: { position: "QB", number: 8, club: "Iron Hollow" },
    kade: { position: "WR", number: 11, club: "Night Foundry" },
    ibarra: { position: "MF", number: 8, club: "Storm Strikers" },
    solace: { position: "DF", number: 4, club: "Veil Athletic" },
    rue: { position: "LB", number: 52, club: "Ashfall" },
    harlow: { position: "TE", number: 85, club: "Cinder Athletic" },
    fenn: { position: "FWD", number: 7, club: "Emberline" },
    marsh: { position: "DL", number: 91, club: "Cinder Athletic" },
  };
  for (const [id, e] of Object.entries(expected)) {
    const a = ATHLETES.find((x) => x.id === id)!;
    assert.equal(a.canonCore, true, `${id} is one of the original 13`);
    assert.equal(a.position, e.position, `${id} position`);
    assert.equal(a.number, e.number, `${id} number`);
    assert.equal(a.club, e.club, `${id} club`);
  }
});

test("Rose is the football RB #33 for Iron Hollow; Valkyrie XI stays her listed team", () => {
  const rose = ATHLETES.find((a) => a.id === "rose")!;
  assert.equal(rose.sport, "football");
  assert.equal(rose.position, "RB");
  assert.equal(rose.number, 33);
  assert.equal(rose.club, "Iron Hollow");
  assert.equal(rose.listedTeam, "Valkyrie XI");
  assert.equal(rose.fullName, "Marisol Rose");
});

test("Okafor is the soccer FWD #9 for Storm Strikers", () => {
  const o = ATHLETES.find((a) => a.id === "okafor")!;
  assert.equal(o.sport, "soccer");
  assert.equal(o.position, "FWD");
  assert.equal(o.number, 9);
  assert.equal(o.club, "Storm Strikers");
});

test("Vance is the soccer GK #1 and Corvo the soccer FWD #9, both RL Premier", () => {
  const v = ATHLETES.find((a) => a.id === "kira-vance")!;
  assert.equal(v.sport, "soccer");
  assert.equal(v.position, "GK");
  assert.equal(v.number, 1);
  assert.equal(v.club, "RL Premier");
  const c = ATHLETES.find((a) => a.id === "tara-corvo")!;
  assert.equal(c.sport, "soccer");
  assert.equal(c.position, "FWD");
  assert.equal(c.number, 9);
  assert.equal(c.club, "RL Premier");
});

test("Vega is a basketball guard #7 with no club, not recast", () => {
  const v = ATHLETES.find((a) => a.id === "vega")!;
  assert.equal(v.sport, "basketball");
  assert.equal(v.position, "G");
  assert.equal(v.number, 7);
  assert.equal(v.club, null);
  assert.equal(v.listedTeam, "Solaris");
});

test("jersey numbers are unique inside every club", () => {
  for (const c of CLUBS) {
    const members = ATHLETES.filter((a) => a.club === c.name);
    assert.ok(members.every((a) => a.number !== null), `${c.name} has an unnumbered athlete`);
    assert.equal(
      new Set(members.map((a) => a.number)).size,
      members.length,
      `${c.name} has a duplicated jersey number`,
    );
  }
});

test("position coverage matches the approved sheet in every club", () => {
  const FOOTBALL_SHAPE = ["DL", "FLEX", "LB", "QB", "RB", "TE", "WR", "WR"];
  const SOCCER_SHAPE = ["DF", "DF", "FWD", "FWD", "GK", "MF", "MF"];
  for (const c of CLUBS) {
    const positions = ATHLETES.filter((a) => a.club === c.name).map((a) => a.position).sort();
    assert.deepEqual(positions, c.sport === "football" ? FOOTBALL_SHAPE : SOCCER_SHAPE, `${c.name} coverage`);
  }
  // FLEX athletes carry their underlying position, and only football has them.
  const flex = ATHLETES.filter((a) => a.position === "FLEX");
  assert.equal(flex.length, 4);
  for (const a of flex) {
    assert.equal(a.sport, "football");
    assert.ok(a.flexOf === "WR" || a.flexOf === "RB", `${a.id} flexOf`);
  }
  for (const a of ATHLETES) {
    if (a.position !== "FLEX") assert.equal(a.flexOf, null, `${a.id} flexOf must be null`);
  }
});

test("every athlete has a tier, a full name and an identity hook", () => {
  for (const a of ATHLETES) {
    assert.ok(["STAR", "CORE", "ROTATION"].includes(a.tier), `${a.id} tier`);
    assert.ok(a.fullName.length > 0, `${a.id} fullName`);
    assert.ok(a.hook.length > 0, `${a.id} hook`);
  }
});

test("no real athlete, club or league name appears anywhere in the universe", () => {
  const names: string[] = [
    ...ATHLETES.map((a) => a.name),
    ...ATHLETES.map((a) => a.displayName),
    ...ATHLETES.map((a) => a.fullName),
    ...ATHLETES.map((a) => a.listedTeam ?? ""),
    ...ATHLETES.map((a) => a.club ?? ""),
    ...CLUBS.map((c) => c.name),
    ...MANAGER_SQUADS.map((s) => s.name),
  ];
  for (const name of names) {
    for (const blocked of REAL_NAME_BLOCKLIST) {
      assert.ok(
        !name.toLowerCase().includes(blocked.toLowerCase()),
        `registry name "${name}" contains blocked real name "${blocked}"`,
      );
    }
  }
});

test("clubs and manager squads are separate namespaces", () => {
  const clubNames = new Set(CLUBS.map((c) => c.name));
  for (const s of MANAGER_SQUADS) assert.ok(!clubNames.has(s.name), `${s.name} is in both namespaces`);
  // Every athlete club reference resolves to a real club row.
  for (const a of ATHLETES) {
    if (a.club !== null) assert.ok(clubNames.has(a.club), `${a.id} club ${a.club} missing from CLUBS`);
  }
  // Canon decision 2: Valkyrie XI is a manager squad, never a club.
  assert.ok(MANAGER_SQUADS.some((s) => s.name === "Valkyrie XI"));
  assert.ok(!clubNames.has("Valkyrie XI"));
  // Only Vega is unaffiliated; everyone else belongs to a club.
  assert.deepEqual(ATHLETES.filter((a) => a.club === null).map((a) => a.id), ["vega"]);
});

test("seed.sql exists, is generated from canon, and covers all 61 athletes and 8 clubs", () => {
  const seed = readFileSync(new URL("../src/canon/seed.sql", import.meta.url), "utf8");
  assert.match(seed, /GENERATED by scripts\/gen-seed\.ts/);
  for (const a of ATHLETES) assert.ok(seed.includes(`'${a.id}'`), `seed missing athlete ${a.id}`);
  for (const c of CLUBS) assert.ok(seed.includes(`'${c.id}'`), `seed missing club ${c.id}`);
  assert.match(seed, /INSERT INTO clubs/);
  assert.match(seed, /INSERT INTO manager_squads/);
  assert.match(seed, /INSERT INTO athletes/);
});
