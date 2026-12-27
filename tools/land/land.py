"""
The country round about: real ground, real parks and paths and trees, bent to fit the game's streets.

    python3 land.py <ref dir> <game_route.json> <out dir> [royalmile|diversion]

The reference folder holds (see README.md): dtm2m.npy (laser-scan ground, 2 m, OSGB), far60.npy (coarse
heights for miles around), route.json (the real streets walked by warp.py), roads.pkl and the Overture
Maps extracts ov_land_use, ov_land and ov_water. Writes <course>.land: see `pack`.
"""
import json
import pickle
import struct
import sys
import zlib
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import binary_opening, gaussian_filter, map_coordinates, maximum_filter
from scipy.spatial import cKDTree
from warp import Warp

REF, ROUTE, OUT = sys.argv[1:4]
COURSES = sys.argv[4:] or ['royalmile', 'diversion']
# heights grid: 513 x 513 posts, 3 m apart. (z0, x0) is its low corner.
N, STEP = 513, 3.0
BOX = {'royalmile': (-460.0, -760.0), 'diversion': (-520.0, -420.0)}
MASK, MSTEP = 1024, 1.5
ALPHA = 0.54  # hills, against their real height
# laser scan crop
LX0, LY1, LS = 321000.0, 679900.0, 2.0
FX0, FY1, FS = 296000.0, 714000.0, 60.0


def sample(a, x0, y1, s, r, order=1, fill=np.nan):
    return map_coordinates(a, [(y1 - r[:, 1]) / s - 0.5, (r[:, 0] - x0) / s - 0.5], order=order, mode='constant', cval=fill)


class Real:
    def __init__(self):
        d = np.load(f'{REF}/dtm2m.npy')
        self.far = np.maximum(np.load(f'{REF}/far60.npy'), -4)
        hole = np.isnan(d)
        self.dtm = np.where(hole, 0, d)
        self.have = (~hole).astype(np.float32)
        self.blurred = {}

    def height(self, r, blur=0.0):
        """Metres above the sea; the sea itself comes out below zero."""
        if blur not in self.blurred:
            d, k = (gaussian_filter(self.dtm, blur / LS), gaussian_filter(self.have, blur / LS)) if blur else (self.dtm, self.have)
            self.blurred[blur] = (d / np.maximum(k, 1e-3), k)
        d, k = self.blurred[blur]
        a, w = sample(d, LX0, LY1, LS, r, fill=0), sample(k, LX0, LY1, LS, r, fill=0)
        f = sample(self.far, FX0, FY1, FS, r, fill=0)
        w = np.clip(w * 1.6 - 0.5, 0, 1)
        return a * w + f * (1 - w)


# ------------------------------------------------------------------ what's on the ground
GRASS = {'grass', 'park', 'garden', 'pitch', 'recreation_ground', 'meadow', 'cemetery', 'grave_yard', 'golf_course', 'fairway', 'green', 'tee', 'allotments', 'nature_reserve', 'orchard', 'grassland', 'heath',
         'scrub', 'wood', 'forest', 'shrubbery', 'shrub', 'flowerbed', 'wetland', 'playground'}
WOOD = {'wood', 'forest', 'scrub', 'shrubbery', 'shrub'}
WIDTH = {'motorway': 16, 'trunk': 15, 'primary': 14, 'secondary': 13, 'tertiary': 12, 'residential': 10, 'unclassified': 10, 'living_street': 8, 'service': 5, 'pedestrian': 7, 'footway': 3.2, 'path': 2.4, 'steps': 3,
         'cycleway': 3, 'track': 4, 'bridleway': 3}


