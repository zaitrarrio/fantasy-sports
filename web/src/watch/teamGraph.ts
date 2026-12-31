import {
  pick,
  route,
  validateManifest,
  type Manifest,
  type Clip,
} from "./clipgraph.js";

export type Division = "grid" | "women" | "hoop";
export type Pose =
  "ready" | "side" | "front" | "back" | "guard" | "load" | "down";
type Edge = Clip & { row: number; reverse: boolean; duration: number };
export type Graph = Manifest & { clips: Edge[] };
export const columns = 16,
  rows = 12,
  width = 192,
  height = 224;
export const sourceRows = [
  "idle",
  "side",
  "front",
  "back",
  "guard",
  "block",
  "start-side",
  "start-front",
  "start-back",
  "gather",
  "shoot",
  "fall",
] as const;

export function teamGraph(division: Division): Graph {
  const clips: Edge[] = [];
  const hubs: Record<string, unknown> = {};
  function add(
    name: (typeof sourceRows)[number],
    from: Pose,
    to: Pose,
    seconds: number,
    reverse = false,
    still = false,
  ) {
    const row = sourceRows.indexOf(name);
    hubs[from] = hubs[to] = {};
    clips.push({
      id:
        division +
        "/" +
        (still ? from + "-hold" : name) +
        (reverse ? "-reverse" : ""),
      src: "./motions/" + division + ".webp",
      in: from,
      out: to,
      frames: still ? 2 : columns,
      tags: from === to ? ["idle", from] : ["link", name],
      row,
      reverse,
      duration: seconds,
      at: still
        ? [15, 15]
        : Array.from({ length: columns }, (_, i) => (reverse ? 15 - i : i)),
      view: from === "back" ? 180 : from === "front" ? 0 : 90,
      ppm: 100,
      page: [width, height],
      boxes: [],
    });
  }
  function link(tag: (typeof sourceRows)[number], pose: Pose, seconds: number) {
    add(tag, "ready", pose, seconds);
    add(tag, pose, "ready", seconds, true);
  }
  add("idle", "ready", "ready", 1.8);
  for (const way of ["side", "front", "back"] as const) {
    add(way, way, way, 0.54);
    link(`start-${way}`, way, 0.22);
  }
  link("block", "guard", 0.24);
  add("guard", "guard", "guard", 0.95);
  add("gather", "ready", "load", 0.35);
  add("gather", "load", "load", 0.3, false, true);
  add("shoot", "load", "ready", 0.76);
  if (division !== "hoop") {
    link("fall", "down", 0.5);
    add("fall", "down", "down", 1, false, true);
  }
  const graph = {
    version: 1,
    fps: 24,
    width,
    height,
    start: "ready",
    hubs,
    clips,
  };
  const errors = validateManifest(graph);
  if (errors.length) throw Error(errors.join(", "));
  return graph;
}

export type Cell = { row: number; frame: number };
// Only change actions at a shared pose. Finish a link even if the target
// changes mid-step. Stride phase scales with distance travelled.
export class Motion {
  private edge: Edge;
  private elapsed = 0;
  private graph: Graph;
  constructor(graph: Graph, pose: Pose = "ready", phase = 0) {
    this.graph = graph;
    this.edge = this.idle(pose);
    this.elapsed = phase * this.edge.duration;
  }
  private idle(pose: string) {
    return pick(this.graph, "idle", pose, () => 0) as Edge;
  }
  private next(pose: Pose) {
    const path = route(this.graph, this.edge.out, pose);
    this.edge = (path?.[0] as Edge | undefined) ?? this.idle(this.edge.out);
    this.elapsed = 0;
  }
  step(pose: Pose, dt: number, pace = 1): Cell {
    let remaining = Math.max(0, dt);
    while (remaining > 0) {
      const c = this.edge;
      const loop = c.in === c.out;
      if (loop && pose !== c.out && (this.elapsed === 0 || c.frames === 2)) {
        this.next(pose);
        continue;
      }
      const running = loop && ["side", "front", "back"].includes(c.in);
      const rate =
        loop && pose !== c.out
          ? c.duration / 0.09
          : running
            ? Math.max(0.3, pace)
            : 1;
      const left = (c.duration - this.elapsed) / rate;
      if (remaining < left) {
        this.elapsed += remaining * rate;
        break;
      }
      remaining -= left;
      this.next(pose);
    }
    const e = this.edge;
    return {
      row: e.row,
      frame:
        e.at[
          Math.min(
            e.frames - 1,
            Math.floor((e.frames * this.elapsed) / e.duration),
          )
        ],
    };
  }
}

export async function loadMotion(division: Division) {
  const graph = teamGraph(division);
  const image = new Image();
  image.src = graph.clips[0].src;
  await image.decode();
  if (image.width !== width * columns || image.height !== height * rows)
    throw Error("Unexpected motion atlas dimensions");
  return { graph, image };
}

// Only saturated magenta fabric is dyed. Preserve the shadows in the cloth.
export function kitAtlas(image: HTMLImageElement, colour: string) {
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(image, 0, 0);
  const pixels = ctx.getImageData(0, 0, image.width, image.height);
  const d = pixels.data;
  const rgb = [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16));
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const red = d[i],
      green = d[i + 1],
      blue = d[i + 2];
    const strength = Math.min(
      1,
      (blue - green - 3) / 22,
      (red - green - 8) / 22,
    );
    if (strength <= 0) continue;
    const light = red / 215;
    for (let k = 0; k < 3; k++)
      d[i + k] += strength * (rgb[k] * light + green * 0.26 - d[i + k]);
  }
  ctx.putImageData(pixels, 0, 0);
  return canvas;
}
