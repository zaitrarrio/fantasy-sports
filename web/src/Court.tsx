import { actionPhoto } from "./lib/portraits";
import { FILMS, filmUrl } from "./lib/films";
import { basketball, possessionSeconds } from "./watch/hoops";
import { useRef, useEffect, useState } from "react";
import type { Possession } from "../../sim/src/basketball";
import * as L from "./lib/league";
import { Sheet, Close, full, last } from "./ui";
import "./court.css";

const period = (n: number) => (n <= 4 ? "Q" + n : "OT" + (n - 4));
function describe(p: Possession) {
  const made = p.outcome === "two" || p.outcome === "three";
  const name = full(p.shooter);
  if (made)
    return (
      name +
      " scores " +
      p.distance +
      (p.helper ? " · Assist by " + last(p.helper) : "")
    );
  if (p.outcome === "steal")
    return full(p.defender!) + " strips " + last(p.shooter);
  if (p.outcome === "turnover") return name + " turns it over";
  return (
    (p.outcome === "block"
      ? full(p.defender!) + " blocks " + last(p.shooter)
      : name + " misses") +
    " · " +
    last(p.rebound!) +
    " rebounds"
  );
}
export default function Court({
  l,
  week,
  index,
  onIndex,
  onClose,
}: {
  l: L.League;
  week: number;
  index: number;
  onIndex: (n: number) => void;
  onClose: () => void;
}) {
  const result = L.weekResults(l.sport, l.seed, week).results[index],
    plays = result.plays!;
  const [i, seek] = useState(0),
    [playing, run] = useState(true),
    [speed, setSpeed] = useState(1);
  const p = plays[i],
    clubs = [result.home, result.away].map(
      (t) => L.clubById.get(t.teamId)!.name,
    );
  const act = p.outcome === "two" || p.outcome === "three" ? p.outcome : null;
  const film = act && FILMS[p.shooter]?.[act];
  const canvas = useRef<HTMLCanvasElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [factory, setFactory] =
    useState<Awaited<ReturnType<typeof basketball>>>();
  const [error, setError] = useState(false);
  const [highlight, setHighlight] = useState(false);
  const [finished, finish] = useState(false);
  const end = finished && i === plays.length - 1;
  const clock = useRef(0);
  const draw = useRef<ReturnType<NonNullable<typeof factory>> | null>(null);
  useEffect(() => {
    let active = true;
    basketball(result.home, result.away)
      .then((f) => {
        if (active) setFactory(() => f);
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [result]);
  useEffect(() => {
    setHighlight(false);
    clock.current = 0;
    if (!factory) return;
    draw.current = factory(p);
    draw.current(canvas.current!.getContext("2d")!, 0);
    canvas.current!.dataset.ready = "true";
  }, [factory, p, i]);
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    v.playbackRate = speed;
    if (!playing) v.pause();
    else void v.play().catch(() => {});
  }, [playing, highlight, speed]);
  useEffect(() => {
    if (!factory || !playing || end) return;
    let frame = 0,
      then = performance.now();
    const tick = (now: number) => {
      clock.current += Math.min(0.1, (now - then) / 1000) * speed;
      then = now;
      const t = clock.current;
      if (t < possessionSeconds(p))
        draw.current!(canvas.current!.getContext("2d")!, t);
      else if (film && t < possessionSeconds(p) + film.secs) setHighlight(true);
      else {
        setHighlight(false);
        if (i === plays.length - 1) finish(true);
        else seek(i + 1);
        return;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [factory, playing, end, speed, i, film, plays.length]);
  const jump = (n: number) => {
    run(false);
    finish(n === plays.length - 1);
    seek(n);
  };
  return (
    <Sheet label="Basketball replay" onClose={onClose}>
      <div className="court basketball">
        <div className="between">
          <button onClick={() => onIndex(1 - index)}>Other match</button>
          <b>
            {end
              ? "Final"
              : period(p.period) +
                " · " +
                Math.floor(p.seconds / 60) +
                ":" +
                String(p.seconds % 60).padStart(2, "0")}
          </b>
          <Close onClick={onClose} />
        </div>
        <div className="scoreline">
          {clubs.map((c, s) => (
            <span key={c}>
              {c}
              <b className="hd">{p.score[s]}</b>
            </span>
          ))}
        </div>
        {error && (
          <p role="alert">
            The player footage failed to load. Reopen this match to retry.
          </p>
        )}
        <canvas
          ref={canvas}
          width={960}
          height={540}
          hidden={highlight}
          aria-label={describe(p)}
        />
        {film && act && highlight && !end && (
          <video
            style={{ width: "100%", maxHeight: "35vh" }}
            key={i}
            ref={video}
            muted
            playsInline
            poster={actionPhoto(p.shooter, act)}
            src={filmUrl(p.shooter, act)}
          />
        )}
        <b>{describe(p)}</b>
        <div className="credits">
          {p.credits.map(([id, points]) => (
            <span
              key={id}
              style={{
                color: l.history[week - 1].lineups.me.includes(id)
                  ? "#bcfa55"
                  : undefined,
              }}
            >
              {last(id)} {points > 0 ? "+" : ""}
              {points} FP
            </span>
          ))}
        </div>
        <input
          type="range"
          min={0}
          max={plays.length - 1}
          value={i}
          aria-label="Possession"
          onChange={(e) => jump(+e.target.value)}
        />
        <div className="between">
          {plays.map((play, n) =>
            !n || play.period !== plays[n - 1].period ? (
              <button key={n} onClick={() => jump(n)}>
                {period(play.period)}
              </button>
            ) : null,
          )}
          <button onClick={() => jump(plays.length - 1)}>Final</button>
        </div>
        <div className="between">
          <button disabled={!i} onClick={() => jump(i - 1)}>
            Prev
          </button>
          <button
            className="btn"
            onClick={() => {
              if (end) {
                finish(false);
                seek(0);
              }
              run(end || !playing);
            }}
          >
            {end ? "Replay" : playing ? "Pause" : "Play"}
          </button>
          <button disabled={end} onClick={() => jump(i + 1)}>
            Next
          </button>
          <button onClick={() => setSpeed(speed === 4 ? 1 : speed * 2)}>
            {speed}×
          </button>
        </div>
        {end &&
          [result.home, result.away].map((team, s) => (
            <section key={team.teamId}>
              <h3>{clubs[s]}</h3>
              <table>
                <thead>
                  <tr>
                    {[
                      "Player",
                      "PTS",
                      "REB",
                      "AST",
                      "STL",
                      "BLK",
                      "TO",
                      "FP",
                    ].map((h) => (
                      <th key={h}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {team.athletes.map((a) => (
                    <tr key={a.athleteId}>
                      <td>{last(a.athleteId)}</td>
                      {Object.keys(L.HOOPS_POINTS).map((k) => (
                        <td key={k}>{a.stats[k]}</td>
                      ))}
                      <td>{L.fmt(a.fp)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          ))}
      </div>
    </Sheet>
  );
}
