import { actionPhoto } from "./lib/portraits";
import { FILMS, filmUrl } from "./lib/films";
import { useEffect, useState } from "react";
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
function CourtMap({ play: p }: { play: Possession }) {
  const shot = p.outcome !== "steal" && p.outcome !== "turnover";
  const r = p.distance === 3 ? 164 : 95,
    x = 180 + Math.sin(p.angle * 1.25) * r,
    y = 36 + Math.cos(p.angle * 1.25) * r;
  const end =
    p.outcome === "block"
      ? [x * 0.6 + 72, y * 0.6 + 14]
      : p.outcome === "miss"
        ? [196, 42]
        : [180, 36];
  const path = shot
    ? "M" + x + " " + y + "L" + end.join(" ")
    : "M" + x + " " + y + "l25 12";
  return (
    <svg viewBox="0 0 360 234" aria-label="Half court play diagram" role="img">
      <defs>
        <pattern
          id="boards"
          width="32"
          height="12"
          patternUnits="userSpaceOnUse"
        >
          <rect width="32" height="12" fill="#754124" />
          <path d="M0 0H32" stroke="#874e2d" strokeWidth="2" />
        </pattern>
      </defs>
      <rect width="360" height="234" fill="url(#boards)" />
      <g stroke="#ffe1b7" strokeWidth="1.5" fill="none">
        <path d="M8 225V9H352V225ZM31 9V47A150 150 0 0 0 329 47V9" />
        <path d="M131 9V117H229V9" fill="#381f15" fillOpacity=".5" />
        <circle cx="180" cy="117" r="36" />
        <path d="M150 225a30 30 0 0 1 60 0M156 27h48" strokeWidth="3" />
        <circle cx="180" cy="36" r="8" stroke="#ff9e47" strokeWidth="4" />
      </g>
      <circle
        cx={x}
        cy={y}
        r="15"
        fill={p.side ? "#162e5a" : "#14161c"}
        stroke="white"
        strokeWidth="2"
      />
      <text x={x} y={y + 4} fill="white" fontSize="12" textAnchor="middle">
        {L.byId.get(p.shooter)?.number}
      </text>
      <path d={path} stroke="white" strokeWidth="2" strokeDasharray="4 4" />
      <circle
        key={path}
        r="7"
        fill="#ff9238"
        stroke="#301705"
        strokeWidth="1.6"
      >
        <animateMotion dur="0.75s" path={path} fill="freeze" />
        <animate attributeName="r" values="6;11;6" dur=".75s" />
      </circle>
    </svg>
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
  const duration = film ? film.secs * 1000 : 1800;
  const end = i === plays.length - 1;
  useEffect(() => {
    if (!playing || end) return;
    const timer = setTimeout(() => seek(i + 1), duration / speed);
    return () => clearTimeout(timer);
  }, [playing, i, speed, end, duration]);
  const jump = (n: number) => {
    run(false);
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
        {film && act && playing && !end ? (
          <video
            style={{ width: "100%", maxHeight: "35vh" }}
            key={i}
            autoPlay
            muted
            playsInline
            ref={(v) => {
              if (v) v.playbackRate = speed;
            }}
            poster={actionPhoto(p.shooter, act)}
            src={filmUrl(p.shooter, act)}
          />
        ) : (
          <CourtMap play={p} />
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
              if (end) seek(0);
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