def cover():
    """Rasters of the real city, 2 m to a pixel, on the laser scan's grid."""
    import pyarrow.parquet as pq
    import shapely
    import shapely.wkb
    from pyproj import Transformer
    T = Transformer.from_crs(4326, 27700, always_xy=True)
    h, w = np.load(f'{REF}/dtm2m.npy', mmap_mode='r').shape
    im = {k: Image.new('L', (w, h), 0) for k in ('grass', 'wood', 'paved', 'rail', 'water', 'rock')}
    dr = {k: ImageDraw.Draw(v) for k, v in im.items()}
    px = lambda a: [((x - LX0) / LS, (LY1 - y) / LS) for x, y in a]

    def poly(k, g, v=255):
        for p in getattr(g, 'geoms', [g]):
            if p.geom_type == 'Polygon':
                dr[k].polygon(px(p.exterior.coords), fill=v)
                for hole in p.interiors:
                    dr[k].polygon(px(hole.coords), fill=0)

    tf = lambda g: shapely.transform(g, lambda a: np.column_stack(T.transform(a[:, 0], a[:, 1])))
    trees = []
    uses = []
    for f in ('ov_land_use', 'ov_land', 'ov_water'):
        for r in pq.read_table(f'{REF}/{f}.parquet').to_pylist():
            g = tf(shapely.wkb.loads(r['geometry']))
            c = r['class']
            if c == 'tree' and g.geom_type == 'Point':
                t = dict(r['source_tags'] or [])
                trees.append((g.x, g.y, 1 if t.get('leaf_type') == 'needleleaved' or t.get('leaf_cycle') == 'evergreen' else 0))
            else:
                uses.append((f, c, g))
    for f, c, g in sorted(uses, key=lambda u: -u[2].area):
        if f == 'ov_water':
            poly('water', g if g.area else g.buffer(2))
            continue
        if c in GRASS:
            poly('grass', g if g.area else g.buffer(2))
        elif g.area and c in ('pedestrian', 'plaza', 'commercial', 'retail', 'industrial', 'school', 'construction', 'residential', 'university', 'railway'):
            poly('grass', g, 0)
        if c in WOOD:
            poly('wood', g if g.area else g.buffer(3))
        if c in ('cliff', 'bare_rock', 'rock', 'scree', 'stone'):
            poly('rock', g.buffer(5 if c == 'cliff' else 0.5))
    for r in pq.read_table(f'{REF}/ov_segment.parquet', columns=['subtype', 'class', 'geometry', 'rail_flags']).to_pylist():
        if r['subtype'] == 'rail' and r['class'] not in ('tram', 'subway', 'unknown') and not any('is_tunnel' in (f['values'] or []) for f in (r['rail_flags'] or [])):
            dr['rail'].line(px(tf(shapely.wkb.loads(r['geometry'])).coords), fill=255, width=2)
    for r in pickle.load(open(f'{REF}/roads.pkl', 'rb')):
        if any((lv.get('value') or 0) < 0 for lv in (r['level'] or [])):
            continue
        wd = WIDTH.get(r['cls'], 0)
        if wd:
            dr['paved'].line(px(r['g'].coords), fill=255 if wd > 4.5 else 200, width=max(1, round(wd / LS)), joint='curve')
    return {k: np.asarray(v).astype(np.float32) / 255 for k, v in im.items()}, crowns(np.array(trees))


