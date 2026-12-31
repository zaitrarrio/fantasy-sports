// What happened in one match, as an ordered list of moments worth watching.
// Every moment is read off the stat lines; only its time on the clock is drawn.
import { FOOTBALL_SCORING, deriveEvents, type AthleteResult } from "../../../sim/src/index.ts";
import { streamFor, type Rng } from "../../../sim/src/rng.ts";
import { byId, clubById, pos, weekResults, type Sport } from "./league.ts";

export type Kind = "kickoff" | "half" | "full" | "goal" | "save" | "yellow" | "red" | "catch" | "run" | "sack" | "interception" | "fumble" | "takeaway";
export interface Highlight {
  kind: Kind;
  clock: string;
  order: number;
  /** 0 home, 1 away: the side `who` plays for. */
  side: 0 | 1;
  who?: string;
  /** Assister in soccer, passer in football. */
  from?: string;
  /** The goalkeeper beaten, or the athlete who lost the ball. */
  foe?: string;
  yards?: number;
  touchdown?: boolean;
  points: [string, number][];
  /** Match score once this moment is over. */
  score: [number, number];
  text: string;
}
export interface MatchReel { sport: Sport; seed: string; clubs: [string, string]; squads: [string[], string[]]; moments: Highlight[]; final: [number, number] }

const last = (id: string) => byId.get(id)!.fullName.split(" ").slice(1).join(" ");
const an = (n: number) => (/^(8|11$|18$)/.test(String(n)) ? "an" : "a");
const PT: Record<string, number> = FOOTBALL_SCORING.pointsPerUnit;

/** Splits a whole number into n whole parts that add back up to it, each at least `min` when there is enough. */
export function split(total: number, n: number, rng: Rng, min = 0): number[] {
  if (n <= 0) return [];
  const floor = total >= min * n ? min : 0, w = Array.from({ length: n }, () => 0.15 + rng() ** 2), sum = w.reduce((a, b) => a + b, 0), spare = total - floor * n;
  const parts = w.map((x) => floor + Math.floor((x / sum) * spare));
  for (let left = total - parts.reduce((a, b) => a + b, 0), i = 0; left > 0; left--, i = (i + 1) % n) parts[i]++;
  return parts;
}

