import { useEffect, useMemo, useRef, useState } from "react";
import * as L from "./lib/league.ts";
import { reel } from "./lib/highlights.ts";
import { castOf, sceneFor, sceneLength, sceneSteps, type Scene } from "./watch/plays.ts";
import type { Theatre } from "./watch/theatre.js";
import { filmsFor, withFilms } from "./lib/films.ts";

import { Close, full, photo, thumb } from "./ui.tsx";

const Icon = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
const where = (s: Scene, clock: number) => { let c = clock; for (let i = 0; i < s.segs.length; i++) { const g = s.segs[i], len = (g.to - g.from) / g.rate; if (c < len || i === s.segs.length - 1) return { seg: g, i, t: g.from + Math.min(c, len) * g.rate }; c -= len; } return { seg: s.segs[0], i: 0, t: 0 }; };

/** Films are fetched whole and played from memory: some hosts do not serve the byte ranges that iPhones ask for. */
const reels = new Map<string, Promise<string>>();
const fetchFilm = (src: string) => { if (!reels.has(src)) { const p = fetch(src).then((r) => { if (!r.ok) throw new Error(`${src}: ${r.status}`); return r.blob(); }).then((b) => URL.createObjectURL(b)); p.catch(() => reels.delete(src)); reels.set(src, p); } return reels.get(src)!; };

