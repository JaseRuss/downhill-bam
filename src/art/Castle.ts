import { FarMesh, Kind, Look, putUp, type P2, type Placing } from '../city/FarCity';
import { COURSE } from '../world/Road';
import where from './castle.json';

/**
 * Edinburgh Castle, off the map and the laser scan: walls, wards, batteries and buildings, all in real
 * metres (east and north of OSGB 324000 672000, heights above the sea), set down on its rock at about
 * half size. The rock under it is bent the same way (both read castle.json; see `Rigid` in tools/land/warp.py), so the two meet.
 */
export const CASTLE = where as Record<string, Placing>;

type Pt = [number, number, number]; // east, north, height of the top there

export function buildCastle(M: FarMesh) {
  M.place(CASTLE[COURSE]);
  M.at(1110, 1480);
  M.look = Look.Castle;
  M.seed = 0.31;
  M.tone = 0.35;
  let id = 1;

  // ---- parts
  const quad = (k: Kind, a: number[], b: number[], c: number[], d: number[]) => M.poly(k, [a, b, c, d]);
  /** A wall from p to q (its outside on the right as you go), foot and top given at each end. */
  const face = (k: Kind, p: P2, q: P2, y0: number, y1: number, t0: number, t1: number, u = 0) => {
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    quad(k, [p[1], y0, p[0], u, 0], [q[1], y1, q[0], u + l, 0], [q[1], t1, q[0], u + l, t1 - y1], [p[1], t0, p[0], u, t0 - y0]);
  };
  const box = (k: Kind, p: P2, dir: P2, y0: number, y1: number, long: number, wide: number, top = true) => {
    const l = Math.hypot(dir[0], dir[1]);
    M.box(k, p[0], p[1], y0, y1, dir[0] / l, dir[1] / l, long, wide, 1, top);
  };
  /** Round things: rings of radius and height, bottom up, with smooth sides. */
  const lathe = (k: Kind, e: number, n: number, prof: P2[], seg = 14) => {
    for (let j = 0; j < prof.length - 1; j++) {
      const [r0, y0] = prof[j], [r1, y1] = prof[j + 1], sl = Math.hypot(r1 - r0, y1 - y0) || 1, nr = (y1 - y0) / sl, ny = -(r1 - r0) / sl;
      for (let i = 0; i < seg; i++) {
        const a = (i / seg) * Math.PI * 2, b = ((i + 1) / seg) * Math.PI * 2;
        const P = (t: number, r: number, y: number): number[] => [n + Math.sin(t) * r, y, e + Math.cos(t) * r, t * Math.max(r0, r1), y - prof[0][1]];
        const N = (t: number): [number, number, number] => [Math.sin(t) * nr, ny, Math.cos(t) * nr];
        M.poly(k, [P(a, r0, y0), P(b, r0, y0), P(b, r1, y1), P(a, r1, y1)], undefined, [N(a), N(b), N(b), N(a)]);
      }
    }
  };
  /** A sentry's box on the corner of a wall: corbelled out, domed, a ball on top. */
  const sentry = (e: number, n: number, y: number, r = 1.45) => {
    lathe(Kind.Plain, e, n, [[0.35, y - 3.2], [0.9, y - 1.9], [1.25, y - 1.0], [r + 0.1, y - 0.55], [r + 0.1, y - 0.2], [r, y - 0.15], [r, y + 2.5]]);
    lathe(Kind.Trim, e, n, [[r, y + 2.45], [r + 0.32, y + 2.6], [r + 0.32, y + 2.85], [r + 0.05, y + 2.95]]);
    lathe(Kind.Plain, e, n, [[r + 0.05, y + 2.95], [r * 0.93, y + 3.6], [r * 0.66, y + 4.2], [r * 0.3, y + 4.55], [0.12, y + 4.7], [0.12, y + 4.95], [0.32, y + 5.15], [0.32, y + 5.4], [0.02, y + 5.6]], 12);
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + 0.5;
      M.box(Kind.Dark, e + Math.cos(a) * r, n + Math.sin(a) * r, y + 0.9, y + 1.9, -Math.sin(a), Math.cos(a), 0.4, 0.12, 1, false);
    }
  };
  /** Battlements on top of a run of wall. */
  const merlons = (p: P2, q: P2, t0: number, t1: number, o: { long?: number; gap?: number; h?: number; t?: number } = {}) => {
    const { long = 1.7, gap = 0.9, h = 0.95, t = 0.7 } = o, L = Math.hypot(q[0] - p[0], q[1] - p[1]), d: P2 = [(q[0] - p[0]) / L, (q[1] - p[1]) / L], m = Math.max(1, Math.round((L + gap) / (long + gap))), step = (L + gap) / m;
    for (let i = 0; i < m; i++) {
      const s = i * step + (step - gap) / 2, y = t0 + ((t1 - t0) * s) / L;
      M.box(Kind.Plain, p[0] + d[0] * s - d[1] * t * 0.5, p[1] + d[1] * s + d[0] * t * 0.5, y - 0.2, y + h, d[0], d[1], step - gap, t, 1);
    }
  };
  /** The curtain walls: outside on the right. `foot` is how far down the rock they go; 'guns' leaves gaps to fire through. */
  const curtain = (pts: Pt[], foot: number | number[], o: { t?: number; guns?: boolean; cordon?: boolean; inner?: number; lean?: number } = {}) => {
    const { t = 1.3, guns = false, cordon = true, inner = 2.2, lean = 0.06 } = o, m = pts.length, drop = guns ? 1.05 : 0;
    // which way each corner faces, so the lengths meet when they lean out or are set back
    const seg = (i: number): P2 => { const [e0, n0] = pts[i], [e1, n1] = pts[i + 1], L = Math.hypot(e1 - e0, n1 - n0); return [(n1 - n0) / L, -(e1 - e0) / L]; };
    const out = pts.map((_, i): P2 => {
      const a = seg(Math.max(0, i - 1)), b = seg(Math.min(m - 2, i)), x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y) || 1, k = Math.min(1.6, 2 / l);
      return [(x / l) * k, (y / l) * k];
    });
    const off = (i: number, d: number): P2 => [pts[i][0] + out[i][0] * d, pts[i][1] + out[i][1] * d];
    let u = 0;
    for (let i = 0; i < m - 1; i++) {
      const j = i + 1, L = Math.hypot(pts[j][0] - pts[i][0], pts[j][1] - pts[i][1]);
      const f0 = typeof foot === 'number' ? foot : foot[i], f1 = typeof foot === 'number' ? foot : foot[j], top0 = pts[i][2] - drop, top1 = pts[j][2] - drop;
      const a = off(i, 0), b = off(j, 0), a1 = off(i, lean * (top0 - f0)), b1 = off(j, lean * (top1 - f1)), ai = off(i, -t), bi = off(j, -t);
      quad(Kind.Plain, [a1[1], f0, a1[0], u, 0], [b1[1], f1, b1[0], u + L, 0], [b[1], top1, b[0], u + L, top1 - f1], [a[1], top0, a[0], u, top0 - f0]);
      quad(Kind.Trim, [a[1], top0, a[0], u, 0], [b[1], top1, b[0], u + L, 0], [bi[1], top1, bi[0], u + L, t], [ai[1], top0, ai[0], u, t]);
      face(Kind.Plain, bi, ai, top1 - inner, top0 - inner, top1, top0);
      if (guns) merlons(a, b, top0, top1, { long: 3.4, gap: 1.0, h: 1.05, t });
      if (cordon) {
        const dn = guns ? 0.35 : 1.35, p = off(i, 0.17 + lean * dn), q = off(j, 0.17 + lean * dn);
        face(Kind.Trim, p, q, top0 - dn - 0.36, top1 - dn - 0.36, top0 - dn, top1 - dn);
        quad(Kind.Trim, [p[1], top0 - dn, p[0], 0, 0], [q[1], top1 - dn, q[0], L, 0], [b[1], top1 - dn + 0.1, b[0], L, 0.2], [a[1], top0 - dn + 0.1, a[0], 0, 0.2]);
        quad(Kind.Dark, [a[1], top0 - dn - 0.42, a[0], 0, 0], [b[1], top1 - dn - 0.42, b[0], L, 0], [q[1], top1 - dn - 0.36, q[0], L, 0.2], [p[1], top0 - dn - 0.36, p[0], 0, 0.2]);
      }
      u += L;
    }
  };
  /** Windows in a row along a wall, evenly spaced between two points. */
  const windows = (p: P2, q: P2, y: number, m: number, w: number, h: number, cols = 2, rows = 2, from = 0, to = 1) => {
    const L = Math.hypot(q[0] - p[0], q[1] - p[1]), d: P2 = [(q[0] - p[0]) / L, (q[1] - p[1]) / L], out: P2 = [d[1] * 0.07, -d[0] * 0.07], g = 0.2;
    M.bay = [w, h, cols, rows];
    for (let i = 0; i < m; i++) {
      const s = L * (from + (to - from) * ((i + 0.5) / m)), c: P2 = [p[0] + d[0] * s + out[0], p[1] + d[1] * s + out[1]], a = w / 2 + g, b = h / 2 + g;
      M.seed = ((i * 37 + y * 13 + id * 7) % 23) / 25;
      quad(Kind.Window, [c[1] - d[1] * a, y - b, c[0] - d[0] * a, -a, -b], [c[1] + d[1] * a, y - b, c[0] + d[0] * a, a, -b], [c[1] + d[1] * a, y + b, c[0] + d[0] * a, a, b], [c[1] - d[1] * a, y + b, c[0] - d[0] * a, -a, b]);
    }
    M.seed = 0.31;
  };
  /** A slab of chimneys. */
  const stack = (e: number, n: number, dir: P2, long: number, wide: number, y0: number, y1: number, pots = 4) => {
    const l = Math.hypot(dir[0], dir[1]), d: P2 = [dir[0] / l, dir[1] / l];
    box(Kind.Plain, [e, n], d, y0, y1, long, wide, false);
    box(Kind.Trim, [e, n], d, y1, y1 + 0.28, long + 0.3, wide + 0.3);
    for (let i = 0; i < pots; i++) {
      const t = ((i + 0.5) / pots - 0.5) * long * 0.9;
      box(Kind.Pot, [e + d[0] * t, n + d[1] * t], d, y1 + 0.28, y1 + 0.95, 0.34, 0.34, false);
    }
  };
  /** A dormer breaking up through the eaves: its front carries the wall on up. */
  const dormer = (e: number, n: number, dir: P2, eave: number, pitch: number, w = 1.9, up = 2.1) => {
    const l = Math.hypot(dir[0], dir[1]), d: P2 = [dir[0] / l, dir[1] / l], out: P2 = [d[1], -d[0]], a = w / 2, back = (up + 1.1) / pitch + 0.5;
    const P = (i: number, j: number): P2 => [e + d[0] * a * i - out[0] * j, n + d[1] * a * i - out[1] * j], pk = eave + up + a * 1.15, o = 0.05;
    const L = P(-1, -o), R = P(1, -o), T = P(0, -o);
    M.poly(Kind.Plain, [[L[1], eave - 0.2, L[0], 0, 0], [R[1], eave - 0.2, R[0], w, 0], [R[1], eave + up, R[0], w, up], [T[1], pk + 0.25, T[0], a, up + a], [L[1], eave + up, L[0], 0, up]]);
    for (const s of [-1, 1] as const) {
      const f = P(s, -o), b = P(s, back), tf = P(0, -o), tb = P(0, back), q = [[f[1], eave + up, f[0], 0, 0], [b[1], eave + up, b[0], back, 0], [tb[1], pk, tb[0], back, a * 1.4], [tf[1], pk, tf[0], 0, a * 1.4]];
      M.poly(Kind.Slate, s > 0 ? q : q.reverse());
      const c = [[f[1], eave - 0.2, f[0], 0, 0], [b[1], eave - 0.2, b[0], back, 0], [b[1], eave + up, b[0], back, up], [f[1], eave + up, f[0], 0, up]];
      M.poly(Kind.Plain, s > 0 ? c : c.reverse());
    }
    windows(P(-1, -o), P(1, -o), eave + up * 0.36, 1, w * 0.56, 2.3, 2, 4);
  };
  /** A house: outline anticlockwise, `kinds` as in putUp (0 eaves, 1 crow-stepped gable, 2 shared). */
  const house = (v: P2[], kinds: number[], base: number, eave: number, ridge: number, pitch: number, o: { y?: number; floors?: number; seed?: number; look?: Look; stacks?: boolean; pots?: boolean } = {}) => {
    putUp(M, v, kinds, { base, y: o.y ?? base, eave, ridge, pitch, ks: 1, look: o.look ?? Look.Castle, seed: o.seed ?? 0.3 + (id % 7) * 0.05, floors: o.floors ?? 0, pots: o.pots ?? true, id: id++, stacks: o.stacks });
    M.look = Look.Castle;
    M.seed = 0.31;
    M.tone = 0.35;
  };
  /** Flat-topped: walls, string course, battlements. */
  const tower = (v: P2[], base: number, top: number, o: { y?: number; seed?: number; crenel?: boolean; bare?: boolean } = {}) => {
    M.seed = o.seed ?? 0.4;
    M.poly(Kind.Lead, v.map((p) => [p[1], top - 0.3, p[0], p[0], p[1]]), [0, 1, 0]);
    for (let i = 0; i < v.length; i++) {
      const p = v[i], q = v[(i + 1) % v.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]), y = o.y ?? base, H = top - y, fl = Math.max(1, Math.round(H / 3.9)), b = Math.max(1, Math.round(L / 3.6));
      M.bay = [L / b, H / fl, b, fl];
      quad(o.bare ? Kind.Plain : Kind.Wall, [p[1], base, p[0], 0, base - y], [q[1], base, q[0], L, base - y], [q[1], top, q[0], L, H], [p[1], top, p[0], 0, H]);
      if (o.crenel === false) continue;
      merlons(p, q, top, top);
      const d: P2 = [(q[0] - p[0]) / L, (q[1] - p[1]) / L];
      M.box(Kind.Trim, (p[0] + q[0]) / 2 + d[1] * 0.1, (p[1] + q[1]) / 2 - d[0] * 0.1, top - 0.75, top - 0.4, d[0], d[1], L + 0.3, 0.34, 1);
    }
    M.seed = 0.31;
  };
  const rect = (a: P2, b: P2, w: number): P2[] => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), o: P2 = [((b[1] - a[1]) / l) * w * 0.5, (-(b[0] - a[0]) / l) * w * 0.5];
    return [[a[0] + o[0], a[1] + o[1]], [b[0] + o[0], b[1] + o[1]], [b[0] - o[0], b[1] - o[1]], [a[0] - o[0], a[1] - o[1]]];
  };

  // ==================================================================== the outer walls, anticlockwise from the gate
  // the north side: from the gate up past the Argyle Tower, along the battery that fires the one o'clock gun
  curtain([[1226, 1509, 116], [1197.5, 1517.5, 118.5], [1190, 1528, 119.5], [1180, 1533, 121]], [98, 100, 100, 101]);
  curtain([[1176, 1535.5, 122.2], [1157, 1548, 122.8], [1146, 1549.5, 122.8]], [100, 101, 104], { guns: true });
  curtain([[1146, 1549.5, 122.8], [1122, 1547, 122.2], [1118, 1552, 122.2], [1099, 1562.5, 121.5]], [104, 106, 106, 102], { guns: true });
  curtain([[1099, 1562.5, 118.6], [1077.5, 1574, 117.6], [1062, 1579.5, 111]], [100, 99, 92]);
  // zigzagging down to the western point, then back up along the south-west
  curtain([[1062, 1579.5, 110.2], [1052, 1583.5, 106.4], [1045, 1587, 103.2], [1037.5, 1590.5, 101.6]], [92, 86, 78, 70]);
  curtain([[1037.5, 1590.5, 101.2], [1029, 1584, 100.8], [1018.5, 1576, 101.2], [1016, 1567, 100.4]], [70, 78, 80, 82], { guns: true });
  curtain([[1016, 1567, 100.4], [1009, 1553, 98.2], [1002, 1539, 96.6], [996.5, 1528, 96.2]], [82, 82, 82, 78]);
  curtain([[996.5, 1528, 96.4], [1003, 1517, 97.2], [1010.5, 1505.5, 100.2], [1017.5, 1494, 105.2], [1015.5, 1489.5, 105.6], [1020.5, 1484.5, 112.5]], [78, 82, 84, 86, 86, 88]);
  curtain([[1020.5, 1484.5, 113.6], [1030, 1475.5, 113.6], [1040, 1465, 113.6], [1057, 1443.5, 114.2], [1074, 1425.5, 115.4], [1091, 1417.5, 115.6]], [88, 90, 93, 98, 96, 96], { guns: true });
  curtain([[1091, 1417.5, 115.8], [1105, 1419.5, 117], [1119, 1427, 119.4], [1130, 1423, 122.2], [1145.5, 1415, 124.6]], [96, 101, 107, 106, 105]);
  // below the Queen Anne building and the Great Hall
  curtain([[1145.5, 1414.6, 128.2], [1162, 1414.6, 128.6], [1188, 1415, 129.4]], [108, 110, 108], { guns: true, lean: 0.03 });
  for (const [e, n, y] of [[1099, 1562.5, 119.4], [1037.5, 1590.5, 101.4], [996.5, 1528, 96.8], [1020.8, 1484.8, 114.2]]) sentry(e, n, y);

  // the terrace the old hospital stands on
  curtain([[1077, 1567.5, 118], [1047, 1562, 117], [1031, 1559, 117], [1023, 1550, 117], [1024, 1534, 116.8], [1027.5, 1519, 116], [1030, 1494, 114.6], [1021.5, 1487, 114]], [106, 101, 100, 100, 101, 101, 102, 103], { lean: 0.1 });

  // the Forewall Battery, and the great drum of the Half Moon
  curtain([[1210, 1444.2, 136.4], [1217.5, 1445.6, 136.4], [1222.6, 1449.2, 136.4], [1225.6, 1454.4, 136.4], [1226.4, 1460.6, 136.4], [1224.6, 1467.6, 136.4], [1221, 1473.8, 136.2], [1216.4, 1478.8, 136], [1210.5, 1482.8, 135.8]],
    [102, 104, 106, 108, 109, 110, 111, 113, 114], { lean: 0.085, guns: true, t: 1.8 });
  // two more string courses round it, where the wall leans out to
  for (const y of [129.4, 122.4]) {
    const P: P2[] = [[1210, 1444.2], [1217.5, 1445.6], [1222.6, 1449.2], [1225.6, 1454.4], [1226.4, 1460.6], [1224.6, 1467.6], [1221, 1473.8], [1216.4, 1478.8], [1210.5, 1482.8]], c = (p: P2, k: number): P2 => {
      const x = p[0] - 1206, z = p[1] - 1463.5, l = Math.hypot(x, z);
      return [p[0] + (x / l) * k, p[1] + (z / l) * k];
    }, k = (135.3 - y) * 0.085 + 0.24;
    for (let i = 0; i < P.length - 1; i++) {
      const a = c(P[i], k), b = c(P[i + 1], k), a1 = c(P[i], k - 0.3), b1 = c(P[i + 1], k - 0.3);
      face(Kind.Trim, a, b, y - 0.38, y - 0.38, y, y);
      quad(Kind.Trim, [a[1], y, a[0], 0, 0], [b[1], y, b[0], 3, 0], [b1[1], y + 0.2, b1[0], 3, 0.4], [a1[1], y + 0.2, a1[0], 0, 0.4]);
      quad(Kind.Dark, [a1[1], y - 0.45, a1[0], 0, 0], [b1[1], y - 0.45, b1[0], 3, 0], [b[1], y - 0.38, b[0], 3, 0.3], [a[1], y - 0.38, a[0], 0, 0.3]);
    }
  }
  curtain([[1210.5, 1482.8, 135.8], [1204, 1486.4, 135.8], [1197.5, 1490.4, 135.4], [1190.5, 1495, 135.2], [1185, 1501, 135], [1177, 1511.5, 134.6]], [112, 114, 115, 115, 114, 114], { guns: true, lean: 0.07 });
  // the citadel's own wall, round the west and north of the crag
  curtain([[1165.5, 1518.5, 131.6], [1160.5, 1524.5, 131.6], [1146, 1523.5, 132.6], [1138.5, 1515, 132.8], [1129, 1512.5, 131.4], [1124, 1505, 130.8]], [118, 118, 119, 120, 120, 119], { inner: 1.4 });
  curtain([[1119, 1492, 131.2], [1118, 1482, 131.2], [1121, 1475.5, 131.2], [1139, 1473.5, 134.4], [1140.5, 1456, 134.4]], [120, 121, 122, 126, 125], { inner: 1.4 });

  // ==================================================================== the buildings
  // the palace: a battlemented north half, a slated south half, and the clock turret with the flagpole
  const pal: P2[] = [[1190.3, 1435.5], [1210.8, 1436.4], [1207.8, 1456.1], [1190.3, 1454.4]];
  tower(pal, 108, 144.2, { y: 118, seed: 0.62 });
  const palS: P2[] = [[1187.4, 1415.8], [1206.2, 1417.7], [1210.4, 1422.5], [1211.4, 1436.2], [1187, 1435.6]];
  house(palS, [0, 0, 0, 2, 2], 104, 140.6, 145.4, 0.85, { y: 116, seed: 0.55 });
  stack(1192, 1421.5, [0.2, 1], 5, 1.5, 138, 149.6, 5);
  stack(1201.5, 1424.5, [1, 0.1], 4.6, 1.5, 140, 150.6, 5);
  windows([1187.4, 1415.8], [1206.2, 1417.7], 136.5, 5, 1.25, 2.1, 2, 4);
  windows([1187.4, 1415.8], [1206.2, 1417.7], 131.8, 6, 1.15, 1.9, 2, 4);
  windows([1187.4, 1415.8], [1206.2, 1417.7], 127, 4, 1.0, 1.5, 2, 2);
  windows([1210.4, 1422.5], [1211.4, 1436.2], 136.6, 3, 1.3, 2.6, 2, 4);
  windows([1210.4, 1422.5], [1211.4, 1436.2], 130.8, 3, 1.3, 2.6, 2, 4);
  windows([1210.8, 1436.4], [1207.8, 1456.1], 138.4, 5, 1.4, 2.7, 2, 4);
  windows([1210.8, 1436.4], [1207.8, 1456.1], 131, 4, 1.4, 2.8, 2, 4);
  // the king's little balconies, corbelled out over the drop
  for (const n of [1441, 1449]) lathe(Kind.Plain, 1210.6 - (n - 1436.4) * 0.15, n, [[0.2, 124.5], [0.8, 125.6], [1.35, 126.6], [1.45, 126.8], [1.45, 128], [0.02, 128.05]], 10);
  const ogee = (e: number, n: number, y: number, r: number) => {
    lathe(Kind.Plain, e, n, [[0.3, y - 4.4], [r * 0.7, y - 3.2], [r, y - 2.4], [r, y + 1.6]], 10);
    lathe(Kind.Trim, e, n, [[r, y + 1.5], [r + 0.22, y + 1.65], [r + 0.22, y + 1.9]], 10);
    lathe(Kind.Lead, e, n, [[r + 0.22, y + 1.9], [r * 0.98, y + 2.6], [r * 0.62, y + 3.3], [r * 0.24, y + 3.9], [0.1, y + 4.5], [0.05, y + 5.9], [0.01, y + 6]], 10);
  };
  ogee(1210.6, 1436.6, 144.6, 1.35);
  ogee(1207.6, 1455.9, 144.6, 1.35);
  ogee(1190.8, 1454.6, 144.6, 1.25);
  // the octagonal turret
  lathe(Kind.Plain, 1191.4, 1445, [[2.7, 128], [2.7, 150.4]], 8);
  lathe(Kind.Trim, 1191.4, 1445, [[2.7, 150], [3.05, 150.3], [3.05, 150.8], [2.7, 150.9]], 8);
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * Math.PI * 2;
    M.box(Kind.Plain, 1191.4 + Math.cos(a) * 2.6, 1445 + Math.sin(a) * 2.6, 150.8, 152.6, -Math.sin(a), Math.cos(a), 1.15, 0.5, 1);
  }
  lathe(Kind.Trim, 1191.4, 1445, [[0.14, 150], [0.1, 168], [0.24, 168.1], [0.02, 168.5]], 6);

  // the Great Hall, over the cliff: four tall windows, battlements
  const hall: P2[] = [[1161.6, 1416.6], [1187.9, 1417.4], [1187.2, 1430.3], [1161.2, 1429.4]];
  house(hall, [0, 2, 0, 2], 108, 140.2, 145.4, 0.85, { y: 128, seed: 0.02, stacks: false });
  merlons(hall[0], hall[1], 140.3, 140.3, { long: 1.3, gap: 0.8, h: 0.8 });
  windows(hall[0], hall[1], 136, 4, 2.5, 4.4, 4, 3, 0.06, 0.95);
  windows(hall[0], hall[1], 126.4, 6, 0.6, 1.2, 1, 1);
  lathe(Kind.Lead, 1174, 1423.4, [[0.9, 145], [0.9, 146.8], [1.2, 147], [0.5, 148.4], [0.1, 149.6], [0.02, 150.4]], 8);

  // the Queen Anne building, two roofs side by side
  const qa = (f: number, n: number): P2 => [1145.2 + (n - 1416) * -0.1 + f * 16.6, n + f * 0.7];
  house([qa(0, 1416), qa(0.5, 1416), qa(0.5, 1454), qa(0, 1454)], [1, 2, 1, 0], 106, 138.2, 141.6, 0.8, { y: 122, seed: 0.93, floors: 4 });
  house([qa(0.5, 1416), qa(1, 1416), qa(1, 1454), qa(0.5, 1454)], [1, 0, 1, 2], 106, 138.2, 141.6, 0.8, { y: 122, seed: 0.94, floors: 4 });

  // the National War Memorial, and its shrine standing on the highest rock
  const mem: P2[] = [[1154.6, 1456], [1164.6, 1457], [1164.2, 1462.3], [1183, 1464.4], [1183.7, 1458.8], [1192.3, 1459.6], [1190.6, 1473.4], [1154.3, 1469.4]];
  tower(mem, 126, 143.6, { y: 132, seed: 0.5 });
  house([[1156, 1463.5], [1190, 1466.8], [1189.4, 1472.2], [1155.4, 1468.4]], [0, 1, 0, 1], 142, 143.8, 147, 0.9, { stacks: false });
  lathe(Kind.Plain, 1172.2, 1476.4, [[5.4, 126], [5.4, 146.6]], 10);
  lathe(Kind.Trim, 1172.2, 1476.4, [[5.4, 146.1], [5.75, 146.4], [5.75, 146.9], [5.4, 147]], 10);
  lathe(Kind.Slate, 1172.2, 1476.4, [[5.3, 146.9], [3.1, 149.6], [0.3, 151.8], [0.12, 153.4], [0.01, 153.6]], 10);
  for (let i = 0; i < 7; i++) {
    const a = ((i + 0.5) / 10) * Math.PI * 2 - 0.02, c: P2 = [1172.2 + Math.cos(a) * 5.14, 1476.4 + Math.sin(a) * 5.14], d: P2 = [-Math.sin(a), Math.cos(a)];
    windows([c[0] - d[0], c[1] - d[1]], [c[0] + d[0], c[1] + d[1]], 140.6, 1, 1.3, 7, 2, 5);
    const b = (i / 10) * Math.PI * 2, e: P2 = [1172.2 + Math.cos(b) * 5.6, 1476.4 + Math.sin(b) * 5.6];
    M.box(Kind.Plain, e[0], e[1], 128, 147.6, Math.cos(b), Math.sin(b), 1.0, 0.8, 1);
    lathe(Kind.Trim, e[0], e[1], [[0.42, 147.6], [0.3, 148.6], [0.02, 150]], 5);
  }

  // St Margaret's Chapel, eight and a half centuries older than most of it
  house(rect([1146.7, 1501.2], [1155.9, 1502.2], 4.9), [0, 1, 0, 1], 128, 137, 139.9, 0.95, { y: 132.6, seed: 0.1, stacks: false });
  // the Argyle Tower, over the Portcullis Gate
  const arg = rect([1169.4, 1514.6], [1179.5, 1524.9], 8.9);
  house(arg, [0, 1, 0, 1], 102, 131.6, 137, 0.98, { y: 116, seed: 0.3 });
  windows(arg[1], arg[2], 128.6, 2, 1.1, 1.9, 2, 4);
  windows(arg[2], arg[3], 128.4, 3, 1.1, 1.9, 2, 4);
  // the long range below it, along the wall down to the gate
  house([[1181.5, 1518.2], [1191, 1510.2], [1197, 1515.6], [1189.2, 1526.6]], [0, 3, 0, 1], 104, 119.4, 122.6, 0.75, { y: 114, seed: 0.3 });
  house([[1191, 1510.2], [1225.1, 1498.6], [1222.8, 1509.4], [1197, 1516.4]], [0, 1, 0, 3], 100, 118.8, 122.2, 0.7, { y: 113, seed: 0.35, floors: 1 });
  // the cafe and the old reservoir on the crag
  tower([[1120.6, 1478.6], [1131.2, 1476.5], [1135.5, 1484.8], [1138.6, 1506.6], [1131.1, 1511.6], [1123.1, 1491.5]], 122, 138.4, { y: 129, seed: 0.45 });

  // Mills Mount: the cart sheds, a double roof with glazed ends
  const M1 = rect([1081.6, 1528.4], [1101, 1547.6], 9.4), M2 = rect([1076.2, 1537.4], [1093, 1554.6], 9);
  house(M1, [0, 1, 0, 1], 108, 122.4, 126.6, 0.9, { y: 117, seed: 0.2, stacks: false });
  house(M2, [0, 1, 0, 1], 108, 122.4, 126.4, 0.9, { y: 117, seed: 0.2, stacks: false });
  windows(M1[1], M1[2], 121.6, 1, 4, 5, 4, 5);
  windows(M2[1], M2[2], 121.6, 1, 4, 5, 4, 5);
  house([[1120, 1547.4], [1131, 1547.4], [1126, 1556.4], [1119, 1553.4]], [0, 0, 0, 0], 104, 119, 121.6, 0.6, { y: 112 });

  // the old hospital, facing Princes Street: tall dormers, a gabled bay, crow-steps
  const hd: P2 = [0.993, 0.118], ho = (a: number, b: number): P2 => [1031.6 + hd[0] * a - hd[1] * b, 1541.1 + hd[1] * a + hd[0] * b];
  house([ho(0, -5.4), ho(36, -5.4), ho(36, 5.4), ho(0, 5.4)], [0, 1, 0, 1], 108, 127.6, 133, 0.98, { y: 115.4, seed: 0.93, floors: 3 });
  house([ho(20.8, 0), ho(27.2, 0), ho(27.2, 8.6), ho(20.8, 8.6)], [0, 3, 1, 3].map((k, i) => (i === 0 ? 3 : i === 2 ? 1 : 0)), 108, 129.6, 133.6, 1.15, { y: 115.4, seed: 0.4, stacks: false });
  windows(ho(27.2, 8.6), ho(20.8, 8.6), 128.4, 1, 1.3, 2.6, 2, 4);
  windows(ho(27.2, 8.6), ho(20.8, 8.6), 123, 2, 1.1, 2.1, 2, 4);
  windows(ho(27.2, 8.6), ho(20.8, 8.6), 118.6, 2, 1.1, 2.1, 2, 4);
  const north: P2 = [-hd[0], -hd[1]];
  for (const a of [2.4, 6.2, 10, 13.8, 17.6, 30.2, 33.6]) { const p = ho(a, 5.4); dormer(p[0], p[1], north, 127.6, 0.98); }
  for (const a of [5, 10, 15, 20, 25]) { const p = ho(a, -5.4); dormer(p[0], p[1], hd, 127.6, 0.98); }
  { const p = ho(18, 0); stack(p[0], p[1], [-hd[1], hd[0]], 3.6, 1.2, 131, 137.2, 4); }
  // its courtyard, and the block across it that's the War Museum
  const mu = (a: number, b: number): P2 => [1036.3 + hd[0] * a - hd[1] * b, 1503.6 + hd[1] * a + hd[0] * b];
  house([mu(0, -5.3), mu(35.4, -5.3), mu(35.4, 5.3), mu(0, 5.3)], [0, 1, 0, 1], 104, 125.4, 131.6, 1.05, { y: 113, seed: 0.93, floors: 3 });
  for (const a of [5, 11, 17, 23, 29]) { const p = mu(a, -5.3); dormer(p[0], p[1], hd, 125.4, 1.05); }
  house([ho(1.4, -12.4), ho(9, -12.4), ho(9, -5.2), ho(1.4, -5.2)], [0, 1, 3, 1], 106, 127.4, 131, 1.0, { y: 114.6, seed: 0.5 });
  house([mu(-1.6, 5), mu(5, 5), mu(5.4, 23), mu(-1.2, 23)], [3, 0, 3, 0], 106, 118, 120, 0.7, { y: 113.8, seed: 0.2 });
  house([mu(24.6, 17.6), mu(34, 17.6), mu(34, 31.6), mu(24.6, 31.6)], [0, 0, 0, 0], 108, 119.6, 122.4, 0.7, { y: 115, seed: 0.5 });

  // the Governor's House
  const gv = rect([1082, 1510.6], [1093.4, 1485], 10.8);
  house(gv, [0, 1, 0, 1], 110, 128.2, 134.6, 1.05, { y: 118, seed: 0.93, floors: 3 });
  house(rect([1094.6, 1486.6], [1097.4, 1480.2], 9), [0, 1, 0, 1], 112, 126, 129.6, 0.9, { y: 119, seed: 0.93 });
  // the New Barracks: six storeys, thirteen windows long, right on the south-west edge
  const nb = rect([1062.1, 1481], [1101.8, 1430.2], 21.5);
  M.tone = 0.6;
  house([nb[3], nb[0], nb[1], nb[2]], [0, 0, 0, 0], 104, 138, 141.4, 0.42, { y: 112.4, seed: 0.98, floors: 6 });
  {
    const d: P2 = [0.616, -0.788], o: P2 = [-0.788, -0.616];
    for (let i = 0; i < 8; i++) for (const s of [-1, 1]) {
      const a = 5 + i * 7.8, p: P2 = [1062.1 + d[0] * a + o[0] * s * 5.6, 1481 + d[1] * a + o[1] * s * 5.6];
      stack(p[0], p[1], o, 5.4, 1.25, 137.6, 144.8, 6);
    }
    for (const q of [[nb[1], nb[2]], [nb[2], nb[3]], [nb[3], nb[0]], [nb[0], nb[1]]] as [P2, P2][]) {
      const L = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]), e: P2 = [(q[1][0] - q[0][0]) / L, (q[1][1] - q[0][1]) / L];
      for (const y of [116.6, 137.4]) M.box(Kind.Trim, (q[0][0] + q[1][0]) / 2 + e[1] * 0.15, (q[0][1] + q[1][1]) / 2 - e[0] * 0.15, y, y + (y > 130 ? 0.7 : 0.35), e[0], e[1], L + 0.4, 0.5, 1);
    }
  }
  // stores along the wall below it, the museum, the military prison
  house([[1038.6, 1468.4], [1065.9, 1433.6], [1072, 1438.2], [1044.7, 1473.1]], [0, 1, 0, 1], 100, 114.6, 117.6, 0.8, { y: 110, stacks: false });
  house([[1122.8, 1452.2], [1140, 1453.4], [1139, 1462.4], [1121.9, 1460.6]], [0, 2, 0, 1], 118, 129.4, 132.4, 0.75, { y: 125, seed: 0.4 });
  house([[1134.6, 1440], [1142.4, 1440.9], [1141, 1453.6], [1133.4, 1453]], [1, 2, 3, 0], 118, 129.4, 132.2, 0.8, { y: 124, seed: 0.4 });
  house([[1112, 1431], [1129.5, 1432.5], [1126.6, 1445.7], [1111.4, 1437.4]], [0, 1, 0, 1], 108, 131.4, 134.6, 0.7, { y: 121, seed: 0.5, floors: 3 });
  // the guardroom just inside the gate
  tower([[1230.6, 1449.2], [1239, 1450.2], [1237, 1467], [1229, 1466]], 100, 116.6, { y: 110, seed: 0.2, bare: true });
  M.place(null);
}
