"""Draw /tmp/avatar.json from a few angles with a z-buffer, so the character can be looked at
without a browser. Flat shading, one light. Out: /tmp/avatar.png"""
import json, math
import numpy as np
from PIL import Image, ImageDraw

T = json.load(open('/tmp/avatar.json'))
V = np.array([[t[0], t[1], t[2]] for t in T], dtype=np.float32)      # (n,3,3)
C = np.array([t[3] for t in T], dtype=np.float32)                    # (n,3)

def shot(yaw_deg, target, dist, fov, W=460, H=760):
    a = math.radians(yaw_deg)
    cam = np.array([math.sin(a) * dist, target[1] + dist * 0.06, math.cos(a) * dist], dtype=np.float32)
    tgt = np.array(target, dtype=np.float32)
    f = tgt - cam; f /= np.linalg.norm(f)
    up = np.array([0, 1, 0], dtype=np.float32)
    r = np.cross(f, up); r /= np.linalg.norm(r)
    u = np.cross(r, f)
    rel = V - cam
    X = rel @ r; Y = rel @ u; Z = rel @ f
    Z = np.maximum(Z, 1e-3)
    focal = (H / 2) / math.tan(math.radians(fov) / 2)
    sx = W / 2 + focal * X / Z
    sy = H / 2 - focal * (Y - 0) / Z
    # face normal for shading
    e1 = V[:, 1] - V[:, 0]; e2 = V[:, 2] - V[:, 0]
    nrm = np.cross(e1, e2)
    ln = np.linalg.norm(nrm, axis=1); ln[ln == 0] = 1
    nrm = nrm / ln[:, None]
    # two-sided light from the camera side, upper left, plus a little fill
    L = np.array([-0.45, 0.75, 0.55], dtype=np.float32); L /= np.linalg.norm(L)
    lam = np.abs(nrm @ L)
    shade = 0.30 + 0.85 * lam
    cols = np.clip(C * shade[:, None], 0, 1)
    img = np.ones((H, W, 3), dtype=np.float32) * np.array([0.09, 0.10, 0.12], dtype=np.float32)
    zb = np.full((H, W), 1e9, dtype=np.float32)
    order = np.argsort(-Z.mean(axis=1))
    for i in order:
        x0, x1, x2 = sx[i]; y0, y1, y2 = sy[i]; z0, z1, z2 = Z[i]
        minx = max(int(math.floor(min(x0, x1, x2))), 0); maxx = min(int(math.ceil(max(x0, x1, x2))), W - 1)
        miny = max(int(math.floor(min(y0, y1, y2))), 0); maxy = min(int(math.ceil(max(y0, y1, y2))), H - 1)
        if minx > maxx or miny > maxy: continue
        xs = np.arange(minx, maxx + 1) + 0.5; ys = np.arange(miny, maxy + 1) + 0.5
        PX, PY = np.meshgrid(xs, ys)
        d = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2)
        if abs(d) < 1e-9: continue
        w0 = ((y1 - y2) * (PX - x2) + (x2 - x1) * (PY - y2)) / d
        w1 = ((y2 - y0) * (PX - x2) + (x0 - x2) * (PY - y2)) / d
        w2 = 1 - w0 - w1
        m = (w0 >= -1e-4) & (w1 >= -1e-4) & (w2 >= -1e-4)
        if not m.any(): continue
        zz = w0 * z0 + w1 * z1 + w2 * z2
        sub = zb[miny:maxy + 1, minx:maxx + 1]
        hit = m & (zz < sub)
        if not hit.any(): continue
        sub[hit] = zz[hit]
        img[miny:maxy + 1, minx:maxx + 1][hit] = cols[i]
    out = Image.fromarray((np.clip(img, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8))
    return out

views = [shot(0, (0, 0.92, 0), 3.4, 34), shot(180, (0, 0.92, 0), 3.4, 34), shot(215, (0, 0.92, 0), 3.4, 34),
         shot(180, (0, 1.55, 0), 0.60, 34), shot(196, (0, 1.55, 0), 0.62, 34), shot(0, (0, 1.55, 0), 0.62, 34)]
W = sum(v.width for v in views); H = max(v.height for v in views)
sheet = Image.new('RGB', (W, H), (18, 20, 24))
x = 0
for v in views:
    sheet.paste(v, (x, 0)); x += v.width
sheet.save('/tmp/avatar.png')
print('wrote /tmp/avatar.png', sheet.size)
