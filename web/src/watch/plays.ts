// Stages each moment: turns "she scored, set up by her" into 22 people and a ball moving for a few seconds.
// The staging is invented; who did it, and how it ended, never is.
import { arc } from "./kinematics.ts";
import { whole, type Steps } from "./bits.ts";
import { streamFor, type Rng } from "../../../sim/src/rng.ts";
import type { Highlight, MatchReel } from "../lib/highlights.ts";
import { pos } from "../lib/league.ts";
import { planSteps, stride, type Plan } from "./steps.ts";
import { advance, hop, lob, RADIUS, roll, rolled, type Flight, type V3 } from "./ball.ts";

export const N = 22, FRAME = 3 + N * 11, FPS = 60;
const A = { RUN: 0, KICK: 1, SLIDE: 2, DIVE: 3, FALL: 4, HEAD: 5, JOY: 6, THROW: 7, HOLD: 8, GUARD: 9, SAD: 10, CATCH: 11, STANCE: 12, BLOCK: 13, PASS: 14, CARD: 15, KNEES: 16, SPIKE: 17, TACKLE: 18, SAVE: 19 };
const HX = 52.5, YD = 0.9144, GOAL = 50 * YD;
export type Cam = "wide" | "goal" | "close" | "behind" | "orbit" | "sideline" | "endzone";
export interface Seg { from: number; to: number; rate: number; cam: Cam; who?: number; replay?: boolean; /** a filmed cutaway instead of the 3D view */ film?: { src: string; know: number } }
export interface Scene { frames: Float32Array[]; segs: Seg[]; /** second at which the outcome is known */ hit: number; dir: number; sounds: [number, "kick" | "whistle" | "cheer" | "groan" | "net" | "hit"][]; net?: [number, number, number]; /** where every foot lands, per player; null for players who are off the field */ plans?: (Plan | null)[]; /** seconds at which somebody touches the ball */ touches?: number[] }
type Pt = [number, number];
/** Where a player is and how fast she is moving, while the scene is being worked out. */
type See = (i: number) => { x: number; z: number; vx: number; vz: number };
/** Where a player wants to be. Someone marking an opponent watches her live through `see`; without it she is at her starting place. */
type Track = (t: number, see?: See) => Pt;
/** A line the ball is about to travel along, which bystanders keep clear of. */
interface Lane { t0: number; t1: number; a: Pt; b: Pt }
interface Actor { track: Track; /** steps round other people instead of through them */ yields?: boolean; /** when she has done her part with the ball and moves like everyone else */ free?: number; /** starts at the pace of this player, whom she is following */ like?: number; vmax: number; acts: [number, number, number, number][]; push: [number, number, number, number][]; face?: (t: number) => number | null; tuck?: Pt; hide?: boolean }
type Ball = { t0: number; t1: number } & ({ carry: number; mode: "foot" | "arm" | "hands" } | { fly: Pt | number; y0?: number; y1: number; apex: number; /** soccer: how it gets there. Without it, along the ground when `apex` is 0 and through the air otherwise */ how?: "hop"; curl?: number; lift?: number } | { rest: Pt } | { /** soccer: on its own, at this speed or the one it had */ free: V3 | null });

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => { const x = clamp(t, 0, 1); return x * x * (3 - 2 * x); };
/** Path through timed points: [t, x, z]. */
const path = (...p: [number, number, number][]): Track => (t) => { if (t <= p[0][0]) return [p[0][1], p[0][2]]; for (let i = 1; i < p.length; i++) if (t <= p[i][0]) { const u = (t - p[i - 1][0]) / (p[i][0] - p[i - 1][0]); return [lerp(p[i - 1][1], p[i][1], u), lerp(p[i - 1][2], p[i][2], u)]; } const l = p[p.length - 1]; return [l[1], l[2]]; };
/** The same, rounded: she bends her run through the points instead of turning at them. */
const curve = (...p: [number, number, number][]): Track => {
  const slope = p.map((_, i) => { const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], w = b[0] - a[0] || 1; return [(b[1] - a[1]) / w, (b[2] - a[2]) / w]; });
  return (t) => { if (t <= p[0][0]) return [p[0][1], p[0][2]]; for (let i = 1; i < p.length; i++) if (t <= p[i][0]) { const a = p[i - 1], b = p[i], w = b[0] - a[0], u = (t - a[0]) / w, u2 = u * u, u3 = u2 * u, h = (k: 1 | 2) => (2 * u3 - 3 * u2 + 1) * a[k] + (u3 - 2 * u2 + u) * w * slope[i - 1][k - 1] + (3 * u2 - 2 * u3) * b[k] + (u3 - u2) * w * slope[i][k - 1]; return [h(1), h(2)]; } const l = p[p.length - 1]; return [l[1], l[2]]; };
};
const actor = (track: Track, o: Partial<Actor> = {}): Actor => ({ track, vmax: 8.4, acts: [], push: [], ...o });

