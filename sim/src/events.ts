// Session 6B.1 — Match event feed (the honesty core).
//
// A FixtureResult carries aggregates + fantasy points and NO timeline. This
// module derives a MatchEvent[] from those aggregates WITHOUT changing the
// result by one byte: simulate() is never re-run here, no existing stream is
// consumed, reordered or reseeded, and every event is read off the
// already-computed stat lines.
//
// Design rules (see 6B-SIM-REPORT.md for the full honesty argument):
//
// 1. NEW STREAMS ONLY. Timing/ordering draws come from one dedicated stream
//    per side, `soccer:events:<fixtureId>:<side>`, keyed on (seed, fixture).
//    The sim's streams (`soccer:<side>:team`, `soccer:<athleteId>`,
//    `soccer:<gkId>:saves`) are never touched, so FixtureResult output is
//    byte-identical before/after this module exists (proven by the
//    pre-6B snapshot regression test in test/events.test.ts).
//
// 2. ONLY WHAT THE STAT LINES IMPLY. Soccer stat lines are minutes, goals,
//    assists, cleanSheet, goalsConceded, saves, yellowCards, redCards. So
//    the only stat events are goal (scorer + assister where the aggregates
//    credit one — ~90% of goals have an assist; the rest are unassisted),
//    save (count == the GK's saves stat), yellowCard and redCard, plus the
//    structural markers kickoff / halftime / fulltime, which carry no stats.
//    Shots are NOT in the stat lines: a goal implies a shot and a save
//    implies a shot on target, so those are part of the goal/save event
//    itself — but no shooter is ever named on a save (the aggregates do not
//    say who shot), and off-target shots, pass chains and positional play
//    are NOT events. They are connective play the viewer stages, and must
//    never appear in this feed.
//
// 3. MINUTES ARE PLAUSIBLE. An athlete's minutes stat says how long they
//    played, not when. The feed adopts the substitute reading the brief
//    states: a <90-minute athlete entered at minute 91-minutes and played
//    to 90, so their events fall in [91-minutes, 90]. A 90-minute athlete
//    may event anywhere in 1–90. The alternative reading (started, subbed
//    off at minute m) is equally consistent with the aggregates; the feed
//    has to pick one, and the substitute reading is the one the brief's own
//    example uses ("a 62-minute substitute cannot score at minute 30").
//    Red cards are drawn LAST, after the athlete's other events, from
//    [last other event, 90]: a sent-off athlete cannot event afterwards,
//    so drawing a red first could strand a goal its scorer is credited
//    with (or an assist its assister is credited with) at a minute no
//    honest timeline can express. Same-minute events order before the red.
//
// 4. ASSISTS ARE A MATCHING, NOT A GUESS. The aggregates say how many
//    assists each athlete has, not which goal each assist belongs to. Assist
//    credits are paired to goal slots with Kuhn's augmenting-path algorithm
//    under the sim's own rule (assister != scorer); the sim guarantees a
//    feasible pairing exists, and the pairing is deterministic in athlete-id
//    order. Timing is drawn AFTER pairing, inside the intersection of the
//    scorer's and assister's windows, so an assist can never be scheduled
//    at a minute its assister was not on the pitch.
//
// 5. FP IS COMPUTED, NEVER INVENTED. Each event carries fpDelta, the FP
//    consequence of that event's stat change, computed from the scoring
//    table (scoreSoccer deltas): goal by position, assist +3, yellow -1,
//    red -3, saves +1 per 3 saves (so only the 3rd/6th/9th save carries
//    +1). Clean-sheet and goals-conceded FP are team-level outcomes of the
//    final scoreline, not of any single event, so they ride on the fulltime
//    marker. Appearance points are not events at all. Consequence: for
//    every athlete, sum(fpDelta over all events) + appearance points ==
//    their fp in the FixtureResult (checked by the trace test).
import { streamFor, type Rng } from "./rng.ts";
import { SOCCER_SCORING } from "./scoring/score.ts";
import type { Fixture, FixtureResult, TeamResult } from "./types.ts";

