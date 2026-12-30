# Session 6B.1 — Sim Event Feed Report

**Scope:** `sim/` only (source + tests + reports). Canon, registry values,
`web/`, `games/` and the live site untouched. $0 budget, no generation.

**Deliverables**

| File | What it is |
|---|---|
| `sim/src/events.ts` | `MatchEvent` / `MatchFeed` types + `deriveEvents(seed, fixture, result, director?)` |
| `sim/src/index.ts` | Exports `deriveEvents`, `appearancePoints`, `MatchEvent`, `MatchEventType`, `MatchFeed` |
| `sim/test/events.test.ts` | Determinism, 100-fixture mechanical trace, pre-6B regression, launch-fixture reproduction |
| `sim/test/fixtures/pre-6b-snapshot.json` | 50 pre-change `FixtureResult`s (35 soccer, 15 football), sha256 `6fd5465fb209a0818c0ff7c47c4f5c1fefe7273c283297319eb284defba0b6e6` |
| `sim/6B-FIXTURE.json` | Launch fixture: fixture + seed + `FixtureResult` + event feed |
| `sim/scripts/gen-pre6b-snapshot.ts` | Generator for the snapshot (frozen fixture/seed list — do not extend) |
| `sim/scripts/find-launch-fixture.ts` | Seed search for the launch fixture (also exports `launchFixture()` from the registry) |
| `sim/scripts/gen-launch-fixture.ts` | Writes `6B-FIXTURE.json` for a chosen seed, asserting the brief's criteria |
| `sim/scripts/show-feed.ts` | One-off feed printer used while choosing the fixture |

## Design

`deriveEvents(seed, fixture, result)` is a pure function of its inputs. It
never re-simulates and never touches the sim's streams. `simulate()` output
is byte-identical before/after — proven by the regression test below, and by
`SANITY-REPORT.md` being byte-identical after a re-run
(md5 `eab904023106fff9bbc7422320232838` before and after).

**Timing draws come from new dedicated streams only.** One stream per side,
`soccer:events:<fixtureId>:<side>`, keyed on (seed, fixture) through the
existing `streamFor` (FNV-1a + splitmix32 + mulberry32). The sim's streams
(`soccer:<side>:team`, `soccer:<athleteId>`, `soccer:<gkId>:saves`) are never
consumed, reordered or reseeded. Fixed draw order per side: goals, saves,
yellow cards, then red cards last (see "Compromises found by testing").

**Assists are a matching, not a guess.** The aggregates say how many assists
each athlete has, not which goal each belongs to. Assist credits are paired
to goal slots with Kuhn's augmenting-path algorithm under the sim's own rule
(assister ≠ scorer); the sim guarantees a feasible pairing exists, and the
pairing is deterministic in athlete-id order. Timing is drawn *after*
pairing, inside the intersection of the scorer's and assister's playing
windows, so an assist can never be scheduled at a minute its assister was
not on the pitch. Goals with no paired credit are unassisted goals
(goals − assists per team, exactly).

**Minutes are plausible by the substitute reading.** An athlete's minutes
stat says how long they played, not when. The feed adopts the substitute
reading the brief states: a <90-minute athlete entered at minute 91−minutes
and played to 90, so their events fall in [91−minutes, 90]; a 90-minute
athlete may event anywhere in 1–90. Stoppage: a minute-45 event may carry
`stoppage` 1–2 (45+1, 45+2), a minute-90 event 1–5. Events sort by
(minute, stoppage, type, side); `sequence` is the index in the final feed.
Kickoff (minute 0), halftime (45, after all 45+stoppage events) and fulltime
(90, last) are the only structural markers.

**FP is computed from the scoring table, never invented.** Each event
carries `fpDelta`, the FP consequence of that event's stat change, from
`scoreSoccer` deltas: goal by position (FWD 4 / MF 5 / DF 6 / GK 6),
assist +3, yellow −1, red −3, saves +1 per 3 saves (so only the 3rd/6th/9th
save in chronological order carries +1). Clean-sheet and goals-conceded FP
are team-level outcomes of the final scoreline, not of any single event, so
they ride on the fulltime marker. Appearance points are not events at all.
Consequence, checked by the trace test for every athlete in 100 fixtures:
**sum(fpDelta over all events) + appearance points == athlete fp.**

## The honesty argument — what is and isn't an event

The soccer stat lines are: minutes, goals, assists, cleanSheet,
goalsConceded, saves, yellowCards, redCards. The feed contains only what
those imply:

