/**
 * The scoreboard: plays matches nobody chose, at phone and desktop size, and measures how real they look.
 *   node tools/realism/bench.ts [--seed NAME] [--matches 40] [--note "what changed"] [--dry]
 * Writes docs/realism.json (every round), docs/realism.md (this round against the last) and the worst moments to tools/realism/out/worst.json.
 */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { at, castOf, clip, headed, library, matches, play, sceneFor, theatre, VIEWS, FPS, type Seen, type Shown } from "./stage.ts";
import { TARGETS, type Row } from "./targets.ts";

const arg = (k: string, d: string) => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] : d; }, seed = arg("seed", "bench"), count = Number(arg("matches", "40")), HERE = new URL("./", import.meta.url), DOCS = new URL("../../docs/", import.meta.url);
const pct = (v: number[], p: number) => { if (!v.length) return 0; const s = Float64Array.from(v).sort(); return s[Math.min(s.length - 1, Math.max(0, Math.round((p / 100) * (s.length - 1))))]; };
interface Bad { v: number; where: string; seed: string; week: number; index: number; moment: number; t: number; view: string }
/** Collects one measurement and remembers where it was worst. */
class Tally { v: number[] = []; ok = 0; n = 0; worst: Bad[] = []; high: boolean; constructor(high = true) { this.high = high; }
  add(x: number, pass: boolean, tag: () => Bad) { this.n++; if (pass) this.ok++; if (this.n % 7 === 0 || !pass) this.v.push(x); if (!pass) { const b = this.worst, k = this.high ? x : -x; if (b.length < 12 || k > (this.high ? b.at(-1)!.v : -b.at(-1)!.v)) { const w = tag(); const same = b.findIndex((q) => q.seed === w.seed && q.index === w.index && q.moment === w.moment && q.view === w.view); if (same >= 0) { if ((this.high ? b[same].v : -b[same].v) >= k) return; b.splice(same, 1); } b.push(w); b.sort((p, q) => (this.high ? q.v - p.v : p.v - q.v)); if (b.length > 12) b.pop(); } } }
  get share() { return this.n ? (100 * this.ok) / this.n : 100; } }
const m = Object.fromEntries(Object.keys(TARGETS).map((k) => [k, new Tally(!TARGETS[k as keyof typeof TARGETS].low)])) as Record<keyof typeof TARGETS, Tally>;

const GAIT = [[0.5, 0.9], [1.3, 1.4], [2.2, 1.85], [3.2, 2.3], [5, 3.15], [7, 3.85], [9, 4.3]], gait = (v: number) => { let i = 1; while (i < GAIT.length - 1 && v > GAIT[i][0]) i++; const a = GAIT[i - 1], b = GAIT[i]; return a[1] + ((b[1] - a[1]) * (v - a[0])) / (b[0] - a[0]); }; // metres in two steps, women's running
const LOOP = new Set(["run", "jog", "walk", "shuffle", "backpedal", "dribble"]), MOVES = { KICK: 1, HEAD: 5, PASS: 14 }, HANDS = new Set([3, 19]), LEAD: Record<number, number> = { 1: 0.34, 3: 0.42, 5: 0.4, 14: 0.3, 19: 0.42 }, BALL = 0.11;
/** Her outline as shown, any bending included. */
const box = (s: Seen) => { const c = clip.get(s.clip), b = c.boxes[s.f], top = (b[5] / c.ppm) * s.fit[1]; return { top: top + s.lift, mid: ((b[4] + b[2] / 2) / c.ppm + s.fit[0] * top * 0.55) * s.flip, wide: b[2] / c.ppm }; };
const bytes = new Map<string, number>(), weigh = (src: string) => { if (!bytes.has(src)) bytes.set(src, existsSync(at(src)) ? statSync(at(src)).size : 0); return bytes.get(src)!; };
let cpu = 0, ticks = 0, shown = 0; const memory: Record<string, number> = {}, kickoff: Record<string, number> = {};

