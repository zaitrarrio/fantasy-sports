// Modelled players: scanned-looking meshes on a 41-joint skeleton, moved by motion capture and, where no capture exists, by the sculpted player's poses.
// Plain JavaScript graphics code, kept out of the typechecker.
import * as T from 'three';
import { ANIM, LEAD, Poser, REST, curls, numberTexture } from './body.js';
import { duty } from './steps.ts';

const BASE = './rigs/', V = (a) => new T.Vector3().fromArray(a), Q = (a) => new T.Quaternion().fromArray(a), TURN = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), -Math.PI / 2);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), ss = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** Which mesh each athlete wears. Those not listed have a model of their own. */
const BODY = { 'kira-vance': 'tara-corvo', weiss: 'kovac', ndiaye: 'okafor', solace: 'linden', holloway: 'kovac', kowalska: 'talvi', andrade: 'ibarra', ashford: 'kovac', bara: 'anker', strom: 'talvi', vasquez: 'harrow', fenn: 'tara-corvo', adeleke: 'linden', falk: 'brenner', kestrel: 'tara-corvo' };
const CURLS = { adeleke: [1.1, 1.1, 1.1] };

async function unpack(name) {
  const r = await fetch(BASE + name); if (!r.ok) throw new Error(`${name}: ${r.status}`); const raw = await r.arrayBuffer(), h = new Uint8Array(raw, 0, 2);
  // Some hosts already undo the gzip on the way.
  const buf = h[0] === 31 && h[1] === 139 ? await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : raw, n = new DataView(buf).getUint32(0, true);
  return { head: JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), bytes: new Uint8Array(buf, 4 + n) };
}
/** Undo the split-and-delta packing written by tools/characters. */
function reader(bytes) {
  let o = 0; const words = (n) => { const a = new Uint16Array(n); for (let i = 0; i < n; i++) a[i] = bytes[o + i] | bytes[o + n + i] << 8; o += n * 2; return a; }, octets = (n) => { const a = bytes.subarray(o, o + n); o += n; return a; };
  const weave = (a, c, out) => { const n = a.length / c; for (let k = 0; k < c; k++) { let p = 0; for (let i = 0; i < n; i++) out[i * c + k] = p = p + a[k * n + i] & (out.BYTES_PER_ELEMENT === 2 ? 65535 : 255); } return out; };
  const index = (n) => { const a = words(n); let p = 0; for (let i = 0; i < n; i++) { p = p + (a[i] >> 1 ^ -(a[i] & 1)) & 65535; a[i] = p; } return a; };
  return { words, octets, weave, index };
}
const cache = new Map(), once = (k, f) => { if (!cache.has(k)) { const p = f(); p.catch(() => cache.delete(k)); cache.set(k, p); } return cache.get(k); };
const loadBody = (n) => once(n + '.bin', async () => {
  const { head, bytes } = await unpack(n + '.bin'), r = reader(bytes), v = head.v, q = r.weave(r.words(v * 3), 3, new Uint16Array(v * 3)), nor = new Int8Array(r.weave(r.octets(v * 3), 3, new Uint8Array(v * 3)).buffer), uv = r.weave(r.words(v * 2), 2, new Uint16Array(v * 2)), si = r.weave(r.octets(v * 4), 4, new Uint8Array(v * 4)), sw = r.weave(r.octets(v * 4), 4, new Uint8Array(v * 4));
  const pos = new Float32Array(v * 3); for (let i = 0; i < pos.length; i++) pos[i] = q[i] / 65535 * 1.2 - (i % 3 === 1 ? .1 : .6);
  const at = { position: new T.BufferAttribute(pos, 3), normal: new T.BufferAttribute(nor, 3, true), uv: new T.BufferAttribute(uv, 2, true), skinIndex: new T.BufferAttribute(si, 4), skinWeight: new T.BufferAttribute(sw, 4, true) }, geo = (n) => { const g = new T.BufferGeometry(); for (const k in at) g.setAttribute(k, at[k]); g.setIndex(new T.BufferAttribute(r.index(n), 1)); return g; };
  return { joints: head.joints, hi: geo(head.hi), lo: geo(head.lo) };
});
const loadClips = () => once('clips', async () => {
  const { head, bytes } = await unpack('clips.bin'), r = reader(bytes), out = { joints: head.joints }, c = head.joints.length * 4;
  for (const k of head.clips) { const a = new Int16Array(r.weave(r.words(k.n * c), c, new Uint16Array(k.n * c)).buffer), f = new Float32Array(a.length); for (let i = 0; i < a.length; i++) f[i] = a[i] / 32767; out[k.name] = { f, n: k.n, a: k.a, len: k.b - k.a, mark: k.mark ?? 0, lift: k.lift }; } return out;
});
/** On phones the relief and mask load at half size: a full match would otherwise need about 180 MB of graphics memory. */
const loadMap = (file, colour, lite) => once(file, async () => {
  let t = await new T.TextureLoader().loadAsync(BASE + file); if (lite && !colour && t.image.width > 512) { const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(t.image, 0, 0, 512, 512); t = new T.CanvasTexture(c); }
  t.flipY = false; t.anisotropy = 8; if (colour) t.colorSpace = T.SRGBColorSpace; return t; });
