"""Edinburgh's walls: ashlar, squared rubble, harling and dressed stone. python3 stone.py <scans dir> <out dir> [names]"""
import sys
import numpy as np
from lib import *

S, OUT = sys.argv[1], sys.argv[2]
ONLY = sys.argv[3:]
want = lambda n: not ONLY or n in ONLY
rock, rockL = scan(f'{S}/rock_05_2k_jpg/rock_05_diff_2k.jpg', 1024, 30)
sand, sandL = scan(f'{S}/sandstone_cracks_2k_jpg/sandstone_cracks_diff_2k.jpg', 1024, 40)
blur3 = lambda a, s: ndi.gaussian_filter(a, (s, s, 0))
rock6, rock6L = rock[::2, ::2], rockL[::2, ::2]


def courses(total, lo, hi, r):
    hs = []
    while sum(hs) < total - lo * 0.6:
        hs.append(r.uniform(lo, hi))
    k = total / sum(hs)
    return [h * k for h in hs]


def run(total, lo, hi, r):
    """Cut a course into stones; the first joint is offset so nothing lines up."""
    ws = courses(total, lo, hi, r)
    x = r.uniform(0, ws[0])
    out = []
    for w in ws:
        out.append((x, x + w))
        x += w
    return out


def ashlar(n=1024, M=4.8, seed=3):
    r = np.random.default_rng(seed)
    b = Blocks(n, M, -0.004, hexc('#a39a88'), 0.95, seed)
    y = 0.0
    prev = []
    for h in courses(M, 0.255, 0.35, r):
        # keep the upright joints well away from the ones below
        for _ in range(60):
            st = run(M, 0.42, 1.0, r)
            js = [s[0] % M for s in st]
            if not prev or min(min(abs(a - p), M - abs(a - p)) for a in js for p in prev) > 0.085:
                break
        prev = js
        for x0, x1 in st:
            ys, xs, Y, X = b.window(x0, y, x1, y + h, 0.02)
            d, ix = b.edge(x0, y, x1, y + h, X, Y, ys, xs, 0.006, 0.0011)
            mask = smooth(0.0016, 0.0052, d)
            tone = np.exp(r.normal(0, 0.1))
            hue = r.normal(0.1, 0.7)
            base = np.array([0.40, 0.355, 0.285]) * tone * np.array([1 + 0.035 * hue, 1, 1 - 0.07 * hue])
            if r.random() < 0.12:
                base = base * np.array([0.8, 0.78, 0.78])  # a sooty one
            dt = crop(sand, len(ys), len(xs), r) * 0.6 + crop(rock6, len(ys), len(xs), r) * 0.4
            dl = dt.mean(2)
            # droved, stugged or rubbed faces
            face = r.random()
            tool = 0
            if face < 0.4:
                ang = r.uniform(-0.25, 0.25)
                tool = 0.0009 * np.sin((X * np.cos(ang) + Y * np.sin(ang)) * 2 * np.pi / 0.019 + b.wob[ix] * 1.2)
            elif face < 0.6:
                tool = 0.0008 * np.clip(noise(256, 0.6, 20, 90, int(r.integers(1e6)))[np.ix_(ys % 256, xs % 256)], -1, 2)
            tilt = r.normal(0, 0.0045) * (X - x0) / (x1 - x0) + r.normal(0, 0.004) * (Y - y) / h
            hh = r.normal(0, 0.0014) + tilt + (dl - 1) * 0.0035 + tool - 0.0022 * (1 - smooth(0.0, 0.014, d))
            al = base * (0.45 + 0.55 * dt) * (1 + tool * 34 if np.ndim(tool) else 1)[..., None] if np.ndim(tool) else base * (0.45 + 0.55 * dt)
            al = al * (1 - 0.16 * (1 - smooth(0.0, 0.02, d)))[..., None]
            b.put(ix, mask, hh, al, 0.86 + (1 - dl) * 0.12)
        y += h
    big = noise(n, 1.9, 1, 14, seed + 5)
    b.a *= np.exp(big * 0.05)[..., None]
    b.a *= hollow(b.h, b.px, k=(5, 3, 0))[..., None]
    return b


