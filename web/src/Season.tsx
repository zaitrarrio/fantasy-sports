import { useEffect, useState } from "react";
import { reel } from "./lib/highlights.ts";
import { lazy, Suspense } from "react";
const Court=lazy(()=>import("./Court"))
const Watch = lazy(() => import("./Watch.tsx").then(m => ({default: m.Watch})));
import * as L from "./lib/league.ts";
import { AthleteRow, Opponent, full, last, photo, thumb } from "./ui.tsx";

type P = { l: L.League; set: (l: L.League) => void; open: (id: string) => void };
const ord = (n: number) => ["1st", "2nd", "3rd", "4th"][n - 1];

export function Matchup({ l, set, open, go }: P & { go: (t: string) => void }) {
  const Viewer=l.sport==="basketball"?Court:Watch;
  const played = l.history.length, next = l.phase === "season" ? L.week(l) : null;
  const [wk, setWk] = useState(next ?? played), [step, setStep] = useState(99), [watching, setWatching] = useState<number | null>(null);
  /** Opens on the match with more of your starters in it. */
  const pickMatch = (w: number, five: (string | null)[]) => { const n = [0, 1].map((i) => { const f = L.weekResults(l.sport,l.seed,w).fx[i];const s=[...f.home.athletes,...f.away.athletes].map(a=>a.id); return five.filter((id) => id && s.includes(id)).length; }); return n[1] > n[0] ? 1 : 0; };
  const done = wk <= played, opp = L.opponentOf(l, wk), rec = l.history[wk - 1];
  useEffect(() => { if (step >= 5 || watching !== null) return; const t = setTimeout(() => setStep(step + 1), 900); return () => clearTimeout(t); }, [step, watching]);
  const mine = done ? rec.lineups.me : l.lineup, theirs = done ? rec.lineups[opp] : L.autoLineup(l, opp), live = done && step < 5, shown = done ? Math.min(step, 5) : 0;
  const part = (x: (string | null)[]) => L.totalOf(l, wk, x.slice(0, shown)), missing = L.outs(l.sport, l.seed, wk), hurt = !done && l.lineup.some((id) => !id || missing.has(id));
  const a = part(mine), b = part(theirs), final = wk === L.FINAL_WEEK, title = final ? (L.pairings(l, wk)[0].includes("me") ? "The final" : "Third-place match") : `Week ${wk}`;
  const crown = l.phase === "done" && !live ? L.champion(l) : null, star = crown ? [...(l.history[9].lineups[crown].filter(Boolean) as string[])].sort((x, y) => (L.lineOf(l, 10, y)?.fp ?? 0) - (L.lineOf(l, 10, x)?.fp ?? 0))[0] : null;
  const cell = (id: string | null, i: number) => {
    if (!id) return <button disabled><span /><span className="dim">Empty</span></button>;
    const r = done && i < shown ? L.lineOf(l, wk, id) : null, out = missing.has(id);
    const text = <span className={done && i >= shown ? "wait" : ""}><b>{last(id)}</b>{done && i < shown ? <><span className="num">{r ? L.fmt(r.fp) : "–"}</span><small>{r ? L.summary(id, r) : "Sidelined"}</small></> : <small>{out ? <span className="tag">Out</span> : done ? "To play" : <Opponent l={l} id={id} />}</small>}</span>;
    return { text, img: <img src={thumb(id)} alt="" />, id };
  };
  const side = (id: string | null, i: number, right: boolean) => { const c = cell(id, i); if (!("text" in c)) return c; return <button onClick={() => open(c.id)} aria-label={full(c.id)}>{right ? <>{c.text}{c.img}</> : <>{c.img}{c.text}</>}</button>; };
  return (
    <main>
      {watching !== null && done && <Suspense fallback={<p role="status">Loading match…</p>}><Viewer key={watching} l={l} week={wk} index={watching} onIndex={setWatching} onClose={() => setWatching(null)} /></Suspense>}
      {crown && star && <section className="champ"><img src={photo(star)} alt={full(star)} /><div><h1>{L.teamName(l, crown)} win the title</h1><p>{full(star)} led the way in the final with {L.fmt(L.lineOf(l, 10, star)!.fp)} points.</p></div></section>}
      <div className="chips" role="group" aria-label="Week">{Array.from({ length: l.phase === "done" ? 10 : L.week(l) }, (_, i) => i + 1).map((w) => <button key={w} aria-pressed={w === wk} ref={(e) => { if (e && w === wk && e.parentElement) e.parentElement.scrollLeft = e.offsetLeft - e.parentElement.offsetLeft - 120; }} onClick={() => { setWk(w); setStep(99); }}>{w === 10 ? "Final week" : `Week ${w}`}</button>)}</div>
      <div className="cols">
        <div className="stack">
          <h1>{title}</h1>
          <div className="board" aria-live="polite"><span className="hd">{l.teamName}</span><span className="mid">{done ? (live ? "In play" : a > b ? "You won" : a < b ? "You lost" : "Level") : "Not played"}</span><span className="hd">{L.teamName(l, opp)}</span><span className="num big">{done ? L.fmt(a) : "–"}</span><span /><span className="num big" style={{ textAlign: "right" }}>{done ? L.fmt(b) : "–"}</span></div>
          {!done && hurt && <div className="note"><span>Someone in your lineup can’t play.</span><button className="btn small light" onClick={() => set({ ...l, lineup: L.autoLineup(l, "me") })}>Use my best five</button></div>}
          {!done && <div className="stack"><button className="btn wide" onClick={() => { set(L.playWeek(l)); setStep(0); setWatching(pickMatch(wk, l.lineup)); }}>Watch {final ? "the final week" : `week ${wk}`}</button><button className="btn alt wide" onClick={() => { set(L.playWeek(l)); setStep(0); }}>Just show the scores</button></div>}
          {live && <button className="btn alt wide" onClick={() => setStep(99)}>Skip to the result</button>}
          {done && !live && next && wk === played && <button className="btn wide" onClick={() => { setWk(next); go("Team"); }}>Set your week {next} lineup</button>}
          <div>{L.SLOTS[l.sport].map((s, i) => <div className="duel" key={s.label}>{side(mine[i], i, false)}<span className="slot">{s.label}</span>{side(theirs[i], i, true)}</div>)}</div>
        </div>
        <div className="stack">
          {done && !live && <><h2>Watch the matches</h2>{[0, 1].map((i) => { const result=L.weekResults(l.sport,l.seed,wk).results[i]
 const m = result.plays ? {clubs:[result.home.teamId,result.away.teamId],final:result.plays.at(-1)!.score,moments:result.plays}:reel(l.sport, l.seed, wk, i); return <div className="vs" key={i}><span><b>{L.clubById.get(m.clubs[0])!.name} v {L.clubById.get(m.clubs[1])!.name}</b><br /><small className="dim">{m.final[0]}–{m.final[1]}{L.leagues[l.sport].game === "football" ? " in touchdowns" : ""}, {result.plays?result.plays.length+" possessions":(m.moments.length - 3)+" moments"}</small></span><button className="btn small" aria-label={`Watch ${L.clubById.get(m.clubs[0])!.name} against ${L.clubById.get(m.clubs[1])!.name}`} onClick={() => setWatching(i)}>Watch</button></div>; })}</>}
          {done && !live && l.sport === "soccer" && <><h2>Goals</h2><div className="goals">{L.matchFeeds(l, wk).map((m) => <div key={m.home.id}><div className="between"><b>{m.home.name}</b><span className="num" style={{ fontSize: 22 }}>{m.homeScore}–{m.awayScore}</span><b style={{ textAlign: "right" }}>{m.away.name}</b></div><ul>{m.goals.map((g) => <li key={g.sequence}>{g.minute}′ {full(g.athleteId!)}{g.assisterId ? `, from ${last(g.assisterId)}` : ""}</li>)}</ul></div>)}</div></>}
          {done && !live && l.sport !== "soccer" && <><h2>Top scorers</h2><div className="list">{[...L.weekResults(l.sport, l.seed, wk).lines.values()].sort((x, y) => y.fp - x.fp).slice(0, 5).map((r) => <AthleteRow key={r.athleteId} l={l} id={r.athleteId} onOpen={() => open(r.athleteId)} sub={L.summary(r.athleteId, r)} value={<span className="num">{L.fmt(r.fp)}</span>} />)}</div></>}
          {done && !live && <><h2>Other match</h2>{rec.pairs.filter((p) => !p.includes("me")).map(([x, y]) => <div className="between" key={x}><span>{L.teamName(l, x)}</span><span className="num" style={{ fontSize: 20, whiteSpace: "nowrap" }}>{L.fmt(rec.totals[x])} – {L.fmt(rec.totals[y])}</span><span style={{ textAlign: "right" }}>{L.teamName(l, y)}</span></div>)}</>}
          {!done && <><h2>Standings</h2><Table l={l} /></>}
        </div>
      </div>
    </main>
  );
}