const bodyOf = (id, fb) => (fb ? 'rose' : BODY[id] ?? id), skinOf = (id, fb) => (fb ? 'rose' : id);
const drop = (x) => { if (x.isTexture) x.dispose(); else if (x.hi) { x.hi.dispose(); x.lo.dispose(); } };
/** Everything one match needs. */
export async function loadCast(ids, fb, lite, progress) {
  const names = [...new Set(ids.filter(Boolean))], jobs = [loadClips()]; if (fb) names.splice(0, names.length, 'rose');
  for (const id of names) { const b = bodyOf(id, fb); jobs.push(loadBody(b), loadMap(b + '-n.webp', false, lite), loadMap(b + '-m.webp', false, lite), loadMap(skinOf(id, fb) + '.webp', true)); }
  let n = 0; for (const j of jobs) j.then(() => progress(++n / jobs.length), () => {}); await Promise.all(jobs); const ready = {}, keep = new Set(['clips', ...names.flatMap((id) => [bodyOf(id, fb) + '.bin', bodyOf(id, fb) + '-n.webp', bodyOf(id, fb) + '-m.webp', skinOf(id, fb) + '.webp'])]); for (const [k, p] of cache) { ready[k] = await p; if (!keep.has(k)) { drop(ready[k]); cache.delete(k); } } return ready;
}
export const clearCast = () => { for (const p of cache.values()) p.then(drop, () => {}); cache.clear(); };

// ---------- kit shader: the mask says shirt, shorts and socks, or bare arm; the pattern is drawn on the body itself ----------
const PAINT = `
varying vec3 vB; varying float vF; uniform sampler2D uMask,uNum; uniform vec3 uShirt,uShirt2,uShorts,uSocks,uNumC,uHelmet,uStripe,uTint,uBoot; uniform float uPat,uGK,uFB; float kitRough=.5; float cloth=0.; float skin=0.;
float h31(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float ns(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float band(float a,float b,float v){float w=max(fwidth(v),.0006);return smoothstep(a-w,a+w,v)*(1.-smoothstep(b-w,b+w,v));}
vec3 shirt(vec3 p){
  float ax=abs(p.x); vec3 c=uShirt,d=uShirt2; if(uGK<.5){
    if(uPat<.5){ float q=p.y-.655-(p.x*-.75+.06), e=0.; float wing=band(-.03,.022+.006*sin(p.x*150.)*step(p.x,-.02),q)*step(0.,vF); c=mix(c,d,max(wing,band(.082,.2,ax)*step(p.y,.70)*(uFB))); }
    else if(uPat<1.5) c=mix(c,d,band(.0,.5,fract(p.y*17.+.1))*step(p.y,.755)*step(ax,.115));
    else if(uPat<2.5) c=mix(c,d,.55*smoothstep(.86,.95,abs(fract(p.x*46.+.5)*2.-1.))*(1.-smoothstep(.1,.45,fwidth(p.x*46.))));
    else if(uPat<3.5) c=mix(c,d,band(-.032,.032,p.x+(p.y-.655)*.72)*step(0.,vF));
    else if(uPat<4.5) c=mix(c,d,band(-1.,.017,ax));
    else if(uPat<5.5) c=mix(c,d,uFB>.5?band(.765,.80,p.y):step(.79,p.y));
    else c=mix(d,c,smoothstep(.535,.66,p.y+.02*sin(p.x*70.))); }
  float back=step(vF,0.); vec2 u=vec2(.5-p.x/.165,(p.y-(uFB>.5?.585:.575))/.215);
  if(back>.5&&u.x>0.&&u.x<1.&&u.y>0.&&u.y<1.) c=mix(c,uNumC,texture2D(uNum,u).r);
  u=vec2(.5+p.x/(uFB>.5?.165:.135),(p.y-(uFB>.5?.585:.59))/(uFB>.5?.21:.17)); if(back<.5&&u.x>0.&&u.x<1.&&u.y>.1&&u.y<.76) c=mix(c,uNumC,texture2D(uNum,u).r*(.86+.14*ns(p*240.)));
  return c; }
vec3 paint(vec3 base){
  vec3 m=texture2D(uMask,vMapUv).rgb,p=vB,c=base; float k=smoothstep(.35,.65,m.r),l=smoothstep(.35,.65,m.g),t=(m.b-.235)/.765;
  if(uFB>.5&&m.b>.12)c*=uTint;
  if(uGK>.5&&m.b>.2){ float g=smoothstep(.84,.86,t),s=1.-g; c=mix(uShirt,vec3(.86),g); cloth=1.; kitRough=.8; }
  if(uFB<.5&&p.y<.075&&l<.5&&k<.5&&m.b<.1){ float d=dot(base,vec3(.33)); float lace=step(.5,fract(p.z*95.))*step(abs(abs(p.x)-.052),.011)*step(.032,p.y)*step(.0,p.z); c=uBoot*(.5+min(d*3.,.45))*(.85+.3*ns(p*140.)); c=mix(c,vec3(.55),lace*.5); c=mix(c,vec3(.06),smoothstep(.011,.008,p.y)); kitRough=.42; }
  if(k>0.){ c=mix(c,shirt(p),k); if(k>.5){cloth=1.; kitRough=.74;} }
  if(l>0.){ vec3 w; if(uFB>.5){ if(p.y>.8){ w=mix(uHelmet,uStripe,band(-1.,.0115,abs(p.x))); kitRough=.24; } else { w=mix(uShorts,uSocks,step(p.y,.262)); w=mix(w,uShirt2,band(-.012,.012,p.z+.012)*step(.27,p.y)*step(.05,abs(p.x))); cloth=1.; kitRough=.6; } }
    else { cloth=1.; kitRough=.78; w=p.y>.34?mix(uShorts,uShirt2,band(.37,.388,p.y)*.0):mix(uSocks,uShirt2,band(.262,.272,p.y)); } c=mix(c,w,l); }
  if(cloth>.5) c*=.93+.14*ns(p*vec3(420.,420.,420.)); else if(kitRough>.45&&p.y>.09){ float lum=dot(c,vec3(.3,.6,.1)); skin=smoothstep(.02,.04,lum)*step(c.b,c.r); if(uFB>.5&&m.b<.12)skin=0.; float pore=ns(p*900.); kitRough=mix(.62,.40+.16*pore+.1*ns(p*60.),skin); c*=1.-.05*skin*(pore-.5); }
  return c; }`;
