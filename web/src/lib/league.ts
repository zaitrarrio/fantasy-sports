// Fantasy league rules: draft, rosters, lineups, schedule, availability,
// transfers, trades, standings. Pure functions over plain JSON state.
// Match results and fantasy points always come from the sim engine in /sim.
import {
  FOOTBALL_SCORING, SOCCER_SCORING, deriveEvents, scoreFootball, simulate,
  type AthleteResult, type Fixture, type FixtureResult,
} from "../../../sim/src/index.ts";
import { streamFor } from "../../../sim/src/rng.ts";

import {athletes as ATHLETES,clubs as CLUBS,sports,leagues,slots,type Sport} from "./registry.ts"
import {HOOPS_POINTS,type Stat} from "../../../sim/src/basketball.ts"
export {sports,leagues,title,type Sport} from "./registry.ts"
export {HOOPS_POINTS}
function perLeague<T>(fn:(s:Sport)=>T){return Object.fromEntries(sports.map(s=>[s,fn(s)])) as Record<Sport,T>}
export type ManagerId = "me" | "siren" | "solaris" | "ember";
export interface Slot { label: string; accepts: string[] }
export interface Week {
  totals: Record<ManagerId, number>;
  lineups: Record<ManagerId, (string | null)[]>;
  pairs: [ManagerId, ManagerId][];
}
export interface League {
  sport: Sport;
  seed: string;
  teamName: string;
  phase: "draft" | "season" | "done";
  picks: string[];
  rosters: Record<ManagerId, string[]>;
  lineup: (string | null)[];
  history: Week[];
  moves: { week: number; text: string }[];
}

export const MANAGERS: { id: ManagerId; name: string }[] = [
  { id: "me", name: "Valkyrie XI" }, { id: "siren", name: "Siren Storm" },
  { id: "solaris", name: "Solaris Dynasty" }, { id: "ember", name: "Ember Court" },
];
export const SPORT_NAME=perLeague(s=>leagues[s].name)
export const SLOTS=perLeague(s=>slots[leagues[s].game].map(spec=>{
 const [label,positions]=spec.split(":")
 return {label,accepts:(positions??label).split(",")}
}))
export const ROSTER = 6;
export const REGULAR_WEEKS = 9;
export const FINAL_WEEK = 10;
const PRESEASON = 8;
const IDS = MANAGERS.map((m) => m.id);

export const byId = new Map<string, typeof ATHLETES[number]>(ATHLETES.map((a) => [a.id, a]));
export const clubByName = new Map(CLUBS.map((c) => [c.name, c]));
export const clubById = new Map(CLUBS.map((c) => [c.id, c]));
export const pos = (id: string): string => { const a = byId.get(id)!; return a.flexOf ?? a.position ?? "?"; };
const POOL=perLeague(s=>ATHLETES.filter(a=>a.league===s&&a.club).map(a=>a.id))
export const pool = (s: Sport) => POOL[s];
export const positions = (s: Sport) => [...new Set(SLOTS[s].flatMap((x) => x.accepts))];
const round1 = (n: number) => Math.round(n * 10) / 10;
export const fmt = (n: number) => round1(n).toFixed(1);

// ---------- schedule, availability, results ----------
const PAIRS = [[[0, 3], [1, 2]], [[0, 2], [3, 1]], [[0, 1], [2, 3]]];
const rotate = (round: number) => PAIRS[((round % 3) + 3) % 3].map(([a, b]) => (round % 2 === 0 ? [a, b] : [b, a]));

export interface Out { until: number; reason: string }
const REASONS = ["Ankle", "Hamstring", "Knock", "Illness", "Calf", "Shoulder"];
/** Athletes unavailable in a week. At most one per club. Goalkeepers and
 *  quarterbacks are exempt because every one of them is on a roster. */
export function outs(sport: Sport, seed: string, week: number): Map<string, Out> {
  const out = new Map<string, Out>();
  if (week < 1) return out;
  for (const club of CLUBS.filter((c) => c.league === sport)) {
    const squad = POOL[sport].filter((id) => byId.get(id)!.club === club.name && !["GK", "QB"].includes(pos(id)));
    for (const start of [week - 1, week]) {
      if (start < 1) continue;
      const rng = streamFor(seed, `w${start}`, `out:${club.id}`);
      if (rng() >= 0.34) continue;
      const id = squad[Math.floor(rng() * squad.length)];
      const until = start + (rng() < 0.4 ? 1 : 0);
      const reason = REASONS[Math.floor(rng() * REASONS.length)];
      if (until >= week) { out.set(id, { until, reason }); break; }
    }
  }
  return out;
}

