// Getting film ready to show: opens a player's pictures, prints her club's kit and her number on the grey cloth, and keeps the result on the graphics card. Plain JavaScript graphics code, kept out of the typechecker.
// Every clip exists twice: small pictures, for open play; and a full-size video, for anyone about to be seen up close.
import * as T from 'three';
import { CODEC, frames, reel } from './webm.js';
export { frames };

const V = (h) => new T.Vector3(...[1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255));
let R = null; const bytes = new Map(), pages = new Map();
/** How films are being opened and how much has come down, for whoever wants to know. */
export const opened = { how: '', bytes: 0, pictures: 0, parts: {} };
export const develop = (renderer) => { R = renderer; };

// ---------- fetching ----------
/** Where a film is, when it is not beside the page: some hosts keep large files at addresses of their own. `sprites/films.json` lists them, and is empty where nothing has moved. */
const moved = new Map(); export const relocate = (list) => { moved.clear(); for (const [src, to] of Object.entries(list)) moved.set(src, to); }; const place = (src) => moved.get(src) ?? src;
const seconds = () => performance.now() / 1000;
/** How fast film has been coming down lately, in bytes a second, or null when too little has. What the browser had kept is no measure of the line. */
const recent = []; const clocked = (from, size) => { const to = seconds(); if (to - from < .02) return; recent.push([from, to, size]); if (recent.length > 12) recent.shift(); };
export const speed = () => { if (recent.length < 3) return null; let sum = 0, busy = 0, end = 0; for (const [a, b, n] of [...recent].sort((x, y) => x[0] - y[0])) { sum += n; busy += Math.max(0, b - Math.max(a, end)); end = Math.max(end, b); } return sum / Math.max(.001, busy); };
/**
 * Downloads wait in line, soonest wanted first (`when`, in seconds on the page's clock), so that film for later never slows down what the match
 * needs now: that gets most of the line, and film for later comes only while nothing else is wanting. What nobody wants any more is not fetched.
 */
const line = new Map(); let going = 0; const SOON = 3;
/** A line that cannot carry the full-size film as the match goes along (under 4 megabits a second; a phone uses 3 on average and a desktop 4). */
export const slow = () => { const v = speed(); return v !== null && v < .5e6; };
function fetchNext() {
  for (;;) { const late = slow() ? 40 : 0, due = (x) => x.when + (x.large ? late : 0); // then everyone's small pictures go first, for this moment and the next
    let k = null, e = null; for (const [key, x] of line) { if (!x.still.some((f) => f())) { line.delete(key); bytes.delete(key); x.no(new Error('no longer wanted')); } else if (!e || due(x) < due(e)) { k = key; e = x; } }
    if (!e || going >= (due(e) < seconds() + SOON ? (late ? 4 : 8) : late ? 1 : recent.length < 3 ? 2 : 4)) return;
    line.delete(k); going++; e.go().then(e.ok, e.no).finally(() => { going--; fetchNext(); });
  }
}
const inLine = (k, when, still, go) => new Promise((ok, no) => { line.set(k, { when, large: k.includes('.webm'), still: [still], go, ok, no }); queueMicrotask(fetchNext); });
/** What has come down, by file or by part of one. */
const load = async (src, headers, head) => { const t = seconds(), r = await fetch(place(src), headers ? { headers } : undefined); if (!r.ok) throw new Error(`${src}: ${r.status}`); head?.(r.status === 206); const b = await r.blob(); opened.bytes += b.size; clocked(t, b.size); return [r.status === 206, b]; };
const keep = (k, p) => { bytes.set(k, p); p.catch(() => { if (bytes.get(k) === p) bytes.delete(k); }); return p; }, get = (src) => bytes.get(src) ?? keep(src, load(src).then((r) => r[1]));
/**
 * Films are stored several to a file, a file per player and kind of movement. Asks for just the one, `at` = [where it starts, how long it is]; a
 * server that always sends the whole file is noticed the first time, and from then on each file is fetched once and shared. Films that have
 * moved come from another server, which is asked for itself.
 */