function material(map, normal, u) {
  const m = new T.MeshStandardMaterial({ map, normalMap: normal, normalScale: new T.Vector2(1, 1), roughness: .6, metalness: 0, side: T.DoubleSide });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vB; varying float vF;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvB=position; vF=normal.z;');
    s.fragmentShader = s.fragmentShader.replace('#include <map_pars_fragment>', '#include <map_pars_fragment>\n' + PAINT).replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb=paint(diffuseColor.rgb);').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=kitRough;')
      .replace('#include <opaque_fragment>', `float rim=pow(1.-saturate(dot(normal,normalize(vViewPosition))),3.); outgoingLight+=diffuseColor.rgb*rim*vec3(1.,.95,.92)*(cloth>.5?.5:.22);
#if NUM_DIR_LIGHTS > 0
if(skin>.5){ float nl=dot(normal,directionalLights[0].direction); outgoingLight+=diffuseColor.rgb*directionalLights[0].color*vec3(.13,.036,.018)*smoothstep(-.45,.05,nl)*(1.-smoothstep(.05,.55,nl)); }
#endif
\n#include <opaque_fragment>`);
  }; m.customProgramCacheKey = () => 'rig'; return m;
}

// ---------- actor ----------
const PAIR = { Hip: 0, Pelvis: 0, Waist: 1, Spine01: 1, Spine02: 2, NeckTwist01: 3, NeckTwist02: 3, Head: 4, L_Clavicle: 2, R_Clavicle: 2, L_Upperarm: 5, L_Forearm: 6, L_Hand: 7, R_Upperarm: 8, R_Forearm: 9, R_Hand: 10, L_Thigh: 11, L_Calf: 12, L_Foot: 13, L_ToeBase: 13, R_Thigh: 14, R_Calf: 15, R_Foot: 16, R_ToeBase: 16 };
const LIMB = { Upperarm: 'Forearm', Forearm: 'Hand', Hand: null, Thigh: 'Calf', Calf: 'Foot' }, SRC = { L_Upperarm: [5, 6], L_Forearm: [6, 7], L_Hand: [6, 7], R_Upperarm: [8, 9], R_Forearm: [9, 10], R_Hand: [9, 10], L_Thigh: [11, 12], L_Calf: [12, 13], R_Thigh: [14, 15], R_Calf: [15, 16] };
/** Clearance from joint to skin, for standing, sliding and falling on the turf. In body heights. */
const FLOOR = { L_Foot: .036, R_Foot: .036, L_ToeBase: .022, R_ToeBase: .022, L_Calf: .035, R_Calf: .035, Pelvis: .075, Spine02: .07, Head: .05, L_Hand: .02, R_Hand: .02, L_Forearm: .025, R_Forearm: .025, L_Upperarm: .04, R_Upperarm: .04 };
/** Seconds into the carry loop at which the left foot lands. */
const CARRY = .36;
/** Moves captured from video. Each clip knows the second at which its moment comes (`mark`), so the strike in the clip is the strike in the play. `leg`, `torso`, `arm`: how much of the body it moves; `free`: feet leave their footprints. */
const FULL = { leg: 1, torso: 1, arm: 1 }, FREE = { ...FULL, free: true };
const MOVES = {
  [ANIM.KICK]: (a, st) => [st.aa < .75 ? 'pass' : a.var % 2 ? 'shot2' : 'shot', { ...FULL, plant: true }], [ANIM.HEAD]: () => ['header', FREE], [ANIM.PASS]: () => ['throw', FULL], [ANIM.CATCH]: () => ['grab', { leg: 0, torso: .45, arm: 1 }], [ANIM.SAVE]: () => ['gather', { leg: .3, torso: 1, arm: 1 }],
  [ANIM.DIVE]: (a, st) => [st.aa * Math.cos(st.face) > 0 ? 'diveL' : 'diveR', FREE], [ANIM.SLIDE]: () => ['slide', FREE], [ANIM.TACKLE]: () => ['tackle', FREE], [ANIM.FALL]: () => ['fall', FREE], [ANIM.KNEES]: () => ['knees', FREE], [ANIM.SPIKE]: () => ['spike', FREE], [ANIM.BLOCK]: (a) => ['block', { leg: .5, torso: 1, arm: 1, loop: a.i * .37 }],
};
const legJ = (n) => /Thigh|Calf|Foot|Toe|Hip|Pelvis|Root/.test(n), armJ = (n) => /arm|Hand|Clav/i.test(n);
const q0 = new T.Quaternion(), q1 = new T.Quaternion(), q2 = new T.Quaternion(), v0 = new T.Vector3(), v1 = new T.Vector3(), v2 = new T.Vector3(), v3 = new T.Vector3(), v4 = new T.Vector3(), v5 = new T.Vector3(), M = new T.Matrix4(), E = new T.Euler(), TAU = Math.PI * 2;
const wrap = (a) => a - TAU * Math.round(a / TAU), rdAt = (v, f) => { const i = clamp(Math.floor(f), 0, v.length - 2); return v[i] + (v[i + 1] - v[i]) * (f - i); };