export function Team({ l, set, open }: P) {
  const [sel, setSel] = useState<number | null>(null), missing = L.outs(l.sport, l.seed, L.week(l)), bench = l.rosters.me.filter((id) => !l.lineup.includes(id)), season = l.phase === "season";
  const slot = sel === null ? null : L.SLOTS[l.sport][sel], options = slot ? l.rosters.me.filter((id) => id !== l.lineup[sel!] && slot.accepts.includes(L.pos(id))) : [];
  const f = L.form(l);
  return (
    <main>
      <div className="between"><h1>{l.teamName}</h1>{season && <button className="btn small alt" onClick={() => { set({ ...l, lineup: L.autoLineup(l, "me") }); setSel(null); }}>Best five</button>}</div>
      <p className="dim">{season ? "Tap a starter to swap players or open a profile." : "Your squad at the end of the season."}</p>
      <div className="posters">{L.SLOTS[l.sport].map((s, i) => { const id = l.lineup[i], out = id && season && missing.has(id); return <button key={s.label} className={`poster ${out ? "out" : ""} ${sel === i ? "sel" : ""}`} aria-pressed={sel === i} onClick={() => (season ? setSel(sel === i ? null : i) : id && open(id))}>{id && <img src={photo(id)} alt="" />}<span className="slot">{s.label}</span>{out && <span className="tag">Out</span>}<span className="cap"><span className="hd">{id ? last(id) : "Empty"}</span>{id && <small>{L.fmt(f.get(id)!.avg)} avg</small>}</span></button>; })}</div>
      {slot && season ? <section className="stack"><div className="between"><h2>Change your {slot.label}</h2>{l.lineup[sel!] && <button className="btn small alt" onClick={() => open(l.lineup[sel!]!)}>{last(l.lineup[sel!]!)}’s profile</button>}</div>
        {options.length ? <div className="list">{options.map((id) => <AthleteRow key={id} l={l} id={id} onOpen={() => open(id)} sub={l.lineup.includes(id) ? "Starting elsewhere" : "Bench"} action={<button className="btn small" onClick={() => { set(L.setSlot(l, sel!, id)); setSel(null); }}>Start</button>} />)}</div> : <p className="dim">Nobody else on your squad plays here. Sign a free agent from Players.</p>}</section>
        : <section><h2>Bench</h2><div className="list">{bench.map((id) => <AthleteRow key={id} l={l} id={id} onOpen={() => open(id)} />)}</div></section>}
    </main>
  );
}

