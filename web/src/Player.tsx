import { PlayerMedia } from "./PlayerMedia";
import { useState } from "react";
import * as L from "./lib/league.ts";
import { bestFilm } from "./lib/films.ts";
import { AthleteRow, Close, Opponent, Sheet, clubOf, full, last, photo } from "./ui.tsx";

/** Athlete profile, with whichever roster moves make sense for her right now. */
export function Player({ l, id, set, onClose }: { l: L.League; id: string; set: (l: L.League) => void; onClose: () => void }) {
  const [mode, setMode] = useState<"" | "sign" | "trade" | "done">(""), [msg, setMsg] = useState("");
  const a = L.byId.get(id)!, f = L.form(l).get(id)!, club = clubOf(id), owner = L.rosterOwner(l, id), film = bestFilm(id), wk = L.week(l);
  const out = l.phase === "season" ? L.outs(l.sport, l.seed, wk).get(id) : undefined, played = l.history.length;
  const latest = played ? L.lineOf(l, played, id) : null, top = Math.max(...f.season.map((s) => s.fp ?? 0), 1);
  const draftTurn = l.phase === "draft" && L.onClock(l) === "me", blocked = draftTurn ? L.pickProblem(l, "me", id) : null;
  const hits = (l.sport==="basketball"?{PG:"Assists and steals",SG:"Scoring and steals",SF:"Scoring and rebounds",PF:"Rebounds and blocks",C:"Blocks and rebounds"}: L.leagues[l.sport].game === "football" ? { QB: "Passing yards and touchdowns", RB: "Rushing yards, catches and touchdowns", WR: "A point a catch, plus yards and touchdowns", TE: "A point a catch, plus yards and touchdowns", LB: "Tackles first, then sacks and turnovers", DL: "Sacks count double a tackle" } : { GK: "Clean sheets and saves", DF: "Clean sheets, and six for a goal", MF: "Five for a goal, three for an assist", FWD: "Goals and assists" }) as Record<string, string>;
  return (
    <Sheet onClose={onClose} label={a.fullName}>
      <div className={l.sport}>
        {a.league === "gridiron" || a.league === "basketball" ? <PlayerMedia key={a.id} id={id} onClose={onClose} /> : (<div className="face">{film ? <video src={film.src} style={{ objectPosition: `50% ${film.y}%` }} poster={photo(id)} autoPlay loop muted playsInline aria-label={`Film of ${a.fullName}`} /> : <img src={photo(id)} alt={`${a.fullName} in ${club.name} kit`} />}<span className="ill">{film ? "Generated film" : "Illustration"}</span><Close onClick={onClose} /><h2>{a.fullName}</h2></div>)}
        <div className="body">
          <div><p style={{ fontSize: 18 }}>{a.hook}.</p><p className="dim">{L.pos(id)}, number {a.number}, {club.name}. {owner ? L.teamName(l, owner) : l.phase === "draft" ? "Available to draft" : "Free agent"}</p></div>
          {out && <p className="note">Out with a {out.reason.toLowerCase()} problem, back in week {out.until + 1}</p>}
          {mode === "" && <div className="row">
            {draftTurn && !owner && <button className="btn wide" disabled={!!blocked} onClick={() => { set(L.pick(l, id)); onClose(); }}>{blocked ?? `Draft ${last(id)}`}</button>}
            {l.phase === "season" && !owner && <button className="btn wide" onClick={() => setMode("sign")}>Sign player</button>}
            {l.phase === "season" && owner && owner !== "me" && <button className="btn wide" onClick={() => setMode("trade")}>Offer a trade</button>}
          </div>}
          {mode === "done" && <p className="note">{msg}</p>}
          {(mode === "sign" || mode === "trade") && <section>
            <h3>{mode === "sign" ? "Who makes way?" : `Who do you offer ${L.teamName(l, owner!)}?`}</h3>
            {msg && <p className="note" style={{ marginTop: 10 }} role="status">{msg}</p>}
            <div className="list">{l.rosters.me.map((mine) => {
              const why = mode === "sign" ? L.signProblem(l, id, mine) : null;
              return <AthleteRow key={mine} l={l} id={mine} onOpen={() => {}} sub={why ?? undefined} action={<button className="btn small" disabled={!!why} onClick={() => {
                if (mode === "sign") { set(L.sign(l, id, mine)); setMsg(`${full(id)} joins ${l.teamName}. ${full(mine)} is released.`); setMode("done"); return; }
                const r = L.tradeReply(l, mine, id); if (r.ok) { set(L.trade(l, mine, id)); setMsg(`${r.why}. ${full(id)} joins ${l.teamName}.`); setMode("done"); } else setMsg(`${r.why}.`);
              }}>{mode === "sign" ? "Release" : "Offer"}</button>} />;
            })}</div>
            <button className="btn alt wide" style={{ marginTop: 12 }} onClick={() => { setMode(""); setMsg(""); }}>Cancel</button>
          </section>}
          <div className="trio"><div><b>{L.fmt(f.avg)}</b><span>Average points</span></div><div><b>{f.seasonAvg === null ? "–" : L.fmt(f.seasonAvg)}</b><span>This season</span></div><div><b>{L.fmt(f.best)}</b><span>{f.games ? "Season best" : "Preseason best"}</span></div></div>
          {played > 0 && <section className="stack"><h3>Points by week</h3><div className="bars">{f.season.map((s) => <div key={s.week} className={(s.fp ?? 0) < 0 ? "neg" : ""}><span>{s.fp === null ? "–" : Math.round(s.fp)}</span><i style={{ height: `${Math.max(0, (s.fp ?? 0) / top) * 72}px` }} /><span>{s.week}</span></div>)}</div></section>}
          {played > 0 && <section className="stack"><h3>Week {played}</h3>{latest ? <dl className="kv" style={{ margin: 0 }}>{L.breakdown(id, latest).map((b) => <div key={b.label}><dt>{b.label}</dt><dd>{b.points > 0 ? "+" : "−"}{L.fmt(Math.abs(b.points))}</dd></div>)}<div><dt>Total</dt><dd>{L.fmt(latest.fp)}</dd></div></dl> : <p className="dim">Sidelined this week.</p>}</section>}
          <dl className="kv" style={{ margin: 0 }}>
            {l.phase === "season" && <div><dt>Week {wk}</dt><dd><Opponent l={l} id={id} /></dd></div>}
            <div><dt>Scores from</dt><dd>{hits[L.pos(id)]}</dd></div>
            <div><dt>Club style</dt><dd>{club.style}</dd></div>
          </dl>
        </div>
      </div>
    </Sheet>
  );
}