def crowns(listed):
    """Every tree the laser scan saw: tops of the canopy, with buildings, walls and anything on the roads left out. e, n, height, evergreen."""
    d, s = np.load(f'{REF}/dtm1m.npy').astype(np.float32), np.load(f'{REF}/dsm1m.npy').astype(np.float32)
    x0, y1 = 324000, 677500
    c = np.nan_to_num(s - d)
    im = Image.new('L', c.shape[::-1], 0)
    dr = ImageDraw.Draw(im)
    for b in pickle.load(open(f'{REF}/bld.pkl', 'rb')):
        for g in getattr(b['g'], 'geoms', [b['g']]):
            q = [((x - x0), (y1 - y)) for x, y in g.exterior.coords]
            dr.polygon(q, fill=255)
            dr.line(q + q[:1], fill=255, width=4)
    for r in pickle.load(open(f'{REF}/roads.pkl', 'rb')):
        if WIDTH.get(r['cls'], 0) > 6:
            dr.line([((x - x0), (y1 - y)) for x, y in r['g'].coords], fill=255, width=8)
    c[np.asarray(im) > 0] = 0
    # walls and railings are thin; crowns aren't
    fat = binary_opening(c > 2.2, np.ones((3, 3)), iterations=1)
    fat = binary_opening(fat, np.hypot(*np.mgrid[-2:3, -2:3]) < 2.3)
    c = gaussian_filter(np.where(fat, c, 0), 0.9)
    top = np.zeros(c.shape, bool)
    for lo, hi, w in ((2.4, 6, 5), (6, 12, 7), (12, 40, 9)):
        top |= (c == maximum_filter(c, w)) & (c >= lo) & (c < hi)
    i, j = np.where(top)
    e, n, h = x0 + j + 0.5, y1 - i - 0.5, c[i, j] * 1.08
    near, k = cKDTree(listed[:, :2]).query(np.stack([e, n], -1))
    rng = np.random.default_rng(5)
    green = np.where(near < 6, listed[k, 2], rng.random(len(e)) < 0.1)
    print('crowns in the scan', len(e), 'against', len(listed), 'on the map')
    # and from the map alone, what lies beyond the scan
    out = (listed[:, 0] < x0) | (listed[:, 0] > x0 + 3500) | (listed[:, 1] > y1) | (listed[:, 1] < y1 - 5000)
    far = np.column_stack([listed[out], np.full(out.sum(), 9.0)])[:, [0, 1, 3, 2]]
    return np.concatenate([np.stack([e, n, h, green], -1), far])


# ------------------------------------------------------------------ one course
def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# where the street has no houses along it, and the land comes right up to its edge: (from, to, side)
def open_sides(course, marks):
    if course == 'royalmile':
        return [(-60, 6, 1), (-60, 6, -1), (572, 700, 1), (572, 700, -1)]
    m = marks
    return [(-60, 6, 1), (-60, 6, -1), (m['westport'] + 5, m['princes'] - 1, 1), (m['princes'] - 1, m['princes'] + 408, 1), (m['leithst'] + 12, m['leithst'] + 58, -1), (m['starbank'] + 6, 9999, 1), (m['seawall'] - 6, 9999, -1)]


