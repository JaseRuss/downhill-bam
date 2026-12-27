"""
The rest of the city: every real building near the course, off the streets that are driven down.

    python3 far.py <ref dir> <game_route.json> <out dir> [course ...] [seen=<file>]

Footprints come from the map. Roofs are worked out from the laser scan: which way they slope, how high
the eaves and the ridge are, which walls are shared. Each building is cut into convex pieces, turned
and scaled to fit the game's shortened map (about 0.45 of its real size, which also sets it further
back than it is), and packed as a few dozen bytes. `seen` lists the pieces that can be seen from the
street, as found by tools/land/seen.cjs; without it, everything's kept. Writes <course>.far.
"""
import json
import pickle
import struct
import sys
import zlib
import numpy as np
import shapely
from shapely import affinity
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import split
from shapely.strtree import STRtree
from scipy.ndimage import gaussian_filter, map_coordinates, median_filter
from marks import MARKS, PLOTS
from warp import Warp

REF, ROUTE, OUT = sys.argv[1:4]
ARGS = sys.argv[4:]
SEEN = [a[5:] for a in ARGS if a.startswith('seen=')]
COURSES = [a for a in ARGS if '=' not in a] or ['royalmile', 'diversion']
BOX = {'royalmile': (-460.0, -760.0), 'diversion': (-520.0, -420.0)}
N, STEP = 513, 3.0
X0, Y1 = 324000, 677500
LEAST = 0.42  # nothing's drawn smaller than this
REACH = 430

SKIP = {'shed', 'garage', 'garages', 'greenhouse', 'kiosk', 'shelter', 'hut', 'toilets', 'roof', 'houseboat', 'service', 'carport', 'bridge', 'grandstand'}
# built by hand in the game, or standing on the course itself
BYHAND = {'Scott Monument', 'Royal Scottish Academy', 'National Gallery', 'Balmoral Hotel', 'Nelson Monument', 'Burns Monument', 'Dugald Stewart Monument', 'National Monument of Scotland', 'Tron Kirk',
          "St Giles' Cathedral", 'Palace of Holyroodhouse', 'Holyrood Abbey', 'Edinburgh Waverley', 'Waverley Market', 'City Observatory', 'The Hub'}

STYLE = dict(rubble=0, ashlar=1, modern=2, harl=3, church=4, castle=5, brick=6, glass=7)


def style(q, e, n):
    c, m, name = q['cls'], q['mat'], (q['name'] or '')
    if c in ('church', 'cathedral', 'chapel') or 'Kirk' in name or 'Church' in name:
        return STYLE['church']
    if m == 'plaster':
        return STYLE['harl']
    if m == 'brick':
        return STYLE['brick']
    if m in ('glass', 'metal') or name in ('Omni Centre', 'Waverley Court', 'Parliament Building', 'Dynamic Earth'):
        return STYLE['glass']
    if c in ('office', 'retail', 'commercial', 'parking', 'dormitory', 'sports_centre', 'warehouse', 'industrial', 'supermarket') and m != 'stone' and q['g'].area > 700:
        return STYLE['modern']
    # the New Town and the Princes Street side are dressed stone, the Old Town rougher
    old = 673300 < n < 673900 and 325250 < e < 326950
    return STYLE['rubble'] if old or n < 673500 else STYLE['ashlar']


class Scan:
    def __init__(self):
        self.g = np.load(f'{REF}/dtm1m.npy').astype(np.float32)
        s = np.load(f'{REF}/dsm1m.npy').astype(np.float32)
        self.s = np.where(np.isnan(s), self.g, s)
        self.m = median_filter(np.nan_to_num(self.s), 3)
        self.gy, self.gx = np.gradient(gaussian_filter(self.m, 0.7))

    def at(self, a, e, n, order=1):
        return map_coordinates(a, [Y1 - np.asarray(n) - 0.5, np.asarray(e) - X0 - 0.5], order=order, mode='nearest')

    def cells(self, p):
        """Middles of the 1 m squares inside a polygon."""
        x0, y0, x1, y1 = p.bounds
        e, n = np.meshgrid(np.arange(np.floor(x0), x1) + 0.5, np.arange(np.floor(y0), y1) + 0.5)
        k = shapely.contains_xy(p, e.ravel(), n.ravel())
        return e.ravel()[k], n.ravel()[k]