const partly = new Map(), cut = async (src, [from, long], b) => { if (b.size < from + long) throw new Error(`${src}: cut short`); return b.slice(from, from + long); };
const ask = async (src, [from, long], head) => { const [part, b] = await load(src, { Range: `bytes=${from}-${from + long - 1}` }, head); opened.parts[src.endsWith('.webm') ? 'large' : 'small'] = part; if (part && b.size !== long) throw new Error(`${src}: cut short`); if (!part && !bytes.has(src)) bytes.set(src, Promise.resolve(b)); return [part, b]; };
export function getPart(src, at, when = 0, still = () => true) {
  const k = `${src}#${at[0]}`, where = moved.has(src), waiting = line.get(k); if (waiting) { waiting.when = Math.min(waiting.when, when); waiting.still.push(still); } return bytes.get(k) ?? keep(k, inLine(k, when, still, async () => {
    if (!partly.has(where)) { let first; partly.set(where, new Promise((ok) => { first = ask(src, at, (part) => { if (part) ok(true); }); /* a server that can send parts says so before it sends one */ first.then((r) => ok(r[0]), () => { partly.delete(where); ok(null); }); })); const [part, b] = await first; return part ? b : cut(src, at, b); }
    return (await partly.get(where)) !== false ? (await ask(src, at))[1] : cut(src, at, await get(src)); }));
}
/** Small pictures come first: with those everyone moves, and the full-size film makes them sharp when it is there. */
const FIRST = 8, fetchClip = (clip, large, sec, still) => (large ? getPart(clip.reel.src, clip.reel.at, seconds() + sec, still) : getPart(clip.src, clip.part, seconds() + sec - FIRST, still));
/** Starts a download so it is there when it is wanted, `sec` seconds from now: a clip's full-size film, or its small pictures. `still` says whether it is wanted at all by the time its turn comes. */
export const fetchAhead = (clip, large, sec, still) => { fetchClip(clip, large, sec, still).catch(() => {}); };
/** At most this many things opened at once, so a phone never holds more than a handful of big pictures. The most urgent goes first. */
const queue = []; let busy = 0;
const turn = (urgent, work) => new Promise((ok, no) => { queue.push({ urgent, go: () => work().then(ok, no) }); queue.sort((a, b) => a.urgent - b.urgent); next(); });
function next() { while (busy < 3 && queue.length) { busy++; queue.shift().go().finally(() => { busy--; next(); }); } }

/** Whether this browser can open the full-size films frame by frame. */
let can = null;
export const videos = () => (can ??= (async () => { try { return 'VideoDecoder' in globalThis && (await VideoDecoder.isConfigSupported({ codec: CODEC, codedWidth: 640, codedHeight: 1920 })).supported; } catch { return false; } })());
/** The helper that opens films in the background, or null where a browser or a host will not have one: then the page does it itself, as well but less smoothly. */
let helper; const asked = new Map(); let count = 0;
const QUIET = 8000; // no picture for this long and the page opens that film itself
const help = () => (helper ??= new Promise((ok) => {
  if (!('Worker' in globalThis)) { ok(null); return; } let w; const none = () => { ok(null); helper = Promise.resolve(null); w?.terminate(); for (const j of asked.values()) j.no(new Error('no helper')); asked.clear(); };
  try { w = new Worker(new URL('./film.worker.js', import.meta.url), { type: 'module' }); } catch { none(); return; } const late = setTimeout(none, 5000);
  w.onerror = (e) => { e.preventDefault?.(); clearTimeout(late); none(); }; w.onmessage = ({ data: m }) => {
    if (m.ready) { clearTimeout(late); ok(w); return; } const j = asked.get(m.id); if (!j) { m.picture?.close(); return; } j.heard();
    if (m.picture) { try { if (j.quit()) w.postMessage({ id: m.id, stop: true }); else j.use(m.picture, m.i); } catch (e) { w.postMessage({ id: m.id, stop: true }); asked.delete(m.id); j.no(e); } m.picture.close(); w.postMessage({ id: m.id, i: m.i }); } else { asked.delete(m.id); if (m.done) j.ok(); else j.no(new Error(m.error)); }
  };
}));
/** Opens frames `from`–`to` of a full-size film and hands each to `use` as a picture. */
async function roll(clip, from, to, use, quit) {
  const w = await help(), film = await (await getPart(clip.reel.src, clip.reel.at)).arrayBuffer(), size = clip.reel.size; opened.how = w ? 'in the background' : 'on the page';
  if (w) try { const id = ++count; let late; const heard = () => { clearTimeout(late); late = setTimeout(() => { asked.delete(id); w.postMessage({ id, stop: true }); no_(new Error('no helper')); }, QUIET); }; let no_; await new Promise((ok, no) => { no_ = no; asked.set(id, { ok, no, use, quit, heard }); heard(); w.postMessage({ id, film, from, to, size }, [film]); }).finally(() => clearTimeout(late)); return; } catch (e) { if (e.message !== 'no helper') throw e; }
  await reel(w ? await (await getPart(clip.reel.src, clip.reel.at)).arrayBuffer() : film, from, to, size, async (f, i) => { const m = await createImageBitmap(f); f.close(); use(m, i); m.close(); }, quit);
}

