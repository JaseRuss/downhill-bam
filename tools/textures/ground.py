"""What you drive on, and what keeps the rain off: setts, tarmac, paving, kerbs, slates, pantiles, castle rock.
python3 ground.py <scans dir> <out dir> [names]"""
import sys
import numpy as np
from lib import *
from stone import courses, run

S, OUT = sys.argv[1], sys.argv[2]
ONLY = sys.argv[3:]
blur3 = lambda a, s: ndi.gaussian_filter(a, (s, s, 0))
rock, rockL = scan(f'{S}/rock_05_2k_jpg/rock_05_diff_2k.jpg', 1024, 30)
sand, sandL = scan(f'{S}/sandstone_cracks_2k_jpg/sandstone_cracks_diff_2k.jpg', 1024, 40)


def setts(n=1024, M=2.4, seed=5):
    """Whin and granite setts in courses across the road (x is across, y is along)."""
    r = np.random.default_rng(seed)
    b = Blocks(n, M, -0.0095, (0.190, 0.165, 0.128), 0.97, seed)
    b.a *= np.exp(noise(n, 0.9, 20, 400, seed + 9) * 0.16)[..., None]
    b.h += noise(n, 0.9, 20, 400, seed + 8) * 0.0012
    pal = [(0.150, 0.157, 0.165), (0.185, 0.187, 0.188), (0.130, 0.137, 0.148), (0.200, 0.185, 0.168), (0.165, 0.150, 0.140), (0.110, 0.115, 0.125), (0.235, 0.222, 0.205)]
    y = 0.0
    prev = []
    for h in courses(M, 0.108, 0.142, r):
        for _ in range(80):
            st = run(M, 0.17, 0.30, r)
            js = [s[0] % M for s in st]
            if not prev or min(min(abs(a - p), M - abs(a - p)) for a in js for p in prev) > 0.018:
                break
        prev = js
        for x0, x1 in st:
            ys, xs, Y, X = b.window(x0, y, x1, y + h, 0.02)
            d, ix = b.edge(x0, y, x1, y + h, X, Y, ys, xs, 0.02, 0.0028)
            j = r.uniform(0.0045, 0.0085)
            mask = smooth(j - 0.0015, j + 0.004, d)
            base = np.array(pal[r.choice(7, p=[.26, .2, .16, .13, .1, .09, .06])]) * np.exp(r.normal(0, 0.1))
            dt = 0.5 * crop(rock, len(ys), len(xs), r) + 0.5 * crop(sand, len(ys), len(xs), r)
            dl = dt.mean(2)
            # worn to a cushion, each one settled a little differently
            u, v = (X - x0) / (x1 - x0) * 2 - 1, (Y - y) / h * 2 - 1
            dome = 0.0055 * (1 - np.abs(u) ** 3.2) * (1 - np.abs(v) ** 2.6)
            tilt = r.normal(0, 0.0014) * u + r.normal(0, 0.0014) * v
            hh = dome + tilt + r.normal(0, 0.0013) + (dl - 1) * 0.0034 + b.wob[ix] * 0.0004
            polish = np.clip(dome / 0.0055, 0, 1)
            al = base * (0.6 + 0.4 * dt) * (0.72 + 0.28 * smooth(j, j + 0.016, d) + 0.06 * polish)[..., None]
            b.put(ix, mask, hh, al, 0.82 - 0.3 * polish + (1 - dl) * 0.2)
        y += h
    b.a *= np.exp(noise(n, 1.9, 1, 9, seed + 5) * 0.05)[..., None]
    b.a *= hollow(b.h, b.px, reach=(0.006, 0.016, 0.04), k=(2.6, 1.6, 0))[..., None]
    return b, 1.0


