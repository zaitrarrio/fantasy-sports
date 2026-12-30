"""Turn Motion Lab fits (motion.npz, 22 joints) into clips for the game's 41-joint skeleton.
  retarget.py look [takes...]   which way the hips face and how high the lowest point is, every sixth frame: for choosing cuts
  retarget.py cut [names...]    make clips/*.json from cuts.json"""
import json, os, sys, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, '../characters')); LAB = os.environ.get('MOTION_LAB', os.path.join(HERE, 'motion-lab'))
from rig import load as loadrig
from scipy.spatial.transform import Rotation as Q
R = np.array([[0, 0, -1.], [0, 1, 0], [1, 0, 0]])  # model space -> facing +z
PAIR = dict(Hip='Hips', Pelvis='Hips', Waist='Spine', Spine01='Spine1', Spine02='Spine2', NeckTwist01='Neck', NeckTwist02='Neck', Head='Head')
for s, S in (('L_', 'Left'), ('R_', 'Right')):
    PAIR.update({s + a: S + b for a, b in dict(Clavicle='Shoulder', Upperarm='Arm', Forearm='ForeArm', Hand='Hand', Thigh='UpLeg', Calf='Leg', Foot='Foot', ToeBase='ToeBase').items()})
LIMB = dict(Upperarm='Forearm', Forearm='Hand', Thigh='Calf', Calf='Foot')
def align(a, b):
    a, b = a / np.linalg.norm(a), b / np.linalg.norm(b); c = np.cross(a, b); d = a @ b
    if d > .99999: return np.eye(3)
    K = np.array([[0, -c[2], c[1]], [c[2], 0, -c[0]], [-c[1], c[0], 0]]); return np.eye(3) + K + K @ K / (1 + d)
class Target:
    def __init__(s, body='linden', src='ash3', fitrig=LAB + '/fit/rig/'):
        r = loadrig(body); s.names, s.parent = r['names'], r['parent']; W = R @ r['world'][:, :3, :3]; J = r['world'][:, :3, 3] @ R.T; ix = {n: i for i, n in enumerate(s.names)}
        s.rest = [Q.from_quat(l.get('rotation', [0, 0, 0, 1])).as_matrix() for l in r['local']]
        z = np.load(fitrig + src + '/rig.npz', allow_pickle=False); s.src = {str(n): i for i, n in enumerate(z['names'])}; s.up = z['parents']; K = z['joints'].astype(float); s.off = {}
        for n, m in PAIR.items():
            A = np.eye(3); side, part = n[:2], n[2:]
            if side in ('L_', 'R_'):
                p = 'Forearm' if part == 'Hand' else part
                if p in LIMB: A = align(J[ix[side + LIMB[p]]] - J[ix[side + p]], K[s.src[PAIR[side + LIMB[p]]]] - K[s.src[PAIR[side + p]]])
                elif p in ('Foot', 'ToeBase'):
                    a, b = J[ix[side + 'ToeBase']] - J[ix[side + 'Foot']], K[s.src[PAIR[side + 'ToeBase']]] - K[s.src[PAIR[side + 'Foot']]]; a[1] = b[1] = 0; A = align(a, b)
            s.off[n] = A @ W[ix[n]]
    def __call__(s, rot):
        """rot[T, 22, 3, 3]: each source bone's turn from rest, relative to its parent."""
        rot = rot.copy()
        for i, p in enumerate(s.up):
            if p >= 0: rot[:, i] = rot[:, p] @ rot[:, i]
        out = np.zeros((len(rot), len(s.names), 4)); G = []
        for i, n in enumerate(s.names):
            P = np.broadcast_to(R, (len(rot), 3, 3)) if s.parent[i] < 0 else G[s.parent[i]]
            W = rot[:, s.src[PAIR[n]]] @ s.off[n] if n in PAIR else P @ s.rest[i]
            G.append(W); out[:, i] = Q.from_matrix(np.swapaxes(P, 1, 2) @ W).as_quat()
        for t in range(1, len(out)): out[t] *= np.where((out[t] * out[t - 1]).sum(-1, keepdims=True) < 0, -1, 1)
        return out
def mix(a, b, w):
    b = b * np.where((a * b).sum(-1, keepdims=True) < 0, -1, 1); o = a * (1 - w) + b * w; return o / np.linalg.norm(o, axis=-1, keepdims=True)