| In the feed | Why it is honest |
|---|---|
| `goal` (scorer + assister where credited, conceding GK named) | The goals/assists stats, per athlete. The conceding GK is the opposing lineup's GK. |
| `save` (GK only, no shooter named) | Count == the GK's saves stat. A save implies a shot on target, but the aggregates never say *who* shot — naming a shooter would be invention, so the save names only the GK and the defending team. |
| `yellowCard` / `redCard` | Counts == the card stats, per athlete. |
| `kickoff` / `halftime` / `fulltime` | Structural markers only, no stats, empty `fpDelta` (fulltime excepted — see below). |

**Not events, by design:** off-target shots, pass chains, positional play,
and any other connective play. A goal implies a shot and a save implies a
shot on target, so those shots exist *inside* the goal/save event — but
nothing else is a shot, and nothing else is an event. The viewer stages
connective play between events; the feed must never contain it, or the
viewer would be animating fiction and calling it a match report.

**Fulltime is the one marker with FP.** It carries the team-level
clean-sheet/conceded deltas for both teams (e.g. in the launch fixture:
`{anker:-1, brenner:-1, mensah:-1, harrow:-1, kira-vance:-1, kovac:-1}` —
each side's GK/DF losing 1 for 2–3 goals conceded). Those points belong to
the final scoreline, not to any goal, so attributing them per-goal would be
wrong (the deduction is −1 per *2* conceded, a threshold like saves).

## Compromises found by testing (stated plainly)

Two real design problems surfaced under stress testing, both fixed in the
code — no bending of the byte-identical constraint was needed:

1. **Red cards must be drawn LAST, not first.** The first implementation
   drew red minutes first and capped other events at the red minute. A
   2,000-fixture stress run threw `empty minute window [26, 7]`: a scorer
   sent off at minute 7 whose goal was assisted by a substitute who entered
   at 26 — no minute exists where both are on the pitch, so the aggregates
   were unexpressible. The fix: draw goals/saves/yellows first, then draw
   each red uniformly from [athlete's last other event, 90]. That is a
   necessary condition of any honest timeline (a sent-off athlete cannot
   event afterwards), not a fabrication — the aggregates say a red happened,
   never when. Same-minute events order before the red by type rank.
2. **An assist also constrains the assister's red.** The trace test caught
   "assister was sent off before the goal": the assister's red was drawn
   after the assister's *own* events, but the assist itself is the scorer's
   event. The fix: a goal minute is recorded as the assister's last event
   too, so their red cannot precede a goal they assisted.
3. **The substitute reading is a choice, not a fact.** The aggregates do
   not say whether a 62-minute athlete started and was subbed off at 62 or
   entered at 29 and played to 90. The feed adopts the substitute reading
   because the brief's own example does ("a 62-minute substitute cannot
   score at minute 30"). The maximally conservative alternative — restrict
   events to the intersection [91−m, m], defensible under either reading —
   was considered and rejected: it would bunch every substitute's events
   into mid-match and contradict the brief's framing. If a later session
   wants the started-and-subbed-off reading, it is a one-line change to
   `playingWindow` in `events.ts`, and every existing feed changes with it
   (the feed is a pure function of the rule).

No other compromise was needed. The byte-identical constraint held
throughout: `soccer.ts`, `simulate.ts`, `rng.ts` and the scoring table are
unmodified; `deriveEvents` reads results, it never re-simulates.

## Test results (real output)

```
$ npx tsc --noEmit        # exit 0
$ npm test
✔ regression: simulate() output is byte-identical to the pre-6B snapshot (50 fixtures)
✔ feed determinism: same inputs produce byte-identical feeds across re-runs
✔ feed determinism: a different seed produces a different feed
✔ consistency: the feed traces mechanically to the stat lines over 100 seeded fixtures
✔ deriveEvents throws for football fixtures (soccer-only in 6B)
✔ deriveEvents throws on a seed or fixture mismatch with the result
✔ launch fixture: 6B-FIXTURE.json reproduces from the registry + seed
ℹ tests 46
ℹ pass 46
ℹ fail 0
```

Baseline before 6B was 39 tests; the 7 new tests are all in
`test/events.test.ts`. The 100-fixture trace check covers 50 × 11-a-side and
50 × 7-a-side lineups (with director variants), asserting per athlete:
goal/assist/save/yellow/red event sums == stat lines; event minutes inside
the playing window and never after their red; assister ≠ scorer, on the
pitch at the goal minute, not sent off before it; unassisted goals ==
goals − assists; scoreline == goalsConceded and cleanSheet per athlete;
save FP only on the 3rd/6th/… save; fulltime `fpDelta` exactly the
clean-sheet/conceded FP; and sum(`fpDelta`) + appearance == athlete fp.

Extra stress (one-off, `/tmp/stress-events*.ts`, not part of the suite):
10,000 fresh-seed fixtures derived without a single throw —
25,821 goals (23,373 assisted, 2,448 unassisted), 64,366 saves, 2,768 reds,
2,330 stoppage events, 10,968 events by sub-minute athletes.

```
$ npm run sanity
football team total FP mean 85.50 (ref 75-105), off TD mean 2.60 (ref 2.2-3.2)
soccer goals/match mean 2.60 (ref 2.2-3.2), team total FP mean 34.19 (ref 35-52)
```

`SANITY-REPORT.md` md5 unchanged by the re-run
(`eab904023106fff9bbc7422320232838` before and after) — the sim model is
untouched.

## The launch fixture

**Storm Strikers vs RL Premier, fixture `rose-league-launch-01`, seed
`rl-launch-117` — 3–2 to Storm Strikers.** Built from the registry
(`sim/src/canon/canon.ts`): Okafor #9 FWD 91, Ibarra #8 MF 82, Brenner #1
GK 75, Anker #3 DF 82, Mensah #5 DF 76, Linden #6 MF 74, Talvi #11 FWD 77;
Vance (`kira-vance`) #1 GK 84, Kovac #2 DF 73, Harrow #4 DF 81, Corvo
(`tara-corvo`) #9 FWD 86, Renner #10 MF 83, Solis #14 MF 75, Halden #17
FWD 76. Ratings used as-is (sim-balance metadata).

Seed search (`scripts/find-launch-fixture.ts`, seeds `rl-launch-001`–`5000`)
found 15 matches for the brief's criteria in the first 15 scanned; `117`
was chosen over the first match (`001`, 2–1, no cards) because it is the
most watchable honest feed: five goals, the lead changing hands, and an
88th-minute winner.

| Check | Required | Actual |
|---|---|---|
| Okafor goals | ≥ 1 | 1 (88', assisted by Ibarra) |
| Vance saves | ≥ 2 | 3 |
| Scoreline | 2–1 or 3–2 either way | 3–2 |
| Red cards | 0 | 0 |

The 14-event feed (in `6B-FIXTURE.json`):

```
 0   0 kickoff
 1   8 goal       rl-premier      halden, ast solis, vs brenner     {halden:4, solis:3}
 2  24 yellowCard rl-premier      harrow                            {harrow:-1}
 3  32 save       storm-strikers  brenner                           {}
 4  33 goal       storm-strikers  talvi vs kira-vance (unassisted)  {talvi:4}
 5 45+1 save       rl-premier      kira-vance                        {}
 6  45 halftime
 7  53 yellowCard rl-premier      tara-corvo                        {tara-corvo:-1}
 8  56 goal       rl-premier      tara-corvo, ast halden            {tara-corvo:4, halden:3}
 9  57 save       rl-premier      kira-vance                        {}
10  67 save       rl-premier      kira-vance                        {kira-vance:1}  ← 3rd save
11  74 goal       storm-strikers  ibarra, ast linden                {ibarra:5, linden:3}
12  88 goal       storm-strikers  okafor, ast ibarra                {okafor:4, ibarra:3}
13  90 fulltime   {anker:-1, brenner:-1, mensah:-1, harrow:-1, kira-vance:-1, kovac:-1}
```

Why this one reads well: Halden opens it at 8', Talvi equalises at 33',
Corvo restores the lead at 56' (assisted by Halden — the scorer/assister
pair reversed from the opener), Ibarra levels at 74', and Okafor wins it
at 88' assisted by Ibarra. Both star forwards score; Vance's 3rd save at
67' is the only save carrying FP (2 appearance + 1 save − 1 conceded = 2
fp, matching the stat line); Talvi's 33' goal is the feed's unassisted
goal. The 45+1 save sits correctly before the halftime marker.

## Re-run everything

```bash
cd ~/workspace/womens-fantasy-platform/rose-league/sim
npx tsc --noEmit            # typecheck
npm test                    # 46 tests: G2 suite + 7 event tests
npm run sanity              # G2 sanity; SANITY-REPORT.md must be unchanged
node scripts/show-feed.ts rl-launch-117            # print the launch feed
node scripts/gen-launch-fixture.ts rl-launch-117   # regenerate 6B-FIXTURE.json
```

`deriveEvents` is soccer-only in this session and throws for football
fixtures; football events are a later session's work. The viewer contract:
call `simulate(seed, fixture, director)`, then `deriveEvents(seed, fixture,
result)` — the feed is a pure function of those three inputs, and the
`FixtureResult` is returned untouched.
