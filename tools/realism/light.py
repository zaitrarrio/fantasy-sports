"""Does the film sit in the same light as the pitch? Renders a few moments with and without the players and compares: a white shirt with the white lines, her shadow with the shadow of the ball (a real 3D object under the same sun), and which way both fall.
Needs `npx vite --port 5199` running in web/. Writes tools/realism/out/light.json for bench.ts."""
import json, sys
from pathlib import Path
import cv2
import numpy as np
from pictures import Camera, decode

HERE = Path(__file__).resolve().parent
JS = """async ([w, h]) => {
  const { t } = window.dbg, G = t.R.getContext(), W = w, H = h, out = {}; t.R.setPixelRatio(1); t.R.setSize(W, H, false);
  const grab = () => { t.R.render(t.scene, t.cam); return t.R.domElement.toDataURL('image/png'); }, hide = (v) => t.actors.forEach((a) => { a.card.visible = v && a.__c; a.shades.forEach((s) => (s.visible = v && a.__c)); });
  t.actors.forEach((a) => (a.__c = a.card.visible && a.root.visible)); const ring = t.ring.visible, ball = t.ball.visible, at = t.ball.position.clone(); t.ring.visible = false; t.ball.visible = false; hide(false); out.empty = grab();
  const P = (x, y, z) => { const p = t.ball.position.clone().set(x, y, z).project(t.cam); return [(p.x + 1) / 2 * W, (1 - p.y) / 2 * H, p.z]; };
  out.lines = []; const seen = (q) => q[2] < 1 && q[0] > 6 && q[0] < W - 6 && q[1] > 6 && q[1] < H - 6; for (let i = -340; i <= 340; i += 5) for (const x of [0, 36, -36, 52.5, -52.5]) { const q = P(x, 0, i / 10); if (seen(q)) out.lines.push(q); }
  out.who = []; t.actors.forEach((a, i) => { if (!a.__c || i < 11 || a.gk) return; const o = a.root.position, q = P(o.x, .9, o.z); if (!seen(q)) return; a.card.visible = true; const card = grab(); a.card.visible = false; a.shades.forEach((s) => (s.visible = true)); const shade = grab(); a.shades.forEach((s) => (s.visible = false)); out.who.push({ i, id: a.id, card, shade, foot: P(o.x, 0, o.z), tip: P(o.x + 30 / 48, 0, o.z + 40 / 48), name: a.now.c.id }); });
  out.balls = []; for (const w_ of out.who.slice(0, 1)) { const o = t.actors[w_.i].root.position; t.ball.visible = true; t.ball.position.set(o.x + 1, 1.0, o.z); t.ball.scale.setScalar(3); out.balls.push({ img: grab(), foot: P(o.x + 1, 0, o.z), tip: P(o.x + 1 + 30 / 48, 0, o.z + 40 / 48) }); }
  t.ball.scale.setScalar(1); t.ball.position.copy(at); t.ball.visible = ball; t.ring.visible = ring; hide(true); return out; }"""
lum = lambda c: c[..., 0] * .114 + c[..., 1] * .587 + c[..., 2] * .299
lin = lambda v: (np.asarray(v, float) / 255) ** 2.2


def study(r):
    base = decode(r["empty"]).astype(np.float32); L = lum(base); paint = []
    for x, y, _ in r["lines"]:
        p = base[int(y) - 2:int(y) + 3, int(x) - 2:int(x) + 3].reshape(-1, 3); k = lum(p).argmax()
        if lum(p)[k] > 1.35 * np.median(L[int(y) - 14:int(y) + 15, int(x) - 14:int(x) + 15]): paint.append(p[k])
    res = []
    for w in r["who"]:
        card, shade = decode(w["card"]).astype(np.float32), decode(w["shade"]).astype(np.float32); m = np.abs(card - base).max(2) > 14; d = np.where(L > 24, lum(shade) / np.maximum(L, 1), 1)
        if m.sum() < 500: continue
        px = card[m]; sat = (px.max(1) - px.min(1)) / np.maximum(px.max(1), 1); cloth = px[(sat < .16) & (lum(px) > 60)]; dark = d < .93; ys, xs = np.nonzero(dark); far = np.array(w["tip"][:2]) - w["foot"][:2]; row = dict(id=w["name"])
        if len(cloth) > 200: hi = cloth[lum(cloth) > np.percentile(lum(cloth), 75)]; row["white"] = hi.mean(0).tolist()
        # Her shadow has to be in the picture to be measured.
        q = np.stack([xs - w["foot"][0], ys - w["foot"][1]], 1); tip = q[np.linalg.norm(q, axis=1) > .4 * np.linalg.norm(far)]
        if dark.sum() > 60 and len(tip) > 20: row["shade"] = float(np.percentile(d[dark], 12)); mid = tip.mean(0); row["way"] = float(mid @ far / (np.linalg.norm(mid) * np.linalg.norm(far) + 1e-6)); row["near"] = float(np.linalg.norm(q, axis=1).min() / np.linalg.norm(far))
        res.append(row)
    ball = None
    for b in r["balls"]:
        d = lum(decode(b["img"]).astype(np.float32)) / np.maximum(L, 1); x, y = b["tip"][:2]; q = d[max(0, int(y) - 6):int(y) + 7, max(0, int(x) - 8):int(x) + 9]; ball = float(np.percentile(q, 5)) if q.size else None
    return dict(paint=np.median(paint, 0).tolist() if len(paint) > 4 else None, who=res, ball=ball, grass=float(np.median(L[len(L) // 2:])))


if __name__ == "__main__":
    out = []; shots = [("lightA", 1, 0, 3, 1.5, "wide"), ("lightA", 1, 1, 4, 2.0, "wide"), ("lightB", 2, 0, 5, 2.4, "wide"), ("lightC", 3, 0, 2, 2.0, "wide"), ("lightA", 1, 0, 3, 3.6, "goal"), ("lightD", 4, 1, 6, 2.2, "wide")]
    with Camera() as cam:
        for seed, week, index, moment, t, c in shots[: int(sys.argv[1]) if len(sys.argv) > 1 else None]:
            cam.shoot("desktop", seed=seed, week=week, index=index, moment=moment, times=[t], cam=c); r = cam.pages["desktop"].evaluate(JS, [1440, 900]); s = study(r); s["shot"] = f"{seed} {moment} {c}"; out.append(s); print(json.dumps(s)[:900], flush=True)
    who = [w | dict(paint=s["paint"], ball=s["ball"], shot=s["shot"]) for s in out for w in s["who"] if "white" in w and "shade" in w and s["paint"] and s["ball"]]; tone = lambda c: np.array(c) / np.mean(c)
    for w in who: w["bright"] = float(lum(np.array(w["white"])) / lum(np.array(w["paint"]))); w["cast"] = float(np.abs(tone(w["white"]) - tone(w["paint"])).max()); w["ok"] = bool(.85 < w["bright"] < 1.2 and w["cast"] < .06 and abs(w["shade"] - w["ball"]) < .2 and w["way"] > .9)
    share = round(100 * sum(w["ok"] for w in who) / max(1, len(who)), 1); (HERE / "out/light.json").write_text(json.dumps(dict(light=dict(value=share, share=share, n=len(who), worst=[], **{"pass": share >= 95})))); [print(w["id"], w["shot"], *(f"{k} {w[k]:.2f}" for k in ("bright", "cast", "shade", "ball", "way", "near")), w["ok"]) for w in who]; print("light", share, "% of", len(who))
