import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { validateManifest } from "../src/watch/clipgraph.js";
import { byId, pos } from "../src/lib/league.ts";

const at = (f: string) => new URL(`../public/${f}`, import.meta.url), m = JSON.parse(readFileSync(at("sprites/manifest.json"), "utf8")), spec = JSON.parse(readFileSync(new URL("../../tools/sprites/spec.json", import.meta.url), "utf8"));
type Clip = { id: string; src: string; film: number[]; mask: number[]; frames: number; at: number[]; boxes: number[][]; page: number[]; tags: string[]; events: Record<string, number> };

test("the clip graph is whole: every clip leaves from and lands on a pose that has an idle", () => assert.deepEqual(validateManifest(m), []));
test("every soccer player has every clip her position needs, and its film", () => {
  const have = new Map((m.clips as Clip[]).map((c) => [c.id, c])), missing: string[] = [];
  for (const a of [...byId.values()].filter((x) => x.sport === "soccer")) for (const n of spec.cast[pos(a.id) === "GK" ? "GK" : "outfield"]) { const c = have.get(`${a.id}/${n}`) ?? (n === "jog_back" ? have.get(`${a.id}/run_back`) : undefined); if (!c || !existsSync(at(c.src)) || statSync(at(c.src)).size < 5000) missing.push(`${a.id}/${n}`); }
  assert.deepEqual(missing, []);
});
test("every frame lies on its page, and frames run forward", () => {
  for (const c of m.clips as Clip[]) {
    assert.equal(c.boxes.length, c.frames, c.id); assert.equal(c.at.length, c.frames, c.id);
    for (const [x, y, w, h] of c.boxes) assert.ok(x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= c.page[0] && y + h <= c.page[1], c.id);
    if (c.events.contact !== undefined) for (let i = 1; i < c.frames; i++) assert.ok(c.at[i] > c.at[i - 1], c.id);
  }
});
test("only somebody upright has her shadow turned towards the sun: a body stretched out along the ground would be torn into strips", async () => {
  const { upright } = await import("../src/watch/sprites.js" as string); for (const c of m.clips as any[]) for (let j = 0; j < c.frames; j++) { const u = upright(c, j), tag = c.tags[0]; assert.ok(u >= 0 && u <= 1); if (c.on || tag === "idle" || tag === "ready") assert.ok(u > 0.9, `${c.id} ${j}: ${u.toFixed(2)}`); if (tag === "dive" && c.at[j] > 14 && c.at[j] < 40) assert.ok(u < 0.5, `${c.id} ${j} lies down: ${u.toFixed(2)}`); }
});
test("her shadow falls where the sun throws the shadow of the ball and the goals", async () => {
  const { CAST } = (await import("../src/watch/sprites.js" as string)) as any, sun = /sun\.position\.set\(x - (\d+), (\d+), z - (\d+)\)/.exec(readFileSync(new URL("../src/watch/world.js", import.meta.url), "utf8"))!.slice(1).map(Number);
  assert.ok(Math.abs(CAST.x - sun[0] / sun[1]) < 1e-6 && Math.abs(CAST.z - sun[2] / sun[1]) < 1e-6);
});
