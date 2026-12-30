# Filmed players

The `clipgraph` variant plays its matches with film instead of 3D models. Every soccer player is a set of short
clips cut out of their background. In the match each player is an upright card on the 3D pitch, turned to face the
camera, showing the frame of film that fits what she is doing.

The graph is the one from `longlive-studio/clipgraph`: every clip starts and ends on a named pose (a *hub*), so any
clip can follow any other that starts where it ended. `web/src/watch/clipgraph.js` is that project's `graph.js`
(commit 4ffaadc). Fix it there first.

## How a clip is made

| Step | Command | What it does |
| --- | --- | --- |
| 1 | `shoot.py frames` | Photographs each game model in its opening pose, in a plain magenta kit on green. Needs `cd web && npm run dev -- --port 5199`. |
| 2 | `shoot.py run URL` | Sends every missing clip to a FastVideo server, keeps its queue full and downloads the results. |
| 3 | `cut.py` | Removes the green, finds one clean stride or the moment of contact, turns the magenta cloth grey, and packs the frames. |
| 4 | `cut.py look OUT.jpg PLAYER` | A contact sheet of one player in her home and away kits. |

Set `SPRITES` to a working folder with room for the raw film (about 1 GB). `spec.json` is the shot list: views, sizes, wording and tags.
To film clips again, put their names in `$SPRITES/again` while `run` is going; `spec.json` lists the ones that need it under `retakes`.
Name clips as `PLAYER` or `PLAYER/CLIP` to work on some of them. `picks.json` (`{"okafor/kick": 2}`) chooses an
earlier take; without it the latest take is used.

The server is `fv-serve` from `fastvideo-rs` with the LTX-2.5 dense distilled model on an RTX PRO 6000. A clip takes
about 14 seconds. **Set the pod's stop timer when you start it.** It is billed by the hour and does not stop when the queue is empty: on 29 December
one ran four hours past its last clip because the browser that was to delete it had gone.

The film has 24 pictures a second and the match shows 60, so most of what you see is drawn between two film frames. `between.py` does that with
RIFE 4.6, a small open network (MIT licence) that runs on the processor in a quarter of a second a picture; it is downloaded once into
`$SPRITES/rife` (`pip install ncnn`). It replaced drawing by optical flow, which tore shirts and doubled legs wherever an arm or a leg crossed the
body. `python3 ../realism/drawn.py` leaves out every other film frame and draws it again: on twelve clips 23% of her comes out plainly wrong,
against 33% before, at twice the gap the match ever asks for.
A ball the film added by itself is found by its shape, and those frames are redrawn without it. Pictures in which the film lost a boot are listed under `again` in `spec.json`: the nearest whole one is shown instead. The film of a catch has its own ball: `caught` says in which picture it first shows and where it is, and the game puts its own ball away at that instant. A dive is cut from her first push; its start is played quicker so that it fits the time she has.
Numbers and badges are taken out of the cloth. The game prints each player's real number, on the back, where the film had one.

Some things are put right while cutting:

- A camera that does not quite keep up: running towards it or away from it she slowly changes size, and a stride would not join up. Every frame is
  brought to the size she had at the start (`steady`, `note.grew`).
- How many strides a loop holds is read from the pictures, not from the boots (`strides`). Counting boots got it wrong from the front, where one hides
  the other, and 18 players' legs went at half or twice their speed.
- Setting off, pulling up and turning back are cut where she leaves the picture, and at `last` in `spec.json` where the film goes on to something else.

