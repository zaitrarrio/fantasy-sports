"""How well are the pictures drawn between two film frames? Leaves out every other film frame, draws it from the two beside it, and compares with the real one.
  drawn.py [clip…]     needs the raw film in $SPRITES. Twice the gap the match ever asks for, so the match does better than this."""
import json, os, sys
from pathlib import Path
import cv2, numpy as np
HERE = Path(__file__).resolve().parent; sys.path.insert(0, str(HERE.parent / "sprites")); names, sys.argv = sys.argv[1:], sys.argv[:1]
import cut
from between import Between


def cards(name):
    """The film of one clip, cut out: her colours, her outline, shirt and trim, all on one card that does not move with her."""
    n = json.loads((cut.NOTES / f"{name}.json").read_text()); who, clip = n["id"].split("/"); c = cut.CLIPS[clip]; raw = cut.frames(cut.WORK / "takes" / f"{who}-{clip}-{n['take']}.mp4"); H, W = raw[0].shape[:2]; src = H / cut.SPEC["sizes"][c["frame"]]["span"]; at = n["note"].get("start", len(raw) // 3); pick = range(at, min(len(raw) - 2, at + 13))
    q4 = {q: cut.key(cv2.resize(raw[q], (W // 4, H // 4), interpolation=cv2.INTER_AREA)) for q in pick}; m = {q: cut.cloth(f) for q, f in q4.items()}; ref = np.percentile(np.concatenate([np.maximum(f[..., 2], f[..., 0])[m[q][0] > .8] for q, f in q4.items()]), 70); tone = cut.skin(list(q4.values())[::4], list(m.values())[::4]); out = []
    for q in pick:
        g, x0, y0, *_ = cut.layers(raw[q], q4[q], q, ref, tone, c["tags"][0], cut.KITS[who]["gk"], src, abs(cut.SPEC["views"][c["view"]]) > 125); card = np.zeros((H + 400, W + 400, 6), np.uint8); y, x = int(y0) + 200, int(x0) + 200; card[y:y + g.shape[0], x:x + g.shape[1]] = g; out.append(card)
    return out


def error(name, draw=Between):
    """The share of her that is plainly wrong, in percent: off by more than 40 of 255 in colour, outline or kit."""
    F = cards(name); e = []
    for j in range(1, len(F) - 1, 2): d = draw(F[j - 1], F[j + 1]).at(.5); off = cv2.blur(np.abs(d.astype(np.float32) - F[j]).max(2), (5, 5)); e.append(100 * (off > 40).sum() / (F[j][..., 3] > 128).sum())
    return float(np.mean(e))


if __name__ == "__main__":
    names = names or [f"{w}-{c}" for w, c in zip(("halden", "okafor", "brenner", "talvi", "mensah", "solis", "falk", "kovac", "fenn", "strom", "renner", "linden"), ("run_side", "kick", "run_side", "run_back", "run_front", "jog_side", "joy", "header", "slide", "kick_back", "fall", "jog_back"))]; E = {n: error(n) for n in names}
    for n, e in E.items(): print(f"{n:22}{e:6.2f} %")
    print(f"{'all':22}{np.mean(list(E.values())):6.2f} %")