export type MatchEventType =
  | "kickoff"
  | "goal"
  | "save"
  | "yellowCard"
  | "redCard"
  | "halftime"
  | "fulltime";

export interface MatchEvent {
  /** What happened. Only goal/save/yellowCard/redCard carry stats; the rest
   *  are structural markers with an empty fpDelta. */
  type: MatchEventType;
  /** 0 = kickoff; 1–90 otherwise. Halftime is 45, fulltime is 90. */
  minute: number;
  /** Extra minutes past 45 or 90 (e.g. minute 45 + stoppage 2 == 45+2).
   *  Present only when > 0. */
  stoppage?: number;
  /** Index in the final sorted feed (0-based). Sorting is by
   *  (minute, stoppage, type, side), so sequence == position. */
  sequence: number;
  /** The team the event belongs to; null for kickoff/halftime/fulltime,
   *  which are match-level. For a save this is the GK's (defending) team —
   *  the shooter is NOT in the stat lines and is never named. */
  teamId: string | null;
  /** Primary actor: scorer (goal), GK (save), carded athlete. */
  athleteId?: string;
  /** Goal only, when the aggregates credit an assist for this goal. */
  assisterId?: string;
  /** Goal only: the GK on the conceding side. */
  opponentGkId?: string;
  /** FP consequence of this event, computed from the scoring table
   *  (scoreSoccer deltas). Zero entries are omitted; an empty object means
   *  the event carries no FP on its own. */
  fpDelta: Record<string, number>;
}

export interface MatchFeed {
  fixtureId: string;
  seed: string;
  sport: "soccer";
  homeScore: number;
  awayScore: number;
  events: MatchEvent[];
}

const TYPE_RANK: Record<MatchEventType, number> = {
  kickoff: -1,
  goal: 0,
  save: 1,
  yellowCard: 2,
  redCard: 3,
  halftime: 4,
  fulltime: 5,
};

interface Slot {
  kind: "goal" | "save" | "yellowCard" | "redCard";
  athleteId: string;
  /** Creation order within the side; tiebreaks same-minute ordering. */
  drawOrder: number;
  /** Playing window from the minutes stat (substitute reading). */
  lo: number;
  hi: number;
  /** Goal only: paired assister (Kuhn matching over assist credits). */
  assisterId?: string;
}

interface TimedSlot extends Slot {
  minute: number;
  stoppage: number;
}

/** Playing window for an athlete from their minutes stat. */
function playingWindow(minutes: number, athleteId: string): { lo: number; hi: number } {
  if (minutes >= 90) return { lo: 1, hi: 90 };
  if (minutes <= 0) {
    throw new Error(
      `deriveEvents: athlete ${athleteId} played ${minutes} minutes but has stat events — no plausible minute exists`,
    );
  }
  // Substitute reading: entered at 91-minutes, played to 90.
  return { lo: 91 - minutes, hi: 90 };
}

function drawMinute(rng: Rng, lo: number, hi: number): { minute: number; stoppage: number } {
  if (lo > hi) throw new Error(`deriveEvents: empty minute window [${lo}, ${hi}]`);
  const minute = lo + Math.floor(rng() * (hi - lo + 1));
  let stoppage = 0;
  if (minute === 45) stoppage = Math.floor(rng() * 3); // 45+0..45+2
  else if (minute === 90) stoppage = Math.floor(rng() * 6); // 90+0..90+5
  return { minute, stoppage };
}

/**
 * Pair assist credits to goal slots. credits is one athlete id per assist
 * credit, in athlete-id order; the result is one assister per goal slot (or
 * undefined for an unassisted goal). Constraint: assister != scorer — the
 * sim's own rule, so a feasible pairing always exists for sim output.
 * Deterministic: credits and slots are tried in athlete-id order.
 */
