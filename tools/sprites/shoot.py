"""Film the player sprites: the clips of spec.json for every athlete, on an fv-serve pod.
  shoot.py plan [ATHLETE...]         what would be filmed
  shoot.py frames [ATHLETE...]       render the opening pictures (needs `npx vite --port 5199` running in web/)
  shoot.py send URL [ATHLETE[/CLIP]...]   queue the next take of each, as many as the server will hold
  shoot.py collect URL               download what is finished; prints how long each took
Work lives in $SPRITES: key, takes.json, frames/, takes/."""
import base64, json, os, subprocess, sys, time, urllib.error, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent; WEB = HERE.parent.parent / "web"; WORK = Path(os.environ.get("SPRITES", HERE / "work")); SPEC = json.loads((HERE / "spec.json").read_text()); CLIPS = SPEC["clips"] | SPEC["keeper"]
SKIN = dict(a="fair skin", b="light tan skin", c="olive tan skin", d="brown skin", e="dark brown skin", f="deep dark skin"); HAIR = dict(k="black", n="dark brown", m="brown", g="dark blonde", l="blonde", r="auburn"); STYLE = dict(s="short hair", t="hair tied back", l="long hair tied in a ponytail", f="natural curly hair")


def cast():
    out = subprocess.run(["node", "--input-type=module", "-e", f"import * as L from 'file://{WEB}/src/lib/league.ts'; import {{readFileSync}} from 'node:fs'; const code=Object.fromEntries([...readFileSync('{WEB}/src/watch/looks.ts','utf8').matchAll(/\"?([a-z-]+)\"?: \"([a-f][knmglr][stlf])\"/g)].map(m=>[m[1],m[2]])); console.log(JSON.stringify([...L.byId.values()].filter(a=>a.sport==='soccer').map(a=>({{id:a.id,pos:L.pos(a.id),club:a.club,look:code[a.id]}}))))"], capture_output=True, text=True, check=True).stdout
    return {a["id"]: a for a in json.loads(out)}


CAST = cast(); part = lambda a: "GK" if CAST[a]["pos"] == "GK" else "outfield"; shots = lambda a: SPEC["cast"][part(a)] + SPEC["cast"]["next"][part(a)]
def pick(only):
    """What to film, the clips that matter most first, so a budget that runs out leaves out the least."""
    all = [(a, c) for w in (only or CAST) for a, _, one in [w.partition("/")] for c in shots(a) if not one or c == one]; return sorted(all, key=lambda q: shots(q[0]).index(q[1]))
def who(a): s, h, t = CAST[a]["look"]; return f"{SKIN[s]}, {HAIR[h]} {STYLE[t]}" + (", a goalkeeper in a long-sleeved shirt and white goalkeeper gloves" if CAST[a]["pos"] == "GK" else ""), HAIR[h]
def prompt(a, c): return SPEC["style"].replace("{who}", who(a)[0]) + CLIPS[c]["say"] + SPEC["keep"]


def plan(*only):
    p = pick(only); print(f"{len(p)} clips, {sum(CLIPS[c]['seconds'] for _, c in p)} seconds of film")
    for a in dict.fromkeys(a for a, _ in p): print(f"  {a:12}{CAST[a]['pos']:4}{who(a)[0]}")


def frames(*only):
    from playwright.sync_api import sync_playwright
    (WORK / "frames").mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        b = pw.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]); p = b.new_page(); p.set_default_timeout(200000); p.goto("http://127.0.0.1:5199/dev/studio.html"); p.wait_for_function("window.ready")
        for a, n in pick(only):
            if "after" in CLIPS[n]: continue
            c = CLIPS[n]; f = SPEC["sizes"][c["frame"]]; W, H = f["size"]; key = "-".join(map(str, [a, c["view"], c["frame"], c.get("speed", 0), c.get("anim", 0), c.get("x", 0), *([c["at"]] if "at" in c else [])])); out = WORK / "frames" / f"{key}.jpg"
            if not out.exists():
                d = p.evaluate("j=>shoot(j)", dict(id=a, W=W, H=H, span=f["span"], yaws=[SPEC["views"][c["view"]]], bg=SPEC["ground"], kit=SPEC["kit"], flat=True, speed=c.get("speed", 0), phase=c.get("phase", 0), anim=c.get("anim", 0), at=c.get("at", 0), x=c.get("x", 0))); out.write_bytes(base64.b64decode(d.split(",")[1]))
        b.close()
    print(len(list((WORK / "frames").glob("*.jpg"))), "opening pictures")


