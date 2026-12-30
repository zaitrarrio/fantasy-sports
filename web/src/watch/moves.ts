// Finds the moments in a scene when somebody sets off, pulls up or turns back. Those are filmed as moves of their own, not as part of a stride, and
// each picture of them belongs to the ground she had covered when it was taken: showing the one that has gone as far as she has keeps a planted boot planted.
const HEAD = 3, EACH = 11;
/** Ground the film of a move covers before and after the instant she is at rest, in metres. */
export type Reach = [before: number, after: number];
export interface Trip { kind: "start" | "stop" | "turn"; /** first and last frame */ from: number; to: number; /** the frames between which she hardly moves */ rest: [number, number]; /** which way she is going: into it, or out of it when she sets off */ way: number; /** ground covered since she was at rest, below zero before it, for every frame from `from` */ gone: Float32Array; /** how far round her stride she is in each, in turns, and how fast she goes */ stride: Float32Array; speed: Float32Array; /** what `spans` found */ spans?: Record<number, [number, number]> }
/** Seconds a start is seen before she moves, a stop after she has, and the longest she can stand between stopping and going back for it to be one turn. */
const LEAN = 0.2, RISE = 0.6, PAUSE = 0.45;
/** Slower than this, in m/s, is standing. And ground too short to tell one picture from the next by. */
const STILL = 0.15; export const SLIP = 0.04;
const off = (a: number, b: number) => Math.abs(((((a - b + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI);

/** Every such move of player `i`, in order. They never overlap, and nobody is doing anything else, or has the ball, during one. `film` says which moves she has film of. */
export function trips(F: Float32Array[], i: number, film: Partial<Record<Trip["kind"], Reach>>): Trip[] {
  const k = HEAD + i * EACH, n = F.length, out: Trip[] = []; if (F[0][k + 1] < -50 || !(film.start || film.stop || film.turn)) return out;
  const sp = (f: number) => F[f][k + 4], face = (f: number) => F[clip(f)][k + 3], free = (f: number) => f >= 0 && f < n && F[f][k + 6] === 0 && F[f][k + 9] < 0.5, clip = (f: number) => Math.min(n - 1, Math.max(0, f)), D = new Float32Array(n); for (let f = 1; f < n; f++) D[f] = D[f - 1] + Math.hypot(F[f][k] - F[f - 1][k], F[f][k + 2] - F[f - 1][k + 2]);
  const way = (a: number, b: number) => Math.atan2(F[b][k + 2] - F[a][k + 2], F[b][k] - F[a][k]), on = (f: number, d: number) => { let g = f; while (g < n - 1 && D[g] - D[f] < d && free(g + 1)) g++; return g; }, back = (f: number, d: number) => { let g = f; while (g > 0 && D[f] - D[g] < d && free(g - 1)) g--; return g; };
  const top = (a: number, b: number) => { let v = 0; for (let f = clip(a); f <= clip(b); f++) v = Math.max(v, sp(f)); return v; };
  const add = (kind: Trip["kind"], from: number, to: number, a: number, b: number, dir: number) => {
    const last = out.at(-1); if (last && last.to >= from) { if (last.rest[1] >= from) return; last.to = from - 1; if (last.kind !== "stop") from = last.to + 1; } if (to - from < 8) return; // one move follows another: the first gives way where the next begins
    const gone = Float32Array.from({ length: to - from + 1 }, (_, j) => { const f = from + j; return f < a ? D[f] - D[a] : f > b ? D[f] - D[b] : 0; }); let p = a, q = b; while (p > from && D[a] - D[p] < SLIP) p--; while (q < to && D[q] - D[b] < SLIP) q++; const each = (k_: number, by: number) => Float32Array.from({ length: to - from + 1 }, (_, j) => F[from + j][k + k_] / by); out.push({ kind, from, to, rest: [p, q], way: dir, gone, stride: each(5, 2 * Math.PI), speed: each(4, 1) });
  };
  for (let f = 1; f < n - 6; f++) {
    let a = f; if (!free(f)) continue; if (sp(f) >= STILL) { if (!(sp(f) < 1.3 && sp(f) < sp(f - 1) && sp(f) <= sp(f + 1))) continue; } else while (f < n - 1 && sp(f + 1) < STILL && free(f + 1)) f++;
    const b = f, still = sp(a) < STILL, inn = film.turn || film.stop ? back(a, 0.5) : a, out_ = on(b, 0.7), came = top(a - 45, a) > (still ? 2.4 : 1.8) && D[a] - D[inn] > 0.3, goes = b < n - 6 && top(b, b + 45) > (still ? 2.8 : 1.8) && D[out_] - D[b] > 0.5, wi = way(inn, a), wo = way(b, out_), about = came && goes && off(wi, wo) > 2.2;
    if (film.turn && about && (b - a) / 60 < PAUSE) { add("turn", back(a, film.turn[0]), on(b, film.turn[1]), a, b, wi); continue; }
    if (!still) continue;
    const e = b - Math.round(LEAN * 60), sets = goes && e > a;
    if (film.stop && came && off(face(inn), wi) < 0.6) add("stop", back(a, film.stop[0]), Math.min(b, a + Math.round(RISE * 60), sets ? e - 1 : b), a, Math.min(b, a + Math.round(RISE * 60)), wi);
    if (sets && film.start && off(face(b), wo) < 1) add("start", e, on(b, film.start[1]), e, b, wo); else if (sets && film.turn && off(face(b), wo) > 2.2) add("turn", e, on(b, film.turn[1]), e, b, face(b));
  }
  return out;
}
/** The move going on at frame `x`, if there is one. */
export const during = (all: Trip[], x: number) => all.find((t) => x >= t.from && x <= t.to) ?? null;
/** The place in a film, on her line, where she is at rest: where she ends up when she stops, for she leans past it first. */
const base = (kind: Trip["kind"], gone: number[], mid: number) => (kind === "start" ? gone[0] : kind === "stop" ? gone[gone.length - 1] : gone[mid]);
/** What trips() needs to know about the film of a move: `gone` is how far along her line she was in each picture, and `mid` the one in which she was furthest. */
export const reach = (kind: Trip["kind"], gone: number[], mid: number): Reach => { const at = base(kind, gone, mid), last = gone[gone.length - 1]; return [kind === "start" ? 0 : at - gone[0], kind === "start" ? last - at : kind === "stop" ? 0 : at - last]; };
/** Which picture of a move to show at frame `x`, and how far along `way` to shift it so that it stands on exactly the ground it was filmed on. */
export function picture(t: Trip, x: number, gone: number[], mid: number): [number, number] {
  const last = gone.length - 1, f = Math.min(t.gone.length - 1, Math.max(0, x - t.from)), lo = Math.floor(f), g = t.gone[lo] + (t.gone[Math.min(t.gone.length - 1, lo + 1)] - t.gone[lo]) * (f - lo), at = base(t.kind, gone, mid), back = t.kind === "turn" ? -1 : 1;
  const near = (want: number, a: number, b: number) => { let top = a; for (let j = a; j <= b; j++) if (Math.abs(gone[j] - want) < Math.abs(gone[top] - want) - 1e-9) top = j; return top; }, before = (d: number) => near(at - d, 0, mid), after = (d: number) => near(at + d * back, t.kind === "start" ? 0 : mid, last);
  let j: number; if (g < -SLIP) j = before(-g); else if (g > SLIP) j = after(g); else {
    const a = t.kind === "start" ? 0 : t.kind === "turn" && t.gone[0] > -SLIP ? mid : before(SLIP), b = t.kind === "stop" ? last : after(SLIP), u = Math.min(1, Math.max(0, (x - t.rest[0]) / Math.max(1, t.rest[1] - t.rest[0]))); j = Math.round(a + (b - a) * u); }
  return [j, gone[j] - at - (g > 0 ? g * back : g)];
}
/** For every picture of a move, where in a stride she looks most like it (0 to 1) and how much is still different, for a run and for a jog (`meets` in tools/sprites/cut.py). */
export type Meet = Partial<Record<"run" | "jog", [at: number, off: number][]>>;
/** Above this speed, in m/s, she is shown running, below it jogging. */
const RUNS = 4.4;
/** The frames between which the film of a move is shown, `flip` way round: it takes over from her stride, and gives way to it again, at the instant her legs are in the same place in both. */
export function spans(t: Trip, gone: number[], mid: number, meet: Meet | undefined, flip: number): [number, number] {
  if (t.spans?.[flip]) return t.spans[flip]; const n = t.gone.length - 1, all = Math.max(-t.gone[0], t.gone[n]);
  const cost = (f: number, leaving: boolean) => { const [j] = picture(t, t.from + f, gone, mid), m = meet?.[t.speed[f] > RUNS ? "run" : "jog"]?.[j]; if (!m) return 0; const seen = t.stride[f] + ((leaving && t.kind === "turn" ? -flip : flip) < 0 ? 0.5 : 0), d = seen - m[0]; return 2 * Math.abs(d - Math.round(d)) + 0.5 * m[1]; };
  const best = (a: number, b: number, leaving: boolean) => { let top = leaving ? b : a, least = 1e9; for (let f = a; f <= b; f++) { const c = cost(f, leaving) + (0.15 * (leaving ? b - f : f - a)) / Math.max(1, b - a); if (c < least) { least = c; top = f; } } return top; };
  let a = 0, b = n; if (t.kind !== "start" && t.gone[0] < -0.3) { let e = 0; while (e < n && t.gone[e + 1] < -Math.max(0.25, all * 0.35)) e++; a = best(0, e, false); } if (t.kind !== "stop" && t.gone[n] > 0.3) { let e = n; while (e > 0 && t.gone[e - 1] > Math.max(0.35, all * 0.45)) e--; b = best(e, n, true); }
  return ((t.spans ??= {})[flip] = [t.from + a, t.from + b]);
}
