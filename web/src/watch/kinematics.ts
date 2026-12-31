export const gravity = 9.81;
export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const ease = (x: number) => {
  const u = clamp01(x);
  return u * u * (3 - 2 * u);
};
/** Vertical displacement above the straight line through the two endpoints.
 * Both t and duration are in seconds. Positive points upwards. */
export function arc(t: number, duration: number) {
  const x = Math.max(0, Math.min(duration, t));
  return 0.5 * gravity * x * (duration - x);
}
// A hand pushes the ball down, it rebounds from the floor and slows as it rises.
// Fraction of the hand-to-floor height, measured down from the hand.
export function bounce(phase: number, period: number, drop: number) {
  const u = phase - Math.floor(phase);
  const time = Math.min(u, 1 - u) * period,
    half = period * 0.5;
  return (
    (time / half) * (1 - (gravity * half * half) / (2 * drop)) +
    (gravity * time * time) / (2 * drop)
  );
}

import type { Plan } from "./steps.ts";
import type { Cell } from "./teamGraph.ts";

export type Anchors = number[][];
const tau = Math.PI * 2;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export function at(values: Float32Array, frame: number) {
  const i = Math.floor(frame);
  return mix(values[i], values[Math.min(i + 1, values.length - 1)], frame - i);
}

/** In side view the leg sweeps backwards during stance. Pick the nearest
 * filmed foot to the contact and translate the remaining fraction of a frame.
 * Airborne frames progress between opposite feet without pinning the shoe. */
export function plant(
  plan: Plan,
  f: number,
  x: number,
  z: number,
  rightX: number,
  rightZ: number,
  sign: number,
  px: number,
  row: number,
  feet: Anchors,
  anchors: number[],
) {
  const cycles = at(plan.phase, f) / tau;
  const phase = cycles - Math.floor(cycles);
  const foot = phase >= 0.5 ? 1 : 0;
  const contact = plan.feet[foot].find((c) => c.on <= f && c.off + 1 > f);
  let frame = Math.min(14, Math.floor(phase * 15));
  const side = row === 1 || row === 12;
  const start = (row === 12 ? 61 : 0) + (foot ? 31 : 0);
  let index = start + Math.floor((phase * 2 - foot) * 30);
  let shift = 0,
    lift = 0;
  if (contact && (row === 1 || row === 12)) {
    const target = sign * ((contact.x - x) * rightX + (contact.z - z) * rightZ);

    let best = Infinity;
    for (let i = start + 3; i < start + 25; i++) {
      const delta = target - anchors[i] * px;
      if (Math.abs(delta) < best) {
        best = Math.abs(delta);
        index = i;
        shift = delta * sign;
      }
    }
    shift = Math.max(-0.055, Math.min(0.055, shift));
  } else if (!contact) {
    const before = plan.feet[foot].find((c) => c.off < f && c.off + 14 >= f);
    const after = plan.feet[1 - foot].find((c) => c.on > f);
    if (before && after && after.on - before.off < 15) {
      const u = (f - before.off) / (after.on - before.off);
      lift = arc((f - before.off) / 60, (after.on - before.off) / 60);
      if (side) index = start + 22 + Math.round(u * 8);
    }
  }
  return {
    frame,
    shift,
    lift,
    index: side ? index : null,
    anchor: side ? anchors[index] : feet[row][frame],
  };
}

/** A pass is clocked against the release in plays.ts even on a camera cut. */
export function passFrame(seconds: number, women: boolean): Cell {
  const release = women ? 4 : 6;
  const wind = 0.6 - release * 0.043;
  return seconds < wind
    ? { row: 9, frame: Math.floor(clamp01(seconds / wind) * 15) }
    : {
        row: 10,
        frame: Math.min(
          15,
          Math.floor(release + (seconds - 0.6) / 0.043 + 1e-5),
        ),
      };
}
