// Draws staged moments in the 3D stadium. Plain JavaScript graphics code, kept out of the typechecker.
import * as T from 'three';
import { GEO, ANIM, buildSteps, Actor } from './body.js';
import { RigActor, loadCast, clearCast } from './rig.js';
import { SpriteActor, LEAD, casting, library, clipOf, offBy, reaches, soon } from './sprites.js';
import { during, trips } from './moves.ts';
import { SMALL, develop, dropAll, grade, loaded, opened, page, slow, speed, anything, trim, turnOver, weigh } from './film.js';
import { sceneFor, sceneLength } from './plays.ts';
import { whole, some } from './bits.ts';
import { World, glowTex } from './world.js';
import { startAudio, setMuted, suspend, crowd, sfx } from './audio.js';
import { kitOf, lookOf, extraLook, hash, shirtOf } from './looks.ts';
import { pos } from '../lib/league.ts';

export { startAudio, setMuted, suspend };
const V = (x, y, z) => new T.Vector3(x, y, z), clamp = (v, a, b) => (v < a ? a : v > b ? b : v), wait = () => new Promise((r) => setTimeout(r, 16));
const lerp = (a, b, t) => a + (b - a) * t;
const turn = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };

/** How far off the true angle film of somebody setting off, pulling up or turning back may be, in degrees, to be worth showing. */
const TURNED = 30;
/** A ball leaving a boot slower than this, in m/s, and along the grass has been passed, not shot. */
const SOFT = 22;
/** She is filmed walking only if she keeps to a walking pace for this many frames: half a second. */
const STROLL = 30;
/** Seconds of film kept ready: less on a phone, where there is less room. */
/** Whether player `i` has a shot of her own in this moment. */
const starring = (sc, i) => sc.segs.some((g) => g.cam === 'close' && g.who === i);
const AHEAD = (lite) => (lite ? 2.3 : 3);
/** A shirt number nobody named on that side is wearing. */
const spare = (ids, i) => { const side = i < 11 ? 0 : 11, used = new Set(ids.slice(side, side + 11).filter(Boolean).map((id) => shirtOf(id).num)); let n = 60 + (((i % 11) * 7 + i) % 39); while (used.has(n)) n++; return n; };

