import { PlayerMedia } from "./PlayerMedia";
import { useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Bookmark,
  LayoutGrid,
  Users,
  Search,
  ChevronRight,
  HardDrive,
  Trophy,
} from "lucide-react";
import * as L from "./lib/league";
import { Sheet, Close, photo, full } from "./ui";
import { type Saves } from "./lib/store";
import { useWatchlist, toggle } from "./lib/watchlist";
import "./hub.css";

const sports = L.sports;
const ids = sports
  .flatMap((s) => L.pool(s))
  .sort((a, b) => full(a).localeCompare(full(b)));
const featured = ["ibarra", "grid-0", "voss", "hoop-0", "mensah"];

const pages = ["League hub", "Players", "Watchlist"] as const;
function Ball({ sport }: { sport: L.Sport }) {
  return (
    <svg
      width="26"
      height="26"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {sport === "basketball" ? (
        <>
          <circle cx="12" cy="12" r="10" />
          <path d="M2 12h20M12 2v20M5 5q9 7 0 14M19 5q-9 7 0 14" />
        </>
      ) : sport === "soccer" ? (
        <>
          <circle cx="12" cy="12" r="10" />
          <path fill="currentColor" d="M12 8l4 3-1.5 5h-5L8 11z" />
          <path d="M12 8V5l-3-2m3 2 3-2M8 11 5 10 4 6m1 4-3 3m14-2 3-1 1-4m-1 4 3 3M9 16l-2 3H5m2 0 2 2m6-5 2 3h2m-2 0-2 2" />
        </>
      ) : (
        <g transform="rotate(45 12 12)">
          <path d="M12 1Q25 12 12 23  -1 12 12 1Z" />
          <path d="M8 6h8M8 18h8M12 9v6M10 10h4m-4 2h4m-4 2h4" />
        </g>
      )}
    </svg>
  );
}
function status(s: L.Sport, l?: L.League) {
  if (!l) return L.pool(s).length + " players  ·  4 clubs";
  if (l.phase === "draft")
    return "Draft  ·  Pick " + (l.picks.length + 1) + " of " + L.TOTAL_PICKS;
  if (l.phase === "done") return L.teamName(l, L.champion(l)!) + " won";
  const r = L.standings(l).find((r) => r.id === "me")!;
  return "Week " + L.week(l) + "  ·  " + r.w + "W " + r.l + "L " + r.t + "T";
}
export function Hub({
  saves,
  enter,
}: {
  saves: Saves;
  enter: (s: L.Sport) => void;
}) {
  const [page, go] = useState<(typeof pages)[number]>("League hub"),
    [help, show] = useState(false),
    [selected, select] = useState(""),
    [query, search] = useState(""),
    [sport, filter] = useState("All sports");
  const saved = useWatchlist(),
    home = page === pages[0],
    a = L.byId.get(selected),
    league = sports.find((s) => L.pool(s).includes(selected));
  function change(p: typeof page) {
    go(p);
    search("");
    filter("All sports");
    window.scrollTo(0, 0);
  }
  const list = home
    ? featured
    : (page === "Watchlist" ? saved : ids).filter((id) => {
        const player = L.byId.get(id)!;
        return (
          (sport === "All sports" || sport === player.league) &&
          [full(id), player.club, L.pos(id)]
            .join(" ")
            .toLowerCase()
            .includes(query.trim().toLowerCase())
        );
      });
  return (
    <div className="hub">
      <header>
        <div className="wrap bar">
          <button className="brand hd" onClick={() => change(pages[0])}>
            <svg width="36" height="34" viewBox="0 0 36 34" fill="currentColor">
              <path d="M8 2H36L31 10H6zm-3 11h22l-5 8H3zm-3 11h12l-5 8H0z" />
            </svg>
            Fantasy<span>HQ</span>
          </button>
          <div className="links">
            {pages.map((p, i) => {
              const Icon = [LayoutGrid, Users, Bookmark][i];
              return (
                <button
                  key={p}
                  aria-current={page === p ? "page" : undefined}
                  onClick={() => change(p)}
                >
                  <Icon size={17} />
                  {p}
                </button>
              );
            })}
          </div>
          <button className="how" onClick={() => show(true)}>
            <BookOpen size={17} />
            How to play
          </button>
        </div>
      </header>
      <main className="wrap">
        <h1>{home ? "Choose your league" : page}</h1>
        {home ? (
          <>
            <div className="leagues">
              {sports.map((s) => {
                const l = saves[s];
                return (
                  <button
                    key={s}
                    className={"league " + s}
                    onClick={() => enter(s)}
                  >
                    <img
                      src={photo(L.leagues[s].cover)}
                      alt=""
                      fetchPriority="high"
                    />
                    <span className="sportLabel">
                      <Ball sport={s} />
                      {L.leagues[s].division}
                    </span>
                    <span className="hd">{L.SPORT_NAME[s]}</span>
                    {l && <b>{l.teamName}</b>}
                    <span className="meta">{status(s, l)}</span>
                    <span className="action">
                      {l ? "Continue" : "Start season"} <ArrowRight size={19} />
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="between spotlight">
              <h2>Featured players</h2>
              <button onClick={() => change("Players")}>
                View all players <ChevronRight size={17} />
              </button>
            </div>
          </>
        ) : (
          <div className="filters">
            <label>
              <Search size={18} />
              <input
                aria-label="Search players"
                placeholder="Search name, club or position"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
            </label>
            <select
              aria-label="Sport"
              value={sport}
              onChange={(e) => filter(e.target.value)}
            >
              <option>All sports</option>
              {sports.map((s) => (
                <option value={s} key={s}>
                  {L.title(s)}
                </option>
              ))}
            </select>
          </div>
        )}
        <div className={"gallery " + (home ? "featured" : "")}>
          {list.map((id, i) => {
            const s = L.byId.get(id)!.league,
              checked = saved.includes(id);
            return (
              <article key={id} className={s}>
                <button className="portrait" onClick={() => select(id)}>
                  <img
                    src={photo(id)}
                    loading={i >= 5 ? "lazy" : "eager"}
                    alt=""
                  />
                  <span>
                    <strong>{full(id)}</strong>
                    <small>
                      {L.title(s)} <em>·</em> {L.pos(id)}
                    </small>
                  </span>
                </button>
                <button
                  className="save"
                  aria-label={"Watchlist: " + full(id)}
                  aria-pressed={checked}
                  onClick={() => toggle(id)}
                >
                  <Bookmark
                    size={17}
                    fill={checked ? "currentColor" : "none"}
                  />
                </button>
              </article>
            );
          })}
        </div>
        {!list.length && (
          <div className="empty">
            {page === "Watchlist" && !saved.length ? (
              <>
                <p>Bookmark players to find them here and during your draft.</p>
                <button onClick={() => change("Players")}>
                  Browse players <ArrowRight size={16} />
                </button>
              </>
            ) : (
              "No players match your search."
            )}
          </div>
        )}
        <section className="between spotlight">
          <h2>Player movement</h2>
          <button onClick={()=>location.assign("?view=library#motion")}>Explore 96 players <ChevronRight size={17}/></button>
        </section>
        <footer>
          <HardDrive size={16} /> Saved on this device{" "}
          <span>Original athletes · Simulated matches · Free to play</span>
        </footer>
      </main>
      {help && (
        <Sheet label="How to play" onClose={() => show(false)}>
          <div className="body solo">
            <div className="between">
              <h2>How to play</h2>
              <Close onClick={() => show(false)} />
            </div>
            <h3>1. Pick a league</h3>
            <p>
              All four leagues have independent seasons. Switch between them at
              any time. Progress stays in this browser.
            </p>
            <h3>2. Draft six players</h3>
            <p>
              Face three computer managers. Pick order reverses each round.
              Bookmark favorites before the draft and use their preseason
              averages to compare them.
            </p>
            <h3>3. Set your five</h3>
            <p>
              Start five players and keep one on the bench. Check availability,
              sign free agents or offer trades before playing each week.
            </p>
            <h3>
              <Trophy size={18} /> Win the final
            </h3>
            <p>
              Outscore your opponent in head-to-head matchups. After nine weeks
              the top two teams play for the title.
            </p>
          </div>
        </Sheet>
      )}
      {a && league && (
        <Sheet label={a.fullName} onClose={() => select("")}>
          {a.league === "gridiron" || a.league === "basketball" ? (
            <PlayerMedia key={a.id} id={selected} onClose={() => select("")} />
          ) : (
            <div className="face">
              <img src={photo(selected)} alt="" />
              <Close onClick={() => select("")} />
              <h2>{a.fullName}</h2>
            </div>
          )}
          <div className="body solo">
            <b>
              {L.title(league)} · {a.club} · {L.pos(selected)} · #{a.number}
            </b>
            <p>{a.hook}.</p>
            <button className="btn alt" onClick={() => toggle(selected)}>
              {saved.includes(selected)
                ? "Remove from watchlist"
                : "Add to watchlist"}
            </button>
            <button
              className="btn primary"
              onClick={() => {
                select("");
                enter(league);
              }}
            >
              {saves[league] ? "Continue" : "Start"} {L.title(league)} season
            </button>
          </div>
        </Sheet>
      )}
    </div>
  );
}
