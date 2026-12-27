"""
Where the game's ground is in the real Edinburgh, and back again.

The courses follow the real streets, shortened to about 0.4 of their length (less towards Newhaven).
This takes the junctions both have in common, and from them works out a smooth map between the two:
at any spot, the turn-and-scale that best fits the junctions nearby (moving least squares).

    game (z, x)  <->  real (easting, northing)      z runs east down the Royal Mile, x is north of it
"""
import json
import os
import numpy as np
from scipy.spatial import cKDTree

# along the game's course, metres : along the real street, metres
ROYAL_MILE = [(-52, -12), (21.4, 167), (86, 253), (124, 371), (152, 419), (200, 520), (328, 659), (386, 703), (407, 782), (444, 920), (520, 1045), (590, 1290), (660, 1470)]
LONG = [(118, 50), (176, 128), (190, 143), (218, 165), (264, 235), (282, 292), (304, 330), (328, 380), (348, 392), (458, 625), (506, 800), (519, 830), (532, 850), (650, 1210), (691, 1372),
        (762, 1440), (781, 1474), (800, 1492), (980, 1894), (1037, 2067), (1118, 2294), (1146, 2368), (1218, 2575), (1258, 2630), (1348, 2900), (1369, 3045), (1396, 3280), (1412, 3327), (1443, 3477),
        (1477, 3728), (1507, 3915), (1590, 4445), (1638, 4844), (1684, 5040), (1698, 5060), (1743, 5198), (1759, 5408), (1803, 5762), (1841, 6080), (1897, 6778), (1914, 7080), (1953, 7506), (2012, 7600)]


class Rigid:
    """The castle and its rock: moved, turned and scaled in one piece, so that what's built on it fits. Shared with src/art/Castle.ts."""
    # the foot of the rock, in real metres from 324000 672000
    FOOT = [(978, 1528), (990, 1500), (1008, 1472), (1032, 1442), (1062, 1410), (1092, 1398), (1130, 1396), (1168, 1398), (1206, 1402), (1226, 1420), (1238, 1440), (1252, 1462), (1254, 1500), (1236, 1522), (1206, 1540), (1184, 1556),
            (1150, 1572), (1112, 1584), (1078, 1598), (1040, 1608), (1004, 1596), (984, 1566)]

    def __init__(self, course):
        p = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../src/art/castle.json')))[course]
        self.p = p
        self.c, self.s = np.cos(p['turn']), np.sin(p['turn'])
        from shapely.geometry import Polygon
        self.poly = Polygon([self.to_game([(324000 + e, 672000 + n)])[0] for e, n in self.FOOT])

    def to_game(self, r):
        p, r = self.p, np.asarray(r, float).reshape(-1, 2)
        e, n = r[:, 0] - 324000 - p['e'], r[:, 1] - 672000 - p['n']
        return np.stack([p['z'] + p['kh'] * (e * self.c + n * self.s), p['x'] + p['kh'] * (n * self.c - e * self.s)], -1)

    def to_real(self, v):
        p, v = self.p, np.asarray(v, float).reshape(-1, 2)
        a, b = (v[:, 0] - p['z']) / p['kh'], (v[:, 1] - p['x']) / p['kh']
        return np.stack([324000 + p['e'] + a * self.c - b * self.s, 672000 + p['n'] + b * self.c + a * self.s], -1)

    def pins(self, step=9.0, weight=14.0):
        import shapely
        a, b, c, d = self.poly.bounds
        g = np.stack(np.meshgrid(np.arange(a, c + step, step), np.arange(b, d + step, step), indexing='ij'), -1).reshape(-1, 2)
        g = g[shapely.contains_xy(self.poly, g[:, 0], g[:, 1])]
        return [(tuple(v), tuple(r), weight) for v, r in zip(g, self.to_real(g))]

    def weight(self, v, fade=22.0):
        """1 on the rock, easing to 0 round about it."""
        import shapely
        d = shapely.distance(self.poly, shapely.points(v[:, 0], v[:, 1]))
        t = np.clip(1 - d / fade, 0, 1)
        return t * t * (3 - 2 * t)