// ---------- printing ----------
/** Cloth of a colour under each shade of grey: dark cloth keeps a sheen on its folds, light cloth keeps its shadows soft. cut.py has the same sum. */
const DYE = `vec3 dye(vec3 c,float s){ float l=(c.r+c.g+c.b)/3.*255.; if(l<60.) return (c+7./255.)*pow(clamp(s,.2,1.6),1.7)+26./255.*clamp(s-1.02,0.,.5); if(l>170.) return c*clamp(.34+.66*s,0.,1.06); return c*pow(clamp(s,0.,1.35),1.15); }`;
const press = new T.ShaderMaterial({
  uniforms: { uS: { value: null }, uN: { value: null }, uMain: { value: new T.Vector3() }, uTrim: { value: new T.Vector3() }, uNum: { value: new T.Vector3() }, uReel: { value: 0 }, uLift: { value: 1 }, uTint: { value: 0 } }, depthTest: false, depthWrite: false, blending: T.NoBlending, toneMapped: false,
  vertexShader: 'attribute vec2 film,mask,solid,print; varying vec2 vF,vM,vA,vN; void main(){ vF=film; vM=mask; vA=solid; vN=print; gl_Position=vec4(position.xy,0.,1.); }',
  fragmentShader: `precision highp float; uniform sampler2D uS,uN; uniform vec3 uMain,uTrim,uNum; uniform float uReel,uTint,uLift; varying vec2 vF,vM,vA,vN; ${DYE}
void main(){ vec4 c=texture2D(uS,vF); float m,t; if(uReel>.5){ c.a=clamp((texture2D(uS,vA).r-.04)/.92,0.,1.); if(vF.y<.0012||vF.y>.3988) c.a=0.; /* past the top or bottom of her film is the next part of the same picture */ m=texture2D(uS,vM).r; t=texture2D(uS,vM+vec2(.5,0.)).r; } else { if(c.a>0.) c.rgb/=c.a; vec2 k=texture2D(uS,vM).rg; m=k.r; t=k.g; }
t=min(1.,t*1.244); m=min(1.-t,min(1.,m*1.244)); float v=(c.r+c.g+c.b)/3.*1.7; vec3 o=pow(c.rgb,vec3(uLift))*(1.-m-t)+dye(uMain,v)*m+dye(uTrim,v)*t;
if(vN.x>0.&&vN.x<1.&&vN.y>0.&&vN.y<1.){ float n=texture2D(uN,vN).a*smoothstep(.35,.75,m+t); o=mix(o,uNum*clamp(.42+.58*v,0.,1.1),n); }
o*=c.a; float y=dot(o,vec3(.299,.587,.114)); gl_FragColor=uTint>.5?vec4((o.b-y)*.564+.50196,(o.r-y)*.713+.50196,0.,1.):vec4(y,c.a,0.,1.); }`,
});
const stage = new T.Scene(), eye = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), sheetOf = new T.Mesh(new T.BufferGeometry(), press); sheetOf.frustumCulled = false; stage.add(sheetOf);
/** Her shirt number, drawn once. */
const digits = new Map(); function number(n) {
  let t = digits.get(n); if (t) return t; const c = document.createElement('canvas'), s = String(n); c.width = 128 * s.length; c.height = 256; const g = c.getContext('2d'); g.font = '400 236px Anton,Impact,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = '#fff'; const m = g.measureText(s), k = Math.min(1, (c.width - 8) / m.width), h = m.actualBoundingBoxAscent; g.setTransform(k, 0, 0, 248 / h, c.width / 2, 252); g.fillText(s, 0, 0);
  t = new T.CanvasTexture(c); t.flipY = false; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.anisotropy = 4; t.colorSpace = T.NoColorSpace; t.wide = s.length * .5; digits.set(n, t); return t;
}
const source = (image) => { const t = new T.Texture(image); t.flipY = false; t.generateMipmaps = false; t.minFilter = T.LinearFilter; t.colorSpace = T.NoColorSpace; t.premultiplyAlpha = false; t.needsUpdate = true; return t; };
/** The other half of the bargain, for whoever shows a page: how light and how solid she is at full size in one picture, her colour at half size in another. Film is stored that way too, so nothing is lost, and it takes five eighths of the memory. */
export const READ = `vec4 ink(vec2 a,vec2 k){ k-=.50196; return vec4(a.r+1.402*k.g,a.r-.344*k.r-.714*k.g,a.r+1.772*k.r,a.g); }`;
/** Prints pictures `list` of a clip from `from` onto `page`, in her colours. */
function print(page, clip, from, reel, list, look) { // a page for someone shown mirrored has her number the other way round, so it reads right
  const [W, H] = page.size, pos = [], film = [], mask = [], solid = [], prints = [], sw = from.image.width, sh = from.image.height, q = clip.reel, N = clip.num, wide = N && look.digits ? look.digits.wide * Math.abs(Math.cos(clip.view * Math.PI / 180)) : 0;
  for (const j of list) {
    const [x, y, w, h, ox, oy] = page.boxes[j], up = clip.up?.[j] ?? 0, k = 1 / page.ppm, [sx, sy, , , ax, ay] = clip.boxes[j];
    for (const [u, v] of [[0, 0], [1, 0], [0, 1], [0, 1], [1, 0], [1, 1]]) {
      const cx = (ox + u * w) * k, cy = (oy - v * h) * k - up; pos.push((x + u * w) / W * 2 - 1, (y + v * h) / H * 2 - 1, 0);
      if (reel) { const rx = cx * q.ppm - q.x, ry = q.y - cy * q.ppm, [rw, rh] = q.size; film.push(rx / rw, ry / (rh * 2.5)); solid.push(rx / rw, (ry + rh) / (rh * 2.5)); mask.push(rx / rw / 2, (rh * 2 + ry / 2) / (rh * 2.5)); }
      else { const px = cx * clip.ppm - ax + sx, py = ay - (cy + up) * clip.ppm + sy; film.push((clip.film[0] + px) / sw, (clip.film[1] + py) / sh); mask.push((clip.mask[0] + px / 2) / sw, (clip.mask[1] + py / 2) / sh); solid.push(0, 0); }
      if (wide) { const [nx, ny, nh, z] = N[j], l = Math.hypot(z, 1), dx = cx - nx, dy = ny - cy; prints.push((page.mirror ? -1 : 1) * (dx - dy * z) / l / (nh * wide) + .5, (dx * z + dy) / l / nh + .5); } else prints.push(-1, -1);
    }
  }
  const g = sheetOf.geometry; for (const [n, v, s] of [['position', pos, 3], ['film', film, 2], ['mask', mask, 2], ['solid', solid, 2], ['print', prints, 2]]) g.setAttribute(n, new T.BufferAttribute(new Float32Array(v), s));
  const u = press.uniforms; u.uS.value = from; u.uN.value = look.digits; u.uMain.value.copy(look.main); u.uTrim.value.copy(look.trim); u.uNum.value.copy(look.num); u.uReel.value = reel ? 1 : 0; u.uLift.value = clip.lift ?? 1;
  const was = R.getRenderTarget(), auto = R.autoClear, shadow = R.shadowMap.autoUpdate, tone = R.getClearColor(new T.Color()), alpha = R.getClearAlpha(); R.autoClear = false; R.shadowMap.autoUpdate = false;
  for (const [t, tint] of [[page.rt, 0], [page.tint, 1]]) { R.setRenderTarget(t); if (!page.clear) { R.setClearColor(tint ? '#ffffff' : '#000000', 0); if (tint) R.setClearColor(new T.Color().setRGB(.50196, .50196, 0, T.LinearSRGBColorSpace), 1); R.clear(); } u.uTint.value = tint; R.render(stage, eye); }
  page.clear = true; R.setRenderTarget(was); R.setClearColor(tone, alpha); R.autoClear = auto; R.shadowMap.autoUpdate = shadow; g.dispose();
}

