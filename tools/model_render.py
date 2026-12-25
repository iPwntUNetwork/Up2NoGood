"""Draw the dumped models with a z-buffer, so they can be looked at without a browser.
Needs the json from tools/model_dump.mjs. Writes /tmp/avatar.png, /tmp/car.png, /tmp/person.png.
Flat shading, one key light. Textures are stubs, so painted lettering does not appear."""
import json, math, sys
import numpy as np
from PIL import Image

TWO = [0.30, 0.85]          # ambient, diffuse


def load(fn):
    T = json.load(open(fn))
    V = np.array([[t[0], t[1], t[2]] for t in T], dtype=np.float32)
    C = np.array([t[3] for t in T], dtype=np.float32)
    return V, C


def shot(V, C, yaw_deg, target, dist, fov, W=460, H=760, up_lift=0.0, bg=(0.09, 0.10, 0.12)):
    a = math.radians(yaw_deg)
    cam = np.array([target[0] + math.sin(a) * dist, target[1] + dist * 0.06 + up_lift,
                    target[2] + math.cos(a) * dist], dtype=np.float32)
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
    sy = H / 2 - focal * Y / Z
    e1 = V[:, 1] - V[:, 0]; e2 = V[:, 2] - V[:, 0]
    nrm = np.cross(e1, e2)
    ln = np.linalg.norm(nrm, axis=1); ln[ln == 0] = 1
    nrm = nrm / ln[:, None]
    L = np.array([-0.42, 0.78, 0.46], dtype=np.float32); L /= np.linalg.norm(L)
    lam = np.abs(nrm @ L)
    cols = np.clip(C * (TWO[0] + TWO[1] * lam[:, None]), 0, 1)
    img = np.ones((H, W, 3), dtype=np.float32) * np.array(bg, dtype=np.float32)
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
    return Image.fromarray((np.clip(img, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8))


def sheet(views, fn):
    W = sum(v.width for v in views); H = max(v.height for v in views)
    out = Image.new('RGB', (W, H), (18, 20, 24))
    x = 0
    for v in views:
        out.paste(v, (x, 0)); x += v.width
    out.save(fn)
    print('wrote', fn, out.size)


def avatar():
    V, C = load('/tmp/avatar.json')
    sheet([shot(V, C, 0, (0, .92, 0), 3.4, 34), shot(V, C, 180, (0, .92, 0), 3.4, 34),
           shot(V, C, 215, (0, .92, 0), 3.4, 34), shot(V, C, 180, (0, 1.55, 0), .62, 34),
           shot(V, C, 196, (0, 1.55, 0), .64, 34), shot(V, C, 0, (0, 1.55, 0), .64, 34)],
          '/tmp/avatar.png')


def car(fn='/tmp/car_sedan.json', out='/tmp/car.png'):
    V, C = load(fn)
    W, H = 780, 520
    bg = (.66, .70, .74)
    views = [shot(V, C, 58, (0, .78, 0), 8.4, 30, W, H, bg=bg),
             shot(V, C, 0, (0, .78, 0), 8.4, 30, W, H, bg=bg),
             shot(V, C, 122, (0, .78, 0), 8.4, 30, W, H, bg=bg)]
    sheet(views, out)


def van():
    car('/tmp/car_van.json', '/tmp/van.png')


def hatch():
    car('/tmp/car_hatch.json', '/tmp/hatch.png')


def police():
    V, C = load('/tmp/cop.json')
    W, H = 560, 700
    views = [shot(V, C, 0, (0, .95, 0), 7.4, 32, W, H), shot(V, C, 205, (0, .95, 0), 7.4, 32, W, H)]
    sheet(views, '/tmp/police.png')


def person():
    V, C = load('/tmp/person.json')
    W, H = 520, 620
    views = [shot(V, C, 0, (0, .95, 0), 12.5, 34, W, H), shot(V, C, 200, (0, .95, 0), 12.5, 34, W, H)]
    sheet(views, '/tmp/person.png')


def ride():
    """the player on the bike, from the side and the back, plus a leaning frame"""
    W, H = 620, 560
    out = []
    for fn in ['/tmp/ride_bike.json', '/tmp/ride_scooter.json', '/tmp/ride_lean.json']:
        V, C = load(fn)
        out += [shot(V, C, 0, (0, .95, 0), 3.6, 34, W, H),
                shot(V, C, 235, (0, .95, 0), 3.6, 34, W, H)]
    sheet(out, '/tmp/ride.png')


if __name__ == '__main__':
    which = sys.argv[1:] or ['avatar', 'car', 'person']
    for w in which:
        globals()[w]()
