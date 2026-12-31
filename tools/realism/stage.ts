// The real viewer without a screen: runs theatre.js and sprites.js over staged moments, 60 frames a second, and reports what every player's card shows.
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
export const WEB = fileURLToPath(new URL("../../web/", import.meta.url)), at = (f: string) => fileURLToPath(new URL(`../../web/public/${f}`, import.meta.url));
const g = globalThis as Record<string, any>;
g.devicePixelRatio ??= 1; g.document ??= { createElement: () => ({ getContext: () => null }) };
g.fetch = async (u: string) => { const f = at(u); return existsSync(f) ? { ok: true, status: 200, json: async () => JSON.parse(readFileSync(f, "utf8")), blob: async () => null } : { ok: false, status: 404 }; };
/** Stands in for the graphics card: a page of film is a size and a density, nothing more. */
g.__paint = async (_clip: any, ppm: number) => ({ ppm, dispose() {} });
const T = await import(WEB + "node_modules/three/build/three.module.js"), { Theatre } = await import(WEB + "src/watch/theatre.js"), S = await import(WEB + "src/watch/sprites.js");
export const { sceneFor, castOf, sceneLength, FPS } = await import(WEB + "src/watch/plays.ts"), { reel } = await import(WEB + "src/lib/highlights.ts");
export const headed = S.headed as (clip: any, f: number) => number;
export const library = await S.library(), clip = new Map<string, any>(library.clips.map((c: any) => [c.id, c]));
const notes = new URL("../sprites/clips/", import.meta.url); for (const c of clip.values()) { const f = new URL(c.id.replace("/", "-") + ".json", notes); if (!c.down && !c.reel && existsSync(f)) { const n = JSON.parse(readFileSync(f, "utf8")); for (const k of ["down", "swing"]) if (n[k]?.length === c.boxes.length) c[k] = n[k]; } }

export interface View { name: string; w: number; h: number; dpr: number; lite: boolean }
export const VIEWS: View[] = [{ name: "phone", w: 390, h: 844, dpr: 3, lite: true }, { name: "desktop", w: 1440, h: 900, dpr: 2, lite: false }];
/** One player as she appears in one frame. Distances in metres. */
export interface Seen { i: number; clip: string; f: number; ppm: number; /** canvas pixels per metre where she stands */ need: number; flip: number; x: number; z: number; /** 0 facing the camera, 180 facing away */ angle: number; across: number; side: number; speed: number; anim: number; since: number; dx: number; dy: number; lift: number; fit: [number, number]; touch: number[]; slid: number; blend: number; phase: number; /** the moment of play this comes from */ when: number; /** how steeply the camera looks down at her */ tilt: number }
export interface Shown { t: number; seg: number; cam: string; rate: number; replay: boolean; who?: number; players: Seen[]; /** bytes of film on the graphics card */ bytes: number; ball: [number, number, number]; right: [number, number]; pitch: number; p: any }

