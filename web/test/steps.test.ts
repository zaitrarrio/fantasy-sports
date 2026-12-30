import assert from "node:assert/strict"; import test from "node:test";
import { reel } from "../src/lib/highlights.ts"; import { castOf, FPS, sceneFor } from "../src/watch/plays.ts"; import { duty, planSteps, stride } from "../src/watch/steps.ts";

/** One player on a straight line at a steady speed, facing the way she runs. */
const straight = (v: number, secs = 6) => planSteps(secs * FPS, (f, k) => (k === 0 ? (v * f) / FPS : 0), FPS, () => "walk");
const airborne = (p: ReturnType<typeof planSteps>, a: number, b: number) => { let n = 0; for (let f = a; f < b; f++) if (!p.feet.some((l) => l.some((c) => c.on <= f && f <= c.off))) n++; return n / (b - a); };

test("walking always keeps a foot down; sprinting leaves the ground twice a stride", () => { assert.ok(duty(1.3) > 0.5 && duty(7) < 0.3); assert.equal(airborne(straight(1.3), 60, 300), 0); const s = airborne(straight(7), 60, 300); assert.ok(s > 0.3 && s < 0.6, String(s)); });
test("footprints are a step apart, alternate sides, and stay under the runner", () => {
  for (const v of [1.3, 3, 5, 7]) { const p = straight(v), all = p.feet.flatMap((l, i) => l.map((c) => ({ ...c, i }))).filter((c) => c.on > 60 && c.off < 300).sort((a, b) => a.on - b.on); assert.ok(all.length > 4);
    for (let k = 1; k < all.length; k++) { assert.notEqual(all[k].i, all[k - 1].i); assert.ok(Math.abs(all[k].x - all[k - 1].x - stride(v) / 2) < 0.12, `${v} m/s: ${all[k].x - all[k - 1].x}`); }
    for (const c of all) for (const f of [c.on, c.off]) assert.ok(Math.abs(c.x - (v * f) / FPS) < 0.7, `${v} m/s reaches ${(c.x - (v * f) / FPS).toFixed(2)}`); }
});
test("someone standing still never steps, and someone who stops ends on both feet", () => {
  const still = planSteps(300, () => 0, FPS, () => "walk"); for (const l of still.feet) assert.ok(l.some((c) => c.off === 299)); assert.ok(still.feet.every((l) => l.length <= 2));
  const x: number[] = [0]; for (let f = 1; f < 360; f++) x.push(x[f - 1] + Math.max(0, Math.min(6, 6 - (f - 120) * 0.15)) / FPS); const p = planSteps(360, (f, k) => (k === 0 ? x[f] : 0), FPS, () => "walk"); for (const l of p.feet) { const c = l.at(-1)!; assert.equal(c.off, 359); assert.ok(Math.abs(c.x - x[359]) < 0.35, String(c.x - x[359])); }
});
test("in real matches every contact is within a leg's reach of its player", () => {
  let n = 0; for (const [sport, seed] of [["soccer", "f"], ["football", "2.f"]] as const) for (let s = 0; s < 4; s++) { const r = reel(sport, seed + s, 1 + s, 0), c = castOf(r); for (const h of r.moments) { const S = sceneFor(h, r, c); S.plans!.forEach((p, i) => { if (!p) return; for (const l of p.feet) for (const k of l) for (const f of [k.on, k.off]) { n++; const v = S.frames[f], d = Math.hypot(k.x - v[3 + i * 11], k.z - v[5 + i * 11]); assert.ok(d < 0.85, `${h.kind} player ${i} frame ${f}: ${d.toFixed(2)} m`); } }); } } assert.ok(n > 5000);
});
