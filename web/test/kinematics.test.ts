import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { arc, bounce, plant, passFrame } from "../src/watch/kinematics.ts";
import { planSteps } from "../src/watch/steps.ts";
import { athlete } from "../src/watch/athlete.ts";
import { athletes } from "../src/lib/registry.ts";
import { validateManifest } from "../src/watch/clipgraph.js";

const asset = (name: string) =>
  readFileSync(new URL("../public/motions/" + name, import.meta.url));
test("The 96 rostered athletes have matching motion graphs and numbered running footage", () => {
  const ids = new Set();
  for (const a of athletes.filter((a) => a.league !== "soccer" && a.club)) {
    const player = athlete(
      a.id,
      a.league === "basketball"
        ? "hoop"
        : a.league === "football"
          ? "women"
          : "grid",
    );
    assert.deepEqual(validateManifest(player.graph), []);
    assert.ok(player.graph.clips.every((c) => c.id.startsWith(a.id + "/")));
    assert.equal(player.number, a.number);
    const file = asset("players/" + a.id + ".webp");
    assert.equal(file.readUIntLE(24, 3) + 1, 1728);
    assert.equal(file.readUIntLE(27, 3) + 1, 504);
    ids.add(a.id);
  }
  assert.equal(ids.size, 96);
});
test("Gravity and the dribble meet both endpoints and the floor", () => {
  for (const T of [0.4, 0.82, 0.96, 1.5]) {
    assert.equal(arc(0, T), 0);
    assert.equal(arc(T, T), 0);
    const dt = 1 / 60,
      t = T * 0.3;
    assert.ok(
      Math.abs(
        (arc(t + dt, T) - 2 * arc(t, T) + arc(t - dt, T)) / dt ** 2 + 9.81,
      ) < 1e-8,
    );
  }
  for (const time of [0, 1, 2]) {
    assert.equal(bounce(time, 0.49, 0.9), 0);
    assert.ok(Math.abs(bounce(time + 0.5, 0.49, 0.9) - 1) < 1e-8);
  }
  for (const women of [true, false]) {
    assert.equal(passFrame(0.6, women).frame, women ? 4 : 6);
    assert.equal(passFrame(0.599, women).frame, women ? 3 : 5);
  }
});
for (const group of ["grid", "women", "hoop"])
  test(
    group + " running shoes land on planned contacts in either direction",
    () => {
      const feet = JSON.parse(asset(group + ".json").toString());
      const anchors = JSON.parse(asset(group + "-steps.json").toString());
      assert.equal(anchors.length, 124);
      let n = 0,
        worst = 0,
        total = 0;
      for (const speed of [2.5, 5, 7, 9])
        for (const sign of [-1, 1]) {
          const plan = planSteps(
            181,
            (f, k) =>
              k === 0
                ? (sign * speed * f) / 60
                : k === 3 && sign < 0
                  ? Math.PI
                  : 0,
            60,
            () => "walk",
          );
          let prev = 0;
          for (let f = 0; f < 180; f++) {
            const x = ((speed * f) / 60) * sign;
            const a = plant(
              plan,
              f,
              x,
              0,
              1,
              0,
              sign,
              0.01,
              speed > 6 ? 12 : 1,
              feet,
              anchors,
            );
            assert.ok(a.index !== null && a.index >= 0 && a.index < 124);
            assert.ok(Math.abs(a.shift - prev) <= 0.111);
            prev = a.shift;
            const phase = plan.phase[f] / (2 * Math.PI);
            const c = plan.feet[phase % 1 >= 0.5 ? 1 : 0].find(
              (c) => c.on <= f && c.off >= f,
            );
            if (c) {
              const err = Math.abs(x + a.shift + sign * a.anchor * 0.01 - c.x);
              worst = Math.max(worst, err);
              total += err;
              n++;
            }
          }
        }
      assert.ok(n > 800);
      assert.ok(worst < 0.08, "peak error " + worst);
      assert.ok(total / n < 0.006, "mean error " + total / n);
    },
  );

import {
  pilotIds,
  actions,
  take,
  pilotCols,
  pilotHeight,
  pilotWidth,
} from "../src/watch/personal.ts";
test("All pilot events route through the athlete's ready pose and address the correct sheet", () => {
  for (const id of pilotIds) {
    const { graph } = athlete(
      id,
      id === "grid-0" ? "grid" : id === "rose" ? "women" : "hoop",
    );
    const data = asset("pilot/" + id + ".webp");
    assert.equal(data.readUIntLE(24, 3) + 1, pilotCols * pilotWidth);
    assert.equal(data.readUIntLE(27, 3) + 1, pilotHeight * actions.length);
    for (const [row, name] of actions.entries()) {
      const c = graph.clips.find((c) => c.id === id + "/pilot/" + name)!;
      assert.equal(c.in, "ready");
      assert.equal(c.out, "ready");
      assert.deepEqual(take(graph, name, 0), { row, frame: 0 });
      assert.deepEqual(take(graph, name, 1), { row, frame: 23 });
    }
  }
});
