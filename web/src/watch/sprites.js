// Filmed players: each athlete is a clip graph of cut-out film, played on an upright card that faces the camera. Plain JavaScript graphics code, kept out of the typechecker.
import * as T from 'three';
import { ANIM } from './body.js';
import { validateManifest } from './clipgraph.js';
import { READ, best, fetchAhead, page, relocate } from './film.js';
import { picture, reach, spans } from './moves.ts';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), TAU = Math.PI * 2, rad = (d) => d * Math.PI / 180, mix = (a, b, t) => a + (b - a) * t, soft = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** Which clip each action plays, and what stands in when an athlete has no film of it. */
const PLAYS = {
  [ANIM.KICK]: ['kick'], [ANIM.PASS]: ['pass', 'kick'], [ANIM.HEAD]: ['header', 'catch', 'joy'], [ANIM.SLIDE]: ['slide', 'dive'], [ANIM.TACKLE]: ['tackle', 'slide', 'dive'], [ANIM.FALL]: ['fall', 'slide', 'dive'], [ANIM.DIVE]: ['dive', 'slide'],
  [ANIM.SAVE]: ['catch'], [ANIM.CATCH]: ['catch'], [ANIM.HOLD]: ['catch'], [ANIM.JOY]: ['joy'], [ANIM.KNEES]: ['joy_knees', 'joy'], [ANIM.SAD]: ['sad'], [ANIM.GUARD]: ['ready'],
};
/** Seconds from the start of an action to the instant that matters. plays.ts starts every action this long before the ball is struck, caught or won. */
export const LEAD = { [ANIM.KICK]: .34, [ANIM.HEAD]: .4, [ANIM.PASS]: .34, [ANIM.CATCH]: .45, [ANIM.SAVE]: .42, [ANIM.DIVE]: .42, [ANIM.SLIDE]: .42, [ANIM.TACKLE]: .3, [ANIM.KNEES]: .35, [ANIM.FALL]: .17 };
/** Dives below this are for a ball along the ground: plays.ts gives .4 and a share of the height of the bar. */
const LOW = .66;
/** Where in her stride she stops, in radians: plays.ts brings her to rest there, and cut.py draws the step from there. */
const PASSING = .94;
/** Films of somebody standing, which may be laid over each other for an instant when one gives way to the next. */
const STILLS = /^(idle|ready|settle|sad)$/;
const STRIKE = new Set([ANIM.KICK, ANIM.PASS, ANIM.HEAD]), GRAB = new Set([ANIM.DIVE, ANIM.SAVE, ANIM.CATCH]);
/** Ways of getting about, from every side they were filmed. The first name that exists for a side is used. */
/** Which step brings her from a run to each way of standing, and from which run (cut.py, `LINKS`). */
const SETTLES = { idle: ['settle_side', /^jog_side$/], idle_back: ['settle_back', /^(jog_back|run_back)$/], idle_side: ['settle_rear', /^jog_rear$/], idle_front: ['settle_front', /^jog_front$/], idle_away: ['settle_away', /^jog_away$/] };
const GAITS = { run: ['run_side', 'run_front', 'run_rear', 'run_back', 'run_away'], jog: ['jog_side', 'jog_front|run_front', 'jog_rear', 'jog_back|run_back', 'jog_away|run_away'], dribble: ['dribble_side|run_side', 'dribble_front|run_front', 'run_rear', 'dribble_back|run_back', 'run_away'], walk: ['walk_side|jog_side', 'walk_front|jog_front|run_front', 'jog_rear', 'walk_back|jog_back|run_back', 'jog_away|run_away'], idle: ['idle', 'idle_back', 'idle_side', 'idle_away|ready_away', 'idle_front|ready_front'] };

// ---------- the library ----------
let manifest = null; const byId = new Map();
export async function library() {
  if (manifest) return manifest;
  const [r, films] = await Promise.all([fetch('sprites/manifest.json'), fetch('sprites/films.json').then((f) => (f.ok ? f.json() : {})).catch(() => ({}))]); if (!r.ok) throw new Error(`sprites: ${r.status}`); relocate(films);
  const m = await r.json(), wrong = validateManifest(m); if (wrong.length) throw new Error(`sprites: ${wrong[0]}`);
  for (const c of m.clips) byId.set(c.id, c); return (manifest = m);
}
export const clipOf = (who, name) => byId.get(`${who}/${name}`) ?? null;
const known = (who, names) => names.flatMap((n) => { const k = n.split('|').find((x) => clipOf(who, x)); return k ? [k] : []; }), resolve = (who, anim) => (PLAYS[anim] ?? []).find((n) => clipOf(who, n)) ?? null;
/** The same action done another way, where there is film of it: a short pass is not a shot, a low save is not a flying one, and a team does not celebrate all alike. */
const manner = (a, st) => { const n = st.anim === ANIM.KICK ? st.soft && 'pass' : st.anim === ANIM.DIVE ? Math.abs(st.aa) < LOW && 'parry' : st.anim === ANIM.JOY && !a.hero ? a.seed % 2 && 'joy_leap' : null; return n && clipOf(a.id, n) ? n : resolve(a.id, st.anim); };
/** Herself, or someone in the same position if she has not been filmed. */
function filmed(id, gk, seed) { if (byId.has(`${id}/idle`)) return id; const all = manifest.clips.filter((c) => c.id.endsWith(gk ? '/ready' : '/header')).map((c) => c.id.split('/')[0]); return all[seed % all.length] ?? null; }

