"""Checks the cut film itself, frame by frame: colour fringes, cut-off limbs, flickering outlines and strides that hitch. Writes tools/realism/out/film.json for bench.ts.
  film.py [WEB_DIR]     reads public/sprites/manifest.json and the pictures it names"""
import io, json, sys
from multiprocessing import Pool
from pathlib import Path
import cv2
import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent; PUB = (Path(sys.argv[1]) if len(sys.argv) > 1 else HERE.parent.parent / "web") / "public"; NOTES = HERE.parent / "sprites/clips"


def place(im, c, j, q=60):
    """Picture `j` where it stands, `q` pixels a metre, with her standing point in the middle at the bottom."""
    X, Y = c["film"]; x, y, w, h, ox, oy = c["boxes"][j]; k = q / c["ppm"]; W, H = int(q * 3.2), int(q * 2.7); up = (c.get("up") or [0] * len(c["boxes"]))[j]
    return cv2.warpAffine(im[Y + y:Y + y + h, X + x:X + x + w], np.float32([[k, 0, W / 2 + ox * k], [0, k, H * .93 - oy * k + up * q * 0]]), (W, H), flags=cv2.INTER_AREA)


def blinks(F, q=60):
    """The biggest jump in how much of her there is from one picture to the next and back, in percent of her upper body. An arm that vanishes or shows twice for one picture is 8 to 10; an arm that merely moves fast stays under 7. It must show in her whole outline too, or she has only bent down."""
    low = int(F[0].shape[0] * .93 - .85 * q); n = len(F); body, whole = (np.array([f[:k, :, 3].sum() / 255 for f in F]) for k in (low, None)); far = lambda a, d: np.array([abs(a[j] - (a[max(0, j - d)] + a[min(n - 1, j + d)]) / 2) for j in range(1, n - 1)]); wob = lambda a: 100 * far(a, 1) / np.maximum(a[1:-1], .12 * q * q)
    swing = far(body, 2) > 1.5 * far(body, 1)  # arms that close and open again take several pictures over it, so two pictures away she differs at least twice as much as one picture away; something that is there and gone differs by the same
    return [0., *np.where(swing, 0, np.minimum(wob(body), 1.6 * wob(whole)))]


def hitch(F):
    """The biggest step from picture to picture where the end of a stride meets its start, and the biggest anywhere, against the usual one. Within a clean stride the legs themselves make steps of 1.6 to 2.4."""
    g = [cv2.GaussianBlur(f, (0, 0), 1.2).astype(np.int16) for f in F]; d = np.array([float(np.abs(a - b).mean()) for a, b in zip(g, g[1:] + g[:1])]); usual = np.median(d); return max(d[-2], d[-1], d[0]) / usual, float(d.max() / usual)


