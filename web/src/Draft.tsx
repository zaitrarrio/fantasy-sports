import { useWatchlist } from "./lib/watchlist";
import { useLayoutEffect, useRef, useMemo, useState } from "react";
import * as L from "./lib/league.ts";
import { AthleteRow, full, photo, thumb } from "./ui.tsx";

export function Draft({
  l,
  set,
  open,
}: {
  l: L.League;
  set: (l: L.League) => void;
  open: (id: string) => void;
}) {
  const saved = useWatchlist();
  const [filter, setFilter] = useState("All"),
    turn = L.onClock(l),
    n = l.picks.length,
    lastPick = l.picks[n - 1];
  const pendingPick = useRef<number | undefined>(undefined);
  useLayoutEffect(() => {
    if (!turn || turn === "me") return;
    pendingPick.current = window.setTimeout(() => set(L.pick(l, L.autoPick(l, turn))), 750);
    return () => clearTimeout(pendingPick.current);
  }, [l, turn, set]);
  const f = L.form(l),
    board = useMemo(
      () => L.freeAgents(l).sort((a, b) => f.get(b)!.avg - f.get(a)!.avg),
      [l, f],
    );
  const why = new Map(board.map((id) => [id, L.pickProblem(l, "me", id)]));
  const shown = board
    .filter(
      (id) =>
        filter === "All" ||
        (filter === "Watchlist" && saved.includes(id)) ||
        L.pos(id) === filter,
    )
    .sort((a, b) => Number(!!why.get(a)) - Number(!!why.get(b)));
  const slots = L.bestLineup(l.sport, l.rosters.me, (id) => f.get(id)!.avg),
    bench = l.rosters.me.find((id) => !slots.includes(id));
  const lastOwner = lastPick ? L.rosterOwner(l, lastPick)! : null;
  const finish = () => {
    // The draft can stay mounted while the season module downloads.
    clearTimeout(pendingPick.current);
    let x = l;
    while (L.onClock(x)) x = L.pick(x, L.autoPick(x, L.onClock(x)!));
    set(x);
  };
  return (
    <main>
      <div className="clock">
        <span>
          <img
            src={photo(lastPick ?? (l.sport === "soccer" ? "okafor" : "rose"))}
            alt=""
          />
        </span>
        <div aria-live="polite">
          <h2>
            {turn === "me"
              ? "Your pick"
              : `${L.teamName(l, turn!)} on the clock`}
          </h2>
          <p>
            {lastPick
              ? `${L.teamName(l, lastOwner!)} took ${full(lastPick)}`
              : "Four teams, six athletes each"}
          </p>
          <p className="dim">
            Round {Math.floor(n / 4) + 1} of {L.ROSTER}, pick {n + 1} of{" "}
            {L.TOTAL_PICKS}
          </p>
        </div>
      </div>
      <div className="need">
        {L.SLOTS[l.sport].map((s, i) => (
          <span key={s.label} className={slots[i] ? "full" : ""}>
            {slots[i] ? (
              <img
                src={thumb(slots[i]!)}
                alt={`${s.label}: ${full(slots[i]!)}`}
              />
            ) : (
              s.label
            )}
          </span>
        ))}
        <span className={bench ? "full" : ""}>
          {bench ? (
            <img src={thumb(bench)} alt={`Bench: ${full(bench)}`} />
          ) : (
            "Bench"
          )}
        </span>
      </div>
      <div className="stack">
        <div className="chips" role="group" aria-label="Position">
          {["All", ...L.positions(l.sport), "Watchlist"].map((p) => (
            <button
              key={p}
              aria-pressed={filter === p}
              onClick={() => setFilter(p)}
            >
              {p}
            </button>
          ))}
        </div>
        <p className="dim" style={{ fontSize: 15 }}>
          Averages come from eight preseason matches.
        </p>
        {!shown.length && <p>No available players in this filter.</p>}
        <div className="list">
          {shown.map((id) => (
            <AthleteRow
              key={id}
              l={l}
              id={id}
              onOpen={() => open(id)}
              sub={why.get(id) ?? undefined}
              action={
                <button
                  className="btn small"
                  aria-label={`Draft ${full(id)}`}
                  disabled={turn !== "me" || !!why.get(id)}
                  onClick={() => set(L.pick(l, id))}
                >
                  Draft
                </button>
              }
            />
          ))}
        </div>
        <button className="btn alt" onClick={finish}>
          Finish the draft for me
        </button>
      </div>
    </main>
  );
}
