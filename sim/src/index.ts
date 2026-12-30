export { simulate, type DirectorInput } from "./simulate.ts";
export { deriveEvents, appearancePoints, type MatchEvent, type MatchEventType, type MatchFeed } from "./events.ts";
export { ATHLETES, CLUBS, MANAGER_SQUADS, type CanonAthlete, type CanonClub, type Tier } from "./canon/canon.ts";
export { scoreFootball, scoreSoccer, FOOTBALL_SCORING, SOCCER_SCORING } from "./scoring/score.ts";
export { MAPPING, resolveInstructions, baseParams } from "./director/director.ts";
export type { Fixture, FixtureResult, Lineup, AthleteInput, AthleteResult, TeamResult } from "./types.ts";