class Warp:
    def __init__(self, course, game_json, route_json, step=8.0):
        g = json.load(open(game_json))[course]
        self.route = c = np.array(g['c'], float)  # s, x, z, h, theta, edgeL, edgeR
        self.streets = g['streets']
        r = json.load(open(route_json))
        rm = np.array([row[:3] + [row[4]] for row in r['RM']], float)
        lc = np.array([row[:3] + [row[4]] for row in r['LC']], float)

        def real(tab, d):
            out = np.stack([np.interp(d, tab[:, 0], tab[:, k]) for k in (1, 2, 3)], -1)
            # carry on straight past the ends
            lo, hi = tab[0], tab[-1]
            a, b = (tab[3] - lo)[1:3] / (tab[3] - lo)[0], (hi - tab[-4])[1:3] / (hi - tab[-4])[0]
            out[..., :2] += np.minimum(d - lo[0], 0)[..., None] * a + np.maximum(d - hi[0], 0)[..., None] * b
            return out

        s = np.arange(c[0, 0], c[-1, 0], step)
        q = np.zeros((len(s), 3))
        rmp, lcp = np.array(ROYAL_MILE, float), np.array(LONG, float)
        if course == 'royalmile':
            q[:] = real(rm, np.interp(s, rmp[:, 0], rmp[:, 1]))
        else:
            old = s < 114
            q[old] = real(rm, np.interp(s[old], rmp[:, 0], rmp[:, 1]))
            q[~old] = real(lc, np.interp(s[~old], lcp[:, 0], lcp[:, 1]))
        self.s = s
        self.p = np.stack([np.interp(s, c[:, 0], c[:, 2]), np.interp(s, c[:, 0], c[:, 1])], -1)  # (z, x)
        self.q = q[:, :2]
        self.real_h = q[:, 2]
        self.game_h = np.interp(s, c[:, 0], c[:, 3])
        self.extra_p, self.extra_q = np.zeros((0, 2)), np.zeros((0, 2))
        self.castle = Rigid(course)
        self.pin(self.castle.pins())

    def pin(self, pairs):
        """More places that have to match, off the route: ((z, x), (easting, northing), weight)."""
        self.extra_p = np.array([a for a, _, _ in pairs], float)
        self.extra_q = np.array([b for _, b, _ in pairs], float)
        self.extra_w = np.array([w for _, _, w in pairs], float)

    def _mls(self, v, p, q, base, power=1.6, soft=6.0, block=4000):
        out, jac = np.zeros_like(v), np.zeros((len(v), 2))
        for i in range(0, len(v), block):
            w0 = v[i:i + block]
            d2 = ((w0[:, None] - p[None]) ** 2).sum(-1)
            w = base[None] / (d2 + soft * soft) ** power
            W = w.sum(1, keepdims=True)
            pm, qm = w @ p / W, w @ q / W
            ph, qh = p[None] - pm[:, None], q[None] - qm[:, None]
            mu = (w * (ph ** 2).sum(-1)).sum(1)
            a = (w * (ph * qh).sum(-1)).sum(1) / mu
            b = (w * (ph[..., 0] * qh[..., 1] - ph[..., 1] * qh[..., 0])).sum(1) / mu
            d = w0 - pm
            out[i:i + block] = qm + np.stack([a * d[:, 0] - b * d[:, 1], b * d[:, 0] + a * d[:, 1]], -1)
            jac[i:i + block] = np.stack([a, b], -1)
        return out, jac

    def to_real(self, v):
        """(n, 2) game (z, x) -> real (easting, northing), and the local (cos, sin) x scale."""
        p, q = np.concatenate([self.p, self.extra_p]), np.concatenate([self.q, self.extra_q])
        base = np.ones(len(p))
        if len(self.extra_p):
            base[len(self.p):] = self.extra_w
        return self._mls(np.asarray(v, float).reshape(-1, 2), p, q, base)

    def height_shift(self, v, alpha, block=4000):
        """What to add to alpha x the real height so the land meets the route."""
        v = np.asarray(v, float).reshape(-1, 2)
        res = self.game_h - alpha * self.real_h
        out = np.zeros(len(v))
        for i in range(0, len(v), block):
            d2 = ((v[i:i + block][:, None] - self.p[None]) ** 2).sum(-1)
            w = 1 / (d2 + 36.0) ** 1.6
            out[i:i + block] = (w @ res) / w.sum(1)
        return out

    def grid(self, z0, x0, nz, nx, step):
        z, x = z0 + np.arange(nz) * float(step), x0 + np.arange(nx) * float(step)
        v = np.stack(np.meshgrid(z, x, indexing='ij'), -1).reshape(-1, 2)
        r, j = self.to_real(v)
        self._g = (z0, x0, nz, nx, step, v, r, j, cKDTree(r))
        return v, r, j

    def to_game(self, r, tries=6):
        """Real -> game, for places inside the grid last made."""
        z0, x0, nz, nx, step, v, gr, _, tree = self._g
        r = np.asarray(r, float).reshape(-1, 2)
        _, i = tree.query(r)
        u = v[i].copy()
        for _ in range(tries):
            f, j = self.to_real(u)
            e = r - f
            k = (j ** 2).sum(-1)
            u += np.stack([(j[:, 0] * e[:, 0] + j[:, 1] * e[:, 1]) / k, (-j[:, 1] * e[:, 0] + j[:, 0] * e[:, 1]) / k], -1)
        f, j = self.to_real(u)
        return u, j, np.hypot(*(r - f).T)

    def across(self, v):
        """How far each spot is from the route's middle (+ right), and where along it."""
        c = self.route
        tree = cKDTree(np.stack([c[:, 2], c[:, 1]], -1))
        d, i = tree.query(np.asarray(v, float).reshape(-1, 2))
        th = c[i, 4]
        dz, dx = v[:, 0] - c[i, 2], v[:, 1] - c[i, 1]
        side = dx * np.cos(th) - dz * np.sin(th)  # + is left
        return -np.sign(side) * d, c[i, 0], i