function pairAssists(goalSlots: Slot[], credits: string[]): (string | undefined)[] {
  const goalToCredit: number[] = new Array(goalSlots.length).fill(-1);
  const tryCredit = (c: number, seen: boolean[]): boolean => {
    for (let g = 0; g < goalSlots.length; g++) {
      if (seen[g] || goalSlots[g].athleteId === credits[c]) continue;
      seen[g] = true;
      if (goalToCredit[g] === -1 || tryCredit(goalToCredit[g], seen)) {
        goalToCredit[g] = c;
        return true;
      }
    }
    return false;
  };
  for (let c = 0; c < credits.length; c++) {
    if (!tryCredit(c, new Array(goalSlots.length).fill(false))) {
      throw new Error(
        `deriveEvents: assist credit for ${credits[c]} cannot be paired to any goal ` +
          `(assists exceed goals, or every goal was scored by ${credits[c]})`,
      );
    }
  }
  return goalSlots.map((_, g) => (goalToCredit[g] === -1 ? undefined : credits[goalToCredit[g]]));
}

function appearancePoints(minutes: number): number {
  const t = SOCCER_SCORING.appearance;
  if (minutes >= t.minMinutesForFull) return t.full;
  if (minutes > 0) return t.partial;
  return 0;
}

/** Team-level FP that belongs to the final scoreline, not to any one event:
 *  clean sheet (by position) and the conceded deduction (GK/DF, -1 per 2). */
function teamFulltimeDelta(team: TeamResult): Record<string, number> {
  const delta: Record<string, number> = {};
  for (const a of team.athletes) {
    let d = 0;
    if ((a.stats.cleanSheet ?? 0) === 1) d += SOCCER_SCORING.cleanSheetByPosition[a.position] ?? 0;
    if (SOCCER_SCORING.conceded.appliesTo.includes(a.position)) {
      d +=
        Math.floor((a.stats.goalsConceded ?? 0) / SOCCER_SCORING.conceded.perGoals) *
        SOCCER_SCORING.conceded.points;
    }
    if (d !== 0) delta[a.athleteId] = d;
  }
  return delta;
}

interface SideFeed {
  statEvents: MatchEvent[];
  fulltimeDelta: Record<string, number>;
}

