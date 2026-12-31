# Football and basketball motion libraries

Each division has six full-body conditioning images in `refs/`. Groups 0, 1 and 2 correspond to men's football, women's football and men's basketball. Each group contains three running directions plus ready, throw and guard. The shared magenta kit is recoloured at load time.

1. On a GPU with fastvideo-ots (c1cf37c), the H3 Orbit environment, weights in `/workspace/weights` and ffmpeg, copy `shoot.py` and `refs/` to a working directory. Create an empty `out/` and run `python shoot.py`. This generates 35 silent source takes, 124 frames each at 832 × 480. Rendering uses paid compute when run on a rented GPU.
2. Copy the output to a local work directory. Verify it with `sha256sum -c list.txt` there. From the repository root run `python tools/team-graphs/pack.py /path/to/work` with numpy, Pillow and opencv-python-headless installed. The packer saves contact strips and intermediate arrays alongside the takes. Review the strips for cropped limbs and background spill.
3. Commit the three WebP atlases under `web/public/motions`. The packer enforces identical pose endpoints. Keep the row order and dimensions in sync with `web/src/watch/teamGraph.ts`. From web run `node --test test/teamGraph.test.ts`.

Each athlete has an independent playback cursor. Starts run in reverse for stops. Football adds falls and recoveries. These shared movements do not encode individual faces or jersey numbers.