export class RigActor extends Poser {
  constructor(scene, i, fb = false) {
    super(i, fb); this.rigged = true; this.wrap = new T.Group(); this.wrap.quaternion.copy(TURN); this.root.add(this.wrap); this.lod = []; scene.add(this.root); this.t = i * 1.37; this.w = { leg: 0, arm: 0, torso: 0 }; this.mode = ''; this.fade = 1; this.extra = [];
    this.u = { uMask: { value: null }, uNum: { value: null }, uPat: { value: 0 }, uGK: { value: 0 }, uFB: { value: fb ? 1 : 0 } }; for (const k of ['uShirt', 'uShirt2', 'uShorts', 'uSocks', 'uNumC', 'uHelmet', 'uStripe', 'uTint', 'uBoot']) this.u[k] = { value: new T.Color() };
  }
  /** p: { id, num, name, gk, seed, look, big }, kit as for the sculpted player, set: what loadCast returned. */
  dress(p, kit, set) {
    const u = this.u, C = (k, v) => u[k].value.set(v), gk = p.gk, h = p.seed, body = bodyOf(p.id, this.fb), skin = skinOf(p.id, this.fb), B = set[body + '.bin']; this.gk = gk; this.var = h; this.clips = set.clips;
    C('uShirt', gk ? kit.gk : kit.shirt); C('uShirt2', gk ? '#111111' : kit.shirt2); C('uShorts', gk ? '#141414' : kit.shorts); C('uSocks', gk ? kit.gk : kit.socks); C('uNumC', gk ? '#ffffff' : kit.num); C('uHelmet', kit.helmet); C('uStripe', kit.stripe); C('uBoot', ['#e9e6df', '#17171a', '#8f2420', '#b9b53a', '#24407f', '#a8492a', '#101012'][h % 7]);
    if (this.fb) { const a = new T.Color(p.look.skin), b = new T.Color('#d9ab8c'); u.uTint.value.setRGB(a.r / b.r, a.g / b.g, a.b / b.b); }
    u.uPat.value = kit.pattern; u.uGK.value = gk ? 1 : 0; u.uNum.value?.dispose(); u.uNum.value = numberTexture(p.num, p.name); u.uMask.value = set[body + '-m.webp'];
    for (const m of [...this.lod, ...this.extra]) { m.parent?.remove(m); } this.lod[0]?.material.dispose(); this.lod[0]?.skeleton.dispose(); this.hips && this.wrap.remove(this.hips); this.extra = [];
    this.skeleton(B); const mat = material(set[skin + '.webp'], set[body + '-n.webp'], u); if (set.env) { mat.envMap = set.env; mat.envMapIntensity = .55; }
    this.lod = [B.lo, B.hi].map((g) => { const m = new T.SkinnedMesh(g, mat); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; this.root.add(m); m.bind(this.skel, new T.Matrix4()); return m; }); this.lod[1].visible = false;
    if (CURLS[p.id]) { const m = new T.Mesh(curls(), new T.MeshStandardMaterial({ color: p.look.hair, roughness: .85 })), b = this.by.Head, s = CURLS[p.id], at = v0.set(0, .918, -.066); m.castShadow = true; const inv = this.skel.boneInverses[this.jn.indexOf('Head')], k = 1 / 1.72; m.matrixAutoUpdate = false; m.matrix.copy(inv).multiply(new T.Matrix4().compose(at.clone(), new T.Quaternion(), new T.Vector3(s[0] * k, s[1] * k, s[2] * k))).multiply(new T.Matrix4().makeTranslation(0, -.142, .012)); b.add(m); this.extra.push(m); }
    const tall = (this.fb ? 1.84 : gk ? 1.78 : 1.71) + (h % 11) * .009, wide = p.big ? 1.13 : .985 + (h % 5) * .01; this.k = tall; this.root.scale.set(tall * wide, tall, tall * wide); this.fade = 1; this.mode = ''; this.fresh = true;
  }
  skeleton(B) {
    const J = B.joints; this.jn = J.map((j) => j.name); this.by = {}; const bones = J.map((j) => { const b = new T.Bone(); b.name = j.name; b.position.fromArray(j.t); b.quaternion.fromArray(j.q).normalize(); this.by[j.name] = b; return b; }); J.forEach((j, i) => { if (j.parent >= 0) bones[j.parent].add(bones[i]); });
    this.hips = bones[0]; this.wrap.add(this.hips); const keep = this.root.matrix.clone(), s = this.root.scale.clone(), r = this.root.rotation.y, p = this.root.position.clone(); this.root.scale.set(1, 1, 1); this.root.rotation.y = 0; this.root.position.set(0, 0, 0); this.root.updateMatrixWorld(true); this.skel = new T.Skeleton(bones); // binds in canonical space, facing +z
    const pos = {}, rot = {}; for (const j of J) { pos[j.name] = this.by[j.name].getWorldPosition(new T.Vector3()); rot[j.name] = this.by[j.name].getWorldQuaternion(new T.Quaternion()); }
    this.j = J.map((j, i) => {
      const o = { b: bones[i], p: j.parent, rest: Q(j.q).normalize(), src: PAIR[j.name] ?? -1, off: new T.Quaternion(), wq: new T.Quaternion(), wp: new T.Vector3(), t: V(j.t), last: Q(j.q), arm: armJ(j.name), leg: legJ(j.name), floor: FLOOR[j.name] ?? -1, look: j.name === 'Head' ? .55 : j.name === 'NeckTwist01' ? .35 : 0, clip: this.clips.joints.indexOf(j.name) };
      if (o.src >= 0) { o.off.copy(rot[j.name]); const s = SRC[j.name]; if (s) { const side = j.name.slice(0, 2), part = j.name.slice(2), a = part === 'Hand' ? pos[side + 'Forearm'] : pos[j.name], b = part === 'Hand' ? pos[side + 'Hand'] : pos[side + LIMB[part]], A = REST[s[0]], C = REST[s[1]]; o.off.premultiply(q0.setFromUnitVectors(b.clone().sub(a).normalize(), new T.Vector3(C[1] - A[1], C[2] - A[2], C[3] - A[3]).normalize())); } }
      return o;
    });
    const lay = (d, f) => { const z = d.clone().normalize(), x = f.clone().cross(z).normalize(); return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x, x.clone().cross(z).negate(), z)); };
    this.legs = ['L_', 'R_'].map((s) => {
      const j = (n) => this.j[this.jn.indexOf(s + n)], a = pos[s + 'Thigh'], b = pos[s + 'Calf'], c = pos[s + 'Foot'], t = pos[s + 'ToeBase'], fwd = new T.Vector3(0, 0, 1), d1 = b.clone().sub(a), d2 = c.clone().sub(b), splay = Math.atan2(t.x - c.x, t.z - c.z), un = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), -splay);
      return { thigh: j('Thigh'), calf: j('Calf'), foot: j('Foot'), toe: j('ToeBase'), twist: ['ThighTwist01', 'ThighTwist02', 'CalfTwist01', 'CalfTwist02'].map(j), l1: d1.length(), l2: d2.length(), q1: lay(d1, fwd).invert().multiply(rot[s + 'Thigh']), q2: lay(d2, fwd).invert().multiply(rot[s + 'Calf']), qf: un.clone().multiply(rot[s + 'Foot']), qt: un.clone().multiply(rot[s + 'ToeBase']), heel: c.clone().sub(t).applyQuaternion(un), ball: t.y };
    });
    this.hipY = pos.Hip.y; this.root.scale.copy(s); this.root.rotation.y = r; this.root.position.copy(p); this.root.matrix.copy(keep);
  }
  sample(name, t, loop, out, i) { const c = this.clips[name], n = c.n - 1; let x = clamp(t / c.len, -1e6, 1e6); x = loop ? x - Math.floor(x) : clamp(x, 0, 1); x *= n; const a = Math.min(Math.floor(x), n - 1), u = x - a, k = this.clips.joints.length * 4, f = c.f, p = a * k + i * 4, q = p + k; let s = 1; if (f[p] * f[q] + f[p + 1] * f[q + 1] + f[p + 2] * f[q + 2] + f[p + 3] * f[q + 3] < 0) s = -1; return out.set(f[p] + (f[q] * s - f[p]) * u, f[p + 1] + (f[q + 1] * s - f[p + 1]) * u, f[p + 2] + (f[q + 2] * s - f[p + 2]) * u, f[p + 3] + (f[q + 3] * s - f[p + 3]) * u).normalize(); }
  /** The captured move for this action, and where in it we are. */
  capture(st) { const m = MOVES[st.anim]; if (!m) return null; const [name, how] = m(this, st), c = this.clips[name]; return c ? { ...how, name, t: how.loop !== undefined ? st.at + how.loop : c.mark + st.at - LEAD[st.anim] } : null; }
  pose(st, dt, look) {
    super.pose(st, dt, look); if (!this.j) return; const { speed: sp, anim, at, aa, plan } = st, cut = !(dt > 0), a = clamp(sp / 7.2, 0, 1); this.t += dt;
    const f0 = plan ? clamp(Math.floor(st.f), 0, plan.phase.length - 2) : 0, fu = plan ? clamp(st.f - f0, 0, 1) : 0, rd = (v) => v[f0] + (v[f0 + 1] - v[f0]) * fu, cycle = plan ? rd(plan.phase) / TAU : st.phase / TAU - .25;
    // How much of the motion capture shows in legs, trunk and arms; the rest comes from the pose underneath.
    let leg = 1, torso = 1, arm = 1, kick = 0, joy = 0; const jump = anim === ANIM.JOY && sp < 2 && !(this.var % 3), cp = this.capture(st), free = jump || !!cp?.free || [ANIM.SLIDE, ANIM.DIVE, ANIM.FALL, ANIM.HEAD, ANIM.TACKLE, ANIM.KNEES, ANIM.SPIKE].includes(anim);
    if (anim === ANIM.KICK && !cp) { kick = ss(0, .1, at) * (1 - ss(.44, .62, at)); leg = 1 - .75 * kick; torso = 1 - .3 * kick; arm = 1 - .4 * kick; }
    else if (free || anim === ANIM.STANCE || anim === ANIM.THROW) leg = torso = arm = 0;
    else if (anim === ANIM.GUARD) { leg = a * a; torso = .4 * a; arm = 0; } else if (anim === ANIM.BLOCK) { leg = .35; torso = arm = 0; }
    else if (anim === ANIM.HOLD || anim === ANIM.PASS || anim === ANIM.CARD || anim === ANIM.CATCH) { torso = .35; arm = 0; if (anim === ANIM.PASS) leg = .4; }
    else if (anim === ANIM.SAD) { torso = .3; arm = 0; } else if (anim === ANIM.JOY) { if (sp < 2) joy = 1; else arm = 0; }
    const w = this.w, to = (k, v, r) => { w[k] = cut ? v : (w[k] ?? v) + (v - (w[k] ?? v)) * (1 - Math.exp(-r * dt)); }; to('leg', leg, 16); to('torso', torso, 16); to('arm', arm, 16); to('kick', kick, 30); to('joy', joy, 7); to('step', plan && !free ? 1 : 0, free ? 22 : 11); to('tuck', st.tuck ? 1 : 0, 9); to('swing', anim === ANIM.KICK && at < .68 ? 1 : 0, at < .4 ? 24 : 12);
    if (cp) { if (this.cp && this.cp.name !== cp.name && !cut) w.cap *= .35; this.cp = cp; } else if (this.cp) this.cp.t += dt; to('cap', cp ? 1 : 0, cp ? 16 : 7); const C = w.cap > .002 && this.cp ? this.cp : null;
    const move = ss(.15, .9, sp), run = ss(1.9, 3.6, sp), tr = .44 + .6333 * cycle, tw = 2.03 + 1.16665 * cycle;
    this.root.updateMatrixWorld(true); const inv = q2.copy(this.root.getWorldQuaternion(q2)).invert().clone(), yaw = this.root.rotation.y, sy = Math.sin(yaw), cy = Math.cos(yaw), lean = this.lean ||= new T.Quaternion(), S = this.root.scale;
    // Lean into turns and away from stops: gravity and the turf have to balance whatever the player is accelerating with.
    let gx = 0, gz = 0; if (plan && w.step > .01) { const ax = rd(plan.ax), az = rd(plan.az), lx = ax * cy - az * sy, lz = ax * sy + az * cy, m = Math.hypot(lx, lz), k = m > .3 ? Math.atan(Math.min(m, 9) / 9.8) * .62 / m : 0; const own = w.step * (1 - .85 * w.cap); gx = lx * k * own; gz = lz * k * own * (lz > 0 ? .6 : 1); }
    const tilt = Math.hypot(gx, gz); lean.setFromAxisAngle(tilt > 1e-4 ? v0.set(gz / tilt, 0, -gx / tilt) : v0.set(1, 0, 0), tilt); const base = this.baseQ ||= new T.Quaternion(); base.copy(lean).multiply(TURN); this.wrap.quaternion.copy(base);
    const B = this.bones.map((b, i) => b.getWorldQuaternion((this.bq ||= this.bones.map(() => new T.Quaternion()))[i]).premultiply(inv).premultiply(lean)); let low = 1e9;
    for (const o of this.j) {
      const P = o.p < 0 ? null : this.j[o.p], pq = P ? P.wq : base;
      if (o.src >= 0) q0.copy(pq).invert().multiply(q1.copy(B[o.src]).multiply(o.off)); else q0.copy(o.rest); // from the pose
      let k = o.arm ? w.arm : o.leg ? w.leg : w.torso; if (o.arm && o.b.name[0] === 'R') k *= 1 - w.tuck;
      if (o.clip >= 0 && (k > .002 || w.joy > .002 || w.kick > .002)) {
        const c = q1; if (move < 1) { this.sample('idle', this.t, true, c, o.clip); if (move > 0) c.slerp(this.gait(o.clip, tw, tr, run), move); } else c.copy(this.gait(o.clip, tw, tr, run));
        if (w.kick > .002) c.slerp(this.sample('strike', .15 + at, false, q2, o.clip), w.kick); if (w.joy > .002) c.slerp(this.sample('cheer', this.t + this.var, true, q2, o.clip), w.joy); q0.slerp(c, k);
      }
      if (C && o.clip >= 0) { const m = w.cap * (o.arm ? C.arm : o.leg ? C.leg : C.torso); if (m > .002) q0.slerp(this.sample(C.name, C.t, C.loop !== undefined, q1, o.clip), m); }
      if (o.arm && w.tuck > .002 && this.clips.carry) q0.slerp(this.sample('carry', CARRY + this.clips.carry.len * cycle, true, q1, o.clip), w.tuck * move * (o.b.name[0] === 'R' ? .6 : .85)); // the free arm pumps, the ball arm stays home
      o.b.quaternion.copy(q0); o.wq.copy(pq).multiply(q0);
      if (o.look && anim < 1 && this.cur[22]) { o.wq.premultiply(q1.setFromAxisAngle(v0.set(0, 1, 0), this.cur[22] * o.look * w.torso)); o.b.quaternion.copy(q2.copy(pq).invert().multiply(o.wq)); }
      if (P) o.wp.copy(o.t).applyQuaternion(pq).add(P.wp); else o.wp.copy(o.t).applyQuaternion(base); if (o.floor > 0) low = Math.min(low, o.wp.y - o.floor);
    }
    // Off the feet: keep the lowest point on the turf, except while the player is in the air.
    const air = cp?.free ? this.rise(cp) * S.y : anim === ANIM.HEAD ? Math.sin(clamp(at / .5, 0, 1) * Math.PI) * .42 : jump ? Math.abs(Math.sin((performance.now() / 1000 + this.i) * 4.6)) * .3 : anim === ANIM.DIVE ? Math.sin(clamp(at / .62, 0, 1) * Math.PI) * (.32 + .3 * Math.max(0, Math.abs(aa) - .4)) : plan ? 0 : run * a * .05 * Math.abs(Math.cos(st.phase)), off = this.wrap.position.set(0, -low + air / S.y, 0);
    this.gap = null; if (!plan || w.step < .01) return;
    // On the feet: hips ride the gait, legs reach for the planned footprints.
    const hip = this.j[this.jn.indexOf('Hip')].wp, H = S.y, bob = Math.cos(2 * TAU * (cycle - duty(sp) / 2)), effort = Math.min(Math.hypot(rd(plan.ax), rd(plan.az)), 9) / 9;
    const ride = this.hipY - (.012 + .035 * ss(1.5, 5, sp) + .045 * effort * move + (1 - w.leg) * Math.max(0, -this.cur[0]) * .9) / H + bob * (.014 * move * (1 - run) - .03 * run) / H, lift = hip.y + off.y;
    off.x += (-hip.x + gx * .5 * this.hipY) * w.step; off.z += (-hip.z + gz * .5 * this.hipY + .004) * w.step; off.y += (ride - lift) * w.step;
    const goals = this.legs.map((L, i) => this.reach(L, i, plan, st.f, sp, run, yaw, off, i === 1 ? w.step * (1 - w.swing) : w.step)); let drop = 0;
    for (const g of goals) if (g && g.held) { const h = Math.hypot(g.ax - g.hx, g.az - g.hz), l = (g.L.l1 + g.L.l2) * .993, room = Math.sqrt(Math.max(.02, l * l - h * h)); drop = Math.max(drop, (g.hy - g.ay - room) * g.w); }
    off.y -= Math.min(drop, .085); this.gap = goals.map((g) => (g ? this.bend(g, off) : null));
  }
  /** How far the clip has the body off the ground, in body heights. */
  rise(c) { const k = this.clips[c.name], l = k.lift; return l ? rdAt(l, clamp(c.t / k.len, 0, 1) * (l.length - 1)) : 0; }
  /** Puts the ball where the hands are while throwing, catching and holding. Returns whether it did. */
  grip(ball, st) {
    const { anim, at, has } = st, one = anim === ANIM.PASS || anim === ANIM.SPIKE, two = anim === ANIM.CATCH || anim === ANIM.SAVE || anim === ANIM.DIVE; if (!this.cp || !(one || two) || this.w.cap < .1) return false; const late = at - LEAD[anim];
    const k = one ? (has ? anim === ANIM.SPIKE ? 1 : ss(0, .18, at) : 0) : has ? 1 : anim === ANIM.CATCH ? ss(-.1, 0, late) * (late < 0 ? 1 : 0) : 0; if (k <= 0) return false;
    const r = this.by.R_Hand.getWorldPosition(v1), f = this.by.R_Forearm.getWorldPosition(v2), d = v3.copy(r).sub(f).normalize(); r.addScaledVector(d, .1); if (two) r.lerp(this.by.L_Hand.getWorldPosition(v4).addScaledVector(d, .1), .5);
    ball.position.lerp(r, k); if (this.fb) ball.quaternion.slerp(q0.setFromUnitVectors(v4.set(0, 1, 0), v5.set(Math.cos(st.face), .25, Math.sin(st.face)).normalize()), k); return true;
  }
  /** Puts a carried ball in the crook of the right arm. */
  cradle(ball) {
    const a = this.by.R_Forearm.getWorldPosition(v1), b = this.by.R_Hand.getWorldPosition(v2), c = this.by.Spine02.getWorldPosition(v3), d = b.clone().sub(a).normalize(), at = a.lerp(b, .72), into = c.sub(at); into.addScaledVector(d, -into.dot(d)).normalize(); at.addScaledVector(into, .085);
    const k = this.w.tuck ?? 0; ball.position.lerp(at, k); ball.quaternion.slerp(q0.setFromUnitVectors(v4.set(0, 1, 0), d), k);
  }
  /** Where one foot should be now: on its footprint, or travelling to the next. */
  reach(L, i, plan, f, sp, run, yaw, off, w) {
    const list = plan.feet[i]; let k = -1; while (k + 1 < list.length && list[k + 1].on <= f) k++; const c = list[k], n = list[k + 1], held = !!c && f <= c.off + 1e-6, S = this.root.scale; if (!held && (!c || !n || n.on - c.off > 75) || w < .01) return null;
    const px = this.root.position.x, pz = this.root.position.z, sy = Math.sin(yaw), cy = Math.cos(yaw), hip = L.thigh.wp, hx = hip.x + off.x, hy = hip.y + off.y, hz = hip.z + off.z, G = {};
    const put = (x, z) => { const dx = x - px, dz = z - pz; return [(dx * cy - dz * sy) / S.x, (dx * sy + dz * cy) / S.z]; };
    let x, z, y = 0, turn, pitch, u = 0;
    if (held) { [x, z] = put(c.x, c.z); turn = Math.PI / 2 - c.yaw - yaw; const last = !n || n.on - c.off > 75, back = hz - z; pitch = last ? 0 : ss(.0, .34, back) * (.75 + .4 * run); if (!run && back < 0 && c.off - c.on < 60) { const e = 1 - ss(c.on, c.on + 7, f); pitch -= .3 * e * ss(.5, 1.2, sp); y = .1 * Math.max(0, -Math.sin(pitch)); } }
    else {
      u = clamp((f - c.off) / (n.on - c.off), 0, 1); const e = u * u * (3 - 2 * u), v = [rdAt(plan.vx, f), rdAt(plan.vz, f)], along = sp > .4 ? clamp((v[0] * sy + v[1] * cy) / sp, -1, 1) : .5, far = Math.hypot(n.x - c.x, n.z - c.z); [x, z] = put(c.x + (n.x - c.x) * e, c.z + (n.z - c.z) * e);
      const up = (.05 + .07 * ss(.1, .8, far) + run * (.10 + .30 * ss(3, 8, sp)) * (.45 + .55 * Math.max(0, along))) / S.y; y = up * Math.pow(u, .85) * Math.pow(1 - u, 1.25) / .222; const a = Math.PI / 2 - c.yaw - yaw, b = Math.PI / 2 - n.yaw - yaw; turn = a + wrap(b - a) * e;
      const [, zc] = put(c.x, c.z), off0 = ss(0, .34, hz - zc) * (.75 + .4 * run) * ss(.3, 1, sp), top = run * 1.35 * Math.max(0, along); pitch = off0 * (1 - ss(0, .5, u)) + (top + .25) * Math.sin(Math.PI * Math.min(1, u * 1.15)) * ss(0, .35, u) * ss(.3, 1, sp) - (1 - run) * .28 * ss(.7, 1, u) * ss(.5, 1.2, sp);
    }
    turn = wrap(turn); const q = new T.Quaternion(), at = v0, set = (p) => { q.setFromEuler(E.set(p, turn, 0, 'YXZ')); at.copy(L.heel).applyQuaternion(q); G.ax = x + at.x; G.ay = L.ball + y + at.y; G.az = z + at.z; };
    set(pitch); if (held) for (let t = 0; t < 7; t++) { if (Math.hypot(G.ax - hx, G.ay - hy, G.az - hz) <= (L.l1 + L.l2) * .985 || pitch > 1.15) break; pitch += .12; set(pitch); } // raise the heel before the hips have to drop
    return Object.assign(G, { L, w, held, hx, hy, hz, q, turn, pitch, bx: x, by: y, bz: z, foot: i });
  }
  /** Two-bone reach from hip to ankle, knee pointing where the foot points. */
  bend(g, off) {
    const L = g.L, hip = v1.copy(L.thigh.wp).add(off), d = v2.set(g.ax, g.ay, g.az).sub(hip), full = L.l1 + L.l2, D = clamp(d.length(), full * .3, full * .999); d.normalize();
    const pole = v3.set(Math.sin(g.turn * .7) + (g.foot ? -.06 : .06), 0, Math.cos(g.turn * .7)); if (g.pitch > .2) pole.y = .25; pole.addScaledVector(d, -pole.dot(d)).normalize();
    const c = clamp((L.l1 * L.l1 + D * D - L.l2 * L.l2) / (2 * L.l1 * D), -1, 1), s = Math.sqrt(1 - c * c), a = new T.Vector3().copy(d).multiplyScalar(c).addScaledVector(pole, s), b = new T.Vector3().copy(d).multiplyScalar(D).addScaledVector(a, -L.l1).normalize();
    const lay = (z, out) => { const x = v4.copy(pole).cross(z).normalize(), y = v5.copy(x).cross(z).negate(); return out.setFromRotationMatrix(M.makeBasis(x, y, z)); }, set = (o, q) => { const P = this.j[o.p]; o.wq.slerp(q, g.w); o.b.quaternion.copy(q2.copy(P.wq).invert().multiply(o.wq)); };
    set(L.thigh, lay(a, q0).multiply(L.q1)); v3.copy(pole).addScaledVector(b, -pole.dot(b)); if (v3.lengthSq() < .02) v3.copy(a).negate().addScaledVector(b, a.dot(b)); pole.copy(v3).normalize(); set(L.calf, lay(b, q0).multiply(L.q2));
    for (const o of L.twist) o.b.quaternion.slerp(o.rest, g.w); set(L.foot, q0.copy(g.q).multiply(L.qf)); q1.setFromEuler(E.set(g.held ? Math.min(0, g.pitch) : g.pitch * .75, g.turn, 0, 'YXZ')); set(L.toe, q1.multiply(L.qt));
    return { held: g.held, w: g.w, miss: Math.max(0, v2.set(g.ax, g.ay, g.az).sub(hip).length() - full * .999) };
  }
  gait(i, tw, tr, run) { const g = this.g ||= new T.Quaternion(), h = this.h ||= new T.Quaternion(); if (run < 1) { this.sample('walk', tw, true, g, i); if (run > 0) g.slerp(this.sample('run', tr, true, h, i), run); return g; } return this.sample('run', tr, true, g, i); }
}
