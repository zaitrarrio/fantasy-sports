import { Hub } from "./Hub";
import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import * as L from "./lib/league.ts";
import { useSaves } from "./lib/store.ts";
import { Close, Sheet } from "./ui.tsx";

const Draft = lazy(() => import("./Draft").then((m) => ({ default: m.Draft })));
const Player = lazy(() =>
  import("./Player").then((m) => ({ default: m.Player })),
);
const Season = lazy(() => import("./Season"));
const TABS = ["Matchup", "Team", "Players", "League"];
const newSeed = () => {
  const a = new Uint32Array(2);
  crypto.getRandomValues(a);
  return `${a[0].toString(36)}${a[1].toString(36)}`;
};

export default function App() {
  const [saves, update] = useSaves(),
    [sport, setSport] = useState<L.Sport | null>(null),
    [tab, setTab] = useState("Matchup"),
    [who, setWho] = useState<string | null>(null),
    [starting, setStarting] = useState<L.Sport | null>(null),
    [name, setName] = useState("Valkyrie XI"),
    [rules, setRules] = useState(false);
  const l = sport ? saves[sport] : undefined;
  const set = useCallback((x: L.League) => update(x.sport, () => x), [update]);
  useEffect(() => {
    scrollTo(0, 0);
  }, [sport, tab, l?.phase]);
  const enter = (s: L.Sport) => {
    setWho(null);
    setTab("Matchup");
    if (saves[s]) setSport(s);
    else {
      setName(L.leagues[s].team);
      setStarting(s);
    }
  };
  const start = starting && (
    <Sheet onClose={() => setStarting(null)} label="New season">
      <form
        className={`body solo ${starting}`}
        onSubmit={(e) => {
          e.preventDefault();
          update(starting, () => L.newLeague(starting, newSeed(), name));
          setSport(starting);
          setStarting(null);
        }}
      >
        <div className="between">
          <h2>{L.title(starting)}</h2>
          <Close onClick={() => setStarting(null)} />
        </div>
        <p>
          Draft six players against three rival managers, then start five each
          week: {L.SLOTS[starting].map((s) => s.label).join(", ")}. Nine weeks,
          then a final.
        </p>
        <label className="field">
          Team name
          <input
            id="new-team"
            maxLength={22}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <button className="btn wide">Start the draft</button>
      </form>
    </Sheet>
  );

  if (!sport || !l)
    return (
      <>
        <Hub saves={saves} enter={enter} />
        {start}
      </>
    );
  const props = { l, set, open: setWho };
  return (
    <div className={sport}>
      <div className="top">
        <div>
          <button
            className="hd"
            onClick={() => setSport(null)}
            aria-label="Home"
          >
            Fantasy HQ
          </button>
          <button className="btn small alt" onClick={() => setRules(true)}>
            Scoring
          </button>
          <select
            className="league-select"
            aria-label="League"
            value={sport}
            onChange={(e) => enter(e.target.value as L.Sport)}
          >
            {L.sports.map((s) => (
              <option value={s} key={s}>
                {L.title(s)}
              </option>
            ))}
          </select>
        </div>
      </div>
      <Suspense fallback={<main role="status">Loading league…</main>}>
        {l.phase === "draft" ? (
          <Draft key={l.seed} {...props} />
        ) : (
          <>
            <Season
              {...props}
              tab={tab}
              setTab={setTab}
              restart={() => {
                update(l.sport, () =>
                  L.newLeague(l.sport, newSeed(), l.teamName),
                );
                setTab("Matchup");
              }}
            />
            <nav aria-label="League sections">
              <div>
                {TABS.map((t) => (
                  <button
                    key={t}
                    aria-current={t === tab ? "page" : undefined}
                    onClick={() => setTab(t)}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </nav>
          </>
        )}
        {who && (
          <Player
            key={who}
            l={l}
            id={who}
            set={set}
            onClose={() => setWho(null)}
          />
        )}
      </Suspense>
      {start}
      {rules && (
        <Sheet onClose={() => setRules(false)} label="Scoring">
          <div className={`body solo ${sport}`}>
            <div className="between">
              <h2>{L.SPORT_NAME[sport]} scoring</h2>
              <Close onClick={() => setRules(false)} />
            </div>
            <dl className="kv" style={{ margin: 0 }}>
              {RULES[L.leagues[sport].game].map(([a, b]) => (
                <div key={a}>
                  <dt>{a}</dt>
                  <dd>{b}</dd>
                </div>
              ))}
            </dl>
          </div>
        </Sheet>
      )}
    </div>
  );
}
const RULES: Record<(typeof L.leagues)[L.Sport]["game"], [string, string][]> = {
  basketball: Object.entries(L.HOOPS_POINTS).map(([stat, value]) => [
    stat[0].toUpperCase() + stat.slice(1, -1),
    String(value),
  ]),
  soccer: [
    ["60 minutes or more", "2"],
    ["Under 60 minutes", "1"],
    ["Goal, forward", "4"],
    ["Goal, midfielder", "5"],
    ["Goal, defender or goalkeeper", "6"],
    ["Assist", "3"],
    ["Clean sheet, goalkeeper or defender", "4"],
    ["Clean sheet, midfielder", "1"],
    ["Every 3 saves", "1"],
    ["Every 2 conceded, goalkeeper or defender", "−1"],
    ["Yellow card", "−1"],
    ["Red card", "−3"],
  ],
  football: [
    ["25 passing yards", "1"],
    ["Passing touchdown", "4"],
    ["Interception thrown", "−2"],
    ["10 rushing or receiving yards", "1"],
    ["Catch", "1"],
    ["Rushing or receiving touchdown", "6"],
    ["Fumble lost", "−2"],
    ["Tackle", "1"],
    ["Sack", "2"],
    ["Interception caught", "3"],
    ["Fumble recovered", "2"],
    ["Defensive touchdown", "6"],
  ],
};
