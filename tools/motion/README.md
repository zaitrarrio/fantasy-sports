# Video to motion

Generates clean studio footage of our own players, reads the movement out of it, and turns it into clips for the match viewer. The method, and the tracker and solver it calls, are blendi's [Motion Lab](https://patch.gg/blendi/motion-lab) (MIT). None of its characters, footage or code are in this repo.

1. **Start frames.** `web/dev/studio.html` renders a player from the game in a grey studio, from the front and 35° to her right, where the throwing arm and kicking leg are both in clear view. Two views side by side would settle depth, and we tried that first: LTX keeps each panel lifelike but lets them drift apart (the quarterback threw in one and never threw in the other), so it is one camera and a depth model.
2. **Footage.** LTX-2.5 (dense two-stage, image to video) on [fastvideo-rs](https://github.com/zaitrarrio/fastvideo-rs)'s `fv-serve`, on one RTX PRO 6000 at Runpod. `ltx.toml` is the server's config and `moves.json` is the shot list.
3. **Tracking and solving.** Motion Lab finds 133 landmarks, estimates their depth, and fits a jointed body over the whole clip. Look at `compare.png` beside each fit before using it.
4. **Clips.** `cuts.json` says which part of which take becomes a clip, the frame that matters (strike, release, catch), and how far to turn it so it faces the play. `retarget.py cut` moves it onto our 41 joints; `rig.js` lines the frame that matters up with the play. Files in `clips/` are packed by `tools/characters/clips.py`.

```sh
git clone https://git.patch.gg/blendi/motion-lab.git
python motion-lab/fit/tracking/fetch.py --depth
pip install -r motion-lab/fit/requirements.txt onnxruntime playwright
(cd ../../web && npx vite --port 5199 &) && python motion.py frames
python motion.py pod                                        # key hash and config for the pod
python motion.py send https://POD-8000.proxy.runpod.net
python motion.py collect https://POD-8000.proxy.runpod.net
xvfb-run -a python motion.py fit                             # needs a display to draw compare.png
python retarget.py look TAKE && python retarget.py cut
```

The pod: image `ghcr.io/zaitrarrio/fastvideo-rs-serve:cuda-stable`, the EU weights volume (`fv-weights-h3-ltx-500`, EU-RO-1) at `/workspace`, 30 GB container disk, HTTP port 8000, and `FV_SERVE_MODE=http`, `FV_STATE_DIR=/fvstate`, `FV_WEIGHTS=/workspace/weights` plus the two lines from `motion.py pod`. Delete the pod when the clips are in.

| Clip | From |
| --- | --- |
| `carry` | `rose-entrance-final2.mp4` in rose-league, frames 162–174, one camera |
| everything in `cuts.json` | LTX-2.5 takes, 27 December 2026; seeds are 1000 × take + 11. `shot` and `header` were reshot without a ball, which distracted her |