def boots(im, c):
    """How much of the lowest five centimetres of whoever is standing or running is dyed like the kit. Socks start above that: anything here is a boot that would turn white in a white kit."""
    X, Y = c["film"]; mx, my = c["mask"]; p = c["ppm"]; v = []
    for j, (x, y, w, h, ox, oy) in enumerate(c["boxes"]):
        if c.get("on") and not c["on"][j]: continue
        a = im[Y + y:Y + y + h, X + x:X + x + w, 3] > 150; rows = np.nonzero(a.sum(1) >= 3)[0]
        if not len(rows): continue
        b = rows[-1]; t = max(0, b - int(.05 * p)); k = cv2.resize(im[my + y // 2:my + (y + h + 1) // 2, mx + x // 2:mx + (x + w + 1) // 2, :2].max(2), (w, h), interpolation=cv2.INTER_LINEAR); q = a[t:b]; v.append((k[t:b][q] > 110).mean() if q.sum() > 6 else 0)
    return float(np.mean(v)) if v else 0.


def check(job):
    src, clips = job; whole = (PUB / src).read_bytes(); out = []
    for c in clips:
        im = np.array(Image.open(io.BytesIO(whole[c["part"][0]:sum(c["part"])])).convert("RGBA"))
        X, Y = c["film"]; mx, my = c["mask"]; ppm = c["ppm"]; bad = []; areas = []; shapes = []; thin = []
        for x, y, w, h, ox, oy in c["boxes"]:
            t = im[Y + y:Y + y + h, X + x:X + x + w].astype(np.float32); a = t[..., 3]; k = im[my + y // 2:my + (y + h + 1) // 2, mx + x // 2:mx + (x + w + 1) // 2, :3]; cloth = cv2.resize(k.max(2), (w, h), interpolation=cv2.INTER_LINEAR)[:a.shape[0], :a.shape[1]] if k.size else np.zeros_like(a)
            solid = cv2.erode((a > 200).astype(np.uint8), np.ones((3, 3), np.uint8), iterations=max(1, round(ppm * .02))); edge = (a > 120) & (solid == 0) & (cloth < 40); r, g, b = t[..., 0], t[..., 1], t[..., 2]
            green = edge & (g > r * 1.12 + 6) & (g > b * 1.12 + 6); pink = edge & (r > g * 1.35 + 14) & (b > g * 1.15 + 10) & (np.maximum(r, b) > 60); bad.append((green.sum() + pink.sum()) / max(1, edge.sum())); areas.append((a > 127).sum() / ppm ** 2)
            half = cv2.morphologyEx(((a > 45) & (a < 205)).astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)); thin.append(100 * half.sum() / max(1, (a > 128).sum()))  # wider than an edge, and you can see through it
            shapes.append(cv2.resize(cv2.copyMakeBorder((a > 127).astype(np.float32), 0, 0, 0, 0, cv2.BORDER_CONSTANT), (48, 96), interpolation=cv2.INTER_AREA))
        F = [place(im, c, j) for j in range(len(c["boxes"]))]; note = c.get("note") or {}; half = len(F) // max(1, len(note.get("ends", [0]))); B = [b for i in range(0, len(F), half) for b in (blinks(F[i:i + half]) if half > 2 else [0.])]  # the step from a stride to standing comes twice in one clip, once for either foot
        out.append(dict(id=c["id"], fringe=round(float(np.mean(bad)), 4), ghost=round(float(np.max(thin)), 2), flicker=round(float(np.max(B)), 2), at=int(np.argmax(B)), cropped=int(note.get("cropped", 0)), boots=round(boots(im, c), 3) if c["tags"][0] in ("idle", "ready", "run", "jog", "walk", "kick", "sad") else None, loop=round(float(hitch(F)[0]), 2) if c.get("on") else None, jerk=round(float(hitch(F)[1]), 2) if c.get("on") else None))
    return out


if __name__ == "__main__":
    m = json.loads((PUB / "sprites/manifest.json").read_text()); by = {}; edge = {f.stem: json.loads(f.read_text()).get("cropped", 0) for f in NOTES.glob("*.json")}
    for c in m["clips"]: by.setdefault(c["src"], []).append(c); c.setdefault("note", {}); c["note"] = {**(c["note"] or {}), "cropped": edge.get(c["id"].replace("/", "-"), 0)}
    with Pool(2) as p: R = [x for l in p.imap_unordered(check, by.items()) for x in l]
    row = lambda k, ok, need, only=None: (lambda q: dict(value=round(100 * sum(map(ok, q)) / len(q), 1), share=round(100 * sum(map(ok, q)) / len(q), 1), n=len(q), worst=[], names=[f"{x['id']} {x[k]}" for x in sorted(q, key=lambda x: -(x[k] or 0))[:12]]) | {"pass": bool(100 * sum(map(ok, q)) / len(q) >= need)})([x for x in R if only is None or only(x)])
    res = dict(fringe=row("fringe", lambda x: x["fringe"] < .04, 98), ghost=row("ghost", lambda x: x["ghost"] < 5, 98), whole=row("cropped", lambda x: not x["cropped"], 98), boots=row("boots", lambda x: x["boots"] < .2, 98, lambda x: x["boots"] is not None), flicker=row("flicker", lambda x: x["flicker"] < 7, 98), seams=row("loop", lambda x: x["loop"] < 2.4 and x["jerk"] < 3, 98, lambda x: x["loop"]))
    (HERE / "out").mkdir(exist_ok=True); (HERE / "out/film.json").write_text(json.dumps(res)); (HERE / "out/clips.json").write_text(json.dumps(R)); [print(k, v["value"], "%", "pass" if v["pass"] else "FAIL", "| worst:", *v["names"][:6], sep="  ") for k, v in res.items()]
