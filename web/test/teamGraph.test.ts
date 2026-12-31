import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { route, validateManifest } from "../src/watch/clipgraph.js";
import {
  Motion,
  teamGraph,
  columns,
  rows,
  width,
  height,
  type Pose,
} from "../src/watch/teamGraph.ts";

for (const division of ["grid", "women", "hoop"] as const) {
  const g = teamGraph(division);
  test(division + " links every pair of poses through playable clips", () => {
    assert.deepEqual(validateManifest(g), []);
    const poses = Object.keys(g.hubs) as Pose[];
    for (const a of poses)
      for (const b of poses) {
        const path = route(g, a, b);
        assert.ok(path);
        let from: string = a;
        for (const edge of path) {
          assert.equal(edge.in, from);
          from = edge.out;
        }
        assert.equal(from, b);
        const player = new Motion(g, a, 0.62);
        const target = player.step(b, 2);
        assert.equal(
          target.row,
          g.clips.find((e) => e.in === b && e.out === b)!.row,
        );
      }
    for (const e of g.clips) {
      assert.ok(e.row >= 0 && e.row < rows);
      assert.ok(e.at.every((i) => i >= 0 && i < columns));
    }
  });
  test(division + " plays filmed starts, stops and releases in order", () => {
    const m = new Motion(g);
    assert.equal(m.step("side", 0.1).row, 6);
    assert.equal(m.step("side", 0.2).row, 1);
    assert.equal(m.step("ready", 0.12).row, 6);
    assert.equal(m.step("ready", 0.2).row, 0);
    assert.equal(m.step("load", 0.5).frame, 15);
    assert.equal(m.step("ready", 0.05).row, 10);
    assert.equal(m.step("ready", 0.8).row, 0);
  });
  test(division + " ships the full transparent atlas", () => {
    const data = readFileSync(
      new URL("../public/" + g.clips[0].src, import.meta.url),
    );
    assert.equal(data.toString("ascii", 8, 16), "WEBPVP8X");
    assert.ok(data[20] & 16);
    assert.equal(data.readUIntLE(24, 3) + 1, columns * width);
    assert.equal(data.readUIntLE(27, 3) + 1, rows * height);
  });
}
