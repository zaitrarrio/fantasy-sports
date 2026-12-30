import test from "node:test"; import assert from "node:assert/strict";
import * as L from "../src/lib/league.ts";
const SPORTS: L.Sport[] = ["soccer", "football"];
const drafted = (sport: L.Sport, seed: string) => { let l = L.newLeague(sport, seed, "Test"); while (L.onClock(l)) l = L.pick(l, L.autoPick(l, L.onClock(l)!)); return l; };
const seeds = Array.from({ length: 25 }, (_, i) => `s${i}`);
for (const sport of SPORTS) {
  test(`${sport}: drafts always finish with four legal, separate rosters`, () => {
    for (const s of seeds) { const l = drafted(sport, s); assert.equal(l.phase, "season"); assert.ok(L.validLeague(l)); assert.equal(new Set(l.picks).size, 24); }
  });
  test(`${sport}: any legal pick order still lets every team fill its lineup`, () => {
    for (const s of seeds) { let l = L.newLeague(sport, s, "T"), k = 7; while (L.onClock(l)) { const m = L.onClock(l)!; const ok = L.freeAgents(l).filter((id) => !L.pickProblem(l, m, id)); assert.ok(ok.length, `no legal pick at ${l.picks.length}`); k = (k * 48271) % 2147483647; l = L.pick(l, ok[k % ok.length]); } assert.ok(L.validLeague(l)); }
  });
  test(`${sport}: a full season plays out, wins balance losses, one champion`, () => {
    for (const s of seeds.slice(0, 10)) { let l = drafted(sport, s); while (l.phase === "season") { l = { ...l, lineup: L.autoLineup(l, "me") }; l = L.playWeek(l); assert.ok(L.validLeague(l)); }
      assert.equal(l.history.length, 10); const t = L.standings(l); assert.equal(t.reduce((x, r) => x + r.w, 0), t.reduce((x, r) => x + r.l, 0)); assert.ok(t.every((r) => r.w + r.l + r.t === 9)); assert.ok(L.champion(l)); }
  });
  test(`${sport}: point breakdowns add up to the sim's score`, () => {
    for (const s of seeds.slice(0, 5)) for (let w = 1; w <= 10; w++) for (const [id, r] of L.weekResults(sport, s, w).lines) assert.ok(Math.abs(L.breakdown(id, r).reduce((x, y) => x + y.points, 0) - r.fp) < 0.011, `${id} ${JSON.stringify(r)}`);
  });
  test(`${sport}: sidelined athletes do not play and return on time`, () => {
    let any = 0; for (const s of seeds) for (let w = 1; w <= 10; w++) for (const [id, o] of L.outs(sport, s, w)) { any++; assert.equal(L.weekResults(sport, s, w).lines.has(id), false); assert.ok(o.until - w <= 1); } assert.ok(any > 50);
  });
  test(`${sport}: signings and trades keep every roster legal`, () => {
    for (const s of seeds) { let l = drafted(sport, s);
      for (const add of L.freeAgents(l)) for (const drop of l.rosters.me) if (!L.signProblem(l, add, drop)) { const n = L.sign(l, add, drop); assert.ok(L.validLeague(n)); assert.ok(n.lineup.every((x) => x && n.rosters.me.includes(x))); }
      for (const get of l.rosters.siren) for (const give of l.rosters.me) if (L.tradeReply(l, give, get).ok) { const n = L.trade(l, give, get); assert.ok(L.validLeague(n)); assert.ok(n.lineup.every((x) => x && n.rosters.me.includes(x)) && new Set(n.lineup).size === 5); } }
  });
}
test("the regular season meets every rival three times", () => { const l = drafted("soccer", "x"), c: Record<string, number> = {}; for (let w = 1; w <= 9; w++) { const o = L.opponentOf(l, w); c[o] = (c[o] ?? 0) + 1; } assert.deepEqual(Object.values(c), [3, 3, 3]); });
test("lineup swaps never duplicate or misplace an athlete", () => { for (const sport of SPORTS) { const l = drafted(sport, "z"); for (let i = 0; i < 5; i++) for (const id of l.rosters.me) { const n = L.setSlot(l, i, id); const on = n.lineup.filter(Boolean) as string[]; assert.equal(new Set(on).size, on.length); n.lineup.forEach((x, k) => x && assert.ok(L.SLOTS[sport][k].accepts.includes(L.pos(x)))); } } });
test("damaged saves are rejected", () => { for (const x of [null, {}, { sport: "soccer" }, { ...drafted("soccer", "q"), rosters: { me: ["rose"], siren: [], solaris: [], ember: [] } }]) assert.equal(L.validLeague(x), false); });
test("soccer match reports agree with the stat lines", () => {
  for (let k = 0; k < 150; k++) { let l = L.newLeague("soccer", `feed${k}`, "T"); for (let w = 1; w <= 10; w++) { const { results } = L.weekResults("soccer", l.seed, w);
    L.matchFeeds(l, w).forEach((m, i) => { const goals = (t: "home" | "away") => results[i][t].athletes.reduce((x, a) => x + a.stats.goals, 0); assert.equal(m.homeScore, goals("home")); assert.equal(m.awayScore, goals("away")); assert.equal(m.goals.length, m.homeScore + m.awayScore); }); } }
});