export function fixtures(sport: Sport, seed: string, week: number): Fixture[] {
  const clubs = CLUBS.filter((c) => c.league === sport), missing = outs(sport, seed, week);
  const side = (i: number) => ({
    teamId: clubs[i].id,
    athletes: POOL[sport].filter((id) => byId.get(id)!.club === clubs[i].name && !missing.has(id))
      .map((id) => ({ id, position: pos(id), rating: byId.get(id)!.rating })),
  });
  return rotate(week).map(([h, a]) => ({ id: `${sport}-${clubs[h].id}-${clubs[a].id}-w${week}`, sport:leagues[sport].game, home: side(h), away: side(a) }));
}

/** Football seasons whose seed starts with this have their stat lines balanced. Earlier saves keep the results they had. */
const BOOKED = "2.";
/** The sim rolls every football stat line on its own, so a passer's numbers need not match her
 *  receivers'. This makes one consistent game book out of them, then rescores with the sim's table. */
export function balanceBook(r: FixtureResult): FixtureResult {
  const n: FixtureResult = structuredClone(r), sides = [n.home, n.away];
  const sum = (as: AthleteResult[], k: string) => as.reduce((x, a) => x + a.stats[k], 0);
  sides.forEach((side, i) => {
    const s = (p: string) => side.athletes.filter((a) => a.position === p), foes = sides[1 - i].athletes, qb = s("QB")[0].stats;
    for (const { stats } of side.athletes) {
      stats.receptions = Math.max(stats.receptions, stats.recTD);
      stats.recYds = stats.receptions ? Math.max(stats.recYds, stats.receptions) : 0;
      stats.rushYds = Math.max(stats.rushYds, stats.rushTD);
    }
    qb.passYds = sum(side.athletes, "recYds"); qb.passTD = sum(side.athletes, "recTD");
    qb.interceptions = Math.max(qb.interceptions, sum(foes, "defInterceptions"));
    qb.fumblesLost += Math.max(0, sum(foes, "fumblesRecovered") - sum(side.athletes, "fumblesLost"));
  });
  for (const side of sides) {
    for (const a of side.athletes) a.fp = scoreFootball(a.stats);
    side.totalFp = Math.round(side.athletes.reduce((x, a) => x + a.fp, 0) * 100) / 100;
  }
  return n;
}
const cache = new Map<string, { fx: Fixture[]; results: FixtureResult[]; lines: Map<string, AthleteResult> }>();
export function weekResults(sport: Sport, seed: string, week: number) {
  const key = `${sport}|${seed}|${week}`;
  let hit = cache.get(key);
  if (!hit) {
    const fx = fixtures(sport, seed, week), raw = fx.map((f) => simulate(`${seed}:w${week}`, f));
    const results = leagues[sport].game === "football" && seed.startsWith(BOOKED) ? raw.map(balanceBook) : raw;
    hit = { fx, results, lines: new Map(results.flatMap((r) => [...r.home.athletes, ...r.away.athletes]).map((a) => [a.athleteId, a])) };
    // Keep four complete season equivalents across leagues. Evicted weeks replay from the seed.
    if (cache.size >= 4 * (PRESEASON + FINAL_WEEK)) cache.delete(cache.keys().next().value!);
    cache.set(key, hit);
  }
  return hit;
}
export const lineOf = (l: League, week: number, id: string) => weekResults(l.sport, l.seed, week).lines.get(id) ?? null;

export function fixtureFor(sport: Sport, seed: string, week: number, id: string) {
  const clubId = clubByName.get(byId.get(id)!.club!)!.id;
  const f = fixtures(sport, seed, week).find((x) => x.home.teamId === clubId || x.away.teamId === clubId)!;
  const home = f.home.teamId === clubId;
  return { opponent: clubById.get(home ? f.away.teamId : f.home.teamId)!, home };
}

