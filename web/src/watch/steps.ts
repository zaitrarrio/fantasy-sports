// Footwork: from a player's path across the field, decide when and where each foot lands.
// The whole path is known in advance, so every contact gets one fixed spot on the turf and never slides.
export interface Contact { /** frames */ on: number; off: number; x: number; z: number; yaw: number }
export interface Plan { /** contacts per foot: 0 left, 1 right */ feet: [Contact[], Contact[]]; phase: Float32Array; /** acceleration in the world, m/s² */ ax: Float32Array; az: Float32Array; vx: Float32Array; vz: Float32Array }
type Kind = (anim: number) => "free" | "wide" | "kick" | "walk";

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), TAU = Math.PI * 2;
const between = (v: number, t: [number, number][]) => { if (v <= t[0][0]) return t[0][1]; for (let i = 1; i < t.length; i++) if (v <= t[i][0]) { const u = (v - t[i - 1][0]) / (t[i][0] - t[i - 1][0]); return t[i - 1][1] + (t[i][1] - t[i - 1][1]) * u; } return t[t.length - 1][1]; };
/** Metres covered by one full cycle, two steps. */
export const stride = (v: number) => between(v, [[0, 0.75], [0.6, 0.95], [1.3, 1.4], [2.2, 1.85], [3.2, 2.3], [5, 3.15], [7, 3.85], [9, 4.3]]);
/** Share of the cycle each foot is down. Under half, both feet are off the ground twice per cycle. */
export const duty = (v: number) => between(v, [[0, 0.7], [1.3, 0.62], [2, 0.54], [2.6, 0.42], [4, 0.34], [7, 0.27], [9, 0.24]]);
/** Half the distance between the feet. */
const width = (v: number, wide: boolean) => (wide ? between(v, [[0, 0.24], [2, 0.18], [4, 0.09]]) : between(v, [[0, 0.115], [1.3, 0.075], [4, 0.05], [8, 0.035]]));

const boxed = (a: Float32Array, r: number) => { const o = new Float32Array(a.length); for (let i = 0; i < a.length; i++) { let s = 0, n = 0; for (let k = Math.max(0, i - r); k <= Math.min(a.length - 1, i + r); k++) { s += a[k]; n++; } o[i] = s / n; } return o; };

