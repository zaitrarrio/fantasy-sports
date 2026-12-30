# Fantasy HQ

Fantasy leagues for women's soccer and women's football. Built on [rose-league](https://github.com/zaitrarrio/rose-league): its sim engine, scoring, 60 of its original athletes and their portraits.

```bash
task setup   # .env and dependencies
task dev     # http://127.0.0.1:5173
task verify  # tests, typecheck, build
```

Needs Node 24+. Without Task, run `npm --prefix sim ci`, `npm --prefix web ci` and `npm --prefix web run dev` at the repository root.

## League hub

Adapted from [soccer-fantasy at clipgraph](https://github.com/zaitrarrio/soccer-fantasy/tree/3bad7746a4a00ede20b6db8e86c6a3d3f217ce40). The hub shows each league’s current draft pick, week and record or champion. Search all 60 original players by name, position or club, filter by sport and bookmark players for the draft. Use the Watchlist filter to see available favorites.

Saves and bookmarks stay in local storage. Existing saves on the same origin use the original key. A new host starts with empty leagues. No external sports feed or account is required.

The draft, season, player detail and match viewer load on demand. Simulation caches retain at most 72 weeks and 44 form snapshots. Serve the complete `web/dist` directory after building, including the large soccer film library. Enable HTTP byte ranges for efficient playback.

To check the mobile flows with a local server running, use `cd web && npx playwright install chromium && npm run smoke`. Set `CHROMIUM_PATH` to use an installed Chromium and `URL` to test a preview server. The smoke test uses a fresh browser context.

## The game

Each sport is its own four-team league: you and three AI managers.

- **Draft:** six-round snake draft. Averages come from eight simulated preseason matches.
- **Lineup:** five starters and one bench. Soccer: GK, DF, MF, FWD, FLEX. Football: QB, RB, WR, FLEX, DEF.
- **Season:** nine head-to-head weeks, then the top two play a final.
- **Watch:** every match plays out in a 3D stadium: goals, saves and cards in soccer; touchdowns, big gains, sacks and turnovers in football. Points land on the fantasy team that owns each player.
- **Players:** 60,000-triangle models moved by motion capture. All 28 soccer athletes have their own portrait on the face; 13 have a body model of their own and 15 share one. Football players share one body in club colours, with their own number, name and skin tone. Every footprint is planned from the player's whole path (`web/src/watch/steps.ts`), so feet stay planted, runs leave the ground between steps, and bodies lean into turns and stops. If the models can't load, the simpler code-sculpted players step in. `tools/characters` holds the pipeline.
- **Filmed players (`clipgraph` branch):** soccer matches are played by film instead of models. Each athlete is a graph of short cut-out clips on an upright card on the 3D pitch, dyed in her club's colours. `tools/sprites` holds the pipeline; build with `VITE_PLAYERS=models` for the modelled players.
- **Between weeks:** cover absences, sign free agents, trade one for one. Each rival can sign one player a week.

## Layout

| Path | Role |
| --- | --- |
| `sim/` | Copied unchanged from rose-league: match simulation, scoring tables, athlete registry |
| `web/src/lib/league.ts` | League rules as pure functions over JSON state |
| `web/src/lib/highlights.ts` | Turns a match's stat lines into an ordered list of moments |
| `web/src/watch/plays.ts` | Stages each moment: 22 players and a ball, baked to frames |
| `web/src/watch/theatre.js`, `body.js`, `world.js` | Draws those frames: characters, stadium, cameras (three.js, loaded only when watching) |
| `web/src/*.tsx` | Screens |
| `web/public/` | Portraits and thumbnails, resized from rose-league |

## Decisions

1. **One league per sport.** Rose League mixes both sports in one squad. Soccer players average about 4 points and football players about 13, so a mixed squad always favours football.
2. **Four teams, six players.** Set by the registry: four goalkeepers and four quarterbacks, so four teams can each have one. It leaves four free agents in soccer and eight in football.
3. **Goalkeepers and quarterbacks are never sidelined.** There is no spare to replace them with.
4. **Results are derived, not stored.** A league saves its seed, rosters and lineups. Every stat line is re-simulated from the seed.
5. **The show never changes the result.** Who did what, and how it ended, comes from the stat lines. Clock times, formations and movement are staged. Tests check that every goal, save, card, touchdown, sack and turnover appears once and ends as recorded.
6. **Football stat lines are balanced first.** The sim rolls each athlete alone, so a passer's yards and touchdowns need not match her receivers'. New seasons reconcile them, then rescore with the sim's table. Seasons drafted before this keep their original numbers, so their passers go unnamed on touchdown catches.
7. **Away sides wear white.** Seven of the eight club kits are black.
8. **Rose League's trust rules carry over.** No money or betting, no projections, no draft grades, and an absent player shows a dash, never 0.0.

## Not built yet

Leagues live in one browser. Playing against other people needs accounts and a shared database.

The earlier 3D match game is in the history at commit `769e5ce`.
