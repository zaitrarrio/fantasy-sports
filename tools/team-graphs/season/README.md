# Individual motion library

The roster order determines the pair index and the subject's lane. Each of the
48 reference images in `frames/` contains the two athletes at indices 2j and
2j+1. Each pair performs all 22 movement prompts in `render.py`. The source
filename is the two-digit pair index followed by a hyphen, the two-digit
prompt index and .mp4. The entries in `sources.json` are SHA-256 hashes in
prompt order for each pair. These are synthetic performances. The prompts
describe the intended action and viewpoint. Actual execution, object handling
and jersey lettering vary.

## Render

Use the same FastVideo OTS π-H3 Orbit environment as the pilot with the
weights mounted at /workspace/weights. Copy render.py, frames and roster.json
to a fresh shared job directory with empty raw and locks subdirectories.
Run one process per GPU in a separate local working directory with
CUDA_VISIBLE_DEVICES set to its GPU and the FastVideo OTS checkout on
PYTHONPATH. Pass the shared job directory to render.py. A worker claims
one take by creating its lock directory. It publishes the silent video by
renaming the completed file. A failed worker can leave an orphan lock.
Only clear that lock after verifying the worker has exited and there is
no completed take. Never share a working directory between workers.

## Pack

On the web build machine, with Python 3.12, NumPy, Pillow, OpenCV with
FFmpeg support and DejaVu Sans Condensed Bold installed, run from this folder

```sh
python pack.py /path/to/raw $(seq 0 47)
python calibrate.py /path/to/review
```

The packer writes review reports alongside the raw directory. Each atlas
has 22 rows of 24 frames at 120 × 140. It keys each lane independently,
rejects clipped samples, resamples affected takes from all source frames
and normalizes the ready pose at each end. Foot height stays fixed for
grounded actions. Jump rows allow vertical travel. The scale table
compensates for the extra space needed for arms and jumps. The lettering
pass estimates visible number panels and the prop detector estimates
held-ball frames. These are heuristics and can miss awkward poses.

Both games retain the calibrated team strides for planted running, and
team footage for unassigned positions or missing assets. Each rostered
athlete loads their own action atlas. Only one action strip at a time
is recolored per actor during games. The #motion route loads three
players for side-by-side review. The soccer library is separate.
