import { useEffect, useRef, useState } from "react";
import { byId, clubByName } from "./lib/league.ts";
import {
  takeScale,
  pilotIds,
  durations as seconds,
  pilotCols,
  pilotWidth,
  pilotHeight,
  footage,
} from "./watch/personal.ts";
import { kitOf } from "./watch/looks.ts";
import "./review.css";

const labels = [
  "Ready stance",
  "Brace",
  "Acceleration",
  "Lateral shuffle",
  "High reach",
  "Change of direction",
  "Vertical jump",
  "Forward burst",
  "Signature move",
];
const roles = ["Quarterback", "Running back", "Point guard"];
const signatures = ["Overhand pass", "Stiff arm", "Jump shot"];

function Take({
  index,
  row,
  frame,
  away,
}: {
  index: number;
  row: number;
  frame: number;
  away: boolean;
}) {
  const id = pilotIds[index],
    a = byId.get(id)!,
    club = clubByName.get(a.club!)!;
  const canvas = useRef<HTMLCanvasElement>(null);
  const [film, setFilm] = useState<HTMLCanvasElement>();
  const [error, fail] = useState(false);
  useEffect(() => {
    let active = true;
    footage(id, kitOf(club.id, away).shirt, true)
      .then((img) => {
        if (active) setFilm(img);
      })
      .catch(() => {
        if (active) fail(true);
      });
    return () => {
      active = false;
    };
  }, [id, club, away]);
  useEffect(() => {
    if (!film || !canvas.current) return;
    const ctx = canvas.current.getContext("2d")!;
    ctx.clearRect(0, 0, 288, 336);
    const scale =
      takeScale(id, row) / (row === 6 ? 1.462 : row === 8 ? 1.347 : 1);
    ctx.drawImage(
      film,
      frame * pilotWidth,
      row * pilotHeight,
      pilotWidth,
      pilotHeight,
      144 * (1 - scale),
      331 * (1 - scale),
      288 * scale,
      336 * scale,
    );
  }, [film, row, frame, id]);
  return (
    <article>
      <header>
        <span>
          #{a.number} · {roles[index]}
        </span>
        <h2>{a.fullName}</h2>
      </header>
      <div className="review-stage">
        {error ? (
          <span>Film unavailable</span>
        ) : (
          <canvas
            width="288"
            height="336"
            ref={canvas}
            aria-label={a.fullName + " " + labels[row]}
          />
        )}
      </div>
      <footer>
        <img src={"./thumbs/" + id + ".webp"} alt="" />
        <div>
          {row === 8 ? signatures[index] : club.name}
          <small>{index === 2 ? "Basketball" : "American football"}</small>
        </div>
      </footer>
    </article>
  );
}
export default function MotionReview() {
  const [row, choose] = useState(0),
    [away, change] = useState(false),
    [speed, rate] = useState(1),
    [playing, run] = useState(true),
    [frame, seek] = useState(0);
  const phase = useRef(0);
  useEffect(() => {
    if (!playing) return;
    let last = performance.now(),
      raf = 0;
    const step = (now: number) => {
      phase.current =
        (phase.current +
          (Math.min(100, now - last) * speed) / 1000 / seconds[row]) %
        1;
      seek(Math.floor(phase.current * pilotCols));
      last = now;
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [speed, row, playing]);
  return (
    <main className="motion-review">
      <header>
        <a href="./?home">← Fantasy HQ</a>
        <span>Motion pilot &nbsp; / &nbsp; 01</span>
      </header>
      <h1>Player movement</h1>
      <p>
        Compare the three players at the same point in each take. Pause and drag
        to inspect a plant or release.
      </p>
      <nav>
        {labels.map((name, i) => (
          <button
            key={name}
            aria-pressed={row === i}
            onClick={() => {
              phase.current = 0;
              seek(0);
              choose(i);
            }}
          >
            {name}
          </button>
        ))}
      </nav>
      <div className="review-grid">
        {pilotIds.map((id, i) => (
          <Take key={id} index={i} row={row} frame={frame} away={away} />
        ))}
      </div>
      <div className="review-controls">
        <button onClick={() => run(!playing)}>
          {playing ? "Pause" : "Play"}
        </button>
        <input
          type="range"
          aria-label="Motion frame"
          min={0}
          max={pilotCols - 1}
          value={frame}
          onChange={(e) => {
            run(false);
            phase.current = Number(e.target.value) / pilotCols;
            seek(+e.target.value);
          }}
        />
        <span>
          {String(frame + 1).padStart(2, "0")} / {pilotCols}
        </span>
        <button
          onClick={() => rate(speed === 1 ? 0.5 : speed === 0.5 ? 0.25 : 1)}
        >
          {speed}×
        </button>
        <button onClick={() => change(!away)}>
          {away ? "Away" : "Home"} kits
        </button>
      </div>
    </main>
  );
}
