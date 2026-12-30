# How real does the match look?

Four tools, all run from the repository root.

| Command | What it does |
| --- | --- |
| `task realism NOTE="what changed"` | Plays 40 matches through the real viewer without a screen, at phone and desktop size, and scores them. Adds a round to `docs/realism.json` and rewrites `docs/realism.md`. `SEED=name` plays matches never measured before. |
| `python3 tools/realism/pictures.py worst 10` | Pictures of the worst moments. `at` takes any moment; `strips` shows 12 frames through every strike, save, tackle and change of clip in one match. Needs `npx vite --port 5199` running in `web/`. |
| `python3 tools/realism/film.py` | Checks the cut film itself: fringes, cut-off limbs, flicker, strides that hitch. |
| `python3 tools/realism/light.py` | Renders a few shots with and without the players: white shirts against the white lines, her shadow against the shadow of the ball. Needs vite too. |

`targets.ts` holds what counts as a pass. Change a number there only with evidence, and say so in the note.

Numbers can pass while the picture looks wrong, so look at the pictures too. When they disagree, the measure needs fixing.