export function reel(sport: Sport, seed: string, week: number, index: number): MatchReel {
  if(sport==="basketball") throw new Error("Use the basketball possession feed")
  const { fx, results } = weekResults(sport, seed, week), f = fx[index], r = results[index];
  const clubs: [string, string] = [f.home.teamId, f.away.teamId], squads: [string[], string[]] = [f.home.athletes.map((a) => a.id), f.away.athletes.map((a) => a.id)];
  let list: Omit<Highlight, "score">[] = [];
  const mark = (kind: Kind, clock: string, order: number, text: string) => list.push({ kind, clock, order, side: 0, points: [], text });

  if (sport === "soccer") {
    for (const e of deriveEvents(r.seed, f, r).events) {
      const side = e.teamId === f.away.teamId ? 1 : 0, clock = `${e.minute}′`, order = e.sequence, points = Object.entries(e.fpDelta), who = e.athleteId;
      if (e.type === "kickoff") mark("kickoff", "0′", order, "Kick-off");
      else if (e.type === "halftime") mark("half", "45′", order, "Half-time");
      else if (e.type === "fulltime") mark("full", "90′", order, "Full time");
      else if (e.type === "goal") list.push({ kind: "goal", clock, order, side, who, from: e.assisterId, foe: e.opponentGkId, points, text: e.assisterId ? `${last(who!)} scores, set up by ${last(e.assisterId)}` : `${last(who!)} scores` });
      else if (e.type === "save") list.push({ kind: "save", clock, order, side, who, points, text: `${last(who!)} makes the save` });
      else list.push({ kind: e.type === "redCard" ? "red" : "yellow", clock, order, side, who, points, text: e.type === "redCard" ? `${last(who!)} is sent off` : `${last(who!)} is booked` });
    }
  } else {
    const rng = streamFor(r.seed, f.id, "football:reel"), consistent = seed.startsWith("2."), teams = [r.home.athletes, r.away.athletes];
    const add = (h: Omit<Highlight, "score" | "clock" | "order">) => { const s = Math.floor(rng() * 3590) + 5; list.push({ ...h, order: s, clock: "" }); };
    teams.forEach((team, i) => {
      const side = i as 0 | 1, foes = teams[1 - i], qb = team.find((a) => a.position === "QB")!.athleteId, passer = consistent ? qb : undefined;
      const big: { a: AthleteResult; y: number; run: boolean }[] = [];
      for (const a of team) {
        const s = a.stats, id = a.athleteId, catches = split(s.recYds, Math.max(s.receptions, s.recTD), rng, 1);
        for (let k = 0; k < s.recTD; k++) { const y = catches[k]; add({ kind: "catch", side, who: id, from: passer, yards: y, touchdown: true, points: [[id, (s.receptions ? PT.receptions : 0) + y * PT.recYds + PT.recTD], ...(passer ? [[passer, y * PT.passYds + PT.passTD] as [string, number]] : [])], text: `${last(id)} catches ${an(y)} ${y}-yard touchdown${passer ? ` from ${last(passer)}` : ""}` }); }
        for (const y of catches.slice(s.recTD)) if (y >= 15) big.push({ a, y, run: false });
        const runs = split(s.rushYds, s.rushTD + (a.position === "RB" ? 9 : 3), rng, s.rushTD ? 1 : 0);
        for (let k = 0; k < s.rushTD; k++) { const y = Math.max(1, runs[k]); add({ kind: "run", side, who: id, yards: y, touchdown: true, points: [[id, runs[k] * PT.rushYds + PT.rushTD]], text: `${last(id)} runs in ${an(y)} ${y}-yard touchdown` }); }
        for (const y of runs.slice(s.rushTD)) if (y >= 12) big.push({ a, y, run: true });
        for (let k = 0; k < s.sacks; k++) add({ kind: "sack", side, who: id, foe: foes.find((x) => x.position === "QB")!.athleteId, points: [[id, PT.sacks]], text: `${last(id)} sacks ${last(foes.find((x) => x.position === "QB")!.athleteId)}` });
      }
      for (const { a, y, run } of big.sort((x, z) => z.y - x.y).slice(0, 2)) { const id = a.athleteId; add({ kind: run ? "run" : "catch", side, who: id, from: run ? undefined : passer, yards: y, points: run ? [[id, y * PT.rushYds]] : [[id, PT.receptions + y * PT.recYds], ...(passer ? [[passer, y * PT.passYds] as [string, number]] : [])], text: run ? `${last(id)} breaks away for ${y} yards` : `${last(id)} takes a catch ${y} yards` }); }
      // Turnovers this side won. Those no listed athlete is credited with go to the unit.
      const club = clubById.get(clubs[side])!.name, foeQb = foes.find((x) => x.position === "QB")!, tds = new Map(team.map((a) => [a.athleteId, a.stats.defTD]));
      const score = (id: string) => { const n = tds.get(id) ?? 0; if (n) tds.set(id, n - 1); return n > 0; };
      let ints = foeQb.stats.interceptions; const losers = foes.flatMap((a) => Array<string>(a.stats.fumblesLost).fill(a.athleteId));
      for (const a of team) {
        const id = a.athleteId;
        for (let k = 0; k < a.stats.defInterceptions; k++) { const td = score(id), foe = ints-- > 0 ? foeQb.athleteId : undefined; add({ kind: "interception", side, who: id, foe, touchdown: td, points: [[id, PT.defInterceptions + (td ? PT.defTD : 0)], ...(foe ? [[foe, PT.interceptions] as [string, number]] : [])], text: `${last(id)} intercepts${foe ? ` ${last(foe)}` : ""}${td ? " and scores" : ""}` }); }
        for (let k = 0; k < a.stats.fumblesRecovered; k++) { const td = score(id), foe = losers.shift(); add({ kind: "fumble", side, who: id, foe, touchdown: td, points: [[id, PT.fumblesRecovered + (td ? PT.defTD : 0)], ...(foe ? [[foe, PT.fumblesLost] as [string, number]] : [])], text: `${last(id)} recovers ${foe ? `${last(foe)}’s` : "a"} fumble${td ? " and scores" : ""}` }); }
        for (let k = tds.get(id) ?? 0; k > 0; k--) add({ kind: "takeaway", side, who: id, touchdown: true, points: [[id, PT.defTD]], text: `${last(id)} scores on defence` });
      }
      for (; ints > 0; ints--) add({ kind: "interception", side, foe: foeQb.athleteId, points: [[foeQb.athleteId, PT.interceptions]], text: `${club} intercept ${last(foeQb.athleteId)}` });
      for (const foe of losers) add({ kind: "fumble", side, foe, points: [[foe, PT.fumblesLost]], text: `${club} recover ${last(foe)}’s fumble` });
    });
    for (const h of list) { const q = Math.floor(h.order / 900), left = 900 - (h.order % 900); h.clock = `Q${q + 1} ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`; }
    mark("kickoff", "Q1 15:00", 0, "Kick-off"); mark("half", "Half", 1799.5, "Half-time"); mark("full", "Final", 3600, "Final");
  }
  list = list.sort((a, b) => a.order - b.order);
  const score: [number, number] = [0, 0], moments = list.map((h) => { if (h.kind === "goal" || h.touchdown) score[h.side]++; return { ...h, points: h.points.filter(([, p]) => p), score: [...score] as [number, number] }; });
  return { sport, seed: r.seed, clubs, squads, moments, final: score };
}
/** Tagline position text, for captions. */
export const role = (id: string) => `${pos(id)}, ${byId.get(id)!.club}`;
