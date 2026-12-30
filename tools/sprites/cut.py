"""Turn raw takes into player sprites: key the green, find the loop or the moment that matters, turn the cloth into plain shading any kit can be dyed onto, pack the frames, write the clip graph.
  cut.py [ATHLETE[/CLIP]...]     cut what has a take and is not cut yet (add --again to redo)
  cut.py pack                    put what is cut into the game again
  cut.py look OUT.jpg ATHLETE    a contact sheet of the cut sprites
Reads $SPRITES/takes, choices from picks.json ({"okafor/kick": 2}), and writes $SPRITES/cut/: ID-CLIP.png (cloth in grey, 150 is its usual shade), ID-CLIP-m.png (half size: red shirt, green trim, blue number) and manifest.json. sprites.js dyes them; dye() here is the same sum, for `look`."""
import json, os, shutil, subprocess, sys
from concurrent.futures import ProcessPoolExecutor, as_completed
from multiprocessing import Pool, get_context
from pathlib import Path
import cv2
import numpy as np
from PIL import Image
from between import Between

HERE = Path(__file__).resolve().parent; WEB = HERE.parent.parent / "web"; NOTES = HERE / "clips"; WORK = Path(os.environ.get("SPRITES", HERE / "work")); OUT = WORK / "cut"; PUB = WEB / "public/sprites"; SPEC = json.loads((HERE / "spec.json").read_text()); CLIPS = SPEC["clips"] | SPEC["keeper"]
PICKS = json.loads(f.read_text()) if (f := HERE / "picks.json").exists() else {}; FPS = 24
HUB = dict(run_side="RS", run_back="RB", run_front="RF", jog_side="JS", jog_back="JB", run_rear="RR", run_away="RA", jog_front="JF", jog_rear="JR", jog_away="JA", dribble_side="DS", dribble_back="DB", dribble_front="DF", walk_side="WS", backpedal="BP", shuffle="SH", shuffle_ready="SH")  # a stride loop is its own hub
PACKS = dict(stand=("idle", "idle_back", "idle_side", "idle_front", "idle_away", "ready", "ready_back", "ready_front", "ready_away", "settle_side", "settle_back", "settle_front", "settle_rear", "settle_away"), move=("jog_side", "jog_back", "run_side", "run_back", "run_front"), kick=("kick", "kick_back", "pass", "trap", "tackle", "shield"), ground=("slide", "fall"), air=("header", "catch", "punch", "parry", "throw", "goalkick"), dive=("dive", "dive_back", "dive_away"), mood=("joy", "sad", "joy_knees", "joy_leap", "settle_slide"), angles=("run_rear", "run_away", "jog_front", "jog_rear", "jog_away"), ball=("dribble_side", "dribble_back", "dribble_front"), step=("walk_side", "backpedal", "shuffle", "shuffle_ready", "start", "stop", "cut_left", "cut_right", "turn"), up=("rise", "rise_slide", "stumble", "rise_ball"))
REELS = dict(run=("stand", "move", "angles", "step"), play=("kick", "ball", "air"), rest=("ground", "dive", "mood", "up"))  # which of those share a file at full size


def kits():
    js = f"import {{kitOf}} from 'file://{WEB}/src/watch/looks.ts'; import * as L from 'file://{WEB}/src/lib/league.ts'; console.log(JSON.stringify(Object.fromEntries([...L.byId.values()].filter(a=>a.sport==='soccer').map(a=>[a.id,{{gk:L.pos(a.id)==='GK',h:kitOf(L.clubByName.get(a.club).id,false),a:kitOf(L.clubByName.get(a.club).id,true)}}]))))"
    return json.loads(subprocess.run(["node", "--input-type=module", "-e", js], capture_output=True, text=True, check=True).stdout)