export interface Form { avg: number; games: number; best: number; season: { week: number; fp: number | null }[]; seasonAvg: number | null; preAvg: number }
const formCache = new Map<string, Map<string, Form>>();
/** Averages of matches already played: eight preseason rounds, then the season so far. */
export function form(l: Pick<League, "sport" | "seed" | "history">): Map<string, Form> {
  const key = `${l.sport}|${l.seed}|${l.history.length}`;
  const hit = formCache.get(key);
  if (hit) return hit;
  const out = new Map<string, Form>();
  const pre = Array.from({ length: PRESEASON }, (_, i) => weekResults(l.sport, l.seed, i - PRESEASON).lines);
  const wks = l.history.map((_, i) => weekResults(l.sport, l.seed, i + 1).lines);
  for (const id of POOL[l.sport]) {
    const p = pre.map((r) => r.get(id)!.fp), season = wks.map((r, i) => ({ week: i + 1, fp: r.get(id)?.fp ?? null }));
    const s = season.flatMap((x) => (x.fp === null ? [] : [x.fp])), sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
    out.set(id, { avg: sum([...p, ...s]) / (p.length + s.length), games: s.length, best: Math.max(...(s.length ? s : p)), season, seasonAvg: s.length ? sum(s) / s.length : null, preAvg: sum(p) / p.length });
  }
  if (formCache.size >= 4 * (FINAL_WEEK + 1)) formCache.delete(formCache.keys().next().value!);
  formCache.set(key, out);
  return out;
}

/** Fantasy points explained line by line, from the same tables the sim scores with. */
export function breakdown(id: string, r: AthleteResult): { label: string; points: number }[] {
  const s = r.stats, rows: { label: string; points: number }[] = [], add = (label: string, points: number) => { if (points) rows.push({ label, points }); };
  const n = (v: number, one: string, many = one + "s") => `${v} ${v === 1 ? one : many}`;
  if (byId.get(id)!.sport==="basketball"){
    for(const key of Object.keys(HOOPS_POINTS) as Stat[]) add(n(s[key],key.slice(0,-1)),s[key]*HOOPS_POINTS[key])
    return rows
  }
  if (byId.get(id)!.sport === "football") {
    const names: Record<string, [string, string?]> = {
      passYds: ["passing yard"], passTD: ["passing touchdown"], interceptions: ["interception thrown", "interceptions thrown"], rushYds: ["rushing yard"], rushTD: ["rushing touchdown"],
      receptions: ["catch", "catches"], recYds: ["receiving yard"], recTD: ["receiving touchdown"], fumblesLost: ["fumble lost", "fumbles lost"], tackles: ["tackle"], sacks: ["sack"],
      defInterceptions: ["interception"], fumblesRecovered: ["fumble recovered", "fumbles recovered"], defTD: ["defensive touchdown"],
    };
    for (const k in names) add(n(s[k] ?? 0, names[k][0], names[k][1]), (s[k] ?? 0) * FOOTBALL_SCORING.pointsPerUnit[k]);
    return rows;
  }
  const t = SOCCER_SCORING, p = r.position;
  add(n(s.minutes, "minute"), s.minutes >= t.appearance.minMinutesForFull ? t.appearance.full : t.appearance.partial);
  add(n(s.goals, "goal"), s.goals * t.goalByPosition[p]);
  add(n(s.assists, "assist"), s.assists * t.assist);
  if (s.cleanSheet) add("Clean sheet", t.cleanSheetByPosition[p]);
  if (t.conceded.appliesTo.includes(p)) add(`${n(s.goalsConceded, "goal")} conceded`, Math.floor(s.goalsConceded / t.conceded.perGoals) * t.conceded.points);
  if (t.saves.appliesTo.includes(p)) add(n(s.saves, "save"), Math.floor(s.saves / t.saves.perSaves) * t.saves.points);
  add(n(s.yellowCards, "yellow card"), s.yellowCards * t.yellowCard);
  add(n(s.redCards, "red card"), s.redCards * t.redCard);
  return rows;
}
export function summary(id: string, r: AthleteResult): string {
  const rows = breakdown(id, r).filter((x) => !/minute/.test(x.label)).sort((a, b) => Math.abs(b.points) - Math.abs(a.points)).slice(0, 2);
  return rows.length ? rows.map((x) => x.label).join(", ") : byId.get(id)!.sport === "soccer" ? `${r.stats.minutes} minutes` : "No scoring stats";
}
/** Goals from a soccer week's matches, read off the sim's event feed. */
export function matchFeeds(l: League, week: number) {
  const { fx, results } = weekResults(l.sport, l.seed, week);
  if (l.sport !== "soccer") return [];
  return fx.map((f, i) => {
    const feed = deriveEvents(results[i].seed, f, results[i]);
    return { home: clubById.get(f.home.teamId)!, away: clubById.get(f.away.teamId)!, homeScore: feed.homeScore, awayScore: feed.awayScore, goals: feed.events.filter((e) => e.type === "goal") };
  });
}