/** The signed angle a picture was filmed from, below zero when she goes to the right. In a turn it changes as she comes round, while she hardly moves. */
export const headed = (c, f) => { if (c.to === undefined) return c.view; const { gone, mid } = c; let a = mid, b = mid; while (a > 0 && gone[mid] - gone[a] < .1) a--; while (b < gone.length - 1 && gone[mid] - gone[b] < .1) b++; return mix(c.view, c.to, clamp((f - a) / Math.max(1, b - a), 0, 1)); };
/** How much ground each move this player was filmed in covers, before and after she is at rest: what trips() in moves.ts goes by. */
export const reaches = (who) => Object.fromEntries(['start', 'stop', 'turn'].flatMap((k) => { const c = who && clipOf(who, k); return c?.gone ? [[k, reach(k, c.gone, c.mid)]] : []; }));
/** How far off the true angle film shot from `view` looks, in degrees, shown `flip` way round. `angle` is 0 facing the camera and 180 facing away; `side` is 1 when she faces to the right of the line from the camera to her. */
export const offBy = (view, flip, angle, side) => { const d = Math.abs((side === flip ? angle : -angle) - Math.abs(view)); return Math.min(d, 360 - d); };
/**
 * The film for one player for a whole shot, chosen with the end already known: at every step [clip, 1 or -1 when mirrored]. Looking a moment
 * ahead beats reacting: she turns once and at the right time, does not flap between two views, and is never left facing the wrong way.
 * A step has `ways`, the clips that would do; `act`, the same all through one action, in which nothing may change; `angle` and `side`; and
 * `must`, which gives the only way round a clip may be shown, if there is one. `loath` is how much a sudden turn costs: more in slow motion, where nothing hides it.
 */
/** How far she seems to turn when one picture of her takes over from another, from 0 (under 20 degrees) to about 1.8. */
const jump = (a, b) => { const d = Math.abs(((a - b + 540) % 360) - 180); return Math.max(0, d - 20) / 90; };
export function casting(steps, clip, dislike = .6) {
  const cost = []; let was = null; for (const s of steps) {
    const loath = dislike * clamp((s.need ?? 0) / 130, 1, 2.5); // the bigger she is on the screen, the plainer it is to see her change sides
    const now = s.ways.flatMap((n) => [1, -1].map((flip) => { const v = clip(n).view, e = Math.max(0, offBy(v, flip, s.angle, s.side) - 12) / 40; return { n, flip, at: v * flip, to: (clip(n).to ?? v) * flip, flat: !!clip(n).on && Math.abs(Math.cos(rad(v))) > .97, own: ((s.must?.(n) ?? flip) !== flip ? 50 : 0) + e * e * .2 * (s.act ? 2 : 1), sum: 0, by: null }; }));
    for (const q of now) { q.sum = was ? 1e9 : q.own; if (was) for (const p of was) { const v = p.sum + q.own + (s.act && s.act === was.act ? (p.n === q.n && p.flip === q.flip ? 0 : 1e5) : p.n === q.n ? (p.flip === q.flip ? 0 : q.flat ? .8 : loath * 2.4) : (was.key === s.ways.join() ? .05 : 0) + (p.flip === q.flip ? 0 : .08)) + (s.act && s.act === was.act ? 0 : loath * jump(p.to, q.at)); if (v < q.sum) { q.sum = v; q.by = p; } } }
    now.act = s.act; now.key = s.ways.join(); cost.push(now); was = now;
  }
  const out = []; let q = was?.reduce((a, b) => (b.sum < a.sum ? b : a)); for (let i = steps.length - 1; i >= 0; i--) { out[i] = [q.n, q.flip]; q = q.by; } return out;
}

/** How far she is upright in a picture, 1 for standing or running, 0 for stretched out along the ground or through the air. */
export const upright = (c, f) => soft(.7, 1.15, c.boxes[f][3] / c.boxes[f][2]);

/** Where on her picture she stands: the boot on the ground, half way between the two when both are, and between the last landing and the next when she is in the air. Her shadow hangs from there. */
export const planted = (c, f) => {
  if (!c.down?.length) return c.stand ?? null; const n = c.down.length, round = !!c.on, at = (j) => { const d = round ? c.down[((j % n) + n) % n] : c.down[j]; return d?.length ? d.reduce((x, q) => x + q[0], 0) / d.length : null; };
  let a = 0, b = 0; while (a < n && at(f - a) === null) a++; while (b < n && at(f + b) === null) b++; const p = a < n ? at(f - a) : null, q = b < n ? at(f + b) : null; return p === null ? q ?? c.stand ?? null : q === null ? p : mix(p, q, a + b ? a / (a + b) : 0);
};