def rubble(n=1024, M=4.8, seed=11):
    r = np.random.default_rng(seed)
    b = Blocks(n, M, -0.007, hexc('#b3a993'), 0.97, seed)
    b.a *= np.exp(noise(n, 1.0, 20, 300, seed + 9) * 0.07)[..., None]
    b.h += noise(n, 1.0, 20, 300, seed + 8) * 0.0009
    pal = [(0.36, 0.315, 0.25), (0.30, 0.27, 0.225), (0.40, 0.33, 0.235), (0.25, 0.225, 0.195), (0.36, 0.29, 0.22), (0.31, 0.30, 0.27), (0.21, 0.195, 0.175)]
    y = 0.0

    def stone(x0, y0, x1, y1):
        ys, xs, Y, X = b.window(x0, y0, x1, y1, 0.03)
        d, ix = b.edge(x0, y0, x1, y1, X, Y, ys, xs, 0.022, 0.0042)
        j = r.uniform(0.006, 0.0105)
        mask = smooth(j - 0.002, j + 0.005, d)
        # out of the same quarry, near enough: seen from across the road it's one wall, not a patchwork
        base = np.array(pal[r.choice(len(pal), p=[.24, .2, .15, .13, .12, .1, .06])])
        base = (np.array((0.323, 0.283, 0.226)) + 0.6 * (base - np.array((0.323, 0.283, 0.226)))) * np.exp(r.normal(0, 0.085))
        dt = 0.45 * blur3(crop(rock, len(ys), len(xs), r), 0.8) + 0.55 * crop(sand, len(ys), len(xs), r)
        dl = dt.mean(2)
        # rock-faced: it swells out from the joints, with a chip or two off
        cx, cy = (X - x0) / (x1 - x0) - r.uniform(0.35, 0.65), (Y - y0) / (y1 - y0) - r.uniform(0.35, 0.65)
        swell = r.uniform(0.004, 0.015) * (1 - np.clip(cx * cx * 2.4 + cy * cy * 2.4, 0, 1))
        hh = swell + r.normal(0, 0.003) + (dl - 1) * 0.013 + b.wob[ix] * 0.0026 + b.wob2[ix] * 0.0012 - 0.006 * (1 - smooth(j, j + 0.028, d))
        al = base * (0.4 + 0.6 * dt) * (0.86 + 0.14 * smooth(j, j + 0.03, d))[..., None]
        b.put(ix, mask, hh, al, 0.9 + (1 - dl) * 0.08)

    for lift in courses(M, 0.42, 0.6, r):
        x = r.uniform(0, 0.3)
        end = x + M
        while x < end - 1e-6:
            w = r.uniform(0.26, 0.72)
            if end - (x + w) < 0.2:
                w = end - x
            k = r.random()
            if k < 0.22 and w > 0.3:
                stone(x, y, x + w, y + lift)
            elif k < 0.75:
                c = r.uniform(0.38, 0.62) * lift
                for a, c0, c1 in ((0, 0, c), (1, c, lift)):
                    m = r.uniform(0.36, 0.64) * w
                    if w > 0.46:
                        stone(x, y + c0, x + m, y + c1)
                        stone(x + m, y + c0, x + w, y + c1)
                    else:
                        stone(x, y + c0, x + w, y + c1)
            else:
                c1, c2 = sorted((r.uniform(0.27, 0.4) * lift, r.uniform(0.6, 0.73) * lift))
                for c0, c3 in ((0, c1), (c1, c2), (c2, lift)):
                    if w > 0.5 and r.random() < 0.75:
                        m = r.uniform(0.3, 0.7) * w
                        stone(x, y + c0, x + m, y + c3)
                        stone(x + m, y + c0, x + w, y + c3)
                    else:
                        stone(x, y + c0, x + w, y + c3)
            x += w
        y += lift
    b.a *= np.exp(noise(n, 1.9, 1, 12, seed + 5) * 0.06)[..., None]
    b.a *= hollow(b.h, b.px, k=(5, 3.5, 1))[..., None]
    return b


def harl(n=1024, M=4.0, seed=21):
    b = Blocks(n, M, 0, (0.6, 0.6, 0.6), 0.95, seed)
    # thrown stones under a skin of lime
    g = noise(n, 0.35, 30, 175, seed + 1)
    g2 = noise(n, 0.2, 60, 320, seed + 2)
    b.h = 0.0012 * np.clip(g, -1.4, 2.4) + 0.0006 * g2 + 0.0035 * noise(n, 2.2, 1, 10, seed + 3)
    v = 0.62 * (1 + 0.05 * noise(n, 1.8, 1, 24, seed + 4) + 0.03 * np.clip(g, -1.5, 1.5))
    b.a = np.stack([v, v * 0.985, v * 0.955], -1).astype(np.float32)
    b.a *= hollow(b.h, b.px, k=(6, 2, 0))[..., None]
    b.r[:] = 0.93
    return b


def dressed(n=512, M=1.6, seed=31):
    """Smooth sandstone for margins, cornices and columns: the grain of the stone and not much else."""
    b = Blocks(n, M, 0, (0.4, 0.36, 0.3), 0.88, seed)
    d1, l1 = sand[::2, ::2], sandL[::2, ::2]
    d2, l2 = rock[::2, ::2], rockL[::2, ::2]
    d = d1 * 0.55 + d2 * 0.45
    l = d.mean(2)
    b.a = (np.array([0.40, 0.358, 0.292]) * (0.55 + 0.45 * d) * np.exp(noise(n, 1.8, 1, 16, seed) * 0.05)[..., None]).astype(np.float32)
    b.h = ((l - 1) * 0.0035 + noise(n, 1.4, 3, 120, seed + 2) * 0.0006).astype(np.float32)
    b.r = (0.86 + (1 - l) * 0.12).astype(np.float32)
    return b


if __name__ == '__main__':
    for name, make, k in (('ashlar', ashlar, 1.0), ('rubble', rubble, 0.9), ('harl', harl, 1.0), ('dressed', dressed, 0.9)):
        if want(name):
            b = make()
            save(OUT, name, b.a, b.h, b.px, np.clip(b.r, 0, 1), k, q=(80, 62))
            Image.fromarray((relit(b.a, b.h, b.px, k=k) * 255).astype(np.uint8)).save(f'/tmp/claude-0/s/035560470191/scratchpad/texout/{name}.png')
