import test from "node:test"; import assert from "node:assert/strict";
import { advance, G, hop, lob, RADIUS, roll, type Flight, type V3 } from "../src/watch/ball.ts";
import { reel } from "../src/lib/highlights.ts"; import { castOf, sceneFor, FPS } from "../src/watch/plays.ts";
const after = (b: Flight, T: number) => { let q = b; for (let i = 0; i < Math.round(T * 60); i++) q = advance(q, 1 / 60); return q; }, gap = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
test("a kick worked out backwards ends where and when it has to", () => {
  const shot: V3 = [52.8, 1.7, 2.6], from: V3 = [41, RADIUS, -4], spin = { curl: 0.005, lift: -0.001 }; assert.ok(gap(after({ p: from, v: lob(from, shot, 0.6, spin), ...spin }, 0.6).p, shot) < 0.03);
  const mate: V3 = [35, RADIUS, 6]; assert.ok(gap(after({ p: [20, RADIUS, 0], v: roll([20, RADIUS, 0], mate, 1.2) }, 1.2).p, mate) < 0.05);
  const far: V3 = [24, RADIUS, 6], long = hop([-34, RADIUS, 0], far, 3.9, [8, 15]); const end = after({ p: [-34, RADIUS, 0], v: long }, 3.9).p; assert.ok(Math.hypot(end[0] - far[0], end[2] - far[2]) < 0.3 && end[1] < 0.6, end.join()); assert.ok(Math.hypot(...long) < 34, "nobody kicks harder than that");
});
test("the ball falls at 9.81, slows in the air, on the grass and at every bounce, and stays in the net", () => {
  let q: Flight = { p: [0, 3, 0], v: [18, 6, 0] }, fast = 99, bounced = false; for (let i = 0; i < 400; i++) { const n = advance(q, 1 / 60), e = (b: Flight) => 0.5 * b.v.reduce((s, x) => s + x * x, 0) + G * b.p[1]; assert.ok(e(n) <= e(q) + 0.05, `energy grew at ${i}`); if (n.p[1] > 0.3 && q.p[1] > 0.3) assert.ok(Math.abs((n.v[1] - q.v[1]) * 60 + G) < 2.2); if (n.v[1] > 0 && q.v[1] < -1) bounced = true; fast = Math.hypot(...n.v); q = n; } assert.ok(bounced); assert.ok(fast < 0.5, `still at ${fast}`);
  let g: Flight = { p: [52.4, 1.2, 3], v: [24, 2, 4], net: 1 }; for (let i = 0; i < 240; i++) { g = advance(g, 1 / 60); assert.ok(g.p[0] < 55 && Math.abs(g.p[2]) < 3.72, g.p.join()); } assert.ok(g.p[0] > 52.5 && g.p[1] < 0.2, g.p.join());
});
function* scenes(kinds: string[]) { for (let s = 0; s < 12; s++) for (const i of [0, 1]) { const r = reel("soccer", `phys${s}`, 1 + (s % 10), i), c = castOf(r); for (const h of r.moments) if (kinds.includes(h.kind)) yield { h, r, c, x: sceneFor(h, r, c), tag: `${h.kind} ${r.seed} ${h.order}` }; } }
test("legs have limits: 9 m/s, 7 m/s² to speed up, 8 to stop or turn", () => {
  for (const { x, c, tag } of scenes(["goal", "save", "yellow", "red"])) for (let i = 0; i < 22; i++) { const k = 3 + i * 11, F = x.frames; if (!c.ids[i] || F[0][k + 1] < -50) continue; for (let f = 2; f < F.length; f++) { const at = (g: number, j: number) => F[g][k + j], vx = (at(f, 0) - at(f - 1, 0)) * FPS, vz = (at(f, 2) - at(f - 1, 2)) * FPS, ux = (at(f - 1, 0) - at(f - 2, 0)) * FPS, uz = (at(f - 1, 2) - at(f - 2, 2)) * FPS, u = Math.hypot(ux, uz), ax = (vx - ux) * FPS, az = (vz - uz) * FPS; assert.ok(Math.hypot(vx, vz) <= 9.02, tag); if (u > 0.5) { assert.ok((ax * ux + az * uz) / u <= 7.1, `${tag} ${c.ids[i]} speeds up too fast at ${f}`); assert.ok(-(ax * ux + az * uz) / u <= 8.1 && Math.abs(ax * uz - az * ux) / u <= 8.1, `${tag} ${c.ids[i]} stops or turns too fast at ${f}`); } } }
});
test("nothing moves the ball but feet, heads, hands, grass and net, and a dribble is a run of separate touches", () => {
  let dribbles = 0, loose = 0; for (const { x, c, h, tag } of scenes(["goal", "save"])) { const F = x.frames, hit = Math.round(x.hit * FPS); assert.ok(x.touches!.length > 1, tag);
    for (const t of x.touches!) { const f = Math.min(F.length - 1, Math.round(t * FPS)), v = F[f]; if (t > x.hit + 0.02) continue; const near = Math.min(...c.ids.flatMap((id, i) => (id && v[4 + i * 11] > -50 ? [Math.hypot(v[3 + i * 11] - v[0], v[5 + i * 11] - v[2])] : []))); assert.ok(near < (t > x.hit - 0.02 ? 2.6 : 0.75), `${tag}: a touch at ${t.toFixed(2)} with nobody nearer than ${near.toFixed(2)} m`); }
    for (let f = 2; f < hit - 1; f++) { if (x.touches!.some((t) => Math.abs(t * FPS - f) < 2)) continue; const sp = (g: number) => Math.hypot(F[g][0] - F[g - 1][0], F[g][1] - F[g - 1][1], F[g][2] - F[g - 1][2]) * FPS; if (F[f][1] < 0.13 && F[f - 2][1] < 0.13) assert.ok(sp(f) <= sp(f - 1) + 0.02, `${tag}: rolls faster by itself at ${f}`); }
    if (h.who && h.kind === "goal") { const k = 3 + c.of.get(h.who)! * 11, d: number[] = []; for (let f = 1; f < hit; f++) if (F[f][k + 9] > 0.5) d.push(Math.hypot(F[f][k] - F[f][0], F[f][k + 2] - F[f][2])); if (d.length > 90) { dribbles++; if (Math.max(...d) - Math.min(...d) > 0.12) loose++; } } }
  assert.ok(dribbles > 5 && loose / dribbles > 0.9, `${loose} of ${dribbles} dribbles come off the foot`);
});