// ---------- one player ----------
const VERT = `uniform vec4 uQuad; uniform vec3 uRight; uniform float uFlip; varying vec2 vP;
void main(){ vP=vec2(mix(uQuad.x,uQuad.z,uv.x),mix(uQuad.y,uQuad.w,uv.y)); vec3 w=(modelMatrix*vec4(0.,0.,0.,1.)).xyz+uRight*vP.x*uFlip+vec3(0.,vP.y,0.); vec4 c=projectionMatrix*viewMatrix*vec4(w,1.);
if(w.y<.03&&cameraPosition.y>.2){ vec3 g=cameraPosition+(w-cameraPosition)*(cameraPosition.y-.03)/(cameraPosition.y-w.y); vec4 d=projectionMatrix*viewMatrix*vec4(g,1.); c.z=d.z/d.w*c.w; } gl_Position=c; }`; // a boot nearer the camera than the rest of her is drawn lower down: it stands on the grass there, the grass does not cut it off
// Two pictures at once, the one showing and the one before or after it. Each may be bent a little: uFit leans and stretches her to meet the picture she came from (and shortens a dive that goes towards the camera or away from it), uLock moves the boot on the ground, uTouch the boot or head at the ball.
const LOOK = `precision highp float; uniform sampler2D uA,uB,uAk,uBk; uniform vec4 uBoxA,uBoxB,uOffA,uOffB,uFit,uTouch; uniform vec2 uLockA,uLockB; uniform float uMix,uOver,uSame,uStand; varying vec2 vP;
${READ}
vec4 at(sampler2D t,sampler2D k,vec4 box,vec4 off,vec2 p,float bias){ vec2 q=vec2((p.x-off.x)/off.z,(off.y-p.y)/off.w); if(q.x<0.||q.y<0.||q.x>1.||q.y>1.) return vec4(0.); q=box.xy+q*box.zw; return ink(texture2D(t,q,bias).rg,texture2D(k,q,bias).rg); }
vec2 bend(vec2 p,vec2 lock){ p.x/=uFit.w; p.x-=uFit.x*p.y; p.y/=uFit.y; p-=lock*(1.-smoothstep(.05,.92,p.y)); float a=uStand+.02,b=max(a+.1,mix(uStand,uTouch.x,.75)); p-=uTouch.zw*clamp((.95-p.y)/max(.3,.95-uTouch.y),0.,1.1)*smoothstep(a,b,p.x-uTouch.z*.5); return p; }
vec4 film(vec2 p,float bias){ vec4 a=at(uA,uAk,uBoxA,uOffA,bend(p,uLockA),bias); if(uMix<.004) return a; vec4 b=at(uB,uBk,uBoxB,uOffB,uOver>.5?vec2(p.x*uSame,p.y):bend(p,uLockB),bias); return uOver>.5?a+b*uMix*(1.-a.a):mix(a,b,uMix); }`;
const FRAG = `${LOOK} uniform vec3 uLight; uniform float uSeen;
void main(){ vec4 c=film(vP,-.4); if(c.a<.03) discard; vec3 k=max(c.rgb/c.a,0.); k=mix(k,k*k*(3.-2.*k),.35); k*=uLight*mix(.66,1.,smoothstep(-.02,.5,vP.y));
float edge=clamp(c.a-film(vP+vec2(.016,.02),0.).a,0.,1.)+.7*clamp(c.a-film(vP+vec2(-.016,.02),0.).a,0.,1.); k+=vec3(.62,.7,.78)*edge*.06; gl_FragColor=vec4(k*c.a,c.a)*uSeen; }`;
/**
 * Her shadow on the grass: every height of the card thrown along the sun's line. It is one flat sheet turned to
 * face the sun, because a body is never as flat as her picture, and it hangs from the boot she stands on (uFoot), so it starts there. uDeep is how far from the camera her
 * planted boot really is, which the card can only show as a little higher or lower. Only somebody upright is turned (uTall): a long low body would be torn
 * apart, every height of it thrown another way.
 */
const SHADE_V = `uniform vec4 uQuad; uniform vec3 uRight,uCast,uDeep; uniform float uFlip,uTall,uFoot; varying vec2 vP;
void main(){ vP=vec2(mix(uQuad.x,uQuad.z,uv.x),mix(uQuad.y,uQuad.w,uv.y)); vec3 o=(modelMatrix*vec4(0.,0.,0.,1.)).xyz; float up=o.y+vP.y,high=max(0.,vP.y); vec3 face=normalize(vec3(-uCast.z,0.,uCast.x)); float c=dot(face,uRight); if(c<0.) face=-face; vec3 across=normalize(mix(uRight,face,uTall*smoothstep(.85,.35,abs(c))));
vec3 w=o+(uRight*uFoot+across*(vP.x-uFoot))*uFlip+uCast*max(0.,up)+uDeep*(1.-smoothstep(.05,.92,high)); w.y=.02; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`;
const SHADE_F = `${LOOK.replaceAll('p-=lock*', 'p.x-=lock.x*')} uniform float uDark,uSeen; void main(){ float a=film(vP,2.2).a*uDark*uSeen*(1.-.5*clamp(vP.y/1.9,0.,1.)); if(a<.01) discard; gl_FragColor=vec4(0.,0.,0.,a); }`;
const POOL_F = `varying vec2 vP; uniform float uDark; void main(){ float r=dot(vP,vP); if(r>1.) discard; gl_FragColor=vec4(0.,.01,0.,uDark*(1.-r)*(1.-r)); }`, POOL_V = `uniform vec4 uSpot; varying vec2 vP; void main(){ vP=uv*2.-1.; vec3 o=(modelMatrix*vec4(0.,0.,0.,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(o.x+uSpot.x+vP.x*uSpot.z,.016,o.z+uSpot.y+vP.y*uSpot.w,1.); }`;
/** Where the sun throws a shadow, per metre of height. The same sun lights the ball and the goals. */
export const CAST = new T.Vector3(30 / 48, 0, 40 / 48), CARD = new T.PlaneGeometry(1, 1), CLOTH = new T.PlaneGeometry(1, 1, 1, 14), blank = new T.DataTexture(new Uint8Array(4), 1, 1); blank.needsUpdate = true;
const V4 = (...a) => ({ value: new T.Vector4(...a) });