/** How smoothly the match runs on this device: the last five seconds of frames, and how the film gets here. */
function Meter({ pulse, show }: { pulse: [at: number, ms: number][]; show: () => Theatre | null }) {
  const [, again] = useState(0), long = useRef(0), seen = useRef(performance.now()); useEffect(() => { const t = setInterval(() => { for (const [at, ms] of pulse) if (at > seen.current && ms > 50) long.current++; seen.current = pulse.at(-1)?.[0] ?? seen.current; again((n) => n + 1); }, 500); return () => clearInterval(t); }, [pulse]);
  const s = show()?.stats(), end = pulse.at(-1)?.[0] ?? 0, l = pulse.filter(([at]) => at > end - 5000).map(([, ms]) => ms), sum = l.reduce((x, y) => x + y, 0); if (!s || !l.length) return null; const mb = (x: number) => `${Math.round(x / 1e6)} MB`, sent = [s.parts.small, s.parts.large].filter((x) => x !== undefined);
  const rows: [string, string][] = [["Frames a second", (l.length / sum * 1000).toFixed(0)], ["Slowest frame", `${Math.max(...l).toFixed(0)} ms`], ["Pauses over 50 ms", `${long.current}`], ["Drawn at", `${s.size[0]} × ${s.size[1]}${s.ratio < s.full ? ", lowered" : ""}`]];
  if (s.graph) rows.push(["Clipgraph", s.graph]);
  if (s.streamed) rows.push(["Film opened", s.how || "small pictures only"], ["Downloaded", `${mb(s.down)}${sent.length ? sent.every(Boolean) ? ", in parts" : sent.some(Boolean) ? ", partly whole files" : ", whole files" : ""}`], ["Connection", s.speed ? `${(s.speed * 8 / 1e6).toFixed(1)} Mbps` : "measuring"], ["Waited for film", `${(s.waited / 1000).toFixed(1)} s`], ["Film in memory", mb(s.held)]);
  return <dl className="meter">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>;
}
/** One match, played out moment by moment in the 3D stadium. */
export function Watch({ l, week, index, onIndex, onClose }: { l: L.League; week: number; index: number; onIndex: (i: number) => void; onClose: () => void }) {
  const cutaways = L.leagues[l.sport].game === "football";
  const r = useMemo(() => reel(l.sport, l.seed, week, index), [l.sport, l.seed, week, index]), cast = useMemo(() => castOf(r), [r]);
  const canvas = useRef<HTMLCanvasElement>(null), show = useRef<Theatre | null>(null), lib = useRef<typeof import("./watch/theatre.js") | null>(null), box = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(0), [built, setBuilt] = useState(false), [failed, setFailed] = useState(""), [place, setAt] = useState(0), [known, setKnown] = useState(false), [again, setAgain] = useState(false), [paused, setPaused] = useState(false), [fast, setFast] = useState(false), [quiet, setQuiet] = useState(false), [over, setOver] = useState(false), [film, setFilm] = useState<{ src: string; who: string } | null>(null);
  const [meter, setMeter] = useState(() => { try { return localStorage.getItem("meter") === "1"; } catch { return false; } }), pulse = useRef<[at: number, ms: number][]>([]);
  const screen = useRef<HTMLVideoElement>(null), rolling = useRef(""), loaded = useRef(""), waited = useRef(0);
  const at = Math.min(place, r.moments.length - 1); // the other match may have fewer moments than the one just watched
  const live = useRef({ at, paused, fast, clock: 0, scene: null as Scene | null }); Object.assign(live.current, { at, paused, fast });
  const h = r.moments[at], names = r.clubs.map((c) => L.clubById.get(c)!.name), score = known ? h.score : at ? r.moments[at - 1].score : [0, 0], unit = L.leagues[l.sport].game === "football" ? "TD" : "";
  const mine = l.history[week - 1]?.lineups, tagOf = (id: string) => { if (!mine) return null; for (const m of L.MANAGERS) if (mine[m.id].includes(id)) return m.id === "me" ? "Your player" : L.teamName(l, m.id); return null; };

  useEffect(() => { const prev = document.activeElement as HTMLElement | null, o = document.body.style.overflow; document.body.style.overflow = "hidden"; box.current?.focus(); return () => { document.body.style.overflow = o; prev?.focus?.(); }; }, []);
  useEffect(() => {
    let dead = false, raf = 0, last = 0; const c = canvas.current!, cleanup: (() => void)[] = [];
    void (async () => {
      try {
        const m = await import("./watch/theatre.js"); if (dead) return; lib.current = m; m.startAudio(); m.suspend(false);
        const lite = matchMedia("(pointer:coarse)").matches || (navigator.hardwareConcurrency || 8) <= 4, t = new m.Theatre(c, L.leagues[l.sport].game, lite); show.current = t; await t.load((x) => !dead && setReady(x)); if (dead) return;
        const fit = () => t.size(innerWidth, innerHeight); fit(); addEventListener("resize", fit); cleanup.push(() => removeEventListener("resize", fit)); setBuilt(true);
      } catch (e) { console.error(e); if (!dead) setFailed("This device couldn’t start the 3D view. It needs WebGL, and a connection the first time."); }
    })();
    const step = (now: number) => {
      raf = requestAnimationFrame(step); const raw = Math.min((now - last) / 1000, 0.25); last = now; const l = pulse.current; if (raw > 0 && !document.hidden) { l.push([now, raw * 1000]); if (l.length > 2000) l.splice(0, 1000); } tick(raw);
    };
    const tick = (raw: number) => {
      const s = live.current, t = show.current; if (!t || !s.scene) return; const dt = Math.min(raw, 0.05), go = !s.paused && !document.hidden && t.loaded(); if (go) { s.clock += dt * (s.fast ? 2 : 1); t.pace(raw); }
      let w = where(s.scene, s.clock); const k = r0.current.moments[s.at], v = screen.current, f = w.seg.film;
      if (f && v) {
        if (rolling.current !== f.src) { rolling.current = f.src; loaded.current = ""; waited.current = 0; v.pause(); v.onerror = () => { if (loaded.current) waited.current = 9; loaded.current = ""; }; fetchFilm(f.src).then((u) => { if (rolling.current === f.src) { v.src = u; loaded.current = f.src; v.play().catch(() => { v.muted = true; void v.play().catch(() => {}); }); } }, () => { waited.current = 9; }); setFilm({ src: f.src, who: f.src.split("/").at(-1)!.replace(/-[a-z]+\.mp4$/, "") }); }
        const on = loaded.current === f.src && v.readyState > 1; if (on) { v.playbackRate = s.fast ? 2 : 1; if (go && v.paused && !v.ended) void v.play().catch(() => {}); if (!go && !v.paused) v.pause(); const at0 = s.scene.segs.slice(0, w.i).reduce((x, g) => x + (g.to - g.from) / g.rate, 0); if (go && !v.ended) s.clock = at0 + Math.min(v.currentTime, w.seg.to - 0.02); }
        else if (go) { s.clock -= dt * (s.fast ? 2 : 1); waited.current += dt; if (waited.current > 5) { s.scene = sceneFor(k, r0.current, c0.current); rolling.current = ""; setFilm(null); t.begin(s.scene); } }
        w = where(s.scene, s.clock);
      } else if (rolling.current) { rolling.current = ""; v?.pause(); setFilm(null); }
      if (t.loaded()) t.work(); if (!w.seg.film) { if (go) t.hear(w.t, w.seg); t.draw(w.t, w.seg, w.i, dt, go, k.who ? c0.current.of.get(k.who) ?? null : null); }
      setKnown(w.seg.film ? w.t >= w.seg.film.know || w.i > 1 : w.i > 0 && w.seg.cam !== "behind" && s.scene.hit <= w.t || !!w.seg.replay || w.t >= s.scene.hit); setAgain(!!w.seg.replay);
      if (go && s.clock >= sceneLength(s.scene)) { if (s.at < r0.current.moments.length - 1) jump.current(s.at + 1); else { s.paused = true; setPaused(true); setOver(true); } }
    };
    if (location.hash === "#test") Object.assign(window, { __watch: { tick, theatre: () => show.current, stop: () => cancelAnimationFrame(raf), kinds: () => r0.current.moments.map((m) => m.kind + (m.touchdown ? "+" : "")) } });
    raf = requestAnimationFrame(step);
    return () => { dead = true; cancelAnimationFrame(raf); cleanup.forEach((f) => f()); show.current?.dispose(); show.current = null; };
  }, [l.sport]);
  const r0 = useRef(r), c0 = useRef(cast), jump = useRef((_: number) => {}); r0.current = r; c0.current = cast;
  jump.current = (i) => { const n = Math.max(0, Math.min(r.moments.length - 1, i)), plain = show.current!.take(r.moments[n]) ?? sceneFor(r.moments[n], r, cast), sc = cutaways ? withFilms(plain, r.moments[n]) : plain; if (cutaways) for (const m of [r.moments[n], r.moments[n + 1]]) if (m) for (const x of filmsFor(m)) void fetchFilm(x.src).catch(() => {}); rolling.current = ""; screen.current?.pause(); setFilm(null); live.current.scene = sc; live.current.clock = 0; live.current.at = n; show.current!.begin(sc); const next = r.moments[n + 1]; if (next) show.current!.ahead(next, () => sceneSteps(next, r, cast)); setAt(n); setKnown(false); setOver(false); };
  useEffect(() => {
    if (!built) return; let off = false; const t = show.current!; live.current.scene = null; setReady(0.15); setAt(0); setKnown(false); setOver(false);
    t.cast(cast, (x) => !off && setReady(Math.min(0.99, 0.15 + x * 0.84)), r).then((ok) => { if (off || !ok) return; t.setMatch(r, cast); setPaused(false); setReady(1); jump.current(0); }).catch((e) => { console.error(e); if (!off) setFailed("The players for this match couldn’t be loaded. Close it and try again."); });
    return () => { off = true; };
  }, [r, cast, built]);
  const key = useRef((_: KeyboardEvent) => {}); key.current = (e) => { if (e.key === "Escape") onClose(); if (ready < 1) return; if (e.key === "ArrowRight") jump.current(at + 1); if (e.key === "ArrowLeft") jump.current(at - 1); if (e.key === " " && (e.target as HTMLElement).tagName !== "BUTTON") { e.preventDefault(); setPaused(!paused); } };
  useEffect(() => { const f = (e: KeyboardEvent) => key.current(e); addEventListener("keydown", f); return () => removeEventListener("keydown", f); }, []);
  const label = (h.kind === "goal" || h.touchdown) && known ? (h.kind === "goal" ? "Goal" : "Touchdown") : null, structural = ["kickoff", "half", "full"].includes(h.kind);

  return (
    <div className={`watch ${l.sport}`} ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={`${names[0]} against ${names[1]}`}>
      <canvas ref={canvas} aria-hidden="true" />
      <div className={film ? "film on" : "film"} aria-hidden="true">{film && <img src={photo(film.who)} alt="" />}<video ref={screen} playsInline muted={quiet} preload="auto" /></div>
      <div className="bug"><b>{names[0]}</b><span className="num">{score[0]}</span><time>{h.clock}{unit && <small>touchdowns</small>}</time><span className="num">{score[1]}</span><b>{names[1]}</b></div>
      <div className="wx"><button className="x" aria-label={quiet ? "Turn sound on" : "Turn sound off"} onClick={() => { setQuiet(!quiet); lib.current?.setMuted(!quiet); }}><Icon d={quiet ? "M4 9v6h4l5 4V5L8 9zM17 9l5 6M22 9l-5 6" : "M4 9v6h4l5 4V5L8 9zM17 9a4 4 0 0 1 0 6"} /></button><Close onClick={onClose} /></div>
      {again && <span className="again">Replay</span>}
      {ready === 1 && !over && <div className="cap" aria-live="polite">{label && <strong className="hd">{label}</strong>}{known && (h.kind === "yellow" || h.kind === "red") && <i className={`crd ${h.kind}`} />}{(known || structural) && <p>{structural && h.kind !== "kickoff" ? `${h.text}: ${names[0]} ${h.score[0]}, ${names[1]} ${h.score[1]}` : h.kind === "kickoff" ? `${names[0]} against ${names[1]}` : h.text}</p>}
        {known && h.points.length > 0 && <ul>{h.points.map(([id, p]) => { const tag = tagOf(id); return <li key={id} className={tag === "Your player" ? "me" : ""}><img src={thumb(id)} alt="" /><span>{full(id)}{tag && <small>{tag}</small>}</span><b className="num">{p > 0 ? "+" : "−"}{L.fmt(Math.abs(p))}</b></li>; })}</ul>}</div>}
      {over && <div className="over"><h2>{r.final[0] === r.final[1] ? "All square" : `${names[r.final[0] > r.final[1] ? 0 : 1]} win`}</h2><p className="num big">{r.final[0]}–{r.final[1]}</p>{unit && <p className="dim">Counted in touchdowns. The sim doesn’t record kicks.</p>}<div className="row"><button className="btn" onClick={() => onIndex(1 - index)}>Watch the other match</button><button className="btn light" onClick={onClose}>Back to the league</button></div></div>}
      {ready === 1 && <div className="ctl"><div className="dots">{r.moments.map((m, i) => <button key={i} aria-label={`Moment ${i + 1}, ${m.clock}`} aria-current={i === at ? "step" : undefined} className={i < at ? "past" : ""} onClick={() => { setPaused(false); jump.current(i); }}><i /></button>)}</div><div className="btns"><button className="x" aria-label="Previous moment" onClick={() => { setPaused(false); jump.current(at - 1); }}><Icon d="M18 5L8 12l10 7zM6 5v14" /></button><button className="x" aria-label={paused ? "Play" : "Pause"} onClick={() => { if (over) { setPaused(false); jump.current(0); } else setPaused(!paused); }}><Icon d={paused ? "M7 4l13 8-13 8z" : "M8 5v14M16 5v14"} /></button><button className="x" aria-label="Next moment" disabled={at === r.moments.length - 1} onClick={() => { setPaused(false); jump.current(at + 1); }}><Icon d="M6 5l10 7-10 7zM18 5v14" /></button><button className="btn small alt" aria-pressed={fast} onClick={() => setFast(!fast)}>{fast ? "2× speed" : "1× speed"}</button><button className="btn small alt" aria-pressed={meter} onClick={() => { setMeter(!meter); try { localStorage.setItem("meter", meter ? "" : "1"); } catch { /* only not remembered */ } }}>Frame rate</button></div></div>}
      {meter && ready === 1 && <Meter pulse={pulse.current} show={() => show.current} />}
      {ready < 1 && <div className="over"><h2>{failed ? "Can’t show this match" : "Players in the tunnel"}</h2>{failed ? <><p>{failed}</p><button className="btn light" onClick={onClose}>Back to the league</button></> : <><div className="load"><i style={{ width: `${8 + ready * 92}%` }} /></div><p className="dim slow">The connection is slow. The match starts as soon as the first film is here.</p></>}</div>}
    </div>
  );
}