def asphalt(n=1024, M=2.56, seed=6):
    """Worn hot-rolled asphalt: chippings standing in a dark binder."""
    r = np.random.default_rng(seed)
    b = Blocks(n, M, 0, (0.092, 0.091, 0.091), 0.95, seed)
    cnt = 26000
    # chips as little discs: the nearest one wins
    best = np.full((n, n), 9.0, np.float32)
    who = np.zeros((n, n), np.int32)
    cx, cy = r.uniform(0, n, cnt), r.uniform(0, n, cnt)
    rad = r.uniform(1.5, 3.3, cnt)
    sq = r.uniform(0.65, 1, cnt)
    an = r.uniform(0, np.pi, cnt)
    k = 5
    oy, ox = np.mgrid[-k:k + 1, -k:k + 1]
    for i in range(cnt):
        yy, xx = int(cy[i]), int(cx[i])
        fy, fx = oy - (cy[i] - yy), ox - (cx[i] - xx)
        a, c = np.cos(an[i]), np.sin(an[i])
        q = np.hypot((fx * a + fy * c) / rad[i], (-fx * c + fy * a) / (rad[i] * sq[i]))
        ii = np.ix_((yy + oy[:, 0]) % n, (xx + ox[0]) % n)
        m = q < best[ii]
        w = who[ii]
        w[m] = i
        who[ii] = w
        best[ii] = np.where(m, q, best[ii])
    chip = 1 - smooth(0.62, 1.05, best)
    tone = np.exp(r.normal(0, 0.26, cnt))
    warm = r.normal(0, 1, cnt)
    pal = np.stack([0.148 * tone * (1 + 0.07 * warm), 0.147 * tone, 0.147 * tone * (1 - 0.08 * warm)], -1)
    pal[r.random(cnt) < 0.02] *= 1.6
    worn = noise(n, 1.7, 1, 30, seed + 2)
    show = np.clip(0.86 + 0.14 * worn, 0.4, 1)
    c = pal[who] * (0.8 + 0.2 * rock)
    b.a = (b.a * (1 + 0.12 * noise(n, 0.8, 10, 400, seed + 3))[..., None] * (1 - (chip * show)[..., None]) + c * (chip * show)[..., None]).astype(np.float32)
    b.h = (chip * 0.0013 * (0.7 + 0.5 * r.random(cnt)[who]) + noise(n, 1.5, 2, 80, seed + 4) * 0.0004).astype(np.float32)
    b.a *= np.exp(noise(n, 2.0, 1, 12, seed + 5) * 0.05)[..., None]
    b.r = (0.93 - 0.16 * chip * show).astype(np.float32)
    return b, 1.0


def paving(n=1024, M=3.6, seed=8):
    """Riven sandstone slabs, broken-bonded, in rows along the street (x is across the pavement, y along it)."""
    r = np.random.default_rng(seed)
    b = Blocks(n, M, -0.007, (0.115, 0.105, 0.088), 0.98, seed)
    b.a *= np.exp(noise(n, 0.9, 20, 400, seed + 9) * 0.18)[..., None]
    y = 0.0
    prev = []
    for h in [0.6] * 6:
        for _ in range(80):
            st = run(M, 0.6, 1.12, r)
            js = [s[0] % M for s in st]
            if not prev or min(min(abs(a - p), M - abs(a - p)) for a in js for p in prev) > 0.13:
                break
        prev = js
        for x0, x1 in st:
            ys, xs, Y, X = b.window(x0, y, x1, y + h, 0.02)
            d, ix = b.edge(x0, y, x1, y + h, X, Y, ys, xs, 0.008, 0.0016)
            j = r.uniform(0.0035, 0.006)
            mask = smooth(j - 0.0015, j + 0.003, d)
            tone = np.exp(r.normal(0, 0.13))
            hue = r.normal(0, 1)
            base = np.array([0.262, 0.247, 0.222]) * tone * np.array([1 + 0.03 * hue, 1, 1 - 0.05 * hue])
            dt = 0.55 * crop(sand, len(ys), len(xs), r) + 0.45 * crop(rock, len(ys), len(xs), r)
            dl = dt.mean(2)
            # riven: broad steps in the bed of the stone
            q = crop(b.wob, len(ys), len(xs), r) if False else np.roll(b.wob, int(r.integers(n)), 0)[ix]
            step = np.round(blur(q, 6) * 5) / 5
            hh = r.normal(0, 0.0012) + (dl - 1) * 0.0042 + 0.0009 * step + r.normal(0, 0.0016) * (X - x0) + r.normal(0, 0.0016) * (Y - y)
            hh = hh - 0.002 * (1 - smooth(j, j + 0.012, d))
            al = base * (0.55 + 0.45 * dt) * (1 + 0.03 * step) [..., None] * (0.84 + 0.16 * smooth(j, j + 0.02, d))[..., None]
            # one in a dozen has cracked across
            if r.random() < 0.09:
                ang = r.uniform(0, np.pi)
                cc = np.abs((X - (x0 + x1) / 2) * np.cos(ang) + (Y - y - h / 2) * np.sin(ang) + 0.02 * blur(b.wob, 5)[ix])
                cr = np.exp(-(cc / 0.0026) ** 2)
                hh, al = hh - cr * 0.004, al * (1 - 0.6 * cr)[..., None]
            b.put(ix, mask, hh, al, 0.86 + (1 - dl) * 0.1)
        y += h
    b.a *= np.exp(noise(n, 1.8, 1, 14, seed + 5) * 0.07)[..., None]
    # spots: gum, mostly
    for _ in range(46):
        x, yy, rr = r.uniform(0, M), r.uniform(0, M), r.uniform(0.008, 0.017)
        ys, xs, Y, X = b.window(x - rr, yy - rr, x + rr, yy + rr, 0.01)
        ix = np.ix_(ys % n, xs % n)
        g = 1 - smooth(rr * 0.7, rr, np.hypot(X - x, (Y - yy) * r.uniform(0.8, 1.2)) + b.wob[ix] * 0.0012)
        c = np.array([0.33, 0.32, 0.31]) if r.random() < 0.55 else np.array([0.07, 0.07, 0.07])
        b.a[ix] = b.a[ix] * (1 - 0.55 * g[..., None]) + c * 0.55 * g[..., None]
    b.a *= hollow(b.h, b.px, k=(5, 3, 0))[..., None]
    return b, 0.9


