// Opens films away from the page, so that a match never waits for it. Takes { id, film, from, to, size } and sends back { id, i, picture } for every
// frame, then { id, done } or { id, error }. The page answers { id, i } when it has printed one, and { id, stop } when it no longer wants the rest.
import { reel } from './webm.js';
const jobs = new Map();
self.onmessage = async ({ data: m }) => {
  const job = jobs.get(m.id); if (m.stop) { if (job) { job.stopped = true; for (const free of job.printed.values()) free(); } return; } if (!m.film) { job?.printed.get(m.i)?.(); job?.printed.delete(m.i); return; }
  const me = { stopped: false, printed: new Map() }; jobs.set(m.id, me);
  try {
    await reel(m.film, m.from, m.to, m.size, async (f, i) => { const picture = await createImageBitmap(f); f.close(); if (me.stopped) { picture.close(); return; } const seen = new Promise((k) => me.printed.set(i, k)); self.postMessage({ id: m.id, i, picture }, [picture]); await seen; }, () => me.stopped); self.postMessage({ id: m.id, done: true });
  } catch (e) { self.postMessage({ id: m.id, error: String(e?.message ?? e) }); } finally { jobs.delete(m.id); }
};
self.postMessage({ ready: true });
