import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FRAME, FPS, castOf, sceneFor } from "../src/watch/plays.ts";
import { reach, picture, trips, SLIP, type Trip } from "../src/watch/moves.ts";
import { reel } from "../src/lib/highlights.ts";

const clips = JSON.parse(readFileSync(new URL("../public/sprites/manifest.json", import.meta.url), "utf8")).clips as { id: string; frames: number; gone?: number[]; mid?: number; tags: string[]; note?: { turns?: number; strides?: number }; on?: number[] }[];
/** One player on the x axis whose speed at second t is v(t). */
const alone = (v: (t: number) => number, secs = 4) => { const F: Float32Array[] = []; let x = 0; for (let f = 0; f < secs * FPS; f++) { const s = v(f / FPS), r = new Float32Array(FRAME); if (f) x += s / FPS; r[3] = x; r[6] = F.length && Math.abs(s) < 0.01 ? F[f - 1][6] : s < 0 ? Math.PI : 0; r[7] = Math.abs(s); for (let i = 1; i < 22; i++) r[4 + i * 11] = -200; F.push(r); } return F; };
const pull = (t: number) => (t < 1 ? 5 : Math.max(0, 5 - (t - 1) * 7)), off = (t: number) => Math.min(6, Math.max(0, (t - 1) * 6.5)), about = (t: number) => (t < 1 ? 3 : Math.max(-3, 3 - (t - 1) * 7));
const film = { start: [0, 1.7], stop: [0.6, 0], turn: [0.55, 0.6] } as const;

test("a stop, a start and a turn are each found once, where they happen", () => {
  for (const [kind, v, at] of [["stop", pull, 1.71], ["start", off, 1], ["turn", about, 1.43]] as const) { const got = trips(alone(v), 0, { [kind]: [...film[kind]] }); assert.equal(got.length, 1, `${kind}: ${got.length}`); assert.equal(got[0].kind, kind); const mid = (got[0].rest[0] + got[0].rest[1]) / 2 / FPS; assert.ok(Math.abs(mid - at) < 0.35, `${kind} at ${mid.toFixed(2)} s, not ${at}`); }
  assert.equal(trips(alone(() => 5), 0, { start: [0, 1.7], stop: [0.6, 0], turn: [0.55, 0.6] }).length, 0, "running on is none of them");
});
const moves = clips.filter((c) => c.gone);
test("a boot on the ground stays there while she stops, sets off or turns: each picture stands exactly on the ground it was filmed on", () => {
  assert.ok(moves.length, "no such film"); const v = { stop: pull, start: off, turn: about };
  for (const c of moves) { const kind = c.id.split("/")[1] as Trip["kind"], F = alone(v[kind]), t = trips(F, 0, { [kind]: reach(kind, c.gone!, c.mid!) })[0]; assert.ok(t, c.id); let was: number | null = null, jump = 0, wide = 0;
    for (let x = t.from; x <= t.to; x++) { const [j, on] = picture(t, x, c.gone!, c.mid!), ground = F[x][3] + on - c.gone![j]; if (was !== null) jump = Math.max(jump, Math.abs(ground - was)); was = ground; wide = Math.max(wide, Math.abs(on)); assert.ok(j >= 0 && j < c.frames, `${c.id}: picture ${j} of ${c.frames}`); }
    assert.ok(jump < 0.005, `${c.id}: the ground she stands on jumps ${(jump * 100).toFixed(1)} cm`); assert.ok(wide < 0.3, `${c.id}: she is shown ${(wide * 100).toFixed(0)} cm from where she is`); }
});
test("moves never overlap, and nobody is doing anything else during one", () => {
  let n = 0; for (let k = 0; k < 4; k++) { const r = reel("soccer", "moves", 1 + k, 0), c = castOf(r); for (const h of r.moments) { const F = sceneFor(h, r, c).frames; for (let i = 0; i < 22; i++) { let last = -1; for (const t of trips(F, i, { start: [0, 1.7], stop: [0.6, 0], turn: [0.55, 0.6] })) { n++; assert.ok(t.from > last, "two at once"); last = t.to; assert.equal(t.gone.length, t.to - t.from + 1); for (let f = t.from; f <= t.to; f++) assert.ok(F[f][9 + i * 11] === 0, "busy with something else"); } } } } assert.ok(n > 40, `only ${n} moves in four matches`);
});
