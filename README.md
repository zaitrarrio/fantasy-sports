# Fantasy HQ

Four fantasy leagues cover women’s soccer, women’s and men’s American football, and men’s basketball. Built on [rose-league](https://github.com/zaitrarrio/rose-league): its sim engine, scoring, 60 of its original athletes and their portraits.

```bash
task setup   # .env and dependencies
task dev     # http://127.0.0.1:5173
task verify  # tests, typecheck, build
```

Needs Node 24+. Without Task, run `npm --prefix sim ci`, `npm --prefix web ci` and `npm --prefix web run dev` at the repository root.

## League hub

Adapted from [soccer-fantasy at clipgraph](https://github.com/zaitrarrio/soccer-fantasy/tree/3bad7746a4a00ede20b6db8e86c6a3d3f217ce40). The hub shows each league’s current draft pick, week and record or champion. Search all 124 original players by name, position or club, filter by sport and bookmark players for the draft. Use the Watchlist filter to see available favorites.

Saves and bookmarks stay in local storage. Existing saves on the same origin use the original key. A new host starts with empty leagues. No external sports feed or account is required.

The draft, season, player detail and match viewer load on demand. Simulation caches retain at most 72 weeks and 44 form snapshots. Serve the complete `web/dist` directory after building, including the large soccer film library. Enable HTTP byte ranges for efficient playback.

To check the mobile flows with a local server running, use `cd web && npx playwright install chromium && npm run smoke`. Set `CHROMIUM_PATH` to use an installed Chromium and `URL` to test a preview server. The smoke test uses a fresh browser context.

## The game

Each division is its own four-team league: you and three AI managers.

- **Draft:** six-round snake draft. Averages come from eight simulated preseason matches.
- **Lineup:** five starters and one bench. Soccer: GK, DF, MF, FWD, FLEX. Football: QB, RB, WR, FLEX, DEF. Basketball: PG, SG, SF, PF, C.
- **Season:** nine head-to-head weeks, then the top two play a final.
- **Watch:** basketball has an animated half-court play diagram, quarter navigation and a final box score. Soccer and football play out in a 3D stadium: goals, saves and cards in soccer; touchdowns, big gains, sacks and turnovers in football. Points land on the fantasy team that owns each player.
- **Stadium players:** 60,000-triangle models moved by motion capture. All 28 soccer athletes have their own portrait on the face; 13 have a body model of their own and 15 share one. Both football divisions use the same base mesh in club colours, with their own number, name and skin tone. Every footprint is planned from the player's whole path (`web/src/watch/steps.ts`), so feet stay planted, runs leave the ground between steps, and bodies lean into turns and stops. If the models can't load, the simpler code-sculpted players step in. `tools/characters` holds the pipeline.
- **Filmed players (`clipgraph` branch):** soccer matches are played by film instead of models. Each athlete is a graph of short cut-out clips on an upright card on the 3D pitch, dyed in her club's colours. `tools/sprites` holds the pipeline; build with `VITE_PLAYERS=models` for the modelled players.
- **Between weeks:** cover absences, sign free agents, trade one for one. Each rival can sign one player a week.

## Adding a league

1. Register a stable save key in `web/src/lib/registry.ts`. Keep the sport engine separate from the league key. For example, `football` and `gridiron` both use the American football simulator. Keep athlete IDs, club IDs and club names globally unique. The current schedule requires four clubs, four managers, five starters and one bench player.
2. Supply clubs, player ratings, position slots and art. The two men’s leagues use original cover portraits and numbered uniform cards for the remaining players. Confirm every slot has enough eligible players for four teams.
3. For a new game, implement a deterministic simulator in `sim/src`, dispatch in `simulate.ts`, and expose the same scoring weights to the rules screen and point breakdown. Connect a replay viewer to `Season.tsx`. Keep all scores independent of the visuals.
4. Exercise the shared league tests, the new event reconciliation tests and the mobile flow. Preserve the existing keys when extending saved leagues.

Basketball alternates possessions and models twos, threes, assists, defensive rebounds, blocks, steals, turnovers and overtime. It omits fouls, free throws, offensive rebounds and individual minutes. Shot positions illustrate the simulated actions. The default viewer uses a diagram.

## Men’s player media

The two men’s leagues use 64 individual WebP portraits and thumbnails, 96 action photos and 88 silent π-H3 clips. Open Players and choose a player to switch between a portrait and a play. The eight defensive players have action stills. The 24 offensive players have a pass or run. Each basketball player has a layup and a three-pointer. These clips illustrate the simulation. The simulation determines the score.

The production recipe is in `tools/pi-shots.json`. Use the h3-orbit environment from fastvideo-ots revision c1cf37c with the π-H3 OrbitQuant W4A8 weights under `/workspace/weights`, FFmpeg on PATH and fastvideo_ots on PYTHONPATH. From a fresh working directory on the GPU host, copy in `tools/render-pi.py`, `tools/pi-shots.json` and the `web/public/refs` directory as `refs`. Run `python render-pi.py` to render missing clips under `out`. Each uses the matching JPEG as the starting frame, four steps, 1024 × 576 and 124 frames at 24 fps. The renderer records SHA-256 hashes in `out/checksums.txt`. Review each action, then run `node tools/import-pi.mjs PATH_TO_OUT` from the repository root to verify hashes and frame counts with ffprobe and replace the matching MP4s in `web/public/films`. Metadata lives in `web/src/lib/approved.json`. Keep credentials and model weights off the site.

## Earlier LTX Graph experiment

Use Node 24 to plan shots locally. The renderer uses the [FastVideo OTS](https://github.com/zaitrarrio/fastvideo-ots) Linux CUDA setup with its configured LTX Graph weights, FFmpeg and ffprobe. Set `FVD_OTS` to the absolute checkout path and `FV_WEIGHTS` to the mounted model directory on that machine. No GPU credentials belong in the browser or repository.

```sh
node tools/film-sports.mjs plan grid-0-throw hoop-0-three
node tools/film-sports.mjs render grid-0-throw hoop-0-three
# Review the silent action and check the athlete, uniform and timing before approval.
node tools/film-sports.mjs approve grid-0-throw hoop-0-three
```

Run `plan` without keys to list all 88 candidate shots. Rendering requires explicit keys and writes to `sports-takes/` or `FILM_WORK`. Approval verifies the 384×288, 81-frame, 16 fps profile, strips audio and writes MP4s to `web/public/films` plus metadata in `web/src/lib/approved.json`. Review the generated text-to-video takes for identity drift. Commit both outputs and rebuild. The production filenames are occupied, so use an isolated checkout for LTX experiments. The existing soccer and women’s football films remain available independently.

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
2. **Four teams, six players.** Set by the registry: four goalkeepers and four quarterbacks, so four teams can each have one. It leaves four free agents in soccer and eight in each other league.
3. **Goalkeepers and quarterbacks are never sidelined.** There is no spare to replace them with.
4. **Results are derived, not stored.** A league saves its seed, rosters and lineups. Every stat line is re-simulated from the seed.
5. **The show never changes the result.** Who did what, and how it ended, comes from the stat lines. Clock times, formations and movement are staged. Tests check that every goal, save, card, touchdown, sack and turnover appears once and ends as recorded.
6. **Football stat lines are balanced first.** The sim rolls each athlete alone, so a passer's yards and touchdowns need not match her receivers'. New seasons reconcile them, then rescore with the sim's table. Seasons drafted before this keep their original numbers, so their passers go unnamed on touchdown catches.
7. **Away sides wear white.** Seven of the eight club kits are black.
8. **Rose League's trust rules carry over.** No money or betting, no projections, no draft grades, and an absent player shows a dash, never 0.0.

## Not built yet

Leagues live in one browser. Playing against other people needs accounts and a shared database.

The earlier 3D match game is in the history at commit `769e5ce`.
