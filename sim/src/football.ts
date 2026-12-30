import { clamp, gauss, poisson, streamFor, type Rng } from "./rng.ts";
import { resolveInstructions, type ResolvedParams } from "./director/director.ts";
import { scoreFootball } from "./scoring/score.ts";
import type { AthleteInput, AthleteResult, Fixture, TeamResult } from "./types.ts";

function ratingFactor(rating: number): number {
  return 0.7 + 0.006 * rating;
}
function yards(rng: Rng, mean: number, sd: number, scale: number): number {
  return Math.max(0, Math.round(gauss(rng, mean * scale, sd * Math.sqrt(Math.max(scale, 0.05)))));
}
function count(rng: Rng, mean: number, sd: number, scale: number): number {
  return Math.max(0, Math.round(gauss(rng, mean * scale, sd * Math.sqrt(Math.max(scale, 0.05)))));
}

function athleteLine(
  seed: string,
  fixtureId: string,
  a: AthleteInput,
  own: ResolvedParams,
  opp: ResolvedParams,
): AthleteResult {
  const rng = streamFor(seed, fixtureId, `football:${a.id}`);
  const rf = ratingFactor(a.rating);
  const tempoEff = own.tempo * (1 - (opp.pressing - 1) * 0.7);
  const volume = tempoEff * rf;
  const tdScale = own.risk * rf;
  const s: Record<string, number> = {
    passYds: 0, passTD: 0, interceptions: 0,
    rushYds: 0, rushTD: 0,
    receptions: 0, recYds: 0, recTD: 0,
    fumblesLost: 0,
    tackles: 0, sacks: 0, defInterceptions: 0, fumblesRecovered: 0, defTD: 0,
  };
  switch (a.position) {
    case "QB": {
      s.passYds = yards(rng, 228, 62, volume);
      s.passTD = poisson(rng, 1.55 * tdScale);
      s.interceptions = poisson(rng, 0.8 * own.risk);
      s.rushYds = yards(rng, 17, 12, volume);
      s.rushTD = poisson(rng, 0.14 * tdScale);
      s.fumblesLost = poisson(rng, 0.15);
      break;
    }
    case "RB": {
      const g = 1 + own.groundFocus;
      s.rushYds = yards(rng, 50, 26, volume * g);
      s.rushTD = poisson(rng, 0.5 * tdScale * g);
      s.receptions = count(rng, 2.3, 1.4, volume);
      s.recYds = Math.max(0, Math.round(s.receptions * gauss(rng, 7.5, 2)));
      s.recTD = poisson(rng, 0.1 * tdScale);
      s.fumblesLost = poisson(rng, 0.08);
      break;
    }
    case "WR": {
      const g = 1 - own.groundFocus * 0.8;
      s.receptions = count(rng, 4.0, 1.9, volume * g);
      s.recYds = Math.max(0, Math.round(s.receptions * gauss(rng, 11.8, 2.5)));
      s.recTD = poisson(rng, 0.36 * tdScale * g);
      s.rushYds = yards(rng, 4, 4, volume);
      break;
    }
    case "TE": {
      const g = 1 - own.groundFocus * 0.4;
      s.receptions = count(rng, 3.5, 1.6, volume * g);
      s.recYds = Math.max(0, Math.round(s.receptions * gauss(rng, 10.5, 2.2)));
      s.recTD = poisson(rng, 0.28 * tdScale * g);
      break;
    }
    case "LB": {
      s.tackles = count(rng, 7.5, 2.2, (0.6 + 0.4 * opp.tempo) * (0.8 + 0.2 * rf));
      s.sacks = poisson(rng, 0.18 * own.pressing * rf);
      s.defInterceptions = poisson(rng, 0.05);
      s.fumblesRecovered = poisson(rng, 0.06);
      s.defTD = poisson(rng, 0.03);
      break;
    }
    case "DL": {
      s.tackles = count(rng, 3.8, 1.5, (0.6 + 0.4 * opp.tempo) * (0.8 + 0.2 * rf));
      s.sacks = poisson(rng, 0.45 * own.pressing * rf);
      s.defInterceptions = poisson(rng, 0.02);
      s.fumblesRecovered = poisson(rng, 0.08);
      s.defTD = poisson(rng, 0.03);
      break;
    }
    default:
      throw new Error(`football sim has no model for position: ${a.position}`);
  }
  return { athleteId: a.id, position: a.position, stats: s, fp: scoreFootball(s) };
}

export function simulateFootball(
  seed: string,
  fixture: Fixture,
  director?: { home?: string[]; away?: string[] },
): { home: TeamResult; away: TeamResult; directorApplied: Record<string, string[]> } {
  const homeRes = resolveInstructions("football", director?.home);
  const awayRes = resolveInstructions("football", director?.away);
  const run = (lineup: Fixture["home"], own: ResolvedParams, opp: ResolvedParams): TeamResult => {
    const athletes = lineup.athletes
      .map((a) => athleteLine(seed, fixture.id, a, own, opp))
      .sort((x, y) => x.athleteId.localeCompare(y.athleteId));
    const totalFp = Math.round(athletes.reduce((sum, a) => sum + a.fp, 0) * 100) / 100;
    return { teamId: lineup.teamId, totalFp, athletes };
  };
  return {
    home: run(fixture.home, homeRes.params, awayRes.params),
    away: run(fixture.away, awayRes.params, homeRes.params),
    directorApplied: { home: homeRes.applied, away: awayRes.applied },
  };
}

export { clamp };
