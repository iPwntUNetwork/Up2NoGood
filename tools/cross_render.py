"""Draw the Southern Cross dump (tools/cross_dump.mjs) from any camera, so the inside of the
station can be looked at without a browser. Flat shading, two lights, z-buffer, no textures.

    node tools/cross_dump.mjs /tmp/cross.bin
    python3 tools/cross_render.py /tmp/cross.bin /tmp/sc.png  camera=x,y,z  look=x,y,z [fov=70]
                               [W=1000] [H=640] [cut=12] [near=0.35] [far=200]
"""
import sys, math, json
import numpy as np
from PIL import Image

def load(fn):
    raw = open(fn, 'rb').read()
    n = int(np.frombuffer(raw[:4], dtype=np.float32)[0])
    a = np.frombuffer(raw[4:4 + n * 48], dtype=np.float32).reshape(n, 12)
    V = a[:, :9].reshape(n, 3, 3).astype(np.float32)
    C = a[:, 9:12].astype(np.float32)
    return V, C

def main():
    fn = sys.argv[1]; out = sys.argv[2]
    o = {'fov': 70.0, 'W': 1000, 'H': 640, 'cut': 1e9, 'near': 0.35, 'far': 260.0, 'floor': -1e9,
         'cull': 0, 'bg': (0.62, 0.70, 0.78)}
    pos = tgt = None
    for a in sys.argv[3:]:
        k, v = a.split('=')
        if k == 'camera': pos = np.array([float(t) for t in v.split(',')], dtype=np.float32)
        elif k == 'look': tgt = np.array([float(t) for t in v.split(',')], dtype=np.float32)
        elif k == 'bg': o['bg'] = tuple(float(t) for t in v.split(','))
        elif k == 'cull': o['cull'] = int(v)
        else: o[k] = float(v)
    W, H = int(o['W']), int(o['H'])
    V, C = load(fn)
    # clip whole triangles: keep those in front, near enough, under the cut plane
    ymax = V[:, :, 1].max(axis=1); ymin = V[:, :, 1].min(axis=1)
    keep = (ymin < o['cut']) & (ymax > o['floor'])
    d = np.linalg.norm(V.mean(axis=1) - pos, axis=1)
    keep &= d < o['far']
    V, C = V[keep], C[keep]
    f = tgt - pos; f /= np.linalg.norm(f)
    up0 = np.array([0, 1, 0], dtype=np.float32)
    if abs(f @ up0) > 0.999: up0 = np.array([0, 0, 1], dtype=np.float32)
    r = np.cross(f, up0); r /= np.linalg.norm(r)
    u = np.cross(r, f)
    rel = V - pos
    X = rel @ r; Y = rel @ u; Z = rel @ f
    vis = Z.min(axis=1) > o['near']
    V, C, X, Y, Z = V[vis], C[vis], X[vis], Y[vis], Z[vis]
    Zc = np.maximum(Z, 10.0)
    focal = (H / 2) / math.tan(math.radians(o['fov']) / 2)
    sx = W / 2 + focal * X / Zc
    sy = H / 2 - focal * Y / Zc
    nrm = np.cross(V[:, 1] - V[:, 0], V[:, 2] - V[:, 0])
    ln = np.linalg.norm(nrm, axis=1); ln[ln == 0] = 1
    nrm /= ln[:, None]
    L1 = np.array([-0.40, 0.86, 0.32], dtype=np.float32); L1 /= np.linalg.norm(L1)
    L2 = np.array([0.55, -0.62, -0.55], dtype=np.float32); L2 /= np.linalg.norm(L2)
    lit = 0.46 + 0.42 * np.abs(nrm @ L1) + 0.20 * np.abs(nrm @ L2)
    cols = np.clip(C * lit[:, None], 0, 1)
    # drop triangles far outside the frame
    m = (sx.max(axis=1) > 0) & (sx.min(axis=1) < W) & (sy.max(axis=1) > 0) & (sy.min(axis=1) < H)
    sx, sy, Z, cols = sx[m], sy[m], Z[m], cols[m]
    img = np.ones((H, W, 3), dtype=np.float32) * np.array(o['bg'], dtype=np.float32)
    # sky gradient for outdoor shots
    sky = np.linspace(0.95, 0.62, H, dtype=np.float32)[:, None]
    img[:, :, 0] *= sky * 0.0 + 1.0; img[:, :, 2] *= 1.0
    img[:, :, 0] = img[:, :, 0] * (0.55 + 0.45 * sky); img[:, :, 1] = img[:, :, 1] * (0.6 + 0.4 * sky)
    zb = np.full((H, W), 1e9, dtype=np.float32)
    order = np.argsort(-Z.mean(axis=1))
    for i in order:
        x0, x1, x2 = sx[i]; y0, y1, y2 = sy[i]; z0, z1, z2 = Z[i]
        minx = max(int(math.floor(min(x0, x1, x2))), 0); maxx = min(int(math.ceil(max(x0, x1, x2))), W - 1)
        miny = max(int(math.floor(min(y0, y1, y2))), 0); maxy = min(int(math.ceil(max(y0, y1, y2))), H - 1)
        if minx > maxx or miny > maxy: continue
        if (maxx - minx) * (maxy - miny) > 220000: continue
        xs = np.arange(minx, maxx + 1) + 0.5; ys = np.arange(miny, maxy + 1) + 0.5
        PX, PY = np.meshgrid(xs, ys)
        den = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2)
        if abs(den) < 1e-9: continue
        w0 = ((y1 - y2) * (PX - x2) + (x2 - x1) * (PY - y2)) / den
        w1 = ((y2 - y0) * (PX - x2) + (x0 - x2) * (PY - y2)) / den
        w2 = 1 - w0 - w1
        hit = (w0 >= -1e-4) & (w1 >= -1e-4) & (w2 >= -1e-4)
        if not hit.any(): continue
        zz = w0 * z0 + w1 * z1 + w2 * z2
        sub = zb[miny:maxy + 1, minx:maxx + 1]
        ok = hit & (zz < sub)
        if not ok.any(): continue
        sub[ok] = zz[ok]
        img[miny:maxy + 1, minx:maxx + 1][ok] = cols[i]
    Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8)).save(out)
    print('wrote', out, V.shape[0], 'triangles')

main()