/** The part of somebody nearest to another player: a keeper who has dived lies along her goal line, a body long, and nobody runs across her. */
const nearest = <P extends { x: number; z: number }>(c: Actor, o: P, me: { z: number }, t: number): P => { const a = doing(c, t); if (a?.[2] !== A.DIVE || t - a[0] < 0.15) return o; const s = Math.sign(a[3]) || 1; return { ...o, z: o.z + s * clamp((me.z - o.z) * s, -0.8, 1.9) }; };
/** How a player who yields bends her run: away from anyone she would bump into within the next second, and off the ball's line. */
function swerve(i: number, t: number, cast: Actor[], at: { x: number; z: number; vx: number; vz: number }[], lanes: Lane[], far = 1, owner = -1): Pt {
  const me = at[i]; let sx = 0, sz = 0;
  for (let j = 0; j < cast.length; j++) {
    if (j === i || cast[j].hide) continue; const o = nearest(cast[j], at[j], me, t), rx = o.x - me.x, rz = o.z - me.z; if (rx * rx + rz * rz > 80) continue;
    const wx = o.vx - me.vx, wz = o.vz - me.vz, w2 = wx * wx + wz * wz, soon = w2 > 0.01 ? clamp(-(rx * wx + rz * wz) / w2, 0, far) : 0, dx = rx + wx * soon, dz = rz + wz * soon, d = Math.hypot(dx, dz), R = w2 < 3 && soon === 0 ? 0.95 : far > 1 ? 1.5 : 1.35;
    if (d < R) { const k = (7 * (1 - d / R) * (1 - (soon / far) * 0.55)) / (cast[j].yields ? 1.5 : 1), w = Math.sqrt(w2) || 1; if (d > 0.08) { sx -= (dx / d) * k; sz -= (dz / d) * k; } else { const q = i < j ? 1 : -1; sx += (-wz / w) * k * q; sz += (wx / w) * k * q; } }
  }
  if (owner >= 0 && owner !== i) { const o = at[owner], v = Math.hypot(o.vx, o.vz) || 1, wx = o.vx - me.vx, wz = o.vz - me.vz, w2 = wx * wx + wz * wz; for (const m of [0.5, 1.1]) { const rx = o.x + (o.vx / v) * m - me.x, rz = o.z + (o.vz / v) * m - me.z, soon = w2 > 0.01 ? clamp(-(rx * wx + rz * wz) / w2, 0, far) : 0, dx = rx + wx * soon, dz = rz + wz * soon, d = Math.hypot(dx, dz), R = 1.25; if (d < R && rx * rx + rz * rz < 90) { const k = 8 * (1 - d / R) * (1 - (soon / far) * 0.4), w = Math.sqrt(w2) || 1; if (d > 0.1) { sx -= (dx / d) * k; sz -= (dz / d) * k; } else { sx -= (wz / w) * k; sz += (wx / w) * k; } } } } // nobody runs through the ball at somebody else's feet
  for (const l of lanes) if (t > l.t0 - 1 && t < l.t1) { const lx = l.b[0] - l.a[0], lz = l.b[1] - l.a[1], L = Math.hypot(lx, lz) || 1, u = ((me.x - l.a[0]) * lx + (me.z - l.a[1]) * lz) / (L * L), off = ((me.x - l.a[0]) * lz - (me.z - l.a[1]) * lx) / L; if (u > 0.02 && u < 0.99 && Math.abs(off) < 1.6) { const k = 22 * (1 - Math.abs(off) / 1.6) * (off < 0 ? -1 : 1); sx += (lz / L) * k; sz -= (lx / L) * k; } }
  return [sx, sz];
}
/** What legs can do in one frame: 7 m/s² forwards, 8 to brake or turn, and never all of it at once. */
const PUSH = 6.9, HOLD = 7.8, TOP = 8.95;
function grip(ux: number, uz: number, vx: number, vz: number, dt: number): Pt {
  const u = Math.hypot(ux, uz), dx = vx - ux, dz = vz - uz; let k = 1;
  if (u > 0.4) { const a = (dx * ux + dz * uz) / u, b = (dx * uz - dz * ux) / u, e = Math.hypot(a / (a > 0 ? PUSH : HOLD), b / HOLD) / dt; if (e > 1) k = 1 / e; } else { const m = Math.hypot(dx, dz) / dt; if (m > PUSH) k = PUSH / m; }
  let x = ux + dx * k, z = uz + dz * k; const v = Math.hypot(x, z); if (v > TOP) { x *= TOP / v; z *= TOP / v; } return [x, z];
}
/** Where in a step the legs pass each other, the moment a runner looks most like someone standing. */
const PASSING = 0.94;
/** The slowest anyone jogs, in m/s: below it she is setting off or stopping. */
const JOG = 2.1;
/** How hard she stops, in m/s². */
const BRAKE = 7.4;
/** How high each keeper's hands are when the ball arrives in the film of her catching it, in metres (`caught` in tools/sprites/spec.json). */
const HANDS: Record<string, number> = { bara: 1.33, brenner: 1.56, weiss: 1.71, "kira-vance": 1.53 };
/** How far in front of her a player meets the ball: the toe of the boot, and half a ball. */
const REACH = 0.43, /** and how far to one side of her she keeps it while she runs */ OUT = 0.2;
/** Soccer: the ball moves by itself. Players touch it now and then, and every touch is the one that sends it where it has to be next. */
function* kicked(frames: Float32Array[], ball: Ball[], touches: number[]): Steps<void> {
  const n = frames.length, dt = 1 / FPS, at = (t: number) => clamp(Math.round(t * FPS), 0, n - 1), foot = (f: number, i: number, side = 0): V3 => { const v = frames[f], k = 3 + i * 11, c = Math.cos(v[k + 3]), z = Math.sin(v[k + 3]); return [v[k] + c * REACH - z * side, RADIUS, v[k + 2] + z * REACH + c * side]; }, head = (f: number, i: number, y: number): V3 => { const v = frames[f], k = 3 + i * 11; return [v[k] + Math.cos(v[k + 3]) * 0.2, y, v[k + 2] + Math.sin(v[k + 3]) * 0.2]; };
  const hands = (f: number, i: number): V3 => { const v = frames[f], k = 3 + i * 11; return [v[k] + Math.cos(v[k + 3]) * 0.3, v[k + 6] === A.STANCE ? 0.45 : 1.12, v[k + 2] + Math.sin(v[k + 3]) * 0.3]; };
  /** Where she takes a pass: off her toe when it comes to meet her, or beside her as it runs past from behind. */
  const meetsAt = (g: number, i: number): V3 => { const v = frames[g], k = 3 + i * 11, c = Math.cos(v[k + 3]), s = Math.sin(v[k + 3]), dx = v[k] - b.p[0], dz = v[k + 2] - b.p[2], L = Math.hypot(dx, dz) || 1; if ((dx * c + dz * s) / L < 0.2) return foot(g, i); const q = dx * s - dz * c > 0 ? -1 : 1; return [v[k] + c * 0.2 + s * q * 0.42, RADIUS, v[k + 2] + s * 0.2 - c * q * 0.42]; };
  let b: Flight = { p: [0, RADIUS, 0], v: [0, 0, 0], net: 1 }, f = 0; const put = (g: number) => { frames[g][0] = b.p[0]; frames[g][1] = b.p[1]; frames[g][2] = b.p[2]; }, run = (to: number, loose = false) => { while (f < to) { const was = b; b = advance(b, dt); f++; if (loose) meet(was); put(f); } };
  /** A loose ball comes off whoever it hits. */
  const meet = (was: Flight) => { if (b.p[1] > 1.8) return; for (let i = 0; i < N; i++) { const k = 3 + i * 11, v = frames[f]; if (v[k + 1] < -50 || v[k + 6] === A.DIVE) continue; const dx = b.p[0] - v[k], dz = b.p[2] - v[k + 2], d = Math.hypot(dx, dz) || 1e-3, R = 0.33; if (d > R) continue; const nx = dx / d, nz = dz / d, vx = (v[k] - frames[f - 1][k]) * FPS, vz = (v[k + 2] - frames[f - 1][k + 2]) * FPS, into = (b.v[0] - vx) * nx + (b.v[2] - vz) * nz; b = { ...b, p: [v[k] + nx * (R + 0.01), was.p[1], v[k + 2] + nz * (R + 0.01)] }; if (into < 0) { b.v = [b.v[0] - 1.35 * into * nx, b.v[1] * 0.6, b.v[2] - 1.35 * into * nz]; if (Math.abs(b.p[0]) < HX && Math.abs(b.p[0]) > HX - 24 && b.v[0] * b.p[0] > 0) b.v[0] *= -0.4; /* whoever it comes off, it never goes on towards the goal: what was saved stays saved */ touches.push(f / FPS); } } };
  const first = ball[0]; if ("carry" in first) b.p = foot(0, first.carry); else if ("rest" in first) b.p = [first.rest[0], RADIUS, first.rest[1]]; put(0);
  for (const s of ball) {
    yield; const end = s.t1 >= 90 ? n - 1 : at(s.t1); if (end <= f) continue;
    if ("rest" in s) { b = { ...b, v: [0, 0, 0] }; run(end); }
    else if ("free" in s) { if (s.free) { b = { ...b, v: s.free, curl: 0, lift: 0 }; touches.push(f / FPS); } else b = { ...b, curl: 0, lift: 0 }; run(end, true); }
    else if ("carry" in s && s.mode !== "foot") { touches.push(f / FPS); while (f < end) { f++; const h = hands(f, s.carry), u = 1 - Math.exp(-16 * dt); b = { p: b.p.map((x, j) => x + (h[j] - x) * u) as V3, v: [0, 0, 0], net: 1 }; frames[f][3 + s.carry * 11 + 9] = 1; put(f); } }
    else if ("carry" in s) {
      // She pushes it ahead and runs on to it: a touch every other stride at a sprint, every stride when slower or turning, always as a boot comes down.
      const k = 3 + s.carry * 11, beat = (g: number) => Math.floor(frames[g][k + 5] / Math.PI) !== Math.floor(frames[g - 1][k + 5] / Math.PI); for (let g = f; g <= end; g++) frames[g][k + 9] = 1;
      let side = 0; while (f < end) { yield;
        const v = frames[f][k + 4], want = v > 5.2 ? 60 : v > 2.5 ? 42 : 34; let next = end, to = 0, best = 1e9; const tries: number[] = []; if (end - f <= want * 1.35) tries.push(end); for (let g = f + 14; g < end - 13 && g < f + want * 1.5; g++) if (beat(g)) tries.push(g);
        for (const g of tries) for (const out of g === end ? [0, 0.16, -0.16, 0.24, -0.24, 0.31, -0.31, 0.36, -0.36, 0.41, -0.41, 0.46, -0.46] : [0, OUT, -OUT, 0.26, -0.26, 0.32, -0.32, 0.4, -0.4]) { // the ball must stay clear of her own legs, and within reach of them
          const p = b.p, q = foot(g, s.carry, out), L = Math.hypot(q[0] - p[0], q[2] - p[2]) || 1, v0 = Math.hypot(...roll(p, q, (g - f) / FPS)); let close = 9, away = 0; for (let h = f + 2; h < g; h += 2) { const u = rolled(v0, (h - f) / FPS) / L, m = Math.hypot(p[0] + (q[0] - p[0]) * u - frames[h][k], p[2] + (q[2] - p[2]) * u - frames[h][k + 2]); close = Math.min(close, m); away = Math.max(away, m); }
          const c = Math.abs(g - f - want) + Math.max(0, 0.36 - close) * 900 + Math.max(0, away - 1.25) * 120 + (out * side < 0 ? 4 : 0) + (out ? Math.max(0, Math.abs(out) - OUT) * 20 : 3); if (c < best) { best = c; next = g; to = out; }
        }
        touches.push(f / FPS); b = { p: [b.p[0], RADIUS, b.p[2]], v: roll(b.p, foot(next, s.carry, to), (next - f) / FPS), net: 1 }; run(next); b.p = foot(next, s.carry, to); put(next); side = to;
      }
    } else {
      const T = (end - f) / FPS, to: V3 = typeof s.fly === "number" ? (s.y1 > 1.5 ? head(end, s.fly, s.y1) : meetsAt(end, s.fly)) : [s.fly[0], s.y1, s.fly[1]], p: V3 = [b.p[0], s.y0 ?? b.p[1], b.p[2]], spin = { curl: s.curl, lift: s.lift }; touches.push(f / FPS);
      b = { p, v: s.how === "hop" ? hop(p, to, T, [8, 15], spin) : s.apex ? lob(p, to, T, spin) : roll(p, to, T), ...spin, net: 1 }; run(end); if (typeof s.fly === "number") { b.p = to; put(end); }
    }
  }
}
/** The most speed anyone keeps while she strikes a ball: she shortens her stride into it and is pulled up by the swing. */
const steady = (c: Actor, t: number) => { for (const a of c.acts) if (a[2] === A.KICK) { const u = t - a[0]; if (u > -0.22 && u < 0.75) return u < -0.04 ? 4.4 : u < 0.14 ? 3.3 : u < 0.6 ? 2.1 : 2.8; } return 99; };
/** Slowing to a stop: not in mid-stride, but so that the last step ends with her legs together. */
function halt(vx: number, vz: number, phase: number, dt: number): Pt {
  const v = Math.hypot(vx, vz), per = stride(Math.max(v, JOG)) / (2 * Math.PI), need = (v * v) / (2 * BRAKE), to = (w: number): Pt => [(vx * w) / v, (vz * w) / v]; if (v < 0.05) return [0, 0]; if (v < 1.2) return to(Math.max(0, v - BRAKE * dt));
  let left = (Math.ceil((phase - PASSING) / Math.PI - 1e-3) * Math.PI + PASSING - phase) * per; while (left < need) left += Math.PI * per;
  return left > need + v * dt * 1.5 ? to(v > JOG ? Math.max(JOG, v - 6 * dt) : v) : to(Math.sqrt(Math.max(0, (v * v * (left - v * dt)) / left))); // on at a jog until the last step, then a real stop: braking gently would leave her hanging with one foot in the air
}
const doing = (c: Actor, t: number) => { for (let i = c.acts.length - 1; i >= 0; i--) { const a = c.acts[i]; if (t >= a[0] && t < a[0] + a[1]) return a; } return undefined; };
/** Runs the actors along their tracks with real acceleration, all together so they can see each other, then lays the ball on top. */
function* bake(cast: Actor[], ball: Ball[], secs: number, dir: number, lanes: Lane[] = [], touches?: number[], /** says no to a staging before the ball is worked out */ refuse?: (f: Float32Array[]) => boolean, clear = 0): Steps<Float32Array[]> {
  const n = Math.ceil(secs * FPS) + 1, dt = 1 / FPS, frames = Array.from({ length: n }, () => new Float32Array(FRAME));
  const now = cast.map((c, i) => { const [x, z] = c.track(0), s1 = c.track(0.25), dx = s1[0] - x, dz = s1[1] - z, far = Math.hypot(dx, dz), v = c.hide ? 0 : Math.min(far / 0.25, c.vmax * 0.9) / (far || 1); return { x, z, vx: dx * v, vz: dz * v, still: v * far < 0.5, felt: -1, rest: 0, phase: v * far < 0.5 ? PASSING + (i % 2) * Math.PI : i * 1.7, face: far > 0.2 ? Math.atan2(dz, dx) : c.face?.(0) ?? 0 }; }); // everyone is already on the move when we join them
  cast.forEach((c, i) => { if (c.like !== undefined) { const m = now[c.like]; Object.assign(now[i], { vx: m.vx * 0.85, vz: m.vz * 0.85, face: m.face }); } });
  for (let k = 0; k < 6; k++) now.forEach((a, i) => { if (cast[i].yields) now.forEach((b, j) => { const dx = a.x - b.x, dz = a.z - b.z, d = Math.hypot(dx, dz); if (j !== i && !cast[j].hide && d < 1.8) { const m = (1.85 - d) * 0.6; a.x += (d ? dx / d : 1) * m; a.z += (d ? dz / d : 0) * m; } }); }); // nobody starts on top of anyone
  const see: See = (i) => now[i];
  for (let f = 0; f < n; f++) {
    if (f % 24 === 23) yield; const t = f * dt, has = touches && ball.find((q) => t >= q.t0 && t < q.t1), owner = has && "carry" in has && has.mode === "foot" ? has.carry : -1, next = cast.map((c, i): Pt => {
      let { x, z, vx, vz } = now[i]; const act = doing(c, t), push = c.push.find((p) => t >= p[0] && t < p[1]);
      const down = act && [A.FALL, A.SLIDE, A.DIVE, A.TACKLE, A.KNEES, A.SPIKE].includes(act[2]);
      let keen = 9; if (push) { vx = push[2]; vz = push[3]; }
      else if (down && (act[2] !== A.DIVE || touches && t - act[0] > 0.4)) { const v = Math.hypot(vx, vz), k = v > 0 ? Math.max(0, v - (act[2] === A.DIVE ? 10 : act[2] === A.FALL && touches ? (t - act[0] < 0.55 ? 3.4 : 9) : t - act[0] < 0.3 ? 5 : 11) * dt) / v : 0; vx *= k; vz *= k; } // momentum carries on until the turf takes it
      else {
        const [gx, gz] = c.track(t + 0.26, see); let wx = (gx - x) * 3.7, wz = (gz - z) * 3.7; const far = Math.hypot(gx - x, gz - z);
        // Nobody creeps: she stands until the spot she wants is a step away, then goes there at a jog and stops.
        if (touches && (c.yields || t > (c.free ?? 1e9))) { const o = now[i]; if (o.still ? far > 1.2 : far < 0.5 && Math.hypot(vx, vz) < 2.4) o.still = !o.still; if (o.still) [wx, wz] = halt(vx, vz, o.phase, dt); else if (far > 0.05 && far * 3.7 < JOG) { wx *= JOG / (far * 3.7); wz *= JOG / (far * 3.7); } }
        const l = Math.hypot(wx, wz), cap = down ? 0.6 : touches ? Math.min(c.vmax, steady(c, t)) : c.vmax; if (l > cap) { wx *= cap / l; wz *= cap / l; }
        if (c.yields && !down) { const [sx, sz] = swerve(i, t, cast, now, lanes, touches ? 1.35 : 1, owner), aside = Math.hypot(sx, sz); if (!now[i].still || aside > 1.6) { wx += sx; wz += sz; } const m = Math.hypot(wx, wz); if (m > cap) { wx *= cap / m; wz *= cap / m; } }
        keen = Math.hypot(wx, wz);
        // Legs push hardest from a standstill and have little left near top speed; braking and turning are limited by grip.
        const v = Math.hypot(vx, vz), ux = v > 0.3 ? vx / v : 0, uz = v > 0.3 ? vz / v : 0, ax = wx - vx, az = wz - vz, m = Math.hypot(ax, az), ahead = m > 0 ? (ax * ux + az * uz) / m : 0, power = v < 0.3 ? 11 : ahead > 0 ? lerp(13, 11 * (1 - (v / 11) ** 2) + 2.5, ahead) : 13, k = power * dt;
        if (m > k) { vx += (ax / m) * k; vz += (az / m) * k; } else { vx = wx; vz = wz; }
        // Shoulder to shoulder: she cannot close the last of the gap, and is carried along if the other one leans in.
        if (c.yields) for (let j = 0; j < cast.length; j++) { if (j === i || cast[j].hide) continue; const o = nearest(cast[j], now[j], { z }, t), rx = o.x - x, rz = o.z - z, d2 = rx * rx + rz * rz; if (d2 > 0.9 || d2 < 1e-6) continue; const d = Math.sqrt(d2), into = ((vx - o.vx) * rx + (vz - o.vz) * rz) / d - (d - 0.72) * 4; if (into > 0) { const k = (cast[j].yields ? 0.55 : 1) * into / d; vx -= rx * k; vz -= rz * k; } }
        if (c.yields) { const v = Math.hypot(vx, vz), top = c.vmax * 1.08; if (v > top) { vx *= top / v; vz *= top / v; } }
      }
      if (touches && !down && Math.hypot(now[i].vx, now[i].vz) < 0.02 && (keen < 0.6 || c.yields && t < now[i].rest && keen < 3) && Math.hypot(vx, vz) < 0.4) return [0, 0]; // standing, she is not nudged into half a step, and never sets off again the instant she has stopped
      return touches ? grip(now[i].vx, now[i].vz, vx, vz, dt) : [vx, vz];
    });
    if (refuse && f % 2 === 0 && t < clear) for (let i = 0; i < cast.length; i++) if (!cast[i].hide) for (let j = i + 1; j < cast.length; j++) if (!cast[j].hide && (now[i].x - now[j].x) ** 2 + (now[i].z - now[j].z) ** 2 < 0.36) return []; // two of them inside each other: no need to see the rest
    cast.forEach((c, i) => {
      const o = now[i]; let act = doing(c, t); if (Math.hypot(o.vx, o.vz) > 0.02 && Math.hypot(next[i][0], next[i][1]) < 0.02) o.rest = t + 0.3; [o.vx, o.vz] = next[i]; o.x += o.vx * dt; o.z += o.vz * dt; const sp = Math.hypot(o.vx, o.vz), feeling = touches && act && (act[2] === A.JOY || act[2] === A.SAD); if (!feeling) o.felt = sp < 0.9 ? -1 : -1 - ((i * 0.37) % 1) * 0.9; else if (o.felt < 0) { if (sp >= 0.9) o.felt = -1 - ((i * 0.37) % 1) * 0.9; else o.felt = Math.min(-1, o.felt + dt); if (sp < 0.9 && o.felt >= -1 && !now.some((q, j) => j !== i && j < 11 === i < 11 && q.felt >= 0 && t - q.felt < 0.25)) o.felt = t; else act = undefined; } /* arms go up, or hands to her head, once she has stopped running */ o.phase += (sp * dt * 2 * Math.PI) / stride(touches && (c.yields || t > (c.free ?? 1e9)) ? Math.max(sp, JOG) : sp); // a first or last step is as long as the others, only slower
      const want = (touches && (c.yields || t > (c.free ?? 1e9)) && sp > 1.4 && act?.[2] !== A.KICK ? null : c.face?.(t)) ?? (sp > 0.6 ? Math.atan2(o.vz, o.vx) : null); if (want !== null) { let d = (want - o.face) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; o.face += clamp(d, -(sp > 2 ? 9 : 5.5) * dt, (sp > 2 ? 9 : 5.5) * dt); }
      frames[f].set([o.x, c.hide ? -200 : 0, o.z, o.face, sp, o.phase, act?.[2] ?? 0, act ? t - (feeling ? o.felt : act[0]) : 0, act?.[3] ?? 0, 0, c.tuck && t >= c.tuck[0] && t < c.tuck[1] ? 1 : 0], 3 + i * 11);
    });
  }
  if (refuse?.(frames)) return []; yield; if (touches) yield* kicked(frames, ball, touches); else { let px = 0, py = 0.11, pz = 0;
  const hand = (f: number, i: number, mode: string): [number, number, number] => { const k = 3 + i * 11, v = frames[clamp(f, 0, n - 1)], c = Math.cos(v[k + 3]), s = Math.sin(v[k + 3]); if (mode === "foot") { const d = 0.52 + v[k + 4] * 0.05 * (1 + 0.5 * Math.sin(v[k + 5])); return [v[k] + c * d, 0.11, v[k + 2] + s * d]; } if (mode === "arm") {
      const catchReach = v[k+6] === A.CATCH ? 1 - ease((v[k+7] - .45) / .31) : 0;
      const fall = v[k+6] === A.FALL ? ease(v[k+7]/.48) : 0;
      const reach = .2 + catchReach*.29, across = .22*(1-catchReach);
      return [v[k]+c*reach-s*across,1.08+.59*catchReach-.82*fall,v[k+2]+s*reach+c*across];
    }
    if (v[k+6] === A.PASS) {
      const lift = ease((v[k+7]-.1)/.5);
      return [v[k]+c*.35,1.15+lift*.8,v[k+2]+s*.35];
    } return [v[k] + c * 0.36, v[k + 6] === A.STANCE ? 0.45 : 1.15, v[k + 2] + s * 0.36]; };
  let start: [number, number, number] = [0, 0.11, 0], on: Ball | null = null;
  let receiver: [number,number,number] | null = null;
  for (let f = 0; f < n; f++) {
    const t = f * dt, b = ball.find((q) => t >= q.t0 && t < q.t1) ?? ball.at(-1)!;
    if (b !== on) {
      if (f) start = [px, py, pz];
      on = b;
      // Solve for the actual receiver after acceleration, braking and collisions.
      // The scripted route is only a target and can be several metres away.
      const next = ball[ball.indexOf(b)+1];
      receiver = "fly" in b && b.y1>1 && next && "carry" in next
        ? hand(Math.ceil(b.t1*FPS),next.carry,next.mode) : null;
    }
    if ("rest" in b) { const u = f ? 1 - Math.exp(-9 * dt) : 1; px += (b.rest[0] - px) * u; pz += (b.rest[1] - pz) * u; py += (0.11 - py) * u; }
    else if ("carry" in b) { frames[f][3 + b.carry * 11 + 9] = 1; const h = hand(f, b.carry, b.mode), u = f && t-b.t0<.12 && Math.hypot(h[0]-px,h[2]-pz)>.4 ? 1 - Math.exp(-24 * dt) : 1; px += (h[0] - px) * u; py += (h[1] - py) * u; pz += (h[2] - pz) * u; }
    else if ("fly" in b) { const u = clamp((t - b.t0) / (b.t1 - b.t0), 0, 1), e = receiver ?? (typeof b.fly === "number" ? hand(Math.round(b.t1 * FPS), b.fly, "foot") : [b.fly[0], 0, b.fly[1]]), y0 = b.y0 ?? start[1]; px = lerp(start[0], e[0], u); pz = lerp(start[2], e[2], u); py = lerp(y0, receiver?.[1] ?? b.y1, u) + arc(t-b.t0,b.t1-b.t0); }
    frames[f][0] = px; frames[f][1] = py; frames[f][2] = pz;
  } }
  if (dir < 0) for (const v of frames) { v[0] *= -1; v[2] *= -1; for (let k = 3; k < FRAME; k += 11) { v[k] *= -1; v[k + 2] *= -1; v[k + 3] += Math.PI; if (v[k + 6] === A.DIVE) v[k + 8] *= -1; } }
  return frames;
}

