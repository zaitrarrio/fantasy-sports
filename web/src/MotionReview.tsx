import { useEffect, useRef, useState } from "react";
import { byId, clubByName } from "./lib/league.ts";
import {
  takeScale,
  castIds,
  durations as seconds,
  filmCols,
  filmWidth,
  filmHeight,
  footage,
} from "./watch/personal.ts";
import { kitOf } from "./watch/looks.ts";
import "./review.css";

const labels = [
  "Ready stance",
  "Brace",
  "Acceleration",
  "Lateral shuffle",
  "Chest catch",
  "Left cut",
  "Vertical jump",
  "Forward burst",
  "Pass / shot",
  "Right cut",
  "Rear view",
  "Tackle / steal",
  "Recovery",
  "Low catch",
  "Stiff arm / dribble",
  "Spin / crossover",
  "Fist pump",
  "Dance",
  "Sky point",
  "Flex",
  "Chest tap",
  "Bow",
];
const groups = [
  { name: "Movement", rows: [0, 2, 3, 5, 7, 9, 10] },
  { name: "Play", rows: [1, 4, 6, 8, 11, 12, 13, 14, 15] },
  { name: "Celebrations", rows: [16, 17, 18, 19, 20, 21] },
];
const divisions = ["gridiron", "football", "basketball"];
const options = divisions.map((d) =>
  castIds.filter((id) => byId.get(id)?.league === d),
);
const signatures = ["Overhand pass", "Overhand pass", "Jump shot"];

function Take({
  id,
  select,
  index,
  row,
  frame,
  away,
}: {
  id: string;
  select: (id: string) => void;
  index: number;
  row: number;
  frame: number;
  away: boolean;
}) {
  const a = byId.get(id)!,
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
    const scale = takeScale(id, row) / Math.max(takeScale(id, row), 1.2);
    ctx.drawImage(
      film,
      frame * filmWidth,
      row * filmHeight,
      filmWidth,
      filmHeight,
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
          #{a.number} · {a.position}
        </span>
        <select
          aria-label={divisions[index] + " player"}
          value={id}
          onChange={(e) => select(e.target.value)}
        >
          {options[index].map((value) => (
            <option key={value} value={value}>
              {byId.get(value)!.fullName}
            </option>
          ))}
        </select>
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
          <small>
            {["Men’s football", "Women’s football", "Men’s basketball"][index]}
          </small>
        </div>
      </footer>
    </article>
  );
}
export default function MotionReview() {
  const [ids, setIds] = useState(["grid-0", "rose", "hoop-0"]);
  const [row, choose] = useState(0),
    [away, change] = useState(false),
    [speed, rate] = useState(1),
    [playing, run] = useState(true),
    [frame, seek] = useState(0);
  const phase = useRef(0);
  const pick = (index: number) => {
    phase.current = 0;
    seek(0);
    choose(index);
  };
  const group = groups.find((g) => g.rows.includes(row))!;

  useEffect(() => {
    if (!playing) return;
    let last = performance.now(),
      raf = 0;
    const step = (now: number) => {
      phase.current =
        (phase.current +
          (Math.min(100, now - last) * speed) / 1000 / seconds[row]) %
        1;
      seek(Math.floor(phase.current * filmCols));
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
        <span>96 players · 22 motions</span>
      </header>
      <h1>Player movement</h1>
      <p>
        Choose a player from each division to compare their movement. Pause and
        drag to inspect a plant or release.
      </p>
      <div className="motion-groups">
        {groups.map((g) => (
          <button
            key={g.name}
            aria-pressed={group === g}
            onClick={() => pick(g.rows[0])}
          >
            {g.name}
          </button>
        ))}
      </div>
      <nav aria-label="Motion">
        {labels.map((name, i) => (
          <button
            key={name}
            aria-pressed={row === i}
            className={group.rows.includes(i) ? "" : "other-group"}
            onClick={() => pick(i)}
          >
            {name}
          </button>
        ))}
      </nav>
      <div className="review-grid">
        {ids.map((id, i) => (
          <Take
            id={id}
            select={(value) =>
              setIds(ids.map((prev, j) => (j === i ? value : prev)))
            }
            key={id}
            index={i}
            row={row}
            frame={frame}
            away={away}
          />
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
          max={filmCols - 1}
          value={frame}
          onChange={(e) => {
            run(false);
            phase.current = Number(e.target.value) / filmCols;
            seek(+e.target.value);
          }}
        />
        <span>
          {String(frame + 1).padStart(2, "0")} / {filmCols}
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