for (const view of VIEWS) {
  const t = theatre(view); memory[view.name] = 0; kickoff[view.name] = 0;
  for (const { r, c, name, week, index } of matches(seed, count)) for (const [k, h] of r.moments.entries()) {
    const sc = sceneFor(h, r, c), F = sc.frames, bad = (v: number, at: number, where: string) => (): Bad => ({ v, where, seed: name, week, index, moment: k, t: Math.round(at * 100) / 100, view: view.name });
    if (view.name === "phone") physics(sc, h, c, bad);
    if (["kickoff", "half", "full"].includes(h.kind) && k && k % 2) continue; let last: Shown | null = null; const down = new Map<number, { x: number; z: number; f: number; from: number; clip: string; t: number }[]>(), t0 = performance.now(); shown++;
    await play(t, sc, r, c, (now) => {
      if (last && last.seg !== now.seg) down.clear(); const before = last && last.seg === now.seg ? new Map(last.players.map((p) => [p.i, p])) : new Map<number, Seen>();
      for (const s of now.players) {
        const cl = clip.get(s.clip), id = s.clip, tag = cl.tags[0], open = now.cam === "wide" || now.cam === "orbit", ratio = s.ppm / s.need; m[open ? "sharpOpen" : "sharpClose"].add(ratio, ratio >= (open ? 1 : 0.9), bad(ratio, now.t, `${id} ${now.cam}`));
        const shot = headed(cl, s.f), wrong = s.side * s.flip * shot > 0 && tag !== "dive", turned = Math.abs((wrong ? -s.angle : s.angle) - Math.abs(shot)), off = Math.min(turned, 360 - turned); /* the way round counts: 135° on the wrong side is 90° out */ m.angle.add(off, off <= 25, bad(off, now.t, `${id} is ${s.angle.toFixed(0)}° seen as ${Math.abs(shot).toFixed(0)}°${wrong ? " the wrong way round" : ""}`)); if (s.speed > 1.5) m.heading.add(off, off <= 25, bad(off, now.t, `${id} runs at ${s.angle.toFixed(0)}° seen as ${Math.abs(shot).toFixed(0)}°${wrong ? " the wrong way round" : ""}`));
        if (cl.on ? cl.on[s.f] : ((tag === "idle" || tag === "ready") && !s.anim)) { const [, , , h, , oy] = cl.boxes[s.f], under = (oy - h + 3) / cl.ppm + 0.022 + s.lift /* the cut leaves 2 cm of margin */; m.shadow.add(Math.abs(under), Math.abs(under) < 0.04, bad(under, now.t, `${id} stands ${(under * 100).toFixed(0)} cm off the turf`)); }
        const was = before.get(s.i); if (was) {
          if (LOOP.has(tag) && s.speed > 1 && !now.replay && was.clip === s.clip) { const fresh = was.f !== s.f || s.blend !== was.blend; m.smooth.add(fresh ? 1 : 0, fresh, bad(0, now.t, `${id} repeats a picture`)); }
          if (was.clip !== s.clip || was.flip !== s.flip) { const a = box(was), b = box(s), jump = Math.max(Math.abs(a.top - b.top), Math.abs(a.mid - b.mid) - 0.08); const about = Math.abs(cl.view), swing = 2 * Math.min(about, 180 - about), v = was.flip !== s.flip && was.clip === s.clip && (swing > 25 || !cl.on) ? 9 : jump; /* turned over in the middle of a clip: only film shot nearly straight on or straight behind can hide it */ m.joins.add(v, v < 0.09, bad(v, now.t, `${was.clip}→${s.clip}${was.flip !== s.flip ? " mirrored" : ""}`)); } }
        // A planted foot: follow each patch of boot from frame to frame and see how far it moves over the turf.
        const strike = [1, 14].includes(s.anim) && Math.abs(s.since - 0.34) < 0.1; if ((LOOP.has(tag) || strike) && cl.down) { const list = down.get(s.i) ?? [], keep: typeof list = []; for (const [x] of strike ? [[cl.stand]] : cl.on?.[s.f] === 0 ? [] : cl.down[s.f]) { const off = s.flip * (x + s.dx), X = s.x + now.right[0] * off, Z = s.z + now.right[1] * off, p = list.find((q) => q.clip === s.clip && q.f <= s.f && Math.abs(x - q.from) < 0.16 && q.t > now.t - 0.03); keep.push(p ? { x: p.x, z: p.z, f: s.f, from: x, clip: s.clip, t: now.t } : { x: X, z: Z, f: s.f, from: x, clip: s.clip, t: now.t }); if (p && !now.replay && (strike || cl.on?.[s.f] !== 0)) { const d = Math.abs((X - p.x) * now.right[0] + (Z - p.z) * now.right[1]); m.feet.add(d, d < 0.04, bad(d, now.t, `${id} foot slides ${(d * 100).toFixed(0)} cm at ${s.speed.toFixed(1)} m/s`)); } } down.set(s.i, keep); }
        if (LOOP.has(tag) && was && was.clip === s.clip && s.speed > 1 && s.phase > was.phase && !(s.speed < 2.1 && Math.abs(s.speed - was.speed) > 0.02) /* not while she sets off or stops: that step is as long as the next */) { const L = s.when === was.when ? gait(s.speed) : (s.speed * (s.when - was.when) * 2 * Math.PI) / (s.phase - was.phase), e = Math.abs(L / gait(s.speed) - 1); m.gait.add(e * 100, e < 0.1, bad(e * 100, now.t, `${id} ${L.toFixed(1)} m a stride at ${s.speed.toFixed(1)} m/s`)); }
        // The strike: the picture of contact, the ball leaving, and the foot at the ball, all at once.
        const lead = cl.lead ?? LEAD[s.anim]; const hands = HANDS.has(s.anim) && cl.hand && h.kind === "save"; if (lead && (Object.values(MOVES).includes(s.anim) || hands) && (hands ? s.since > lead - 0.001 && s.since < lead + 1 / FPS - 0.001 : Math.abs(s.since - lead) < 0.51 / FPS) && !now.replay && (cl.swing || tag === "header" || hands)) { const touch = cl.events.contact, sw = tag === "header" ? [cl.head[s.f][0] + 0.1, cl.head[s.f][1] - 0.02] : hands ? [cl.hand[s.f][0] * s.thin, cl.hand[s.f][1]] : cl.swing[s.f], bx = now.ball[0] * now.right[0] + now.ball[2] * now.right[1] - (s.x * now.right[0] + s.z * now.right[1]), ahead = Math.sin((s.angle * Math.PI) / 180), deep = (now.ball[0] - s.x) * now.right[1] - (now.ball[2] - s.z) * now.right[0], gap = Math.max(0, Math.hypot(bx - s.flip * (sw[0] + s.touch[2]), now.ball[1] + deep * s.tilt - sw[1] - s.touch[3] - s.lift) - BALL - 0.05), late = Math.abs(cl.at[s.f] - cl.at[touch]) / 0.4; m.strike.add(gap, gap <= 0.1 && late <= 1.01, bad(gap, now.t, `${id} ball ${(gap * 100).toFixed(0)} cm from ${tag === "header" ? "her head" : hands ? "her hands" : "the foot"}${late > 1.01 ? `, ${late} pictures off` : ""} (${ahead.toFixed(1)})`)); }
      }
      memory[view.name] = Math.max(memory[view.name], now.bytes); last = now;
    });
    cpu += performance.now() - t0; ticks += last ? 1 : 0; 
  }
  const first = matches(seed, 1).next().value!; await t.stock(first.c, () => {}, first.r); kickoff[view.name] = firstLoad(t, first.r, first.c);
}
/** Bytes that must arrive before the first whistle: the app itself and everyone standing. */
function firstLoad(t: any, r: any, c: any) { let s = 0; const seen = new Set<string>(); t.begin(sceneFor(r.moments[0], r, c)); for (const p of t.plan) { const f = `${p.clip.id} ${p.big}`; if (!seen.has(f)) { seen.add(f); s += p.big ? p.clip.reel.at[1] : p.clip.part[1]; } } return s; }