function deriveSide(
  seed: string,
  fixture: Fixture,
  side: "home" | "away",
  team: TeamResult,
  oppLineup: Fixture["home"],
): SideFeed {
  const lineup = side === "home" ? fixture.home : fixture.away;
  const positionOf = new Map(lineup.athletes.map((a) => [a.id, a.position]));
  for (const a of team.athletes) {
    if (!positionOf.has(a.athleteId)) {
      throw new Error(`deriveEvents: result athlete ${a.athleteId} is not in the ${side} lineup`);
    }
  }
  const oppGk = oppLineup.athletes.find((a) => a.position === "GK");

  // ---- Build slots (deterministic order: athletes sorted by id). ----
  const athletes = [...team.athletes].sort((x, y) => x.athleteId.localeCompare(y.athleteId));
  let order = 0;
  const goalSlots: Slot[] = [];
  const saveSlots: Slot[] = [];
  const yellowSlots: Slot[] = [];
  const redSlots: Slot[] = [];
  const assistCredits: string[] = [];
  for (const a of athletes) {
    const s = a.stats;
    const w = playingWindow(s.minutes ?? 0, a.athleteId);
    for (let i = 0; i < (s.goals ?? 0); i++) goalSlots.push({ kind: "goal", athleteId: a.athleteId, drawOrder: order++, ...w });
    for (let i = 0; i < (s.assists ?? 0); i++) assistCredits.push(a.athleteId);
    const gk = positionOf.get(a.athleteId) === "GK";
    if (gk) for (let i = 0; i < (s.saves ?? 0); i++) saveSlots.push({ kind: "save", athleteId: a.athleteId, drawOrder: order++, ...w });
    for (let i = 0; i < (s.yellowCards ?? 0); i++) yellowSlots.push({ kind: "yellowCard", athleteId: a.athleteId, drawOrder: order++, ...w });
    for (let i = 0; i < (s.redCards ?? 0); i++) redSlots.push({ kind: "redCard", athleteId: a.athleteId, drawOrder: order++, ...w });
  }
  // ---- Pair assists to goals (before timing: timing must respect it). ----
  const assisters = pairAssists(goalSlots, assistCredits);
  goalSlots.forEach((slot, i) => {
    slot.assisterId = assisters[i];
  });

  // ---- Timing draws, from the side's dedicated events stream only. ----
  // Draw order is fixed: goals, saves, yellow cards, then red cards LAST.
  // Red cards must come last: a sent-off athlete cannot event afterwards,
  // so a red minute drawn first could land before the goal its scorer is
  // credited with (or before an assister even entered) and leave no honest
  // minute for that goal at all — the aggregates would be unexpressible.
  // Drawing reds after the athlete's other events, uniformly from
  // [last other event, 90], is a necessary condition of any honest
  // timeline, not a fabrication: the aggregates say a red happened, never
  // when, and any minute after the athlete's last other event is consistent.
  const rng = streamFor(seed, fixture.id, `soccer:events:${fixture.id}:${side}`);
  const timed: TimedSlot[] = [];
  const lastEventMinute = new Map<string, number>();
  const noteEvent = (slot: TimedSlot): void => {
    timed.push(slot);
    const mark = (id: string): void => {
      lastEventMinute.set(id, Math.max(lastEventMinute.get(id) ?? 0, slot.minute));
    };
    mark(slot.athleteId);
    // The assist happens at the goal minute: the assister must still be on
    // the pitch then, so their sending-off cannot precede it either.
    if (slot.kind === "goal" && slot.assisterId) mark(slot.assisterId);
  };
  const goalAssisterSlot = (slot: Slot): Slot | undefined => {
    if (!slot.assisterId) return undefined;
    const a = athletes.find((x) => x.athleteId === slot.assisterId)!;
    const w = playingWindow(a.stats.minutes ?? 0, a.athleteId);
    return { kind: "goal", athleteId: a.athleteId, drawOrder: -1, ...w };
  };
  for (const slot of goalSlots) {
    // A goal must fall inside BOTH the scorer's and the assister's windows.
    const assister = goalAssisterSlot(slot);
    const lo = assister ? Math.max(slot.lo, assister.lo) : slot.lo;
    const { minute, stoppage } = drawMinute(rng, lo, slot.hi);
    noteEvent({ ...slot, minute, stoppage });
  }
  for (const slot of saveSlots) {
    const { minute, stoppage } = drawMinute(rng, slot.lo, slot.hi);
    noteEvent({ ...slot, minute, stoppage });
  }
  for (const slot of yellowSlots) {
    const { minute, stoppage } = drawMinute(rng, slot.lo, slot.hi);
    noteEvent({ ...slot, minute, stoppage });
  }
  for (const slot of redSlots) {
    const lo = Math.max(slot.lo, lastEventMinute.get(slot.athleteId) ?? slot.lo);
    const { minute, stoppage } = drawMinute(rng, lo, slot.hi);
    noteEvent({ ...slot, minute, stoppage });
  }

  // ---- Build events (sequence assigned at the top level, after merging). ----
  const statEvents: MatchEvent[] = timed.map((slot) => {
    const fpDelta: Record<string, number> = {};
    const base: MatchEvent = {
      type: slot.kind,
      minute: slot.minute,
      sequence: -1,
      teamId: team.teamId,
      athleteId: slot.athleteId,
      fpDelta,
    };
    if (slot.stoppage > 0) base.stoppage = slot.stoppage;
    if (slot.kind === "goal") {
      const pos = positionOf.get(slot.athleteId)!;
      fpDelta[slot.athleteId] = SOCCER_SCORING.goalByPosition[pos] ?? 4;
      if (slot.assisterId) {
        base.assisterId = slot.assisterId;
        fpDelta[slot.assisterId] = SOCCER_SCORING.assist;
      }
      if (oppGk) base.opponentGkId = oppGk.id;
    } else if (slot.kind === "yellowCard") {
      fpDelta[slot.athleteId] = SOCCER_SCORING.yellowCard;
    } else if (slot.kind === "redCard") {
      fpDelta[slot.athleteId] = SOCCER_SCORING.redCard;
    }
    // Saves carry their FP after the global sort: +1 per 3 saves, so only
    // the 3rd/6th/9th save (in chronological order) scores. Set in deriveEvents.
    return base;
  });
  return { statEvents, fulltimeDelta: teamFulltimeDelta(team) };
}