def kerb(n=1024, M=3.6, seed=12):
    """Granite kerbstones end to end: y runs along the kerb, x from the foot of the face to the back of the top."""
    r = np.random.default_rng(seed)
    b = Blocks(n, M, -0.006, (0.12, 0.11, 0.095), 0.97, seed)
    y = 0.0
    for h in courses(M, 0.8, 1.0, r):
        ys, xs, Y, X = b.window(0, y, M, y + h, 0)
        w1 = b.wob[np.ix_(ys % n, xs % n)]
        d = np.minimum(Y - y, y + h - Y) + w1 * 0.0012
        mask = smooth(0.002, 0.006, d)
        base = np.array([0.255, 0.25, 0.242]) * np.exp(r.normal(0, 0.14)) * np.array([1 + r.normal(0, 0.02), 1, 1 + r.normal(0, 0.03)])
        dt = crop(rock, len(ys), len(xs), r)
        dl = dt.mean(2)
        b.put(np.ix_(ys % n, xs % n), mask, r.normal(0, 0.0012) + (dl - 1) * 0.004, base * (0.6 + 0.4 * dt), 0.8 + (1 - dl) * 0.15)
        y += h
    return b, 0.8


def slate(n=1024, M=3.2, seed=14):
    """Ballachulish and West Highland slates, laid in courses that lap (y is up the roof)."""
    r = np.random.default_rng(seed)
    b = Blocks(n, M, 0, (0.03, 0.03, 0.033), 0.95, seed)
    pal = [(0.104, 0.110, 0.122), (0.122, 0.129, 0.140), (0.088, 0.093, 0.104), (0.114, 0.112, 0.117), (0.109, 0.116, 0.115), (0.146, 0.150, 0.155)]
    rows = 16
    h = M / rows
    for i in range(rows - 1, -1, -1):  # from the top down, so each course laps the one below
        y = i * h
        for x0, x1 in run(M, 0.15, 0.29, r):
            low = r.normal(0, 0.004)  # tails that don't quite line up
            ys, xs, Y, X = b.window(x0, y - 0.02, x1, y + h * 1.12, 0.01)
            ix = np.ix_(ys % n, xs % n)
            w1 = b.wob[ix]
            dx = np.minimum(X - x0, x1 - X) + w1 * 0.0011
            dy = Y - (y + low) + w1 * 0.0022 + np.roll(w1, 5, 1) * 0.001
            c = 0.012 if r.random() < 0.3 else 0.004  # clipped corners
            d = np.minimum(np.minimum(dx, dy), (dx + dy) * 0.7 - c * 0.7)
            mask = smooth(0.0004, 0.003, d) * (Y < y + h * 1.1)
            base = np.array(pal[r.choice(6, p=[.3, .24, .18, .12, .1, .06])]) * np.exp(r.normal(0, 0.14))
            dt = 0.6 * crop(sand, len(ys), len(xs), r) + 0.4 * crop(rock, len(ys), len(xs), r)
            dl = dt.mean(2)
            lift = 0.0075 * (1 - (Y - y) / h) + r.normal(0, 0.0011)
            hh = lift + (dl - 1) * 0.003 + r.normal(0, 0.0016) * (X - x0) / (x1 - x0)
            al = base * (0.6 + 0.4 * dt)
            b.put(ix, mask, hh, al, 0.6 + (1 - dl) * 0.2)
    # rain-washed tops, moss in the laps, lichen spots
    moss = smooth(0.7, 1.9, noise(n, 1.5, 1, 40, seed + 4)) * smooth(0.0, 0.004, blur(b.h, 3) - b.h + 0.001)
    b.a = b.a * (1 - 0.6 * moss)[..., None] + np.array([0.075, 0.088, 0.03]) * (0.6 * moss)[..., None]
    lich = smooth(2.0, 2.7, noise(n, 0.75, 24, 170, seed + 6)) * smooth(0.0, 1.2, noise(n, 1.8, 1, 8, seed + 7))
    b.a = b.a * (1 - 0.5 * lich)[..., None] + np.array([0.27, 0.27, 0.23]) * (0.5 * lich)[..., None]
    b.a *= np.exp(noise(n, 1.7, 1, 20, seed + 5) * 0.08)[..., None]
    # the shadow under each tail
    sh = np.ones((n, n), np.float32)
    for k in range(1, 6):
        sh = np.minimum(sh, 1 - 0.8 * smooth(0.0015, 0.005, np.roll(b.h, -k, 0) - b.h) * (1 - k / 7))
    b.a *= sh[..., None]
    return b, 1.0


