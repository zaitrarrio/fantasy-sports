import { poisson, streamFor, type Rng } from "./rng.ts";
import { resolveInstructions, type ResolvedParams } from "./director/director.ts";
import { scoreSoccer } from "./scoring/score.ts";
import type { AthleteInput, AthleteResult, Fixture, TeamResult } from "./types.ts";

function ratingFactor(rating: number): number {
  return 0.7 + 0.006 * rating;
}

// Group shares: the fraction of a team's goals (or assists) that goes to a
// position group as a whole. pickWeighted splits a group's share among its
// members in proportion to rating.
const GOAL_SHARE: Record<string, number> = { FWD: 0.44, MF: 0.37, DF: 0.16, GK: 0.005 };
const ASSIST_SHARE: Record<string, number> = { FWD: 0.33, MF: 0.40, DF: 0.24, GK: 0.03 };

function pickWeighted(rng: Rng, athletes: AthleteInput[], share: Record<string, number>): AthleteInput {
  const groupSizes = new Map<string, number>();
  for (const a of athletes) groupSizes.set(a.position, (groupSizes.get(a.position) ?? 0) + 1);
  const weights = athletes.map(
    (a) => ((share[a.position] ?? 0.01) / (groupSizes.get(a.position) ?? 1)) * ratingFactor(a.rating),
  );
  const total = weights.reduce((s, w) => s + w, 0);
  let roll = rng() * total;
  for (let i = 0; i < athletes.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return athletes[i];
  }
  return athletes[athletes.length - 1];
}

export function simulateSoccer(
  seed: string,
  fixture: Fixture,
  director?: { home?: string[]; away?: string[] },
): { home: TeamResult; away: TeamResult; directorApplied: Record<string, string[]> } {
  const homeRes = resolveInstructions("soccer", director?.home);
  const awayRes = resolveInstructions("soccer", director?.away);

  // First pass: goals per team (each team's goals are the other's conceded).
  const rawHome = simulateTeamRaw(seed, fixture, "home", homeRes.params, awayRes.params);
  const rawAway = simulateTeamRaw(seed, fixture, "away", awayRes.params, homeRes.params);

  const finish = (raw: RawTeam, conceded: number): TeamResult => {
    const athletes: AthleteResult[] = raw.lineup.athletes
      .map((a) => {
        const s = raw.stats.get(a.id)!;
        s.goalsConceded = conceded;
        s.cleanSheet = conceded === 0 ? 1 : 0;
        return { athleteId: a.id, position: a.position, stats: s, fp: scoreSoccer(a.position, s) };
      })
      .sort((x, y) => x.athleteId.localeCompare(y.athleteId));
    const totalFp = Math.round(athletes.reduce((sum, a) => sum + a.fp, 0) * 100) / 100;
    return { teamId: raw.lineup.teamId, totalFp, athletes };
  };

  return {
    home: finish(rawHome, rawAway.goals),
    away: finish(rawAway, rawHome.goals),
    directorApplied: { home: homeRes.applied, away: awayRes.applied },
  };
}

interface RawTeam {
  lineup: Fixture["home"];
  goals: number;
  stats: Map<string, Record<string, number>>;
}

function simulateTeamRaw(
  seed: string,
  fixture: Fixture,
  side: "home" | "away",
  own: ResolvedParams,
  opp: ResolvedParams,
): RawTeam {
  const lineup = side === "home" ? fixture.home : fixture.away;
  const teamRng = streamFor(seed, fixture.id, `soccer:${side}:team`);
  const baseLambda = side === "home" ? 1.42 : 1.18;
  const lambda =
    baseLambda * own.tempo * (1 + (own.risk - 1) * 0.8) * (1 - (opp.pressing - 1) * 0.9) * (1 + own.centralFocus * 0.4);
  const goals = poisson(teamRng, Math.max(lambda, 0.05));

  const stats = new Map<string, Record<string, number>>();
  for (const a of lineup.athletes) {
    const rng = streamFor(seed, fixture.id, `soccer:${a.id}`);
    const minutes = a.position === "GK" ? 90 : rng() < 0.82 ? 90 : 62 + Math.floor(rng() * 28);
    stats.set(a.id, {
      minutes,
      goals: 0,
      assists: 0,
      cleanSheet: 0,
      goalsConceded: 0,
      saves: 0,
      yellowCards: poisson(rng, 0.2 * own.pressing),
      redCards: poisson(rng, 0.015),
    });
  }
  for (let g = 0; g < goals; g++) {
    const scorer = pickWeighted(teamRng, lineup.athletes, GOAL_SHARE);
    stats.get(scorer.id)!.goals += 1;
    if (teamRng() < 0.9) {
      const others = lineup.athletes.filter((a) => a.id !== scorer.id);
      const assister = pickWeighted(teamRng, others, ASSIST_SHARE);
      stats.get(assister.id)!.assists += 1;
    }
  }
  const gk = lineup.athletes.find((a) => a.position === "GK");
  if (gk) {
    const rng = streamFor(seed, fixture.id, `soccer:${gk.id}:saves`);
    stats.get(gk.id)!.saves = poisson(rng, 3.2 * opp.tempo);
  }
  return { lineup, goals, stats };
}
