// A slow line or a slow graphics card must never leave a match standing still.
import { test } from "node:test"; import assert from "node:assert/strict";
const load = (p: string): Promise<any> => import(p), rest = () => new Promise((k) => setTimeout(k, 5)), S = await load("../../tools/realism/stage.ts");
const clip = (id: string) => ({ id, src: `${id}.webp`, part: [0, 10], reel: { src: `${id}.webm`, at: [0, 10] } });
const server = () => { const asked: { src: string; answer: () => Promise<void> }[] = []; const fetch = (src: string) => new Promise((ok) => asked.push({ src, answer: async () => { ok(new Response(new Uint8Array(10), { status: 206 })); await rest(); } })); return { asked, fetch }; };
test("film for later waits in line, and what the match needs now goes before it", async () => {
  const g = globalThis as any, was = g.fetch, { asked, fetch } = server(); g.fetch = fetch; try { const f = await load("../src/watch/film.js?line"), one = f.getPart("first.webp", [0, 10]); await rest(); await asked[0].answer(); await one; asked.length = 0; for (let i = 0; i < 20; i++) f.fetchAhead(clip(`later${i}`), true, 20 + i, () => true); await rest(); assert.ok(asked.length <= 2, `${asked.length} at once for later`);
    const now = clip("now"); void f.getPart(now.src, now.part, 0); await rest(); assert.equal(asked.at(-1)!.src, "now.webp", "it does not wait for what is already coming");
    for (let i = 0; i < 6; i++) await asked[i].answer(); const order = asked.filter((a) => a.src.startsWith("later")).map((a) => +a.src.slice(5, -5)); assert.deepEqual(order, order.map((_, i) => i), "soonest first"); } finally { g.fetch = was; }
});
test("small pictures come before full-size film, and what nobody wants any more is not fetched at all", async () => {
  const g = globalThis as any, was = g.fetch, { asked, fetch } = server(); g.fetch = fetch; try { const f = await load("../src/watch/film.js?wanted"), one = f.getPart("first.webp", [0, 10]); await rest(); await asked[0].answer(); await one; asked.length = 0; let still = true; f.fetchAhead(clip("a"), true, 10, () => true); f.fetchAhead(clip("b"), true, 11, () => still); f.fetchAhead(clip("c"), true, 12, () => still); f.fetchAhead(clip("d"), false, 14, () => true); await rest();
    assert.deepEqual(asked.map((a) => a.src), ["d.webp", "a.webm"]); still = false; const c = clip("c"); void f.getPart(c.reel.src, c.reel.at, 1e9, () => true); await asked[0].answer(); await asked[1].answer(); await rest(); assert.deepEqual(asked.map((a) => a.src), ["d.webp", "a.webm", "c.webm"], "b was dropped; c is wanted by someone else"); } finally { g.fetch = was; }
});
test("the match waits a moment for film that is late, and then goes on without it", async () => {
  const t = S.theatre(S.VIEWS[0]), page = (big: boolean) => ({ big, tex: null, failed: false, gone: false, clip: { id: "nobody/idle" }, look: "" }), after = (ms: number, due: any[]) => { t.due = due; t.since = performance.now() - ms; return t.loaded(); };
  t.soccerFilm = true; assert.equal(after(100, [page(true)]), false); assert.equal(after(2100, [page(true)]), true); assert.equal(after(2100, [page(false)]), false); assert.equal(after(3100, [page(false)]), true); assert.ok(t.stats().waited > 5000);
});
test("a graphics card that is far behind gets a size it can draw within seconds; one hitch, or a card that keeps up, changes nothing", async () => {
  const { Theatre } = await load("../src/watch/theatre.js"), at = (ratio: number) => Object.assign(Object.create(Theatre.prototype), { ratio, slow: 0, W: 1400, H: 800, R: { setPixelRatio() {}, setSize() {}, shadowMap: {} }, world: { sun: { shadow: { mapSize: { set() {} } } } } });
  const far = at(2.9); let s = 0; while (far.ratio > 1.5 && s < 60) { const raw = 0.16 * (far.ratio / 2.9) ** 2; far.pace(raw); s += raw; } assert.ok(s < 6, `${s.toFixed(1)} s`); assert.ok(far.ratio >= 1);
  const good = at(2); for (let i = 0; i < 600; i++) good.pace(i % 60 ? 1 / 60 : 0.25); assert.equal(good.ratio, 2); for (let i = 0; i < 8; i++) good.pace(0.25); for (let i = 0; i < 100; i++) good.pace(1 / 60); assert.equal(good.ratio, 2);
});
