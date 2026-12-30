import test from "node:test"; import assert from "node:assert/strict";
import * as L from "../src/lib/league.ts"; import { reel, split } from "../src/lib/highlights.ts"; import { streamFor } from "../../sim/src/rng.ts";
const each = (sport: L.Sport, pre: string, fn: (r: ReturnType<typeof reel>, lines: Map<string, any>, i: number, res: any) => void) => { for (let s = 0; s < 60; s++) for (const w of [1, 5, 10]) for (const i of [0, 1]) { const x = L.weekResults(sport, `${pre}h${s}`, w); fn(reel(sport, `${pre}h${s}`, w, i), x.lines, i, x.results[i]); } };
test("split parts add up", () => { const r = streamFor("a", "b", "c"); for (let i = 0; i < 500; i++) { const t = Math.floor(r() * 200), n = 1 + Math.floor(r() * 9), p = split(t, n, r, 1); assert.equal(p.reduce((a, b) => a + b, 0), t); assert.ok(p.every((x) => x >= 0)); if (t >= n) assert.ok(p.every((x) => x >= 1)); } });
test("soccer reels carry every goal, save and card, in order", () => each("soccer", "", (r, lines) => {
  const count = (k: string, id: string) => r.moments.filter((m) => m.kind === k && m.who === id).length;
  for (const id of r.squads.flat()) { const s = lines.get(id).stats; assert.equal(count("goal", id), s.goals); assert.equal(count("save", id), s.saves); assert.equal(count("yellow", id), s.yellowCards); assert.equal(count("red", id), s.redCards); assert.equal(r.moments.filter((m) => m.from === id).length, s.assists); }
  assert.deepEqual(r.moments.at(-1)!.score, r.final); assert.ok(r.moments.every((m, i) => !i || m.order >= r.moments[i - 1].order));
}));
test("balanced football books agree across both teams", () => each("football", "2.", (_r, _l, _i, res) => {
  const S = (side: any, k: string) => side.athletes.reduce((x: number, a: any) => x + a.stats[k], 0);
  for (const [a, b] of [[res.home, res.away], [res.away, res.home]]) { assert.equal(S(a, "passYds"), S(a, "recYds")); assert.equal(S(a, "passTD"), S(a, "recTD")); assert.ok(S(a, "interceptions") >= S(b, "defInterceptions")); assert.ok(S(a, "fumblesLost") >= S(b, "fumblesRecovered")); }
}));
test("football reels show every touchdown, sack and turnover exactly once", () => { for (const pre of ["2.", ""]) each("football", pre, (r, lines, _i, res) => {
  const n = (f: (m: any) => boolean) => r.moments.filter(f).length;
  for (const id of r.squads.flat()) { const s = lines.get(id).stats; assert.equal(n((m) => m.kind === "catch" && m.touchdown && m.who === id), s.recTD); assert.equal(n((m) => m.kind === "run" && m.touchdown && m.who === id), s.rushTD); assert.equal(n((m) => m.kind === "sack" && m.who === id), s.sacks); assert.equal(n((m) => m.kind === "interception" && m.who === id), s.defInterceptions); assert.equal(n((m) => ["interception", "fumble", "takeaway"].includes(m.kind) && m.touchdown && m.who === id), s.defTD);
    const caught = r.moments.filter((m) => m.kind === "catch" && m.who === id).reduce((x, m) => x + m.yards!, 0); assert.ok(caught <= s.recYds, `${caught} > ${s.recYds}`); }
  if (pre) assert.equal(n((m) => m.kind === "interception"), res.home.athletes.concat(res.away.athletes).reduce((x: number, a: any) => x + a.stats.interceptions, 0));
}); });
test("earlier football saves keep their original results", () => { const a = L.weekResults("football", "old", 1).results[0]; assert.ok(a.home.athletes.some((x) => x.stats.passYds)); assert.equal(L.newLeague("football", "x", "T").seed, "2.x"); assert.equal(L.newLeague("soccer", "x", "T").seed, "x"); });
