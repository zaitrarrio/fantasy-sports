// Browser stand-in for the sim's single node:fs call: returns the sim's own JSON tables.
import mapping from "../../../sim/src/director/mapping.json";
import football from "../../../sim/src/scoring/football.json";
import soccer from "../../../sim/src/scoring/soccer.json";

const TABLES: [RegExp, unknown][] = [[/mapping[^/]*\.json/, mapping], [/football[^/]*\.json/, football], [/soccer[^/]*\.json/, soccer]];
export function readFileSync(path: unknown): string {
  const p = String(path), hit = TABLES.find(([re]) => re.test(p));
  if (!hit) throw new Error(`No such table in the web bundle: ${p}`);
  return JSON.stringify(hit[1]);
}
export default { readFileSync };