// ---------- rosters ----------
const single = (s: Sport) => SLOTS[s].filter((x) => x.label !== "FLEX");
/** Best legal starting five by `value`. Athletes who are out go in only if nobody else fits. */
export function bestLineup(sport: Sport, ids: string[], value: (id: string) => number, missing: Map<string, Out> = new Map()): (string | null)[] {
  const slots = SLOTS[sport]; let best: (string | null)[] = slots.map(() => null), top = -Infinity;
  const walk = (i: number, used: Set<string>, cur: (string | null)[], sum: number) => {
    if (i === slots.length) { if (sum > top) { top = sum; best = [...cur]; } return; }
    for (const id of ids) if (!used.has(id) && slots[i].accepts.includes(pos(id))) { used.add(id); cur.push(id); walk(i + 1, used, cur, sum + (missing.has(id) ? 0 : 100 + value(id))); cur.pop(); used.delete(id); }
    cur.push(null); walk(i + 1, used, cur, sum - 1000); cur.pop();
  };
  walk(0, new Set<string>(), [], 0);
  return best;
}
const covers = (sport: Sport, ids: string[], size: number) => {
  if (ids.filter((id) => ["GK", "QB"].includes(pos(id))).length > 1) return false;
  const lacking = bestLineup(sport, ids, () => 1).filter((x) => !x).length;
  return lacking <= size - ids.length;
};
export const legalRoster = (sport: Sport, ids: string[]) => ids.length === ROSTER && covers(sport, ids, ROSTER) && bestLineup(sport, ids, () => 1).every(Boolean);

// ---------- draft ----------
export const TOTAL_PICKS = ROSTER * 4;
export const rosterOwner = (l: League, id: string) => IDS.find((m) => l.rosters[m].includes(id)) ?? null;
export const freeAgents = (l: League) => POOL[l.sport].filter((id) => !rosterOwner(l, id));
export function draftOrder(seed: string): ManagerId[] {
  const o = [...IDS], rng = streamFor(seed, "draft", "order");
  for (let i = 3; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; }
  return o;
}
export function onClock(l: League): ManagerId | null {
  const n = l.picks.length; if (n >= TOTAL_PICKS) return null;
  const o = draftOrder(l.seed), r = Math.floor(n / 4), i = n % 4;
  return o[r % 2 ? 3 - i : i];
}
/** Why a pick is not allowed, or null. Also protects the supply every team still needs. */
export function pickProblem(l: League, m: ManagerId, id: string): string | null {
  if(!POOL[l.sport].includes(id)) return "Different league";
  if (rosterOwner(l, id)) return "Already drafted";
  const mine = [...l.rosters[m], id];
  if (["GK", "QB"].includes(pos(id)) && l.rosters[m].some((x) => pos(x) === pos(id))) return `You already have a ${pos(id)}`;
  if (!covers(l.sport, mine, ROSTER)) return "You still need other positions";
  const left = freeAgents(l).filter((x) => x !== id);
  for (const s of single(l.sport)) {
    const need = IDS.filter((x) => !(x === m ? mine : l.rosters[x]).some((y) => s.accepts.includes(pos(y)))).length;
    if (left.filter((x) => s.accepts.includes(pos(x))).length < need) return `Other teams still need a ${s.label}`;
  }
  return null;
}
export function newLeague(sport: Sport, seed: string, teamName: string): League {
  return { sport, seed: leagues[sport].game === "football" && !seed.startsWith(BOOKED) ? BOOKED + seed : seed, teamName: teamName.trim() || leagues[sport].team, phase: "draft", picks: [], rosters: { me: [], siren: [], solaris: [], ember: [] }, lineup: SLOTS[sport].map(() => null), history: [], moves: [] };
}
export function autoPick(l: League, m: ManagerId): string {
  const f = form(l), left = freeAgents(l).filter((id) => !pickProblem(l, m, id)), rng = streamFor(l.seed, "draft", `pick${l.picks.length}`);
  const base = (p: string) => { const v = POOL[l.sport].filter((x) => pos(x) === p).map((x) => f.get(x)!.avg).sort((a, b) => b - a); return v[Math.min(v.length - 1, 4)]; };
  return left.map((id) => ({ id, v: f.get(id)!.avg - base(pos(id)) + (m === "me" ? 0 : rng() * 1.6) - (["GK", "QB"].includes(pos(id)) ? 0.5 : 0) })).sort((a, b) => b.v - a.v)[0].id;
}
export function pick(l: League, id: string): League {
  const m = onClock(l); if (!m) return l;
  const problem = pickProblem(l, m, id); if (problem) throw new Error(problem);
  const n: League = { ...l, picks: [...l.picks, id], rosters: { ...l.rosters, [m]: [...l.rosters[m], id] } };
  if (n.picks.length < TOTAL_PICKS) return n;
  return { ...n, phase: "season", lineup: autoLineup(n, "me") };
}

