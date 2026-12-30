// Copied from zaitrarrio/longlive-studio, clipgraph/web/js/graph.js at 4ffaadc. Fix it there first, then copy it here.
// Clip graph: the manifest, its checks, and routes between hub poses.
// Pure ES module (no DOM): the page and the Node tests share it.
//
// Every clip starts on hub `in` and ends on hub `out` (the same still image
// the clip was conditioned on at its first / last frame), so a clip ending
// on hub H can be followed by any clip starting on H without a visible cut.

export const MANIFEST_VERSION = 1;
const MOUTH = new Set(['closed', 'talking', 'none']);

/** Problems with a manifest, as strings; empty when it is usable. */
export function validateManifest(m) {
  const errs = [];
  if (!m || typeof m !== 'object') return ['manifest is not an object'];
  if (m.version !== MANIFEST_VERSION) errs.push(`version must be ${MANIFEST_VERSION}`);
  for (const k of ['fps', 'width', 'height']) {
    if (!(Number.isFinite(m[k]) && m[k] > 0)) errs.push(`${k} must be a positive number`);
  }
  if (m.packing !== undefined && !['side-by-side', 'none'].includes(m.packing)) {
    errs.push('packing must be side-by-side or none');
  }
  const hubs = m.hubs && typeof m.hubs === 'object' ? Object.keys(m.hubs) : [];
  if (!hubs.length) errs.push('hubs must name at least one hub');
  if (m.start !== undefined && !hubs.includes(m.start)) errs.push(`start hub ${m.start} is not in hubs`);
  if (!Array.isArray(m.clips) || !m.clips.length) {
    errs.push('clips must be a non-empty array');
    return errs;
  }
  const ids = new Set();
  for (const [i, c] of m.clips.entries()) {
    const at = `clips[${i}]${c && c.id ? ` (${c.id})` : ''}`;
    if (!c || typeof c.id !== 'string' || !c.id) { errs.push(`${at}: id missing`); continue; }
    if (ids.has(c.id)) errs.push(`${at}: duplicate id`);
    ids.add(c.id);
    if (typeof c.src !== 'string' || !c.src) errs.push(`${at}: src missing`);
    if (!hubs.includes(c.in)) errs.push(`${at}: in hub ${c.in} is not in hubs`);
    if (!hubs.includes(c.out)) errs.push(`${at}: out hub ${c.out} is not in hubs`);
    if (!(Number.isInteger(c.frames) && c.frames >= 2)) errs.push(`${at}: frames must be an integer ≥ 2`);
    if (!Array.isArray(c.tags) || !c.tags.length) errs.push(`${at}: tags must be a non-empty array`);
    if (c.mouth !== undefined && !MOUTH.has(c.mouth)) errs.push(`${at}: mouth must be closed, talking or none`);
    for (const [name, f] of Object.entries(c.events || {})) {
      if (!(Number.isInteger(f) && f >= 0 && f < c.frames)) errs.push(`${at}: event ${name} at frame ${f} is outside the clip`);
    }
    if (c.anchor !== undefined) {
      const track = Array.isArray(c.anchor) ? c.anchor : [c.anchor];
      if (Array.isArray(c.anchor) && c.anchor.length !== c.frames) errs.push(`${at}: anchor track has ${c.anchor.length} entries for ${c.frames} frames`);
      if (!track.every((h) => h && Number.isFinite(h.x) && Number.isFinite(h.y))) errs.push(`${at}: anchor entries need numeric x and y`);
    }
  }
  // Every hub must be left by an idle, or a route can strand the sequencer.
  for (const h of hubs) {
    if (!m.clips.some((c) => c.in === h && c.out === h && c.tags?.includes('idle'))) {
      errs.push(`hub ${h} has no idle clip (in = out = ${h}, tag idle)`);
    }
  }
  return errs;
}

/** The mouth anchor of clip `c` at frame `f` ({x, y, s?, r?} in colour pixels), or null. */
export function anchorAt(c, f) {
  if (!c.anchor) return null;
  if (!Array.isArray(c.anchor)) return c.anchor;
  return c.anchor[Math.max(0, Math.min(c.anchor.length - 1, f))];
}

export const seconds = (m, c) => c.frames / m.fps;
export const startHub = (m) => m.start ?? Object.keys(m.hubs)[0];
export const clipById = (m, id) => m.clips.find((c) => c.id === id);

/**
 * The quickest chain of clips tagged `link` (or `idle`, which never moves)
 * from hub `from` to hub `to`: `[]` when they are the same, `null` when no
 * chain exists. Dijkstra on frames, ties to manifest order (deterministic).
 */
export function route(m, from, to) {
  if (from === to) return [];
  const dist = new Map([[from, 0]]);
  const prev = new Map();
  const todo = new Set([from]);
  while (todo.size) {
    let h = null;
    for (const x of todo) if (h === null || dist.get(x) < dist.get(h)) h = x;
    todo.delete(h);
    if (h === to) break;
    for (const c of m.clips) {
      if (c.in !== h || c.out === h || !c.tags.includes('link')) continue;
      const d = dist.get(h) + c.frames;
      if (!dist.has(c.out) || d < dist.get(c.out)) {
        dist.set(c.out, d);
        prev.set(c.out, c);
        todo.add(c.out);
      }
    }
  }
  if (!prev.has(to)) return null;
  const path = [];
  for (let h = to; h !== from; h = prev.get(h).in) path.unshift(prev.get(h));
  return path;
}

/** Seeded PRNG (mulberry32) so a script plays the same way every time. */
export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A clip tagged `tag` that starts on `hub`, weighted by `weight` (default 1),
 * avoiding the clips in `recent` when there is another choice (takes of the
 * same gesture rotate instead of repeating). `null` when none starts there.
 */
export function pick(m, tag, hub, rand, recent = []) {
  const all = m.clips.filter((c) => c.in === hub && c.tags.includes(tag));
  if (!all.length) return null;
  const fresh = all.filter((c) => !recent.includes(c.id));
  const pool = fresh.length ? fresh : all;
  const total = pool.reduce((s, c) => s + (c.weight ?? 1), 0);
  let r = rand() * total;
  for (const c of pool) {
    r -= c.weight ?? 1;
    if (r < 0) return c;
  }
  return pool[pool.length - 1];
}

/** Hubs where some clip tagged `tag` starts. */
export const hubsWith = (m, tag) => [...new Set(m.clips.filter((c) => c.tags.includes(tag)).map((c) => c.in))];