/** Who is on the field. Index 0-10 home, 11-21 away. */
export interface Cast { ids: (string | null)[]; of: Map<string, number> }
export function castOf(r: MatchReel): Cast {
  const ids: (string | null)[] = Array(N).fill(null);
  r.squads.forEach((s, i) => { const order = r.sport === "soccer" ? ["GK", "DF", "MF", "FWD"] : ["QB", "RB", "WR", "TE", "LB", "DL"]; [...s].sort((a, b) => order.indexOf(pos(a)) - order.indexOf(pos(b))).forEach((id, k) => (ids[i * 11 + k] = id)); });
  return { ids, of: new Map(ids.flatMap((id, i) => (id ? [[id, i] as [string, number]] : []))) };
}
const hidden = () => actor(() => [0, -80], { hide: true });

/** A run that cuts across `main`: it comes from side `q`, meets the line at `tc`, at the spot the other player holds `gap` seconds from then (or `back` metres behind it), and leaves on the far side. */
interface Cut { tc: number; gap: number; q: number; back?: number; /** speed and angle off straight ahead, before and after the crossing */ into: Pt; away: Pt }
const cut = (main: Track, T: number, d: number, c: Cut): Track => {
  const [mx, mz] = main(Math.max(0, c.tc + c.gap)), cx = mx - d * (c.back ?? 0), rad = Math.PI / 180, stay = (x: number, z: number): Pt => [clamp(x * d, -46, 47.5) * d, clamp(z, -31.5, 31.5)], leg = T - c.tc;
  const a = stay(cx - d * c.into[0] * c.tc * Math.cos(c.into[1] * rad), mz + c.q * c.into[0] * c.tc * Math.sin(c.into[1] * rad)), e = stay(cx + d * c.away[0] * leg * Math.cos(c.away[1] * rad), mz - c.q * c.away[0] * leg * Math.sin(c.away[1] * rad)), on = stay(e[0] + (e[0] - cx) * 0.16, e[1] + (e[1] - mz) * 0.16);
  return curve([0, ...a], [c.tc, cx, mz], [T, ...e], [T + 1.1, ...on]);
};
/** Follows an opponent, staying between her and the goal at (gx, 0) and closing from `far` to `near` metres. `inside` is how much she shades towards the middle rather than standing in front. `man` may change during the play. */
const mark = (man: (t: number) => number, start: Pt, gx: number, far: number, near: number, T: number, inside = 0.8): Track => (t, see) => {
  if (!see) return start; const m = see(man(t)), x = m.x + m.vx * 0.2, z = m.z + m.vz * 0.2, dx = gx - x, dz = -z * inside, l = Math.hypot(dx, dz) || 1, g = lerp(far, near, ease(t / (T * 0.75))); return [x + (dx / l) * g, z + (dz / l) * g];
};

