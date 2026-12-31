import { playerEdges } from "./personal.ts";
import { byId, pos } from "../lib/league.ts";
import { hash } from "./looks.ts";
import { teamGraph, type Division } from "./teamGraph.ts";

/** The simulator has ratings and roles, but no measured heights or gait data.
 * Keep casting and movement choices stable between replays of the same athlete. */
export function athlete(id: string, division: Division, standIn = 0) {
  const a = byId.get(id);
  const role = a ? pos(id) : "OL";
  const seed = a ? hash(id) : standIn;
  const unit = (n: number) => ((seed * n + 17) % 101) / 100;
  const big = ["DL", "TE", "OL", "PF", "C"].includes(role);
  const agile = ["PG", "SG", "WR", "RB"].includes(role);
  const stature =
    (
      { C: 1.09, PF: 1.05, PG: 0.945, TE: 1.04, RB: 0.958 } as Record<
        string,
        number
      >
    )[role] ?? 1;
  const size = stature + (unit(31) - 0.5) * 0.064;
  const tempo = (agile ? 1.065 : big ? 0.94 : 1) + 0.09 * (unit(19) - 0.5);
  const graph = teamGraph(division);
  for (const edge of graph.clips) {
    if (
      edge.row === 0 ||
      edge.row === 4 ||
      edge.row === 5 ||
      edge.row === 11 ||
      (edge.row >= 6 && edge.row <= 8)
    )
      edge.duration /= tempo;
    edge.id = (a?.id ?? "extra" + seed) + "/" + edge.id;
  }
  if (a) playerEdges(graph, id);
  return {
    id,
    role,
    graph,
    size,
    tempo,
    number: a?.number,
    build: (big ? 1.09 : agile ? 0.955 : 1) + 0.04 * (unit(17) - 0.5),
    phase: unit(43) * 0.98,
    sprint: 5.3 + unit(53) * 1.3,
  };
}