/** `at` reads one player's stored values out of a frame: 0 x, 2 z, 3 facing, 6 action, 7 time in action. */
export function planSteps(n: number, at: (f: number, k: number) => number, fps: number, kind: Kind, start = 0): Plan {
  const raw = (k: number) => Float32Array.from({ length: n }, (_, f) => { const a = Math.max(0, f - 1), b = Math.min(n - 1, f + 1); return ((at(b, k) - at(a, k)) * fps) / Math.max(1, b - a); });
  const vx = boxed(raw(0), 2), vz = boxed(raw(2), 2), slope = (v: Float32Array) => boxed(Float32Array.from(v, (_, f) => { const a = Math.max(0, f - 2), b = Math.min(n - 1, f + 2); return ((v[b] - v[a]) * fps) / Math.max(1, b - a); }), 5), ax = slope(vx), az = slope(vz);
  const speed = Float32Array.from(vx, (v, f) => Math.hypot(v, vz[f])), phase = new Float32Array(n), what = Array.from({ length: n }, (_, f) => kind(at(f, 6)));
  // Cycle rate. A foot caught in the air finishes its step even when the player stops, and a player who turns on the spot steps round.
  const down = (c: number, d: number) => { const l = c - Math.floor(c), r = l + 0.5 - Math.floor(l + 0.5); return l < d && r < d; }; let turned = at(0, 3), restless = 0; phase[0] = start;
  const rate = new Float32Array(n);
  for (let f = 1; f < n; f++) {
    const v = speed[f], d = duty(v), yaw = at(f, 3); let r = v / stride(v);
    if (v < 0.35) { if (Math.abs(yaw - turned) > 0.5 && restless <= 0) restless = 1; if (restless > 0 || !down(phase[f - 1], d)) r = Math.max(r, 1.25); } else turned = yaw;
    if (restless > 0) { restless -= r / fps; if (restless <= 0) turned = yaw; }
    rate[f] = r / fps; phase[f] = phase[f - 1] + rate[f];
  }
  // Bring the standing foot under a kick: shift the cycle over the run-up so the left foot is mid-contact as the ball is struck.
  for (let f = 1; f < n; f++) if (what[f] === "kick" && what[f - 1] !== "kick") {
    const hit = Math.min(n - 1, f + Math.round(0.34 * fps)); if (speed[hit] < 0.8) continue; let gap = duty(speed[hit]) / 2 - (phase[hit] - Math.floor(phase[hit])); gap -= Math.round(gap); let a = hit; while (a > 1 && phase[hit] - phase[a] < 2.5 && what[a - 1] !== "free") a--;
    const len = phase[hit] - phase[a]; if (len < 0.8) continue; if (gap < -0.35 * len) gap += 1; for (let k = a; k < n; k++) phase[k] += gap * clamp((phase[k] - phase[a]) / len, 0, 1); }
  // Read the contacts off the cycle.
  const feet = [0, 1].map((foot) => {
    const list: Contact[] = [], c = (f: number) => { const q = phase[f] + foot * 0.5; return q - Math.floor(q); }; let on = -1;
    for (let f = 0; f <= n; f++) {
      const touching = f < n && c(f) < duty(speed[f]) && what[f] !== "free"; if (touching && on < 0) on = f; const wraps = touching && f > 0 && on < f && c(f) < c(f - 1) - 0.5;
      if (on >= 0 && (!touching || wraps)) { if (f - on > 1 || !list.length) list.push(spot(on, f - 1, foot)); on = touching ? f : -1; }
    }
    return list;
  }) as [Contact[], Contact[]];
  function spot(on: number, off: number, foot: number): Contact {
    // Stand where the player rests if they rest during this contact, otherwise halfway along the ground they cover.
    let m = -1, slow = 0.25; for (let f = on; f <= off; f++) if (speed[f] < slow) { slow = speed[f]; m = f; }
    if (m < 0) { let total = 0; for (let f = on + 1; f <= off; f++) total += speed[f]; let run = 0; m = on; while (m < off && run < total / 2) run += speed[++m]; }
    const yaw = at(m, 3), v = speed[m], w = width(v, what[m] === "wide") * (foot ? 1 : -1), g = clamp(v / 1, 0, 1), ux = v > 0.05 ? vx[m] / v : 0, uz = v > 0.05 ? vz[m] / v : 0, ahead = 0.07 * (1 - g) + between(v, [[0, 0], [1.3, 0.05], [4, -0.02], [8, -0.07]]) * g;
    // Feet land outside a turn and ahead of a stop, so the body can lean against them.
    const lx = clamp(ax[m] / 9.8, -0.7, 0.7) * 0.3 * g, lz = clamp(az[m] / 9.8, -0.7, 0.7) * 0.3 * g, fx = Math.cos(yaw), fz = Math.sin(yaw);
    const x = at(m, 0) + (g < 1 ? fx * 0.07 * (1 - g) : 0) + ux * (ahead - 0.07 * (1 - g)) - fz * w - lx, z = at(m, 2) + (g < 1 ? fz * 0.07 * (1 - g) : 0) + uz * (ahead - 0.07 * (1 - g)) + fx * w - lz;
    // A leg only reaches so far: land later, or push off sooner, when the body covers more ground than that.
    const far = (f: number) => { const dx = x - at(f, 0), dz = z - at(f, 2), v = Math.max(speed[f], 0.01), l = (dx * vx[f] + dz * vz[f]) / v, side = Math.abs(dx * vz[f] - dz * vx[f]) / v; return Math.hypot(l > 0 ? l / 0.44 : l / 0.6, side / 0.5) > 1; };
    while (on < m && far(on)) on++; let e = m; while (e < off && !far(e + 1)) e++; off = e;
    return { on, off, x, z, yaw: yaw + (foot ? 1 : -1) * 0.12 };
  }
  for (let f = 0; f < n; f++) phase[f] *= TAU; return { feet, phase, ax, az, vx, vz };
}
