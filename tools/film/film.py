"""Films of the athletes, started from their own portraits.
  send URL [shots...]   queue the next take of each shot on fv-serve
  collect URL           show progress and download finished films
Uses the same pod and key as tools/motion. Work lives in $FILM: takes.json, clips/. Portraits come from $PORTRAITS/<athlete>.jpg."""
import base64, io, json, os, sys, urllib.parse
from pathlib import Path
from PIL import Image, ImageOps
HERE = Path(__file__).resolve().parent; sys.path.insert(0, str(HERE.parent / "motion")); from motion import call
WORK = Path(os.environ.get("FILM", HERE / "work")); CFG = json.loads((HERE / "shots.json").read_text())
def book(): f = WORK / "takes.json"; return json.loads(f.read_text()) if f.exists() else []
def first(name):
    b = io.BytesIO(); ImageOps.fit(Image.open(Path(os.environ["PORTRAITS"]) / f"{name}.jpg").convert("RGB"), CFG["size"], Image.LANCZOS, centering=(.5, .4)).save(b, "JPEG", quality=95); return "data:image/jpeg;base64," + base64.b64encode(b.getvalue()).decode()
def send(url, *only):
    takes = book(); WORK.mkdir(parents=True, exist_ok=True)
    for n in only or CFG["shots"]:
        k = 1 + sum(t["id"].rsplit("-", 1)[0] == n for t in takes); W, H = CFG["size"]; who = n.rsplit("-", 1)[0]
        r = json.loads(call(url, "/fv/v1/jobs", json.dumps(dict(model=CFG["model"], prompt=CFG["look"] + CFG["shots"][n] + CFG["keep"], image_url=first(who), size=f"{W}x{H}", seconds=CFG["seconds"], fps=24, seed=1000 * k + 7)).encode()))
        takes.append(dict(id=f"{n}-{k}", job=r["id"], seed=1000 * k + 7)); (WORK / "takes.json").write_text(json.dumps(takes, indent=1)); print(takes[-1]["id"], r["id"])
def collect(url):
    (WORK / "clips").mkdir(parents=True, exist_ok=True)
    for t in book():
        f = WORK / "clips" / f"{t['id']}.mp4"
        if f.exists(): continue
        j = json.loads(call(url, f"/fv/v1/jobs/{t['job']}")); print(f"  {t['id']:22} {j.get('status')} {json.dumps(j.get('error') or j.get('progress') or '')[:200]}")
        if j.get("status") == "succeeded": u = urllib.parse.urlsplit(j["output"]["url"]); d = call(url, f"{u.path}?{u.query}"); assert len(d) == j["output"]["bytes"], "short download"; f.write_bytes(d)
if __name__ == "__main__": {"send": send, "collect": collect}[sys.argv[1]](*sys.argv[2:])
