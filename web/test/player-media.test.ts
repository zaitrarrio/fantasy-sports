import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { athletes } from "../src/lib/registry.ts";
import { portrait, actionPhoto } from "../src/lib/portraits.ts";
import { FILMS } from "../src/lib/films.ts";
import jobs from "../../tools/pi-shots.json" with { type: "json" };

test("men’s cards, action photos and films cover the production roster", () => {
  const asset = (path: string) =>
    assert.ok(existsSync(new URL("../public/" + path, import.meta.url)), path);
  const keys: string[] = [];
  const roster = athletes.filter(
    (a) => a.club && (a.league === "basketball" || a.league === "gridiron"),
  );
  assert.equal(roster.length, 64);
  for (const a of roster) {
    asset(portrait(a.id));
    asset(portrait(a.id, true));
    const acts =
      a.league === "basketball"
        ? ["two", "three"]
        : a.position === "QB"
          ? ["throw"]
          : ["DL", "LB"].includes(a.position!)
            ? []
            : ["run"];
    assert.deepEqual(
      Object.keys(FILMS[a.id] ?? {}).sort(),
      [...acts].sort(),
      a.id,
    );
    for (const act of acts.length ? acts : ["run"])
      asset(actionPhoto(a.id, act));
    for (const act of acts) keys.push(a.id + "-" + act);
  }
  assert.equal(keys.length, 88);
  assert.deepEqual(jobs.map((j) => j.key).sort(), keys.sort());
});
