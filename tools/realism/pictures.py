"""Pictures to look at, because numbers can pass while the match looks wrong. Needs `npx vite --port 5199` running in web/.
  pictures.py worst [N]                          the N worst moments from out/worst.json, phone and desktop
  pictures.py at SEED WEEK INDEX MOMENT T[,T...] [CAM] [phone|desktop]
  pictures.py strips SEED WEEK INDEX             12 frames running through every strike, save, tackle and change of clip in one match
Saves to tools/realism/out/pictures/."""
import base64, json, subprocess, sys
from pathlib import Path
import cv2
import numpy as np
from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent; OUT = HERE / "out/pictures"; VIEWS = dict(phone=(390, 844, 3, True), desktop=(1440, 900, 2, False))
def decode(u): return cv2.imdecode(np.frombuffer(base64.b64decode(u.split(",")[1]), np.uint8), 1)


class Camera:
    def __enter__(s):
        s.pw = sync_playwright().start(); s.b = s.pw.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]); s.pages = {}; return s
    def __exit__(s, *_): s.b.close(); s.pw.stop()
    def shoot(s, view, **j):
        w, h, dpr, lite = VIEWS[view]
        if view not in s.pages: p = s.b.new_context(viewport=dict(width=w, height=h), device_scale_factor=dpr).new_page(); p.set_default_timeout(400000); p.on("pageerror", lambda e: print("PAGE ERROR", str(e)[:300])); p.goto("http://127.0.0.1:5199/dev/moment.html"); p.wait_for_function("window.ready"); s.pages[view] = p
        r = s.pages[view].evaluate("j=>shoot(j)", dict(w=w, h=h, lite=lite, **j)); r["out"] = [decode(u) for u in r["out"]]
        if not r["film"]: print("!! fell back to the 3D models", r["errs"][:2])
        for e in r["errs"][:2]: print("  warning:", e)
        return r


def label(im, text): im = im.copy(); cv2.rectangle(im, (0, 0), (min(im.shape[1], 12 + 11 * len(text)), 30), (0, 0, 0), -1); cv2.putText(im, text, (6, 21), cv2.FONT_HERSHEY_SIMPLEX, .6, (255, 255, 255), 1, cv2.LINE_AA); return im
def events(seed, week, index, view="phone"): return json.loads(subprocess.run(["node", str(HERE / "events.ts"), seed, str(week), str(index), view], capture_output=True, text=True, check=True).stdout)


def main(cmd, *a):
    OUT.mkdir(parents=True, exist_ok=True)
    with Camera() as cam:
        if cmd == "worst":
            seen = set(); todo = []; W = json.loads((HERE / "out/worst.json").read_text()); rank = {}
            for w in W: rank[w["target"]] = rank.get(w["target"], -1) + 1; w["rank"] = rank[w["target"]]
            for w in sorted(W, key=lambda w: w["rank"]):
                k = (w["seed"], w["index"], w["moment"])
                if k not in seen: seen.add(k); todo.append(w)
            for n, w in enumerate(todo[:int(a[0]) if a else 10]):
                for v in VIEWS: r = cam.shoot(v, seed=w["seed"], week=w["week"], index=w["index"], moment=w["moment"], times=[w["t"]]); cv2.imwrite(str(OUT / f"worst-{n:02}-{v}.jpg"), label(r["out"][0], f"{w['target']}: {w['where']}"[:90])); print(n, v, w["target"], w["where"], flush=True)
        if cmd == "at":
            seed, week, index, moment, times = a[:5]; rest = a[5:]; view = next((x for x in rest if x in VIEWS), "phone"); c = next((x for x in rest if x not in VIEWS), None)
            r = cam.shoot(view, seed=seed, week=int(week), index=int(index), moment=int(moment), times=[float(t) for t in times.split(",")], cam=c); print(r["kind"], r["text"], "hit", round(r["hit"], 2), r["segs"])
            for n, im in enumerate(r["out"]): cv2.imwrite(str(OUT / f"at-{n}.jpg"), im)
        if cmd == "strips":
            seed, week, index = a[0], int(a[1]), int(a[2]); view = a[3] if len(a) > 3 else "phone"; E = events(seed, week, index, view); most = int(a[4]) if len(a) > 4 else 60; sheet = []
            for n, e in enumerate(E[:most]):
                r = cam.shoot(view, seed=seed, week=week, index=index, moment=e["moment"], times=e["times"], clock=True, lead=1.2, box=dict(who=e["who"], w=e["w"], h=e["h"], y=e.get("y", .95))); s = label(np.hstack([cv2.resize(im, (150, int(150 * e["h"] / e["w"])), interpolation=cv2.INTER_AREA) for im in r["out"]]), e["what"]); sheet.append(s)
                if len(sheet) == 6 or n == min(most, len(E)) - 1: cv2.imwrite(str(OUT / f"strips-{n // 6:02}.jpg"), np.vstack(sheet)); sheet = []
            print(len(E), "events")


if __name__ == "__main__": main(*sys.argv[1:])