export function Players({ l, open }: P) {
  const [filter, setFilter] = useState("All"), [who, setWho] = useState<"Free agents" | "Everyone">("Free agents"), [q, setQ] = useState(""), f = L.form(l);
  const ids = (who === "Everyone" ? [...L.pool(l.sport)] : L.freeAgents(l)).filter((id) => (filter === "All" || L.pos(id) === filter) && `${full(id)} ${L.byId.get(id)!.club}`.toLowerCase().includes(q.trim().toLowerCase())).sort((a, b) => f.get(b)!.avg - f.get(a)!.avg);
  return (
    <main>
      <h1>Players</h1>
      <div className="stack">
        <div className="seg" role="group" aria-label="Show">{(["Free agents", "Everyone"] as const).map((w) => <button key={w} style={{ flex: 1, textAlign: "center" }} aria-pressed={who === w} onClick={() => setWho(w)}>{w}</button>)}</div>
        <label className="field">Find a player or club<input id="find" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" /></label>
        <div className="chips" role="group" aria-label="Position">{["All", ...L.positions(l.sport)].map((p) => <button key={p} aria-pressed={filter === p} onClick={() => setFilter(p)}>{p}</button>)}</div>
        <div className="list">{ids.map((id) => { const o = L.rosterOwner(l, id); return <AthleteRow key={id} l={l} id={id} onOpen={() => open(id)} sub={o ? L.teamName(l, o) : who === "Everyone" ? "Free agent" : undefined} action={<button className="btn small alt" onClick={() => open(id)} aria-label={`View ${full(id)}`}>{l.phase === "season" && o !== "me" ? (o ? "Trade" : "Sign") : "View"}</button>} />; })}</div>
        {!ids.length && <p className="dim">No players match. Try another position or clear the search.</p>}
      </div>
    </main>
  );
}