def pantile(n=512, M=2.4, seed=16):
    """Fife pantiles: a deep S across, a lap every foot or so."""
    r = np.random.default_rng(seed)
    cols, rows = 10, 8
    px = M / n
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32) * px
    w, h = M / cols, M / rows
    ci, ri = np.floor(xx / w).astype(int), np.floor(yy / h).astype(int)
    t = xx / w - ci
    v = yy / h - ri
    prof = np.where(t < 0.62, np.sin(t / 0.62 * np.pi) * 0.034, -np.sin((t - 0.62) / 0.38 * np.pi) * 0.014)
    jit = r.normal(0, 1, (rows, cols, 3))[ri, ci]
    b = Blocks(n, M, 0, (0, 0, 0), 0.85, seed)
    dt = 0.5 * rock[::2, ::2] + 0.5 * sand[::2, ::2]
    b.h = (prof + 0.016 * (1 - v) + jit[..., 0] * 0.0014 + (dt.mean(2) - 1) * 0.004).astype(np.float32)
    base = np.array([0.36, 0.125, 0.062]) * np.exp(jit[..., 1] * 0.17)[..., None] * np.stack([1 + 0 * t, 1 + jit[..., 2] * 0.09, 1 + jit[..., 2] * 0.12], -1)
    shade = (0.45 + 0.55 * smooth(-0.012, 0.012, prof)) * (0.35 + 0.65 * smooth(0, 0.07, v))
    b.a = (base * (0.6 + 0.4 * dt) * shade[..., None]).astype(np.float32)
    dirt = smooth(0.3, 1.8, noise(n, 1.6, 1, 40, seed + 1))
    b.a = b.a * (1 - 0.55 * dirt)[..., None] + np.array([0.07, 0.066, 0.05]) * (0.55 * dirt * shade)[..., None]
    b.r[:] = 0.86
    return b, 0.7


