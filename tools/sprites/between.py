"""Draws her at any instant between two film frames. The film runs at 24 pictures a second and the match at 60, so most of what you see is drawn here.

A small network trained to do just this (RIFE 4.6, MIT licence, run on the processor) says where every point comes from in both frames and which of the two to trust. Her colours, her outline and the
masks of shirt and trim are then moved by that one answer, so they cannot come apart. It is fetched once into $SPRITES/rife.
"""
import os, subprocess
from pathlib import Path
import cv2, numpy as np
FROM, REV = "https://github.com/nihui/rife-ncnn-vulkan", "a7532fc3f9f8f008cd6eecd6f2ffe2a9698e0cf7"
SIZES = 512, 320  # she is looked at this many pixels tall, or less. The smaller one is for arms and legs too quick to follow at the larger
NET, KEEP = None, []


def network():
    global NET
    if NET: return NET
    import ncnn
    at = Path(os.environ.get("SPRITES", ".")) / "rife"
    if not (at / "models").exists(): subprocess.run(["git", "init", "-q", str(at)], check=True); [subprocess.run(["git", "-C", str(at), *a], check=True) for a in (["fetch", "-q", "--depth", "1", FROM, REV], ["checkout", "-q", "FETCH_HEAD"])]

    class Warp(ncnn.Layer):  # named in the file, never run: `flow` moves the pictures itself
        def __init__(s): super().__init__(); s.one_blob_only = False
        def forward(s, got, give, opt): return -1

    def make(): KEEP.append(Warp()); return KEEP[-1]
    net = ncnn.Net(); net.opt.num_threads = 1; net.opt.use_vulkan_compute = False; net.register_custom_layer("rife.Warp", make, lambda l: None); name = str(at / "models/rife-v4.6/flownet")
    assert net.load_param(name + ".param") == 0 and net.load_model(name + ".bin") == 0, name; NET = net; return net


def flow(a, b, u):
    """Two pictures (channels first, 0 to 1) and an instant between them: how far to look in each for what is there then, and how much to trust the first."""
    import ncnn
    run = network().create_extractor(); kept = []
    def put(name, v): v = np.ascontiguousarray(v, np.float32); kept.append(v); kept.append(ncnn.Mat(v).clone()); run.input(name, kept[-1])  # `v` has to outlive the copy: ncnn only borrows it
    def get(name): ok, m = run.extract(name); assert ok == 0, name; kept.append(m); return np.array(m, copy=True)
    put("in0", a); put("in1", b); put("in2", np.full((1, *a.shape[1:]), u, np.float32))
    for im, where, into in ((b, "90", "91"), (a, "92", "93"), (b, "175", "176"), (a, "177", "178"), (b, "255", "256"), (a, "257", "258")): f = get(where); put(into, np.stack([moved(c, f[0], f[1], cv2.INTER_LINEAR) for c in im]))
    return get("327"), get("332")[0]


def moved(im, fx, fy, how=cv2.INTER_CUBIC):
    h, w = fx.shape; X, Y = np.meshgrid(np.arange(w, dtype=np.float32), np.arange(h, dtype=np.float32)); return cv2.remap(im, X + fx, Y + fy, how, borderMode=cv2.BORDER_REPLICATE)


class Between:
    """`a` and `b` are two pictures of her on the same card: her colours, how solid she is, and the masks of shirt and trim, all six already multiplied by the fourth."""
    def __init__(s, a, b):
        s.full = a, b; some = np.maximum(a[::4, ::4, 3], b[::4, ::4, 3]) > 0; y, x = np.nonzero(some); s.part = (slice(max(0, y.min() * 4 - 24), y.max() * 4 + 28), slice(max(0, x.min() * 4 - 24), x.max() * 4 + 28)); s.a, s.b = (np.ascontiguousarray(g[s.part]).astype(np.float32) for g in (a, b))
        s.seen = {}
    def small(s, size):
        if size not in s.seen: h, w = s.a.shape[:2]; k = min(1, size / h); to = int(np.ceil(w * k / 32)) * 32, int(np.ceil(h * k / 32)) * 32; s.seen[size] = [s.look(g, to) for g in (s.a, s.b)]
        return s.seen[size]
    def look(s, g, to):
        """What the network sees: the kit in a colour of its own, on a green nobody wears."""
        main, trim = g[..., 4:5] / 255, g[..., 5:6] / 255; solid = g[..., 3:4] / 255; im = g[..., :3] * (1 - .55 * np.clip((main + trim) / np.maximum(solid, .01), 0, 1)) + main * np.float32([120, 10, 130]) + trim * np.float32([130, 60, 10]) + (1 - solid) * np.float32([70, 165, 25])
        return cv2.resize(im.clip(0, 255), to, interpolation=cv2.INTER_AREA)[..., ::-1].transpose(2, 0, 1).astype(np.float32) / 255
    def at(s, u):
        u = float(u)
        if u < .02: return s.full[0]
        if u > .98: return s.full[1]
        A, B, m, both = s.drawn(u, SIZES[0])
        if (both > 60).sum() > .008 * (s.a[..., 3] > 128).sum(): A, B, m, both = min((A, B, m, both), s.drawn(u, SIZES[1]), key=lambda q: float(np.abs(q[0] - q[1]).max(2).mean()))
        # Where the two frames still disagree, as when an arm has gone behind her, half of each would leave her see-through: show the one the network trusts more.
        k = np.clip((both - 25) / 50, 0, 1); one = np.clip((cv2.GaussianBlur(m, (0, 0), 5)[..., None] - .5) * 8 + .5, 0, 1); m = m * (1 - k) + one * k; out = A * m + B * (1 - m); out[..., [0, 1, 2, 4, 5]] = np.minimum(out[..., [0, 1, 2, 4, 5]], out[..., 3:4])
        card = np.zeros(s.full[0].shape, np.uint8); card[s.part] = (out + .5).clip(0, 255).astype(np.uint8); return card
    def drawn(s, u, size):
        """Her as either frame has her at that instant, how much to trust the first, and where the two disagree on whether she is there at all."""
        a, b = s.small(size); f, m = flow(a, b, u); (h, w), (H, W) = a.shape[1:], s.a.shape[:2]; up = lambda v: cv2.resize(v, (W, H), interpolation=cv2.INTER_LINEAR); f = [up(f[j]) * (W / w, H / h)[j % 2] for j in range(4)]
        pick = lambda g, x, y: np.dstack([moved(g[..., j:j + 3], x, y) for j in (0, 3)]); A, B = pick(s.a, f[0], f[1]), pick(s.b, f[2], f[3]); return A, B, up(m)[..., None], cv2.GaussianBlur(np.abs(A - B)[..., 3], (0, 0), 3)[..., None]