export class SpriteActor {
  constructor(scene, i) {
    this.i = i; this.sprite = true; this.rigged = false; this.lod = [{}, {}]; this.root = new T.Group(); this.w = { tuck: 0 }; this.right = new T.Vector3(1, 0, 0); this.shift = [0, 0];
    const u = this.u = { uA: { value: blank }, uB: { value: blank }, uAk: { value: blank }, uBk: { value: blank }, uBoxA: V4(), uBoxB: V4(), uOffA: V4(0, 0, 1, 1), uOffB: V4(0, 0, 1, 1), uFit: V4(0, 1, 0, 1), uTouch: V4(0, 0, 0, 0), uLockA: { value: new T.Vector2() }, uLockB: { value: new T.Vector2() }, uMix: { value: 0 }, uOver: { value: 0 }, uSame: { value: 1 }, uStand: { value: 0 }, uSeen: { value: 1 }, uQuad: V4(), uRight: { value: this.right }, uFlip: { value: 1 }, uLight: { value: new T.Color(.86, .87, .9) } };
    const add = (m, order, shape = CARD) => { const q = new T.Mesh(shape, m); q.frustumCulled = false; q.renderOrder = order; this.root.add(q); return q; }, flat = { transparent: true, depthWrite: false, side: T.DoubleSide, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 };
    this.shades = [add(new T.ShaderMaterial({ uniforms: { ...u, uCast: { value: CAST }, uDeep: { value: new T.Vector3() }, uTall: { value: 1 }, uFoot: { value: 0 }, uDark: { value: .5 } }, vertexShader: SHADE_V, fragmentShader: SHADE_F, ...flat }), 3, CLOTH), add(new T.ShaderMaterial({ uniforms: { uSpot: V4(0, 0, .3, .2), uDark: { value: .55 } }, vertexShader: POOL_V, fragmentShader: POOL_F, ...flat }), 3)];
    this.card = add(new T.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: FRAG, transparent: true, premultipliedAlpha: true, side: T.DoubleSide, toneMapped: false }), 5); scene.add(this.root);
  }
  dress(p, kit) { this.id = filmed(p.id, p.gk, p.seed); this.kit = kit; this.gk = p.gk; this.num = p.num; this.seed = p.seed; this.now = this.old = null; this.fade = 0; this.rate = 1; this.look = null; this.fit = [0, 1]; this.time = p.seed % 97; }
  /** A new shot: she is seen from somewhere else, so what suited the last one does not count. The rehearsal does the same, so both choose the same film. */
  afresh() { this.base = this.look = this.act = this.side = this.spare = this.other = this.way = this.halt = null; this.down = this.going = this.fast = this.slow = false; }
  /** The film a cue needs, at `need` pixels a metre. */
  load(name, need = 66, from, to, urgent) { const c = clipOf(this.id, name); return c && page(c, this, need, from, to, urgent); }
  /** The film shot nearest to how the camera sees her, with some reluctance to change. `other` is the one it was nearly. */
  view(names, angle) {
    let top = null, least = 999, other = null, next = 999; for (const n of names) { const e = Math.abs(angle - Math.abs(clipOf(this.id, n).view)) - (this.look === n ? 7 : 0); if (e < least) { other = top; next = least; least = e; top = n; } else if (e < next) { next = e; other = n; } } this.other = next - least < 22 ? other : null; return (this.look = top);
  }
  /** What was chosen for her in advance for this instant, among the clips that would do. */
  chosen(names, st) { this.ways = names; this.way = null; if (st.cast) for (const d of [0, 1, -1, 2, -2]) { const q = st.cast[0][st.cast[1] + d]; if (q && names.includes(q[0])) { this.way = q[1]; this.other = null; return (this.look = q[0]); } } return null; }
  /** An action filmed from more than one side: chosen once, when it starts, so she does not flip mid-strike. */
  turned(base, st) { if (base === 'ready' || this.act !== st.anim || st.at < .02 || this.base !== base) { this.base = base; const ways = known(this.id, base === 'sad' ? ['sad', 'idle_back'] : base === 'pass' ? ['pass', 'kick_back'] : base === 'parry' ? ['parry', 'dive_back', 'dive_away'] : [base, base + '_back', base + '_side', base + '_front', base + '_away']); /* hands on her head were filmed from the front: seen from behind she just stands */ this.side = this.chosen(ways, st) ?? this.view(ways, st.angle); this.spare = this.other; } this.act = st.anim; this.other = this.spare; return this.side; }
  /**
   * Which way round her film is shown: 1 as filmed, -1 mirrored. A dive goes the way the ball went; everything else goes the way she faces.
   * She is only turned over as the clip changes, or when she has clearly turned round; never in the middle of an action.
   */
  facing(clip, st, loops, changed, fresh) {
    if (this.way) return this.way;
    const way = st.anim === ANIM.DIVE ? Math.sign(st.aa) * this.right.z * (clip.note?.goes ?? 1) : st.across, ends = Math.abs(Math.cos(rad(clip.view))), sure = changed ? .04 : clip.events?.contact !== undefined ? 9 : loops && !clip.on ? .6 : ends > .97 ? .06 : ends > .7 ? .42 : .2; return fresh || Math.abs(way) > sure ? (way < 0 ? -1 : 1) : this.flip ?? 1;
  }
  /** Mirrored film shows her left leg as her right, so it runs half a stride behind: the boot on the ground stays the same boot when she is turned over. */
  stepped(clip, f) { if (this.flip > 0 || !clip.on) return f; const n = clip.on.length; return (f + Math.round(n / 2 / (clip.note?.turns ?? 1))) % n; }
  /** The step she takes from running to standing, or from standing to running, if that is where she is: its film was drawn from the last picture of one and the first of the other (cut.py, `link`). */
  settled(st, name) {
    if (!(st.since < .2) || !st.cast || !this.way) return (this.halt = null); const h = this.halt, same = h && h.stepping === st.stepping && h.way === this.way && st.since >= h.since; // made up her mind once: she does not flick between the halt and standing still
    const { go } = this.halt = { stepping: st.stepping, way: this.way, since: st.since, go: same ? h.go : this.halts(st, name) }; if (!go) return null;
    const n = clipOf(this.id, go[0]).frames / 2, j = Math.min(n - 1, Math.floor(st.since / .2 * n)); return [go[0], go[1] * n + (st.stepping ? n - 1 - j : j), 0];
  }
  /** Which film brings her to that halt, and on which foot: [name, 0 or 1], or null when none does. */
  halts(st, name) {
    const [all, at] = st.cast, look = (s) => all[clamp(at + s, 0, all.length - 1)], rest = (q) => q && SETTLES[q[0]], back = -Math.floor(st.since * 20), seek = (from, by, ok) => { for (let n = 0; n < 5; n++) { const q = look(from + n * by); if (ok(q)) return q; } }; // the rehearsal is twenty looks a second and the change falls between two of them: whichever side of it a look lands on, it is the same change
    const stood = !st.stepping ? [name, this.way] : seek(back, -1, rest), run = (q) => q && rest(stood)[1].test(q[0]); if (!rest(stood)) return null; const went = !st.stepping ? seek(back, -1, run) : run([name]) ? [name, this.way] : seek(0, 1, run); if (!went || stood[1] !== went[1] || stood[1] !== this.way) return null;
    const [clip] = rest(stood), half = (st.phase - (st.stepping ? st.since * 1.5 : 0) - PASSING) / Math.PI; if (!clipOf(this.id, clip) || Math.abs(half - Math.round(half)) > .16) return null; // she stops with her legs together, on one foot or the other
    return [clip, (Math.round(half) + (this.way < 0 ? 1 : 0)) & 1];
  }
  /** A keeper moving along her line, seen from in front: which way round her side-steps are shown, or 0 when they are not. */
  sidles(st, right) { return st.moves && st.angle < 70 && clipOf(this.id, 'shuffle_ready') ? Math.sign(st.moves[0] * right.x + st.moves[1] * right.z) : 0; }
  /** Whether the film of a move is showing at this instant, seen `flip` way round. */
  goes(t, x, flip) { const c = clipOf(this.id, t.kind), [a, b] = spans(t, c.gone, c.mid, c.meet, flip); return x >= a && x <= b; }
  /** Setting off, pulling up or turning back: the picture that has come as far as she has. Whether her film of it suits how the camera sees her was settled in the rehearsal, which gives `takes`; after that the casting says so. */
  trip(st) {
    const t = st.trip, c = t && clipOf(this.id, t.kind); if (!c) return null; this.ways = [t.kind]; if (st.cast) { const q = [0, 1, -1, 2, -2].map((d) => st.cast[0][st.cast[1] + d]).find((q) => q?.[0] === t.kind); if (!q || !this.goes(t, st.f, q[1])) return null; this.way = q[1]; } else if (!st.takes) return null;
    this.look = t.kind; this.act = null; this.other = null; this.going = this.slow = st.speed > .5; this.fast = false; const [j, on] = picture(t, st.f, c.gone, c.mid); st.trod = [Math.cos(t.way) * on, Math.sin(t.way) * on]; return [t.kind, j, 0];
  }
  /** The clip and the place in it for this moment of the play: [name, picture, how far to the next, whether it goes round]. */
  cue(st) {
    const going = this.trip(st); if (going) return going; const { anim, at, speed } = st, base = manner(this, st), moving = speed > (this.going ? .5 : .8) || this.going && !!st.stepping, still = anim === ANIM.GUARD || anim === ANIM.SAD || anim === ANIM.HOLD; this.going = moving;
    const shown = STRIKE.has(anim) && speed > .9 && this.base === base && (at - LEAD[anim]) * 24 > clipOf(this.id, this.side).at.at(-1); // the film of the kick is over and she is on her way: run, do not glide in its last picture
    if (st.sidles) { const name = 'shuffle_ready'; this.ways = [name]; this.chosen(this.ways, st); this.way ??= st.sidles; this.act = null; const n = clipOf(this.id, name).frames, f = st.phase / TAU * n; return [name, Math.floor(f) % n, f % 1, true]; }
    if (base && !shown && !(still && speed > (anim === ANIM.GUARD ? 3.2 : 1.6))) { // a keeper sets herself for a dive without breaking into a run
      const name = this.turned(base, st), c = clipOf(this.id, name), n = c.boxes.length, tag = c.tags[0]; if (tag === 'ready' || tag === 'idle') { const f = (this.time * 8) % n; return [name, Math.floor(f), f % 1, true]; }
      if (tag === 'slide') this.down = true; else if (tag === 'sad' && this.down && st.after === ANIM.SLIDE && clipOf(this.id, 'settle_slide') && at < .25) return ['settle_slide', Math.min(8, Math.floor(at * 36)), 0]; const lag = tag === 'joy' && !this.hero || tag === 'sad' ? this.seed % 7 * .09 : 0, away = (at - lag - (LEAD[anim] ?? 0)) * 24, t = anim === ANIM.HOLD ? 9e3 : STRIKE.has(anim) && Math.abs(away) < .21 ? 0 : away; // a team never celebrates in step; the instant the ball is struck always shows the boot at the ball
      let j = 0; while (j < n - 1 && c.at[j + 1] <= t) j++;
      if (tag === 'joy' && j === n - 1) { const from = Math.min(n - 3, c.sway ?? Math.floor(n * .35)), m = n - 1 - from, x = ((t - c.at[n - 1]) * n / (c.at[n - 1] - c.at[0]) * .8) % (2 * m), f = n - 1 - (x < m ? x : 2 * m - x), k = Math.floor(f); return [name, clamp(k, 0, n - 2), f - k]; }
      return [name, j, j < n - 1 ? clamp((t - c.at[j]) / (c.at[j + 1] - c.at[j]), 0, 1) : 0];
    }
    this.act = null; if (!moving) { const ways = known(this.id, GAITS.idle), name = this.chosen(ways, st) ?? this.view(ways, st.angle), n = clipOf(this.id, name).boxes.length, f = (this.time * 8) % n, step = this.settled(st, name); if (step) { if (!st.stepping) this.time = 0; return step; } return [name, Math.floor(f), f % 1, true]; }
    this.fast = speed > (this.fast ? 4.1 : 4.7); this.slow = st.strolls !== false && speed < (this.slow ? 1.9 : 1.5); const ways = (k) => known(this.id, GAITS[k]), pace = st.has > .5 && speed > 2.6 ? 'dribble' : this.fast ? 'run' : this.slow ? 'walk' : 'jog', name = this.chosen(ways(pace), st) ?? this.view(ways(pace), st.angle), c = clipOf(this.id, name); if (!this.way && !this.other && pace !== 'dribble') { const near = speed > 3.8 && speed < 5 ? (this.fast ? 'jog' : 'run') : speed > 1.3 && speed < 2.1 && st.strolls !== false ? (this.slow ? 'jog' : 'walk') : null, look = this.look; if (near) { const t = this.view(ways(near), st.angle); this.look = look; this.other = t !== name ? t : null; } } const step = this.settled(st, name); if (step) return step; const n = c.boxes.length, x = st.phase / TAU / (c.note?.turns ?? 1), f = (x - Math.floor(x)) * n; return [name, Math.floor(f) % n, f % 1, true];
  }
  /**
   * How far the boot on the ground must move from where picture `f` has it so that it does not slide: [across, up] in metres on the card.
   * She stood on one spot from landing to push-off, and passed over it half way through; `st.away(p)` says where she is when her stride
   * is `p` further on, seen from where she is now. `late` is how many pictures past `f` the moment really is. In the air it eases to the next landing.
   */
  lock(c, f, st, late = 0) {
    if (!c.on || !st.away) return [0, 0]; const n = c.on.length, beat = TAU * (c.note?.turns ?? 1) / n, on = (j) => c.on[((j % n) + n) % n], sole = (j) => { const d = c.down[((j % n) + n) % n]; return d?.length ? d[0][0] : null; };
    const plant = (j, over) => { let a = j, b = j; while (on(a - 1) && a > j - n) a--; while (on(b + 1) && b < j + n) b++; const m = Math.round((a + b) / 2); let x = sole(m), k = 0; while (x === null && k < 4) { k++; x = sole(m + k) ?? sole(m - k); } if (x === null) return [0, 0]; const now = st.away((over - f - late) * beat), mid = st.away((m - f - late) * beat), ox = mid[0] - now[0], oz = mid[1] - now[1]; return [clamp(x - (sole(j) ?? x) + (ox * this.right.x + oz * this.right.z) * this.flip, -.34, .34), clamp((ox * st.fwd[0] + oz * st.fwd[1]) * st.tilt, -.22, .22)]; };
    if (on(f)) return plant(f, f + late); let a = f, b = f; while (!on(a) && a > f - n) a--; while (!on(b) && b < f + n) b++; if (a <= f - n) return [0, 0]; const p = plant(a, a + 1), q = plant(b, b), t = soft(0, 1, (f + late - a - 1) / Math.max(1, b - a - 1)); return [mix(p[0], q[0], t), mix(p[1], q[1], t)];
  }
  /** The same for the standing leg of a kick: from just before the ball is struck to just after, that boot does not move. */
  stand(st) {
    const off = st.at - LEAD[st.anim], k = soft(-.22, -.13, off) * (1 - soft(.13, .3, off)); if (!st.base || k <= 0) return [0, 0]; return [clamp((st.base[0] * this.right.x + st.base[1] * this.right.z) * this.flip * k, -.26, .26), clamp((st.base[0] * st.fwd[0] + st.base[1] * st.fwd[1]) * st.tilt * k, -.25, .25)];
  }
  /** How far her boot, head or gloves must move to be at the ball when she plays it: [where they are, where to], and how strongly right now. */
  touch(c, f, st) {
    const hit = st.hit; if (!hit) return null; const o = this.root.position, dx = hit[0] - o.x, dz = hit[2] - o.z, x = (dx * this.right.x + dz * this.right.z) * this.flip, y = hit[1] + (dx * st.fwd[0] + dz * st.fwd[1]) * st.tilt, off = st.at - LEAD[st.anim]; return { x, y, off, c, f, deep: dx * st.fwd[0] + dz * st.fwd[1] };
  }
  /** Film of hers that is here already, for while the right one is still on its way: a stride that goes on with her own, or another way of standing, from the nearest side there is. */
  standIn(st, need) {
    const names = new Set((st.speed > .5 ? ['run', 'jog', 'dribble', 'walk'] : ['idle']).flatMap((k) => known(this.id, GAITS[k])).concat(st.speed > .5 ? [] : known(this.id, ['ready', 'ready_front']))); let top = null, least = 999;
    for (const name of names) { const c = clipOf(this.id, name), e = Math.abs(st.angle - Math.abs(c.view)); if (e >= least) continue; const n = c.boxes.length, x = c.on ? st.phase / TAU / (c.note?.turns ?? 1) : this.time * 8 / n, g = (x - Math.floor(x)) * n, f = this.stepped(c, Math.floor(g) % n), p = best(c, this, f, need, this.flip); if (p) { least = e; top = { p, f, blend: g % 1, loops: true }; } } return top;
  }
  pose(st, dt, _look, cam) {
    if (!cam || !this.id) return; const e = cam.matrixWorld.elements; this.right.set(e[0], 0, e[2]).normalize(); const fx = Math.cos(st.face), fz = Math.sin(st.face), o = this.root.position, dx = o.x - cam.position.x, dz = o.z - cam.position.z, dl = Math.hypot(dx, dz) || 1; if (dt > 0) this.time += dt;
    st.across = fx * this.right.x + fz * this.right.z; st.toward = -(fx * dx + fz * dz) / dl; st.angle = Math.acos(clamp(st.toward, -1, 1)) * 180 / Math.PI; st.fwd = [dx / dl, dz / dl]; st.tilt = cam.position.y / dl;
    st.sidles = this.sidles(st, this.right); let [name, f, blend, loops] = this.cue(st); const c = clipOf(this.id, name), need = st.need ?? 66, was = this.flip ?? 1; this.flip = this.facing(c, st, loops, this.now && this.now.c !== c, !this.now || !(dt > 0)); f = this.stepped(c, f); let p = best(c, this, f, need, this.flip); if (p) this.lost = 0; else { page(c, this, need, 0, c.frames - 1, 0, false, this.flip); this.lost = (this.lost ?? 0) + dt; const like = (this.lost > .15 || !this.now) && this.standIn(st, need); if (like) ({ p, f, blend, loops } = like); }
    if (!p) { p = this.now && best(this.now.c, this, this.now.f, need, was); if (!p) { this.card.visible = false; this.shades.forEach((s) => (s.visible = false)); return; } ({ f, blend } = this.now); this.flip = was; }
    const clip = p.clip, n = clip.boxes.length, tag = clip.tags[0], fresh = !this.now || !(dt > 0), changed = this.now && this.now.c !== clip;
    this.card.visible = true; this.shades.forEach((s) => (s.visible = true));
    if (fresh) { this.fade = 0; this.fit = [0, 1]; } else if (changed || was !== this.flip) { this.old = this.now; this.fade = Math.abs(((headed(clip, f) * this.flip - headed(this.now.c, this.now.f) * was + 540) % 360) - 180) > 30 || !STILLS.test(clip.tags[0]) || !STILLS.test(this.now.c.tags[0]) ? 0 : 1; /* two pictures from different sides, or of limbs on the move, make a ghost and not a blend */ const a = this.shape(this.now), b = this.shape({ c: clip, f }); if (changed) this.fit = [clamp((a[0] * (was / this.flip) - b[0]) / 1.2, -.24, .24), clamp(a[1] / b[1], .8, 1.25)]; } else { const k = Math.exp(-dt / .11); this.fit = [this.fit[0] * k, 1 + (this.fit[1] - 1) * k]; }
    this.fade = Math.max(0, this.fade - dt / (.034 * this.rate)); /* two pictures long, in slow motion too */ const next = loops ? (f + 1) % n : Math.min(f + 1, n - 1), u = this.u, held = p.boxes[next];
    this.now = { c: clip, p, f, blend, flip: this.flip, fit: this.fit }; const A = tag === 'kick' || tag === 'pass' ? this.stand(st) : this.lock(clip, f, st, blend), B = held && u.uMix.value > 0 ? this.lock(clip, next, st, blend - 1) : A; u.uLockA.value.set(...A); u.uLockB.value.set(...B); this.shift = A; this.shades[0].material.uniforms.uDeep.value.set(st.fwd[0], 0, st.fwd[1]).multiplyScalar(clamp(A[1] / Math.max(.12, st.tilt), -.45, .45));
    this.set('A', p, clip, f); if (this.fade > 0 && this.old && (this.old.p.tex)) { this.set('B', this.old.p, this.old.c, this.old.f); u.uMix.value = this.fade * this.fade; u.uOver.value = 1; u.uSame.value = this.old.flip * this.flip; } else { this.set('B', p, clip, held ? next : f); u.uOver.value = 0; u.uMix.value = held && (tag === 'idle' || tag === 'ready' || tag === 'sad' && f > 30) ? blend : 0; } // only someone standing still may be a mix of two pictures: moving limbs would show twice, and her arms are on their way to her head until picture 30
    /* a dive was filmed across the picture: seen from the side of the goal a body stretched along the line looks shorter than that */ this.thin = tag === 'dive' ? 1 - (1 - clamp(Math.abs(Math.cos(rad(st.angle))) / Math.abs(Math.cos(rad(clip.view))), .6, 1)) * soft(-.4, -.1, st.at - LEAD[ANIM.DIVE]) : 1; u.uFit.value.set(this.fit[0], this.fit[1], 0, this.thin); let up = 0, side = 0; u.uTouch.value.set(0, 0, 0, 0); this.reach = 0;
    const t = this.touch(clip, f, st); if (t && STRIKE.has(st.anim)) { const k = tag === 'header' ? soft(-.16, -.02, t.off) * (1 - soft(.03, .16, t.off)) : soft(-.09, -.015, t.off) * (1 - soft(.015, .1, t.off)), at = clip.events?.contact ?? f, foot = tag === 'header' ? this.brow(clip, at) : [clip.swing?.[at]?.[0] ?? .35, clip.swing?.[at]?.[1] ?? .12]; if (k > 0 || tag !== 'header' && Math.abs(t.off) < .62) { const gx = t.x - foot[0] - (tag === 'header' ? .1 : .13), gy = t.y - foot[1] + (tag === 'header' ? -.02 : .03); if (tag === 'header') { up = clamp(gy + (clip.sink?.[at] ?? 0), -(clip.clear ?? .1), .42) * soft(-.4, 0, t.off) * (1 - soft(0, .34, t.off)); side = clamp(gx, -.3, .3) * k; } else {
        // Film shot from another side has the boot further out than she needs it: she runs up a little to one side, and only the last bit is the leg reaching.
        const then = gx - (st.base[0] * this.right.x + st.base[1] * this.right.z) * this.flip, aside = clamp(then - clamp(then, -.06, .06), -.6, .6), leg = clamp(gx - aside, -.24, .24); side = aside * soft(-.33, -.1, t.off) * (1 - soft(.14, .44, t.off)); u.uStand.value = clip.stand ?? 0; u.uTouch.value.set(foot[0], foot[1], leg * k, clamp(gy, -.52, .46) * k); } this.reach = k; } else if (tag === 'header') up = clamp(t.y - this.brow(clip, at)[1] - .02 + (clip.sink?.[at] ?? 0), -(clip.clear ?? .1), .42) * soft(-.4, 0, t.off) * (1 - soft(0, .34, t.off)); }
    if (st.trod && clip.gone) { o.x += st.trod[0]; o.z += st.trod[1]; }
    if (t && GRAB.has(st.anim) && clip.hand) { const h = clip.hand[clip.events.contact], air = tag === 'dive', k = soft(-.4, 0, t.off), in_ = clamp(t.deep, air ? -1.1 : -.4, air ? 1.1 : .4), slant = (st.fwd[0] * this.right.x + st.fwd[1] * this.right.z) * this.flip; side = clamp(t.x - in_ * slant - h[0] * this.thin, -.95, .95) * k; up = clamp(t.y - in_ * st.tilt - h[1], air ? -.8 : -.03, air ? .7 : .03) * soft(-.28, 0, t.off) * (1 - soft(.06, .42, t.off)); o.x += st.fwd[0] * in_ * k; o.z += st.fwd[1] * in_ * k; } // along the goal line is mostly towards the camera or away from it; she rises once she has pushed off, not while she still stands
    up -= clip.sink?.[f] ?? 0; if (tag === 'dive') up = Math.max(up, -Math.max(0, (clip.boxes[f][5] - clip.boxes[f][3] + 3) / clip.ppm)); /* down to the grass for a low ball, never into it */ this.card.position.y = up; this.shades[0].position.y = up; this.slid = side; u.uFlip.value = this.flip; o.x += this.right.x * side * this.flip; o.z += this.right.z * side * this.flip;
    const a = u.uOffA.value, b = u.uOffB.value, M = .12, bx = u.uOver.value > .5 && u.uSame.value < 0 ? [-b.x - b.z, -b.x] : [b.x, b.x + b.z], tx = u.uTouch.value; u.uQuad.value.set(Math.min(a.x, bx[0]) - M - Math.max(0, -tx.z), Math.min(a.y - a.w, b.y - b.w) - M, Math.max(a.x + a.z, bx[1]) + M + Math.max(0, tx.z), Math.max(a.y, b.y) * 1.06 + M);
    const s = this.shades[1].material.uniforms, wide = Math.min(.95, clip.boxes[f][2] / clip.ppm / 2), low = tag === 'dive' || tag === 'slide' || tag === 'fall'; s.uSpot.value.set(0, 0, low ? wide : .34, low ? .3 : .26); this.shades[0].material.uniforms.uTall.value = upright(clip, f); this.shades[0].material.uniforms.uFoot.value = (this.foot = planted(clip, f) ?? this.foot ?? 0) + A[0]; s.uDark.value = .5 * Math.max(.25, 1 - (up + Math.max(0, clip.up?.[f] ?? 0)) * 3);
  }
  /** Her middle and her height in a picture, for matching one clip to the next. */
  shape({ c, f, fit = [0, 1] }) { const b = c.boxes[f], top = b[5] / c.ppm * fit[1]; return [(b[4] + b[2] / 2) / c.ppm + fit[0] * top * .55, top]; }
  /** Where her forehead is. */
  brow(c, f) { return c.head?.[f] ?? [.05, c.boxes[f][5] / c.ppm - .12]; }
  /** Puts a ball she has caught in her gloves. When the film shows her holding one, the real one is put away. */
  hold(ball, at, cam) {
    const n = this.now; if (!n || !this.card.visible) return; if (n.c.tags[0] === 'catch') { ball.visible = false; return; }
    const h = n.c.hand?.[n.f]; if (!h) return; const o = this.root.position, x = h[0] * (this.thin ?? 1) * this.flip, dx = cam.position.x - o.x, dz = cam.position.z - o.z, l = Math.hypot(dx, dz) || 1; ball.position.lerp(new T.Vector3(o.x + this.right.x * x + dx / l * .12, Math.max(.12, h[1] + this.card.position.y), o.z + this.right.z * x + dz / l * .12), clamp((at - LEAD[ANIM.DIVE]) / .12, 0, 1));
  }
  /** Fades her out of the way when she comes between the camera and the player it is filming. */
  seen(v) { this.u.uSeen.value = v; this.shades[1].material.uniforms.uDark.value *= v; if (v < .02) this.card.visible = false; }
  set(k, p, c, f) { const b = p.boxes[f] ?? p.boxes.find(Boolean), [W, H] = p.size, q = p.ppm; this.u['u' + k].value = p.tex; this.u['u' + k + 'k'].value = p.hue ?? blank; this.u['uBox' + k].value.set(b[0] / W, b[1] / H, b[2] / W, b[3] / H); this.u['uOff' + k].value.set(b[4] / q, b[5] / q, b[2] / q, b[3] / q); }
  dispose() { this.card.material.dispose(); this.shades.forEach((s) => s.material.dispose()); this.root.removeFromParent(); }
}
/** Puts the film of a plan in line to be downloaded: `wait` is how long until its moment begins, and `still` says whether it is yet to be shown. */
export const soon = (wanted, wait, still) => { const met = new Set(); for (const w of [...wanted].sort((a, b) => a.on - b.on)) { const large = w.q > w.c.ppm, first = !large && !met.has(w.a); if (first) met.add(w.a); fetchAhead(w.c, large, wait + w.on - (first ? 15 : 0), still); } }; // something of everyone before more of anyone
