import { readFileSync } from "node:fs";
import { clamp } from "../rng.ts";

export interface ParamDef {
  base: number;
  min: number;
  max: number;
}
export interface InstructionDef {
  id: string;
  params: Record<string, number>;
}
interface MappingFile {
  parameters: Record<string, ParamDef>;
  instructions: Record<string, InstructionDef[]>;
}

export const MAPPING: MappingFile = JSON.parse(
  readFileSync(new URL("./mapping.json", import.meta.url), "utf8"),
);

export type ResolvedParams = Record<string, number>;

/** Base parameters with no instructions applied. */
export function baseParams(): ResolvedParams {
  const out: ResolvedParams = {};
  for (const [name, def] of Object.entries(MAPPING.parameters)) out[name] = def.base;
  return out;
}

/**
 * Resolve a list of instruction ids for a sport into parameter values.
 * Each instruction shifts at most 3 named parameters (enforced by the
 * mapping validation test); shifts accumulate, then every parameter is
 * clamped to its registered bounds. Unknown ids throw — there is no
 * free-form interpretation of director input anywhere in the engine.
 */
export function resolveInstructions(
  sport: string,
  instructionIds: string[] | undefined,
): { params: ResolvedParams; applied: string[] } {
  const params = baseParams();
  const applied: string[] = [];
  if (!instructionIds || instructionIds.length === 0) return { params, applied };
  const table = MAPPING.instructions[sport];
  if (!table) throw new Error(`no director mapping for sport: ${sport}`);
  for (const id of instructionIds) {
    const def = table.find((i) => i.id === id);
    if (!def) throw new Error(`unknown director instruction for ${sport}: ${id}`);
    for (const [param, delta] of Object.entries(def.params)) {
      const reg = MAPPING.parameters[param];
      if (!reg) throw new Error(`instruction ${id} names unregistered parameter: ${param}`);
      params[param] = clamp(params[param] + delta, reg.min, reg.max);
    }
    applied.push(id);
  }
  return { params, applied };
}