`spec.json` also says what is filmed but not used, and why (`shelved` for a whole kind, `dropped` for one player's). `fine` lists the moves in which the arms swing too far
between two pictures at 24 a second: those are cut at 60.

Packing puts right what the film gets wrong about time and gravity:

- Keepers are on the turf half a second after the ball at the latest, and lie on it. In the film many took twice as long, and then lay
  20–30 cm above it (`sink`, `lands` and `air` in the manifest).
- Nobody jumps higher for a header than 45 cm, and a kick follows through 18% faster than filmed.
- Dark skin was filmed too dark to read a face by. Five players are brightened until you can (`lift`); their kit is not touched.

Dark boots and hair pick up a little of the magenta kit. `tidy` keeps them black, and takes out badges on the edge of a shirt and the 1 on a
keeper's chest, which read backwards whenever she was shown mirrored.

## What the game loads

Every clip is stored twice:

| | Small pictures | Full-size film |
| --- | --- | --- |
| Where | `web/public/sprites/okafor-kick.webp`, one file per player and kind of movement, one picture per clip placed end to end; the game asks for the one it needs | `web/public/sprites/reels/okafor-play.webm`, three files per player, one VP9 video per clip placed end to end; the game asks for the one it needs |
| Pixels per metre | 120 | all the film has: 445 tall, 379 square, 307 wide |
| Used | open play, and browsers that cannot open the video | anyone drawn larger than the small pictures allow |

The masters stay in `$SPRITES/cut`. What ships is a second encode at a lower setting (39 instead of 36): a quarter smaller, and the same to look at
side by side at twice its size. A claude.ai page holds 256 MB and 512 files beside it, which is less than all the film.
`films.json` lists films that live somewhere else (`{"sprites/reels/okafor-run.webm": "/_blob/..."}`) and is empty here; on that page they are in the
artifact's asset store, which holds 1 GB.

Full-size picture sheets were measured against video on five clips (28 December 2026, Chromium without a graphics card):

| | Sheets with transparency (WebP) | Video (VP9, transparency as grey) |
| --- | --- | --- |
| File, a kick | 2.28 MB | 0.54 MB |
| Memory while opening it | 140 MB | 6 MB |
| Time to open it | 535 ms | 114 ms, the first picture after 4 ms |

The video holds her colours, then how solid she is, then shirt and trim at half size, one under the other. `film.js`
opens it with WebCodecs, prints the kit in the club's colours on the graphics card, and makes a page exactly as sharp as the
shot needs. Before a moment plays, `theatre.js` runs it through once with its camera to learn who will be seen how
large, and then keeps the next few seconds of film on the graphics card.

Film is opened in a background worker (`film.worker.js`), so the match does not wait for it; a browser that refuses the worker opens it on the
page as before. While a moment plays, `theatre.js` plans the next one in slices of 3 ms and opens its first film in the last 3 seconds. Small
pictures are saved at WebP quality 62; the clips named under `finer` in `spec.json` need 70 or 78 to stay as close to the master as the rest. The
*Frame rate* button in a match shows frames a second, the slowest frame, the drawing size, and whether the server sends films in parts.

Downloads wait in line, soonest wanted first and small pictures before full-size film, so film for later never holds up the match. It stands still
for film for three seconds at most; a player whose clip is not here yet goes on with another of her own. On a 1.5 Mbps line the same 90 seconds
stood still for 60 of them before that (30 December 2026), and for 9 after.

`manifest.json` lists every clip with its place in the pictures and its timing, gathered from `clips/` here:

| Field | Meaning |
| --- | --- |
| `part` | where the clip's small pictures lie in their file: first byte and length. `film` and `mask` are places inside that picture |
| `at` | for actions, when each picture happens, in 24ths of a second from the moment that matters (`events.contact`) |
| `on`, `up`, `down` | for strides: whether a boot is planted, how high she is off the ground, and where the boot is |
| `gone`, `mid`, `to` | for setting off, pulling up and turning: how far along her line she was in each picture, the one in which she was furthest, and the angle she ends at. `moves.ts` shows the picture that has come as far as she has, so a planted boot stays planted |
| `meet` | for the same clips: where in a run or a jog her legs are most like each picture, so the game can change from one film to the other at that instant |
| `swing`, `head`, `hand` | where the kicking foot, forehead or glove is, so the game can bring it to the ball |
| `num` | where her number goes: middle, height, slant |
| `note.loop` | how well a stride joins up (under 1.8 is clean) |

Strides are shot in slow motion, so `cut.py` retimes them: while a boot is down she passes over it at close to running
speed, and in between she flies. No picture may move her more than half as much again as the average, or she would
freeze and leap; the game takes up the few centimetres that are left by bending the leg. That is what keeps the feet
from skating. Every clip is also set level, so that whoever is standing has her lowest boot exactly on the turf.

`cut.py pack` puts what is already cut into the game again. `tools/realism` measures the result.

## Switching back

Build with `VITE_PLAYERS=models` for the modelled players. Football always uses them, and so does any match whose
film cannot be loaded.
