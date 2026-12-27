import { FarMesh, Kind, Look, putUp, type P2 } from './FarCity';

export type Pt = [number, number, number]; // east, north, height of the top there

/** Tools for putting up landmarks by hand in a FarMesh: walls, towers, houses, windows, round things. `home` is the stone they go back to. */
export function mason(M: FarMesh, home: Look, HT = 0.35, HS = 0.31) {
  let id = 1;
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
    M.seed = HS;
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
    putUp(M, v, kinds, { base, y: o.y ?? base, eave, ridge, pitch, ks: 1, look: o.look ?? home, seed: o.seed ?? 0.3 + (id % 7) * 0.05, floors: o.floors ?? 0, pots: o.pots ?? true, id: id++, stacks: o.stacks });
    M.look = home;
    M.seed = HS;
    M.tone = HT;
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
    M.seed = HS;
  };
  const rect = (a: P2, b: P2, w: number): P2[] => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), o: P2 = [((b[1] - a[1]) / l) * w * 0.5, (-(b[0] - a[0]) / l) * w * 0.5];
    return [[a[0] + o[0], a[1] + o[1]], [b[0] + o[0], b[1] + o[1]], [b[0] - o[0], b[1] - o[1]], [a[0] - o[0], a[1] - o[1]]];
  };

  /** Flat-sided spires and the like: a stack of rings of `seg` sides, a corner or a face to the front. */
  const facets = (k: Kind, e: number, n: number, prof: P2[], seg: number, turn = 0) => {
    for (let j = 0; j < prof.length - 1; j++) {
      const [r0, y0] = prof[j], [r1, y1] = prof[j + 1], w = 2 * Math.tan(Math.PI / seg), sl = Math.hypot(y1 - y0, r1 - r0);
      for (let i = 0; i < seg; i++) {
        const a = ((i - 0.5) / seg) * Math.PI * 2 + turn, b = a + (Math.PI * 2) / seg, c = 1 / Math.cos(Math.PI / seg);
        const P = (t: number, r: number, y: number, u: number, v: number) => [n + Math.sin(t) * r * c, y, e + Math.cos(t) * r * c, u, v];
        M.poly(k, r1 > 0.02
          ? [P(a, r0, y0, (-w * r0) / 2, 0), P(b, r0, y0, (w * r0) / 2, 0), P(b, r1, y1, (w * r1) / 2, sl), P(a, r1, y1, (-w * r1) / 2, sl)]
          : [P(a, r0, y0, (-w * r0) / 2, 0), P(b, r0, y0, (w * r0) / 2, 0), P(b, r1, y1, 0, sl)]);
      }
    }
  };
  /** A square shaft with a little spire on it. */
  const pinnacle = (e: number, n: number, y: number, w: number, h: number, k = Kind.Plain) => {
    M.box(k, e, n, y, y + h * 0.42, 1, 0, w, w, 1, false);
    facets(Kind.Trim, e, n, [[w * 0.68, y + h * 0.4], [w * 0.68, y + h * 0.46], [w * 0.42, y + h * 0.5], [0, y + h]], 4);
  };
  /** Dark openings with pointed heads, in a stone surround, evenly along a wall. */
  const lancets = (p: P2, q: P2, y: number, m: number, w: number, h: number, k = Kind.Dark, round = false) => {
    const L = Math.hypot(q[0] - p[0], q[1] - p[1]), d: P2 = [(q[0] - p[0]) / L, (q[1] - p[1]) / L];
    for (let i = 0; i < m; i++) for (const [g, o, kk] of [[0.24, 0.05, Kind.Trim], [0, 0.09, k]] as const) {
      const s = (L * (i + 0.5)) / m, a = w / 2 + g, top = h - w * (round ? 0.5 : 0.85), pts: number[][] = [];
      const at = (x: number, v: number) => pts.push([p[1] + d[1] * (s + x) - d[0] * o, y + v, p[0] + d[0] * (s + x) + d[1] * o, x, v]);
      at(-a, -g); at(a, -g); at(a, top);
      if (round) { at(a * 0.7, top + a * 0.72); at(0, top + a); at(-a * 0.7, top + a * 0.72); } else { at(a * 0.68, top + (h + g - top) * 0.62); at(0, h + g); at(-a * 0.68, top + (h + g - top) * 0.62); }
      at(-a, top);
      M.bay = [w, h, 2, 5];
      M.poly(kk, pts);
    }
  };
  const column = (e: number, n: number, y0: number, y1: number, r: number, seg = 8) => {
    lathe(Kind.Plain, e, n, [[r, y0], [r * 0.94, y0 + (y1 - y0) * 0.45], [r * 0.82, y1 - r * 0.9], [r * 1.2, y1 - r * 0.45], [r * 1.25, y1]], seg);
  };
  return { quad, face, box, lathe, merlons, curtain, sentry, windows, stack, dormer, house, tower, rect, facets, pinnacle, lancets, column };
}
