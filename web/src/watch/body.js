// Plain JavaScript graphics code, kept out of the typechecker.
// Characters: bodies are sculpted as distance fields, meshed at load, skinned to a skeleton and shaded per pixel.
import * as T from 'three';
export const ANIM = { RUN: 0, KICK: 1, SLIDE: 2, DIVE: 3, FALL: 4, HEAD: 5, JOY: 6, THROW: 7, HOLD: 8, GUARD: 9, SAD: 10, CATCH: 11, STANCE: 12, BLOCK: 13, PASS: 14, CARD: 15, KNEES: 16, SPIKE: 17, TACKLE: 18, SAVE: 19 };
/** Seconds from the start of an action to the instant that matters: ball struck, released, caught, body hit. plays.ts keeps the same numbers. */
export const LEAD = { [ANIM.KICK]: .34, [ANIM.HEAD]: .4, [ANIM.PASS]: .6, [ANIM.CATCH]: .45, [ANIM.SAVE]: .42, [ANIM.DIVE]: .42, [ANIM.SLIDE]: .42, [ANIM.TACKLE]: .3, [ANIM.SPIKE]: .55, [ANIM.KNEES]: .35, [ANIM.FALL]: 0, [ANIM.BLOCK]: 0 };
/** The simple poses are timed a little differently, and have no pose of their own for the newer actions: [pose, seconds later]. */
const SIMPLE = { [ANIM.KICK]: [ANIM.KICK, .14], [ANIM.HEAD]: [ANIM.HEAD, .2], [ANIM.PASS]: [ANIM.PASS, .36], [ANIM.CATCH]: [ANIM.CATCH, .13], [ANIM.KNEES]: [ANIM.JOY, 0], [ANIM.SPIKE]: [ANIM.JOY, 0], [ANIM.TACKLE]: [ANIM.FALL, .25], [ANIM.SAVE]: [ANIM.HEAD, 0] };
const S = Math.SQRT1_2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, hyp = Math.hypot;
const ss = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };
const smax = (a, b, k) => -smin(-a, -b, k);
const cone = (x, y, z, ax, ay, az, bx, by, bz, r1, r2) => { const dx = bx - ax, dy = by - ay, dz = bz - az, px = x - ax, py = y - ay, pz = z - az, h = clamp((px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz), 0, 1); return hyp(px - dx * h, py - dy * h, pz - dz * h) - r1 - (r2 - r1) * h; };
const ell = (x, y, z, cx, cy, cz, rx, ry, rz) => { const a = (x - cx) / rx, b = (y - cy) / ry, c = (z - cz) / rz, k0 = hyp(a, b, c), k1 = hyp(a / rx, b / ry, c / rz); return k1 ? k0 * (k0 - 1) / k1 : -rx; };
const TORSO = [[.86, .168, .122, .0], [.95, .163, .12, 0], [1.08, .134, .102, .004], [1.2, .146, .112, .006], [1.32, .172, .13, .006], [1.42, .172, .112, -.006], [1.49, .12, .084, -.014], [1.55, .062, .062, -.014]];
function torso(x, y, z) { let i = 0; while (i < TORSO.length - 2 && y > TORSO[i + 1][0]) i++; const a = TORSO[i], b = TORSO[i + 1], t = ss(a[0], b[0], y), w = a[1] + (b[1] - a[1]) * t, d = a[2] + (b[2] - a[2]) * t, c = a[3] + (b[3] - a[3]) * t; return (Math.pow(Math.pow(Math.abs(x) / w, 2.3) + Math.pow(Math.abs(z - c) / d, 2.3), 1 / 2.3) - 1) * Math.min(w, d); }
const arm = a => [.175 + S * a, 1.455 - S * a];
export function bodySDF(x0, y, z, fb = false) {
  const x = Math.abs(x0), A = (x - .175) * S - (y - 1.455) * S;
  // skin
  const [ex, ey] = arm(.28), [wx, wy] = arm(.535), [bx, by] = arm(.12), [fx, fy] = arm(.36);
  let d = cone(x, y, z, .175, 1.455, -.005, ex, ey, -.012, .049, .035);
  d = smin(d, ell(x, y, z, bx, by, .012, .047, .058, .042), .03);
  d = smin(d, cone(x, y, z, ex, ey, -.012, wx, wy, .012, .04, .0265), .02);
  d = smin(d, cone(x, y, z, ex, ey, -.01, fx, fy, .002, .042, .043), .03);
  const [px, py] = arm(.6), [qx, qy] = arm(.675); // hand: palm, curled fingers, thumb
  d = smin(d, cone(x, y, z, wx, wy, .012, px, py, .018, .027, .034), .02); d = smin(d, cone(x, y, z, px, py, .02, qx - .012, qy - .008, .034, .03, .02), .018); d = smin(d, cone(x, y, z, px - .01, py + .01, .035, qx - .03, qy + .02, .062, .014, .011), .012);
  let leg = cone(x, y, z, .09, .9, 0, .1, .52, .008, .088, .056);
  leg = smin(leg, ell(x, y, z, .108, .7, .03, .062, .14, .05), .03);
  leg = smin(leg, ell(x, y, z, .1, .505, .026, .045, .05, .036), .02);
  let calf = cone(x, y, z, .1, .47, 0, .104, .1, -.012, .052, .036); calf = smin(calf, ell(x, y, z, .104, .35, -.03, .053, .115, .046), .03);
  leg = smin(leg, calf - ss(.45, .435, y) * .004, .02); d = Math.min(d, leg);
  let boot = cone(x, y, z, .104, .05, -.05, .11, .04, .1, .045, .041); boot = smin(boot, cone(x, y, z, .11, .036, .1, .108, .032, .175, .038, .027), .025); boot = smin(boot, cone(x, y, z, .104, .11, -.015, .105, .06, .0, .043, .05), .03); boot = smax(boot, .006 - y, .008); d = Math.min(d, boot);
  d = smin(d, cone(x, y, z, 0, 1.44, -.02, 0, 1.62, .0, .056, .048), .02);
  // shorts
  let sh = cone(x, y, z, .088, .92, 0, fb ? .102 : .116, .62, .006, .097, fb ? .078 : .087); sh = smin(sh, smax(torso(x, .92, z) + .012, Math.max(y - .98, .845 - y), .02), .03);
  sh = Math.max(sh, .625 + (x - .11) * .12 - y); d = Math.min(d, sh);
  // shirt, with sleeves
  let t = smax(torso(x, y, z), y - 1.53, .02); t = smin(t, ell(x, y, z, .078, 1.315, .078, .078, .064, .06), .05); t = smin(t, ell(x, y, z, .09, 1.36, -.075, .085, .09, .05), .05);
  t = smin(t, cone(x, y, z, .03, 1.5, -.018, .165, 1.468, -.01, .055, .062), .05);
  let sl = cone(x, y, z, .165, 1.455, -.004, arm(.2)[0], arm(.2)[1], -.004, .068, .071); sl = Math.max(sl, A - .215); t = smin(t, sl, .045);
  const fold = .0035 * Math.sin(y * 62 + x * 30 + z * 18) * ss(1.25, .95, y) + .0025 * Math.sin(x0 * 55 + y * 24); t += fold;
  return Math.min(d, Math.max(t, .885 - y + z * .06));
}
export function headSDF(x0, y, z) {
  const x = Math.abs(x0);
  let d = ell(x, y, z, 0, 1.742, -.008, .0765, .088, .097);
  d = smin(d, ell(x, y, z, 0, 1.672, .024, .06, .078, .064), .035); d = smin(d, cone(x, y, z, .04, 1.658, .01, .009, 1.614, .06, .018, .0165), .03);
  d = smin(d, ell(x, y, z, .044, 1.688, .056, .022, .018, .02), .025); d = smin(d, cone(x, y, z, 0, 1.729, .081, .042, 1.732, .066, .0095, .0085), .018);
  d = smax(d, -ell(x, y, z, .031, 1.708, .098, .019, .0135, .02), .014);
  d = smin(d, cone(x, y, z, 0, 1.718, .087, 0, 1.679, .107, .0075, .0115), .012); d = smin(d, ell(x, y, z, .0115, 1.674, .096, .008, .0075, .01), .008);
  d = smin(d, ell(x, y, z, 0, 1.6535, .085, .022, .0075, .0135), .007); d = smin(d, ell(x, y, z, 0, 1.6415, .083, .02, .0075, .012), .007); d = smax(d, -cone(x, y, z, 0, 1.6472, .099, .024, 1.648, .088, .0018, .0014), .004);
  d = smin(d, ell(x, y, z, .031, 1.708, .0735, .0165, .0155, .0165), .0025);
  let ear = ell(x, y, z, .079, 1.695, -.008, .0085, .03, .019); ear = smax(ear, -ell(x, y, z, .09, 1.698, -.003, .008, .018, .01), .006); d = smin(d, ear, .01);
  return smin(d, cone(x, y, z, 0, 1.55, -.018, 0, 1.65, -.012, .05, .047), .03);
}
const shell = (x, y, z, g) => ell(x, y, z, 0, 1.746, -.011, .081 + g, .092 + g, .1015 + g);
const strands = (x, y, z) => .0022 * Math.sin(Math.atan2(x, z) * 46 + y * 40) + .0016 * Math.sin(x * 330 + z * 210);
const hairline = (x, y, z, h = 1.782) => Math.max(z - .03 - (y - h) * 1.6, 0) > 0 ? (z - .03) * .6 - (y - h) : -1;
const EXTRA = {
  short: [(x, y, z) => { const a = Math.abs(x); let d = shell(x, y, z, .010) + strands(x, y, z); d = smax(d, Math.min((1.772 - y) * .9 + (z - .075) * .5, z - .03), .012); return smax(d, 1.69 - y + Math.max(0, z) * .8, .01); }, .1, 1.66, 1.87, -.13, .12],
  tied: [(x, y, z) => { const a = Math.abs(x); let d = shell(x, y, z, .0085) + strands(x, y, z); d = smax(d, Math.min((1.772 - y) * .9 + (z - .075) * .5, z - .03), .012); d = smax(d, 1.68 - y + Math.max(0, z) * .8, .01); d = smin(d, ell(x, y, z, 0, 1.79, -.125, .034, .034, .032) + strands(x, y, z), .015); return smin(d, cone(x, y, z, 0, 1.775, -.14, .01, 1.6, -.155, .026, .01) + strands(x, y, z), .02); }, .1, 1.56, 1.87, -.2, .12],
  crest: [(x, y, z) => { const a = Math.abs(x), r = hyp(y - 1.72, z + .01); let d = Math.max(r - .148 - .012 * Math.sin(Math.atan2(y - 1.72, z) * 14), a - .02 - (0.13 - r) * .15); d = Math.max(d, 1.7 - y + z * .6, (z - .07)); let s = shell(x, y, z, .009) + strands(x, y, z) * .4; s = smax(s, Math.min((1.772 - y) * .9 + (z - .075) * .5, z - .03), .01); s = smax(s, 1.71 - y, .01); return Math.min(d, s); }, .1, 1.6, 1.9, -.18, .12],
  long: [(x, y, z) => { const a = Math.abs(x); let d = shell(x, y, z, .013); d = smin(d, cone(a, y, z, .062, 1.74, -.03, .07, 1.5, -.055, .034, .022), .04); d = smin(d, cone(a, y, z, .02, 1.74, -.085, .03, 1.47, -.1, .042, .026), .05); d += strands(x, y, z) * 1.4; d = smax(d, Math.min((1.772 - y) * .9 + (z - .075) * .5, z - .03), .012); return smax(d, y < 1.735 ? z - .01 : -1, .012); }, .13, 1.42, 1.88, -.17, .12],
  beard: [(x, y, z) => { const a = Math.abs(x); let d = ell(x, y, z, 0, 1.625, .058, .05, .044, .048); d = smin(d, cone(a, y, z, .066, 1.69, .012, .03, 1.625, .055, .011, .02), .02); d = smin(d, cone(x, y, z, 0, 1.6, .075, 0, 1.545, .085, .03, .012), .025); d = smin(d, cone(a, y, z, .004, 1.663, .098, .03, 1.645, .085, .007, .006), .008); d += strands(x, y * 1.4, z); return smax(d, -ell(x, y, z, 0, 1.647, .1, .021, .0085, .03), .006); }, .1, 1.51, 1.72, -.02, .13],
  tail: [(x, y, z) => { const a = Math.abs(x); return smin(cone(a, y, z, .03, 1.65, -.1, .05, 1.47, -.105, .034, .018), cone(x, y, z, 0, 1.65, -.105, 0, 1.44, -.12, .036, .018), .03) + strands(x, y, z) * 1.3; }, .1, 1.41, 1.7, -.17, -.04],
  afro: [(x, y, z) => { let d = ell(x, y, z, 0, 1.775, -.02, .125, .115, .125) + .004 * Math.sin(x * 140) * Math.sin(y * 150) * Math.sin(z * 130); d = smax(d, Math.min((1.772 - y) * .9 + (z - .075) * .5, z - .03), .015); return smax(d, 1.68 - y, .012); }, .14, 1.66, 1.9, -.16, .12],
  curls: [(x, y, z) => { let d = ell(x, y, z, 0, 1.8, -.05, .118, .112, .118) + .0035 * Math.sin(x * 140) * Math.sin(y * 150) * Math.sin(z * 130); d = smax(d, Math.min((1.775 - y) * .9 + (z - .06) * .5, z - .02), .015); return smax(d, 1.69 - y, .015); }, .13, 1.67, 1.93, -.18, .09],
  helmet: [(x, y, z) => { let d = ell(x, y, z, 0, 1.742, -.012, .122, .132, .15); d = smin(d, cone(Math.abs(x), y, z, .1, 1.69, .0, .092, 1.635, .045, .022, .018), .03); d = Math.max(d, -ell(x, y, z, 0, 1.742, -.012, .108, .118, .134)); d = smax(d, -ell(x, y, z, 0, 1.672, .15, .088, .083, .135), .012); return smax(d, 1.612 - y, .012); }, .15, 1.59, 1.89, -.18, .15],
  mask: [(x, y, z) => { const a = Math.abs(x); let d = 9; for (const [h, f] of [[1.688, .168], [1.655, .172], [1.622, .16]]) d = Math.min(d, cone(a, y, z, .1, h + .008, .055, .062, h, f - .03, .0062, .0062), cone(a, y, z, .062, h, f - .03, 0, h, f, .0062, .0062)); d = Math.min(d, cone(a, y, z, .038, 1.69, .152, .034, 1.622, .147, .0058, .0058)); return d; }, .12, 1.6, 1.72, .03, .19],
  pads: [(x, y, z) => { const a = Math.abs(x); let d = smin(ell(a, y, z, .165, 1.468, -.004, .098, .062, .098), ell(a, y, z, .08, 1.41, .055, .1, .085, .068), .05); d = smin(d, ell(a, y, z, .08, 1.41, -.065, .1, .095, .062), .05); d = smax(d, .068 - hyp(x, z + .012) + Math.max(0, 1.47 - y), .012); return smax(d, 1.335 - y, .012); }, .28, 1.31, 1.56, -.15, .15],
};
// Surface-nets mesher: smooth, even triangles from any distance field.
function mesh(f, lo, hi, h) {
  const nx = Math.ceil((hi[0] - lo[0]) / h) + 2, ny = Math.ceil((hi[1] - lo[1]) / h) + 2, nz = Math.ceil((hi[2] - lo[2]) / h) + 2, V = new Float32Array(nx * ny * nz), id = (i, j, k) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) V[id(i, j, k)] = f(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h);
  const pos = [], idx = [], map = new Int32Array(nx * ny * nz).fill(-1);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let n = 0, sx = 0, sy = 0, sz = 0, m = 0; const v = [];
    for (let c = 0; c < 8; c++) { v[c] = V[id(i + (c & 1), j + (c >> 1 & 1), k + (c >> 2))]; if (v[c] < 0) m |= 1 << c; } if (m === 0 || m === 255) continue;
    for (let c = 0; c < 8; c++) for (let b = 1; b < 8; b <<= 1) if (!(c & b)) { const a = v[c], e = v[c | b]; if (a < 0 !== e < 0) { const t = a / (a - e); sx += (c & 1) + (b === 1 ? t : 0); sy += (c >> 1 & 1) + (b === 2 ? t : 0); sz += (c >> 2) + (b === 4 ? t : 0); n++; } }
    map[id(i, j, k)] = pos.length / 3; pos.push(lo[0] + (i + sx / n) * h, lo[1] + (j + sy / n) * h, lo[2] + (k + sz / n) * h);
  }
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; flip ? idx.push(a, c, b, a, d, c) : idx.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const a = V[id(i, j, k)] < 0;
    if (a !== V[id(i + 1, j, k)] < 0) quad(map[id(i, j - 1, k - 1)], map[id(i, j, k - 1)], map[id(i, j, k)], map[id(i, j - 1, k)], !a);
    if (a !== V[id(i, j + 1, k)] < 0) quad(map[id(i - 1, j, k - 1)], map[id(i - 1, j, k)], map[id(i, j, k)], map[id(i, j, k - 1)], !a);
    if (a !== V[id(i, j, k + 1)] < 0) quad(map[id(i - 1, j - 1, k)], map[id(i, j - 1, k)], map[id(i, j, k)], map[id(i - 1, j, k)], !a); }
  const nor = new Float32Array(pos.length), e = Math.min(h * .4, .004);
  for (let i = 0; i < pos.length; i += 3) { const x = pos[i], y = pos[i + 1], z = pos[i + 2]; let a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e); const l = hyp(a, b, c) || 1; nor[i] = a / l; nor[i + 1] = b / l; nor[i + 2] = c / l; }
  return { pos, nor, idx };
}
// ---------- skeleton ----------
const B = { hips: 0, spine: 1, chest: 2, neck: 3, head: 4, uaL: 5, faL: 6, haL: 7, uaR: 8, faR: 9, haR: 10, thL: 11, shL: 12, ftL: 13, thR: 14, shR: 15, ftR: 16 };
const [EX, EY] = arm(.28), [WX, WY] = arm(.54);
const BIND = [[-1, 0, .98, 0], [0, 0, 1.12, 0], [1, 0, 1.3, 0], [2, 0, 1.52, -.012], [3, 0, 1.6, 0], [2, .175, 1.455, 0], [5, EX, EY, -.01], [6, WX, WY, .01], [2, -.175, 1.455, 0], [8, -EX, EY, -.01], [9, -WX, WY, .01], [0, .092, .93, 0], [11, .1, .505, .004], [12, .104, .085, -.01], [0, -.092, .93, 0], [14, -.1, .505, .004], [15, -.104, .085, -.01]];
function weights(x, y, z) {
  const ax = Math.abs(x), rx = ax - .175, ry = y - 1.455, a = (rx - ry) * S, per = Math.abs(rx + ry) * S, w = {}; const add = (b, v) => { if (v > .001) w[b] = (w[b] || 0) + v; }, R = x < 0;
  let am = ss(-.035, .07, a) * (1 - ss(.085, .122, per)) * ss(.1, .17, ax); if (a > .16 && per < .1) am = 1;
  if (am > 0) { const e = ss(.235, .325, a), h = ss(.515, .565, a), u = R ? B.uaR : B.uaL; add(u, am * (1 - e)); add(u + 1, am * e * (1 - h)); add(u + 2, am * h); }
  const m = 1 - am, l = 1 - ss(.86, 1.0, y);
  if (l > 0) { const k = 1 - ss(.45, .56, y), f = 1 - ss(.075, .125, y), s = ss(-.035, .035, x); for (const [t, q] of [[B.thL, s], [B.thR, 1 - s]]) { add(t, m * l * q * (1 - k)); add(t + 1, m * l * q * k * (1 - f)); add(t + 2, m * l * q * k * f); } }
  const u = m * (1 - l), s1 = ss(1.02, 1.14, y), s2 = ss(1.18, 1.34, y), s3 = ss(1.48, 1.55, y), s4 = ss(1.56, 1.63, y);
  add(B.hips, u * (1 - s1)); add(B.spine, u * s1 * (1 - s2)); add(B.chest, u * s2 * (1 - s3)); add(B.neck, u * s3 * (1 - s4)); add(B.head, u * s4);
  const o = Object.entries(w).map(([b, v]) => [+b, v]).sort((p, q) => q[1] - p[1]).slice(0, 4); let t = 0; for (const q of o) t += q[1]; while (o.length < 4) o.push([0, 0]); return o.map(q => [q[0], q[1] / t]);
}
function skinned(parts) {
  const pos = [], nor = [], idx = [], si = [], sw = []; for (const p of parts) { const b = pos.length / 3; for (const v of p.pos) pos.push(v); for (const v of p.nor) nor.push(v); for (const i of p.idx) idx.push(i + b); }
  for (let i = 0; i < pos.length; i += 3) for (const [b, w] of weights(pos[i], pos[i + 1], pos[i + 2])) { si.push(b); sw.push(w); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('skinIndex', new T.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new T.Float32BufferAttribute(sw, 4)); g.setIndex(idx); return g;
}
const rigid = p => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p.pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(p.nor, 3)); g.setIndex(p.idx); g.translate(0, -1.6, 0); return g; };
export const GEO = {}, REST = BIND;
export const curls = () => GEO.curlsRig ||= (() => { const [f, x, y0, y1, z0, z1] = EXTRA.curls, g = rigid(mesh(f, [-x - .01, y0, z0], [x + .01, y1, z1], .0065)); return g; })();
const HEAD = (x, y, z) => Math.max(headSDF(x, y, z), 1.575 - y), HB = [[-.1, 1.56, -.125], [.1, 1.85, .135]], BB = [[-.72, -.02, -.19], [.72, 1.6, .23]];
export const buildSteps = (fb) => { const body = (x, y, z) => bodySDF(x, y, z, fb), s = fb ? 'fb' : 'sc'; return [
  () => { GEO[s + 'lo'] ||= skinned([mesh(body, ...BB, .027), mesh(HEAD, ...HB, .0125)]); },
  () => { GEO[s + 'hi'] ||= skinned([mesh(body, ...BB, .0135), mesh(HEAD, ...HB, .0055)]); },
  () => { for (const k in EXTRA) { if (GEO[k] || k === 'curls' || !fb && ['helmet', 'mask', 'pads'].includes(k)) continue; const [f, x, y0, y1, z0, z1] = EXTRA[k]; const g = rigid(mesh(f, [-x - .01, y0, z0], [x + .01, y1, z1], k === 'mask' ? .0048 : k === 'pads' ? .014 : .0085)); if (k === 'pads') g.translate(0, .3, 0); GEO[k] = g; } },
]; };
// ---------- material ----------
const REGION = `
varying vec3 vB; uniform vec3 uSkin,uShirt,uShirt2,uShorts,uSocks,uHair,uIris,uBoot,uNumC; uniform float uPat,uGK,uFB; uniform sampler2D uNum;
float kitRough=.8; float cloth=0.;
float h31(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float ns(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
vec3 kit(vec3 p){
  float ax=abs(p.x); vec2 r=vec2(ax-.175,p.y-1.455); float a=(r.x-r.y)*.70711, per=abs(r.x+r.y)*.70711; bool isArm=a>.0&&ax>.16&&per<.12;
  vec3 skin=uSkin*(.93+.14*ns(p*90.)); skin=mix(skin,skin*vec3(1.08,.86,.8),smoothstep(.45,.7,ns(p*14.)) *.5);
  if(isArm&&a>.08){ float s=uGK>.5?.545:.213; if(uFB>.5&&a>.53){kitRough=.6;return vec3(.05);} if(a<s){cloth=1.;return a>s-.016?uShirt2:uShirt;} if(uGK>.5){kitRough=.6;return mix(uShirt2,vec3(.92),step(.6,a));} kitRough=.52;return skin; }
  if(p.y>1.5&&length(p.xz+vec2(0.,.014))<.0665||p.y>1.545){ // neck and face
    kitRough=.5; if(p.y<1.56)return skin; vec3 c=skin; vec2 e=vec2(ax-.031,p.y-1.7085);
    float front=smoothstep(.03,.06,p.z);
    c=mix(c,c*vec3(1.12,.78,.72),front*.45*exp(-dot(vec2(ax-.043,p.y-1.678)*38.,vec2(ax-.043,p.y-1.678)*38.)));
    c=mix(c,c*.62,front*.75*exp(-pow(length(e*vec2(1.,1.25))/.021,4.)));
    float lip=smoothstep(1.15,.75,length(vec2(p.x/.0235,(p.y-1.6472)/.0118)))*step(.07,p.z); c=mix(c,skin*vec3(.86,.52,.5),lip*.85);
    c=mix(c,skin*.25,smoothstep(.0016,.0006,abs(p.y-1.6475-ax*ax*.6))*step(ax,.0225)*step(.07,p.z)*.8);
    float brow=smoothstep(.0052,.003,abs(p.y-1.7295+(ax-.03)*(ax-.03)*4.+(ax-.03)*.06))*smoothstep(.011,.016,ax)*smoothstep(.054,.047,ax)*front; c=mix(c,uHair*.7,brow*.9*(.75+.25*ns(p*700.)));
    float beard=smoothstep(1.668,1.645,p.y)*smoothstep(-.01,.03,p.z)*(1.-lip); c=mix(c,mix(c,uHair,.35),beard*.5*ns(p*500.));
    if(p.z>.078){ float o=length(e/vec2(.0142,.0053+.0012*cos(e.x*90.))); if(o<1.){ kitRough=.12; vec3 w=vec3(.86,.83,.79)*(1.-.45*smoothstep(.5,1.,o)); float i=length(e+vec2(.0005,-.0003)); w=mix(w,mix(uIris,uIris*.25,smoothstep(.0045,.0062,i)),smoothstep(.0066,.006,i)); w=mix(w,vec3(.01),smoothstep(.0031,.0026,i)); return w;} c=mix(c,vec3(.03,.018,.015),smoothstep(1.32,1.05,o)*smoothstep(-.001,.003,e.y)*.9); }
    float scalp=smoothstep(1.775,1.79,p.y+max(0.,-p.z)*.9); return mix(c,uHair*.8,scalp*.85); }
  if(uFB>.5&&p.y<=.905){ cloth=1.; if(p.y<.105-p.z*.25)return uBoot; if(p.y<.41)return uSocks; return mix(uShorts,uShirt2,step(.135,ax+max(0.,.9-p.y)*.06)*step(abs(p.z),.03)*step(.02,p.y)); }
  if(p.y>.905-p.z*.0){ cloth=1.; if(p.y<.94&&ax<.2&&p.y<.89+p.z*.06)return uShorts;
    vec3 c=uShirt; if(uGK<.5){ if(uPat<.5)c=mix(uShirt,uShirt2,step(.118+max(0.,p.y-1.05)*.12,ax)*step(p.y,1.36)*.95); else if(uPat<1.5)c=mix(uShirt,uShirt2,step(.5,fract(p.y*7.+.15))*step(p.y,1.44)); else if(uPat<2.5)c=mix(uShirt,uShirt2,mix(smoothstep(.88,.95,abs(fract(p.x*24.+.5)*2.-1.)),.09,smoothstep(.12,.5,fwidth(p.x*24.)))); else if(uPat<3.5){float q=p.x-(p.y-1.2)*.62; c=mix(uShirt,uShirt2,step(abs(q),.05)*step(0.,p.z));} else if(uPat<4.5)c=mix(uShirt,uShirt2,step(ax,.034)); else if(uPat<5.5)c=mix(uShirt,uShirt2,step(1.4,p.y)); else c=mix(uShirt2,uShirt,smoothstep(.92,1.2,p.y+.04*sin(p.x*40.))); }
    if(length(vec2(p.x,p.z+.012))<.083&&p.y>1.46)c=uShirt2; if(p.z<-.02&&ax<.15){ vec2 u=vec2(.5-p.x/.27,(p.y-1.05)/.36); if(u.y>0.&&u.y<1.){float n=texture2D(uNum,u).r; float k=dot(c,vec3(.3,.6,.1)); c=mix(c,uNumC,n);} }
    if(p.z>.03&&uGK<2.){ vec2 u=vec2(.5+p.x/.21,(p.y-1.12)/.36); if(u.x>0.&&u.x<1.&&u.y>.12&&u.y<.74){ c=mix(c,uNumC,texture2D(uNum,u).r);} }
    return c; }
  if(p.y>.615){cloth=1.; float side=step(.193,ax); return p.y<.65?mix(uShorts,uShirt,.85):mix(uShorts,uShirt,side*.9);}
  if(p.y>.445){kitRough=.5;return skin;}
  if(p.y>.105-p.z*.25){cloth=1.; return p.y>.4&&p.y<.425?uShirt2:uSocks;}
  kitRough=.32; if(p.y<.016)return vec3(.05); return mix(uBoot,vec3(.95),step(abs(p.y-.05-p.z*.12-.012),.006)*step(-.02,p.z)*step(p.z,.09));
}`;
const hex = c => new T.Color(c);
function kitMaterial(u) {
  const m = new T.MeshStandardMaterial({ roughness: .8, metalness: 0 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vB;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvB=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + REGION)
      .replace('#include <color_fragment>', 'diffuseColor.rgb=kit(vB);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=kitRough;')
      .replace('#include <normal_fragment_maps>', `if(cloth>.5){ float w=ns(vB*vec3(26.,15.,26.))*.6+ns(vB*vec3(60.,34.,60.))*.25; vec3 px=dFdx(-vViewPosition),py=dFdy(-vViewPosition); float a=dFdx(w),b=dFdy(w); float fade=1.-smoothstep(.02,.08,length(dFdx(vB))*8.); vec3 r1=cross(py,normal),r2=cross(normal,px); float det=dot(px,r1); normal=normalize(abs(det)*normal-.011*fade*sign(det)*(a*r1+b*r2)); }`)
      .replace('#include <opaque_fragment>', `float rim=pow(1.-saturate(dot(normal,normalize(vViewPosition))),3.); outgoingLight+=diffuseColor.rgb*rim*vec3(1.,.9,.85)*.45; if(cloth<.5&&vB.y>.2)outgoingLight+=diffuseColor.rgb*vec3(.12,.05,.03);\n#include <opaque_fragment>`);
  }; m.customProgramCacheKey = () => 'kit'; return m;
}
export function numberTexture(n, name) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 340; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 256, 340); g.fillStyle = '#fff'; g.textAlign = 'center';
  let z = 40; const s = name.split(' ').pop().toUpperCase(); do { g.font = `700 ${z--}px "DM Sans",Arial,sans-serif`; } while (g.measureText(s).width > 200 && z > 16); g.fillText(s, 128, 62); g.font = '800 200px "DM Sans",Arial,sans-serif'; g.fillText(n, 128, 250);
  const t = new T.CanvasTexture(c); t.anisotropy = 4; return t;
}
// ---------- actor ----------
const N = 24, EL = new T.Vector3(S, S, 0), ER = new T.Vector3(S, -S, 0), UP = new T.Vector3(), P4 = Math.PI / 4;
// Moves that unfold over time, as key poses: [second, { joint value: angle }]. Numbering as in pose() below.
const SWING = [[0, { 1: .08, 4: .12, 5: -.3, 8: -.3, 9: .6, 10: .5, 11: .1, 12: .6, 13: .5, 14: -.2, 16: .35, 18: .45, 20: 1 }], [.12, { 1: .02, 4: .02, 5: -.5, 8: -.75, 9: .95, 10: .35, 11: .45, 12: .8, 13: .4, 14: -.1, 16: .35, 18: .72, 20: 1.55, 21: .5 }], [.2, { 1: -.04, 4: .18, 5: .1, 8: -.2, 9: .95, 10: .35, 11: .1, 12: .8, 13: .5, 14: .05, 16: .3, 18: -.3, 20: .32, 21: .6 }], [.32, { 1: -.14, 4: .12, 5: .5, 8: .35, 9: .8, 10: .4, 11: -.6, 12: .7, 13: .5, 14: .2, 16: .2, 18: -.6, 20: .1, 21: .5 }], [.46, { 1: -.02, 4: .18, 5: .25, 8: .1, 9: .55, 10: .6, 11: -.3, 12: .5, 13: .6, 14: .2, 16: .35, 18: -.6, 20: .7, 21: .2 }], [.64, { 1: .06, 4: .1, 8: -.2, 9: .25, 10: .7, 11: .2, 12: .25, 13: .7, 14: .1, 16: .5, 18: -.35, 20: .5 }]];
const TACKLE = [[0, { 1: .1, 4: .2, 14: .2, 16: .9, 18: -.7, 20: .7, 8: -.4, 9: .5, 11: .4, 12: .5, 10: .8, 13: .8 }], [.14, { 1: -.6, 3: .12, 4: .35, 7: .2, 14: -.75, 15: .3, 16: 1.9, 23: .8, 18: -.75, 20: .35, 8: .5, 9: .8, 10: .4, 11: -.5, 12: 1, 13: .6 }], [.26, { 1: -1.02, 3: .2, 4: .42, 7: .35, 14: -.5, 15: .3, 16: 2.1, 17: .5, 23: 1.4, 18: -.5, 20: .06, 21: -.25, 8: .85, 9: .75, 10: .25, 11: -.35, 12: 1.15, 13: .5 }], [.6, { 1: -.98, 3: .22, 4: .45, 7: .35, 14: -.6, 15: .3, 16: 2.1, 17: .5, 23: 1.4, 18: -.46, 20: .12, 21: -.2, 8: .85, 9: .7, 10: .3, 11: -.2, 12: 1, 13: .7 }], [.8, { 1: -.2, 4: .5, 14: -1.5, 15: .3, 16: 2, 18: -.95, 20: 1.2, 8: .3, 9: .5, 10: .5, 11: -.7, 12: .5, 13: .6 }], [.95, { 1: .12, 4: .25, 14: -.5, 16: .9, 18: -.3, 20: .6, 8: -.2, 9: .25, 10: .7, 11: .2, 12: .25, 13: .7 }]];
const TUMBLE = [[0, { 1: .2, 4: .2, 8: -.5, 9: .5, 10: .8, 11: -.1, 12: .6, 13: .8, 14: .3, 16: 1.1, 18: -.6, 20: .5 }], [.16, { 1: .55, 4: .4, 7: -.3, 8: -1.4, 9: .6, 10: .5, 11: -1.1, 12: .8, 13: .5, 14: .45, 16: 1.35, 18: -.75, 20: 1.2 }], [.34, { 1: 1.05, 3: .15, 4: .2, 7: -.5, 8: -2, 9: .55, 10: .7, 11: -1.8, 12: .7, 13: .8, 14: .2, 16: 1, 18: -.4, 20: 1.15 }], [.5, { 1: 1.5, 3: .25, 4: -.1, 7: -.35, 8: -2.35, 9: .75, 10: 1.25, 11: -2.1, 12: .85, 13: 1.4, 14: 0, 16: .4, 18: -.15, 20: .75 }], [.64, { 1: 1.4, 3: .1, 4: -.22, 7: -.2, 8: -2.3, 9: .8, 10: 1.3, 11: -2.1, 12: .9, 13: 1.5, 14: .1, 16: .85, 18: -.05, 20: .3 }], [.85, { 1: 1.5, 3: .2, 4: -.08, 7: -.15, 8: -2.2, 9: .8, 10: 1.4, 11: -2, 12: .9, 13: 1.5, 14: 0, 15: .1, 16: .3, 18: -.3, 19: -.15, 20: .8 }], [1.2, { 1: 1.42, 3: .1, 4: 0, 7: -.35, 8: -1.8, 9: .6, 10: 1.5, 11: -1.7, 12: .6, 13: 1.6, 14: -.2, 16: .5, 18: -.5, 20: 1.1 }], [1.55, { 1: .95, 4: .25, 7: -.3, 8: -1.6, 9: .25, 10: .25, 11: -1.5, 12: .25, 13: .25, 14: -1.25, 16: 1.9, 18: -1.05, 20: 1.95 }], [1.85, { 1: .4, 4: .4, 7: -.2, 8: -1, 9: .2, 10: .7, 11: -.5, 12: .3, 13: .6, 14: -1.5, 16: 1.55, 18: .05, 20: 1.6 }], [2.2, { 1: .15, 4: .25, 8: -.3, 9: .2, 10: .5, 11: 0, 12: .2, 13: .4, 14: -.55, 16: .75, 18: -.05, 20: .45 }], [2.6, { 4: .05, 9: .17, 10: .28, 12: .17, 13: .28 }]];
const SWAP = { 8: 11, 9: 12, 10: 13, 14: 18, 16: 20, 17: 21 }, OTHER = { ...SWAP, ...Object.fromEntries(Object.entries(SWAP).map(([a, b]) => [b, +a])) };
/** Blends the key poses either side of `t` into `o`; `flip` plays the move left-handed. */
function play(o, keys, t, flip) { let i = 0; while (i < keys.length - 2 && t > keys[i + 1][0]) i++; const [t0, a] = keys[i], [t1, b] = keys[i + 1], u = ss(t0, t1, t); o.fill(0); for (let k = 0; k < 24; k++) { const v = (a[k] || 0) + ((b[k] || 0) - (a[k] || 0)) * u; if (!v) continue; if (!flip) o[k] = v; else if (k === 15 || k === 19) o[34 - k] = -v; else o[OTHER[k] ?? k] = [2, 3, 5, 6].includes(k) ? -v : v; } }
/** The pose alone: 17 bones driven by speed, stride and action. The modelled players copy their moves from it. */
export class Poser {
  constructor(i, fb) {
    this.i = i; this.fb = fb; this.root = new T.Group(); this.bones = BIND.map(() => { const b = new T.Bone(); b.rotation.order = 'XYZ'; return b; });
    BIND.forEach(([p, x, y, z], k) => { const q = p < 0 ? [0, 0, 0, 0] : BIND[p]; this.bones[k].position.set(x - q[1], y - q[2], z - q[3]); if (p >= 0) this.bones[p].add(this.bones[k]); });
    this.root.add(this.bones[0]); this.root.updateMatrixWorld(true); this.cur = new Float32Array(N); this.tgt = new Float32Array(N); this.var = 0;
  }
  // Set the pose for one frame: joint targets first, then eased toward so moves blend.
  pose(st, dt, look) {
    const alt = SIMPLE[st.anim]; if (alt) st = { ...st, anim: st.at < alt[1] ? 0 : alt[0], at: st.at - alt[1] };
    const { face, speed: sp, phase: ph, anim, at, aa } = st, o = this.tgt; o.fill(0); const a = Math.min(sp / 7.2, 1), s = Math.sin(ph), c = Math.cos(ph), t = performance.now() / 1000 + this.i; let rate = 26, ground = true, lift = 0;
    // 0 hipY 1-3 hips 4-6 spine 7 headX 8 swingL 9 outL 10 elbL 11 swingR 12 outR 13 elbR 14 thL 15 thLz 16 knL 17 ftL 18 thR 19 thRz 20 knR 21 ftR 22 headY
    const loco = () => {
      const k = .16 + .72 * a, m = ss(.2, 1.4, sp); o[14] = (-s * k - .16 * a) * m - .03; o[18] = (s * k - .16 * a) * m - .03; const kn = x => .1 + m * (.12 + 1.55 * a * Math.pow(Math.max(0, x), 1.25)); o[16] = kn(Math.cos(ph + .15)); o[20] = kn(-Math.cos(ph + .15)); o[17] = -.1 * m + .35 * a * Math.max(0, -s); o[21] = -.1 * m + .35 * a * Math.max(0, s);
      o[1] = .05 + .13 * a; o[2] = -s * .16 * a; o[4] = .03 + .1 * a; o[5] = s * .3 * a; o[6] = c * .03 * a; o[7] = -.12 * a; o[8] = s * .95 * a * m; o[11] = -s * .95 * a * m; o[9] = .17 + .08 * a; o[12] = .17 + .08 * a; o[10] = .28 + 1.15 * a + s * .25 * a; o[13] = .28 + 1.15 * a - s * .25 * a; o[15] = .035; o[19] = -.035; lift = a * a * .055 * Math.abs(Math.cos(ph)); if (m < 1) { o[4] += Math.sin(t * 1.7) * .015; o[6] += Math.sin(t * .6) * .025; o[3] = Math.sin(t * .6) * -.02; }
    }; loco();
    if (anim === ANIM.KICK) { play(o, SWING, at); const p = .5 + aa * .6, f = ss(.16, .32, at) * (1 - ss(.42, .62, at)); o[18] -= .75 * f * p; rate = 40; }
    else if (anim === ANIM.SLIDE) { ground = false; play(o, TACKLE, at); o[0] = -.76 * (1 - ss(.62, .95, at)) * ss(0, .16, at); rate = 24; }
    else if (anim === ANIM.DIVE) { const side = -Math.sign(aa) * Math.sign(Math.cos(face) || 1), hi = Math.abs(aa) - .4, u = ss(.8, 1.15, at), f = clamp(at / .5, 0, 1); ground = false; o[3] = -side * 1.42 * (1 - u) * ss(0, .16, at); o[0] = at < .5 ? -.42 + .5 * hi + Math.sin(f * Math.PI) * .3 - f * f * .35 : -.8 * (1 - u); o[9] = o[12] = 2.75 * (1 - u) + .2; o[10] = o[13] = .15; o[8] = o[11] = -.25; o[14] = -.25; o[16] = .5; o[18] = .1; o[20] = .35; o[4] = .08; rate = 22; }
    else if (anim === ANIM.FALL) { ground = at < .25 || at > 2; play(o, TUMBLE, at, this.var % 2); o[0] = at < .25 ? 0 : -.78 * (1 - ss(1.5, 2.1, at)); rate = 20; }
    else if (anim === ANIM.HEAD) { lift = Math.sin(clamp(at / .5, 0, 1) * Math.PI) * .42; o[4] = at < .18 ? -.35 : .4; o[7] = at < .18 ? -.3 : .35; o[8] = o[11] = -.7; o[9] = o[12] = .9; o[10] = o[13] = 1; o[14] = .35; o[16] = .9; o[18] = .15; o[20] = .8; rate = 18; if (this.gk) o[9] = o[12] = 2.8; }
    else if (anim === ANIM.JOY) { const v = this.var % 3, j = Math.abs(Math.sin(t * 4.6)); if (sp < 2) { if (v === 0) { lift = j * .3; o[9] = o[12] = 2.55; o[10] = o[13] = .25; o[16] = o[20] = .3 + (1 - j) * .4; o[14] = o[18] = -.15 - (1 - j) * .2; o[4] = -.12; } else if (v === 1) { o[9] = o[12] = 1.5; o[10] = o[13] = .12; o[4] = -.2; o[7] = -.25; o[15] = .16; o[19] = -.16; } else { o[11] = -2.4 + Math.sin(t * 9) * .4; o[12] = .3; o[13] = 1; o[8] = .2; o[9] = .3; o[10] = 1.5; o[4] = -.1; o[14] = -.4 * j; o[16] = .7 * j; } } else { o[9] = o[12] = 1.35; o[10] = o[13] = .2; } rate = 12; }
    else if (anim === ANIM.THROW) { o[9] = o[12] = 0.1; o[8] = o[11] = aa ? -1.7 : -2.9; o[10] = o[13] = aa ? .2 : 1.1; o[4] = aa ? .3 : -.22; o[14] = -.25; o[18] = .25; o[20] = .3; o[16] = .15; }
    else if (anim === ANIM.HOLD) { o[8] = o[11] = -.65; o[9] = o[12] = -.12; o[10] = o[13] = 1.25; o[4] += .08; }
    else if (anim === ANIM.GUARD) { const q = 1 - a; o[14] -= .55 * q; o[18] -= .55 * q; o[16] += .85 * q; o[20] += .85 * q; o[15] = .2; o[19] = -.2; o[4] += .28 * q; o[7] = -.3 * q; o[8] = o[11] = -.45; o[9] = o[12] = .6; o[10] = o[13] = .85; }
    else if (anim === ANIM.SAD) { if (this.var % 2) { o[8] = o[11] = -.5; o[9] = o[12] = 2.35; o[10] = o[13] = 2.1; o[7] = .25; } else { o[4] = .3; o[7] = .5; o[9] = o[12] = .55; o[10] = o[13] = 1.6; o[8] = o[11] = .25; } rate = 7; }
    if (look !== undefined && anim < 1 || anim === ANIM.GUARD) o[22] = clamp(look || 0, -1.1, 1.1);
    else if (anim === ANIM.CATCH) { lift = Math.sin(clamp(at / .5, 0, 1) * Math.PI) * .22; o[8] = o[11] = -2.3; o[9] = o[12] = .25; o[10] = o[13] = .5; o[7] = -.3; rate = 20; }
    else if (anim === ANIM.STANCE) { o[4] = .75; o[1] = .35; o[14] = o[18] = -1.05; o[16] = o[20] = 1.15; o[15] = .16; o[19] = -.16; o[8] = -.7; o[11] = -.9; o[9] = o[12] = .2; o[10] = .5; o[13] = .1; o[7] = -.7; }
    else if (anim === ANIM.BLOCK) { o[4] = .3; o[14] -= .4; o[18] -= .4; o[16] += .6; o[20] += .6; o[15] = .2; o[19] = -.2; o[8] = o[11] = -1.35; o[9] = o[12] = .2; o[10] = o[13] = .55 + .25 * Math.sin(t * 9); }
    else if (anim === ANIM.PASS) { const k = clamp(at / .5, 0, 1); o[11] = k < .45 ? -1.5 : -1.9 + (k - .45) * 2.6; o[12] = k < .45 ? 1.5 : .7; o[13] = k < .45 ? 1.8 : .25; o[5] = k < .45 ? -.7 : .5; o[8] = -.9 + k; o[9] = .7; o[10] = .8; o[14] = -.35; o[18] = .35; o[20] = .3; rate = 30; }
    else if (anim === ANIM.CARD) { o[11] = -2.7; o[12] = .1; o[13] = .1; }
    if (st.tuck) { o[11] = -.42; o[12] = .05; o[13] = 1.75; rate = Math.min(rate, 26); }
    if (st.hero) { o[6] = .05 * (st.hero === 2 ? -1 : 1); o[3] = -o[6] * .8; o[15] = .1; o[19] = -.12; o[7] = -.04;
      if (st.hero === 1) { o[8] = .12; o[9] = .3; o[10] = .35; o[11] = .06; o[12] = .34; o[13] = .55; o[18] = -.16; o[20] = .3; } else if (st.hero === 2) { o[8] = -.05; o[9] = .3; o[10] = .5; o[11] = .1; o[12] = .26; o[13] = .3; o[14] = -.1; o[16] = .2; } else { o[8] = .1; o[9] = .28; o[10] = .3; o[11] = -.1; o[12] = .3; o[13] = .5; o[14] = -.12; o[16] = .25; } }
    const e = dt > 0 ? 1 - Math.exp(-rate * dt) : 1, v = this.cur; for (let i = 0; i < N; i++) v[i] += (o[i] - v[i]) * e;
    const b = this.bones; let hy = v[0];
    if (ground) { const l = (x, k) => .425 * Math.cos(x + v[1]) + .42 * Math.cos(x + k + v[1]); hy = Math.max(l(v[14], v[16]), l(v[18], v[20])) - .845; v[0] = hy; }
    b[0].position.y = .98 + hy + lift; b[0].rotation.set(v[1], v[2], v[3]); b[1].rotation.set(v[4] * .5, v[5] * .5, v[6]); b[2].rotation.set(v[4] * .5, v[5] * .5, 0); b[3].rotation.set(v[7] * .4, v[22] * .4, 0); b[4].rotation.set(v[7] * .6 - v[4] * .3, v[22] * .6, 0);
    b[5].rotation.set(v[8], 0, v[9] - P4); b[8].rotation.set(v[11], 0, P4 - v[12]); b[6].quaternion.setFromAxisAngle(EL, -v[10]); b[9].quaternion.setFromAxisAngle(ER, -v[13]);
    b[11].rotation.set(v[14], v[23], v[15]); b[14].rotation.set(v[18], 0, v[19]); b[12].rotation.x = v[16]; b[15].rotation.x = v[20]; const flat = k => ground ? clamp(-(v[1] + v[k] + v[k + 2]), -.5, .5) * (1 - a * .6) : 0; b[13].rotation.x = v[17] + flat(14); b[16].rotation.x = v[21] + flat(18);
    this.root.rotation.y = Math.PI / 2 - face;
  }
}
/** The simple player, sculpted in code. Used when the models can't be loaded. */
export class Actor extends Poser {
  constructor(scene, i, fb = false) {
    super(i, fb); const skel = new T.Skeleton(this.bones);
    this.u = { uNum: { value: null }, uPat: { value: 0 }, uGK: { value: 0 }, uFB: { value: fb ? 1 : 0 } }; for (const k of ['uSkin', 'uShirt', 'uShirt2', 'uShorts', 'uSocks', 'uHair', 'uIris', 'uBoot', 'uNumC']) this.u[k] = { value: new T.Color() };
    const mat = kitMaterial(this.u); this.lod = ['lo', 'hi'].map(k => { const m = new T.SkinnedMesh(GEO[(fb ? 'fb' : 'sc') + k], mat); m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true; this.root.add(m); m.bind(skel, new T.Matrix4()); return m; }); this.lod[1].visible = false;
    this.hair = new T.MeshStandardMaterial({ roughness: .55 }); this.bone = new T.MeshStandardMaterial({ roughness: .4 });
    this.extras = []; scene.add(this.root);
  }
  /** p: { num, name, gk, seed, look: { skin, hair, style } }, kit: { shirt, shirt2, shorts, socks, pattern, num, helmet, stripe } */
  dress(p, kit) {
    const h = p.seed, u = this.u, C = (k, v) => u[k].value.set(v), gk = p.gk;
    C('uSkin', p.look.skin); C('uHair', p.look.hair); C('uShirt', gk ? kit.gk : kit.shirt); C('uShirt2', gk ? '#111111' : kit.shirt2); C('uShorts', gk ? '#111111' : kit.shorts); C('uSocks', gk ? kit.gk : kit.socks); C('uNumC', gk ? '#ffffff' : kit.num);
    C('uIris', ['#4a2f1a', '#5b4a2a', '#4a6a80', '#3c5a3a'][h % 4]); C('uBoot', this.fb ? '#151515' : ['#f2ede2', '#e23a22', '#1c1c1c', '#e9a32a'][h % 4]);
    u.uPat.value = kit.pattern; u.uGK.value = gk ? 1 : 0; u.uNum.value?.dispose(); u.uNum.value = numberTexture(p.num, p.name); this.hair.color.set(p.look.hair);
    for (const m of this.extras) m.parent.remove(m); this.extras = [];
    const put = (g, m, bone = 4) => { const e = new T.Mesh(GEO[g], m); e.castShadow = true; this.bones[bone].add(e); this.extras.push(e); };
    if (this.fb) { this.shell ||= new T.MeshStandardMaterial({ roughness: .22, metalness: .1, side: T.DoubleSide }); this.bars ||= new T.MeshStandardMaterial({ roughness: .4, metalness: .4 }); this.pad ||= new T.MeshStandardMaterial({ roughness: .8 }); this.shell.color.set(kit.helmet); this.bars.color.set(kit.stripe); this.pad.color.set(kit.pattern === 5 ? kit.shirt2 : kit.shirt); put('helmet', this.shell); put('mask', this.bars); put('pads', this.pad, 2); if (['long', 'tied'].includes(p.look.style)) put('tail', this.hair); }
    else put(p.look.style, this.hair);
    this.height = (gk || this.fb ? .965 : .945) + (h % 11) * .006; this.wide = p.big ? 1.12 : .97 + (h % 5) * .012; this.root.scale.set(this.wide * this.height, this.height, this.wide * this.height); this.var = h; this.gk = gk;
  }
}