def ring(p):
    a = np.array(shapely.geometry.polygon.orient(p, 1).exterior.coords)[:-1]
    # drop points that hardly turn
    keep = []
    for i in range(len(a)):
        u, v = a[i] - a[i - 1], a[(i + 1) % len(a)] - a[i]
        c = (u[0] * v[1] - u[1] * v[0]) / (np.hypot(*u) * np.hypot(*v) + 1e-9)
        if abs(c) > 0.09 or (u @ v) < 0:
            keep.append(i)
    return a[keep] if len(keep) >= 3 else a


def cuts(p, depth=0):
    """Into convex pieces, cutting where the cut's shortest."""
    a = ring(p)
    n = len(a)
    if n < 4 or depth > 7 or p.area < 24:
        return [p]
    best = None
    for i in range(n):
        u, v = a[i] - a[i - 1], a[(i + 1) % n] - a[i]
        lu, lv = np.hypot(*u), np.hypot(*v)
        turn = (u[0] * v[1] - u[1] * v[0]) / (lu * lv + 1e-9)
        if turn > -0.16:
            continue
        for d in (u / lu, -v / lv):
            line = LineString([a[i] - d * 0.02, a[i] + d * 400])
            hit = line.intersection(p.exterior)
            pts = [np.array(g.coords[0]) for g in getattr(hit, 'geoms', [hit]) if g.geom_type == 'Point']
            pts = [q for q in pts if np.hypot(*(q - a[i])) > 0.3]
            if not pts:
                continue
            q = min(pts, key=lambda q: np.hypot(*(q - a[i])))
            l = np.hypot(*(q - a[i]))
            if best is None or l < best[0]:
                best = (l, LineString([a[i] - d * 0.05, q + d * 0.05]))
    if best is None:
        return [p]
    try:
        out = [g for g in split(p, best[1]).geoms if g.geom_type == 'Polygon']
    except Exception:
        return [p.convex_hull] if p.area / p.convex_hull.area > 0.8 else [p]
    out = [g for g in out if g.area > 3]
    if len(out) < 2:
        return [p]
    return [c for g in out for c in cuts(g, depth + 1)]


def measure(scan, q, tree, polys):
    """What a building's made of, in real metres: a list of pieces."""
    out = []
    for whole in getattr(q['g'], 'geoms', [q['g']]):
        p = whole.buffer(0).simplify(0.7)
        if p.geom_type != 'Polygon':
            p = max(p.geoms, key=lambda g: g.area)
        p = Polygon(p.exterior)
        if p.area < 26 or not p.is_valid:
            continue
        b = np.array(p.exterior.coords)
        gnd = scan.at(scan.g, b[:, 0], b[:, 1])
        ground, low = float(np.median(gnd)), float(gnd.min())
        near = [polys[i] for i in tree.query(p.buffer(1.2)) if polys[i] is not whole]
        side = shapely.union_all(near).buffer(0.9) if near else None
        for part in cuts(p):
            a = ring(part)
            if len(a) > 10:
                a = ring(part.simplify(1.2))
            if len(a) < 3 or len(a) > 12:
                continue
            e, n = scan.cells(part.buffer(-1.0) if part.buffer(-1.0).area > 8 else part)
            if len(e) < 4:
                continue
            i, j = (Y1 - n - 0.5).round().astype(int), (e - X0 - 0.5).round().astype(int)
            ok = (i > 0) & (j > 0) & (i < scan.s.shape[0] - 1) & (j < scan.s.shape[1] - 1)
            if ok.sum() < 4:
                continue
            i, j, e, n = i[ok], j[ok], e[ok], n[ok]
            z, gx, gy = scan.m[i, j] - ground, scan.gx[i, j], -scan.gy[i, j]
            if np.percentile(z, 60) < 2.2:
                continue
            sl = np.hypot(gx, gy)
            good = (sl > 0.32) & (sl < 2.0)
            flat = good.mean() < 0.34
            # which way it falls
            ax = np.array([(gx * gx - gy * gy)[good].sum(), (2 * gx * gy)[good].sum()]) / max(1e-6, (sl[good] ** 2).sum())
            how, ang = np.hypot(*ax), np.arctan2(ax[1], ax[0]) / 2
            fall = np.array([np.cos(ang), np.sin(ang)])
            edges = []
            for k in range(len(a)):
                p0, p1 = a[k], a[(k + 1) % len(a)]
                d = p1 - p0
                l = np.hypot(*d)
                nm = np.array([d[1], -d[0]]) / l
                mid = (p0 + p1) / 2 + nm * 0.15
                if p.buffer(-0.3).contains(Point(*(mid + nm * 0.4))):
                    kind = 3  # a cut: the roof runs on into the next piece
                elif side is not None and side.contains(Point(*mid)):
                    kind = 2  # shared with next door
                else:
                    kind = 0
                along = abs(nm @ fall)
                slopes = not flat and (along > 0.72 if how > 0.42 else True)
                if kind == 0 and not slopes and not flat:
                    kind = 1  # a gable
                if kind == 2 and slopes and along > 0.8:
                    kind = 4  # shared, but the roof still falls to it
                edges.append(kind)
            ridge = float(np.percentile(z, 90))
            if flat or not any(k in (0, 4) for k in edges):
                eave = ridge = float(np.percentile(z, 62))
                pitch = 0.0
            else:
                # how far in from the nearest eaves each spot is
                dist = np.full(len(e), 1e9)
                for k, kind in enumerate(edges):
                    if kind in (0, 4):
                        p0, p1 = a[k], a[(k + 1) % len(a)]
                        d = (p1 - p0) / np.hypot(*(p1 - p0))
                        dist = np.minimum(dist, d[0] * (n - p0[1]) - d[1] * (e - p0[0]))
                dist = np.maximum(dist, 0)
                pitch = float(np.clip(np.median(sl[good]), 0.55, 1.25))
                rim = dist < 3.2
                eave = float(np.median((z - pitch * dist)[rim])) if rim.sum() > 3 else ridge - pitch * dist.max()
                eave = float(np.clip(eave, 2.4, ridge - 0.4))
                ridge = min(ridge + 0.35, eave + pitch * float(dist.max()) + 0.3)
            out.append(dict(a=a, k=edges, eave=eave, ridge=ridge, pitch=pitch, ground=ground, low=low, whole=p))
    return out