// ---------- season ----------
export const week = (l: League) => l.history.length + 1;
export const teamName = (l: League, m: ManagerId) => (m === "me" ? l.teamName : MANAGERS.find((x) => x.id === m)!.name);
export const autoLineup = (l: League, m: ManagerId) => bestLineup(l.sport, l.rosters[m], (id) => form(l).get(id)!.avg, outs(l.sport, l.seed, week(l)));

export interface Row { id: ManagerId; w: number; l: number; t: number; pf: number; pa: number }
export function standings(l: League): Row[] {
  const rows = new Map(IDS.map((id) => [id, { id, w: 0, l: 0, t: 0, pf: 0, pa: 0 } as Row]));
  for (const wk of l.history.slice(0, REGULAR_WEEKS)) for (const [a, b] of wk.pairs) {
    const A = rows.get(a)!, B = rows.get(b)!, x = wk.totals[a], y = wk.totals[b];
    A.pf += x; A.pa += y; B.pf += y; B.pa += x;
    if (x > y) { A.w++; B.l++; } else if (y > x) { B.w++; A.l++; } else { A.t++; B.t++; }
  }
  return [...rows.values()].sort((a, b) => b.w + b.t / 2 - a.w - a.t / 2 || b.pf - a.pf || IDS.indexOf(a.id) - IDS.indexOf(b.id));
}
export function pairings(l: League, wk: number): [ManagerId, ManagerId][] {
  if (wk < FINAL_WEEK) return rotate(wk).map(([a, b]) => [IDS[a], IDS[b]]);
  const s = standings(l); return [[s[0].id, s[1].id], [s[2].id, s[3].id]];
}
export const opponentOf = (l: League, wk: number, m: ManagerId = "me"): ManagerId => { const p = (l.history[wk - 1]?.pairs ?? pairings(l, wk)).find((x) => x.includes(m))!; return p[0] === m ? p[1] : p[0]; };
export const totalOf = (l: League, wk: number, line: (string | null)[]) => round1(line.reduce((s, id) => s + (id ? lineOf(l, wk, id)?.fp ?? 0 : 0), 0));