const box = (v: any) => new Proxy(function () {}, { get: (_, k) => (k in v ? v[k] : k === Symbol.toPrimitive ? () => 0 : box({})), set: (_, k, x) => ((v[k] = x), true), apply: () => undefined });
export function theatre(view: View) {
  g.devicePixelRatio = view.dpr; const t = Object.create(Theatre.prototype); Object.assign(t, { fb: false, lite: view.lite, soccerFilm: true, scene: new T.Scene(), cam: new T.PerspectiveCamera(40, view.w / view.h, 0.1, 1400), p: new T.Vector3(0, 8, 30), l: new T.Vector3(0, 1, 0), fov: 40, t: 0, cur: new T.Vector3(), slow: 0, ratio: Theatre.ratio(view.dpr), ball: new T.Mesh(), ring: new T.Mesh(), world: box({ excite: 0, exTarget: 0, t: 0 }), R: box({ capabilities: { maxTextureSize: view.lite ? 8192 : 16384 } }) }); t.size(view.w, view.h); return t;
}
/** Plays one scene through and hands over every displayed frame. `pages` collects what had to be loaded. */
export async function play(t: any, sc: any, r: any, c: any, each: (s: Shown) => void, step = 1 / 60) {
  if (t.match !== r) { await t.stock(c, () => {}, r); t.match = r; } t.begin(sc); await new Promise((k) => setTimeout(k, 0)); for (let n = 0; !t.loaded() && n < 50; n++) await new Promise((k) => setTimeout(k, 0));
  for (let clock = 0, end = sceneLength(sc); clock < end; clock += step) {
    let left = clock, i = 0; while (i < sc.segs.length - 1 && left >= (sc.segs[i].to - sc.segs[i].from) / sc.segs[i].rate) { left -= (sc.segs[i].to - sc.segs[i].from) / sc.segs[i].rate; i++; }
    const seg = sc.segs[i], at = seg.from + left * seg.rate; if (t.seg !== seg || Math.round(clock / step) % 60 === 0) await new Promise((k) => setTimeout(k, 0)); t.draw(at, seg, i, step, true, null);
    const e = t.cam.matrixWorld.elements, fwd = [-e[8], -e[9], -e[10]], half = Math.tan((t.cam.fov * Math.PI) / 360), players: Seen[] = [];
    t.actors.forEach((a: any, k: number) => {
      const n = a.now; if (!a.root.visible || !n || !a.card.visible || a.u.uSeen.value < 0.5) return; const o = a.root.position, dx = o.x - t.cam.position.x, dz = o.z - t.cam.position.z, depth = dx * fwd[0] + (0.9 - t.cam.position.y) * fwd[1] + dz * fwd[2]; if (depth < 0.5) return;
      const A = sc.frames[Math.min(sc.frames.length - 1, Math.round(at * 60))], j = 3 + k * 11, l = Math.hypot(dx, dz), ndc = new T.Vector3(o.x, 0.9, o.z).project(t.cam); if (Math.abs(ndc.x) > 1.05 || Math.abs(ndc.y) > 1.15) return;
      players.push({ i: k, clip: n.c.id, f: n.f, ppm: n.p.ppm, need: (view(t).h * t.ratio) / (2 * half * depth), flip: a.flip ?? 1, x: o.x, z: o.z, /** how far she faces to the right of the picture */ across: Math.cos(A[j + 3]) * a.right.x + Math.sin(A[j + 3]) * a.right.z, /** which side of the line from the camera to her she faces */ side: Math.sin(A[j + 3]) * dx - Math.cos(A[j + 3]) * dz > 0 ? 1 : -1, angle: (Math.acos(Math.max(-1, Math.min(1, -(Math.cos(A[j + 3]) * dx + Math.sin(A[j + 3]) * dz) / l))) * 180) / Math.PI, speed: A[j + 4], anim: A[j + 6], since: A[j + 7], dx: a.shift[0], dy: a.shift[1], lift: a.card.position.y, fit: a.fit, thin: a.thin ?? 1, touch: [...a.u.uTouch.value], slid: a.slid, blend: a.u.uMix.value, phase: A[j + 5], when: Math.round(at * 60) / 60, tilt: t.cam.position.y / l });
    });
    each({ t: at, seg: i, cam: seg.cam, rate: seg.rate, replay: !!seg.replay, who: seg.who, players, bytes: t.bytes(), ball: [t.ball.position.x, t.ball.position.y, t.ball.position.z], right: [e[0], e[2]], pitch: Math.asin(Math.max(-1, Math.min(1, -fwd[1]))), p: t.cam.position });
  }
}
const view = (t: any) => ({ w: t.W, h: t.H });
/** A run of matches nobody chose: `seed` names the run, so a new name is a new set. */
export function* matches(seed: string, n: number) { for (let s = 0, made = 0; made < n; s++) for (const i of [0, 1]) if (made++ < n) { const r = reel("soccer", `${seed}${s}`, 1 + (s % 10), i); yield { r, c: castOf(r), name: `${seed}${s}`, week: 1 + (s % 10), index: i }; } }