def course(name, real, cov, trees):
    w = Warp(name, ROUTE, f'{REF}/route.json')
    marks = json.load(open(ROUTE))[name]['marks']
    z0, x0 = BOX[name]
    v, r, j = w.grid(z0, x0, N, N, STEP)
    scale = np.hypot(j[:, 0], j[:, 1])
    raw = real.height(r, 3.0)
    H = ALPHA * raw + w.height_shift(v, ALPHA)
    # the castle's rock moves in one piece
    ck, cw = w.castle.p, w.castle.weight(v)
    on = cw > 0
    H[on] = H[on] * (1 - cw[on]) + cw[on] * (ck['y'] + ck['kv'] * (real.height(w.castle.to_real(v[on]), 1.2) - ck['h']))
    sea_level = float(np.mean(w.game_h - ALPHA * w.real_h))
    if name == 'diversion':
        end = w.route[-1]
        sea_level = end[3] - 5.5
    # the shore: real sea is at 0 m; ease the ground down to the game's own waterline
    H = np.where(raw < 1.2, np.minimum(H, sea_level - 1.5), H)
    # ---- meet the route: tucked under the road and the houses, up to the pavement's edge where it's open
    u, s, i = w.across(v)
    side = np.where(u >= 0, 1, -1)
    c = w.route
    edge = np.where(side > 0, c[i, 6], c[i, 5])
    base = np.interp(s, c[:, 0], c[:, 3])
    d = np.abs(u) - edge
    opened = np.zeros(len(v), bool)
    for a, b, sd in open_sides(name, marks):
        opened |= (s >= a) & (s <= b) & (side == sd)
    bank = base - 0.45
    k = smooth(3.5, 16, d)
    Ho = np.where(d < 1.5, base - 1.3, bank * (1 - k) + H * k)
    k = smooth(15, 34, d)
    Hb = np.where(d < 15, base - 1.6, (base - 1.6) * (1 - k) + np.minimum(H, base + 6) * k)
    H = np.where(d < 60, np.where(opened, Ho, Hb), H)
    # ease the bank away from the railings, so there's no crease along it
    H = H.reshape(N, N)
    round_ = smooth(1.5, 5, d.reshape(N, N)) * (1 - smooth(20, 34, d.reshape(N, N))) * opened.reshape(N, N)
    lift = np.where((d > 1.5) | ~opened, H.ravel(), bank).reshape(N, N)
    H = (H * (1 - round_) + gaussian_filter(lift, 1.7) * round_).ravel()
    # side streets, and the houses along them
    for st in w.streets:
        dz, dx = v[:, 0] - st['oz'], v[:, 1] - st['ox']
        along = dz * st['dz'] + dx * st['dx']
        off = np.abs(dz * st['dx'] - dx * st['dz'])
        L = st['len']
        near = (off < st['w'] + 26) & (along > -4) & (along < L + 26)
        g = st['h0'] - st['grade'] * np.clip(along, 0, L) - 1.6
        k = np.maximum(smooth(st['w'] + 10, st['w'] + 26, off), smooth(L + 1, L + 24, along))
        # past the end the street carries on, so come up to just under it
        g += 1.35 * smooth(L - 2, L + 2, along) * (1 - smooth(st['w'], st['w'] + 4, off))
        H = np.where(near & (d > 0), g * (1 - k) + np.minimum(H, st['h0'] + 8) * k, H)
    H = H.reshape(N, N)
    # where one street's influence hands over to another's, ease the step between them
    S2, D2 = s.reshape(N, N), d.reshape(N, N)
    jump = np.zeros((N, N))
    for ax in (0, 1):
        q = (np.abs(np.diff(S2, axis=ax)) > 25) & (np.minimum(*(np.take(D2, range(o, N - 1 + o), axis=ax) for o in (0, 1))) < 40)
        pad = [(0, 0), (0, 0)]
        for o in (0, 1):
            pad[ax] = (o, 1 - o)
            jump = np.maximum(jump, np.pad(q, pad))
    band = np.clip(gaussian_filter(jump, 3.5) * 9, 0, 1) * smooth(2, 9, D2)
    free = (D2 > 1.5).astype(float)
    H = H * (1 - band) + band * gaussian_filter(H * free, 3) / np.maximum(gaussian_filter(free, 3), 0.05)
    # whatever that did, the ground stays under the streets and the fronts of the houses along them, or it comes up through the paving
    H = H.ravel()
    H = np.where(~opened & (d < 7), np.minimum(H, base - 1.3), H)
    for st in w.streets:
        dz, dx = v[:, 0] - st['oz'], v[:, 1] - st['ox']
        along = dz * st['dz'] + dx * st['dx']
        under = (np.abs(dz * st['dx'] - dx * st['dz']) < st['w'] + 5) & (along > -4) & (along < st['len'] - 2) & (d > 0)
        H = np.where(under, np.minimum(H, st['h0'] - st['grade'] * np.clip(along, 0, None) - 1.3), H)
    H = H.reshape(N, N)

    # ---- what grows on it
    mv = np.stack(np.meshgrid(z0 + (np.arange(MASK) + 0.5) * MSTEP, x0 + (np.arange(MASK) + 0.5) * MSTEP, indexing='ij'), -1).reshape(-1, 2)
    mr, mj = w.to_real(mv)
    m = {k: sample(gaussian_filter(a, 0.8), LX0, LY1, LS, mr, fill=0) for k, a in cov.items()}
    if name == 'diversion':
        # under the castle rock the street's been pulled in, over what are really yards: turf there, right up to the wall
        a, b = c[(c[:, 0] >= marks['westport'] + 5) & (c[:, 0] <= marks['princes'] - 1)], 55
        at = np.where((mv[:, 0] > a[:, 1].min() - b) & (mv[:, 0] < a[:, 1].max() + b) & (mv[:, 1] > a[:, 2].min() - b) & (mv[:, 1] < a[:, 2].max() + b))[0]
        for part in np.array_split(at, max(1, len(at) // 200000)):
            pu, ps, pi = w.across(mv[part])
            pd = pu - c[pi, 6]
            k = smooth(-1, 1, pd) * (1 - smooth(34, 50, pd)) * (ps >= marks['westport'] + 5) * (ps <= marks['princes'] - 1)
            m['grass'][part] = np.maximum(m['grass'][part], k)
            m['paved'][part] *= 1 - k * smooth(0.8, 0.95, m['paved'][part])
            m['paved'][part] *= 1 - k * (1 - smooth(3, 9, pd))
    outside = (mr[:, 0] < 323000) | (mr[:, 0] > 328800) | (mr[:, 1] < 672100) | (mr[:, 1] > 677800)
    rgba = np.stack([np.where(outside, 0.55, m['grass']), np.maximum(m['wood'], m['rock'] * 0.0), m['paved'], np.maximum(m['rail'], 0)], -1)
    mask = (np.clip(rgba, 0, 1) * 255).astype(np.uint8).reshape(MASK, MASK, 4)

    # ---- trees, where they really stand
    tr = trees[(trees[:, 0] > r[:, 0].min()) & (trees[:, 0] < r[:, 0].max()) & (trees[:, 1] > r[:, 1].min()) & (trees[:, 1] < r[:, 1].max())]
    tg, tj, err = w.to_game(tr[:, :2])
    keep = (err < 2) & (tg[:, 0] > z0 + 9) & (tg[:, 0] < z0 + (N - 4) * STEP) & (tg[:, 1] > x0 + 9) & (tg[:, 1] < x0 + (N - 4) * STEP)
    tr, tg, tj = tr[keep], tg[keep], tj[keep]
    tall = np.clip(tr[:, 2], 2.4, 31)
    tu, ts, ti = w.across(tg)
    te = np.where(tu >= 0, c[ti, 6], c[ti, 5])
    td = np.abs(tu) - te
    topen = np.zeros(len(tg), bool)
    for a, b, sd in open_sides(name, marks):
        topen |= (ts >= a) & (ts <= b) & (np.where(tu >= 0, 1, -1) == sd)
    ok = (td > 26) | (topen & (td > 3))
    for st in w.streets:
        dz, dx = tg[:, 0] - st['oz'], tg[:, 1] - st['ox']
        ok &= ~((np.abs(dz * st['dx'] - dx * st['dz']) < st['w'] + 14) & (dz * st['dz'] + dx * st['dx'] > -4) & (dz * st['dz'] + dx * st['dx'] < st['len'] + 4))
    # far off, one in a few will do
    rng = np.random.default_rng(9)
    ok &= rng.random(len(tg)) < np.clip(1.25 - np.abs(td) / 420, 0.22, 1)
    tree = np.stack([tg[ok, 0], tg[ok, 1], tall[ok], tr[ok, 3], np.abs(td[ok])], -1)

    # ---- the hills all round, seen from the middle of the course: rings, further apart as they go
    AZ, RI = 360, 30
    mid = np.array([np.mean([c[:, 2].min(), c[:, 2].max()]), np.mean([c[:, 1].min(), c[:, 1].max()])])
    az = np.arange(AZ) / AZ * 2 * np.pi
    rad = 640 * (2300 / 640) ** (np.arange(RI) / (RI - 1))
    # real distance grows faster than the game's
    k0 = float(np.median(scale))
    rr = np.where(rad < 760, rad, 760 * np.exp((rad - 760) / 760 * 1.25)) * k0
    dirs = np.stack([np.cos(az), np.sin(az)], -1)
    ringp = (mid[None, None] + dirs[None] * rad[:, None, None]).reshape(-1, 2)
    near_r, _ = w.to_real(ringp)
    centre, cj = w.to_real(mid[None])
    fj, _ = w.to_real(mid[None] + dirs * 900)
    dreal = fj - centre
    dreal /= np.hypot(*dreal.T)[:, None]
    far_r = (centre[None] + dreal[None] * rr[:, None, None]).reshape(-1, 2)
    t = smooth(760, 1100, np.repeat(rad, AZ))[:, None]
    pos = near_r * (1 - t) + far_r * t
    hh = real.height(pos, 3.0)
    sq = np.repeat(rad * k0 / rr, AZ)  # shrink with the distance, so each hill stands as high as it looks
    eye = 40.0
    base_far = float(np.median(H[N // 2 - 60:N // 2 + 60, N // 2 - 60:N // 2 + 60]))
    ring = np.where(hh < 0.5, -40.0, (hh * ALPHA + float(np.mean(w.game_h - ALPHA * w.real_h)) - eye) * sq * 1.15 + eye)
    ring = ring.reshape(RI, AZ)
    print(name, 'scale', np.percentile(scale, [5, 50, 95]).round(2), 'heights', np.nanmin(H).round(1), np.nanmax(H).round(1), 'trees', len(tree), 'sea', sea_level)
    return dict(H=H, mask=mask, tree=tree, ring=ring, rad=rad, mid=mid, w=w, sea=sea_level)


def pack(path, name, o):
    """Deflated: uint32 length of a JSON header, the header, then each array it lists, one after another."""
    q = lambda a, s: np.round(a / s).astype('<i2')
    H = q(o['H'], 0.02)
    dh = H.copy()
    dh[:, 1:] = H[:, 1:] - H[:, :-1]
    dh[1:, 0] = H[1:, 0] - H[:-1, 0]
    split = lambda a: np.frombuffer(np.frombuffer(a.astype('<i2').tobytes(), np.uint8).reshape(-1, 2).T.tobytes(), np.uint8)
    t = o['tree']
    t = t[np.lexsort((t[:, 1] // 40, t[:, 0] // 40))]
    parts = {
        'h': split(dh),
        'ring': split(q(o['ring'], 0.05)),
        'tree': split(np.stack([q(t[:, 0], 0.05), q(t[:, 1], 0.05)], -1)),
        'tall': np.clip(t[:, 2] * 8, 0, 254).astype(np.uint8) // 2 * 2 + t[:, 3].astype(np.uint8),
    }
    head = dict(n=N, step=STEP, z0=BOX[name][0], x0=BOX[name][1], trees=len(t), rings=o['ring'].shape, rad=[round(float(x), 1) for x in o['rad']], mid=[float(x) for x in o['mid']], sea=o['sea'],
                parts=[[k, int(a.size)] for k, a in parts.items()])
    hj = json.dumps(head).encode()
    blob = struct.pack('<I', len(hj)) + hj + b''.join(a.tobytes() for a in parts.values())
    z = zlib.compress(blob, 9)
    open(path, 'wb').write(z)
    print(path, len(blob), '->', len(z))


if __name__ == '__main__':
    real = Real()
    cov, trees = cover()
    for name in COURSES:
        o = course(name, real, cov, trees)
        pack(f'{OUT}/{name}.land', name, o)
        Image.fromarray(o['mask'][..., :3]).save(f'{OUT}/{name}_cover.webp', quality=82, method=6)
        np.save(f'{REF}/{name}_H.npy', o['H'])
        np.save(f'{REF}/{name}_mask.npy', o['mask'])
