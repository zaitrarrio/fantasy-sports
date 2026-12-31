import { streamFor } from "./rng.ts";
import type {
  Fixture,
  FixtureResult,
  AthleteResult,
  AthleteInput,
} from "./types.ts";

export const HOOPS_POINTS = {
  points: 1,
  rebounds: 1.2,
  assists: 1.5,
  steals: 3,
  blocks: 3,
  turnovers: -1,
};
export type Stat = keyof typeof HOOPS_POINTS;
export interface Possession {
  period: number;
  seconds: number;
  side: 0 | 1;
  shooter: string;
  outcome: "two" | "three" | "miss" | "steal" | "block" | "turnover";
  distance: 2 | 3;
  angle: number;
  helper?: string;
  defender?: string;
  rebound?: string;
  score: [number, number];
  credits: [string, number][];
}

// Each event updates the box score and the fantasy ledger together.
export function basketball(seed: string, f: Fixture): FixtureResult {
  const rng = streamFor(seed, f.id, "basketball:v1");
  const squads = [f.home, f.away].map((t) =>
    [...t.athletes].sort((a, b) => a.id.localeCompare(b.id)),
  );
  if (squads.some((s) => s.length < 5))
    throw new Error("Basketball requires five active players");
  const lines = new Map<string, AthleteResult>();
  for (const a of squads.flat())
    lines.set(a.id, {
      athleteId: a.id,
      position: a.position,
      stats: {
        points: 0,
        rebounds: 0,
        assists: 0,
        blocks: 0,
        steals: 0,
        turnovers: 0,
      },
      fp: 0,
    });
  const choose = (players: AthleteInput[], favored: string[]) => {
    const weights = players.map(
      (p) => p.rating * (favored.includes(p.position) ? 2.3 : 1),
    );
    let roll = rng() * weights.reduce((x, y) => x + y);
    return players.find((_, i) => (roll -= weights[i]) < 0) ?? players[0];
  };
  const plays: Possession[] = [],
    score: [number, number] = [0, 0];
  for (let period = 1; period <= 4 || score[0] === score[1]; period++) {
    const seconds = period <= 4 ? 720 : 300,
      count = period <= 4 ? 50 : 20;
    for (let i = 0; i < count; i++) {
      const side = ((i + period) % 2) as 0 | 1;
      const offense = squads[side],
        defense = squads[1 - side];
      const shooter = choose(offense, ["SG", "SF"]),
        three = rng() < (shooter.position === "C" ? 0.08 : 0.43);
      const play: Possession = {
        period,
        seconds: Math.floor((seconds * (count - i - 1)) / count),
        shooter: shooter.id,
        side,
        distance: three ? 3 : 2,
        angle: rng() * 2 - 1,
        outcome: "miss",
        credits: [],
        score: [0, 0],
      };
      function credit(id: string, k: Stat, n = 1) {
        const a = lines.get(id)!;
        a.stats[k] += n;
        const fp = n * HOOPS_POINTS[k];
        a.fp = Math.round((a.fp + fp) * 10) / 10;
        play.credits.push([id, fp]);
      }
      if (rng() < 0.125) {
        play.outcome = "turnover";
        credit(shooter.id, "turnovers");
        if (rng() < 0.62) {
          play.outcome = "steal";
          play.defender = choose(defense, ["PG", "SG"]).id;
          credit(play.defender, "steals");
        }
      } else if (
        rng() <
        (three ? 0.365 : 0.595) + (shooter.rating - 78) * 0.004
      ) {
        const pts = play.distance;
        play.outcome = three ? "three" : "two";
        score[side] += pts;
        credit(shooter.id, "points", pts);
        if (rng() < 0.63) {
          play.helper = choose(
            offense.filter((a) => a.id !== shooter.id),
            ["PG"],
          ).id;
          credit(play.helper, "assists");
        }
      } else {
        if (rng() < 0.11) {
          play.outcome = "block";
          play.defender = choose(defense, ["PF", "C"]).id;
          credit(play.defender, "blocks");
        }
        play.rebound = choose(defense, ["C", "PF"]).id;
        credit(play.rebound, "rebounds");
      }
      play.score = [...score];
      plays.push(play);
    }
  }
  const team = (i: number) => {
    const athletes = squads[i].map((a) => lines.get(a.id)!);
    return {
      teamId: i ? f.away.teamId : f.home.teamId,
      athletes,
      totalFp: Math.round(athletes.reduce((n, a) => n + a.fp, 0) * 10) / 10,
    };
  };
  return {
    fixtureId: f.id,
    sport: f.sport,
    seed,
    home: team(0),
    away: team(1),
    directorApplied: {},
    plays,
  };
}
