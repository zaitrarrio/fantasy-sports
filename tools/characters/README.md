# Character pipeline

Turns the rigged athlete models into the files in `web/public/rigs`. The app never runs this; run it again only when a model or portrait changes.

Inputs, kept out of the repo because the models are 180 MB:

- `$RIGS/<id>.glb`: the 13 soccer models and `rose.glb`, from the rose-league project
- `$RIGS/clips.json`: the rose-league motion capture clips
- `$PORTRAITS/<id>.jpg`: the 768×1365 athlete portraits

```sh
pip install numpy scipy opencv-python-headless pillow dlib-bin face_recognition_models
npm install --no-save meshoptimizer
export RIGS=/path/to/models PORTRAITS=/path/to/portraits
task characters
```

| Step | What it does |
| --- | --- |
| `geo.py` | Repairs the skinning: hands were welded to shorts, so arms dragged sheets of cloth. Splits hand from hip, reassigns weights, and cuts any triangle that stretches in test poses. Gives back to the shirt what was bound to the arm, and `shells` sews clean cloth just under the shirt and shorts, so no hole shows and the hem is straight. |
| `bake.py` | Finds 68 face landmarks on the model and the portrait, warps the portrait onto the face, evens out the red stadium light, and sorts the body into skin, hair, shirt, shorts and socks. |
| `raw.py`, `pack.mjs` | Reduces 220,000 triangles to 60,000 (near) and 8,000 (far), then packs them to about 0.5 MB. |
| `clips.py` | Resamples the motion clips the game uses and the ones cut from video into one 160 KB file. |

The crowd (`crowd.webp`, `crowd-m.webp`) is photographed from the same models by `web/dev/crowd.html`: `sheet(false)` for the people, `sheet(true)` for where their shirts are.
