// Filmed cutaways: short clips of an athlete, generated from her own portrait (tools/film), that take over from the 3D view at the moment that matters.
import approved from "./approved.json" with {type:"json"};
import type { Highlight } from "./highlights.ts";
import type { Scene, Seg } from "../watch/plays.ts";

export type Act = "strike" | "celebrate" | "save" | "run" | "throw" | "hit" | "two" | "three";
/** secs: length. know: when the outcome is clear, in seconds from the start. y: how far down the frame her profile crops, in percent. */
export interface Film { secs: number; know: number; y: number }
export const FILMS: Record<string, Partial<Record<Act, Film>>> = {
  ...approved,
  okafor: { strike: { secs: 1.55, know: 1.4, y: 10 }, celebrate: { secs: 2.9, know: 0, y: 20 } },
  brenner: { save: { secs: 2.6, know: 0.9, y: 60 } },
  rose: { run: { secs: 3.9, know: 0, y: 8 } },
};
export const filmUrl = (id: string, act: Act) => `./films/${id}-${act}.mp4`;
/** The film that shows an athlete best, for her profile. */
export const bestFilm = (id: string): { src: string; y: number } | null => { const f = FILMS[id]; if (!f) return null; const act = (["celebrate", "run", "two", "three", "save", "hit", "throw", "strike"] as Act[]).find((a) => f[a])!; return { src: filmUrl(id, act), y: f[act]!.y }; };

/** Which films a moment calls for, in order. */
export function filmsFor(h: Highlight): { src: string; film: Film; act: Act }[] {
  const pick = (id: string | undefined, ...acts: Act[]) => (id ? acts.flatMap((act) => { const film = FILMS[id]?.[act]; return film ? [{ src: filmUrl(id, act), film, act }] : []; }) : []);
  if (h.kind === "goal") return pick(h.who, "strike", "celebrate");
  if (h.kind === "save") return pick(h.who, "save");
  if (h.kind === "sack" || h.kind === "fumble" || h.kind === "interception") return pick(h.who, "hit", "celebrate");
  if (h.kind === "catch" || h.kind === "run") return [...pick(h.from, "throw"), ...pick(h.who, "run"), ...(h.touchdown ? pick(h.who, "celebrate") : [])];
  return [];
}
/** The build-up stays in 3D; the films take over just before the finish and replace the 3D close-ups. Without films the scene is returned as it was. */
export function withFilms(s: Scene, h: Highlight, list = filmsFor(h)): Scene {
  if (!list.length) return s; const shot = ["strike", "save"].includes(list[0].act), lead = { ...s.segs[0], to: shot ? Math.max(s.segs[0].from + 1, s.hit - (h.kind === "goal" ? 0.95 : 0.6)) : s.segs[0].to };
  return { ...s, segs: [lead, ...list.map(({ src, film }): Seg => ({ from: 0, to: film.secs, rate: 1, cam: "close", film: { src, know: film.know } }))] };
}