// ---------- pages ----------
export const SMALL = [66, 90, 120];
/** How sharp a page to make for someone shown at `need` screen pixels per metre: the first size that is enough, or the best there is. */
export const grade = (clip, need, large = true) => { for (const s of SMALL) if (s >= need) return Math.min(s, clip.ppm); if (!large || !clip.reel) return clip.ppm; return Math.min(clip.ppm * 1.05 ** Math.ceil(Math.log(need / clip.ppm) / Math.log(1.05) - 1e-6), clip.reel.ppm); };
/** Packs the pictures `from`–`to` in rows. */
function lay(clip, ppm, from, to, most) {
  const k = ppm / clip.ppm, size = [], boxes = []; let area = 0; for (let j = from; j <= to; j++) { const [, , w, h] = clip.boxes[j], a = Math.ceil(w * k / 2) * 2 + 4, b = Math.ceil(h * k / 2) * 2 + 4; size.push([j, a, b]); area += a * b; } let W = 1024; while (W < 4096 && area > W * W * .9) W *= 2; W = Math.min(W, most); let x = 0, y = 0, row = 0; size.sort((a, b) => b[2] - a[2]);
  for (const [j, a, b] of size) { if (x + a > W) { x = 0; y += row; row = 0; } const [, , , , ox, oy] = clip.boxes[j]; boxes[j] = [x + 2, y + 2, a - 4, b - 4, ox * k, oy * k]; x += a; row = Math.max(row, b); } return { boxes, size: [W, y + row] };
}
/** Bytes a page would take on the graphics card. */
const weights = new Map(); export function weigh(clip, ppm, from, to) { const k = `${clip.id}|${ppm}|${from}|${to}`; let b = weights.get(k); if (!b) { const l = lay(clip, ppm, from, to, R?.capabilities.maxTextureSize ?? 8192); weights.set(k, (b = l.size[0] * l.size[1] * (ppm > clip.ppm ? 2.5 : 3.33))); } return b; }
/** The kit and number to print. */
const looks = new Map(); const lookOf = (kit, gk, num) => { const main = gk ? kit.gk : kit.shirt, trim = gk ? '#111111' : kit.shirt2, ink = gk ? '#ffffff' : kit.num, key = `${main}${trim}${ink}${num}`; let l = looks.get(key); if (!l) { l = { key, main: V(main), trim: V(trim), num: V(ink), digits: globalThis.__paint ? null : number(num) }; looks.set(key, l); } return l; };