def main(course, scan, blds, tree, polys):
    w = Warp(course, ROUTE, f'{REF}/route.json')
    z0, x0 = BOX[course]
    w.grid(z0, x0, N, N, STEP)
    H = np.load(f'{REF}/{course}_H.npy').reshape(N, N)
    land = lambda v: map_coordinates(H, [(v[:, 0] - z0) / STEP, (v[:, 1] - x0) / STEP], order=1, mode='nearest')
    c = w.route
    cen = np.array([[q['g'].centroid.x, q['g'].centroid.y] for q in blds])
    g, j, err = w.to_game(cen)
    u, s, i = w.across(g)
    edge = np.where(u >= 0, c[i, 6], c[i, 5])
    d = np.abs(u) - edge
    inside = (cen[:, 0] > X0 + 5) & (cen[:, 0] < X0 + 3495) & (cen[:, 1] < Y1 - 5) & (cen[:, 1] > Y1 - 4995)
    ok = (err < 2) & (d > 9) & (d < REACH) & inside & (g[:, 0] > z0 + 30) & (g[:, 0] < z0 + N * STEP - 30) & (g[:, 1] > x0 + 30) & (g[:, 1] < x0 + N * STEP - 30)
    ok &= np.array([q['cls'] not in SKIP and (q['name'] or '') not in BYHAND and q['g'].area > 40 for q in blds])
    idx = np.where(ok)[0]
    idx = idx[np.argsort(d[idx])]
    # the castle's built by hand (src/art/Castle.ts)
    rock = np.array([(e, n) for e, n in w.castle.FOOT]) + [324000, 672000]
    fort = Polygon(rock)
    idx = np.array([b for b in idx if not fort.contains(Point(*cen[b]))])
    # so are the landmarks in src/art/Skyline.ts: keep their ground clear
    for e, n, _, clear, where in MARKS.values():
        if clear and where in ('both', course):
            idx = idx[np.hypot(*(np.array([cen[b] for b in idx]) - (e + 324000, n + 672000)).T) > clear]
    for za, zb, xa, xb in PLOTS[course]:
        idx = np.array([b for b in idx if not (za - 5 < g[b, 0] < zb + 5 and xa - 5 < g[b, 1] < xb + 5)])
    # room to be kept: the street and the houses along it, side streets and theirs
    keep = [LineString(np.stack([c[:, 2], c[:, 1]], -1)).buffer(0.1)]
    taken, boxes, out, bid = [], [], [], 0
    streets = []
    for st in w.streets:
        o, dr = np.array([st['oz'], st['ox']]), np.array([st['dz'], st['dx']])
        streets.append(LineString([o - dr * 3, o + dr * (st['len'] + 60)]).buffer(st['w'] + 1.0, cap_style='flat'))
    way = shapely.union_all(streets)
    shapely.prepare(way)
    route = LineString(np.stack([c[:, 2], c[:, 1]], -1))
    shapely.prepare(route)
    placed = STRtree([])
    n_small = 0
    grid = {}
    for bi in idx:
        q = blds[bi]
        k = 1 / np.hypot(*j[bi])
        ks = max(k * 1.03, LEAST)
        rot = np.arctan2(j[bi][1], j[bi][0])  # real = R(rot) x scale x game, so game = R(-rot)
        cr, sr = np.cos(-rot), np.sin(-rot)
        R = np.array([[cr, -sr], [sr, cr]])
        foot = Polygon(q['g'].geoms[0].exterior if q['g'].geom_type == 'MultiPolygon' else q['g'].exterior).simplify(1.0)
        if not foot.is_valid:
            foot = foot.buffer(0)
            if foot.geom_type != 'Polygon':
                continue
        f = Polygon((np.array(foot.exterior.coords) - cen[bi]) @ R.T * ks + g[bi])
        if not f.is_valid:
            continue
        # not on the street, nor in somebody's way
        e_ = c[i[bi], 6] if u[bi] >= 0 else c[i[bi], 5]
        if f.distance(route) < e_ + 7 or f.intersects(way):
            continue
        if ks > k * 1.2:
            # squeezed together here, so not everything fits
            hit = False
            x_0, y_0, x_1, y_1 = f.bounds
            cells = [(a, b) for a in range(int(x_0 // 25), int(x_1 // 25) + 1) for b in range(int(y_0 // 25), int(y_1 // 25) + 1)]
            seen = set()
            for cl in cells:
                for m in grid.get(cl, ()):
                    if m not in seen:
                        seen.add(m)
                        if taken[m].intersection(f).area > 0.14 * min(f.area, taken[m].area):
                            hit = True
                            break
                if hit:
                    break
            if hit:
                n_small += 1
                continue
            for cl in cells:
                grid.setdefault(cl, []).append(len(taken))
            taken.append(f)
        parts = measure(scan, q, tree, polys)
        if not parts:
            continue
        sty = style(q, *cen[bi])
        for p in parts:
            v = (p['a'] - cen[bi]) @ R.T * ks + g[bi]
            gl = land(v)
            y = float(np.median(gl))
            out.append(dict(v=v, k=p['k'], base=float(min(gl.min(), y - (p['ground'] - p['low']) * ks)) - 0.6, y=y, eave=p['eave'] * ks, ridge=p['ridge'] * ks, pitch=p['pitch'], ks=ks, style=sty, b=bid, name=q['name'],
                            fl=q['nf'] or 0))
        bid += 1
    print(course, 'buildings', bid, 'pieces', len(out), 'squeezed out', n_small, 'corners', sum(len(o['v']) for o in out))
    return out


def pack(course, parts):
    if SEEN:
        want = set(json.load(open(SEEN[0].replace('COURSE', course))))
        parts = [p for i, p in enumerate(parts) if i in want]
        print('  seen', len(parts))
    pickle.dump(parts, open(f'{REF}/{course}_far.pkl', 'wb'))
    n = np.array([len(p['v']) for p in parts], np.uint8)
    xy = np.round(np.concatenate([p['v'] for p in parts]) / 0.05).astype(np.int16)
    kinds = np.concatenate([np.array(p['k'], np.uint8) for p in parts])
    hs = np.array([[p['base'], p['y'], p['y'] + p['eave'], p['y'] + p['ridge']] for p in parts])
    hs = np.round(hs / 0.02).astype(np.int16)
    b8 = np.array([[round(p['pitch'] * 100), round(p['ks'] * 200), p['style'], p['b'] * 37 % 251, min(30, int(p['fl']))] for p in parts], np.uint8)

    def split16(a):
        a = a.astype(np.uint16)
        return (a & 255).astype(np.uint8).T.tobytes() + (a >> 8).astype(np.uint8).T.tobytes()
    chunks = [('n', n.tobytes()), ('v', split16(xy)), ('k', kinds.tobytes()), ('h', split16(hs)), ('b', b8.T.tobytes())]
    head = json.dumps(dict(count=len(parts), corners=int(n.sum()), parts=[(k, len(b)) for k, b in chunks])).encode()
    head += b' ' * (-len(head) % 4)
    raw = struct.pack('<I', len(head)) + head + b''.join(b for _, b in chunks)
    z = zlib.compress(raw, 9)
    open(f'{OUT}/{course}.far', 'wb').write(z)
    print('  ', len(raw), '->', len(z))


if __name__ == '__main__':
    blds = pickle.load(open(f'{REF}/bld.pkl', 'rb'))
    polys = [g for q in blds for g in getattr(q['g'], 'geoms', [q['g']])]
    tree = STRtree(polys)
    scan = Scan()
    for course in COURSES:
        pack(course, main(course, scan, blds, tree, polys))