export function setSlot(l: League, slot: number, id: string): League {
  const line = [...l.lineup], from = line.indexOf(id), old = line[slot];
  if (!l.rosters.me.includes(id) || !SLOTS[l.sport][slot].accepts.includes(pos(id))) return l;
  if (from >= 0) line[from] = old && SLOTS[l.sport][from].accepts.includes(pos(old)) ? old : null;
  line[slot] = id;
  return { ...l, lineup: line.map((x) => x) };
}
export function playWeek(l: League): League {
  if (l.phase !== "season") return l;
  const wk = week(l), pairs = pairings(l, wk);
  const lineups = Object.fromEntries(IDS.map((m) => [m, m === "me" ? l.lineup : autoLineup(l, m)])) as Week["lineups"];
  const totals = Object.fromEntries(IDS.map((m) => [m, totalOf(l, wk, lineups[m])])) as Week["totals"];
  const n: League = { ...l, history: [...l.history, { totals, lineups, pairs }] };
  if (wk >= FINAL_WEEK) return { ...n, phase: "done" };
  return rivalsMove(n);
}
export function champion(l: League): ManagerId | null {
  const f = l.history[FINAL_WEEK - 1]; if (!f) return null;
  const [a, b] = f.pairs[0]; return f.totals[b] > f.totals[a] ? b : a; // a tied final goes to the higher seed
}
/** After each week, each rival may make one free-agent move, for cover or a clear upgrade. */
function rivalsMove(l: League): League {
  let n = l;
  for (const m of IDS.slice(1)) {
    const f = form(n), missing = outs(n.sport, n.seed, week(n)); let best: { add: string; drop: string; gain: number } | null = null;
    for (const add of freeAgents(n)) if (!missing.has(add)) for (const drop of n.rosters[m]) {
      if (!legalRoster(n.sport, n.rosters[m].map((x) => (x === drop ? add : x)))) continue;
      const gain = f.get(add)!.avg - f.get(drop)!.avg;
      if (gain > (n.sport === "soccer" ? 0.8 : 2.5) && (!best || gain > best.gain)) best = { add, drop, gain };
    }
    if (best) n = swap(n, m, best.add, best.drop);
  }
  return n;
}
function swap(l: League, m: ManagerId, add: string, drop: string): League {
  return { ...l, rosters: { ...l.rosters, [m]: l.rosters[m].map((x) => (x === drop ? add : x)) }, moves: [{ week: week(l), text: `${teamName(l, m)} signed ${byId.get(add)!.fullName} and released ${byId.get(drop)!.fullName}` }, ...l.moves] };
}
const reseat = (l: League): League => (l.lineup.every((id) => id && l.rosters.me.includes(id)) ? l : { ...l, lineup: autoLineup(l, "me") });
export function signProblem(l: League, add: string, drop: string): string | null {
  if (l.phase !== "season") return "The season is over";
  if (!POOL[l.sport].includes(add)) return "Different league";
  if (rosterOwner(l, add)) return "Already on another team";
  return legalRoster(l.sport, l.rosters.me.map((x) => (x === drop ? add : x))) ? null : `You would be short of a ${pos(drop)}`;
}
export function sign(l: League, add: string, drop: string): League {
  if (signProblem(l, add, drop)) return l;
  const n = swap(l, "me", add, drop), i = l.lineup.indexOf(drop);
  if (i >= 0 && SLOTS[l.sport][i].accepts.includes(pos(add))) return { ...n, lineup: l.lineup.map((x) => (x === drop ? add : x)) };
  return reseat({ ...n, lineup: l.lineup.map((x) => (x === drop ? null : x)) });
}
export interface TradeReply { ok: boolean; why: string }
export function tradeReply(l: League, give: string, get: string): TradeReply {
  const m = rosterOwner(l, get); if (!m || m === "me" || l.phase !== "season") return { ok: false, why: "That trade is not possible" };
  if (!legalRoster(l.sport, l.rosters.me.map((x) => (x === give ? get : x)))) return { ok: false, why: `You would be short of a ${pos(give)}` };
  if (!legalRoster(l.sport, l.rosters[m].map((x) => (x === get ? give : x)))) return { ok: false, why: `${teamName(l, m)} would be short of a ${pos(get)}` };
  const f = form(l), hurt = outs(l.sport, l.seed, week(l)).has(give) ? 1 : 0, diff = f.get(give)!.avg - hurt - f.get(get)!.avg;
  return diff >= 0 ? { ok: true, why: `${teamName(l, m)} accept` } : { ok: false, why: `${teamName(l, m)} decline. They want someone averaging at least ${fmt(f.get(get)!.avg)}` };
}
export function trade(l: League, give: string, get: string): League {
  if (!tradeReply(l, give, get).ok) return l; const m = rosterOwner(l, get)!;
  const n: League = { ...l, rosters: { ...l.rosters, me: l.rosters.me.map((x) => (x === give ? get : x)), [m]: l.rosters[m].map((x) => (x === get ? give : x)) }, moves: [{ week: week(l), text: `${l.teamName} traded ${byId.get(give)!.fullName} to ${teamName(l, m)} for ${byId.get(get)!.fullName}` }, ...l.moves] };
  const i = l.lineup.indexOf(give);
  if (i >= 0 && SLOTS[l.sport][i].accepts.includes(pos(get))) return { ...n, lineup: l.lineup.map((x) => (x === give ? get : x)) };
  return reseat({ ...n, lineup: l.lineup.map((x) => (x === give ? null : x)) });
}
/** Rejects anything saved by an older or damaged version rather than crashing on it. */
export function validLeague(x: unknown): x is League {
  const l = x as League;
  try {
    if (!sports.includes(l.sport) || typeof l.seed !== "string" || typeof l.teamName !== "string" || !["draft", "season", "done"].includes(l.phase)) return false;
    const all = IDS.flatMap((m) => l.rosters[m]);
    return all.length === new Set(all).size && all.every((id) => POOL[l.sport].includes(id)) && l.picks.length <= TOTAL_PICKS && l.lineup.length === 5 && l.history.length <= FINAL_WEEK && Array.isArray(l.moves)
      && (l.phase === "draft" || IDS.every((m) => legalRoster(l.sport, l.rosters[m])));
  } catch { return false; }
}
