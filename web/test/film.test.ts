import { test } from "node:test"; import assert from "node:assert/strict"; import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
const load = (p: string): Promise<any> => import(p), { best, dropAll, frames, grade, page, SMALL } = await load("../src/watch/film.js"), { SpriteActor } = await load("../src/watch/sprites.js"), { Theatre } = await load("../src/watch/theatre.js"), { stride } = await load("../src/watch/steps.ts");
const at = (f: string) => new URL(`../public/${f}`, import.meta.url), m = JSON.parse(readFileSync(at("sprites/manifest.json"), "utf8")); type Clip = Record<string, any>; const clips = m.clips as Clip[], film = (c: Clip) => readFileSync(at(c.reel.src)).subarray(c.reel.at[0], c.reel.at[0] + c.reel.at[1]);
test("every clip has its full-size film, with one frame for every picture", () => { for (const c of clips) { assert.ok(existsSync(at(c.reel.src)), c.id); if (/^(okafor|brenner|kovac)\//.test(c.id)) assert.equal(frames(film(c)).length, c.frames, c.id); } });
test("Cloudflare Pages asset limits and non-overlapping sprite films", () => {
  const files = readdirSync(at(""), { recursive: true, withFileTypes: true }).filter(f => f.isFile());
  // Reserve space for Vite's generated chunks and fonts within the Pages free plan.
  assert.ok(files.length < 19900);
  for (const file of files) {
    const path = file.parentPath + "/" + file.name;
    assert.ok(statSync(path).size <= 25 * 1024 * 1024, path);
  }
  const by = new Map<string, number[][]>(); for (const c of clips) (by.get(c.reel.src) ?? by.set(c.reel.src, []).get(c.reel.src)!).push(c.reel.at); for (const [src, l] of by) { let end = 0; for (const [from, long] of l.sort((a, b) => a[0] - b[0])) { assert.equal(from, end, src); end += long; } assert.equal(end, statSync(at(src)).size, src); }
});
test("the small pictures of every clip are a picture of their own, and files hold them one after another", () => {
  const by = new Map<string, Clip[]>(); for (const c of clips) (by.get(c.src) ?? by.set(c.src, []).get(c.src)!).push(c);
  for (const [src, l] of by) { const b = readFileSync(at(src)); let end = 0; for (const c of l.sort((a, b) => a.part[0] - b.part[0])) { assert.equal(c.part[0], end, c.id); end += c.part[1]; const o = c.part[0]; assert.equal(b.toString("latin1", o, o + 4) + b.toString("latin1", o + 8, o + 12), "RIFFWEBP", c.id); assert.equal(b.readUInt32LE(o + 4) + 8, c.part[1], `${c.id} is not one whole picture`);
    const vp8x = b.toString("latin1", o + 12, o + 16) === "VP8X", w = vp8x ? b.readUIntLE(o + 24, 3) + 1 : 0, h = vp8x ? b.readUIntLE(o + 27, 3) + 1 : 0; assert.ok(vp8x, c.id); assert.ok(w >= c.mask[0] + c.page[0] / 2 && h >= c.mask[1] + c.page[1] / 2 && w >= c.page[0] && h >= c.page[1], `${c.id} is cut off`); const gap = Math.max(c.mask[0] - c.page[0], c.mask[1] - c.page[1]); assert.ok(gap >= 6, `${c.id}: ${gap} pixels between her and her kit map`); } assert.equal(end, b.length, src); }
});
test("the legs go round as often as in the film: a loop is one stride, left and right, however slowly it was shot", () => { for (const c of clips.filter((c) => c.on)) assert.equal(c.note.turns, c.id === "kestrel/jog_back" ? 2 : 1, `${c.id} is played as ${c.note.turns} strides`); }); // hers really has two, counted by eye
test("one film is fetched out of its file, whether or not the server can send part of one", async () => {
  const g = globalThis as any, was = g.fetch, body = new Uint8Array(100).map((_, i) => i); try { for (const partly of [true, false]) {
    const { getPart } = await load(`../src/watch/film.js?partly=${partly}`); let sent = 0; g.fetch = async (_: string, o: any) => { const m = partly && /bytes=(\d+)-(\d+)/.exec(o?.headers?.Range ?? ""), b = m ? body.slice(+m[1], +m[2] + 1) : body; sent += b.length; return new Response(b, { status: m ? 206 : 200 }); };
    const got = await Promise.all([[0, 10], [10, 30], [40, 60], [10, 30]].map(async (at) => [...new Uint8Array(await (await getPart("f.webm", at)).arrayBuffer())])); assert.deepEqual(got.map((x) => [x[0], x.length]), [[0, 10], [10, 30], [40, 60], [10, 30]]); assert.equal(sent, 100, "nothing is fetched twice");
  } } finally { g.fetch = was; } });
test("a film that has moved is fetched from where it went, and everything else from beside the page", async () => {
  const g = globalThis as any, was = g.fetch, asked: string[] = []; try { const { getPart, relocate } = await load("../src/watch/film.js?moved"); g.fetch = async (u: string) => { asked.push(u); return new Response(new Uint8Array(20), { status: 200 }); }; relocate({ "a.webm": "/_blob/123" }); await getPart("a.webm", [0, 5]); await getPart("b.webm", [0, 5]); assert.deepEqual([...new Set(asked)], ["/_blob/123", "b.webm"]); } finally { g.fetch = was; }
});
test("film is as sharp as the screen needs, up to all the detail there is, and no sharper", () => {
  const run = clips.find((c) => c.id === "okafor/run_side")!, joy = clips.find((c) => c.id === "okafor/joy")!; assert.ok(run.reel.ppm > 440 && joy.reel.ppm > 375, "the full-size film keeps what the camera saw");
  for (const need of [40, 72, 110, 150, 296, 370]) { const got = grade(joy, need); assert.ok(got >= need && (got < need * 1.4 || got === SMALL[0]), `${need} → ${got}`); } assert.equal(grade(joy, 2000), joy.reel.ppm); assert.equal(Theatre.ratio(3), 2, "a phone draws at least two pixels per point");
});
test("a boot on the ground stays where it is, at every speed, from every side and either way round", () => {
  const a = Object.create(SpriteActor.prototype); a.right = { x: 1, z: 0 }; let n = 0, slid = 0;
  for (const c of clips.filter((c) => c.on)) for (const v of c.tags[0] === "run" ? [5, 7, 8.5] : [2.2, 3, 4]) for (const turned of [-14, 0, 14]) for (const flip of [1, -1]) {
    const angle = ((Math.abs(c.view) + turned) * Math.PI) / 180, across = Math.sin(angle) * flip, L = stride(v) * c.note.turns; a.flip = flip; let from: number | null = null;
    const st = { speed: v, tilt: 0.1, fwd: [0, 1], away: (p: number) => { const d = (p / (2 * Math.PI)) * stride(v); return [d * across, -d * Math.cos(angle)]; } };
    for (let k = 0; k < 240; k++) { const f = (k / 240) * c.frames, j = Math.floor(f); if (!c.on[j] || !c.down[j]?.length) { from = null; continue; } const [dx] = a.lock(c, j, st, f - j), foot = (c.down[j][0][0] + dx) * flip + (k / 240) * L * across; if (Math.abs(dx) > 0.335) { from = null; continue; } if (from === null) from = foot; n++; if (Math.abs(foot - from) > 0.04) slid++; } }
  assert.ok(n > 5000 && slid / n < 0.01, `${((100 * slid) / n).toFixed(1)}% of ${n}`);
});
test("turned over in mid-stride, she keeps the same boot on the ground", () => { const a = Object.create(SpriteActor.prototype); for (const c of clips.filter((c) => c.on)) { a.flip = 1; const as = [...Array(c.frames).keys()].map((f) => a.stepped(c, f)); a.flip = -1; const half = c.frames / 2 / c.note.turns; for (let f = 0; f < c.frames; f++) { assert.equal(as[f], f); assert.ok(Math.abs(((a.stepped(c, f) - f - half + c.frames * 1.5) % c.frames) - c.frames / 2) <= 0.5, c.id); } } });
test("a stride takes off and lands: some of it is in the air, and never more than a real runner is", () => { for (const c of clips.filter((c) => c.on && !c.tags.includes("shuffle"))) { const air = c.on.filter((o: number) => !o).length / c.frames, top = Math.max(...c.up), steps = c.on.filter((o: number, j: number) => o && !c.on[(j + c.frames - 1) % c.frames]).length; if (c.tags[0] !== "walk") assert.equal(steps, 2 * c.note.turns, `${c.id} lands ${steps} times`); if (c.tags[0] === "walk") assert.ok(air < 0.1 && top < 0.03, `${c.id} walks, and is off the ground for ${air}`); else assert.ok(air > 0.2 && air < 0.85 && top > 0.005 && top < 0.08, `${c.id} ${air} ${top}`); } });
test("a kick meets the ball low, just as the foot swings past the standing leg", () => { let low = 0, all = 0; for (const c of clips.filter((c) => c.tags[0] === "kick")) { const [x, y] = c.swing[c.events.contact]; all++; assert.ok(x > 0.1 && x < 0.55, `${c.id} at ${x}`); if (y < 0.36) low++; assert.ok(y < 0.45, `${c.id}: the boot is ${y} m up, or missing from the picture`); assert.equal(c.at[c.events.contact], 0, c.id); } assert.ok(low / all > 0.9, `${low} of ${all}`); });
test("whoever is filmed from behind has a place for her number", () => { for (const c of clips.filter((c) => Math.abs(c.view) > 125)) assert.equal(c.num?.length, c.frames, c.id); });
test("shown mirrored, her number still reads the right way round", async () => {
  const g = globalThis as any, was = g.__paint; g.__paint = async () => ({}); try {
    const c = clips.find((c) => c.id === "okafor/run_back")!, face = clips.find((c) => c.id === "okafor/run_side")!, who = { kit: { shirt: "#000000", shirt2: "#ffffff", num: "#ffffff", gk: "#ffffff" }, gk: false, num: 9 };
    const a = page(c, who, 60, 0, 9, 0, true, 1), b = page(c, who, 60, 0, 9, 0, true, -1); assert.notEqual(a, b, "one page each way round"); assert.equal(b.mirror, true); await Promise.all([a.done, b.done]); assert.equal(best(c, who, 3, 60, -1), b); assert.equal(best(c, who, 3, 60, 1), a);
    assert.equal(page(face, who, 60, 0, 9, 0, true, 1), page(face, who, 60, 0, 9, 0, true, -1), "a clip with no number needs only one");
  } finally { dropAll(); g.__paint = was; }
});
