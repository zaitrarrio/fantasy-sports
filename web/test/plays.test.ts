import test from "node:test"; import assert from "node:assert/strict";
import { reel } from "../src/lib/highlights.ts"; import { castOf, sceneFor, sceneLength, FRAME, FPS } from "../src/watch/plays.ts";
for (const [sport, pre] of [["soccer", ""], ["football", "2."]] as const) test(`${sport}: every moment stages cleanly and ends the way the stats say`, () => {
  let shown = 0; for (let s = 0; s < 25; s++) for (const i of [0, 1]) { const r = reel(sport, `${pre}p${s}`, 1 + (s % 10), i), c = castOf(r);
    for (const h of r.moments) { const x = sceneFor(h, r, c), at = (t: number) => x.frames[Math.min(x.frames.length - 1, Math.round(t * FPS))], tag = `${pre}p${s} ${h.kind} ${h.text}`; shown++;
      for (const f of x.frames) { assert.equal(f.length, FRAME); assert.ok(f.every(Number.isFinite), tag); }
      for (const g of x.segs) assert.ok(g.to > g.from && g.from >= 0 && g.to * FPS <= x.frames.length, `${tag} ${JSON.stringify(g)} ${x.frames.length / FPS}`); assert.ok(sceneLength(x) < 24, `${tag} ${sceneLength(x)}`);
      const near = (id: string, t: number, d: number) => { const f = at(t), k = 3 + c.of.get(id)! * 11; assert.equal(f[k + 1], 0, `${tag}: ${id} is not on the field`); const m = Math.hypot(f[k] - f[0], f[k + 2] - f[2]); assert.ok(m < d, `${tag}: ${id} ${m.toFixed(1)} m from the ball`); };
      if (h.kind === "goal") { const f = at(x.hit + 0.1); assert.ok(f[0] * x.dir > 52.5 && Math.abs(f[2]) < 3.66 && f[1] < 2.44, `${tag} ${f.slice(0, 3)}`); }
      if (h.kind === "save") { near(h.who!, x.hit, 1.9); assert.ok(Math.abs(at(x.hit + 2)[0]) < 52.5, tag); }
      if (h.touchdown) { near(h.who!, x.hit + 0.3, 1.2); const e = at(x.hit + 3); assert.ok(e[1] < 0.3, `${tag}: ball hovering`); assert.ok(Math.abs(at(x.hit + 0.4)[0]) > 45.72, `${tag} ${at(x.hit + 0.4)[0]}`); }
      if (["catch", "run"].includes(h.kind) && !h.touchdown) { near(h.who!, x.hit, 1.2); assert.ok(at(x.hit)[0] * x.dir < 45.8, tag); }
    } } assert.ok(shown > 500);
});
test("a sent-off player does not come back", () => { let seen = 0; for (let s = 0; s < 400; s++) for (const i of [0, 1]) { const r = reel("soccer", `red${s}`, 1, i), c = castOf(r), k = r.moments.findIndex((m) => m.kind === "red"); if (k < 0) continue; for (const h of r.moments.slice(k + 1)) { const who = r.moments[k].who!; if (h.who === who || h.from === who || h.foe === who) continue; seen++; assert.ok(sceneFor(h, r, c).frames[0][3 + c.of.get(who)! * 11 + 1] < 0); } } assert.ok(seen > 50); });