/** Filmed with her hair over her eyes: kept at a distance until she is filmed again (see `retakes` in tools/sprites/spec.json). */
const FAR = new Set(['adeleke']);
export class Theatre {
  /** Screen pixels drawn per CSS pixel. More than two is not worth what it costs. */
  static ratio(dpr) { return Math.min(dpr, 2); }
  constructor(canvas, sport, lite, filmed = false) {
    this.fb = sport === 'football'; this.lite = lite; this.filmed = filmed && !this.fb;
    this.R = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); this.ratio = Theatre.ratio(devicePixelRatio || 1);
    this.R.setPixelRatio(this.ratio); this.R.shadowMap.enabled = true; this.R.shadowMap.type = T.PCFSoftShadowMap; this.R.toneMapping = T.ACESFilmicToneMapping; this.R.toneMappingExposure = 1.05;
    this.scene = new T.Scene(); this.cam = new T.PerspectiveCamera(40, 1, .1, 1400); this.p = V(0, 8, 30); this.l = V(0, 1, 0); this.fov = 40; this.t = 0; this.cur = V(0, 0, 0); this.slow = 0;
  }
  async load(progress) {
    await Promise.race([document.fonts?.load('40px Anton'), new Promise((r) => setTimeout(r, 1500))]); if (this.dead) return; progress(.05); await wait();
    this.world = new World(this.scene, this.lite, this.fb, this.R); this.world.environment();
    this.ball = this.fb ? this.oval() : this.round(); this.ball.castShadow = true; this.scene.add(this.ball);
    this.ring = new T.Mesh(new T.RingGeometry(.5, .62, 40).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#ff9a5c', transparent: true, opacity: .95, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 })); this.ring.renderOrder = 2; this.scene.add(this.ring); progress(.15);
  }
  /** Fetches the modelled players for this match; falls back to the sculpted ones when that fails. */
  async cast(cast, progress, reel) {
    this.next = null;
    if (this.filmed) try { return await this.stock(cast, progress, reel); } catch (e) { console.warn('Using the modelled players:', e); this.filmed = false; this.actors?.forEach((a) => a.dispose()); this.actors = null; }
    let set = null; if (!this.plain) try { set = await loadCast(cast.ids, this.fb, this.lite, progress); } catch (e) { console.warn('Using the simple players:', e); this.plain = true; } if (this.dead) return false;
    if (this.plain) { const steps = buildSteps(this.fb); for (let i = 0; i < steps.length; i++) { progress(i / steps.length); await wait(); steps[i](); if (this.dead) return false; } }
    if (!this.actors || this.actors[0].rigged === this.plain) { this.actors?.forEach((a) => this.scene.remove(a.root)); this.actors = Array.from({ length: 22 }, (_, i) => new (this.plain ? Actor : RigActor)(this.scene, i, this.fb)); } this.set = set; return true;
  }
  /** Filmed players: put everyone in her kit and load the film for the first moment. */
  async stock(cast, progress, reel) {
    await library(); if (this.dead) return false; develop(this.R); this.actors ||= Array.from({ length: 22 }, (_, i) => new SpriteActor(this.scene, i)); this.ids = cast.ids; dropAll(); this.dressed(reel, cast); this.plan = [];
    const jobs = this.order(sceneFor(reel.moments[0], reel, cast)); let n = 0; const all = (l) => Promise.all(l.map((p) => p.done)), pause = (s) => new Promise((k) => setTimeout(k, s * 1000)), everything = all(jobs); jobs.forEach((p) => p.done.then(() => progress(++n / jobs.length)));
    await Promise.race([everything, all(jobs.filter((p) => !p.big)).then(() => pause(4)), pause(20)]); if (jobs.length && !jobs.some((p) => p.tex)) { await Promise.race([everything, ...jobs.map((p) => p.done.then(() => (p.tex ? 0 : everything))), pause(40)]); if (!this.dead && !jobs.some((p) => p.tex)) throw new Error('no film could be loaded'); } return !this.dead; // a slow line gets a match that starts a little soft, not one that never starts
  }
  /** What one player is doing at this instant, as her film needs to know it. `x` is the frame, between A and B by `u`. */
  state(i, A, B, u, x, S) {
    const k = 3 + i * 11, L = (j) => A[k + j] + (B[k + j] - A[k + j]) * u, st = { face: A[k + 3] + turn(A[k + 3], B[k + 3]) * u, speed: L(4), phase: L(5), anim: A[k + 6], at: A[k + 6] === B[k + 6] ? L(7) : A[k + 7], aa: A[k + 8], has: A[k + 9], tuck: A[k + 10], plan: S.plans?.[i] ?? null, f: x, stepping: this.filmed && S.frames[Math.min(S.frames.length - 1, Math.floor(x) + 1)][k + 5] - S.frames[Math.floor(x)][k + 5] > 1e-3 };
    const lead = this.filmed && LEAD[st.anim]; if (lead && (Math.abs(st.at - lead) < .6 || st.at > lead && (st.anim === ANIM.DIVE || st.anim === ANIM.SAVE))) { /* a keeper stays where the save took her */ const f = Math.round(x + (lead - st.at) * 60), v = S.frames[f]; if (v) { st.hit = S.net && (st.anim === ANIM.DIVE || st.anim === ANIM.SAVE) ? null : [v[0], v[1], v[2]]; /* and nothing pulls her to a ball that beats her */ st.base = [v[k] - L(0), v[k + 2] - L(2)];
      if (st.anim === ANIM.KICK) { const w = S.frames[Math.min(S.frames.length - 1, f + 9)], dx = w[0] - v[0], dz = w[2] - v[2]; st.soft = Math.hypot(dx, dz) < SOFT * .15 && w[1] < .5; if (Math.hypot(dx, dz) > .5) { const to = Math.atan2(dz, dx); st.face = to - clamp(turn(st.face, to), -.4, .4); } } // her body has opened towards where the ball is about to go
    } }
    if (this.filmed) { // how long she has been standing, or on her way: the step between the two has film of its own
      const F = S.frames, q = Math.floor(x), steps = (f) => f >= 0 && f + 1 < F.length && F[f + 1][k + 5] - F[f][k + 5] > 1e-3; let n = 0; while (n < 14 && q - n > 0 && steps(q - n - 1) === st.stepping) n++; st.since = n < 14 && q - n > 0 ? (n + x - q) / 60 : 9; if (st.anim === ANIM.SAD && st.at < .4) st.after = F[Math.max(0, q - Math.ceil(st.at * 60) - 2)][k + 6];
      const strolling = (f) => F[f][k + 4] > .4 && F[f][k + 4] < 1.9; let a = q, b = q; if (strolling(q)) { while (a > 0 && b - a < STROLL && strolling(a - 1)) a--; while (b + 1 < F.length && b - a < STROLL && strolling(b + 1)) b++; } st.strolls = b - a >= STROLL || a === 0 && b > 0 || b + 1 === F.length && a < b; // slowing down from a run to a halt is not a walk
    }
    if (this.filmed && st.anim === ANIM.RUN) st.trip = during(this.trips(i, S), x);
    const round = this.filmed && st.anim === ANIM.GUARD && st.speed > .3 && st.speed < 3 ? this.sidle(i, S) : null; if (round) { const f = Math.floor(x), g = Math.min(round.length - 1, f + 1), a = Math.max(0, f - 6), b = Math.min(S.frames.length - 1, f + 6); st.phase = round[f] + (round[g] - round[f]) * (x - f); st.moves = [S.frames[b][k] - S.frames[a][k], S.frames[b][k + 2] - S.frames[a][k + 2]]; }
    /** Where she is, seen from here, once her stride is `p` further on. */
    if (this.filmed && (round || st.speed > .5 || st.stepping)) { const F = S.frames, n = F.length, x0 = L(0), z0 = L(2), at = round ? (f) => round[f] : (f) => F[f][k + 5]; st.away = (p) => { const want = st.phase + p, d = p < 0 ? -1 : 1; let f = Math.round(x); while (f + d >= 0 && f + d < n && (at(f) - want) * d < 0) f += d; const g = clamp(f - d, 0, n - 1), a = F[g], b = F[f], w = at(f) - at(g), q = Math.abs(w) > 1e-6 ? clamp((want - at(g)) / w, 0, 1) : 1; return [a[k] + (b[k] - a[k]) * q - x0, a[k + 2] + (b[k + 2] - a[k + 2]) * q - z0]; }; } return st;
  }
  /** How far round her side-step a keeper is in every frame, in radians: she covers the ground of her film's own steps. */
  sidle(i, S) { const all = (S.sidles ??= new Map()), step = clipOf(this.actors[i].id, 'shuffle_ready')?.note.step; let l = all.get(i); if (l === undefined) { l = null; if (step) { const F = S.frames, k = 3 + i * 11; l = new Float32Array(F.length); for (let f = 1; f < F.length; f++) l[f] = l[f - 1] + Math.hypot(F[f][k] - F[f - 1][k], F[f][k + 2] - F[f - 1][k + 2]) / step * Math.PI * 2; } all.set(i, l); } return l; }
  /** When one player sets off, pulls up or turns back in a scene, worked out once. */
  trips(i, S) { const all = (S.trips ??= new Map()), id = this.actors[i].id, k = `${i} ${id}`; let l = all.get(k); if (!l) all.set(k, (l = trips(S.frames, i, reaches(id)))); return l; }
  /**
   * Runs a moment through in advance, camera and all, to see which film each player will need, how sharp, and when. `list` has [player, clip,
   * screen pixels a metre, first picture, last, shot, sure to be the one, from second, to second, 1 or -1 when mirrored]; `casts` has, for each
   * shot and player, the clip and the way round for every twentieth of a second.
   */
  *rehearse(sc) {
    const g = Object.assign(Object.create(this), { sc, p: this.p.clone(), l: this.l.clone(), cam: this.cam.clone(), cut: true }), out = new Map(), F = sc.frames, half = this.H * this.ratio / 2, sp = new T.Sphere(V(0, 0, 0), 2.2), m = new T.Matrix4(), fr = new T.Frustum(), e = V(0, 0, 0), casts = [], gone = [];
    let clock = 0; for (const [n, seg] of sc.segs.entries()) { g.cut = true; const from0 = clock; clock += (seg.to - seg.from) / seg.rate; const cast = this.actors.map((a) => { const c = Object.create(a); c.afresh(); return c; }), seen = this.actors.map(() => []), away = new Set(); let s = 0; gone.push(away);
      for (let t = seg.from; t < seg.to + .05; t += seg.rate / 20, s++) {
        const now = from0 + (t - seg.from) / seg.rate, x = clamp(Math.round(t * 60), 0, F.length - 1), A = F[x]; g.camera(seg, t, A[0], A[1], A[2], (k) => A[k], 1 / 20); g.cut = false; fr.setFromProjectionMatrix(m.multiplyMatrices(g.cam.projectionMatrix, g.cam.matrixWorldInverse)); const c = g.cam.position, right = V(g.cam.matrixWorld.elements[0], 0, g.cam.matrixWorld.elements[2]).normalize(), tan = Math.tan(g.cam.fov * Math.PI / 360);
        cast.forEach((a, i) => { const k = 3 + i * 11; if (!a.id || A[k + 1] < -50) return; sp.center.set(A[k], .9, A[k + 2]); if (!fr.intersectsSphere(sp)) return; if (g.clear(seg, i, A[k], A[k + 2], (j) => A[j]) < .5) { away.add(i); return; } const st = this.state(i, A, A, 0, x, sc), dx = A[k] - c.x, dz = A[k + 2] - c.z, dl = Math.hypot(dx, dz) || 1, deep = e.copy(sp.center).applyMatrix4(g.cam.matrixWorldInverse).z, fx = Math.cos(st.face), fz = Math.sin(st.face);
          st.angle = Math.acos(clamp(-(fx * dx + fz * dz) / dl, -1, 1)) * 180 / Math.PI; st.across = fx * right.x + fz * right.z; a.time = 0; a.other = null; a.right = right;
          const go = st.trip; if (go && a.trod !== go) { a.trod = go; const hx = Math.cos(go.way), hz = Math.sin(go.way), v = clipOf(a.id, go.kind).view; a.heads = [Math.acos(clamp(-(hx * dx + hz * dz) / dl, -1, 1)) * 180 / Math.PI, hz * dx - hx * dz > 0 ? 1 : -1]; a.fits = offBy(v, a.heads[1], ...a.heads) < TURNED; } st.takes = !!go && a.fits && a.goes(go, x, a.heads[1]); st.sidles = a.sidles(st, right); const [first] = a.cue(st), need = half / tan / Math.max(1, -deep - .1) * (seg.cam === 'wide' || seg.cam === 'orbit' ? 1.04 : .925);
          seen[i].push({ s, st, right, need, now, first, ways: a.ways, act: st.takes ? `trip ${go.from}` : a.act && a.act !== ANIM.GUARD ? `${a.act} ${Math.round((x / 60 - st.at) * 5)}` : null, angle: st.takes ? a.heads[0] : st.angle, side: st.takes ? a.heads[1] : fz * dx - fx * dz > 0 ? 1 : -1, must: st.sidles ? () => st.sidles : st.anim === ANIM.DIVE ? (name) => (Math.sign(st.aa) * right.z * (clipOf(a.id, name).note?.goes ?? 1) < 0 ? -1 : 1) : null });
        }); if (s % 4 === 3) yield;
      }
      const parts = []; casts.push(parts); for (const [i, a0] of this.actors.entries()) { if (i % 3 === 2) yield; parts.push((() => {
        const l = seen[i]; if (!l.length || away.has(i)) return null; const picks = casting(l, (name) => clipOf(a0.id, name), seg.rate < 1 ? 1.5 : .6), all = Array(s); l.forEach((q, j) => (all[q.s] = picks[j])); for (let j = 1; j < s; j++) all[j] ??= all[j - 1]; for (let j = s - 1; j--;) all[j] ??= all[j + 1];
        const a = Object.create(a0); a.afresh(); for (const q of l) {
          a.time = 0; a.other = null; a.right = q.right; q.st.cast = [all, q.s]; const [name, at0, , round] = a.cue(q.st), clip = clipOf(a.id, name); a.flip = a.facing(clip, q.st, round, a.last && a.last !== clip, !a.last); a.last = clip; const at = a.stepped(clip, at0), turned = a.flip < 0 && clip.num ? -1 : 1, id = `${i}|${name}|${n}|${turned}`, w = out.get(id), last = clip.frames - 1, f = Math.min(at, last), whole = round && (!clip.on || Math.abs(q.st.across) < .5), from = whole ? 0 : Math.max(0, f - (clip.on ? 7 : 5)), to = whole ? last : Math.min(last, f + 8);
          if (!w) out.set(id, [a0, name, q.need, from, to, n, true, q.now, q.now, turned]); else { w[8] = q.now; w[2] = Math.max(w[2], q.need); w[3] = Math.min(w[3], from); w[4] = Math.max(w[4], to); }
        } return all;
      })()); }
    } return { list: [...out.values()], casts, gone };
  }
  /**
   * Works out the film for a moment: one entry per clip and sharpness, with the shots it is for. It touches nothing that is on show, so it can be done a little at a time while
   * the moment before is still playing, and comes out the same. */
  *planning(sc) {
    const me = Object.create(this), room = me.room = new Map(), like = this.view(); me.actors = this.actors.map((a, i) => Object.assign(Object.create(a), { hero: starring(sc, i) })); let { list, casts, gone } = yield* me.rehearse(sc); const most = this.lite ? 312e6 : 1000e6, shots = sc.segs.length, clock = sc.segs.reduce((x, g) => x + (g.to - g.from) / g.rate, 0);
    // Some shots come closer than the film can bear: those get a slightly wider lens, which may bring someone else in at the side, so look again.
    for (let j = 0; j < 3; j++) { const over = new Map(); for (const [a, name, need, , , n, near] of list) if (near && sc.segs[n].cam !== 'wide') over.set(sc.segs[n], Math.max(over.get(sc.segs[n]) ?? 0, need / clipOf(a.id, name).reel.ppm)); let more = false; for (const [g, v] of over) { const was = room.get(g) ?? 1; if (v > 1.02 && was < 1.6) { room.set(g, Math.min(1.6, was * v)); more = true; } } if (!more) break; ({ list, casts, gone } = yield* me.rehearse(sc)); } yield;
    /** What to load when shot `n` is made `ks[n]` as sharp as it could be, and film that may not be needed `sp[n]` of that. */
    const pick = (ks, sp) => { const m = new Map(), add = (a, c, q, from, to, n, on, off, flip) => { const id = `${a.i}|${c.id}|${q}|${flip}`, w = m.get(id); if (w) { w.from = Math.min(w.from, from); w.to = Math.max(w.to, to); w.on = Math.min(w.on, on); w.off = Math.max(w.off, off); w.shots.add(n); } else m.set(id, { a, c, q, from, to, on, off, flip, shots: new Set([n]) }); }; for (const [a, name, need, from, to, n, near, on, off, flip] of list) { const c = clipOf(a.id, name), q = grade(c, need * (n && sc.segs[n].who === a.i && sc.segs[n].cam === 'close' ? 1 : ks[n]) * (near ? 1 : sp[n])); add(a, c, q, from, to, n, on, off, flip); if (q > c.ppm) { const round = c.on; add(a, c, SMALL[0], round ? 0 : from, round ? c.frames - 1 : to, n, on, off, flip); } } return [...m.values()]; };
    /** The most the graphics card has to hold at once, and the shot that asks for most of it then. */
    const peak = (l) => { let top = 0, worst = 0; for (const w of l) w.bytes = weigh(w.c, w.q, w.from, w.to); for (let t = 0; t < clock; t += .5) { let v = 0; const of = new Float64Array(shots); for (const w of l) if (w.on < t + AHEAD(this.lite) && w.off > t - .2) { v += w.bytes; for (const n of w.shots) of[n] += w.bytes / w.shots.size; } if (v > top) { top = v; worst = of.indexOf(Math.max(...of)); } } return [top, worst]; };
    const ks = sc.segs.map(() => 1), sp = sc.segs.map(() => 1); let want = pick(ks, sp), [top, worst] = peak(want); for (let j = 0; top > most && j < 60; j++) { if (sp[worst] > .35) sp[worst] *= .7; else ks[worst] *= .94; want = pick(ks, sp); [top, worst] = peak(want); if (j % 4 === 3) yield; }
    for (const w of want) w.a = this.actors[w.a.i]; return { sc, like, list, room, casts, gone, peak: top, wanted: want, start: sc.segs.map((_, i) => sc.segs.slice(0, i).reduce((x, g) => x + (g.to - g.from) / g.rate, 0)) };
  }
  /** What a plan depends on besides its moment: made for another window, or other players, it is of no use. */
  view() { return `${this.W} ${this.H} ${this.ratio} ${this.actors.map((a) => `${a.id}${a.gk}${a.seed}`).join()}`; }
  /** Puts a moment's film to work: the plan made ahead for it, or one made now. Returns the pages the first shot cannot do without. */
  order(sc) { const p = sc.plan?.like === this.view() ? sc.plan : whole(this.planning(sc)); for (const k of ['room', 'casts', 'gone', 'peak', 'wanted', 'start']) this[k] = p[k]; soon(p.wanted, 0, () => this.sc === sc); return this.tend(0); }
  /** Keeps the film for the next few seconds on the graphics card and lets go of what has been shown. Returns what cannot wait. */
  tend(clock) {
    this.tended = clock; const now = [], keep = new Set(); for (const w of this.wanted) { if (w.on > clock + AHEAD(this.lite) || w.off < clock - .2) continue; const big = w.q > w.c.ppm, p = page(w.c, w.a, w.q, w.from, w.to, Math.max(0, w.on - clock) + (big ? .3 : 0), big, w.flip); keep.add(p); if (w.on < clock + 1.2) now.push(p); }
    this.early(clock, keep); this.plan = [...keep]; trim(this.lite ? 312e6 : 1000e6, keep); return now;
  }
  /** Towards the end of a moment the film that the next one opens with is made ready too, as far as there is room for it beside what is still on show. */
  early(clock, keep) {
    const plan = this.next?.done && this.next.sc.plan; if (!plan || plan.like !== this.view()) return; const left = sceneLength(this.sc) - clock; if (left > 3) return; let room = (this.lite ? 312e6 : 1000e6) - [...keep].reduce((x, p) => x + p.bytes, 0);
    for (const w of [...plan.wanted].sort((a, b) => a.on - b.on)) { if (w.on > 1.2 || w.bytes > room) continue; const big = w.q > w.c.ppm, p = page(w.c, w.a, w.q, w.from, w.to, left + w.on + (big ? .3 : 0), big, w.flip, true); if (p && !keep.has(p)) { keep.add(p); room -= p.bytes; } }
  }
  /** Gets the moment after this one ready while this one plays, a few milliseconds of every frame (`work`): `make` builds the play itself in steps. */
  ahead(key, make) { this.next = { key, make, it: null, sc: null }; }
  /** Everything that can be worked out before a moment begins. Its film starts to download as soon as it is known. */
  *preparing(n) { n.sc ??= yield* n.make(); if (this.filmed && this.actors) { n.sc.plan = yield* this.planning(n.sc); soon(n.sc.plan.wanted, sceneLength(this.sc) - this.tended, () => this.next === n || this.sc === n.sc); } return n.sc; }
  /** Does a little of what is still to be done for the next moment. Starts the plan again if the window has changed since. */
  work(ms = 3) { const n = this.next; if (!n) return; if (n.done) { if (n.sc.plan && n.sc.plan.like !== this.view()) { n.done = false; n.it = null; } else return; } n.it ??= this.preparing(n); n.done = !!some(n.it, ms); }
  /** The scene that was got ready under this key, finished now if it was not yet; null when it was never asked for. */
  take(key) { const n = this.next; if (n?.key !== key) return null; this.next = null; if (!n.done) whole(n.it ?? this.preparing(n)); return n.sc; }
  /** False while the film for the current shot is still arriving. The match does not stand still for long: two seconds for full-size film when the small pictures are there, or half a second on a slow line; a little longer for the small pictures themselves, and three at the very most. Then it plays with what there is, and gets sharp as the rest arrives. */
  loaded() { if (!this.filmed || !this.due) return true; const there = (p) => p.tex || p.failed || p.gone, t = performance.now() - this.since; if (this.due.every(there) || t > (this.due.every((p) => p.big || there(p)) ? (slow() ? 500 : 2000) : this.due.every((p) => p.big || there(p) || anything(p)) ? (slow() ? 700 : 1500) : 3000)) { this.due = null; this.waited = (this.waited ?? 0) + t; return true; } return false; }
  /** Resolves when every page of the current moment is there. For pictures and tests. */
  async ready() { for (let n = 0; n < 400 && this.plan?.some((p) => !p.tex && !p.failed && !p.gone); n++) await new Promise((k) => setTimeout(k, 50)); }
  /** Bytes of film on the graphics card for this shot and the next. */
  bytes() { return (this.plan ?? []).reduce((s, p) => s + p.bytes, 0); }
  /** How it is all going, for the readout in the match view. */
  stats() { return { filmed: this.filmed, how: opened.how, down: opened.bytes, parts: opened.parts, held: this.filmed ? loaded() : 0, speed: speed(), waited: this.waited ?? 0, ratio: this.ratio, full: Theatre.ratio(devicePixelRatio || 1), size: [Math.round(this.W * this.ratio), Math.round(this.H * this.ratio)] }; }
  round() {
    const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#f4f1ea'; g.fillRect(0, 0, 512, 256); g.fillStyle = '#191517'; for (const [u, v, r] of [[.1, .3, 24], [.35, .36, 24], [.6, .3, 24], [.85, .36, 24], [.22, .68, 24], [.47, .64, 24], [.72, .7, 24], [.97, .64, 24]]) { const w = r / Math.sin(v * Math.PI); g.beginPath(); for (let i = 0; i < 5; i++) { const a = i * 1.2566; g.lineTo(u * 512 + Math.cos(a) * w, v * 256 + Math.sin(a) * r); } g.fill(); } g.fillRect(0, 0, 512, 16); g.fillRect(0, 240, 512, 16);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return new T.Mesh(new T.SphereGeometry(.12, 28, 20), new T.MeshStandardMaterial({ map: t, roughness: .4 }));
  }
  oval() {
    const pts = Array.from({ length: 21 }, (_, i) => { const y = i / 10 - 1; return new T.Vector2(Math.max(.001, .092 * Math.pow(1 - y * y, .72)), y * .155); }), g = new T.LatheGeometry(pts, 22), m = new T.Mesh(g, new T.MeshStandardMaterial({ color: '#7a3d1e', roughness: .55 })), w = new T.MeshStandardMaterial({ color: '#f2ede4', roughness: .6 });
    for (const y of [-.098, .098]) { const s = new T.Mesh(new T.TorusGeometry(.0635, .006, 6, 24), w); s.rotation.x = Math.PI / 2; s.position.y = y; m.add(s); } for (let i = -3; i <= 3; i++) { const l = new T.Mesh(new T.BoxGeometry(.036, .006, .006), w); l.position.set(0, i * .017, .092); m.add(l); } return m;
  }
  setMatch(reel, cast) { if (!this.filmed) this.dressed(reel, cast); }
  dressed(reel, cast) {
    this.set && (this.set.env = this.world.env); this.kits = [kitOf(reel.clubs[0], false), kitOf(reel.clubs[1], true)]; this.world.setKits(...this.kits); let n = 0;
    this.actors.forEach((a, i) => { const id = cast.ids[i], kit = this.kits[i < 11 ? 0 : 1]; if (id) a.dress({ id, ...shirtOf(id), gk: pos(id) === 'GK', seed: hash(id), look: lookOf(id), big: this.fb && pos(id) === 'DL' }, kit, this.set, this.lite); else if (this.fb) { const k = i % 11; a.dress({ num: spare(cast.ids, i), name: ' ', gk: false, seed: 13 + i * 17, look: extraLook(++n), big: k > 7 }, kit, this.set); } });
  }
  size(w, h) { this.W = w; this.H = h; this.tall = w / h < .85; this.cam.aspect = w / h; this.R.setSize(w, h, false); this.cut = true; if (this.filmed && this.sc && this.actors) this.order(this.sc); }
  begin(sc) { this.sc = sc; if (this.filmed && this.actors) { turnOver(); this.actors.forEach((a, i) => (a.hero = starring(sc, i))); this.due = this.order(sc); } this.since = performance.now(); this.cut = true; this.world.u.uHit.value.w = 0; this.netted = false; this.heard = new Set(); }
  hear(t, seg) { for (const [i, [at, k]] of this.sc.sounds.entries()) if (!seg.replay && t >= at && t < at + .5 && !this.heard.has(i)) { this.heard.add(i); const w = this.world; if (k === 'kick') sfx.kick(.6); if (k === 'hit') { sfx.kick(.35); w.exTarget = Math.max(w.exTarget, .55); } if (k === 'whistle') sfx.whistle(1); if (k === 'net') sfx.net(); if (k === 'groan') { sfx.groan(); w.exTarget = Math.max(w.exTarget, .7); } if (k === 'cheer') { sfx.cheer(1); w.exTarget = 1.15; } } }
  draw(t, seg, segI, dt, moving, who) {
    const S = this.sc, F = S.frames, x = clamp(t * 60, 0, F.length - 1.001), i0 = Math.floor(x), u = x - i0, A = F[i0], B = F[i0 + 1], w = this.world, L = (k) => A[k] + (B[k] - A[k]) * u; this.t += dt; const sdt = moving ? dt * seg.rate : 0;
    if (this.seg !== seg) { this.seg = seg; this.cut = true; this.give = 0; if (seg.replay) this.netted = false; }
    if (this.filmed && this.wanted) { const clock = this.start[segI] + (t - seg.from) / seg.rate; if (Math.abs(clock - this.tended) > .4) this.tend(clock); }
    const bx = L(0), by = L(1), bz = L(2), order = [], near = [];
    if (S.net && t >= S.hit && !this.netted) { this.netted = true; if (!this.filmed) w.u.uHit.value.set(S.net[0], S.net[1], S.net[2], w.t); if (!seg.replay) { w.confetti(S.dir * 42, 0, [new T.Color(this.kits[0].glow), new T.Color('#ffffff')]); if (!this.filmed) w.ringAt(S.net[0], S.net[2], '#ffffff', 1.4); } }
    if (this.filmed) { const back = 54.5 - .9 * Math.min(by, 2.44) / 2.44, into = Math.abs(bz) < 3.7 && by < 2.5 ? Math.abs(bx) + .1 - back : 0; this.give = Math.max(0, into, (this.give ?? 0) * Math.exp(-sdt * 3)); if (into > 0) w.u.uHit.value.set(Math.sign(bx), by, bz, this.give); else w.u.uHit.value.w = this.give; w.u.uPress.value = 1; }
    this.camera(seg, t, bx, by, bz, L, dt); const fr = new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(this.cam.projectionMatrix, this.cam.matrixWorldInverse)), sp = new T.Sphere(V(0, 0, 0), 1.7);
    this.actors.forEach((a, i) => { const k = 3 + i * 11, y = A[k + 1], px = L(k), pz = L(k + 2); sp.center.set(px, .9, pz); const on = y > -50 && !(this.filmed && this.gone?.[segI]?.has(i)) && fr.intersectsSphere(sp); a.root.visible = on; if (!on) return; a.root.position.set(px, 0, pz); const st = this.state(i, A, B, u, x, S); if (this.filmed) { a.rate = seg.rate; const all = this.casts?.[segI]?.[i]; if (all) st.cast = [all, clamp(Math.round((t - seg.from) / seg.rate * 20), 0, all.length - 1)]; const c = this.cam.matrixWorldInverse.elements; st.need = this.H * this.ratio / 2 / Math.tan(this.cam.fov * Math.PI / 360) / Math.max(1, -(c[2] * px + c[6] * .9 + c[10] * pz + c[14])); } if (this.cut) { a.afresh?.(); a.pose(st, 0, 0, this.cam); a.root.position.set(px, 0, pz); } const look = -turn(st.face, Math.atan2(bz - pz, bx - px)); a.pose(st, sdt || 1e-6, st.speed < 6.5 && Math.abs(look) < 1.7 ? look : 0, this.cam); order.push([this.cam.position.distanceToSquared(sp.center), a]); if (a.seen) a.seen(this.gone?.[segI] ? 1 : this.clear(seg, i, px, pz, L)); if (a.rigged && Math.hypot(px - bx, pz - bz) < 1.3) near.push([a, { ...st }]); });
    order.sort((a, b) => a[0] - b[0]).forEach(([d, a], i) => { const hi = d < (this.lite ? 80 : 130) && i < (this.lite ? 3 : 6); a.lod[0].visible = !hi; a.lod[1].visible = hi; });
    const v = V(B[0] - A[0], B[1] - A[1], B[2] - A[2]), len = v.length(); this.ball.position.set(bx, Math.max(by, this.fb ? .09 : .12), bz); if (this.fb) { const d = len * 60 > 9 && by > 1 ? v.normalize() : V(1, 0, 0); this.ball.quaternion.setFromUnitVectors(V(0, 1, 0), d); if (len * 60 > 9) this.ball.rotateY(this.t * 22); } else if (len > 1e-4 && moving) this.ball.quaternion.premultiply(new T.Quaternion().setFromAxisAngle(V(v.z, 0, -v.x).normalize(), len * seg.rate / .12));
    this.ball.visible = true; if (this.filmed) this.actors.forEach((a, i) => { const k = 3 + i * 11; if (a.root.visible && A[k + 9] > .5 && (A[k + 6] === ANIM.DIVE || A[k + 6] === ANIM.SAVE)) a.hold(this.ball, A[k + 7], this.cam); });
    let held = false; for (const [a, s] of near) if (s.anim) { a.root.updateMatrixWorld(true); if (a.grip(this.ball, s)) { held = true; break; } }
    if (this.fb && !held) for (const [, a] of order) if (a.rigged && a.w.tuck > .01 && Math.hypot(a.root.position.x - bx, a.root.position.z - bz) < 1) { a.root.updateMatrixWorld(true); a.cradle(this.ball); break; }
    this.world.underfoot(this.actors); this.ring.visible = who !== null && seg.cam === 'wide' && A[3 + who * 11 + 1] > -50; if (this.ring.visible) this.ring.position.set(L(3 + who * 11), .03, L(5 + who * 11));
    const tight = seg.cam === 'close' || seg.cam === 'behind' && this.fb; w.shadowAt(this.l.x, this.l.z, tight && seg.cam === 'close'); w.gr.visible = seg.cam === 'close' && !(this.fb && Math.abs(this.l.x) > 42); w.gu.uC.value.set(this.l.x, this.l.z); w.update(dt, this.cam, this.ball.position, S.dir > 0 ? 0 : 1, 0, null); w.pm.uniforms.uS.value = this.H * this.ratio / (2 * Math.tan(this.cam.fov * Math.PI / 360)); crowd(clamp(w.excite, 0, 1.1)); this.cut = false; this.R.render(this.scene, this.cam);
  }
  /** How much of a player to show: 0 when she is in front of the one in close-up or right up against the lens, 1 clear of both. */
  clear(seg, i, px, pz, L) {
    if (!this.filmed && seg.cam !== 'close' || i === seg.who || seg.cam === 'wide' || seg.cam === 'orbit' && !this.filmed) return 1; const c = this.cam.position; if (seg.cam === 'orbit') return clamp((Math.hypot(px - c.x, pz - c.z) - 8) / 1.2, 0, 1); const near = this.filmed ? clamp((Math.hypot(px - c.x, pz - c.z) - (seg.cam === 'close' ? 5 : 4.4)) / .9, 0, 1) : 1; if (seg.cam !== 'close') return near;
    const dx = L(3 + seg.who * 11) - c.x, dz = L(5 + seg.who * 11) - c.z, d = Math.hypot(dx, dz) || 1, along = ((px - c.x) * dx + (pz - c.z) * dz) / d, off = Math.abs((px - c.x) * dz - (pz - c.z) * dx) / d; return Math.min(near, along > d - .3 ? 1 : clamp((off - 1.2 - along * .12) / .5, 0, 1));
  }
  /** The middle of the players around the ball, the nearest counting most. */
  crowded(bx, bz, L) { let x = 0, z = 0, w = 0; for (let i = 0; i < 22; i++) { const k = 3 + i * 11; if (L(k + 1) < -50) continue; const px = L(k), pz = L(k + 2), g = Math.exp(-((px - bx) ** 2 + (pz - bz) ** 2) / 420); x += px * g; z += pz * g; w += g; } return w > 0 ? [x / w, z / w] : [bx, bz]; }
  /** One coordinate of the ball, averaged over the half second around `t`: what a camera on a tripod follows. */
  drift(t, j) { const F = this.sc.frames; let s = 0; for (let i = -4; i <= 4; i++) s += F[clamp(Math.round((t + i * .07) * 60), 0, F.length - 1)][j]; return s / 9; }
  camera(seg, t, bx, by, bz, L, dt) {
    const bz_ = bz;     const p = V(0, 0, 0), l = V(0, 0, 0), D = this.sc.dir, tall = this.tall; let f = 32, k = 4; const at = seg.who !== undefined ? [L(3 + seg.who * 11), L(5 + seg.who * 11)] : [bx, bz], lim = this.fb ? 46 : 45;
    if (seg.cam === 'wide' && !this.fb) { // room for the runs, not just the ball: lean towards wherever the players around it are
      const F = this.sc.frames, soon = F[Math.min(F.length - 1, Math.round(Math.min(t + .55, seg.to) * 60))], cx = bx + clamp((soon[0] - bx) * .5, -5, 5), cz = bz + clamp((soon[2] - bz) * .55, -5, 5); // it swings with a pass as a camera operator would, not after it
      const [gx, gz] = this.crowded(bx, bz, L), side = tall ? 2 : 5, z = clamp(cz + (gz - cz) * .5, cz - side, cz + side);
      if (tall) { const x = clamp(cx + (gx - cx) * .3, -52, 55) + D * 4; let near = 99; for (let i = 0; i < 22; i++) if (L(4 + i * 11) > -50) near = Math.min(near, Math.hypot(L(3 + i * 11) - bx, L(5 + i * 11) - bz)); const lone = clamp((near - 3) / 5.8, 0, 1); p.set(x - D * (18.5 + 7 * lone), 13 + 4.5 * lone, z + 7.2); l.set(x + D * 1.5, .4, z - 2.4); f = 55 + 15 * lone; k = 6; } /* a long ball on its own says nothing: wider, until there is someone to go with it */ else { const x = clamp(cx + D * 2 + clamp((gx - cx) * .4, -4, 4), -lim, lim); p.set(x * .97 - D * 4, 11.5, z * .84 + 21); l.set(x, .4, z * .97 - .2); f = 31; }
    }
    else if (seg.cam === 'wide') { if (tall) { const x = clamp(bx, -55, 55) + D * 4; p.set(x - D * 17, 12.5, bz * .9); l.set(x + D * 2, .4, bz * .96); f = 52; k = 7; } else { const x = clamp(bx + D * 3, -lim, lim); p.set(x * .97, 9.8, bz * .7 + 22); l.set(x, .4, bz * .8 - 1); f = 27.5; } }
    else if (seg.cam === 'goal' && this.filmed) { // from behind the goal: the keeper, the net and the ball coming in. A phone held upright sees all of the goal only from up in the stand
      if (tall) { p.set(D * 67, 10, 0); l.set(D * 50, 5.5, clamp(bz * .3, -1.6, 1.6)); f = 56; k = 5; } else { const side = this.sc.frames[Math.min(this.sc.frames.length - 1, Math.round(this.sc.hit * 60))][2] > 0 ? -1 : 1; p.set(D * 59.5, 3.6, side * 3.4); l.set(lerp(D * 50, bx, .35), lerp(1.1, by, .3), bz * .4); f = 40; k = 6; }
    }
    else if (seg.cam === 'goal') { p.set(D * 58.2, 2.7, bz > 0 ? -5 : 5); l.set(bx, by * .7 + .5, bz); f = tall ? 60 : 38; k = 9; }
    else if (seg.cam === 'behind' && tall && this.filmed && seg.who === undefined) { // a phone is too narrow for the usual place beside the box: over the shooter's shoulder it has her, the ball, the keeper and the goal
      const F = this.sc.frames[Math.min(this.sc.frames.length - 1, Math.round((seg.from + .3) * 60))], dx = D * 52.5 - F[0], dz = -F[2] * .9, n = Math.hypot(dx, dz) || 1, side = F[2] > 0 ? 1 : -1; p.set(F[0] - dx / n * 9 - dz / n * 1.5 * side * D, 3.1, F[2] - dz / n * 9 + dx / n * 1.5 * side * D); l.set(D * 51, 1.5, lerp(0, clamp(bz, -5, 5), .25)); f = 56; k = 4;
    }
    else if (seg.cam === 'behind') { if (seg.who !== undefined) { p.set(at[0] - D * 6.5, 2.5, at[1] + 2.4); l.set(at[0] + D * 3, 1.2, at[1]); f = tall ? 62 : 44; } else { const bz = this.filmed ? this.drift(t, 2) : bz_; p.set(D * (this.filmed ? 33.5 : 36), 2.6, bz * .4 + (this.filmed ? 5 : 4)); l.set(D * 51, this.filmed && tall ? 2.2 : 1.1, bz * (tall ? .32 : .55)); f = tall ? 56 : 34; } k = this.filmed ? 4 : 6; }
    else if (seg.cam === 'close') { const a = this.filmed ? this.sc.frames[Math.min(this.sc.frames.length - 1, Math.round((seg.from + seg.to) * 30))][6 + seg.who * 11] + .8 - (t - seg.from) * .05 : L(6 + seg.who * 11) + (seg.replay ? .75 : .42 - (t - seg.from) * .16); const far = this.filmed ? (tall ? 6.4 : 7) * (FAR.has(this.actors?.[seg.who]?.id) ? 1.8 : 1) : 4.3; p.set(at[0] + Math.cos(a) * far, this.filmed ? 1.3 : 1.55, at[1] + Math.sin(a) * far); l.set(at[0], this.filmed ? 1.02 : 1.12, at[1]); f = tall ? 48 : 36; k = this.filmed ? 16 : 6; }
    else { const a = this.filmed ? .72 + t * .035 : 1.25 + t * .07; const far = this.filmed ? (tall ? 20 : 27) : 17; p.set(Math.cos(a) * far, this.filmed ? (tall ? 6.5 : 8.5) : 3.4, Math.sin(a) * far); l.set(this.filmed ? (tall ? -2 : -5) : 0, this.filmed ? .5 : 1.5, this.filmed ? (tall ? -2 : -4) : 0); f = tall ? (this.filmed ? 52 : 62) : this.filmed ? 33 : 44; k = 9; }
    const room = this.room?.get(seg); if (room > 1) f = Math.atan(Math.tan(f * Math.PI / 360) * room) * 360 / Math.PI;
    if (this.cut) { this.p.copy(p); this.l.copy(l); this.fov = f; } else { const e = 1 - Math.exp(-k * dt); this.p.lerp(p, e); this.l.lerp(l, e); this.fov += (f - this.fov) * e; }
    this.cam.position.copy(this.p); this.cam.lookAt(this.l); this.cam.fov = this.fov; const lens = this.fov * Math.PI / 360, dip = lens + Math.atan2(this.p.y - this.l.y, Math.hypot(this.p.x - this.l.x, this.p.z - this.l.z)), turf = dip > .02 ? this.p.y / Math.sin(dip) * Math.cos(lens) * .92 : 9; this.cam.near = this.filmed && seg.cam === 'close' ? Math.min(tall ? 2.3 : 3, turf) : .1; this.cam.updateProjectionMatrix(); // a corner flag at the lens would fill the picture, but the grass at the bottom of it has to stay
    this.cam.updateMatrixWorld(); if (seg.cam === 'wide' && !this.fb) this.follow(bx, by, bz);
  }
  /** Whatever else the picture shows, the ball stays in it: slides the camera sideways, or forwards and back, as far as that takes. */
  follow(bx, by, bz) {
    const q = V(bx, by, bz).applyMatrix4(this.cam.matrixWorldInverse), deep = -q.z, h = Math.tan(this.fov * Math.PI / 360) * deep, w = h * this.cam.aspect, over = (v, a, b) => (v < a ? v - a : v > b ? v - b : 0), side = this.tall ? .62 : .8, x = over(q.x, -side * w, side * w), y = over(q.y, -.7 * h, .72 * h); if (!x && !y) return;
    const e = this.cam.matrixWorld.elements, dx = -e[8], dz = -e[10], n = Math.hypot(dx, dz) || 1, go = y / Math.max(.25, Math.abs(e[9])), mx = e[0] * x + dx / n * go, mz = e[2] * x + dz / n * go; for (const v of [this.p, this.l]) { v.x += mx; v.z += mz; } this.cam.position.copy(this.p); this.cam.updateMatrixWorld();
  }
  /** Lowers resolution, then shadow quality, on devices that can't keep up. */
  /** Draws at a lower resolution when this device cannot keep up. One that is far behind gets there in one go: a slide show is no match, however sharp. */
  pace(raw) {
    const l = (this.beat ??= []); l.push(raw); if (l.length > 24) l.shift(); this.behind = raw > .05 ? (this.behind ?? 0) + raw : Math.max(0, (this.behind ?? 0) - raw); const mid = l.length === 24 && this.behind > 1.5 ? [...l].sort((a, b) => a - b)[12] : 0;
    if (mid > .05 && this.ratio > .75) { this.behind = this.slow = 0; this.beat = []; this.ratio = Math.max(.75, Math.min(this.ratio - .25, Math.floor(this.ratio * Math.sqrt(.033 / mid) * 4) / 4)); this.R.setPixelRatio(this.ratio); this.R.setSize(this.W, this.H, false); return; }
    this.slow = raw > .026 ? this.slow + 1 : Math.max(0, this.slow - .5); if (this.slow < 60) return; this.slow = 0; if (this.ratio > .75) { this.ratio = Math.max(.75, this.ratio - .25); this.R.setPixelRatio(this.ratio); this.R.setSize(this.W, this.H, false); } else if (this.R.shadowMap.type !== T.BasicShadowMap) { this.R.shadowMap.type = T.BasicShadowMap; this.world.sun.shadow.map?.dispose(); this.world.sun.shadow.map = null; this.world.sun.shadow.mapSize.set(512, 512); } }
  dispose() { this.dead = true; this.next = null; crowd(0); suspend(true); const keep = new Set(Object.values(GEO)); this.scene.traverse((o) => { if (o.geometry && !keep.has(o.geometry)) o.geometry.dispose(); for (const m of [o.material].flat()) if (m) { m.map?.dispose(); m.dispose(); } }); this.actors?.forEach((a) => { a.u.uNum?.value?.dispose(); a.skel?.dispose(); }); clearCast(); dropAll(); if (this.world) { this.world.dead = true; this.world.fans?.forEach((t) => t.dispose()); this.world.envRT?.dispose(); } this.world?.sun.shadow.map?.dispose(); this.R.dispose(); }
}
