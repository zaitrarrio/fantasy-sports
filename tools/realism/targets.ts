/** What counts as real enough. `need` is the share of measurements that must pass, 100 unless the target says otherwise. */
export interface Target { area: string; what: string; unit: string; of: "share" | "worst" | "p95"; need?: number; /** lower values are the bad ones */ low?: boolean }
export interface Row { value: number; pass: boolean; share: number; n: number; worst: { v: number; where: string; seed: string; week: number; index: number; moment: number; t: number; view: string }[] }
export const TARGETS = {
  sharpOpen: { area: "Sharpness", what: "Open play: players with at least 1 film pixel per screen pixel", unit: "%", of: "share", need: 99.5, low: true },
  sharpClose: { area: "Sharpness", what: "Close-ups, replays, behind goal: at least 0.9", unit: "%", of: "share", need: 99.5, low: true },
  smooth: { area: "Smoothness", what: "Running: a new picture on every frame at 60 a second", unit: "%", of: "share", need: 95, low: true },
  feet: { area: "Feet", what: "Planted foot slides less than 4 cm", unit: "%", of: "share", need: 99 },
  gait: { area: "Feet", what: "Stride length within 10% of a real one", unit: "%", of: "share", need: 99 },
  joins: { area: "Joins", what: "Clip changes with no pop, jump or mirror flip", unit: "%", of: "share", need: 99 },
  shadow: { area: "Light", what: "Boots on the turf within 4 cm, where her shadow starts", unit: "%", of: "share", need: 99 },
  angle: { area: "Viewing angle", what: "Filmed within 25° of the true angle", unit: "%", of: "share", need: 95 },
  heading: { area: "Viewing angle", what: "The same, only players on the move, whose direction shows", unit: "%", of: "share", need: 95 },
  top: { area: "Body movement", what: "Top speed, 9 m/s at most", unit: "m/s", of: "worst" },
  push: { area: "Body movement", what: "Speeding up, 7 m/s² at most", unit: "m/s²", of: "worst" },
  brake: { area: "Body movement", what: "Braking, 8 m/s² at most", unit: "m/s²", of: "worst" },
  side: { area: "Body movement", what: "Turning, 8 m/s² at most", unit: "m/s²", of: "worst" },
  strike: { area: "Contact", what: "Strikes and saves: ball within 10 cm of the foot, head or hands, same frame", unit: "%", of: "share", need: 100 },
  solid: { area: "Contact", what: "Ball never inside a body, post or net", unit: "%", of: "share", low: true },
  ball: { area: "Ball", what: "Ball obeys gravity, drag, spin, bounce and rolling", unit: "%", of: "share", need: 99.9 },
} satisfies Record<string, Target>;
/** Measured elsewhere (film.py on the clips themselves) or once per run. */
export const MORE: Record<string, { area: string; what: string; unit: string }> = {
  fringe: { area: "Edges", what: "Clips with no green or magenta fringe", unit: "%" }, ghost: { area: "Edges", what: "Clips where no arm or leg is see-through", unit: "%" }, whole: { area: "Edges", what: "Clips with no hand, foot or hair cut off", unit: "%" }, boots: { area: "Edges", what: "Clips where dark boots stay boots, not the colour of the kit", unit: "%" }, flicker: { area: "Edges", what: "Clips whose outline does not flicker", unit: "%" }, seams: { area: "Smoothness", what: "Strides that loop without a hitch", unit: "%" },
  light: { area: "Light", what: "Player brightness and color against the pitch", unit: "%" },
  memory: { area: "Speed", what: "Most texture memory in one scene, film and stadium, phone (under 350)", unit: "MB" }, memoryDesk: { area: "Speed", what: "The same on desktop", unit: "MB" }, kickoff: { area: "Speed", what: "Film needed before kick-off (under 9 for 5 s at 20 Mbps)", unit: "MB" }, cpu: { area: "Speed", what: "Player logic per frame, this machine", unit: "ms" },
};
const say = (r: Row | undefined, unit: string) => (r ? `${r.value}${unit === "%" ? "%" : " " + unit}` : "not measured");
export function board(rounds: { note: string; seed: string; matches: number; rows: Record<string, Row> }[]): string {
  const now = rounds.at(-1)!, was = rounds.length > 1 ? rounds.at(-2)! : null, all = { ...TARGETS, ...MORE } as Record<string, { area: string; what: string; unit: string; need?: number }>, order = ["Sharpness", "Edges", "Smoothness", "Feet", "Joins", "Viewing angle", "Body movement", "Contact", "Ball", "Light", "Speed"];
  const lines = Object.entries(all).filter(([k]) => now.rows[k]).sort((a, b) => order.indexOf(a[1].area) - order.indexOf(b[1].area)).map(([k, t]) => { const r = now.rows[k], w = r.worst?.[0]; return `| ${t.area} | ${t.what}${t.need && t.need < 100 ? ` (${t.need}%)` : ""} | ${say(was?.rows[k], t.unit)} | ${say(r, t.unit)} | ${r.pass ? "pass" : "**fail**"} | ${w && !r.pass ? `${w.where}; ${w.view}, \`${w.seed}\` week ${w.week} match ${w.index + 1}, moment ${w.moment + 1} at ${w.t} s` : ""} |`; });
  return `# How real the match looks\n\nMeasured by \`task realism\` on ${now.matches} matches (seed \`${now.seed}\`), at phone and desktop size. Do not edit by hand.\n\n| Area | Target | Before | Now | | Worst example |\n| --- | --- | --- | --- | --- | --- |\n${lines.join("\n")}\n\n## Rounds\n\n${rounds.map((r, i) => `${i}. ${r.note || "no note"}: ${Object.values(r.rows).filter((x) => x.pass).length} of ${Object.keys(r.rows).length} pass`).join("\n")}\n`;
}