// ---------- soccer ----------
const SHAPE: Record<string, Pt[]> = { DF: [[-26, -9], [-26, 9], [-27, 0]], MF: [[-6, -11], [-6, 11], [-8, 0]], FWD: [[13, -9], [13, 9], [15, 0]] };
/**
 * Everyone who is not in the move itself. One team-mate cuts across it and one overlaps or arrives from the far side; the others
 * give it width and depth. Defenders go with the runners, swap them, or cover. `mains` are the runs worth crossing, the scorer's
 * first; `ball` is where the ball is.
 */
function offTheBall(cast: Actor[], rng: Rng, att: number[], def: number[], mains: Track[], ball: Track, T: number, d: number) {
  const S = mains[0], pair: Track | null = mains.length > 1 ? mains[1] : null, out = pair ? pair(T * 0.45)[1] : 0, wing = Math.abs(out) > 15, q = rng() < 0.5 ? 1 : -1, r = (a: number, b: number) => a + rng() * (b - a), b0 = ball(0), bT = ball(T), side = Math.sign(b0[1] + S(T * 0.3)[1]) || 1, spot = (x: number, z: number): Pt => [clamp(x * d, -46, 47.5) * d, clamp(z, -31, 31)];
  const run = (i: number, track: Track, vmax = 7.9) => { cast[i] = actor(track, { vmax, yields: true }); }, bend = (a: Pt, m: Pt, e: Pt) => curve([0, ...a], [T * 0.5, ...m], [T, ...e], [T + 1, e[0] + d * 1.6, e[1] + Math.sign(e[1] - m[1]) * 0.7]);
  const across = (i: number) => { const wide = rng() < 0.5; run(i, cut(S, T, d, { tc: T * r(0.36, 0.52), gap: rng() < 0.5 ? 0.75 : -0.65, q, into: [r(5.2, 6.2), wide ? r(20, 34) : r(52, 70)], away: [r(6.2, 7.2), wide ? r(50, 66) : r(20, 36)] })); }; // over the scorer's run, sharp then straight or the other way about
  const overlap = (i: number) => run(i, cut(pair!, T, d, { tc: T * r(0.42, 0.56), gap: -0.7, q: wing ? -Math.sign(out) : -q, back: 0.5, into: [r(5.8, 6.6), r(22, 34)], away: [r(6.6, 7.4), wing ? r(12, 24) : r(30, 48)] })); // round the outside of the one on the ball
  const farSide = (i: number) => run(i, bend(spot(b0[0] + d * r(1, 6), -side * r(19, 25)), spot(lerp(b0[0], bT[0], 0.5) + d * r(3, 6), -side * r(15, 19)), spot(bT[0] + d * r(1, 5), -side * r(5, 9)))); // holds the width, then attacks the far post
  const support = (i: number) => run(i, bend(spot(b0[0] - d * r(9, 13), q * r(8, 12)), spot(lerp(b0[0], bT[0], 0.5) - d * r(8, 11), q * r(0, 3)), spot(bT[0] - d * r(9, 13), -q * r(7, 11))), 7); // offers the pass back, from one side to the other
  const cover = (i: number) => run(i, bend(spot(b0[0] - d * r(18, 24), -side * r(12, 17)), spot(lerp(b0[0], bT[0], 0.5) - d * r(18, 22), -side * r(8, 11)), spot(bT[0] - d * r(21, 26), -side * r(1, 6))), 6);
  const jobs = [across, pair && rng() < (wing ? 0.85 : 0.65) ? overlap : farSide, support, farSide]; att.forEach((i, k) => (k && k === att.length - 1 ? cover : jobs[Math.min(k, 3)])(i));
  const men = att.slice(0, Math.max(0, Math.min(2, def.length - 1))), swap = rng() < 0.4 && men.length === 2 ? T * r(0.5, 0.6) : 99;
  men.forEach((m, k) => { const p = cast[m].track(0); cast[def[k]] = actor(mark((t) => (t > swap ? men[1 - k] : m), spot(p[0] + d * r(4, 8), p[1] * r(0.45, 0.8)), d * HX, r(5, 7), r(1.7, 2.4), T), { vmax: 7.7, yields: true, like: m }); });
  const back = (i: number) => run(i, bend(spot(b0[0] + d * r(3, 8), -side * r(10, 15)), spot(lerp(b0[0], bT[0], 0.5) + d * r(6, 9), -side * r(5, 9)), spot(Math.max(bT[0] * d + 2, 38) * d, -side * r(-1, 4))), 7.4), chase = (i: number) => run(i, bend(spot(b0[0] - d * r(5, 9), -q * r(9, 14)), spot(lerp(b0[0], bT[0], 0.5) - d * r(4, 7), -q * r(3, 6)), spot(bT[0] - d * r(6, 10), q * r(1, 6))), 7.2); // one drops in front of goal, one chases back through the middle
  def.slice(men.length).forEach((i, k) => (k % 2 ? chase : back)(i));
}
/** Whether a kicked ball passes through someone who has nothing to do with it before `until`. */
function blocked(frames: Float32Array[], until: number, playing: number[], cast: Actor[]): boolean {
  for (let f = 1; f < Math.min(frames.length, until * FPS); f++) {
    const v = frames[f], u = frames[f - 1]; if (v[1] > 1.85 || Math.hypot(v[0] - u[0], v[2] - u[2]) * FPS < 3) continue;
    for (let i = 0; i < cast.length; i++) if (!cast[i].hide && !playing.includes(i) && Math.hypot(v[3 + i * 11] - v[0], v[5 + i * 11] - v[2]) < (Math.hypot(v[0] - u[0], v[2] - u[2]) * FPS < 9 ? 0.38 : 0.45)) return true;
  }
  return false;
}
/** Whether everyone has been drawn into the same strip of the field a second before the finish. */
const cramped = (v: Float32Array, cast: Actor[]) => { const z = cast.flatMap((a, i) => (a.hide ? [] : [v[5 + i * 11]])); return Math.max(...z) - Math.min(...z) < 17; };
/** Stages a moment. If the ball would have to go through somebody, or the players all bunch up, everyone's runs are drawn again. */
/** Before a kick-off: half of them are in their places already, the others jog in, a different way and at a different moment each, and stop. */
function arrives([x, z]: Pt, d: number, k: number, rng: () => number): Actor {
  const to: Pt = [d * x, z], a = rng() * 6.28, far = k % 2 ? 4.5 + rng() * 4 : 0, when = 0.1 + ((k * 3) % 5) * 0.12, there = when + far / 3.1, from: Pt = [d * Math.min(x + Math.cos(a) * far, -0.7), z + Math.sin(a) * far], turn = d > 0 ? 0 : Math.PI;
  return actor((t) => { const u = far ? clamp((t - when) / (there - when), 0, 1) : 1; return [lerp(from[0], to[0], u), lerp(from[1], to[1], u)]; }, { vmax: 4, yields: true, face: (t) => (t > there - 0.2 ? turn : null) });
}

/** Their film of a header is no use: hands above the head, or hair over the eyes. Until it is shot again they score with their feet. */
const NO_HEADER = new Set(["okafor", "mensah", "ashford", "talvi", "adeleke"]);

/** The final whistle: the winners run together and celebrate as they arrive; the others stop where they are, a few with their hands on their heads, or walk over to shake hands. */
function over(s: number, k: number, n: number, won: boolean, lost: boolean, rng: () => number): Actor {
  const d = s ? 1 : -1, at: Pt = [d * (4 + (k % 4) * 3.3 + rng() * 1.6), (k - (n - 1) / 2) * 3.1 + (rng() - 0.5) * 1.6], when = 0.15 + ((k * 5) % 7) * 0.28;
  if (won) { const a = k * 2.4, r = 1.5 + (k % 3) * 0.85, to: Pt = [d * 5.6 + Math.cos(a) * r, Math.sin(a) * r * 1.5], far = Math.hypot(to[0] - at[0], to[1] - at[1]), there = when + 0.4 + far / 3.6; return actor((t) => { const u = ease(clamp((t - when) / (there - when), 0, 1)); return [lerp(at[0], to[0], u), lerp(at[1], to[1], u)]; }, { vmax: 5.4, yields: true, acts: [[there - 0.25, 9, A.JOY, 0]], face: (t) => (t > there - 0.3 ? Math.PI / 2 - (k % 3 - 1) * 0.5 : null) }); }
  const walks = k % 3 === 1, turn = (s ? Math.PI : 0) + (rng() - 0.5) * 1.6; return actor((t) => (walks && t > when + 0.4 ? [at[0] - d * Math.min(3.2, (t - when - 0.4) * 1.9), at[1]] : at), { vmax: 2.4, yields: true, acts: lost && k % 3 === 0 ? [[when, 9, A.SAD, 0]] : [], face: (t) => (walks && t > when + 0.6 ? null : turn) });
}

