import { kitAtlas, type Graph } from "./teamGraph.ts";
export const pilotIds = ["grid-0", "rose", "hoop-0"];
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
] as const;
export type Action = (typeof actions)[number];
export const runRows = [2, 3, 13, 14];
export const pilotCols = 24,
  pilotWidth = 168,
  pilotHeight = 196;
export const durations = [2.6, 1.65, 1.65, 1.9, 1.55, 1.75, 1.65, 1.65, 1.95];
const src = (id: string, pilot: boolean) =>
  "./motions/" + (pilot ? "pilot" : "players") + "/" + id + ".webp";
export function playerEdges(graph: Graph, id: string) {
  for (const clip of graph.clips) {
    if (runRows.includes(clip.row)) {
      clip.src = src(id, false);
      clip.page = [108, 126];
    }
  }
  if (!pilotIds.includes(id)) return;
  for (const [row, name] of actions.entries()) {
    graph.clips.push({
      id: id + "/pilot/" + name,
      src: src(id, true),
      in: "ready",
      out: "ready",
      frames: pilotCols,
      tags: ["personal", name],
      row,
      reverse: false,
      duration: durations[row],
      at: Array.from({ length: pilotCols }, (_, i) => i),
      view: 55,
      ppm: 75,
      page: [pilotWidth, pilotHeight],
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
async function load(id: string, pilot: boolean) {
  const img = new Image();
  img.src = src(id, pilot);
  await img.decode();
  const expected = pilot
    ? [pilotCols * pilotWidth, actions.length * pilotHeight]
    : [108 * 16, 126 * 4];
  if (img.width !== expected[0] || img.height !== expected[1])
    throw Error("Invalid footage for " + id);
  return img;
}
export async function footage(id: string, colour: string, pilot = false) {
  return kitAtlas(await load(id, pilot), colour);
}
export async function loadCastFilms(ids: string[]) {
  const images = new Map<string, HTMLImageElement>();
  const open = async (id: string, pilot = false) => {
    try {
      images.set(id + (pilot ? "-pilot" : ""), await load(id, pilot));
    } catch {
      console.warn("Using team footage for", id);
    }
  };
  await Promise.all(
    ids
      .filter(Boolean)
      .flatMap((id) =>
        pilotIds.includes(id) ? [open(id), open(id, true)] : [open(id)],
      ),
  );
  return images;
}

// Match the wide retakes to the ready pose at the same physical height.
export function takeScale(id: string, row: number) {
  if (row === 6) return id === "grid-0" ? 1.333 : id === "rose" ? 1.351 : 1.462;
  return row === 8 && id === "hoop-0" ? 1.347 : 1;
}
export function shotProgress(t: number, release: number) {
  return t < release
    ? (((t - 1.03) / (release - 1.03)) * 9) / 23
    : (10 + (13 * (t - release)) / (2.19 - release)) / 23;
}
