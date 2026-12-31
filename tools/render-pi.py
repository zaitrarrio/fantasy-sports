"""Run with fastvideo-ots c1cf37c on the Python 3.12 h3-orbit environment."""
import hashlib
import json
import subprocess
import time
from pathlib import Path
from types import SimpleNamespace

from fastvideo_ots.h3 import H3
from PIL import Image

jobs = json.loads(Path(__file__).with_name("pi-shots.json").read_text())
out = Path("out")
out.mkdir(exist_ok=True)
args = SimpleNamespace(backend="h3-orbit", weights="/workspace/weights", fps=24,
                       width=1024, height=576, steps=4, frames=124, references=[],
                       last_image=None, image="start.png", prompt="init")
engine = H3(args)
for job in jobs:
    key = job["key"]
    dest = out / (key + ".mp4")
    if dest.exists():
        continue
    ref = Path("refs") / (key + ".jpg")
    for _ in range(180):
        if ref.exists():
            break
        time.sleep(2)
    Image.open(ref).convert("RGB").resize((1024, 576)).save(args.image)
    args.seed, args.prompt = job["seed"], job["prompt"]
    start = time.monotonic()
    engine._orbit(args, "raw.mp4")
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", "raw.mp4", "-an",
                    "-c:v", "copy", "-movflags", "+faststart", str(out / "temp.mp4")], check=True)
    (out / "temp.mp4").replace(dest)
    with (out / "checksums.txt").open("a") as log:
        print(hashlib.sha256(dest.read_bytes()).hexdigest(), dest.name, file=log)
    print("DONE", key, round(time.monotonic()-start, 2), flush=True)