function* soccerScene(h: Highlight, r: MatchReel, c: Cast, seed: string, again = 0): Steps<Scene> {
  const rng = streamFor(seed, "scene", again ? `${h.order}.${again}` : `${h.order}`), second = h.order > r.moments.find((m) => m.kind === "half")!.order, homeDir = second ? -1 : 1;
  const att: 0 | 1 = h.kind === "save" ? ((1 - h.side) as 0 | 1) : h.side, dir = att === 0 ? homeDir : -homeDir;
  const off = new Set(r.moments.filter((m) => m.kind === "red" && m.order < h.order).map((m) => m.who)); // sent off earlier
  const side = (s: number) => c.ids.flatMap((id, i) => (id && !off.has(id) && Math.floor(i / 11) === s ? [i] : [])), mine = side(att), theirs = side(1 - att), role = (i: number) => pos(c.ids[i]!), out = (l: number[]) => l.filter((i) => role(i) !== "GK"), forward = (l: number[]) => [...l].sort((a, b) => ["FWD", "MF", "DF"].indexOf(role(a)) - ["FWD", "MF", "DF"].indexOf(role(b)));
  const cast: Actor[] = Array.from({ length: N }, hidden), flip = rng() < 0.5 ? -1 : 1, sounds: Scene["sounds"] = [];
  const keeper = (l: number[]) => l.find((i) => role(i) === "GK");
  if (h.kind === "kickoff" || h.kind === "half" || h.kind === "full") {
    const end = h.kind === "full", win = r.final[0] === r.final[1] ? -1 : r.final[0] > r.final[1] ? 0 : 1;
    for (const s of [0, 1]) { const l = side(s), d = s === 0 ? 1 : -1; l.forEach((i, k) => { const p = role(i), seen = l.slice(0, k).filter((x) => role(x) === p).length, [x, z] = p === "GK" ? [-47, 0] : SHAPE[p][seen % 3]; cast[i] = end && p === "GK" ? actor((t) => [(s ? 1 : -1) * Math.max(24, 34 - t * 3.2), 3], { vmax: 4, yields: true }) /* she has half the pitch to cross before she joins them */ : end ? over(s, k, l.length, win === s, win >= 0 && win !== s, rng) : arrives(s === 0 && p === "FWD" && seen < 2 ? (seen ? [-2.6, -2.8] : [-0.95, 0.35]) : [Math.min(-0.7, x * 0.6 - 9 + (p === "FWD" && seen === 0 ? 6.5 : 0)), z * 1.2], d, k, rng); }); }
    /* the whistle goes wherever the ball happens to be */ const touches: number[] = []; return { frames: yield* bake(cast, [{ t0: 0, t1: 9, rest: end ? [rng() < 0.5 ? 13 : -13, 15 + rng() * 4] : [0, 0] }], 4.6, 1, [], touches), segs: [{ from: 0, to: 4.4, rate: 1, cam: "orbit" }], hit: 0.3, dir: 1, touches, sounds: [[0.3, "whistle"], ...(end ? [[0.6, "cheer"] as [number, "cheer"]] : [])] };
  }
  if (h.kind === "yellow" || h.kind === "red") {
    const foul = c.of.get(h.who!)!, victims = out(theirs), v = victims[Math.floor(rng() * victims.length)], own = role(foul) === "GK", z = flip * (4 + rng() * (own ? 5 : 14)), x0 = own ? -26 + rng() * 4 : 8 + rng() * 14, tk = 2.1; // the booked player's side defends here
    const gm = keeper(mine), gt = keeper(theirs); if (gm !== undefined) cast[gm] = actor(() => [-49, 0]); if (gt !== undefined) cast[gt] = actor(() => [47, 0]);
    const vt = path([0, x0, z], [tk + 0.2, x0 - 15, z - flip * 3], [tk + 1.2, x0 - 17, z - flip * 3.4]); cast[v] = actor(vt, { acts: [[tk - 0.17, 9, A.FALL, 0]] });
    // She comes in from the side, going the same way, and slides to a stop a stride short of the runner's line: her legs take the ball and the feet, not the whole of her.
    const [px, pz] = vt(tk), ux = -0.55, uz = flip * 0.835, hx = px - 0.15 - ux * 2.05, hz = pz - flip * 1.08 - uz * 2.05, stop: Pt = [px - 0.5, pz - flip * 0.86]; cast[foul] = actor(path([0, hx - ux * 9.2, hz - uz * 9.2], [tk - 0.42, hx, hz], [tk + 0.3, ...stop], [tk + 5, ...stop]), { acts: [[tk - 0.42, 3.9, A.SLIDE, 0], [tk + 3.46, 5, A.SAD, 0]], push: [[tk - 0.42, tk - 0.28, ux * 5.6, uz * 5.6]], face: (t) => (t > tk + 1.4 ? Math.PI * 0.5 : null) });
    offTheBall(cast, rng, forward(victims.filter((i) => i !== v)), forward(out(mine).filter((i) => i !== foul)).reverse(), [vt], vt, tk + 1.1, -1);
    sounds.push([tk, "hit"], [tk + 0.5, "whistle"], [tk + 0.6, "groan"]);
    const touches: number[] = [], frames = yield* bake(cast, [{ t0: 0, t1: tk, carry: v, mode: "foot" }, { t0: tk, t1: 99, free: [-6.5, 1.4, flip * 4.5] }], 9, dir, [], touches); if (again < 20 && blocked(frames, tk - 0.02, [v, foul], cast)) return yield* soccerScene(h, r, c, seed, again + 1); // nobody else runs through the ball on the way
    return { touches, frames, segs: [{ from: 0, to: tk + 1.7, rate: 1, cam: "wide" }, { from: tk + 3.4, to: tk + 6.3, rate: 1, cam: "close", who: foul }], hit: tk + 3.4, dir, sounds };
  }
  // a chance: goal or save
  const goal = h.kind === "goal", gk = goal ? (h.foe ? c.of.get(h.foe) : keeper(theirs)) : c.of.get(h.who!), field = out(mine), S = goal ? c.of.get(h.who!)! : field.filter((i) => role(i) !== "DF")[Math.floor(rng() * field.filter((i) => role(i) !== "DF").length)] ?? field[0];
  const P = h.from ? c.of.get(h.from)! : goal ? null : field.filter((i) => i !== S)[Math.floor(rng() * (field.length - 1))], gkPass = P !== null && role(P) === "GK";
  const drawn = P === null ? (rng() < 0.55 ? "solo" : "long") : gkPass ? "launch" : (["through", "cross", "cutback", "wall"] as const)[Math.floor(rng() * 4)], kind = drawn === "cross" && NO_HEADER.has(c.ids[S]!) ? "cutback" : drawn, swap = rng() < 0.5; // half the time the two of them change sides on the way
  let ts = 4, shot: Pt = [42, 0], sTrack: Track = () => [0, 0], pTrack: Track | null = null, header = false; const ball: Ball[] = [], v = () => (rng() - 0.5) * 3;
  let tp = 2, first = -1; // when the pass is played; when the scorer herself plays one
  if (kind === "solo") { const z = flip * (swap ? 7 + rng() * 5 : 8 + rng() * 8); ts = 3.7; if (swap) { shot = [40, -z * 0.35]; sTrack = path([0, 17, z], [1.3, 25.5, z * 0.75], [2.6, 33.5, -z * 0.05], [ts, ...shot], [ts + 1, 42.5, shot[1]]); } else { shot = [40.5, z * 0.28]; sTrack = path([0, 15, z], [1.2, 24, z * 1.05], [2, 29, z * 0.55], [2.8, 35, z * 0.62], [ts, ...shot], [ts + 1, 43, shot[1]]); } ball.push({ t0: 0, t1: ts, carry: S, mode: "foot" }); }
  if (kind === "long") { const z = flip * (3 + rng() * 9); shot = [29.5, z * (swap ? -0.25 : 0.7)]; ts = 2.7; sTrack = path([0, 12, z], [ts, ...shot], [ts + 1, 32, shot[1]]); ball.push({ t0: 0, t1: ts, carry: S, mode: "foot" }); }
  if (kind === "through") { ts = 4.1; if (swap) { const z = flip * (4 + rng() * 4), a: Pt = [22 + v(), -z * 0.6]; shot = [41.5, z * 0.75]; pTrack = path([0, 8, -z * 0.5], [2, ...a], [4, a[0] + 7, a[1] - z * 0.7]); sTrack = path([0, 17.5, -z * 1.5], [0.95, 22.5, -z * 0.7], [1.9, 28, z * 0.35], [3.2, 37.5, z * 0.85], [ts, ...shot], [ts + 1, 44, shot[1]]); } else { const z = flip * (2 + rng() * 9), a: Pt = [23 + v(), -z * 0.5]; shot = [41.5, z * 0.75]; pTrack = path([0, 9, -z * 0.8], [2, ...a], [4, a[0] + 6, a[1]]); sTrack = path([0, 19, z * 1.5], [1.9, 28, z * 1.15], [3.2, 37.5, z * 0.9], [ts, ...shot], [ts + 1, 44, shot[1]]); } ball.push({ t0: 0, t1: 2, carry: P!, mode: "foot" }, { t0: 2, t1: 3.1, fly: S, y1: 0.11, apex: 0 }, { t0: 3.1, t1: ts, carry: S, mode: "foot" }); }
  if (kind === "wall") { const z = flip * (6 + rng() * 5); ts = 4; first = 1.25; tp = 2.1; shot = [41, -z * 0.35]; sTrack = path([0, 14, z], [first, 22, z * 0.85], [2.2, 29.5, z * 0.5], [2.9, 34.5, z * 0.1], [ts, ...shot], [ts + 1, 43.5, shot[1]]); pTrack = path([0, 22, -z * 0.8], [first, 27, -z * 0.35], [tp, 28, -z * 0.15], [4.2, 37, z * 1.25]); ball.push({ t0: 0, t1: first, carry: S, mode: "foot" }, { t0: first, t1: 1.8, fly: P!, y1: 0.11, apex: 0 }, { t0: 1.8, t1: tp, carry: P!, mode: "foot" }, { t0: tp, t1: 2.9, fly: S, y1: 0.11, apex: 0 }, { t0: 2.9, t1: ts, carry: S, mode: "foot" }); } // gives it, runs behind her, gets it back
  if (kind === "launch") { ts = 7; tp = 0.8; const z = flip * 6; shot = [40.5, z * (swap ? -0.4 : 0.7)]; pTrack = path([0, -38, 0], [0.8, -34.8, 0], [1.3, -34, 0], [9, -34, 0]); sTrack = path([0, 2, z * 1.6], [4.7, 24, z * (swap ? 0.4 : 1.1)], [ts, ...shot], [ts + 1, 43, shot[1]]); ball.push({ t0: 0, t1: 0.8, carry: P!, mode: "foot" }, { t0: 0.8, t1: 4.7, fly: S, y1: 0.16, apex: 9, how: "hop", lift: 0.0015 }, { t0: 4.7, t1: ts, carry: S, mode: "foot" }); } // too far to reach her on the full: it bounces and she runs on to it
  if (kind === "cross") { ts = 3.95; tp = 2.6; const z = flip * (19 + rng() * 5); header = true; shot = [46.5 + v() * 0.4, -flip * (0.5 + rng() * 2)]; pTrack = path([0, 24, z * 0.72], [1.2, 34, z * 0.96], [2.6, 44.5, z], [4, 46, z * 0.97]); sTrack = swap ? path([0, 25, flip * 9], [2, 35.5, flip * 4], [ts, ...shot], [ts + 1, 48, shot[1]]) : path([0, 24, -flip * 11], [2, 35, -flip * 6.5], [ts, ...shot], [ts + 1, 48, shot[1]]); ball.push({ t0: 0, t1: 2.6, carry: P!, mode: "foot" }, { t0: 2.6, t1: ts, fly: S, y1: 1.9, apex: 3.6, curl: flip * 0.004 }); }
  if (kind === "cutback") { ts = 3.75; tp = 2.9; const z = flip * (13 + rng() * 5); shot = [41.5, flip * (swap ? -1.6 : 1.6)]; pTrack = path([0, 27, z * 1.45], [2.9, 48.6, z], [4, 49, z * 0.95]); sTrack = swap ? path([0, 22, z * 0.75], [2, 32, flip * 4], [ts, ...shot], [ts + 1, 44, shot[1]]) : path([0, 21, -flip * 7], [2, 31, -flip * 2.5], [ts, ...shot], [ts + 1, 44, shot[1]]); ball.push({ t0: 0, t1: 2.9, carry: P!, mode: "foot" }, { t0: 2.9, t1: ts, fly: S, y1: 0.11, apex: 0 }); }
  const holder = (i: number) => (i === S ? sTrack : pTrack!), moves = [...ball], began = (k: number): Pt => { const b = moves[k - 1]; return "carry" in b ? holder(b.carry)(b.t1) : ended(k - 1); }, ended = (k: number): Pt => { const b = moves[k] as Extract<Ball, { fly: unknown }>; return typeof b.fly === "number" ? holder(b.fly)(b.t1) : b.fly; };
  /** Where the ball is on its way to the shot. */
  const at: Track = (t) => { const k = Math.max(0, moves.findIndex((b) => t < b.t1)), b = t >= ts ? moves.at(-1)! : moves[k]; if ("carry" in b) return holder(b.carry)(Math.min(t, ts)); if (t >= ts) return shot; const a = began(k), e = ended(k), u = (t - b.t0) / (b.t1 - b.t0); return [lerp(a[0], e[0], u), lerp(a[1], e[1], u)]; };
  const corner: Pt = [HX - 5, flip * (HX - 24)], end = ts + (goal ? 6.6 : 2.7), aim = (goal ? 2.4 + rng() * 0.75 : 1.5 + rng() * 0.8) * (rng() < 0.5 ? -1 : 1), D = Math.hypot(HX - shot[0], aim - shot[1]), fly = D / (header ? 17 : 25), tg = ts + fly;
  let height = 0.35 + rng() * (header ? 1.2 : 1.7);
  /** Which way she faces as she passes at `when`: her body opens towards the ball's path, as far as hips allow while she runs. */
  const opens = (tr: Track, when: number) => { const k = moves.findIndex((b) => b.t0 === when && "fly" in b), a = tr(when - 0.15), b = tr(when + 0.05), e = ended(k), go = Math.atan2(b[1] - a[1], b[0] - a[0]), d = Math.atan2(e[1] - b[1], e[0] - b[0]) - go; return go + clamp(Math.atan2(Math.sin(d), Math.cos(d)), -0.78, 0.78); };
  const run = sTrack, knees = h.order % 3 !== 0; cast[S] = actor((t) => (goal && t > ts + 0.7 ? corner : run(Math.min(t, ts + 0.7))), { vmax: 8.7, free: ts + 0.65, acts: [header ? [ts - 0.4, 1.0, A.HEAD, 0] : [ts - 0.34, 0.95, A.KICK, 0.9], ...(first > 0 ? [[first - 0.34, 0.8, A.KICK, 0.6] as [number, number, number, number]] : []), ...(goal ? [(knees ? [ts + 3.75, 9, A.KNEES, 0] : [ts + 4.2, 9, A.JOY, 0]) as [number, number, number, number]] : [[tg + 0.7, 9, A.SAD, 0] as [number, number, number, number]])], face: (t) => (goal && !knees && t > ts + 4.3 ? Math.PI * 0.5 * flip : first > 0 && Math.abs(t - first) < 0.22 ? opens(run, first) : Math.abs(t - ts) < 0.25 ? Math.atan2(aim - shot[1], HX - shot[0]) : null) });
  if (pTrack) { const tr = pTrack; cast[P!] = actor((t) => (goal && t > ts + 1 ? [corner[0] - 2.2, corner[1] - flip * 1.2] : tr(t)), { vmax: 8.8, free: tp + 0.5, acts: [[tp - 0.34, 0.8, A.KICK, 0.6], ...(goal ? [[ts + 5, 9, A.JOY, 0] as [number, number, number, number]] : [])], face: (t) => (Math.abs(t - tp) < 0.22 ? opens(tr, tp) : null) }); }
  const mates = forward(field.filter((i) => i !== S && i !== P)), marks = forward(out(theirs)).reverse(), paired = [S, P].filter((m): m is number => m !== null && role(m) !== "GK"), guards = marks.slice(0, paired.length), first3 = P !== null && pTrack && !gkPass ? [sTrack, pTrack] : [sTrack];
  offTheBall(cast, rng, mates, marks.slice(paired.length), first3, gkPass ? sTrack : at, ts, 1);
  /** Two of the side that conceded put their hands on their heads, one after the other; the rest just come to a stop. */
  let low = 0; const grief = (): Actor["acts"] => (low++ < 2 ? [[tg + 0.2 + low * 0.7, 9, A.SAD, 0]] : []);
  if (goal) mates.forEach((i, k) => { const tr = cast[i].track; cast[i] = actor((t, see) => (t > ts + 1 ? [corner[0] - 1.8 - k * 1.3, corner[1] - flip * (2.4 + (k % 2) * 1.8)] : tr(t, see)), { yields: true, acts: [[ts + 5.4, 9, A.JOY, 0]] }); });
  // The two in the move each have a shadow: goal side, closing in, always reacting a moment late, and beaten just before the shot.
  guards.forEach((i, k) => {
    const m = paired[k], tr = holder(m), from = tr(0), side = rng() < 0.5 ? 1 : -1, near = kind === "long" ? 4.6 : m === S ? 1.8 : 2, start: Pt = [Math.min(from[0] + 4 + rng() * 4, 48), from[1] * (0.35 + rng() * 0.3) + side * (2 + rng() * 3)], hold = mark(() => m, start, HX, 6, near, ts, m === S ? 0.8 : 0.12);
    cast[i] = actor((t, see) => { if (!see || (m === S && t < ts - 0.7) || (m !== S && t < ts + 0.4)) return hold(t, see); const q = see(m), w = Math.sign(see(i).z - q.z) || side; return t < ts + 0.4 ? [q.x + 0.5, q.z + w * 1.7] : [Math.min(tr(ts)[0] + 1.5, 49), tr(ts)[1] + w * 2.6]; }, { vmax: 7.9, yields: true, like: m, acts: goal ? grief() : [] });
  });
  if (goal) for (const i of marks.slice(paired.length)) cast[i].acts.push(...grief());
  const mg = keeper(mine); if (mg !== undefined && mg !== P && mg !== S) cast[mg] = actor(() => [-34, 0], { vmax: 4, free: 0 });
  const gkz = clamp(shot[1] * 0.16, -1, 1), dz = Math.sign(aim - gkz) || 1; let grab = false;
  if (gk !== undefined) {
    const need = Math.abs(aim - gkz), dive = need > 0.75, reach = goal ? Math.max(0, need - 2.3) : need - 0.5, td = tg - 0.42 + (goal ? 0.12 : 0); const luck = rng(); grab = !goal && (!dive || luck < 0.45); // a shot straight at her is caught
    const held = !goal && !dive, near = goal ? 0 : Math.max(0, need - 1.3), hz = held ? aim : gkz + dz * near; height = held ? HANDS[c.ids[gk]!] ?? 1.45 : goal ? height : height < 0.8 ? 0.28 + (height - 0.35) * 0.4 : 0.75 + (height - 0.35) * 0.32; // a low one she goes down for, to a hand's height off the grass; she gets her body behind it, and it comes to her hands; what she saves at full stretch is at a height a dive reaches, and she has read it well enough to be one dive away
    cast[gk] = actor((t) => (t < td ? [HX - 1.3, lerp(clamp(at(0)[1] * 0.1, -1.6, 1.6), hz, ease(t / ts))] : [HX - (held ? 0.72 : 1.1), hz + dz * Math.max(0, reach - near)]), { vmax: 3, face: () => Math.PI, acts: [[0, td, A.GUARD, 0], dive ? [td, 9, A.DIVE, dz * (0.4 + clamp(height / 2.4, 0, 1))] : [td, goal ? 1.6 : 9, A.SAVE, 0], ...(goal && !dive ? [[td + 1.8, 9, A.SAD, 0] as [number, number, number, number]] : [])], push: dive ? [[td, td + 0.5, 0, dz * Math.max(0.6, (reach - near) / 0.5)]] : [] });
  }
  ball.push({ t0: ts, t1: tg, fly: goal ? [HX + 0.3, aim] : [HX - 1.05, aim], y0: header ? 2.02 : undefined, y1: height, apex: 1, curl: header ? 0 : (rng() - 0.5) * 0.011, lift: header ? 0 : (rng() - 0.6) * 0.004 });
  if (goal) ball.push({ t0: tg, t1: 99, free: null }); // on into the net, which stops it
  else if (grab) ball.push({ t0: tg, t1: 99, carry: gk!, mode: "hands" });
  else ball.push({ t0: tg, t1: 99, free: [-(2.6 + rng() * 2.6), 1.4 + rng() * 2.4, dz * (5.5 + rng() * 3)] }); // off her gloves and wide
  const kicks = ball.slice(0, -1).filter((b) => "fly" in b && b.t0 <= ts).map((b) => [b.t0, "kick"] as [number, "kick"]); sounds.push(...kicks, ...(goal ? [[tg + 0.05, "net"], [tg + 0.1, "cheer"]] as Scene["sounds"] : [[tg, "hit"], [tg + 0.1, "groan"]] as Scene["sounds"]));
  const segs: Seg[] = goal ? [{ from: Math.max(0, ts - 3.6), to: tg + 0.9, rate: 1, cam: "wide" }, { from: tg + 1.1, to: tg + 5.4, rate: 1.15, cam: "close", who: S }, { from: ts - 0.9, to: tg + 0.8, rate: 0.5, cam: "goal", replay: true }] : [{ from: Math.max(0, ts - 3.2), to: tg + 1.2, rate: 1, cam: "wide" }, { from: ts - 0.3, to: tg + 1.2, rate: 0.6, cam: "behind", replay: true }]; // at full speed first, as on television
  const lanes: Lane[] = [{ t0: ts, t1: tg + 0.1, a: shot, b: [HX, aim] }, ...moves.flatMap((b, k) => { if (!("fly" in b)) return []; const a = began(k), e = ended(k), u = b.apex < 1 ? 1 : Math.min(1, 4 / Math.hypot(e[0] - a[0], e[1] - a[1])); return [{ t0: b.t0, t1: lerp(b.t0, b.t1, u), a, b: [lerp(a[0], e[0], u), lerp(a[1], e[1], u)] as Pt }]; })];
  const touches: number[] = [], late = Math.round(ts * FPS), last = again >= 40, playing = [S, ...(P === null ? [] : [P]), ...(gk === undefined ? [] : [gk])];
  const frames = yield* bake(cast, ball, end, dir, lanes, touches, (v) => !last && (Math.hypot(v[late][3 + S * 11] - shot[0], v[late][5 + S * 11] - shot[1]) > 3 || cramped(v[Math.round((tg - 1) * FPS)], cast)), last ? 0 : tg + 0.05);
  if (!last && (!frames.length || blocked(frames, tg - 0.03, playing, cast))) return yield* soccerScene(h, r, c, seed, again + 1);
  return { frames, segs, hit: tg, dir, sounds, touches, net: goal ? [dir * HX, height, dir * aim] : undefined };
}

