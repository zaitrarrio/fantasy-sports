// A soccer ball: gravity, drag, curl, bounce, roll and net. The result of every kick is already known from the stats, so kicks are solved backwards: which kick ends there, then?
export type V3 = [number, number, number];
export const RADIUS = 0.11, G = 9.81;
/** Air resistance per metre for a size 5 ball (drag coefficient 0.25), rolling resistance of cut grass in m/s², and what a bounce keeps of its speed upwards and along. */
const DRAG = 0.0133, GRASS = 1.2, UP = 0.6, ALONG = 0.8, HX = 52.5, GH = 2.44, GW = 3.66, STEP = 1 / 240;
export interface Flight { p: V3; v: V3; /** sideways curl and lift, as shares of speed squared: 0.008 bends a free kick a metre and a half */ curl?: number; lift?: number; /** the goal it may end up in: 1 or -1, 0 for none */ net?: number }

/** The back of the net leans: how far out it hangs at each height. */
const back = (y: number) => HX + 2 - (0.9 * Math.min(Math.max(y, 0), GH)) / GH;
/** Moves the ball on by `dt` seconds, in quarter-frame steps. */
export function advance(b: Flight, dt: number): Flight {
  let [x, y, z] = b.p, [vx, vy, vz] = b.v; const n = Math.max(1, Math.round(dt / STEP)), h = dt / n, curl = b.curl ?? 0, lift = b.lift ?? 0;
  for (let i = 0; i < n; i++) {
    const s = Math.hypot(vx, vy, vz), flat = Math.hypot(vx, vz), rolling = y <= RADIUS + 1e-3 && Math.abs(vy) < 0.45;
    if (rolling) { y = RADIUS; vy = 0; if (flat > 0) { const k = Math.max(0, flat - (GRASS + DRAG * flat * flat) * h) / flat; vx *= k; vz *= k; } }
    else { const c = curl * s, u = flat > 0 ? (lift * s * vy) / flat : 0, ax = -DRAG * s * vx - c * vz - u * vx, az = -DRAG * s * vz + c * vx - u * vz, ay = -G - DRAG * s * vy + lift * s * flat; vx += ax * h; vy += ay * h; vz += az * h; }
    if (b.net && x * b.net > HX + RADIUS) { // in the goal: the net gives, holds it, and lets it drop
      const deep = x * b.net - back(y), wide = Math.abs(z) - (GW - RADIUS), high = y - (GH - RADIUS); if (deep > 0) { vx += -b.net * (260 * deep + 26 * Math.max(0, vx * b.net)) * h; vz *= 1 - 9 * h; vy *= 1 - 5 * h; } if (wide > 0) vz -= Math.sign(z) * (2600 * wide + 90 * Math.max(0, vz * Math.sign(z))) * h; if (high > 0) vy -= (260 * high + 26 * Math.max(0, vy)) * h;
      if (vx * b.net < -1.1) vx = -1.1 * b.net;
    }
    x += vx * h; z += vz * h; y += vy * h;
    if (y < RADIUS) { y = RADIUS; if (vy < -0.75) { vy *= -UP; vx *= ALONG; vz *= ALONG; } else vy = 0; }
  }
  return { ...b, p: [x, y, z], v: [vx, vy, vz] };
}
const land = (b: Flight, T: number) => { let q = b; for (let t = 0; t < T - 1e-9; t += 1 / 60) q = advance(q, Math.min(1 / 60, T - t)); return q.p; };

/** The kick that sends the ball through the air from `a` to be at `to` after `T` seconds. */
export function lob(a: V3, to: V3, T: number, spin: { curl?: number; lift?: number } = {}): V3 {
  const v: V3 = [(to[0] - a[0]) / T, (to[1] - a[1]) / T + (G * T) / 2, (to[2] - a[2]) / T];
  for (let k = 0; k < 14; k++) { const p = fly(a, v, T, spin), e = to.map((q, j) => q - p[j]); if (Math.hypot(...e) < 0.004) break; v.forEach((_, j) => (v[j] += (e[j] / T) * 1.12)); } return v;
}
/** The same flight with no ground under it, so a solution can be approached from below. */
const fly = (a: V3, v0: V3, T: number, spin: { curl?: number; lift?: number }) => { const y0 = a[1] + 60, n = Math.max(1, Math.round(T * 60)); let q: Flight = { p: [a[0], y0, a[2]], v: v0, ...spin }; for (let i = 0; i < n; i++) q = advance(q, T / n); return [q.p[0], q.p[1] - 60, q.p[2]] as V3; };
/** The pass along the ground that reaches `to` after `T` seconds: how fast it must leave the foot, worked out exactly. */
export function roll(a: V3, to: V3, T: number): V3 {
  const dx = to[0] - a[0], dz = to[2] - a[2], d = Math.hypot(dx, dz); if (d < 1e-6) return [0, 0, 0]; let v = d / T + (GRASS * T) / 2;
  for (let k = 0; k < 8; k++) { const e = d - rolled(v, T), s = (rolled(v + 0.01, T) - rolled(v, T)) / 0.01; if (Math.abs(e) < 1e-4 || s < 1e-3) break; v += e / s; } return [(v * dx) / d, 0, (v * dz) / d];
}
/** How far a ball kicked along the ground at `v` has gone after `t` seconds. */
export function rolled(v: number, t: number): number { const c = Math.sqrt(GRASS / DRAG), w = Math.sqrt(GRASS * DRAG), p = Math.atan(v / c), q = Math.max(0, p - w * t); return Math.log(Math.cos(q) / Math.cos(p)) / DRAG; }
/** The long ball that comes down short, bounces and arrives at `to`, low, after `T` seconds. */
export function hop(a: V3, to: V3, T: number, up: [number, number], spin: { curl?: number; lift?: number } = {}): V3 {
  let best: V3 = [0, 0, 0], score = 1e9; const dx = to[0] - a[0], dz = to[2] - a[2], d = Math.hypot(dx, dz);
  for (let i = 0; i <= 36; i++) { const vy = up[0] + ((up[1] - up[0]) * i) / 36; let v = (d / T) * 1.35; for (let k = 0; k < 9; k++) { const p = land({ p: a, v: [(v * dx) / d, vy, (v * dz) / d], ...spin }, T), got = ((p[0] - a[0]) * dx + (p[2] - a[2]) * dz) / d; if (Math.abs(got - d) < 0.01) break; v += ((d - got) / T) * 1.15; } const p = land({ p: a, v: [(v * dx) / d, vy, (v * dz) / d], ...spin }, T), e = Math.abs(p[1] - 0.16) + Math.abs(Math.hypot(p[0] - to[0], p[2] - to[2])) * 3; if (e < score) { score = e; best = [(v * dx) / d, vy, (v * dz) / d]; } } return best;
}