/** What the bodies and the ball do, whatever the camera. */
function physics(sc: any, h: any, c: any, bad: (v: number, at: number, where: string) => () => Bad) {
  const F: Float32Array[] = sc.frames, n = Math.min(F.length - 1, Math.ceil(Math.max(...sc.segs.map((s: any) => s.to)) * FPS)), on = c.ids.flatMap((id: string | null, i: number) => (id && F[0][4 + i * 11] > -50 ? [i] : [])) as number[], chance = h.kind === "goal" || h.kind === "save";
  for (const i of on) { const k = 3 + i * 11, who = c.ids[i]; for (let f = 2; f <= n; f++) {
    const [a, b, d] = [F[f - 2], F[f - 1], F[f]], vx = (d[k] - b[k]) * FPS, vz = (d[k + 2] - b[k + 2]) * FPS, ux = (b[k] - a[k]) * FPS, uz = (b[k + 2] - a[k + 2]) * FPS, v = Math.hypot(vx, vz), u = Math.hypot(ux, uz), ax = (vx - ux) * FPS, az = (vz - uz) * FPS, along = u > 0.3 ? (ax * ux + az * uz) / u : Math.hypot(ax, az), across = u > 0.3 ? Math.abs(ax * uz - az * ux) / u : 0;
    m.top.add(v, v <= 9.02, bad(v, f / FPS, `${who} runs ${v.toFixed(1)} m/s`)); m.push.add(along, along <= 7.1, bad(along, f / FPS, `${who} speeds up at ${along.toFixed(0)} m/s²`)); m.brake.add(-along, -along <= 8.1, bad(-along, f / FPS, `${who} stops at ${(-along).toFixed(0)} m/s²`)); m.side.add(across, across <= 8.1, bad(across, f / FPS, `${who} turns at ${across.toFixed(0)} m/s²`));
  } }
  if (!(chance || h.kind === "yellow" || h.kind === "red")) return; const touches: number[] = sc.touches ?? [], goalX = 52.5; let fast: number[] = [];
  for (let f = 2; f <= n; f++) {
    const [a, b, d] = [F[f - 2], F[f - 1], F[f]], v = [0, 1, 2].map((j) => (d[j] - b[j]) * FPS), u = [0, 1, 2].map((j) => (b[j] - a[j]) * FPS), acc = v.map((x, j) => (x - u[j]) * FPS), sp = Math.hypot(...v), up = Math.hypot(...u), inNet = Math.abs(d[0]) > goalX - 0.05, near = on.some((i) => { const k = 3 + i * 11; return Math.hypot(b[k] - b[0], b[k + 2] - b[2]) < ([3, 19].includes(b[k + 6]) ? 2.3 : 1.05); }), held = on.some((i) => d[3 + i * 11 + 9] > 0.5 && [3, 8, 19].includes(d[3 + i * 11 + 6]));
    const struck = touches.some((q) => Math.abs(q * FPS - f) < 1.6), post = Math.abs(Math.abs(d[2]) - 3.72) < 0.3 || Math.abs(d[1] - 2.5) < 0.3; let off = 0; const hard = Math.max(v[1], u[1], -v[1], -u[1]), hop = v[1] > u[1] + 0.8 && Math.min(a[1], b[1], d[1]) < 0.12 + (1.3 * hard) / FPS; fast = [up, ...fast].slice(0, 3);
    if (!held && !(struck && near)) {
      if (hop) off = sp > Math.max(...fast) + 0.3 ? 5 : 0; else if (Math.min(a[1], b[1], d[1]) > 0.135) { const drag = 0.0135 * up, want = [-drag * u[0], -9.81 - drag * u[1], -drag * u[2]], e = acc.map((x, j) => x - want[j]), par = up > 0.5 ? (e[0] * u[0] + e[1] * u[1] + e[2] * u[2]) / up : Math.hypot(...e), all = Math.hypot(...e), perp = Math.sqrt(Math.max(0, all * all - par * par)); off = Math.max(Math.abs(par) - 1.2, perp - Math.min(14, 0.022 * up * up) - 1.5); if (inNet) off = sp > up + 0.6 ? 9 : 0; }
      else if (Math.max(a[1], b[1], d[1]) < 0.125) { const gain = (Math.hypot(v[0], v[2]) - Math.hypot(u[0], u[2])) * FPS; off = gain > 0.4 ? gain : !inNet && -gain > 2.6 + 0.0145 * up * up ? -gain - 2.6 - 0.0145 * up * up : 0; }
      else off = sp > up + 0.5 ? (sp - up) * 10 : 0;
    }
    m.ball.add(off, off <= 0, bad(off, f / FPS, `ball breaks the laws of motion at ${sp.toFixed(0)} m/s, ${d[1].toFixed(1)} m up`));
    let through = 9; for (const i of on) { const k = 3 + i * 11; if ([2, 3, 4, 18, 19].includes(d[k + 6]) || touches.some((q) => Math.abs(q * FPS - f) < 4) || held) continue; if (d[1] < 1.8) through = Math.min(through, Math.hypot(d[k] - d[0], d[k + 2] - d[2]) - 0.2 - BALL); }
    if (Math.abs(Math.abs(d[0]) - goalX) < 0.17) { if (d[1] < 2.5) through = Math.min(through, Math.abs(Math.abs(d[2]) - 3.72) - 0.06 - BALL); if (Math.abs(d[2]) < 3.72) through = Math.min(through, Math.abs(d[1] - 2.5) - 0.06 - BALL); } const back = goalX + 2 - (0.9 * Math.min(d[1], 2.44)) / 2.44; if (Math.abs(d[2]) < 3.66 && Math.abs(d[0]) > goalX + 0.2) through = Math.min(through, back + 0.75 - Math.abs(d[0]));
    m.solid.add(through, through >= -0.01 /* a ball gives more than that */, bad(through, f / FPS, `ball is ${(-through * 100).toFixed(0)} cm inside someone or something`)); void post;
  }
}

