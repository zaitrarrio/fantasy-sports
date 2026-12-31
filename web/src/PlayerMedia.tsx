import { useState } from "react";
import { FILMS, filmUrl } from "./lib/films";
import { actionPhoto } from "./lib/portraits";
import { Close, full, photo } from "./ui";

const labels = {
  throw: "Pass",
  run: "Run",
  two: "Layup",
  three: "Three-pointer",
};
type Play = keyof typeof labels;

export function PlayerMedia({
  id,
  onClose,
}: {
  id: string;
  onClose: () => void;
}) {
  const clips = (Object.keys(labels) as Play[]).filter(
    (act) => FILMS[id]?.[act],
  );
  const [view, setView] = useState<Play | "portrait" | "still">("portrait");
  const [failed, setFailed] = useState(false);
  const name = full(id);
  const choose = (next: typeof view) => {
    setFailed(false);
    setView(next);
  };
  return (
    <section className="player-media" aria-label={name + " media"}>
      <div className="player-stage">
        {view === "portrait" ? (
          <img className="studio" src={photo(id)} alt={name} />
        ) : view === "still" || failed ? (
          <img
            src={actionPhoto(id, view === "still" ? "run" : view)}
            alt={name + " in action"}
          />
        ) : (
          <video
            key={view}
            muted
            autoPlay
            playsInline
            controls
            onError={() => setFailed(true)}
            aria-label={name + " " + labels[view]}
            poster={actionPhoto(id, view)}
            src={filmUrl(id, view)}
          />
        )}
        <Close onClick={onClose} />
      </div>
      <div className="media-options">
        <button
          aria-pressed={view === "portrait"}
          onClick={() => choose("portrait")}
        >
          Portrait
        </button>
        {clips.map((act) => (
          <button
            key={act}
            aria-pressed={view === act}
            onClick={() => choose(act)}
          >
            {labels[act]}
          </button>
        ))}
        {!clips.length && (
          <button
            aria-pressed={view === "still"}
            onClick={() => choose("still")}
          >
            In action
          </button>
        )}
      </div>
      {failed && (
        <p role="status">Playback unavailable. Select the clip to retry.</p>
      )}
      <h2>{name}</h2>
    </section>
  );
}