// ---------- football ----------
function* footballScene(h: Highlight, r: MatchReel, c: Cast, seed: string): Steps<Scene> {
  const rng = streamFor(seed, "scene", `${h.order}`), q = Math.floor(h.order / 900), homeDir = q % 2 ? -1 : 1, cast: Actor[] = Array.from({ length: N }, hidden), sounds: Scene["sounds"] = [];
  if (["kickoff", "half", "full"].includes(h.kind)) {
    const end = h.kind === "full", win = r.final[0] === r.final[1] ? -1 : r.final[0] > r.final[1] ? 0 : 1;
    for (let i = 0; i < N; i++) { const s = i < 11 ? 0 : 1, k = i % 11, d = s ? 1 : -1; cast[i] = actor(() => (end ? [d * (3 + (k % 3) * 1.9), (k - 5) * 1.9] : [d * (2 + Math.floor(k / 6) * 2), ((k % 6) - 2.5) * 2.6]), { vmax: 3, face: () => (end && win === s ? Math.PI / 2 : s ? Math.PI : 0), acts: end && win >= 0 ? [[0.4, 9, win === s ? A.JOY : A.SAD, 0]] : [] }); }
    return { frames: yield* bake(cast, [{ t0: 0, t1: 9, rest: [0, 0] }], 4.6, 1), segs: [{ from: 0, to: 4.4, rate: 1, cam: "orbit" }], hit: 0.3, dir: 1, sounds: [[0.3, "whistle"], ...(end ? [[0.6, "cheer"] as [number, "cheer"]] : [])] };
  }
  const defensive = ["sack", "interception", "fumble", "takeaway"].includes(h.kind), off = (defensive ? 1 - h.side : h.side) as 0 | 1, dir = off === 0 ? homeDir : -homeDir, O = off * 11, F = (1 - off) * 11, flip = rng() < 0.5 ? 1 : -1;
  const named = (base: number, p: string[]) => c.ids.flatMap((id, i) => (id && Math.floor(i / 11) * 11 === base && p.includes(pos(id)) ? [i] : [])), used = new Set<number>();
  const take = (base: number, p: string[], want?: string): number => { const w = want ? c.of.get(want) : undefined; const i = w !== undefined && !used.has(w) ? w : [...named(base, p), ...Array.from({ length: 11 }, (_, k) => base + 10 - k).filter((x) => !c.ids[x] || !["QB"].includes(pos(c.ids[x]!)))].find((x) => !used.has(x))!; used.add(i); return i; };
  const Y = (h.yards ?? 0) * YD, back = 1 + rng() * 30, los = h.kind === "catch" || h.kind === "run" ? (h.touchdown ? GOAL - Y : clamp(GOAL - Y - 3 - rng() * 20, -38, GOAL - Y - 1)) : -20 + back, snap = 0.9;
  const QB = take(O, ["QB"], pos(h.from ?? h.who ?? h.foe ?? "marlowe") === "QB" && !defensive ? (h.from ?? h.who) : undefined), star = h.kind === "catch" || h.kind === "run" ? h.who! : h.kind === "fumble" && h.foe ? h.foe : undefined;
  const starI = star ? c.of.get(star)! : undefined; if (starI !== undefined && starI !== QB) used.add(starI);
  const starPos = star ? pos(star) : "", RB = starPos === "RB" ? starI! : take(O, ["RB"]), wide = [0, 1, 2].map((k) => (k === 0 && starPos === "WR" ? starI! : take(O, ["WR"]))), TE = starPos === "TE" ? starI! : take(O, ["TE"]), line = [0, 1, 2, 3, 4].map(() => take(O, ["LB", "DL"]));
  const defStar = defensive && h.who ? c.of.get(h.who)! : undefined; if (defStar !== undefined) used.add(defStar); const dp = h.who && defensive ? pos(h.who) : "", dl = [0, 1, 2, 3].map((k) => (k === 1 && dp === "DL" ? defStar! : take(F, ["DL"]))), lb = [0, 1, 2].map((k) => (k === 1 && dp === "LB" ? defStar! : take(F, ["LB"]))), db = [0, 1, 2, 3].map(() => take(F, [])), ball: Ball[] = [];
  const pass = ["catch", "sack", "interception"].includes(h.kind), down = (t: number, i: number): [number, number, number, number] => [t, 2.6, A.FALL, i], stance: [number, number, number, number] = [0, snap, A.STANCE, 0], ahead = () => 0, atQB = () => Math.PI;
  line.forEach((i, k) => { const z = (k - 2) * 1.75; cast[i] = actor(path([0, los - 0.7, z], [snap, los - 0.7, z], [snap + 1.6, los + (pass ? -2.4 : 1.6), z * 1.15], [6, los + (pass ? -3 : 3.4), z * 1.2]), { vmax: 4, face: ahead, acts: [stance, [snap, 9, A.BLOCK, 0]] }); });
  dl.forEach((i, k) => { const z = (k - 1.5) * 2.7; cast[i] = actor(path([0, los + 0.7, z], [snap, los + 0.7, z], [snap + 1.6, los + (pass ? -1.4 : 2.6), z * 1.1], [6, los + (pass ? -2 : 4), z]), { vmax: 4, face: atQB, acts: [stance, [snap, 9, A.BLOCK, 0]] }); });
  const qbHome: Pt = [los - 4.6, 0], deep: Pt = [los - 7.2, flip * 0.5]; cast[QB] = actor(path([0, ...qbHome], [snap + 0.4, ...qbHome], [snap + 1.6, ...deep], [9, ...deep]), { vmax: 5, face: ahead, acts: [] });
  cast[RB] = actor(path([0, los - 5, 1.8 * -flip], [snap, los - 5, 1.8 * -flip], [snap + 2, los - 4.4, 3 * -flip], [8, los - 3, 6 * -flip]), { vmax: 6, face: (t) => (t < snap ? 0 : null) });
  const wz = [19 * flip, -19 * flip, -11 * flip], x0 = los - 0.6, teZ = 5.2 * flip, plan = Math.floor(rng() * 3), route = (z: number, ...p: [number, number, number][]): Track => curve([snap, x0, z], ...p.map(([t, x, w]): [number, number, number] => [snap + t, Math.min(los + x, GOAL + 7.5), w * flip])), leave = (t: number) => (t < snap ? 0 : null);
  // Three ways to free a receiver, all by crossing: two drags that pass each other underneath, a post over an out, a slant behind a flat.
  const routes: [Track, Track, Track] = h.kind === "run" ? [route(wz[1], [1.8, 7, -14], [5, 13, -9]), route(wz[2], [1.7, 6, -7.5], [5, 12, -3]), route(teZ, [1.4, 4, 4], [5, 9, 1])]
    : plan === 0 ? [route(wz[1], [0.8, 3.6, -16.5], [3.3, 6.8, 2], [5.6, 10, 17]), route(wz[2], [1.8, 12, -11.5], [4.4, 27, -20]), route(teZ, [0.6, 2.4, 4.2], [3.2, 5, -11], [5.4, 9, -20])]
    : plan === 1 ? [route(wz[1], [1.7, 12, -18.6], [4.6, 31, -4]), route(wz[2], [1.1, 6.5, -11], [2.8, 9, -22], [5.6, 23, -23.4]), route(teZ, [1.6, 10, 6], [4.1, 13.5, -9], [6, 16, -17])]
    : [route(wz[1], [0.8, 4.6, -18.4], [3.1, 15.5, -4], [5.6, 29, 6]), route(wz[2], [0.6, 2.6, -11.6], [2.7, 4.8, -22.4], [5.2, 14, -23.4]), route(teZ, [1.5, 10, 5.8], [4.2, 23, 17])];
  wide.forEach((i, k) => { cast[i] = actor(k ? routes[k - 1] : route(wz[0], [2.2, 13, 17.5], [6, 26, 13]), { yields: true, face: leave }); }); cast[TE] = actor(routes[2], { yields: true, face: leave, acts: [stance] });
  lb.forEach((i, k) => { cast[i] = actor(path([0, los + 4.6, (k - 1) * 5], [snap + 0.4, los + 4.6, (k - 1) * 5], [snap + 2.2, los + 7, (k - 1) * 6 + flip * (k === 1 ? 4 : -3)], [7, los + 10, (k - 1) * 4 - flip * 3]), { vmax: 6, yields: true, face: (t) => (t < snap + 0.5 ? Math.PI : null), acts: [[0, snap, A.GUARD, 0]] }); }); const dz = [wz[0], wz[1], wz[2] * 0.8, 6 * flip]; db.forEach((i, k) => {
    // The two on the far side stick to their receivers through the traffic; the others read the play and drift across.
    const x = k < 2 ? 6 : 13, home: Pt = [los + x, dz[k]], hold = (tr: Track): Track => (t, see) => (!see || t < snap + 0.25 ? home : tr(t, see)), read = path([snap + 0.3, los + x + 0.5, dz[k]], [snap + 2.4, los + x + 7, dz[k] * (k === 3 ? -0.3 : 0.9)], [7, los + x + 18, dz[k] * (k === 3 ? -1.2 : 0.5)]);
    cast[i] = actor(hold(k === 1 || k === 2 ? mark(() => wide[k], home, 60, x, 1.5, 3.2, 0.5) : read), { vmax: 7.8, yields: true, face: (t) => (t < snap ? Math.PI : null), acts: [[0, snap, A.GUARD, 0]] });
  });
  ball.push({ t0: 0, t1: snap, rest: [los, 0] }, { t0: snap, t1: snap + 0.4, fly: [qbHome[0] + 0.35, 0], y1: 1.15, apex: 0.1 }, { t0: snap + 0.4, t1: 99, carry: QB, mode: "hands" }); const cutBall = (t: number) => { ball[ball.length - 1].t1 = t; };
  sounds.push([snap, "kick"]); let hit = 4, segs: Seg[] = [], end = 8, focus = QB; const L = (t: number): Seg => ({ from: 0.2, to: t, rate: 1, cam: "wide" });
  /** The scorer drops the ball to celebrate, and the beaten players drift away. */
  const drop = (tr: Track, te: number) => { const s = tr(te + 1.65), z = s[1] + 0.5; cutBall(te + 1.65); ball.push({ t0: te + 1.65, t1: te + 1.8, fly: [s[0] + 0.1, z], y1: 0.11, apex: 0 }, { t0: te + 1.8, t1: te + 2.7, fly: [s[0] + 0.9, z + 1.6], y1: 0.11, apex: 1.7 }, { t0: te + 2.7, t1: 99, rest: [s[0] + 1.1, z + 2] }); };
  let calm = 99;
  const chase = (who: number[], tr: Track, from: number, gap: number) => who.forEach((i, k) => { const old = cast[i].track; cast[i].yields = true; cast[i].track = (t, see) => { if (t < from) return old(t, see); if (t > calm) { const q = tr(calm - 1); return [q[0] - Math.sign(gap) * (7 + k * 2), q[1] + (k % 2 ? 6 : -6)]; } const p = tr(t - 0.35 - k * 0.12); return [p[0] - gap * (k % 2 ? 0.4 : 1), p[1] + (k % 2 ? 1 : -1) * (0.9 + k * 0.5)]; }; cast[i].vmax = 7.7; });
  const finish = (i: number, t: number, stop: Pt, tackler: number) => { cast[tackler].track = ((old) => (x: number, see?: See) => (x > t - 1.6 ? [stop[0] + 0.4, stop[1] + 0.6] : old(x, see)) as Pt)(cast[tackler].track); cast[tackler].yields = false; cast[i].acts.push(down(t, 0)); cast[tackler].acts.push([t - 0.25, 2.9, A.TACKLE, 0]); sounds.push([t, "hit"], [t + 0.4, "whistle"]); };
  if (h.kind === "catch") {
    const R = starI!, end0 = los + Y, z0 = R === RB ? -flip * 1.8 : R === TE ? 5.2 * flip : wz[0], air = clamp(Y * (0.45 + rng() * 0.4), 1.2, 32), cx = los + air, reach = rng(), over = rng() < 0.55, tt = snap + 1.3 + clamp(air / 26, 0, 0.9), tc = tt + 0.45 + air / 22, sx = h.touchdown ? GOAL + 4.5 : end0, te = tc + Math.max(0.5, (sx - cx) / 7.4), startX = R === RB ? los - 5 : los - 0.6, room = Math.sqrt(Math.max(0, (7.4 * (tc - snap)) ** 2 - (cx - startX) ** 2)), cz = over ? z0 - Math.sign(z0) * Math.min(Math.abs(z0) * (0.8 + reach * 0.7), room * 0.92) : z0 * (0.55 + reach * 0.35), tr = path([0, startX, z0], [snap, startX, z0], over ? [snap + (tc - snap) * 0.3, lerp(startX, cx, 0.36), lerp(z0, cz, 0.1)] : [snap + (tc - snap) * 0.6, lerp(startX, cx, 0.72), z0], [tc, cx, cz], [te, sx, cz * 0.8], [te + 3, sx + (h.touchdown ? 1.5 : 0), cz * 0.75]);
    cast[R] = actor(tr, { vmax: 9.4, face: (t) => (t < snap ? 0 : h.touchdown && t > te + 0.8 ? Math.PI / 2 : null), acts: [...(R === TE ? [stance] : []), [tc - 0.45, 0.85, A.CATCH, 0], ...(h.touchdown ? [[te + 1.1, 9, A.SPIKE, 0] as [number, number, number, number]] : [])], tuck: [tc + 0.35, h.touchdown ? te + 1.1 : 99] });
    cast[QB].acts.push([tt - 0.6, 1.2, A.PASS, 0]); cutBall(tt); ball.push({ t0: tt, t1: tc, fly: [cx + 0.25, cz], y0: 1.95, y1: 1.75, apex: 0.5 + air * 0.13 }, { t0: tc, t1: 99, carry: R, mode: "arm" }); sounds.push([tt, "kick"]);
    chase([db[0], db[3], lb[0]], tr, snap + 0.6, 1.5); if (!h.touchdown) finish(R, te, [sx, cz * 0.8], db[0]); hit = te; end = te + 4; focus = R; if (h.touchdown) { sounds.push([te - 0.4, "cheer"]); drop(tr, te); calm = te - 0.2; }
    segs = [L(te + (h.touchdown ? 0.7 : 0.9)), ...(h.touchdown ? [{ from: te + 0.9, to: te + 3.7, rate: 1, cam: "close" as Cam, who: R }, { from: tt - 0.2, to: tc + 0.7, rate: 0.45, cam: "behind" as Cam, who: R, replay: true }] : [{ from: tc - 0.6, to: tc + 0.8, rate: 0.4, cam: "close" as Cam, who: R, replay: true }])];
  } else if (h.kind === "run") {
    const R = starI!, isQB = R === QB, th = snap + (isQB ? 0.9 : 0.85), sx = h.touchdown ? GOAL + 4 : los + Y, hole = flip * (1 + rng() * 3), wideZ = hole + flip * clamp(Y * 0.3, 0, 13) * (rng() < 0.5 ? 1 : -0.6), te = th + (sx - los + 5) / 7.2, x0 = isQB ? los - 4.6 : los - 5, z0 = isQB ? 0 : -flip * 1.8, tr = path([0, x0, z0], [isQB ? th : snap, x0, z0], [th + 0.01, los - 4.3, isQB ? 0 : -flip * 0.2], [th + 0.85, los + 0.8, hole], [Math.max(th + 1.2, lerp(th, te, 0.6)), lerp(los, sx, 0.55), wideZ], [Math.max(te, th + 1.4), sx, wideZ * 0.9], [te + 4, sx + (h.touchdown ? 1.5 : 0), wideZ * 0.9]);
    cast[R] = actor(tr, { vmax: 9.2, face: (t) => (t < snap ? 0 : h.touchdown && t > te + 0.8 ? Math.PI / 2 : null), tuck: [th + 0.2, h.touchdown ? te + 1.1 : 99], acts: h.touchdown ? [[te + 1.1, 9, A.SPIKE, 0]] : [] }); cutBall(th); ball.push({ t0: th, t1: 99, carry: R, mode: "arm" });
    chase([lb[1], db[2], lb[0], db[3]], tr, th + 1, 1.7); if (!h.touchdown) finish(R, te, [sx, wideZ * 0.9], db[2]); hit = te; end = te + 4; focus = R; if (h.touchdown) { sounds.push([te - 0.4, "cheer"]); drop(tr, te); calm = te - 0.2; }
    segs = [L(te + (h.touchdown ? 0.7 : 0.9)), ...(h.touchdown ? [{ from: te + 0.9, to: te + 3.7, rate: 1, cam: "close" as Cam, who: R }, { from: th + 0.2, to: th + 1.9, rate: 0.42, cam: "behind" as Cam, who: R, replay: true }] : [])];
  } else if (h.kind === "sack") {
    const D = defStar!, ts = snap + 2.7, z = dp === "DL" ? -1.35 : 0, side = flip * 4; cast[D] = actor(path([0, los + (dp === "DL" ? 0.7 : 4.6), z], [snap, los + (dp === "DL" ? 0.7 : 4.6), z], [snap + 1.3, los - 0.6, side * 1.4], [ts, deep[0] + 0.5, deep[1] + flip * 0.5], [9, deep[0] - 2, deep[1] + flip * 3]), { vmax: 7.6, acts: [dp === "DL" ? stance : [0, snap, A.GUARD, 0], [ts - 0.3, 2.25, A.TACKLE, 0], [ts + 2, 9, A.JOY, 0]], face: (t) => (t < snap ? Math.PI : t > ts + 1.9 ? Math.PI / 2 : null) });
    cast[QB].acts.push(down(ts, 0)); hit = ts; end = ts + 5; focus = D; sounds.push([ts, "hit"], [ts + 0.3, "whistle"], [ts + 0.2, "cheer"]); segs = [L(ts + 0.9), { from: ts + 1.5, to: ts + 4.2, rate: 1, cam: "close", who: D }, { from: ts - 1.1, to: ts + 0.7, rate: 0.42, cam: "behind", who: QB, replay: true }];
  } else {
    const D = defStar ?? db[2], fum = h.kind !== "interception", tt = snap + 1.7, pz = -flip * (3 + rng() * 5), px = los + 11, tc = fum ? snap + 2.1 : tt + 0.75, sx = h.touchdown ? -GOAL - 4 : (fum ? los + 2 : px) - 9, te = tc + (fum ? 0.75 : 0) + Math.abs(sx - (fum ? los + 2 : px)) / 7.3;
    const loser = fum ? starI ?? RB : null, spot: Pt = fum ? [los + 2.4, flip * 1.4] : [px, pz], pick = fum ? tc + 0.75 : tc, from: Pt = D === db[2] ? [los + 13, dz[2]] : dp === "DL" ? [los + 0.7, -1.35] : [los + 4.6, 0];
    const tr = path([0, ...from], [snap + 0.4, ...from], [pick, ...spot], [Math.max(te, pick + 0.8), sx, spot[1] * (h.touchdown ? 2 : 1)], [te + 4, sx - (h.touchdown ? 1.5 : 0), spot[1] * (h.touchdown ? 2 : 1)]);
    cast[D] = actor(tr, { vmax: 9.3, acts: [dp === "DL" ? stance : [0, snap, A.GUARD, 0], ...(fum ? [] : [[tc - 0.45, 0.85, A.CATCH, 0] as [number, number, number, number]]), ...(h.touchdown ? [[te + 1.1, 9, A.SPIKE, 0] as [number, number, number, number]] : [])], tuck: [pick + 0.3, h.touchdown ? te + 1.1 : 99], face: (t) => (t < snap ? Math.PI : h.touchdown && t > te + 0.8 ? Math.PI / 2 : null) });
    if (fum) { const th = snap + 0.85, who = loser!; if (who === QB) { cast[QB].track = path([0, ...qbHome], [th, ...qbHome], [tc, los + 1.6, flip * 1.2], [9, los + 1.6, flip * 1.2]); cast[QB].vmax = 8; } else { const s0: Pt = who === RB ? [los - 5, -flip * 1.8] : [cast[who].track(0)[0], cast[who].track(0)[1]]; cast[who] = actor(path([0, ...s0], [snap, ...s0], [th, los - 4.3, -flip * 0.2], [tc, los + 1.6, flip * 1.2], [9, los + 1.6, flip * 1.2]), { vmax: 9, face: (t) => (t < snap ? 0 : null) }); }
      cast[who].tuck = [th + 0.2, tc]; cast[who].acts.push(down(tc, 0)); cutBall(th); ball.push({ t0: th, t1: tc, carry: who, mode: "arm" }, { t0: tc, t1: pick, fly: [spot[0] - 0.3, spot[1]], y1: 0.2, apex: 0.7 }, { t0: pick, t1: 99, carry: D, mode: "arm" }); const hitter = D === lb[2] ? lb[0] : lb[2]; const old = cast[hitter].track; cast[hitter].yields = false; cast[hitter].track = (t, see) => (t < snap + 0.4 ? old(t, see) : [los + 2.1, flip * 1.7]); cast[hitter].vmax = 7.5; cast[hitter].acts.push([tc - 0.25, 2.9, A.TACKLE, 0]); sounds.push([tc, "hit"]); }
    else { cast[QB].acts.push([tt - 0.6, 1.2, A.PASS, 0]); cutBall(tt); ball.push({ t0: tt, t1: tc, fly: [spot[0] - 0.25, spot[1]], y0: 1.95, y1: 1.75, apex: 1.1 }, { t0: tc, t1: 99, carry: D, mode: "arm" }); sounds.push([tt, "kick"]); }
    chase([RB, wide[1], TE].filter((x) => x !== loser), tr, pick + 0.3, -1.8); if (!h.touchdown) finish(D, te, [sx, spot[1]], wide[1] === loser ? wide[2] : wide[1]); if (h.touchdown) { drop(tr, te); calm = te - 0.2; } hit = h.touchdown ? te : pick; end = te + 4.2; focus = D; sounds.push([pick + 0.1, "cheer"]);
    segs = [L(te + 0.8), ...(h.touchdown ? [{ from: te + 0.9, to: te + 3.7, rate: 1, cam: "close" as Cam, who: D }] : []), { from: tc - 0.8, to: pick + 0.7, rate: 0.42, cam: "close", who: fum ? loser! : D, replay: true }];
  }
  // Track the carrier through contact and the first steps of recovery.
  if (!h.touchdown && (h.kind==="run" || h.kind==="catch")) {
    segs.push({from:Math.max(.2,hit-.78), to:Math.min(end,hit+2.38),
      rate:.83, cam:h.kind==="run"?"sideline":"endzone",who:focus,replay:true});
  }
  return { frames: yield* bake(cast, ball, end, dir), segs, hit, dir, sounds };
}
/** What the feet are doing during each action: off the ground, braced apart, striking the ball, or simply walking and running. */
const footing = (a: number) => ([A.SLIDE, A.DIVE, A.FALL, A.HEAD, A.TACKLE, A.KNEES, A.SPIKE].includes(a) ? "free" : [A.GUARD, A.STANCE, A.BLOCK].includes(a) ? "wide" : a === A.KICK ? "kick" : "walk");
/** One moment played out, a little at a time (bits.ts). */
export function* sceneSteps(h: Highlight, r: MatchReel, c: Cast): Steps<Scene> {
  const s = yield* (r.sport === "soccer" ? soccerScene : footballScene)(h, r, c, r.seed), F = s.frames; yield;
  s.plans = []; for (let i = 0; i < N; i++) { const k = 3 + i * 11; s.plans.push(F[0][k + 1] < -50 ? null : planSteps(F.length, (f, j) => F[f][k + j], FPS, footing, (i * 0.27) % 1)); if (i % 4 === 3) yield; } return s;
}
export const sceneFor = (h: Highlight, r: MatchReel, c: Cast): Scene => whole(sceneSteps(h, r, c));
export const sceneLength = (s: Scene) => s.segs.reduce((x, g) => x + (g.to - g.from) / g.rate, 0);
export type { Rng };
