import type { MatchReel } from "../lib/highlights.ts";
import type { Cast, Scene, Seg } from "./plays.ts";
import type { Steps } from "./bits.ts";
export function startAudio(): void; export function setMuted(m: boolean): void; export function suspend(x: boolean): void;
/** `how` films are opened, bytes that came `down` and are `held` on the graphics card, whether files come in `parts`, how fast (`speed`, bytes a second), how long the match has `waited` for film (ms), and how sharp it is drawn beside how sharp it could be. */
export interface Stats { filmed: boolean; graph: string; streamed: boolean; how: string; down: number; parts: { small?: boolean; large?: boolean }; held: number; speed: number | null; waited: number; ratio: number; full: number; size: number[] }
export class Theatre {
  constructor(canvas: HTMLCanvasElement, sport: string, lite: boolean);
  load(progress: (x: number) => void): Promise<void>; cast(c: Cast, progress: (x: number) => void, r: MatchReel): Promise<boolean>; ahead(key: unknown, make: () => Steps<Scene>): void; work(ms?: number): void; take(key: unknown): Scene | null; ready(): Promise<void>; loaded(): boolean; setMatch(r: MatchReel, c: Cast): void; size(w: number, h: number): void; begin(s: Scene): void; hear(t: number, seg: Seg): void;
  draw(t: number, seg: Seg, index: number, dt: number, moving: boolean, who: number | null): void; pace(raw: number): void; dispose(): void; stats(): Stats;
}