def first(a, n):
    """The opening picture. A clip that carries on from another starts on the last frame of that one's film."""
    c = CLIPS[n]
    if "after" in c:
        out = WORK / "frames" / f"{a}-after-{c['after']}.jpg"; film = max((WORK / "takes").glob(f"{a}-{c['after']}-*.mp4"), key=lambda f: int(f.stem.rsplit("-", 1)[1]))
        if not out.exists(): subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-sseof", "-0.1", "-i", str(film), "-frames:v", "1", "-q:v", "2", str(out)], check=True)
        return out
    return WORK / "frames" / ("-".join(map(str, [a, c["view"], c["frame"], c.get("speed", 0), c.get("anim", 0), c.get("x", 0), *([c["at"]] if "at" in c else [])])) + ".jpg")
def call(url, path, body=None):
    r = urllib.request.Request(url.rstrip("/") + path, data=body, headers={"Authorization": "Bearer " + (WORK / "key").read_text().strip(), "User-Agent": "curl/8", "Content-Type": "application/json"}); return urllib.request.urlopen(r, timeout=120).read()
def book(): f = WORK / "takes.json"; return json.loads(f.read_text()) if f.exists() else []
def save(t): (WORK / "takes.json.new").write_text(json.dumps(t, indent=1)); (WORK / "takes.json.new").replace(WORK / "takes.json")


def send(url, *only):
    takes = book(); sent = 0
    for a, n in pick(only):
        c = CLIPS[n]; k = 1 + sum(t["who"] == a and t["clip"] == n for t in takes); W, H = SPEC["sizes"][c["frame"]]["size"]; img = "data:image/jpeg;base64," + base64.b64encode(first(a, n).read_bytes()).decode()
        job = dict(model=SPEC["model"], prompt=prompt(a, n), image_url=img, size=f"{W}x{H}", seconds=c["seconds"], fps=24, seed=1000 * k + 11) | ({"last_image_url": img} if c.get("out") and c["out"] == c.get("in") else {})
        try: r = json.loads(call(url, "/fv/v1/jobs", json.dumps(job).encode()))
        except urllib.error.HTTPError as e: print("stopped at", a, n, e.code, e.read()[:300].decode(errors="replace")); break
        takes.append(dict(who=a, clip=n, take=k, job=r["id"])); save(takes); sent += 1
    print("queued", sent)


def run(url, *only):
    """Film everything still missing, keeping the server's queue topped up, and download as it goes."""
    want = [f"{a}/{c}" for a, c in pick(only)]
    while True:
        try: collect(url)
        except Exception as e: print("retrying:", e); time.sleep(10); continue
        t = book(); have = {f"{x['who']}/{x['clip']}" for x in t if not x.get("failed")}; left = [w for w in want if w not in have]; busy = sum(not (WORK / "takes" / f"{x['who']}-{x['clip']}-{x['take']}.mp4").exists() and not x.get("failed") for x in t)
        print(time.strftime("%H:%M:%S"), "to send", len(left), "in the queue", busy, flush=True)
        if not left and not busy and not (WORK / "again").exists(): return
        if left and busy < 30: send(url, *left[:20])
        if (more := WORK / "again").exists() and busy < 45: names = more.read_text().split(); more.unlink(); send(url, *names)  # retakes: list PLAYER/CLIP in $SPRITES/again
        time.sleep(20)


def collect(url):
    (WORK / "takes").mkdir(parents=True, exist_ok=True); takes = book(); f = lambda t: WORK / "takes" / f"{t['who']}-{t['clip']}-{t['take']}.mp4"; todo = [t for t in takes if not f(t).exists() and not t.get("failed")]
    def one(t):
        j = json.loads(call(url, f"/fv/v1/jobs/{t['job']}"))
        if j.get("status") == "succeeded": u = urllib.parse.urlsplit(j["output"]["url"]); d = call(url, f"{u.path}?{u.query}"); assert len(d) == j["output"]["bytes"], "short download"; f(t).write_bytes(d)
        elif j.get("status") in ("failed", "canceled"): t["failed"] = json.dumps(j.get("error"))[:200]
        return t, j
    n = {}
    with ThreadPoolExecutor(6) as ex:
        for t, j in ex.map(one, todo): s = j.get("status"); n[s] = n.get(s, 0) + 1; t["ran"] = {k: j[k] for k in j if "time" in k or k.endswith("_at") or k.endswith("_s")}; (s == "failed") and print(t["who"], t["clip"], t["failed"])
    save(takes); print(n, "| on disk", len(list((WORK / "takes").glob("*.mp4"))))


if __name__ == "__main__": {"plan": plan, "frames": frames, "send": send, "collect": collect, "run": run}[sys.argv[1]](*sys.argv[2:])
