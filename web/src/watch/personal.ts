import { kitAtlas, type Graph } from "./teamGraph.ts";
import { scales, props } from "./calibration.ts";
export const castIds = Object.keys(scales);
export const actions = [
  "ready",
  "brace",
  "drive",
  "shuffle",
  "reach",
  "cut",
  "rise",
  "burst",
  "action",
  "right",
  "back",
  "contact",
  "recover",
  "low",
  "carry",
  "cross",
  "pump",
  "dance",
  "sky",
  "flex",
  "heart",
  "bow",
] as const;
export type Action = (typeof actions)[number];
export const runRows = [2, 3, 13, 14];
export const filmCols = 24,
  filmWidth = 120,
  filmHeight = 140;
export const durations = [
  2.6, 1.65, 1.65, 1.9, 1.55, 1.75, 1.65, 1.65, 1.95, 1.75, 1.65, 1.55, 2, 1.55,
  1.8, 1.8, 2, 2.4, 2.1, 2, 2, 2.4,
];
const src = (id: string, season: boolean) =>
  "./motions/" + (season ? "season" : "players") + "/" + id + ".webp";
export function playerEdges(graph: Graph, id: string) {
  for (const clip of graph.clips) {
    if (runRows.includes(clip.row)) {
      clip.src = src(id, false);
      clip.page = [108, 126];
    }
  }
  if (!castIds.includes(id)) return;
  for (const [row, name] of actions.entries()) {
    graph.clips.push({
      id: id + "/season/" + name,
      src: src(id, true),
      in: "ready",
      out: "ready",
      frames: filmCols,
      tags: ["personal", name],
      row,
      reverse: false,
      duration: durations[row],
      at: Array.from({ length: filmCols }, (_, i) => i),
      view:
        name === "back"
          ? 160
          : name === "burst"
            ? 0
            : name === "drive"
              ? 90
              : 55,
      ppm: 75,
      page: [filmWidth, filmHeight],
      boxes: [],
    });
  }
}
export function take(graph: Graph, name: Action, progress: number) {
  const edge = graph.clips.find(
    (c) => c.tags[0] === "personal" && c.tags[1] === name,
  );
  if (!edge) return null;
  return {
    row: edge.row,
    frame:
      edge.at[
        Math.round(Math.max(0, Math.min(1, progress)) * (edge.frames - 1))
      ],
  };
}
async function load(id: string, season: boolean) {
  const img = new Image();
  img.src = src(id, season);
  await img.decode();
  const expected = season
    ? [filmCols * filmWidth, actions.length * filmHeight]
    : [108 * 16, 126 * 4];
  if (img.width !== expected[0] || img.height !== expected[1])
    throw Error("Invalid footage for " + id);
  return img;
}
export async function footage(id: string, colour: string, season = false) {
  return kitAtlas(await load(id, season), colour);
}
export async function loadCastFilms(ids: string[]) {
  const images = new Map<string, HTMLImageElement>();
  const open = async (id: string, season = false) => {
    try {
      images.set(id + (season ? "-season" : ""), await load(id, season));
    } catch {
      console.warn("Using team footage for", id);
    }
  };
  await Promise.all(
    ids
      .filter(Boolean)
      .flatMap((id) =>
        castIds.includes(id) ? [open(id), open(id, true)] : [open(id)],
      ),
  );
  return images;
}

// Each track has its own crop so raised arms fit without changing player size.
export function takeScale(id: string, row: number) {
  return scales[id]?.[row] ?? 1;
}
export const celebrations = [
  "pump",
  "dance",
  "sky",
  "flex",
  "heart",
  "bow",
] as const;
export function celebrate(seed: number, event: number) {
  return celebrations[
    (Math.floor(seed * 100) + Math.round(event)) % celebrations.length
  ];
}
export function inFilm(id: string, cell: { row: number; frame: number }) {
  return !!((props[id]?.[cell.row] ?? 0) & (1 << cell.frame));
}
// Align the final held frame with the start of simulated flight.
export function releaseProgress(id: string, u: number) {
  const bits = props[id]?.[actions.indexOf("action")] ?? 0;
  const release = bits ? (32 - Math.clz32(bits) - 0.5) / (filmCols - 1) : 0.5;
  return u < 0.5 ? u * 2 * release : release + (u - 0.5) * 2 * (1 - release);
}
export function shotProgress(t: number, release: number) {
  return t < release
    ? (0.5 * (t - 1.03)) / (release - 1.03)
    : 0.5 + (0.5 * (t - release)) / (2.19 - release);
}

// Keep only the currently playing strip dyed for each athlete.
export function stripReader(image: HTMLImageElement, colour: string) {
  let last = -1,
    strip: HTMLCanvasElement;
  let reflected = false;
  return (row: number, mirror = false) => {
    if (row !== last || mirror !== reflected) {
      reflected = mirror;
      strip = kitAtlas(image, colour, row * filmHeight, filmHeight, {
        width: filmWidth,
        mirror,
      });
      last = row;
    }
    return strip;
  };
}