FLIP = np.diag([-1., 1, 1])
def mirror(rot, root, names):
    """The same move left-handed: swap the sides, reflect every turn."""
    ix = {n: i for i, n in enumerate(names)}; to = [ix[n.replace('Left', '#').replace('Right', 'Left').replace('#', 'Right')] for n in names]; return FLIP @ rot[:, to] @ FLIP, root * [-1, 1, 1]
def low(T, m, rot, root):
    """Height of the lowest joint above where it rests when standing, in body heights: how far off the turf the player is."""
    K = np.load(LAB + '/fit/rig/ash3/rig.npz')['joints'].astype(float); G, P = [], []
    for i, p in enumerate(T.up): G.append(rot[:, i] if p < 0 else G[p] @ rot[:, i]); P.append(root if p < 0 else P[p] + (G[p] @ (K[i] - K[p])))
    P = np.array(P)[..., 1]; return P.min(0) / (K[:, 1].max() - K[:, 1].min() + .13), np.degrees(np.arctan2(G[0][:, 0, 2], G[0][:, 2, 2]))
def smooth(q, k):
    """A short running average over the fit's own jitter; the quick frames around a strike are left alone by keeping it short."""
    if k < 2: return q
    pad = np.concatenate([q[:1]] * k + [q] + [q[-1:]] * k); w = np.hanning(2 * k + 1)[1:-1]; w /= w.sum(); h = len(w) // 2; o = sum(c * pad[k - h + i:len(pad) - k - h + i] for i, c in enumerate(w)); return o / np.linalg.norm(o, axis=-1, keepdims=True)
def clip(motion, name, out, first=0, last=None, loop=False, src='ash3', note='', mark=0, turn=0, flip=False, air=0, soft=2):
    """Cut frames first..last out of a fit and save them for tools/characters/clips.py. `mark` is the frame that matters (strike, release, catch), `turn` swings the whole move round so it faces the play, `air` keeps the jump but no higher than this many body heights. A loop fades its end into the stride before it."""
    m = np.load(motion, allow_pickle=False); T = Target(src=src); rot, root = m['rotations'].astype(float), m['root'].astype(float)
    if flip: rot, root = mirror(rot, root, [str(n) for n in m['names']])
    c, s = np.cos(np.radians(turn)), np.sin(np.radians(turn)); Y = np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]]); rot[:, 0] = Y @ rot[:, 0]; rise, _ = low(T, m, rot, root)
    q = smooth(T(rot), soft); a, b, f = int(first), int(last or len(q) - 1), float(m['fps']); n = b - a
    q = np.array([mix(q[a + t], q[a + t - n], t / n) if a + t >= n else q[a + t] for t in range(n)] + [q[a]]) if loop else q[a:b + 1]
    for t in range(1, len(q)): q[t] *= np.where((q[t] * q[t - 1]).sum(-1, keepdims=True) < 0, -1, 1)
    d = dict(name=name, source=note, length=n / f, mark=max(0, mark - a) / f, tracks=[dict(joint=j, times=[round(i / f, 5) for i in range(len(q))], values=np.round(q[:, k], 5).ravel().tolist()) for k, j in enumerate(T.names)])
    if air: r = np.maximum(0, rise[a:b + 1] - np.percentile(rise[a:b + 1], 15) - .015); d['lift'] = [round(float(v), 4) for v in r * min(1, air / max(r.max(), 1e-6))]
    json.dump(d, open(out, 'w'))
if __name__ == '__main__':
    WORK = os.environ.get('MOTION', os.path.join(HERE, 'work')); what, rest = sys.argv[1], sys.argv[2:]
    if what == 'look':
        T = Target()
        for t in rest:
            m = np.load(f'{WORK}/fits/{t}/motion.npz'); h, y = low(T, m, m['rotations'].astype(float), m['root'].astype(float)); print(t); print('  frame', *(f'{i:5d}' for i in range(0, len(h), 6))); print('  faces', *(f'{v:5.0f}' for v in y[::6])); print('  low  ', *(f'{v:5.2f}' for v in h[::6]))
    if what == 'cut':
        for n, c in json.load(open(HERE + '/cuts.json')).items():
            if not rest or n in rest: c = dict(c); t = c.pop('take'); clip(f'{WORK}/fits/{t}/motion.npz', n, f'{HERE}/clips/{n}.json', note=f'LTX-2.5 take {t}, tracked and solved with Motion Lab', **c); print(n)
