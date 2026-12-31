# Football and basketball motion libraries

Each division has six full-body conditioning images in `refs/`. Groups 0, 1 and 2 correspond to men's football, women's football and men's basketball. Each group contains three running directions plus ready, throw and guard. The shared magenta kit is recoloured at load time.

1. On a GPU with fastvideo-ots (c1cf37c), the H3 Orbit environment, weights in `/workspace/weights` and ffmpeg, copy `shoot.py` and `refs/` to a working directory. Create an empty `out/` and run `python shoot.py`. This generates 35 silent source takes, 124 frames each at 832 × 480. Rendering uses paid compute when run on a rented GPU.
2. Copy the output to a local work directory. Verify it with `sha256sum -c list.txt` there. From the repository root run `python tools/team-graphs/pack.py /path/to/work` with numpy, Pillow and opencv-python-headless installed. The packer saves contact strips and intermediate arrays alongside the takes. Review the strips for cropped limbs and background spill.
3. Commit the three WebP atlases under `web/public/motions`. The packer enforces identical pose endpoints. Keep the row order and dimensions in sync with `web/src/watch/teamGraph.ts`. From web run `node --test test/teamGraph.test.ts`.

Each athlete has an independent playback cursor. Starts run in reverse for stops. Football adds falls and recoveries. These shared movements do not encode individual faces or jersey numbers.

## Individual playback and contact checks

After running the base packer, run these commands from the repository root.

```sh
python tools/team-graphs/stride.py /path/to/work
python tools/team-graphs/players.py /path/to/DejaVuSansCondensed-Bold.ttf
```

The stride packer retains all 124 side-view frames and measures the supporting shoe against the hip centre. Both replays project the planned ground contact onto the camera axis, choose the closest shoe within the current half-stride and limit residual horizontal correction to 5.5 cm. The test suite checks straight runs at four speeds in both directions. Front and rear views use the stride phase. Numbered run sheets use the existing takes with roster numbers and adjusted skin tones. Those sheets share the source performances. Stature and tempo are casting choices derived from role and player ID.

## Individual pilot

Copy the pilot folder to the same H3 environment. Run the following in a separate working directory with an empty output folder. Both commands consume GPU time.

```sh
python -m pilot.render
python -m pilot.render --wide
```

The first pass generates 27 silent clips. The second pass gives jumps and throws more headroom. Transfer the files, verify the list of hashes and run `python tools/team-graphs/pilot/pack.py /path/to/pilot-takes` locally. Check the contact sheets and per-shot JSON for edge contact before publishing. The selected clips meet at one ready pose for each player. Each row contains 24 sampled frames. Look at the complete takes before moving a release or catch marker.

## Full roster

The [season pipeline](season/README.md) supersedes the pilot. The viewer at `#motion` compares 22 actions for all 96 athletes. Replays select compatible actions from game state, so a possession need not use every take. Shared clips cover the remaining camera angles and transitions. Use `node --test test/kinematics.test.ts test/teamGraph.test.ts` in web to check the atlas dimensions, graph connectivity, dribble, release and foot placement.