const row = (k: keyof typeof TARGETS): Row => { const T = TARGETS[k], x = m[k], v = T.of === "share" ? x.share : T.of === "worst" ? x.v.reduce((p, q) => (T.low ? Math.min(p, q) : Math.max(p, q)), x.worst[0]?.v ?? 0) : pct(x.v, T.of === "p95" ? 95 : 50); return { value: Math.round(v * 100) / 100, pass: x.n > 0 && x.share >= (T.need ?? 100), share: Math.round(x.share * 100) / 100, n: x.n, worst: x.worst.slice(0, 5) }; };
const extra = JSON.parse(existsSync(new URL("out/film.json", HERE)) ? readFileSync(new URL("out/film.json", HERE), "utf8") : "{}"), rows: Record<string, Row> = Object.fromEntries(Object.keys(TARGETS).map((k) => [k, row(k as keyof typeof TARGETS)])); Object.assign(rows, extra, JSON.parse(existsSync(new URL("out/light.json", HERE)) ? readFileSync(new URL("out/light.json", HERE), "utf8") : "{}"));
const mb = (x: number) => Math.round(x / 1e5) / 10; /** The stadium, its shadows and reflections, measured once in the browser. */ const STADIUM = 27e6; rows.memory = { value: mb(memory.phone + STADIUM), pass: memory.phone + STADIUM < 350e6, share: 0, n: 1, worst: [] }; rows.memoryDesk = { value: mb(memory.desktop + STADIUM), pass: true, share: 0, n: 1, worst: [] }; rows.kickoff = { value: mb(kickoff.phone), pass: kickoff.phone < 9e6, share: 0, n: 1, worst: [] }; rows.cpu = { value: Math.round((cpu / Math.max(1, shown * 14 * 60)) * 100) / 100, pass: true, share: 0, n: shown, worst: [] };
const file = new URL("realism.json", DOCS), log = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : { rounds: [] }, round = { note: arg("note", ""), seed, matches: count, rows };
const { board } = await import("./targets.ts"), before = log.rounds.at(-1); if (!process.argv.includes("--dry")) { mkdirSync(DOCS, { recursive: true }); log.rounds.push(round); writeFileSync(file, JSON.stringify(log)); writeFileSync(new URL("realism.md", DOCS), board(log.rounds)); }
mkdirSync(new URL("out/", HERE), { recursive: true }); writeFileSync(new URL("out/worst.json", HERE), JSON.stringify(Object.entries(rows).flatMap(([k, r]) => r.pass ? [] : r.worst.map((w) => ({ target: k, ...w })))));
console.log(board([...(before ? [before] : []), round]).split("## Rounds")[0]); void library;
