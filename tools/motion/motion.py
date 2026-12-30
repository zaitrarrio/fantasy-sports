"""Video to motion, end to end.
  frames                     render the start frames (needs `npx vite --port 5199` running in web/)
  pod                        make a key and print the pod's settings
  send URL [moves...]        queue the next take of each move on fv-serve
  collect URL                show progress and download finished clips
  fit [clips...]             track, solve in 3D and score every downloaded clip
Work lives in $MOTION (default ./work): takes.json, frames/, clips/, tracks/, fits/."""
import base64, json, os, subprocess, sys, urllib.parse, urllib.request
from pathlib import Path
HERE = Path(__file__).resolve().parent; WORK = Path(os.environ.get("MOTION", HERE / "work")); LAB = Path(os.environ.get("MOTION_LAB", HERE / "motion-lab")) / "fit"; CFG = json.loads((HERE / "moves.json").read_text())
def call(url, path, body=None):
    r = urllib.request.Request(url.rstrip("/") + path, data=body, headers={"Authorization": "Bearer " + (WORK / "key").read_text().strip(), "User-Agent": "curl/8", "Content-Type": "application/json"}); return urllib.request.urlopen(r, timeout=90).read()
def frames():
    from playwright.sync_api import sync_playwright
    (WORK / "frames").mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        b = pw.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]); p = b.new_page(); p.set_default_timeout(200000); p.goto("http://127.0.0.1:5199/dev/studio.html"); p.wait_for_function("window.ready")
        for n, m in CFG["moves"].items():
            W, H = CFG["size"]; d = p.evaluate("j=>shoot(j)", {**{k: m[k] for k in ("anim", "ball", "ballAt", "span", "x") if k in m}, "yaws": [CFG["yaw"]], "id": m["athlete"], "W": W, "H": H}); (WORK / "frames" / f"{n}.jpg").write_bytes(base64.b64decode(d.split(",")[1])); print(n)
        b.close()
def book():
    f = WORK / "takes.json"; return json.loads(f.read_text()) if f.exists() else []
def send(url, *only):
    """MOVE queues the next take of a move; with no moves given, one take of everything. Each take gets its own seed."""
    takes = book(); W, H = CFG["size"]
    for n in only or CFG["moves"]:
        m = CFG["moves"][n]; k = 1 + sum(t["id"].rsplit("-", 1)[0] == n for t in takes); img = base64.b64encode((WORK / "frames" / f"{n}.jpg").read_bytes()).decode()
        r = json.loads(call(url, "/fv/v1/jobs", json.dumps(dict(model=CFG["model"], prompt=CFG["style"].replace("{who}", m["who"]) + m["act"] + " " + CFG["avoid"], image_url="data:image/jpeg;base64," + img, size=f"{W}x{H}", seconds=m.get("seconds", CFG["seconds"]), fps=24, seed=1000 * k + 11)).encode()))
        takes.append(dict(id=f"{n}-{k}", job=r["id"], seed=1000 * k + 11)); (WORK / "takes.json").write_text(json.dumps(takes, indent=1)); print(takes[-1])
def collect(url):
    (WORK / "clips").mkdir(parents=True, exist_ok=True)
    for t in book():
        f = WORK / "clips" / f"{t['id']}.mp4"
        if f.exists(): continue
        j = json.loads(call(url, f"/fv/v1/jobs/{t['job']}")); print(f"  {t['id']:20} {j.get('status')} {json.dumps(j.get('error') or j.get('progress') or '')[:200]}")
        if j.get("status") == "succeeded":  # its links name the server's own address, so keep the signed path and go in the way we came
            u = urllib.parse.urlsplit(j["output"]["url"]); d = call(url, f"{u.path}?{u.query}"); assert len(d) == j["output"]["bytes"], "short download"; f.write_bytes(d)
def pod(url=None):
    """A fresh key (kept in $MOTION/key), and what the pod needs to know: only the key's hash leaves this machine."""
    import hashlib, secrets
    WORK.mkdir(parents=True, exist_ok=True); f = WORK / "key"; f.exists() or f.write_text("fvk-" + secrets.token_hex(16)); print("FV_API_KEYS=" + hashlib.sha256(f.read_text().encode()).hexdigest()); print("FV_WORKER_TOML_B64=" + base64.b64encode((HERE / "ltx.toml").read_bytes()).decode())
def fit(*only):
    import numpy as np
    (WORK / "camera.json").write_text(json.dumps({"cameras": [{"yaw": CFG["yaw"]}]}))
    for clip in sorted((WORK / "clips").glob("*.mp4")):
        n = clip.stem
        if only and n not in only and n.rsplit("-", 1)[0] not in only: continue
        t, o = WORK / "tracks" / f"{n}.npz", WORK / "fits" / n; t.parent.mkdir(parents=True, exist_ok=True); run = lambda *a: subprocess.run([sys.executable, *map(str, a)], capture_output=True, text=True)
        if not t.exists(): r = run(LAB / "tracking/track.py", clip, "-o", t, "--models", LAB / "tracking/models", "--depth", "--passes", 1, "--device", "cpu"); assert t.exists(), r.stderr[-800:]
        if not (o / "motion.npz").exists():
            r = run(LAB / "custom.py", t, "--rig", "ash", "--video", clip, "--config", WORK / "camera.json", "--out", o, "--iterations", 0)
            if r.returncode: print(f"{n:20} solve failed: {r.stderr.strip().splitlines()[-1][:160]}"); continue
        print(f"{n:20}", score(t, o / "motion.npz"))
def score(tracks, motion):
    """Tracker confidence, and signs of a bad solve: joints that whip round, or a body that travels further than anyone could."""
    import numpy as np
    c = np.load(tracks)["confidence"][:, 0, 5:17]; m = np.load(motion); v = np.linalg.norm(np.diff(m["params"][:, 3:], axis=0), axis=1) * float(m["fps"])
    return f"confidence {c.mean():.2f} (worst frame {c.mean(1).min():.2f})  root travel {np.ptp(m['root'], 0).round(2).tolist()} m  peak joint speed {np.percentile(v, 99):.0f} rad/s"
if __name__ == "__main__": {"frames": frames, "send": send, "collect": collect, "pod": pod, "fit": fit}[sys.argv[1]](*sys.argv[2:])