/**
 * Derive the match event feed for a soccer FixtureResult.
 *
 * Pure function of (seed, fixture, result): the same inputs always produce
 * a byte-identical feed, and the FixtureResult is returned untouched —
 * deriveEvents reads aggregates, it never re-simulates. `director` is
 * accepted for call-site symmetry and ignored: the director already shaped
 * the result, and the feed is determined by the result alone.
 *
 * Throws for non-soccer fixtures, for a seed/fixtureId that does not match
 * the result, and for stat lines no honest timeline can express (e.g. more
 * assists than goals).
 */
export function deriveEvents(
  seed: string,
  fixture: Fixture,
  result: FixtureResult,
  _director?: { home?: string[]; away?: string[] },
): MatchFeed {
  if (fixture.sport !== "soccer" || result.sport !== "soccer") {
    throw new Error(`deriveEvents: event feed is soccer-only in 6B (got ${fixture.sport})`);
  }
  if (result.seed !== seed) {
    throw new Error(`deriveEvents: seed mismatch — result was simulated with seed ${result.seed}`);
  }
  if (result.fixtureId !== fixture.id) {
    throw new Error(`deriveEvents: fixture mismatch — result is for ${result.fixtureId}, not ${fixture.id}`);
  }

  const home = deriveSide(seed, fixture, "home", result.home, fixture.away);
  const away = deriveSide(seed, fixture, "away", result.away, fixture.home);

  // Merge both sides, sort chronologically, assign sequences, then resolve
  // the saves threshold in chronological order per GK.
  const sideRank = (teamId: string | null): number => (teamId === fixture.home.teamId ? 0 : 1);
  const statEvents = [...home.statEvents, ...away.statEvents].sort((a, b) => {
    if (a.minute !== b.minute) return a.minute - b.minute;
    const sa = a.stoppage ?? 0;
    const sb = b.stoppage ?? 0;
    if (sa !== sb) return sa - sb;
    if (TYPE_RANK[a.type] !== TYPE_RANK[b.type]) return TYPE_RANK[a.type] - TYPE_RANK[b.type];
    if (sideRank(a.teamId) !== sideRank(b.teamId)) return sideRank(a.teamId) - sideRank(b.teamId);
    return 0; // same minute/stoppage/type/side: order between them is unobservable
  });
  const saveCount = new Map<string, number>();
  for (const e of statEvents) {
    if (e.type === "save" && e.athleteId) {
      const n = (saveCount.get(e.athleteId) ?? 0) + 1;
      saveCount.set(e.athleteId, n);
      if (n % SOCCER_SCORING.saves.perSaves === 0) {
        e.fpDelta[e.athleteId] = SOCCER_SCORING.saves.points;
      }
    }
  }

  const kickoff: MatchEvent = { type: "kickoff", minute: 0, sequence: -1, teamId: null, fpDelta: {} };
  const halftime: MatchEvent = { type: "halftime", minute: 45, sequence: -1, teamId: null, fpDelta: {} };
  const fulltimeDelta = { ...home.fulltimeDelta, ...away.fulltimeDelta };
  const fulltime: MatchEvent = { type: "fulltime", minute: 90, sequence: -1, teamId: null, fpDelta: fulltimeDelta };

  const firstHalf = statEvents.filter((e) => e.minute <= 45);
  const secondHalf = statEvents.filter((e) => e.minute > 45);
  const events = [kickoff, ...firstHalf, halftime, ...secondHalf, fulltime];
  events.forEach((e, i) => {
    e.sequence = i;
  });

  const homeScore = statEvents.filter((e) => e.type === "goal" && e.teamId === fixture.home.teamId).length;
  const awayScore = statEvents.filter((e) => e.type === "goal" && e.teamId === fixture.away.teamId).length;
  return { fixtureId: fixture.id, seed, sport: "soccer", homeScore, awayScore, events };
}

export { appearancePoints };
