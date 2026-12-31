import type { Sport } from "./canon/canon.ts";

export interface AthleteInput {
  id: string;
  position: string;
  rating: number; // 40–99 engine parameter
}

export interface Lineup {
  teamId: string;
  athletes: AthleteInput[];
}

export interface Fixture {
  id: string;
  sport: Sport;
  home: Lineup;
  away: Lineup;
}

export interface AthleteResult {
  athleteId: string;
  position: string;
  stats: Record<string, number>;
  fp: number;
}

export interface TeamResult {
  teamId: string;
  totalFp: number;
  athletes: AthleteResult[];
}

export interface FixtureResult {
  plays?: import("./basketball.ts").Possession[];
  fixtureId: string;
  sport: Fixture["sport"];
  seed: string;
  home: TeamResult;
  away: TeamResult;
  /** Historical aggregates the caller may maintain across fixtures. The sim
   *  emits results only; season-to-date AVG and SEASON BEST are computed by
   *  callers from stored results, never forecast by the sim. */
  directorApplied: Record<string, string[]>;
}
