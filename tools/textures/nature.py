"""What grows: a lawn, blade by blade, and bark.
python3 nature.py <scans dir> <out dir> [names]"""
import sys
import numpy as np
from lib import *

S, OUT = sys.argv[1], sys.argv[2]
ONLY = sys.argv[3:]


def turf(n=1024, M=2.4, seed=31):
    """Park grass seen from above: blades drawn one at a time, tallest last, with clover and thatch between."""
    r = np.random.default_rng(seed)
    px = M / n
    h = noise(n, 1.4, 2, 200, seed) * 0.002 - 0.012
    a = np.array([0.055, 0.050, 0.026]) * np.exp(noise(n, 1.0, 10, 400, seed + 1) * 0.3)[..., None]
    thick, warm, dry = noise(n, 1.8, 1, 12, seed + 2), noise(n, 1.8, 1, 10, seed + 3), noise(n, 1.6, 2, 30, seed + 4)
    N = 105000
    x, y = r.random(N) * n, r.random(N) * n
    iy, ix = y.astype(int) % n, x.astype(int) % n
    tall = np.clip(0.032 + 0.006 * thick[iy, ix] + r.normal(0, 0.008, N), 0.010, 0.07)
    order = np.argsort(tall + r.random(N) * 0.02)
    x, y, iy, ix, tall = x[order], y[order], iy[order], ix[order], tall[order]
    ang = r.random(N) * 2 * np.pi
    lean = r.uniform(0.5, 1.15, N)
    curl = r.normal(0, 0.9, N)
    pal = np.array([[0.098, 0.150, 0.036], [0.125, 0.182, 0.045], [0.072, 0.120, 0.034], [0.160, 0.200, 0.058], [0.105, 0.165, 0.052]])
    c = pal[r.integers(0, len(pal), N)] * np.exp(r.normal(0, 0.14, (N, 1)))
    c *= np.exp(np.stack([warm[iy, ix] * 0.035, warm[iy, ix] * 0.012, warm[iy, ix] * -0.03], -1))
    straw = r.random(N) < np.clip(0.05 + 0.05 * dry[iy, ix], 0, 0.3)
    c[straw] = np.array([0.30, 0.245, 0.120]) * np.exp(r.normal(0, 0.2, (straw.sum(), 1)))
    K = 22
    t = np.linspace(0, 1, K)
    # tallest last, all of a blade's points together
    L = tall[:, None] * lean[:, None] / px
    th = ang[:, None] + curl[:, None] * t[None] ** 1.5
    dx, dy = np.cos(th) * L / K * 1.5, np.sin(th) * L / K * 1.5
    X, Y = x[:, None] + np.cumsum(dx, 1), y[:, None] + np.cumsum(dy, 1)
    Z = tall[:, None] * np.sin(np.minimum(1.0, t[None] * 1.1) * np.pi * 0.5) * (1.15 - 0.45 * lean[:, None])
    wide = np.where(t < 0.75, 1, 0)
    shade = 0.42 + 0.75 * t[None] ** 0.8 * np.ones((N, 1))
    nx, ny = -np.sin(th), np.cos(th)
    for side in (0, 1, -1):  # the middle rib, then a pixel either side of it, except at the tip
        q = np.ones_like(X, bool) if side == 0 else np.broadcast_to(wide[None] > 0, X.shape)
        jx, jy = (X + nx * side * 0.8)[q].astype(int) % n, (Y + ny * side * 0.8)[q].astype(int) % n
        z = (Z - abs(side) * 0.0009)[q]
        col = (c[:, None] * (shade * (1.0 if side == 0 else 0.86 + 0.16 * side))[..., None])[q]
        o = np.argsort(z, kind='stable')
        jy, jx, z, col = jy[o], jx[o], z[o], col[o]
        up = np.full((n, n), -1.0)
        up[jy, jx] = z
        pic = np.zeros((n, n, 3))
        pic[jy, jx] = col
        m = up > h
        h = np.where(m, up, h)
        a = np.where(m[..., None], pic, a)
    h = blur(h, 0.7).astype(np.float32)
    a = blur(a, 0.45)
    a *= np.clip(hollow(h, px, reach=(0.01, 0.03, 0.1), k=(1.6, 1.2, 0.8)), 0.4, 1)[..., None]
    class B: pass
    b = B()
    b.a, b.h, b.px, b.r = a.astype(np.float32), h, px, np.full((n, n), 0.88, np.float32)
    return b, 0.16


def bark(n=512, M=1.2, seed=9):
    """From a scan, greyed the way city trees are."""
    p = f'{S}/bark_brown_02_2k_jpg/bark_brown_02'
    a = lin(np.asarray(Image.open(f'{p}_diff_2k.jpg').convert('RGB').resize((n, n), Image.LANCZOS), np.float32) / 255)
    d = np.asarray(Image.open(f'{p}_disp_2k.jpg').convert('L').resize((n, n), Image.LANCZOS), np.float32) / 255
    l = a.mean(2, keepdims=True)
    class B: pass
    b = B()
    b.a, b.h, b.px, b.r = (l + (a - l) * 0.55) * np.array([1.0, 0.99, 0.92]) * 0.95, d * 0.03, M / n, np.full((n, n), 0.92, np.float32)
    return b, 1.0


MAKE = dict(turf=turf, bark=bark)
if __name__ == '__main__':
    import os
    for name, make in MAKE.items():
        if ONLY and name not in ONLY:
            continue
        b, k = make()
        save(OUT, name, b.a, b.h, b.px, b.r, k, q=(80, 62))
        print(name, 'mean', b.a.mean((0, 1)).round(3).tolist())
        if os.environ.get('LOOK'):
            Image.fromarray((relit(b.a, b.h, b.px, k=k) * 255).astype(np.uint8)).save(f"{os.environ['LOOK']}/{name}.png")