function Table({ l }: { l: L.League }) {
  return <table><thead><tr><th>Team</th><th>W</th><th>L</th>{L.standings(l).some((r) => r.t) && <th>T</th>}<th>For</th><th>Against</th></tr></thead><tbody>{L.standings(l).map((r, i, all) => <tr key={r.id} className={`${r.id === "me" ? "me" : ""} ${i === 2 ? "cut" : ""}`}><td>{L.teamName(l, r.id)}</td><td>{r.w}</td><td>{r.l}</td>{all.some((x) => x.t) && <td>{r.t}</td>}<td>{L.fmt(r.pf)}</td><td>{L.fmt(r.pa)}</td></tr>)}</tbody></table>;
}

export function LeagueTab({ l, set, open, restart }: P & { restart: () => void }) {
  const [ask, setAsk] = useState(false), [show, setShow] = useState<L.ManagerId>("siren"), rows = L.standings(l), place = rows.findIndex((r) => r.id === "me") + 1;
  return (
    <main>
      <h1>{l.phase === "done" ? `Finished ${ord(place)} in the table` : l.history.length ? `${ord(place)} after week ${l.history.length}` : "Season preview"}</h1>
      <div className="cols">
        <div className="stack">
          <Table l={l} /><p className="dim" style={{ fontSize: 15 }}>The top two after week 9 play the final. Points scored split level records.</p>
          <h2>Squads</h2><div className="chips" role="group" aria-label="Team">{L.MANAGERS.slice(1).map((m) => <button key={m.id} aria-pressed={show === m.id} onClick={() => setShow(m.id)}>{m.name}</button>)}</div>
          <div className="list">{l.rosters[show].map((id) => <AthleteRow key={id} l={l} id={id} onOpen={() => open(id)} />)}</div>
        </div>
        <div className="stack">
          <h2>Schedule</h2><table><tbody>{Array.from({ length: 9 }, (_, i) => i + 1).map((w) => { const o = L.opponentOf(l, w), r = l.history[w - 1]; return <tr key={w}><td>Week {w}</td><td style={{ textAlign: "left" }}>{L.teamName(l, o)}</td><td>{r ? `${r.totals.me > r.totals[o] ? "W" : r.totals.me < r.totals[o] ? "L" : "T"} ${L.fmt(r.totals.me)}–${L.fmt(r.totals[o])}` : ""}</td></tr>; })}<tr><td>Week 10</td><td style={{ textAlign: "left" }}>Final and third place</td><td /></tr></tbody></table>
          <h2>Transfers</h2>{l.moves.length ? <dl className="kv" style={{ margin: 0 }}>{l.moves.slice(0, 12).map((m, i) => <div key={i}><dt>{m.text}</dt><dd style={{ whiteSpace: "nowrap" }}>Wk {m.week}</dd></div>)}</dl> : <p className="dim">No moves yet. Rivals can make one signing each after every week.</p>}
          <label className="field">Team name<input id="team-name" maxLength={22} value={l.teamName} onChange={(e) => set({ ...l, teamName: e.target.value })} onBlur={() => l.teamName.trim() || set({ ...l, teamName: "Valkyrie XI" })} /></label>
          {ask ? <div className="note" style={{ display: "grid" }}><span>This erases your {L.title(l.sport).toLowerCase()} season, including its results.</span><div className="row"><button className="btn small light" onClick={restart}>Erase and restart</button><button className="btn small alt" onClick={() => setAsk(false)}>Keep playing</button></div></div> : <button className="btn alt" onClick={() => setAsk(true)}>Start a new season</button>}
        </div>
      </div>
    </main>
  );
}

export default function Season({tab,setTab,restart,...props}:P & {tab:string; setTab:(tab:string)=>void;restart:()=>void}){
 const {l}=props
 return <>        {tab === "Matchup" && <Matchup key={l.seed} {...props} go={setTab} />}{tab === "Team" && <Team key={l.seed} {...props} />}{tab === "Players" && <Players key={l.seed} {...props} />}{tab === "League" && <LeagueTab key={l.seed} {...props} restart={restart} />}</>
}