/** A page that has to cover more pictures is made again; the one before stays up until the new one is ready.
 * `early` asks for a page before its time: one that is on show now is then left as it is.
 * A page of film in her kit, loaded once. `tex` is filled in when it is ready; `urgent` is how soon it is wanted, in seconds. */
export function page(clip, who, need, from = 0, to = clip.frames - 1, urgent = 9, large = true, flip = 1, early = false) {
  const look = lookOf(who.kit, who.gk, who.num), ppm = grade(clip, need, large), big = ppm > clip.ppm, mirror = flip < 0 && !!clip.num, key = `${clip.id}|${look.key}|${ppm}|${mirror ? 'm' : ''}`;
  let grown = null, p = pages.get(key); if (p && early) return p.from <= from && p.to >= to ? p : null; if (p && (p.from > from || p.to < to)) { if (!p.stale) { from = Math.min(from, p.from); to = Math.max(to, p.to); } p.gone = true; grown = p; p = null; }
  if (!p) {
    p = { tex: null, used: 0, clip, ppm, from, to, big, mirror, look: look.key, was: grown?.tex ? grown : grown?.was ?? null }; pages.set(key, p); if (grown && !grown.tex) grown.was = null;
    const most = R?.capabilities.maxTextureSize ?? 8192; let l = lay(clip, ppm, from, to, most); while (l.size[1] > most) { p.ppm *= .85; l = lay(clip, p.ppm, from, to, most); } Object.assign(p, l); p.bytes = l.size[0] * l.size[1] * (big ? 2.5 : 3.33);
    const ready = () => { if (p.gone || pages.get(key) !== p) { p.free(); return; } p.tex = p.rt.texture; p.hue = p.tint.texture; settle(); }, settle = () => { p.was?.free(); p.was = null; };
    p.free = () => { settle(); p.rt?.dispose(); p.tint?.dispose(); p.tex = null; }; const sheet = (k) => new T.WebGLRenderTarget(Math.ceil(p.size[0] / k), Math.ceil(p.size[1] / k), { format: T.RGFormat, depthBuffer: false, generateMipmaps: !big, minFilter: big ? T.LinearFilter : T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, anisotropy: big ? 1 : 4, colorSpace: T.NoColorSpace }), make = () => { if (!p.rt) { p.rt = sheet(1); p.tint = sheet(2); } };
    p.done = (globalThis.__paint ? globalThis.__paint(clip, p.ppm, p).then((t) => { p.tex = t; settle(); })
      : big ? videos().then((ok) => { if (!ok) throw new Error('no video decoder'); return fetchClip(clip, true, urgent, () => !p.gone).then(() => turn(urgent, () => { let src = null; return roll(clip, from, to, (m, i) => { if (p.gone) return; make(); opened.pictures++; if (src) { src.image = m; src.needsUpdate = true; } else src = source(m); print(p, clip, src, true, [i], look); }, () => p.gone).finally(() => src?.dispose()); })); }).then(ready)
      : open(clip, urgent, () => !p.gone, (src) => { if (p.gone) return; make(); print(p, clip, src, false, Array.from({ length: to - from + 1 }, (_, i) => from + i), look); }).then(ready)).catch((e) => { if (e.message !== 'no video decoder' && !p.gone) console.warn(e); p.failed = true; if (!big) pages.delete(key); });
  }
  else if (!p.tex && !p.failed && line.size) fetchClip(clip, p.big, urgent, () => !p.gone).catch(() => {}); // wanted sooner than was thought
  p.used = performance.now(); p.stale = false; return p;
}
/** Another moment begins: what the last one showed need not be kept when a page is made again. */
export const turnOver = () => { for (const p of pages.values()) p.stale = true; };
/** The small pictures of a clip are unpacked once for everyone who wants them. */
const wanted = new Map(); function open(clip, urgent, still, use) {
  let w = wanted.get(clip.id); if (!w) { w = { uses: [] }; wanted.set(clip.id, w); w.done = fetchClip(clip, false, urgent, still).then((b) => turn(urgent, async () => { const m = await createImageBitmap(b, { premultiplyAlpha: 'premultiply', colorSpaceConversion: 'none' }); wanted.delete(clip.id); const t = source(m); try { for (const u of w.uses) u(t); } finally { t.dispose(); m.close(); } })); w.done.catch(() => wanted.delete(clip.id)); } else if (line.size) fetchClip(clip, false, urgent, still).catch(() => {}); w.uses.push(use); return w.done;
}
/** The best page there is of a clip right now for showing picture `f` at `need` pixels a metre. */
export function best(clip, who, f, need, flip = 1) {
  const look = lookOf(who.kit, who.gk, who.num).key, mirror = flip < 0 && !!clip.num; let top = null; for (const q of pages.values()) { const p = !q.tex && q.was ? q.was : q; if (p.clip !== clip || p.look !== look || !p.tex || f < p.from || f > p.to) continue; const right = p.mirror === mirror, had = top && top.mirror === mirror; if (!top || (right !== !!had ? right : top.ppm < need ? p.ppm > top.ppm : p.ppm >= need && p.ppm < top.ppm)) top = p; } if (top) top.used = performance.now(); return top;
}
/** Whether there is anything at all to show of the player a page is for. */
export const anything = (p) => { const who = p.clip.id.split('/')[0]; for (const q of pages.values()) if ((q.tex || q.was) && q.look === p.look && q.clip.id.startsWith(`${who}/`)) return true; return false; };
export const loaded = () => { let s = 0; for (const p of pages.values()) if (p.tex) s += p.bytes; return s; };
/** Lets go of the pages used longest ago once the graphics card holds more than `most` bytes. */
export function trim(most, keep) { let sum = 0; for (const [k, p] of [...pages].filter(([, p]) => p.tex).sort((a, b) => (keep.has(b[1]) - keep.has(a[1])) || b[1].used - a[1].used)) { sum += p.bytes; if (sum > most && !keep.has(p)) { p.gone = true; p.free(); pages.delete(k); } } }
export function dropAll() { for (const p of pages.values()) { p.gone = true; p.free(); } pages.clear(); looks.clear(); void spare(); }
/** Between matches the last of what came down is kept, for players who come out again: some browsers would fetch parts of files anew. */
async function spare(most = 60e6) { let sum = 0; for (const [k, p] of [...bytes].reverse()) { const b = await p.catch(() => null); if ((sum += b?.size ?? 0) > most && bytes.get(k) === p) bytes.delete(k); } }
