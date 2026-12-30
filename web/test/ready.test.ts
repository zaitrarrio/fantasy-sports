import { test } from "node:test"; import assert from "node:assert/strict";
const load = (p: string): Promise<any> => import(p), S = await load("../../tools/realism/stage.ts");
/** One whole match, played the way the app plays it, without a screen. */
async function watch(view: any, each: (now: any, sc: any) => void) { const t = S.theatre(view); for (const { r, c } of S.matches("ready", 1)) for (const h of r.moments) { const sc = S.sceneFor(h, r, c); await S.play(t, sc, r, c, (now: any) => each(now, sc), 1 / 30); } return t; }
for (const view of S.VIEWS) test(`${view.name}: the film a shot needs is there, sharp enough, before the shot is shown`, async () => {
  let n = 0, soft = 0, most = 0; await watch(view, (now) => { most = Math.max(most, now.bytes); for (const s of now.players) { n++; if (s.ppm / s.need < (now.cam === "wide" || now.cam === "orbit" ? 1 : 0.9)) soft++; } });
  assert.ok(n > 3000 && soft / n < 0.01, `${soft} of ${n} shown softer than the screen`); assert.ok(most < (view.name === "phone" ? 335e6 : 1.05e9), `${(most / 1e6) | 0} MB`);
});
test("nobody snaps upright: after a fall, a slide or a dive she stays down until her film has her back on her feet", async () => {
  const tall = new Map<number, [string, number]>(); let ups = 0; let seg: any = null;
  await watch(S.VIEWS[0], (now) => { if (seg !== now.seg) { tall.clear(); seg = now.seg; } for (const s of now.players) { const c = S.clip.get(s.clip), h = (c.boxes[s.f][5] / c.ppm) * s.fit[1], was = tall.get(s.i); if (was && was[0] !== s.clip && /slide|fall|dive/.test(was[0])) { ups++; assert.ok(was[1] > h * 0.72, `${was[0]} ${was[1].toFixed(2)} → ${s.clip} ${h.toFixed(2)}`); } tall.set(s.i, [s.clip, h]); } }); void ups;
});
