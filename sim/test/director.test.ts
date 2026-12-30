import { test } from "node:test";
import assert from "node:assert/strict";
import { MAPPING, resolveInstructions, baseParams } from "../src/director/director.ts";

test("every instruction in the mapping alters at most 3 parameters", () => {
  for (const [sport, list] of Object.entries(MAPPING.instructions)) {
    for (const ins of list) {
      const n = Object.keys(ins.params).length;
      assert.ok(n >= 1 && n <= 3, `${sport}/${ins.id} alters ${n} parameters`);
    }
  }
});

test("every parameter an instruction names is registered with sane bounds", () => {
  for (const list of Object.values(MAPPING.instructions)) {
    for (const ins of list) {
      for (const [param, delta] of Object.entries(ins.params)) {
        const reg = MAPPING.parameters[param];
        assert.ok(reg, `${ins.id} names unregistered parameter ${param}`);
        assert.ok(reg.min < reg.base && reg.base < reg.max, `${param} bounds must straddle its base`);
        assert.ok(Math.abs(delta) <= reg.max - reg.min, `${ins.id} delta for ${param} exceeds the full bound range`);
      }
    }
  }
});

test("the four example instructions from the spec exist", () => {
  const ids = [
    ...(MAPPING.instructions.football ?? []).map((i) => i.id),
    ...(MAPPING.instructions.soccer ?? []).map((i) => i.id),
  ];
  for (const id of ["break-the-smoke", "press-higher", "shoot-early", "cut-inside"]) {
    assert.ok(ids.includes(id), `missing instruction ${id}`);
  }
});

test("resolved parameters always stay inside their registered bounds", () => {
  // Stack every instruction for each sport, repeatedly — clamping must hold.
  for (const sport of ["football", "soccer"]) {
    const all = (MAPPING.instructions[sport] ?? []).map((i) => i.id);
    const stacked = [...all, ...all, ...all];
    const { params, applied } = resolveInstructions(sport, stacked);
    assert.deepEqual(applied, stacked);
    for (const [param, value] of Object.entries(params)) {
      const reg = MAPPING.parameters[param];
      assert.ok(value >= reg.min && value <= reg.max, `${sport}.${param} = ${value} outside [${reg.min}, ${reg.max}]`);
    }
  }
});

test("no instructions means base parameters", () => {
  assert.deepEqual(resolveInstructions("football", undefined).params, baseParams());
  assert.deepEqual(resolveInstructions("soccer", []).params, baseParams());
});

test("unknown instruction ids are rejected, never interpreted", () => {
  assert.throws(() => resolveInstructions("football", ["score-more-goals"]), /unknown director instruction/);
  assert.throws(() => resolveInstructions("soccer", ["break-the-smoke"]), /unknown director instruction/);
});
