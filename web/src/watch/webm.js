// Opening the full-size films, frame by frame. Shared by the page and by the helper that does it in the background (film.worker.js).
export const CODEC = 'vp09.00.41.08';
/** The frames of a WebM file, in order: as much of the format as ffmpeg writes for a single silent track. */
export function frames(buf) {
  const b = new Uint8Array(buf), out = []; let p = 0;
  const size = () => { const f = b[p]; let n = 1; while (n < 9 && !(f & (0x80 >> (n - 1)))) n++; let v = f & (0xff >> n), all = v === (0xff >> n); for (let i = 1; i < n; i++) { v = v * 256 + b[p + i]; all &&= b[p + i] === 255; } p += n; return all ? -1 : v; }, id = () => { const f = b[p], n = f & 0x80 ? 1 : f & 0x40 ? 2 : f & 0x20 ? 3 : 4; let v = 0; for (let i = 0; i < n; i++) v = v * 256 + b[p + i]; p += n; return v; };
  while (p < b.length - 4) { const k = id(), n = size(); if (k === 0x18538067 || k === 0x1f43b675 || k === 0xa0) continue; if (n < 0) break; if (k === 0xa3 || k === 0xa1) { const end = p + n; size(); p += 3; out.push(b.subarray(p, end)); p = end; } else p += n; } return out;
}
/**
 * Opens frames `from`–`to` of a film of `size` pixels, handing each to `use` as soon as it is open. `use` says when it is done with one, by a
 * promise: no more than a few are ever open at once. `quit` says whether the rest is still wanted.
 */
export async function reel(film, from, to, size, use, quit = () => false) {
  const all = frames(film), last = Math.min(to, all.length - 1), jobs = []; let waiting = 0, failed = null, wake = () => {};
  const d = new VideoDecoder({ output: (f) => { const i = Math.round(f.timestamp / 1000); if (i < from || i > to || failed || quit()) { f.close(); return; } waiting++; jobs.push(Promise.resolve(use(f, i)).catch((e) => { failed ??= e; }).finally(() => { f.close(); waiting--; wake(); })); }, error: (e) => { failed ??= e; wake(); } });
  d.configure({ codec: CODEC, codedWidth: size[0], codedHeight: size[1] * 2.5 });
  try { for (let i = 0; i <= last && !failed && !quit(); i++) { while ((waiting > 3 || d.decodeQueueSize > 5) && !failed) await new Promise((k) => { wake = k; setTimeout(k, 8); }); d.decode(new EncodedVideoChunk({ type: i ? 'delta' : 'key', timestamp: i * 1000, data: all[i] })); } if (!failed && !quit()) await d.flush(); await Promise.all(jobs); } finally { if (d.state !== 'closed') d.close(); } if (failed) throw failed;
}
