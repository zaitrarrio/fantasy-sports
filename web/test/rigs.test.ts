import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { gunzipSync } from "node:zlib";
import { pool } from "../src/lib/league.ts";

const dir = new URL("../public/rigs/", import.meta.url), file = (n: string) => new URL(n, dir);
const src = readFileSync(new URL("../src/watch/rig.js", import.meta.url), "utf8");
const BODY = Object.fromEntries([...src.match(/const BODY = \{(.*)\};/)![1].matchAll(/'?([a-z-]+)'?: '([a-z-]+)'/g)].map((m) => [m[1], m[2]])) as Record<string, string>;
const head = (n: string) => { const b = gunzipSync(readFileSync(file(n))), k = b.readUInt32LE(0); return { h: JSON.parse(b.subarray(4, 4 + k).toString()), size: b.length - 4 - k }; };

test("every soccer athlete has a body, a kit mask, relief and a face of her own", () => {
  for (const id of pool("soccer")) { const b = BODY[id] ?? id; for (const f of [`${b}.bin`, `${b}-n.webp`, `${b}-m.webp`, `${id}.webp`]) assert.ok(existsSync(file(f)), `${id} needs ${f}`); }
});
test("football wears the Rose body", () => { for (const f of ["rose.bin", "rose-n.webp", "rose-m.webp", "rose.webp"]) assert.ok(existsSync(file(f)), f); });
test("packed bodies are whole: byte counts match, and all share the skeleton of the motion clips", () => {
  const joints = head("clips.bin").h.joints;
  for (const b of new Set([...pool("soccer").map((id) => BODY[id] ?? id), "rose"])) {
    const { h, size } = head(`${b}.bin`); assert.equal(size, h.v * (6 + 3 + 4 + 4 + 4) + 2 * (h.hi + h.lo), b);
    assert.ok(h.v < 65536 && h.hi / 3 > 50000 && h.lo / 3 < 9000, b); assert.deepEqual(h.joints.map((j: { name: string }) => j.name).sort(), [...joints].sort(), b);
  }
});
test("no stray threads: every triangle is shorter than a hand", () => {
  for (const b of new Set([...pool("soccer").map((id) => BODY[id] ?? id), "rose"])) {
    const raw = gunzipSync(readFileSync(file(`${b}.bin`))), k = raw.readUInt32LE(0), h = JSON.parse(raw.subarray(4, 4 + k).toString()), B = raw.subarray(4 + k), word = (o: number, n: number, i: number) => B[o + i] | (B[o + n + i] << 8), v = h.v, P = new Float32Array(v * 3);
    for (let c = 0; c < 3; c++) { let p = 0; for (let i = 0; i < v; i++) { p = (p + word(0, v * 3, c * v + i)) & 65535; P[i * 3 + c] = (p / 65535) * 1.2; } }
    let o = v * 21; for (const n of [h.hi, h.lo]) { const I = new Uint16Array(n); let p = 0; for (let i = 0; i < n; i++) { const a = word(o, n, i); p = (p + ((a >> 1) ^ -(a & 1))) & 65535; I[i] = p; } o += n * 2; let far = 0; for (let t = 0; t < n; t += 3) for (const [x, y] of [[0, 1], [1, 2], [2, 0]]) { const i = I[t + x] * 3, j = I[t + y] * 3; far = Math.max(far, Math.hypot(P[i] - P[j], P[i + 1] - P[j + 1], P[i + 2] - P[j + 2])); } assert.ok(far < 0.15, `${b} ${far.toFixed(2)}`); }
  }
});
test("every captured move is packed, and its key instant is inside the clip", () => {
  const clips = Object.fromEntries(head("clips.bin").h.clips.map((c: { name: string }) => [c.name, c])), need = [...src.match(/const MOVES = \{([\s\S]*?)\n\};/)![1].matchAll(/'([a-zA-Z0-9]+)'/g)].map((m) => m[1]);
  assert.ok(need.length >= 15); for (const n of need) { const c = clips[n]; assert.ok(c, `${n} is missing`); assert.ok(c.n > 10 && (c.mark ?? 0) < c.b - c.a, n); }
  for (const n of ["header", "diveL", "diveR"]) { const l: number[] = clips[n].lift; assert.equal(l.length, clips[n].n, n); assert.ok(Math.max(...l) > 0.05 && Math.max(...l) < 0.3 && l.at(-1)! < 0.05, `${n} lands`); }
});
test("the crowd's two sheets are there", () => { for (const f of ["crowd.webp", "crowd-m.webp"]) assert.ok(existsSync(file(f)), f); });
