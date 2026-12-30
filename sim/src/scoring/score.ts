import { readFileSync } from "node:fs";
import { round2 } from "../rng.ts";

function loadJson(rel: string): any {
  return JSON.parse(readFileSync(new URL(rel, import.meta.url), "utf8"));
}

export const FOOTBALL_SCORING = loadJson("./football.json");
export const SOCCER_SCORING = loadJson("./soccer.json");

/** Fantasy points for one football stat line, from the table in football.json. */
export function scoreFootball(stats: Record<string, number>): number {
  const table: Record<string, number> = FOOTBALL_SCORING.pointsPerUnit;
  let fp = 0;
  for (const [stat, per] of Object.entries(table)) {
    fp += (stats[stat] ?? 0) * per;
  }
  return round2(fp);
}

/** Fantasy points for one soccer stat line, from the table in soccer.json. */
export function scoreSoccer(position: string, stats: Record<string, number>): number {
  const t = SOCCER_SCORING;
  let fp = 0;
  const minutes = stats.minutes ?? 0;
  if (minutes >= t.appearance.minMinutesForFull) fp += t.appearance.full;
  else if (minutes > 0) fp += t.appearance.partial;
  fp += (stats.goals ?? 0) * (t.goalByPosition[position] ?? 4);
  fp += (stats.assists ?? 0) * t.assist;
  if ((stats.cleanSheet ?? 0) === 1) fp += t.cleanSheetByPosition[position] ?? 0;
  if (t.conceded.appliesTo.includes(position)) {
    fp += Math.floor((stats.goalsConceded ?? 0) / t.conceded.perGoals) * t.conceded.points;
  }
  if (t.saves.appliesTo.includes(position)) {
    fp += Math.floor((stats.saves ?? 0) / t.saves.perSaves) * t.saves.points;
  }
  fp += (stats.yellowCards ?? 0) * t.yellowCard;
  fp += (stats.redCards ?? 0) * t.redCard;
  return round2(fp);
}
