import { basketball } from "./basketball.ts";
import { simulateFootball } from "./football.ts";
import { simulateSoccer } from "./soccer.ts";
import type { Fixture, FixtureResult } from "./types.ts";

export interface DirectorInput {
  home?: string[];
  away?: string[];
}

/**
 * Simulate one fixture deterministically.
 * Same (seed, fixture, lineups, director) input always produces byte-identical
 * JSON output: every random stream is derived from the seed plus fixture and
 * athlete ids, and output athletes are sorted by id with fixed key order.
 */
export function simulate(seed: string, fixture: Fixture, director?: DirectorInput): FixtureResult {
  for (const lineup of [fixture.home, fixture.away]) {
    const ids = lineup.athletes.map((a) => a.id);
    if (new Set(ids).size !== ids.length) {
      throw new Error(`lineup for ${lineup.teamId} lists the same athlete more than once`);
    }
  }
  if (fixture.sport === "basketball") return basketball(seed,fixture);
  const partial =
    fixture.sport === "football"
      ? simulateFootball(seed, fixture, director)
      : simulateSoccer(seed, fixture, director);
  return {
    fixtureId: fixture.id,
    sport: fixture.sport,
    seed,
    home: partial.home,
    away: partial.away,
    directorApplied: partial.directorApplied,
  };
}