def crag(n=1024, M=7.0, seed=18):
    """Castle rock: weathered basalt, lichened, from the mossy rock scan."""
    a = lin(np.asarray(Image.open(f'{S}/mossy_rock_2k_jpg/mossy_rock_diff_2k.jpg').convert('RGB').resize((n, n), Image.LANCZOS), np.float32) / 255)
    dp = np.asarray(Image.open(f'{S}/mossy_rock_2k_jpg/mossy_rock_disp_2k.jpg').convert('L').resize((n, n), Image.LANCZOS), np.float32) / 255
    ao = np.asarray(Image.open(f'{S}/mossy_rock_2k_jpg/mossy_rock_ao_2k.jpg').convert('L').resize((n, n), Image.LANCZOS), np.float32) / 255
    b = Blocks(n, M, 0, (0, 0, 0), 0.92, seed)
    lum = a.mean(2, keepdims=True)
    c = lum + (a - lum) * 0.5  # greyer than the scan's lichen
    c = c * np.array([1.05, 1.0, 0.92])
    # broken faces: the nearest of a scatter of tilted planes, squashed so the beds run roughly level
    r = np.random.default_rng(seed)
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32) / n
    wx, wy = noise(n, 1.9, 1, 60, seed + 1) * 0.012, noise(n, 1.9, 1, 60, seed + 2) * 0.012
    X, Y = xx + wx, yy + wy

    def facets(cnt, sx, sy, amp, sd):
        q = np.random.default_rng(sd)
        px, py = q.random(cnt), q.random(cnt)
        gx, gy, h0 = q.normal(0, 1, cnt), q.normal(0, 1, cnt), q.normal(0, 1, cnt)
        d1 = np.full((n, n), 9.0, np.float32)
        d2 = np.full((n, n), 9.0, np.float32)
        h = np.zeros((n, n), np.float32)
        for i in range(cnt):
            dx = (X - px[i] + 0.5) % 1 - 0.5
            dy = (Y - py[i] + 0.5) % 1 - 0.5
            d = np.hypot(dx * sx, dy * sy)
            m = d < d1
            d2 = np.where(m, d1, np.minimum(d2, d))
            h = np.where(m, h0[i] * 0.6 + (gx[i] * dx * sx + gy[i] * dy * sy) * 3.0 * cnt ** 0.5 * 0.16, h)
            d1 = np.where(m, d, d1)
        return h * amp, d2 - d1

    h1, e1 = facets(26, 1.0, 1.7, 0.075, seed + 3)
    h2, e2 = facets(170, 1.0, 1.5, 0.026, seed + 4)
    gap = smooth(0.0, 0.02, e1) * 0.75 + 0.25
    gap2 = smooth(0.0, 0.008, e2) * 0.35 + 0.65
    b.h = (dp * 0.05 + h1 + h2 + (rockL - 1) * 0.02 - (1 - gap) * 0.05 - (1 - gap2) * 0.02).astype(np.float32)
    tone = np.exp(h1 * 2.2 + h2 * 5.0)
    b.a = (c * (0.5 + 0.5 * ao)[..., None] * (0.72 + 0.28 * rock) * (tone * (0.62 + 0.38 * gap) * (0.75 + 0.25 * gap2))[..., None] * 0.95).astype(np.float32)
    b.a *= np.clip(hollow(b.h, b.px, reach=(0.03, 0.1, 0), k=(2, 2, 0)) if False else hollow(b.h, b.px, reach=(0.03, 0.1, 0.3), k=(2, 1.6, 0)), 0.4, 1)[..., None]
    return b, 0.62


MAKE = dict(setts=setts, asphalt=asphalt, paving=paving, kerb=kerb, slate=slate, pantile=pantile, crag=crag)
if __name__ == '__main__':
    for name, make in MAKE.items():
        if ONLY and name not in ONLY:
            continue
        b, k = make()
        a, h = b.a, b.h
        if name == 'kerb':  # only a strip of it is needed
            a, h, b.r = a[:, :128], h[:, :128], b.r[:, :128]
        save(OUT, name, a, h, b.px, np.clip(b.r, 0, 1), k, q=(78, 62))
        Image.fromarray((relit(a, h, b.px, k=k) * 255).astype(np.uint8)).save(f'/tmp/claude-0/s/035560470191/scratchpad/texout/{name}.png')