/** Every moment of play in a run of real matches, up to its outcome: who is on the field, and each one's path sampled ten times a second. */
function* plays(sport: "soccer" | "football", pre: string, kinds: string[]) {
  for (let s = 0; s < 16; s++) for (const i of [0, 1]) { const r = reel(sport, `${pre}run${s}`, 1 + (s % 10), i), c = castOf(r); for (const h of r.moments) { if (!kinds.includes(h.kind)) continue;
    const x = sceneFor(h, r, c), to = Math.min(x.frames.length - 1, Math.floor(x.hit * FPS)), on = x.plans!.flatMap((p, k) => (p ? [k] : [])); yield { h, r, c, x, to, on, tag: `${h.kind} ${r.seed} ${h.order}`, paths: on.map((k) => { const l: [number, number][] = []; for (let f = Math.round(x.segs[0].from * FPS); f <= to; f += 6) l.push([x.frames[f][3 + k * 11], x.frames[f][5 + k * 11]]); return l; }) }; } }
}
type P = [number, number];
const turn = (a: P, b: P, c: P) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]), meet = (a: P, b: P, c: P, d: P) => turn(a, b, c) * turn(a, b, d) < 0 && turn(c, d, a) * turn(c, d, b) < 0;
const crossings = (paths: P[][]) => { let n = 0; for (let i = 0; i < paths.length; i++) for (let j = i + 1; j < paths.length; j++) if (paths[i].some((p, u) => u > 0 && paths[j].some((q, v) => v > 0 && meet(paths[i][u - 1], p, paths[j][v - 1], q)))) n++; return n; };
for (const [sport, pre, kinds] of [["soccer", "", ["goal", "save", "yellow", "red"]], ["football", "2.", ["catch", "run", "sack", "interception"]]] as const) test(`${sport}: players run across each other, not in lanes`, () => {
  let scenes = 0, alike = 0, pairs = 0, total = 0; for (const { x, to, on, paths, tag } of plays(sport, pre, [...kinds])) { scenes++; const n = crossings(paths); total += n; assert.ok(n > 0, `${tag}: nobody's path crosses`);
    for (let f = 30; f <= to; f += 12) for (let a = 0; a < on.length; a++) for (let b = a + 1; b < on.length; b++) { const v = x.frames[f], i = 3 + on[a] * 11, j = 3 + on[b] * 11; if (v[i + 4] < 2 || v[j + 4] < 2) continue; pairs++; if (Math.abs(Math.cos(v[i + 3] - v[j + 3])) > 0.94) alike++; } }
  assert.ok(scenes > 100, String(scenes)); assert.ok(total / scenes > 4, `${total / scenes} crossings a scene`); assert.ok(alike / pairs < 0.45, `${Math.round((alike / pairs) * 100)}% of runners are side by side`);
});
test("soccer: paths cross but bodies do not, and the ball never goes through a bystander", () => {
  for (const { h, c, x, to, on, tag } of plays("soccer", "", ["goal", "save"])) { const busy = new Set(on.filter((k) => c.ids[k] === h.who || c.ids[k] === h.from || c.ids[k] === h.foe || x.frames.some((v) => v[3 + k * 11 + 9] > 0.5 || [1, 5].includes(v[3 + k * 11 + 6]))));
    for (let f = 1; f <= to - 2; f++) { const v = x.frames[f], u = x.frames[f - 1], quick = v[1] < 1.8 && Math.hypot(v[0] - u[0], v[2] - u[2]) * FPS > 9;
      for (let a = 0; a < on.length; a++) { const i = 3 + on[a] * 11; if (quick && !busy.has(on[a])) assert.ok(Math.hypot(v[i] - v[0], v[i + 2] - v[2]) > 0.4, `${tag} at ${f}: the ball goes through ${c.ids[on[a]]}`); for (let b = a + 1; b < on.length; b++) { const j = 3 + on[b] * 11, d = Math.hypot(v[i] - v[j], v[i + 2] - v[j + 2]); assert.ok(d > 0.55, `${tag} at ${f}: ${c.ids[on[a]]} and ${c.ids[on[b]]} ${d.toFixed(2)} m apart`); } } } }
});
test("soccer: teams keep their width while they run", () => { for (const { x, to, on, tag } of plays("soccer", "", ["goal", "save"])) { const v = x.frames[Math.max(0, to - 60)], z = on.map((k) => v[5 + k * 11]); assert.ok(Math.max(...z) - Math.min(...z) > 16, `${tag}: everyone within ${(Math.max(...z) - Math.min(...z)).toFixed(0)} m`); } });