def key(im):
    """Green out, spill out. Works on the share of green, so her soft shadow on the floor goes too."""
    f = im.astype(np.float32); b, g, r = f[..., 0], f[..., 1], f[..., 2]; hi = np.maximum(r, b); share = (g - hi) / np.maximum(g, 1)
    a = 1 - np.clip((share - .06) / .46, 0, 1); a[g < 34] = 1; solid = (a > .5).astype(np.uint8); n, lab, st, _ = cv2.connectedComponentsWithStats(solid)
    if n < 2: return None
    big = 1 + st[1:, 4].argmax(); near = cv2.dilate((lab == big).astype(np.uint8), np.ones((max(5, im.shape[0] // 40 | 1),) * 2, np.uint8)); a *= near; a = np.clip((a - .18) / .74, 0, 1)
    ground = np.array([68, 164, 21], np.float32); e = np.clip(a, .08, 1)[..., None]; f = np.clip((f - (1 - a[..., None]) * ground) / e, 0, 255); f[..., 1] = np.minimum(f[..., 1], np.maximum(f[..., 0], f[..., 2]) * 1.02 + 2)
    return np.dstack([f, a])


def cloth(f):
    """How much of each pixel is shirt, trim and number, read off the key colours."""
    b, g, r, a = (f[..., i] for i in range(4)); ramp = lambda v, lo, hi: np.clip((v - lo) / (hi - lo), 0, 1)
    main = ramp((np.minimum(r, b) - g) / np.maximum(np.maximum(r, b), 24), .1, .34); trim = ramp((b - np.maximum(r * .92, g)) / np.maximum(b, 40), .2, .42); main *= 1 - trim
    raw = np.maximum(main, trim) if len(f) > 300 else None
    if len(f) > 300:  # at full size a thin line of shirt colour round a hand or a face is the backdrop's or the shirt's reflection, not cloth
        k = max(3, len(f) // 90) | 1; core = cv2.dilate(cv2.morphologyEx(((main + trim > .45) & (a > .3)).astype(np.uint8), cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k))), np.ones((k // 2 | 1,) * 2, np.uint8)); core = cv2.GaussianBlur(core.astype(np.float32), (0, 0), 1); main, trim = main * core, trim * core
    kit = (((main + trim) > .5) & (a > .5)).astype(np.uint8)
    if raw is None: cs, _ = cv2.findContours(kit, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE); full = cv2.drawContours(np.zeros_like(kit), cs, -1, 1, -1)
    else:  # the shirt with everything printed on it, even where a number runs off the edge
        small = cv2.resize(kit * 255, None, fx=.25, fy=.25, interpolation=cv2.INTER_AREA); k = max(5, len(f) // 48) | 1; full = cv2.resize(cv2.morphologyEx(cv2.copyMakeBorder(small, k, k, k, k, cv2.BORDER_CONSTANT), cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k)))[k:-k, k:-k], kit.shape[::-1], interpolation=cv2.INTER_LINEAR) > 127; full = full & (a > .5)
    num = (full > 0) & (kit == 0) & ((np.minimum(np.minimum(r, g), b) > 118) & (r - b < 24) | (False if raw is None else (raw > .3) & (np.maximum(r, b) > 60)))
    if raw is not None:  # and any small patch the cloth closes round completely
        n, lab, st, _ = cv2.connectedComponentsWithStats(((kit == 0) & (cv2.dilate((a > .5).astype(np.uint8), np.ones((3, 3), np.uint8)) > 0)).astype(np.uint8)); edge = set(np.unique(lab[(a < .5) | (cv2.erode((a > .5).astype(np.uint8), np.ones((3, 3), np.uint8)) == 0)])); most = (len(f) * .06) ** 2; ok = [i for i in range(1, n) if i not in edge and st[i, 4] < most]; num |= np.isin(lab, ok) if ok else False
    num = num.astype(np.uint8); num = cv2.GaussianBlur(cv2.dilate(num, np.ones((3, 3), np.uint8)).astype(np.float32), (3, 3), 0) * (full > 0)
    return main, trim, np.clip(num, 0, 1)


def patches(on, px, small, large):
    """The separate patches of a mask that are between so many square metres in size: (mask of one, its box, how much of its rim the test `rim` covers)."""
    n, lab, st, _ = cv2.connectedComponentsWithStats(on.astype(np.uint8))
    for i in range(1, n):
        x, y, w, h, area = st[i]
        if small * px * px < area < large * px * px: x0, y0 = max(0, x - 9), max(0, y - 9); s = np.s_[y0:min(len(on), y + h + 9), x0:x + w + 9]; one = lab[s] == i; grow = lambda k: cv2.dilate(one.astype(np.uint8), np.ones((k, k), np.uint8)) > 0; yield one, s, (w / px, h / px), grow(15) & ~grow(7)
def tidy(f, m, px, upright, gk):
    """What the key colours get wrong, and where the boots are. Dark boots shine a little purple and are not cloth. White badges and names on the edge of the shirt are print, and so is the 1 on a keeper's chest and any black panel of hers."""
    main, trim, num = m; b, g, r, a = (f[..., i] for i in range(4)); v = np.maximum(r, b); kit = main + trim > .5; rows = np.nonzero((a > .5).any(1))[0]
    if not len(rows) or kit.sum() < 100: return m, np.zeros_like(a)
    top, tall = rows[0], rows[-1] - rows[0]; ref = np.percentile(v[kit], 70); low = np.arange(len(f))[:, None] > top + .5 * tall if upright else np.ones((len(f), 1), bool); k = max(3, int(.022 * px)) | 1
    dark = cv2.morphologyEx(((a > .4) & (v < .42 * ref) & ~((trim > .5) & (v > .22 * ref))).astype(np.uint8), cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k))); boot = np.zeros_like(a); was = cv2.GaussianBlur(np.clip((main + trim) * 3, 0, 1).astype(np.float32), (0, 0), 2)
    for one, s, (w, h), rim in patches(dark, px, .003, .3):  # a shadow on shorts or socks is cloth all through; hair is mostly plain black, and a boot has some in it or stands on the ground
        plain = (~kit[s][one]).mean(); by = (v[s] - g[s] < .7 * v[s]) | (v[s] < 26) | (cv2.dilate((one & ~kit[s]).astype(np.uint8), np.ones((max(3, int(.012 * px)) | 1,) * 2, np.uint8)) > 0)  # a sleeve in the shade beside dark hair is still strongly coloured, and stays a sleeve
        boot[s] = np.maximum(boot[s], one * ((plain > .3) & by | upright & (w * h < .09) & low[min(len(low) - 1, s[0].stop - 10), 0] & (kit[s][rim].mean() < .8) & ((plain > .18) | (s[0].stop - 9 > rows[-1] - .05 * tall))))
    if boot.any(): boot = cv2.GaussianBlur(cv2.dilate(boot.astype(np.float32), np.ones((5, 5), np.uint8)), (0, 0), 1.2) * (v < .62 * ref)
    if upright: boot = np.maximum(boot, np.clip((.075 - (rows[-1] - np.arange(len(f))) / px) / .025, 0, 1)[:, None] * (a > .3))  # some takes draw the sock right down to the grass: she gets the boot she should have had
    if boot.any(): main, trim, num = main * (1 - boot), trim * (1 - boot), num * (1 - boot)
    light, spread = np.minimum(np.minimum(r, g), b), np.maximum(v, g) - np.minimum(np.minimum(r, g), b); below = np.arange(len(f))[:, None] > top + .17 * tall if upright else np.ones((len(f), 1), bool); white = (light > 105) & (spread < 27) & (a > .5) & ~kit & below; add = np.zeros_like(a)
    if gk:
        for one, s, (w, h), rim in patches(white, px, .0004, .009): add[s] = np.maximum(add[s], one * ((kit[s][rim].mean() > .85) & (max(w, h) < .24) & (min(w, h) < .12)))
        for one, s, (w, h), rim in patches((v < 75) & (a > .5) & ~kit, px, .0012, .017): add[s] = np.maximum(add[s], one * (kit[s][rim].mean() > .5))
        num = add
    else:
        for one, s, (w, h), rim in patches(white, px, .0001, .014): add[s] = np.maximum(add[s], one * (kit[s][rim].mean() > .33))
        num = np.maximum(num, add)
    return (main, trim, cv2.GaussianBlur(cv2.dilate(num.astype(np.float32), np.ones((3, 3), np.uint8)), (3, 3), 0) * (a > .3) if add.any() else num), boot * was


def rgb(h): return np.array([int(h[i:i + 2], 16) for i in (5, 3, 1)], np.float32)
def dye(c, s):
    """Cloth of colour c under shade s: dark cloth keeps a sheen on its folds, light cloth keeps its shadows soft."""
    lum = c.mean(); s = s[..., None]
    if lum < 60: return (c + 7) * np.clip(s, .2, 1.6) ** 1.7 + 26 * np.clip(s - 1.02, 0, .5)
    return c * (np.clip(.34 + .66 * s, 0, 1.06) if lum > 170 else np.clip(s, 0, 1.35) ** 1.15)
def neutral(f, m, ref):
    main, trim, num = m; kit = np.clip(main + trim, 0, 1)[..., None]; v = (np.maximum(f[..., 2], f[..., 0]) / ref * 150)[..., None]
    return np.dstack([np.clip(f[..., :3] * (1 - kit) + v * kit, 0, 255), f[..., 3]])
def skin(F, M):
    """Her skin tone in this clip, as green and blue shares of red."""
    G, B = [], []
    for f, (main, trim, _) in zip(F, M):
        b, g, r = (f[..., i] for i in range(3)); ok = (f[..., 3] > .9) & (main + trim < .05) & (r > 80) & (g > b) & (r > g) & (1 - b / np.maximum(r, 1) > .2) & (1 - b / np.maximum(r, 1) < .62); G.append((g / np.maximum(r, 1))[ok]); B.append((b / np.maximum(r, 1))[ok])
    G, B = np.concatenate(G), np.concatenate(B); return (float(np.median(G)), float(np.median(B))) if len(G) > 400 else None
def heal(f, m, tone, px, upright):
    """Skin that moved fast enough to pick up the shirt (pink) or the backdrop (yellow-green) goes back to her own tone. Lips are too thin to be touched."""
    if not tone: return f
    b, g, r = (f[..., i] for i in range(3)); gr, br, R = g / np.maximum(r, 1), b / np.maximum(r, 1), lambda v, lo, hi: np.clip((v - lo) / (hi - lo), 0, 1); hi = np.maximum(r, g)
    up = np.nonzero((f[..., 3] > .5).any(1))[0]; neck = np.arange(len(f))[:, None] > up[0] + .19 * (up[-1] - up[0]) if upright and len(up) else np.zeros((len(f), 1), bool)  # below the hair it can be stricter
    pink = R(tone[0] - gr, np.where(neck, .035, .05), np.where(neck, .1, .14)) * R(br - gr, -.1, -.03); green = R(gr - tone[0], np.where(neck, .04, .1), np.where(neck, .12, .2)) * R(gr - br, .1, .22); off = np.maximum(pink, green) * R(hi, 55, 90) * (1 - np.clip(m[0] + m[1], 0, 1)) * (1 - m[2]) * (f[..., 3] > .3)
    k = np.ones((max(3, int(.022 * px)) | 1,) * 2, np.uint8); off = np.minimum(off, cv2.dilate(cv2.morphologyEx(off.astype(np.float32), cv2.MORPH_OPEN, k), k)); off = cv2.GaussianBlur(off, (3, 3), 0)[..., None]
    y = (.114 * b + .587 * g + .299 * r) / (.114 * tone[1] + .587 * tone[0] + .299); return np.dstack([f[..., :3] * (1 - off) + np.dstack([y * tone[1], y * tone[0], y]) * off, f[..., 3]])
def dressed(col, mask, kit, gk):
    """The finished kit, as sprites.js paints it."""
    main, trim, num = np.minimum(1, mask[..., 0] / 205), np.minimum(1, mask[..., 1] / 205), mask[..., 2:] / 255; main = np.minimum(main, 1 - trim); a, b = rgb(kit["gk"] if gk else kit["shirt"])[::-1], rgb("#111111" if gk else kit["shirt2"])[::-1]; n = rgb("#ffffff" if gk else kit["num"])[::-1]; v = col.mean(2) / 150
    out = col * (1 - np.clip(main + trim, 0, 1))[..., None] + dye(a, v) * main[..., None] + dye(b, v) * trim[..., None]; return np.clip(out * (1 - num) + n * (col.max(2) / 238)[..., None] * num, 0, 255)


def frames(path):
    c = cv2.VideoCapture(str(path)); out = []
    while (r := c.read())[0]: out.append(r[1])
    return out


def smooth(v, s): k = np.exp(-.5 * (np.arange(-6, 7) / s) ** 2); return np.convolve(np.pad(v, 6, "edge"), k / k.sum(), "valid")


def steady(raw):
    """Undoes a camera that did not quite keep up: running away from it or towards it she slowly gets smaller or larger, and a stride would not join up with itself. Every frame is brought to the size she had at the start, standing where she stood."""
    H, W = raw[0].shape[:2]; t = np.arange(len(raw)) / len(raw); tall, low = [], []
    for im in raw: a = key(cv2.resize(im, (W // 4, H // 4), interpolation=cv2.INTER_AREA)); y = np.nonzero((a[..., 3] > .5).sum(1) >= 2)[0] if a is not None else []; tall.append((y[-1] - y[0]) * 4 if len(y) else np.nan); low.append(y[-1] * 4 if len(y) else np.nan)
    tall, low = np.array(tall, float), np.array(low, float); ok = ~np.isnan(tall); low[ok] = [np.nanmax(low[max(0, i - 6):i + 7]) for i in np.nonzero(ok)[0]]; trend = np.exp(np.polyval(np.polyfit(t[ok], np.log(tall[ok]), 2), t)); feet = np.polyval(np.polyfit(t[ok], low[ok], 2), t); size = trend[0] / trend
    if np.abs(size - 1).max() < .025 and np.abs(feet - feet[0]).max() < .02 * H or size.max() > 1.45: return raw, 0.
    return [cv2.warpAffine(im, np.float32([[k, 0, W / 2 * (1 - k)], [0, k, feet[0] - k * f]]), (W, H), flags=cv2.INTER_CUBIC if k > 1 else cv2.INTER_AREA, borderMode=cv2.BORDER_REPLICATE) for im, k, f in zip(raw, size, feet)], round(float(size[np.abs(size - 1).argmax()]) - 1, 3)


def strides(tiny, i, p):
    """How many whole strides, left and right, there are in `p` pictures from `i`: more than one only if a part of the stretch comes round again. Counting boots on the ground does not answer it: seen from the front one boot hides the other."""
    far = [float(np.mean([np.abs(tiny[i + j] - tiny[i + j + s]).mean() for j in range(0, p - s + 1, 2)])) for s in range(1, p)]; top = max(far)
    return max([1] + [k for k in (2, 3, 4) if min(far[max(0, round(p / k) - 2):round(p / k) + 1]) < .45 * top])


def stride(tiny, lo, hi):
    """The stretch that joins up best with itself: (score, start, length, strides). Some takes come out in slow motion and hold hardly more than one stride, so any length will do."""
    n = len(tiny); best = (1e9, 0, 0, 1); d = lambda i, j: float(np.abs(tiny[i] - tiny[j]).mean()); most = .45 * float(np.median([max(d(i, j) for j in range(0, n, 3)) for i in range(0, n, 6)]))
    for p in range(lo, min(hi, n - 7) + 1):
        i = min(range(4 if p > 44 else 7, n - p - 1), key=lambda i: d(i, i + p) * 2 + d(i - 1, i + p - 1) + d(i + 1, i + p + 1), default=None)
        if i is None: continue
        s = (d(i, i + p) * 2 + d(i - 1, i + p - 1) + d(i + 1, i + p + 1)) / 4
        if s < best[0] + .004 and min(d(i, i + p // 4), d(i, i + p // 2)) > min(.02, most) and max(d(i, i + p // 2 + q) for q in (-1, 0, 1)) > most:  # she has to be moving
            k = strides(tiny, i, p); best = min(best, (s + (k - 1) * .005, i, p, k))
    return best


def stride_of(path, src, tag): return evened(frames(path), src, tag)[2]


def evened(raw, src, tag):
    """The film as it is, or with her size evened out, whichever gives the cleaner stride: (frames, how much was evened out, the stride)."""
    was = joined(raw, src, tag); now, grew = steady(raw) if tag != "shuffle" else (raw, 0.)  # a keeper side-stepping bobs up and down
    return (now, grew, on) if grew and (on := joined(now, src, tag))[0] < was[0] + .001 else (raw, 0., was)


def joined(raw, src, tag):
    H, W = raw[0].shape[:2]; q4 = [key(cv2.resize(im, (W // 4, H // 4), interpolation=cv2.INTER_AREA)) for im in raw]; q4 = [x if x is not None else q4[i - 1] for i, x in enumerate(q4)]; m4 = [cloth(f) for f in q4]
    cx = smooth(np.array([4 * ((m[0] + m[1]) * f[..., 3] > .5).nonzero()[1].mean() for f, m in zip(q4, m4)]), 1.6); w = int(.62 * src / 4)
    return stride([cv2.resize(np.pad(f[..., :3] * f[..., 3:] / 255, ((0, 0), (w, w), (0, 0)))[:, int(x / 4):int(x / 4) + 2 * w], (44, 76), interpolation=cv2.INTER_AREA) for f, x in zip(q4, cx)], *SPAN[tag])
SPAN = dict(run=(13, 64), jog=(20, 64), dribble=(13, 64), walk=(18, 64), shuffle=(12, 50), backpedal=(13, 50))  # frames there can be in a loop. Jogs, and many runs, come out in slow motion.


def panned(raw, src, turns):
    """How far the camera has gone along with her by each frame, in metres. A boot on the ground stays put, so wherever it is seen to slide back it was the camera that moved: it is found again in the next frame by its looks."""
    H, W = raw[0].shape[:2]; k = 150 / src; strips = []
    for im in raw:
        f = key(cv2.resize(im, None, fx=k, fy=k, interpolation=cv2.INTER_AREA)); a = f[..., 3]; low = np.nonzero((a > .5).sum(1) >= 3)[0][-1]; g = (f[..., :3].mean(2) * a + 160 * (1 - a)).astype(np.float32); strips.append((g[max(0, low - 21):low + 4], a[max(0, low - 14):low + 1]))
    v = []
    for (g, a), (h, _) in zip(strips, strips[1:]):
        on = np.nonzero((a > .5).sum(0) >= 4)[0]; best = (0., np.nan)
        for q in np.split(on, np.nonzero(np.diff(on) > 3)[0] + 1) if len(on) else []:
            if len(q) < 12: continue
            x0, x1 = max(0, q[0] - 5), min(g.shape[1], q[-1] + 6); lo, hi = max(0, x0 - 24), min(h.shape[1], x1 + 24); rows = min(g.shape[0], h.shape[0]) - 2; m = cv2.matchTemplate(h[-rows - 2:, lo:hi], g[-rows - 1:-1, x0:x1], cv2.TM_CCOEFF_NORMED); _, top, _, at = cv2.minMaxLoc(m)
            if top > best[0]: best = (top, (lo + at[0] - x0) / 150)
        v.append(best[1] if best[0] > .72 else np.nan)
    v = np.array(v); ok = ~np.isnan(v)
    if ok.sum() < 6: return np.zeros(len(raw))
    v = np.interp(np.arange(len(v)), np.nonzero(ok)[0], v[ok]); v = np.array([np.median(v[max(0, i - 3):i + 4]) for i in range(len(v))]); v = smooth(v, 1.2); v[np.abs(v) < .006] = 0; v = np.where(np.arange(len(v)) < turns, np.minimum(v, 0), np.maximum(v, 0)); return np.concatenate([[0.], -np.cumsum(v)])


def moment(tag, K, foot, cx):
    """The frame that matters: ball struck, top of the jump, hip on the turf, full stretch, ball in the gloves."""
    n = len(K); al = [k[..., 3] > .5 for k in K]; ys = np.array([np.nonzero(a.any(1))[0][[0, -1]] for a in al]); xs = np.array([np.nonzero(a.any(0))[0][[0, -1]] for a in al]); H = K[0].shape[0]; top = ys[:, 0].astype(float); low = ys[:, 1].astype(float); tall = low - top
    if tag == "kick":  # the leg swings from behind her to in front: struck as the foot comes past her
        legs = [np.nonzero(a[int(t + .55 * (l - t)):].any(0))[0] for a, (t, l) in zip(al, ys)]; front = smooth(np.array([v[-1] - x if len(v) else 0 for v, x in zip(legs, cx)]), .8); back = smooth(np.array([x - v[0] if len(v) else 0 for v, x in zip(legs, cx)]), .8)
        w = 5; swing = [back[i - w] - back[i + w] + 1.5 * (front[i + w] - front[i - w]) for i in range(w, n - w)]; i = int(np.argmax(swing)) + w; lo, peak = front[max(0, i - w):i + 1].min(), front[i:i + w + 4].max(); k = max(0, i - w)
        while k < n - 1 and front[k] < lo + .6 * (peak - lo): k += 1
        return k
    if tag == "header": i = int(low.argmin()); return i if low[0] - low[i] > .05 * tall[0] else int(top[12:-10].argmin()) + 12  # her highest point; if she barely leaves the ground, when her head is highest
    if tag == "slide": i = int(np.argmax(tall < .74 * tall[0])) or int(tall.argmin()); return i if i < 40 else int(np.argmax(xs[:, 1] - xs[:, 0] > .85 * tall))
    if tag == "fall": i = int(np.argmax(tall < .86 * tall[0])); return i or 8
    if tag == "dive": flat = xs[:, 1] - xs[:, 0] > 1.25 * tall; return int(flat[:44].argmax()) + 1 or int(low[:44].argmin()) + 1  # at full stretch, before she lands
    if tag == "catch":  # the ball joins her outline
        ball = [int(((k[..., 3] > .5) & (k[..., :3].min(2) > 120) & (np.arange(k.shape[1]) > x)).sum()) for k, x in zip(K, cx)]; jump = np.convolve(np.diff(ball), np.ones(3), "same"); return int(jump[4:60].argmax()) + 7
    move = np.array([0] + [np.abs(a[..., 3] - b[..., 3]).mean() for a, b in zip(K, K[1:])]); return int(np.argmax(np.cumsum(move) > .06 * move.sum()))


def head_side(f):
    """Which way she is diving: the side her head and hands are on, 1 right, -1 left."""
    y, x = np.nonzero(f[..., 3] > .5); return 1 if x[y < y.min() + .3 * (y.max() - y.min())].mean() > x.mean() else -1


def gloves(f, m, goes):
    """Where the reaching glove is in this frame, in pixels: the white patch furthest the way she dives."""
    w = ((f[..., :3].min(2) > 130) & (f[..., :3].max(2) - f[..., :3].min(2) < 45) & (f[..., 3] > .6) & (m[0] + m[1] + m[2] < .2)).astype(np.uint8); n, _, st, mid = cv2.connectedComponentsWithStats(cv2.morphologyEx(w, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))); good = [i for i in range(1, n) if st[i, 4] > .15 * st[1:, 4].max()]
    return mid[max(good, key=lambda i: mid[i][0] * goes)] if good else None


STRIKES = ("kick", "pass", "trap", "tackle", "dribble", "start", "stop", "turn")  # where the film likes to add a ball of its own
BIG = 445.22  # pixels per metre of the tallest film
CARD = (1.6, 2.6, .25)  # metres kept left and right of her, above the ground and below it
KEEP = dict(kick=(9, 15), header=(11, 14), slide=(9, 90), fall=(4, 50), dive=(10, 90), catch=(10, 40), joy=(2, 72), sad=(0, 66), trap=(10, 16), tackle=(10, 22), shove=(6, 24), rise=(0, 60), punch=(10, 30), throw=(14, 26), start=(4, 60), stop=(9, 60), turn=(9, 60), cut=(9, 60), stumble=(9, 60), shield=(0, 44), **{"pass": (9, 30)})  # film frames kept before and after the moment that matters
CLOSE = {"kick": (6, 4), "pass": (5, 4), "header": (4, 4), "dive": (5, 3), "catch": (3, 3), "slide": (3, 3), "tackle": (4, 3), "trap": (3, 3)}
QUICK = dict(slide=12, fall=24, dive=18, catch=8, joy=0, sad=-99, rise=-99, tackle=14, punch=14, start=-99, stop=-99, turn=-99, cut=-99, stumble=-99)  # film frames after it by which the fast part is over: until then there is a picture for every 60th of a second, then for every 24th
TRIPS = ("start", "stop", "turn", "cut", "stumble")  # she covers ground in these, and `gone` says how much: the game shows the picture that has gone as far as she has, so a planted boot stays where it is
PACE = dict(run=(7, 3.85, 40), jog=(3, 2.2, 44), dribble=(5, 3.15, 40), walk=(1.4, 1.45, 64), shuffle=(2, .95, 40), backpedal=(2.5, 1.7, 48))  # speed a stride loop is timed for, ground covered in a stride (left and right) at that speed, pictures in a stride. steps.ts has the same strides.


CURLS = cv2.GaussianBlur(np.random.default_rng(8).normal(0, 1, (900, 900)).astype(np.float32), (0, 0), 1.6) * 4.6
def afro(card, ppm):
    """Adeleke's film gave her a ball of hair in front and a bare cap behind. Her hair is one round mass: what lies between the two is filled in, and the whole of it is given the same curls and a soft, uneven edge. Her face and neck stay as they were filmed."""
    f = card.astype(np.float32); a = f[..., 3]; v = f[..., :3].max(2) * 255 / np.maximum(a, 1); cloth = f[..., 4] + f[..., 5] > 60
    dark = ((a > 150) & (v < 50) & ~cloth).astype(np.uint8); dark = cv2.morphologyEx(dark, cv2.MORPH_OPEN, np.ones((int(.022 * ppm) | 1,) * 2, np.uint8)); n, lab, st, mid = cv2.connectedComponentsWithStats(dark); foot = CARD[1] * ppm
    good = [i for i in range(1, n) if st[i, 4] > (.09 * ppm) ** 2 and mid[i][1] < foot - .3 * ppm]
    if not good: return card
    top = max(good, key=lambda i: st[i, 4]); m = np.zeros_like(dark)
    for i in good:
        if np.hypot(*(mid[i] - mid[top])) < .3 * ppm: m |= (lab == i).astype(np.uint8)
    y, x = np.nonzero(m); pad = int(.16 * ppm); y0, y1, x0, x1 = max(0, y.min() - pad), min(len(m), y.max() + pad), max(0, x.min() - pad), min(m.shape[1], x.max() + pad); m = m[y0:y1, x0:x1]; g = f[y0:y1, x0:x1]
    k = lambda r: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (int(2 * r * ppm) | 1,) * 2); hull = cv2.morphologyEx(cv2.copyMakeBorder(m, *(int(.14 * ppm),) * 4, cv2.BORDER_CONSTANT), cv2.MORPH_CLOSE, k(.13)); b = int(.14 * ppm); hull = cv2.dilate(hull[b:-b, b:-b], k(.022)); hy, hx = int(y.mean() - y0), int(x.mean() - x0)
    H, W = m.shape; curl = CURLS[450 - hy:450 - hy + H, 450 - hx:450 - hx + W]; soft = np.clip((cv2.GaussianBlur(hull.astype(np.float32), (0, 0), .012 * ppm) - .5) * 5 + .5 + curl * .22, 0, 1)
    body = ((g[..., 3] > 120) & (cv2.dilate(m, k(.008)) == 0)).astype(np.uint8); w = soft * (1 - np.clip(cv2.GaussianBlur(cv2.morphologyEx(body, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)).astype(np.float32), (0, 0), 1.2) * 1.3, 0, 1))
    tone = np.median(g[..., :3][m > 0], 0) if m.any() else np.array([14, 14, 18.]); lit = 1 + .35 * np.clip((hy - np.arange(H)[:, None]) / (.14 * ppm), -1, 1); ink = np.clip((tone + 6)[None, None] * (lit * (1 + .32 * curl))[..., None], 4, 70)
    g[..., :3] = g[..., :3] * (1 - w[..., None]) + ink * w[..., None]; g[..., 3] = np.maximum(g[..., 3], 255 * w); g[..., 4:] *= 1 - w[..., None]; f[y0:y1, x0:x1] = g; return f.clip(0, 255).round().astype(np.uint8)


def layers(raw, q4, q, ref, tone, tag, gk, px, back):
    """One film frame cut out at full size: her colours (cloth in grey) already multiplied by how solid she is, then shirt and trim. With the place of its corner in the film."""
    H, W = raw.shape[:2]; y, x = np.nonzero(q4[..., 3] > .05); x0, x1, y0, y1 = max(0, x.min() * 4 - 16), min(W, x.max() * 4 + 20), max(0, y.min() * 4 - 16), min(H, y.max() * 4 + 20); f = key(raw[y0:y1, x0:x1])
    if f is None: f = np.zeros((y1 - y0, x1 - x0, 4), np.float32)
    if tag in STRIKES and (ball := stray(raw[y0:y1, x0:x1], f[..., 3] > .5, px)).any(): f[..., 3] *= 1 - cv2.GaussianBlur(ball.astype(np.float32), (0, 0), 1.5)
    upright = tag not in ("slide", "fall", "dive", "tackle", "rise"); m, boot = tidy(f, cloth(f), px, upright, gk); f = heal(f, m, tone, px, upright); f[..., :3] += (f[..., :3].mean(2, keepdims=True) - f[..., :3]) * boot[..., None] * (.85 if upright else 0); f[..., :3] *= 1 - .85 * boot[..., None] * np.clip(1 - 36 / np.maximum(f[..., :3].max(2, keepdims=True), 1), 0, 1) * upright; main, trim, num = m; spot = None; g = neutral(f, (main, trim, num), ref)
    if num.any():  # numbers and badges come out: the cloth is closed over them, and the game prints her real number where this one was
        w = np.clip(num * 1.6, 0, 1); r_ = int(.022 * px) | 1; w = cv2.morphologyEx(w, cv2.MORPH_CLOSE, np.ones((3 * r_ | 1,) * 2, np.uint8)); w = cv2.GaussianBlur(cv2.dilate(w, np.ones((r_, r_), np.uint8)), (0, 0), 1.5) * (f[..., 3] > .5) * ((cv2.dilate(np.clip(main + trim + num, 0, 1), np.ones((3, 3), np.uint8)) > .3) | (f[..., 0] > f[..., 2] * .96) & (f[..., 0] > 30)); kit = np.clip(main + trim, 0, 1) * (1 - w) * f[..., 3]; v = g[..., :3].mean(2); s = px * .03; soft = lambda a: cv2.GaussianBlur(a.astype(np.float32), (0, 0), s); base = soft(v * kit) / np.maximum(soft(kit), 1e-3); ok = np.clip(soft(kit) * 30, 0, 1) * w
        if back and (big := (num > .5).astype(np.uint8)).any():
            n, lab, st, mid = cv2.connectedComponentsWithStats(big); good = [i for i in range(1, n) if st[i, 4] > (.02 * px) ** 2 and .05 * px < st[i, 3] < .42 * px and st[i, 2] < .34 * px]
            if good: i = max(good, key=lambda i: st[i, 4]); g_ = [k for k in good if abs(mid[k][1] - mid[i][1]) < .09 * px and abs(mid[k][0] - mid[i][0]) < .3 * px and st[k, 3] > .55 * st[i, 3]]; l, r = min(st[k, 0] for k in g_), max(st[k, 0] + st[k, 2] for k in g_); t, b = min(st[k, 1] for k in g_), max(st[k, 1] + st[k, 3] for k in g_); spot = ((l + r) / 2 + x0, (t + b) / 2 + y0, r - l, b - t)
        g[..., :3] = g[..., :3] * (1 - ok[..., None]) + base[..., None] * ok[..., None]; near = np.zeros(kit.shape, np.float32)
        if ok.any() and (kit > .6).any(): _, lab = cv2.distanceTransformWithLabels((kit <= .6).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL); lut = np.zeros(lab.max() + 1, np.float32); lut[lab[kit > .6]] = (trim > main)[kit > .6]; near = cv2.GaussianBlur(lut[lab], (0, 0), 1.5)  # a sash or a hoop carries on across the gap
        trim = trim * (1 - ok) + near * ok; main = main * (1 - ok) + (1 - near) * ok
    kit = (main + trim > .5) & (f[..., 3] > .5); ys, xs = np.nonzero(kit[: int(.62 * len(kit))]); lean = float(np.polyfit(ys, xs, 1)[0]) if len(ys) > 200 else 0.; body = (float(xs.mean()) + x0, float(np.percentile(ys, 12)) + y0) if len(ys) else (0, 0)
    a = f[..., 3:]; return np.dstack([g[..., :3] * a, a * 255, main[..., None] * a * 255, trim[..., None] * a * 255]).clip(0, 255).round().astype(np.uint8), x0, y0, spot, lean, body


def stray(im, solid, px):
    """A ball the film added although nobody asked for one: a round pale thing out past her knee, wider than any hand. The game has its own ball."""
    b, g, r = (im[..., i].astype(np.float32) for i in range(3)); rows = np.nonzero(solid.any(1))[0]; none = np.zeros(solid.shape, np.uint8)
    if not len(rows): return none
    body = np.nonzero(solid[: len(solid) // 2])[1].mean(); X, Y = np.arange(solid.shape[1])[None], np.arange(len(solid))[:, None]; m = ((np.minimum(r, b) > 88) & (g > 78) & (r > 128) & (g < np.maximum(r, b) * 1.06) & (X > body + .42 * px) & (Y > rows[-1] - 1.55 * px)).astype(np.uint8)
    k = lambda q: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (max(3, int(q * px)) | 1,) * 2); m = cv2.morphologyEx(cv2.morphologyEx(m, cv2.MORPH_CLOSE, k(.06)), cv2.MORPH_OPEN, k(.125)); return cv2.dilate(m, k(.1)) if m.any() else none


NEAR = .055  # a boot this close to the ground, in metres, is standing on it
def soles(a, ppm, floor):
    """Where her boots touch the ground in one cut-out: [[x, half width], ...] in metres. Row 0 is CARD[1] metres up."""
    y = (CARD[1] - floor) * ppm; band = np.nonzero((a[max(0, int(y - NEAR * ppm)):int(y + .06 * ppm)] > 110).any(0))[0]
    return [] if not len(band) else [[(g[0] + g[-1]) / 2 / ppm - CARD[0], (g[-1] - g[0]) / 2 / ppm] for g in np.split(band, np.nonzero(np.diff(band) > .03 * ppm)[0] + 1) if g[-1] - g[0] >= .04 * ppm]


def pace_of(down):
    """Metres covered in one round of a loop: the camera kept up with her, so a boot on the ground goes back past her as fast as she goes forward."""
    n = len(down); v = []
    for i in range(n): d = [a[0] - b[0] for a in down[i] for b in down[(i + 1) % n] if -.03 < a[0] - b[0] < .2]; v.append(max(0., float(np.median(d))) if d else np.nan)
    return round(float(np.nanmean(v)) * n, 2)


def gait(down, n, turns, view, tag):
    """Times a stride the way the ground demands: while a boot is down she passes over it at running speed, and in between she flies. Film strides are shot in slow motion, so played evenly the feet would skate.
    Returns, for each picture, the film time it shows, how high she is off the ground, and whether a boot is planted; and the strides in the loop."""
    v, L, M = PACE[tag]; half = L / 2; chains = []; live = []; far = abs((np.cos if tag == "shuffle" else np.sin)(np.radians(view))); back = .22 if far > .5 else .09
    for i in range(3 * n):
        now = []
        for x, w in down[i % n]:
            c = next((c for c in live if -back < x - c[-1][1] < .05), None)
            if c: live.remove(c); c.append((i, x)); now.append(c)
            else: now.append([(i, x)]); chains.append(now[-1])
        live = now
    chains = sorted(([(i - n, x) for i, x in c] for c in chains if len(c) >= 4 and n <= c[0][0] < 2 * n), key=lambda c: c[0][0]); want = 2 * turns; M = M * turns
    if len(chains) > want: chains = sorted(sorted(chains, key=lambda c: c[-1][1] - c[0][1])[:want], key=lambda c: c[0][0])
    starts = [c[0][0] for c in chains]; gaps = np.diff(starts + [starts[0] + n]) if starts else []
    if len(chains) != want or min(gaps) < n / want * .55 or far < .5:  # seen from the front a boot hardly moves across the picture: beats are even, and the first is where she comes down
        first = starts[0] if starts else 0; starts = [first + round(k * n / want) for k in range(want)]; chains = None
    f, up, on, spans = [], [], [], []; per = M // want
    for k in range(want):
        a, z = starts[k], starts[k + 1] if k + 1 < want else starts[0] + n; xs = [x for _, x in chains[k]] if chains else None
        if xs: m = max(2, min(len(xs) - 1, int(np.searchsorted(-(np.array(xs) - xs[0]) / far, .62 if tag == "run" else .5)))); xs = np.minimum.accumulate(xs[:m + 1]); reach = max(.18, (xs[0] - xs[-1]) / far)
        else: m, reach = max(2, round((z - a) * .6)), .5
        share = min(.82, reach / half) if tag not in ("walk",) else .98; p = max(2, round(share * per)); T = (half - reach) / v; rise = min(.075, 9.81 * max(0, T) ** 2 / 8) if tag != "walk" else 0
        for j in range(per):
            if j < p: s = j / p; f.append(a + (float(np.interp(s * (xs[0] - xs[-1]), xs[0] - xs, np.arange(len(xs)))) if xs is not None and xs[0] > xs[-1] else s * m)); up.append(0.); on.append(1)
            else: s = (j - p) / (per - p); f.append(a + m + s * (z - a - m)); up.append(4 * rise * s * (1 - s)); on.append(0)
        spans.append((a, a + m))
    # Followed to the letter the ground makes the film stand still and then leap. No picture may move her more than half as much again as the average, nor less than two thirds; the game takes up what is left in the boot itself.
    x = np.unwrap(np.array(f, float), period=n); g = np.r_[np.diff(x), x[0] + n - x[-1]]; mean = n / len(f)
    for _ in range(200): g = .25 * np.roll(g, 1) + .5 * g + .25 * np.roll(g, -1) if _ < 3 else g; g = np.clip(g, .68 * mean, 1.45 * mean); g *= n / g.sum()
    y = x[0] + np.r_[0, np.cumsum(g[:-1])]; y += (x - y).mean(); inside = lambda t: any(a - .3 <= t + k * n <= z + .3 for a, z in spans for k in (-1, 0, 1)); on = [int(inside(t)) for t in y]; up = [0.] * len(y)
    for j in range(len(y)):  # she is off the ground from the picture after one boot leaves it to the picture before the next comes down
        if on[j] or not on[j - 1]: continue
        k = 1
        while not on[(j + k) % len(y)] and k < len(y): k += 1
        rise = min(.075, 9.81 * (k / len(f) * L * want / 2 / v) ** 2 / 8) if tag != "walk" else 0
        for q in range(k): u = (q + .5) / k; up[(j + q) % len(y)] = 4 * rise * u * (1 - u)
    return [float(t) for t in y], up, on, want / 2


def store(name, pics, lifts, ppm):
    """Writes the pictures of a clip to the workspace, small ones on one sheet and the full-size film, and says where each is. `pics` are (picture, left, top) on a card."""
    s = SMALL / ppm; boxes = []; tiles = []
    for (g, x0, y0), h in zip(pics, lifts):
        small = np.dstack([cv2.resize(g[..., j:j + 3], None, fx=s, fy=s, interpolation=cv2.INTER_AREA) for j in (0, 3)]); small = np.pad(small, ((3, 3), (3, 3), (0, 0))); tiles.append(small); boxes.append([0, 0, small.shape[1], small.shape[0], round((x0 - CARD[0] * ppm) * s - 3, 1), round((CARD[1] * ppm - y0) * s + 3 + h * SMALL, 1)])
    area = sum(b[2] * b[3] for b in boxes); wide = 1024 if area < 900000 else 2048; at_ = [None] * len(boxes); x = y = row = 0
    for j in sorted(range(len(boxes)), key=lambda j: -boxes[j][3]):
        w, h = boxes[j][2:4]
        if x + w > wide: x = 0; y += row; row = 0
        at_[j] = (x, y); x += w; row = max(row, h)
    size_ = (wide, (y + row + 7) // 8 * 8); page = np.zeros((size_[1], size_[0], 6), np.uint8)
    for g, (px, py) in zip(tiles, at_): page[py:py + g.shape[0], px:px + g.shape[1]] = g
    page = page.astype(np.float32); al = page[..., 3:4] / 255; un = lambda v: np.where(al > .004, v / np.maximum(al, .004), 0); byte = lambda v: v.clip(0, 255).round().astype(np.uint8); OUT.mkdir(parents=True, exist_ok=True)
    Image.fromarray(byte(np.dstack([un(page[..., :3])[..., ::-1], page[..., 3]]))).save(OUT / f"{name}.png", compress_level=1)
    m = un(np.dstack([page[..., 4:], page[..., :1] * 0])); m = cv2.resize(cv2.dilate(m, np.ones((3, 3), np.uint8)) * (al < .5) + m * (al >= .5), (size_[0] // 2, size_[1] // 2), interpolation=cv2.INTER_AREA); Image.fromarray(byte(m)).save(OUT / f"{name}-m.png", compress_level=1)
    X0, Y0, X1, Y1 = min(p[1] for p in pics), min(p[2] for p in pics), max(p[1] + p[0].shape[1] for p in pics), max(p[2] + p[0].shape[0] for p in pics); rw, rh = (X1 - X0 + 15) // 16 * 16, (Y1 - Y0 + 15) // 16 * 16; reel(OUT / f"{name}.webm", pics, X0, Y0, rw, rh)
    return dict(page=list(size_), boxes=[[px, py, *b[2:]] for b, (px, py) in zip(boxes, at_)], reel=dict(src=f"sprites/reels/{name}.webm", ppm=round(ppm, 2), size=[rw, rh], x=round(X0 - CARD[0] * ppm, 1), y=round(CARD[1] * ppm - Y0, 1)))


# ---------- the step between two clips ----------
PASSING, STEP = .94, 6  # where in her stride she stops, in radians: the same number is in web/src/watch/plays.ts. And how many pictures it takes her to stand up from there
LINKS = dict(settle_side=(("jog_side",), "idle"), settle_back=(("jog_back", "run_back"), "idle_back"), settle_front=(("jog_front",), "idle_front"), settle_rear=(("jog_rear",), "idle_side"), settle_away=(("jog_away",), "idle_away"), settle_slide=(("slide",), "sad"))


def picture(r, j):
    """One picture of a finished clip on the full-size card, standing where the game puts it."""
    c = cv2.VideoCapture(str(OUT / f"{r['id'].replace('/', '-')}.webm")); f = None
    for _ in range(j + 1): f = c.read()[1]  # seeking is not exact in every build
    h, w = f.shape[0] * 2 // 5, f.shape[1]; a = f[h:2 * h, :, :1].astype(np.float32) / 255; m = cv2.resize(np.dstack([f[2 * h:, :w // 2, 0], f[2 * h:, w // 2:, 0]]), (w, h)).astype(np.float32); p = np.dstack([f[:h].astype(np.float32) * a, a * 255, m * a]); q = r["reel"]; z = BIG / q["ppm"]; T = np.float32([[z, 0, CARD[0] * BIG + q["x"] * z], [0, z, CARD[1] * BIG - q["y"] * z]])
    return np.dstack([cv2.warpAffine(p[..., i:i + 3], T, (int(2 * CARD[0] * BIG), int((CARD[1] + CARD[2]) * BIG)), flags=cv2.INTER_LINEAR) for i in (0, 3)]).clip(0, 255).astype(np.uint8)


def link(job):
    """The missing step between two clips, from the last picture of one to the first of the next. A stride can end on either foot, so those come twice: `left` pictures in is the other foot."""
    who, name = job; froms, into = LINKS[name]; side = NOTES / f"{who}-{name}.json"; src = next((f for x in froms if (f := NOTES / f"{who}-{x}.json").exists() and (OUT / f"{who}-{x}.png").exists() and not ("jog_back" in f.name and json.loads(f.read_text())["note"]["loop"] > 2.4)), None); to = NOTES / f"{who}-{into}.json"
    if not src or not to.exists(): return None
    if side.exists() and (OUT / f"{who}-{name}.webm").exists() and side.stat().st_mtime > max(src.stat().st_mtime, to.stat().st_mtime) and json.loads(side.read_text()).get("cut") == CUT: return None
    a, b = (level(json.loads(f.read_text())) for f in (src, to)); n = a["frames"]; ends = [int(np.argmin(np.abs(np.array(a["at"]) - 83)))] if name == "settle_slide" else [int((PASSING + k * np.pi) / 2 / np.pi / a["note"].get("turns", 1) * n) % n for k in (0, 1)]; last = picture(b, 0); pics = []; num = []
    for e in ends:
        way = Between(picture(a, e), last)
        for j in range(STEP if len(ends) > 1 else STEP + 3):
            u = (j + 1) / ((STEP if len(ends) > 1 else STEP + 3) + 1); g = way.at(u); y, x = np.nonzero(cv2.resize(g[..., 3], None, fx=.25, fy=.25, interpolation=cv2.INTER_AREA) > 3); x0, x1, y0, y1 = max(0, x.min() * 4 - 6), min(g.shape[1], x.max() * 4 + 10), max(0, y.min() * 4 - 6), min(g.shape[0], y.max() * 4 + 10); pics.append((g[y0:y1, x0:x1].copy(), x0, y0))
            if a.get("num") and b.get("num"): num.append([round(float(p * (1 - u) + q * u), 3) for p, q in zip(a["num"][e], b["num"][0])])
    rec = dict(id=f"{who}/{name}", src=f"sprites/{who}-{name}", take=1, tried=1, cut=CUT, tags=["settle"], **{"in": "S", "out": "S"}, frames=len(pics), at=list(range(len(pics))), events={}, view=a["view"], ppm=SMALL, **store(f"{who}-{name}", pics, [0.] * len(pics), BIG), note=dict(ends=ends), down=[], cropped=0) | (dict(num=num) if num else {})
    side.write_text(json.dumps(rec, separators=(",", ":"), default=lambda v: v.item())); return rec["id"]


def cut(job):
    who, clip, force = job; c = CLIPS[clip]; tag = c["tags"][0]; found = sorted((WORK / "takes").glob(f"{who}-{clip}-*.mp4"), key=lambda p: int(p.stem.rsplit("-", 1)[1])); found = [p for p in found if p.stem.rsplit("-", 1)[0] == f"{who}-{clip}"]
    if not found: return None
    num = lambda p: int(p.stem.rsplit("-", 1)[1]); side = NOTES / f"{who}-{clip}.json"; k = PICKS.get(f"{who}/{clip}"); was = json.loads(side.read_text()) if side.exists() else {}
    if was and not force and was.get("cut") == CUT and (OUT / f"{who}-{clip}.png").exists() | (was["note"].get("loop", 0) > 2.7) and (was["take"] == k or k is None and was["tried"] == num(found[-1])): return was
    if k is None: k = min(found, key=lambda p: stride_of(p, cv2.VideoCapture(str(p)).get(4) / SPEC["sizes"][c["frame"]]["span"], tag)[0]) if c.get("loop") and len(found) > 1 else found[-1]; k = num(k)
    raw = frames(WORK / "takes" / f"{who}-{clip}-{k}.mp4")[:c.get("last")]; H, W = raw[0].shape[:2]; size = SPEC["sizes"][c["frame"]]; src = H / size["span"]; raw, grew, _ = evened(raw, src, tag) if c.get("loop") else (raw, 0., None); floor = H - .16 * src; gk = KITS[who]["gk"]; view = SPEC["views"][c["view"]]; back = abs(view) > 125; fps = c.get("fps", FPS); fast = fps / FPS
    # Find what matters on quarter-size copies of every frame; only the frames we keep are cut out in full.
    q4 = [key(cv2.resize(im, (W // 4, H // 4), interpolation=cv2.INTER_AREA)) for im in raw]; q4 = [x if x is not None else q4[i - 1] for i, x in enumerate(q4)]; m4 = [cloth(f) for f in q4]
    cx = np.array([4 * ((m[0] + m[1]) * f[..., 3] > .5).nonzero()[1].mean() for f, m in zip(q4, m4)]); cx = np.full(len(cx), cx.mean()) if tag in ("idle", "ready", "sad") else smooth(cx, 1.6)
    ref = np.percentile(np.concatenate([np.maximum(f[..., 2], f[..., 0])[m[0] > .8] for f, m in zip(q4[::6], m4[::6])]), 70); note = {}; at = 0; up = None; on = None; tone = skin(q4[::4], m4[::4]); loop = c.get("loop"); join = {}; n = len(raw)
    if tag in TRIPS and (out := next((i for i, f in enumerate(q4) if (f[:, -int(.025 * W / 4):, 3] > .3).any()), None)): n = max(12, out - 2)  # she runs out of the picture: what is left of her there is a smear
    if loop:
        w = int(.62 * src / 4); tiny = [cv2.resize(np.pad(f[..., :3] * f[..., 3:] / 255, ((0, 0), (w, w), (0, 0)))[:, int(x / 4):int(x / 4) + 2 * w], (44, 76), interpolation=cv2.INTER_AREA) for f, x in zip(q4, cx)]; score, i, p, turns = stride(tiny, *SPAN[tag]); K = (2 if score < .016 else 3) if tag in ("run", "dribble") else 6 if p < 30 else min(10, i); join = {q: (q - p, (K - j) / (K + 1)) for j, q in enumerate(range(i + p - 1, i + p - 1 - K, -1))}; note = dict(loop=round(score * 100, 2), start=i, stride=p, turns=turns) | (dict(grew=grew) if grew else {})
        S4 = src / 4; low = np.array([np.nonzero((f[..., 3] > .43).any(1))[0][-1] for f in q4[i:i + p]]); ground = np.percentile(low, 80); down = []
        for q in range(i, i + p): a = q4[q][..., 3]; band = np.nonzero((a[max(0, int(round(ground - NEAR * S4))):int(ground) + 3] > .43).any(0))[0]; down.append([] if not len(band) else [((g[0] + g[-1]) / 2 / S4 - cx[q] / src, 0) for g in np.split(band, np.nonzero(np.diff(band) > .03 * S4)[0] + 1) if g[-1] - g[0] >= .04 * S4])
        f, up, on, note["turns"] = gait(down, p, turns, view, tag); note |= dict(step=pace_of(down)) if tag == "shuffle" else {}; times = [i + x % p for x in f]; tall = (floor / 4 - ground) / S4
    elif tag in ("idle", "ready"):
        t = np.array([(f[..., 3] > .5).any(1).sum() for f in q4]); note = dict(drift=round(float((t.max() - t.min()) / t.max()), 3)); last = n - 1
        if note["drift"] > .06: far = np.nonzero(np.abs(t / t[0] - 1) > .035)[0]; last = max(8, int(far[0]) - 3) if len(far) else last  # she squats or steps closer: keep to the opening moments, there and back
        times = list(np.linspace(0, last, 24, endpoint=False)) if last == n - 1 else list(np.linspace(0, last, 13)) + list(np.linspace(last, 0, 13))[1:-1]
        if last == n - 1 and tag != "x": join = {q: (q - (n - 1), (q - (n - 1 - 8)) / 9) for q in range(n - 8, n)}; join = {q: (max(0, o), u) for q, (o, u) in join.items()}
    else:
        at = c["at"] if "at" in c else moment(tag, q4, None, cx / 4); before, after = KEEP[tag]; quick = 99 if f"{who}/{clip}" in SPEC["fine"] else QUICK.get(tag, 99); times = []; x = max(0, at - before * fast); lost = max(0., at - before * fast) if tag == "dive" else 0.
        x = at - int((at - x) / (.4 * fast)) * .4 * fast  # one of the pictures is exactly the moment itself
        near = CLOSE.get(tag, (0, 0))  # twice as many pictures round the moment itself, which is what the slow replays show
        while x < min(n - 1, at + after * fast): times.append(x); x += (.2 if at - near[0] * fast - 1e-6 <= x < at + near[1] * fast - 1e-6 else .4) * fast if x < at + quick * fast - 1e-6 else (.5 if tag == "joy" else 1) * fast
        if tag == "dive": note = dict(goes=head_side(q4[at]))
        real = list(times); times = [q - lost * ((at - q) / (before * fast)) ** 2 if q < at else q for q in times]  # the film shows a whole dive from her first push, longer than the time she has: the start of it plays quicker, not left out
    feet = lambda f: np.nonzero((f[..., 3] > .5).any(1))[0][-1]
    if tag in TRIPS: trek = np.interp(times, np.arange(n), (cx[:n] - cx[0]) / src + panned(raw[:n], src, int(np.argmax(cx[:n])) if tag == "turn" else n)); note = dict(length=round(float(trek.max()), 2), back=round(float(trek.max() - trek[-1]), 2))  # the camera stood still, so this is the ground she really covered
    if not loop: tall = float(np.percentile([(floor / 4 - feet(f)) / (src / 4) for f in q4[:12]], 40))
    if tag == "header": note = dict(lift=round(float((feet(q4[0]) - feet(q4[at])) * 4 / src), 2))
    edge = [max((q[2:-2, 1] > .5).sum(), (q[2:-2, -2] > .5).sum(), (q[1] > .5).sum()) for q in (q4[int(t)][..., 3] for t in times)]; ppm = src; cw, ch, oy = int(2 * CARD[0] * ppm), int((CARD[1] + CARD[2]) * ppm), CARD[1] * ppm
    bad = set()  # frames where that ball touches her are left out, and drawn from the ones either side
    if tag in STRIKES:
        for q in range(n):
            ball = stray(cv2.resize(raw[q], (W // 4, H // 4), interpolation=cv2.INTER_AREA), q4[q][..., 3] > .5, src / 4)
            if (ball & cv2.dilate((q4[q][..., 3] > .5).astype(np.uint8), np.ones((3, 3), np.uint8))).any(): bad.add(q)
        bad = (bad if len(bad) < 14 else set()) | {int(round(at + q * fast)) for q in SPEC.get('redraw', {}).get(f'{who}/{clip}', [])}
    if bad: note["ball"] = len(bad)
    # Cut the film out at full size and lay it on a card centred on her, standing on the ground; close the loop; then draw every picture asked for.
    full = {}; marks = {}
    def lay(q):
        if q not in full and q in bad and (lo := max((x for x in range(q) if x not in bad), default=None)) is not None and (hi := min((x for x in range(q + 1, n) if x not in bad), default=None)) is not None: full[q] = Between(lay(lo), lay(hi)).at((q - lo) / (hi - lo)); marks.setdefault(q, marks[lo])
        if q not in full:
            g, x0, y0, spot, lean, body = layers(raw[q], q4[q], q, ref, tone, tag, gk, src, back); X, Y = CARD[0] * ppm + x0 - cx[q], oy + y0 - (floor - tall * src); ix, iy = int(np.floor(X)), int(np.floor(Y)); card = np.zeros((ch, cw, 6), np.uint8); T = np.float32([[1, 0, X - ix], [0, 1, Y - iy]]); g = np.dstack([cv2.warpAffine(g[..., j:j + 3], T, (g.shape[1] + 1, g.shape[0] + 1), flags=cv2.INTER_LINEAR) for j in (0, 3)]) if max(X - ix, Y - iy) > .06 else g
            sx, sy = max(0, -ix), max(0, -iy); g = g[sy:sy + ch - max(0, iy), sx:sx + cw - max(0, ix)]; card[max(0, iy):max(0, iy) + g.shape[0], max(0, ix):max(0, ix) + g.shape[1]] = g
            marks[q] = (None if spot is None else ((spot[0] - cx[q]) / src, (floor - tall * src - spot[1]) / src, spot[2] / src, spot[3] / src), lean, ((body[0] - cx[q]) / src, (floor - tall * src - body[1]) / src))
            if clip in SPEC.get("hair", {}).get(who, []): card = afro(card, ppm)
            if q in join and q != join[q][0]: o, u = join[q]; card = Between(card, lay(o)).at(u)  # one pose turning into much the same pose: never a jump
            full[q] = card
        return full[q]
    pics = [None] * len(times); wrap = (note["start"], note["start"] + note["stride"]) if loop else None
    for j in sorted(range(len(times)), key=lambda j: times[j]):
        a = int(times[j] + 1e-6); u = times[j] - a; b = a + 1 if a + 1 < n else a
        if wrap and b >= wrap[1]: b = wrap[0]
        if u < .02 or a == b: g = lay(a)
        else:
            if getattr(cut, "pair", (None,))[0] != (who, clip, a): cut.pair = ((who, clip, a), Between(lay(a), lay(b)))
            g = cut.pair[1].at(u)
        for q in [q for q in full if q < a - 1 and not (wrap and q <= wrap[0] + 1)]: del full[q]
        y, x = np.nonzero(cv2.resize(g[..., 3], None, fx=.25, fy=.25, interpolation=cv2.INTER_AREA) > 3); x0, x1, y0, y1 = max(0, x.min() * 4 - 6), min(cw, x.max() * 4 + 10), max(0, y.min() * 4 - 6), min(ch, y.max() * 4 + 10); pics[j] = (g[y0:y1, x0:x1].copy(), x0, y0)
    if loop:  # a boot that drops out for one picture: show the one before again
        low = [y0 + int(np.nonzero((g[..., 3] > 128).sum(1) >= 4)[0][-1]) for g, _, y0 in pics]; miss = [j for j in range(len(pics)) if low[j] < min(low[j - 1], low[(j + 1) % len(pics)]) - .05 * ppm]; note["again"] = len(miss)
        for j in miss: pics[j] = pics[j - 1]
    gone = SPEC.get("again", {}).get(f"{who}/{clip}", [])  # pictures in which the film lost a boot and nothing either side can draw it: the nearest whole one is shown instead
    for j in gone: pics[j] = pics[min((q for q in range(len(pics)) if q not in gone), key=lambda q: abs(q - j) + .1 * (q > j and tag == "catch"))]  # a ball that is still coming is not in her film yet
    cut.pair = (None,); lifts = up or [0.] * len(times); down = []; swing = []; gl = []
    for (g, x0, y0), h in zip(pics, lifts):
        al = np.zeros((ch, cw), np.uint8); al[y0:y0 + g.shape[0], x0:x0 + g.shape[1]] = g[..., 3]; down.append([[round(float(v), 3) for v in q] for q in soles(al, ppm, 0)] if h < 1e-6 else [])
        if tag in ("kick", "pass", "trap", "tackle"): ys, xs = np.nonzero(al[int((CARD[1] - .95) * ppm):int(CARD[1] * ppm) + 9:2, ::2] > 128); i_ = xs.max() if len(xs) else 0; toe = xs > i_ - .07 * ppm; swing.append([round(float(i_ * 2 / ppm - CARD[0] - .07), 3), round(float(.95 - ys[toe].mean() * 2 / ppm), 3)] if len(xs) else [0, 0])
        if tag in ("dive", "punch"): v = g.astype(np.float32); f_ = np.dstack([np.where(v[..., 3:4] > 60, v[..., :3] * 255 / np.maximum(v[..., 3:4], 1), 0), v[..., 3] / 255]); q = gloves(f_, (v[..., 4] / 255, v[..., 5] / 255, 0), note.get("goes", 1)); gl.append([(q[0] + x0) / ppm - CARD[0], CARD[1] - (q[1] + y0) / ppm] if q is not None else [np.nan] * 2)
    stored = store(f"{who}-{clip}", pics, lifts, ppm)
    hub = HUB.get(clip); mark = printed(times, marks, back, fps, tag); steps = [round((q - at) / fast, 2) for q in (times if loop or tag in ("idle", "ready") else real)]
    rec = dict(id=f"{who}/{clip}", src=f"sprites/{who}-{clip}", take=k, tried=num(found[-1]), cut=CUT, tags=c["tags"] + (["idle"] if hub or tag == "ready" else []), **{"in": hub or c.get("in"), "out": hub or c.get("out") or "S"}, frames=len(pics), at=list(range(len(pics))) if loop else steps, events={} if loop or tag in ("idle", "ready") else {"contact": int(np.argmin(np.abs(np.array(steps))))}, view=view, ppm=SMALL, **stored, note=note, down=down, cropped=int(sum(e > 1.5 for e in edge) > 1)) | (dict(up=[round(h, 3) for h in up], on=on) if up else {}) | (dict(swing=swing) if swing else {}) | (dict(gone=[round(float(v), 3) for v in trek], mid=int(np.argmax(trek))) if tag in TRIPS else {}) | (dict(to=c["to"]) if "to" in c else {}) | (dict(num=mark) if mark else {})
    if gl:
        pts = np.array(gl, float)
        for v in pts.T: ok = ~np.isnan(v); v[:] = np.interp(np.arange(len(v)), np.nonzero(ok)[0], v[ok]) if ok.any() else 0; v[:] = np.median([np.roll(np.pad(v, 3, "edge"), k)[3:-3] for k in range(-3, 4)], 0)
        rec["hand"] = [[round(float(x), 3), round(float(y), 3)] for x, y in pts]
    side.write_text(json.dumps(rec, separators=(",", ":"), default=lambda v: v.item())); return json.loads(side.read_text())


def strike(r):
    """The kicking foot in every picture, and the picture where it meets a ball on the ground: the first in which it has swung through to the front of the standing foot."""
    a = cv2.imread(str(OUT / f"{r['id'].replace('/', '-')}.png"), cv2.IMREAD_UNCHANGED)[..., 3]; p = r["ppm"]; stand = np.median([d[0][0] for d in r["down"] if d] or [0]); stand = max(stand, np.median([d[0][0] for d in r["down"][:24] if d] or [0])) if r["tags"][0] == "pass" else stand; pts = []  # her weight rolls back off that foot as a pass goes: where it stood before she swung
    for x, y, w, h, ox, oy in r["boxes"]: ys, xs = np.nonzero(a[y:y + h, x:x + w] > 128); pts.append(((xs + ox) / p, (oy - ys) / p))
    few = (.045 * p) ** 2; c = r["events"]["contact"]; late = 34 if r["tags"][0] == "pass" else 14; rear = [i for i in range(max(0, c - 16), min(len(pts), c + 9)) if ((pts[i][0] < stand - .17) & (pts[i][1] < .55)).sum() > few]; ahead = lambda i, up=.33: ((pts[i][0] > stand + .19) & (pts[i][1] < up)).sum() > few * .7
    first = next((i for i in range((rear[-1] if rear else max(0, c - 14)) + 1, min(len(pts), c + late)) if ahead(i, .33 if late == 14 else .38)), None)  # a side-foot pass comes through slower, and a little off the ground
    if first is None: back = lambda i: ((pts[i][0] < stand - .17) & (pts[i][1] < .55)).sum() > few; last = next((i for i in range(c, len(pts) - 1) if back(i) and not back(i + 1)), c); first = next((i for i in range(last + 1, min(len(pts), last + 14)) if ahead(i)), None) # a slow back swing: the boot comes through later than planned
    if first is None: first = next((i for i in range((rear[-1] if rear else max(0, c - 14)) + 1, min(len(pts), c + 14)) if ahead(i, .62)), c) # she swings high and never brings the boot down to the turf
    def toe(i): X, Y = pts[i]; ok = (Y < .33) & (X > stand + .1); return float(np.percentile(X[ok], 97)) - stand if ok.sum() > few * .7 else 9.
    for i in range(first + 1, min(first + 5, len(pts) - 2)):  # a ball is met a good foot's length in front of the standing leg, not beside it, in a picture where the boot is there to see
        if toe(first) >= .4 and ahead(first): break
        if ahead(i) and toe(i) < .56: first = i
    out = []
    for i, (X, Y) in enumerate(pts):
        ok = (Y < (.33 if ahead(i) else .62)) & (X > stand + .1) if abs(i - first) < 2 and ahead(i, .62) else (Y < .5) & (X < stand) if i < first else (Y < 1) & (X > stand + .12); X, Y = X[ok], Y[ok]
        if len(X) < few / 2: out.append(out[-1] if out else (0, .1)); continue
        k = X.argmin() if i < first - 1 else X.argmax(); near = np.hypot(X - X[k], Y - Y[k]) < .1; out.append((float(X[near].mean()), float(Y[near].mean())))
    if 1 < first: out[first - 1] = tuple((u + v) / 2 for u, v in zip(out[first - 2], out[first])) # beside the standing leg, where it cannot be told apart
    r["swing"] = [[round(float(x), 3), round(float(max(.06, y)), 3)] for x, y in out]; shift = r["at"][first]; r["at"] = [round(t - shift, 2) for t in r["at"]]; r["events"]["contact"] = int(first); r["stand"] = round(float(stand), 3); return r


def caught(r):
    """A catch is the only film with a ball in it. From the first picture that shows it the game's own ball is put away, so that picture is the moment, and `hand` says where the ball is in it."""
    k, x, y = SPEC["caught"][r["id"].split("/")[0]]; shift = r["at"][k]; r["at"] = [round(t - shift, 2) for t in r["at"]]; r["events"]["contact"] = k; r["hand"] = [[x, y]] * len(r["at"]); return r


GRIP = dict(run=.42, dribble=.5, jog=.6, backpedal=.6, shuffle=.7, walk=.98)  # the longest a boot can stay on one spot, as a share of a step: any longer and her leg would have to stretch
def landing(r):
    """Which boot is on the ground when. In slow motion both boots skim the grass for longer than a leg could stand there at speed, so this looks, for every step, for the stretch where one boot really sweeps back under her, and gives the rest to the flight."""
    tag, down, n = r["tags"][0], r["down"], len(r["on"]); v, L, _ = PACE[tag]; steps = max(1, round(2 * r["note"].get("turns", 1))); per = n / steps; most = max(3, round(per * GRIP[tag]))
    def sweep(s):  # the best path of one boot over the pictures from s on: how far back it goes, and where it is in each
        best = (-1., [])
        for x0, w0 in down[s]:
            path, miss = [[x0, w0]], 0
            for i in range(1, most):
                near = min((q for q in down[(s + i) % n] if -.2 < q[0] - path[-1][0] < .03), key=lambda q: abs(q[0] - path[-1][0] + .05), default=None); miss += near is None; path.append(near or path[-1])
            back = path[0][0] - path[-1][0] - .12 * miss
            if back > best[0]: best = (back, path)
        return best
    S = [sweep(s) for s in range(n)]; plan = max(([s, *((s + round(k * per + e)) % n for k in range(1, steps))] for s in range(n) for e in ((0,) if steps < 2 else range(-int(per * .2), int(per * .2) + 1))), key=lambda q: sum(S[j][0] for j in q) - .015 * abs((q[-1] - q[0]) % n - per * (steps - 1))); new, keep = [0] * n, [[] for _ in range(n)]
    for s in plan:
        for i in range(most): new[(s + i) % n] = 1; keep[(s + i) % n] = [S[s][1][i]] if S[s][1] else []
    up = [0.] * n
    for j in range(n):
        if new[j] or not new[j - 1]: continue
        k = 1
        while not new[(j + k) % n] and k < n: k += 1
        rise = min(.075, 9.81 * (k / n * L * r["note"].get("turns", 1) / v) ** 2 / 8) if tag != "walk" else 0
        for q in range(k): u = (q + .5) / k; up[(j + q) % n] = round(4 * rise * u * (1 - u), 3)
    for j, l in enumerate(r.pop("low")):
        if new[j] and abs(l) > .02: up[j] = round(float(np.clip(l, -.02, .02) - np.clip(l, -.09, .09)), 3)  # and a boot that is down is down
    r["boxes"] = [[*b[:5], round(b[5] + (w - o) * r["ppm"], 1)] for b, o, w in zip(r["boxes"], r["up"], up)]; r["on"], r["up"], r["down"] = new, up, keep; return r


def level(r):
    """Puts the lowest boot of whoever is standing exactly on the turf, so that she and her shadow meet there: the film leaves some a few centimetres above or below it."""
    a = cv2.imread(str(OUT / f"{r['id'].replace('/', '-')}.png"), cv2.IMREAD_UNCHANGED)[..., 3]; p = r["ppm"]; low = []
    for x, y, w, h, ox, oy in r["boxes"]: q = np.nonzero((a[y:y + h, x:x + w] > 128).sum(1) >= 3)[0]; low.append((oy - q[-1] - 1) / p if len(q) else 0.)
    if "up" in r: low = [l - h for l, h in zip(low, r["up"])]
    if r["tags"][0] == "settle": return r  # made from pictures that already stand right
    n = len(low); stands = [j for j in range(n) if r["on"][j]] if "on" in r else range(n) if r["tags"][0] in ("idle", "ready", "sad", "kick", "pass", "shield") else range(min(4, n)); off = float(np.clip(np.median([low[j] for j in stands]), -.09, .09)) if len(stands) else 0.
    r["boxes"] = [[*b[:5], round(b[5] - off * p, 1)] for b in r["boxes"]]; r["reel"] = {**r["reel"], "y": round(r["reel"]["y"] - off * r["reel"]["ppm"], 1)}
    if "on" in r: r["low"] = [l - off for l in low]
    if "num" in r: r["num"] = [[q[0], round(q[1] - off, 3), *q[2:]] for q in r["num"]]
    for k in ("swing", "hand"):
        if k in r: r[k] = [[q[0], round(q[1] - off, 3)] for q in r[k]]
    return r


def heights(r):
    """The lowest and the middle of her in every picture, in metres above the turf."""
    a = cv2.imread(str(OUT / f"{r['id'].replace('/', '-')}.png"), cv2.IMREAD_UNCHANGED)[..., 3]; p = r["ppm"]; low, mid = [], []
    for x, y, w, h, ox, oy in r["boxes"]: s = a[y:y + h, x:x + w] > 128; q = np.nonzero(s.sum(1) >= 3)[0]; low.append((oy - q[-1] - 1) / p if len(q) else 0.); mid.append((oy - np.nonzero(s)[0].mean()) / p if len(q) else 0.)
    return np.array(low), np.array(mid)


def grounded(r):
    """Setting off or coming round she also goes a little nearer the camera or further from it, and the film shows that as higher or lower. In the game she is where she is: her lower boot is on the grass all the way."""
    end = SPEC.get("until", {}).get(r["id"], r["frames"])  # what comes after she has done what she was asked to
    for k in ("at", "boxes", "down", "gone", "num"): r[k] = r[k][:end] if k in r else r.get(k)
    r = {k: v for k, v in r.items() if v is not None}; r["frames"] = end; r["mid"] = min(r["mid"], end - 1); low, _ = heights(r); n = len(low); base = np.array([np.sort(low[max(0, j - 5):j + 6])[:4].mean() for j in range(n)]); ease = np.exp(-.5 * (np.arange(-6, 7) / 3) ** 2); base = np.convolve(np.pad(base, 6, "edge"), ease / ease.sum(), "valid")
    r["up"] = [round(float(-v), 3) for v in base]; r["boxes"] = [[*b[:5], round(b[5] - v * r["ppm"], 1)] for b, v in zip(r["boxes"], base)]; return r


def meets(r, all):
    """Where in a stride she looks most like each picture of setting off, stopping or turning, so that the game can pass from one film to the other with her legs where they were: [how far round the stride, how much is still different] for a run and for a jog. After a turn she goes the other way, so there it is the stride seen in a mirror."""
    def shapes(c, mirror=False):
        a = cv2.imread(str(OUT / f"{c['id'].replace('/', '-')}.png"), cv2.IMREAD_UNCHANGED)[..., 3]; out = []
        for x, y, w, h, ox, oy in c["boxes"]: k = 20 / c["ppm"]; T = np.float32([[k, 0, 24 + ox * k], [0, k, 44 - oy * k]]); m = cv2.warpAffine(cv2.GaussianBlur(a[y:y + h, x:x + w], (0, 0), 2.5), T, (48, 46), flags=cv2.INTER_LINEAR).astype(np.float32) / 255; out.append(m[:, ::-1] if mirror else m)
        return np.array(out)
    who, kind = r["id"].split("/"); mine = shapes(r); r["meet"] = {}
    for tag in ("run", "jog"):
        if not (c := all.get(f"{who}/{tag}_side")): continue
        ways = [shapes(c)] + ([shapes(c, True)] if kind == "turn" else []); r["meet"][tag] = [[round(int(d.argmin()) / len(d), 3), round(float(d.min() / max(1e-6, mine[j].mean())), 2)] for j in range(len(mine)) for d in [np.abs(ways[-1 if j > r["mid"] else 0] - mine[j]).mean((1, 2))]]
    return r


def exposure(r):
    """The film shows dark skin darker than a broadcast camera would, too dark to read a face by. This is the power that brings her face up to where it can be read; 1 for most."""
    a = np.array(Image.open(OUT / f"{r['id'].replace('/', '-')}.png").convert("RGBA")).astype(np.float32); x, y, w, h, *_ = r["boxes"][0]; f = a[y:y + h, x:x + w]; rows = np.nonzero((f[..., 3] > 128).any(1))[0]; f = f[rows[0]:rows[0] + int(.17 * len(rows))]; R, G, B = (f[..., i] for i in range(3))
    skin = (f[..., 3] > 250) & (R > G * 1.08) & (G > B * .95) & (R - B > 14) & (R > 40); y_ = (.299 * R + .587 * G + .114 * B)[skin]; light = float(np.percentile(y_, 85)) if len(y_) > 60 else 255.; return round(float(np.log(84 / 255) / np.log(light / 255)), 3) if light < 80 else 1


FLIGHT, LEAP, SWING = .5, .45, 1.18  # seconds from a keeper's hand on the ball to the turf, how far a header lifts her body at most in metres, how much faster than filmed a kick follows through
def fallen(r):
    """Brings her down when gravity would. The film lets a keeper float: some dives take twice as long as a fall can, and many end with her lying a hand's breadth above the grass, because the camera saw the far side of her. `sink` is how much lower to show each picture."""
    tag = r["tags"][0]; low, mid = heights(r); at = np.array(r["at"], float) / 24
    if tag == "dive":
        rest = float(np.median(mid[(at > at[-1] - 1.5) & (at < at[-1])])) if "dive_back" in r["id"] or "dive_away" in r["id"] else float(mid[(at > .3) & (at < 1.4)].min()); high = float(np.interp(0, at, mid)); lands = next((t for t, m in zip(at, mid) if t > .05 and m < rest + .12 * (high - rest)), .5)
        if lands > FLIGHT: at = np.where(at < 0, at, np.where(at < lands, at * FLIGHT / lands, at - lands + FLIGHT)); lands = FLIGHT
        r["at"] = [round(t * 24, 2) for t in at]; r["lands"] = round(float(lands), 2); k = np.clip(at / lands, 0, 1); k = k * k * (3 - 2 * k)
    else: k = np.clip((at - .05) / .4, 0, 1)
    ease = np.exp(-.5 * (np.arange(-3, 4) / 1.5) ** 2)
    rise = np.maximum(0, mid - np.median(mid[at > .3])) if tag == "header" else 0; want = rise * max(0., 1 - LEAP / max(1e-6, float(np.max(rise)))) if tag == "header" else np.maximum(0, low + .015) * k; down = np.convolve(np.pad(want, 3, "edge"), ease / ease.sum(), "valid"); down = np.minimum(down, np.maximum(0, low + .03)); r["sink"] = [round(float(v), 3) for v in down]
    r["clear"] = round(float(max(0, np.interp(0, at, low - down))), 2) if tag == "header" else None; up = (low - down > .06) & (at < 2); t = np.append(np.diff(at), 0); r["air"] = round(float(t[up].sum()), 2); return {k: v for k, v in r.items() if v is not None}


def hops(r):
    """A celebration's jumps last as long as a jump that high does; the film often hangs. `sway` is where the last stretch with a boot on the ground begins: when the film is over she moves back and forth between there and the end."""
    low, _ = heights(r); at = np.array(r["at"], float) / 24; off = low > .04; n = len(low); j = 0
    while j < n:
        if not off[j]: j += 1; continue
        k = j
        while k + 1 < n and off[k + 1]: k += 1
        a, b = max(0, j - 1), min(n - 1, k + 1); real = max(.1, 1.1 * 2 * np.sqrt(2 * min(LEAP, float(low[j:k + 1].max())) / 9.81)); long = at[b] - at[a]
        if long > real: at[a:b + 1] = at[a] + (at[a:b + 1] - at[a]) * real / long; at[b + 1:] -= long - real
        j = k + 1
    last = n - 1
    while last > 0 and low[last - 1] < .035: last -= 1
    if off.any() and (h := float(low.max())) > LEAP: r["sink"] = [round(float(v), 3) for v in np.maximum(0, low) * (1 - LEAP / h) * off]  # some leaps are higher than anybody can
    r["at"] = [round(float(t) * 24, 2) for t in at]; r["sway"] = int(last); return r


def follow(r):
    """The follow-through of a kick at the speed of a real one; the film takes its time."""
    r["at"] = [round(t if t < 1 else 1 + (t - 1) / SWING, 2) for t in r["at"]]; return r


def crown(r):
    """The middle of her forehead in every picture of a header."""
    a = cv2.imread(str(OUT / f"{r['id'].replace('/', '-')}.png"), cv2.IMREAD_UNCHANGED)[..., 3]; p = r["ppm"]; out = []
    for x, y, w, h, ox, oy in r["boxes"]: ys, xs = np.nonzero(a[y:y + h, x:x + w] > 128); X, Y = (xs + ox) / p, (oy - ys) / p; mid = X[(Y < np.quantile(Y, .9))].mean(); near = np.abs(X - mid) < .35; top = np.quantile(Y[near], .999); k = near & (Y > top - .2) & (Y < top - .04); out.append([round(float(X[k].mean()), 3), round(float(top - .11), 3)])
    r["head"] = out; return r


def printed(times, marks, back, fps, tag):
    """Where the number on her back sits in every picture: middle, height and slant, in metres. Followed through the film and steadied, because hair and arms cover it at times."""
    if not back: return None
    q = np.array(sorted(marks)); seen = np.array([marks[i][0] is not None for i in q]); base = np.array([marks[i][2] for i in q], float); lean = np.array([marks[i][1] for i in q], float)
    if seen.sum() >= 4: spot = np.array([marks[i][0] for i in q[seen]], float); tall = float(np.median(spot[:, 3])); rel = np.median(spot[:, :2] - base[seen], 0); mid = np.array([marks[i][0][:2] if s and .6 * tall < marks[i][0][3] < 1.5 * tall and np.abs(np.array(marks[i][0][:2]) - b - rel).max() < .09 else b + rel for i, s, b in zip(q, seen, base)], float)
    else: tall, mid = .24, base + [0, -.2]
    ease = lambda v, s: np.convolve(np.pad(v, 9, "edge"), (w := np.exp(-.5 * (np.arange(-9, 10) / s) ** 2)) / w.sum(), "valid"); tall = float(np.clip(tall, .19, .3)); X, Y, Z = ease(mid[:, 0], 1.5 * fps / 24), ease(mid[:, 1], 1.5 * fps / 24), ease(lean, 2 * fps / 24)
    return [[round(float(np.interp(t, q, v)), 3) for v in (X, Y)] + [round(tall, 3), round(float(np.interp(t, q, Z)), 3)] for t in times]


def reel(path, pics, X0, Y0, w, h):
    """The full-size film as a video, for when she is seen close up: her colours on top, how solid she is under them, and shirt and trim at half size below that. The colours run on past her outline, so the edge stays clean."""
    p = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{w}x{h * 2 + h // 2}", "-r", "60", "-i", "-", "-vf", "scale=out_color_matrix=bt709:out_range=tv", "-pix_fmt", "yuv420p", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv", "-c:v", "libvpx-vp9", "-crf", str(CRF), "-b:v", "0", "-g", "999", "-cpu-used", "3", "-deadline", "good", "-row-mt", "0", "-threads", "1", "-auto-alt-ref", "1", "-lag-in-frames", "16", str(path)], stdin=subprocess.PIPE)
    for g, x0, y0 in pics:
        full = np.zeros((h, w, 6), np.uint8); full[y0 - Y0:y0 - Y0 + g.shape[0], x0 - X0:x0 - X0 + g.shape[1]] = g; a = full[..., 3]; level = [(full[..., :3].astype(np.float32), a.astype(np.float32))]
        for _ in range(6): c_, a_ = level[-1]; level.append((cv2.resize(c_, ((c_.shape[1] + 1) // 2, (c_.shape[0] + 1) // 2), interpolation=cv2.INTER_AREA), cv2.resize(a_, ((c_.shape[1] + 1) // 2, (c_.shape[0] + 1) // 2), interpolation=cv2.INTER_AREA)))
        fill = np.full((*level[-1][1].shape, 3), 110, np.float32)
        for c_, a_ in level[::-1]: k = np.clip((a_ / 255) ** 5, 0, 1)[..., None]; fill = cv2.resize(fill, (c_.shape[1], c_.shape[0]), interpolation=cv2.INTER_LINEAR); fill = fill * (1 - k) + np.clip(c_ * 255 / np.maximum(a_[..., None], 1), 0, 255) * k
        half = lambda v: cv2.resize(cv2.dilate(np.where(a > 8, np.minimum(255, v.astype(np.uint16) * 255 // np.maximum(a, 1)), 0).astype(np.uint8), np.ones((3, 3), np.uint8)), (w // 2, h // 2), interpolation=cv2.INTER_AREA)
        grey = lambda v: cv2.cvtColor(v, cv2.COLOR_GRAY2BGR); p.stdin.write(np.vstack([fill.clip(0, 255).astype(np.uint8), grey(a), grey(np.hstack([half(full[..., 4]), half(full[..., 5])]))]).tobytes())
    p.stdin.close(); assert p.wait() == 0, path


CUT, SMALL, CRF, SHIP = 6, 120, int(os.environ.get("CRF", 36)), 39  # the version of this file's cut, the pixels per metre of the small pictures, the quality of the full-size master and of the copy in the game


FINE = 62  # how closely a small picture keeps to the cut film, of 100: at this it is nowhere further from it than the shared sheets were that came before (55), and no bigger
def small(c):
    """The small pictures of one clip as they go into the game: its film, with its cloth map beside or under it, in one picture that can be fetched and opened on its own."""
    name = c["id"].replace("/", "-"); to = OUT / "ship" / f"{name}.webp"; mark = OUT / "ship" / f"{name}.stamp"; q = SPEC.get("finer", {}).get(c["id"], FINE); src = OUT / f"{name}.png"; stamp = json.dumps([q, GAP, c["take"], src.stat().st_mtime_ns])
    if to.exists() and mark.exists() and mark.read_text() == stamp: return to
    f = np.array(Image.open(src)); m = np.array(Image.open(OUT / f"{name}-m.png")); (x, y), (h, w) = c["mask"], m.shape[:2]; pic = np.zeros((max(f.shape[0], y + h), max(f.shape[1], x + w), 4), np.uint8); pic[:f.shape[0], :f.shape[1]] = f; pic[y:y + h, x:x + w, :3] = m; pic[y:y + h, x:x + w, 3] = 255
    part = to.with_suffix(".part"); Image.fromarray(pic).save(part, "webp", quality=q, alpha_quality=q, method=6); part.replace(to); mark.write_text(stamp); return to


def ship(job):
    """The copy of a full-size film that goes into the game. The master is kept in the workspace: this one is a quarter smaller and looks the same, so that all of it fits a 256 MB host."""
    path, n = job; to = OUT / "ship" / (path.name if n is None else f"{path.stem}.{n}.webm"); part = to.with_suffix(".part.webm")
    if not to.exists() or to.stat().st_mtime < path.stat().st_mtime: subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(path), "-c:v", "libvpx-vp9", "-crf", str(SHIP), "-b:v", "0", "-g", "999", "-cpu-used", "1", "-deadline", "good", "-threads", "1", "-auto-alt-ref", "1", "-lag-in-frames", "25", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv", *(["-frames:v", str(n)] if n else []), str(part)], check=True); part.replace(to)  # never half a film, if it is interrupted
    return to


KITS = kits()
def main(args):
    force = "--again" in args; args = [a for a in args if a != "--again"]; OUT.mkdir(parents=True, exist_ok=True); NOTES.mkdir(exist_ok=True); todo = []
    for a, k in KITS.items():
        for c in (*SPEC["cast"]["GK" if k["gk"] else "outfield"], *SPEC["cast"]["next"]["GK" if k["gk"] else "outfield"]):
            if not args or a in args or f"{a}/{c}" in args: todo.append((a, c, force))
    with ProcessPoolExecutor(2, mp_context=get_context("spawn"), max_tasks_per_child=2) as p:  # if a worker is killed this stops with an error; start it again and it carries on
        for done in as_completed([p.submit(cut, job) for job in todo]):
            if r := done.result(): print(f"{r['id']:22}{r['frames']:3} pictures {r['page'][0]}x{r['page'][1]}  {json.dumps(r['note']) if r['note'] else r['events']}", flush=True)
    with Pool(2) as p: print("steps between clips:", len([x for x in p.imap_unordered(link, [(a, n) for a in KITS for n in LINKS]) if x]))
    pack()


GAP = 8  # pixels between a page of film and the cloth map beside it: her picture is made a little larger or smaller when it is printed, and must not catch the edge of what is next to it
def pack():
    """Puts everything that is cut into the game: sheets of small pictures, full-size films, and the clip graph."""
    clips = [c for c in (json.loads(f.read_text()) for f in sorted(NOTES.glob("*.json"))) if c.get("cut") == CUT]; have = {c["id"] for c in clips}; clips = [c for c in clips if (OUT / f"{c['id'].replace('/', '-')}.png").exists() and c["id"].split("/")[1] not in SPEC["shelved"] and c["id"] not in SPEC["dropped"]]
    part = [a for a, k in KITS.items() if any(f"{a}/{c}" not in have for c in SPEC["cast"]["GK" if k["gk"] else "outfield"])]
    if part: print("left out until all their clips are cut:", *part)
    clips = [c for c in clips if c["id"].split("/")[0] not in part]
    clips = [level(c) for c in clips]
    clips = [follow(strike(c)) if c["tags"][0] in ("kick", "pass") else caught(c) if c["tags"][0] == "catch" else fallen(crown(c)) if c["tags"][0] == "header" else landing(c) if "on" in c else fallen(c) if c["tags"][0] in ("dive", "fall", "slide") else hops(c) if c["tags"][0] == "joy" else grounded(c) if "gone" in c else c for c in clips]
    every = {c["id"]: c for c in clips}; clips = [meets(c, every) if c["tags"][0] in ("start", "stop", "turn") else c for c in clips]
    lifts = {c["id"].split("/")[0]: exposure(c) for c in clips if c["id"].endswith("/idle")}; [c.update(lift=v) for c in clips if (v := lifts.get(c["id"].split("/")[0], 1)) != 1]
    # A stride that will not join up is worse than none: the game runs her from that side instead.
    limp = [c["id"] for c in clips if ("_back" in c["id"] and "jog" in c["tags"] or c["id"].split("/")[1] in SPEC["cast"]["next"]["outfield"]) and c["note"].get("loop", 0) > 2.4]; clips = [c for c in clips if c["id"] not in limp]
    if limp: print("left out, no clean stride:", *limp)
    for i in limp: [(OUT / f"{i.replace('/', '-')}{x}.png").unlink(missing_ok=True) for x in ("", "-m")]
    # A hub counts once somebody has an idle on it: until then the clips that need it stay out, so a part-filmed library still plays.
    hubs = [h for h in ("S", "B", "K", "KB", "SR", "SF", "SA", "KF", "KA", *dict.fromkeys(HUB.values())) if any(c["in"] == c["out"] == h and "idle" in c["tags"] for c in clips)]
    out = [c["id"] for c in clips if c["in"] not in hubs or c["out"] not in hubs]; clips = [c for c in clips if c["id"] not in out]
    if out: print("left out, no idle on their hub yet:", *out)
    # The small pictures of a player are stored a file per kind of movement, so that all of it is a few hundred files, but every clip in one is a picture of its own (`part`: where it starts, how long it is): a match fetches and opens only the clips it shows.
    PUB.mkdir(parents=True, exist_ok=True); (OUT / "ship").mkdir(exist_ok=True); groups = {}; size = 0
    for c in clips: who, clip = c["id"].split("/"); name = f"{who}-{next(k for k, v in PACKS.items() if clip in v)}.webp"; w, h = c["page"]; c["src"] = f"sprites/{name}"; c["film"] = [0, 0]; c["mask"] = [0, h + GAP] if w > 1024 else [w + GAP, 0]; groups.setdefault(name, []).append(c)
    with Pool(2) as p: pictures = dict(zip([c["id"] for c in clips], p.map(small, clips, chunksize=4)))
    for name, g in groups.items():
        body = b""
        for c in g: b = pictures[c["id"]].read_bytes(); c["part"] = [len(body), len(b)]; body += b
        size += len(body); to = PUB / name
        if not to.exists() or to.read_bytes() != body: to.write_bytes(body)
    [f.unlink() for f in PUB.iterdir() if f.is_file() and f.name not in groups]; (PUB / "reels").mkdir(exist_ok=True); films = {}
    # The full-size films, only fetched for someone about to be seen up close, one after another in a file: some places that host the game allow only 512 files.
    for c in clips: who, clip = c["id"].split("/"); films.setdefault(f"{who}-{next(k for k, v in REELS.items() if next(k for k, v in PACKS.items() if clip in v) in v)}.webm", []).append(c)
    cuts = SPEC.get("until", {})
    with Pool(2) as p: shipped = dict(zip([c["id"] for c in clips], p.map(ship, [(OUT / f"{c['id'].replace('/', '-')}.webm", cuts.get(c["id"])) for c in clips], chunksize=1)))
    for name, g in films.items():
        to, body = PUB / "reels" / name, b""
        for c in g: film = shipped[c["id"]].read_bytes(); c["reel"] = {**c["reel"], "src": f"sprites/reels/{name}", "at": [len(body), len(film)]}; body += film
        if not to.exists() or to.read_bytes() != body: to.write_bytes(body)
    [f.unlink() for f in (PUB / "reels").iterdir() if f.name not in films]
    (PUB / "films.json").write_text("{}\n")  # where the films are, for a host that keeps them somewhere else
    (PUB / "manifest.json").write_text(json.dumps(dict(version=1, fps=FPS, width=1024, height=1024, packing="none", start="S", hubs={h: {} for h in hubs}, clips=[{k: v for k, v in c.items() if k not in ("take", "tried", "sheet", "cut", "cropped", "floor")} for c in clips]), separators=(",", ":"))); print(len(clips), "clips in the graph,", len(groups), "files of small pictures,", size // 1000000, "MB")


def look(out, who):
    rows = []
    for f in sorted(NOTES.glob(f"{who}-*.json")):
        if not (OUT / f"{f.stem}.png").exists(): continue
        r = json.loads(f.read_text()); strip = []
        pic = np.array(Image.open(OUT / f"{f.stem}.png").convert("RGBA")).astype(np.float32); mk = cv2.resize(np.array(Image.open(OUT / f"{f.stem}-m.png").convert("RGB")), pic.shape[1::-1], interpolation=cv2.INTER_LINEAR).astype(np.float32)
        for kit in "ha":
            im = np.dstack([dressed(pic[..., :3], mk, KITS[who][kit], KITS[who]["gk"]), pic[..., 3]])
            for x, y, w, h, ox, oy in r["boxes"][:: max(1, len(r["boxes"]) // 12)]:
                t = im[y:y + h, x:x + w]; g = np.full((int(r["ppm"] * 2.2), int(r["ppm"] * 1.5), 3), (74, 108, 62), float); X = int(r["ppm"] * .75 + ox); Y = int(r["ppm"] * 2.05 - oy); x0, y0 = max(0, X), max(0, Y); t = t[y0 - Y:, x0 - X:][:g.shape[0] - y0, :g.shape[1] - x0]; al = t[..., 3:] / 255; g[y0:y0 + t.shape[0], x0:x0 + t.shape[1]] = g[y0:y0 + t.shape[0], x0:x0 + t.shape[1]] * (1 - al) + t[..., :3] * al; strip.append(cv2.resize(g, (102, 150), interpolation=cv2.INTER_AREA))
        rows.append(np.hstack(strip[:26] + [np.zeros((150, 102, 3))] * max(0, 26 - len(strip))))
    Image.fromarray(np.vstack(rows).astype(np.uint8)).save(out, quality=88)


if __name__ == "__main__": look(*sys.argv[2:]) if sys.argv[1:2] == ["look"] else pack() if sys.argv[1:2] == ["pack"] else main(sys.argv[1:])
